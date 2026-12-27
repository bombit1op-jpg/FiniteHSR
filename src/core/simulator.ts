import type { AbilityType, BaseStats, DmgType, Elem, GearConfig, Unit } from './entities/Unit'
import { isFieldUnit, isMemosprite } from './entities/Unit'
import type { Buff, DoT } from './effects/Buff'
import { eff, effCritDmgSource, effectHitRateOf, effectResOf, isDebuff, debuffResMult, type DebuffCategory } from './combat/StatResolver'
import { isElation, type CBStack } from './elation'
import { applyOverride, type TargetOverride } from './combat/TargetOverride'
import { type Action, type ActiveTerritory, type DotTriggerOpts, type HitOpts, type KitDef, type KitRuntime, type LossInterceptor, type LossKind, type SimApi, type TerritorySpec } from './kit'
import { baseAv as timelineBaseAv, advance as timelineAdvance, delay as timelineDelay, rescaleAv as timelineRescaleAv } from './timeline/Timeline'
import { abilityName as abilityDisplayName } from './abilityNames'
import { ActionQueue } from './timeline/ActionQueue'
import { TurnManager } from './battle/TurnManager'
import { BattleState } from './battle/BattleState'
import { BattleEngine } from './battle/BattleEngine'
import { DamagePipeline } from './combat/DamagePipeline'
import { EventBus } from './battle/EventBus'
import { TriggerQueue } from './battle/TriggerQueue'
import { Lifecycle } from './battle/Lifecycle'
import { BuffSystem } from './effects/BuffSystem'
import { DotSystem } from './effects/DotSystem'
import { CorrosionSystem } from './effects/Corrosion'
import { BreakResolver } from './combat/BreakResolver'
import type { ToughnessBarSpec } from './combat/ToughnessBars'
import { HealingPipeline } from './combat/HealingPipeline'
import { gainGlory } from './combat/Glory'
import { ResourceSystem } from './combat/ResourceSystem'
import { applyHpChange, type HpChangeKind, type HpChangeOpts } from './combat/HpChange'
import { isCrowdControlled, isCrowdControlBuff, isControlDot } from './combat/Control'
import { EnemyMechanics } from './enemy/mechanics'
import { DEFAULT_AVAILABILITY, type AvailabilityState } from './combat/Availability'
import { makeCountdown, type CountdownSpec } from './combat/Scheduled'
import { aggregateGear, bindGearAggregate, type GearAggregate } from './gear'
import type { BattleIO, BattleView } from './battle'
import { BattleLogger, type EventType, type LogConfig } from './battlelog'
import type { RulesSnapshot } from './battle/BattleRules'
import { EMPTY_PRECOMBAT, type PreCombatPlan } from './battle/PreCombat'

export interface SimConfig {
  cycles: number
  seed: number
  /** kitIds whose pre-fight Technique is activated at battle start. Order = activation order;
   *  a repeated kitId is an additional use (subject to the Technique's maxUses, default 1). */
  techniques?: string[]
  /** full battle log: level, filters and sink paths (§31-§42). Unset or level 0 = off. */
  log?: LogConfig
  aha?: boolean
}

export interface DamageAccount { total: number; bySkill: Record<string, number> }

/** one recorded buff application; used by debug-kits checks to verify transient buffs */
export interface BuffLogEntry {
  unitName: string
  av: number
  id: string
  name: string
  turns?: number
  maxStacks?: number
  stacks?: number
  shield?: number
  mods?: { stat: string; value: number }[]
  sourceId?: string
  appliedById?: string
}

export class Simulator implements SimApi {
  roster: Unit[] = []
  kits = new Map<string, KitDef>()
  runtimes = new Map<string, KitRuntime>()
  /** MoC seasonal ("Memory Turbulence") rule set attached by the endgame setup, if any */
  season?: import('./endgameSeason').SeasonDef
  seasonState: import('./endgameSeason').SeasonRuntime = { hits: 0, charge: 0 }
  activeTerritory?: ActiveTerritory
  /** battle state — av/wave/cycle, attack identity, actor/target, damage accounting (L87);
   *  all fields below are exposed through thin get/set accessors (see "BattleState accessors") */
  readonly state = new BattleState()
  private extraQueue: Array<{ u: Unit; allowUlt: boolean; opts?: { onStart?: () => void; onEnd?: () => void } }> = []
  /** Enemy Extra Actions queued by an ability; drained by TurnManager after the current action. */
  enemyExtraQueue: Unit[] = []
  /** Enemy Immediate Actions (phase transition): full normal turn at the current AV. */
  enemyImmediateQueue: Unit[] = []
  /** Aha Instant extras granted by an Ultimate (Yao Guang): they do not move Aha's main AV bar. */
  ahaExtraQueue: Array<{ fixedP: number; parentActionId?: string }> = []
  /** after-attack reactions deferred across a kit's mandatory follow-up (Ashveil Ultimate). */
  private afterAttackDefer = 0
  private deferredAfterAttack: Array<{
    attacker: Unit; target: Unit; dmgType: DmgType; dmg?: number; atkToughRed?: number
    abilityType?: AbilityType; memoSkill?: boolean; appliedDmg?: number
    elationSkillAttack?: boolean; preHitHp?: number
  }> = []
  /** current attack sequence number (for once-per-attack gates) */
  attackNo(): number { return this.state.attackSeq }
  /** current activation identity — stable across a mid-chain dmg-type switch, unlike attackNo() */
  attackAct(): string { return this.atkAct }
  /** Close the current attack so the next hit opens a new sequence (and activation id). The attack key is
   *  attacker|type|avElapsed, so two ACTIVATIONS of the same type inside one turn share one seq; for kits that
   *  re-activate an ability mid-turn this is the boundary. Netherwing pressing "Breath Scorches the Shadow" is the
   *  case in point: 1140702 lets it re-launch the ability, i.e. one attack per press. Multi-HIT attacks (one
   *  activation hitting several targets) must NOT call this.
   *  per-activation attack ids are opt-in per kit; other in-turn re-activations still share a seq. */
  newAttack(): void {
    this.state.atkKey = ''
    this.state.toughKey = ''
    this.resetAttackTough()
    this.state.actSeq++
  }
  /** Open a fresh attack identity for an attack that never enters the damage pipeline — the built-in
   *  enemy attack (`TurnManager.enemyHit`) fires ally-hit reactions but bypasses `hit`, so it must mint
   *  its own sequence here. Once-per-attack gates (`attackNo()`: Mortenax A1, Jingliu talent tally) then
   *  dedup within one enemy action instead of leaking a stale sequence across the whole battle. The
   *  logger's human attack grouping is untouched — an enemy default attack emits no HIT/DAMAGE events. */
  mintEnemyAttack(e: Unit): void {
    this.state.attackSeq++
    this.state.actSeq++
    this.state.atkKey = `${e.id}|enemy|${this.totalAv}`
    this.state.atkAct = `${e.id}|${this.state.actSeq}`
  }
  /** pressed ability currently being performed by `id`, or undefined off-turn (DamagePipeline
   *  falls back to deriving it from the hit's damage type). */
  pressedAbility(id: string): AbilityType | undefined { return this.pressedAbilityByUnit.get(id) }
  /** Metadata of the ability action currently open (approach frame), undefined off-action. */
  currentAbility(): import('./kit').AbilityView | undefined {
    const ctx = this.logger.getActionContext()
    if (!ctx) return undefined
    return { id: ctx.combatActionId, type: ctx.abilityType, name: ctx.abilityName, actorId: ctx.sourceId }
  }
  /** Stable identity of the current ability use (combatActionId, or the legacy attack fallback). */
  actionKey(): string {
    const ctx = this.logger.getActionContext()
    return ctx?.combatActionId ?? `${this.attackNo()}|${this.actSeq}`
  }
  private onceFallback = new Map<string, string>()
  /** One-shot gate per ability use. Uses the open action frame when present, else the legacy
   *  attack-seq scope (direct kit probes that never enter the turn loop). */
  oncePerAction(key: string): boolean {
    if (this.logger.getActionContext()) return this.logger.markOnce(key)
    const scope = `${this.attackNo()}|${this.actSeq}`
    if (this.onceFallback.get(key) === scope) return false
    this.onceFallback.set(key, scope)
    return true
  }
  private onceAttack = new Map<string, number>()
  /** One-shot gate per attack sequence (`attackNo()`), shared across all hits/targets of one attack. */
  oncePerAttack(key: string): boolean {
    const scope = this.attackNo()
    if (this.onceAttack.get(key) === scope) return false
    this.onceAttack.set(key, scope)
    return true
  }
  private attackScopes = new Map<string, { seq: number; set: Set<string> }>()
  attackSet(key: string): Set<string> {
    const seq = this.attackNo()
    let entry = this.attackScopes.get(key)
    if (!entry || entry.seq !== seq) {
      entry = { seq, set: new Set<string>() }
      this.attackScopes.set(key, entry)
    }
    return entry.set
  }
  oncePerAttackTarget(key: string, targetId: string): boolean {
    const set = this.attackSet(key)
    if (set.has(targetId)) return false
    set.add(targetId)
    return true
  }
  private onceActivation = new Map<string, string>()
  /** One-shot gate per activation (`attackAct()`), stable across a damage-type retype. */
  oncePerActivation(key: string): boolean {
    const scope = this.attackAct()
    if (this.onceActivation.get(key) === scope) return false
    this.onceActivation.set(key, scope)
    return true
  }
  private onceTurn = new Map<string, number>()
  /** One-shot gate per global battle turn (`battleTurn`). */
  oncePerTurn(key: string): boolean {
    const scope = this.battleTurn
    if (this.onceTurn.get(key) === scope) return false
    this.onceTurn.set(key, scope)
    return true
  }
  /** Open a follow-up attack action, run `fn`, and always close it. */
  runFollowUp(opts: Parameters<BattleLogger['startFollowUpAttack']>[1], fn: () => void): void {
    this.logger.startFollowUpAttack(this.logger.getActionContext()?.combatActionId, opts)
    try { fn() } finally { this.logger.endFollowUpAttack() }
  }
  /** Run a kit ability with its pressed-ability context set, so the damage pipeline can tag every
   *  hit it produces (even one retyped away from the ability). Save/restore so a nested perform of
   *  the same unit keeps the outer context. Always route engine ability execution through here. */
  performAbility(kit: KitDef, u: Unit, action: Action, ctx: KitRuntime): void {
    // §P5: a kit may intercept this action (Cerydra Coup de Main), which resolves the original first
    // and the paid copy itself, so the normal perform must not also run. Assist is a Skill here.
    if (this.events.resolveBeforeAction(u, action)) return
    // §P4: an Assist Skill consumes the actor's turn but is resolved by the provider kit (Himeko •
    // Nova). The engine tags every hook/log path as a Skill (canon "considered as using her Skill").
    if (action.kind === 'assist') {
      const provider = this.events.assistProviderFor(u)
      const prevA = this.pressedAbilityByUnit.get(u.id)
      const prevP = provider && provider.id !== u.id ? this.pressedAbilityByUnit.get(provider.id) : undefined
      this.pressedAbilityByUnit.set(u.id, 'skill')
      if (provider && provider.id !== u.id) this.pressedAbilityByUnit.set(provider.id, 'skill')
      try { this.events.runAssist(u) } finally {
        if (prevA === undefined) this.pressedAbilityByUnit.delete(u.id)
        else this.pressedAbilityByUnit.set(u.id, prevA)
        if (provider && provider.id !== u.id) {
          if (prevP === undefined) this.pressedAbilityByUnit.delete(provider.id)
          else this.pressedAbilityByUnit.set(provider.id, prevP)
        }
      }
      const skillAction: Action = { ...action, kind: 'skill' }
      if (!u.dead) this.events.fireAfterAbility(u, skillAction)
      if (provider && provider.id !== u.id && !provider.dead) {
        this.events.fireAfterAbility(provider, skillAction)
        this.fireGear('onAfterSkill', provider, this.skillGearTarget())
      }
      for (const e of this.allies('enemy')) this.mechanics.onPlayerAbility(e, u, 'skill')
      return
    }
    const prev = this.pressedAbilityByUnit.get(u.id)
    this.pressedAbilityByUnit.set(u.id, action.kind === 'enhance' ? 'basic' : action.kind)
    try {
      kit.perform(this, u, action, ctx)
      if (!u.dead) this.events.fireAfterAbility(u, action)
    }
    finally {
      if (prev === undefined) this.pressedAbilityByUnit.delete(u.id)
      else this.pressedAbilityByUnit.set(u.id, prev)
      if (action.kind === 'skill' || action.kind === 'ult') gainGlory(this, u)
      // Guardian Shadow "Ban": enemy behaviors may react to a player ability type (Basic/Skill).
      if (u.side === 'ally' && u.kind === 'char') {
        for (const e of this.allies('enemy')) {
          this.mechanics.onPlayerAbility(e, u, action.kind)
        }
      }
    }
  }
cfg: SimConfig
  /** §59 RulesSnapshot (frozen config digest) attached pre-battle by setupSim — replay identity
   *  without a run; undefined only for hand-rolled sims that skip `prepareBattle`. */
  rules?: RulesSnapshot
  /** §84.6.1 resolved pre-combat Technique plan (used vs surviving activations); set in
   *  initBattle before any Technique applies, so counters read the full use set. */
  preCombat: PreCombatPlan = EMPTY_PRECOMBAT
  /** §59 engine-owned encounter storage (PF score, AS counters, wave flags…) */
  encounterFlags: Record<string, unknown> = {}
  encounterResources: Record<string, number> = {}
  /** full battle log (§2-§42 of reference/hsr_log_format.txt). Off by default: with no `cfg.log`
   *  every emit is gated by one boolean, so an unconfigured sim pays nothing. */
  readonly logger: BattleLogger
  rngf: () => number
  private uid = 0
  /** depth of a free action (Cerydra Coup de Main copy): SP costs are no-ops while > 0. */
  private freeActionDepth = 0
  /** pressed-ability context per acting unit, set around `performAbility` and read by the damage
   *  pipeline to tag hits that belong to a specific ability even after a damage-type retype. */
  private pressedAbilityByUnit = new Map<string, AbilityType>()
  gearMap = new Map<string, GearAggregate>()
  /** manual decision provider, set only during startInteractive */
  io?: BattleIO

