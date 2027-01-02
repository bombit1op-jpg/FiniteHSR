/**
 * §Combat Action View — aggregates technical BattleEvents into gameplay actions.
 *
 * Transforms the raw event stream into 4 categories of player-facing actions:
 * - attack: normal character/enemy attacks (basic, skill, enhanced)
 * - bonusAttack: follow-up attacks (FUA), separate from the triggering action
 * - extraTurn: granted extra turns (via grantExtraTurn, etc.)
 * - ultimate: ultimate activations (in-turn or out-of-turn)
 *
 * This is a pure data transformation layer; it does not mutate engine state.
 */
import type { BattleEvent, StateSnapshot, EventType } from '@/core/battlelog'
import type { Simulator } from '@/core/simulator'
import { abilityName as abilityDisplayName, FOLLOW_UP_ABILITIES, FOLLOW_UP_KITS } from '@/core/abilityNames'
import { ELATION_PARTICIPANTS, elationParticipantId, elationParticipantSkill } from '@/core/elation'

export type CombatActionCategory =
  | 'attack' | 'bonusAttack' | 'extraTurn' | 'ultimate' | 'coupDeMain'
  | 'enemyAttack' | 'technique' | 'summon' | 'timer' | 'effect' | 'death' | 'state' | 'phase' | 'system'

export type CombatActionTag = Exclude<CombatActionCategory, 'system'>
  | 'counter' | 'dot' | 'breakRestore' | 'aha' | 'elationSkill' | 'assistSkill'

export interface CombatHitRecord {
  hitIndex: number
  targetId: string
  targetName: string
  /** unit that dealt this hit (the DoT applier for ticks, the attacker for direct hits) */
  sourceId?: string
  sourceName?: string
  damage: number
  shieldDamage: number
  crit: boolean
  element: string
  attackType: string
  /** canonical DoT kind for `attackType==='dot'` hits (Arcana/Burn/...) for its own UI icon. */
  dotKind?: string
  traceId?: string
  label?: string
  breakdown?: {
    stat: number
    mult: number
    flat: number
    final: number
    dmg: number
    critRate: number
    critDmg: number
    critBonus: number
    boost: number
    weaken: number
    defPen: number
    res: number
    resAll: number
    resRed: number
    resPen: number
    resMult: number
    vuln: number
    mit: number
    mitMult: number
    broken: boolean
  }
}

export interface CombatParticipantRecord {
  /** Participant ID order (the Aha Instant `userIds` / canonical Participant ID). */
  id: string
  /** Canonical in-game Participant ID (0 = Aeon Aha, always last). */
  participantId: number
  name: string
  abilityName: string
  damage: number
  hits: number
  toughnessDamage: number
  targetIds: string[]
  targetNames: string[]
}

export interface CombatAttackRecord {
  attackId: string
  targetIds: string[]
  targetNames: string[]
  hits: CombatHitRecord[]
  totalDamage: number
  shieldDamage: number
  sourceId?: string
  sourceName?: string
  abilityId?: string
  abilityName: string
  abilitySlot?: string
  category: CombatActionCategory
  provenance?: CombatActionRecord['provenance']
  parentActionId?: string
}

export interface CombatEffectSummary {
  buffs: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    stacks: number
    turns: number
    sourceId?: string
    sourceName?: string
    appliedById?: string
    provenance?: BattleEvent['provenance']
    mods: Array<{ stat: string; value: number }>
    maxStacks?: number
    shield?: number
  }>
  debuffs: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    stacks: number
    maxStacks?: number
    turns: number
    sourceId?: string
    sourceName?: string
    appliedById?: string
    provenance?: BattleEvent['provenance']
    mods: Array<{ stat: string; value: number }>
  }>
  dots: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    element: string
    damage: number
    turns: number
    stacks: number
    sourceId?: string
    sourceName?: string
    provenance?: BattleEvent['provenance']
  }>
  controls: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    turns: number
    stacks: number
    sourceId?: string
    sourceName?: string
    provenance?: BattleEvent['provenance']
  }>
  ticks: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    amount: number
    element: string
    sourceId?: string
    sourceName?: string
    provenance?: BattleEvent['provenance']
  }>
  shields: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    amount: number
    sourceId?: string
    sourceName?: string
    appliedById?: string
    provenance?: BattleEvent['provenance']
  }>
  shieldDamage: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    amount: number
    incoming: number
    remaining: number
    sourceId?: string
    sourceName?: string
    provenance?: BattleEvent['provenance']
  }>
  heals: Array<{
    id: string
    name: string
    targetId: string
    targetName: string
    amount: number
    requested?: number
    applied?: number
    sourceId?: string
    sourceName?: string
    provenance?: BattleEvent['provenance']
  }>
  removals: Array<{
    kind: 'buff' | 'debuff' | 'dot' | 'shield'
    id: string
    name: string
    targetId: string
    targetName: string
    stacks: number
    sourceId?: string
    sourceName?: string
    appliedById?: string
    provenance?: BattleEvent['provenance']
  }>
  energyChanges: Array<{
    targetId: string
    targetName: string
    delta: number
    reason: string
  }>
  spChanges: Array<{
    targetId: string
    targetName: string
    delta: number
    reason: string
  }>
  breaks: Array<{
    targetId: string
    targetName: string
    element: string
    breakDamage: number
  }>
  /** Break / Super Break HP damage instances, separate from the Break STATE entries above. */
  breakDamage?: Array<{
    targetId: string
    targetName: string
    element: string
    amount: number
    kind: 'break' | 'superbreak'
    label: string
    sourceId?: string
    sourceName?: string
  }>
  other: Array<{
    type: EventType
    targetId: string
    targetName: string
    description: string
  }>
}

export interface CombatToughnessRecord {
  targetId: string
  targetName: string
  damage: number
}

export interface CombatActionRecord {
  id: string
  combatActionId: string
  parentActionId?: string
  order: number

  category: CombatActionCategory
  tags: CombatActionTag[]

  sourceId?: string
  sourceName: string
  /** all units that dealt damage in this action (joint attacks have more than one) */
  sourceIds?: string[]
  /** display names parallel to `sourceIds` (kept after a summon leaves the roster) */
  sourceNames?: string[]

  abilityId?: string
  abilityName: string
  abilitySlot?: string

  av: number
  turn: number
  actionId: number
  /** MoC "Memory Turbulence" activation card (pale-pink in the journal) */
  season?: boolean
  /** Multi-phase/boss phase transition marker card (HP bar 1 → 2 etc.) */
  phaseTransition?: {
    fromIndex: number
    index: number
    phase: string
    name?: string
    hp?: number
    maxHp?: number
    phaseCount?: number
    hpPhase?: boolean
  }
  /** cycle/wave index (cycle 0-based, wave 1-based) the action belongs to, for the journal dividers */
  cycle?: number
  wave?: number

  targetIds: string[]
  targetNames: string[]

  attacks: CombatAttackRecord[]

  /** Aha Instant only: each participating character, in Participant ID order. */
  participants?: CombatParticipantRecord[]

  totalDamage: number
  shieldDamage: number
  toughnessDamage: number
  toughnessDamageByTarget: CombatToughnessRecord[]
  spDelta: number
  effects: CombatEffectSummary
  events: BattleEvent[]

  beforeSnapshot?: StateSnapshot
  afterSnapshot?: StateSnapshot

  provenance?: {
    sourceKind: string
    abilityId?: string
    abilityName?: string
    abilitySlot?: string
    triggeredByUnitId?: string
    triggeredByUnitName?: string
  }
  isOutOfTurn?: boolean
  /** Internal stages of one composite action (SW999 Enhanced Basic, Netherwing turn,
   *  Cyrene Ultimate, Aeon Aha Skill, Hyacine + Little Ica, ...). Rendered as expandable
   *  rows inside the single action card. */
  stages?: CombatActionStage[]
}

/** One expandable interval inside a composite action. */
export interface CombatActionStage {
  id: string
  label: string
  abilityName?: string
  category?: CombatActionCategory
  sourceId?: string
  sourceName?: string
  attacks: CombatAttackRecord[]
  totalDamage: number
  shieldDamage: number
  toughnessDamage: number
  spDelta: number
  effects: CombatEffectSummary
  events: BattleEvent[]
}



function effectTargetIds(effects: CombatEffectSummary): string[] {
  return [...new Set([
    ...effects.buffs.map(e => e.targetId),
    ...effects.debuffs.map(e => e.targetId),
    ...effects.dots.map(e => e.targetId),
    ...effects.shields.map(e => e.targetId),
    ...effects.heals.map(e => e.targetId),
    ...effects.breaks.map(e => e.targetId),
    ...(effects.breakDamage ?? []).map(e => e.targetId),
  ].filter((id): id is string => !!id))]
}

/** Aha Instant: each participant in canonical Participant ID order, with the damage its own
 *  hits dealt. Great Boon damage is owned by the attacker, so it belongs to that row. Aeon Aha
 *  (ID 0) acts last despite the lowest ID, so its row is appended at the end. */
function buildAhaParticipants(
  actionEvents: BattleEvent[],
  start: BattleEvent,
  sim: Simulator,
  namesById: Map<string, string>,
): CombatParticipantRecord[] {
  const userIds = Array.isArray(start.payload.userIds) ? start.payload.userIds as string[] : []
  const userNames = Array.isArray(start.payload.users) ? start.payload.users as string[] : []
  const rows: CombatParticipantRecord[] = userIds.map((id, i) => {
    const unit = sim.roster.find(u => u.id === id)
    const kitId = unit?.kitId
    const info = kitId ? ELATION_PARTICIPANTS[kitId] : undefined
    const own = actionEvents.filter(e => e.sourceId === id)
    const dmgEvents = own.filter(e => e.type === 'DAMAGE_DEALT')
    const labels = dmgEvents.map(e => String(e.payload.label ?? '')).filter(l => l.length > 0 && l !== 'Great Boon')
    const targetIds = [...new Set(dmgEvents.map(e => e.targetId).filter((x): x is string => !!x))]
    return {
      id,
      participantId: elationParticipantId(kitId),
      name: info?.name ?? unit?.name ?? namesById.get(id) ?? userNames[i] ?? id,
      abilityName: elationParticipantSkill(kitId, labels) ?? labels[0] ?? 'Elation Skill',
      damage: dmgEvents.reduce((sum, e) => sum + (Number(e.payload.amount) || 0), 0),
      hits: dmgEvents.length,
      toughnessDamage: own
        .filter(e => e.type === 'TOUGHNESS_DAMAGE')
        .reduce((sum, e) => sum + (Number(e.payload.amount) || 0), 0),
      targetIds,
      targetNames: targetIds.map(t => sim.roster.find(u => u.id === t)?.name ?? namesById.get(t) ?? t),
    }
  }).sort((a, b) => a.participantId - b.participantId)

  // Aeon Aha (ID 0) always resolves after every Elation character.
  const ownerId = start.sourceId
  const ownerDmg = ownerId ? actionEvents.filter(e => e.sourceId === ownerId && e.type === 'DAMAGE_DEALT') : []
  if (ownerId && ownerDmg.length) {
    const targetIds = [...new Set(ownerDmg.map(e => e.targetId).filter((x): x is string => !!x))]
    rows.push({
      id: ownerId,
      participantId: 0,
      name: 'Aeon ★ Aha',
      abilityName: 'Yes Aha At Full Moon',
      damage: ownerDmg.reduce((sum, e) => sum + (Number(e.payload.amount) || 0), 0),
      hits: ownerDmg.length,
      toughnessDamage: 0,
      targetIds,
      targetNames: targetIds.map(t => sim.roster.find(u => u.id === t)?.name ?? namesById.get(t) ?? t),
    })
  }
  return rows
}

