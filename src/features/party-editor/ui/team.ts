import { KITS } from '@/core/kits'
import { ENEMY_PRESETS } from '@/core/battle'
import type { BattleSetup, ManualMod, TeamSpec } from '@/core/battle'
import { LIGHT_CONES, RELIC_SETS, PLANAR_SETS, SLOT_MAINS, SUBSTAT_TIERS, RELIC_MAIN_VALUES, SPHERE_DMG_MAIN } from '@/core/gear'
import type { RelicPiece } from '@/core/entities/Unit'
import { el, fillSelect, STAT_LABELS, attachHoverTip, appendHighlightedNumbers } from '@/shared/ui'
import { fmtStatVal, escapeHtml } from '@/shared/lib'
import { Dropdown } from '@/shared/ui'
import { SetPicker } from './pickers'
import { coneOptions, relicOptions, planarOptions, signatureCone } from '@/core/gearOrder'
import { gearOfRow, store, techniquesForRows, toTeamSpec } from '@/entities/party'
export { gearOfRow, toTeamSpec } from '@/entities/party'
import type { PieceState, TeamRowState } from '@/entities/party'
import { loadSettings } from '@/shared/lib'
import { charBadge, gearBadge, updateCharBadge, updateGearBadge, metaBadge, updateMetaBadges, pieceBadge, updatePieceBadge, statBadge, statIconUrlForKey, ratingTierClass, gearIconUrl } from '@/entities/icon'
import { KIT_PATH } from '@/core/kits'
import { scoreRelic } from '@/core/relicScore'
import { splitSubValue, getRecommendedMainStat, type SplitSub } from '@/core/relicSplit'
import type { DebugLevel } from '@/core/battlelog'
import { setEffectEntries, setDisplayName } from '@/core/setEffects'

export interface PieceEditor {
  slot: RelicPiece['slot']
  card: HTMLElement
  /** per-piece set picker — name + set icon */
  setDrop: SetPicker
  pieceBadgeEl: HTMLElement
  titleEl: HTMLElement
  ratingEl: HTMLElement
  mainSel: HTMLSelectElement
  mainVal: HTMLElement
  /** ONE number per piece: the summed substat value; the script splits it into `subs` */
  valueInp: HTMLInputElement
  /** the current split — read-only rows painted under the input */
  subs: SplitSub[]
  subRows: HTMLElement
  /** linked inventory relic id (empty for a manual piece) */
  relicId: string
  /** true while the piece is locked (scanned/generated relic edited only in the Relics menu) */
  locked: boolean
  /** toggle read-only state for linked relics */
  setLocked: (locked: boolean) => void
  /** set the piece's set (programmatic — no change event) */
  setSet: (id: string) => void
  /** clear the piece (set + value + split) */
  reset: () => void
  /** restore a persisted piece into the editor (no change event) */
  restore: (p: PieceState) => void
}

export interface CharRow {
  id: string
  root: HTMLElement
  kitId: string
  stats: Record<string, HTMLInputElement>
  coneSel: Dropdown
  siSel: HTMLSelectElement
  relic1: Dropdown
  relic2: Dropdown
  planarSel: Dropdown
  eidSel: HTMLSelectElement
  levels: Record<'basic' | 'skill' | 'ult' | 'talent', HTMLInputElement>
  tracesChk: HTMLInputElement
  energyFracSel: HTMLSelectElement
  techniqueSel: HTMLSelectElement
  pieces: PieceEditor[]
  relicRoot: HTMLElement
  // strategy controls
  skillPriorityInp: HTMLInputElement
  skillPatternSel: HTMLSelectElement
  skillRotationInp: HTMLInputElement
  strategyChks: Record<string, HTMLInputElement>
}

export const teamRows: CharRow[] = []
let rowSeq = 0

const DEFAULT_STATS: Record<string, Record<string, number | undefined>> = {
  seele:      { atk: 2600, spd: 140, critRate: 0.70, critDmg: 1.80 },
  jingyuan:   { atk: 2800, spd: 112, critRate: 0.55, critDmg: 1.90 },
  firefly:    { atk: 3000, spd: 150, critRate: 0.30, critDmg: 1.50, be: 3.6 },
  bronya:     { atk: 2200, spd: 134, critRate: 0.50, critDmg: 2.00 },
  pela:       { atk: 2400, spd: 134, critRate: 0.40, critDmg: 1.20 },
  guinaifen:  { atk: 2800, spd: 130, critRate: 0.45, critDmg: 1.30 },
  sparkle:    { atk: 2000, spd: 125, critRate: 0.35, critDmg: 2.60 },
  gallagher:  { spd: 145, be: 2.80 },
}
const DEFAULT_CONE: Record<string, string> = {
  seele: 'in_the_night', jingyuan: 'before_dawn', firefly: 'whereabouts', bronya: 'bbibo',
  pela: 'resolution', guinaifen: 'fermata', sparkle: 'earthly_escapade', gallagher: '',
}

