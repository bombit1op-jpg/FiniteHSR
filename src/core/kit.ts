import type { AbilityLevels, AbilityType, BaseStats, DmgType, Elem, Unit } from './entities/Unit'
import type { Buff, DoT, DotApplySpec } from './effects/Buff'
import type { TriggerWindow } from './battle/TriggerQueue'
import type { HpChangeKind, HpChangeOpts, HpDamageKind, HpDamageOpts, HpDamageResult } from './combat/HpChange'
import type { AvailabilityState } from './combat/Availability'
import type { CountdownSpec } from './combat/Scheduled'
import type { ToughnessBarSpec } from './combat/ToughnessBars'
import type { DebuffCategory } from './combat/StatResolver'
import type { ResourceChangedEvent } from './combat/ResourceEvents'
import type { EventType } from './battlelog'
import type { BattleLogger } from './battlelog'
import type { ActionExecutionContext, FollowUpMeta } from './battle/ActionExecutionContext'
import type { EnemyMechanics } from './enemy/mechanics'
import type { CombatFacts, HitFact } from './combat/CombatFacts'
export type { HitFact }
export type { DmgType }
export type { AbilityType }
export type { TriggerWindow }
export type { HpChangeKind, HpChangeOpts, HpDamageKind, HpDamageOpts, HpDamageResult }
export type { AbilityKind, AbilityVariants, AvailabilityState } from './combat/Availability'

/** Moved to engine battle Timeline — compat re-export. */
export { BASE_AV } from './timeline/Timeline'

/** default ability levels = max without eidolons */
export const DEFAULT_LEVELS: AbilityLevels = { basic: 6, skill: 10, ult: 10, talent: 10 }

const TRAILBLAZE_COMPANIONS = new Set([
  'danheng', 'danhengil', 'danhengperman', 'evernight', 'himeko_nova',
  'march7th', 'march7th_the_hunt', 'trailblazer_destruction',
  'trailblazer_elation', 'trailblazer_harmony', 'trailblazer_preservation',
  'trailblazer_remembrance', 'sunday', 'welt',
])

export const isTrailblazeCompanion = (kitId: string | undefined): boolean => kitId !== undefined && TRAILBLAZE_COMPANIONS.has(kitId)

export type Action = { targetId?: string; abilityName?: string; abilityId?: string } & (
  | { kind: 'basic' }
  | { kind: 'skill' }
  | { kind: 'ult' }
  | { kind: 'enhance' }
  | { kind: 'assist' }
)

/** Read-only view of the ability action currently open in the engine/logger. */
export interface AbilityView {
  id: string
  type?: string
  name?: string
  actorId?: string
}

export interface TerritorySpec {
  id: string
  name: string
  apply: () => void
  /** re-apply persistent enemy-side effects to each newly spawned wave (Phainon's Physical Weakness) */
  onWaveStart?: () => void
}

export interface ActiveTerritory {
  id: string
  name: string
  ownerId: string
  onWaveStart?: () => void
}

/** damage category reaching an ally through a loss interceptor (Arlan A6 Repel ignores DoTs).
 *  'dot' = DoT tick, 'add' = Additional DMG (Entanglement), 'attack' = direct hit / bounce. */
export type LossKind = 'dot' | 'add' | 'attack'
export type LossInterceptor = (u: Unit, dmg: number, kind: LossKind, source?: Unit) => number

/** Primitives a kit may call. Implemented by Simulator. */
export interface SimApi {
  /** unified enemy mechanics structure (shared-HP groups/pools, spawn binding) */
  readonly mechanics: EnemyMechanics
  /** typed damage/hit facts independent of BattleLogger */
  readonly facts: CombatFacts
  /** true while the engine resolves a Coup de Main free original / other cost-free action */
  inFreeAction(): boolean
  units(): Unit[]
  /** Dual-battlefield assignment (Live Showdown / Dual Battlefield); 1 = prime, 2 = sub-field. */
  battlefieldOf?: Map<string, number>
  allies(side: 'ally' | 'enemy' | 'neutral'): Unit[]
  livingEnemiesOf(u: Unit): Unit[]
  rng(): number
  /** §28 typed draws over `rng()`. `rngInt(n)` = `Math.floor(rng()*n)`, `rngPick(a)` = a random
   *  element. Each consumes exactly one roll, so it is a drop-in for the inline form. */
  rngInt(n: number): number
  rngPick<T>(arr: readonly T[]): T
  /** current attack sequence number — shared by all hits of one multi-hit attack; increments per new attack */
  attackNo(): number
  /** identity of the current *activation* (`attacker|avElapsed`) — unlike `attackNo()` it does
   *  NOT change when a chain switches dmg type (skill→FUA), so "once per attack" gates that must
   *  survive a mid-chain retype (Mortenax Talent) use this instead */
  attackAct(): string
  /** Metadata of the ability action currently open (Ability basic/skill/ult, or a follow-up frame).
   *  Undefined outside an ability action (battle-start effects, direct test probes). */
  currentAbility(): AbilityView | undefined
  /** Stable key of the current ability action: combatActionId, or the legacy attack sequence
   *  fallback outside an action frame. Use it to store per-ability state (`ctx.fooAct === act`). */
  actionKey(): string
  /** Unified "once per ability use" gate: true only on the first call for `key` inside the same
   *  ability action. Replaces ad-hoc attackAct()/attackNo()/combatActionId counters across kits. */
  oncePerAction(key: string): boolean
  /** Unified "once per attack" gate (one attack sequence = one `attackNo()`), for per-hit hooks
   *  that must fire once across all hits/targets of the same attack. */
  oncePerAttack(key: string): boolean
  /** Once per attack per sub-key (usually a target id): multi-target dedup for per-attack triggers. */
  oncePerAttackTarget(key: string, targetId: string): boolean
  /** Per-attack set kept by the engine and auto-reset whenever `attackNo()` advances. Use for
   *  per-attack accumulators (distinct targets hit, etc.) instead of hand-rolled Seq fields. */
  attackSet(key: string): Set<string>
  /** Unified "once per activation" gate (`attackAct()` = attacker + AV; survives a mid-chain
   *  damage-type retype skill→FUA that mints a new attack sequence). */
  oncePerActivation(key: string): boolean
  /** Unified "once per turn" gate scoped by the global battle turn counter (`battleTurn`). */
  oncePerTurn(key: string): boolean
  /** Open a follow-up attack action, run `fn`, and always close it. The single safe wrapper for
   *  the `followUp` + try/finally + endFollowUpAttack pattern kits used to hand-roll. */
  runFollowUp(opts: FollowUpMeta, fn: () => void): void
  /** close the current attack so the next hit opens a new sequence — for an ability re-activated several times
   *  inside one turn (Netherwing pressing "Breath Scorches the Shadow"). One activation hitting several targets
   *  must NOT call it: those hits share the sequence on purpose */
  newAttack(): void
  /** open a fresh attack identity for an attack that bypasses the damage pipeline (the built-in enemy
   *  attack) so once-per-attack gates (`attackNo()`) dedup within one enemy action instead of leaking
   *  a stale sequence. Emits no logger attack (an enemy default attack has no HIT/DAMAGE events). */
  mintEnemyAttack(e: Unit): void
  /** Emit a structured state-transition event (`STAT_CHANGED` with `state`/`active`) for the log. */
  announceState(u: Unit, state: string, active: boolean): void
  /** Canon "immediately take action": Action Advance 100% that ignores Action Delay (AV → 0).
   *  When the unit is already the current actor its AV is 0 already, so queue an extra action
   *  after the current one instead of losing the advance to the end-of-turn rebase. */
  immediateAction(u: Unit): void
  /** legacy pretty line + optional structured event (mirrors `Simulator.log`); used by engine
   *  reactions (enemy passives) so a state change is both human- and machine-observable. */
  log(msg: string, evt?: { type: EventType; source?: string; target?: string; sourceId?: string; targetId?: string; ownerId?: string; payload?: Record<string, unknown> }): void
  addEnemy(o: { name: string; hp: number; spd: number; level: number; toughness: number; weaknesses: Elem[]; res?: Partial<Record<Elem, number>>; atk?: number; effectRes?: number; debuffRes?: number[]; wave?: number; rank?: 'mob' | 'elite' | 'boss'; toughnessBars?: number[]; def?: number; sharedHp?: string | boolean; hpPhases?: number[] }): Unit
  /** queue a real extra action for an enemy (enemy Extra Action, no AV rewrite) */
  queueEnemyExtra(u: Unit): void
  /** queue an immediate normal turn for an enemy at the current AV (phase transition) */
  queueEnemyImmediateTurn(u: Unit): void
  baseAv(u: Unit): number
  hit(attacker: Unit, target: Unit, opts: HitOpts, scope?: 'single' | 'blast' | 'aoe' | 'random'): number
  hitAoe(attacker: Unit, opts: HitOpts): void
  hitBlast(attacker: Unit, primary: Unit, optsMain: HitOpts, optsAdjacent: HitOpts): void
  hitRandom(attacker: Unit, n: number, opts: HitOpts, adjacentRatio?: number): number
  /** current action targets ally/allies (sets gear ally-ult/target gates, fires target's gear onAllyAbility) */
  markAlliedTarget(t: Unit | 'team'): void
  /** ally (or 'team') targeted by the current action, reset per ultimate */
  readonly lastAbilityTarget?: Unit | 'team'
  /** unit currently mid-turn (drives own-turn-only gate hooks, e.g. Death Flower HP-loss trigger) */
  readonly currentActor?: Unit
  /** set the current actor through the BattleState operation; returns the previous actor */
  setCurrentActor(u: Unit | undefined): Unit | undefined
  /** Ally whose active turn was interrupted by an out-of-turn Ultimate (Phainon 140805). */
  readonly ultDuringActor?: Unit
  /** resolve a unit's turn synchronously (soulscorch forces enemy turns) */
  takeTurn(u: Unit): void
  readonly wave: number
  /** total configured waves in this encounter */
  readonly waveCount: number
  /** Continue a multi-hit action into the next wave when the current field is cleared mid-action. */
  advanceWaveMidAction(): boolean
  /** current Skill Point cap (5 by default; SP-limit kits raise and restore it) */
  maxSp: number
  /** SP spent so far this turn (`ResourceSystem.spThisTurn`) */
  readonly res: { spThisTurn: number }
  /** toughness actually reduced by the current/most recent hit (reset per hit, read in onAfterAttack) */
  readonly toughRed: number
  /** toughness damage the current attack inflicts, including already-Broken targets (reset per attack) */
  readonly attackToughRed: number
  /** toughness damage the current attack has inflicted on ONE target (incl. already-Broken targets) */
  attackToughRedOf(target: Unit | string): number
  /** whether `target` was already Weakness-Broken at the start of the current attack */
  wasBrokenAtAttackStart(target: Unit | string): boolean | undefined
  /** absorb-amplification from the given unit's relic sets (Knight/Self-Enshrouded), 0 when none */
  shieldMultOf(unitId: string): number