function buildToughnessDamageByTarget(events: BattleEvent[], sim: Simulator, targetOrder: string[]): CombatToughnessRecord[] {
  const byTarget = new Map<string, CombatToughnessRecord>()
  for (const e of events) {
    if (e.type !== 'TOUGHNESS_DAMAGE') continue
    const targetId = e.targetId ?? ''
    if (!targetId) continue
    const amount = Math.max(0, Number(e.payload.amount ?? e.payload.damage ?? 0) || 0)
    const existing = byTarget.get(targetId)
    if (existing) existing.damage += amount
    else byTarget.set(targetId, {
      targetId,
      targetName: sim.roster.find(u => u.id === targetId)?.name ?? e.target ?? 'Unknown',
      damage: amount,
    })
  }
  const ordered = targetOrder.map(id => byTarget.get(id)).filter((t): t is CombatToughnessRecord => !!t)
  const orderedIds = new Set(ordered.map(t => t.targetId))
  return [...ordered, ...[...byTarget.values()].filter(t => !orderedIds.has(t.targetId))]
}

/** Build one stage record from an already-aggregated child action. */
function stageFromAction(child: CombatActionRecord): CombatActionStage {
  return {
    id: child.combatActionId,
    label: child.abilityName,
    abilityName: child.abilityName,
    category: child.category,
    sourceId: child.sourceId,
    sourceName: child.sourceName,
    attacks: child.attacks,
    totalDamage: child.totalDamage,
    shieldDamage: child.shieldDamage,
    toughnessDamage: child.toughnessDamage,
    spDelta: child.spDelta,
    effects: child.effects,
    events: child.events,
  }
}

function stageFromEvents(
  id: string,
  label: string,
  stageEvents: BattleEvent[],
  sim: Simulator,
  category: CombatActionCategory,
  ability: { abilityId?: string; abilityName: string; abilitySlot?: string },
): CombatActionStage {
  const attacks = [...groupEventsByAttack(stageEvents)]
    .map(([attackId, evs]) => buildAttackRecord(evs, attackId, sim, category, { ...ability, abilityName: label }))
    .filter((a): a is CombatAttackRecord => a !== null && (a.hits.length > 0 || a.totalDamage > 0 || a.shieldDamage > 0))
  const effects = buildEffectsSummary(stageEvents, sim)
  const targetIds = [...new Set(attacks.flatMap(a => a.targetIds))]
  const tByTarget = buildToughnessDamageByTarget(stageEvents, sim, targetIds)
  return {
    id,
    label,
    abilityName: label,
    category,
    sourceId: stageEvents.find(e => e.sourceId)?.sourceId,
    sourceName: stageEvents.find(e => e.source)?.source ?? undefined,
    attacks,
    totalDamage: attacks.reduce((sum, a) => sum + a.totalDamage, 0),
    shieldDamage: stageEvents.reduce((sum, e) => sum + (e.type === 'SHIELD_ABSORBED' ? Number(e.payload.amount ?? 0) : 0), 0),
    toughnessDamage: tByTarget.reduce((sum, t) => sum + t.damage, 0),
    spDelta: effects.spChanges.reduce((sum, change) => sum + change.delta, 0),
    effects,
    events: stageEvents,
  }
}

/** Silver Wolf LV.999 "Bonus Stage: aWolf Instant": one Enhanced Basic contains
 *  3 bounce sets interleaved with 3 Top Loot Boxes and a Final Hit. Split the single
 *  action's events into those 7 contiguous stages. */
function sw999EnhancedStages(
  action: CombatActionRecord,
  actionEvents: BattleEvent[],
  sim: Simulator,
  baseCategory: CombatActionCategory,
  ability: { abilityId?: string; abilityName: string; abilitySlot?: string },
): CombatActionStage[] | undefined {
  const phaseOf = (e: BattleEvent): { key: string; label: string } | undefined => {
    if (e.type !== 'HIT_START' && e.type !== 'DAMAGE_DEALT') return undefined
    const label = typeof e.payload.label === 'string' ? e.payload.label : ''
    if (label.startsWith('Bonus Stage: aWolf Instant')) return { key: 'bounce', label: 'Bonus Stage: aWolf Instant' }
    if (label === 'Top Loot Box') return { key: 'box', label: 'Top Loot Box' }
    if (label === 'aWolf Instant: Final Hit') return { key: 'final', label: 'aWolf Instant: Final Hit' }
    return undefined
  }
  type Bucket = { key: string; label: string; events: BattleEvent[] }
  const buckets: Bucket[] = []
  let pending: BattleEvent[] = []
  for (const e of actionEvents) {
    const phase = phaseOf(e)
    if (!phase) {
      if (buckets.length) buckets[buckets.length - 1]!.events.push(e)
      else pending.push(e)
      continue
    }
    let cur = buckets[buckets.length - 1]
    if (!cur || cur.key !== phase.key) {
      cur = { key: phase.key, label: phase.label, events: pending }
      pending = []
      buckets.push(cur)
    }
    cur.events.push(e)
  }
  if (buckets.length < 2) return undefined
  // Prelude events (if any) followed no phase — attach to the first stage so nothing is lost.
  if (pending.length && buckets.length) buckets[0]!.events.unshift(...pending)
  return buckets.map((b, i) => stageFromEvents(
    `${action.combatActionId}:stage:${i + 1}`,
    b.label,
    b.events,
    sim,
    baseCategory,
    ability,
  ))
}

/**
 * Aggregates BattleEvent[] into CombatActionRecord[].
 * Uses the combatActionId/attackId from BattleLogger action context.
 * Groups all attacks under one action per combatActionId.
 */