  readonly queue = new ActionQueue()
  /** §4.3 reaction queue — collects after-attack/break/ally-hit reactions and resolves them
   *  one-by-one (FIFO) instead of recursing; carries each reaction's attack identity. */
  readonly triggers = new TriggerQueue({
    read: () => ({ attackNo: this.attackNo(), attackAct: this.attackAct() }),
    write: (a) => { this.attackSeq = a.attackNo; this.atkAct = a.attackAct },
  })
  /** turn execution — who acts, what they do, how the turn unwinds (Simulator owns the state) */
  readonly turns = new TurnManager(this)
  /** battle flow — battle-start phase and the run loop (Simulator owns the state) */
  private engine = new BattleEngine(this)
  /** damage orchestration — hit sequencing, gear per-hit mods, toughness/break resolution */
  readonly dmg = new DamagePipeline(this)
  /** event dispatch — one battle fact fanned out to every kit/gear hook that listens for it */
  readonly events = new EventBus(this)
  /** unit lifecycle - damage bookkeeping, HP-loss redirect, death */
  readonly life = new Lifecycle(this)
  /** unified enemy mechanics - shared-HP groups/pools, spawn binding, group lifecycle */
  readonly mechanics = new EnemyMechanics(this)
  /** buff + debuff ownership — the single apply path and the single countdown path */
  readonly buffs = new BuffSystem(this)
  /** DoT ownership — the single apply path (DOT_APPLIED choke point) */
  readonly dots = new DotSystem(this)
  readonly corrosion = new CorrosionSystem(this)
  /** toughness + break state machine - break DMG resolves while the enemy is still intact */
  readonly breaks = new BreakResolver(this, this.dmg)
  /** healing — the one application path, OHB/IHB and MaxHP cap live there */
  readonly heal_ = new HealingPipeline(this)
  /** team resources — SP pool, per-turn SP counters, Energy regen (extracted from Simulator) */
  readonly res = new ResourceSystem(this)

  constructor(cfg: SimConfig) {
    this.cfg = cfg
    this.logger = new BattleLogger(this, cfg.log)
    let s = cfg.seed >>> 0
    this.rngf = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  }

  // ---------- BattleState accessors (L87) ----------
  // The fields live on `this.state`; these keep the SimApi surface and every
  // `sim.X` / `this.s.X` call site (kits, gear, engine files, debug scripts) unchanged.
  get avElapsed(): number { return this.state.avElapsed }
  set avElapsed(v: number) { this.state.avElapsed = v }
  /** cumulative battle length in AV (wave transitions rewind `avElapsed`, this never rewinds) */
  get totalAv(): number { return this.state.totalAv }
  set totalAv(v: number) { this.state.totalAv = v }
  get wave(): number { return this.state.wave }
  set wave(v: number) { this.state.wave = v }
  get waveCount(): number { return this.state.waveCount }
  set waveCount(v: number) { this.state.waveCount = v }
  get attackSeq(): number { return this.state.attackSeq }
  set attackSeq(v: number) { this.state.attackSeq = v }
  get actSeq(): number { return this.state.actSeq }
  set actSeq(v: number) { this.state.actSeq = v }
  get atkKey(): string { return this.state.atkKey }
  set atkKey(v: string) { this.state.atkKey = v }
  get atkAct(): string { return this.state.atkAct }
  set atkAct(v: string) { this.state.atkAct = v }
  get cycle(): number { return this.state.cycle }
  set cycle(v: number) { this.state.cycle = v }
  /** number of RNG rolls taken so far (§11/§42 determinism replay) */
  get rollCount(): number { return this.state.rollCount }
  set rollCount(v: number) { this.state.rollCount = v }
  get logLines(): string[] { return this.state.logLines }
  set logLines(v: string[]) { this.state.logLines = v }
  get accounts(): Map<string, DamageAccount> { return this.state.accounts }
  set accounts(v: Map<string, DamageAccount>) { this.state.accounts = v }
  get ownerDamage(): Map<string, number> { return this.state.ownerDamage }
  set ownerDamage(v: Map<string, number>) { this.state.ownerDamage = v }
  get ownerSkill(): Map<string, Map<string, number>> { return this.state.ownerSkill }
  set ownerSkill(v: Map<string, Map<string, number>>) { this.state.ownerSkill = v }
  get ownerAxis(): Map<string, Map<string, number>> { return this.state.ownerAxis }
  set ownerAxis(v: Map<string, Map<string, number>>) { this.state.ownerAxis = v }
  get ownerElem(): Map<string, Map<string, number>> { return this.state.ownerElem }
  set ownerElem(v: Map<string, Map<string, number>>) { this.state.ownerElem = v }
  get endReason(): string | undefined { return this.state.endReason }
  set endReason(v: string | undefined) { this.state.endReason = v }
  get forcedDefeat(): string | undefined { return this.state.forcedDefeat }
  set forcedDefeat(v: string | undefined) { this.state.forcedDefeat = v }
  /** encounter-defined defeat (e.g. all characters trapped by Morbid Dream). */
  forceDefeat(reason: string): void { this.state.forcedDefeat = reason }
  get lastHitTarget(): Unit | undefined { return this.state.lastHitTarget }
  set lastHitTarget(v: Unit | undefined) { this.state.lastHitTarget = v }
  get lastUltOutOfTurn(): boolean { return this.state.lastUltOutOfTurn }
  set lastUltOutOfTurn(v: boolean) { this.state.lastUltOutOfTurn = v }
  get pendingImmediate(): Set<string> { return this.state.pendingImmediate }
  set pendingImmediate(v: Set<string>) { this.state.pendingImmediate = v }
  get inBattleStart(): boolean { return this.state.inBattleStart }
  set inBattleStart(v: boolean) { this.state.inBattleStart = v }
  get punchline(): number { return this.state.punchline }
  set punchline(v: number) { this.state.punchline = v }
  private get _punchlinePeak(): number { return this.state._punchlinePeak }
  private set _punchlinePeak(v: number) { this.state._punchlinePeak = v }
  get currentActor(): Unit | undefined { return this.state.currentActor }
  set currentActor(v: Unit | undefined) { this.state.currentActor = v }
  get activeTurnActor(): Unit | undefined { return this.state.activeTurnActor }
  set activeTurnActor(v: Unit | undefined) { this.state.activeTurnActor = v }
  get ultDuringActor(): Unit | undefined { return this.state.ultDuringActor }
  set ultDuringActor(v: Unit | undefined) { this.state.ultDuringActor = v }
  /** pre-combat Technique caster — ally-target hooks during the technique have no turn actor */
  techniqueCaster?: Unit
  get toughRed(): number { return this.state.toughRed }
  set toughRed(v: number) { this.state.toughRed = v }
  get attackToughRed(): number { return this.state.attackToughRed }
  set attackToughRed(v: number) { this.state.attackToughRed = v }
  attackToughRedOf(target: Unit | string): number {
    const id = typeof target === 'string' ? target : target.id
    return this.state.attackToughByTarget[id] ?? 0
  }
  wasBrokenAtAttackStart(target: Unit | string): boolean | undefined {
    const id = typeof target === 'string' ? target : target.id
    return this.state.attackBrokenBefore[id]
  }
  recordAttackTough(targetId: string, red: number): void {
    if (red <= 0) return
    this.state.attackToughByTarget[targetId] = (this.state.attackToughByTarget[targetId] ?? 0) + red
  }
  noteAttackBrokenBefore(targetId: string, broken: boolean): void {
    if (!(targetId in this.state.attackBrokenBefore)) this.state.attackBrokenBefore[targetId] = broken
  }
  resetAttackTough(): void {
    this.state.attackToughRed = 0
    this.state.attackToughByTarget = {}
    this.state.attackBrokenBefore = {}
  }
  get toughKey(): string { return this.state.toughKey }
  set toughKey(v: string) { this.state.toughKey = v }
  get lastAbilityTarget(): Unit | 'team' | undefined { return this.state.lastAbilityTarget }
  set lastAbilityTarget(v: Unit | 'team' | undefined) { this.state.lastAbilityTarget = v }
  get buffLog(): BuffLogEntry[] { return this.state.buffLog }
  set buffLog(v: BuffLogEntry[]) { this.state.buffLog = v }
  /** global monotonic turn counter (increments for every unit's turn, incl. enemies) — cone once-per-turn gates (Time Waits) */
  get battleTurn(): number { return this.state.battleTurn }
  set battleTurn(v: number) { this.state.battleTurn = v }
  get turnCount(): Map<string, number> { return this.state.turnCount }
  set turnCount(v: Map<string, number>) { this.state.turnCount = v }
  /** forced-target / Taunt marks keyed by attacker id (see combat/TargetOverride) */
  get targetOverrides(): Map<string, TargetOverride> { return this.state.targetOverrides }
  set targetOverrides(v: Map<string, TargetOverride>) { this.state.targetOverrides = v }

