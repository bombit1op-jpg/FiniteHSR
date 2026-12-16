/**
 * «Реликвии» route under Отряд: Enka UID import, inventory/equipped editor, random generator.
 *
 * Relic data lives in `relicStore`; equipped state is derived from `PartyStore` rows. Editing a
 * relic here syncs every equipped copy back into its party row.
 */
import { KITS } from '../core/kits'
import { el, fillSelect, STAT_LABELS } from './dom'
import {
  RELIC_SETS, PLANAR_SETS, SLOT_MAINS, SUBSTAT_TIERS,
} from '../core/gear'
import {
  RELIC_SLOTS, SLOT_TITLES, isPlanarSlot, usefulSubstats, recommendedSets, recommendedMains,
  generateRelic, fetchEnkaRelics, relicToPiece, RELIC_TOTAL_ROLLS, distributeUsefulRolls,
  type RelicItem, type RelicSlot,
} from '../core/relics'
import { relicStore } from './relicStore'
import { partyStore } from './partyPanel'
import type { PartyStore } from './partyStore'
import { buildPieceEditor, pieceOf } from './team'
import {
  relicOptions, planarOptions,
} from '../core/gearOrder'
import { openCharacterPicker, openOverlay, SetPicker } from './pickers'
import { charBadge, ratingTierClass, statIconUrlForKey, gearIconUrl } from './icons'
import { scoreRelic } from '../core/relicScore'

const SLOT_BTN_LABELS: Record<RelicSlot, string> = {
  head: 'Голова', hands: 'Руки', body: 'Тело', feet: 'Ноги', sphere: 'Сфера', rope: 'Верёвка',
}
const MAIN_BTN_ORDER: RelicSlot[] = ['head', 'body', 'sphere', 'hands', 'feet', 'rope']

function openMainStatPicker(slot: RelicSlot, current: string): Promise<string | null> {
  let resolve!: (v: string | null) => void
  const promise = new Promise<string | null>(r => { resolve = r })
  const ov = openOverlay(`ВЫБОР СТАТА — ${SLOT_BTN_LABELS[slot].toUpperCase()}`, () => resolve(null))
  ov.root.classList.add('relicStatPickerOverlay')
  const list = el('div', 'pickerList relicMainList')
  ov.body.append(list)
  for (const main of SLOT_MAINS[slot]) {
    const btn = el('button', 'relicMainOpt' + (main === current ? ' current' : '')) as HTMLButtonElement
    btn.type = 'button'
    btn.dataset.main = main
    const ic = statIconUrlForKey(main)
    if (ic) {
      const img = el('img', 'relicMainOptIcon') as HTMLImageElement
      img.src = ic
      img.alt = ''
      img.width = 24
      img.height = 24
      btn.append(img)
    }
    const name = el('span', 'relicMainOptName')
    name.textContent = STAT_LABELS[main] ?? main
    btn.append(name)
    btn.onclick = () => { ov.close(); resolve(main) }
    list.append(btn)
  }
  return promise
}

export const RELIC_GEN_KEY = 'FiniteHSR.relicGen'

interface KitGenConfig {
  relicSet?: string
  planarSet?: string
  mains?: Partial<Record<RelicSlot, string>>
  useful?: string[]
  usefulRolls?: number
}

interface SavedGenConfig extends KitGenConfig {
  version?: number
  kitId?: string
  slot?: string
  uid?: string
  /** last generator config per character kit id */
  byKit?: Record<string, KitGenConfig>
}