export function aggregateCombatActions(
  events: BattleEvent[],
  sim: Simulator,
  snapshots: StateSnapshot[]
): CombatActionRecord[] {
  const REMOVAL_EVENTS = new Set<EventType>(['DEATH', 'SUMMON_DESPAWNED'])
  const rawRemoval = events.filter(e =>
    e.type === 'DEATH' ||
    (e.type === 'SUMMON_DESPAWNED' && String(e.payload.kind ?? 'summon') !== 'timer'))
  // A killed summon gets both DEATH and SUMMON_DESPAWNED; show one "Исчезновение" card, not two.
  const despawnedIds = new Set(rawRemoval.filter(e => e.type === 'SUMMON_DESPAWNED').map(e => e.targetId).filter((id): id is string => !!id))
  const removalEvents = rawRemoval.filter(e => !(e.type === 'DEATH' && !!e.targetId && despawnedIds.has(e.targetId)))
  const stateEvents = events.filter(e => e.type === 'STAT_CHANGED' && typeof e.payload.state === 'string')
  const stateIds = new Set(stateEvents.map(e => e.eventId))
  // Boss phase transitions (HP bars / authored phases) get their own timeline cards, not raw
  // PHASE_START/PHASE_END rows buried inside whichever attack happened to cross the threshold.
  const isPhaseTransition = (e: BattleEvent): boolean =>
    (e.type === 'PHASE_START' || e.type === 'PHASE_END') && e.payload.state !== true
  const phaseEventIds = new Set(events.filter(isPhaseTransition).map(e => e.eventId))
  const phaseStartEvents = events.filter(e =>
    e.type === 'PHASE_START' && e.payload.state !== true && Number(e.payload.index ?? 0) > 0)
  const groupedEvents = events.filter(e => !REMOVAL_EVENTS.has(e.type) && !stateIds.has(e.eventId) && !phaseEventIds.has(e.eventId))
  // Keep id→name for units that leave the roster before the log is rendered.
  const eventPositions = new Map<BattleEvent, number>()
  const snapshotPositions: Array<{ state: StateSnapshot; index: number }> = []
  events.forEach((e, i) => {
    eventPositions.set(e, i)
    if (e.type === 'STATE_SNAPSHOT' && e.payload.state) snapshotPositions.push({ state: e.payload.state as StateSnapshot, index: i })
  })
  const namesById = new Map<string, string>()
  for (const e of events) {
    if (e.sourceId && e.source) namesById.set(e.sourceId, e.source)
    if (e.targetId && e.target) namesById.set(e.targetId, e.target)
  }
  // Cycle / wave boundaries for the journal dividers: each action belongs to the latest marker
  // that opened before its first event.
  const cycleMarks: Array<{ pos: number; n: number }> = []
  const waveMarks: Array<{ pos: number; n: number }> = []
  const waveEndMarks: number[] = []
  events.forEach((e, i) => {
    if (e.type === 'CYCLE_START') cycleMarks.push({ pos: i, n: Number(e.payload.cycle ?? 0) || 0 })
    if (e.type === 'WAVE_START') waveMarks.push({ pos: i, n: Number(e.payload.wave ?? 0) || 0 })
    if (e.type === 'WAVE_END') waveEndMarks.push(i)
  })
  const lastMark = (marks: Array<{ pos: number; n: number }>, pos: number): number | undefined =>
    marks.filter(m => m.pos <= pos).at(-1)?.n
  /** Wave for an event position: events fired inside a wave transition (e.g. a resume Extra Turn
   *  from a wave-start hook) happen after WAVE_END but before the next WAVE_START marker, and
   *  still belong to the arriving wave. */
  const waveAt = (pos: number): number => {
    const start = waveMarks.filter(m => m.pos <= pos).at(-1)
    const ended = waveEndMarks.filter(m => m <= pos).at(-1)
    if (ended !== undefined && (!start || ended > start.pos)) {
      const upcoming = waveMarks.find(m => m.pos > pos)?.n
      return upcoming ?? ((start?.n ?? 1) + 1)
    }
    return start?.n ?? 1
  }
  // Turn-start heals (HuoHuo Talent) fire before the actor's ACTION_START, so they have no
  // combatActionId. Attach each orphan heal to the next action so it appears on that card.
  const orphanHealAction = new Map<number, string>()
  for (let i = 0; i < groupedEvents.length; i++) {
    const e = groupedEvents[i]
    if (e.type !== 'HEAL_APPLIED' || e.combatActionId) continue
    // Prefer the next action of the unit that was healed (turn-start heals), so an out-of-turn
    // ally Ultimate at the same AV cannot steal another ally's turn-start heal.
    let fallback: string | undefined
    let owner: string | undefined
    for (let j = i + 1; j < groupedEvents.length; j++) {
      const next = groupedEvents[j]
      if (next.type !== 'ACTION_START' || !next.combatActionId) continue
      fallback ??= next.combatActionId
      if (e.targetId && next.sourceId === e.targetId) { owner = next.combatActionId; break }
    }
    const key = owner ?? fallback
    if (key) orphanHealAction.set(e.eventId, key)
  }
  const eventsByCombatAction = new Map<string, BattleEvent[]>()
  // Nested extra turns can log HIT_START under the child action while DAMAGE_DEALT keeps the
  // parent's combatActionId. Attack id is the stable identity: route every hit/damage event of
  // one attack to the action that opened it, so the child record carries its own damage.
  const attackOwner = new Map<string, string>()
  for (const e of groupedEvents) {
    if (!e.attackId || e.type !== 'HIT_START' || e.combatActionId === undefined) continue
    attackOwner.set(String(e.attackId), String(e.combatActionId))
  }
  for (const e of groupedEvents) {
    if (!e.attackId || e.type !== 'ABILITY_USED' || e.combatActionId === undefined) continue
    if (!attackOwner.has(String(e.attackId))) attackOwner.set(String(e.attackId), String(e.combatActionId))
  }
  // Nested action contexts can leave DAMAGE_DEALT outside its HIT_START bucket. Keep a global
  // attackId -> damage index so the record still gets its hits/damage.
  const damageByAttack = new Map<string, BattleEvent[]>()
  for (const e of groupedEvents) {
    if (e.type !== 'DAMAGE_DEALT' || e.attackId === undefined) continue
    const key = String(e.attackId)
    const rows = damageByAttack.get(key) ?? []
    rows.push(e)
    damageByAttack.set(key, rows)
  }
  const orphanDots = new Map<string, BattleEvent[]>()
  for (const e of groupedEvents) {
    if (e.type !== 'DOT_TICK' || e.combatActionId) continue
    const key = `dot:${e.targetId ?? e.target ?? 'unknown'}:${e.turn ?? e.time}`
    const group = orphanDots.get(key) ?? []
    group.push(e)
    orphanDots.set(key, group)
  }
  // Turn-start DoT ticks fire in the target's turn prologue before its ACTION_START, so they
  // belong to that unit's turn card, not a separate action attributed to the DoT applier.
  const groupedIndex = new Map<BattleEvent, number>()
  groupedEvents.forEach((e, i) => groupedIndex.set(e, i))
  const orphanDotTarget = new Map<string, string>()
  for (const [key, group] of orphanDots) {
    const first = group[0]
    const idx = groupedIndex.get(group[group.length - 1])
    if (!first || idx === undefined) continue
    for (let i = idx + 1; i < groupedEvents.length; i++) {
      const next = groupedEvents[i]
      if (next.type !== 'ACTION_START' && next.type !== 'EXTRA_TURN') continue
      const sameTarget = (!!first.targetId && next.sourceId === first.targetId)
        || (!next.sourceId && !!first.target && next.source === first.target)
      if (next.combatActionId && sameTarget) orphanDotTarget.set(key, String(next.combatActionId))
      break
    }
  }
  let techniqueKey: string | undefined
  const techniqueBySource = new Map<string, string>()
  for (const e of groupedEvents) {
    if (e.type === 'TECHNIQUE_APPLIED') {
      const source = e.sourceId ?? `event:${e.eventId}`
      techniqueKey = `technique:${source}`
      if (e.sourceId) techniqueBySource.set(e.sourceId, techniqueKey)
    } else if (techniqueKey && (e.combatActionId || TECHNIQUE_BOUNDARY_EVENTS.has(e.type))) {
      techniqueKey = undefined
      techniqueBySource.clear()
    }
    // Multiple pre-fight Techniques can be active at once. Wave-start effects from an earlier
    // Technique have no combatActionId, so route them by their SOURCE instead of dumping them
    // into whichever Technique happened to be applied last.
    const eventTechnique = techniqueKey
      ? (e.sourceId ? techniqueBySource.get(e.sourceId) ?? techniqueKey : techniqueKey)
      : undefined
    const dotKey = !e.combatActionId && !techniqueKey && e.type === 'DOT_TICK'
      ? `dot:${e.targetId ?? e.target ?? 'unknown'}:${e.turn ?? e.time}`
      : undefined
    const dotBucketKey = dotKey ? orphanDotTarget.get(dotKey) ?? dotKey : undefined
    const attackKey = e.attackId && SHIELD_ATTACK_EVENTS.has(e.type) ? attackOwner.get(String(e.attackId)) : undefined
    const rawKey = attackKey ?? e.combatActionId ?? orphanHealAction.get(e.eventId) ?? eventTechnique ?? dotBucketKey
    const key = rawKey === undefined ? undefined : String(rawKey)
    if (!key) continue
    if (dotKey) {
      const group = orphanDots.get(dotKey)
      if (!group) continue
      const bucket = eventsByCombatAction.get(key) ?? []
      const attached = key !== dotKey
      for (const tick of group) {
        const kind = String(tick.payload.name ?? tick.payload.kind ?? 'DoT')
        const amount = Math.max(0, Number(tick.payload.amount ?? 0) || 0)
        bucket.push({
          ...tick,
          type: 'DAMAGE_DEALT',
          attackType: 'dot',
          attackId: `${dotKey}:${tick.sourceId ?? tick.source ?? 'unknown'}:attack`,
          combatActionId: attached ? key : dotKey,
          payload: { ...tick.payload, amount, label: `DoT ${kind}`, abilityName: 'DoT', dotKind: String(tick.payload.kind ?? tick.payload.name ?? '') },
        })
        // Keep the original tick object so eventPositions/cycle lookup still resolves it.
        bucket.push(tick)
      }
      eventsByCombatAction.set(key, bucket)
      orphanDots.delete(dotKey)
      continue
    }
    const bucket = eventsByCombatAction.get(key) ?? []
    if (eventTechnique) {
      const event = SHIELD_ATTACK_EVENTS.has(e.type) && !e.attackId
        ? { ...e, attackId: `${eventTechnique}:attack` }
        : e
      bucket.push(event)
    } else {
      bucket.push(e)
    }
    eventsByCombatAction.set(key, bucket)
  }

  const actions: CombatActionRecord[] = []
  for (const [combatActionId, actionEvents] of eventsByCombatAction) {
    const boundary = actionEvents.find(e => e.type === 'ACTION_START')
      ?? actionEvents.find(e => e.type === 'EXTRA_TURN')
      ?? actionEvents[0]
    if (!boundary) continue
    // Prefer the event carrying an explicit ability name (ACTION_START/EXTRA_TURN); ABILITY_USED
    // often only repeats the action slot and would resolve to the kit's default Basic name.
    // Synthetic DoT tick hits carry abilityName 'DoT' for their own attack record — never let
    // that override the turn card's real ability name.
    const namedEvent = actionEvents.find(e => (e.type === 'ACTION_START' || e.type === 'EXTRA_TURN')
      && typeof e.payload.abilityName === 'string' && !!e.payload.abilityName)
      ?? actionEvents.find(e => e.type !== 'DAMAGE_DEALT' && e.type !== 'HIT_START'
        && typeof e.payload.abilityName === 'string' && !!e.payload.abilityName)
    const abilityEvent = namedEvent
      ?? actionEvents.find(e => e.type === 'ABILITY_USED' || e.type === 'TECHNIQUE_APPLIED' || e.type === 'EXTRA_TURN')
      ?? boundary
    const sourceId = boundary.sourceId ?? actionEvents.find(e => e.sourceId)?.sourceId
    const sourceUnit = sourceId ? sim.roster.find(u => u.id === sourceId) : undefined
    // Snapshots are matched by their position in the event stream, not by actionId: an out-of-turn
    // Ultimate shares its actionId with the action that triggered it, which made the card show the
    // parent's HP/resource state (an Ultimate at half a Newbud bar).
    const actionPositions = actionEvents
      .map(e => eventPositions.get(e))
      .filter((pos): pos is number => pos !== undefined)
    const firstPos = actionPositions.length ? Math.min(...actionPositions) : -1
    const lastPos = actionPositions.length ? Math.max(...actionPositions) : -1
    // Cycle/wave belong to the action's own opening boundary, not to the earliest attached event:
    // turn-start heals or reaction events can sit just before the next CYCLE_START at the new AV.
    const boundaryPos = eventPositions.get(boundary) ?? firstPos
    const beforeSnapshot = (firstPos >= 0
      ? [...snapshotPositions].reverse().find(s => s.index <= firstPos)?.state
      : undefined)
      ?? snapshots.find(s => s.actionId === boundary.actionId && s.turn === boundary.turn)
    const afterSnapshot = (lastPos >= 0
      ? [...snapshotPositions].reverse().find(s => s.index <= lastPos)?.state
      : undefined)
      ?? snapshots.find(s => s.actionId === boundary.actionId + 1 && s.turn === boundary.turn)
      ?? snapshots.find(s => s.actionId === boundary.actionId && s.turn > boundary.turn)
    const baseCategory = categorizeAction(actionEvents, sourceUnit)
    const abilityId = (abilityEvent.payload.abilityId ?? abilityEvent.payload.ability_id) as string | undefined
    const abilitySlot = (abilityEvent.payload.slot ?? abilityEvent.payload.abilitySlot ??
      (abilityEvent.type === 'TECHNIQUE_APPLIED' ? 'technique' : undefined)) as string | undefined
    const resolvedAbilityName = resolveAbilityName(abilityNameOf(abilityEvent), abilityId, abilitySlot, sourceUnit, sim)
    // Multi-stage abilities (Mydei skill levels, enhanced Basics/Skills, alternate Ultimates)
    // share one ability slot. When the action did not carry an explicit name, the first real
    // attack's hit label names the actual variant; use it instead of the slot's base name.
    const NON_ATTACKER_TYPES = new Set(['add', 'dot', 'break', 'superbreak', 'true', 'elation'])
    const actionKind = String(abilityEvent.payload.action ?? abilityEvent.payload.actionKind ?? '').toLowerCase()
    const hitNameOf = (attackType: string | undefined): string | undefined => {
      const label = actionEvents.find(e => e.type === 'DAMAGE_DEALT' && e.attackType === attackType)?.payload.label
      return typeof label === 'string' ? hitAbilityName(label) : undefined
    }
    const ownType = actionKind === 'basic' || actionKind === 'skill' || actionKind === 'ult' ? actionKind : undefined
    const hitVariant = (ownType ? hitNameOf(ownType) : undefined)
      // A skill that fell through to its Basic because the SP spend failed still names the Basic.
      ?? (actionKind === 'skill' ? hitNameOf('basic') : undefined)
    const abilityNameBase = !namedEvent && hitVariant && differentAbilityName(resolvedAbilityName, hitVariant)
      ? hitVariant
      : resolvedAbilityName
    // A summon turn / generic 'ability' action has no declared name; use the first damage label
    // (e.g. "Souldragon FUA") instead of showing the literal "ability".
    const firstDamageLabel = actionEvents.find(e => e.type === 'DAMAGE_DEALT')?.payload.label
    const genericLabel = !namedEvent && isGenericAbilityName(abilityNameBase) && typeof firstDamageLabel === 'string'
      ? firstDamageLabel
      : undefined
    const abilityName = genericLabel ? (hitAbilityName(genericLabel) ?? abilityNameBase) : abilityNameBase
    const ability = { abilityId, abilityName, abilitySlot }
    const rawAttacks = [...groupEventsByAttack(actionEvents)]
      .map(([attackId, attackEvents]) => buildAttackRecord(attackEvents, attackId, sim, baseCategory, ability, damageByAttack.get(String(attackId))))
      .filter((a): a is CombatAttackRecord => a !== null)
    const hasRealAttack = rawAttacks.some(a => a.hits.length > 0 || a.totalDamage > 0)
    const attacksArray = rawAttacks.filter(a => a.hits.length > 0 || a.totalDamage > 0 || a.shieldDamage > 0)
    const category = !hasRealAttack && baseCategory === 'attack'
      ? (hasMeaningfulContent(actionEvents) ? 'effect' : 'system')
      : baseCategory
    if (category === 'system') continue
    // Summon turns carry no ability name of their own; a kit whose dataset has a Follow-Up ATK
    // reaches it through that summon (Numby, Lightning-Lord, Fuyuan).
    const summonOwnerId = sourceUnit?.kind === 'summon'
      ? actionEvents.map(e => e.payload.ownerId).find((id): id is string => typeof id === 'string')
      : undefined
    const summonOwnerKit = summonOwnerId ? sim.roster.find(u => u.id === summonOwnerId)?.kitId : undefined
    const tags = categorizeTags(actionEvents, category, abilityName, hasRealAttack, summonOwnerKit)
    const ahaStart = actionEvents.find(e => String(e.payload.action ?? e.payload.actionKind ?? '').toLowerCase() === 'aha_instant')
    const participants = ahaStart ? buildAhaParticipants(actionEvents, ahaStart, sim, namesById) : undefined

    // The source may already be off the roster (a memosprite that despawned mid-action); its name
    // survives in the action's own snapshot, so a rendered card never shows "Unknown".
    const sourceSnapName = sourceId ? beforeSnapshot?.units[sourceId]?.name ?? afterSnapshot?.units[sourceId]?.name : undefined
    const sourceName = sourceUnit?.name ?? sourceSnapName ?? namesById.get(sourceId ?? '') ?? boundary.source ?? 'Unknown'
    // Joint attacks (Aglaea + Garmentmaker, ...) carry two damage sources inside one action.
    // Exclude damage riders (Tribbie Zone additional, DoT, break) — they are not attackers.
    const damageSourceIds = [...new Set(actionEvents
      .filter(e => e.type === 'DAMAGE_DEALT' || e.type === 'HIT_START')
      .filter(e => !NON_ATTACKER_TYPES.has(e.attackType ?? ''))
      .map(e => e.sourceId)
      .filter((id): id is string => !!id))]
    const sourceIds = damageSourceIds.length ? damageSourceIds : (sourceId ? [sourceId] : [])
    const sourceNames = sourceIds.map(id =>
      sim.roster.find(u => u.id === id)?.name ?? namesById.get(id) ?? id)
    const effects = buildEffectsSummary(actionEvents, sim)
    const effectTargets = effectTargetIds(effects)
    const attackTargetIds = attacksArray.flatMap(a => a.targetIds)
    const targetIds = [...new Set([
      ...attackTargetIds,
      ...effectTargets,
      ...actionEvents
        .filter(e => e.type === 'TARGET_SELECTED' ||
          (e.type === 'SUMMON_CREATED' && attackTargetIds.length === 0 && effectTargets.length === 0))
        .map(e => e.targetId).filter((id): id is string => !!id),
    ])]
    const toughnessDamageByTarget = buildToughnessDamageByTarget(actionEvents, sim, targetIds)
    const toughnessDamage = toughnessDamageByTarget.reduce((sum, t) => sum + t.damage, 0)
    const spFromEvents = effects.spChanges.reduce((sum, change) => sum + change.delta, 0)
    const spDelta = spFromEvents !== 0 ? spFromEvents
      : beforeSnapshot && afterSnapshot ? afterSnapshot.sp - beforeSnapshot.sp : 0

    actions.push({
      id: combatActionId,
      combatActionId,
      parentActionId: actionEvents.find(e => e.parentActionId !== undefined)?.parentActionId !== undefined
        ? String(actionEvents.find(e => e.parentActionId !== undefined)?.parentActionId)
        : undefined,
      order: 0,
      category,
      tags,
      sourceId,
      sourceName,
      sourceIds,
      sourceNames,
      abilityId,
      abilityName: ahaStart ? 'Aha Instant' : abilityName,
      abilitySlot,
      av: boundary.time,
      turn: boundary.turn,
      actionId: boundary.actionId,
      cycle: lastMark(cycleMarks, boundaryPos >= 0 ? boundaryPos : 0) ?? 0,
      wave: waveAt(boundaryPos >= 0 ? boundaryPos : 0),
      targetIds,
      targetNames: targetIds.map(id => sim.roster.find(u => u.id === id)?.name ?? namesById.get(id) ?? 'Unknown'),
      attacks: attacksArray,
      participants,
      totalDamage: attacksArray.reduce((sum, a) => sum + a.totalDamage, 0),
      shieldDamage: actionEvents.reduce((sum, e) => sum + (e.type === 'SHIELD_ABSORBED' ? Number(e.payload.amount ?? 0) : 0), 0),
      toughnessDamage,
      toughnessDamageByTarget,
      spDelta,
      effects,
      events: actionEvents,
      beforeSnapshot,
      afterSnapshot,
      provenance: actionEvents.find(e => e.provenance)?.provenance,
      isOutOfTurn: actionEvents.some(e => e.payload.extra === true || e.payload.outOfTurn === true) || category === 'extraTurn',
    })
  }

  // Death / summon-despawn happen inside another action's event stream; surface them as their
  // own gray timeline entries instead of hiding them in the parent card's event count.
  for (const e of removalEvents) {
    const isDeath = e.type === 'DEATH'
    const targetId = e.targetId ?? ''
    const targetName = e.target ?? (targetId ? sim.roster.find(u => u.id === targetId)?.name : undefined) ?? 'Unknown'
    // Attribute the card to the unit that died/disappeared, not to the killer/timer owner.
    const sourceId = targetId
    const sourceName = targetName
    actions.push({
      id: `removal:${e.eventId}`,
      combatActionId: `removal:${e.eventId}`,
      order: 0,
      category: 'death',
      tags: ['death'],
      sourceId,
      sourceName,
      sourceIds: sourceId ? [sourceId] : [],
      sourceNames: sourceName ? [sourceName] : [],
      abilityName: isDeath ? `Смерть: ${targetName}` : `Исчезновение: ${targetName}`,
      av: e.time,
      turn: e.turn,
      actionId: e.actionId,
      cycle: lastMark(cycleMarks, eventPositions.get(e) ?? 0) ?? 0,
      wave: waveAt(eventPositions.get(e) ?? 0),
      targetIds: targetId ? [targetId] : [],
      targetNames: targetId ? [targetName] : [],
      attacks: [],
      totalDamage: 0,
      shieldDamage: 0,
      toughnessDamage: 0,
      toughnessDamageByTarget: [],
      spDelta: 0,
      effects: buildEffectsSummary([e], sim),
      events: [e],
      provenance: e.provenance,
      isOutOfTurn: true,
    })
  }

  for (const e of stateEvents) {
    const state = String(e.payload.state)
    const active = e.payload.active !== false
    const sourceId = e.sourceId
    const sourceName = e.source ?? (sourceId ? sim.roster.find(u => u.id === sourceId)?.name ?? namesById.get(sourceId) : undefined) ?? 'Unknown'
    actions.push({
      id: `state:${e.eventId}`,
      combatActionId: `state:${e.eventId}`,
      order: 0,
      category: 'state',
      tags: ['state'],
      sourceId,
      sourceName,
      abilityName: `${active ? 'Вход в состояние' : 'Выход из состояния'}: ${state}`,
      av: e.time,
      turn: e.turn,
      actionId: e.actionId,
      cycle: lastMark(cycleMarks, eventPositions.get(e) ?? 0) ?? 0,
      wave: waveAt(eventPositions.get(e) ?? 0),
      targetIds: sourceId ? [sourceId] : [],
      targetNames: sourceId ? [sourceName] : [],
      attacks: [],
      totalDamage: 0,
      shieldDamage: 0,
      toughnessDamage: 0,
      toughnessDamageByTarget: [],
      spDelta: 0,
      effects: buildEffectsSummary([e], sim),
      events: [e],
      provenance: e.provenance,
      isOutOfTurn: true,
    })
  }

  for (const e of phaseStartEvents) {
    const index = Number(e.payload.index ?? 0)
    const fromIndex = Number.isFinite(Number(e.payload.fromIndex)) ? Number(e.payload.fromIndex) : Math.max(0, index - 1)
    const sourceId = e.sourceId
    const sourceName = e.source ?? (sourceId ? sim.roster.find(u => u.id === sourceId)?.name ?? namesById.get(sourceId) : undefined) ?? 'Unknown'
    const hp = typeof e.payload.hp === 'number' ? e.payload.hp : undefined
    const maxHp = typeof e.payload.maxHp === 'number' ? e.payload.maxHp : undefined
    const phaseName = typeof e.payload.name === 'string' && e.payload.name ? e.payload.name : `Фаза ${index + 1}`
    const pos = eventPositions.get(e) ?? 0
    actions.push({
      id: `phase:${e.eventId}`,
      combatActionId: `phase:${e.eventId}`,
      order: 0,
      category: 'phase',
      tags: ['phase'],
      sourceId,
      sourceName,
      sourceIds: sourceId ? [sourceId] : [],
      sourceNames: sourceId ? [sourceName] : [],
      abilityName: `Переход в фазу ${index + 1}`,
      av: e.time,
      turn: e.turn,
      actionId: e.actionId,
      cycle: lastMark(cycleMarks, pos) ?? 0,
      wave: waveAt(pos),
      targetIds: sourceId ? [sourceId] : [],
      targetNames: sourceId ? [sourceName] : [],
      attacks: [],
      totalDamage: 0,
      shieldDamage: 0,
      toughnessDamage: 0,
      toughnessDamageByTarget: [],
      spDelta: 0,
      effects: buildEffectsSummary([], sim),
      events: [e],
      provenance: e.provenance,
      isOutOfTurn: true,
      phaseTransition: {
        fromIndex, index, phase: String(e.payload.phase ?? ''), name: phaseName,
        ...(hp !== undefined ? { hp } : {}),
        ...(maxHp !== undefined ? { maxHp } : {}),
        ...(typeof e.payload.phaseCount === 'number' ? { phaseCount: e.payload.phaseCount } : {}),
        ...(e.payload.hpPhase === true ? { hpPhase: true } : {}),
      },
    })
  }

  // MoC "Memory Turbulence" activations are emitted as NOTE events outside any combat action; give
  // each its own pale-pink card at the right point of the timeline.
  for (const e of events) {
    if (e.type !== 'NOTE' || e.payload.season !== true) continue
    const pos = eventPositions.get(e) ?? 0
    actions.push({
      id: `season:${e.eventId}`,
      combatActionId: `season:${e.eventId}`,
      order: 0,
      category: 'effect',
      tags: ['effect'],
      sourceName: 'Memory Turbulence',
      abilityName: String(e.payload.name ?? 'Memory Turbulence'),
      av: e.time,
      turn: e.turn,
      actionId: e.actionId,
      season: true,
      cycle: lastMark(cycleMarks, pos) ?? 0,
      wave: waveAt(pos),
      targetIds: [],
      targetNames: [],
      attacks: [],
      totalDamage: 0,
      shieldDamage: 0,
      toughnessDamage: 0,
      toughnessDamageByTarget: [],
      spDelta: 0,
      effects: buildEffectsSummary([], sim),
      events: [e],
      isOutOfTurn: true,
    })
  }

  // Composite actions: fold sub-actions into ONE parent card as expandable stages. Only the
  // named composites are folded (Netherwing chain, Cyrene Ultimate's inner ultimates/Demiurge,
  // Aeon Aha's effect+follow-up Skill, Hyacine + immediate Little Ica action); unrelated
  // parent-linked cards (e.g. Elation Skill) stay separate.
  const absorbed = new Set<string>()
  const eventRange = (a: CombatActionRecord): [number, number] => {
    const ps = a.events.map(e => eventPositions.get(e)).filter((p): p is number => p !== undefined)
    return ps.length ? [Math.min(...ps), Math.max(...ps)] : [-1, -1]
  }
  const mergeChildIntoParent = (parent: CombatActionRecord, child: CombatActionRecord, stage: CombatActionStage): void => {
    parent.stages ??= []
    parent.stages.push(stage)
    parent.attacks.push(...child.attacks)
    parent.targetIds = [...new Set([...parent.targetIds, ...child.targetIds])]
    parent.targetNames = [...new Set([...parent.targetNames, ...child.targetNames])]
    parent.totalDamage += child.totalDamage
    parent.shieldDamage += child.shieldDamage
    parent.toughnessDamage += child.toughnessDamage
    parent.toughnessDamageByTarget.push(...child.toughnessDamageByTarget)
    parent.spDelta += child.spDelta
    for (const key of Object.keys(parent.effects) as Array<keyof typeof parent.effects>) {
      const dst = parent.effects[key] as unknown as unknown[]
      const src = child.effects[key] as unknown as unknown[]
      if (Array.isArray(dst) && Array.isArray(src)) dst.push(...src)
    }
    parent.events.push(...child.events)
    if (child.sourceIds?.length) parent.sourceIds = [...new Set([...(parent.sourceIds ?? []), ...child.sourceIds])]
    if (child.sourceNames?.length) parent.sourceNames = [...new Set([...(parent.sourceNames ?? []), ...child.sourceNames])]
    parent.tags = [...new Set([...parent.tags, ...child.tags])].filter(tag => tag !== 'extraTurn')
    absorbed.add(child.combatActionId)
  }
  const sourceKindOf = (a: CombatActionRecord): string | undefined => {
    if (!a.sourceId) return undefined
    return sim.roster.find(u => u.id === a.sourceId)?.kind
  }
  for (const parent of actions) {
    if (absorbed.has(parent.combatActionId)) continue
    if (parent.category === 'death' || parent.category === 'state' || parent.season) continue
    const parentUnit = parent.sourceId ? sim.roster.find(u => u.id === parent.sourceId) : undefined
    const isCyreneUlt = parent.category === 'ultimate' && parentUnit?.kitId === 'cyrene'
    // Netherwing disappears from the roster by the time its Wings card is aggregated,
    // so identify its chain by the action source identity, not the live unit kind.
    const isNetherwingParent = parent.sourceName.startsWith('Netherwing') ||
      String(parent.sourceId ?? '').startsWith('nw_')
    // Cyrene Ultimate: only Cyrene's own cast and the subsequent Demiurge Ode applications
    // (any Ode — Law / Reason / ... — and Demiurge's own Ode attack). Ally Ultimates are not
    // folded into the Cyrene card; they remain separate actions.
    const isDemiurgeOde = (child: CombatActionRecord): boolean =>
      child.sourceName === 'Demiurge' || child.abilityName.startsWith('This Ode') ||
      child.abilityName === 'Lo, Hope Takes Flight!'
    const [pMin, pMax] = eventRange(parent)
    const candidates = actions
      .filter(child => {
        if (child === parent || absorbed.has(child.combatActionId)) return false
        if (child.category === 'state' || child.category === 'death' || child.season) return false
        // Each Netherwing summon has its own sourceId (`nw_<owner>`) for the whole battle;
        // restrict folding to children of THIS turn's root action (the presses/Wings carry
        // parentActionId = root), never every later Netherwing action sharing the same id.
        if (isNetherwingParent && child.parentActionId === parent.combatActionId) return true
        if (isCyreneUlt) {
          if (!isDemiurgeOde(child)) return false
          if (child.parentActionId === parent.combatActionId) return true
          const [cMin, cMax] = eventRange(child)
          return pMin >= 0 && cMin > pMin && cMax < pMax
        }
        if (child.parentActionId === parent.combatActionId) {
          // Memosprite / summon child (Little Ica after Hyacine, Netherwing presses & Wings).
          if (sourceKindOf(child) === 'summon') return true
          // Aeon Aha Skill: the effect card and its Follow-Up ATK share actor + ability name.
          if (parent.category === 'effect' && child.category === 'bonusAttack' &&
              child.sourceId && child.sourceId === parent.sourceId && child.abilityName === parent.abilityName) return true
          // Existing rule: a summon's immediate extra action inside an Ultimate at the same AV.
          if (child.category === 'extraTurn' && sourceKindOf(child) === 'summon' && parent.category === 'ultimate' && Math.abs(parent.av - child.av) <= 0.01) return true
          return false
        }
        return false
      })
      .sort((a, b) => eventRange(a)[0] - eventRange(b)[0])
    // The parent's own events (first Breath press, Skill buff, Hyacine cast, ...) form stage 1;
    // captured before child aggregates are merged into `parent`.
    let ownStage: CombatActionStage | undefined
    if (candidates.length) {
      const ownEvents = [...parent.events]
      const ownAttackSource = parent.attacks[0]?.sourceName
      const ownDamageLabel = ownEvents.find(e =>
        (e.type === 'DAMAGE_DEALT' || e.type === 'HIT_START') &&
        typeof e.payload.label === 'string' && !!e.payload.label)?.payload.label
      const ownLabel = ownAttackSource && ownAttackSource !== parent.sourceName && typeof ownDamageLabel === 'string'
        ? ownDamageLabel
        : parent.abilityName
      const meaningful = parent.attacks.length > 0 || hasMeaningfulContent(ownEvents) ||
        ownEvents.some(e => e.type === 'NOTE' || e.type === 'SUMMON_CREATED' || e.type === 'EXTRA_TURN')
      if (meaningful) {
        const built = stageFromEvents(
          `${parent.combatActionId}:own`,
          ownLabel,
          ownEvents,
          sim,
          parent.category,
          { abilityId: parent.abilityId, abilityName: ownLabel, abilitySlot: parent.abilitySlot },
        )
        ownStage = { ...built, sourceId: parent.sourceId, sourceName: parent.sourceName }
      }
    }
    for (const child of candidates) {
      if (absorbed.has(child.combatActionId)) continue
      mergeChildIntoParent(parent, child, stageFromAction(child))
    }
    if (parent.stages?.length) {
      if (ownStage) parent.stages.unshift(ownStage)
      // Prefer the most informative ability name over a generic slot name.
      if (isCyreneUlt) parent.abilityName = parent.abilityName || 'Verse ◦ Vow ∞'
    }
  }
  for (const action of actions) {
    if (absorbed.has(action.combatActionId)) continue
    const actionUnit = action.sourceId ? sim.roster.find(u => u.id === action.sourceId) : undefined
    if (actionUnit?.kitId !== 'silver_wolf_lv999') continue
    const hasEnhanced = action.events.some(e =>
      (e.type === 'HIT_START' || e.type === 'DAMAGE_DEALT') &&
      typeof e.payload.label === 'string' && e.payload.label.startsWith('Bonus Stage: aWolf Instant'))
    if (!hasEnhanced) continue
    const stages = sw999EnhancedStages(action, action.events, sim, action.category,
      { abilityId: action.abilityId, abilityName: action.abilityName, abilitySlot: action.abilitySlot })
    if (!stages?.length) continue
    action.stages = stages
    action.abilityName = stages[0]!.label
  }
  const visibleActions = actions.filter(a => !absorbed.has(a.combatActionId))

  visibleActions.sort((a, b) => {
    // Wave first (the display clock rewinds at each wave, so AV alone is not monotonic across
    // waves), then the displayed AV inside the wave, then the chronological event id for equal
    // timestamps (death/despawn and state cards carry no ACTION_START of their own).
    if ((a.wave ?? 1) !== (b.wave ?? 1)) return (a.wave ?? 1) - (b.wave ?? 1)
    if (a.av !== b.av) return a.av - b.av
    const boundaryId = (x: CombatActionRecord): number =>
      x.events.find(e => e.type === 'ACTION_START')?.eventId ?? x.events[0]?.eventId ?? 0
    const diff = boundaryId(a) - boundaryId(b)
    if (diff !== 0) return diff
    return a.id.localeCompare(b.id)
  })
  visibleActions.forEach((a, i) => { a.order = i + 1 })
  return visibleActions
}