  // ---------- SimApi ----------
  units(): Unit[] { return this.roster }
  allies(side: 'ally' | 'enemy' | 'neutral'): Unit[] { return this.roster.filter(u => u.side === side && !u.dead) }
  kitListeners(): Unit[] { return this.allies('ally').filter(u => u.kind === 'char' && !!u.kitId) }
  livingEnemiesOf(u: Unit): Unit[] {
    const pool = this.allies(u.side === 'ally' ? 'enemy' : 'ally')
    // Live Showdown: during Aha Instants, Elation Skills can only attack sub-field enemies.
    if (u.side === 'ally' && this.inAhaInstant && this.battlefieldOf.size > 0) {
      return pool.filter(a => isFieldUnit(a) && this.battlefieldOf.get(a.id) === 2)
    }
    return pool.filter(a => isFieldUnit(a) && this.sameBattlefield(u, a))
  }
  /** "Dual Battlefield" (tutorial): units on different battlefields cannot attack each other.
   *  Unassigned units (the default for every encounter) are always mutually reachable. */
  battlefieldOf = new Map<string, number>()
  sameBattlefield(a: Unit, b: Unit): boolean {
    const x = this.battlefieldOf.get(a.id)
    const y = this.battlefieldOf.get(b.id)
    return x === undefined || y === undefined || x === y
  }
  /** raw LCG output, in draw order — the 32-bit stream a seed reproduces exactly */
  rng(): number {
    const r = this.rngf()
    this.rollCount++
    // only the full RNG trace pays for the array append; below debug 7 the counter is enough
    if (this.logger.traceRng) this.logger.recordRng(r, this.rollCount)
    return r
  }
  /** §28 RNG helpers. Flat names, not `rng.int()` — our API is flat like `rng()` itself. Both
   *  consume exactly ONE roll, so call sites stay stream-compatible with the raw `rng()`.
   *  Semantics are deliberately identical to the `Math.floor(rng() * n)` they replace, empty
   *  array included (`arr[0]` -> undefined): a guard here would silently mask a real bug. */
  rngInt(n: number): number { return Math.floor(this.rng() * n) }
  rngPick<T>(arr: readonly T[]): T { return arr[Math.floor(this.rng() * arr.length)] }
  /** legacy line list — byte-compatible, consumed by debug-kits assertions and the UI.
   *  `evt` is the optional structured payload (§5): it feeds the combat/debug/JSONL views only.
   *  Without it the line still becomes a NOTE event (§13), so free text survives into the
   *  combat/debug/JSONL views instead of living only in `logLines`. */
  announceState(u: Unit, state: string, active: boolean): void {
    this.logger.emit({ type: 'STAT_CHANGED', source: u.name, sourceId: u.id, payload: { state, active } })
  }
  immediateAction(u: Unit): void {
    if (u.dead) return
    // Action Advance 100% ignores Action Delay: the next action's AV is 0, never a delayed value.
    if (this.currentActor?.id === u.id) {
      // Before ACTION_START the unit's current turn is still the "next action" and already sits at
      // AV 0, so the advance is consumed by that turn. Queueing it would add a second turn.
      if (!this.logger.getActionContext()) return
      // Inside an already-started action, the next action is a real later turn: land the advance
      // on it (an AV write now would be wiped by the end-of-turn rebase).
      const rt = this.rt(u)
      rt.pendingAdvancePct = Math.max(1, (rt.pendingAdvancePct as number) ?? 0)
      this.logger.emit({ type: 'ACTION_ADVANCE', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { pct: 1, av: 0 } })
      return
    }
    this.advance(u, 1.0)
  }
  log(msg: string, evt?: { type: EventType; source?: string; target?: string; sourceId?: string; targetId?: string; ownerId?: string; payload?: Record<string, unknown> }): void {
    this.logLines.push(`[${this.avElapsed.toFixed(1)}] ${msg}`)
    this.logger.emit(evt
      ? { type: evt.type, source: evt.source, target: evt.target, sourceId: evt.sourceId, targetId: evt.targetId, ownerId: evt.ownerId, payload: evt.payload, raw: msg }
      : { type: 'NOTE', payload: {}, raw: msg })
  }
  baseAv(u: Unit): number { return timelineBaseAv(u) }
  find(id: string): Unit | undefined { return this.roster.find(x => x.id === id && !x.dead) }
  activeTechniques(): readonly string[] { return this.cfg.techniques ?? [] }
  sp(): number { return this.res.sp() }
  private _maxSp = 5
  get maxSp(): number { return this._maxSp }
  /** Changing the cap (Sparkle / Rin / Archer / gear up or down) also clamps the shared pool. */
  set maxSp(v: number) {
    const next = Number.isFinite(v) ? Math.max(0, v) : 5
    this._maxSp = next
    if (this.res && this.res.pool > next) this.res.pool = next
  }
  /** gain/spend shared Punchline (team resource) */
  gainPunchline(n: number, source?: Unit | string): void {
    if (!Number.isFinite(n) || n === 0) return
    const before = this.punchline
    const after = Math.max(0, before + n)
    const delta = after - before
    if (delta === 0) return
    this.punchline = after
    if (after > this._punchlinePeak) this._punchlinePeak = after
    if (this.logger.on) {
      const from = source ?? this.currentActor
      this.logger.emit({
        type: 'RESOURCE_CHANGED',
        source: typeof from === 'string' ? from : from?.name,
        sourceId: typeof from === 'string' ? undefined : from?.id,
        payload: { resource: 'Punchline', action: delta > 0 ? 'gain' : 'spend', amount: Math.abs(delta), total: after },
      })
    }
    for (const u of this.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.kits.get(u.kitId)?.onPunchlineChange?.(this, u, delta, before, after, this.rt(u))
    }
    if (delta > 0 && !this.aha && this.cfg.aha !== false) this.addAha()
  }
  /** current shared Punchline pool */
  punchlinePool(): number { return this.ahaFixedP ?? this.punchline }
  /** true while Aeon ★ Aha holds the Faces of Elation state (Path of Elation ascended) */
  elationAscended(): boolean {
    const a = this.roster.find(u => u.side === 'ally' && u.kind === 'char' && !u.dead && u.kitId === 'aeon_aha')
    return !!a && (((this.rt(a).faces as number) ?? 0) > 0)
  }
  /** broadcast the current Path of Elation ascension state to every living ally char kit */
  refreshElationAscension(): void {
    const active = this.elationAscended()
    for (const u of this.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.kits.get(u.kitId)?.onElationAscension?.(this, u, active, this.rt(u))
    }
  }
  /** highest the shared pool reached this battle */
  punchlinePeak(): number { return this._punchlinePeak }

  /** the Aha battle-event unit (added when the team has an Elation char, or setup.aha) */
  aha?: Unit
  ahaFixedP?: number
  /** true for the duration of an Aha Instant (Live Showdown Elation-Skill target rule). */
  inAhaInstant = false

  /** Certified Banger total = sum of the character's cached-Punchline states */
  cbOf(u: Unit): number {
    const arr = this.rt(u).cbStacks as CBStack[] | undefined
    if (!arr) return 0
    return arr.reduce((a, s) => a + s.pts, 0)
  }
  /** grant one Certified Banger state (2 turns by default, tracked independently; summed with others) */
  addCb(u: Unit, pts: number, turns = 2): void {
    const grant = Math.round(pts)
    if (grant <= 0) return
    const grantedTurns = turns + (this.kits.get(u.kitId ?? '')?.cbDurationBonus ?? 0)
    const arr = (this.rt(u).cbStacks as CBStack[] | undefined) ?? []
    arr.push({ pts: grant, turns: grantedTurns })
    this.rt(u).cbStacks = arr
    const total = this.cbOf(u)
    const raw = `${u.name} gains Certified Banger (${grant} pts, ${grantedTurns} turns) — total ${total}`
    this.log(raw)
    this.logger.emit({ type: 'RESOURCE_CHANGED', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { resource: 'Certified Banger', action: 'gain', amount: pts, total, turns: grantedTurns, stacks: arr.length }, raw })
    if (u.side === 'ally' && u.kind === 'char') {
      for (const listener of this.kitListeners()) {
        const kit = this.kits.get(listener.kitId!)
        kit?.onCbGain?.(this, u, pts, this.rt(listener))
      }
    }
  }
  /** remove up to `pts` cached Certified Banger — for temporary grants (Pearl's extra turn). */
  removeCb(u: Unit, pts: number): void {
    if (pts <= 0) return
    const arr = (this.rt(u).cbStacks as CBStack[] | undefined) ?? []
    let left = pts
    for (let i = arr.length - 1; i >= 0 && left > 0; i--) {
      const take = Math.min(arr[i].pts, left)
      arr[i].pts -= take
      left -= take
      if (arr[i].pts <= 1e-9) arr.splice(i, 1)
    }
    this.rt(u).cbStacks = arr
    const removed = pts - left
    if (removed <= 0) return
    const total = this.cbOf(u)
    const raw = `${u.name}'s temporary Certified Banger removed (${removed} pts) — total ${total}`
    this.log(raw)
    this.logger.emit({ type: 'RESOURCE_CHANGED', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { resource: 'Certified Banger', action: 'lose', amount: removed, total, stacks: arr.length }, raw })
  }
  gainSp(n: number): void { this.res.gain(n) }
  /** combatActionIds whose action consumed SP (Yao Guang Great Boon's "SP-consuming attack"). */
  private spentSpActions = new Set<string>()
  markSpSpentThisAction(): void {
    const id = this.logger.getActionContext()?.combatActionId
    if (id) this.spentSpActions.add(id)
  }
  spentSpThisAction(): boolean {
    const id = this.logger.getActionContext()?.combatActionId
    return !!id && this.spentSpActions.has(id)
  }
  notifyOdeApplied(target: Unit, odeName: string): void {
    this.kits.get(target.kitId ?? '')?.onOdeApplied?.(this, odeName, this.rt(target))
  }
  tryBeforeAction(actor: Unit, action: Action): boolean {
    return this.events.resolveBeforeAction(actor, action)
  }
  /** true while a free action (Cerydra Coup de Main copy) is resolving. */
  inFreeAction(): boolean { return this.freeActionDepth > 0 }
  spendSp(n: number): boolean { return this.inFreeAction() ? true : this.res.spend(n) }
  drainSp(n: number): void { this.res.drain(n) }
  spendEquivalentSp(n: number, resource: string): boolean {
    return this.inFreeAction() ? true : this.res.spendEquivalentSp(n, resource)
  }

  // see Lifecycle: account/interceptLoss/revive/kill are delegates kept for the SimApi; buff and DoT apply/expire delegate to BuffSystem/DotSystem
  // surface all 93 kits code against.
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void { this.life.account(who, skill, dmg, bucket, elem) }

  /** Summoner of a summon/timer: runtime `ownerId` is set by every kit before `registerUnit`
   *  (verified across all 17 call sites), so no extra parameter is needed at the call sites. */
  private summonerName(u: Unit): string | undefined {
    const oid = this.runtimes.get(u.id)?.ownerId
    return oid ? this.roster.find(x => x.id === oid)?.name : undefined
  }
  registerUnit(u: Unit): void {
    // §27 id-based identity: one id = one roster entry. A re-spawn of an already-present id
    // (kit re-summon without a prior despawn, or after a natural death that kits forgot to
    // clean up) retires the old instance first — SUMMON_DESPAWNED then SUMMON_CREATED, and the
    // old corpse never shadows the new unit in `find(id)` (first non-dead wins today).
    const prev = this.roster.findIndex(x => x.id === u.id)
    if (prev >= 0) this.unregisterUnit(u.id)
    this.roster.push(u); u.av = this.baseAv(u)
    this.mechanics.bindUnit(u)
    if (u.kind !== 'char') {
      const oid = this.runtimes.get(u.id)?.ownerId as string | undefined
      this.logger.emit({ type: 'SUMMON_CREATED', source: this.summonerName(u) ?? u.name, target: u.name, sourceId: oid, targetId: u.id, ownerId: oid, payload: { id: u.id, name: u.name, ownerId: oid, kind: u.kind, side: u.side, spd: Math.round(u.base.spd * 10) / 10, hp: u.hp, maxHp: u.maxHp, av: u.av, element: u.elem } })
    }
  }
  unregisterUnit(id: string, extraPayload?: Record<string, unknown>): void {
    const u = this.roster.find(x => x.id === id)
    if (u && u.kind !== 'char') {
      const oid = this.runtimes.get(u.id)?.ownerId as string | undefined
      const kind = u.side === 'enemy' && u.kind === 'enemy' && oid ? 'summon' : u.kind
      this.logger.emit({ type: 'SUMMON_DESPAWNED', source: this.summonerName(u) ?? u.name, target: u.name, sourceId: oid, targetId: u.id, ownerId: oid, payload: { kind, side: u.side, hp: u.hp, ...(extraPayload ?? {}) } })
    }
    this.roster = this.roster.filter(u => u.id !== id)
  }