const SLOT_TITLES: Array<[RelicPiece['slot'], string]> = [
  ['head', 'Голова'], ['hands', 'Руки'], ['body', 'Тело'], ['feet', 'Ноги'], ['sphere', 'Планарная сфера'], ['rope', 'Связующий канат'],
]

const STRATEGY_FLAGS: Record<string, Record<string, string>> = {
  seele: { useSkillWhenPossible: 'Use Skill when SP≥1' },
  jingyuan: { useSkillWhenPossible: 'Use Skill when SP≥1' },
  firefly: { useSkillWhenPossible: 'Use Skill when SP≥1' },
  bronya: { useSkillWhenPossible: 'Use Skill on Main DPS' },
  pela: { useSkillWhenPossible: 'Use Skill when SP≥1' },
  guinaifen: { useSkillWhenPossible: 'Use Skill when SP≥1' },
  sparkle: { prioritizeSkillOnHighSP: 'Prioritize Skill at SP≥2' },
  gallagher: { useSkillWhenPossible: 'Use Skill when SP≥1' },
}

// ---------------------------------------------------------------- helpers

function applyDefault(inp: HTMLInputElement, kitId: string, key: string): void {
  const d = DEFAULT_STATS[kitId]?.[key]
  inp.value = d === undefined ? '' : String(d)
}

/** sync one DOM row into the store */
export function syncRow(r: CharRow): void {
  const num = (i: HTMLInputElement): number | undefined => (i.value.trim() === '' ? undefined : Number(i.value))
  const strategy: Record<string, boolean> = {}
  for (const [key, inp] of Object.entries(r.strategyChks)) strategy[key] = inp.checked
  const patch: Partial<TeamRowState> = {
    kitId: r.kitId,
    stats: {
      atk: num(r.stats.atk), spd: num(r.stats.spd),
      critRate: num(r.stats.critRate), critDmg: num(r.stats.critDmg), be: num(r.stats.be),
    },
    coneId: r.coneSel.value,
    si: Number(r.siSel.value) || 1,
    relic1: r.relic1.value, relic2: r.relic2.value, planar: r.planarSel.value,
    eidolon: Number(r.eidSel.value) || 0,
    levels: rowLevels(r),
    traces: r.tracesChk.checked,
    energyStartFrac: (Number(r.energyFracSel.value) || 0) / 100,
    techniqueUses: Number(r.techniqueSel.value) || 0,
    skillPriority: Number(r.skillPriorityInp.value) || 0,
    skillPattern: (r.skillPatternSel.value as TeamSpec['skillPattern']) || 'auto',
    skillRotation: r.skillRotationInp.value || '',
    strategy,
    pieces: r.pieces.map(pieceOf),
  }
  store.dispatch({ type: 'team/update', id: r.id, patch })
}

export const pieceOf = (p: PieceEditor): PieceState => ({
  slot: p.slot,
  setId: p.setDrop.value,
  main: p.mainSel.value,
  subs: p.subs.map(s => ({ stat: s.stat, tier: s.tier, rolls: s.rolls, spread: s.spread })),
  ...(p.relicId ? { relicId: p.relicId } : {}),
})

// ---------------------------------------------------------------- team cards