function abilityNameOf(e: BattleEvent): string {
  const p = e.payload
  if (typeof p.technique === 'string' && p.technique) return p.technique
  return String(p.abilityName ?? p.ability_name ?? p.action ?? e.attackType ?? 'Attack')
}

const GENERIC_ABILITY_SLOTS = new Set([
  'attack', 'ability', 'basic', 'skill', 'ult', 'technique',
  'enhance', 'enhanced', 'assist', 'mem_skill', 'mem_talent',
])

function normalizeAbilitySlot(value: unknown): string {
  const slot = String(value ?? '').trim().toLowerCase()
  if (slot === 'ultimate') return 'ult'
  if (slot === 'memo' || slot === 'memosprite') return 'mem_skill'
  return slot
}

function isGenericAbilityName(value: unknown): boolean {
  return GENERIC_ABILITY_SLOTS.has(normalizeAbilitySlot(value))
}

/** Trim per-hit qualifiers from a hit label so it can stand in for the action's ability name. */
function hitAbilityName(label: string | undefined): string | undefined {
  if (!label) return undefined
  const base = label
    .replace(/\s*\([^()]*\)\s*$/, '')
    .replace(/\s+(?:main|adj|adjacent|final|aoe)$/i, '')
    .trim()
  if (!base || isGenericAbilityName(base)) return undefined
  if (/^(attack|basic atk|normal attack|enhanced basic|skill|ultimate|ability)$/i.test(base)) return undefined
  return base
}