  deployTerritory(u: Unit, spec: TerritorySpec): boolean {
    const active = this.activeTerritory
    if (active && active.id !== spec.id) {
      this.log(`${u.name}: ${spec.name} blocked — ${active.name} Territory is active`)
      return false
    }
    this.activeTerritory = { id: spec.id, name: spec.name, ownerId: u.id, onWaveStart: spec.onWaveStart }
    this.log(`${u.name} deploys Territory "${spec.name}"`)
    spec.apply()
    return true
  }
  clearTerritory(id?: string): void {
    const active = this.activeTerritory
    if (!active || (id !== undefined && id !== active.id)) return
    this.activeTerritory = undefined
    this.log(`${active.name} Territory ends`)
  }
  addBuff(u: Unit, b: Buff): void {
    this.buffs.add(u, b)
    // A debuff landing or being refreshed on an enemy feeds "when any unit inflicts a debuff"
    // listeners (Acheron talent). The receiver enforces its own once-per-ability gate.
    if (b.debuff === true && u.side === 'enemy' && !this.inBattleStart) {
      const src = (b.sourceId ? this.find(String(b.sourceId)) : undefined) ?? this.currentActor
      if (src && src.side === 'ally') this.fireDebuffInflict(src, u)
    }
  }
  /** the single DoT application path (DOT_APPLIED + CONTROL_APPLIED); kits must not push into
   *  `unit.dots` directly or the events go missing. */
  applyDot(target: Unit, dot: DoT): DoT {
    const applied = this.dots.apply(target, dot)
    if (target.side === 'enemy' && !this.inBattleStart) {
      const src = dot.sourceUnit ?? (dot.sourceId ? this.find(String(dot.sourceId)) : undefined) ?? this.currentActor
      if (src && src.side === 'ally') this.fireDebuffInflict(src, target)
    }
    return applied
  }
  applyOrRefreshDot(target: Unit, spec: import('./effects/Buff').DotApplySpec): DoT {
    const had = target.dots.some(d => d.kind === spec.kind)
    const dot = this.dots.applyOrRefresh(target, spec)
    if (!had && target.side === 'enemy' && !this.inBattleStart) {
      const src = spec.sourceUnit ?? this.currentActor
      if (src && src.side === 'ally') this.fireDebuffInflict(src, target)
    }
    return dot
  }
  dotSource(dot: DoT, fallback?: Unit): Unit {
    return this.dots.sourceOf(dot, fallback)
  }
  /** Deal triggered/detonated DoT damage. Attribution follows the DoT's applier
   *  (sourceUnit/sourceId), never the unit whose ability activated it. */
  triggerDot(target: Unit, dot: DoT, opts: DotTriggerOpts): number {
    const source = this.dotSource(dot, opts.activator ?? this.currentActor ?? target)
    const base: HitOpts = {
      type: 'dot',
      statValue: dot.baseDmg * (dot.stacks ?? 1) * ((source.kitId ? this.kits.get(source.kitId)?.dotDamageMult?.(this, source, target, dot, this.rt(source)) : undefined) ?? 1),
      mult: opts.frac,
      canCrit: false,
      defIgnore: dot.defIgnore,
      elem: dot.elem,
      label: opts.label,
      noSeq: true,
      fromDeadAttacker: true,
      dotKind: dot.kind,
      ...(opts.noDmgBoost ? { noDmgBoost: true } : {}),
    }
    const dealt = this.hit(source, target, opts.decorate ? opts.decorate(base) : base)
    if (dealt > 0) this.notifyDoTDamage(source, target, dot, dealt, 'trigger')
    return dealt
  }
  /** Broadcast one DoT damage instance to every living ally character kit. `via` distinguishes a
   *  turn-start tick from a triggered detonation/burst; legacy tick-only kits keep `onDoTTick`. */
  notifyDoTDamage(attacker: Unit, target: Unit, dot: DoT, dmg: number, via: 'tick' | 'trigger'): void {
    if (target.side !== 'enemy') return
    for (const a of this.roster) {
      if (a.dead || a.side !== 'ally' || a.kind !== 'char' || !a.kitId) continue
      const kit = this.kits.get(a.kitId)
      if (kit?.onDoTDamage) kit.onDoTDamage(this, attacker, target, dot, this.rt(a), a, dmg, via)
      else if (via === 'tick') kit?.onDoTTick?.(this, attacker, target, dot, this.rt(a), a, dmg)
    }
    const cg = this.gearMap.get(attacker.id)
    cg?.cone?.onDoTTick?.(this, attacker, target, dot, cg.coneSi)
  }
  removeDots(u: Unit, predicate: (dot: DoT) => boolean): number {
    const before = u.dots.length
    u.dots = u.dots.filter(d => !predicate(d))
    return before - u.dots.length
  }
  private fireDebuffInflict(source: Unit, target: Unit): void {
    for (const u of this.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.kits.get(u.kitId)?.onDebuffInflict?.(this, source, target, this.rt(u))
    }
  }
  removeBuff(u: Unit, id: string): void {
    const removed = u.buffs.filter(b => b.id === id)
    u.buffs = u.buffs.filter(b => b.id !== id)
    for (const b of removed) {
      this.kits.get(u.kitId!)?.onBuffRemoved?.(this, u, b, this.rt(u))
      this.fireAnyBuffRemoved(u, b)
    }
  }

  private fireAnyBuffRemoved(u: Unit, b: Buff): void {
    for (const a of this.roster) {
      if (a.dead || !a.kitId) continue
      this.kits.get(a.kitId)?.onAnyBuffRemoved?.(this, u, b, this.rt(a))
    }
  }
  hasBuff(u: Unit, id: string): boolean { return u.buffs.some(b => b.id === id) }
  /** §19 current mode + ability variants for a unit (kit-derived; default = all-normal) */
  availableAbilities(u: Unit): AvailabilityState {
    const kit = u.kitId ? this.kits.get(u.kitId) : undefined
    return kit?.availability?.(this, u, this.rt(u)) ?? DEFAULT_AVAILABILITY
  }
  ultConsumptionOf(u: Unit): 'energy' | 'none' | undefined {
    return u.kitId ? this.kits.get(u.kitId)?.ultConsumption : undefined
  }
  /** non-Energy Ultimate gauge (SD/Newbud/Coreflame/Aureus/Recollection/MMR) for logs/snapshots */
  ultResourceOf(u: Unit): { label: string; value: number; max: number } | undefined {
    const kit = u.kitId ? this.kits.get(u.kitId) : undefined
    return kit?.ultResource?.(this, u, this.rt(u))
  }
  /** §17 schedule a countdown entity owned by `owner` (see combat/Scheduled) */
  scheduleCountdown(owner: Unit, spec: CountdownSpec): Unit {
    const t = makeCountdown(spec)
    this.rt(t).ownerId = owner.id
    this.rt(t).countdownOnEnd = spec.onEnd
    this.registerUnit(t)
    return t
  }
  /** §25 apply a forced-target (Taunt) mark on `attacker` (see combat/TargetOverride); the
   *  taunter and the forced target are the same unit (`forced`) for current kits */
  addTargetOverride(attacker: Unit, forced: Unit, turns: number): void {
    this.targetOverrides.set(attacker.id, applyOverride(turns, forced.id, forced.id))
  }
  removeTargetOverride(attacker: Unit): void {
    this.targetOverrides.delete(attacker.id)
  }
  removeTargetOverridesFrom(sourceId: string): void {
    for (const [attackerId, override] of this.targetOverrides) {
      if (override.sourceId === sourceId) this.targetOverrides.delete(attackerId)
    }
  }

  /** remove the first removable debuff on u (Arlan E2, Sunday A6); emits DISPELLED + debug line.
   *  Debug identity: debuffs are Buffs tagged by isDebuff() (§12), so no separate removal queue. */
  dispel(u: Unit, by?: Unit): boolean {
    const i = u.buffs.findIndex(b => isDebuff(b) && !b.unremovable)
    if (i < 0) { this.log(`${u.name}: no debuff to dispel`); return false }
    const b = u.buffs[i]
    u.buffs.splice(i, 1)
    this.logger.emit({
      type: 'DISPELLED',
      source: by?.name ?? (b.sourceId ? this.find(b.sourceId)?.name : undefined),
      target: u.name,
      sourceId: by?.id ?? b.sourceId,
      targetId: u.id,
      payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, targetId: u.id },
      provenance: b.provenance,
    })
    this.log(`${u.name} dispelled ${b.name}`)
    this.corrosion.onDispel(u, b, typeof b.payload === 'number' ? b.payload : 0)
    this.kits.get(u.kitId!)?.onBuffRemoved?.(this, u, b, this.rt(u))
    this.fireAnyBuffRemoved(u, b)
    return true
  }

  dispelAll(u: Unit, by?: Unit, max = Number.POSITIVE_INFINITY): number {
    let n = 0
    while (n < max && this.dispel(u, by)) n++
    return n
  }

  dispelAllies(by?: Unit, max = 1): number {
    let n = 0
    for (const a of this.allies('ally')) {
      if (a.kind !== 'char' || a.dead) continue
      n += this.dispelAll(a, by, max)
    }
    return n
  }

  /** remove every Crowd Control debuff on u (CC buffs + Freeze/Imprisonment/Entanglement DoTs)
   *  through the shared DISPELLED path. Leaves non-CC debuffs untouched. */
  dispelCrowdControl(u: Unit, by?: Unit): number {
    let n = 0
    const ccBuffs = u.buffs.filter(b => isDebuff(b) && !b.unremovable && isCrowdControlBuff(b))
    for (const b of ccBuffs) {
      const i = u.buffs.indexOf(b)
      if (i < 0) continue
      u.buffs.splice(i, 1)
      this.logger.emit({
        type: 'DISPELLED',
        source: by?.name ?? (b.sourceId ? this.find(b.sourceId)?.name : undefined),
        target: u.name,
        sourceId: by?.id ?? b.sourceId,
        targetId: u.id,
        payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, targetId: u.id },
        provenance: b.provenance,
      })
      this.log(`${u.name} dispelled ${b.name}`)
      this.corrosion.onDispel(u, b, typeof b.payload === 'number' ? b.payload : 0)
      this.kits.get(u.kitId!)?.onBuffRemoved?.(this, u, b, this.rt(u))
      this.fireAnyBuffRemoved(u, b)
      n++
    }
    const ccDots = u.dots.filter(isControlDot)
    if (ccDots.length) {
      this.removeDots(u, isControlDot)
      for (const d of ccDots) {
        this.logger.emit({
          type: 'DISPELLED',
          source: by?.name ?? (d.sourceId ? this.find(d.sourceId)?.name : undefined),
          target: u.name,
          sourceId: by?.id ?? d.sourceId,
          targetId: u.id,
          payload: { id: d.kind.toLowerCase(), name: d.kind, kind: d.kind, turns: d.turns, stacks: d.stacks ?? 1, targetId: u.id },
          provenance: d.provenance,
        })
        this.log(`${u.name} dispelled ${d.kind}`)
        n++
      }
    }
    return n
  }

  advance(u: Unit, pct: number): void {
    // 140803 Khaslana's Extra Turn: action advance on Phainon/Khaslana advances the
    // transformed countdown unit instead (the first countdown tick / its extra turn).
    if (u.kind === 'char') {
      const kh = this.roster.find(v => !v.dead && v.kind === 'transformed' && String(this.rt(v).ownerId ?? '') === u.id)
      if (kh) u = kh
    }
    timelineAdvance(u, pct)
    this.logger.emit({ type: 'ACTION_ADVANCE', source: this.currentActor?.name ?? u.name, target: u.name, sourceId: this.currentActor?.id ?? u.id, targetId: u.id, payload: { pct, av: u.av } })
  }
  delay(u: Unit, pct: number): void {
    // §58 delay-immune enemies: the delay command is a no-op (no ACTION_DELAY / AV change), one
    // NOTE so it stays observable. Data-driven: only registered `delayImmune` profiles opt in.
    if (u.side === 'enemy' && this.mechanics.delayImmune(u)) {
      this.log(`${u.name} is immune to Action Delay (delay-immune)`)
      return
    }
    timelineDelay(u, pct); this.logger.emit({ type: 'ACTION_DELAY', source: this.currentActor?.name ?? u.name, target: u.name, sourceId: this.currentActor?.id ?? u.id, targetId: u.id, payload: { pct, av: u.av } })
  }
  /** spdNew is the new BASE spd (buffs are untouched by this call). See core/timeline/Timeline. */
  setSpeedDynamic(u: Unit, spdNew: number): void {
    const before = u.base.spd
    timelineRescaleAv(u, spdNew)
    this.logger.emit({ type: 'STAT_CHANGED', source: u.name, sourceId: u.id, payload: { stat: 'spdBase', from: before, to: spdNew } })
  }

  gainEnergy(u: Unit, base: number, reason?: string): void { this.res.gainEnergy(u, base, reason) }
  gainEnergyFlat(u: Unit, base: number): void { this.res.gainEnergyFlat(u, base) }
  gainEnergyRaw(u: Unit, amount: number): void { this.res.gainEnergyRaw(u, amount) }
  energyOverflow(u: Unit): number { return this.res.energyOverflow(u) }
  restoreEnergyOverflow(u: Unit): number { return this.res.restoreEnergyOverflow(u) }
  loseEnergy(u: Unit, base: number): void { this.res.loseEnergy(u, base) }

  heal(u: Unit, amount: number, src?: Unit): number { return this.heal_.apply(u, amount, src) }
  applyCorrosion(source: Unit, target: Unit, amount: number, abilityId?: string, abilityName?: string): void { this.corrosion.apply(source, target, amount, abilityId, abilityName) }
  restoreCorrosion(target: Unit, amount: number, src?: Unit): number { return this.corrosion.restore(target, amount, src) }

  /** §8 typed HP mutation for kit/gear cost/drain/redirect/set/restore semantics (pure: no hook/kill) */
  hpChange(target: Unit, delta: number, kind: HpChangeKind, opts?: HpChangeOpts): number {
    const applied = applyHpChange(target, delta, kind, opts)
    if (target.sharedHp) this.mechanics.syncSharedHp(target, applied)
    if (target.side === 'enemy' && (target.elationDebt ?? 0) > 0 && target.hp > 0) this.claimElationDebt(target)
    return applied
  }
  /** Elation Debt claims current HP inside the bottom debt portion; emits the true-DMG claim and kills at 0. */
  claimElationDebt(target: Unit, source?: Unit, blow?: DmgType): number {
    const debt = Math.max(0, Number(target.elationDebt ?? 0))
    if (debt <= 0 || target.dead || target.hp <= 0 || target.hp > debt) return 0
    const owner = source ?? this.roster.find(u => u.kind === 'char' && u.kitId === 'aeon_aha') ?? target
    const lost = target.hp
    applyHpChange(target, -lost, 'atrophy')
    if (target.sharedHp) this.mechanics.syncSharedHp(target, -lost, owner)
    this.logger.emit({
      type: 'DAMAGE_DEALT', source: owner.name, target: target.name, sourceId: owner.id, targetId: target.id, attackType: 'true',
      payload: { label: 'Elation Debt', amount: Math.round(lost), hpAfter: target.hp, maxHp: target.maxHp, first: true, last: true, debt: Math.round(debt) },
    })
    this.log(`Elation Debt claims the remaining ${Math.round(lost)} HP of ${target.name}`)
    if (target.hp <= 0) this.kill(owner, target, blow)
    return lost
  }
  loseHp(target: Unit, amount: number, kind: HpChangeKind = 'cost', opts?: HpChangeOpts): number {
    const lost = -this.hpChange(target, -Math.abs(amount), kind, opts)
    if (lost > 0) this.fireAllyHpLoss(target, lost)
    return lost
  }

  effBe(u: Unit): number { return eff(u).be }
  effCritDmg(u: Unit): number { return eff(u).critDmg }
  effCritDmgSource(u: Unit): number { return effCritDmgSource(u) }
  effAtk(u: Unit): number { return eff(u).atk }
  effDef(u: Unit): number { return eff(u).def }
  /** lowest HP-ratio living ally char (pearl heal target); undefined if none living */
  lowestHpAlly(u: Unit): Unit | undefined {
    let best: Unit | undefined
    let bestR = 2
    for (const a of this.allies(u.side)) {
      if (a.dead || a.hp <= 0) continue
      const r = a.maxHp > 0 ? a.hp / a.maxHp : 2
      if (r < bestR) { bestR = r; best = a }
    }
    return best
  }