export function addCharRow(): void {
  if (store.getState().team.length >= 4) return
  const used = new Set(store.getState().team.map(r => r.kitId))
  const free = KITS.find(k => !used.has(k.id)) ?? KITS[0]
  const id = `r${rowSeq++}`

  const card = el('div', 'charCard')

  const head = el('div', 'charHead')
  const badge = charBadge(free.id)
  const elemChip = metaBadge('elem', free.elem)
  const pathChip = metaBadge('path', KIT_PATH[free.id] ?? '')
  const sel = el('select') as HTMLSelectElement
  fillSelect(sel, KITS.map(k => [k.id, `${k.name} (${k.elem})`]))
  sel.value = free.id

  const del = el('button', 'del')
  del.textContent = '✕'
  const onDelete = () => {
    store.dispatch({ type: 'team/remove', id })
    const idx = teamRows.findIndex(x => x.id === id)
    if (idx >= 0) teamRows.splice(idx, 1)
    card.remove()
  }
  del.onclick = onDelete
  head.append(badge, sel, elemChip, pathChip, del)
  card.append(head)

  // stat inputs
  const row = el('div', 'row')
  const fields: Array<[string, string]> = [
    ['atk', 'ATK'], ['spd', 'SPD'], ['critRate', 'CR'], ['critDmg', 'CD'], ['be', 'BE'],
  ]
  const stats: Record<string, HTMLInputElement> = {}
  for (const [key, label] of fields) {
    const lab = el('label')
    lab.title = label
    const ic = statBadge(key)
    const inp = el('input')
    inp.type = 'number'
    inp.step = 'any'
    inp.setAttribute('aria-label', label)
    applyDefault(inp, free.id, key)
    stats[key] = inp
    lab.append(ic, inp)
    row.append(lab)
  }
  // stats row is appended later (after build/gear) to follow the §2 order: gear → slots → stats

  // gear selects
  const gear = el('div', 'gear')
  const mkGearLabel = (text: string, s: HTMLElement) => {
    const l = el('label'); l.textContent = text; l.append(s); return l
  }

  const coneSel = new Dropdown()
  const path = KIT_PATH[free.id] ?? ''
  coneSel.setEntries(coneOptions(free.id, path), { sig: signatureCone(free.id) })
  coneSel.value = DEFAULT_CONE[free.id] ?? signatureCone(free.id) ?? ''
  const coneBadge = gearBadge('cone', coneSel.value)

  const siSel = el('select') as HTMLSelectElement
  fillSelect(siSel, [1, 2, 3, 4, 5].map(n => [String(n), `S${n}`] as [string, string]))

  const relic1 = new Dropdown()
  relic1.setEntries(relicOptions(free.id, '— Relic A —'))
  const relic1Badge = gearBadge('relic', relic1.value)
  const relic2 = new Dropdown()
  relic2.setEntries(relicOptions(free.id, '— Relic B —'))
  const relic2Badge = gearBadge('relic', relic2.value)

  const planarSel = new Dropdown()
  planarSel.setEntries(planarOptions(free.id))
  const planarBadge = gearBadge('planar', planarSel.value)

  gear.append(mkGearLabel('Cone', coneBadge), mkGearLabel('Cone', coneSel.root), mkGearLabel('SI', siSel), mkGearLabel('Relics', relic1Badge), mkGearLabel('Relics', relic1.root), mkGearLabel('+', relic2Badge), mkGearLabel('+', relic2.root), mkGearLabel('Planar', planarBadge), mkGearLabel('Planar', planarSel.root))
  card.append(gear)

  // eidolon + ability levels + traces
  const progRow = el('div', 'row progRow')
  const eidSel = el('select') as HTMLSelectElement
  fillSelect(eidSel, [0, 1, 2, 3, 4, 5, 6].map(n => [String(n), `E${n}`] as [string, string]))
  const levels = {} as CharRow['levels']
  const lvWrap = (key: 'basic' | 'skill' | 'ult' | 'talent', label: string, max: number): HTMLLabelElement => {
    const l = el('label'); l.textContent = label
    const i = el('input') as HTMLInputElement
    i.type = 'number'; i.min = '1'; i.max = String(max); i.value = key === 'basic' ? '6' : '10'
    i.title = `${label} 1–${max}`
    levels[key] = i
    l.append(i)
    return l
  }
  const tracesChk = el('input') as HTMLInputElement
  tracesChk.type = 'checkbox'; tracesChk.checked = true; tracesChk.title = 'Минорные трейсы'
  const trLab = el('label'); trLab.textContent = 'Трейсы'; trLab.append(tracesChk)
  const energyFracSel = el('select') as HTMLSelectElement
  fillSelect(energyFracSel, [0, 25, 50, 75, 100].map(n => [String(n), `${n}%`] as [string, string]))
  energyFracSel.value = '50'
  energyFracSel.title = 'Старт боя: энергия в % от максимума (движок по умолчанию 50%)'
  const enLab = el('label'); enLab.textContent = 'Энергия'; enLab.append(energyFracSel)
  eidSel.title = 'Эйдолон'
  progRow.append(mkGearLabel('Eidolon', eidSel),
    lvWrap('basic', 'BAS', 7), lvWrap('skill', 'SKL', 12), lvWrap('ult', 'ULT', 12), lvWrap('talent', 'TAL', 12), trLab, enLab)
  card.append(progRow)

  // technique (§84.6.1): 0 = off; N = N uses of this kit's Technique in activation order.
  // Kept visible — it is part of the normal per-character setup, not advanced tuning.
  const techniqueSel = el('select') as HTMLSelectElement
  const techniqueLab = el('label'); techniqueLab.textContent = 'Техника'; techniqueLab.append(techniqueSel)
  const fillTechniqueOpts = (kitId: string): void => {
    const t = KITS.find(k => k.id === kitId)?.technique
    fillSelect(techniqueSel, [['0', '—'], ...Array.from({ length: t?.maxUses ?? 1 }, (_, i) => [String(i + 1), `${i + 1}×`] as [string, string])])
    techniqueSel.title = t ? `Претехника: ${t.name} (${t.kind}${t.zone ? ', zone' : ''})` : 'У персонажа нет претехники'
  }
  fillTechniqueOpts(free.id)
  const techRow = el('div', 'row stratRow')
  techRow.append(techniqueLab)
  card.append(techRow)

  // relic slots — the 6 piece editors live inside the character card (§2 order), collapsed by default
  const pieces = buildPieceEditors(undefined, () => free.id)
  const relicRoot = el('div', 'relicGrid')
  for (const p of pieces) relicRoot.append(p.card)
  const relicDetails = el('details', 'advSection')
  const relicSum = el('summary'); relicSum.textContent = 'Реликвии (6 слотов)'
  relicDetails.append(relicSum, relicRoot)
  card.append(relicDetails)

  // stats (§2: after gear/slots)
  card.append(row)

  // advanced strategy (§3) — skill priority/pattern/rotation + kit flags, collapsed by default
  const stratRow = el('div', 'row stratRow')
  const skillPriorityInp = el('input') as HTMLInputElement
  skillPriorityInp.type = 'number'; skillPriorityInp.min = '0'; skillPriorityInp.max = '10'; skillPriorityInp.value = '0'; skillPriorityInp.title = 'Skill Priority: higher = prefers skill when SP available'
  const skillPriorityLab = el('label'); skillPriorityLab.textContent = 'Skill Pri'; skillPriorityLab.append(skillPriorityInp)

  const skillPatternSel = el('select') as HTMLSelectElement
  fillSelect(skillPatternSel, [
    ['auto', 'Auto (SP≥1→Skill)'],
    ['skill->basic', 'Skill→Basic'],
    ['normal->skill->normal', 'B→S→B'],
    ['rotation', 'Custom Rotation'],
  ] as [string, string][])
  const skillPatternLab = el('label'); skillPatternLab.textContent = 'Pattern'; skillPatternLab.append(skillPatternSel)

  const skillRotationInp = el('input') as HTMLInputElement
  skillRotationInp.type = 'text'; skillRotationInp.placeholder = 'B S B S U'; skillRotationInp.title = 'Rotation (space-separated): B=Basic, S=Skill, U=Ult'
  const skillRotationLab = el('label'); skillRotationLab.textContent = 'Rotation'; skillRotationLab.append(skillRotationInp)

  stratRow.append(skillPriorityLab, skillPatternLab, skillRotationLab)

  // character-specific strategy flags (per kit)
  const strategyChks: Record<string, HTMLInputElement> = {}
  const stratFlagsRow = el('div', 'row stratFlagsRow')
  const kitFlags = STRATEGY_FLAGS[free.id] ?? {}
  for (const [key, label] of Object.entries(kitFlags)) {
    const inp = el('input') as HTMLInputElement
    inp.type = 'checkbox'
    inp.checked = false
    inp.title = label
    strategyChks[key] = inp
    const lab = el('label'); lab.style.fontSize = '11px'; lab.style.marginRight = '8px'; lab.append(inp, document.createTextNode(' ' + label))
    stratFlagsRow.append(lab)
  }
  const stratDetails = el('details', 'advSection')
  const stratSum = el('summary'); stratSum.textContent = 'Advanced strategy'
  stratDetails.append(stratSum, stratRow, stratFlagsRow)
  card.append(stratDetails)

  const preview = el('div', 'gearPreview')
  card.append(preview)

  const r: CharRow = { id, root: card, kitId: free.id, stats, coneSel, siSel, relic1, relic2, planarSel, eidSel, levels, tracesChk, energyFracSel, techniqueSel, pieces, relicRoot, skillPriorityInp, skillPatternSel, skillRotationInp, strategyChks }
  const refresh = () => {
    syncRow(r)
    updateGearBadge(coneBadge, 'cone', coneSel.value)
    updateGearBadge(relic1Badge, 'relic', relic1.value)
    updateGearBadge(relic2Badge, 'relic', relic2.value)
    updateGearBadge(planarBadge, 'planar', planarSel.value)
    paintPieceRatings(r)
    preview.innerHTML = gearPreviewHtml(storeRow(r))
  }

  for (const s of [coneSel, siSel, relic1, relic2, planarSel]) s.onchange = refresh
  for (const p of pieces) {
    const setPrev = p.setDrop.onchange
    p.setDrop.onchange = () => { setPrev?.(); refresh() }
    const mainPrev = p.mainSel.onchange as (() => void) | null
    p.mainSel.onchange = () => { mainPrev?.(); refresh() }
    const valPrev = p.valueInp.oninput as (() => void) | null
    if (valPrev) p.valueInp.oninput = () => { valPrev?.(); refresh() }
  }
  for (const [k] of Object.entries(stats)) stats[k].oninput = refresh
  for (const k of Object.keys(levels)) (levels[k as keyof CharRow['levels']] as HTMLInputElement).oninput = refresh
  tracesChk.onchange = refresh
  energyFracSel.onchange = refresh
  techniqueSel.onchange = refresh
  eidSel.onchange = refresh
  skillPriorityInp.oninput = refresh
  skillPatternSel.onchange = refresh
  skillRotationInp.oninput = refresh
  for (const k of Object.keys(strategyChks)) strategyChks[k].onchange = refresh

  sel.onchange = () => {
    r.kitId = sel.value
    const kit = KITS.find(k => k.id === sel.value)
    updateCharBadge(badge, sel.value)
    updateMetaBadges(elemChip, pathChip, kit?.elem ?? '', KIT_PATH[sel.value] ?? '')
    for (const [k] of Object.entries(stats)) applyDefault(stats[k], sel.value, k)
    const path = KIT_PATH[sel.value] ?? ''
    coneSel.setEntries(coneOptions(sel.value, path), { sig: signatureCone(sel.value) })
    relic1.setEntries(relicOptions(sel.value, '— Relic A —'))
    relic2.setEntries(relicOptions(sel.value, '— Relic B —'))
    planarSel.setEntries(planarOptions(sel.value))
    coneSel.value = DEFAULT_CONE[sel.value] ?? signatureCone(sel.value) ?? ''
    updateGearBadge(coneBadge, 'cone', coneSel.value)
    fillTechniqueOpts(sel.value)
    techniqueSel.value = '0'
    refresh()
  }

  document.getElementById('team')!.append(card)
  teamRows.push(r)
  store.dispatch({ type: 'team/add', row: { id, kitId: free.id, stats: rowStatsOf(r), coneId: coneSel.value, si: 1, relic1: '', relic2: '', planar: '', eidolon: 0, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, techniqueUses: 0, skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: pieces.map(pieceOf) } as TeamRowState })
  refresh()
}