/** Neither name is a prefix of the other: the hit label names a different ability variant. */
function differentAbilityName(current: string, candidate: string): boolean {
  const a = current.trim().toLowerCase()
  const b = candidate.trim().toLowerCase()
  return !!a && !!b && !a.startsWith(b) && !b.startsWith(a)
}

function resolveAbilityName(
  raw: string,
  abilityId: string | undefined,
  abilitySlot: string | undefined,
  sourceUnit: { kitId?: string; ownerId?: string } | undefined,
  sim: Simulator
): string {
  const text = String(raw ?? '').trim()
  const ownerId = sourceUnit?.ownerId
  const kitId = sourceUnit?.kitId ?? (ownerId ? sim.roster.find(u => u.id === ownerId)?.kitId : undefined)
  if (!kitId || (text && !isGenericAbilityName(text))) return text
  const candidates = [abilitySlot, text, abilityId, text === 'ability' ? 'mem_skill' : undefined]
  for (const candidate of candidates) {
    if (!candidate) continue
    const found = abilityDisplayName(kitId, normalizeAbilitySlot(candidate))
    if (found) return found
  }
  return text
}

function isAllySummonCreated(e: BattleEvent): boolean {
  return e.type === 'SUMMON_CREATED'
    && String(e.payload.kind ?? 'summon') !== 'timer'
    && e.payload.side === 'ally'
}