  /** §19 the unit's current mode + active ability variants (see combat/Availability). Default =
   *  `DEFAULT_AVAILABILITY` (normal basic/skill/ult) for kits without the hook. */
  availableAbilities(u: Unit): AvailabilityState
  ultConsumptionOf(u: Unit): 'energy' | 'none' | undefined

  /** §17 schedule a countdown entity owned by `owner` (see combat/Scheduled): builds the timer,
   *  binds ownership, registers it on the timeline. Returns the live unit; `onCcEnd` fires on it. */
  scheduleCountdown(owner: Unit, spec: CountdownSpec): Unit
  /** §25 Taunt / forced-target (see combat/TargetOverride): forces `attacker` to pick `forced` for
   *  single-target selection for `turns` of the attacker's own turns (re-applying refreshes the
   *  window). Only affects single-target attacks; AoE stays unredirected. */
  addTargetOverride(attacker: Unit, forced: Unit, turns: number): void
  /** clear any forced-target mark on `attacker` before it expires */
  removeTargetOverride(attacker: Unit): void
  removeTargetOverridesFrom(sourceId: string): void
  activeTerritory?: ActiveTerritory
  deployTerritory(u: Unit, spec: TerritorySpec): boolean
  clearTerritory(id?: string): void
  addBuff(u: Unit, b: Buff): void
  /** the single DoT application path (DOT_APPLIED + CONTROL_APPLIED). Kits MUST NOT push into
   *  `unit.dots` directly — that leaves the events unemitted and the log blind until first tick. */
  applyDot(target: Unit, dot: DoT & { sourceUnit?: Unit }): DoT & { sourceUnit?: Unit }
  /** Apply-or-refresh a DoT of one kind (merge max base/turns/source) instead of duplicate statuses. */
  applyOrRefreshDot(target: Unit, spec: DotApplySpec): DoT
  /** Resolve the unit credited for a DoT's damage: its applier, not the coreactor/target. */
  dotSource(dot: DoT, fallback?: Unit): Unit
  /** Trigger/detonate existing DoT damage credited to the DoT's applier (not the activator). */
  triggerDot(target: Unit, dot: DoT, opts: DotTriggerOpts): number
  /** Remove matching DoTs through the owned roster field (returns removed count). Kits must not
   *  mutate `unit.dots` directly. */
  removeDots(u: Unit, predicate: (dot: DoT) => boolean): number
  removeBuff(u: Unit, id: string): void
  hasBuff(u: Unit, id: string): boolean
  /** decrement a unit's timed buffs by `by`, firing onBuffExpire for each that ends; returns the count
   *  decremented. The single expiry path — also used for units without a turn timer (Little Ica). */
  expireBuffs(u: Unit, by?: number): number
  fireBuffExpire(u: Unit, b: Buff): void
  advance(u: Unit, pct: number): void
  delay(u: Unit, pct: number): void
  setSpeedDynamic(u: Unit, spd: number): void
  ahaSync(a: Unit): void

  gainEnergy(u: Unit, base: number, reason?: string): void
  /** flat energy regen — NOT multiplied by ERR (light cones / sets / wave-start / techniques) */
  gainEnergyFlat(u: Unit, base: number): void
  /** raw Energy addition for kit-internal conversions: no ERR, no events, excess banks into overflow */
  gainEnergyRaw(u: Unit, amount: number): void
  /** current banked overflow Energy (0 when the kit has no overflow trace) */
  energyOverflow(u: Unit): number
  /** clear the overflow bank and restore it into Energy (capped); returns amount restored */
  restoreEnergyOverflow(u: Unit): number
  /** §7 energy drain: remove up to `base` Energy (clamped at 0) through the shared resource path
   *  (enemy "drain %Max Energy" abilities). Emits ENERGY_LOSS when any is removed. */
  loseEnergy(u: Unit, base: number): void
  heal(u: Unit, amount: number, src?: Unit): number
  applyCorrosion(source: Unit, target: Unit, amount: number, abilityId?: string, abilityName?: string): void
  restoreCorrosion(target: Unit, amount: number, src?: Unit): number
  /** §8 typed HP mutation for cost/drain/redirect/set/restore semantics: signed delta (negative =
   *  loss) with explicit bounds, returns the applied delta. Replaces raw `unit.hp -= x` in kits/gear. */
  hpChange(target: Unit, delta: number, kind: HpChangeKind, opts?: HpChangeOpts): number
  /** incoming/raw HP damage through `HP_DAMAGE_POLICY` (HP Count/Overload/floor); syncs shared HP
   *  and Elation Debt; broadcasts onAllyHpLoss unless `notifyAllyLoss:false`; emits no damage event. */
  hpDamage(target: Unit, amount: number, kind: HpDamageKind, opts?: HpDamageOpts): HpDamageResult
  /** Elation Debt: current HP inside the claimed bottom portion is lost immediately. */
  claimElationDebt(target: Unit, source?: Unit, blow?: DmgType): number
  /** Deduct positive HP loss through hpChange and broadcast onAllyHpLoss; returns actual lost HP. */
  loseHp(target: Unit, amount: number, kind?: HpChangeKind, opts?: HpChangeOpts): number

