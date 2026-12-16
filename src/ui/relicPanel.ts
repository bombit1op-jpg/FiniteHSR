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
  generateRelic, fetchEnkaRelics, relicToPiece, type RelicItem, type RelicSlot,
} from '../core/relics'
import { relicStore } from './relicStore'
import { partyStore } from './partyPanel'
import type { PartyStore } from './partyStore'
import { buildPieceEditor, pieceOf } from './team'
import { charBadge, ratingTierClass } from './icons'
import { scoreRelic } from '../core/relicScore'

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

  const charSel = el('select', 'relicGenChar') as HTMLSelectElement
  fillSelect(charSel, KITS.map(k => [k.id, k.name] as [string, string]))
  const defaultKit = store.active?.slots.find(s => s.kitId)?.kitId || KITS[0]?.id || ''
  charSel.value = defaultKit

  const relicSetSel = el('select', 'relicGenSet') as HTMLSelectElement
  fillSelect(relicSetSel, RELIC_SETS.map(s => [s.id, s.name] as [string, string]))
  const planarSetSel = el('select', 'relicGenPlanarSet') as HTMLSelectElement
  fillSelect(planarSetSel, PLANAR_SETS.map(s => [s.id, s.name] as [string, string]))

  const mkField = (label: string, control: HTMLElement): HTMLElement => {
    const l = el('label', 'relicField')
    const s = el('span', 'relicFieldLabel'); s.textContent = label
    l.append(s, control)
    return l
  }
  genTop.append(
    mkField('Персонаж', charSel),
    mkField('Сет реликвий', relicSetSel),
    mkField('Планарный сет', planarSetSel),
  )

  const mainsWrap = el('div', 'relicMainsGrid')
  const mainSels = {} as Record<RelicSlot, HTMLSelectElement>
  for (const slot of RELIC_SLOTS) {
    const sel = el('select', 'relicMainSelect') as HTMLSelectElement
    sel.dataset.slot = slot
    fillSelect(sel, SLOT_MAINS[slot].map(m => [m, STAT_LABELS[m] ?? m] as [string, string]))
    if (slot === 'head' || slot === 'hands') sel.disabled = true
    mainSels[slot] = sel
    mainsWrap.append(mkField(SLOT_TITLES[slot], sel))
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
    }
    statToggles.set(stat, b)
    usefulWrap.append(b)
  }

  const rollsInp = el('input', 'relicRollsInput') as HTMLInputElement
  rollsInp.type = 'number'
  rollsInp.min = '0'
  rollsInp.max = '6'
  rollsInp.value = '2'
  rollsInp.title = 'Число полезных роллов на одну реликвию (0–6)'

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

  const genState = {
    kitId: defaultKit,
    relicSet: '',
    planarSet: '',
    mains: {} as Record<RelicSlot, string>,
    useful: new Set<string>(),
    usefulRolls: 2,
  }

  const paintGenConfig = (): void => {
    relicSetSel.value = genState.relicSet
    planarSetSel.value = genState.planarSet
    for (const slot of RELIC_SLOTS) {
      const sel = mainSels[slot]
      const main = genState.mains[slot] ?? ''
      if (SLOT_MAINS[slot].includes(main)) sel.value = main
    }
    for (const [stat, b] of statToggles) b.classList.toggle('active', genState.useful.has(stat))
    rollsInp.value = String(genState.usefulRolls)
  }

  const fillKitConfig = (kitId: string): void => {
    const sets = recommendedSets(kitId)
    genState.kitId = kitId
    genState.relicSet = sets.relic
    genState.planarSet = sets.planar
    genState.mains = recommendedMains(kitId)
    genState.useful = new Set(usefulSubstats(kitId))
    paintGenConfig()
  }

  const genBottom = el('div', 'relicGenBottom')
  genBottom.append(
    mkField('Полезные роллы', rollsInp),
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
      const row = store.findRowForKit(kitId)
      if (!row) break
      const pieces = row.pieces ?? []
      const occupied = (pieces.length > 0 && pieces.some(p => p.slot === item.slot && !!p.setId))
        || (pieces.length === 0 && (() => {
          const planar = isPlanarSlot(item.slot)
          const setId = planar ? row.planar : (item.slot === 'head' || item.slot === 'hands' ? row.relic1 : row.relic2)
          return !!setId
        })())
      if (occupied) continue
      store.equipRelic(row.id, item)
      equipped++
    }
    return equipped
  }

  const runGenerate = (single: boolean): void => {
    const slots = single ? [slotSel.value as RelicSlot] : RELIC_SLOTS
    const usefulRolls = Math.max(0, Math.min(6, Math.floor(Number(rollsInp.value) || 0)))
    const items = slots.map(slot => generateRelic({
      kitId: genState.kitId,
      slot,
      setId: isPlanarSlot(slot) ? genState.planarSet : genState.relicSet,
      main: genState.mains[slot],
      usefulStats: [...genState.useful],
      usefulRolls,
    }))
    const added = relicStore.addMany(items)
    const equipped = equipGenerated(genState.kitId, added)
    setStatus(genStatus, `Создано: ${added.length}, экипировано: ${equipped}, в инвентаре: ${added.length - equipped}`)
    renderList()
  }

  charSel.onchange = () => { fillKitConfig(charSel.value) }
  relicSetSel.onchange = () => { genState.relicSet = relicSetSel.value }
  planarSetSel.onchange = () => { genState.planarSet = planarSetSel.value }
  for (const slot of RELIC_SLOTS) {
    mainSels[slot].onchange = () => { genState.mains[slot] = mainSels[slot].value }
  }
  rollsInp.oninput = () => {
    genState.usefulRolls = Math.max(0, Math.min(6, Math.floor(Number(rollsInp.value) || 0)))
  }
  genSetBtn.onclick = () => runGenerate(false)
  genPieceBtn.onclick = () => runGenerate(true)

  importBtn.onclick = async () => {
    const uid = uidInput.value.trim()
    if (!uid) { setStatus(importStatus, 'Введите UID.', 'error'); return }
    importBtn.disabled = true
    setStatus(importStatus, 'Загрузка данных из Enka…')
    try {
      const { items, characters } = await fetchEnkaRelics(uid)
      const added = relicStore.addImported(items)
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

      const meta = el('div', 'relicItemMeta')
      const ed = buildPieceEditor(item.slot, SLOT_TITLES[item.slot], () => {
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
        meta.textContent = `${RELIC_SETS.find(s => s.id === updated.setId)?.name ?? PLANAR_SETS.find(s => s.id === updated.setId)?.name ?? updated.setId} · ур. ${updated.level}`
      }, () => effectiveKit)

      const tile = ed.card
      tile.classList.add('relicItemCard')
      ed.restore(relicToPiece(item))
      ed.setLocked(false)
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
      head?.prepend(delBtn)

      const metaText = `${RELIC_SETS.find(s => s.id === item.setId)?.name ?? PLANAR_SETS.find(s => s.id === item.setId)?.name ?? item.setId} · ур. ${item.level}`
      meta.textContent = metaText
      const status = el('div', 'relicEquipStatus')
      if (owner) {
        const kitName = KITS.find(k => k.id === owner.kitId)?.name ?? owner.kitId
        status.textContent = `Экипировано: ${kitName}`
        status.dataset.equipped = 'true'
      } else if (item.ownerKitId) {
        const kitName = KITS.find(k => k.id === item.ownerKitId)?.name ?? item.ownerKitId
        status.textContent = `Закреплено за: ${kitName}`
      } else {
        status.textContent = 'В инвентаре'
      }
      tile.append(meta, status)
      listWrap.append(tile)
    }
  }

  fillKitConfig(defaultKit)
  renderList()
  const handle: RelicsPanelHandle = { root, render: () => { renderList() } }
  mounted.set(host, handle)
  return handle
}