function rowStatsOf(r: CharRow): TeamRowState['stats'] {
  const out: TeamRowState['stats'] = {}
  for (const [k, i] of Object.entries(r.stats)) {
    if (i.value.trim() !== '') out[k as keyof typeof out] = Number(i.value)
  }
  return out
}

/** re-read a row's current DOM into the store (drift safety before collect) */
export function syncAllRows(): void {
  for (const r of teamRows) syncRow(r)
}

export function getTeamRow(id: string): CharRow | undefined {
  return teamRows.find(x => x.id === id)
}

const storeRow = (r: CharRow): TeamRowState =>
  store.getState().team.find(t => t.id === r.id) ?? { id: r.id, kitId: r.kitId, stats: {}, coneId: '', si: 1, relic1: '', relic2: '', planar: '', eidolon: 0, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, techniqueUses: 0, skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [] }



/** paint the per-piece relic rating badge (WTF/AEON/...) for the current kit */
function paintPieceRatings(r: CharRow): void {
  for (const p of r.pieces) {
    const subs = p.subs
      .filter(s => s.stat && s.rolls > 0)
      .map(s => ({ stat: s.stat, tier: s.tier, rolls: s.rolls, spread: s.spread }))
    const { rating } = scoreRelic(r.kitId, p.slot, p.mainSel.value, subs)
    p.ratingEl.textContent = rating
    p.ratingEl.className = 'pieceRating ' + ratingTierClass(rating)
  }
}

