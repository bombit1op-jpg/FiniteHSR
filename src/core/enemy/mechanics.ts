import type { Elem, Unit } from '../entities/Unit'
import type { AbilityType } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { EnemyMechanicsHost, EnemySpawnSpec } from '../battle/Capabilities'
import type { EnemyAbilityDefinition } from './ability'
import { executeEnemyAbility } from './ability'
import type { EnemyAIRuntime, EnemyBehavior, EnemyAI } from './ai'
import type { EnemyPassive } from './passive'
import type { HitFact } from '../combat/CombatFacts'
import type { EnemyPhaseDefinition, EnemyPhaseRuntime } from './phase'
import {
  evaluateEnemyPhase, filterPhaseAbilities, enemyPhaseRuntimeOf, requestEnemyHpPhase, flushEnemyHpPhases,
} from './phase'
import type { EnemyStateMachineDefinition, EnemyStateRuntime } from './state'
import { evaluateEnemyStates, forceEnemyState, stateAbilityFilter, stateRuntimeOf } from './state'
import { enemyHpBar } from './phase'
import { bindEnemyRuntime, EnemyRuntimeTable } from './runtime'
import { makeCountdown } from '../combat/Scheduled'
import type { EnemyDefenseRuntime, EnemyDefenseState } from './defense'
import {
  consumeEnemyBarrier, enemyControlImmune, enemyDelayImmune, enemyDefenseOf,
  enemyInvulnerable, enemyToughnessImmune, resetEnemyDefense, routeEnemyDamage,
} from './defense'
import type { EnemyCounterDef } from './counter'
import { counterFiredSeq, enterEnemyCounter, enemyCounterOf, markCounterFired, resetEnemyCounter } from './counter'
import { noteEnemyHitTaken } from './state'
import { fireEnemyCounter } from './ability'
import type { EnemyActionOrderLink } from './actionOrderLinks'
import { ENEMY_MECHANIC_REGISTRY } from './mechanicRegistry'
import { enemyBehavior } from './behaviorRegistry'
import { enemyRuntimeOf, isAbilityReady, resetEnemyActionOrder } from './ai'
import { getVariant } from './registry'
import { chooseEnemyAction } from './ai'

/** Shared-HP semantics.
 *  - `pool`: one canonical HP bar owned by the whole group; every member mirrors the pool value
 *    and the group dies together when the pool reaches 0 (The Past, Present, and Eternal Show).
 *  - `linked`: each member keeps its own HP bar, but every HP loss is mirrored onto the rest
 *    (Pride of the Monkey Pack / Banacademic Office). */
export type SharedHpMode = 'pool' | 'linked'

export interface SharedHpGroupDefinition {
  id: string
  mode: SharedHpMode
  /** display label for phase cards / logs (pool groups) */
  label?: string
  members: RegExp
}

/** Central registry of shared-HP formations. Engine code only reads this structure; individual
 *  enemy profiles never declare or link their groups by hand. */
export const ENEMY_SHARED_HP_GROUPS: readonly SharedHpGroupDefinition[] = [
  {
    id: 'order_show',
    mode: 'pool',
    label: 'The Past, Present, and Eternal Show',
    members: /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords"|The Past, Present, and Eternal Show)/,
  },
  { id: 'blaznana_pack', mode: 'linked', members: /Blaznana|Banacademic/ },
  { id: 'ecliptic_inner_shadow', mode: 'linked', members: /Ecliptic Inner Beast|Shadow of "Feixiao"/ },
  { id: 'sanerot_composite', mode: 'linked', members: /Nebula Devourer|Planeshred Claws|Worldpurge Tail|Hellcharred Shadow General|Sanerot Hearteater/ },
  { id: 'asat_faces', mode: 'linked', members: /^Lord of Saṃvartasthāyi, Asat Pramad/ },
]

export interface SharedHpPoolState {
  id: string
  mode: SharedHpMode
  label?: string
  hp: number
  maxHp: number
  memberIds: string[]
}

/** Unified descriptor of every mechanic an enemy can carry, resolved from the central
 *  registries (behavior profile, defense registry, shared-HP group, action-order link). */
