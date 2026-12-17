/**
 * «Реликвии» route under Отряд: Enka UID import, inventory/equipped editor, random generator.
 *
 * Relic data lives in `relicStore`; equipped state is derived from `PartyStore` rows. Editing a
 * relic here syncs every equipped copy back into its party row.
 */
import { KITS } from '@/core/kits'
import { el, fillSelect, STAT_LABELS } from '@/shared/ui'
import {
  RELIC_SETS, PLANAR_SETS, SLOT_MAINS, SUBSTAT_TIERS,
} from '@/core/gear'
import {
  RELIC_SLOTS, SLOT_TITLES, isPlanarSlot, usefulSubstats, recommendedSets, recommendedMains,
  generateRelic, fetchEnkaRelics, relicToPiece, RELIC_TOTAL_ROLLS, distributeUsefulRolls,
  RELIC_MAX_USEFUL_ROLLS_PER_PIECE,
  type RelicItem, type RelicSlot,
} from '@/core/relics'
import { relicStore } from '@/entities/relic'
import { partyStore, type PartyStore } from '@/entities/party'
import { buildPieceEditor, pieceOf } from '@/features/party-editor'
import {
  relicOptions, planarOptions,
} from '@/core/gearOrder'
import { openCharacterPicker, openOverlay, openSetPicker, openSetPickerTabs } from '@/features/party-editor'
import { charBadge, ratingTierClass, statIconUrlForKey, gearIconUrl } from '@/entities/icon'
import { scoreRelic } from '@/core/relicScore'

const SLOT_BTN_LABELS: Record<RelicSlot, string> = {
  head: 'Голова', hands: 'Руки', body: 'Тело', feet: 'Ноги', sphere: 'Сфера', rope: 'Верёвка',
}
const MAIN_BTN_ORDER: RelicSlot[] = ['head', 'hands', 'body', 'feet', 'sphere', 'rope']
const MAX_PIECE_USEFUL_ROLLS = RELIC_MAX_USEFUL_ROLLS_PER_PIECE
const MAX_SET_USEFUL_ROLLS = 50

const clampRolls = (value: unknown, max: number): number => {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0
}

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
  pieceRolls?: number
  setRolls?: number
  /** legacy single roll budget (migrated into pieceRolls/setRolls) */
  usefulRolls?: number
}

interface SavedGenConfig extends KitGenConfig {
  version?: number
  kitId?: string
  slot?: string
  /** last piece-generation set, slot and roll count, shared across characters */
  pieceSet?: string
  pieceRolls?: number
  uid?: string
  setKind?: 'relic' | 'planar'
  /** last set-generator config per character kit id */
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
  const importControls = el('div', 'relicImportControls')
  importControls.append(uidInput, importBtn)
  const importStatus = el('div', 'relicStatus relicImportStatus')
  importStatus.setAttribute('role', 'status')
  importRow.append(importControls, importStatus)
  importCard.append(importTitle, importRow)

  // ---------------------------------------------------------------- generator section
  const genCard = el('section', 'relicSection relicGenSection')
  const genTitle = el('h3', 'relicSectionTitle'); genTitle.textContent = 'Генератор реликвий'
  const genTop = el('div', 'relicGenTop')
  const activeKit = store.active?.slots.find(s => s.kitId)?.kitId
  const defaultKit = savedGen?.kitId && KITS.some(k => k.id === savedGen.kitId)
    ? savedGen.kitId
    : (activeKit || KITS[0]?.id || '')

  const savedSlot = (savedGen?.slot && RELIC_SLOTS.includes(savedGen.slot as RelicSlot) ? savedGen.slot : 'head') as RelicSlot
  const savedPieceSet = typeof savedGen?.pieceSet === 'string'
    && (RELIC_SETS.some(s => s.id === savedGen.pieceSet) || PLANAR_SETS.some(s => s.id === savedGen.pieceSet))
    ? savedGen.pieceSet
    : ''
  const initialRecSets = recommendedSets(defaultKit)
  const initialPieceSet = savedPieceSet || (isPlanarSlot(savedSlot) ? initialRecSets.planar : initialRecSets.relic)
  const genState = {
    kitId: defaultKit,
    relicSet: '',
    planarSet: '',
    pieceSet: initialPieceSet,
    setKind: (savedGen?.setKind === 'planar' ? 'planar' : 'relic') as 'relic' | 'planar',
    mains: {} as Record<RelicSlot, string>,
    useful: new Set<string>(),
    pieceRolls: clampRolls(
      savedGen?.pieceRolls
        ?? savedGen?.byKit?.[defaultKit]?.pieceRolls
        ?? savedGen?.byKit?.[defaultKit]?.usefulRolls
        ?? 2,
      MAX_PIECE_USEFUL_ROLLS,
    ),
    setRolls: 2,
    slot: savedSlot,
  }