/** 5 decimals — the same rounding the engine uses for substat values */
const round5 = (n: number): number => Math.round(n * 1e5) / 1e5; void round5

/**
 * 6 piece editors: set picker (name + set icon), main stat, and 4 substat rows
 * each with stat icon, stat select, value input, and quality cubes.
 */
export function buildPieceEditor(
  slot: RelicPiece['slot'],
  title: string,
  onChange?: () => void,
  kitIdOf?: () => string,
  siblings?: () => PieceEditor[],
  withSetTip = false,
  clickableTitle = false,
): PieceEditor {
  {
    const card = el('div', 'pieceCard')
    const h = el('h4'); h.textContent = title
    if (clickableTitle) {
      h.classList.add('pieceTitleBtn')
      h.setAttribute('role', 'button')
      h.tabIndex = 0
    }
    const pieceBadgeEl = pieceBadge('', slot)
    const ratingEl = el('span', 'pieceRating'); ratingEl.textContent = '?'
    const head = el('div', 'pieceHead'); head.append(pieceBadgeEl, h, ratingEl)

    const isPlanar = slot === 'sphere' || slot === 'rope'
    const pool = isPlanar ? PLANAR_SETS : RELIC_SETS
    const setDrop = new SetPicker(isPlanar ? 'planar' : 'relic', 'setDrop')
    const setIcons: Record<string, string> = {}
    for (const s of pool) {
      const url = gearIconUrl(isPlanar ? 'planar' : 'relic', s.id)
      if (url) setIcons[s.id] = url
    }
    setDrop.setEntries([['', '— не выбран —'], ...pool.map(s => [s.id, s.name] as [string, string])], { icons: setIcons })

    const mainSel = el('select') as HTMLSelectElement
    const mains = SLOT_MAINS[slot] || []
    fillSelect(mainSel, mains.map(m => [m, STAT_LABELS[m] ?? m] as [string, string]))
    const mainVal = el('div', 'pieceMain pieceMainValue')
    const mainIconWrap = el('span', 'pieceMainIcon')
    const mainRow = el('div', 'pieceMainRow')
    const mainLeft = el('div', 'pieceMainLeft')
    const updateMainVal = (): void => {
      const m = mainSel.value
      mainIconWrap.innerHTML = ''
      const iconUrl = statIconUrlForKey(m)
      if (iconUrl) {
        const img = document.createElement('img')
        img.src = iconUrl
        img.alt = ''
        img.width = 18
        img.height = 18
        mainIconWrap.append(img)
      }
      if (!m) { mainVal.textContent = ''; return }
      const v = m.startsWith('dmg:') ? SPHERE_DMG_MAIN : (RELIC_MAIN_VALUES[m] ?? 0)
      mainVal.textContent = fmtStatVal(m, v)
    }
    mainSel.classList.add('pieceMainSelect')
    mainLeft.append(mainIconWrap, mainSel)
    mainRow.append(mainLeft, mainVal)
    updateMainVal()
    if (slot === 'head' || slot === 'hands') {
      mainSel.disabled = true
    }

    const subRows = el('div', 'subRows')
    type SubControl = { row: HTMLElement; drop: Dropdown; inp: HTMLInputElement; cubes: HTMLElement }
    const controls: SubControl[] = []

    const getMain = (): string =>
      (slot === 'head' || slot === 'hands') ? (mains[0] || '') : mainSel.value

    const FLAT_STATS = ['hpFlat', 'atkFlat', 'defFlat', 'spd']

    const subIcons: Record<string, string> = {}
    for (const s of Object.keys(SUBSTAT_TIERS)) {
      const url = statIconUrlForKey(s)
      if (url) subIcons[s] = url
    }

    const splitOf = (c: SubControl): SplitSub | null => {
      let total = Number(c.inp.value)
      const stat = c.drop.value
      if (!stat || !(total > 0)) return null
      if (!FLAT_STATS.includes(stat)) total = total / 100
      return splitSubValue(stat, total)
    }

    const paintInfo = (c: SubControl, s: SplitSub | null): void => {
      c.row.classList.toggle('empty', !s)
      c.cubes.innerHTML = ''
      if (!s) {
        c.cubes.style.display = 'none'
        return
      }
      c.cubes.style.display = 'inline-flex'
      c.cubes.dataset.tier = String(s.tier)
      for (const tier of s.spread) {
        const cube = el('div', 'subCube')
        cube.dataset.tier = String(tier)
        c.cubes.append(cube)
      }
    }

    const commitSubs = (): void => {
      if (ed.locked) return
      const next: SplitSub[] = []
      for (const c of controls) {
        const s = splitOf(c)
        paintInfo(c, s)
        if (s) next.push(s)
      }
      ed.subs = next
      onChange?.()
    }

    const syncOptions = (): void => {
      const main = getMain()
      for (const c of controls) {
        const prev = c.drop.value
        const taken = new Set(controls.filter(o => o !== c).map(o => o.drop.value).filter(Boolean))
        const cand = Object.keys(SUBSTAT_TIERS).filter(s => s !== main && (s === prev || !taken.has(s)))
        const entries = [['', '— stat —'], ...cand.map(s => [s, STAT_LABELS[s] ?? s] as [string, string])]
        c.drop.setEntries(entries as Array<[string, string]>, { icons: subIcons })
        if (cand.includes(prev)) c.drop.value = prev
      }
    }

    const paintSaved = (subs: SplitSub[]): void => {
      syncOptions()
      controls.forEach((c, i) => {
        const s = subs[i]
        if (!s) { c.drop.value = ''; c.inp.value = ''; paintInfo(c, null); return }
        c.drop.value = s.stat
        const total = s.spread.reduce((a, t) => a + (SUBSTAT_TIERS[s.stat]?.[t] ?? 0), 0)
        const displayVal = !FLAT_STATS.includes(s.stat) ? total * 100 : total
        c.inp.value = displayVal ? String(Math.round(displayVal * 100) / 100) : ''
        paintInfo(c, s)
      })
      syncOptions()
    }

    const applyLocked = (locked: boolean): void => {
      ed.locked = locked
      card.classList.toggle('locked', locked)
      // Inventory relics: set is managed in the Relics screen, so hide the duplicate selector here.
      setDrop.root.style.display = locked ? 'none' : ''
      const setBtn = setDrop.root.querySelector<HTMLButtonElement>('.ddBtn')
      if (setBtn) setBtn.disabled = locked
      mainSel.disabled = locked || slot === 'head' || slot === 'hands'
      for (const c of controls) {
        const b = c.drop.root.querySelector<HTMLButtonElement>('.ddBtn')
        if (b) b.disabled = locked
        c.inp.disabled = locked
      }
    }

    const ed: PieceEditor = {
      slot, card, setDrop, pieceBadgeEl, titleEl: h, ratingEl, mainSel, mainVal,
      valueInp: undefined as unknown as HTMLInputElement,
      subs: [], subRows,
      relicId: '', locked: false,
      setLocked: applyLocked,
      setSet: (id: string) => {
        if (ed.locked) return
        setDrop.value = id
        updatePieceBadge(pieceBadgeEl, id, slot)
        const currentKit = kitIdOf?.() ?? ''
        if (currentKit && slot !== 'head' && slot !== 'hands') {
          const rec = getRecommendedMainStat(currentKit, slot)
          if (rec && mains.includes(rec) && mainSel.value !== rec) {
            mainSel.value = rec
            updateMainVal()
            for (const c of controls) {
              if (c.drop.value === rec) { c.drop.value = ''; c.inp.value = ''; paintInfo(c, null) }
            }
            syncOptions()
            commitSubs()
          }
        }
      },
      reset: () => {
        ed.relicId = ''
        applyLocked(false)
        setDrop.value = ''
        mainSel.selectedIndex = 0
        updateMainVal()
        ed.subs = []
        for (const c of controls) { c.drop.value = ''; c.inp.value = ''; paintInfo(c, null) }
        syncOptions()
        updatePieceBadge(pieceBadgeEl, '', slot)
      },
      restore: (p: PieceState) => {
        ed.relicId = p.relicId ?? ''
        setDrop.value = p.setId ?? ''
        updatePieceBadge(pieceBadgeEl, p.setId ?? '', slot)
        const currentKit = kitIdOf?.() ?? ''
        let mainValue = p.main
        if (!mainValue && currentKit && slot !== 'head' && slot !== 'hands') {
          mainValue = getRecommendedMainStat(currentKit, slot) ?? ''
        }
        if (mainValue && mains.includes(mainValue)) mainSel.value = mainValue
        updateMainVal()
        ed.subs = (p.subs ?? []).map(s => ({ stat: s.stat, tier: s.tier, rolls: s.rolls, spread: s.spread ?? [] }))
        paintSaved(ed.subs)
        applyLocked(!!ed.relicId)
      },
    }

    for (let i = 0; i < 4; i++) {
      const row = el('div', 'subRow subEditRow empty')
      const drop = new Dropdown('subEditSel')
      const inp = el('input', 'subEditInp') as HTMLInputElement
      inp.type = 'number'; inp.step = '0.01'; inp.min = '0'; inp.placeholder = 'value'
      const cubes = el('div', 'subCubes')
      row.append(drop.root, cubes, inp)
      subRows.append(row)
      const c: SubControl = { row, drop, inp, cubes }
      controls.push(c)
      if (i === 0) ed.valueInp = inp
      drop.onchange = () => { syncOptions(); commitSubs() }
      inp.oninput = () => commitSubs()
    }

    const setDropOnChangeCommon = () => {
      updatePieceBadge(pieceBadgeEl, setDrop.value, slot)
      const currentKit = kitIdOf?.() ?? ''
      if (currentKit && slot !== 'head' && slot !== 'hands') {
        const rec = getRecommendedMainStat(currentKit, slot)
        if (rec && mains.includes(rec) && mainSel.value !== rec) {
          mainSel.value = rec
          updateMainVal()
          for (const c of controls) {
            if (c.drop.value === rec) { c.drop.value = ''; c.inp.value = ''; paintInfo(c, null) }
          }
          syncOptions()
          commitSubs()
        }
      }
      onChange?.()
    }

    setDrop.onchange = setDropOnChangeCommon

    mainSel.onchange = () => {
      mainSel.title = ''
      updateMainVal()
      const main = getMain()
      for (const c of controls) {
        if (c.drop.value === main) { c.drop.value = ''; c.inp.value = ''; paintInfo(c, null) }
      }
      syncOptions()
      commitSubs()
    }

    updateMainVal()
    syncOptions()

    if (withSetTip) attachHoverTip(card, () => {
      const setId = setDrop.value
      if (!setId) return null
      const lines = setEffectEntries(setId)
      if (!lines.length) return null
      const planar = slot === 'sphere' || slot === 'rope'
      const peers = siblings ? siblings() : [ed]
      const count = peers.filter(p => ((p.slot === 'sphere' || p.slot === 'rope') === planar) && p.setDrop.value === setId).length
      const wrap = el('div', 'game-tooltipContent')
      const header = el('div', 'enemy-tooltip__header')
      const titleEl = el('span', 'game-tooltipTitle')
      titleEl.textContent = setDisplayName(setId)
      const sep = el('span', 'enemy-tooltip__sep')
      sep.textContent = '·'
      const countEl = el('span', 'enemy-tooltip__lv setCount')
      countEl.textContent = `${count}/${planar ? 2 : 4}`
      header.append(titleEl, sep, countEl)
      wrap.append(header)
      for (const line of lines) {
        const row = el('div', 'setLine' + (count >= line.pieces ? '' : ' off'))
        const head = el('span', 'setLineHead')
        head.textContent = `${line.pieces}pc: `
        row.append(head)
        appendHighlightedNumbers(row, line.text)
        wrap.append(row)
      }
      return wrap
    })

    card.append(head, setDrop.root, mainRow, subRows)
    return ed
  }
}

