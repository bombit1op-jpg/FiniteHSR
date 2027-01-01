import type { Unit } from '../entities/Unit'
import type { TargetOverride } from '../combat/TargetOverride'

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

/** Mutable battle state — one home for the primitive fields that used to sit directly on
 *  `Simulator` (TODO L87 BattleState). Fields are private; gameplay reads through readonly
 *  getters and mutates through the controlled operations below. Registries (roster/kits/
 *  runtimes/gearMap), infra (cfg/logger/rngf/uid) and hook arrays (hpLoss*) stay on `Simulator`. */
export class BattleState {
  private _avElapsed = 0
  private _totalAv = 0
  private _wave = 1
  private _waveCount = 1
  private _attackSeq = 0
  private _atkKey = ''
  private _atkAct = ''
  private _actSeq = 0
  private _cycle = 0
  private _rollCount = 0
  private _logLines: string[] = []
  private _accounts = new Map<string, DamageAccount>()
  private _ownerDamage = new Map<string, number>()
  private _ownerSkill = new Map<string, Map<string, number>>()
  private _ownerAxis = new Map<string, Map<string, number>>()
  private _ownerElem = new Map<string, Map<string, number>>()
  private _endReason?: string
  private _forcedDefeat?: string
  private _lastHitTarget?: Unit
  private _lastUltOutOfTurn = false
  private _inBattleStart = false
  private _punchline = 0
  private _punchlinePeakValue = 0
  private _currentActor?: Unit
  private _activeTurnActor?: Unit
  private _ultDuringActor?: Unit
  private _toughRed = 0
  private _attackToughRed = 0
  private _attackToughByTarget: Record<string, number> = {}
  private _attackBrokenBefore: Record<string, boolean> = {}
  private _toughKey = ''
  private _lastAbilityTarget?: Unit | 'team'
  private _buffLog: BuffLogEntry[] = []
  private _battleTurn = 0
  private _turnCount = new Map<string, number>()
  private _targetOverrides = new Map<string, TargetOverride>()