immediateTurn(t: Unit): void {
    if (t.dead || t.kind !== 'char') return
    // previously auto-mode called takeTurn(t) here — a NESTED turn inside
    // the acting kit's perform (Robin advances all allies, Bronya/Sunday advance a target), which
    // recurses. Both modes now defer the same way: av=0 wins the next timeline slot.
    if (t.av <= 0) { this.log(`>> ${t.name} already queued/an acting — no re-advance`); return }
    this.currentActor = t
    t.av = 0
    if (this.io) this.pendingImmediate.add(t.id)
    this.log(`>> ${t.name} will act immediately`, { type: 'EXTRA_TURN', target: t.name, payload: { av: t.av } })
  }

// ---------- damage ----------
// see DamagePipeline: hit/hitSplit/hitAoe/hitBlast/hitRandom/applyToughness/applyBreakDebuff/
// superBreak/applyTargetBreak are delegates kept for the SimApi surface all 93 kits code against.
  hit(attacker: Unit, target: Unit, o: HitOpts, scope?: 'single' | 'blast' | 'aoe' | 'random'): number { return this.dmg.hit(attacker, target, o, scope) }
  hitAoe(attacker: Unit, o: HitOpts): void { this.dmg.hitAoe(attacker, o) }
  hitBlast(attacker: Unit, primary: Unit, main: HitOpts, adj: HitOpts): void { this.dmg.hitBlast(attacker, primary, main, adj) }
  hitRandom(attacker: Unit, n: number, o: HitOpts, adjacentRatio?: number): number { return this.dmg.hitRandom(attacker, n, o, adjacentRatio) }
  applyToughness(attacker: Unit, target: Unit, elem: Elem, toughDmg: number, wbeBonus: number, pierceRatio?: number): void { this.breaks.applyToughness(attacker, target, elem, toughDmg, wbeBonus, pierceRatio) }
  applyFixedToughness(attacker: Unit, target: Unit, elem: Elem, toughDmg: number): void { this.breaks.applyFixedToughness(attacker, target, elem, toughDmg) }
  applyBreakDebuff(source: Unit, target: Unit, elem: Elem): void { this.breaks.applyBreakDebuff(source, target, elem) }

  /** Scripted Weakness Break with no break damage ("enters the Weakness Broken state"). */
  scriptedBreak(target: Unit, elem: Elem = target.elem): void {
    if (target.dead) return
    const was = target.broken
    target.toughness = 0
    target.broken = true
    this.logger.emit({
      type: 'WEAKNESS_BREAK', source: target.name, target: target.name, sourceId: target.id, targetId: target.id,
      element: elem, payload: { breakDamage: 0, scripted: true, toughness: 0, hpAfter: target.hp },
    })
    this.log(`>> ${target.name} enters the Weakness Broken state (scripted)`)
    if (!was && target.side === 'enemy') this.mechanics.onBreak(target, elem)
  }

  /** UI/snapshot view of exo-toughness bars on one enemy (legacy MoC bar + source-bound Fugue bar). */
  exoToughnessBars(target: Unit): Array<{ id: string; current: number; max: number; label: string; name?: string }> {
    const out: Array<{ id: string; current: number; max: number; label: string; name?: string }> = []
    if (target.exoToughness) {
      out.push({ id: 'exo', current: target.exoToughness.current, max: target.exoToughness.max, label: 'Exo-Toughness', name: 'Exo-Toughness' })
    } else if (target.exoToughnessPct !== undefined && !this.rt(target).exoConsumed && target.maxToughness > 0) {
      const max = Math.max(1, Math.round(target.maxToughness * target.exoToughnessPct))
      out.push({ id: 'exo', current: max, max, label: 'Exo-Toughness', name: 'Exo-Toughness' })
    }
    out.push(...this.breaks.bars.list(target))
    return out
  }
  /** Clear attack/action-applied debuffs and DoTs on an enemy during a phase transition; field auras
   *  (buffs with `field: true`, e.g. Zone marks) persist while their source condition holds. */
  dispelPhaseDebuffs(u: Unit): void {
    const kept: Buff[] = []
    for (const b of u.buffs) {
      if (!(isDebuff(b) && !b.field && !b.unremovable)) { kept.push(b); continue }
      this.logger.emit({
        type: 'DISPELLED', source: b.sourceId ? this.find(b.sourceId)?.name : undefined,
        target: u.name, sourceId: b.sourceId, targetId: u.id,
        payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, targetId: u.id, reason: 'phase_transition' },
        provenance: b.provenance,
      })
      this.log(`${u.name} phase transition dispelled ${b.name}`)
      this.corrosion.onDispel(u, b, typeof b.payload === 'number' ? b.payload : 0)
      this.kits.get(u.kitId!)?.onBuffRemoved?.(this, u, b, this.rt(u))
      this.fireAnyBuffRemoved(u, b)
    }
    u.buffs = kept
    for (const d of [...u.dots]) {
      this.logger.emit({
        type: 'DOT_EXPIRED', source: d.sourceId ? this.find(d.sourceId)?.name : undefined,
        target: u.name, sourceId: d.sourceId, targetId: u.id,
        payload: { id: d.kind.toLowerCase(), kind: d.kind, turns: 0, stacks: d.stacks ?? 1, sourceId: d.sourceId, targetId: u.id, reason: 'phase_transition' },
        provenance: d.provenance,
      })
    }
    u.dots = []
  }
  /** Phase transition: restore full Toughness (and exo/Cloudflame bars) without firing break-recovery
   *  hooks unless the enemy was actually Broken. */
  restoreToughnessForPhase(target: Unit): void {
    if (target.dead) return
    const wasBroken = target.broken
    this.breaks.refillToughness(target, wasBroken)
    target.broken = false
    this.log(`${target.name}: phase transition restores Toughness fully`)
  }
  fireEnemyPhaseChange(enemy: Unit): void {
    for (const a of this.roster) {
      if (a.dead || a.side !== 'ally' || a.kind !== 'char' || !a.kitId) continue
      this.kits.get(a.kitId)?.onEnemyPhaseChange?.(this, enemy, this.rt(a))
    }
  }
  /** Scripted "dispels Weakness Broken": restore the bar and clear the broken flag. */
  restoreToughness(target: Unit): void {
    if (target.dead) return
    this.breaks.refillToughness(target)
    target.broken = false
    this.log(`${target.name}: Weakness Broken dispelled — Toughness restored`)
  }

  /** Notify ally kits that an enemy just inflicted Crowd Control on an ally. */
  notifyEnemyCrowdControl(source: Unit, target: Unit): void {
    if (source.side !== 'enemy' || target.side !== 'ally' || target.kind !== 'char') return
    for (const u of this.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.kits.get(u.kitId)?.onEnemyCrowdControl?.(this, u, source, target, this.rt(u))
    }
  }
  applyDebuff(source: Unit, target: Unit, baseChance: number, applyFn: (roll: number, chance: number) => boolean | void | { landed: boolean; chance?: number }, name: string, kind?: DebuffCategory): void {
    if (target.dead) return
    if (source.side === 'enemy' && target.side === 'ally') {
      for (const u of this.roster) {
        if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
        if (this.kits.get(u.kitId)?.onDebuffIncoming?.(this, u, source, target, kind, this.rt(u))) return
      }
    }
    // one-shot debuff block carried by a buff (Lynx E2 Survival Response): consume it and resist
    const blocker = target.buffs.find(b => (b.debuffResist ?? 0) > 0)
    if (blocker) {
      blocker.debuffResist!--
      if (!blocker.debuffResist) delete blocker.debuffResist
      this.log(`${target.name} RESISTS ${name} (${blocker.name})`)
      this.kits.get(target.kitId!)?.onDebuffResisted?.(this, target, blocker, this.rt(target))
      return
    }
    const ehrTotal = effectHitRateOf(source)
    const res = effectResOf(target)
    const chance = baseChance * (1 + ehrTotal) * (1 - res) * debuffResMult(target, kind)
    const capped = Math.min(1, Math.max(0, chance))
    const roll = this.rng()
    if (roll >= capped) {
      this.log(`вњ• ${target.name} RESISTS ${name} (${Math.round(chance * 100)}% chance)`)
      return
    }
    // §58 control-immune: the roll is consumed (RNG stays deterministic), but the debuff cannot
    // land. BuffSystem.add would reject it silently and this function would still print "lands on".
    if (this.mechanics.controlImmune(target)) {
      this.log(`${target.name} is immune to ${name} (control-immune)`)
      return
    }
    const hadDef = target.buffs.some(b => b.mods.some(m => m.stat === 'defRed'))
    const ccBefore = isCrowdControlled(target)
    const result = applyFn(roll, chance)
    const gate = typeof result === 'object' && result !== null ? result : undefined
    if (result === false || gate?.landed === false) {
      const reported = typeof gate?.chance === 'number' ? gate.chance : chance
      this.log(`вњ• ${target.name} RESISTS ${name} (${Math.round(reported * 100)}% chance)`)
      return
    }
    this.log(`в—€ ${name} lands on ${target.name}`)
    if (!ccBefore && isCrowdControlled(target)) this.notifyEnemyCrowdControl(source, target)
    // wearer inflicted a NEW DEF-reduction -> smith Comburent re-trigger
    if (!hadDef && target.buffs.some(b => b.mods.some(m => m.stat === 'defRed')))
      this.gearMap.get(source.id)?.relicSets4?.forEach(s => s.onDefRedInflict?.(this, source))
    // wearer landed any debuff -> pioneer keystone double / etc.
    if (source.side === 'ally' && source.kind === 'char') {
      const sg = this.gearMap.get(source.id)
      sg?.relicSets4?.forEach(s => s.onDebuffInflict?.(this, source))
      sg?.cone?.onDebuffInflict?.(this, source, target, sg.coneSi)
    }
    // kit hook: ANY ally debuff lands -> Acheron talent (Slashed Dream +1, Crimson Knot +1)
    // battle-start debuffs are NOT ability-enclosed actions (#18) → no Acheron feed
    // enemy-inflicted debuffs (EnemyEffect 'debuff') are not "ally lands a debuff" → no feed
    if (source.side === 'ally' && !this.inBattleStart) this.fireDebuffInflict(source, target)
  }

  applyWeakness(source: Unit, target: Unit, elem: Elem, turns?: number): void {
    if (target.dead || target.side !== 'enemy') return
    const already = target.weaknesses.includes(elem)
    if (!already) {
      target.weaknesses.push(elem)
      this.log(`>> ${target.name} gains ${elem} weakness (${source.name})`)
      for (const u of this.roster) {
        if (u.dead || u.side !== 'ally' || u.kind !== 'char') continue
        const g = this.gearMap.get(u.id)
        g?.cone?.onWeaknessApply?.(this, u, source, target, g.coneSi)
        if (u.kitId) this.kits.get(u.kitId)?.onWeaknessApplied?.(this, source, target, elem, this.rt(u))
      }
    }
    // Only an implanted weakness can expire; an innate weakness stays permanent.
    if (turns !== undefined && Number.isFinite(turns) && turns > 0 && (!already || target.weaknessTimers?.[elem] !== undefined)) {
      target.weaknessTimers ??= {}
      target.weaknessTimers[elem] = Math.max(1, Math.round(turns))
    }
  }

  /** tick implanted Weakness durations at the end of the owner's turn */
  expireWeaknesses(u: Unit): void {
    if (u.side !== 'enemy' || !u.weaknessTimers) return
    for (const elem of Object.keys(u.weaknessTimers) as Elem[]) {
      const left = (u.weaknessTimers[elem] ?? 0) - 1
      if (left > 0) {
        u.weaknessTimers[elem] = left
        continue
      }
      delete u.weaknessTimers[elem]
      const idx = u.weaknesses.indexOf(elem)
      if (idx >= 0) u.weaknesses.splice(idx, 1)
      this.log(`>> ${u.name}'s implanted ${elem} Weakness expires`)
    }
    if (!Object.keys(u.weaknessTimers).length) delete u.weaknessTimers
  }

