/**
 * §Simulation — Battle simulation panel.
 *
 * Reads the active party from PartyStore, builds BattleSetup, runs the engine,
 * and renders results using existing engine APIs (runBattle, BattleLogger).
 */
import { PartyStore } from './partyStore'
import { KITS, KIT_PATH } from '../core/kits'
import { runBattle, ENEMY_PRESETS } from '../core/battle'
import { resolveEncounter, type EncounterSpec, validateEncounter } from '../core/encounter'
import { toTeamSpec } from './team'
import { techniquesForRows } from './store'
import { charIconUrl, iconNode, enemyIconUrl, charPortraitUrl, gearBadge, gearIconUrl, effectIconUrl, abilityIconUrl, statIconUrlForKey, summonIconUrl, elemIconUrl, metaBadge } from './icons'
import { el, STAT_LABELS } from './dom'

import { withBusy, showStatus } from './shell'
import { openEnemyPicker } from './enemyPicker'
import { aggregateCombatActions, collectSnapshots, type CombatActionRecord, type CombatActionCategory, type CombatActionTag, type CombatHitRecord } from './combatActionView'
import type { DebugLevel, EventType, StateSnapshot } from '../core/battlelog'
import type { Party } from '../core/party'
import type { Simulator } from '../core/simulator'
import { type EndgameMode, endgameVersions, endgameSetup, endgameSections, endgameStage } from '../core/endgame'
import { getEnemyStatRow, type EnemyVariant, type EnemyDefinition } from '../core/enemy'