function loadSavedGen(): SavedGenConfig | null {
  try {
    const raw = globalThis.localStorage?.getItem(RELIC_GEN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedGenConfig
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export interface RelicsPanelHandle {
  root: HTMLElement
  render: () => void
}

const mounted = new WeakMap<HTMLElement, RelicsPanelHandle>()

export function initRelicsPanel(host: HTMLElement, existing?: PartyStore): RelicsPanelHandle {
  const store = existing ?? partyStore()
  const prev = mounted.get(host)
  if (prev) {
    prev.render()
    return prev
  }
  const savedGen = loadSavedGen()
  const savedByKit: Record<string, KitGenConfig> = {}
  if (savedGen?.byKit && typeof savedGen.byKit === 'object' && !Array.isArray(savedGen.byKit)) {
    for (const [kitId, cfg] of Object.entries(savedGen.byKit)) {
      if (cfg && typeof cfg === 'object') savedByKit[kitId] = cfg
    }
  } else if (savedGen?.kitId) {
    // legacy single-config format: migrate it as the remembered config for that kit
    savedByKit[savedGen.kitId] = {
      relicSet: savedGen.relicSet,
      planarSet: savedGen.planarSet,
      mains: savedGen.mains,
      useful: savedGen.useful,
      usefulRolls: savedGen.usefulRolls,
    }
  }
  host.innerHTML = ''
  const root = el('div', 'relicsPanel')
  host.append(root)

  // ---------------------------------------------------------------- import section
  const importCard = el('section', 'relicSection relicImportSection')
  const importTitle = el('h3', 'relicSectionTitle'); importTitle.textContent = 'Импорт из Enka по UID'
  const importRow = el('div', 'relicImportRow')
  const uidInput = el('input', 'relicUidInput') as HTMLInputElement
  uidInput.type = 'text'
  uidInput.inputMode = 'numeric'
  uidInput.placeholder = 'UID (9 цифр)'
  uidInput.setAttribute('aria-label', 'UID игрока')
  uidInput.value = typeof savedGen?.uid === 'string' ? savedGen.uid : ''
  const importBtn = el('button', 'relicBtn relicImportBtn') as HTMLButtonElement
  importBtn.type = 'button'
  importBtn.textContent = 'Импортировать'
  const importStatus = el('div', 'relicStatus')
  importStatus.setAttribute('role', 'status')
  importRow.append(uidInput, importBtn, importStatus)
  importCard.append(importTitle, importRow)

  // ---------------------------------------------------------------- generator section
  const genCard = el('section', 'relicSection relicGenSection')
  const genTitle = el('h3', 'relicSectionTitle'); genTitle.textContent = 'Генератор реликвий'
  const genTop = el('div', 'relicGenTop')
  const activeKit = store.active?.slots.find(s => s.kitId)?.kitId
  const defaultKit = savedGen?.kitId && KITS.some(k => k.id === savedGen.kitId)
    ? savedGen.kitId
    : (activeKit || KITS[0]?.id || '')

  const genState = {
    kitId: defaultKit,
    relicSet: '',
    planarSet: '',
    mains: {} as Record<RelicSlot, string>,
    useful: new Set<string>(),
    usefulRolls: 2,
    slot: (savedGen?.slot && RELIC_SLOTS.includes(savedGen.slot as RelicSlot) ? savedGen.slot : 'head') as RelicSlot,
  }

  const mkField = (label: string, control: HTMLElement): HTMLElement => {
    const l = el('label', 'relicField')
    const s = el('span', 'relicFieldLabel'); s.textContent = label
    l.append(s, control)
    return l
  }

  const charBtn = el('button', 'relicGenCharBtn') as HTMLButtonElement
  charBtn.type = 'button'
  function paintCharBtn(): void {
    charBtn.innerHTML = ''
    charBtn.dataset.kitId = genState.kitId
    const badge = charBadge(genState.kitId)
    badge.classList.add('relicGenCharBadge')
    const name = el('span', 'relicGenCharName')
    name.textContent = KITS.find(k => k.id === genState.kitId)?.name ?? genState.kitId
    const caret = el('span', 'relicGenCaret')
    caret.textContent = '▾'
    charBtn.append(badge, name, caret)
    charBtn.title = 'Выбрать персонажа'
  }

  const relicSetPicker = new SetPicker('relic', 'relicGenSetPicker')
  const planarSetPicker = new SetPicker('planar', 'relicGenPlanarSetPicker')
  const fillSetPickers = (kitId: string): void => {
    const relicEntries = relicOptions(kitId)
    const planarEntries = planarOptions(kitId)
    const relicIcons: Record<string, string> = {}
    for (const [id] of relicEntries) { const u = gearIconUrl('relic', id); if (u) relicIcons[id] = u }
    const planarIcons: Record<string, string> = {}
    for (const [id] of planarEntries) { const u = gearIconUrl('planar', id); if (u) planarIcons[id] = u }
    relicSetPicker.setEntries(relicEntries, { icons: relicIcons })
    planarSetPicker.setEntries(planarEntries, { icons: planarIcons })
  }
  fillSetPickers(defaultKit)
  relicSetPicker.onchange = () => { genState.relicSet = relicSetPicker.value; saveGen() }
  planarSetPicker.onchange = () => { genState.planarSet = planarSetPicker.value; saveGen() }

  genTop.append(
    mkField('Персонаж', charBtn),
    mkField('Сет реликвий', relicSetPicker.root),
    mkField('Планарный сет', planarSetPicker.root),
  )

  const mainsWrap = el('div', 'relicMainsGrid')
  const mainBtns = {} as Record<RelicSlot, HTMLButtonElement>
  function paintMainBtn(slot: RelicSlot): void {
    const btn = mainBtns[slot]
    if (!btn) return
    const chosen = genState.mains[slot]
    const main = chosen && SLOT_MAINS[slot].includes(chosen) ? chosen : (SLOT_MAINS[slot][0] ?? '')
    btn.dataset.main = main
    btn.innerHTML = ''
    const slotLab = el('span', 'relicMainBtnSlot')
    slotLab.textContent = SLOT_BTN_LABELS[slot]
    const value = el('span', 'relicMainBtnValue')
    const ic = statIconUrlForKey(main)
    if (ic) {
      const img = el('img', 'relicMainBtnIcon') as HTMLImageElement
      img.src = ic
      img.alt = ''
      img.width = 18
      img.height = 18
      value.append(img)
    }
    const txt = el('span', 'relicMainBtnText')
    txt.textContent = STAT_LABELS[main] ?? main
    value.append(txt)
    btn.append(slotLab, value)
    btn.title = `${SLOT_BTN_LABELS[slot]}: ${STAT_LABELS[main] ?? main}`
  }
  for (const slot of MAIN_BTN_ORDER) {
    const btn = el('button', 'relicMainBtn') as HTMLButtonElement
    btn.type = 'button'
    btn.dataset.slot = slot
    btn.onclick = async () => {
      const chosen = await openMainStatPicker(slot, genState.mains[slot] ?? '')
      if (chosen === null) return
      genState.mains[slot] = chosen
      paintMainBtn(slot)
      saveGen()
    }
    mainBtns[slot] = btn
    mainsWrap.append(btn)
  }

  const usefulWrap = el('div', 'relicUsefulStats')
  const statToggles = new Map<string, HTMLButtonElement>()
  for (const stat of Object.keys(SUBSTAT_TIERS)) {
    const b = el('button', 'relicStatToggle') as HTMLButtonElement
    b.type = 'button'
    b.dataset.stat = stat
    b.textContent = STAT_LABELS[stat] ?? stat
    b.onclick = () => {
      if (genState.useful.has(stat)) genState.useful.delete(stat)
      else genState.useful.add(stat)
      b.classList.toggle('active', genState.useful.has(stat))
      saveGen()
    }
    statToggles.set(stat, b)
    usefulWrap.append(b)
  }

  const rollsInp = el('input', 'relicRollsInput') as HTMLInputElement
  rollsInp.type = 'number'
  rollsInp.min = '0'
  rollsInp.max = '54'
  rollsInp.value = '2'
  rollsInp.title = 'Общее число полезных роллов на генерацию (не более 9 на часть)'

  const slotSel = el('select', 'relicGenSlot') as HTMLSelectElement
  fillSelect(slotSel, RELIC_SLOTS.map(s => [s, SLOT_TITLES[s]] as [string, string]))
  slotSel.value = 'head'

  const genSetBtn = el('button', 'relicBtn relgenSetBtn') as HTMLButtonElement
  genSetBtn.type = 'button'
  genSetBtn.textContent = 'Сгенерировать сет'
  const genPieceBtn = el('button', 'relicBtn relgenPieceBtn') as HTMLButtonElement
  genPieceBtn.type = 'button'
  genPieceBtn.textContent = 'Сгенерировать часть'
  const genStatus = el('div', 'relicStatus')

  function saveGen(): void {
    try {
      const current: KitGenConfig = {
        relicSet: genState.relicSet,
        planarSet: genState.planarSet,
        mains: { ...genState.mains },
        useful: [...genState.useful],
        usefulRolls: genState.usefulRolls,
      }
      savedByKit[genState.kitId] = current
      const config: SavedGenConfig = {
        version: 2,
        kitId: genState.kitId,
        slot: genState.slot,
        uid: uidInput.value,
        byKit: savedByKit,
      }
      globalThis.localStorage?.setItem(RELIC_GEN_KEY, JSON.stringify(config))
    } catch { /* storage unavailable */ }
  }

  const paintGenConfig = (): void => {
    paintCharBtn()
    relicSetPicker.value = genState.relicSet
    planarSetPicker.value = genState.planarSet
    relicSetPicker.root.dataset.value = genState.relicSet
    planarSetPicker.root.dataset.value = genState.planarSet
    for (const slot of RELIC_SLOTS) paintMainBtn(slot)
    for (const [stat, b] of statToggles) b.classList.toggle('active', genState.useful.has(stat))
    rollsInp.value = String(genState.usefulRolls)
    slotSel.value = genState.slot
  }

  const fillKitConfig = (kitId: string): void => {
    const sets = recommendedSets(kitId)
    const remembered = savedByKit[kitId]
    genState.kitId = kitId
    genState.relicSet = remembered?.relicSet && RELIC_SETS.some(s => s.id === remembered.relicSet)
      ? remembered.relicSet : sets.relic
    genState.planarSet = remembered?.planarSet && PLANAR_SETS.some(s => s.id === remembered.planarSet)
      ? remembered.planarSet : sets.planar
    genState.mains = recommendedMains(kitId)
    if (remembered?.mains && typeof remembered.mains === 'object') {
      for (const slot of RELIC_SLOTS) {
        const m = remembered.mains[slot]
        if (m && SLOT_MAINS[slot].includes(m)) genState.mains[slot] = m
      }
    }
    const savedUseful = remembered && Array.isArray(remembered.useful)
      ? remembered.useful.filter(s => typeof s === 'string' && !!SUBSTAT_TIERS[s])
      : null
    genState.useful = new Set(savedUseful ?? usefulSubstats(kitId))
    const rolls = Number(remembered?.usefulRolls)
    genState.usefulRolls = remembered && typeof remembered.usefulRolls === 'number' && Number.isFinite(rolls)
      ? Math.max(0, Math.min(54, Math.floor(rolls))) : 2
    fillSetPickers(kitId)
    paintGenConfig()
  }

  const applySavedGenConfig = (): void => {
    fillKitConfig(defaultKit)
  }

  const genBottom = el('div', 'relicGenBottom')
  genBottom.append(
    mkField('Полезные роллы (всего)', rollsInp),
    mkField('Часть', slotSel),
    genSetBtn,
    genPieceBtn,
  )
  const usefulLabel = el('div', 'relicFieldLabel'); usefulLabel.textContent = 'Полезные субстаты (нажмите, чтобы добавить/убрать)'
  genCard.append(genTitle, genTop, usefulLabel, usefulWrap, mainsWrap, genBottom, genStatus)

  // ---------------------------------------------------------------- inventory list
  const listTitle = el('h3', 'relicSectionTitle'); listTitle.textContent = 'Инвентарь и экипированные реликвии'
  const listWrap = el('div', 'relicList')

  const inventoryCard = el('section', 'relicSection relicInventorySection')
  inventoryCard.append(listTitle, listWrap)
  root.append(importCard, genCard, inventoryCard)

  const setStatus = (node: HTMLElement, text: string, kind: 'info' | 'error' = 'info'): void => {
    node.textContent = text
    node.dataset.kind = kind
  }

  const equipGenerated = (kitId: string, items: RelicItem[]): number => {
    let equipped = 0
    for (const item of items) {
      // unbound inventory items (slot already occupied for this character) are never auto-equipped
      if (item.ownerKitId !== kitId) continue
      const row = store.findRowForKit(kitId)
      if (!row) break
      if ((row.pieces ?? []).some(p => p.slot === item.slot && !!p.setId)) continue
      store.equipRelic(row.id, item)
      equipped++
    }
    return equipped
  }

  const boundSlotsFor = (kitId: string): Set<RelicSlot> => {
    const out = new Set<RelicSlot>()
    for (const item of relicStore.all) {
      if (item.ownerKitId === kitId) out.add(item.slot)
    }
    const equipped = store.equippedByRelic()
    for (const item of relicStore.all) {
      if (equipped.get(item.id)?.kitId === kitId) out.add(item.slot)
    }
    const row = store.findRowForKit(kitId)
    for (const p of row?.pieces ?? []) if (p.setId) out.add(p.slot)
    return out
  }

  const runGenerate = (single: boolean): void => {
    const slots = single ? [slotSel.value as RelicSlot] : RELIC_SLOTS
    const usefulStats = [...genState.useful]
    const totalUseful = Math.max(0, Math.floor(Number(rollsInp.value) || 0))
    const configs = slots.map(slot => ({
      kitId: genState.kitId,
      slot,
      setId: isPlanarSlot(slot) ? genState.planarSet : genState.relicSet,
      main: genState.mains[slot],
      usefulStats,
    }))
    const allocation = distributeUsefulRolls(
      totalUseful,
      configs.map(c => ({ usefulStats, main: c.main ?? '' })),
      RELIC_TOTAL_ROLLS,
    )
    // one bound relic per character/slot: occupied slots get an unbound inventory relic
    const occupied = boundSlotsFor(genState.kitId)
    const items = configs.map((cfg, i) => {
      const free = !occupied.has(cfg.slot)
      if (free) occupied.add(cfg.slot)
      return generateRelic({
        ...cfg,
        usefulRolls: allocation[i] ?? 0,
        ownerKitId: free ? genState.kitId : null,
      })
    })
    const added = relicStore.addMany(items)
    const equipped = equipGenerated(genState.kitId, added)
    setStatus(genStatus, `Создано: ${added.length}, экипировано: ${equipped}, в инвентаре: ${added.length - equipped}`)
    renderList()
  }

  charBtn.onclick = async () => {
    const chosen = await openCharacterPicker({ current: genState.kitId })
    if (chosen === null || chosen === genState.kitId) return
    savedByKit[genState.kitId] = {
      relicSet: genState.relicSet,
      planarSet: genState.planarSet,
      mains: { ...genState.mains },
      useful: [...genState.useful],
      usefulRolls: genState.usefulRolls,
    }
    fillKitConfig(chosen)
    saveGen()
  }
  rollsInp.oninput = () => {
    genState.usefulRolls = Math.max(0, Math.floor(Number(rollsInp.value) || 0))
    saveGen()
  }
  rollsInp.onchange = () => {
    genState.usefulRolls = Math.max(0, Math.floor(Number(rollsInp.value) || 0))
    saveGen()
  }
  slotSel.onchange = () => { genState.slot = slotSel.value as RelicSlot; saveGen() }
  uidInput.oninput = () => { saveGen() }
  genSetBtn.onclick = () => runGenerate(false)
  genPieceBtn.onclick = () => runGenerate(true)

  importBtn.onclick = async () => {
    const uid = uidInput.value.trim()
    if (!uid) { setStatus(importStatus, 'Введите UID.', 'error'); return }
    importBtn.disabled = true
    setStatus(importStatus, 'Загрузка данных из Enka…')
    try {
      const { items, characters } = await fetchEnkaRelics(uid)
      // keep one bound relic per character/slot: later relics for an occupied slot stay unbound
      const occupied = new Map<string, Set<RelicSlot>>()
      const reserve = (kitId: string): Set<RelicSlot> => {
        let set = occupied.get(kitId)
        if (!set) { set = boundSlotsFor(kitId); occupied.set(kitId, set) }
        return set
      }
      const incoming: RelicItem[] = items.map(item => {
        if (!item.ownerKitId) return item
        const set = reserve(item.ownerKitId)
        if (set.has(item.slot)) {
          const { ownerKitId: _drop, ...rest } = item
          void _drop
          return rest
        }
        set.add(item.slot)
        return item
      })
      const added = relicStore.addImported(incoming)
      // reflect newly bound relics on characters already in the active party
      for (const slot of store.active?.slots ?? []) {
        if (slot.kitId) store.autoEquipBound(slot.id, slot.kitId, relicStore.all)
      }
      const withRelics = characters.filter(c => c.relicCount > 0).length
      setStatus(importStatus, items.length
        ? `Найдено реликвий: ${items.length} (персонажей: ${withRelics}). Добавлено: ${added.length}, уже были в инвентаре: ${items.length - added.length}.`
        : 'В ответе Enka нет реликвий для импорта.')
      renderList()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setStatus(importStatus, `Ошибка импорта: ${msg}`, 'error')
    } finally {
      importBtn.disabled = false
    }
  }

  // ---------------------------------------------------------------- inventory rendering
  let renderList = (): void => {}

  renderList = () => {
    listWrap.innerHTML = ''
    const items = [...relicStore.all]
    const equipped = store.equippedByRelic()
    if (!items.length) {
      const empty = el('div', 'relicEmpty')
      empty.textContent = 'Инвентарь пуст. Импортируйте реликвии по UID или сгенерируйте их.'
      listWrap.append(empty)
      return
    }
    for (const item of items) {
      const owner = equipped.get(item.id)
      const effectiveKit = owner?.kitId || item.ownerKitId || ''
      let current = item

      const updateRating = (ed: { ratingEl: HTMLElement; slot: RelicSlot; mainSel: HTMLSelectElement; subs: { stat: string; tier: 0 | 1 | 2; rolls: number; spread?: number[] }[] }): void => {
        const { rating } = scoreRelic(effectiveKit, ed.slot, ed.mainSel.value, ed.subs.filter(s => s.stat && s.rolls > 0))
        ed.ratingEl.textContent = rating
        ed.ratingEl.className = 'pieceRating ' + ratingTierClass(rating)
      }

      const ed = buildPieceEditor(item.slot, `Ур. ${item.level}`, () => {
        const piece = pieceOf(ed)
        const updated: RelicItem = {
          ...current,
          slot: piece.slot,
          setId: piece.setId,
          main: piece.main,
          subs: piece.subs.map(s => ({ ...s })),
        }
        current = updated
        relicStore.update(updated)
        store.syncRelicItem(updated)
        updateRating(ed)
      }, () => effectiveKit)

      const tile = ed.card
      tile.classList.add('relicItemCard')
      ed.restore(relicToPiece(item))
      ed.setLocked(false)
      ed.pieceBadgeEl.classList.remove('rarity-5', 'rarity-4', 'rarity-3')
      ed.pieceBadgeEl.classList.add(`rarity-${item.rarity ?? 5}`)
      updateRating(ed)

      const head = tile.querySelector('.pieceHead') as HTMLElement | null
      if (effectiveKit) {
        const badge = charBadge(effectiveKit)
        badge.classList.add('relicOwnerBadge')
        const kitName = KITS.find(k => k.id === effectiveKit)?.name ?? effectiveKit
        badge.dataset.equipped = owner ? 'true' : 'false'
        badge.title = owner ? `Экипировано: ${kitName}` : `Закреплено за: ${kitName}`
        head?.insertBefore(badge, ed.ratingEl)
      }
      const delBtn = el('button', 'relicDelBtn') as HTMLButtonElement
      delBtn.type = 'button'
      delBtn.textContent = '✕'
      delBtn.title = 'Удалить реликвию'
      delBtn.setAttribute('aria-label', 'Удалить реликвию')
      delBtn.onclick = () => {
        store.dropRelic(item.id)
        relicStore.remove(item.id)
        renderList()
      }
      head?.append(delBtn)
      listWrap.append(tile)
    }
  }

  applySavedGenConfig()
  renderList()
  const handle: RelicsPanelHandle = { root, render: () => { renderList() } }
  mounted.set(host, handle)
  return handle
}