  get avElapsed(): number { return this._avElapsed }
  /** cumulative battle length in AV: never rewinds at wave transitions, so duration and DMG/AV
   *  stay true even though the displayed clock restarts at the current cycle start each wave. */
  get totalAv(): number { return this._totalAv }
  /** current battle wave (1-indexed) and total wave count */
  get wave(): number { return this._wave }
  get waveCount(): number { return this._waveCount }
  /** attack grouping: increments when a NEW attack begins (distinct attacker/type/AV slot).
   *  Multi-hit attacks (split distributions) share one seq; skill→FUA chains get separate seqs. */
  get attackSeq(): number { return this._attackSeq }
  get atkKey(): string { return this._atkKey }
  get atkAct(): string { return this._atkAct }
  /** activation identity counter: `newAttack()` starts a fresh activation even at equal AV */
  get actSeq(): number { return this._actSeq }
  /** current cycle (0-indexed; first cycle of a wave = 150 AV, then 100) */
  get cycle(): number { return this._cycle }
  /** number of RNG rolls taken so far (§11/§42 determinism replay) */
  get rollCount(): number { return this._rollCount }
  /** legacy line list — byte-compatible, consumed by debug-kits assertions and the UI */
  get logLines(): readonly string[] { return this._logLines }
  get accounts(): ReadonlyMap<string, DamageAccount> { return this._accounts }
  /** damage folded to the OWNER: key = owner unit id, value = that unit's own damage + all its summons' */
  get ownerDamage(): ReadonlyMap<string, number> { return this._ownerDamage }
  /** same fold, split by damage label (kit ability name / 'dot Burn' / 'break' / …) */
  get ownerSkill(): ReadonlyMap<string, ReadonlyMap<string, number>> { return this._ownerSkill }
  /** same fold, split by damage axis: attack type (basic/skill/ult/fua/add/mem_skill/elation)
   *  or damage source (break/superbreak/dot/true) — one map, buckets are disjoint */
  get ownerAxis(): ReadonlyMap<string, ReadonlyMap<string, number>> { return this._ownerAxis }
  /** same fold, split by the ELEMENT of the damage (Physical/Fire/…); drives the per-source
   *  element report (§11 Attribute-разрез). Only hits that carry an element land here. */
  get ownerElem(): ReadonlyMap<string, ReadonlyMap<string, number>> { return this._ownerElem }
  get endReason(): string | undefined { return this._endReason }
  /** set by an encounter mechanic that ends the battle in defeat (e.g. all characters Dreamed) */
  get forcedDefeat(): string | undefined { return this._forcedDefeat }
  get lastHitTarget(): Unit | undefined { return this._lastHitTarget }
  get lastUltOutOfTurn(): boolean { return this._lastUltOutOfTurn }
  /** battle-start phase (initBattle): battle-start debuffs are NOT ability actions (transcript #18)
   *  — Acheron gains no Slashed Dream from them; only an action can wrap/enclose a debuff. */
  get inBattleStart(): boolean { return this._inBattleStart }
  /** team-shared Punchline pool (Path of Elation) — scales Elation DMG */
  get punchline(): number { return this._punchline }
  /** highest the shared pool reached this battle (Aha drains it back to 0) */
  get _punchlinePeak(): number { return this._punchlinePeakValue }
  get currentActor(): Unit | undefined { return this._currentActor }
  /** Unit whose turn is currently executing inside TurnManager.takeTurn. */
  get activeTurnActor(): Unit | undefined { return this._activeTurnActor }
  /** Ally whose turn is currently active when an out-of-turn Ultimate resolves. */
  get ultDuringActor(): Unit | undefined { return this._ultDuringActor }
  /** toughness actually reduced by the current/most recent hit (Xueyi Karma reads it in onAfterAttack) */
  get toughRed(): number { return this._toughRed }
  /** toughness damage of the current attack incl. already-Broken targets (Dahlia Super Break conversion) */
  get attackToughRed(): number { return this._attackToughRed }
  /** per-target toughness damage accumulated during the current attack (incl. already-Broken targets) */
  get attackToughByTarget(): Readonly<Record<string, number>> { return this._attackToughByTarget }
  /** whether each attacked target was already Broken at the start of the current attack */
  get attackBrokenBefore(): Readonly<Record<string, boolean>> { return this._attackBrokenBefore }
  /** toughness key of the current attack; DamagePipeline resets attackToughRed on a new attack */
  get toughKey(): string { return this._toughKey }
  /** ally targeted by the current action ('team' = every-ally cast); reset per ultimate */
  get lastAbilityTarget(): Unit | 'team' | undefined { return this._lastAbilityTarget }
  /** every buff application, incl. re-applies; lets checks verify transient buffs after the battle */
  get buffLog(): readonly BuffLogEntry[] { return this._buffLog }
  get battleTurn(): number { return this._battleTurn }
  get turnCount(): ReadonlyMap<string, number> { return this._turnCount }
  /** forced-target / Taunt marks, keyed by the ATTACKER's unit id (see combat/TargetOverride) */
  get targetOverrides(): ReadonlyMap<string, TargetOverride> { return this._targetOverrides }

  // ---- controlled operations for related state changes --------------------------------

  beginBattleStart(): void { this._inBattleStart = true }
  endBattleStart(): void { this._inBattleStart = false }

  /** Advance the shared timeline clock by one delta. */
  advanceClock(delta: number): void { this._avElapsed += delta; this._totalAv += delta }
  /** Rewind only the display clock at a new wave (cumulative totalAv keeps running). */
  resetWaveClock(avElapsed: number): void { this._avElapsed = avElapsed }
  setWaveCount(count: number): void { this._waveCount = count }
  enterWave(): number { return ++this._wave }
  enterCycle(cycle: number): void { this._cycle = cycle }
  finish(reason: string): void { this._endReason = reason }
  setForcedDefeat(reason: string): void { this._forcedDefeat = reason }

  /** Increment the global battle turn counter. */
  advanceBattleTurn(): number { return ++this._battleTurn }
  /** Start one unit turn: increments the global battle turn and this unit's own turn index. */
  beginUnitTurn(unitId: string): number {
    this.advanceBattleTurn()
    const next = (this._turnCount.get(unitId) ?? 0) + 1
    this._turnCount.set(unitId, next)
    return next
  }
  setUnitTurnCount(unitId: string, count: number): void { this._turnCount.set(unitId, count) }

  recordRoll(): number { return ++this._rollCount }
  recordLogLine(line: string): void { this._logLines.push(line) }
  clearLogLines(): void { this._logLines.length = 0 }
  appendBuffLog(entry: BuffLogEntry): void { this._buffLog.push(entry) }
  setPunchline(value: number): number {
    this._punchline = value
    if (value > this._punchlinePeakValue) this._punchlinePeakValue = value
    return value
  }