/** attach equipment: aggregates stats/mods and stores hooks */
  attachGear(u: Unit, cfg: GearConfig, extraBe?: number): GearAggregate {
    const bound = bindGearAggregate(aggregateGear(cfg, u.base, extraBe), u.id)
    for (const fn of bound.post) fn()
    this.gearMap.set(u.id, bound)
    return bound
  }

  gearOf(u: Unit): GearAggregate | undefined { return this.gearMap.get(u.id) }

  /**
   * Gear that applies to `u` as an ATTACKER. A buff-inheriting summon has no gear of its own,
   * and since it uses all of its wearer's buffs, the wearer's set bonuses apply to it too —
   * e.g. Valorous 4pc "after the wearer's FUA -> Ultimate DMG +36%" fires for a Numby Souldragon
   * FUA. Falls back to the owner's aggregate only for `sharesOwnerBuffs` units, so memosprites
   * (own stats, no wearer gear) are unaffected.
   */
  gearOfAttacker(u: Unit): GearAggregate | undefined {
    const own = this.gearMap.get(u.id)
    if (own) return own
    if (!u.sharesOwnerBuffs) return undefined
    return this.gearMap.get(String(this.rt(u).ownerId ?? ''))
  }


  ultCastOutOfTurn(): boolean { return this.lastUltOutOfTurn }

  // ---------- events ----------
  // dispatch lives in EventBus; these one-liners keep the SimApi surface kits/gear/probes code against
  fireSeasonBattleStart(): void { this.season?.onBattleStart?.(this, this.seasonState) }
  fireSeasonWave(): void { this.season?.onWaveStart?.(this, this.seasonState) }
  fireSeasonCycle(cycle: number): void { this.season?.onCycleStart?.(this, cycle, this.seasonState) }
  fireAttackEnd(attacker: Unit, totalDmg: number): void {
    for (const u of this.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.kits.get(u.kitId)?.onAttackEnd?.(this, attacker, totalDmg, this.rt(u))
    }
  }
  fireGear(kind: 'onAfterSkill' | 'onAfterUlt' | 'onKill', u: Unit, extra?: Unit, outOfTurn = false): void { this.events.fireGear(kind, u, extra, outOfTurn) }
  fireAfterAttack(attacker: Unit, target: Unit, dmgType: DmgType, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, memoSkill?: boolean, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number): void {
    if (this.afterAttackDefer > 0) {
      this.deferredAfterAttack.push({ attacker, target, dmgType, dmg, atkToughRed, abilityType, memoSkill, appliedDmg, elationSkillAttack, preHitHp })
      return
    }
    this.events.fireAfterAttack(attacker, target, dmgType, dmg, atkToughRed, abilityType, memoSkill, appliedDmg, elationSkillAttack, preHitHp)
  }
  beginAfterAttackDefer(): void { this.afterAttackDefer++ }
  endAfterAttackDefer(): void {
    if (this.afterAttackDefer > 0) this.afterAttackDefer--
    if (this.afterAttackDefer > 0) return
    const q = this.deferredAfterAttack
    this.deferredAfterAttack = []
    for (const a of q) this.events.fireAfterAttack(a.attacker, a.target, a.dmgType, a.dmg, a.atkToughRed, a.abilityType, a.memoSkill, a.appliedDmg, a.elationSkillAttack, a.preHitHp)
  }
  fireAdditionalDamage(attacker: Unit, target: Unit, dmg?: number, appliedDmg?: number): void { this.events.fireAdditionalDamage(attacker, target, dmg, appliedDmg) }
  fireElationSkill(u: Unit, identity?: string): void { this.events.fireElationSkill(u, identity) }
  /** Use another unit's Elation Skill once (TB Elation Ultimate), optionally with a fixed Punchline pool. */
  elationSkillOf(u: Unit, fixedPunchline?: number): void {
    const kit = u.kitId ? this.kits.get(u.kitId) : undefined
    if (!kit?.onAhaInstant) return
    const parent = this.logger.getActionContext()
    // The Elation Skill is its own action (and gets the `elationSkill` tag), even when it is
    // triggered inside another Ultimate (Trailblazer Elation "May the Trailblaze Fly You Starward").
    this.logger.turnStart(u.name, 'Elation Skill', {
      action: 'elationSkill',
      actionKind: 'elationSkill',
      extra: true,
      parentActionId: parent?.combatActionId,
      abilityName: 'Elation Skill',
    }, u.id)
    const prev = this.ahaFixedP
    this.ahaFixedP = fixedPunchline
    try { kit.onAhaInstant(this, u, this.rt(u)) } finally {
      this.ahaFixedP = prev
      this.logger.turnEnd(u.name, 'Elation Skill', u.id)
    }
  }
  fireAhaInstant(): void { this.events.fireAhaInstant() }
  fireAllyTurnStart(ally: Unit): void { this.events.fireAllyTurnStart(ally) }
  fireAfterAbility(actor: Unit, action: Action): void { if (!actor.dead) this.events.fireAfterAbility(actor, action) }
  fireAllyUlt(ally: Unit): void { this.events.fireAllyUlt(ally) }
  fireBreak(breaker: Unit, victim: Unit, dmg?: number): void { this.events.fireBreak(breaker, victim, dmg) }
  fireAllyHit(src: Unit, target: Unit, dmg: number): void { this.events.fireAllyHit(src, target, dmg) }
  fireAllyHpLoss(target: Unit, amt: number): void { this.events.fireAllyHpLoss(target, amt) }
  fireMemospriteSummon(u: Unit, summon?: Unit): void { this.events.fireMemospriteSummon(u, summon) }
  fireDemiurgeSkill(): void {
    for (const u of this.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.kits.get(u.kitId)?.onDemiurgeSkill?.(this, u, this.rt(u))
    }
  }
  fireMemospriteTurnStart(u: Unit): void { this.events.fireMemospriteTurnStart(u) }
  fireMemospriteDisappear(u: Unit): void { this.events.fireMemospriteDisappear(u) }
  fireWaveStart(): void { this.events.fireWaveStart() }
  fireWaveEnd(): void { this.events.fireWaveEnd() }
  fireCycle(kind: 'start' | 'end', cycle: number): void { this.events.fireCycle(kind, cycle) }
  fireFrozenTurn(u: Unit): void { this.events.fireFrozenTurn(u) }
  fireAllyActionEnd(actor: Unit): void { this.events.fireAllyActionEnd(actor) }
  fireAllyMemospriteTurnStart(summon: Unit): void { this.events.fireAllyMemospriteTurnStart(summon) }
  fireAllyMemospriteAct(summon: Unit): void { this.events.fireAllyMemospriteAct(summon) }
  fireBuffExpire(u: Unit, b: Buff): void { this.events.fireBuffExpire(u, b) }
  fireBuffApplied(u: Unit, b: Buff, src?: Unit): void { this.events.fireBuffApplied(u, b, src) }
  /** living enemies belonging to the current wave (later waves stay dead until spawned) */
  currentWaveEnemies(): Unit[] {
    return this.roster.filter(u => u.side === 'enemy' && !u.dead && (u.wave ?? 1) === this.wave)
  }

  /** Extra action without consuming a timeline slot. `queued` defers it to the current action end,
   *  matching the Ultimate/Extra Turn queue for Resurgence/Circuit/Qingque chains. */
  grantExtraTurn(u: Unit, allowUlt = false, queued = false, opts?: { onStart?: () => void; onEnd?: () => void }): void {
    // No living enemies left (wave cleared): an ally Extra Turn would be a no-op card.
    if (u.side === 'ally' && !this.livingEnemiesOf(u).length) return
    if (queued) {
      this.extraQueue.push({ u, allowUlt, opts })
      return
    }
    if (u.dead) {
      this.cancelExtraTurn(u, 'unit_dead')
      return
    }
    const ctx = this.rt(u)
    const prevActor = this.currentActor
    const prevInExtra = ctx.inExtraTurn === true
    let pushed = false
    try {
      this.currentActor = u
      ctx.inExtraTurn = true
      const kit = this.kits.get(u.kitId!)!
      const action = kit.decide(this, u, ctx)
      const parentActionId = this.logger.getActionContext()?.combatActionId
      const ids = this.logger.nextActionIds('extraTurn', parentActionId)
      const actionId = this.logger.beginAction()
      this.logger.pushActionContext({
        combatActionId: ids.combatActionId,
        attackId: ids.attackId,
        actionId,
        actionCategory: 'extraTurn',
        parentActionId: ids.parentActionId,
        provenance: { sourceKind: 'ability', abilityName: action.abilityName ?? 'Extra Turn', triggeredByUnitId: u.id, triggeredByUnitName: u.name },
        source: u.name,
        sourceId: u.id,
        abilityName: action.abilityName ?? 'Extra Turn',
      })
      pushed = true
      this.log(`>> ${u.name} gains an Extra Turn!`)
      this.logger.emit({
        type: 'EXTRA_TURN', target: u.name, targetId: u.id, sourceId: u.id,
        payload: {
          extra: true, ability: 'Extra Turn', action: action.kind,
          ...(action.abilityName ? { abilityName: action.abilityName } : {}),
          ...(action.abilityId ? { abilityId: action.abilityId } : {}),
        },
      })

      opts?.onStart?.()
      if (action.kind === 'ult') {
        this.performAbility(kit, u, allowUlt ? action : { kind: 'basic' }, ctx)
      } else if (!allowUlt || !this.turns.activateAllyUlt(u)) {
        this.performAbility(kit, u, action, ctx)
      }
      if (!u.dead) this.fireAllyMemospriteAct(u)
    } finally {
      try { opts?.onEnd?.() } finally {
        if (pushed) this.logger.popActionContext()
        this.currentActor = prevActor
        ctx.inExtraTurn = prevInExtra
      }
    }
  }

  /** Resolve queued Extra Turns at the end of the current action. */
  drainExtraTurns(): void {
    while (this.extraQueue.length) {
      const next = this.extraQueue.shift()!
      if (next.u.side === 'ally' && !this.livingEnemiesOf(next.u).length) continue
      this.grantExtraTurn(next.u, next.allowUlt, false, next.opts)
    }
  }

  /** Queue an extra Aha Instant with fixed Punchline (does not touch Aha's main AV). */
  grantAhaExtra(fixedP: number): void {
    if (!this.aha || this.aha.dead) return
    this.ahaExtraQueue.push({ fixedP, parentActionId: this.logger.getActionContext()?.combatActionId })
  }

  /** Queue a real enemy Extra Action; TurnManager runs it without touching AV. */
  queueEnemyExtraAction(u: Unit): void {
    if (u.dead || u.side !== 'enemy') return
    this.enemyExtraQueue.push(u)
    this.log(`${u.name} will act again [Extra Action queued]`)
  }

  private cancelExtraTurn(u: Unit, reason: string): void {
    const parentActionId = this.logger.getActionContext()?.combatActionId
    const ids = this.logger.nextActionIds('extraTurn', parentActionId)
    this.logger.emit({
      type: 'ACTION_CANCELLED',
      target: u.name,
      targetId: u.id,
      sourceId: u.id,
      combatActionId: ids.combatActionId,
      attackId: ids.attackId,
      parentActionId: ids.parentActionId,
      actionCategory: 'extraTurn',
      provenance: { sourceKind: 'ability', abilityName: 'Extra Turn', triggeredByUnitId: u.id, triggeredByUnitName: u.name },
      payload: { action: 'Extra Turn', actionKind: 'extraTurn', reason },
    })
    this.log(`>> ${u.name}'s Extra Turn cancelled (${reason})`)
  }

  /** target used by Skill `onAfterSkill` gear hooks (mirrors TurnManager.skillGearTarget). */
  private skillGearTarget(): Unit | undefined {
    const t = this.lastAbilityTarget
    if (t && t !== 'team') return t
    return this.lastHitTarget
  }

  /** Coup de Main original: the carrier's skill resolves FIRST and pays no SP/resource cost.
   *  The free copy is launched afterwards by `performActionCopy`, and that copy pays. */
  performCoupOriginal(u: Unit, action: Action): void {
    if (u.dead) return
    const kit = this.kits.get(u.kitId!)
    if (!kit) return
    const ctx = this.rt(u)
    const prev = ctx.coupOriginal === true
    ctx.coupOriginal = true
    this.freeActionDepth++
    try {
      this.performAbility(kit, u, action, ctx)
      if ((action.kind === 'skill' || action.kind === 'assist') && !u.dead) this.fireGear('onAfterSkill', u, this.skillGearTarget())
    } finally {
      this.freeActionDepth--
      ctx.coupOriginal = prev
    }
  }

  /** Coup de Main copy: its own `coupDeMain` card AFTER the original; it pays resources. */
  performActionCopy(u: Unit, action: Action, label = 'Coup de Main'): void {
    if (u.dead) return
    const kit = this.kits.get(u.kitId!)
    if (!kit) return
    const ctx = this.rt(u)
    const prevCopy = ctx.coupCopyAction === true
    const copiedName = action.abilityName ?? abilityDisplayName(u.kitId!, action.kind) ?? label
    const copyProvider = action.kind === 'assist' ? this.events.assistProviderFor(u) : undefined
    const copySource = copyProvider ?? u
    this.runFollowUp({
      source: copySource.name,
      sourceId: copySource.id,
      abilityName: copiedName,
      category: 'coupDeMain',
      provenance: { sourceKind: 'ability', abilityName: label, triggeredByUnitId: u.id, triggeredByUnitName: u.name },
    }, () => {
      ctx.coupCopyAction = true
      try {
        this.newAttack()
        this.performAbility(kit, u, action, ctx)
        if ((action.kind === 'skill' || action.kind === 'assist') && !u.dead) this.fireGear('onAfterSkill', u, this.skillGearTarget())
      } finally {
        ctx.coupCopyAction = prevCopy
      }
    })
    if (!u.dead) this.fireAllyMemospriteAct(u)
  }