export interface EnemyMechanicProfile {
  name: string
  behavior?: EnemyBehavior
  abilities: readonly EnemyAbilityDefinition[]
  ai?: EnemyAI
  phases: readonly EnemyPhaseDefinition[]
  states?: EnemyStateMachineDefinition
  passive?: EnemyPassive
  onCountdownEnd?: (sim: SimApi, owner: Unit) => void
  actionsPerTurn?: number
  defense: EnemyDefenseState
  counter?: EnemyCounterDef
  sharedHp?: SharedHpGroupDefinition
  actionOrderLink?: EnemyActionOrderLink
}

export interface EnemyActionOrderInfo {
  link?: EnemyActionOrderLink
  /** link looked up by the exact display name (the verified-gate uses this one) */
  exactLink?: EnemyActionOrderLink
  order?: string[]
  aliothSkills: Array<{ name: string; skillId?: string; type?: string }>
}

/** Normalize an Alioth skill name / engine ability name for chain matching. */
function normalizedSkillName(s: string): string {
  return String(s)
    .replace(/&amp;/g, 'and')
    .replace(/&#39;|'/g, '')
    .replace(/<[^>]*>/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export interface EnemyFormationMember {
  name: string
  spd: number
  toughness: number
  weaknesses: readonly Elem[]
}

/** Encounter composition where one raw composite card represents several member units. */
export interface EnemyFormationDefinition {
  composite: string
  sharedHpGroup: string
  members: readonly EnemyFormationMember[]
}

export const ENEMY_FORMATIONS: readonly EnemyFormationDefinition[] = [
  {
    composite: 'The Past, Present, and Eternal Show',
    sharedHpGroup: 'order_show',
    members: [
      { name: '"Present Inebriated in Revelry"', spd: 145.2, toughness: 180, weaknesses: ['Physical', 'Fire', 'Imaginary'] },
      { name: '"Tomorrow in Harmonious Chords"', spd: 118.8, toughness: 240, weaknesses: ['Physical', 'Fire', 'Lightning'] },
      { name: '"Past Confined and Caged"', spd: 118.8, toughness: 180, weaknesses: ['Fire', 'Lightning', 'Imaginary'] },
    ],
  },
]

/** Simulator-owned enemy mechanics structure. It resolves spawn-time group membership, owns the
 *  shared-HP pool runtime, and exposes the single path other systems use when HP changes. */
export class EnemyMechanics {
  /** simulator-owned runtime table (AI/phase/state/counter/defense/pending bars) */
  readonly runtime = new EnemyRuntimeTable()
  private readonly pools = new Map<string, SharedHpPoolState>()

  constructor(private readonly sim: EnemyMechanicsHost) {}

  private static bareName(name: string): string {
    return name.replace(/ #\d+$/, '')
  }

  private definitionOf(id: string | undefined): SharedHpGroupDefinition | undefined {
    return id ? ENEMY_SHARED_HP_GROUPS.find(d => d.id === id) : undefined
  }

  // ---------- unified mechanic profile / accessors ----------

  /** Behavior profile (abilities, AI, phases, states, passive, countdown hook) for a unit/name. */
  behaviorOf(unitOrName: Unit | string): EnemyBehavior | undefined {
    return enemyBehavior(typeof unitOrName === 'string' ? unitOrName : unitOrName.name)
  }

  passiveOf(unitOrName: Unit | string): EnemyPassive | undefined {
    return this.behaviorOf(unitOrName)?.passive
  }

  // ----- unified passive hook dispatchers (all engine hook sites call these) -----

  onSpawn(unit: Unit): void { this.passiveOf(unit)?.onSpawn?.(this.sim.kitApi, unit) }
  onBattleStart(unit: Unit): void { this.passiveOf(unit)?.onBattleStart?.(this.sim.kitApi, unit) }
  onHitTaken(unit: Unit, attacker: Unit, ability?: AbilityType, hit?: HitFact): void {
    this.passiveOf(unit)?.onHitTaken?.(this.sim.kitApi, unit, attacker, ability, hit)
    for (const ally of this.sim.allies(unit.side)) {
      if (ally.id === unit.id || ally.dead) continue
      this.passiveOf(ally)?.onAllyHitTaken?.(this.sim.kitApi, ally, unit, attacker, ability, hit)
    }
  }
  onDotTaken(unit: Unit, attacker: Unit): void {
    this.passiveOf(unit)?.onDotTaken?.(this.sim.kitApi, unit, attacker)
  }
  onAhaInstant(unit: Unit): void { this.passiveOf(unit)?.onAhaInstant?.(this.sim.kitApi, unit) }
  onPlayerAbility(unit: Unit, actor: Unit, kind: string): void {
    this.passiveOf(unit)?.onPlayerAbility?.(this.sim.kitApi, unit, actor, kind)
  }
  onTargetAttacked(unit: Unit, attacker: Unit, target: Unit, kind?: AbilityType, hit?: HitFact): void {
    this.passiveOf(unit)?.onTargetAttacked?.(this.sim.kitApi, unit, attacker, target, kind, hit)
  }
  damageTakenMult(unit: Unit, attacker: Unit, kind?: string): number | undefined {
    return this.passiveOf(unit)?.damageTakenMult?.(this.sim.kitApi, unit, attacker, kind)
  }
  onBeforeAttack(unit: Unit, ability?: { id: string; name: string }): void {
    this.passiveOf(unit)?.onBeforeAttack?.(this.sim.kitApi, unit, ability)
  }
  onAfterAttack(unit: Unit, targets: Unit[], ability?: { id: string; name: string }): void {
    this.passiveOf(unit)?.onAfterAttack?.(this.sim.kitApi, unit, targets, ability)
  }
  onAllyAttack(unit: Unit, attacker: Unit, targets: Unit[], ability?: { id: string; name: string }): void {
    this.passiveOf(unit)?.onAllyAttack?.(this.sim.kitApi, unit, attacker, targets, ability)
  }
  onTurnStart(unit: Unit): void { this.passiveOf(unit)?.onTurnStart?.(this.sim.kitApi, unit) }
  onTurnEnd(unit: Unit): void { this.passiveOf(unit)?.onTurnEnd?.(this.sim.kitApi, unit) }
  onAnyActionEnd(actor: Unit): void {
    for (const u of this.sim.allies('enemy')) {
      if (u.dead) continue
      this.passiveOf(u)?.onAnyActionEnd?.(this.sim.kitApi, u, actor)
    }
  }
  onKilled(unit: Unit, killer: Unit): void { this.passiveOf(unit)?.onKilled?.(this.sim.kitApi, unit, killer) }
  onAllyDeath(unit: Unit, dead: Unit, killer?: Unit): void { this.passiveOf(unit)?.onAllyDeath?.(this.sim.kitApi, unit, dead, killer) }
  onPlayerDeath(unit: Unit, dead: Unit): void { this.passiveOf(unit)?.onPlayerDeath?.(this.sim.kitApi, unit, dead) }
  onBreak(unit: Unit, elem: Elem): void { this.passiveOf(unit)?.onBreak?.(this.sim.kitApi, unit, elem) }
  onToughnessBarDepleted(unit: Unit, elem: Elem, barIndex: number, bars: number): void {
    this.passiveOf(unit)?.onToughnessBarDepleted?.(this.sim.kitApi, unit, elem, barIndex, bars)
  }
  onAllyBreak(unit: Unit, ally: Unit, elem: Elem): void {
    this.passiveOf(unit)?.onAllyBreak?.(this.sim.kitApi, unit, ally, elem)
  }
  onRecover(unit: Unit): void { this.passiveOf(unit)?.onRecover?.(this.sim.kitApi, unit) }
  onAllyRecover(unit: Unit, ally: Unit): void {
    this.passiveOf(unit)?.onAllyRecover?.(this.sim.kitApi, unit, ally)
  }

  countdownEndOf(unitOrName: Unit | string): ((sim: SimApi, owner: Unit) => void) | undefined {
    return this.behaviorOf(unitOrName)?.onCountdownEnd
  }

  actionsPerTurnOf(unitOrName: Unit | string): number | undefined {
    return this.behaviorOf(unitOrName)?.actionsPerTurn
  }

  /** Single resolved profile combining every enemy mechanic registry for this unit. */
  profileOf(unit: Unit): EnemyMechanicProfile {
    const behavior = this.behaviorOf(unit)
    return {
      name: unit.name,
      behavior,
      abilities: behavior?.abilities ?? [],
      ai: behavior?.ai,
      phases: behavior?.phases ?? [],
      states: behavior?.states,
      passive: behavior?.passive,
      onCountdownEnd: behavior?.onCountdownEnd,
      actionsPerTurn: behavior?.actionsPerTurn,
      defense: enemyDefenseOf(unit).defense,
      counter: enemyCounterOf(unit),
      sharedHp: this.definitionOf(unit.sharedHp),
      actionOrderLink: this.enemyActionOrderOf(unit).link,
    }
  }

  /** Action-order chain + verified skill→ability link for a unit. */
  enemyActionOrderOf(actor: Unit): EnemyActionOrderInfo {
    const v = getVariant(actor.name) as any
    const links = ENEMY_MECHANIC_REGISTRY.actionOrderLinks
    const exactLink = links[actor.name]
    const link = exactLink ?? links[v?.baseName ?? '']
    const order: string[] | undefined = link?.order?.length ? link.order : v?.actionOrder
    const aliothSkills = Array.isArray(v?.aliothSkills) ? v.aliothSkills : []
    return { link, exactLink, order, aliothSkills }
  }

  // ---------- unified runtime actions (delegated to mechanic modules) ----------

  defenseOf(unit: Unit): EnemyDefenseRuntime {
    return enemyDefenseOf(unit)
  }

  resetDefense(unit: Unit): void {
    resetEnemyDefense(unit)
  }

  consumeBarrier(unit: Unit, opts?: { dot?: boolean }): void {
    consumeEnemyBarrier(this.sim, unit, opts)
  }

  invulnerable(unit: Unit): boolean {
    return enemyInvulnerable(unit)
  }

  toughnessImmune(unit: Unit): boolean {
    return enemyToughnessImmune(unit)
  }

  delayImmune(unit: Unit): boolean {
    return enemyDelayImmune(unit)
  }

  controlImmune(unit: Unit): boolean {
    return enemyControlImmune(unit)
  }

  /** Route incoming enemy HP damage through the unit's defense profile/links. */
  routeDamage(unit: Unit, incoming: number, seen?: Set<Unit>, opts?: { dot?: boolean }): number {
    return routeEnemyDamage(this.sim, unit, incoming, seen, opts)
  }

  /** Advance per-unit hit counters for state machines (called once per hit target). */
  noteHitTaken(unit: Unit): void {
    noteEnemyHitTaken(unit)
  }

  /** Fire a single-target counter ability if the target has an active Counter state. */
  fireCounter(target: Unit, attacker: Unit): void {
    fireEnemyCounter(this.sim.kitApi, target, attacker)
  }

  counterOf(unit: Unit): EnemyCounterDef | undefined {
    return enemyCounterOf(unit)
  }

  enterCounter(unit: Unit, def: EnemyCounterDef): void {
    enterEnemyCounter(unit, def)
  }

  resetCounter(unit: Unit): void {
    resetEnemyCounter(unit)
  }

  counterFiredSeq(unit: Unit): number {
    return counterFiredSeq(unit)
  }

  markCounterFired(unit: Unit, seq: number): void {
    markCounterFired(unit, seq)
  }

  /** Apply phase gating + state-machine gating before this enemy chooses its ability. */
  turnBehavior(unit: Unit, turn: number): EnemyBehavior | undefined {
    const behavior = this.behaviorOf(unit)
    if (!behavior) return undefined
    let active = behavior
    if (behavior.phases?.length) {
      const rt = this.evaluatePhase(unit, turn)
      active = { ...behavior, abilities: filterPhaseAbilities(behavior.abilities, behavior.phases, rt) }
    }
    if (active.states) {
      const srt = evaluateEnemyStates(this.sim.kitApi, this.sim.logger, unit, active.states, turn)
      active = { ...active, abilities: stateAbilityFilter(active.abilities, active.states, srt, unit.name) }
    }
    return active
  }

  evaluatePhase(unit: Unit, turn = 0): EnemyPhaseRuntime {
    const phases = this.behaviorOf(unit)?.phases
    if (!phases?.length) return enemyPhaseRuntimeOf(unit)
    return evaluateEnemyPhase(this.sim.kitApi, this.sim.logger, unit, phases, turn)
  }

  evaluateStates(unit: Unit, states: EnemyStateMachineDefinition, turn: number): EnemyStateRuntime {
    return evaluateEnemyStates(this.sim.kitApi, this.sim.logger, unit, states, turn)
  }

  stateRuntimeOf(unit: Unit, states: EnemyStateMachineDefinition): EnemyStateRuntime {
    return stateRuntimeOf(this.sim.kitApi, unit, states)
  }

  forceState(unit: Unit, machine: EnemyStateMachineDefinition, state: string): void {
    forceEnemyState(this.sim.kitApi, this.sim.logger, unit, machine, state)
  }

  /** Current boss HP bar index (1-based), shared by authored profile branches. */
  hpBar(unit: Unit): number {
    return enemyHpBar(unit)
  }

  /** Record the chosen ability and re-evaluate state transitions after it resolves. */
  executeAbility(unit: Unit, ability: EnemyAbilityDefinition, targets: Unit[]): void {
    executeEnemyAbility(this.sim.kitApi, unit, ability, targets)
  }

  /** Single enemy spawn entry point: normalizes the spawn through `Simulator.addEnemy`
   *  (runtime binding, shared-HP group membership, inline defense, wave dormancy). */
  spawn(spec: EnemySpawnSpec): Unit {
    return this.sim.addEnemy(spec)
  }

  /** Spawn an enemy-owned summon: joins the timeline at its own SPD, gets owner binding and
   *  exactly one complete SUMMON_CREATED event (same payload contract as registered summons). */
  spawnSummon(owner: Unit, spec: EnemySpawnSpec, extraPayload: Record<string, unknown> = {}): Unit {
    const spawned = this.spawn({ ...spec, stage: spec.stage ?? owner.stage })
    this.sim.rt(spawned).ownerId = owner.id
    spawned.av = this.sim.baseAv(spawned)
    const payload = {
      id: spawned.id, name: spawned.name, ownerId: owner.id, kind: 'summon', side: spawned.side,
      spd: Math.round(spawned.base.spd * 10) / 10, hp: spawned.hp, maxHp: spawned.maxHp,
      av: spawned.av, element: spawned.elem, rank: spec.rank ?? spawned.rank, ...extraPayload,
    }
    this.sim.logger.emit({
      type: 'SUMMON_CREATED', source: owner.name, sourceId: owner.id,
      target: spawned.name, targetId: spawned.id, ownerId: owner.id, payload,
    })
    this.sim.state.recordLogLine(`[${this.sim.avElapsed.toFixed(1)}] ${owner.name} summons ${spawned.name}`)
    return spawned
  }

  aiRuntimeOf(unit: Unit): EnemyAIRuntime {
    return enemyRuntimeOf(unit, this.runtime)
  }

  resetActionOrder(unit: Unit): void {
    resetEnemyActionOrder(unit, this.runtime)
  }

  /** Put an enemy-owned countdown on the Action Order; resolution invokes the owner's
   *  `onCountdownEnd` hook. One scheduling path for ability ops and authored callbacks. */
  scheduleCountdown(owner: Unit, name: string, spd: number, firstAdvancePct = 0): Unit {
    const sim = this.sim
    const rt = sim.rt(owner)
    const seq = ((rt.countdownSeq as number) ?? 0) + 1
    rt.countdownSeq = seq
    const timer = makeCountdown({ id: `cd_${owner.id}_${seq}`, name, side: owner.side, elem: owner.elem, spd })
    const trt = sim.rt(timer)
    trt.ownerId = owner.id
    trt.countdownOnEnd = (s: SimApi, o: Unit) => s.mechanics.countdownEndOf(o)?.(s, o)
    // registerUnit emits the single complete SUMMON_CREATED event for this timer.
    sim.registerUnit(timer)
    if (firstAdvancePct > 0) {
      if (!(timer.av > 0)) timer.av = sim.baseAv(timer)
      sim.advance(timer, firstAdvancePct)
    }
    return timer
  }

  requestEnemyHpPhase(unit: Unit): boolean {
    return requestEnemyHpPhase(unit)
  }

  flushEnemyHpPhases(): void {
    flushEnemyHpPhases(this.sim.kitApi, this.sim.logger)
  }

  afterEnemyAbility(unit: Unit, abilityId: string, turn: number): void {
    const states = this.behaviorOf(unit)?.states
    if (!states) return
    const srt = stateRuntimeOf(this.sim.kitApi, unit, states)
    srt.lastAbility = abilityId
    evaluateEnemyStates(this.sim.kitApi, this.sim.logger, unit, states, turn)
  }

  /** Pick the next ability from an explicitly verified action-order chain. */
  pickActionOrderAbility(actor: Unit, behavior: EnemyBehavior, rt: EnemyAIRuntime): EnemyAbilityDefinition | undefined {
    const { exactLink, link, order, aliothSkills } = this.enemyActionOrderOf(actor)
    if (!exactLink?.verified || !order?.length) return undefined
    const idToSkill = new Map(aliothSkills.map(s => [String(s.skillId ?? ''), s]))
    const explicit = link?.map ?? {}
    const mapped: EnemyAbilityDefinition[] = []
    for (const token of order) {
      const explicitId = explicit[token]
      if (explicitId) {
        const ab = behavior.abilities.find(a => a.id === explicitId)
        if (ab) { mapped.push(ab); continue }
      }
      const aliothName = idToSkill.get(token)?.name ?? token
      const t = normalizedSkillName(aliothName)
      if (!t) continue
      const ab = behavior.abilities.find(a => {
        const an = normalizedSkillName(a.name)
        return an === t || (t.length > 4 && (an.includes(t) || t.includes(an)))
      })
      if (ab) mapped.push(ab)
    }
    if (mapped.length < 2) return undefined
    for (let off = 0; off < mapped.length; off++) {
      const idx = (rt.actionIndex + off) % mapped.length
      const ab = mapped[idx]!
      if (isAbilityReady(this.sim.kitApi, rt, actor, ab)) {
        rt.actionIndex = (idx + 1) % mapped.length
        return ab
      }
    }
    return undefined
  }

  /** Single decision entry point: gated behavior → AI / action order → §55 telegraph. */
  chooseAction(unit: Unit, targetCount: number, behavior?: EnemyBehavior): ReturnType<typeof chooseEnemyAction> {
    const profile = behavior ?? this.behaviorOf(unit)
    return profile ? chooseEnemyAction(this.sim.kitApi, unit, targetCount, profile) : undefined
  }

  modeOf(unit: Unit): SharedHpMode {
    return this.definitionOf(unit.sharedHp)?.mode ?? 'linked'
  }

  isPool(unit: Unit): boolean {
    return this.modeOf(unit) === 'pool'
  }

  labelOf(unit: Unit): string {
    return this.definitionOf(unit.sharedHp)?.label ?? unit.sharedHp ?? unit.name
  }

  poolOf(unit: Unit): SharedHpPoolState | undefined {
    return unit.sharedHp ? this.pools.get(unit.sharedHp) : undefined
  }

  /** Bind one newly spawned enemy to any central shared-HP group. Matching is done against the
   *  central definition registry, including already-present roster members (late adds included). */
  /** Attach any unit to this simulator's runtime table. */
  bindUnit(unit: Unit): void {
    bindEnemyRuntime(unit, this.runtime)
  }

  /** Bind one newly spawned enemy to any central shared-HP group. Matching is done against the
   *  central definition registry, including already-present roster members (late adds included). */
  bind(unit: Unit): void {
    this.bindUnit(unit)
    if (unit.side !== 'enemy' || unit.kind !== 'enemy') return
    const bare = EnemyMechanics.bareName(unit.name)
    const def = ENEMY_SHARED_HP_GROUPS.find(d => d.members.test(bare))
    if (def) {
      const members = this.sim.roster.filter(u =>
        u.side === 'enemy' && u.kind === 'enemy' && def.members.test(EnemyMechanics.bareName(u.name)))
      for (const m of members) m.sharedHp = def.id
      this.ensurePool(def.id, members, def)
    } else if (unit.sharedHp) {
      const members = this.sim.roster.filter(u =>
        u.side === 'enemy' && u.kind === 'enemy' && u.sharedHp === unit.sharedHp)
      this.ensurePool(unit.sharedHp, members)
    }
    // Behavior-declared defense profiles are installed into the same runtime slot used by
    // registered defense profiles; registry entries override inline defaults.
    const inline = this.behaviorOf(unit)?.defense
    if (inline) {
      const rt = this.defenseOf(unit)
      const hadShield = rt.shield
      rt.defense = { ...inline, ...rt.defense }
      if (hadShield === 0 && inline.shield) rt.shield = inline.shield
    }
  }

  /** Re-resolve every group and reseed pool state from the living leader (battle start / wave
   *  transition after hp reset). */
  resetPools(): void {
    this.pools.clear()
    this.bindAll()
  }

  bindAll(): void {
    for (const def of ENEMY_SHARED_HP_GROUPS) {
      const members = this.sim.roster.filter(u =>
        u.side === 'enemy' && u.kind === 'enemy' && def.members.test(EnemyMechanics.bareName(u.name)))
      if (!members.length) continue
      for (const m of members) m.sharedHp = def.id
      this.ensurePool(def.id, members, def)
    }
    for (const u of [...this.sim.roster]) {
      if (u.side !== 'enemy' || u.kind !== 'enemy' || !u.sharedHp) continue
      this.ensurePool(u.sharedHp, this.groupMembers(u, false), this.definitionOf(u.sharedHp))
    }
  }

  private ensurePool(id: string, members: Unit[], def?: SharedHpGroupDefinition): SharedHpPoolState {
    const existing = this.pools.get(id)
    const mode = def?.mode ?? existing?.mode ?? 'linked'
    const alive = members.filter(m => !m.dead)
    const leader = alive[0] ?? members[0]
    const state: SharedHpPoolState = existing ?? {
      id,
      mode,
      label: def?.label,
      hp: leader?.hp ?? 0,
      maxHp: leader?.maxHp ?? 0,
      memberIds: members.map(m => m.id),
    }
    state.mode = mode
    state.label = def?.label ?? state.label
    state.memberIds = members.map(m => m.id)
    if (!existing) this.pools.set(id, state)
    // A pool is one HP bar: every living member displays the canonical value.
    if (mode === 'pool' && existing) {
      for (const m of alive) if (m.hp !== state.hp) m.hp = state.hp
    }
    return state
  }

  /** Bind an ad-hoc runtime shared-HP group (for dynamic summons not covered by name registry). */
  bindSharedGroup(id: string, members: Unit[], def?: Partial<SharedHpGroupDefinition>): void {
    const full: SharedHpGroupDefinition = { id, mode: def?.mode ?? 'linked', label: def?.label, members: def?.members ?? /^$/ }
    for (const m of members) m.sharedHp = id
    this.ensurePool(id, members, full)
  }

  /** living (default) or all enemy members of the same shared-HP group */
  groupMembers(unit: Unit, aliveOnly = true): Unit[] {
    if (!unit.sharedHp) return []
    return this.sim.roster.filter(u =>
      u.side === unit.side && u.kind === unit.kind && u.sharedHp === unit.sharedHp && (!aliveOnly || !u.dead))
  }

  /** Canonical update after a member's HP changed. `delta` is the signed change already applied
   *  to `target`: pool mode copies the single value to every member; linked mode mirrors losses
   *  onto the other members' own bars (legacy shared-damage groups). */
  syncSharedHp(target: Unit, delta = 0, source?: Unit): void {
    if (!target.sharedHp) return
    const members = this.groupMembers(target)
    if (this.isPool(target)) {
      const state = this.pools.get(target.sharedHp)
        ?? this.ensurePool(target.sharedHp, this.groupMembers(target, false), this.definitionOf(target.sharedHp))
      state.hp = target.hp
      if (target.maxHp > 0) state.maxHp = target.maxHp
      for (const m of members) {
        if (m !== target && m.hp !== target.hp) m.hp = target.hp
      }
      return
    }
    if (delta >= 0) return
    const loss = -delta
    for (const u of members) {
      if (u === target) continue
      const before = u.hp
      u.hp = Math.max(0, u.hp - loss)
      const lost = before - u.hp
      if (lost > 0) {
        this.sim.facts.record({ sourceId: source?.id ?? '', targetId: u.id, amount: lost, attackType: 'shared', element: u.elem, label: 'Shared HP' })
        this.sim.logger.emit({
          type: 'DAMAGE_DEALT', source: source?.name, target: u.name,
          sourceId: source?.id, targetId: u.id,
          payload: { amount: lost, sharedHp: target.sharedHp, hpAfter: u.hp, mirroredFrom: target.name },
        })
        this.sim.log(`${u.name} shares ${lost} DMG with ${target.name} (Shared HP)`)
      }
      if (u.side === 'enemy' && (u.elationDebt ?? 0) > 0 && u.hp > 0) this.sim.claimElationDebt(u, source)
      if (u.hp <= 0 && source) this.sim.kill(source, u)
    }
  }

  /** Reseed a pool-mode group after phase transition / explicit group reset. */
  seedPoolFromLeader(members: Unit[]): void {
    const leader = members.find(m => !m.dead) ?? members[0]
    if (!leader?.sharedHp || !this.isPool(leader)) return
    const state: SharedHpPoolState = {
      id: leader.sharedHp,
      mode: 'pool',
      label: this.definitionOf(leader.sharedHp)?.label,
      hp: leader.hp,
      maxHp: leader.maxHp,
      memberIds: members.map(m => m.id),
    }
    this.pools.set(leader.sharedHp, state)
    for (const m of members) if (!m.dead) m.hp = leader.hp
  }
}