  setCurrentActor(u: Unit | undefined): Unit | undefined {
    const prev = this._currentActor; this._currentActor = u; return prev
  }
  setActiveTurnActor(u: Unit | undefined): Unit | undefined {
    const prev = this._activeTurnActor; this._activeTurnActor = u; return prev
  }
  setUltDuringActor(u: Unit | undefined): Unit | undefined {
    const prev = this._ultDuringActor; this._ultDuringActor = u; return prev
  }
  setLastUltOutOfTurn(v: boolean): void { this._lastUltOutOfTurn = v }
  setLastAbilityTarget(t: Unit | 'team' | undefined): void { this._lastAbilityTarget = t }
  setLastHitTarget(u: Unit | undefined): void { this._lastHitTarget = u }

  /** Open one resolved hit's attack identity. Non-sequential hits keep prior attack/activation ids. */
  beginAttackIdentity(atkKey: string, actKey: string, toughKey: string, sequential: boolean): { newAttack: boolean; newToughness: boolean } {
    let newAttack = false
    if (sequential && atkKey !== this._atkKey) {
      this._atkKey = atkKey
      this._attackSeq++
      newAttack = true
    }
    if (sequential) this._atkAct = actKey
    const newToughness = toughKey !== this._toughKey
    if (newToughness) this._toughKey = toughKey
    return { newAttack, newToughness }
  }
  /** Kit-requested new activation: next hit starts a new attack sequence at equal AV. */
  resetAttackActivation(): void {
    this._atkKey = ''
    this._toughKey = ''
    this._actSeq++
  }
  /** Enemy built-in attack bypasses DamagePipeline but must still own a fresh attack sequence. */
  mintEnemyAttackIdentity(actorId: string, totalAv: number): void {
    this._attackSeq++
    this._actSeq++
    this._atkKey = `${actorId}|enemy|${totalAv}`
    this._atkAct = `${actorId}|${this._actSeq}`
  }
  /** Open a fresh attack sequence without opening an activation (probe/new attack bookkeeping). */
  bumpAttackSeq(): number { return ++this._attackSeq }
  /** Restore the attack identity captured by a TriggerQueue window. */
  restoreAttackIdentity(attackSeq: number, atkAct: string): void {
    this._attackSeq = attackSeq
    this._atkAct = atkAct
  }
  setToughRed(v: number): void { this._toughRed = v }
  addToughRed(v: number): void { this._toughRed += v }
  addAttackToughRed(v: number): void { this._attackToughRed += v }
  recordAttackTough(targetId: string, red: number): void {
    if (red <= 0) return
    this._attackToughByTarget[targetId] = (this._attackToughByTarget[targetId] ?? 0) + red
  }
  noteAttackBrokenBefore(targetId: string, broken: boolean): void {
    if (!(targetId in this._attackBrokenBefore)) this._attackBrokenBefore[targetId] = broken
  }
  resetAttackToughWindow(): void {
    this._attackToughRed = 0
    this._attackToughByTarget = {}
    this._attackBrokenBefore = {}
  }

  setTargetOverride(attackerId: string, override: TargetOverride): void { this._targetOverrides.set(attackerId, override) }
  deleteTargetOverride(attackerId: string): void { this._targetOverrides.delete(attackerId) }
  clearTargetOverridesFrom(sourceId: string): void {
    for (const [attackerId, override] of this._targetOverrides) if (override.sourceId === sourceId) this._targetOverrides.delete(attackerId)
  }

  /** Damage report bookkeeping: per-source name totals and owner-folded skill/axis/element maps. */
  addDamageAccount(name: string, skill: string, dmg: number): void {
    let a = this._accounts.get(name)
    if (!a) { a = { total: 0, bySkill: {} }; this._accounts.set(name, a) }
    a.total += dmg
    a.bySkill[skill] = (a.bySkill[skill] ?? 0) + dmg
  }
  foldOwnerDamage(ownerId: string, skill: string, dmg: number, bucket: string, elem?: string): void {
    this._ownerDamage.set(ownerId, (this._ownerDamage.get(ownerId) ?? 0) + dmg)
    let s = this._ownerSkill.get(ownerId)
    if (!s) { s = new Map(); this._ownerSkill.set(ownerId, s) }
    s.set(skill, (s.get(skill) ?? 0) + dmg)
    let x = this._ownerAxis.get(ownerId)
    if (!x) { x = new Map(); this._ownerAxis.set(ownerId, x) }
    x.set(bucket, (x.get(bucket) ?? 0) + dmg)
    if (elem) {
      let el = this._ownerElem.get(ownerId)
      if (!el) { el = new Map(); this._ownerElem.set(ownerId, el) }
      el.set(elem, (el.get(elem) ?? 0) + dmg)
    }
  }
}