export function buildPieceEditors(onChange?: () => void, kitIdOf?: () => string): PieceEditor[] {
  const editors: PieceEditor[] = []
  for (const [slot, title] of SLOT_TITLES) {
    editors.push(buildPieceEditor(slot, title, onChange, kitIdOf, () => editors, true, true))
  }
  return editors
}

export function rowLevels(r: CharRow) {
  const num = (i: HTMLInputElement, max: number) =>
    Math.max(1, Math.min(max, Number(i.value) || (max === 7 ? 6 : 10)))
  return {
    basic: num(r.levels.basic, 7),
    skill: num(r.levels.skill, 12),
    ult: num(r.levels.ult, 12),
    talent: num(r.levels.talent, 12),
  }
}

// ---------------------------------------------------------------- collect

export function collect(): BattleSetup {
  syncAllRows()
  const s = store.getState()

  const team: TeamSpec[] = s.team.map(toTeamSpec).filter(t => !!t.kitId)

  const p = ENEMY_PRESETS[s.enemy.preset]
  const manualMods: ManualMod[] = s.mods
    .filter(m => m.value !== 0)
    .map(m => ({ stat: m.stat, value: m.value, side: m.side }))

  const setup: BattleSetup = {
    team,
    enemy: { ...p, count: s.enemy.count, weaknesses: s.enemy.weaknesses as typeof p.weaknesses, effectRes: s.enemy.effRes || undefined },
    cycles: s.run.cycles || 4,
    seed: s.run.seed || 42,
    manualMods,
  }
  if (s.encounterSpec) setup.encounter = s.encounterSpec
  const techniques = techniquesForRows(s.team)
  if (techniques.length) setup.techniques = techniques
  const dbg = loadSettings().debugLevel
  if (dbg > 0) setup.log = { debug: dbg as DebugLevel }
  return setup
}