/** §P5 re-issue an already-decided action as an Extra Turn, at the current timeline point.
 *  No further timeline action is granted (`av` untouched) and the kit-specific free-action
 *  semantics of `inExtraTurn` are deliberately NOT inherited — the re-issued action pays its own
 *  SP/energy. Callers must pass the action they intercepted. */
  releaseAsExtraTurn(u: Unit, action: Action): void {
    if (u.dead) {
      this.cancelExtraTurn(u, 'unit_dead')
      return
    }
    const ctx = this.rt(u)
    const kit = this.kits.get(u.kitId!)!
    const prevExtraRelease = ctx.extraRelease === true
    let pushed = false
    try {
      ctx.extraRelease = true
      const parentActionId = this.logger.getActionContext()?.combatActionId
      const ids = this.logger.nextActionIds('extraTurn', parentActionId)
      const actionId = this.logger.beginAction()
      // The card is the ORIGINAL copied ability, not a generic "Re-issued Action"/"Attack".
      const name = action.abilityName ?? 'Re-issued Action'
      this.logger.pushActionContext({
        combatActionId: ids.combatActionId,
        attackId: ids.attackId,
        actionId,
        actionCategory: 'extraTurn',
        parentActionId: ids.parentActionId,
        provenance: { sourceKind: 'ability', abilityName: name, triggeredByUnitId: u.id, triggeredByUnitName: u.name },
        source: u.name,
        sourceId: u.id,
        abilityName: name,
      })
      pushed = true
      this.logger.emit({ type: 'ACTION_START', source: u.name, sourceId: u.id, actionId, payload: { action: name, actionKind: 'extraTurn', extra: true, reissued: true } })
      this.logger.emit({ type: 'EXTRA_TURN', target: u.name, targetId: u.id, sourceId: u.id, payload: { extra: true, ability: name } })
      this.logger.emit({
        type: 'ABILITY_USED', source: u.name, sourceId: u.id,
        payload: { action: name, actionKind: 'extraTurn', extra: true, reissued: true },
      })

      this.newAttack()
      this.performAbility(kit, u, action, ctx)
      if (action.kind === 'skill' && !u.dead) this.fireGear('onAfterSkill', u, this.skillGearTarget())
    } finally {
      if (pushed) {
        this.logger.emit({ type: 'ACTION_END', source: u.name, sourceId: u.id, payload: { action: action.abilityName ?? 'Re-issued Action' } })
        this.logger.popActionContext()
      }
      ctx.extraRelease = prevExtraRelease
    }
    if (!u.dead) this.fireAllyMemospriteAct(u)
  }

  shieldMultOf(unitId: string): number {
    return this.gearMap.get(unitId)?.shieldMult ?? 0
  }

  superBreak(attacker: Unit, target: Unit, toughnessReduced: number, abilityMult: number): void { this.breaks.superBreak(attacker, target, toughnessReduced, abilityMult) }

  applyTargetBreak(attacker: Unit, target: Unit, amount: number, label: string, bucket = 'break'): number { return this.breaks.applyTargetBreak(attacker, target, amount, label, bucket) }
  /** refill a unit's toughness after Weakness Break recovery — the full intrinsic multi-layer stack,
   *  not just the current bar (a broken multi-layer enemy regenerates all layers). */
  refillToughness(u: Unit): void { this.breaks.refillToughness(u) }
  /** delegate for SimApi.registerExoBar — Exo toughness bar source registration (Fugue Cloudflame) */
  registerExoBar(owner: Unit, spec: ToughnessBarSpec): void { this.breaks.bars.register(owner, spec) }
  /** delegate for SimApi.clearExoBars — drop a source's exo bars (kit onUnitDeath cleanup) */
  clearExoBars(owner: Unit): void { this.breaks.bars.clear(owner.id) }

  kill(killer: Unit, victim: Unit, blow?: DmgType): void { this.life.kill(killer, victim, blow) }

  revive(target: Unit, hp: number, source?: Unit): void { this.life.revive(target, hp, source) }

  /** §57 countdown-entity exit (Trotter "fled"): the unit leaves the battle on its own.
   *  Deliberately NOT `kill` — no DEATH event, killer energy, onKilled/death-rattle or onKill
   *  hooks. Sets dead (all targeting/turn gates already key off it) + fled (distinguishable exit). */
  flee(u: Unit): void {
    if (u.dead) return
    u.dead = true
    u.fled = true
    this.log(`.. ${u.name} fled the battle`)
    this.logger.emit({ type: 'FLEE', target: u.name, targetId: u.id, payload: { side: u.side, kind: u.kind } })
  }

  rt(u: Unit): KitRuntime {
    let r = this.runtimes.get(u.id)
    if (!r) { r = {}; this.runtimes.set(u.id, r) }
    return r
  }

  // ---------- setup ----------
  addChar(kitId: string, name?: string, statsPatch: Partial<BaseStats> = {}, energyStartFrac = 0.5, hpFrac = 1, baseOverride?: Partial<BaseStats>): Unit {
    const kit = this.kits.get(kitId)!
    const base: BaseStats = { ...kit.base, ...baseOverride, ...statsPatch }
    const u: Unit = {
      id: `a${++this.uid}`, name: name ?? kit.name, side: 'ally', kind: 'char', elem: kit.elem,
      base, hp: Math.max(1, Math.round(base.hp * hpFrac)), maxHp: base.hp, startHp: hpFrac,
      energy: kit.ultConsumption === 'none' ? 0 : Math.floor(kit.energyMax * energyStartFrac),
      maxEnergy: kit.energyMax, av: 0, buffs: [], dots: [],
      toughness: 0, maxToughness: 0, broken: false, weaknesses: [], res: {}, kitId,
    }
    this.roster.push(u)
    this.mechanics.bindUnit(u)
    return u
  }

  addEnemy(o: {
    name: string, hp: number, spd: number, level: number, toughness: number,
    weaknesses: Elem[], res?: Partial<Record<Elem, number>>, atk?: number,
    effectRes?: number, effectHitRate?: number, debuffRes?: number[], wave?: number, rank?: 'mob' | 'elite' | 'boss',
    toughnessBars?: number[],
    def?: number,
    sharedHp?: string | boolean,
    hpPhases?: number[],
    stage?: number,
  }): Unit {
    const u: Unit = {
      id: `e${++this.uid}`, name: o.name, side: 'enemy', kind: 'enemy', elem: 'Physical',
      base: { level: o.level, hp: o.hp, atk: o.atk ?? 800, def: o.def ?? (200 + 10 * o.level), spd: o.spd, ehr: o.effectHitRate },
      hp: o.hp, maxHp: o.hp, energy: 0, maxEnergy: 0, av: 0, buffs: [], dots: [],
      toughness: o.toughness, maxToughness: o.toughness, broken: false,
      toughnessBars: o.toughnessBars, toughBarIndex: o.toughnessBars?.length ? 0 : undefined,
      weaknesses: [...o.weaknesses], res: o.res ?? {}, effectRes: o.effectRes, debuffRes: o.debuffRes,
      sharedHp: typeof o.sharedHp === 'string' ? o.sharedHp : undefined,
      hpPhases: o.hpPhases && o.hpPhases.length > 1 ? [...o.hpPhases] : undefined,
      hpPhaseIndex: o.hpPhases && o.hpPhases.length > 1 ? 0 : undefined,
      // waves after the first spawn dormant (dead) and awaken on wave transition
      wave: o.wave ?? 1, dead: (o.wave ?? 1) > 1,
      stage: o.stage,
    }
    ;(u as EnemyExt).atkPower = o.atk ?? 800
    ;(u as EnemyExt).rankExplicit = o.rank !== undefined
      // difficulty tier from name when not given by the caller (foe() names 'Boss'/'Elite'/'Mob')
      u.rank = o.rank ?? (/\bboss/i.test(o.name) ? 'boss' : /elite/i.test(o.name) ? 'elite' : 'mob')
    this.roster.push(u)
    this.mechanics.bind(u)
    return u
  }

  /** Resolve deferred multi-phase HP-bar transitions at the end of the current combat action. */
  flushEnemyPhaseTransitions(): void { this.mechanics.flushEnemyHpPhases() }

  /** Queue a real Extra Action for an enemy: it acts again after the current action resolves,
   *  without rewriting AV (see TurnManager.drainEnemyExtraTurns). */
  queueEnemyExtra(u: Unit): void { this.enemyExtraQueue.push(u) }

  /** Queue an Immediate Action for an enemy: its full normal turn resolves at the current AV
   *  right after the action that triggered it. */
  queueEnemyImmediateTurn(u: Unit): void {
    if (!u.dead && u.side === 'enemy') this.enemyImmediateQueue.push(u)
  }

  /** register the Aha battle-event unit (side 'neutral', own AV timeline).
   *  Base SPD 80; with Elation teammates its SPD adds 20%/10%/5%/2.5% of the
   *  fastest→slowest Elation char's speed (ahaSync recomputes each loop pass). */
  addAha(): Unit {
    if (this.aha && !this.aha.dead) return this.aha
    const a: Unit = {
      id: 'aha', name: 'Aha', side: 'neutral', kind: 'aha', elem: 'Quantum',
      base: { level: 80, hp: 1e9, atk: 0, def: 0, spd: 80 }, // unkillable battle event
      hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 0, av: 0, buffs: [], dots: [],
      toughness: 0, maxToughness: 0, broken: false, weaknesses: [], res: {},
    }
    this.roster.push(a)
    this.mechanics.bindUnit(a)
    this.aha = a
    // Aha's Let There Be Laughter carries a fixed +200% Elation (100% base + 200 → (1+2))
    this.addBuff(a, { id: 'aha_elation', name: 'Aha Elation +200%', mods: [{ stat: 'elation', value: 2.0 }], turns: Infinity })
    // Enter the action order at the SPD position; ahaSync rescales once the team's Elation
    // chars are present (also at battle start, before the first time advance).
    a.av = this.baseAv(a)
    return a
  }

  // ---------- battle flow ----------
  initBattle(): void { this.triggers.clear(); this.engine.initBattle() }
  /** Aha Instant wave carry-over: enter the next wave mid-action without an auto-Ult window. */
  advanceWaveDuringAha(): void { this.engine.advanceWave(false) }
  /** Mid-action wave continuation (Starblazer Ultimate note): enter next wave without auto-Ult. */
  advanceWaveMidAction(): boolean {
    if (this.wave >= this.waveCount) return false
    this.engine.advanceWave(false)
    return true
  }

  start(): void { this.engine.start() }

  /** manual step-by-step run: ult window before every unit's turn + action choice on every char turn */
  startInteractive(io: BattleIO): Promise<void> { return this.engine.startInteractive(io) }

  loop(): void { this.engine.loop() }

  /** live snapshot for the manual-mode UI */
  view(nextId?: string): BattleView {
    return {
      units: this.roster.filter(u => u.kind !== 'timer').map(u => ({
        id: u.id, name: u.name, side: u.side, kind: u.kind,
        hp: Math.round(u.hp), maxHp: u.maxHp,
        energy: Math.floor(u.energy), maxEnergy: u.maxEnergy,
        av: Math.round(u.av * 10) / 10, dead: !!u.dead, broken: u.broken,
      })),
      avElapsed: Math.round(this.avElapsed * 10) / 10,
      sp: this.sp(),
      maxSp: this.maxSp,
      nextActorId: nextId,
    }
  }

  outOfTurnUlts(alive: Unit[], next: Unit): Promise<void> { return this.turns.outOfTurnUlts(alive, next) }
  takeTurn(u: Unit): void { this.turns.takeTurn(u) }

  hpLossInterceptors: LossInterceptor[] = []
  hpLossRedirectors = new WeakSet<LossInterceptor>()
  preShieldLossInterceptors: LossInterceptor[] = []
  preShieldLossRedirectors = new WeakSet<LossInterceptor>()
  addLossInterceptor(fn: LossInterceptor, kind: 'intercept' | 'redirect' = 'intercept'): void {
    this.hpLossInterceptors.push(fn)
    if (kind === 'redirect') this.hpLossRedirectors.add(fn)
  }
  removeLossInterceptor(fn: LossInterceptor): void {
    this.hpLossInterceptors = this.hpLossInterceptors.filter(f => f !== fn)
  }
  interceptLoss(u: Unit, dmg: number, kind: LossKind = 'attack', source?: Unit): number { return this.life.interceptLoss(u, dmg, kind, source) }
  addPreShieldLossInterceptor(fn: LossInterceptor, kind: 'intercept' | 'redirect' = 'intercept'): void {
    this.preShieldLossInterceptors.push(fn)
    if (kind === 'redirect') this.preShieldLossRedirectors.add(fn)
  }
  removePreShieldLossInterceptor(fn: LossInterceptor): void {
    this.preShieldLossInterceptors = this.preShieldLossInterceptors.filter(f => f !== fn)
  }
  interceptPreShieldLoss(u: Unit, dmg: number, kind: LossKind = 'attack', source?: Unit): number { return this.life.interceptPreShieldLoss(u, dmg, kind, source) }

  /** deal fixed True DMG that ignores DEF/RES/mitigation/vuln (Tribbie E1, Cyrene zone, Robin E1, ...).
   *  Emits a structured DAMAGE_DEALT (attackType 'true') so the instance is trace/golden-observable,
   *  not just a NOTE line. */
  trueDamage(attacker: Unit, target: Unit, amount: number): void {
    if (!target || target.dead || amount <= 0) return
    target.hp -= amount
    if (target.sharedHp) this.mechanics.syncSharedHp(target, -amount, attacker)
    this.logger.beginDamage()
    this.logger.emit({
      type: 'DAMAGE_DEALT', trace: 'DMG', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id,
      attackType: 'true', element: attacker.elem,
      payload: { label: 'True DMG', amount, hpAfter: target.hp, maxHp: target.maxHp, first: true, last: true },
    })
    this.account(attacker, 'True DMG', amount, 'true', attacker.elem)
    this.log(`${attacker.name} → ${target.name}: ${Math.round(amount)} [True DMG]`)
    if (target.side === 'enemy' && (target.elationDebt ?? 0) > 0 && target.hp > 0) this.claimElationDebt(target, attacker)
    if (target.hp <= 0) this.kill(attacker, target)
  }

  atrophyDamage(attacker: Unit, target: Unit, amount: number, opts: { elem?: Elem; label?: string } = {}): void {
    const value = Math.floor(amount)
    if (!target || target.dead || value <= 0) return
    const applied = -this.hpChange(target, -value, 'atrophy')
    if (applied <= 0) return
    const elem = opts.elem ?? attacker.elem
    const label = opts.label ?? 'Atrophy DMG'
    this.logger.beginDamage()
    this.logger.emit({
      type: 'DAMAGE_DEALT', trace: 'DMG', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id,
      attackType: 'atrophy', element: elem,
      payload: { label, amount: applied, hpAfter: target.hp, maxHp: target.maxHp, first: true, last: true, ignoresShields: true, distributable: false },
    })
    this.account(attacker, label, applied, 'atrophy', elem)
    this.log(`${attacker.name} → ${target.name}: ${Math.round(applied)} [${label}]`)
    if (target.hp <= 0) this.kill(attacker, target)
  }

  /** shared pre-turn resolution: DoTs, Freeze skip, enemy break recovery */
  turnPrologue(u: Unit): 'go' | 'done' | 'frozen' { return this.turns.turnPrologue(u) }
  takeTurnI(u: Unit): Promise<void> { return this.turns.takeTurnI(u) }

  endTick(u: Unit): void { this.turns.endTick(u) }

  /** the one countdown path: tick every timed buff, fire onBuffExpire as each ends, return the count
   *  decremented. endTick uses it for turn-end ticks; units that never take a turn (event-driven
   *  memosprites like Little Ica, whose Continuous Effects tick per her own ability) reuse it too. */
  expireBuffs(u: Unit, by = 1): number { return this.buffs.expire(u, by) }

  charTurn(u: Unit): void { this.turns.charTurn(u) }

  /** An ALLY casts its Ultimate out of turn, right now (Cyrene 141503 "activates all teammates'
   *  Ultimate"). Gated on FULL energy, the same condition the auto-ult uses: a partially charged
   *  ally must not be pushed into a kit whose own energy check is looser than its cap (Castorice's
   *  Newbud, Robin's Concerto lock). */
  activateAllyUlt(ally: Unit): boolean { return this.turns.activateAllyUlt(ally) }

  /** kits call this when their current skill/ult targets ally/allies; fires the target's gear onAllyAbility */
  markAlliedTarget(t: Unit | 'team'): void {
    this.lastAbilityTarget = t
    const caster = this.currentActor ?? this.techniqueCaster
    if (!caster) return
    if (t === 'team') {
      for (const a of this.allies('ally')) if (a.kind === 'char') this.events.fireAllyTargeted(a, caster, false)
      return
    }
    this.gearMap.get(t.id)?.relicSets4?.forEach(s => s.onAllyAbility?.(this, t, caster))
    this.events.fireAllyTargeted(t, caster, true)
  }

  enemyTurn(e: Unit, tc: number): void { this.turns.enemyTurn(e, tc) }

  clearAhaSpdBonus(a: Unit): void {
    const bonus = Number(this.rt(a).ahaSpdBonus ?? 0) || 0
    if (!bonus) return
    const before = eff(a).spd
    const sourceId = String(this.rt(a).ahaSpdBonusSourceId ?? '')
    const src = sourceId ? this.find(sourceId) : undefined
    delete this.rt(a).ahaSpdBonus
    delete this.rt(a).ahaSpdBonusSourceId
    this.ahaSync(a)
    const after = eff(a).spd
    const raw = `${a.name}: SPD +${bonus} from Revel in Raging Tides ends`
    this.log(raw, { type: 'STAT_CHANGED', source: src?.name ?? 'Revel in Raging Tides', sourceId: src?.id, target: a.name, targetId: a.id, payload: { stat: 'spd', before, after, reason: 'Aha Instant end' } })
  }

  /** recompute Aha's SPD (80 base + 20/10/5/2.5% of fastest→slowest Elation char
   *  speeds) and level (no-Elation case inherits the enemy level), rescaling AV
   *  proportionally so mid-combat SPD changes affect Aha like other units */
  ahaSync(a: Unit): void {
    const foes = this.currentWaveEnemies()
    const lvl = foes.length ? foes.reduce((m, e) => Math.max(m, e.base.level), 0) : 80
    a.base.level = lvl
    const elationChars = this.roster
      .filter(u => u.side === 'ally' && u.kind === 'char' && !u.dead && isElation(this, u))
      .sort((x, y) => eff(y).spd - eff(x).spd)
    const ratios = [0.20, 0.10, 0.05, 0.025]
    const bonus = Number(this.rt(a).ahaSpdBonus ?? 0) || 0
    let spd = 80 + bonus
    elationChars.forEach((u, i) => { if (i < ratios.length) spd += eff(u).spd * ratios[i] })
    const old = eff(a).spd
    if (old <= 0) { a.base.spd = spd; return }
    if (old === spd) return
    a.base.spd = spd
    a.av = a.av * (old / spd)
  }
}

export interface EnemyExt { atkPower?: number; rankExplicit?: boolean }

/** Sum of one raw stat across ALL the unit's buffs, ignoring stacks (a 2-stack buff counts once,
 *  not twice). Distinct from `buffSum`, which multiplies by stacks. */
export { isMemosprite }
export { aggroWeight, buffVal } from './combat/StatResolver'
export { dmgBucket } from './combat/DamageBucket'