function categorizeAction(events: BattleEvent[], sourceUnit?: { kind?: string; side?: string; sharesOwnerBuffs?: boolean }): CombatActionCategory {
  const explicit = events.find(e => e.actionCategory)?.actionCategory
    ?? events.find(e => typeof e.payload.actionKind === 'string')?.payload.actionKind as string | undefined
  if (explicit) {
    if (explicit === 'followUpAttack') return 'bonusAttack'
    if (explicit === 'counterAttack') return 'attack'
    if (explicit === 'coupDeMain') return 'coupDeMain'
    if (explicit === 'attack' && sourceUnit?.side === 'enemy') return 'enemyAttack'
    // An ally "attack" action is only an attack when it actually contains attack events;
    // a buff/heal Skill otherwise falls through to `effect`.
    if (explicit !== 'attack' && (explicit === 'extraTurn' || explicit === 'ultimate' || explicit === 'bonusAttack' ||
        explicit === 'coupDeMain' || explicit === 'enemyAttack' || explicit === 'technique' || explicit === 'summon' ||
        explicit === 'timer' || explicit === 'effect' || explicit === 'system')) return explicit
  }

  if (events.some(e => e.type === 'TECHNIQUE_APPLIED')) return 'technique'
  if (sourceUnit?.kind === 'timer') return 'timer'
  const hasAttack = events.some(e => ATTACK_EVENTS.has(e.type))
  // A summon's own attacking turn is an attack, not a summon cast; "Призыв" belongs to the
  // SUMMON_CREATED action only.
  if (sourceUnit?.kind === 'summon' && sourceUnit.sharesOwnerBuffs === true && !hasAttack) return 'summon'

  const ability = events.find(e => e.type === 'ABILITY_USED') ?? events[0]
  if (ability && (ability.payload.action === 'ult' || ability.payload.actionKind === 'ult')) return 'ultimate'
  const hasSummonCreated = events.some(isAllySummonCreated)
  if (hasSummonCreated && !hasAttack) return 'summon'
  if (sourceUnit?.side === 'enemy' && (hasAttack || events.some(e => e.type === 'ABILITY_USED' || e.type === 'ACTION_START'))) return 'enemyAttack'
  if (hasAttack) return 'attack'
  return hasMeaningfulContent(events) ? 'effect' : 'system'
}

const TAG_ORDER: CombatActionTag[] = [
  'assistSkill', 'aha', 'elationSkill', 'effect', 'technique', 'enemyAttack', 'ultimate', 'attack', 'extraTurn',
  'bonusAttack', 'coupDeMain', 'counter', 'dot', 'breakRestore', 'summon', 'timer',
]

function categorizeTags(
  events: BattleEvent[],
  category: CombatActionCategory,
  abilityName: string,
  hasRealAttack: boolean,
  summonOwnerKit?: string
): CombatActionTag[] {
  const tags = new Set<CombatActionTag>()
  if (category !== 'system') tags.add(category)
  const text = [abilityName, ...events.flatMap(e => [
    String(e.payload.abilityName ?? ''),
    String(e.payload.action ?? ''),
    String(e.provenance?.abilityName ?? ''),
  ])].join(' ').toLowerCase()
  // "Follow-Up ATK" is an ability property from the dataset, not a damage type: memosprite skills
  // and Talent bounces are typed `fua` for damage-bonus purposes but are not follow-up attacks.
  const followUp = FOLLOW_UP_ABILITIES.includes(abilityName) ||
    (!!summonOwnerKit && FOLLOW_UP_KITS.includes(summonOwnerKit))
  const coupCopy = events.some(e => e.payload.actionKind === 'coupDeMain' || e.payload.coupCopy === true)
  const counter = events.some(e =>
    e.payload.counter === true || e.payload.counterAttack === true || e.payload.isCounter === true) ||
    /counter(?:attack)?/.test(text)
  const dot = events.some(e => e.type === 'DOT_TICK' && Number(e.payload.amount ?? 0) > 0)
  const breakRestore = events.some(e =>
    e.payload.breakRestore === true || e.payload.restoreToughness === true ||
    e.payload.toughnessRestore === true || e.payload.reason === 'break_restore') ||
    /(?:break|weakness)[^|]{0,24}(?:restore|recover)|(?:restore|recover)[^|]{0,24}(?:toughness|break)/.test(text)
  const summon = events.some(isAllySummonCreated)
  const aha = events.some(e => String(e.payload.action ?? e.payload.actionKind ?? '').toLowerCase() === 'aha_instant')
  const elationSkill = events.some(e => String(e.payload.action ?? e.payload.actionKind ?? '').toLowerCase() === 'elationskill')
    || /elation skill|great encore|signal overflow/.test(text)
  const assistSkill = events.some(e => e.payload.assist === true || String(e.payload.actionKind ?? '').toLowerCase() === 'assist')
    || /trailblaze,? by your side|assist skill/.test(text)
  const ultimate = events.some(e =>
    e.payload.action === 'ult' || e.payload.actionKind === 'ult' ||
    e.payload.actionKind === 'ultimate' || e.payload.ult === true ||
    e.provenance?.abilitySlot === 'ult') || /\bult(?:imate)?\b/.test(text)
  // "Доп.Ход" marks an action that IS the extra turn. Merely granting/advancing a turn
  // (Sunday Skill, Ultimate "immediately takes action") must not add it.
  const extraTurn = category === 'extraTurn'
  const effect = hasMeaningfulContent(events) ||
    events.some(e => e.type === 'BUFF_EXPIRED' || e.type === 'DEBUFF_EXPIRED' || e.type === 'DISPELLED')
  if (hasRealAttack && category !== 'enemyAttack') tags.add('attack')
  if (assistSkill) tags.add('assistSkill')
  if (aha) tags.add('aha')
  if (elationSkill) tags.add('elationSkill')
  // A copied ability is not a Follow-Up Attack even when the copied hits are FUA-typed. The raw
  // category can already carry bonusAttack (engine follow-up action frame), so drop it when the
  // ability itself is not a dataset Follow-Up ATK.
  if (followUp && category !== 'coupDeMain') tags.add('bonusAttack')
  else tags.delete('bonusAttack')
  if (coupCopy) tags.add('coupDeMain')
  if (counter) tags.add('counter')
  if (dot) tags.add('dot')
  if (breakRestore) tags.add('breakRestore')
  if (summon) tags.add('summon')
  if (ultimate && category !== 'enemyAttack') tags.add('ultimate')
  if (extraTurn && !elationSkill) tags.add('extraTurn')
  if (effect && category !== 'enemyAttack') tags.add('effect')
  if (elationSkill) tags.delete('extraTurn')
  return TAG_ORDER.filter(tag => tags.has(tag))
}