  /** Weakness-break debuff application (after a real Weakness Break). */
  applyBreakDebuff(source: Unit, target: Unit, elem: Elem): void
  /** reduce toughness on a target (weakness-typed or pierced); triggers a Weakness Break at 0 */
  applyToughness(attacker: Unit, target: Unit, elem: Elem, toughDmg: number, wbeBonus: number, pierceRatio?: number): void
  /** fixed Toughness Reduction: ignores Weakness Type and WBE and is not counted as attack Toughness Reduction */
  applyFixedToughness(attacker: Unit, target: Unit, elem: Elem, toughDmg: number): void
  superBreak(attacker: Unit, target: Unit, toughnessReduced: number, abilityMult: number): void
  /** apply a pre-computed Break-DMG-style number to an enemy (Boothill Pocket Trickshot Break) */
  applyTargetBreak(attacker: Unit, target: Unit, amount: number, label: string): number
  /** scripted Weakness Break with NO break damage (raw "enters the Weakness Broken state", e.g.
   *  Blaznana's Banacademic Incident). Emits WEAKNESS_BREAK; fires the enemy `onBreak` hook. */
  scriptedBreak(target: Unit, elem?: Elem): void
  /** restore a broken unit's Toughness to full (scripted "dispels Weakness Broken"). */
  restoreToughness(target: Unit): void
  /** UI/snapshot exo-toughness bars on an enemy */
  exoToughnessBars(target: Unit): Array<{ id: string; current: number; max: number; label: string; name?: string }>
  /** Phase transition: clear attack/action debuffs + DoTs, keep field auras */
  dispelPhaseDebuffs(u: Unit): void
  /** Phase transition: fully restore Toughness bars */
  restoreToughnessForPhase(target: Unit): void
  /** Notify living ally kits that an enemy changed phase (runtime per-enemy marks cleanup). */
  fireEnemyPhaseChange(enemy: Unit): void

  /** register a temporary Exo toughness bar owned by `owner` (Fugue Cloudflame): drains only on
   *  already-Broken targets, empties into a full Weakness Break. See combat/ToughnessBars. */
  registerExoBar(owner: Unit, spec: ToughnessBarSpec): void
  clearExoBars(owner: Unit): void

  /**
   * Roll a debuff to land: chance = baseChance × (1+EHR) × (1−Effect RES) × (1−Debuff RES), capped at 1.
   * `kind` opts the roll into the target's Debuff RES for that category (Bleed/Burn/Shock/WindShear/
   * Freeze/Entanglement/Imprisonment/Control); omit it for debuffs outside those categories. applyFn receives
   * the roll and effective chance; it may return false, or `{ landed: false, chance }`, when a
   * category gate resolved after the roll rejects it.
   */
  applyDebuff(source: Unit, target: Unit, baseChance: number, applyFn: (roll: number, chance: number) => boolean | void | { landed: boolean; chance?: number }, name: string, kind?: DebuffCategory): void

  /** add an elemental weakness (no-op if already present) and fire ally gear weakness-apply hooks.
   *  `turns` marks an implanted weakness that expires at the end of the target's turns. */
  applyWeakness(source: Unit, target: Unit, elem: Elem, turns?: number): void

  /** damage bookkeeping (custom damage sources) */
  account(name: string, skill: string, dmg: number): void

  /** end the current battle in defeat with an encounter reason (checked at the next loop tick) */
  forceDefeat(reason: string): void
  spendSp(n: number): boolean
  /** true when the current action/attack already consumed SP (Yao Guang Great Boon) */
  spentSpThisAction(): boolean
  /** notify a target that one of Cyrene's named Odes was applied to it (Ode to Worldbearing hook) */
  notifyOdeApplied(target: Unit, odeName: string): void
  /** let other ally kits intercept an action before it resolves (Cerydra Coup de Main) */
  tryBeforeAction(actor: Unit, action: Action): boolean
  /** fire onAfterAbility listeners for a custom ability execution path (Khaslana extra turns) */
  fireAfterAbility(actor: Unit, action: Action): void
  /** enemy drain: remove up to n SP from the shared pool without ally-spend hooks */
  drainSp(n: number): void
  /** consume an alternative resource as equivalent SP use without draining the shared pool */
  spendEquivalentSp(n: number, resource: string): boolean
  gainSp(n: number): void
  sp(): number
  /** gain/spend shared team Punchline (Path of Elation) */
  gainPunchline(n: number, source?: Unit | string): void
  /** the shared Punchline pool (ignores a temporary fixed Aha Instant pool) */
  readonly punchline: number
  /** current shared team Punchline pool (fixed Aha Instant pool overrides during the instant) */
  punchlinePool(): number
  /** true while Aeon ★ Aha holds Faces of Elation (Path of Elation ascended) */
  elationAscended(): boolean
  /** notify every living ally char kit that Path of Elation ascension toggled */
  refreshElationAscension(): void
  /** highest the shared pool reached this battle (Aha drains it back to 0) */
  punchlinePeak(): number
  /** Certified Banger (cached Punchline, 2-turn states tracked independently, summed) */
  cbOf(u: Unit): number
  /** grant a Certified Banger state of `pts` Punchline, 2 turns by default (Aha Instant) */
  addCb(u: Unit, pts: number, turns?: number): void
  /** remove up to `pts` cached Certified Banger (temporary grants, e.g. Pearl's extra turn) */
  removeCb(u: Unit, pts: number): void
  /** register a kill (DoT detonation, etc.); `blow` records the killing-blow attack type when known */
  kill(killer: Unit, victim: Unit, blow?: DmgType): void
  revive(target: Unit, hp: number, source?: Unit): void
  /** a live unit leaves the battle on its own (countdown entity: Trotter "fled in 1 turn").
   *  Marks it dead WITHOUT the kill path — no DEATH event, no killer energy, no onKilled/onKill
   *  hooks — and flags `fled` so the exit is distinguishable from a defeat. */
  flee(u: Unit): void

  /** effective combat values (with buffs) */
  effBe(u: Unit): number
  effCritDmg(u: Unit): number
  effCritDmgSource(u: Unit): number
  effAtk(u: Unit): number
  effDef(u: Unit): number
  /** lowest HP-ratio living ally char (Pearl skill heal target), or undefined if none */
  lowestHpAlly(u: Unit): Unit | undefined
  effDef(u: Unit): number
  /** lowest HP-ratio living ally char (Pearl skill heal target) */
  lowestHpAlly(u: Unit): Unit | undefined

  /** force an ally to take their action right now (Bronya skill) */
  immediateTurn(u: Unit): void

  /** kit runtime bag */
  rt(u: Unit): KitRuntime