const SIM_ENCOUNTER: EncounterSpec = {
  id: 'enemy-icons',
  mode: 'Иконки врагов',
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
  return [
    ...(trueSummon ? [] : ['HP']),
    ...(enemy || trueSummon || memoSprite ? [] : ['EN']),
    ...(enemy ? [] : ['ОД']),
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
  PHASE_START: 'Фаза',
  PHASE_END: 'Конец фазы',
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
  return action.effects.other.filter(e => e.type !== 'SUMMON_CREATED' && e.type !== 'SUMMON_DESPAWNED')
}

export function renderEventLog(action: CombatActionRecord): HTMLElement | undefined {
  const rows = loggableOtherEvents(action)
  if (rows.length === 0) return undefined
  const details = el('details', 'simActionEvents')
  const summary = el('summary')
  summary.textContent = `События: ${rows.length}`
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

function formatStateValue(value: unknown): string {
  if (value === null || value === undefined || value === '' || value === false || value === 0) return ''
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2)
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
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
const COUNTDOWN_STATE_KEY = /countdown|timer|cd(?:id|seq)/i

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

export function damageElementParts(action: CombatActionRecord, fallbackElement?: string): Array<{ element: string; amount: number; color: string; sourceName?: string }> {
  const sources = new Set(action.attacks.map(a => a.sourceName).filter((n): n is string => !!n))
  const multiSource = sources.size > 1
  const byKey = new Map<string, { element: string; amount: number; color: string; sourceName?: string }>()
  for (const attack of action.attacks) {
    for (const hit of attack.hits) {
      const amount = Math.max(0, Number(hit.damage) || 0)
      if (amount <= 0) continue
      const element = hit.attackType === 'true' ? 'True DMG' : (hit.element || fallbackElement || '')
      const sourceName = multiSource ? attack.sourceName : undefined
      const key = `${sourceName ?? ''}|${element}`
      const existing = byKey.get(key)
      if (existing) { existing.amount += amount; continue }
      byKey.set(key, {
        element,
        amount,
        color: element === 'True DMG' ? TRUE_DAMAGE_COLOR : (DAMAGE_ELEMENT_COLORS[element] ?? '#f2c94c'),
        ...(sourceName ? { sourceName } : {}),
      })
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.amount - a.amount || (a.sourceName ?? '').localeCompare(b.sourceName ?? '') || a.element.localeCompare(b.element))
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
  attack: 'Атака', bonusAttack: 'Бонус-атака', extraTurn: 'Доп.Ход', ultimate: 'Ультимейт',
  enemyAttack: 'Атака врага', technique: 'Техника', summon: 'Призыв', timer: 'Таймер',
  effect: 'Эффект', counter: 'Контратака', dot: 'DoT', breakRestore: 'Восстановление из пробития', death: 'Смерть', state: 'Состояние',
}

/** Plain-text version of the visible action cards for clipboard copy (no visual changes). */
export function formatCombatLogText(actions: CombatActionRecord[], sim: Simulator): string {
  const blocks: string[] = []
  for (const action of actions) {
    const lines: string[] = []
    lines.push(`№${action.order} | AV ${action.av.toFixed(1)} | ACT ${action.turn} | ${action.abilityName}`)
    const sourceName = action.sourceIds?.length
      ? action.sourceIds.map(id => sim.roster.find(u => u.id === id)?.name).filter(Boolean).join(' + ')
      : action.sourceName
    lines.push(sourceName || action.sourceName)

    const snap = (action.beforeSnapshot ?? action.afterSnapshot)?.units[action.sourceId ?? '']
    if (snap) {
      const vitals: string[] = [`HP ${Math.round(snap.hp)}/${Math.round(snap.maxHp)}`]
      if (snap.maxEnergy > 0) vitals.push(`EN ${Math.round(snap.energy)}/${Math.round(snap.maxEnergy)}`)
      if (snap.maxToughness > 0) vitals.push(`Tgh ${Math.round(snap.toughness)}/${Math.round(snap.maxToughness)}`)
      const teamSnap = action.afterSnapshot ?? action.beforeSnapshot
      if (teamSnap) vitals.push(`ОД ${teamSnap.sp}/${teamSnap.maxSp}`)
      lines.push(vitals.join(' | '))
    }

    if (action.targetNames.length) lines.push(`Цели: ${action.targetNames.join(', ')}`)
    const sourceElem = action.sourceId ? sim.roster.find(u => u.id === action.sourceId)?.elem : undefined
    const parts = damageElementParts(action, sourceElem)
    lines.push(`Урон: ${parts.length
      ? parts.map(p => `${Math.round(p.amount).toLocaleString()} ${p.element}${p.sourceName ? ` (${p.sourceName})` : ''}`).join(' / ')
      : (action.totalDamage > 0 ? Math.round(action.totalDamage).toLocaleString() : '—')}`)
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
  if (effect?.name === 'Gear' || effect?.name === 'Traces') return true
  const provenance = String(effect?.provenance?.sourceKind ?? '')
  return provenance === 'trace'
}

const ABSOLUTE_MOD_STATS = new Set<string>()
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
  if (effect.kind === 'shield') return effectIconUrl('Shield')
  if (effect.kind === 'debuff' || effect.kind === 'dot' || effect.kind === 'removal') return effectIconUrl('DoT')
  return effectIconUrl('Buff')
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

interface SimPanelHandle {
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
  const paramsSection = section('Параметры боя')
  const paramsContainer = el('div', 'simParams')
  paramsSection.append(paramsContainer)
  leftCol.append(paramsSection)

  // Mode toggle: preset vs custom vs endgame
  const modeRow = el('div', 'encounterModeRow')
  const presetRadio = el('input') as HTMLInputElement
  presetRadio.type = 'radio'
  presetRadio.name = 'encounterMode'
  presetRadio.value = 'preset'
  presetRadio.checked = true
  const presetLabel = el('label')
  presetLabel.textContent = 'Готовый энкаунтер'
  presetLabel.prepend(presetRadio)

  const customRadio = el('input') as HTMLInputElement
  customRadio.type = 'radio'
  customRadio.name = 'encounterMode'
  customRadio.value = 'custom'
  const customLabel = el('label')
  customLabel.textContent = 'Свой энкаунтер'
  customLabel.prepend(customRadio)

  const endgameRadio = el('input') as HTMLInputElement
  endgameRadio.type = 'radio'
  endgameRadio.name = 'encounterMode'
  endgameRadio.value = 'endgame'
  const endgameLabel = el('label')
  endgameLabel.textContent = 'Эндгейм (MoC/PF/AS/AA)'
  endgameLabel.prepend(endgameRadio)

  modeRow.append(presetLabel, customLabel, endgameLabel)
  paramsContainer.append(modeRow)

  const encounterLabel = el('div', 'encounterSelectLabel')
  encounterLabel.textContent = SIM_ENCOUNTER.mode ?? ''
  const encounterPreview = el('div', 'encounterIconPreview')
  for (const group of SIM_ENCOUNTER.waves.flat()) {
    for (let i = 0; i < Math.min(group.count, 6); i++) {
      encounterPreview.append(iconNode(enemyIconUrl(group.name), group.name, {
        cls: 'encounterEnemyIcon', size: 32, fit: 'contain',
        fallbackText: safeInitial(group.name), tint: '#f5d76e', title: group.name,
      }))
    }
  }
  encounterLabel.append(encounterPreview)
  paramsContainer.append(encounterLabel)

  // Endgame stage select (endgame mode)
  const endgameContainer = el('div', 'endgameStageContainer')
  endgameContainer.style.display = 'none'
  const endgameModeLabel = el('label', 'encounterSelectLabel')
  endgameModeLabel.textContent = 'Режим'
  const endgameModeSel = el('select') as HTMLSelectElement
  for (const mode of ['MoC', 'PF', 'AS', 'AA']) {
    const opt = el('option')
    opt.value = mode
    opt.textContent = mode
    endgameModeSel.append(opt)
  }
  endgameModeLabel.append(endgameModeSel)
  endgameContainer.append(endgameModeLabel)

  const endgameStageLabel = el('label', 'encounterSelectLabel')
  endgameStageLabel.textContent = 'Стадия'
  const endgameStageSel = el('select') as HTMLSelectElement
  endgameStageLabel.append(endgameStageSel)
  endgameContainer.append(endgameStageLabel)

  // Battle selector for PF/AS (multiple battles per stage)
  const endgameBattleLabel = el('label', 'encounterSelectLabel')
  endgameBattleLabel.textContent = 'Бой'
  const endgameBattleSel = el('select') as HTMLSelectElement
  endgameBattleLabel.append(endgameBattleSel)
  endgameContainer.append(endgameBattleLabel)
  paramsContainer.append(endgameContainer)

  // --- Custom Encounter Builder ---
  const builderSection = section('Конструктор энкаунтера')
  builderSection.style.display = 'none'
  const builderContainer = el('div', 'encounterBuilder')
  builderSection.append(builderContainer)
  paramsContainer.append(builderSection)

  // State for custom encounter
  let customEncounter: EncounterSpec = {
    id: 'custom',
    mode: 'Custom',
    waves: [[{ name: '', count: 1, hp: 25000, spd: 132, level: 80, toughness: 30, weaknesses: ['Fire', 'Lightning'] }]],
    cycles: 6,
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
            onSelect: (variant: EnemyVariant, definition: EnemyDefinition) => {
              const level = group.level ?? 80
              const statRow = getEnemyStatRow(variant, level)
              // Extract simple effectRes from effectResistanceProfile (average or first value)
              const simpleEffectRes = variant.effectResistanceProfile?.values?.[0] ?? 0
              group.name = variant.title
              group.hp = statRow?.hp ?? 25000
              group.spd = statRow?.spd ?? 132
              group.level = level
              group.toughness = variant.toughnessModel?.primary ?? 30
              group.weaknesses = variant.weaknesses ?? ['Fire', 'Lightning']
              group.res = variant.resistanceProfile
              group.effectRes = simpleEffectRes
              group.atk = statRow?.atk
              group.def = statRow?.def
              group.rank = variant.rank
              pickBtn.textContent = group.name
              _renderBuilder()
            },
          })
        }
        groupDiv.append(pickBtn)

        // Count
        const countInp = el('input') as HTMLInputElement
        countInp.type = 'number'
        countInp.min = '1'
        countInp.max = '10'
        countInp.value = String(group.count)
        countInp.style.width = '60px'
        countInp.onchange = () => { group.count = Math.max(1, parseInt(countInp.value) || 1) }
        const countLabel = el('label')
        countLabel.textContent = ' Кол-во'
        countLabel.prepend(countInp)
        groupDiv.append(countLabel)

        // HP
        const hpInp = el('input') as HTMLInputElement
        hpInp.type = 'number'
        hpInp.min = '1'
        hpInp.value = String(group.hp)
        hpInp.style.width = '80px'
        hpInp.onchange = () => { group.hp = Math.max(1, parseInt(hpInp.value) || 1) }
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
        lvlInp.onchange = () => { group.level = Math.max(1, Math.min(95, parseInt(lvlInp.value) || 1)) }
        const lvlLabel = el('label')
        lvlLabel.textContent = ' Ур'
        lvlLabel.prepend(lvlInp)
        groupDiv.append(lvlLabel)

        // Toughness
        const touInp = el('input') as HTMLInputElement
        touInp.type = 'number'
        touInp.min = '0'
        touInp.value = String(group.toughness)
        touInp.style.width = '60px'
        touInp.onchange = () => { group.toughness = Math.max(0, parseInt(touInp.value) || 0) }
        const touLabel = el('label')
        touLabel.textContent = ' Жест'
        touLabel.prepend(touInp)
        groupDiv.append(touLabel)

        // DEF
        const defInp = el('input') as HTMLInputElement
        defInp.type = 'number'
        defInp.min = '0'
        defInp.value = String(group.def ?? '')
        defInp.placeholder = 'DEF'
        defInp.style.width = '70px'
        defInp.onchange = () => { group.def = parseInt(defInp.value) || undefined }
        const defLabel = el('label')
        defLabel.textContent = ' DEF'
        defLabel.prepend(defInp)
        groupDiv.append(defLabel)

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
  }

  // Toggle handler
  function toggleBuilder() {
    const isCustom = customRadio.checked
    const isEndgame = endgameRadio.checked
    encounterLabel.style.display = (isCustom || isEndgame) ? 'none' : ''
    endgameContainer.style.display = isEndgame ? '' : 'none'
    builderSection.style.display = isCustom ? '' : 'none'
  }
  presetRadio.onchange = customRadio.onchange = endgameRadio.onchange = toggleBuilder

  // Version selector (declared early for closure)
  const endgameVersionLabel = el('label', 'encounterSelectLabel')
  endgameVersionLabel.textContent = 'Версия'
  const endgameVersionSel = el('select') as HTMLSelectElement
  endgameVersionLabel.append(endgameVersionSel)
  endgameContainer.insertBefore(endgameVersionLabel, endgameStageLabel)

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
      opt.textContent = section.title
      endgameStageSel.append(opt)
    }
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
    // Show/hide battle selector based on number of battles
    endgameBattleSel.style.display = stage.battles.length > 1 ? '' : 'none'
    const battleLabel = endgameBattleSel.closest('label')
    if (battleLabel) battleLabel.style.display = stage.battles.length > 1 ? '' : 'none'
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
    updateEndgameStages()
  }
  endgameModeSel.onchange = updateEndgameVersions
  endgameVersionSel.onchange = updateEndgameStages
  // Initial populate
  updateEndgameVersions()

  // Cycles (preset mode)
  const cyclesLabel = el('label')
  cyclesLabel.textContent = 'Циклы'
  const cyclesInp = el('input') as HTMLInputElement
  cyclesInp.type = 'number'
  cyclesInp.min = '1'
  cyclesInp.max = '20'
  cyclesInp.value = String(SIM_ENCOUNTER.cycles ?? 8)
  cyclesLabel.append(cyclesInp)
  paramsContainer.append(cyclesLabel)

  // Seed
  const seedLabel = el('label')
  seedLabel.textContent = 'Seed'
  const seedInp = el('input') as HTMLInputElement
  seedInp.type = 'number'
  seedInp.min = '0'
  seedInp.max = '2147483647'
  seedInp.value = '42'
  seedLabel.append(seedInp)
  paramsContainer.append(seedLabel)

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
      const battleSetup = endgameSetup(mode, version, stageId, team, { battle: battleIndex, seed: parseInt(seedInp.value) || 0 })
      if (!battleSetup || !battleSetup.encounter) {
        showStatus('Не удалось собрать эндгейм-энкаунтер. Проверьте версию, стадию и состав отряда.', 'error')
        return
      }
      // Use the actual EncounterSpec object for endgame
      encounterSpec = resolveEncounter(battleSetup.encounter as EncounterSpec)
      encounterId = `${mode}_${version}_${stageId}_battle${battleIndex}`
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
    if (!customRadio.checked && !isEndgame) {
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
    const dmgPerAv = sim.avElapsed > 0 ? totalDamage / sim.avElapsed : 0
    const statsData = [
      ['Общий урон', Math.round(totalDamage).toLocaleString()],
      ['DMG / AV', Math.round(dmgPerAv).toLocaleString()],
      ['Длительность (AV)', sim.avElapsed.toFixed(1)],
      ['Циклы', sim.cycle.toString()],
      ['Действий', combatActions.length.toString()],
      ['Ходов', sim.logger.turn.toString()],
      ['Пробитий', sim.logger.events.filter(e => e.type === 'WEAKNESS_BREAK').length.toString()],
      ['Смертей', sim.logger.events.filter(e => e.type === 'DEATH').length.toString()],
      ['Остаток SP', sim.sp().toString()],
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
      setTimeout(() => { copyBtn.textContent = 'Копировать trace' }, 1200)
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
    function applyFilters(): void {
      timelineObserver?.disconnect()
      timelineObserver = undefined
      timeline.innerHTML = ''
      if (combatActions.length === 0) return

      const PAGE = 80
      let rendered = 0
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
      const labelledHit = (hit.attackType === 'dot' || hit.attackType === 'break' || hit.attackType === 'superbreak') && hit.label
      target.textContent = labelledHit ? `${hit.label} · ${targetName}` : targetName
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

    function vitalBar(label: string, value: number, max: number, color: string, shieldText?: string, deltaText?: string, deltaClass?: string, suffix?: HTMLElement, segments?: number): HTMLElement {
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
      if (labels.has('HP')) vitals.append(vitalBar('HP', snap.hp, snap.maxHp, '#4ade80', shield > 0 ? floorDisplay(shield).toLocaleString() : undefined))
      if (labels.has('EN')) vitals.append(vitalBar('EN', snap.energy, snap.maxEnergy, '#60a5fa', undefined, formatEnergyDelta(energyDelta), 'simActionEnergyDelta'))
      if (labels.has('ОД')) vitals.append(vitalBar('ОД', teamSnapshot?.sp ?? 0, teamSnapshot?.maxSp ?? 5, '#f2c94c', undefined, `${formatSpDelta(action.spDelta)} ОД`, 'simActionSpDelta', undefined, teamSnapshot?.maxSp ?? 5))
      if (snap.side === 'enemy' && snap.maxToughness > 0) {
        const tough = vitalBar('Tgh', snap.toughness, snap.maxToughness, '#c9a7ff', undefined, undefined, undefined, weaknessIcons(snap))
        tough.classList.add('simToughnessBar')
        vitals.append(tough)
      }
      return vitals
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
      const attributedIds = action.sourceIds?.length ? action.sourceIds : (action.sourceId ? [action.sourceId] : [])
      const attributed = attributedIds.map((id, i) => {
        const unit = sim.roster.find(u => u.id === id)
        const name = action.sourceNames?.[i] ?? unit?.name ?? id
        return { unit, name }
      })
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
      // Joint attacks have more than one damage source; show both names, not only the action owner.
      sourceName.textContent = attributed.length ? attributed.map(entry => entry.name).join(' + ') : action.sourceName
      sourceInfo.append(sourceName)
      const vitals = createActionVitals(action, sourceUnit)
      if (vitals) sourceInfo.append(vitals)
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
          dmgEl.textContent = part.damage.toLocaleString()
          dmgEl.title = `${part.hits} попад.`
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
      const damageParts = damageElementParts(action, sourceUnit?.elem)
      const damageGroup = el('span', 'simActionDamageGroup')
      const dmgSpan = el('span', 'simActionDamage')
      if (display.elation) dmgSpan.classList.add('elation')
      dmgSpan.style.color = display.color
      dmgSpan.title = damageParts.map(p => `${p.element || 'Урон'}: ${p.amount.toLocaleString()}${p.sourceName ? ` (${p.sourceName})` : ''}`).join(' / ')
      if (damageParts.length === 0) {
        dmgSpan.textContent = `Урон: ${totalDamage > 0 ? totalDamage.toLocaleString() : '—'}`
      } else {
        dmgSpan.append(document.createTextNode('Урон: '))
        damageParts.forEach((part, i) => {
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
          icon.append(iconNode(elemIconUrl(part.element), part.element || '?', {
            cls: 'simActionDamageElementIcon', size: 14, fit: 'contain',
            fallbackText: safeInitial(part.element), tint: part.color, title: part.element || 'Урон',
          }))
          dmgSpan.append(value, icon)
          if (part.sourceName) {
            const src = el('span', 'simActionDamageSource')
            src.textContent = ` (${part.sourceName})`
            dmgSpan.append(src)
          }
        })
      }
      damageGroup.append(dmgSpan)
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
      const eventCount = loggableOtherEvents(action).length
      if (eventCount > 0) {
        const eventsSpan = el('span', 'simActionEvents')
        eventsSpan.textContent = `${eventCount} событий`
        summary.append(eventsSpan)
      }
      if (totalShieldDamage > 0) {
        const shieldSpan = el('span', 'simActionShieldDamage')
        shieldSpan.textContent = `${totalShieldDamage.toLocaleString()} по щиту`
        summary.append(shieldSpan)
      }
      const bodyParts: HTMLElement[] = [header, sourceDiv]
      if (participantsEl) bodyParts.push(participantsEl)
      if (targetsDiv) bodyParts.push(targetsDiv)
      bodyParts.push(summary)
      card.append(...bodyParts)

      if (allHits.length > 0) {
        const details = el('details', 'simActionHits')
        const hitSummary = el('summary')
        hitSummary.textContent = `${totalDamage.toLocaleString()} урона${totalShieldDamage > 0 ? ` · ${totalShieldDamage.toLocaleString()} по щиту` : ''}`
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
            attackTitle.textContent = `${attack.abilityName} · ${attack.hits.length} попад. · ${attack.totalDamage.toLocaleString()}${attack.shieldDamage > 0 ? ` · ${floorDisplay(attack.shieldDamage).toLocaleString()} по щиту` : ''}`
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

      card.onclick = onClick
      return card
    }

    function getCategoryColor(category: CombatActionCategory): string {
      const colors: Partial<Record<CombatActionCategory, string>> = {
        attack: '#3b82f6',
        enemyAttack: '#ef4444',
        bonusAttack: '#f59e0b',
        extraTurn: '#22c55e',
        ultimate: '#a855f7',
        technique: '#14b8a6',
        summon: '#e879f9',
        timer: '#0ea5e9',
        effect: '#8b5cf6',
        death: '#6b7280',
        state: '#38bdf8',
      }
      return colors[category] || '#6b7280'
    }

    const categoryLabels: Partial<Record<CombatActionCategory, string>> = {
      attack: 'Атака',
      bonusAttack: 'Бонус-атака',
      extraTurn: 'Доп.Ход',
      ultimate: 'Ультимейт',
      enemyAttack: 'Атака Врага',
      technique: 'Техника',
      summon: 'Призыв',
      timer: 'Таймер',
      effect: 'Эффект',
      death: 'Смерть',
      state: 'Состояние',
    }

    const tagLabels: Record<CombatActionTag, string> = {
      aha: 'Aha Instant',
      attack: 'Атака',
      bonusAttack: 'Бонус-атака',
      extraTurn: 'Доп.Ход',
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
    }

    const tagColors: Record<CombatActionTag, string> = {
      aha: '#e879f9',
      attack: '#3b82f6',
      bonusAttack: '#f59e0b',
      extraTurn: '#22c55e',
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
      idSpan.textContent = `№${action.order} | ${action.category} | AV ${action.av.toFixed(1)} | ACT ${action.turn} | ${formatSpDelta(action.spDelta)} ОД`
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
        else if (tab === 'effects') renderEffectsTab(action, sim, content)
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
      }

      if (options.stats) {
        const labels = new Set(vitalLabelsForSnapshot(unit))
        const stats: Array<[string, string]> = [
          ...(labels.has('HP') ? [['HP', `${unit.hp.toLocaleString()} / ${unit.maxHp.toLocaleString()}`] as [string, string]] : []),
          ...(labels.has('EN') ? [['Energy', `${unit.energy.toLocaleString()} / ${unit.maxEnergy.toLocaleString()}`] as [string, string]] : []),
          ['AV', unit.av.toFixed(1)],
          ['Toughness', `${unit.toughness.toLocaleString()} / ${unit.maxToughness.toLocaleString()}`],
          ['ATK', unit.atk.toLocaleString()],
          ['DEF', unit.def.toLocaleString()],
          ['SPD', unit.spd.toFixed(1)],
          ['CRIT Rate', `${(unit.critRate * 100).toFixed(1)}%`],
          ['CRIT DMG', `${(unit.critDmg * 100).toFixed(1)}%`],
          ['Break Effect', `${(unit.be * 100).toFixed(1)}%`],
          ['EHR', `${(unit.ehr * 100).toFixed(1)}%`],
          ['Eff RES', `${(unit.effRes * 100).toFixed(1)}%`],
        ]
        const statsEl = el('div', 'simInspectorUnitStats')
        for (const [key, value] of stats) {
          const row = el('div', 'simStatMini')
          const keyEl = el('span')
          keyEl.textContent = key
          const valueEl = el('span')
          valueEl.textContent = value
          row.append(keyEl, valueEl)
          statsEl.append(row)
        }
        unitEl.append(statsEl)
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

        const states: Array<[string, string]> = []
        for (const [key, value] of Object.entries(unit.runtime ?? {})) {
          if (COUNTDOWN_STATE_KEY.test(key)) continue
          const text = formatStateValue(value)
          if (text) states.push([key, text])
        }
        if (states.length > 0) {
          const statesEl = el('div', 'simInspectorUnitStates')
          for (const [key, value] of states) {
            const chip = el('span', 'simStateChip')
            chip.append(iconNode(effectIconUrl(key), key, {
              cls: 'simStateIcon', size: 16, fit: 'contain',
              fallbackText: safeInitial(key), tint: '#b8a1ff', title: `${key}: ${value}`,
            }))
            const text = el('span')
            text.textContent = `${key}: ${value}`
            chip.append(text)
            statesEl.append(chip)
          }
          unitEl.append(statesEl)
        }

        if (options.debuffs) {
          const debuffRows: Array<{ name: string; stacks: number; turns: number }> = []
          const seen = new Set<string>()
          for (const debuff of unit.debuffs) {
            if (seen.has(debuff.name)) continue
            seen.add(debuff.name)
            debuffRows.push({ name: debuff.name, stacks: debuff.stacks, turns: debuff.turns })
          }
          for (const dot of unit.dots) {
            if (seen.has(dot.name)) continue
            seen.add(dot.name)
            debuffRows.push({ name: dot.name, stacks: 1, turns: dot.turns })
          }
          if (debuffRows.length > 0) {
            const details = el('details', 'simUnitDebuffs')
            details.open = true
            const summary = el('summary')
            summary.textContent = `Дебаффы: ${debuffRows.length}`
            details.append(summary)
            for (const debuff of debuffRows) {
              const row = el('div', 'simUnitDebuffRow')
              row.append(iconNode(effectIconUrl(debuff.name), debuff.name, {
                cls: 'simUnitDebuffIcon', size: 16, fit: 'contain',
                fallbackText: safeInitial(debuff.name), tint: '#ff9d9d', title: debuff.name,
              }))
              const text = el('span')
              text.textContent = `${debuff.name} x${debuff.stacks} · ${debuff.turns === Infinity ? '∞' : `${debuff.turns} ход.`}`
              row.append(text)
              details.append(row)
            }
            unitEl.append(details)
          }
        }
      }

      if (options.effects) {
        const groups: Array<[string, typeof unit.buffs | typeof unit.debuffs, string]> = [
          ['Баффы', unit.buffs, 'buffs'],
          ['Дебаффы', unit.debuffs, 'debuffs'],
          ['DoT', unit.dots as unknown as typeof unit.buffs, 'dots'],
        ]
        for (const [title, list, cls] of groups) {
          if (list.length === 0) continue
          const groupEl = el('div', `simInspectorUnitEffects ${cls}`)
          const text = el('span')
          text.textContent = `${title}: ${list.map(e => `${e.name}x${'stacks' in e ? e.stacks : 1}@${'turns' in e ? e.turns : '∞'}`).join(', ')}`
          groupEl.append(text)
          unitEl.append(groupEl)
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
      options: { stats: boolean; statuses: boolean; effects: boolean; debuffs?: boolean }
    ): void {
      if (!snapshot) return
      const section = el('div', 'simInspectorSnapshotSection')
      const title = el('h4', 'simInspectorSnapshotTitle')
      title.textContent = `${label} · SP ${snapshot.sp}/${snapshot.maxSp}`
      section.append(title)
      let rendered = 0
      for (const id of unitIds) {
        const unit = snapshot.units[id]
        if (!unit) continue
        section.append(createSnapshotUnitEl(unit, sim, { ...options }))
        rendered++
      }
      if (rendered > 0) content.append(section)
    }

    function renderActionTab(action: CombatActionRecord, sim: Simulator, content: HTMLElement): void {
      const afterSnapshot = action.afterSnapshot ?? action.beforeSnapshot
      const ids = relevantSnapshotUnitIds(action, afterSnapshot, sim)
      appendSnapshotSection(
        content,
        'Характеристики до действия',
        action.beforeSnapshot,
        ids,
        sim,
        { stats: true, statuses: false, effects: false }
      )
      appendSnapshotSection(
        content,
        'Характеристики после действия',
        afterSnapshot,
        ids,
        sim,
        { stats: true, statuses: false, effects: false }
      )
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
          if ('stacks' in effect) meta.push(['Стаки', effect.maxStacks ? `${effect.stacks}/${effect.maxStacks}` : String(effect.stacks)])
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
      const selectedIds = new Set(cards.filter(card => range.intersectsNode(card)).map(card => card.dataset.actionId))
      const selected = combatActions.filter(action => selectedIds.has(action.combatActionId))
      if (!selected.length) return
      event.clipboardData?.setData('text/plain', formatCombatLogText(selected, sim))
      event.preventDefault()
    }
    document.addEventListener('copy', combatLogCopyHandler)
  }

  _renderBuilder()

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