function hasMeaningfulContent(events: BattleEvent[]): boolean {
  return events.some(e =>
    e.type === 'BUFF_APPLIED' ||
    e.type === 'BUFF_STACKED' ||
    e.type === 'BUFF_REFRESHED' ||
    e.type === 'DEBUFF_APPLIED' ||
    e.type === 'DEBUFF_STACKED' ||
    e.type === 'DEBUFF_REFRESHED' ||
    e.type === 'HEAL_APPLIED' ||
    e.type === 'SHIELD_APPLIED' ||
    e.type === 'ENERGY_GAIN' ||
    e.type === 'ENERGY_LOSS' ||
    e.type === 'SP_GAIN' ||
    e.type === 'SP_LOSS' ||
    e.type === 'DOT_APPLIED' ||
    e.type === 'WEAKNESS_BREAK' ||
    e.type === 'SECONDARY_BAR_EMPTIED' ||
    e.type === 'TOUGHNESS_BAR_DEPLETED' ||
    e.type === 'ENEMY_SPAWN' ||
    e.type === 'PHASE_START' ||
    e.type === 'PHASE_END' ||
    e.type === 'STAT_CHANGED' ||
    e.type === 'NOTE'
  )
}

const ATTACK_EVENTS = new Set<BattleEvent['type']>(['HIT_START', 'HIT_END', 'DAMAGE_CALCULATED', 'DAMAGE_DEALT'])
const SHIELD_ATTACK_EVENTS = new Set<BattleEvent['type']>([
  'HIT_START', 'HIT_END', 'DAMAGE_CALCULATED', 'DAMAGE_DEALT', 'SHIELD_ABSORBED',
  'BREAK_DAMAGE', 'SUPERBREAK',
])
const TECHNIQUE_BOUNDARY_EVENTS = new Set<BattleEvent['type']>(['ACTION_START', 'ABILITY_USED', 'ACTION_END', 'BATTLE_START', 'BATTLE_END', 'WAVE_START', 'WAVE_END', 'STATE_SNAPSHOT'])

/** Only real attackIds become attacks; action-level and effect events stay on the action record. */
function groupEventsByAttack(events: BattleEvent[]): Map<string, BattleEvent[]> {
  const attacks = new Map<string, BattleEvent[]>()
  for (const e of events) {
    if (!e.attackId || !SHIELD_ATTACK_EVENTS.has(e.type)) continue
    const bucket = attacks.get(e.attackId) ?? []
    bucket.push(e)
    attacks.set(e.attackId, bucket)
  }
  return attacks
}

function buildAttackRecord(
  attackEvents: BattleEvent[],
  attackId: string,
  sim: Simulator,
  category: CombatActionCategory,
  actionAbility: { abilityId?: string; abilityName: string; abilitySlot?: string },
  extraDamage?: BattleEvent[]
): CombatAttackRecord | null {
  const merged = extraDamage?.length && !attackEvents.some(e => e.type === 'DAMAGE_DEALT' || e.type === 'BREAK_DAMAGE' || e.type === 'SUPERBREAK')
    ? [...attackEvents, ...extraDamage]
    : attackEvents
  const first = merged[0]
  if (!first) return null
  const targetIds = [...new Set(merged.map(e => e.targetId).filter((id): id is string => !!id))]
  const abilityEvent = merged.find(e => e.type === 'ABILITY_USED') ?? first
  const localName = abilityNameOf(abilityEvent)
  const resolvedName = isGenericAbilityName(localName) ? actionAbility.abilityName : localName
  const sourceEvent = merged.find(e => e.type === 'DAMAGE_DEALT' || e.type === 'HIT_START') ?? first
  return {
    attackId,
    targetIds,
    targetNames: targetIds.map(id => sim.roster.find(u => u.id === id)?.name ?? 'Unknown'),
    hits: buildHits(merged, sim),
    totalDamage: merged.reduce((sum, e) => sum
      + (e.type === 'DAMAGE_DEALT' || e.type === 'BREAK_DAMAGE' || e.type === 'SUPERBREAK'
        ? Number(e.payload.amount ?? 0) : 0), 0),
    shieldDamage: merged.reduce((sum, e) => sum + (e.type === 'SHIELD_ABSORBED' ? Number(e.payload.amount ?? 0) : 0), 0),
    sourceId: sourceEvent.sourceId,
    sourceName: sourceEvent.sourceId ? sim.roster.find(u => u.id === sourceEvent.sourceId)?.name ?? sourceEvent.source : sourceEvent.source,
    abilityId: ((abilityEvent.payload.abilityId ?? abilityEvent.payload.ability_id) as string | undefined) ?? actionAbility.abilityId,
    abilityName: resolvedName,
    abilitySlot: ((abilityEvent.payload.slot ?? abilityEvent.payload.abilitySlot) as string | undefined) ?? actionAbility.abilitySlot,
    category,
    provenance: merged.find(e => e.provenance)?.provenance,
    parentActionId: merged.find(e => e.parentActionId !== undefined)?.parentActionId,
  }
}

function buildHits(attackEvents: BattleEvent[], sim: Simulator): CombatHitRecord[] {
  const hits: CombatHitRecord[] = []
  const pendingShield = new Map<string, number>()
  const sourceOf = (e: BattleEvent): { sourceId?: string; sourceName?: string } => {
    const payload = e.payload as Record<string, unknown>
    const sourceId = e.sourceId ?? (typeof payload.sourceId === 'string' ? payload.sourceId : undefined)
    const sourceName = (sourceId ? sim.roster.find(u => u.id === sourceId)?.name : undefined)
      ?? e.source ?? (typeof payload.sourceName === 'string' ? payload.sourceName : undefined)
    return { sourceId, sourceName }
  }

  for (const e of attackEvents) {
    if (e.type === 'SHIELD_ABSORBED') {
      const targetId = e.targetId ?? (e.payload.targetId as string | undefined) ?? ''
      pendingShield.set(targetId, (pendingShield.get(targetId) ?? 0) + Number(e.payload.amount ?? 0))
      continue
    }
    if (e.type === 'BREAK_DAMAGE' || e.type === 'SUPERBREAK') {
      const targetId = e.targetId ?? ''
      const targetUnit = targetId ? sim.roster.find(u => u.id === targetId) : undefined
      const payload = e.payload as Record<string, unknown>
      const amount = Math.round(Number(payload.amount) || 0)
      if (amount <= 0) continue
      const superbreak = e.type === 'SUPERBREAK' || payload.bucket === 'superbreak'
      hits.push({
        hitIndex: hits.length,
        targetId,
        targetName: targetUnit?.name ?? e.target ?? 'Unknown',
        ...sourceOf(e),
        damage: amount,
        shieldDamage: 0,
        crit: false,
        element: e.element ?? 'Physical',
        attackType: superbreak ? 'superbreak' : 'break',
        label: typeof payload.label === 'string' ? payload.label : (superbreak ? 'Super Break' : 'Break DMG'),
      })
      continue
    }
    if (e.type !== 'DAMAGE_DEALT') continue

    const targetId = e.targetId ?? ''
    const targetUnit = targetId ? sim.roster.find(u => u.id === targetId) : undefined
    const payload = e.payload as Record<string, unknown>
    const breakdown = payload.breakdown as any
    const attackType = e.attackType ?? 'unknown'
    const dotKind = attackType === 'dot'
      ? (typeof payload.dotKind === 'string' && payload.dotKind ? payload.dotKind
        : typeof payload.kind === 'string' && payload.kind ? payload.kind : undefined)
      : undefined

    hits.push({
      hitIndex: hits.length,
      targetId,
      targetName: targetUnit?.name ?? e.target ?? 'Unknown',
      ...sourceOf(e),
      damage: Math.round(Number(payload.amount) ?? 0),
      shieldDamage: Math.round(pendingShield.get(targetId) ?? 0),
      crit: payload.crit === true,
      element: e.element ?? 'Physical',
      attackType,
      dotKind,
      traceId: e.traceId,
      label: typeof payload.label === 'string' ? payload.label : undefined,
      breakdown: breakdown ? {
        stat: breakdown.stat,
        mult: breakdown.mult,
        flat: breakdown.flat,
        final: breakdown.final,
        dmg: breakdown.dmg,
        critRate: breakdown.critRate,
        critDmg: breakdown.critDmg,
        critBonus: breakdown.critBonus,
        boost: breakdown.boost,
        weaken: breakdown.weaken,
        defPen: breakdown.defPen,
        res: breakdown.res,
        resAll: breakdown.resAll,
        resRed: breakdown.resRed,
        resPen: breakdown.resPen,
        resMult: breakdown.resMult,
        vuln: breakdown.vuln,
        mit: breakdown.mit,
        mitMult: breakdown.mitMult,
        broken: breakdown.broken,
      } : undefined,
    })
    pendingShield.delete(targetId)
  }

  for (const [targetId, amount] of pendingShield) {
    if (amount <= 0) continue
    const shieldEvent = [...attackEvents].reverse()
      .find(e => e.type === 'SHIELD_ABSORBED' && (e.targetId ?? (e.payload.targetId as string | undefined) ?? '') === targetId)
    const targetUnit = targetId ? sim.roster.find(u => u.id === targetId) : undefined
    hits.push({
      hitIndex: hits.length,
      targetId,
      targetName: targetUnit?.name ?? shieldEvent?.target ?? 'Unknown',
      ...(shieldEvent ? sourceOf(shieldEvent) : {}),
      damage: 0,
      shieldDamage: Math.round(amount),
      crit: false,
      element: shieldEvent?.element ?? 'Physical',
      attackType: shieldEvent?.attackType ?? 'shield',
      traceId: shieldEvent?.traceId,
    })
  }

  return hits
}

