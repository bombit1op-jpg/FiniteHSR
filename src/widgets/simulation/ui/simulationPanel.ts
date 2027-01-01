/**
 * §Simulation — Battle simulation panel.
 *
 * Reads the active party from PartyStore, builds BattleSetup, runs the engine,
 * and renders results using existing engine APIs (runBattle, BattleLogger).
 */
import { PartyStore } from '@/entities/party'
import { KITS, KIT_PATH } from '@/core/kits'
import { runBattle, ENEMY_PRESETS, type EnemySpec } from '@/core/battle'
import { resolveEncounter, type EncounterSpec, validateEncounter } from '@/core/encounter'
import { techniquesForRows, toTeamSpec } from '@/entities/party'
import { charIconUrl, iconNode, enemyIconUrl, charPortraitUrl, gearBadge, gearIconUrl, effectIconUrl, abilityIconUrl, statIconUrl, statIconUrlForKey, statBadge, summonIconUrl, elemIconUrl, metaBadge } from '@/entities/icon'
import { el, STAT_LABELS } from '@/shared/ui'

import { withBusy, showStatus } from '@/shared/ui'
import { openEnemyPicker } from './enemyPicker'
import { aggregateCombatActions, collectSnapshots, type CombatActionRecord, type CombatActionCategory, type CombatActionTag, type CombatHitRecord } from '@/entities/combat-log'
import type { DebugLevel, EventType, StateSnapshot } from '@/core/battlelog'
import type { Party } from '@/core/party'
import type { Simulator } from '@/core/simulator'
import { type EndgameMode, endgameVersions, endgameSetup, endgameSections, endgameStage, endgameEffects, endgameHpPhasesForName } from '@/core/endgame'
import { getEnemyStatRow, getVariant, type EnemyVariant, type EnemyDefinition } from '@/core/enemy'
import { openEndgameVersionPicker, nodesPreview, versionPeriod, paintNumbers } from './endgamePicker'
import { loadSimulationState, saveEncounterPrefs, saveLastLog, type EncounterPrefs, type LastLog } from '@/entities/simulation'
import { dotDisplayName, type DoT } from '@/core/effects/Buff'

/** pale pink accent for MoC "Memory Turbulence" actions/dividers */
const SEASON_ACCENT = '#e8a9c3'

const SIM_ENCOUNTER: EncounterSpec = {
  id: 'enemy-icons',
  mode: 'Custom',
  cycles: 8,
  waves: [[
    { ...ENEMY_PRESETS.mob, name: 'Ice Edge (1)', hp: 200_000, count: 1 },
    { ...ENEMY_PRESETS.mob, name: 'Ice Edge (2)', hp: 200_000, count: 1 },
    { ...ENEMY_PRESETS.elite, hp: 2_000_000, count: 1 },
  ]],
}

/**
 * Safe helper to get first character of a string for fallback icons.
 * Handles undefined, null, empty strings, and non-string values.
 */
function safeInitial(value: unknown, fallback = '?'): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  return trimmed.charAt(0).toUpperCase()
}

function floorDisplay(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.floor(Math.max(0, n)) : 0
}

type SnapshotUnit = StateSnapshot['units'][string]

export function vitalLabelsForSnapshot(unit: Pick<SnapshotUnit, 'kind' | 'sharesOwnerBuffs'> & { side?: SnapshotUnit['side'] }): string[] {
  const trueSummon = !!unit.sharesOwnerBuffs
  const memoSprite = unit.kind === 'summon' && !trueSummon
  const enemy = unit.side === 'enemy'
  // Khaslana replaces EN/SP with the Scourge gauge (rendered from ultResource).
  const transformed = unit.kind === 'transformed'
  // Aha is the unkillable Elation event unit, not a combatant with HP/Energy bars.
  const aha = unit.kind === 'aha'
  return [
    ...(trueSummon || aha ? [] : ['HP']),
    ...(enemy || trueSummon || memoSprite || transformed || aha ? [] : ['EN']),
    ...(enemy || transformed ? [] : ['ОД']),
  ]
}

export function renderSupportLog(action: CombatActionRecord): HTMLElement | undefined {
  const seen = new Set<string>()
  const rows: HTMLElement[] = []
  for (const s of action.effects.shields) {
    const amount = floorDisplay(s.amount)
    const key = `shield|${s.sourceId ?? s.sourceName ?? ''}|${s.targetId}|${amount}|${s.id}`
    if (seen.has(key)) continue
    seen.add(key)
    const row = el('div', 'simActionSupportRow')
    row.textContent = `${s.sourceName ?? '?'} → ${s.targetName}: ${amount.toLocaleString()} щит`
    rows.push(row)
  }
  for (const h of action.effects.heals) {
    const amount = Math.max(0, Number(h.requested ?? h.amount) || 0)
    if (amount <= 0) continue
    const key = `heal|${h.sourceId ?? h.sourceName ?? ''}|${h.targetId}|${Math.round(amount)}|${h.id}`
    if (seen.has(key)) continue
    seen.add(key)
    const row = el('div', 'simActionSupportRow')
    row.textContent = `${h.sourceName ?? '?'} → ${h.targetName}: ${amount.toLocaleString()} HP`
    rows.push(row)
  }
  if (!rows.length) return undefined
  const details = el('details', 'simActionSupport')
  const summary = el('summary')
  summary.textContent = `Лечение/щиты: ${rows.length}`
  details.append(summary, ...rows)
  details.onclick = e => e.stopPropagation()
  return details
}

const OTHER_EVENT_LABELS: Partial<Record<EventType, string>> = {
  NOTE: 'Заметка',
  WAVE_START: 'Волна',
  WAVE_END: 'Конец волны',
  CYCLE_START: 'Цикл',
  CYCLE_END: 'Конец цикла',
  PHASE_START: 'Фаза',
  PHASE_END: 'Конец фазы',
  SECONDARY_BAR_EMPTIED: 'Пробой Exo-Toughness',
  TOUGHNESS_BAR_DEPLETED: 'Полоса Toughness',
  BOSS_RESET: 'Сброс босса',
  ENEMY_SPAWN: 'Появление врага',
  ENEMY_DESPAWN: 'Уход врага',
  STAT_CHANGED: 'Состояние',
  TARGET_SELECTED: 'Цель',
  DEATH: 'Смерть',
  REVIVAL: 'Возрождение',
}

const REASON_LABELS: Record<string, string> = {
  on_kill: 'убийство',
  energy_gain: 'получение',
  energy_loss: 'потрачено',
  ult_cost: 'ULT',
  drain: 'отток',
  break_restore: 'из пробития',
}

function reasonLabel(reason: string): string {
  return REASON_LABELS[reason] ?? reason
}

function formatOtherDescription(description: string): string {
  const text = description || ''
  try {
    const payload = JSON.parse(text) as Record<string, unknown>
    if (payload && typeof payload === 'object') {
      const keys = ['phase', 'index', 'stat', 'from', 'to', 'reason', 'kind', 'name', 'wave', 'enemies']
      const parts = keys
        .filter(key => key in payload)
        .map(key => `${key}: ${Array.isArray(payload[key]) ? payload[key].join(', ') : payload[key]}`)
      if (parts.length === 0) {
        parts.push(...Object.entries(payload).slice(0, 3).map(([key, value]) => `${key}: ${value}`))
      }
      if (parts.length > 0) return parts.join(' · ')
    }
  } catch {}
  return text.length > 160 ? `${text.slice(0, 157)}...` : text
}

