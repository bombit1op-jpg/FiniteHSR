/**
 * Slot-filtered relic picker opened from a party card piece icon.
 *
 * Lists inventory relics for the requested slot in a compact rating-aware grid: unequipped relics
 * first, an inline character rail (like the Relics tab), modal checkbox filters for set / main
 * stat / substat, and the character's scoreRelic rating badge (same rating the Relics screen uses).
 */
import { el, STAT_LABELS } from '@/shared/ui'
import { openOverlay } from '@/features/party-editor'
import { pieceBadge, charBadge, statIconUrlForKey, ratingTierClass, iconNode, gearIconUrl, elemIconUrl, pathIconUrl } from '@/entities/icon'
import { ELEMS } from '@/core/enemy'
import { substatValue, RELIC_MAIN_VALUES, SPHERE_DMG_MAIN, RELIC_SETS, PLANAR_SETS } from '@/core/gear'
import { SLOT_TITLES, type RelicSlot, type RelicItem } from '@/core/relics'
import { scoreRelic } from '@/core/relicScore'
import { KITS, KIT_PATH } from '@/core/kits'
import { relicStore as defaultRelicStore, type RelicStore } from '@/entities/relic'
import type { PartyStore } from '@/entities/party'
import { fmtStatVal } from '@/shared/lib'
import { sortStats, statOrderRank } from '@/core/statOrder'
import { setEffectEntries } from '@/core/setEffects'

export interface RelicPickerOptions {
  slot: RelicSlot
  currentId?: string
  store: PartyStore
  relicStore?: RelicStore
  /** character whose build the rating is computed for (falls back to owner/pin) */
  kitId?: string
}