function buildEffectsSummary(
  attackEvents: BattleEvent[],
  sim: Simulator
): CombatEffectSummary {
  const summary: CombatEffectSummary = {
    buffs: [],
    debuffs: [],
    dots: [],
    controls: [],
    ticks: [],
    shields: [],
    shieldDamage: [],
    heals: [],
    removals: [],
    energyChanges: [],
    spChanges: [],
    breaks: [],
    breakDamage: [],
    other: [],
  }

  const shieldKey = (id: unknown, targetId: string, amount: unknown): string =>
    `${String(id ?? '')}|${targetId}|${Math.round(Number(amount) || 0)}`
  const explicitShieldKeys = new Set(
    attackEvents
      .filter(e => e.type === 'SHIELD_APPLIED')
      .map(e => shieldKey((e.payload as any)?.id, e.targetId ?? (e.payload as any)?.targetId ?? '', (e.payload as any)?.amount))
  )
  const emittedShieldKeys = new Set<string>()

  // One row per live effect instance (`id|target|source`) inside the action: STACKED / REFRESHED
  // events update the existing entry to its final stacks/turns instead of duplicating the card list.
  const upsertEffect = (list: any[], entry: any): void => {
    const key = `${String(entry.id ?? '')}|${String(entry.targetId ?? '')}|${String(entry.sourceId ?? '')}`
    const prevIndex = list.findIndex(x => `${String(x.id ?? '')}|${String(x.targetId ?? '')}|${String(x.sourceId ?? '')}` === key)
    if (prevIndex < 0) { list.push(entry); return }
    const prev = list[prevIndex]
    list[prevIndex] = {
      ...prev,
      ...entry,
      stacks: Math.max(Number(prev.stacks ?? 1), Number(entry.stacks ?? 1)),
      turns: entry.turns ?? prev.turns,
      mods: entry.mods?.length ? entry.mods : prev.mods,
    }
  }

  for (const e of attackEvents) {
    const payload = e.payload as any
    const targetId = e.targetId ?? payload.targetId ?? ''
    const sourceId = e.sourceId ?? payload.sourceId
    const targetUnit = targetId ? sim.roster.find(u => u.id === targetId) : undefined
    const targetName = targetUnit?.name ?? e.target ?? payload.targetName ?? 'Unknown'
    const sourceUnit = sourceId ? sim.roster.find(u => u.id === sourceId) : undefined
    const sourceName = sourceUnit?.name ?? e.source ?? (typeof payload.sourceName === 'string' ? payload.sourceName : undefined)

    switch (e.type) {
      case 'BUFF_APPLIED':
      case 'BUFF_STACKED':
      case 'BUFF_REFRESHED': {
        const isDebuff = payload.debuff === true
        const shieldAmount = payload.shield as number | undefined
        if (shieldAmount !== undefined) {
          const key = shieldKey(payload.id, targetId, shieldAmount)
          if (!explicitShieldKeys.has(key) && !emittedShieldKeys.has(key)) {
            emittedShieldKeys.add(key)
            summary.shields.push({
              id: payload.id as string,
              name: payload.name as string,
              targetId,
              targetName,
              amount: shieldAmount,
              sourceId,
              sourceName,
              appliedById: payload.appliedById,
              provenance: e.provenance,
            })
          }
        } else if (isDebuff) {
          upsertEffect(summary.debuffs, {
            id: payload.id as string,
            name: payload.name as string,
            targetId,
            targetName,
            stacks: (payload.stacks as number) ?? 1,
            maxStacks: payload.maxStacks as number | undefined,
            turns: (payload.turns as number) ?? Infinity,
            sourceId,
            sourceName,
            appliedById: payload.appliedById,
            provenance: e.provenance,
            mods: (payload.mods as Array<{ stat: string; value: number }>) ?? [],
          })
        } else {
          upsertEffect(summary.buffs, {
            id: payload.id as string,
            name: payload.name as string,
            targetId,
            targetName,
            stacks: (payload.stacks as number) ?? 1,
            maxStacks: payload.maxStacks as number | undefined,
            turns: (payload.turns as number) ?? Infinity,
            sourceId,
            sourceName,
            appliedById: payload.appliedById,
            provenance: e.provenance,
            mods: (payload.mods as Array<{ stat: string; value: number }>) ?? [],
          })
        }
        break
      }
      case 'DEBUFF_APPLIED':
      case 'DEBUFF_STACKED':
      case 'DEBUFF_REFRESHED': {
        upsertEffect(summary.debuffs, {
          id: payload.id,
          name: payload.name,
          targetId,
          targetName,
          stacks: payload.stacks ?? 1,
          maxStacks: payload.maxStacks as number | undefined,
          turns: payload.turns ?? Infinity,
          sourceId,
          sourceName,
          appliedById: payload.appliedById,
          provenance: e.provenance,
          mods: payload.mods ?? [],
        })
        break
      }
      case 'DOT_APPLIED': {
        upsertEffect(summary.dots, {
          id: payload.id ?? payload.kind ?? 'dot',
          name: payload.name ?? payload.kind ?? e.source ?? 'DoT',
          targetId,
          targetName,
          element: payload.element ?? e.element ?? 'Physical',
          damage: payload.baseDmg ?? payload.damage ?? 0,
          turns: payload.turns ?? 0,
          stacks: payload.stacks ?? 1,
          sourceId,
          sourceName: sourceName ?? e.source ?? payload.sourceName,
          provenance: e.provenance,
        })
        break
      }
      case 'CONTROL_APPLIED': {
        summary.controls.push({
          id: payload.id ?? payload.kind ?? 'control',
          name: payload.name ?? payload.kind ?? 'Control',
          targetId,
          targetName,
          turns: payload.turns ?? 0,
          stacks: payload.stacks ?? 1,
          sourceId,
          sourceName: sourceName ?? e.source ?? payload.sourceName,
          provenance: e.provenance,
        })
        break
      }
      case 'DOT_TICK': {
        summary.ticks.push({
          id: payload.id ?? payload.kind ?? 'dot',
          name: payload.name ?? payload.kind ?? 'DoT',
          targetId,
          targetName,
          amount: payload.amount ?? 0,
          element: payload.element ?? e.element ?? 'Physical',
          sourceId,
          sourceName: sourceName ?? e.source ?? payload.sourceName,
          provenance: e.provenance,
        })
        break
      }
      case 'SHIELD_APPLIED': {
        const key = shieldKey(payload.id, targetId, payload.amount)
        if (!emittedShieldKeys.has(key)) {
          emittedShieldKeys.add(key)
          summary.shields.push({
            id: payload.id,
            name: payload.name,
            targetId,
            targetName,
            amount: payload.amount ?? 0,
            sourceId,
            sourceName,
            appliedById: payload.appliedById,
            provenance: e.provenance,
          })
        }
        break
      }
      case 'SHIELD_ABSORBED': {
        summary.shieldDamage.push({
          id: payload.id ?? 'shield',
          name: payload.name ?? 'Shield',
          targetId,
          targetName,
          amount: payload.amount ?? 0,
          incoming: payload.incoming ?? payload.amount ?? 0,
          remaining: payload.remaining ?? 0,
          sourceId,
          sourceName,
          provenance: e.provenance,
        })
        break
      }
      case 'HEAL_APPLIED': {
        summary.heals.push({
          id: payload.id,
          name: payload.name,
          targetId,
          targetName,
          amount: payload.amount ?? 0,
          requested: payload.requested ?? payload.amount ?? 0,
          applied: payload.applied ?? payload.amount ?? 0,
          sourceId,
          sourceName,
          provenance: e.provenance,
        })
        break
      }
      case 'ENERGY_GAIN': {
        summary.energyChanges.push({
          targetId,
          targetName,
          delta: Math.abs(Number(payload.n ?? payload.amount ?? 0) || 0),
          reason: payload.reason ?? 'energy_gain',
        })
        break
      }
      case 'ENERGY_LOSS': {
        // An Ultimate cost is emitted with the spender as `source` only; show that unit instead of "Unknown".
        summary.energyChanges.push({
          targetId,
          targetName: targetId ? targetName : (sourceName ?? targetName),
          delta: -Math.abs(payload.amount ?? 0),
          reason: payload.reason ?? 'energy_loss',
        })
        break
      }
      case 'SP_GAIN': {
        summary.spChanges.push({
          targetId,
          targetName,
          delta: Math.abs(payload.n ?? payload.amount ?? 0),
          reason: payload.reason ?? 'sp_gain',
        })
        break
      }
      case 'SP_LOSS': {
        summary.spChanges.push({
          targetId,
          targetName,
          delta: -Math.abs(payload.n ?? payload.amount ?? 0),
          reason: payload.reason ?? 'sp_loss',
        })
        break
      }
      case 'BREAK_DAMAGE':
      case 'SUPERBREAK': {
        const amount = Math.max(0, Number(payload.amount ?? 0) || 0)
        if (amount <= 0) break
        const superbreak = e.type === 'SUPERBREAK' || payload.bucket === 'superbreak'
        summary.breakDamage!.push({
          targetId,
          targetName,
          element: e.element ?? payload.element ?? 'Physical',
          amount,
          kind: superbreak ? 'superbreak' : 'break',
          label: String(payload.label ?? (superbreak ? 'Super Break' : 'Break DMG')),
          sourceId,
          sourceName,
        })
        break
      }
      case 'SECONDARY_BAR_EMPTIED': {
        summary.other.push({
          type: e.type,
          targetId,
          targetName,
          description: `${payload.name ?? payload.id ?? 'Exo-Toughness'} depleted — Break DMG ${Math.round(Number(payload.breakDamage ?? 0) || 0)}`,
        })
        break
      }
      case 'WEAKNESS_BREAK': {
        summary.breaks.push({
          targetId,
          targetName,
          element: payload.element ?? e.element ?? 'Physical',
          breakDamage: payload.breakDamage ?? payload.amount ?? 0,
        })
        break
      }
      case 'BUFF_EXPIRED':
      case 'DEBUFF_EXPIRED':
      case 'CONTROL_EXPIRED':
      case 'DISPELLED':
      case 'DOT_EXPIRED':
      case 'SHIELD_BROKEN': {
        const kind: CombatEffectSummary['removals'][number]['kind'] =
          e.type === 'DOT_EXPIRED' ? 'dot'
          : e.type === 'SHIELD_BROKEN' ? 'shield'
          : (e.type === 'DEBUFF_EXPIRED' || e.type === 'CONTROL_EXPIRED' || e.type === 'DISPELLED' || payload.debuff === true) ? 'debuff'
          : 'buff'
        summary.removals.push({
          kind,
          id: payload.id ?? payload.kind ?? '',
          name: payload.name ?? payload.kind ?? '',
          targetId,
          targetName,
          stacks: payload.stacks ?? 1,
          sourceId,
          sourceName,
          appliedById: payload.appliedById,
          provenance: e.provenance,
        })
        break
      }
      case 'NOTE':
        summary.other.push({
          type: e.type,
          targetId,
          targetName,
          description: e.raw || JSON.stringify(e.payload),
        })
        break
      default:
        if (e.type !== 'ACTION_START' && e.type !== 'ACTION_END' &&
            e.type !== 'HIT_START' && e.type !== 'HIT_END' && e.type !== 'DAMAGE_DEALT' &&
            e.type !== 'DAMAGE_CALCULATED') {
          summary.other.push({
            type: e.type,
            targetId: e.targetId ?? '',
            targetName: e.target ?? 'Unknown',
            description: JSON.stringify(e.payload),
          })
        }
    }
  }

  return summary
}

/**
 * Collects snapshots from a battle for historical replay.
 * Call this after battle completes with appropriate LogConfig.
 */
export function collectSnapshots(logger: { events: BattleEvent[] }): StateSnapshot[] {
  return logger.events
    .filter(e => e.type === 'STATE_SNAPSHOT' && e.payload.state)
    .map(e => e.payload.state as StateSnapshot)
}