  /** immediate extra action without consuming the timeline slot (Seele) */
  grantExtraTurn(u: Unit, allowUlt?: boolean, queued?: boolean, opts?: { onStart?: () => void; onEnd?: () => void }): void
  /** Queue a real enemy Extra Action (no AV rewrite): the target acts again after the current
   *  action resolves, before the next timeline turn. Canon: Bronya "Combat Redeployment". */
  queueEnemyExtraAction(u: Unit): void
  /** Queue an extra Aha Instant with fixed Punchline; it resolves after the current action
   *  without moving Aha's main timeline AV. (Yao Guang Ultimate.) */
  grantAhaExtra(fixedP: number): void
  /** §P5 cross-kit action deferral: re-issue an ALREADY-DECIDED action at the current point of the
   *  timeline, classified as an Extra Turn (`ctx.extraRelease`) without granting a further timeline
   *  action. Distinct from `grantExtraTurn`, whose self-granted Extra Turns carry kit-specific
   *  free-action semantics (Seele Resurgence: no SP, no energy) that a re-issued action must not
   *  inherit — a deferred original still pays its own SP/energy. Cerydra Coup de Main. */
  releaseAsExtraTurn(u: Unit, action: Action): void

  /** announce an ally HP loss (kit drains, self-costs) — fires cone onAllyHpLoss hooks */
  fireAllyHpLoss(target: Unit, amt: number): void

  /** redirect part of an ally's incoming damage elsewhere; ALL registered interceptors run in order
   *  against the hit's remaining damage and return what each absorbs (Castorice Mooncocoon, Mydei A1).
   *  Each receives the damage `kind` it is consuming (dot / add / attack). */
  addLossInterceptor(fn: LossInterceptor, kind?: 'intercept' | 'redirect'): void
  removeLossInterceptor(fn: LossInterceptor): void
  /** run every loss interceptor sequentially (each sees the hit's remaining damage); total absorbed */
  interceptLoss(u: Unit, dmg: number, kind?: LossKind, source?: Unit): number
  addPreShieldLossInterceptor(fn: LossInterceptor, kind?: 'intercept' | 'redirect'): void
  removePreShieldLossInterceptor(fn: LossInterceptor): void
  interceptPreShieldLoss(u: Unit, dmg: number, kind?: LossKind, source?: Unit): number

  /** remove the first removable debuff on u; emits DISPELLED + log; returns true if one was removed (Arlan E2, Sunday A6) */
  dispel(u: Unit, by?: Unit): boolean
  /** remove up to `max` removable debuffs on u (default: all) through the dispel path. */
  dispelAll(u: Unit, by?: Unit, max?: number): number
  /** remove all Crowd Control debuffs (CC buffs and control DoTs) on u through the dispel path. */
  dispelCrowdControl(u: Unit, by?: Unit): number
  /** remove up to `max` debuffs from every living ally character (common Skill/Ult cleanse). */
  dispelAllies(by?: Unit, max?: number): number

  /** deal fixed **True DMG** that ignores DEF/RES/mitigation/vuln (Tribbie E1 etc.).
   *  Applies hp directly, logs, runs kill check; does NOT fire onAfterAttack (no recursion). */
  trueDamage(attacker: Unit, target: Unit, amount: number): void

  atrophyDamage(attacker: Unit, target: Unit, amount: number, opts?: { elem?: Elem; label?: string }): void

  /** true while an Ultimate cast triggered outside any unit's turn is resolving */
  ultCastOutOfTurn(): boolean

  /** register extra timeline entity (Lightning-Lord, CC timer) */
  registerUnit(u: Unit): void
  unregisterUnit(id: string, extraPayload?: Record<string, unknown>): void
  turnCount: ReadonlyMap<string, number>
  /** global monotonic turn counter (increments for every unit's turn incl. enemies) */
  readonly battleTurn: number
  find(id: string): Unit | undefined
  /** kitIds whose pre-fight Technique is active this battle (`cfg.techniques`). A Technique reads
   *  it to react to how MANY teammates used one — e.g. M7H "Feast in One Go" (#122407) gains 1
   *  Charge per other teammate that used a Technique. */
  activeTechniques(): readonly string[]

  /** Fire onAfterAttack hooks across all kits; atkToughRed = attack's toughness damage incl. Broken targets */
  fireAfterAttack(attacker: Unit, target: Unit, dmgType: DmgType, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, memoSkill?: boolean, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number, hit?: HitFact): void
  /** defer all after-attack reactions until `endAfterAttackDefer` (Ashveil Ultimate resolves
   *  its mandatory FUA before teammate on-after-attack procs). */
  beginAfterAttackDefer(): void
  endAfterAttackDefer(): void
  fireAdditionalDamage(attacker: Unit, target: Unit, dmg?: number, appliedDmg?: number): void
  /** Fire the wearer's gear onElationSkill hooks (Diviner once-per-battle team Elation buff); identity = which Elation Skill (sim standard 'great_encore') */
  fireElationSkill(u: Unit, identity?: string): void
  /** Force another unit to use its Elation Skill once (e.g. TB Elation Ultimate), with an optional
   *  fixed Punchline pool that overrides the shared pool for the duration of that skill. */
  elationSkillOf(u: Unit, fixedPunchline?: number): void
  /** Fire the cone onAhaInstant hooks for every living ally char at the start of an Aha Instant */
  fireAhaInstant(): void
  /** Fire onAllyTurnStart hooks across all kits (except the acting unit) */
  fireAllyTurnStart(ally: Unit): void
  /** Fire onAllyUlt hooks across all kits (except the caster) */
  fireAllyUlt(ally: Unit): void
  /** Fire onBreak hooks across all kits. `dmg` = Break DMG just applied (for %-of-original procs) */
  fireBreak(breaker: Unit, victim: Unit, dmg?: number): void
  /** Fire onWaveStart hooks across all kits + cone gear */
  fireWaveStart(): void
  /** Fire onWaveEnd hooks across all kits + cone gear */
  fireWaveEnd(): void
  /** Fire the owner's cone memosprite-event hooks (Shadowburn SP/energy, Reminiscence, Evernight) */
  fireMemospriteSummon(owner: Unit, summon?: Unit): void
  fireMemospriteTurnStart(owner: Unit): void
  fireMemospriteDisappear(owner: Unit): void
  /** Notify every living ally character kit that Demiurge used a Memosprite Skill (Cyrene's Odes). */
  fireDemiurgeSkill(): void
  /** An ally casts its Ultimate out of turn (Cyrene 141503 "activates all teammates' Ultimate").
   *  Only a READY char fires: the energy gate is the sim's own auto-ult condition, so a partially
   *  charged ally is never pushed into a kit whose own energy check is looser than its cap. */
  activateAllyUlt(ally: Unit): boolean
  /** BattleLogger instance for structured event logging */
  logger: BattleLogger
  /** Gameplay-owned action identity/nesting stack */
  readonly actionContext: ActionExecutionContext
}

/**
 * Manual-mode target override: honor action.targetId chosen in the UI,
 * fall back to the kit's automatic selection otherwise.
 */
export function manualTarget(sim: SimApi, action: { kind?: string; targetId?: string }, fallback: Unit): Unit {
  if (action.targetId) {
    const t = sim.find(action.targetId)
    if (t && !t.dead) return t
  }
  return fallback
}

/** resolve effective ability levels given eidolon rank */
export function levelsOf(ctx: KitRuntime): AbilityLevels {
  return (ctx.levels as AbilityLevels) ?? DEFAULT_LEVELS
}

/** Cyrene's Memosprite Skill level (E3 grants +1, capped by the raw 10-level ladder).
 *  Used by every Ode that scales from Cyrene's Memosprite Skill parameters. */