export function openRelicPicker(opts: RelicPickerOptions): Promise<string | null> {
  const rstore = opts.relicStore ?? defaultRelicStore
  let resolve!: (v: string | null) => void
  const promise = new Promise<string | null>(r => { resolve = r })
  const title = `ВЫБОР РЕЛИКВИИ — ${SLOT_TITLES[opts.slot].toUpperCase()}`
  const ov = openOverlay(title, () => resolve(null))
  ov.root.classList.add('relicPickerOverlay')
  // Taller modal: fit at least two full rows of relic cards.
  const pickerPanel = ov.root.querySelector<HTMLElement>('.pickerPanel')
  if (pickerPanel) {
    pickerPanel.style.height = 'min(92vh, 900px)'
    pickerPanel.style.maxHeight = '92vh'
  }

  const items = rstore.bySlot(opts.slot)
  const equipped = opts.store.equippedByRelic()
  const planar = opts.slot === 'sphere' || opts.slot === 'rope'
  const setPool = planar ? PLANAR_SETS : RELIC_SETS
  const kitName = (kitId: string): string => KITS.find(k => k.id === kitId)?.name ?? kitId
  const setDisplay = (setId: string): string => setPool.find(s => s.id === setId)?.name ?? setId
  const ownerKitOf = (item: RelicItem): string => equipped.get(item.id)?.kitId || item.ownerKitId || ''
  const ratingOf = (item: RelicItem): { rating: string; pct: number } => {
    const slug = opts.kitId || ownerKitOf(item)
    if (!slug) return { rating: '?', pct: 0 }
    const { rating, pct } = scoreRelic(slug, item.slot, item.main, item.subs.filter(s => s.stat && s.rolls > 0))
    return { rating, pct }
  }

  // Deterministic base order: unequipped first, then better rating, then higher level.
  const sorted = items
    .map(item => ({ item, rating: ratingOf(item), isEquipped: !!equipped.get(item.id) }))
    .sort((a, b) =>
      Number(a.isEquipped) - Number(b.isEquipped)
      || b.rating.pct - a.rating.pct
      || (b.item.level ?? 0) - (a.item.level ?? 0))

  // --- filter state ---
  const selSets = new Set<string>()
  const selKits = new Set<string>()
  const selMains = new Set<string>()
  const selSubs = new Set<string>()
  const charFilterElems = new Set<string>()
  const charFilterPaths = new Set<string>()
  const charElemOf = (kitId: string): string => KITS.find(k => k.id === kitId)?.elem ?? ''
  const charPathOf = (kitId: string): string => KIT_PATH[kitId] ?? ''
  const appendPctText = (parent: HTMLElement, text: string): void => {
    for (const part of text.split(/(\d+(?:\.\d+)?%)/g)) {
      if (!part) continue
      if (/^\d+(?:\.\d+)?%$/.test(part)) {
        const span = el('span', 'pickSetPct')
        span.textContent = part
        parent.append(span)
      } else parent.append(document.createTextNode(part))
    }
  }

  const presentSets: string[] = []
  const presentMains: string[] = []
  const presentSubs: string[] = []
  const ownerCounts = new Map<string, number>()
  const seenSet = new Set<string>(), seenMain = new Set<string>(), seenSub = new Set<string>()
  for (const item of items) {
    if (!seenSet.has(item.setId)) { seenSet.add(item.setId); presentSets.push(item.setId) }
    if (!seenMain.has(item.main)) { seenMain.add(item.main); presentMains.push(item.main) }
    for (const s of item.subs) {
      if (!s.stat) continue
      if (!seenSub.has(s.stat)) { seenSub.add(s.stat); presentSubs.push(s.stat) }
    }
    const kit = ownerKitOf(item)
    if (kit) ownerCounts.set(kit, (ownerCounts.get(kit) ?? 0) + 1)
  }
  const hasFree = items.some(i => !ownerKitOf(i))

  // --- toolbar: clear + compact modal filter buttons; character rail sits on the left ---
  const layout = el('div', 'relicPickLayout')
  const charRail = el('aside', 'relicCharSidebar relicPickCharRail')
  const mainCol = el('div', 'relicPickMain')
  const toolbar = el('div', 'relicPickToolbar')
  const clear = el('button', 'relicPickClear') as HTMLButtonElement
  clear.type = 'button'
  clear.dataset.relicClear = ''
  clear.title = 'Снять экипированную реликвию'
  clear.textContent = '✕ Снять реликвию'
  clear.onclick = () => { ov.close(); resolve('') }
  toolbar.append(clear)

  const filterRow = el('div', 'relicPickFilters')
  const setBtn = el('button', 'relicSetFilterToggle relicPickFilterBtn') as HTMLButtonElement
  setBtn.type = 'button'
  const mainBtn = el('button', 'relicSetFilterToggle relicPickFilterBtn') as HTMLButtonElement
  mainBtn.type = 'button'
  const subBtn = el('button', 'relicSetFilterToggle relicPickFilterBtn') as HTMLButtonElement
  subBtn.type = 'button'
  filterRow.append(setBtn, mainBtn, subBtn)
  toolbar.append(filterRow)

  interface FilterOption { key: string; label: string; icon?: string }
  const statIcon = (stat: string): string | undefined => statIconUrlForKey(stat)
  const openFilterModal = (
    modalTitle: string,
    options: FilterOption[],
    selected: Set<string>,
    _anchor: HTMLButtonElement,
  ): void => {
    const fov = openOverlay(modalTitle, () => {})
    fov.root.classList.add('relicPickFilterOverlay')
    const list = el('div', 'relicPickFilterList')
    fov.body.append(list)
    if (!options.length) {
      const empty = el('div', 'relicPickEmpty')
      empty.textContent = 'Нет доступных значений.'
      list.append(empty)
      return
    }
    for (const option of options) {
      const row = el('label', 'relicPickFilterOption')
      const cb = el('input', 'relicPickFilterCheckbox') as HTMLInputElement
      cb.type = 'checkbox'
      cb.dataset.filterKey = option.key
      cb.checked = selected.has(option.key)
      const icon = el('span', 'relicPickFilterIcon')
      if (option.icon) {
        icon.append(iconNode(option.icon, option.label, {
          cls: 'relicPickFilterIconImg', size: 22, fit: 'contain',
          fallbackText: option.label.charAt(0), tint: '#7fb3ff', title: option.label,
        }))
      }
      const nameEl = el('span', 'relicPickFilterName')
      nameEl.textContent = option.label
      cb.onchange = () => {
        if (cb.checked) selected.add(option.key)
        else selected.delete(option.key)
        paint()
      }
      row.append(cb, icon, nameEl)
      list.append(row)
    }
  }

  setBtn.onclick = () => {
    const fov = openOverlay('ФИЛЬТР ПО СЕТАМ', () => {})
    fov.root.classList.add('relicPickFilterOverlay', 'relicSetFilterCardsOverlay')
    const list = el('div', 'relicSetFilterList')
    fov.body.append(list)
    for (const setId of presentSets) {
      const option = el('label', 'pickSetCard relicSetFilterOption')
      const cb = el('input', 'relicPickFilterCheckbox relicSetFilterCheckbox') as HTMLInputElement
      cb.type = 'checkbox'
      cb.dataset.filterKey = setId
      cb.checked = selSets.has(setId)
      const icon = iconNode(gearIconUrl(planar ? 'planar' : 'relic', setId), setDisplay(setId), {
        cls: 'gearIcon', size: 64, fit: 'contain',
        fallbackText: setDisplay(setId).charAt(0), tint: '#7fb3ff', title: '',
      })
      const name = el('div', 'pickSetName')
      name.textContent = setDisplay(setId)
      const effects = el('div', 'pickSetEffects')
      for (const line of setEffectEntries(setId)) {
        const eff = el('div', 'pickSetEffect')
        eff.append(document.createTextNode(`${line.pieces}pc: `))
        appendPctText(eff, line.text)
        effects.append(eff)
      }
      option.append(cb, icon, name, effects)
      cb.onchange = () => {
        if (cb.checked) selSets.add(setId)
        else selSets.delete(setId)
        paint()
      }
      list.append(option)
    }
  }
  const kitEntries: FilterOption[] = []
  if (hasFree) kitEntries.push({ key: '__free', label: 'Без персонажа' })
  for (const [kid] of [...ownerCounts.entries()].sort((a, b) => kitName(a[0]).localeCompare(kitName(b[0])))) {
    kitEntries.push({ key: kid, label: kitName(kid) })
  }
  {
    const charFilters = el('div', 'relicCharFilters')
    let repaintChars = (): void => {}
    const elemRow = el('div', 'relicIconFilterRow')
    for (const elem of ELEMS) {
      const btn = el('button', 'relicFilterIconBtn' + (charFilterElems.has(elem) ? ' active' : '')) as HTMLButtonElement
      btn.type = 'button'
      btn.title = elem
      btn.dataset.elem = elem
      btn.append(iconNode(elemIconUrl(elem), elem, { cls: 'relicFilterIconImg', size: 16, fit: 'contain', fallbackText: elem[0] ?? '?', tint: '#7fb3ff', title: elem }))
      btn.onclick = () => {
        if (charFilterElems.has(elem)) charFilterElems.delete(elem)
        else charFilterElems.add(elem)
        btn.classList.toggle('active', charFilterElems.has(elem))
        repaintChars()
      }
      elemRow.append(btn)
    }
    const pathRow = el('div', 'relicIconFilterRow')
    const paths = [...new Set(kitEntries.filter(e => e.key !== '__free').map(e => charPathOf(e.key)))].filter(Boolean).sort()
    for (const path of paths) {
      const btn = el('button', 'relicFilterIconBtn' + (charFilterPaths.has(path) ? ' active' : '')) as HTMLButtonElement
      btn.type = 'button'
      btn.title = path
      btn.dataset.path = path
      btn.append(iconNode(pathIconUrl(path), path, { cls: 'relicFilterIconImg', size: 16, fit: 'contain', fallbackText: path[0] ?? '?', tint: '#7fb3ff', title: path }))
      btn.onclick = () => {
        if (charFilterPaths.has(path)) charFilterPaths.delete(path)
        else charFilterPaths.add(path)
        btn.classList.toggle('active', charFilterPaths.has(path))
        repaintChars()
      }
      pathRow.append(btn)
    }
    charFilters.append(elemRow, pathRow)
    charRail.append(charFilters)
    const charButtons: Array<{ option: FilterOption; btn: HTMLButtonElement }> = []
    for (const option of kitEntries) {
      const btn = el('button', 'relicCharBtn relicPickCharBtn' + (selKits.has(option.key) ? ' active' : '')) as HTMLButtonElement
      btn.type = 'button'
      btn.title = option.label
      btn.dataset.kitId = option.key
      btn.setAttribute('aria-label', option.label)
      btn.setAttribute('aria-pressed', selKits.has(option.key) ? 'true' : 'false')
      if (option.key === '__free') {
        const free = el('span', 'relicPickCharFree')
        free.textContent = '∅'
        btn.append(free)
      } else {
        const badge = charBadge(option.key)
        badge.classList.add('relicCharBadge')
        btn.append(badge)
      }
      btn.onclick = () => {
        if (selKits.has(option.key)) selKits.delete(option.key)
        else selKits.add(option.key)
        btn.classList.toggle('active', selKits.has(option.key))
        btn.setAttribute('aria-pressed', selKits.has(option.key) ? 'true' : 'false')
        paint()
      }
      charButtons.push({ option, btn })
      charRail.append(btn)
    }
    repaintChars = (): void => {
      for (const { option, btn } of charButtons) {
        if (option.key === '__free') {
          btn.style.display = charFilterElems.size || charFilterPaths.size ? 'none' : ''
        } else {
          const matchesElem = !charFilterElems.size || charFilterElems.has(charElemOf(option.key))
          const matchesPath = !charFilterPaths.size || charFilterPaths.has(charPathOf(option.key))
          btn.style.display = matchesElem && matchesPath ? '' : 'none'
        }
      }
    }
  }
  mainBtn.onclick = () => openFilterModal(
    'ФИЛЬТР ПО ОСНОВНЫМ ХАРАКТЕРИСТИКАМ',
    sortStats(presentMains).map(s => ({ key: s, label: STAT_LABELS[s] ?? s, icon: statIcon(s) })),
    selMains, mainBtn,
  )
  subBtn.onclick = () => openFilterModal(
    'ФИЛЬТР ПО ВТОРИЧНЫМ ХАРАКТЕРИСТИКАМ',
    sortStats(presentSubs).map(s => ({ key: s, label: STAT_LABELS[s] ?? s, icon: statIcon(s) })),
    selSubs, subBtn,
  )

  const updateButtons = (): void => {
    const setLabel = (btn: HTMLButtonElement, allText: string, selectedText: string, selected: Set<string>, labelOf: (k: string) => string): void => {
      btn.classList.toggle('active', selected.size > 0)
      btn.setAttribute('aria-pressed', selected.size ? 'true' : 'false')
      if (!selected.size) {
        btn.textContent = allText
        btn.title = allText
      } else {
        const names = [...selected].map(labelOf)
        btn.textContent = `${selectedText}: ${names.join(', ')}`
        btn.title = names.join(', ')
      }
    }
    setLabel(setBtn, 'Все сеты', 'Сеты', selSets, setDisplay)
    setLabel(mainBtn, 'Все осн. статы', 'Осн. статы', selMains, s => STAT_LABELS[s] ?? s)
    setLabel(subBtn, 'Все субстаты', 'Субстаты', selSubs, s => STAT_LABELS[s] ?? s)
  }

  const list = el('div', 'pickerList relicPickList')

  const rowCache = new Map<string, HTMLElement>()
  let pendingTimer: number | undefined
  let paintToken = 0

  const buildRow = (entry: { item: RelicItem; rating: { rating: string; pct: number }; isEquipped: boolean }): HTMLElement => {
    const { item, rating, isEquipped } = entry
    const cached = rowCache.get(item.id)
    if (cached) return cached
    const btn = el('button', 'relicPickRow relicPickPiece' + (item.id === opts.currentId ? ' current' : '') + (isEquipped ? ' equipped' : ' free')) as HTMLButtonElement
    btn.type = 'button'
    btn.dataset.relicId = item.id
    const badge = pieceBadge(item.setId, item.slot)
    badge.classList.add(`rarity-${item.rarity ?? 5}`)

    const owner = equipped.get(item.id)
    const equippedKit = owner?.kitId || item.ownerKitId || ''
    const head = el('div', 'relicPickPieceHead')
    head.append(badge)
    const levelEl = el('div', 'relicPickLevelTitle')
    levelEl.textContent = `Ур. ${item.level ?? 15}`
    head.append(levelEl)
    if (equippedKit) {
      const ownerBadge = charBadge(equippedKit)
      ownerBadge.classList.add('relicPickOwnerBadge')
      head.append(ownerBadge)
    }
    if (rating.rating && rating.rating !== '?') {
      const ratingEl = el('span', `pieceRating relicPickRating ${ratingTierClass(rating.rating)}`)
      ratingEl.textContent = rating.rating
      ratingEl.title = `Оценка для ${kitName(opts.kitId || equippedKit || '')}: ${rating.pct}%`
      head.append(ratingEl)
    }
    btn.append(head)

    const info = el('div', 'relicPickInfo')
    const setRow = el('div', 'relicPickSetRow')
    const setIconUrl = gearIconUrl(planar ? 'planar' : 'relic', item.setId)
    if (setIconUrl) {
      const img = el('img', 'relicPickSetIcon') as HTMLImageElement
      img.src = setIconUrl
      img.alt = ''
      img.width = 24
      img.height = 24
      setRow.append(img)
    }
    const setName = el('span', 'relicPickSetName')
    setName.textContent = setDisplay(item.setId)
    setRow.append(setName)
    info.append(setRow)

    const mainRow = el('div', 'pieceMainRow relicPickMainRow')
    const mainLeft = el('div', 'pieceMainLeft')
    const mainIconWrap = el('span', 'pieceMainIcon')
    const mainIcon = statIconUrlForKey(item.main)
    if (mainIcon) {
      const img = el('img') as HTMLImageElement
      img.src = mainIcon
      img.alt = ''
      img.width = 18
      img.height = 18
      mainIconWrap.append(img)
    }
    const mainName = el('span', 'relicPickMainName')
    mainName.textContent = STAT_LABELS[item.main] ?? item.main
    mainLeft.append(mainIconWrap, mainName)
    const mainValue = el('span', 'pieceMainValue')
    const mainStatValue = item.main.startsWith('dmg:') ? SPHERE_DMG_MAIN : (RELIC_MAIN_VALUES[item.main] ?? 0)
    mainValue.textContent = fmtStatVal(item.main, mainStatValue)
    mainRow.append(mainLeft, mainValue)
    info.append(mainRow)

    const subs = el('div', 'relicPickSubs relicPickSubRows')
    const sortedItemSubs = [...item.subs].sort((a, b) => statOrderRank(a.stat) - statOrderRank(b.stat))
    for (const s of sortedItemSubs) {
      const line = el('span', 'relicPickSub relicPickSubRow')
      const ic = statIconUrlForKey(s.stat)
      if (ic) {
        const img = el('img', 'relicPickSubIcon') as HTMLImageElement
        img.src = ic
        img.alt = ''
        img.width = 14
        img.height = 14
        line.append(img)
      }
      const nameSpan = el('span', 'relicPickSubName')
      nameSpan.textContent = `${STAT_LABELS[s.stat] ?? s.stat}`
      const cubes = el('span', 'relicPickSubCubes')
      const tiers = s.spread?.length ? s.spread : Array.from({ length: Math.max(1, s.rolls || 1) }, () => s.tier)
      for (const tier of tiers) {
        const cube = el('i', 'subCube')
        cube.dataset.tier = String(tier)
        cubes.append(cube)
      }
      const valSpan = el('span', 'relicPickSubVal')
      valSpan.textContent = fmtStatVal(s.stat, substatValue(s))
      line.append(nameSpan, cubes, valSpan)
      subs.append(line)
    }
    if (!item.subs.length) {
      const none = el('span', 'relicPickSub dim')
      none.textContent = 'без субстатов'
      subs.append(none)
    }
    info.append(subs)
    btn.append(info)
    btn.onclick = () => { ov.close(); resolve(item.id) }
    rowCache.set(item.id, btn)
    return btn
  }

  const paint = (): void => {
    updateButtons()
    if (pendingTimer !== undefined) { window.clearTimeout(pendingTimer); pendingTimer = undefined }
    const token = ++paintToken
    list.innerHTML = ''
    const visible = sorted.filter(({ item }) => {
      if (selSets.size && !selSets.has(item.setId)) return false
      const ownerKit = ownerKitOf(item)
      if (selKits.size) {
        if (ownerKit) {
          if (!selKits.has(ownerKit)) return false
        } else if (!selKits.has('__free')) return false
      }
      if (selMains.size && !selMains.has(item.main)) return false
      if (selSubs.size && ![...selSubs].every(st => item.subs.some(s => s.stat === st))) return false
      return true
    })
    if (!visible.length) {
      const empty = el('div', 'relicPickEmpty')
      empty.textContent = items.length
        ? 'Ничего не найдено по выбранным фильтрам.'
        : 'Нет реликвий для этого слота. Импортируйте по UID или сгенерируйте в разделе «Реликвии».'
      list.append(empty)
      return
    }
    const appendRange = (from: number, to: number): void => {
      const frag = document.createDocumentFragment()
      for (let i = from; i < to; i++) frag.append(buildRow(visible[i]))
      list.append(frag)
    }
    if (visible.length <= 24) {
      appendRange(0, visible.length)
    } else {
      const first = 12
      appendRange(0, first)
      let next = first
      const step = (): void => {
        if (token !== paintToken) return
        const end = Math.min(visible.length, next + 8)
        appendRange(next, end)
        next = end
        if (next < visible.length) pendingTimer = window.setTimeout(step, 0)
        else pendingTimer = undefined
      }
      pendingTimer = window.setTimeout(step, 0)
    }
    if (typeof (list as { animate?: unknown }).animate === 'function') {
      try {
        ;(list as HTMLElement).animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 150, easing: 'ease' })
      } catch { /* animation unsupported */ }
    }
  }
  mainCol.append(toolbar, list)
  layout.append(charRail, mainCol)
  ov.body.append(layout)
  paint()
  return promise
}