function loggableOtherEvents(action: CombatActionRecord) {
  const IGNORE = new Set<string>([
    'SUMMON_CREATED', 'SUMMON_DESPAWNED',
    'STATE_SNAPSHOT', 'ABILITY_USED', 'ACTION_START', 'ACTION_END',
    'TARGET_SELECTED', 'HIT_START', 'HIT_END', 'DAMAGE_CALCULATED', 'DAMAGE_DEALT',
    'SP_GAIN', 'SP_LOSS', 'ENERGY_GAIN', 'ENERGY_LOSS', 'TOUGHNESS_DAMAGE',
    'RESOURCE_CHANGED', 'STAT_CHANGED',
    // timeline markers have their own dividers now; they must not read as card events
    'CYCLE_START', 'CYCLE_END', 'WAVE_START', 'WAVE_END',
  ])
  return action.effects.other.filter(e => {
    if (IGNORE.has(e.type)) return false
    if (e.type === 'NOTE') {
      const text = formatOtherDescription(e.description)
      if (text.startsWith('>>>') || text.startsWith('=== ') || /R:\{|cbStacks|corrosion=|hash:/.test(text)) return false
    }
    return true
  })
}

export function renderEventLog(action: CombatActionRecord): HTMLElement | undefined {
  const rows = loggableOtherEvents(action)
  if (rows.length === 0) return undefined
  const details = el('details', 'simActionEvents')
  const summary = el('summary')
  summary.textContent = 'События'
  details.append(summary)
  for (const row of rows) {
    const item = el('div', 'simActionEventRow')
    item.textContent = `${OTHER_EVENT_LABELS[row.type] ?? row.type}: ${formatOtherDescription(row.description)}`
    details.append(item)
  }
  details.onclick = e => e.stopPropagation()
  return details
}

export function renderEnergyLog(action: CombatActionRecord): HTMLElement | undefined {
  const rows = action.effects.energyChanges.filter(change => change.delta !== 0)
  if (rows.length === 0) return undefined
  const total = rows.reduce((sum, change) => sum + change.delta, 0)
  const title = rows.every(change => change.delta > 0) ? 'Energy Gain'
    : rows.every(change => change.delta < 0) ? 'Energy Loss' : 'Energy Change'
  const details = el('details', 'simActionEnergyLog')
  const summary = el('summary')
  summary.textContent = `${title}: ${formatEnergyDelta(total)}`
  details.append(summary)
  for (const row of rows) {
    const item = el('div', 'simActionEnergyRow')
    const parts = [formatEnergyDelta(row.delta), row.targetName]
    if (row.reason) parts.push(reasonLabel(row.reason))
    item.textContent = parts.join(' · ')
    details.append(item)
  }
  details.onclick = e => e.stopPropagation()
  return details
}

export type ActionTargetRole = 'attack' | 'buff' | 'debuff'
export interface ActionTargetGroup {
  role: ActionTargetRole
  label: string
  ids: string[]
}

const TARGET_GROUP_LABELS: Record<ActionTargetRole, string> = {
  attack: 'Attack Targets',
  buff: 'Buff Targets',
  debuff: 'Debuff Targets',
}

function uniqueTargetIds(ids: Array<string | undefined>): string[] {
  return [...new Set(ids.filter((id): id is string => !!id))]
}

export function actionTargetGroups(action: CombatActionRecord): ActionTargetGroup[] {
  const attackIds = uniqueTargetIds(action.attacks.flatMap(attack => attack.targetIds))
  const buffIds = uniqueTargetIds([
    ...action.effects.buffs.map(effect => effect.targetId),
    ...action.effects.shields.map(effect => effect.targetId),
    ...action.effects.heals.map(effect => effect.targetId),
  ])
  const debuffIds = uniqueTargetIds([
    ...action.effects.debuffs.map(effect => effect.targetId),
    ...action.effects.dots.map(effect => effect.targetId),
    ...action.effects.breaks.map(effect => effect.targetId),
  ])
  if (attackIds.length === 0 && buffIds.length === 0 && debuffIds.length === 0) {
    attackIds.push(...uniqueTargetIds(action.events
      .filter(event => event.type === 'TARGET_SELECTED')
      .map(event => event.targetId)))
  }
  return ([
    { role: 'attack' as const, ids: attackIds },
    { role: 'buff' as const, ids: buffIds },
    { role: 'debuff' as const, ids: debuffIds },
  ])
    .filter(group => group.ids.length > 0)
    .map(group => ({ ...group, label: TARGET_GROUP_LABELS[group.role] }))
}

export function renderActionTargets(action: CombatActionRecord, sim: Simulator): HTMLElement | undefined {
  const groups = actionTargetGroups(action)
  if (groups.length === 0) return undefined
  const wrapper = el('div', 'simActionTargets')
  for (const group of groups) {
    const row = el('div', `simActionTargetGroup ${group.role}`)
    const label = el('span', 'simActionTargetGroupLabel')
    label.textContent = `${group.label}:`
    row.append(label)
    for (const id of group.ids) {
      const unit = sim.roster.find(u => u.id === id)
      const fallbackName = action.targetNames[action.targetIds.indexOf(id)]
      const name = unit?.name ?? fallbackName
      const iconUrl = unit
        ? (unit.side === 'ally' ? unitIconUrl(unit, sim) : enemyIconUrl(unit.name))
        : (name ? summonIconUrl(name) : undefined)
      if (!iconUrl || !name) continue
      const targetEl = el('span', 'simActionTarget')
      targetEl.append(iconNode(iconUrl, name, {
        cls: 'simActionTargetIcon', size: 24, fit: 'contain',
        fallbackText: safeInitial(name), tint: unit?.side === 'ally' ? '#7fb3ff' : '#f5d76e', title: name,
      }))
      if (group.role === 'attack') {
        const toughness = (action.toughnessDamageByTarget ?? []).find(record => record.targetId === id)?.damage ?? 0
        if (toughness > 0) {
          const toughnessEl = el('span', 'simActionToughnessDamage')
          toughnessEl.textContent = `Tgh ${floorDisplay(toughness).toLocaleString()}`
          targetEl.append(toughnessEl)
        }
      }
      row.append(targetEl)
    }
    wrapper.append(row)
  }
  return wrapper
}

function ownerKitId(unit: { kitId?: string; ownerId?: string }, sim: Simulator): string | undefined {
  return unit.kitId ?? (unit.ownerId ? sim.roster.find(u => u.id === unit.ownerId)?.kitId : undefined)
}

function allyIconUrl(unit: { kitId?: string; ownerId?: string } | undefined, sim: Simulator): string | undefined {
  if (!unit) return undefined
  return charIconUrl(ownerKitId(unit, sim) ?? 'unknown')
}

function unitIconUrl(unit: { name?: string; side?: string; kind?: string; kitId?: string; ownerId?: string } | undefined, sim: Simulator): string | undefined {
  if (!unit) return undefined
  if (unit.side === 'ally' && unit.kind === 'summon') {
    return summonIconUrl(unit.name ?? '') ?? effectIconUrl('Memosprite') ?? effectIconUrl('Summon')
  }
  return allyIconUrl(unit, sim)
}


const ACTION_ENTITY_COLORS = { timer: '#14b8a6', summon: '#e879f9' } as const
const DAMAGE_ELEMENT_COLORS: Record<string, string> = {
  Physical: '#d1d5db',
  Fire: '#ff7a59',
  Ice: '#67e8f9',
  Lightning: '#c084fc',
  Wind: '#5eead4',
  Quantum: '#a5b4fc',
  Imaginary: '#facc15',
}
const HEAL_COLOR = '#b6ff3d'
const SHIELD_COLOR = '#5f83ff'
const TRUE_DAMAGE_COLOR = '#d8b4fe'

export function supportSummaryParts(action: CombatActionRecord): Array<{ label: string; amount: number; color: string }> {
  const heal = action.effects.heals.reduce((sum, e) => sum + Math.max(0, Number(e.requested ?? e.amount) || 0), 0)
  const seenShields = new Set<string>()
  const shield = action.effects.shields.reduce((sum, e) => {
    const key = `${e.id ?? ''}|${e.targetId}|${floorDisplay(e.amount)}`
    if (seenShields.has(key)) return sum
    seenShields.add(key)
    return sum + floorDisplay(e.amount)
  }, 0)
  return [
    ...(heal > 0 ? [{ label: 'Лечение', amount: heal, color: HEAL_COLOR }] : []),
    ...(shield > 0 ? [{ label: 'Щит', amount: shield, color: SHIELD_COLOR }] : []),
  ]
}

export interface DamageRow {
  name: string
  damage: number
  sourceId?: string
}

export function damageRows(sim: Simulator): DamageRow[] {
  const rows = new Map<string, DamageRow>()
  for (const [id, damage] of sim.ownerDamage) {
    const unit = sim.roster.find(u => u.id === id)
    // The table is ally-character damage only; enemy units and their summons are not player stats.
    if (!unit || unit.side !== 'ally' || unit.kind !== 'char') continue
    rows.set(id, { name: unit.name, damage, sourceId: id })
  }
  return [...rows.values()].filter(row => row.damage > 0)
}

type DamagePart = { element: string; amount: number; color: string; dot?: boolean }

function damagePartsFromHits(hits: Array<Pick<CombatHitRecord, 'damage' | 'element' | 'attackType' | 'dotKind'>>, fallbackElement?: string): DamagePart[] {
  const byKey = new Map<string, DamagePart>()
  for (const hit of hits) {
    const amount = Math.max(0, Number(hit.damage) || 0)
    if (amount <= 0) continue
    const dotKey = hit.attackType === 'dot' && hit.dotKind ? `dot:${hit.dotKind}` : undefined
    const element = dotKey
      ? (dotDisplayName(hit.dotKind as DoT['kind']) || hit.dotKind!)
      : hit.attackType === 'true' ? 'True DMG' : (hit.element || fallbackElement || '')
    const key = dotKey ?? element
    const existing = byKey.get(key)
    if (existing) { existing.amount += amount; continue }
    byKey.set(key, {
      element,
      amount,
      color: dotKey ? '#84cc16' : (element === 'True DMG' ? TRUE_DAMAGE_COLOR : (DAMAGE_ELEMENT_COLORS[element] ?? '#f2c94c')),
      ...(dotKey ? { dot: true } : {}),
    })
  }
  return [...byKey.values()].sort((a, b) => b.amount - a.amount || a.element.localeCompare(b.element))
}

export function damageElementParts(action: CombatActionRecord, fallbackElement?: string): DamagePart[] {
  return damagePartsFromHits(action.attacks.flatMap(a => a.hits), fallbackElement)
}

export interface DamageSourcePart {
  sourceId?: string
  sourceName: string
  dot: boolean
  total: number
  parts: DamagePart[]
}

/** Damage split by the unit/mechanic that dealt it: direct hits vs DoT ticks from each applier.
 *  Keeps a turn card readable when it also contains DoT damage (e.g. enemy turn with ally DoTs,
 *  or ally turn with an enemy-applied DoT). */
export function damageSourceParts(action: CombatActionRecord, fallbackElement?: string): DamageSourcePart[] {
  const groups = new Map<string, { sourceId?: string; sourceName: string; dot: boolean; hits: CombatHitRecord[] }>()
  for (const attack of action.attacks) {
    for (const hit of attack.hits) {
      const amount = Math.max(0, Number(hit.damage) || 0)
      if (amount <= 0) continue
      const dot = hit.attackType === 'dot'
      const sourceId = hit.sourceId ?? attack.sourceId ?? action.sourceId
      const sourceName = hit.sourceName ?? attack.sourceName ?? (sourceId === action.sourceId ? action.sourceName : '')
      const key = `${sourceId ?? sourceName}|${dot ? 'dot' : 'hit'}`
      const group = groups.get(key) ?? { sourceId, sourceName: sourceName || action.sourceName || '—', dot, hits: [] }
      group.hits.push(hit)
      groups.set(key, group)
    }
  }
  return [...groups.values()]
    .map(group => ({
      sourceId: group.sourceId,
      sourceName: group.sourceName,
      dot: group.dot,
      total: group.hits.reduce((sum, hit) => sum + Math.max(0, Number(hit.damage) || 0), 0),
      parts: damagePartsFromHits(group.hits, fallbackElement),
    }))
    .sort((a, b) => (a.dot === b.dot ? b.total - a.total : a.dot ? 1 : -1))
}

export function damageDisplay(action: CombatActionRecord, fallbackElement?: string): { color: string; elation: boolean } {
  const hit = action.attacks.flatMap(a => a.hits).find(h => h.attackType === 'true' || h.element)
  const parts = damageElementParts(action, fallbackElement)
  const fallbackKey = hit?.attackType === 'true' ? 'True DMG' : (hit?.element ?? fallbackElement ?? '')
  return {
    color: parts[0]?.color ?? (fallbackKey === 'True DMG' ? TRUE_DAMAGE_COLOR : (DAMAGE_ELEMENT_COLORS[fallbackKey] ?? '#f2c94c')),
    elation: action.attacks.some(a => a.hits.some(h => h.attackType === 'elation')),
  }
}

let combatLogCopyHandler: ((event: ClipboardEvent) => void) | undefined

const COPY_TAG_TEXT: Record<string, string> = {
  attack: 'Атака', bonusAttack: 'Бонус-атака', extraTurn: 'Доп.Ход', ultimate: 'Ультимейт', coupDeMain: 'Coup de Main',
  enemyAttack: 'Атака врага', technique: 'Техника', summon: 'Призыв', timer: 'Таймер',
  effect: 'Эффект', counter: 'Контратака', dot: 'DoT', breakRestore: 'Восстановление из пробития', death: 'Смерть', state: 'Состояние', phase: 'Фаза',
}

/** Plain-text version of the visible action cards for clipboard copy (no visual changes). */
export function formatCombatLogText(actions: CombatActionRecord[], sim: Simulator): string {
  const blocks: string[] = []
  for (const action of actions) {
    const sourceName = action.sourceIds?.length
      ? action.sourceIds.map(id => sim.roster.find(u => u.id === id)?.name).filter(Boolean).join(' + ')
      : action.sourceName
    if (action.category === 'phase') {
      const lines = [`№${action.order} | AV ${action.av.toFixed(1)} | ACT ${action.turn} | ${action.abilityName}`]
      lines.push(sourceName || action.sourceName)
      const pt = action.phaseTransition
      if (pt) {
        const hpText = pt.hp !== undefined && pt.maxHp !== undefined
          ? ` · HP ${Math.round(pt.hp).toLocaleString('ru-RU')} / ${Math.round(pt.maxHp).toLocaleString('ru-RU')}`
          : ''
        lines.push(`Фаза ${pt.fromIndex + 1} → Фаза ${pt.index + 1}${hpText}`)
      }
      lines.push(`[${action.tags.map(tag => COPY_TAG_TEXT[tag] ?? tag).join(', ')}]`)
      blocks.push(lines.join('\n'))
      continue
    }
    const lines: string[] = []
    lines.push(`№${action.order} | AV ${action.av.toFixed(1)} | ACT ${action.turn} | ${action.abilityName}`)
    lines.push(sourceName || action.sourceName)

    const snap = (action.beforeSnapshot ?? action.afterSnapshot)?.units[action.sourceId ?? '']
    if (snap) {
      const vite: string[] = []
      if (snap.kind !== 'aha') vite.push(`HP ${Math.round(snap.hp)}/${Math.round(snap.maxHp)}`)
      if (snap.ultResource) vite.push(`${snap.ultResource.label} ${snap.ultResource.value}/${snap.ultResource.max}`)
      else if (snap.maxEnergy > 0) vite.push(`EN ${Math.round(snap.energy)}/${Math.round(snap.maxEnergy)}`)
      if (snap.shield > 0) vite.push(`Щит ${Math.round(snap.shield)}`)
      if (snap.maxToughness > 0) vite.push(`Tgh ${Math.round(snap.toughness)}/${Math.round(snap.maxToughness)}${(snap.toughnessBars ?? 0) > 1 ? ` [${snap.toughnessBarIndex ?? 1}/${snap.toughnessBars}]` : ''}${(snap.exoBars ?? []).map(b => ` · ${b.name ?? b.id} ${Math.round(b.current)}/${Math.round(b.max)}`).join('')}`)
      const teamSnap = action.afterSnapshot ?? action.beforeSnapshot
      if (teamSnap) {
        const spTotals = actionSpTotals(action)
        const split = spTotals.spent || spTotals.gained ? `; потрачено ${spTotals.spent}, получено ${spTotals.gained}` : ''
        vite.push(`ОД ${teamSnap.sp}/${teamSnap.maxSp}${action.spDelta ? ` (${action.spDelta > 0 ? '+' : ''}${action.spDelta}${split})` : split ? ` (${split.slice(2)})` : ''}`)
      }
      if (vite.length) lines.push(vite.join(' | '))
    }

    if (action.targetNames.length) lines.push(`Цели: ${action.targetNames.join(', ')}`)
    const targetGroups = actionTargetGroups(action)
    for (const group of targetGroups) {
      const names = group.ids.map(id => sim.roster.find(u => u.id === id)?.name).filter(Boolean)
      if (names.length) lines.push(`${group.label} ${names.join(', ')}`)
    }
    const unitSnapshot = action.afterSnapshot?.units[action.sourceId ?? ''] ?? action.beforeSnapshot?.units[action.sourceId ?? '']
    const ALWAYS_SHOW_RUNTIME = new Set(['assist', 'assistFreeLeft', 'verdictLeft', 'decimationLeft'])
    const runtimeSnapshot = unitSnapshot?.runtime ?? {}
    const counters = Object.entries(runtimeSnapshot)
      .filter(([key, value]) => typeof value === 'number' && (value !== 0 || ALWAYS_SHOW_RUNTIME.has(key)) && !COPY_RUNTIME_SKIP.has(key))
      .map(([key, value]) => {
        if (key === 'assist' && typeof runtimeSnapshot.assistCap === 'number') {
          return `${COPY_RUNTIME_LABELS[key] ?? key} ${value}/${runtimeSnapshot.assistCap}`
        }
        return `${COPY_RUNTIME_LABELS[key] ?? key} ${value}`
      })
    if (unitSnapshot?.cb) counters.push(`Certified Banger ${unitSnapshot.cb}`)
    if (counters.length) lines.push(`Ресурсы: ${counters.join(' · ')}`)
    const sourceElem = action.sourceId ? sim.roster.find(u => u.id === action.sourceId)?.elem : undefined
    const sourceParts = damageSourceParts(action, sourceElem)
    if (sourceParts.length <= 1 && !sourceParts[0]?.dot) {
      const parts = damageElementParts(action, sourceElem)
      lines.push(`Урон: ${parts.length
        ? parts.map(p => `${Math.round(p.amount).toLocaleString()} ${p.element}`).join(' / ')
        : (action.totalDamage > 0 ? Math.round(action.totalDamage).toLocaleString() : '—')}`)
    } else {
      for (const group of sourceParts) {
        const label = group.dot ? `DoT ${group.sourceName}` : `Урон: ${group.sourceName}`
        lines.push(`${label}: ${group.parts.map(p => `${Math.round(p.amount).toLocaleString()} ${p.element}`).join(' / ')}`)
      }
    }
    if (action.toughnessDamage > 0) lines.push(`Tgh: ${Math.round(action.toughnessDamage).toLocaleString()}`)

    const hits = action.attacks.flatMap(a => a.hits)
    const crit = hits.filter(h => h.crit).length
    const broken = hits.some(h => h.breakdown?.broken)
    lines.push(`${hits.length} попад.${crit ? ` (${crit} крит)` : ''}${broken ? ' | Пробитие' : ''}`)

    const support = supportSummaryParts(action)
    if (support.length) lines.push(support.map(s => `${s.label}: ${Math.round(s.amount).toLocaleString()}`).join(' / '))

    const effectCount = [
      ...action.effects.buffs, ...action.effects.debuffs, ...action.effects.dots,
      ...action.effects.shields, ...action.effects.shieldDamage, ...action.effects.heals,
    ].filter(effect => !isNeutralEffect(effect)).length
    const eventCount = loggableOtherEvents(action).length
    lines.push(`${effectCount} эфф.${eventCount ? ` · ${eventCount} событий` : ''}`)
    lines.push(`[${action.tags.map(tag => COPY_TAG_TEXT[tag] ?? tag).join(', ')}]`)

    // Detailed lines that the card/inspector shows, so copying is not lossy.
    const gifts = action.events.filter(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')
    for (const gift of gifts) {
      const p = gift.payload as Record<string, unknown>
      lines.push(`Gift: ${String(p.gift ?? '?')} · Grand ${Number(p.grand ?? 0)}/${Number(p.grand ?? 0) + Number(p.minor ?? 0)} (${(Number(p.chance ?? 0) * 100).toFixed(1)}%) · pity ${Number(p.pity ?? 0)}`)
    }
    const spLosses = action.events.filter(e => e.type === 'SP_LOSS')
    for (const loss of spLosses) {
      const n = Number(loss.payload?.n ?? 0)
      const eq = typeof loss.payload?.equivalent === 'string' ? ` (${loss.payload.equivalent})` : ''
      lines.push(`ОД: -${n}${eq}`)
    }
    const spGains = action.events.filter(e => e.type === 'SP_GAIN')
    for (const gain of spGains) {
      const n = Number(gain.payload?.n ?? 0)
      if (n > 0) lines.push(`ОД: +${n}`)
    }
    const energyRows = action.effects.energyChanges.filter(row => row.delta !== 0)
    for (const row of energyRows) {
      lines.push(`Energy: ${row.targetName} ${row.delta > 0 ? '+' : ''}${Math.round(row.delta)}`)
    }
    const detailHits = action.attacks.flatMap(attack => attack.hits.map(hit => ({ attack, hit })))
    if (detailHits.length) {
      lines.push('Попадания:')
      for (const { attack, hit } of detailHits) {
        const crit = hit.crit ? ' CRIT' : ''
        const broken = hit.breakdown?.broken ? ' BREAK' : ''
        const sourceName = hit.sourceName ?? attack.sourceName
        const sourcePrefix = sourceName ? `${sourceName} → ` : ''
        lines.push(`  ${hit.label ?? attack.abilityName} · ${sourcePrefix}${hit.targetName}: ${Math.round(hit.damage).toLocaleString()}${crit}${broken}`)
      }
    }
    const effectRows = [
      ...action.effects.buffs.map(effect => ({ effect, kind: 'Бафф' })),
      ...action.effects.debuffs.map(effect => ({ effect, kind: 'Дебафф' })),
      ...action.effects.dots.map(effect => ({ effect, kind: 'DoT' })),
      ...action.effects.shields.map(effect => ({ effect, kind: 'Щит' })),
    ]
    if (effectRows.length) {
      lines.push('Эффекты:')
      // One final row per (kind, name, target), then merge equal-stack rows across targets.
      const perTarget = new Map<string, { kind: string; name: string; stacks: number; turns?: number; target: string }>()
      for (const { effect, kind } of effectRows) {
        const stacks = Number((effect as { stacks?: number }).stacks ?? 1)
        const turns = (effect as { turns?: number }).turns
        const name = String((effect as { name?: string }).name ?? '?')
        const target = effectTargetFor(effect as EffectIdentity, sim).name
        const key = `${kind}|${name}|${target}`
        const prev = perTarget.get(key)
        if (prev) {
          prev.stacks = Math.max(prev.stacks, stacks)
          if (turns !== undefined) prev.turns = turns
        } else {
          perTarget.set(key, { kind, name, stacks, turns, target })
        }
      }
      const groupedEffects = new Map<string, { kind: string; name: string; stacks: number; turns?: number; targets: string[] }>()
      for (const row of perTarget.values()) {
        // One row per effect name: targets are listed together and the row shows the highest stack.
        const key = `${row.kind}|${row.name}|${row.turns ?? ''}`
        const prev = groupedEffects.get(key)
        if (prev) {
          prev.stacks = Math.max(prev.stacks, row.stacks)
          if (!prev.targets.includes(row.target)) prev.targets.push(row.target)
        } else {
          groupedEffects.set(key, { kind: row.kind, name: row.name, stacks: row.stacks, turns: row.turns, targets: [row.target] })
        }
      }
      for (const row of groupedEffects.values()) {
        const duration = row.turns === undefined ? '' : row.turns === Infinity ? ' · ∞' : ` · ${row.turns} ход.`
        const stackSuffix = row.name === 'Elation Debt' ? '' : row.stacks > 1 ? ` x${row.stacks}` : ''
        lines.push(`  ${row.kind}: ${row.name}${stackSuffix}${duration} → ${row.targets.join(', ')}`)
      }
    }
    const otherEvents = loggableOtherEvents(action)
    if (otherEvents.length) {
      lines.push('События:')
      for (const event of otherEvents) {
        lines.push(`  ${OTHER_EVENT_LABELS[event.type] ?? event.type}: ${formatOtherDescription(event.description)}`)
      }
    }
    blocks.push(lines.join('\n'))
  }
  return blocks.length ? blocks.join('\n\n') + '\n' : ''
}

function actionEntityKind(action: CombatActionRecord): keyof typeof ACTION_ENTITY_COLORS | undefined {
  if (action.category === 'timer') return 'timer'
  if (action.category === 'summon') return 'summon'
  return undefined
}

function formatSpDelta(delta: number | undefined): string {
  const value = Math.round(Number(delta ?? 0))
  return `${value >= 0 ? '+' : ''}${value}`
}

/** Separate gross SP gained / spent inside one action (the net `spDelta` hides refills). */
function actionSpTotals(action: CombatActionRecord): { spent: number; gained: number } {
  let spent = 0
  let gained = 0
  for (const c of action.effects.spChanges) {
    if (c.delta < 0) spent += -c.delta
    else gained += c.delta
  }
  return { spent, gained }
}

function formatSignedWhole(delta: number): string {
  const value = Math.round(Number(delta) || 0)
  return `${value >= 0 ? '+' : ''}${value}`
}

function formatEnergyDelta(delta: number): string {
  return `${formatSignedWhole(delta)} EN`
}

function weaknessIcons(unit: Pick<SnapshotUnit, 'weaknesses'> | undefined): HTMLElement | undefined {
  if (!unit?.weaknesses?.length) return undefined
  const row = el('span', 'simWeaknessIcons')
  for (const weak of unit.weaknesses) {
    row.append(iconNode(elemIconUrl(weak), weak, {
      cls: 'simWeaknessIcon', size: 14, fit: 'contain',
      fallbackText: safeInitial(weak), tint: DAMAGE_ELEMENT_COLORS[weak] ?? '#e6ebf2', title: `Слабость: ${weak}`,
    }))
  }
  return row
}

function isNeutralEffect(effect: any): boolean {
  if (effect?.id === 'genius_def') return true
  if (effect?.name === 'Gear' || effect?.name === 'Gear hit mods' || effect?.name === 'Traces') return true
  const provenance = String(effect?.provenance?.sourceKind ?? '')
  return provenance === 'trace'
}

const ABSOLUTE_MOD_STATS = new Set<string>()
const COPY_RUNTIME_SKIP = new Set(['energyStartFrac', 'skillUses', 'engageLeft', 'ex', 'eidolon', 'assistCap'])
const COPY_RUNTIME_LABELS: Record<string, string> = {
  thrill: 'Thrill', engageCount: 'Engagement', engageGrand: 'Grand', engageMinor: 'Minor',
  engagePity: 'Pity', engageLeft: 'EF uses', swMmr: 'Hidden MMR', aureus: 'Flying Aureus',
  mydeiCharge: 'Charge', newbud: 'Newbud', cyRec: 'Recollection', pearlRep: 'Repellency',
  ashCharge: 'FUA Charge', ashGlut: 'Gluttony', mbChg: 'Charge to FUA', energyOverflow: 'Overflow Energy',
  mw: 'Moral Will', karma: 'Karma', merit: 'Merit', ink: 'Ink', thunderCore: 'Thunder Core',
  assist: 'Assist Skill uses', assistFreeLeft: 'Assist triggers left',
  verdictLeft: 'Verdict Ults left', decimationLeft: 'Decimation hits left',
}
const ABILITY_LABELS: Record<string, string> = {
  basic: 'Basic ATK', skill: 'Skill', ult: 'Ultimate', talent: 'Talent',
  technique: 'Technique', fua: 'Follow-up Attack', add: 'Additional DMG',
  memo: 'Memosprite', other: 'другой способности',
}

function modIsAbsolute(stat: string): boolean {
  return /flat/i.test(stat) || ABSOLUTE_MOD_STATS.has(stat)
}

function modDisplayValue(mod: { stat: string; value: number }): string {
  const absolute = modIsAbsolute(mod.stat)
  const value = absolute ? mod.value : mod.value * 100
  const number = Number.isInteger(value) ? String(value) : value.toFixed(1)
  return `${value > 0 ? '+' : ''}${number}${absolute ? '' : '%'}`
}

function statPhrase(stat: string): string {
  if (stat === 'vulnAll') return 'Уязвимость ко всем типам урона'
  const elem = stat.match(/^vuln:(.+)$/)?.[1]
  if (elem) return `Уязвимость к ${elem} урону`
  const vulnType = stat.match(/^vulnType:(.+)$/)?.[1]
  if (vulnType) return `Уязвимость к ${vulnType} урону`
  const dmg = stat.match(/^(?:dmg|boost|critDmgTaken):(.+)$/)?.[1]
  if (dmg) return `${dmg} DMG`
  return STAT_LABELS[stat]?.replace(/%+$/, '') ?? stat
}

function describeMod(mod: { stat: string; value: number; whenAbility?: string[] }): string {
  const magnitude = modDisplayValue(mod).replace(/^[+-]/, '')
  if (mod.stat === 'aggro') return `Агро ${modDisplayValue(mod)}.`
  if (mod.stat === 'weaken') return `Наносимый урон -${magnitude}.`
  if (mod.stat === 'mitigation') return `Получаемый урон -${magnitude}.`
  const phrase = statPhrase(mod.stat)
  if (/^(?:vuln|critDmgTaken)/.test(mod.stat)) return `${phrase} ${modDisplayValue(mod)}.`
  return mod.value >= 0 ? `Увеличивает ${phrase} на ${magnitude}.` : `Снижает ${phrase} на ${magnitude}.`
}

function effectDescriptionFor(effect: any, kind: EffectKind): string | undefined {
  const parts: string[] = []
  if (kind === 'dot') parts.push(`${effect.element ?? 'Physical'} DoT: ${effect.damage ?? 0} урона за ход.`)
  if (kind === 'shield') parts.push(`Поглощает ${floorDisplay(effect.amount ?? effect.shield ?? 0).toLocaleString()} урона.`)
  if (kind === 'removal') parts.push(`Снимает ${effect.name || 'эффект'}.`)
  if (kind === 'debuff' && effect.breakDamage !== undefined) parts.push(`Урон слома: ${floorDisplay(effect.breakDamage).toLocaleString()}.`)
  const stacks = Math.max(1, Number(effect.stacks) || 1)
  for (const mod of effect.mods ?? []) parts.push(describeMod({ ...mod, value: mod.value * stacks }))
  return parts.length > 0 ? parts.join(' ') : undefined
}

function effectAbilityFor(effect: any): string | undefined {
  const provenance = effect?.provenance
  if (!provenance) return undefined
  if (provenance.abilityName) return provenance.abilityName
  if (provenance.abilitySlot) return ABILITY_LABELS[provenance.abilitySlot] ?? provenance.abilitySlot
  if (provenance.sourceKind && provenance.sourceKind !== 'unknown') return provenance.sourceKind
  return undefined
}

function gearIconFor(effect: EffectIdentity, sim: Simulator): string | undefined {
  if (effect.sourceId !== 'gear' || !effect.appliedById) return undefined
  const gear = sim.gearMap.get(effect.appliedById)
  if (!gear) return undefined
  const sets = [...(gear.relicSets4 ?? []), ...(gear.relicSets ?? []), ...(gear.planar ? [gear.planar] : [])] as Array<{ id?: string; name?: string }>
  const identity = `${effect.id ?? ''} ${effect.name ?? ''}`.toLowerCase()
  const setName = sets.find(s => !!s.id && identity.includes(String(s.id).toLowerCase()))?.id
    ?? (effect.provenance?.sourceKind === 'relic' ? sets[0]?.id : undefined)
  if (setName) return gearIconUrl(gear.planar?.id === setName ? 'planar' : 'relic', setName)
  const coneId = (gear.cone as { id?: string } | undefined)?.id
  if (coneId) return gearIconUrl('cone', coneId)
  return undefined
}

let renderEffectsTabImpl: ((action: CombatActionRecord, sim: Simulator, content: HTMLElement, scopeId?: string) => void) | undefined

export function renderEffectSummary(action: CombatActionRecord, sim: Simulator, content: HTMLElement, scopeId?: string): void {
  if (renderEffectsTabImpl) renderEffectsTabImpl(action, sim, content, scopeId)
}

export function snapshotEffectModTotals(unit: SnapshotUnit): Record<string, number> {
  const totals: Record<string, number> = {}
  for (const effect of [...unit.buffs, ...unit.debuffs]) {
    for (const mod of effect.mods ?? []) {
      const conditional = Array.isArray((mod as { whenAbility?: unknown }).whenAbility)
      if (conditional) continue
      totals[mod.stat] = (totals[mod.stat] ?? 0) + mod.value * (effect.stacks ?? 1)
    }
  }
  return totals
}

type EffectKind = 'buff' | 'debuff' | 'dot' | 'shield' | 'neutral' | 'removal'

interface EffectIdentity {
  id?: string
  name?: string
  targetId?: string
  targetName?: string
  sourceId?: string
  sourceName?: string
  appliedById?: string
  provenance?: { sourceKind?: string; abilityName?: string; abilitySlot?: string }
}

function effectIconFor(effect: { name: string; kind?: EffectKind; sourceId?: string; mods?: Array<{ stat: string; value: number }> }): string | undefined {
  const mod = effect.mods?.[0]
  if (effect.sourceId === 'gear' && mod) {
    const gearStatIcon = statIconUrlForKey(mod.stat)
    if (gearStatIcon) return gearStatIcon
  }
  const direct = effectIconUrl(effect.name)
  if (direct) return direct
  if (mod) {
    const statIcon = statIconUrlForKey(mod.stat)
    if (statIcon) return statIcon
  }
  // Always render an image: a missing manifest key must not degrade to a letter chip.
  if (effect.kind === 'shield') return effectIconUrl('Shield') ?? '/icons/buffs/Shield.png'
  if (effect.kind === 'debuff' || effect.kind === 'dot' || effect.kind === 'removal') return effectIconUrl('DoT') ?? '/icons/buffs/DoT.png'
  return effectIconUrl('Buff') ?? '/icons/buffs/Buff.png'
}

function entityIconUrl(unit: { name?: string; side?: string; kitId?: string; ownerId?: string } | undefined, sim: Simulator): string | undefined {
  if (!unit) return undefined
  return unit.side === 'enemy' ? enemyIconUrl(unit.name ?? '') : unitIconUrl(unit, sim)
}

function effectSourceFor(effect: EffectIdentity, sim: Simulator): { name: string; url?: string } {
  const isGear = effect.sourceId === 'gear'
  const sourceId = isGear ? effect.appliedById : effect.sourceId ?? effect.appliedById
  const unit = sourceId && sourceId !== 'gear' ? sim.roster.find(u => u.id === sourceId) : undefined
  const gearKind = effect.provenance?.sourceKind === 'lightCone' ? 'Световой конус'
    : effect.provenance?.sourceKind === 'relic' ? 'Набор реликвий' : 'Снаряжение'
  const gearName = isGear && effect.name ? `${gearKind} · ${effect.name}` : ''
  const name = unit && isGear ? [unit.name, gearName].filter(Boolean).join(' · ') : unit?.name ?? effect.sourceName ?? gearName
  const url = isGear ? gearIconFor(effect, sim) ?? entityIconUrl(unit, sim) : entityIconUrl(unit, sim)
  return { name: name || '—', url }
}

function effectTargetFor(effect: EffectIdentity, sim: Simulator): { name: string; url?: string } {
  const unit = effect.targetId ? sim.roster.find(u => u.id === effect.targetId) : undefined
  const name = unit?.name ?? effect.targetName ?? ''
  return { name: name || '—', url: entityIconUrl(unit, sim) }
}

function formatEffectMod(mod: { stat: string; value: number; whenAbility?: string[] }): string {
  const condition = mod.whenAbility?.length ? ` [${mod.whenAbility.join('/')}]` : ''
  return `${mod.stat}: ${modDisplayValue(mod)}${condition}`
}

function formatEffectModTotal(mod: { stat: string; value: number; whenAbility?: string[] }, stacks: number): string {
  return formatEffectMod({ ...mod, value: mod.value * Math.max(1, stacks || 1) })
}

export interface SimPanelHandle {
  root: HTMLElement
  refresh: () => void
}

const mounted = new WeakMap<HTMLElement, SimPanelHandle>()

export function initSimulationPanel(host: HTMLElement, store: PartyStore): SimPanelHandle {
  const prev = mounted.get(host)
  if (prev) { prev.refresh(); return prev }

  host.innerHTML = ''
  const root = el('div', 'simulationRoot')
  host.append(root)

  // --- Header ---
  const header = el('header', 'simHeader')
  const title = el('h1', 'simTitle')
  title.textContent = 'Симуляция боя'
  header.append(title)
  root.append(header)

  // --- Main content ---
  const main = el('div', 'simMain')
  root.append(main)

  // Left: Party summary + Battle params
  const leftCol = el('div', 'simLeft')
  main.append(leftCol)

  // Right: Results
  const rightCol = el('div', 'simRight')
  main.append(rightCol)

  // --- Party Summary ---
  const partySection = section('Активный отряд')
  leftCol.append(partySection)

  const partySummary = el('div', 'simPartySummary')
  partySection.append(partySummary)

  // --- Battle Parameters ---
  // Encounter selection lives in its own tab (BATTLE → Энкаунтер); this panel keeps the compact
  // per-wave icon preview plus the run controls.
  const paramsSection = section('Параметры боя')
  const paramsContainer = el('div', 'simParams')
  paramsSection.append(paramsContainer)
  leftCol.append(paramsSection)

  const battleSummary = el('div', 'simEncounterSummary')
  paramsContainer.append(battleSummary)

  // Selection controls mount into `#encounterRoot` when the encounter tab exists; tests and the
  // CLI harness that only mount the simulation root keep the old inline placement.
  const encounterHost = document.getElementById('encounterRoot')
  const selectionSection = section('Выбор энкаунтера')
  selectionSection.classList.add('simEncounterPanel')
  const selectionContainer = el('div', 'simParams')
  selectionContainer.style.display = 'flex'
  selectionContainer.style.flexDirection = 'column'
  selectionContainer.style.gap = '16px'
  const encounterSettings = el('section', 'encounter-settings')
  const settingsTitle = el('div', 'encounter-settings__title')
  settingsTitle.textContent = 'ВЫБОР ЭНКАУНТЕРА'
  const encounterToolbar = el('div', 'encounter-toolbar')
  encounterSettings.append(settingsTitle, encounterToolbar)
  const encounterPreviewCol = el('div', 'encounterPreviewCol')
  selectionContainer.append(encounterSettings, encounterPreviewCol)
  selectionSection.append(selectionContainer)
  if (encounterHost) {
    encounterHost.innerHTML = ''
    const encounterHeader = el('header', 'simHeader')
    const encounterTitle = el('h1', 'simTitle')
    encounterTitle.textContent = 'Энкаунтер'
    encounterHeader.append(encounterTitle)
    encounterHost.append(selectionSection)
  } else {
    leftCol.append(selectionSection)
  }

  // Encounter type toggle (custom vs endgame): hidden radios preserve state; visible control
  // is the segmented type group in the single toolbar row.
  const hiddenModes = el('div', 'encounterModeHidden')
  const customRadio = el('input') as HTMLInputElement
  customRadio.type = 'radio'
  customRadio.name = 'encounterMode'
  customRadio.value = 'custom'
  customRadio.checked = true
  const customLabel = el('label')
  customLabel.textContent = 'Свой энкаунтер'
  customLabel.prepend(customRadio)

  const endgameRadio = el('input') as HTMLInputElement
  endgameRadio.type = 'radio'
  endgameRadio.name = 'encounterMode'
  endgameRadio.value = 'endgame'
  const endgameLabel = el('label')
  endgameLabel.textContent = 'Эндгейм'
  endgameLabel.prepend(endgameRadio)
  hiddenModes.append(customLabel, endgameLabel)
  encounterSettings.append(hiddenModes)

  const typeGroup = el('div', 'toolbar-group')
  const modeRow = el('div', 'segmented encounterModeRow')
  const modeButtons = new Map<'custom' | 'endgame', HTMLButtonElement>()
  for (const [value, label] of [['custom', 'Свой энкаунтер'], ['endgame', 'Эндгейм']] as const) {
    const btn = el('button', 'seg encounterModeBtn' + (value === 'custom' ? ' active is-active' : '')) as HTMLButtonElement
    btn.type = 'button'
    btn.dataset.mode = value
    btn.textContent = label
    btn.onclick = () => {
      const radio = value === 'custom' ? customRadio : endgameRadio
      radio.checked = true
      for (const [k, b] of modeButtons) {
        b.classList.toggle('active', k === value)
        b.classList.toggle('is-active', k === value)
      }
      toggleBuilder()
    }
    modeButtons.set(value, btn)
    modeRow.append(btn)
  }
  typeGroup.append(modeRow)

  // Endgame mode: four mode buttons (MoC live; PF/AS/AA reserved until their data lands).
  const modeGroup = el('div', 'toolbar-group')
  modeGroup.dataset.when = 'endgame'
  const endgameModeSel = el('select') as HTMLSelectElement
  for (const mode of ['MoC', 'PF', 'AS', 'AA']) {
    const opt = el('option')
    opt.value = mode
    opt.textContent = mode
    endgameModeSel.append(opt)
  }
  endgameModeSel.style.display = 'none'

  const endgameModeRow = el('div', 'segmented endgameModeRow')
  const endgameModeButtons = new Map<string, HTMLButtonElement>()
  const paintModeButtons = (): void => {
    for (const [k, b] of endgameModeButtons) {
      b.classList.toggle('active', k === endgameModeSel.value)
      b.classList.toggle('is-active', k === endgameModeSel.value)
    }
  }
  for (const mode of ['MoC', 'PF', 'AS', 'AA'] as const) {
    const btn = el('button', 'seg endgameModeBtn' + (mode === 'MoC' ? ' active is-active' : '')) as HTMLButtonElement
    btn.type = 'button'
    btn.dataset.mode = mode
    btn.textContent = mode
    if (mode !== 'MoC') { btn.disabled = true; btn.title = 'Скоро' }
    btn.onclick = () => {
      if (btn.disabled) return
      endgameModeSel.value = mode
      paintModeButtons()
      updateEndgameVersions()
      persistPrefs()
    }
    endgameModeButtons.set(mode, btn)
    endgameModeRow.append(btn)
  }
  modeGroup.append(endgameModeSel, endgameModeRow)

  // Version selector: one button (label + dates + version + chevron) opens the version modal.
  const versionGroup = el('div', 'toolbar-group')
  versionGroup.dataset.when = 'endgame'
  const endgameVersionSel = el('select') as HTMLSelectElement
  endgameVersionSel.style.display = 'none'
  const versionBtn = el('button', 'version-btn endgameVersionBtn') as HTMLButtonElement
  versionBtn.type = 'button'
  const versionLabel = el('span', 'endgameVersionLabel')
  versionLabel.textContent = 'Выбрать версию'
  const versionChevron = el('span', 'chevron')
  versionChevron.textContent = '▾'
  versionChevron.setAttribute('aria-hidden', 'true')
  versionBtn.append(versionLabel, versionChevron)
  versionGroup.append(endgameVersionSel, versionBtn)

  // Stage: compact select (self-explanatory; accessible name via aria-label).
  const stageGroup = el('label', 'toolbar-group encounterSelectLabel')
  stageGroup.dataset.when = 'endgame'
  const endgameStageSel = el('select') as HTMLSelectElement
  endgameStageSel.className = 'select-compact'
  endgameStageSel.setAttribute('aria-label', 'Стадия')
  stageGroup.append(endgameStageSel)

  // Half: segmented Node buttons (third button appears when data has 3 rooms).
  const halfGroup = el('div', 'toolbar-group')
  halfGroup.dataset.when = 'endgame'
  const endgameRoomRow = el('div', 'segmented endgameRoomRow')
  endgameRoomRow.setAttribute('role', 'group')
  endgameRoomRow.setAttribute('aria-label', 'Половина')
  const endgameRoomSel = el('select') as HTMLSelectElement
  endgameRoomSel.style.display = 'none'
  endgameRoomSel.setAttribute('aria-label', 'Половина')
  halfGroup.append(endgameRoomRow, endgameRoomSel)

  // Battle selector is kept for PF/AS data compatibility but not shown in the compact panel.
  const endgameBattleSel = el('select') as HTMLSelectElement
  endgameBattleSel.style.display = 'none'

  encounterToolbar.append(typeGroup, modeGroup, versionGroup, stageGroup, halfGroup, endgameBattleSel)

  // Live preview of the selected encounter, right of the controls.
  const encounterSummary = el('div', 'simEncounterSummary encounterSummaryPreview')
  encounterPreviewCol.append(encounterSummary)

  // --- Custom Encounter Builder ---
  const builderSection = section('Конструктор энкаунтера')
  builderSection.style.display = 'none'
  const builderContainer = el('div', 'encounterBuilder')
  builderSection.append(builderContainer)
  encounterPreviewCol.insertBefore(builderSection, encounterSummary)

  // State for custom encounter (starts from an editable copy of the built-in example encounter)
  let customEncounter: EncounterSpec = {
    id: 'custom',
    mode: 'Custom',
    waves: SIM_ENCOUNTER.waves.map(wave => wave.map(group => ({ ...group, weaknesses: [...group.weaknesses] }))),
    cycles: SIM_ENCOUNTER.cycles ?? 8,
  }

  /** Waves of the currently selected encounter (preset / custom / endgame with the chosen half). */
  function currentWaves(): EnemySpec[][] {
    if (endgameRadio.checked) {
      const mode = endgameModeSel.value as EndgameMode
      const version = endgameVersionSel.value
      const stageId = endgameStageSel.value
      if (!version || !stageId) return []
      const stage = endgameStage(mode, version, stageId)
      if (!stage) return []
      if ((mode === 'MoC' || mode === 'AA') && endgameRoomSel.value !== '') {
        const room = stage.rooms[Number(endgameRoomSel.value)]
        return room ? (room.waves ?? [room.enemies]) : []
      }
      return stage.battles[0]?.waves ?? []
    }
    if (customRadio.checked) return customEncounter.waves
    return SIM_ENCOUNTER.waves
  }

  /** Rooms of the currently selected encounter, with their real wave split. */
  function currentNodes(): Array<{ id: string; waves: EnemySpec[][]; invasionLevel?: number; voracityHpRatio?: number; invasionDesc?: string }> {
    if (endgameRadio.checked) {
      const mode = endgameModeSel.value as EndgameMode
      const version = endgameVersionSel.value
      const stageId = endgameStageSel.value
      if (!version || !stageId) return []
      const stage = endgameStage(mode, version, stageId)
      if (!stage) return []
      if ((mode === 'MoC' || mode === 'AA') && endgameRoomSel.value !== '') {
        const room = stage.rooms[Number(endgameRoomSel.value)]
        return room ? [{ id: room.id, waves: room.waves ?? [room.enemies], invasionLevel: room.invasionLevel, voracityHpRatio: room.voracityHpRatio, invasionDesc: room.invasionDesc }] : []
      }
      return stage.rooms.map(room => ({ id: room.id, waves: room.waves ?? [room.enemies], invasionLevel: room.invasionLevel, voracityHpRatio: room.voracityHpRatio, invasionDesc: room.invasionDesc }))
    }
    if (customRadio.checked) return [{ id: '', waves: customEncounter.waves }]
    return [{ id: '', waves: SIM_ENCOUNTER.waves }]
  }

  /** Compact battle params: enemy icons grouped by wave, with a wave label. */
  function updateNodeHighlight(): void {
    const sel = endgameRoomSel.value !== '' ? Number(endgameRoomSel.value) : 0
    encounterSummary.querySelectorAll<HTMLElement>('[data-node-index]').forEach(elm => {
      const idx = Number(elm.dataset.nodeIndex)
      const on = idx === sel
      elm.classList.toggle('is-selected', on)
      elm.style.borderColor = on ? '#f0c040' : ''
      elm.style.boxShadow = on ? '0 0 0 1px rgba(240,192,64,.25), 0 0 18px rgba(240,192,64,.08)' : 'none'
      elm.style.backgroundColor = on ? 'rgba(240,192,64,.04)' : ''
    })
  }

  function renderBattleSummary(): void {
    battleSummary.innerHTML = ''
    for (const [wi, wave] of currentWaves().entries()) {
      const row = el('div', 'simEncounterWave')
      const label = el('span', 'simEncounterWaveLabel')
      label.textContent = `Волна ${wi + 1}`
      row.append(label)
      for (const group of wave) {
        for (let i = 0; i < Math.max(1, group.count); i++) {
          if (!group.name) continue
          row.append(iconNode(enemyIconUrl(group.name), group.name, {
            cls: 'encounterEnemyIcon', size: 30, fit: 'contain',
            fallbackText: safeInitial(group.name), tint: '#f5d76e', title: group.name,
          }))
        }
      }
      if (row.children.length > 1) battleSummary.append(row)
    }

    // Encounter tab: full enemy cards, exactly like the version picker preview.
    // In custom mode show only the custom encounter preview, never the endgame selection.
    encounterSummary.innerHTML = ''
    encounterSummary.style.display = ''
    if (!endgameRadio.checked) {
      if (customRadio.checked) {
        const customNodes = currentNodes()
        encounterSummary.append(nodesPreview(customNodes, 0))
      }
      return
    }
    const _mode = (endgameModeSel.value as EndgameMode)
    const _version = endgameVersionSel.value
    const _stage = endgameStage(_mode, _version, endgameStageSel.value)
    const _allNodes = _stage ? _stage.rooms.map(room => ({ id: room.id, waves: room.waves ?? [room.enemies], invasionLevel: room.invasionLevel, voracityHpRatio: room.voracityHpRatio, invasionDesc: room.invasionDesc })) : currentNodes()
    const _sel = endgameRoomSel.value !== '' ? Number(endgameRoomSel.value) : (_allNodes.length > 1 ? 0 : undefined)

    const _effects = endgameEffects(_mode, _version)
    const _eff = _effects[0]
    if (_eff) {
      const head = el('div', 'encStageHead')
      const title = el('div', 'encStageTitle')
      title.textContent = _eff.label
      const meta = el('div', 'encStageMeta')
      const period = (_eff.liveBegin || _eff.begin) ? (String(_eff.liveBegin||_eff.begin).slice(0,10) + ' ~ ' + String(_eff.liveEnd||_eff.end).slice(0,10)) : ''
      meta.textContent = [period, 'v' + _version, _eff.rotationId ? 'Season ID ' + _eff.rotationId : ''].filter(Boolean).join('  ·  ')
      head.append(title, meta)
      encounterSummary.append(head)

      const buff = el('div', 'egBuff encStageBuff')
      const buffName = el('div', 'egBuffName'); buffName.textContent = 'Stage buff'; buff.append(buffName)
      const buffDesc = el('div', 'egBuffDesc')
      paintNumbers(buffDesc, String(_eff.description ?? '').replace(/^Start:.*?(?:AM|PM)\s*/i, '').replace(/\\n/g, '\n').trim())
      buff.append(buffDesc)
      encounterSummary.append(buff)
    }

    if (_stage) {
      const cap = el('div', 'egWaveCaption')
      cap.textContent = _stage.title + ' · Lv. ' + (_stage.battles[0]?.level ?? _stage.enemyLevels?.[0] ?? 0)
      encounterSummary.append(cap)
    }

    encounterSummary.append(nodesPreview(_allNodes, _sel))
  }

  function commitCustom(): void {
    renderBattleSummary()
    persistPrefs()
  }

  function _renderBuilder(): void {
    builderContainer.innerHTML = ''
    for (let wi = 0; wi < customEncounter.waves.length; wi++) {
      const wave = customEncounter.waves[wi]
      const waveDiv = el('div', 'encounterWave')
      const waveHeader = el('div', 'encounterWaveHeader')
      const waveTitle = el('span')
      waveTitle.textContent = `Волна ${wi + 1}`
      const removeWaveBtn = el('button', 'iconBtn danger small')
      removeWaveBtn.textContent = '×'
      removeWaveBtn.title = 'Удалить волну'
    removeWaveBtn.setAttribute('aria-label', 'Удалить волну')
      removeWaveBtn.disabled = customEncounter.waves.length === 1
      removeWaveBtn.onclick = () => {
        customEncounter.waves.splice(wi, 1)
        _renderBuilder()
      }
      waveHeader.append(waveTitle, removeWaveBtn)
      waveDiv.append(waveHeader)

      for (let gi = 0; gi < wave.length; gi++) {
        const group = wave[gi]
        const groupDiv = el('div', 'encounterGroup')
        const pickBtn = el('button', 'encounterPickBtn')
        pickBtn.textContent = group.name || 'Выбрать врага...'
        pickBtn.onclick = () => {
          openEnemyPicker({
            mode: (endgameModeSel.value as any) || 'all',
            onSelect: (variant: EnemyVariant, _definition: EnemyDefinition) => {
              const level = group.level ?? 80
              const statRow = getEnemyStatRow(variant, level)
              const tm: any = (variant as any).toughnessModel
              const segs = tm?.segments as Array<{ value?: number; count?: number }> | undefined
              const toughnessBars = segs && segs.length > 0 && (segs.length > 1 || (segs[0]?.count ?? 1) > 1)
                ? segs.flatMap(seg => Array(Math.max(1, seg.count ?? 1)).fill(seg.value ?? tm?.primary ?? 30))
                : undefined
              group.name = variant.title
              group.count = 1
              group.hp = statRow?.hp ?? 25000
              group.spd = statRow?.spd ?? 132
              group.level = level
              group.toughness = toughnessBars ? toughnessBars[0]! : (tm?.primary ?? 30)
              ;(group as any).toughnessBars = toughnessBars
              const hpPhases = endgameHpPhasesForName(variant.title) ?? endgameHpPhasesForName(variant.baseName)
              ;(group as any).hpPhases = hpPhases ?? undefined
              group.weaknesses = [...(variant.weaknesses ?? ['Fire', 'Lightning'])]
              group.res = variant.resistanceProfile
              group.effectRes = statRow?.effectRes ?? 0
              group.atk = statRow?.atk
              group.def = statRow?.def
              group.rank = variant.rank
              _renderBuilder()
            },
          })
        }
        groupDiv.append(pickBtn)

        // HP
        const hpInp = el('input') as HTMLInputElement
        hpInp.type = 'number'
        hpInp.min = '1'
        hpInp.value = String(group.hp)
        hpInp.style.width = '80px'
        hpInp.onchange = () => {
          group.hp = Math.max(1, parseInt(hpInp.value) || 1)
          commitCustom()
        }
        const hpLabel = el('label')
        hpLabel.textContent = ' HP'
        hpLabel.prepend(hpInp)
        groupDiv.append(hpLabel)

        // Level
        const lvlInp = el('input') as HTMLInputElement
        lvlInp.type = 'number'
        lvlInp.min = '1'
        lvlInp.max = '95'
        lvlInp.value = String(group.level)
        lvlInp.style.width = '60px'
        lvlInp.onchange = () => {
          group.level = Math.max(1, Math.min(95, parseInt(lvlInp.value) || 1))
          const variant = group.name ? getVariant(group.name) : undefined
          const row = variant ? getEnemyStatRow(variant, group.level) : undefined
          if (variant && row) {
            const tm: any = (variant as any).toughnessModel
            const segs = tm?.segments as Array<{ value?: number; count?: number }> | undefined
            const toughnessBars = segs && segs.length > 0 && (segs.length > 1 || (segs[0]?.count ?? 1) > 1)
              ? segs.flatMap(seg => Array(Math.max(1, seg.count ?? 1)).fill(seg.value ?? tm?.primary ?? 30))
              : undefined
            group.hp = row.hp
            group.spd = row.spd
            group.atk = row.atk
            group.def = row.def
            group.effectRes = row.effectRes
            group.toughness = toughnessBars ? toughnessBars[0]! : (tm?.primary ?? group.toughness)
            ;(group as any).toughnessBars = toughnessBars
            const hpPhases = endgameHpPhasesForName(variant.title) ?? endgameHpPhasesForName(variant.baseName)
            ;(group as any).hpPhases = hpPhases ?? undefined
            _renderBuilder()
            return
          }
          commitCustom()
        }
        const lvlLabel = el('label')
        lvlLabel.textContent = ' Ур'
        lvlLabel.prepend(lvlInp)
        groupDiv.append(lvlLabel)

        // Toughness
        const touInp = el('input') as HTMLInputElement
        touInp.type = 'number'
        touInp.min = '0'
        const _tv = group.name ? getVariant(group.name) : undefined
        const _tp = _tv?.toughnessModel?.primary
        if (typeof group.toughness !== 'number' || !Number.isFinite(group.toughness)) {
          group.toughness = typeof _tp === 'number' && _tp > 0 ? _tp : 30
        }
        touInp.value = String(group.toughness)
        touInp.style.width = '60px'
        touInp.onchange = () => { group.toughness = Math.max(0, parseInt(touInp.value) || 0); commitCustom() }
        const touLabel = el('label')
        touLabel.textContent = ' Tough'
        touLabel.prepend(touInp)
        const _tBars = (group as any).toughnessBars
        const _tCount = Array.isArray(_tBars) && _tBars.length > 1 ? _tBars.length : (_tv?.toughnessModel?.segments?.reduce((n:any,s:any)=>n+(s.count??1),0) ?? 1)
        if (_tCount > 1) {
          const barsNote = el('span', 'dim')
          barsNote.textContent = ` ×${_tCount}`
          barsNote.title = 'Toughness bars'
          touLabel.append(barsNote)
        }
        groupDiv.append(touLabel)

        // HP Phases (real data only; no guessed defaults)
        const hpPhases = (group as any).hpPhases as number[] | undefined
        const knownPhases = Array.isArray(hpPhases) && hpPhases.length > 1 ? hpPhases : undefined
        const phaseInp = el('input') as HTMLInputElement
        phaseInp.type = 'number'
        phaseInp.min = '1'
        phaseInp.max = '6'
        phaseInp.value = String(knownPhases ? knownPhases.length : 1)
        phaseInp.style.width = '48px'
        phaseInp.readOnly = true
        phaseInp.title = knownPhases
          ? `Real phase HPs from endgame data: ${knownPhases.join(' / ')}`
          : 'No real phase data for this enemy (single-phase)'
        const phaseLabel = el('label')
        phaseLabel.textContent = ' Phases'
        phaseLabel.prepend(phaseInp)
        if (!knownPhases) {
          const phaseNote = el('span', 'dim')
          phaseNote.textContent = ' (no data)'
          phaseNote.title = 'No real per-phase HP data in repo; using single-phase.'
          phaseLabel.append(phaseNote)
        }
        groupDiv.append(phaseLabel)

        // DEF
        const defInp = el('input') as HTMLInputElement
        defInp.type = 'number'
        defInp.min = '0'
        defInp.value = String(group.def ?? '')
        defInp.placeholder = 'DEF'
        defInp.style.width = '70px'
        defInp.onchange = () => { group.def = parseInt(defInp.value) || undefined; commitCustom() }
        const defLabel = el('label')
        defLabel.textContent = ' DEF'
        defLabel.prepend(defInp)
        groupDiv.append(defLabel)

        // SPD
        const spdInp = el('input') as HTMLInputElement
        spdInp.type = 'number'
        spdInp.step = '0.1'
        spdInp.min = '1'
        spdInp.value = String(group.spd)
        spdInp.style.width = '70px'
        spdInp.onchange = () => { group.spd = Math.max(1, Number(spdInp.value) || group.spd); commitCustom() }
        const spdLabel = el('label')
        spdLabel.textContent = ' SPD'
        spdLabel.prepend(spdInp)
        groupDiv.append(spdLabel)

        // ATK
        const atkInp = el('input') as HTMLInputElement
        atkInp.type = 'number'
        atkInp.min = '0'
        atkInp.value = String(group.atk ?? '')
        atkInp.placeholder = 'ATK'
        atkInp.style.width = '80px'
        atkInp.onchange = () => { group.atk = parseInt(atkInp.value) || undefined; commitCustom() }
        const atkLabel = el('label')
        atkLabel.textContent = ' ATK'
        atkLabel.prepend(atkInp)
        groupDiv.append(atkLabel)

        // Effect RES
        const erInp = el('input') as HTMLInputElement
        erInp.type = 'number'
        erInp.step = '0.05'
        erInp.min = '0'
        erInp.max = '1'
        erInp.value = String(group.effectRes ?? 0)
        erInp.title = 'Effect RES (доля 0..1)'
        erInp.style.width = '70px'
        erInp.onchange = () => { group.effectRes = Math.max(0, Math.min(1, Number(erInp.value) || 0)); commitCustom() }
        const erLabel = el('label')
        erLabel.textContent = ' Effect RES'
        erLabel.prepend(erInp)
        groupDiv.append(erLabel)

        // Weaknesses (click toggles)
        const weakRow = el('div', 'encounterWeakRow')
        const weakTitle = el('span', 'encounterWeakTitle')
        weakTitle.textContent = 'Слабости:'
        weakRow.append(weakTitle)
        const ALL_ELEMS = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as const
        for (const elName of ALL_ELEMS) {
          const weakBtn = el('button', 'encounterWeakBtn') as HTMLButtonElement
          weakBtn.type = 'button'
          weakBtn.dataset.elem = elName
          weakBtn.title = elName
          weakBtn.append(iconNode(elemIconUrl(elName), elName, {
            cls: 'encounterWeakIcon', size: 16, fit: 'contain', title: elName,
            fallbackText: safeInitial(elName), tint: '#cfe3ff',
          }))
          weakBtn.classList.toggle('active', (group.weaknesses ?? []).includes(elName))
          weakBtn.onclick = () => {
            const cur = new Set(group.weaknesses ?? [])
            if (cur.has(elName)) cur.delete(elName)
            else cur.add(elName)
            group.weaknesses = ALL_ELEMS.filter(e => cur.has(e))
            weakBtn.classList.toggle('active', cur.has(elName))
            commitCustom()
          }
          weakRow.append(weakBtn)
        }
        groupDiv.append(weakRow)

        const removeGroupBtn = el('button', 'iconBtn danger small')
        removeGroupBtn.textContent = '×'
        removeGroupBtn.title = 'Удалить группу'
    removeGroupBtn.setAttribute('aria-label', 'Удалить группу')
        removeGroupBtn.disabled = wave.length === 1
        removeGroupBtn.onclick = () => { wave.splice(gi, 1); _renderBuilder() }
        groupDiv.append(removeGroupBtn)

        waveDiv.append(groupDiv)
      }

      const addGroupBtn = el('button', 'addGroupBtn')
      addGroupBtn.textContent = '+ Добавить группу'
      addGroupBtn.onclick = () => {
        wave.push({ name: '', count: 1, hp: 25000, spd: 132, level: 80, toughness: 30, weaknesses: ['Fire', 'Lightning'] })
        _renderBuilder()
      }
      waveDiv.append(addGroupBtn)
      builderContainer.append(waveDiv)
    }

    const addWaveBtn = el('button', 'addWaveBtn')
    addWaveBtn.textContent = '+ Добавить волну'
    addWaveBtn.onclick = () => {
      customEncounter.waves.push([{ name: '', count: 1, hp: 25000, spd: 132, level: 80, toughness: 30, weaknesses: ['Fire', 'Lightning'] }])
      _renderBuilder()
    }
    builderContainer.append(addWaveBtn)
    renderBattleSummary()
    persistPrefs()
  }

  // Toggle handler
  function toggleBuilder() {
    const isCustom = customRadio.checked
    const isEndgame = endgameRadio.checked
    encounterSettings.dataset.mode = isEndgame ? 'endgame' : 'custom'
    builderSection.style.display = isCustom ? '' : 'none'
    renderBattleSummary()
    persistPrefs()
  }
  customRadio.onchange = endgameRadio.onchange = toggleBuilder

  // Version label + picker wiring (declared early for closure)
  function paintVersionLabel(): void {
    const mode = endgameModeSel.value as EndgameMode
    const version = endgameVersionSel.value
    const versions = endgameVersions(mode)
    const next = versions[versions.indexOf(version) + 1]
    const eff = endgameEffects(mode, version)[0]
    const label = eff?.label || version || 'Version'
    const period = (eff?.liveBegin || eff?.begin) ? (String(eff?.liveBegin || eff?.begin).slice(0,10) + '~' + String(eff?.liveEnd || eff?.end || '').slice(0,10)) : versionPeriod(version, next)
    versionLabel.textContent = version ? (label + ' · ' + (period ? period + ' · ' : '') + 'v' + version) : 'Выбрать версию'
  }

  versionBtn.onclick = async () => {
    const mode = endgameModeSel.value as EndgameMode
    const chosen = await openEndgameVersionPicker(mode, endgameVersions(mode), endgameVersionSel.value)
    if (chosen === null) return
    endgameVersionSel.value = chosen
    paintVersionLabel()
    updateEndgameStages()
    persistPrefs()
  }

  // Endgame mode/version change handler
  function updateEndgameStages() {
    const mode = endgameModeSel.value as EndgameMode
    const version = endgameVersionSel.value
    if (!version) return
    const sections = endgameSections(mode, version)
    endgameStageSel.innerHTML = ''
    for (const section of sections) {
      const opt = el('option')
      opt.value = section.id
      // Layout titles are `Stage N · Rotation · X комнат · Y циклов`; keep only the stage
      // number and rotation name and leave room/cycle counts in the tooltip.
      const parts = section.title.split(' · ')
      const rotation = parts[1] && !/(?:комнат|цикл)/.test(parts[1]) ? ` · ${parts[1]}` : ''
      opt.textContent = parts[0] + rotation
      opt.title = section.title
      endgameStageSel.append(opt)
    }
    // Default to the current rotation's highest stage (12 in recent MoC, 10 in older catalogues).
    let bestIdx = 0
    let bestN = -1
    const seenStage = new Set<number>()
    sections.forEach((section, i) => {
      const n = Number(/stage\s*(\d+)/i.exec(section.title)?.[1] ?? -1)
      if (n < 0 || seenStage.has(n)) return
      seenStage.add(n)
      if (n > bestN) { bestN = n; bestIdx = i }
    })
    if (bestN >= 0) endgameStageSel.selectedIndex = bestIdx
    updateEndgameBattles()
  }

  function updateEndgameBattles() {
    const mode = endgameModeSel.value as EndgameMode
    const version = endgameVersionSel.value
    const stageId = endgameStageSel.value
    if (!version || !stageId) return
    const stage = endgameStage(mode, version, stageId)
    if (!stage) return
    endgameBattleSel.innerHTML = ''
    for (let i = 0; i < stage.battles.length; i++) {
      const battle = stage.battles[i]
      const opt = el('option')
      opt.value = String(i)
      opt.textContent = `${battle.id} (${battle.waves.length} волн${battle.waves.length > 1 ? 'ы' : ''})`
      endgameBattleSel.append(opt)
    }
    endgameBattleSel.style.display = 'none'

    // MoC/AA rooms: show every Node and let the party enter the chosen one.
    endgameRoomSel.innerHTML = ''
    endgameRoomRow.innerHTML = ''
    const rooms = stage.rooms ?? []
    const showRooms = (mode === 'MoC' || mode === 'AA') && rooms.length > 1
    halfGroup.style.display = showRooms ? '' : 'none'
    if (!showRooms) endgameRoomSel.value = ''
    if (!showRooms) { renderBattleSummary(); return }
    rooms.forEach((room, i) => {
      const opt = el('option')
      opt.value = String(i)
      opt.textContent = room.id
      endgameRoomSel.append(opt)
      const btn = el('button', 'seg endgameRoomBtn' + (i === 0 ? ' active is-active' : '')) as HTMLButtonElement
      btn.type = 'button'
      btn.dataset.room = String(i)
      btn.textContent = `Node ${i + 1}`
      btn.title = room.id
      btn.setAttribute('aria-label', room.id)
      btn.onclick = () => {
        endgameRoomSel.value = String(i)
        for (const other of [...endgameRoomRow.children]) {
          other.classList.toggle('active', other === btn)
          other.classList.toggle('is-active', other === btn)
        }
        renderBattleSummary()
        updateNodeHighlight()
        persistPrefs()
      }
      endgameRoomRow.append(btn)
    })
    endgameRoomSel.value = '0'
    renderBattleSummary()
  }

  function updateEndgameVersions() {
    const mode = endgameModeSel.value as EndgameMode
    const versions = endgameVersions(mode)
    endgameVersionSel.innerHTML = ''
    for (const v of versions) {
      const opt = el('option')
      opt.value = v
      opt.textContent = v
      endgameVersionSel.append(opt)
    }
    endgameVersionSel.value = versions[0] || ''
    paintVersionLabel()
    updateEndgameStages()
  }
  endgameModeSel.onchange = updateEndgameVersions
  endgameVersionSel.onchange = updateEndgameStages
  endgameStageSel.onchange = updateEndgameBattles
  // Initial populate
  updateEndgameVersions()

  // Cycles + Seed in one row (preset values kept for endgame display).
  const paramsInlineRow = el('div', 'paramsInlineRow')
  const cyclesLabel = el('label')
  cyclesLabel.textContent = 'Циклы'
  const cyclesInp = el('input') as HTMLInputElement
  cyclesInp.type = 'number'
  cyclesInp.min = '1'
  cyclesInp.max = '20'
  cyclesInp.value = String(SIM_ENCOUNTER.cycles ?? 8)
  cyclesLabel.append(cyclesInp)
  paramsInlineRow.append(cyclesLabel)

  // Seed
  const seedLabel = el('label')
  seedLabel.textContent = 'Seed'
  const seedInp = el('input') as HTMLInputElement
  seedInp.type = 'number'
  seedInp.min = '0'
  seedInp.max = '2147483647'
  seedInp.value = '42'
  seedLabel.append(seedInp)
  paramsInlineRow.append(seedLabel)
  // Seed / Cycles belong to the encounter choice, directly under the half selector.
  paramsContainer.append(paramsInlineRow)

  // Debug level
  const debugLabel = el('label')
  debugLabel.textContent = 'Детализация лога'
  const debugSel = el('select') as HTMLSelectElement
  const debugOptions = [
    ['0', '0 — только итог'],
    ['1', '1 — краткая сводка'],
    ['2', '2 — действия'],
    ['3', '3 — эффекты'],
    ['4', '4 — урон (по умолчанию)'],
    ['5', '5 — полный trace'],
    ['6', '6 — состояние + diff'],
    ['7', '7 — RNG + всё'],
  ]
  for (const [val, label] of debugOptions) {
    const opt = el('option')
    opt.value = val
    opt.textContent = label
    debugSel.append(opt)
  }
  debugSel.value = '4'
  debugLabel.append(debugSel)
  paramsContainer.append(debugLabel)

  // Run button
  const runBtn = el('button', 'simRunBtn btn-primary btn-large') as HTMLButtonElement
  runBtn.type = 'button'
  runBtn.textContent = 'Запустить симуляцию'
  runBtn.disabled = true
  paramsContainer.append(runBtn)

  // --- Results Area ---
  const resultsContainer = el('div', 'simResults')
  rightCol.append(resultsContainer)

  // --- Remember the last encounter choice, its settings, and the last generated log ---
  function currentPrefs(): EncounterPrefs {
    const mode: EncounterPrefs['mode'] = endgameRadio.checked ? 'endgame' : 'custom'
    const cycles = parseInt(cyclesInp.value)
    const seed = parseInt(seedInp.value)
    return {
      mode,
      cycles: Number.isFinite(cycles) && cycles > 0 ? cycles : (SIM_ENCOUNTER.cycles ?? 8),
      seed: Number.isFinite(seed) && seed >= 0 ? seed : 42,
      debug: parseInt(debugSel.value) || 4,
      endgame: {
        mode: endgameModeSel.value,
        version: endgameVersionSel.value,
        stage: endgameStageSel.value,
        room: endgameRoomSel.value,
        battle: endgameBattleSel.value,
      },
      custom: customEncounter,
    }
  }
  function persistPrefs(): void { saveEncounterPrefs(currentPrefs()) }

  function restorePrefs(): void {
    const prefs = loadSimulationState().prefs
    if (!prefs) return
    if (Array.isArray(prefs.custom?.waves) && prefs.custom.waves.length) {
      customEncounter = prefs.custom
    }
    if (Number.isFinite(prefs.cycles)) cyclesInp.value = String(prefs.cycles)
    if (Number.isFinite(prefs.seed)) seedInp.value = String(prefs.seed)
    if (Number.isFinite(prefs.debug)) debugSel.value = String(prefs.debug)
    const eg = prefs.endgame
    if (eg && [...endgameModeSel.options].some(o => o.value === eg.mode)) {
      endgameModeSel.value = eg.mode
      paintModeButtons()
      updateEndgameVersions()
      if ([...endgameVersionSel.options].some(o => o.value === eg.version)) {
        endgameVersionSel.value = eg.version
        paintVersionLabel()
        updateEndgameStages()
        if ([...endgameStageSel.options].some(o => o.value === eg.stage)) {
          endgameStageSel.value = eg.stage
          updateEndgameBattles()
          if ([...endgameBattleSel.options].some(o => o.value === eg.battle)) endgameBattleSel.value = eg.battle
          if ([...endgameRoomSel.options].some(o => o.value === eg.room)) {
            endgameRoomSel.value = eg.room
            for (const btn of [...endgameRoomRow.children]) { btn.classList.toggle('active', (btn as HTMLElement).dataset.room === eg.room); btn.classList.toggle('is-active', (btn as HTMLElement).dataset.room === eg.room) }
          }
        }
      }
    }
    if (prefs.mode === 'endgame') endgameRadio.checked = true
    else customRadio.checked = true
    for (const [k, b] of modeButtons) { b.classList.toggle('active', k === (prefs.mode === 'endgame' ? 'endgame' : 'custom')); b.classList.toggle('is-active', k === (prefs.mode === 'endgame' ? 'endgame' : 'custom')) }
    _renderBuilder()
    toggleBuilder()
  }
  restorePrefs()
  for (const control of [customRadio, endgameRadio, cyclesInp, seedInp, debugSel,
    endgameModeSel, endgameVersionSel, endgameStageSel, endgameBattleSel, endgameRoomSel]) {
    control.addEventListener('change', persistPrefs)
  }
  const storedLog = loadSimulationState().lastLog
  if (storedLog) renderStoredLog(storedLog)


  // --- Party Store subscription ---
  const storeAny = store as any
  if (typeof storeAny.subscribe === 'function') {
    storeAny.subscribe((_prev: any, next: any) => {
      refresh()
    })
  }

  // --- Refresh function ---
  function refresh(): void {
    const party = store.active
    const filled = party?.slots.filter(s => s.kitId).length ?? 0

    // Update run button state
    runBtn.disabled = filled === 0
    runBtn.textContent = filled === 0 ? 'Сначала соберите отряд' : 'Запустить симуляцию'

    // Render party summary
    renderPartySummary(store.active)
  }

  function renderPartySummary(party: Party | undefined): void {
    partySummary.innerHTML = ''
    if (!party) {
      partySummary.textContent = 'Нет активного отряда'
      return
    }

    const partyName = el('div', 'simPartyName')
    partyName.textContent = party.name
    partySummary.append(partyName)

    const slotsInfo = el('div', 'simPartySlotsInfo')
    const filledCount = party.slots.filter(s => s.kitId).length
    slotsInfo.textContent = `Слотов: ${filledCount} / ${party.slots.length}`
    partySummary.append(slotsInfo)

    const slotsGrid = el('div', 'simPartySlotsGrid')
    for (const slot of party.slots) {
      const slotEl = el('div', 'simPartySlot')
      if (slot.kitId) {
        const kit = KITS.find(k => k.id === slot.kitId)
        if (kit) {
          const metaLine = el('div', 'simSlotMetaLine')
          const nameEl = el('div', 'simSlotName')
          nameEl.textContent = kit.name
          nameEl.title = kit.name
          metaLine.append(nameEl, metaBadge('elem', kit.elem), metaBadge('path', KIT_PATH[slot.kitId] ?? ''))
          slotEl.append(metaLine)

          const portraitWrap = el('div', 'simSlotPortraitWrap')
          portraitWrap.append(iconNode(charPortraitUrl(slot.kitId), kit.name, {
            cls: 'simSlotPortrait', size: 112, fit: 'cover',
            fallbackText: safeInitial(kit.name), tint: '#7fb3ff', title: kit.name,
          }))
          const eidolonEl = el('div', 'simSlotEidolon')
          eidolonEl.textContent = `E${slot.eidolon}`
          portraitWrap.append(eidolonEl)
          slotEl.append(portraitWrap)

          if (slot.coneId) {
            const coneRow = el('div', 'simSlotCone')
            const cone = gearBadge('cone', slot.coneId)
            const coneImg = cone.querySelector('img')
            if (coneImg) { coneImg.width = 48; coneImg.height = 48 }
            const siEl = el('span', 'simSlotConeSi')
            siEl.textContent = `S${slot.si || 1}`
            coneRow.append(cone, siEl)
            slotEl.append(coneRow)
          }

          const pieceRows = slot.pieces ?? []
          const relicPieceIds = [...new Set(pieceRows
            .filter(p => p.slot !== 'sphere' && p.slot !== 'rope' && !!p.setId)
            .map(p => p.setId))]
          const relicIds = relicPieceIds.length ? relicPieceIds : [slot.relic1, slot.relic2].filter(Boolean)
          const planarPieceId = pieceRows.find(p => p.slot === 'sphere')?.setId
            ?? pieceRows.find(p => p.slot === 'rope')?.setId
          const planarIds = planarPieceId ? [planarPieceId] : (slot.planar ? [slot.planar] : [])
          if (relicIds.length || planarIds.length) {
            const relicsEl = el('div', 'simSlotRelics')
            for (const id of [...new Set(relicIds)]) relicsEl.append(gearBadge('relic', id))
            for (const id of [...new Set(planarIds)]) relicsEl.append(gearBadge('planar', id))
            slotEl.append(relicsEl)
          }
        }
      } else {
        slotEl.classList.add('empty')
        slotEl.textContent = '+ Пустой слот'
      }
      slotsGrid.append(slotEl)
    }
    partySummary.append(slotsGrid)
  }

  // Validate custom encounter
  function validateCustomEncounter(enc: EncounterSpec): string[] {
    const errs = validateEncounter(enc)
    if (errs.length) return errs
    // Additional custom validation
    enc.waves.forEach((wave, wi) => {
      wave.forEach((group, gi) => {
        if (!group.name) errs.push(`Волна ${wi + 1}, группа ${gi + 1}: не выбран враг`)
      })
    })
    return errs
  }

  // --- Run Battle ---
  runBtn.onclick = async () => {
    const party = store.active
    if (!party || !party.slots.some(s => s.kitId)) return

    const rows = party.slots.filter(s => s.kitId)
    const team = rows.map(r => toTeamSpec(r))

    const techniques = techniquesForRows(rows)

    // Build encounter spec based on mode
    let encounterSpec: ReturnType<typeof resolveEncounter>
    let encounterId: string | EncounterSpec
    let isEndgame = endgameRadio.checked
    if (isEndgame) {
      const mode = endgameModeSel.value as EndgameMode
      const version = endgameVersionSel.value
      const stageId = endgameStageSel.value
      if (!version || !stageId) {
        showStatus('Выберите версию и стадию эндгейма', 'error')
        return
      }
      // Determine which battle to run (for PF/AS with multiple battles)
      const battleIndex = endgameBattleSel ? endgameBattleSel.selectedIndex : 0
      // MoC runs the chosen room (Node); hidden select stays authoritative.
      const roomIndex = (mode === 'MoC' || mode === 'AA') && endgameRoomSel.value !== '' ? Number(endgameRoomSel.value) : undefined
      const battleSetup = endgameSetup(mode, version, stageId, team, { battle: battleIndex, room: roomIndex, seed: parseInt(seedInp.value) || 0 })
      if (!battleSetup || !battleSetup.encounter) {
        showStatus('Не удалось собрать эндгейм-энкаунтер. Проверьте версию, стадию и состав отряда.', 'error')
        return
      }
      // Use the actual EncounterSpec object for endgame (a bare id string is not a registered preset).
      encounterSpec = resolveEncounter(battleSetup.encounter as EncounterSpec)
      encounterId = battleSetup.encounter as EncounterSpec
      // Override cycles from endgame setup
      cyclesInp.value = String(battleSetup.cycles)
    } else if (customRadio.checked) {
      const errs = validateCustomEncounter(customEncounter)
      if (errs.length > 0) {
        showStatus('Энкаунтер не готов: ' + errs.join('; ') + '. Исправьте настройки и запустите снова.', 'error')
        return
      }
      encounterSpec = resolveEncounter(customEncounter)
      encounterId = customEncounter
    } else {
      encounterSpec = resolveEncounter(SIM_ENCOUNTER)
      encounterId = SIM_ENCOUNTER
    }
    if (!encounterSpec) {
      showStatus('Не удалось собрать энкаунтер. Выберите другой набор или проверьте настройки.', 'error')
      return
    }

    // Cycles handling
    const cyclesInputVal = parseInt(cyclesInp.value)
    const cycles = Number.isFinite(cyclesInputVal) && cyclesInputVal > 0 ? cyclesInputVal : (SIM_ENCOUNTER.cycles ?? 8)
    if (customRadio.checked) {
      customEncounter.cycles = cycles
      encounterSpec.cycles = cycles
    } else if (!isEndgame) {
      encounterSpec.cycles = cycles
    }

    // Seed handling - allow 0
    const seedVal = parseInt(seedInp.value)
    const seed = Number.isFinite(seedVal) && seedVal >= 0 ? seedVal : 42

    const debugLevel = parseInt(debugSel.value) as DebugLevel

    const setup = {
      team,
      encounter: encounterId,
      enemy: encounterSpec.enemy,
      enemyWaves: encounterSpec.enemyWaves,
      cycles: encounterSpec.cycles ?? cycles,
      seed,
      techniques: techniques.length ? techniques : undefined,
      manualMods: undefined,
      aha: undefined,
      log: { debug: debugLevel },
    }
    const currentParty = store.active

    runBtn.disabled = true
    runBtn.textContent = 'Выполняется...'
    resultsContainer.innerHTML = ''
    const loading = el('div', 'simLoading')
    loading.textContent = 'Симуляция выполняется...'
    resultsContainer.append(loading)

      const result = await withBusy('Симуляция боя', async () => {
        await new Promise(r => requestAnimationFrame(r))
        return runBattle({
          ...setup,
          log: {
            debug: debugLevel,
            captureUiHistory: true,
            // Configure snapshots for historical replay - only essential events to avoid snapshot spam
            snapshotOn: [
              'ACTION_START',
              'ACTION_END',
              'DAMAGE_DEALT',
              'WEAKNESS_BREAK',
              'DEATH',
              'REVIVAL',
            ],
          },
        })
      })

      if (result) {
        // Let the loading state paint before the heavy log aggregation/DOM build.
        await new Promise(r => requestAnimationFrame(r))
        loading.remove()
        renderResults(result, currentParty)
      } else {
        loading.remove()
      }
      runBtn.disabled = false
      runBtn.textContent = 'Запустить симуляцию'
  }

  function renderResults(sim: Simulator, party: Party | undefined): void {
    resultsContainer.innerHTML = ''

    // Aggregate combat actions
    const snapshots = collectSnapshots(sim.logger)
    const combatActions = aggregateCombatActions(sim.logger.events, sim, snapshots)

// Summary
    const summary = el('div', 'simSummary')
    const endReason = sim.endReason
    let resultBadge: HTMLElement
    if (endReason === 'win') {
      resultBadge = el('div', 'simResultBadge win')
      resultBadge.textContent = 'ПОБЕДА'
    } else if (endReason === 'lose') {
      resultBadge = el('div', 'simResultBadge lose')
      resultBadge.textContent = 'ПОРАЖЕНИЕ'
    } else if (endReason === 'timeout') {
      resultBadge = el('div', 'simResultBadge timeout')
      resultBadge.textContent = 'ТАЙМАУТ'
    } else {
      resultBadge = el('div', 'simResultBadge unknown')
      resultBadge.textContent = 'НЕИЗВЕСТНО (' + endReason + ')'
    }
    summary.append(resultBadge)

    const stats = el('div', 'simStats')
    const damageTableRows = damageRows(sim)
    const totalDamage = damageTableRows.reduce((sum, row) => sum + row.damage, 0)
    const dmgPerAv = sim.totalAv > 0 ? totalDamage / sim.totalAv : 0
    const statsData: Array<[string, string]> = [
      ['Общий урон', Math.round(totalDamage).toLocaleString()],
      ['DMG / AV', Math.round(dmgPerAv).toLocaleString()],
      ['Длительность (AV)', sim.totalAv.toFixed(1)],
      ['Циклы', String(sim.cycle)],
    ]
    for (const [label, value] of statsData) {
      const row = el('div', 'simStatRow')
      const labelEl = el('span', 'simStatLabel')
      labelEl.textContent = label
      const valEl = el('span', 'simStatValue')
      valEl.textContent = value
      row.append(labelEl, valEl)
      stats.append(row)
    }
    summary.append(stats)
    resultsContainer.append(summary)

    // Damage by character (owner)
    const dmgSection = section('Урон союзных персонажей')
    const dmgTable = el('table', 'simDmgTable')
    const thead = el('thead')
    thead.innerHTML = '<tr><th>Персонаж</th><th>Урон</th><th>Доля</th><th>Действий</th></tr>'
    dmgTable.append(thead)
    const tbody = el('tbody')
    const rows = damageTableRows
    const totalDmg = totalDamage
    const damageLogRows: LastLog['damage'] = []
    for (const row of rows) {
      const tr = el('tr')
      const nameCell = el('td')
      nameCell.textContent = row.name
      const dmgCell = el('td')
      dmgCell.textContent = Math.round(row.damage).toLocaleString()
      const shareCell = el('td')
      shareCell.textContent = totalDmg > 0 ? ((row.damage / totalDmg) * 100).toFixed(1) + '%' : '0%'
      const actionCount = row.sourceId
        ? combatActions.filter(action => action.sourceId === row.sourceId).length
        : combatActions.filter(action => action.sourceName === row.name).length
      const attacksCell = el('td')
      attacksCell.textContent = actionCount.toString()
      tr.append(nameCell, dmgCell, shareCell, attacksCell)
      tbody.append(tr)
      damageLogRows.push({
        name: row.name,
        damage: dmgCell.textContent,
        share: shareCell.textContent,
        actions: attacksCell.textContent,
      })
    }
    dmgTable.append(tbody)
    dmgSection.append(dmgTable)
    resultsContainer.append(dmgSection)
    // Combat Log - Interactive with 4 categories
    const logSection = section('Боевой журнал')
    const logContainer = el('div', 'simLogContainer')
    renderCombatActionLog(sim, combatActions, snapshots, logContainer)
    logSection.append(logContainer)
    resultsContainer.append(logSection)

    // Debug Trace (collapsed): building debugTrace() is expensive, so defer it until expanded/copied.
    const traceSection = section('Технический trace')
    const traceHead = el('div', 'simTraceHead')
    const copyBtn = el('button', 'simTraceCopyBtn') as HTMLButtonElement
    copyBtn.type = 'button'
    copyBtn.textContent = 'Копировать trace'
    const traceContainer = el('div', 'simTraceContainer')
    let traceText = ''
    const buildTrace = (): string => {
      if (traceText) return traceText
      traceText = sim.logger.debugTrace()
      const traceEl = el('pre', 'simTrace')
      traceEl.textContent = traceText
      traceContainer.replaceChildren(traceEl)
      return traceText
    }
    copyBtn.onclick = async () => {
      await navigator.clipboard.writeText(buildTrace())
      copyBtn.textContent = 'Скопировано'
    }
    traceHead.append(traceSection.querySelector('h2')!, copyBtn)
    traceSection.prepend(traceHead)
    const traceDetails = el('details', 'simTraceDetails')
    const traceSummary = el('summary')
    traceSummary.textContent = 'Показать trace'
    traceDetails.append(traceSummary, traceContainer)
    traceDetails.addEventListener('toggle', () => { if (traceDetails.open) buildTrace() })
    traceSection.append(traceDetails)
    resultsContainer.append(traceSection)

    // Remember this run: the reload restores the encounter choice and this presentation snapshot.
    saveLastLog({
      at: Date.now(),
      result: endReason ?? 'unknown',
      stats: statsData,
      damage: damageLogRows,
      trace: buildTrace(),
    })
  }

  /** Last run restored from localStorage (summary + damage table + technical trace). */
  function renderStoredLog(log: LastLog): void {
    resultsContainer.innerHTML = ''
    const note = el('div', 'simRestoredHint')
    note.textContent = `Последний сохранённый лог · ${new Date(log.at).toLocaleString('ru-RU')}`
    resultsContainer.append(note)
    const summary = el('div', 'simSummary')
    const resultBadge = el('div', 'simResultBadge ' + (
      log.result === 'win' ? 'win' : log.result === 'lose' ? 'lose' : log.result === 'timeout' ? 'timeout' : 'unknown'))
    resultBadge.textContent = log.result === 'win' ? 'ПОБЕДА'
      : log.result === 'lose' ? 'ПОРАЖЕНИЕ'
        : log.result === 'timeout' ? 'ТАЙМАУТ' : `НЕИЗВЕСТНО (${log.result})`
    summary.append(resultBadge)
    const stats = el('div', 'simStats')
    for (const [label, value] of log.stats) {
      const row = el('div', 'simStatRow')
      const labelEl = el('span', 'simStatLabel')
      labelEl.textContent = label
      const valEl = el('span', 'simStatValue')
      valEl.textContent = value
      row.append(labelEl, valEl)
      stats.append(row)
    }
    summary.append(stats)
    resultsContainer.append(summary)
    if (log.damage.length) {
      const dmgSection = section('Урон союзных персонажей')
      const dmgTable = el('table', 'simDmgTable')
      const thead = el('thead')
      thead.innerHTML = '<tr><th>Персонаж</th><th>Урон</th><th>Доля</th><th>Действий</th></tr>'
      const tbody = el('tbody')
      for (const row of log.damage) {
        const tr = el('tr')
        for (const cell of [row.name, row.damage, row.share, row.actions]) {
          const td = el('td')
          td.textContent = cell
          tr.append(td)
        }
        tbody.append(tr)
      }
      dmgTable.append(thead, tbody)
      dmgSection.append(dmgTable)
      resultsContainer.append(dmgSection)
    }
    if (log.trace) {
      const traceSection = section('Технический trace')
      if (log.traceTruncated) {
        const hint = el('div', 'simRestoredHint')
        hint.textContent = 'Сохранённая копия обрезана по размеру хранилища.'
        traceSection.append(hint)
      }
      const traceDetails = el('details', 'simTraceDetails')
      const traceSummary = el('summary')
      traceSummary.textContent = 'Показать trace'
      const traceEl = el('pre', 'simTrace')
      traceEl.textContent = log.trace
      const traceContainer = el('div', 'simTraceContainer')
      traceContainer.append(traceEl)
      traceDetails.append(traceSummary, traceContainer)
      traceSection.append(traceDetails)
      resultsContainer.append(traceSection)
    }
  }

  // Interactive Combat Log with filters and event inspector
  function renderCombatActionLog(sim: Simulator, combatActions: CombatActionRecord[], snapshots: StateSnapshot[], container: HTMLElement): void {
    container.innerHTML = ''

    // Main content area - two columns
    const workspace = el('div', 'simLogWorkspace')
    container.append(workspace)

    // Left: Timeline
    const timelinePane = el('div', 'simLogTimelinePane')
    const timeline = el('div', 'simLogTimeline')
    timelinePane.append(timeline)
    workspace.append(timelinePane)

    // Right: Inspector
    const inspectorPane = el('div', 'simLogInspectorPane')
    const inspectorPanel = el('div', 'simLogInspector')
    inspectorPanel.style.display = 'none'
    inspectorPane.append(inspectorPanel)
    workspace.append(inspectorPane)

    let timelineObserver: IntersectionObserver | undefined
    /** cycle / wave separator; the cycle row also names the active MoC season effect */
    function createLogDivider(text: string, kind: 'wave' | 'cycle'): HTMLElement {
      const row = el('div', `simLogDivider ${kind}`)
      const label = el('span', 'simLogDividerText')
      label.textContent = text
      row.append(label)
      if (kind === 'cycle' && sim.season) {
        const season = el('span', 'simLogSeason')
        season.textContent = `Memory Turbulence · ${sim.season.name}`
        season.title = sim.season.desc
        row.append(season)
      }
      return row
    }
    function applyFilters(): void {
      timelineObserver?.disconnect()
      timelineObserver = undefined
      timeline.innerHTML = ''
      if (combatActions.length === 0) return

      const PAGE = 80
      let rendered = 0
      let lastWave: number | undefined
      let lastCycle: number | undefined
      const sentinel = el('div', 'simLogLoadMore')
      const moreBtn = el('button', 'simLogClearBtn') as HTMLButtonElement
      moreBtn.type = 'button'
      moreBtn.style.display = 'block'
      moreBtn.style.margin = '10px auto'
      sentinel.append(moreBtn)

      const renderPage = (): void => {
        if (rendered >= combatActions.length) return
        const end = Math.min(combatActions.length, rendered + PAGE)
        const frag = document.createDocumentFragment()
        for (; rendered < end; rendered++) {
          const action = combatActions[rendered]
          if (action.wave !== undefined && action.wave !== lastWave) {
            lastWave = action.wave
            frag.append(createLogDivider(`Волна ${action.wave}`, 'wave'))
          }
          if (action.cycle !== undefined && action.cycle !== lastCycle) {
            lastCycle = action.cycle
            frag.append(createLogDivider(`Цикл ${action.cycle}`, 'cycle'))
          }
          frag.append(createActionCard(action, sim, () => selectAction(action)))
        }
        timeline.insertBefore(frag, sentinel)
        if (rendered >= combatActions.length) {
          sentinel.remove()
          timelineObserver?.disconnect()
          timelineObserver = undefined
        } else {
          moreBtn.textContent = `Показать ещё ${combatActions.length - rendered}`
        }
      }

      moreBtn.onclick = () => renderPage()
      timeline.append(sentinel)
      if (typeof IntersectionObserver !== 'undefined') {
        timelineObserver = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) renderPage()
        }, { root: null, rootMargin: '400px' })
        timelineObserver.observe(sentinel)
        renderPage()
      } else {
        // Non-browser/test environment: no observer — render the whole timeline eagerly.
        while (rendered < combatActions.length) renderPage()
      }
    }

    function createHitEl(hit: CombatHitRecord, sim: Simulator): HTMLElement {
      const hitEl = el('div', 'simInspectorHit')
      const header = el('div', 'simInspectorHitHeader')
      const target = el('span', 'simInspectorHitTarget')
      const targetName = (sim.roster.find(u => u.id === hit.targetId)?.name ?? hit.targetName) || hit.targetId
      const sourceName = (hit.sourceId ? sim.roster.find(u => u.id === hit.sourceId)?.name : undefined) ?? hit.sourceName
      const labelledHit = (hit.attackType === 'dot' || hit.attackType === 'break' || hit.attackType === 'superbreak') && hit.label
      if (labelledHit) target.append(document.createTextNode(`${hit.label} · `))
      if (sourceName) {
        const sourceEl = el('span', 'simInspectorHitSource')
        sourceEl.textContent = `${sourceName} → `
        target.append(sourceEl)
      }
      target.append(document.createTextNode(targetName))
      hitEl.dataset.source = sourceName ?? ''
      const damage = el('span', 'simInspectorHitDamage')
      damage.textContent = hit.damage.toLocaleString()
      if (hit.shieldDamage > 0) {
        const shield = el('span', 'simInspectorHitShieldDamage')
        shield.textContent = ` +${floorDisplay(hit.shieldDamage).toLocaleString()} щит`
        damage.append(shield)
      }
      if (hit.crit) {
        const crit = el('span', 'crit')
        crit.textContent = ' CRIT'
        damage.append(crit)
      }
      header.append(target, damage)
      hitEl.append(header)
      return hitEl
    }

    function vitalBar(label: string, value: number, max: number, color: string, shieldText?: string, deltaText?: string, deltaClass?: string, suffix?: HTMLElement, segments?: number, debt?: { amount: number; max: number }): HTMLElement {
      const row = el('div', 'simVitalBar')
      const labelEl = el('span', 'simVitalLabel')
      labelEl.textContent = label
      const track = el('div', segments ? 'simVitalTrack squares' : 'simVitalTrack')
      if (segments && segments > 0) {
        for (let i = 0; i < segments; i++) {
          const square = el('span', 'simVitalSquare')
          square.style.background = i < value ? color : '#0d1117'
          track.append(square)
        }
      } else {
        const fill = el('div', 'simVitalFill')
        const pct = max > 0 ? Math.max(0, Math.min(100, value / max * 100)) : 0
        fill.style.width = `${pct}%`
        fill.style.background = color
        track.append(fill)
        if (debt && debt.amount > 0 && debt.max > 0) {
          const debtPct = Math.max(0, Math.min(100, debt.amount / debt.max * 100))
          const debtEl = el('div', 'simVitalDebt')
          debtEl.style.width = `${debtPct}%`
          debtEl.title = `Elation Debt: ${Math.round(debt.amount).toLocaleString()} (${(debtPct).toFixed(1)}% Max HP)`
          track.append(debtEl)
        }
      }
      const valueEl = el('span', 'simVitalValue')
      valueEl.textContent = `${value.toLocaleString()}/${value === 0 && max === 0 ? '0' : max.toLocaleString()}`
      row.append(labelEl, track, valueEl)
      if (suffix) row.append(suffix)
      if (deltaText) {
        const deltaEl = el('span', `simVitalDelta${deltaClass ? ` ${deltaClass}` : ''}`)
        deltaEl.textContent = deltaText
        deltaEl.style.color = color
        row.append(deltaEl)
      }
      if (shieldText) {
        const shieldEl = el('span', 'simVitalShield')
        const shieldValue = el('span')
        shieldValue.textContent = shieldText
        shieldEl.append(iconNode(effectIconUrl('Shield'), 'Shield', {
          cls: 'simVitalShieldIcon', size: 14, fit: 'contain',
          fallbackText: 'S', tint: '#7ec8ff', title: 'Щит',
        }), shieldValue)
        row.append(shieldEl)
      }
      return row
    }

    /** SP row: one row of max slots. SP = available left after spending, Negative = spent from the
     *  available pool (occupies the last SP slots), Positive = gained into the missing pool (occupies
     *  the first Empty slots), Empty = still missing. */
    function spVitalBar(current: number, beforeCurrent: number, max: number, spent: number, gained: number, deltaText: string): HTMLElement {
      const row = el('div', 'simVitalBar')
      const labelEl = el('span', 'simVitalLabel')
      labelEl.textContent = 'ОД'
      const icons = el('span', 'simSpIcons')
      const cap = Math.max(0, Math.round(max))
      const after = Math.max(0, Math.min(cap, Math.round(current)))
      const beforeSp = Math.max(0, Math.min(cap, Math.round(beforeCurrent)))
      const spentC = Math.max(0, Math.round(spent))
      const gainedC = Math.max(0, Math.round(gained))
      const spentSlots = Math.min(spentC, beforeSp)
      const filledSlots = beforeSp - spentSlots
      const gainedSlots = Math.min(gainedC, cap - beforeSp)
      const emptySlots = Math.max(0, cap - filledSlots - spentSlots - gainedSlots)
      for (let i = 0; i < filledSlots; i++) {
        icons.append(iconNode(statIconUrl('Skill Point'), 'Skill Point', {
          cls: 'simSpIcon is-filled', size: 32, fit: 'contain', fallbackText: 'SP', tint: '#f2c94c',
          title: `Skill Point: ${after}/${cap}`,
        }))
      }
      for (let i = 0; i < spentSlots; i++) {
        icons.append(iconNode(statIconUrl('Skill Point Negative'), 'Skill Point Negative', {
          cls: 'simSpIcon is-negative', size: 32, fit: 'contain', fallbackText: '−', tint: '#f87171',
          title: `Потрачено SP: ${spentC}`,
        }))
      }
      for (let i = 0; i < gainedSlots; i++) {
        icons.append(iconNode(statIconUrl('Skill Point Positive'), 'Skill Point Positive', {
          cls: 'simSpIcon is-positive', size: 32, fit: 'contain', fallbackText: '+', tint: '#4ade80',
          title: `Получено SP: ${gainedC}`,
        }))
      }
      for (let i = 0; i < emptySlots; i++) {
        icons.append(iconNode(statIconUrl('Skill Point Empty'), 'Skill Point Empty', {
          cls: 'simSpIcon is-empty', size: 32, fit: 'contain', fallbackText: '○', tint: '#f2c94c',
          title: `Skill Point Empty: ${after}/${cap}`,
        }))
      }
      const valueEl = el('span', 'simVitalValue simSpValue')
      valueEl.textContent = `${after}/${cap}`
      row.append(labelEl, icons, valueEl)
      if (deltaText) {
        const deltaEl = el('span', 'simVitalDelta simActionSpDelta')
        deltaEl.textContent = deltaText
        deltaEl.style.color = '#f2c94c'
        row.append(deltaEl)
      }
      return row
    }

    function createActionVitals(action: CombatActionRecord, sourceUnit: ReturnType<Simulator['roster']['find']>): HTMLElement | undefined {
      if (!sourceUnit || !action.sourceId) return undefined
      const before = action.beforeSnapshot
      const after = action.afterSnapshot
      const snap = before?.units[action.sourceId] ?? after?.units[action.sourceId]
      if (!snap) return undefined
      const teamSnapshot = after ?? before
      const shield = Number(snap.shield ?? 0) ||
        (snap.buffs ?? []).reduce((sum, buff) => sum + Number(buff.shield ?? 0), 0)
      const labels = new Set(vitalLabelsForSnapshot(snap))
      const energyDelta = action.effects.energyChanges
        .filter(change => change.targetId === action.sourceId)
        .reduce((sum, change) => sum + change.delta, 0)
      const vitals = el('div', 'simActionVitals')
      if (labels.has('HP')) {
        const debt = snap.side === 'enemy' && (snap.elationDebt ?? 0) > 0
          ? { amount: snap.elationDebt ?? 0, max: snap.maxHp } : undefined
        vitals.append(vitalBar('HP', snap.hp, snap.maxHp, '#4ade80', shield > 0 ? floorDisplay(shield).toLocaleString() : undefined, undefined, undefined, undefined, undefined, debt))
      }
      if (snap.ultResource) {
        // Non-Energy Ultimates (Newbud, Recollection, Coreflame, ...) get the same +/- per action.
        const resBefore = before?.units[action.sourceId ?? '']?.ultResource
        const resAfter = after?.units[action.sourceId ?? '']?.ultResource
        const resDelta = resBefore && resAfter && resBefore.label === resAfter.label
          ? Math.round(resAfter.value - resBefore.value)
          : undefined
        vitals.append(vitalBar(snap.ultResource.label, snap.ultResource.value, snap.ultResource.max, '#c084fc',
          undefined, resDelta ? `${resDelta > 0 ? '+' : ''}${resDelta}` : undefined, 'simActionEnergyDelta'))
      } else if (labels.has('EN')) {
        vitals.append(vitalBar('EN', snap.energy, snap.maxEnergy, '#60a5fa', undefined, formatEnergyDelta(energyDelta), 'simActionEnergyDelta'))
      }
      if (labels.has('ОД')) {
        const t = actionSpTotals(action)
        const split = t.spent || t.gained ? `−${t.spent}/+${t.gained}` : ''
        const beforeSp = before?.sp ?? teamSnapshot?.sp ?? 0
        vitals.append(spVitalBar(teamSnapshot?.sp ?? 0, beforeSp, teamSnapshot?.maxSp ?? 5, t.spent, t.gained, split))
      }
      if (snap.side === 'enemy' && snap.maxToughness > 0) {
        const tough = vitalBar('Tgh', snap.toughness, snap.maxToughness, '#c9a7ff', undefined, undefined, undefined, weaknessIcons(snap))
        tough.classList.add('simToughnessBar')
        vitals.append(tough)
        for (const exo of snap.exoBars ?? []) {
          const bar = vitalBar(exo.id === 'exo' ? 'Exo' : (exo.name ?? 'Exo'), exo.current, exo.max, '#a855f7')
          bar.classList.add('simExoToughnessBar')
          bar.title = `${exo.name ?? exo.label ?? 'Exo-Toughness'}: ${Math.round(exo.current)} / ${Math.round(exo.max)}`
          vitals.append(bar)
        }
      }
      return vitals
    }

    interface RuntimeCounterMeta { label: string; icon?: string; max?: number | ((unit: SnapshotUnit) => number); percent?: boolean }

    const RUNTIME_COUNTER_META: Record<string, RuntimeCounterMeta> = {
      ashCharge: { label: 'FUA Charge', icon: abilityIconUrl('Rancor: Enmity Reprisal'), max: 3 },
      ashGlut: { label: 'Gluttony', icon: effectIconUrl('Gluttony') ?? abilityIconUrl('Rancor: Enmity Reprisal'), max: unit => (unit.eidolon ?? 0) >= 2 ? 18 : 12 },
      mbChg: { label: 'Charge to FUA', icon: effectIconUrl('Charge') ?? abilityIconUrl('A Rain of Blades Seals Fate'), max: unit => (unit.eidolon ?? 0) >= 2 ? 7 : 9 },
      energyOverflow: { label: 'Overflow Energy', icon: statIconUrl('Energy'), max: unit => unit.kitId === 'saber' ? ((unit.eidolon ?? 0) >= 6 ? 200 : 120) : 80 },
      swMmr: { label: 'Hidden MMR', icon: abilityIconUrl('I Carry, We Win') },
      swEb: { label: 'Enhanced Basic', icon: abilityIconUrl('Bonus Stage: aWolf Instant') },
      aureus: { label: 'Flying Aureus', icon: abilityIconUrl('Stormborn'), max: 12 },
      allyAttackCount: { label: 'Ally attacks to Aureus', icon: abilityIconUrl('Stormborn'), max: 2 },
      awFervor: { label: 'Fervor', icon: abilityIconUrl('Ante Up, the Abyss Answers'), max: unit => (unit.eidolon ?? 0) >= 2 ? 50 : 30 },
      awSift: { label: 'Sift triggers', icon: abilityIconUrl('Sift Through Gilded Dreams'), max: 6 },
      dmgStacks: { label: 'Desolation stacks', icon: effectIconUrl('Desolation Across Palms'), max: 3 },
      assist: { label: 'Assist uses', icon: abilityIconUrl('Upraise the Vanward Cresset') },
      mydeiRevives: { label: 'Revives left', icon: abilityIconUrl('Godslayer Be God'), max: 3 },
      pearlDeep: { label: 'Deep stacks', icon: abilityIconUrl('Terrasplit'), max: 3 },
      mydeiCharge: { label: 'Charge', icon: abilityIconUrl('Godslayer Be God'), max: 200 },
      newbud: { label: 'Newbud', icon: effectIconUrl('Newbud'), max: 34000 },
      cyRec: { label: 'Recollection', icon: effectIconUrl('Recollection'), max: 27 },
      thunderCore: { label: 'Thunder Core', icon: effectIconUrl('Thunder Core'), max: 3 },
      evAcc: { label: 'Master Fox', icon: effectIconUrl('Master Fox'), max: 240 },
      mw: { label: 'Moral Will', icon: effectIconUrl('Moral Will'), max: 8 },
      thrill: { label: 'Thrill', icon: abilityIconUrl('Boom! Livestream On') },
      engageLeft: { label: 'Engagement uses', icon: abilityIconUrl('Boom! Livestream On') },
      engageGrand: { label: 'Grand Prize', icon: abilityIconUrl('Boom! Livestream On'), max: 3 },
      engageMinor: { label: 'Minor Prize', icon: abilityIconUrl('Boom! Livestream On'), max: 25 },
      engageCount: { label: 'Bloom stacks', icon: abilityIconUrl('Boom! Livestream On'), max: 3 },
      sparxieE2: { label: '#AudienceKnows', icon: effectIconUrl('#AudienceKnows'), max: 4 },
      ygZoneEl: { label: 'Zone Elation', percent: true },
      karma: { label: 'Karma', icon: effectIconUrl('Karma') ?? abilityIconUrl('Karmic Perpetuation'), max: 8 },
      karmaOvf: { label: 'Karma overflow', icon: effectIconUrl('Karma') ?? abilityIconUrl('Karmic Perpetuation'), max: 6 },
      ink: { label: 'Ink', icon: effectIconUrl('Sealform') ?? abilityIconUrl('Nindō Supreme: Aishiteru'), max: 3 },
      merit: { label: 'Merit', icon: effectIconUrl('Military Merit'), max: 8 },
      pearlRep: { label: 'Repellency', icon: effectIconUrl('Repellency'), max: 10000 },
      cipherTally: { label: 'Tally', icon: abilityIconUrl('Sleight of Sky') },
      bingoCount: { label: 'Bingo count', icon: effectIconUrl('Blind Bet'), max: 3 },
    }
    const RUNTIME_SKIP = /(seq$|marks$|uses$|pity$|mult$|ratio$|pct$|bonus$|ids?$|flag|pending|used|done|lock|last|next|index|paused|resume|source|owner|eidolon|level|tier|wave|turn|^av$|^hp$|^maxhp$|^atk$|^def$|^spd$|^crit|^be$|^ehr$|^effres$|^energy$|^maxenergy$|^rank$|^shares|^target|^mark|^rng|^countdown|^max$|^verdict$)/i

    function runtimeLabel(key: string): string {
      return key
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/^./, c => c.toUpperCase())
    }

    function runtimeCounterChips(unit: SnapshotUnit, sim: Simulator): HTMLElement[] {
      void sim
      const out: HTMLElement[] = []
      for (const [key, value] of Object.entries(unit.runtime ?? {})) {
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue
        if (RUNTIME_SKIP.test(key) && !RUNTIME_COUNTER_META[key]) continue
        const meta = RUNTIME_COUNTER_META[key] ?? {
          label: runtimeLabel(key),
          icon: effectIconUrl(runtimeLabel(key)) ?? abilityIconUrl(runtimeLabel(key)) ?? statIconUrlForKey(key),
        }
        const max = typeof meta.max === 'function' ? meta.max(unit) : meta.max
        const chip = el('span', 'simActionStateChip counter')
        const shown = meta.percent ? `${(value * 100).toFixed(1)}%` : max ? `${value}/${max}` : String(value)
        chip.title = `${meta.label}: ${shown}`
        chip.append(iconNode(meta.icon, meta.label, {
          cls: 'simActionStateIcon', size: 20, fit: 'contain',
          fallbackText: safeInitial(meta.label), tint: '#f2c94c', title: chip.title,
        }))
        const text = el('span', 'simActionStateValue')
        text.textContent = shown
        chip.append(text)
        out.push(chip)
      }
      return out
    }

    function isElationDebtEffect(effect: any): boolean {
      return effect?.id === 'aha_debt' || effect?.name === 'Elation Debt'
    }

    function snapshotEffectChip(effect: any, kind: 'buff' | 'debuff' | 'dot' | 'control' | 'shield', sim: Simulator): HTMLElement {
      void sim
      const name = effect.name || effect.kind || '?'
      const icon = effectIconFor({
        name,
        kind: kind === 'control' ? 'debuff' : kind,
        sourceId: effect.sourceId,
        mods: effect.mods,
      })
      const chip = el('span', `simActionStateChip ${kind}`)
      chip.append(iconNode(icon, name, {
        cls: 'simActionStateIcon', size: 20, fit: 'contain',
        fallbackText: safeInitial(name),
        tint: kind === 'debuff' || kind === 'dot' || kind === 'control' ? '#ff9d9d' : kind === 'shield' ? '#5f83ff' : '#7fb3ff',
        title: name,
      }))
      const hideValue = isElationDebtEffect(effect)
      const stacks = hideValue ? 1 : Number(effect.stacks ?? 1)
      const turns = effect.turns
      if (stacks > 1) {
        const badge = el('span', 'simActionStateBadge')
        badge.textContent = `x${stacks}`
        chip.append(badge)
      }
      if (turns !== undefined) {
        const badge = el('span', 'simActionStateTurns')
        badge.textContent = turns === Infinity ? '∞' : String(turns)
        chip.append(badge)
      }
      const modText = (effect.mods ?? []).map((m: any) => formatEffectModTotal(m, stacks)).join(', ')
      chip.title = `${name}${stacks > 1 ? ` x${stacks}` : ''}${turns !== undefined ? ` · ${turns === Infinity ? '∞' : `${turns} ход.`}` : ''}${modText ? ` · ${modText}` : ''}`
      return chip
    }

    /** Inline icons for every buff/debuff/DoT/shield event on the card, including target-side effects. */
    function createActionEffectChanges(action: CombatActionRecord, sim: Simulator): HTMLElement | undefined {
      // One chip per effect name (targets collapsed into the tooltip) so one AoE buff does not
      // repeat the same icon once per recipient.
      type Group = { effect: any; kind: 'buff' | 'debuff' | 'dot' | 'control' | 'shield'; removed: boolean; targets: string[] }
      const groups = new Map<string, Group>()
      const add = (effect: any, kind: Group['kind'], removed = false) => {
        if (!effect?.name || isNeutralEffect(effect)) return
        const name = String(effect.name)
        const key = `${removed ? '-' : '+'}|${kind}|${name}`
        const targetName = effect.targetName ? String(effect.targetName) : ''
        const prev = groups.get(key)
        if (prev) {
          prev.effect.stacks = Math.max(Number(prev.effect.stacks ?? 1), Number(effect.stacks ?? 1))
          if (prev.effect.mods === undefined && effect.mods !== undefined) prev.effect.mods = effect.mods
          if (effect.turns !== undefined) prev.effect.turns = effect.turns
          if (targetName && !prev.targets.includes(targetName)) prev.targets.push(targetName)
          return
        }
        groups.set(key, { effect: { ...effect }, kind, removed, targets: targetName ? [targetName] : [] })
      }
      for (const effect of action.effects.buffs) add(effect, 'buff')
      for (const effect of action.effects.debuffs) add(effect, 'debuff')
      for (const effect of action.effects.dots) add(effect, 'dot')
      for (const effect of action.effects.controls ?? []) add(effect, 'control')
      for (const effect of action.effects.shields) add(effect, 'shield')
      for (const effect of action.effects.removals) add(effect, effect.kind, true)
      // Stack changes on existing DoTs/debuffs (e.g. Arcana stacks) do not emit an apply event;
      // surface them on the action card from the before/after snapshots.
      if (action.beforeSnapshot && action.afterSnapshot) {
        for (const [id, afterUnit] of Object.entries(action.afterSnapshot.units)) {
          const beforeUnit = action.beforeSnapshot.units[id]
          if (!beforeUnit) continue
          const pairs: Array<[any[], any[], 'dot' | 'debuff']> = [
            [beforeUnit.dots, afterUnit.dots, 'dot'],
            [beforeUnit.debuffs, afterUnit.debuffs, 'debuff'],
          ]
          for (const [beforeList, afterList, kind] of pairs) {
            for (const after of afterList) {
              const before = beforeList.find(item => item.id === after.id && item.sourceId === after.sourceId)
              if (!before) continue
              if (Number(after.stacks ?? 1) > Number(before.stacks ?? 1)) add({ ...after, targetName: afterUnit.name }, kind)
            }
          }
        }
      }
      const chips: HTMLElement[] = []
      const pluralTargets = (n: number): string => {
        const mod10 = n % 10, mod100 = n % 100
        if (mod10 === 1 && mod100 !== 11) return `${n} цель`
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} цели`
        return `${n} целей`
      }
      for (const group of groups.values()) {
        const chip = snapshotEffectChip(group.effect, group.kind, sim)
        if (group.removed) chip.classList.add('removed')
        if (group.targets.length > 1) {
          const count = el('span', 'simActionStateTargets')
          count.textContent = pluralTargets(group.targets.length)
          chip.append(count)
        }
        const targets = group.targets.length ? ` → ${group.targets.join(', ')}` : ''
        chip.title = `${group.removed ? 'Снято' : 'Наложено'}: ${chip.title}${targets}`
        chips.push(chip)
      }
      if (chips.length === 0) return undefined
      const row = el('div', 'simActionEffectChanges')
      row.append(...chips)
      return row
    }

    function createActionStateStrip(action: CombatActionRecord, sim: Simulator): HTMLElement | undefined {
      const snapshot = action.afterSnapshot ?? action.beforeSnapshot
      const unit = snapshot?.units[action.sourceId ?? '']
      if (!unit) return undefined
      const strip = el('div', 'simActionStateStrip')
      const groups: Array<[any[], 'buff' | 'debuff' | 'dot' | 'control']> = [
        [unit.buffs, 'buff'],
        [unit.debuffs, 'debuff'],
        [unit.dots, 'dot'],
        [unit.controls, 'control'],
      ]
      for (const [list, kind] of groups) {
        for (const effect of list) strip.append(snapshotEffectChip(effect, kind, sim))
      }
      for (const chip of runtimeCounterChips(unit, sim)) strip.append(chip)
      const cb = Number(unit.cb ?? 0)
      if (cb > 0) {
        const chip = el('span', 'simActionStateChip counter')
        chip.title = `Certified Banger: ${cb}`
        chip.append(iconNode(effectIconUrl('Certified Banger'), 'Certified Banger', {
          cls: 'simActionStateIcon', size: 20, fit: 'contain',
          fallbackText: 'CB', tint: '#f2c94c', title: chip.title,
        }))
        const text = el('span', 'simActionStateValue')
        text.textContent = `CB ${cb}`
        chip.append(text)
        strip.append(chip)
      }
      return strip.childElementCount > 0 ? strip : undefined
    }

    function createActionCard(action: CombatActionRecord, sim: Simulator, onClick: () => void): HTMLElement {
      const entityKind = actionEntityKind(action)
      const card = el('div', `simCombatActionCard ${action.category}${entityKind ? ` ${entityKind}` : ''}`)
      card.dataset.actionId = action.combatActionId
      const isAha = action.abilityName === 'Aha Instant' || !!action.participants?.length
      const accent = isAha ? '#e879f9' : entityKind ? ACTION_ENTITY_COLORS[entityKind] : getCategoryColor(action.category)
      card.style.borderLeftColor = accent
      card.style.cursor = 'pointer'

      const sourceUnit = action.sourceId ? sim.roster.find(u => u.id === action.sourceId) : undefined
      const abilityIcon = isAha ? statIconUrlForKey('Aha Instant') : abilityIconUrl(action.abilityName || action.abilityId || '')

      const header = el('div', 'simActionHeader')
      const tags = action.tags?.length ? action.tags : [action.category]
      const tagGroup = el('span', 'simActionTags')
      tags.forEach((tag, i) => {
        const badge = el('span', i === 0 ? 'simActionCategory simActionTag' : 'simActionTag')
        badge.classList.add(`simActionTag-${tag}`)
        const colorKey = tag as CombatActionTag
        badge.style.background = tagColors[colorKey] ?? accent
        badge.textContent = tagLabels[colorKey] ?? categoryLabels[tag as CombatActionCategory] ?? tag
        tagGroup.append(badge)
      })
      const abilityName = el('span', 'simActionAbilityName')
      abilityName.textContent = action.abilityName || 'Атака'
      abilityName.title = abilityName.textContent
      const abilityLabel = el('span', 'simActionAbility')
      if (abilityIcon) {
        abilityLabel.append(iconNode(abilityIcon, action.abilityName || action.abilityId || '?', {
          cls: 'simActionAbilityIconImg', size: 20, fit: 'contain', fallbackText: safeInitial(action.abilityName || action.abilityId || '?'), tint: '#8fd694', title: action.abilityName || action.abilityId || '?',
        }))
      }
      abilityLabel.append(abilityName)
      if (entityKind) {
        const entityBadge = el('span', 'simActionEntity')
        entityBadge.style.color = accent
        entityBadge.textContent = entityKind === 'timer' ? 'Таймер' : 'Призыв'
        header.append(tagGroup, abilityLabel, entityBadge)
      } else {
        header.append(tagGroup, abilityLabel)
      }
      const meta = el('span', 'simActionMeta')
      meta.textContent = `№${action.order} | AV ${action.av.toFixed(1)} | ACT ${action.turn}`
      meta.style.color = '#e6ebf2'
      header.append(meta)

      const sourceDiv = el('div', 'simActionSource')
      // The card belongs to the unit whose turn it is. Extra damage sources (an ally's support
      // reaction such as Pearl's Deep Learning) still appear in the damage split and hit list,
      // but they are not co-attackers and must not rename the turn.
      const owner = sourceUnit
        ? { unit: sourceUnit, name: action.sourceName }
        : { unit: undefined, name: action.sourceName }
      const attributed = [owner]
      const iconWrap = el('span', 'simActionSourceIcon')
      iconWrap.style.display = 'inline-flex'
      iconWrap.style.gap = '2px'
      for (const { unit, name } of attributed) {
        const url = unit
          ? (unit.side === 'ally' ? unitIconUrl(unit, sim) : enemyIconUrl(unit.name))
          : summonIconUrl(name)
        if (!url) continue
        iconWrap.append(iconNode(url, name, { cls: 'simActionIcon', size: 32, fit: 'contain', fallbackText: safeInitial(name), tint: '#7fb3ff', title: name }))
      }
      if (iconWrap.childElementCount > 0) sourceDiv.append(iconWrap)
      const sourceInfo = el('div', 'simActionSourceInfo')
      const sourceName = el('span', 'simActionSourceName')
      sourceName.textContent = action.sourceName
      sourceInfo.append(sourceName)
      const vitals = createActionVitals(action, sourceUnit)
      const stateStrip = createActionStateStrip(action, sim)
      if (vitals || stateStrip) {
        const vitalsRow = el('div', 'simActionVitalsRow')
        if (vitals) vitalsRow.append(vitals)
        if (stateStrip) vitalsRow.append(stateStrip)
        sourceInfo.append(vitalsRow)
      }
      sourceDiv.append(sourceInfo)

      const targetsDiv = renderActionTargets(action, sim)

      // Aha Instant: one row per participating character, in Participant ID (userIds) order.
      const participantsEl = (() => {
        const parts = action.participants
        if (!parts?.length) return undefined
        const list = el('div', 'simAhaParticipants')
        parts.forEach(part => {
          const row = el('div', 'simAhaParticipant')
          const order = el('span', 'simAhaParticipantOrder')
          order.textContent = `${part.participantId}`
          order.title = `Participant ID ${part.participantId}`
          const unit = sim.roster.find(u => u.id === part.id)
          const url = unit ? (unit.side === 'ally' ? unitIconUrl(unit, sim) : enemyIconUrl(unit.name)) : undefined
          if (url) row.append(iconNode(url, part.name, {
            cls: 'simAhaParticipantIcon', size: 34, fit: 'contain',
            fallbackText: safeInitial(part.name), tint: '#7fb3ff', title: part.name,
          }))
          const info = el('div', 'simAhaParticipantInfo')
          const nameEl = el('span', 'simAhaParticipantName')
          nameEl.textContent = part.name
          const abilityEl = el('span', 'simAhaParticipantAbility')
          abilityEl.textContent = part.abilityName
          info.append(nameEl, abilityEl)
          const dmgEl = el('span', 'simAhaParticipantDamage')
          // The participant's own damage parts live on its row (no duplicate bottom source lines).
          const ownHits = action.attacks.flatMap(a => a.hits.filter(h => (h.sourceId ?? a.sourceId) === part.id))
          const ownParts = damagePartsFromHits(ownHits, sourceUnit?.elem)
          if (ownParts.length) {
            ownParts.forEach((p, i) => {
              if (i > 0) {
                const slash = el('span', 'simActionDamageSlash')
                slash.textContent = '/'
                dmgEl.append(slash)
              }
              const value = el('span', 'simAhaParticipantDamageValue')
              value.style.color = p.color
              value.textContent = p.amount.toLocaleString()
              const icon = el('span', 'simAhaParticipantDamageElement')
              icon.dataset.element = p.element
              const iconUrl = p.dot ? (effectIconUrl(p.element) ?? elemIconUrl(p.element)) : elemIconUrl(p.element)
              icon.append(iconNode(iconUrl, p.element || '?', {
                cls: 'simActionDamageElementIcon', size: 14, fit: 'contain',
                fallbackText: safeInitial(p.element), tint: p.color, title: p.element || 'Урон',
              }))
              dmgEl.append(value, icon)
            })
            dmgEl.title = `${part.damage.toLocaleString()} урона · ${part.hits} попад.`
          } else {
            dmgEl.textContent = part.damage.toLocaleString()
            dmgEl.title = `${part.hits} попад.`
          }
          row.append(order, info, dmgEl)
          list.append(row)
        })
        return list
      })()

      // Aggregate hits from all attacks for display
      const allHits = action.attacks.flatMap(a => a.hits)
      const totalDamage = allHits.reduce((sum, h) => sum + h.damage, 0)
      const totalShieldDamage = floorDisplay(action.shieldDamage)
      const critHits = allHits.filter(h => h.crit).length
      const hasBreak = allHits.some(h => h.breakdown?.broken)

      const summary = el('div', 'simActionSummary')
      const display = damageDisplay(action, sourceUnit?.elem)
      const sourceParts = damageSourceParts(action, sourceUnit?.elem)
      const damageGroup = el('span', 'simActionDamageGroup')
      const renderDamageLine = (group: DamageSourcePart): HTMLElement => {
        const dmgSpan = el('span', 'simActionDamage')
        if (display.elation) dmgSpan.classList.add('elation')
        dmgSpan.style.color = group.parts[0]?.color ?? display.color
        dmgSpan.dataset.source = group.sourceName
        dmgSpan.dataset.dot = group.dot ? '1' : '0'
        dmgSpan.title = group.parts.map(p => `${p.element || 'Урон'}: ${p.amount.toLocaleString()}`).join(' / ')
        const prefix = group.dot
          ? `DoT ${group.sourceName}: `
          : (sourceParts.length > 1 ? `Урон: ${group.sourceName}: ` : 'Урон: ')
        dmgSpan.append(document.createTextNode(prefix))
        group.parts.forEach((part, i) => {
          if (i > 0) {
            const slash = el('span', 'simActionDamageSlash')
            slash.textContent = '/'
            dmgSpan.append(slash)
          }
          const value = el('span', 'simActionDamageValue')
          value.style.color = part.color
          value.textContent = part.amount.toLocaleString()
          const icon = el('span', 'simActionDamageElement')
          icon.dataset.element = part.element
          const iconUrl = part.dot ? (effectIconUrl(part.element) ?? elemIconUrl(part.element)) : elemIconUrl(part.element)
          icon.append(iconNode(iconUrl, part.element || '?', {
            cls: 'simActionDamageElementIcon', size: 14, fit: 'contain',
            fallbackText: safeInitial(part.element), tint: part.color, title: part.element || 'Урон',
          }))
          dmgSpan.append(value, icon)
        })
        return dmgSpan
      }
      if (!isAha) {
        if (sourceParts.length === 0) {
          const dmgSpan = el('span', 'simActionDamage')
          if (display.elation) dmgSpan.classList.add('elation')
          dmgSpan.style.color = display.color
          dmgSpan.textContent = `Урон: ${totalDamage > 0 ? totalDamage.toLocaleString() : '—'}`
          damageGroup.append(dmgSpan)
        } else {
          for (const group of sourceParts) damageGroup.append(renderDamageLine(group))
        }
      }
      if (action.toughnessDamage > 0) {
        const tghSpan = el('span', 'simActionToughnessDamage')
        tghSpan.textContent = `Tgh: ${floorDisplay(action.toughnessDamage).toLocaleString()}`
        damageGroup.append(tghSpan)
      }
      const supportParts = supportSummaryParts(action)
      if (supportParts.length > 0) {
        const supportLine = el('span', 'simActionSupportSummary')
        supportParts.forEach((part, i) => {
          if (i > 0) {
            const slash = el('span', 'simActionSupportSlash')
            slash.textContent = ' / '
            supportLine.append(slash)
          }
          const partSpan = el('span', part.label === 'Лечение' ? 'simActionHealSummary' : 'simActionShieldSummary')
          partSpan.style.color = part.color
          partSpan.textContent = `${part.label}: ${part.amount.toLocaleString()}`
          supportLine.append(partSpan)
        })
        damageGroup.append(supportLine)
      }
      const hitsSpan = el('span', 'simActionHitsSummary')
      hitsSpan.textContent = `${allHits.length} попад.${critHits > 0 ? ` (${critHits} крит)` : ''}${hasBreak ? ' | Пробитие' : ''}`
      const effectsSpan = el('span', 'simActionEffects')
      const visibleEffects = [
        ...action.effects.buffs, ...action.effects.debuffs, ...action.effects.dots,
        ...action.effects.shields, ...action.effects.shieldDamage, ...action.effects.heals,
      ].filter(effect => !isNeutralEffect(effect))
      effectsSpan.textContent = `${visibleEffects.length} эфф.`
      summary.append(damageGroup, hitsSpan, effectsSpan)
      if (isAha) {
        const ahaStart = action.events.find(e => {
          const kind = String(e.payload.action ?? e.payload.actionKind ?? '').toLowerCase()
          return kind === 'aha_instant'
        })
        const snapshotPool = action.afterSnapshot?.punchline ?? action.beforeSnapshot?.punchline ?? 0
        const pool = typeof ahaStart?.payload.punchline === 'number' ? Number(ahaStart.payload.punchline) : snapshotPool
        const punchlineSpan = el('span', 'simActionPunchline')
        punchlineSpan.textContent = `Punchline: ${pool}`
        summary.append(punchlineSpan)
      }
      if (totalShieldDamage > 0) {
        const shieldSpan = el('span', 'simActionShieldDamage')
        shieldSpan.textContent = `${totalShieldDamage.toLocaleString()} по щиту`
        summary.append(shieldSpan)
      }
      const phaseDetail = action.phaseTransition ? (() => {
        const pt = action.phaseTransition!
        const detail = el('div', 'simPhaseDetail')
        const hpText = pt.hp !== undefined && pt.maxHp !== undefined
          ? ` · HP ${Math.round(pt.hp).toLocaleString('ru-RU')} / ${Math.round(pt.maxHp).toLocaleString('ru-RU')}`
          : ''
        detail.textContent = `Фаза ${pt.fromIndex + 1} → Фаза ${pt.index + 1}${hpText}`
        return detail
      })() : undefined
      const bodyParts: HTMLElement[] = [header, sourceDiv]
      if (participantsEl) bodyParts.push(participantsEl)
      if (targetsDiv) bodyParts.push(targetsDiv)
      if (phaseDetail) bodyParts.push(phaseDetail)
      if (!action.phaseTransition) bodyParts.push(summary)
      const effectChanges = createActionEffectChanges(action, sim)
      if (effectChanges) bodyParts.push(effectChanges)
      card.append(...bodyParts)

      if (action.stages?.length) {
        const stagesWrap = el('details', 'simActionStages')
        const stagesSummary = el('summary')
        stagesSummary.textContent = `Этапы действия: ${action.stages.length}`
        stagesWrap.append(stagesSummary)
        stagesWrap.onclick = e => e.stopPropagation()
        let stagesBuilt = false
        stagesWrap.addEventListener('toggle', () => {
          if (!stagesWrap.open || stagesBuilt) return
          stagesBuilt = true
          action.stages!.forEach((stage, idx) => {
            const stageDetails = el('details', 'simActionStage')
            const stageSummary = el('summary')
            const stageHits = stage.attacks.flatMap(a => a.hits)
            const stageDamage = stageHits.reduce((sum, h) => sum + h.damage, 0)
            const stageSource = stage.sourceName && stage.sourceName !== action.sourceName ? ` · ${stage.sourceName}` : ''
            stageSummary.textContent = `${idx + 1}. ${stage.label}${stageSource} · ${stageHits.length} попад. · ${stageDamage.toLocaleString()} урона`
            stageDetails.append(stageSummary)
            stageDetails.onclick = e => e.stopPropagation()
            let stageBuilt = false
            stageDetails.addEventListener('toggle', () => {
              if (!stageDetails.open || stageBuilt) return
              stageBuilt = true
              const stageBody = el('div', 'simActionStageBody')
              for (const attack of stage.attacks) {
                if (attack.hits.length === 0) continue
                const attackBlock = el('div', 'simActionAttack')
                const attackTitle = el('div', 'simActionAttackTitle')
                const attackSource = attack.sourceName && attack.sourceName !== action.sourceName ? ` (${attack.sourceName})` : ''
                attackTitle.textContent = `${attack.abilityName}${attackSource} · ${attack.hits.length} попад. · ${attack.totalDamage.toLocaleString()}${attack.shieldDamage > 0 ? ` · ${floorDisplay(attack.shieldDamage).toLocaleString()} по щиту` : ''}`
                attackBlock.append(attackTitle)
                for (const hit of attack.hits) attackBlock.append(createHitEl(hit, sim))
                stageBody.append(attackBlock)
              }
              const stageAsAction: CombatActionRecord = {
                ...action,
                attacks: stage.attacks,
                effects: stage.effects,
                events: stage.events,
                totalDamage: stage.totalDamage,
                shieldDamage: stage.shieldDamage,
                toughnessDamage: stage.toughnessDamage,
                spDelta: stage.spDelta,
              }
              const stageEffects = createActionEffectChanges(stageAsAction, sim)
              if (stageEffects) stageBody.append(stageEffects)
              const stageSupport = renderSupportLog(stageAsAction)
              if (stageSupport) stageBody.append(stageSupport)
              const stageEnergy = renderEnergyLog(stageAsAction)
              if (stageEnergy) stageBody.append(stageEnergy)
              const stageEvents = renderEventLog(stageAsAction)
              if (stageEvents) stageBody.append(stageEvents)
              stageDetails.append(stageBody)
            })
            stagesWrap.append(stageDetails)
          })
        })
        card.append(stagesWrap)
      } else if (allHits.length > 0) {
        const details = el('details', 'simActionHits')
        const hitSummary = el('summary')
        hitSummary.textContent = isAha
          ? `Список попаданий · ${allHits.length} попад.`
          : `${totalDamage.toLocaleString()} урона${totalShieldDamage > 0 ? ` · ${totalShieldDamage.toLocaleString()} по щиту` : ''}`
        details.append(hitSummary)
        details.onclick = e => e.stopPropagation()
        // Hits are the bulk of the log DOM (up to dozens per action); build them only on first open.
        let hitsBuilt = false
        details.addEventListener('toggle', () => {
          if (!details.open || hitsBuilt) return
          hitsBuilt = true
          for (const attack of action.attacks) {
            if (attack.hits.length === 0) continue
            const attackBlock = el('div', 'simActionAttack')
            const attackTitle = el('div', 'simActionAttackTitle')
            const attackSource = attack.sourceName && attack.sourceName !== action.sourceName ? ` (${attack.sourceName})` : ''
            attackTitle.textContent = `${attack.abilityName}${attackSource} · ${attack.hits.length} попад. · ${attack.totalDamage.toLocaleString()}${attack.shieldDamage > 0 ? ` · ${floorDisplay(attack.shieldDamage).toLocaleString()} по щиту` : ''}`
            attackBlock.append(attackTitle)
            for (const hit of attack.hits) attackBlock.append(createHitEl(hit, sim))
            details.append(attackBlock)
          }
        })
        card.append(details)
      }
      const supportLog = renderSupportLog(action)
      if (supportLog) card.append(supportLog)
      const energyLog = renderEnergyLog(action)
      if (energyLog) card.append(energyLog)
      const eventLog = renderEventLog(action)
      if (eventLog) card.append(eventLog)

      if (action.season) {
        card.classList.add('simActionCardSeason')
        card.style.borderLeftColor = SEASON_ACCENT
        const detail = el('div', 'simSeasonDetail')
        detail.textContent = String(action.events[0]?.payload?.detail ?? '')
        card.append(detail)
      }

      card.onclick = onClick
      return card
    }

    function getCategoryColor(category: CombatActionCategory): string {
      const colors: Partial<Record<CombatActionCategory, string>> = {
        attack: '#3b82f6',
        enemyAttack: '#ef4444',
        bonusAttack: '#f59e0b',
        extraTurn: '#22c55e',
        coupDeMain: '#f97316',
        ultimate: '#a855f7',
        technique: '#14b8a6',
        summon: '#e879f9',
        timer: '#0ea5e9',
        effect: '#8b5cf6',
        death: '#6b7280',
        state: '#38bdf8',
        phase: '#f0c040',
      }
      return colors[category] || '#6b7280'
    }

    const categoryLabels: Partial<Record<CombatActionCategory, string>> = {
      attack: 'Атака',
      bonusAttack: 'Бонус-атака',
      extraTurn: 'Доп.Ход',
      coupDeMain: 'Coup de Main',
      ultimate: 'Ультимейт',
      enemyAttack: 'Атака Врага',
      technique: 'Техника',
      summon: 'Призыв',
      timer: 'Таймер',
      effect: 'Эффект',
      death: 'Смерть',
      state: 'Состояние',
      phase: 'Фаза',
    }

    const tagLabels: Record<CombatActionTag, string> = {
      assistSkill: 'Assist Skill',
      aha: 'Aha Instant',
      elationSkill: 'Elation Skill',
      attack: 'Атака',
      bonusAttack: 'Бонус-атака',
      extraTurn: 'Доп.Ход',
      coupDeMain: 'Coup de Main',
      ultimate: 'Ультимейт',
      enemyAttack: 'Атака Врага',
      technique: 'Техника',
      summon: 'Призыв',
      timer: 'Таймер',
      effect: 'Эффект',
      counter: 'Контратака',
      dot: 'DoT',
      breakRestore: 'Восстановление из пробития',
      death: 'Смерть',
      state: 'Состояние',
      phase: 'Фаза',
    }

    const tagColors: Record<CombatActionTag, string> = {
      assistSkill: '#38bdf8',
      aha: '#e879f9',
      elationSkill: '#f472b6',
      attack: '#3b82f6',
      bonusAttack: '#f59e0b',
      extraTurn: '#22c55e',
      coupDeMain: '#f97316',
      ultimate: '#a855f7',
      enemyAttack: '#ef4444',
      technique: '#14b8a6',
      summon: '#e879f9',
      timer: '#0ea5e9',
      effect: '#8b5cf6',
      counter: '#fb7185',
      dot: '#84cc16',
      breakRestore: '#facc15',
      death: '#6b7280',
      state: '#38bdf8',
      phase: '#f0c040',
    }

    function selectAction(action: CombatActionRecord): void {
      renderActionInspector(action, sim, inspectorPanel)
      inspectorPanel.style.display = ''

      // Highlight selected action
      for (const card of timeline.querySelectorAll<HTMLElement>('.simCombatActionCard')) {
        card.classList.toggle('selected', card.dataset.actionId === action.combatActionId)
      }
    }

    function renderActionInspector(action: CombatActionRecord, sim: Simulator, inspectorPanel: HTMLElement): void {
      inspectorPanel.innerHTML = ''

      const header = el('div', 'simLogInspectorHeader')
      const h4 = el('h4')
      h4.textContent = 'Инспектор действия'
      const idSpan = el('span', 'simLogInspectorId')
      const src = sim.roster.find(u => u.id === action.sourceId)
      const gauge = src?.kind === 'transformed' ? sim.ultResourceOf(src) : undefined
      const resourceText = gauge ? `${gauge.label} ${gauge.value}/${gauge.max}` : `${formatSpDelta(action.spDelta)} ОД`
      idSpan.textContent = `№${action.order} | ${action.category} | AV ${action.av.toFixed(1)} | ACT ${action.turn} | ${resourceText}`
      idSpan.style.color = '#e6ebf2'
      header.append(h4, idSpan)
      inspectorPanel.append(header)

      const tabs = el('div', 'simInspectorTabs')
      const tabAction = el('button', 'simInspectorTab active')
      tabAction.textContent = 'Действие'
      const tabEffects = el('button', 'simInspectorTab')
      tabEffects.textContent = 'Эффекты'
      tabs.append(tabAction, tabEffects)
      inspectorPanel.append(tabs)

      const content = el('div', 'simInspectorContent')
      inspectorPanel.append(content)

      function showTab(tab: string): void {
        tabAction.classList.toggle('active', tab === 'action')
        tabEffects.classList.toggle('active', tab === 'effects')
        content.innerHTML = ''
        if (tab === 'action') renderActionTab(action, sim, content)
        else if (tab === 'effects') renderEffectsTabGrouped(action, sim, content)
      }

      tabAction.onclick = () => showTab('action')
      tabEffects.onclick = () => showTab('effects')

      showTab('action')
    }

    function relevantSnapshotUnitIds(action: CombatActionRecord, snapshot: StateSnapshot | undefined, sim: Simulator): string[] {
      void sim
      const candidates = [action.sourceId, ...action.targetIds]
      const effects = [
        ...action.effects.buffs, ...action.effects.debuffs, ...action.effects.dots,
        ...(action.effects.controls ?? []), ...(action.effects.ticks ?? []),
        ...action.effects.shields, ...action.effects.shieldDamage,
        ...action.effects.heals, ...action.effects.removals,
      ] as Array<Record<string, unknown>>
      for (const effect of effects) candidates.push(effect.targetId as string | undefined, effect.sourceId as string | undefined, effect.appliedById as string | undefined)
      const ids = new Set(candidates.filter((id): id is string => typeof id === 'string' && id.length > 0))
      if (ids.size <= 1) {
        for (const [id, unit] of Object.entries(snapshot?.units ?? {})) {
          if (unit.buffs.length > 0 || unit.debuffs.length > 0 || unit.dots.length > 0 || unit.controls.length > 0) ids.add(id)
        }
      }
      return [...ids].filter(id => !!snapshot?.units[id])
    }

    function createSnapshotUnitEl(unit: SnapshotUnit, sim: Simulator, options: { stats: boolean; statuses: boolean; effects: boolean; debuffs?: boolean }): HTMLElement {
      const owner = unit.ownerId ? sim.roster.find(u => u.id === unit.ownerId) : undefined
      const iconUrl = unit.side === 'enemy'
        ? enemyIconUrl(unit.name)
        : unitIconUrl(unit, sim)

      const unitEl = el('div', 'simInspectorUnitState')
      const nameEl = el('div', 'simInspectorUnitName')
      nameEl.append(iconNode(iconUrl, unit.name, {
        cls: 'simUnitIcon', size: 20, fit: 'cover',
        fallbackText: safeInitial(unit.name), tint: unit.side === 'enemy' ? '#f5d76e' : '#7fb3ff', title: unit.name,
      }))
      const label = el('span')
      label.textContent = owner ? `${unit.name} · ${owner.name}` : unit.name
      nameEl.append(label)
      unitEl.append(nameEl)
      if (options.stats && unit.side === 'enemy' && unit.maxToughness > 0) {
        const toughBar = vitalBar('Tgh', unit.toughness, unit.maxToughness, '#c9a7ff', undefined, undefined, undefined, weaknessIcons(unit))
        toughBar.classList.add('simToughnessBar')
        unitEl.append(toughBar)
        for (const exo of unit.exoBars ?? []) {
          const bar = vitalBar(exo.id === 'exo' ? 'Exo' : (exo.name ?? 'Exo'), exo.current, exo.max, '#a855f7')
          bar.classList.add('simExoToughnessBar')
          bar.title = `${exo.name ?? exo.label ?? 'Exo-Toughness'}: ${Math.round(exo.current)} / ${Math.round(exo.max)}`
          unitEl.append(bar)
        }
      }

      if (options.stats && unit.side === 'enemy') {
        const hpBar = vitalBar('HP', unit.hp, unit.maxHp, '#4ade80', undefined, undefined, undefined, undefined, undefined,
          (unit.elationDebt ?? 0) > 0 ? { amount: unit.elationDebt ?? 0, max: unit.maxHp } : undefined)
        hpBar.classList.add('simSnapshotHpBar')
        unitEl.append(hpBar)
      }
      if (options.stats) {
        const labels = new Set(vitalLabelsForSnapshot(unit))
        const stats: Array<[string, string, string]> = [
          ...(labels.has('HP') ? [['hp', 'HP', `${unit.hp.toLocaleString()} / ${unit.maxHp.toLocaleString()}`] as [string, string, string]] : []),
          ...(labels.has('EN') ? [['energyMax', 'Energy', `${unit.energy.toLocaleString()} / ${unit.maxEnergy.toLocaleString()}`] as [string, string, string]] : []),
          ...(unit.ultResource ? [['energyMax', unit.ultResource.label, `${unit.ultResource.value.toLocaleString()} / ${unit.ultResource.max.toLocaleString()}`] as [string, string, string]] : []),
          ['atk', 'ATK', unit.atk.toLocaleString()],
          ['def', 'DEF', unit.def.toLocaleString()],
          ['spd', 'SPD', unit.spd.toFixed(1)],
          ['critRate', 'CRIT Rate', `${(unit.critRate * 100).toFixed(1)}%`],
          ['critDmg', 'CRIT DMG', `${(unit.critDmg * 100).toFixed(1)}%`],
          ['be', 'Break Effect', `${(unit.be * 100).toFixed(1)}%`],
          ['ehr', 'Effect Hit Rate', `${(unit.ehr * 100).toFixed(1)}%`],
          ['effRes', 'Effect RES', `${(unit.effRes * 100).toFixed(1)}%`],
        ]
        if (unit.maxToughness > 0) {
          const exoText = (unit.exoBars ?? []).map(b => ` · ${b.name ?? b.id} ${Math.round(b.current).toLocaleString()} / ${Math.round(b.max).toLocaleString()}`).join('')
          stats.push(['Toughness' as string, 'Toughness', `${unit.toughness.toLocaleString()} / ${unit.maxToughness.toLocaleString()}${(unit.toughnessBars ?? 0) > 1 ? ` (${unit.toughnessBarIndex ?? 1}/${unit.toughnessBars})` : ''}${exoText}`])
        }
        stats.push(['spd', 'AV', unit.av.toFixed(1)])
        const statsEl = el('div', 'simInspectorStatsGrid')
        for (const [key, label, value] of stats) {
          const cell = el('div', 'simInspectorStatCell')
          cell.append(statBadge(key))
          const nameEl = el('span', 'simInspectorStatName')
          nameEl.textContent = STAT_LABELS[key] ?? label
          const valueEl = el('span', 'simInspectorStatValue')
          valueEl.textContent = value
          cell.append(nameEl, valueEl)
          statsEl.append(cell)
        }
        unitEl.append(statsEl)
        if (unit.side === 'enemy' && unit.weaknesses?.length) {
          const weak = el('div', 'simInspectorWeaknesses')
          const caption = el('span', 'simInspectorStatName')
          caption.textContent = 'Слабости'
          weak.append(caption, weaknessIcons(unit) ?? el('span'))
          unitEl.append(weak)
        }
      }

      if (options.statuses) {
        const statuses: string[] = []
        if (unit.broken) statuses.push('Сломан')
        if (unit.dead) statuses.push('Мёртв')
        if (unit.shield > 0) statuses.push(`Щит ${floorDisplay(unit.shield).toLocaleString()}`)
        for (const control of unit.controls) statuses.push(`${control.name} (${control.turns})`)
        if (statuses.length > 0) {
          const statusEl = el('div', 'simInspectorUnitStatuses')
          statusEl.textContent = statuses.join(' · ')
          unitEl.append(statusEl)
        }

        const counters = runtimeCounterChips(unit, sim)
        if (counters.length > 0) {
          const statesEl = el('div', 'simInspectorUnitStates')
          statesEl.append(...counters)
          unitEl.append(statesEl)
        }

        if (options.debuffs) {
          // Unified negative-status list: debuffs, DoTs and control DoTs use one row shape and
          // source/stack/turn display instead of three inconsistent lists.
          const debuffRows: Array<{
            id: string; name: string; kind: 'debuff' | 'dot' | 'control'; stacks: number; maxStacks?: number
            turns: number; sourceId?: string; sourceName?: string; damage?: number; element?: string
          }> = []
          const seen = new Set<string>()
          const addRow = (row: (typeof debuffRows)[number]): void => {
            const key = `${row.name}|${row.sourceId ?? ''}`
            if (seen.has(key)) return
            seen.add(key)
            debuffRows.push(row)
          }
          for (const debuff of unit.debuffs) addRow({
            id: debuff.id, name: debuff.name, kind: 'debuff', stacks: debuff.stacks ?? 1,
            maxStacks: debuff.maxStacks, turns: debuff.turns, sourceId: debuff.sourceId,
          })
          for (const dot of unit.dots) addRow({
            id: dot.id, name: dot.name, kind: 'dot', stacks: dot.stacks ?? 1, maxStacks: dot.maxStacks,
            turns: dot.turns, sourceId: dot.sourceId, sourceName: dot.sourceName,
            damage: dot.damage, element: dot.element,
          })
          for (const control of unit.controls) addRow({
            id: control.id, name: control.name, kind: 'control', stacks: 1, turns: control.turns, sourceId: control.sourceId,
          })
          if (debuffRows.length > 0) {
            const details = el('details', 'simUnitDebuffs')
            details.open = true
            const summary = el('summary')
            summary.textContent = `Дебаффы: ${debuffRows.length}`
            details.append(summary)
            for (const debuff of debuffRows) {
              const row = el('div', 'simUnitDebuffRow')
              row.dataset.kind = debuff.kind
              row.dataset.name = debuff.name
              if (debuff.sourceId) row.dataset.sourceId = debuff.sourceId
              row.append(iconNode(effectIconUrl(debuff.name), debuff.name, {
                cls: 'simUnitDebuffIcon', size: 16, fit: 'contain',
                fallbackText: safeInitial(debuff.name), tint: '#ff9d9d', title: debuff.name,
              }))
              const text = el('span')
              const stacks = Math.max(1, Number(debuff.stacks) || 1)
              const turns = debuff.turns === Infinity || debuff.turns >= 900 ? '∞' : `${debuff.turns} ход.`
              const isDebt = isElationDebtEffect(debuff)
              const stackText = isDebt ? '' : (debuff.maxStacks ? `x${stacks}/${debuff.maxStacks}` : `x${stacks}`)
              const sourceName = debuff.sourceName ?? (debuff.sourceId ? sim.roster.find(u => u.id === debuff.sourceId)?.name : undefined)
              const parts = [isDebt ? debuff.name : `${debuff.name} ${stackText}`, turns]
              if (debuff.kind === 'dot' && debuff.damage !== undefined) parts.push(`${debuff.damage.toLocaleString()} урона`)
              if (sourceName) parts.push(`источник: ${sourceName}`)
              text.textContent = parts.join(' · ')
              text.title = parts.join(' · ')
              row.append(text)
              details.append(row)
            }
            unitEl.append(details)
          }
        }
      }

      if (options.effects) {
        const groups: Array<[any[], 'buff' | 'debuff' | 'dot' | 'control']> = [
          [unit.buffs, 'buff'],
          [unit.debuffs, 'debuff'],
          [unit.dots, 'dot'],
          [unit.controls, 'control'],
        ]
        const tiles: HTMLElement[] = []
        for (const [list, kind] of groups) {
          for (const effect of list) {
            const name = String(effect.name || effect.id || '?')
            const icon = effectIconFor({
              name,
              kind: kind === 'control' ? 'debuff' : kind,
              sourceId: (effect as any).sourceId,
              mods: (effect as any).mods,
            })
            const tile = el('div', `simInspectorEffectTile ${kind}`)
            tile.append(iconNode(icon, name, {
              cls: 'simInspectorEffectTileIcon', size: 30, fit: 'contain',
              fallbackText: safeInitial(name), title: name,
              tint: kind === 'buff' ? '#7fb3ff' : '#ff9d9d',
            }))
            const nameEl = el('span', 'simInspectorEffectTileName')
            nameEl.textContent = name
            tile.append(nameEl)
            const source = effectSourceFor(effect as EffectIdentity, sim)
            const sourceEl = el('span', 'simInspectorEffectTileSource')
            sourceEl.textContent = `Источник: ${source.name}`
            tile.append(sourceEl)
            const stacks = Number((effect as any).stacks ?? 1)
            const isDebt = isElationDebtEffect(effect)
            const turns = (effect as any).turns
            const meta: string[] = []
            if (stacks > 1 && !isDebt) meta.push(`x${stacks}`)
            if (turns !== undefined) meta.push(turns === Infinity ? '∞' : `${turns} ход.`)
            if (meta.length > 0) {
              const turnsEl = el('span', 'simInspectorEffectTileTurns')
              turnsEl.textContent = meta.join(' · ')
              tile.append(turnsEl)
            }
            const modText = ((effect as any).mods ?? []).map((m: any) => formatEffectModTotal(m, stacks)).join(', ')
            tile.title = `${name}${stacks > 1 && !isDebt ? ` x${stacks}` : ''}${turns !== undefined ? ` · ${turns === Infinity ? '∞' : `${turns} ход.`}` : ''}${modText ? ` · ${modText}` : ''}`
            tiles.push(tile)
          }
        }
        if (tiles.length > 0) {
          const grid = el('div', 'simInspectorEffectTiles')
          grid.append(...tiles)
          unitEl.append(grid)
        }
      }

      return unitEl
    }

    function appendSnapshotSection(
      content: HTMLElement,
      label: string,
      snapshot: StateSnapshot | undefined,
      unitIds: string[],
      sim: Simulator,
      options: { stats: boolean; statuses: boolean; effects: boolean; debuffs?: boolean; groupSide?: boolean }
    ): void {
      if (!snapshot) return
      const section = el('div', 'simInspectorSnapshotSection')
      const title = el('h4', 'simInspectorSnapshotTitle')
      title.textContent = `${label} · SP ${snapshot.sp}/${snapshot.maxSp}`
      section.append(title)
      let rendered = 0
      if (options.groupSide) {
        for (const [side, sideLabel] of [['ally', 'Союзники'], ['enemy', 'Враги']] as const) {
          const sideIds = unitIds.filter(id => snapshot.units[id]?.side === side)
          if (sideIds.length === 0) continue
          const sideTitle = el('h5', 'simInspectorSideTitle')
          sideTitle.textContent = sideLabel
          section.append(sideTitle)
          for (const id of sideIds) {
            section.append(createSnapshotUnitEl(snapshot.units[id], sim, { ...options }))
            rendered++
          }
        }
      } else {
        for (const id of unitIds) {
          const unit = snapshot.units[id]
          if (!unit) continue
          section.append(createSnapshotUnitEl(unit, sim, { ...options }))
          rendered++
        }
      }
      if (rendered > 0) content.append(section)
    }

    function orderedSnapshotUnitIds(snapshot: StateSnapshot | undefined, sim: Simulator): string[] {
      if (!snapshot) return []
      const ids: string[] = []
      for (const unit of sim.roster) if (snapshot.units[unit.id] && !ids.includes(unit.id)) ids.push(unit.id)
      for (const id of Object.keys(snapshot.units)) if (!ids.includes(id)) ids.push(id)
      return ids
    }

    function renderActionTab(action: CombatActionRecord, sim: Simulator, content: HTMLElement): void {
      const afterSnapshot = action.afterSnapshot ?? action.beforeSnapshot
      const beforeIds = orderedSnapshotUnitIds(action.beforeSnapshot, sim)
      const afterIds = orderedSnapshotUnitIds(afterSnapshot, sim)
      appendSnapshotSection(
        content,
        'Характеристики до действия',
        action.beforeSnapshot,
        beforeIds,
        sim,
        { stats: true, statuses: false, effects: false, groupSide: true }
      )
      appendSnapshotSection(
        content,
        'Характеристики после действия',
        afterSnapshot,
        afterIds,
        sim,
        { stats: true, statuses: false, effects: false, groupSide: true }
      )
    }

    function renderEffectsTabGrouped(action: CombatActionRecord, sim: Simulator, content: HTMLElement): void {
      const snapshot = action.afterSnapshot ?? action.beforeSnapshot
      if (!snapshot) return
      let side: 'ally' | 'enemy' = 'ally'
      let selectedId: string | undefined

      const subtabs = el('div', 'simInspectorSubtabs')
      const allyBtn = el('button', 'simInspectorSubtab active')
      allyBtn.type = 'button'
      allyBtn.textContent = 'Союзники'
      const enemyBtn = el('button', 'simInspectorSubtab')
      enemyBtn.type = 'button'
      enemyBtn.textContent = 'Враги'
      subtabs.append(allyBtn, enemyBtn)

      const picker = el('div', 'simInspectorUnitPicker')
      const detail = el('div', 'simInspectorUnitDetail')
      content.append(subtabs, picker, detail)

      const repaint = (): void => {
        allyBtn.classList.toggle('active', side === 'ally')
        enemyBtn.classList.toggle('active', side === 'enemy')
        picker.innerHTML = ''
        const ids = orderedSnapshotUnitIds(snapshot, sim).filter(id => snapshot.units[id]?.side === side)
        for (const id of ids) {
          const unit = snapshot.units[id]
          const tile = el('button', 'simInspectorUnitTile')
          tile.type = 'button'
          tile.classList.toggle('active', selectedId === id)
          const iconUrl = unit.side === 'enemy' ? enemyIconUrl(unit.name) : unitIconUrl(unit, sim)
          tile.append(iconNode(iconUrl, unit.name, {
            cls: 'simInspectorUnitTileIcon', size: 28, fit: 'cover',
            fallbackText: safeInitial(unit.name), tint: unit.side === 'enemy' ? '#f5d76e' : '#7fb3ff', title: unit.name,
          }))
          const meta = el('span', 'simInspectorUnitTileMeta')
          const nameEl = el('span', 'simInspectorUnitTileName')
          nameEl.textContent = unit.name
          const count = unit.buffs.length + unit.debuffs.length + unit.dots.length + unit.controls.length
          const subEl = el('span', 'simInspectorUnitTileSub')
          const hpPct = unit.maxHp > 0 ? Math.round(unit.hp / unit.maxHp * 100) : 0
          subEl.textContent = unit.dead ? 'Мёртв' : `${hpPct}% HP · ${count} эфф.`
          meta.append(nameEl, subEl)
          tile.append(meta)
          tile.onclick = () => {
            selectedId = selectedId === id ? undefined : id
            repaint()
          }
          picker.append(tile)
        }
        detail.innerHTML = ''
        if (!selectedId) {
          const hint = el('div', 'simInspectorEmptyHint')
          hint.textContent = side === 'ally' ? 'Выберите союзника, чтобы увидеть его эффекты' : 'Выберите врага, чтобы увидеть его эффекты'
          detail.append(hint)
          return
        }
        renderEffectsTab(action, sim, detail, selectedId)
      }

      allyBtn.onclick = () => { side = 'ally'; selectedId = undefined; repaint() }
      enemyBtn.onclick = () => { side = 'enemy'; selectedId = undefined; repaint() }
      repaint()
    }

    function renderEffectsTab(action: CombatActionRecord, sim: Simulator, content: HTMLElement, scopeId?: string): void {
      const grid = el('div', 'simLogInspectorGrid')
      const effectNameFor = (effect: any): string => effect.name || ''
      const selectedId = scopeId
      const inScope = (effect: any): boolean => !selectedId || effect.targetId === selectedId || (!effect.targetId && effect.sourceId === selectedId)

      const snapshotIds = (snapshot: StateSnapshot | undefined): string[] => {
        if (!snapshot) return []
        const ids = selectedId ? [selectedId] : relevantSnapshotUnitIds(action, snapshot, sim)
        return ids.filter(id => !!snapshot.units[id])
      }
      const beforeIds = snapshotIds(action.beforeSnapshot)
      const afterIds = snapshotIds(action.afterSnapshot ?? action.beforeSnapshot)
      appendSnapshotSection(content, 'Состояние до действия', action.beforeSnapshot, beforeIds, sim, { stats: false, statuses: true, effects: true, debuffs: true })
      appendSnapshotSection(content, 'Состояние после действия', action.afterSnapshot ?? action.beforeSnapshot, afterIds, sim, { stats: false, statuses: true, effects: true, debuffs: true })

      const mergeStacked = (effects: any[], kind: EffectKind): any[] => {
        const merged = new Map<string, any>()
        for (const effect of effects) {
          const key = `${kind}|${effect.targetId ?? ''}|${effect.id ?? ''}|${effect.sourceId ?? ''}`
          merged.set(key, { ...effect })
        }
        return [...merged.values()]
      }

      const addEffectSection = (label: string, effects: any[], kind: EffectKind, stacked = false) => {
        const rows = stacked ? mergeStacked(effects, kind) : effects
        if (rows.length === 0) return
        const section = el('div', 'simInspectorEffectSection')
        const title = el('h4', `simInspectorEffectTitle ${kind}`)
        title.textContent = label
        section.append(title)

        const list = el('div', 'simInspectorEffectList')
        for (const effect of rows) {
          const name = effectNameFor(effect)
          const iconUrl = effectIconFor({ ...effect, name, kind })
          const tint = kind === 'debuff' ? '#ff9d9d' : '#7fb3ff'

          const el_effect = el('div', `simInspectorEffect ${kind === 'neutral' ? '' : kind}`.trim())
          const iconEl = el('div', 'simInspectorEffectIcon')
          iconEl.append(iconNode(iconUrl, name, { cls: 'simInspectorEffectIconImg', size: 24, fit: 'contain', fallbackText: safeInitial(name), tint, title: name }))
          const infoEl = el('div', 'simInspectorEffectInfo')
          const nameEl = el('div', 'simInspectorEffectName')
          nameEl.textContent = name
          const source = effectSourceFor(effect, sim)
          const sourceEl = el('div', 'simInspectorEffectSource')
          sourceEl.append(iconNode(source.url, source.name, { cls: 'simInspectorEffectSourceIcon', size: 18, fit: 'contain', fallbackText: safeInitial(source.name), tint, title: `Источник: ${source.name}` }))
          const sourceNameEl = el('span')
          sourceNameEl.textContent = `Источник: ${source.name}`
          sourceEl.append(sourceNameEl)

          const target = effectTargetFor(effect, sim)
          const targetEl = el('div', 'simInspectorEffectTarget')
          targetEl.append(iconNode(target.url, target.name, { cls: 'simInspectorEffectTargetIcon', size: 18, fit: 'contain', fallbackText: safeInitial(target.name), tint, title: `Получатель: ${target.name}` }))
          const targetNameEl = el('span')
          targetNameEl.textContent = `Получатель: ${target.name}`
          targetEl.append(targetNameEl)

          const ability = effectAbilityFor(effect)
          const abilityEl = ability ? el('div', 'simInspectorEffectAbility') : undefined
          if (abilityEl && ability) abilityEl.textContent = `Способность: ${ability}`
          const description = effectDescriptionFor(effect, kind)
          const descriptionEl = description ? el('div', 'simInspectorEffectDescription') : undefined
          if (descriptionEl && description) descriptionEl.textContent = description
          infoEl.append(nameEl, sourceEl, targetEl)
          if (abilityEl) infoEl.append(abilityEl)
          if (descriptionEl) infoEl.append(descriptionEl)
          if (kind === 'debuff' || kind === 'dot') {
            const dispelEl = el('div', 'simInspectorEffectDispel')
            dispelEl.textContent = 'Очищение: снимается как дебафф'
            infoEl.append(dispelEl)
          }
          const metaEl = el('div', 'simInspectorEffectMeta')
          const meta: Array<[string, string]> = []
          if ('stacks' in effect && !isElationDebtEffect(effect)) meta.push(['Стаки', effect.maxStacks ? `${effect.stacks}/${effect.maxStacks}` : String(effect.stacks)])
          if ('turns' in effect) meta.push(['Ходы', effect.turns === Infinity ? '∞' : String(effect.turns)])
          if ('amount' in effect) meta.push(['Значение', (kind === 'shield' ? floorDisplay(effect.amount) : effect.amount).toLocaleString()])
          if ('damage' in effect) meta.push(['Урон', (kind === 'shield' ? floorDisplay(effect.damage) : effect.damage).toLocaleString()])
          if ('breakDamage' in effect) meta.push(['Урон слома', effect.breakDamage.toLocaleString()])
          for (const [key, value] of meta) {
            const span = el('span')
            span.textContent = `${key}: ${value}`
            metaEl.append(span)
          }
          infoEl.append(metaEl)
          const mods: Array<{ stat: string; value: number; whenAbility?: string[] }> = effect.mods ?? []
          const alwaysMods = mods.filter(m => !m.whenAbility?.length)
          const conditionalMods = mods.filter(m => m.whenAbility?.length)
          if (alwaysMods.length > 0) {
            const modsEl = el('div', 'simInspectorEffectMods')
            for (const m of alwaysMods) {
              const modEl = el('span', 'simMod')
              modEl.textContent = formatEffectModTotal(m, effect.stacks ?? 1)
              modsEl.append(modEl)
            }
            infoEl.append(modsEl)
          }
          if (conditionalMods.length > 0) {
            const modsEl = el('div', 'simInspectorEffectMods conditional')
            const condLabel = el('span')
            condLabel.textContent = 'Условно'
            modsEl.append(condLabel)
            for (const m of conditionalMods) {
              const modEl = el('span', 'simMod')
              modEl.textContent = formatEffectModTotal(m, effect.stacks ?? 1)
              modsEl.append(modEl)
            }
            infoEl.append(modsEl)
            const when = [...new Set(conditionalMods.flatMap(m => m.whenAbility ?? []))]
            const conditionEl = el('div', 'simInspectorEffectCondition')
            conditionEl.textContent = `Условие: во время ${when.map(s => ABILITY_LABELS[s] ?? s).join(' / ')}`
            infoEl.append(conditionEl)
          }
          if (effect.shield) {
            const shieldEl = el('div', 'simInspectorEffectShield')
            shieldEl.textContent = `Щит: ${floorDisplay(effect.shield).toLocaleString()}`
            infoEl.append(shieldEl)
          }
          el_effect.append(iconEl, infoEl)
          list.append(el_effect)
        }
        section.append(list)
        grid.append(section)
      }

      const changesTitle = el('h4', 'simInspectorSnapshotTitle')
      changesTitle.textContent = 'Изменения за действие'
      content.append(changesTitle)
      const buffRows = action.effects.buffs.filter(e => e.shield === undefined)
      const debuffRows = [...action.effects.debuffs, ...action.effects.dots, ...(action.effects.controls ?? [])]
      const shieldRows = action.effects.shields
      addEffectSection('Баффы', buffRows.filter(e => !isNeutralEffect(e) && inScope(e)), 'buff', true)
      addEffectSection('Дебаффы', debuffRows.filter(e => !isNeutralEffect(e) && inScope(e)), 'debuff', true)
      addEffectSection('Щиты', shieldRows.filter(inScope), 'shield')
      addEffectSection('Тики DoT', (action.effects.ticks ?? []).filter(inScope), 'dot')
      const breakDamageRows = (action.effects.breakDamage ?? []).map(e => ({ ...e, id: e.kind, name: e.label }))
      addEffectSection('Урон слома', breakDamageRows.filter(inScope), 'neutral')
      addEffectSection('Урон по щитам', action.effects.shieldDamage.filter(inScope), 'shield')
      addEffectSection('Лечение', action.effects.heals.filter(inScope), 'buff')
      addEffectSection('Снятие эффектов', action.effects.removals.filter(inScope), 'removal')

      const summons = action.effects.other.filter(e => (e.type === 'SUMMON_CREATED' || e.type === 'SUMMON_DESPAWNED') && inScope(e))
      if (summons.length > 0) {
        const section = el('div', 'simInspectorEffectSection')
        const title = el('h4', 'simInspectorEffectTitle neutral')
        title.textContent = 'Призывы'
        section.append(title)
        const list = el('div', 'simInspectorEffectList')
        for (const summon of summons) {
          let name = summon.targetName
          try {
            const payload = JSON.parse(summon.description) as Record<string, unknown>
            name = String(payload.name ?? payload.summonName ?? payload.unitName ?? name)
          } catch {}
          const item = el('div', 'simInspectorEffect buff')
          const text = el('span')
          text.textContent = `${summon.type === 'SUMMON_CREATED' ? 'Призыв' : 'Исчезновение'}: ${name}`
          item.append(iconNode(effectIconUrl(name), name, { cls: 'simInspectorEffectIconImg', size: 24, fit: 'contain', fallbackText: safeInitial(name), tint: '#7fb3ff', title: name }), text)
          list.append(item)
        }
        section.append(list)
        grid.append(section)
      }

      const otherRows = action.effects.other.filter(e => !summons.includes(e) && inScope(e))
      if (otherRows.length > 0) {
        const section = el('div', 'simInspectorEffectSection')
        const title = el('h4', 'simInspectorEffectTitle neutral')
        title.textContent = 'Прочие события'
        section.append(title)
        const list = el('div', 'simInspectorEffectList')
        for (const row of otherRows) {
          const item = el('div', 'simInspectorEffect')
          const text = el('span')
          text.textContent = `${OTHER_EVENT_LABELS[row.type] ?? row.type}: ${formatOtherDescription(row.description)}`
          item.append(text)
          list.append(item)
        }
        section.append(list)
        grid.append(section)
      }

      const changes: Array<[string, typeof action.effects.energyChanges]> = [
        ['Изменение энергии', action.effects.energyChanges.filter(inScope)],
        ['Изменение SP', action.effects.spChanges.filter(inScope)],
      ]
      for (const [label, rows] of changes) {
        if (rows.length === 0) continue
        const section = el('div', 'simInspectorEffectSection')
        const title = el('h4', 'simInspectorEffectTitle neutral')
        title.textContent = label
        section.append(title)
        const list = el('div', 'simInspectorEffectList')
        for (const row of rows) {
          const targetUnit = row.targetId ? sim.roster.find(u => u.id === row.targetId) : undefined
          const item = el('div', 'simInspectorEffect')
          const target = el('span')
          target.textContent = targetUnit?.name || row.targetId
          const delta = el('span', row.delta >= 0 ? 'positive' : 'negative')
          delta.textContent = formatSignedWhole(row.delta)
          const reason = el('span', 'reason')
          reason.textContent = reasonLabel(row.reason)
          item.append(target, delta, reason)
          list.append(item)
        }
        section.append(list)
        grid.append(section)
      }

      if (action.beforeSnapshot && action.afterSnapshot) {
        const stackRows: Array<{ targetId: string; targetName: string; name: string; before: number; after: number }> = []
        for (const [id, afterUnit] of Object.entries(action.afterSnapshot.units)) {
          const beforeUnit = action.beforeSnapshot.units[id]
          if (!beforeUnit) continue
          const pairs: Array<[any[], any[]]> = [
            [beforeUnit.buffs, afterUnit.buffs],
            [beforeUnit.debuffs, afterUnit.debuffs],
            [beforeUnit.dots, afterUnit.dots],
          ]
          for (const [beforeList, afterList] of pairs) {
            for (const after of afterList) {
              if (isElationDebtEffect(after)) continue
              const before = beforeList.find(item => item.id === after.id && item.sourceId === after.sourceId)
              const beforeStacks = Number(before?.stacks ?? 1)
              const afterStacks = Number(after.stacks ?? 1)
              if (beforeStacks === afterStacks) continue
              stackRows.push({ targetId: id, targetName: afterUnit.name, name: after.name, before: beforeStacks, after: afterStacks })
            }
          }
        }
        const visibleStackRows = stackRows.filter(row => inScope({ targetId: row.targetId, sourceId: row.targetId }))
        if (visibleStackRows.length > 0) {
          const section = el('div', 'simInspectorEffectSection')
          const title = el('h4', 'simInspectorEffectTitle neutral')
          title.textContent = 'Изменение стаков'
          section.append(title)
          const list = el('div', 'simInspectorEffectList')
          for (const row of visibleStackRows) {
            const item = el('div', 'simInspectorEffect simInspectorStackChange')
            const text = el('span')
            text.textContent = `${row.targetName}: ${row.name} ${row.before}→${row.after}`
            item.append(text)
            list.append(item)
          }
          section.append(list)
          grid.append(section)
        }
      }

      addEffectSection('Пробития', action.effects.breaks.filter(inScope), 'debuff')

      content.append(grid)
    }
    renderEffectsTabImpl = renderEffectsTab

    // Initial render
    applyFilters()

    // Copying the rendered log should produce the structured text version below, not the
    // concatenated DOM fragments the browser would otherwise put on the clipboard.
    if (combatLogCopyHandler) document.removeEventListener('copy', combatLogCopyHandler)
    combatLogCopyHandler = (event: ClipboardEvent) => {
      const selection = globalThis.getSelection?.()
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return
      const range = selection.getRangeAt(0)
      if (!container.contains(range.commonAncestorContainer)) return
      const cards = [...timeline.querySelectorAll<HTMLElement>('.simCombatActionCard')]
      // Copy exactly the highlighted text unless whole action cards are selected — a single
      // line copied out of a card must not drag the rest of the action along.
      const fullCards = cards.filter(card => selection.containsNode(card, true))
      if (!fullCards.length) {
        const text = selection.toString().trim()
        if (!text) return
        event.clipboardData?.setData('text/plain', text)
        event.preventDefault()
        return
      }
      const selectedIds = new Set(fullCards.map(card => card.dataset.actionId))
      const selected = combatActions.filter(action => selectedIds.has(action.combatActionId))
      if (!selected.length) return
      event.clipboardData?.setData('text/plain', formatCombatLogText(selected, sim))
      event.preventDefault()
    }
    document.addEventListener('copy', combatLogCopyHandler)
  }

  _renderBuilder()
  toggleBuilder()

  // Initial render
  refresh()

  const handle = { root, refresh }
  mounted.set(host, handle)
  return handle
} // Explicit return to satisfy TypeScript

function section(title: string): HTMLElement {
  const sec = el('section', 'simSection')
  const h = el('h2')
  h.textContent = title
  sec.append(h)
  return sec
}