export function cyreneMemoSkillLevel(sim: SimApi, fallback?: KitRuntime): number {
  const cy = sim.units().find(u => u.side === 'ally' && u.kind === 'char' && u.kitId === 'cyrene')
  const ctx = cy ? sim.rt(cy) : fallback
  const lv = ctx ? levelsOf(ctx) : DEFAULT_LEVELS
  const eid = ctx ? ((ctx.eidolon as number) ?? 0) : 0
  // E5 raises the normal Skill (+2) but not the Memosprite Skill; E3's +1 applies to the
  // Memosprite Skill (both capped by the raw 10-level memosprite ladder).
  const baseSkill = lv.skill - (eid >= 5 ? 2 : 0)
  return Math.max(1, Math.min(10, baseSkill + (eid >= 3 ? 1 : 0)))
}

/** eidolon rank carried by the kit runtime bag (0 when unset) */
export function eid(ctx: KitRuntime): number {
  return (ctx.eidolon as number) ?? 0
}

/**
 * The living ally **character** with this kit id, or undefined. Kits look each other up by id
 * (energy/link/buff reactions); a summon inherits its owner's `kitId`, so the character filter is
 * what keeps a dead owner's Lightning-Lord/Numby/Fuyuan from answering for them.
 */
export function unitOfKit(sim: SimApi, kitId: string): Unit | undefined {
  return sim.allies('ally').find(u => u.kind === 'char' && u.kitId === kitId && !u.dead)
}

/** Living enemy with the lowest raw current HP (all kits previously re-implemented this reduce). */
export function lowestHpEnemy(sim: SimApi, u: Unit): Unit | undefined {
  const list = sim.livingEnemiesOf(u)
  if (!list.length) return undefined
  return list.reduce((m, e) => (e.hp < m.hp ? e : m), list[0])
}

/** Living enemies on the primary's blast line (target + adjacent). */
export function blastTargetsOf(sim: SimApi, u: Unit, primary: Unit): Unit[] {
  const all = sim.livingEnemiesOf(u)
  const i = all.findIndex(e => e.id === primary.id)
  if (i < 0) return [primary]
  return all.filter((_, j) => Math.abs(j - i) <= 1)
}

/** True when any active buff lowers the unit's SPD. */
export function isSlowed(t: Unit): boolean {
  return t.buffs.some(b => b.mods.some(m => m.stat === 'spdDown'))
}

/**
 * Pay an Ultimate: the energy gate plus the zeroing, in that order. Returns false when the
 * kit gate is not met, so the caller bails with `if (!payUlt(u)) return`.
 */
export function payUlt(u: Unit): boolean {
  if (u.energy < u.maxEnergy) return false
  u.energy = 0
  return true
}

/**
 * Point a MEMOSPRITE's CRIT Rate/DMG at its Memomaster (`Memosprite.md`: a memosprite crits
 * with its owner's current CRIT). Without this a memosprite falls through `stats.ts` to the
 * 0.05/0.5 baseline and crits far below its owner.
 *
 * This only records the link — `eff()` resolves it live, so owner buffs gained or expired
 * after the summon are followed automatically, and the memosprite's own buffs add on top
 * without the subtract-the-overlap dance (which Mem never did, double-counting them).
 *
 * NOT for summons — Lightning-Lord, Numby, Souldragon and Fuyuan set `sharesOwnerBuffs`, and
 * `Simulator.hitDigit` merges the owner's whole buff list in per hit, so their CRIT (and
 * everything else) is live with no link.
 */
export function mirrorOwnerCrit(owner: Unit, summon: Unit): void {
  summon.critOwner = owner
}

function parseRotation(rot: string): Array<'basic' | 'skill' | 'ult'> {
  return rot.trim().split(/\s+/).map(t => {
    const tl = t.toLowerCase()
    if (tl.startsWith('b')) return 'basic'
    if (tl.startsWith('s')) return 'skill'
    if (tl.startsWith('u')) return 'ult'
    return 'basic'
  })
}

/** generic AI from skillPattern/skillRotation; allowUlt lets rotation emit ult (Seele/Firefly) */
export function decideByPattern(sim: SimApi, u: Unit, ctx: KitRuntime, allowUlt = false): Action {
  const pattern = (ctx.skillPattern as string) ?? 'auto'
  const rotation = (ctx.skillRotation as string) ?? ''
  const sp = sim.sp()

  if (pattern === 'rotation' && rotation) {
    const seq = parseRotation(rotation)
    const turn = ((sim.rt(u).turnIndex as number) ?? 0) % seq.length
    const want = seq[turn]
    if (want === 'skill' && sp >= 1) return { kind: 'skill' }
    if (want === 'ult' && allowUlt && u.energy >= u.maxEnergy) return { kind: 'ult' }
    return { kind: 'basic' }
  }

  if (pattern === 'skill->basic' || pattern === 'basic->skill') return { kind: sp >= 1 ? 'skill' : 'basic' }
  if (pattern === 'normal->skill->normal') {
    const ti = ((sim.rt(u).turnIndex as number) ?? 0)
    return { kind: (ti % 3 === 1 && sp >= 1) ? 'skill' : 'basic' }
  }

  return { kind: sp >= 1 ? 'skill' : 'basic' }
}

export interface HitOpts {  type: DmgType
  /** Energy gained by hit ally character (enemy skill raw energy). Default 10. */
  energyGain?: number
  /** follow-up rider that still resolves against targets killed earlier in the same action (overkill) */
  overkill?: boolean
  /** extra damage tags on a dual-typed hit (e.g. a Skill whose DMG also counts as a Follow-Up
   *  ATK, an Ultimate whose DMG counts as FUA). Type-keyed boosts/vuln/critDMG of every tag
   *  apply; `type` stays the primary tag for gates, action identity and event `attackType`. */
  also?: DmgType[]
  afterAttackType?: DmgType
  /** the pressed ability this hit belongs to (Basic ATK / Skill / Ult / …), overriding the
   *  engine's context/derivation. Set it on a hit whose damage type was retyped away from the
   *  ability that produced it (e.g. an Enhanced Basic dealing `fua` DMG still counts as `basic`). */
  abilityType?: AbilityType
  /** marks this hit as coming from a MEMOSPRITE SKILL (a memosprite's own Skill ability — not a
   *  basic, talent or joint attack its owner drags it into). Threaded to the gear `onAllyAttack`
   *  hook so memosprite-Skill-keyed cone passives gate on the exact ability. */
  memoSkill?: boolean
  /** marks this hit as an ELATION SKILL attack (150120/150220/150320/150520/150620),
   *  which counts as an attack for after-attack hooks (Yao Guang Great Boon) even though
   *  its declarative damage type is `elation`. */
  elationSkillAttack?: boolean
  mult?: number
  flat?: number
  scaleStat?: 'atk' | 'hp' | 'def'
  /** fixed base stat value (Elation: Base = Level Multiplier × Ability Mult, so
   *  statValue = 1 and the LM is folded into `mult` by the caller) */
  statValue?: number
  elem?: Elem            // default attacker.elem
  toughDmg?: number
  /** extra Weakness Break Efficiency for this hit (Firefly CC +50%) */
  wbeBonus?: number
  /** reduce toughness even without matching weakness at this ratio (FF Module α = 0.55) */
  pierceRatio?: number
  canCrit?: boolean
  forceCrit?: boolean
  label?: string
  /** fires when the hit lands a critical strike (Dan Heng skill Slow) */
  onCrit?: (target: Unit) => void
  onBeforeHit?: (target: Unit, hitIndex: number) => void
  onAfterHit?: (target: Unit, hitIndex: number) => void
  /** damage distribution across the attack's visible digits (sums to 1); each digit
   *  rolls its own crit. digit i deals `mult × split[i]` (flat goes to the last digit).
   *  Toughness is applied once on the first digit; `onAfterAttack` and other
   *  once-per-attack effects fire for the whole attack. */
  split?: number[]
  /** pure-damage-formula strike: ignore ALL DMG% boosts (Time Waits for No One) */
  noDmgBoost?: boolean
  /** follow-up strike fired by another unit's attack: stays inside the triggering attack's
   *  sequence, so once-per-attack gates on the trigger (Moze Talent) still hold */
  noSeq?: boolean
  noAfterAttack?: boolean
  /** extra DEF-ignore on this hit (DoT detonations keep their dot's own defIgnore, e.g. Arcana) */
  defIgnore?: number
  /** allow a hit whose source is already flagged dead — the enemy on-killing-blow death-rattle
   *  (Automaton Spider "Chains of Destruction", Illumination Dragonfish "Candle Flame") resolves
   *  through the normal pipeline while its own HP is already 0. Every other hit on a dead attacker
   *  is still dropped. */
  fromDeadAttacker?: boolean
  /** canonical DoT kind for a triggered DoT-damage hit (Burn/Shock/Arcana/...): lets the UI show
   *  the DoT's own icon instead of collapsing it into a generic element. */
  dotKind?: string
}