// ---------------------------------------------------------------- gear preview

export function gearPreviewHtml(tr: TeamRowState): string {
  const g = gearOfRow(tr)
  if (!g) return '<em class="dim">без экипировки</em>'
  const parts: string[] = []
  const cone = LIGHT_CONES.find(c => c.id === g.coneId)
  if (cone) parts.push(`★${cone.rarity} ${escapeHtml(cone.name)} S${g.si ?? 1}`)
  if (g.pieces?.length) {
    const counts = new Map<string, number>()
    for (const p of g.pieces) counts.set(p.setId, (counts.get(p.setId) ?? 0) + 1)
    for (const [id, n] of counts) {
      const pool = [...RELIC_SETS, ...PLANAR_SETS]
      const st = pool.find(x => x.id === id)
      if (st) parts.push(`${escapeHtml(st.name)} ×${n}`)
    }
    parts.push(...g.pieces.map(p => `${p.slot}: ${p.main}${p.subs.length ? ' +' + p.subs.length : ''}`))
  } else {
    const counts = new Map<string, number>()
    for (const id of g.relicSets ?? []) counts.set(id, (counts.get(id) ?? 0) + 1)
    for (const [id, n] of counts) {
      const st = RELIC_SETS.find(x => x.id === id)
      if (st) parts.push(`${escapeHtml(st.name)} ×${n * 2}pc`)
    }
  }
  const pl = PLANAR_SETS.find(p => p.id === g.planarId)
  if (pl) parts.push(escapeHtml(pl.name))
  return parts.join(' · ')
}