  const mkActionField = (label: string, input: HTMLElement, btn: HTMLElement): HTMLElement => {
    const wrap = el('div', 'relicGenActionField')
    const l = el('div', 'relicFieldLabel'); l.textContent = label
    const row = el('div', 'relicGenActionRow')
    row.append(input, btn)
    wrap.append(l, row)
    return wrap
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

  const setEntries: Record<'relic' | 'planar', Array<[string, string]>> = { relic: [], planar: [] }
  const setIcons: Record<'relic' | 'planar', Record<string, string>> = { relic: {}, planar: {} }
  const genSetPicker = el('div', 'relicGenSetPicker')
  const genRelicPicker = el('div', 'dd setPicker relicGenRelicPicker')
  const genPlanarPicker = el('div', 'dd setPicker relicGenPlanarPicker')
  const relicPickBtn = el('button', 'ddBtn setPickerBtn relicSetPickBtn') as HTMLButtonElement
  const planarPickBtn = el('button', 'ddBtn setPickerBtn relicPlanarSetPickBtn') as HTMLButtonElement
  relicPickBtn.type = 'button'
  planarPickBtn.type = 'button'
  genRelicPicker.append(relicPickBtn)
  genPlanarPicker.append(planarPickBtn)
  genSetPicker.append(genRelicPicker, genPlanarPicker)

  const paintPickerButton = (btn: HTMLButtonElement, kind: 'relic' | 'planar', value: string): void => {
    btn.dataset.kind = kind
    btn.dataset.value = value
    btn.classList.toggle('ddNone', !value)
    btn.textContent = ''
    const icon = setIcons[kind][value]
    if (icon) {
      const img = el('img', 'ddOptIcon') as HTMLImageElement
      img.src = icon
      img.alt = ''
      img.width = 32
      img.height = 32
      btn.append(img)
    } else if (value) {
      btn.append(el('span', 'ddOptIcon ddOptIcon-placeholder'))
    }
    const label = el('span', 'ddOptLabel')
    label.textContent = setEntries[kind].find(([id]) => id === value)?.[1] ?? '—'
    btn.append(label)
  }

  function paintSetPickers(): void {
    genSetPicker.dataset.relicSet = genState.relicSet
    genSetPicker.dataset.planarSet = genState.planarSet
    genRelicPicker.dataset.value = genState.relicSet
    genPlanarPicker.dataset.value = genState.planarSet
    paintPickerButton(relicPickBtn, 'relic', genState.relicSet)
    paintPickerButton(planarPickBtn, 'planar', genState.planarSet)
  }

  const fillSetPickers = (kitId: string): void => {
    const relicEntries = relicOptions(kitId).filter(([id]) => !!id)
    const planarEntries = planarOptions(kitId).filter(([id]) => !!id)
    const relicIcons: Record<string, string> = {}
    for (const [id] of relicEntries) { const u = gearIconUrl('relic', id); if (u) relicIcons[id] = u }
    const planarIcons: Record<string, string> = {}
    for (const [id] of planarEntries) { const u = gearIconUrl('planar', id); if (u) planarIcons[id] = u }
    setEntries.relic = relicEntries
    setEntries.planar = planarEntries
    setIcons.relic = relicIcons
    setIcons.planar = planarIcons
    paintSetPickers()
  }
  relicPickBtn.onclick = async () => {
    const id = await openSetPicker({ kind: 'relic', current: genState.relicSet, entries: setEntries.relic })
    if (!id) return
    genState.relicSet = id
    paintSetPickers()
    saveGen()
  }
  planarPickBtn.onclick = async () => {
    const id = await openSetPicker({ kind: 'planar', current: genState.planarSet, entries: setEntries.planar })
    if (!id) return
    genState.planarSet = id
    paintSetPickers()
    saveGen()
  }
  genTop.append(charBtn, genSetPicker)

  const mainsWrap = el('div', 'relicMainsGrid')
  const mainBtns = {} as Record<RelicSlot, HTMLButtonElement>
  const paintMainButton = (btn: HTMLButtonElement, slot: RelicSlot): void => {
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
  function paintMainBtn(slot: RelicSlot): void {
    const btn = mainBtns[slot]
    if (btn) paintMainButton(btn, slot)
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

  const statToggles = new Map<string, HTMLButtonElement>()
  const pieceStatToggles = new Map<string, HTMLButtonElement>()
  const syncUsefulToggles = (): void => {
    for (const [stat, btn] of [...statToggles, ...pieceStatToggles]) {
      btn.classList.toggle('active', genState.useful.has(stat))
    }
  }
  const makeUsefulRow = (target: Map<string, HTMLButtonElement>, cls: string): HTMLElement => {
    const wrap = el('div', `relicUsefulStats ${cls}`)
    for (const stat of Object.keys(SUBSTAT_TIERS)) {
      const b = el('button', 'relicStatToggle') as HTMLButtonElement
      b.type = 'button'
      b.dataset.stat = stat
      b.textContent = STAT_LABELS[stat] ?? stat
      b.onclick = () => {
        if (genState.useful.has(stat)) genState.useful.delete(stat)
        else genState.useful.add(stat)
        syncUsefulToggles()
        saveGen()
      }
      target.set(stat, b)
      wrap.append(b)
    }
    return wrap
  }
  const usefulWrap = makeUsefulRow(statToggles, 'relicSetUsefulStats')
  const pieceUsefulWrap = makeUsefulRow(pieceStatToggles, 'relicPieceUsefulStats')

  const setRollsInp = el('input', 'relicSetRollsInput') as HTMLInputElement
  setRollsInp.type = 'number'
  setRollsInp.min = '0'
  setRollsInp.max = String(MAX_SET_USEFUL_ROLLS)
  setRollsInp.value = '2'
  setRollsInp.title = `Число полезных роллов на весь сет (до ${MAX_SET_USEFUL_ROLLS})`

  const rollsInp = el('input', 'relicRollsInput relicPieceRollsInput') as HTMLInputElement
  rollsInp.type = 'number'
  rollsInp.min = '0'
  rollsInp.max = String(MAX_PIECE_USEFUL_ROLLS)
  rollsInp.value = '2'
  rollsInp.title = `Число полезных роллов на одну часть (до ${MAX_PIECE_USEFUL_ROLLS})`

  const slotSel = el('select', 'relicGenSlot') as HTMLSelectElement
  const pieceSetPicker = el('div', 'dd setPicker relicPieceSetPicker')
  const piecePickBtn = el('button', 'ddBtn setPickerBtn relicPieceSetPickBtn') as HTMLButtonElement
  piecePickBtn.type = 'button'
  pieceSetPicker.append(piecePickBtn)

  const pieceSetKind = (): 'relic' | 'planar' =>
    PLANAR_SETS.some(s => s.id === genState.pieceSet) ? 'planar' : 'relic'

  const refreshPieceSlots = (): void => {
    const planar = pieceSetKind() === 'planar'
    const allowed = RELIC_SLOTS.filter(s => isPlanarSlot(s) === planar)
    fillSelect(slotSel, allowed.map(s => [s, SLOT_TITLES[s]] as [string, string]))
    if (!allowed.includes(genState.slot)) genState.slot = allowed[0] ?? 'head'
    slotSel.value = genState.slot
  }
  const paintPieceSetPicker = (): void => {
    const kind = pieceSetKind()
    pieceSetPicker.dataset.kind = kind
    pieceSetPicker.dataset.value = genState.pieceSet
    paintPickerButton(piecePickBtn, kind, genState.pieceSet)
  }
  piecePickBtn.onclick = async () => {
    const kind = pieceSetKind()
    const res = await openSetPickerTabs([
      { kind: 'relic', title: 'ВЫБОР СЕТА РЕЛИКВИЙ', label: 'Реликвии', current: kind === 'relic' ? genState.pieceSet : '', entries: setEntries.relic },
      { kind: 'planar', title: 'ВЫБОР ПЛАНАРНОГО СЕТА', label: 'Планары', current: kind === 'planar' ? genState.pieceSet : '', entries: setEntries.planar },
    ], kind)
    if (!res) return
    genState.pieceSet = res.id
    refreshPieceSlots()
    paintPieceSetPicker()
    paintPieceMain()
    saveGen()
  }

  const pieceMainBtn = el('button', 'relicMainBtn relicPieceMainBtn') as HTMLButtonElement
  pieceMainBtn.type = 'button'
  const paintPieceMain = (): void => {
    pieceMainBtn.dataset.slot = genState.slot
    paintMainButton(pieceMainBtn, genState.slot)
  }
  pieceMainBtn.onclick = async () => {
    const chosen = await openMainStatPicker(genState.slot, genState.mains[genState.slot] ?? '')
    if (chosen === null) return
    genState.mains[genState.slot] = chosen
    paintMainBtn(genState.slot)
    paintPieceMain()
    saveGen()
  }

  const genSetBtn = el('button', 'relicBtn relgenSetBtn') as HTMLButtonElement
  genSetBtn.type = 'button'
  genSetBtn.textContent = 'Сгенерировать сет'
  const genPieceBtn = el('button', 'relicBtn relgenPieceBtn') as HTMLButtonElement
  genPieceBtn.type = 'button'
  genPieceBtn.textContent = 'Сгенерировать часть'
  const genStatus = el('div', 'relicStatus')

  const currentKitConfig = (): KitGenConfig => ({
    relicSet: genState.relicSet,
    planarSet: genState.planarSet,
    mains: { ...genState.mains },
    useful: [...genState.useful],
    setRolls: genState.setRolls,
  })

  function saveGen(): void {
    try {
      const current = currentKitConfig()
      savedByKit[genState.kitId] = current
      const config: SavedGenConfig = {
        version: 5,
        kitId: genState.kitId,
        slot: genState.slot,
        pieceSet: genState.pieceSet,
        pieceRolls: genState.pieceRolls,
        setKind: genState.setKind,
        uid: uidInput.value,
        byKit: savedByKit,
      }
      globalThis.localStorage?.setItem(RELIC_GEN_KEY, JSON.stringify(config))
    } catch { /* storage unavailable */ }
  }

  const paintGenConfig = (): void => {
    paintCharBtn()
    paintSetPickers()
    refreshPieceSlots()
    paintPieceSetPicker()
    for (const slot of RELIC_SLOTS) paintMainBtn(slot)
    syncUsefulToggles()
    rollsInp.value = String(genState.pieceRolls)
    setRollsInp.value = String(genState.setRolls)
    paintPieceMain()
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
    const legacyRolls = remembered && typeof remembered.usefulRolls === 'number'
      ? remembered.usefulRolls : undefined
    genState.setRolls = clampRolls(
      remembered?.setRolls ?? legacyRolls ?? 2,
      MAX_SET_USEFUL_ROLLS,
    )
    fillSetPickers(kitId)
    paintGenConfig()

  }

  const applySavedGenConfig = (): void => {
    fillKitConfig(defaultKit)
  }

  const genColumns = el('div', 'relicGenColumns')
  const genSetPane = el('div', 'relicGenPane relicGenSetPane')
  const genPiecePane = el('div', 'relicGenPane relicGenPiecePane')
  const genSetTop = el('div', 'relicGenSetTop')
  genSetTop.append(genTop, mainsWrap)
  const setActions = mkActionField('Полезные роллы для сета', setRollsInp, genSetBtn)
  genSetPane.append(genSetTop, usefulWrap, setActions)
  const pieceActions = el('div', 'relicGenPieceControls')
  const pieceTop = el('div', 'relicGenPieceTop')
  slotSel.setAttribute('aria-label', 'Часть')
  pieceTop.append(slotSel, pieceMainBtn)
  const pieceBottom = mkActionField('Полезные роллы для части', rollsInp, genPieceBtn)
  pieceActions.append(pieceTop, pieceSetPicker, pieceUsefulWrap, pieceBottom)
  genPiecePane.append(pieceActions)
  genColumns.append(genSetPane, genPiecePane)
  genCard.append(genTitle, genColumns, genStatus)

  // ---------------------------------------------------------------- inventory list
  const listTitle = el('h3', 'relicSectionTitle'); listTitle.textContent = 'Инвентарь и экипированные реликвии'
  const setFilterWrap = el('div', 'relicSetFilter')
  const charSidebar = el('aside', 'relicCharSidebar')
  const listWrap = el('div', 'relicList')
  const inventoryCard = el('section', 'relicSection relicInventorySection')
  inventoryCard.append(listTitle, setFilterWrap, listWrap)
  const inventoryLayout = el('div', 'relicInventoryLayout')
  inventoryLayout.append(charSidebar, inventoryCard)
  root.append(importCard, genCard, inventoryLayout)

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
    const slots = single ? [genState.slot] : RELIC_SLOTS
    const usefulStats = [...genState.useful]
    const configs = slots.map(slot => ({
      kitId: genState.kitId,
      slot,
      setId: single
        ? genState.pieceSet
        : (isPlanarSlot(slot) ? genState.planarSet : genState.relicSet),
      main: genState.mains[slot],
      usefulStats,
    }))
    const allocation = single
      ? [clampRolls(genState.pieceRolls, MAX_PIECE_USEFUL_ROLLS)]
      : distributeUsefulRolls(
        clampRolls(genState.setRolls, MAX_SET_USEFUL_ROLLS),
        configs.map(c => ({ usefulStats, main: c.main ?? '', maxUseful: RELIC_TOTAL_ROLLS })),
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
        maxUsefulPerPiece: single ? MAX_PIECE_USEFUL_ROLLS : RELIC_TOTAL_ROLLS,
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
    savedByKit[genState.kitId] = currentKitConfig()
    fillKitConfig(chosen)
    saveGen()
  }
  setRollsInp.oninput = () => {
    genState.setRolls = clampRolls(setRollsInp.value, MAX_SET_USEFUL_ROLLS)
    if (Number(setRollsInp.value) > MAX_SET_USEFUL_ROLLS) setRollsInp.value = String(genState.setRolls)
    saveGen()
  }
  setRollsInp.onchange = () => {
    genState.setRolls = clampRolls(setRollsInp.value, MAX_SET_USEFUL_ROLLS)
    setRollsInp.value = String(genState.setRolls)
    saveGen()
  }
  rollsInp.oninput = () => {
    genState.pieceRolls = clampRolls(rollsInp.value, MAX_PIECE_USEFUL_ROLLS)
    if (Number(rollsInp.value) > MAX_PIECE_USEFUL_ROLLS) rollsInp.value = String(genState.pieceRolls)
    saveGen()
  }
  rollsInp.onchange = () => {
    genState.pieceRolls = clampRolls(rollsInp.value, MAX_PIECE_USEFUL_ROLLS)
    rollsInp.value = String(genState.pieceRolls)
    saveGen()
  }
  slotSel.onchange = () => { genState.slot = slotSel.value as RelicSlot; paintPieceMain(); saveGen() }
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
  const selectedSets = new Set<string>()
  let selectedKit = ''

  const setDisplayName = (setId: string): string => {
    if (!setId) return 'Без сета'
    return RELIC_SETS.find(s => s.id === setId)?.name
      ?? PLANAR_SETS.find(s => s.id === setId)?.name
      ?? setId
  }
  const setKindFor = (setId: string, items: readonly RelicItem[]): 'relic' | 'planar' => {
    if (RELIC_SETS.some(s => s.id === setId)) return 'relic'
    if (PLANAR_SETS.some(s => s.id === setId)) return 'planar'
    return items.some(i => i.setId === setId && isPlanarSlot(i.slot)) ? 'planar' : 'relic'
  }

  renderList = () => {
    const allItems = [...relicStore.all]
    const equipped = store.equippedByRelic()
    const ownerKitOf = (item: RelicItem): string => equipped.get(item.id)?.kitId || item.ownerKitId || ''
    const newestFirst = [...allItems].reverse()

    const countByKit = new Map<string, number>()
    for (const item of allItems) {
      const kit = ownerKitOf(item)
      if (kit) countByKit.set(kit, (countByKit.get(kit) ?? 0) + 1)
    }
    if (selectedKit && !(countByKit.get(selectedKit) ?? 0)) selectedKit = ''

    // Top set filter: one toggle per present set, newest sets first.
    const presentSets: string[] = []
    const seenSets = new Set<string>()
    for (const item of newestFirst) {
      if (seenSets.has(item.setId)) continue
      seenSets.add(item.setId)
      presentSets.push(item.setId)
    }
    for (const id of [...selectedSets]) if (!seenSets.has(id)) selectedSets.delete(id)

    // Top set filter: one button opening a checkbox list of the present sets.
    setFilterWrap.innerHTML = ''
    const filterBtn = el('button', 'relicSetFilterToggle' + (selectedSets.size ? ' active' : '')) as HTMLButtonElement
    filterBtn.type = 'button'
    filterBtn.setAttribute('aria-pressed', selectedSets.size ? 'true' : 'false')
    filterBtn.textContent = selectedSets.size ? `✓ Сеты: ${selectedSets.size}` : 'Все сеты'
    filterBtn.title = selectedSets.size
      ? [...selectedSets].map(setDisplayName).join(', ')
      : 'Фильтр по сетам'
    filterBtn.onclick = () => {
      const ov = openOverlay('ФИЛЬТР ПО СЕТАМ', () => {}, filterBtn)
      ov.root.classList.add('relicSetFilterOverlay')
      const list = el('div', 'relicSetFilterList')
      ov.body.append(list)
      for (const setId of presentSets) {
        const option = el('label', 'relicSetFilterOption')
        const cb = el('input', 'relicSetFilterCheckbox') as HTMLInputElement
        cb.type = 'checkbox'
        cb.dataset.setId = setId
        cb.checked = selectedSets.has(setId)
        const iconUrl = gearIconUrl(setKindFor(setId, allItems), setId)
        if (iconUrl) {
          const img = el('img', 'relicSetFilterIcon') as HTMLImageElement
          img.src = iconUrl
          img.alt = ''
          option.append(img)
        }
        const name = el('span', 'relicSetFilterOptionName')
        name.textContent = setDisplayName(setId)
        cb.onchange = () => {
          if (cb.checked) selectedSets.add(setId)
          else selectedSets.delete(setId)
          renderList()
        }
        option.append(cb, name)
        list.append(option)
      }
    }
    setFilterWrap.append(filterBtn)

    // Left character rail: every character, clickable ones with gear sorted first.
    charSidebar.innerHTML = ''
    const withGear = KITS.filter(k => (countByKit.get(k.id) ?? 0) > 0)
    const withoutGear = KITS.filter(k => !(countByKit.get(k.id) ?? 0))
    for (const kit of [...withGear, ...withoutGear]) {
      const count = countByKit.get(kit.id) ?? 0
      const hasGear = count > 0
      const btn = el('button', 'relicCharBtn' + (hasGear ? ' hasGear' : ' empty') + (selectedKit === kit.id ? ' active' : '')) as HTMLButtonElement
      btn.type = 'button'
      btn.dataset.kitId = kit.id
      btn.disabled = !hasGear
      btn.setAttribute('aria-pressed', selectedKit === kit.id ? 'true' : 'false')
      btn.setAttribute('aria-label', hasGear ? `${kit.name} (${count})` : `${kit.name}: нет экипировки`)
      const badge = charBadge(kit.id)
      badge.classList.add('relicCharBadge')
      btn.append(badge)
      btn.title = hasGear ? `${kit.name} (${count})` : `${kit.name}: нет экипировки`
      if (hasGear) {
        btn.onclick = () => {
          selectedKit = selectedKit === kit.id ? '' : kit.id
          renderList()
        }
      }
      charSidebar.append(btn)
    }

    listWrap.innerHTML = ''
    if (!allItems.length) {
      const empty = el('div', 'relicEmpty')
      empty.textContent = 'Инвентарь пуст. Импортируйте реликвии по UID или сгенерируйте их.'
      listWrap.append(empty)
      return
    }
    let items = newestFirst
    if (selectedSets.size) items = items.filter(i => selectedSets.has(i.setId))
    if (selectedKit) items = items.filter(i => ownerKitOf(i) === selectedKit)
    if (!items.length) {
      const empty = el('div', 'relicEmpty')
      empty.textContent = 'Нет экипировки по выбранным фильтрам.'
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
        ed.card.dataset.setId = piece.setId
        updateRating(ed)
      }, () => effectiveKit)

      const tile = ed.card
      tile.classList.add('relicItemCard')
      tile.dataset.relicId = item.id
      tile.dataset.setId = item.setId
      if (effectiveKit) tile.dataset.ownerKitId = effectiveKit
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