/** Options for `sim.triggerDot`: damage caused by an existing DoT (detonation/burst). The hit is
 *  always credited to the DoT's applier; the activator is only a fallback when no source is stored. */
export interface DotTriggerOpts {
  /** fraction of the DoT's current base damage */
  frac: number
  label: string
  activator?: Unit
  noDmgBoost?: boolean
  /** optional wrapper for kit-specific hit modifiers (e.g. Guinaifen A6) */
  decorate?: (opts: HitOpts) => HitOpts
}

/** Pre-fight "Technique" (Maze): applied once at battle start, before any turn.
 *  `'buff'` techniques (self/team buffs) stack freely; `'attack'` techniques start the
 *  fight (deal damage, inflict enemy debuffs, drop a zone) — only ONE may activate per
 *  battle (canon: one combat-starting Technique / one field zone).
 *  §84.6.1 rule tags (optional; resolved generically by battle/PreCombat, no hardcoded kits):
 *   - `zone`: a field/zone effect — at most one zone survives to battle entry (last wins)
 *   - `switchSensitive`: effect lost when a later activation switches the active character
 *   - `maxUses`: how many times this Technique may be activated pre-fight (default 1) */
export interface TechniqueDef {
  name: string
  kind: 'buff' | 'attack'
  zone?: boolean
  switchSensitive?: boolean
  maxUses?: number
  /** Technique Point cost (default 1); Phainon's Beginning of the End costs 2. */
  cost?: number
  /** Extra maximum Technique Points granted while this character is on the team (Phainon: +3). */
  maxPointsBonus?: number
  /** Overworld rule: an attack Technique instantly defeats a single-wave all-normal encounter
   *  without entering combat (Phainon's Beginning of the End). */
  defeatNormalOnUse?: boolean
  apply(sim: SimApi, u: Unit, ctx: KitRuntime): void
}

/** How a kit's Ultimate becomes available — the single engine gate (all four: auto-ult,
 *  out-of-turnUlts, departedUlt, activateAllyUlt). Default (field absent) = energy >= maxEnergy.
 *  Reference `docs` (Energy.md): Argenti/Evanescia/Yunli fire at HALF Max Energy;
 *  Acheron/Castorice/Cyrene/Feixiao/Phainon/SW LV.999 do not use the Energy system at all. */
export type UltimateActivation =
  /** threshold on `u.energy`: number = absolute, 'half' = maxEnergy/2, undefined = maxEnergy */
  | { kind: 'energy'; at?: number | 'half' }
  /** custom readiness (special gauges in `rt`, conjunctions, state-dependent thresholds) */
  | { kind: 'ready'; check: (sim: SimApi, u: Unit, ctx: KitRuntime) => boolean }

export interface KitDef {
  id: string
  name: string
  elem: Elem
  energyMax: number
  /** Optional separate overflow Energy pool (above maxEnergy). Energy gains bank past the bar
   *  into rt.energyOverflow up to this cap; after an Ultimate the bank is cleared and restored
   *  as Energy. */
  energyOverflowCap?: number | ((sim: SimApi, u: Unit, ctx: KitRuntime) => number)
  base: BaseStats
  cbDurationBonus?: number
  /** Declarative auto-battle profile (role, target biases, AI overrides) consumed by autoai. */
  ai?: import('./aiProfiles').AiProfile
  /** This kit has an EX-only mode toggled by the party panel's EX button. */
  exMode?: boolean
  /** Legacy saved parties encoded EX as eidolon 7; normalise to `{ ex: true, eidolon: 6 }`. */
  exFromEidolon7?: boolean
  /** `el_skill2` is an enhanced variant sharing the base `el_skill` levels (no separate row in UI). */
  hideElSkill2?: boolean
  /** pre-fight Technique (optional) */
  technique?: TechniqueDef
  /** Ultimate readiness gate; absent = `energy >= maxEnergy` */
  ultActivation?: UltimateActivation
  /** How castUlt treats the cast. 'energy' (default): kit zeroes `u.energy`, engine detects the
   *  drop, logs ENERGY_LOSS and refunds +5 (sp_base). 'none': kit pays its own non-Energy gauge
   *  (SD/Newbud/Coreflame/Aureus/Recollection/MMR); no ENERGY_LOSS, no +5 refund, but
   *  onAfterUlt/onAllyUlt hooks still fire. */
  ultConsumption?: 'energy' | 'none'
  /** UI/log mirror of the resource that gates the Ultimate for non-Energy kits. The engine owns
   *  the values (no UI-side re-derivation); snapshots copy this into the unit state. */
  ultResource?: (sim: SimApi, u: Unit, ctx: KitRuntime) => { label: string; value: number; max: number } | undefined
  /** choose basic/skill/ult AFTER ult opportunity was handled */
  decide(sim: SimApi, u: Unit, ctx: KitRuntime): Action
  /** Withhold the automatic Ult at full Energy for a kit-specific reason. */
  holdUlt?(sim: SimApi, u: Unit, ctx: KitRuntime): boolean
  /** A kit-specific exception to the one-Ult-per-turn guard: Cyrene's Verse ◦ Vow ∞
   *  immediately enables a second Ultimate (Reunion at First Sight) in the same turn. */
  allowSecondUlt?(sim: SimApi, u: Unit, ctx: KitRuntime): boolean
  /** Moze: "Moze can still use his Ultimate during his Departed state" (Talent 122304 note). A
   *  Departed char has no turns at all, so the sim resolves the full-Energy Ult off-order instead
   *  (no turnPrologue/endTick: DoT ticks and buff decay stay frozen while Departed). */
  ultWhileDeparted?: boolean
  /** §10/§19 mode-dependent ability availability (e.g. Firefly Complete Combustion, which turns
   *  Basic/Skill into their enhanced variants and suppresses the Ult). Absent = always
   *  `DEFAULT_AVAILABILITY` (normal basic/skill/ult). Derived from the kit's own runtime state. */
  availability?(sim: SimApi, u: Unit, ctx: KitRuntime): AvailabilityState
  perform(sim: SimApi, u: Unit, action: Action, ctx: KitRuntime): void
  onStart?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  onTurnStart?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  onKill?(sim: SimApi, u: Unit, victim: Unit, ctx: KitRuntime): void
  /** Killing-blow interception (Khaslana 140805): return true to cancel the death. Called before
   *  the unit is marked dead, so the kit can restore HP / launch a death-triggered action. */
  onLethal?(sim: SimApi, u: Unit, killer: Unit, ctx: KitRuntime): boolean
  onTurnEnd?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** Firefly: Complete Combustion countdown expired */
  onCcEnd?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** §P5 cross-kit action interception. Fires for EVERY living ally kit BEFORE the acting unit's
   *  ability resolves. Return true to HIJACK the action: the actor's `perform` is then skipped and
   *  the hijacking kit resolves it itself (Cerydra Coup de Main: resolve the original free of its
   *  cost, then the paid copy). */
  onBeforeAction?(sim: SimApi, actor: Unit, action: Action, ctx: KitRuntime): boolean
  /** §P4 Assist Skill offer. Fires for EVERY living ally kit BEFORE `actor`'s turn is decided;
   *  return true if this kit offers `actor` a granted Assist Skill right now (Himeko • Nova Talent
   *  151004). The engine then replaces the actor's chosen ability with an `{kind:'assist'}` action,
   *  which consumes the actor's turn and dispatches to this kit's `runAssist`. `provider` = the
   *  offering kit's own unit (Nova), `actor` = the ally about to use it. */
  assistReady?(sim: SimApi, provider: Unit, actor: Unit, ctx: KitRuntime): boolean
  /** §P4 resolve `actor`'s Assist Skill. Called on the provider kit once the engine has routed an
   *  `{kind:'assist'}` action to it. `actor` = the ally spending its turn; the attack itself is
   *  attributed to `provider` (Nova) and is typed as a Skill. */
  runAssist?(sim: SimApi, provider: Unit, actor: Unit, ctx: KitRuntime): void
  /** display name/id of the granted Assist Skill for action cards/logs */
  assistAbilityName?: string
  assistAbilityId?: string
  /** After any unit deals damage (fires for ALL kits, not just attacker's) */
  onAfterAttack?(sim: SimApi, attacker: Unit, target: Unit, dmgType: DmgType, ctx: KitRuntime, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number): void
  /** After `actor` finishes using an ability (Basic / Skill / Ultimate / Enhance / Assist).
   *  Fires for EVERY living ally char kit with that kit's runtime in `ctx`; `actor` is the user.
   *  One engine choke point for "after X uses an ability" — kits must not duplicate it per branch. */
  onAfterAbility?(sim: SimApi, actor: Unit, action: Action, ctx: KitRuntime): void
  /** the outermost attack of `attacker` closed; `totalDmg` is the HP damage every hit of that
   *  attack dealt (nested Follow-Ups resolve as their own attacks and are excluded). */
  onAttackEnd?(sim: SimApi, attacker: Unit, totalDmg: number, ctx: KitRuntime): void
  /** the shared Punchline pool changed (fires for EVERY living ally char kit; delta signed). */
  onPunchlineChange?(sim: SimApi, u: Unit, delta: number, before: number, after: number, ctx: KitRuntime): void
  /** the Path of Elation ascension (Aeon ★ Aha's Faces of Elation) toggled active/inactive. */
  onElationAscension?(sim: SimApi, u: Unit, active: boolean, ctx: KitRuntime): void
  onAdditionalDamage?(sim: SimApi, attacker: Unit, target: Unit, ctx: KitRuntime, dmg?: number, appliedDmg?: number): void
  /** Resolution window for this kit's `onAfterAttack` (§13). Default `hit` = per-hit (historical
   *  order). `attack` = defer to the end of the whole attack, so the attack's own remaining hits
   *  land before an AoE after-attack proc (Yao Guang Great Boon on a Blast). */
  afterAttackWindow?: TriggerWindow
  /** When an ally's turn begins (fires for OTHER kits, not the acting unit's) */
  onAllyTurnStart?(sim: SimApi, ally: Unit, ctx: KitRuntime): void
  /** another ally's ability targets `target` (Dan Heng Talent trigger) */
  onAllyTargeted?(sim: SimApi, target: Unit, caster: Unit, ctx: KitRuntime, single?: boolean): void
  /** Cyrene's Demiurge applied one of the named "This Ode" buffs to this unit. */
  onOdeApplied?(sim: SimApi, odeName: string, ctx: KitRuntime): void
  /** Demiurge used a Memosprite Skill; kits holding a Cyrene Ode react (Ode to Earth/Sky). */
  onDemiurgeSkill?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** display name for a summon/transformed turn before its action starts (Khaslana). */
  summonActionName?(sim: SimApi, summon: Unit, owner: Unit, ctx: KitRuntime): string | undefined
  /** fired on EVERY unit's action end (ally or enemy) — canon <after any target takes action> (Hyacine Take Sky) */
  onAllyActionEnd?(sim: SimApi, actor: Unit, ctx: KitRuntime): void
  /** When an ally memosprite starts its AV-timeline turn (before the owner's onSummonTurn). */
  onAllyMemospriteTurnStart?(sim: SimApi, u: Unit, summon: Unit, ctx: KitRuntime): void
  /** An ally's memosprite was just summoned (owner = summoning character; u = listener kit's unit). */
  onAllyMemospriteSummon?(sim: SimApi, u: Unit, summon: Unit, ctx: KitRuntime): void
  /** An ALLY MEMOSPRITE finished an action — both paths: its AV-timeline turn and an inline Extra
   *  Turn. Broadcast to EVERY living ally char kit; `u` is the listening char, `summon` the acting
   *  memosprite (Evernight A1 "when Evernight or an ally memosprite uses an ability", TB Remembrance
   *  E2 "when ally memosprites aside from Mem take action"). Not fired for true summons
   *  (`sharesOwnerBuffs`), and not for a memosprite the loop merely passes over. */
  onAllyMemospriteAct?(sim: SimApi, u: Unit, summon: Unit, ctx: KitRuntime): void
  /** When an ally casts Ultimate (fires for OTHER kits) */
  onAllyUlt?(sim: SimApi, ally: Unit, ctx: KitRuntime): void
  /** When this kit's own unit casts Ultimate (caster-side hook; `onAllyUlt` excludes self) */
  onSelfUlt?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** When an ally defeats an enemy (fires for OTHER kits, not the killer's) */
  onAllyKill?(sim: SimApi, killer: Unit, victim: Unit, ctx: KitRuntime): void
  /** When the kit's own unit is defeated (owner-death cleanup: state, summons) */
  /** Enemy changed phase: clear kit-side per-enemy runtime marks (buffs/DoTs already handled generically). */
  onEnemyPhaseChange?(sim: SimApi, enemy: Unit, ctx: KitRuntime): void
  onUnitDeath?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** When any ally character is defeated (knocked down). Fires for other allies' kits; `ally` is the defeated ally. */
  onAllyDeath?(sim: SimApi, ally: Unit, ctx: KitRuntime): void
  /** When a weakness break occurs. `dmg` = the Break DMG applied (optional; 4-arg impls stay valid) */
  onBreak?(sim: SimApi, breaker: Unit, victim: Unit, ctx: KitRuntime, dmg?: number): void
  /** When an ally character takes damage from an enemy attack (fires for ALL kits) */
  onAllyHit?(sim: SimApi, attacker: Unit, target: Unit, dmg: number, ctx: KitRuntime): void
  /** When a unit's action is skipped because it is Frozen (fires for ALL kits) */
  onFrozenTurn?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** Before a broken enemy recovers at turn start; return true to keep it Broken. */
  onEnemyBreakRecover?(sim: SimApi, u: Unit, enemy: Unit, ctx: KitRuntime): boolean
  /**
   * When a DoT on an enemy deals its turn-start tick damage. Fires for EVERY living ally char kit,
   * not just the DoT source's: `attacker` is the DoT's own source (may be another kit or a breaker),
   * `owner` is the unit whose kit this is — resolve buffs/energy/ATK scaling from `owner`, gate
   * source-specific effects on `attacker`. `dmg` = damage actually applied (post-interception).
   * 4/5/6-parameter implementations stay valid (extra params are ignored).
   */
  onDoTTick?(sim: SimApi, attacker: Unit, target: Unit, dot: DoT, ctx: KitRuntime, owner: Unit, dmg?: number): void
  /** Multiplier on DoT damage sourced by this kit's unit (turn-start ticks and triggered DoT
   *  hits) for target-state-conditional DMG bonuses that must also apply outside hit windows. */
  dotDamageMult?(sim: SimApi, attacker: Unit, target: Unit, dot: DoT, ctx: KitRuntime): number
  /** Any DoT damage instance on an enemy target: turn-start tick (`via='tick'`) or triggered
   *  detonation/burst (`via='trigger'`). Kits reacting to all DoT damage (Firekiss, Hysilens Zone,
   *  Arcana stacks, Kafka E4) implement this; tick-only hooks fall back when it is absent. */
  onDoTDamage?(sim: SimApi, attacker: Unit, target: Unit, dot: DoT, ctx: KitRuntime, owner: Unit, dmg: number, via: 'tick' | 'trigger'): void
  /** The wearer lands a non-CRIT hit on a crit-eligible attack (Sleep Like the Dead crit-rate window) */
  onNonCrit?(sim: SimApi, u: Unit, target: Unit, ctx: KitRuntime): void
  /** An enemy begins its turn (the missing enemy-turn hook — Erode-style per-enemy-turn effects) */
  onEnemyTurnStart?(sim: SimApi, u: Unit, enemy: Unit, ctx: KitRuntime): void
  /** An enemy finishes its turn (fires for ALL kits after the enemy acted — Phainon Soulscorch Edict counters) */
  onEnemyTurnEnd?(sim: SimApi, u: Unit, enemy: Unit, ctx: KitRuntime): void
  /** When an ally character is healed (fires for ALL kits; Himeko A6 re-apply). `src` = healer */
  onAllyHeal?(sim: SimApi, target: Unit, amount: number, ctx: KitRuntime, src?: Unit): void
  /** When an ally character receives a Shield buff (fires for ALL kits; Phainon A2 shield half). `src` = shield provider */
  onAllyShield?(sim: SimApi, target: Unit, amount: number, ctx: KitRuntime, src?: Unit): void
  /** An ally character lost HP by ANY cause (combat damage, DoT, kit drains/costs). Fires for ALL kits
   *  after `fireAllyHpLoss`; canon 140704 (Castorice Newbud) is fed from here. */
  onAllyHpLoss?(sim: SimApi, u: Unit, target: Unit, amt: number, ctx: KitRuntime): void
  /** When one of the owner's buffs expires naturally (Fu Xuan Knowledge unwind) */
  /** When a buff is removed/dispelled (not natural expiry); used for immediate CC cleanup. */
  onBuffRemoved?(sim: SimApi, u: Unit, b: Buff, ctx: KitRuntime): void
  /** When any unit's buff is removed/dispelled (not natural expiry). */
  onAnyBuffRemoved?(sim: SimApi, u: Unit, b: Buff, ctx: KitRuntime): void
  /** When an ally adds a Weakness to an enemy target. */
  onWeaknessApplied?(sim: SimApi, source: Unit, target: Unit, elem: Elem, ctx: KitRuntime): void
  onBuffExpire?(sim: SimApi, u: Unit, b: Buff, ctx: KitRuntime): void
  /** §6 `onApply`: a buff/debuff landed on ANY unit — fresh, re-stacked or refreshed. Fires for
   *  ALL kits right after the `BUFF_/DEBUFF_APPLIED|STACKED|REFRESHED` emit, so the effect is
   *  already on the unit when the hook reads it. `b.debuff` splits OnBuffApplied / OnDebuffApplied
   *  from the spec's list (one hook, not two). `src` = applier via `b.sourceId`, undefined when the
   *  applier is dead or unset. The mirror image of `onBuffExpire`. */
  onBuffApplied?(sim: SimApi, u: Unit, b: Buff, ctx: KitRuntime, src?: Unit): void
  /** When an owner-controlled summon (e.g. Numby) acts — replaces the built-in LL logic */
  onSummonTurn?(sim: SimApi, summon: Unit, owner: Unit, ctx: KitRuntime): void
  /** When a new battle wave starts (wave 1 fires at battle start) */
  onWaveStart?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** the current wave's enemies are all defeated (multi-wave only) */
  onWaveEnd?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** a new cycle begins (MoC: first cycle of a wave = 150 AV, then 100) */
  onCycleStart?(sim: SimApi, u: Unit, cycle: number, ctx: KitRuntime): void
  onCycleEnd?(sim: SimApi, u: Unit, cycle: number, ctx: KitRuntime): void
  /** When a debuff is successfully applied via applyDebuff (Acheron talent triggers from any debuff) */
  onDebuffInflict?(sim: SimApi, source: Unit, target: Unit, ctx: KitRuntime): void
  /** When a one-shot `debuffResist` buff blocks an application (Yukong A2 cooldown). */
  onDebuffResisted?(sim: SimApi, u: Unit, buff: Buff, ctx: KitRuntime): void
  /** Before an enemy applies a debuff to an ally; return true to resist it. */
  onDebuffIncoming?(sim: SimApi, u: Unit, source: Unit, target: Unit, kind: DebuffCategory | undefined, ctx: KitRuntime): boolean
  /** An enemy just inflicted a Crowd Control debuff on an ally (SW LV.999 "McAwolfee 999" Firewall). */
  onEnemyCrowdControl?(sim: SimApi, u: Unit, source: Unit, target: Unit, ctx: KitRuntime): void
  /** Aha Instant battle event: this character uses their Elation Skill 1 time (Sparxie Great Encore).
   *  Fired by Aha's turn for every Elation-Skill-capable unit, in roster (participant-ID) order. */
  onAhaInstant?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** Any unit (self or an ally) used an Elation Skill; `user` is the caster. */
  onElationSkill?(sim: SimApi, user: Unit, ctx: KitRuntime): void
  onAhaEnd?(sim: SimApi, u: Unit, ctx: KitRuntime): void
  /** When an ally character regenerates Energy: `amount` is pre-cap regen after ERR,
   *  `gained` is the actual Energy added. Fires for ALL kits. */
  onAllyEnergy?(sim: SimApi, unit: Unit, amount: number, gained: number, ctx: KitRuntime): void
  /** Generic SP resource listeners (fired by ResourceSystem without importing kits). */
  onSpChanged?(sim: SimApi, unit: Unit, event: ResourceChangedEvent, ctx: KitRuntime): void
  onSpGained?(sim: SimApi, unit: Unit, event: ResourceChangedEvent, ctx: KitRuntime): void
  onSpSpent?(sim: SimApi, unit: Unit, event: ResourceChangedEvent, ctx: KitRuntime): void
  /** Ordering for SP hooks (lower first; ties keep roster order). Lets existing kit hook order be
   *  preserved without ResourceSystem knowing concrete kit ids. */
  resourceHookOrder?: number
  /** Energy-less kit received an Energy Regeneration effect (Phainon A2 → Coreflame). The normal
   *  `onAllyEnergy` hook never sees these units because `gainEnergy` has no bar to fill. */
  onEnergyRegenReceived?(sim: SimApi, unit: Unit, amount: number, ctx: KitRuntime): void
  /** When a unit gains Certified Banger (fires for ALL kits; Evanescia CB<->Energy exchange) */
  onCbGain?(sim: SimApi, gainer: Unit, pts: number, ctx: KitRuntime): void
  /** When a unit's Certified Banger state expires (fires for ALL kits; Evanescia A6 conversion) */
  onCbEnd?(sim: SimApi, holder: Unit, pts: number, ctx: KitRuntime): void
}

/** mutable per-unit runtime bag owned by the kit */
export type KitRuntime = Record<string, unknown>
