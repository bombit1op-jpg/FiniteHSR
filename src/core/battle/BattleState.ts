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
 *  `Simulator` (TODO L87 BattleState). `Simulator` keeps thin get/set accessors for every
 *  field, so the SimApi surface kits/gear/debug code against (`sim.wave`, `sim.accounts`,
 *  `sim.currentActor`, …) is unchanged. Registries (roster/kits/runtimes/gearMap), infra
 *  (cfg/logger/rngf/uid) and hook arrays (hpLoss*) stay on `Simulator` by design. */
export class BattleState {
  avElapsed = 0
  /** cumulative battle length in AV: never rewinds at wave transitions, so duration and DMG/AV
   *  stay true even though the displayed clock restarts at the current cycle start each wave. */
  totalAv = 0
  /** current battle wave (1-indexed) and total wave count */
  wave = 1
  waveCount = 1
  /** attack grouping: increments when a NEW attack begins (distinct attacker/type/AV slot).
   *  Multi-hit attacks (split distributions) share one seq; skill→FUA chains get separate seqs. */
  attackSeq = 0
  atkKey = ''
  atkAct = ''
  /** activation identity counter: `newAttack()` starts a fresh activation even at equal AV */
  actSeq = 0
  /** current cycle (0-indexed; first cycle of a wave = 150 AV, then 100) */
  cycle = 0
  /** number of RNG rolls taken so far (§11/§42 determinism replay) */
  rollCount = 0
  /** legacy line list — byte-compatible, consumed by debug-kits assertions and the UI */
  logLines: string[] = []
  accounts = new Map<string, DamageAccount>()
  /** damage folded to the OWNER: key = owner unit id, value = that unit's own damage + all its summons' */
  ownerDamage = new Map<string, number>()
  /** same fold, split by damage label (kit ability name / 'dot Burn' / 'break' / …) */
  ownerSkill = new Map<string, Map<string, number>>()
  /** same fold, split by damage axis: attack type (basic/skill/ult/fua/add/mem_skill/elation)
   *  or damage source (break/superbreak/dot/true) — one map, buckets are disjoint */
  ownerAxis = new Map<string, Map<string, number>>()
  /** same fold, split by the ELEMENT of the damage (Physical/Fire/…); drives the per-source
   *  element report (§11 Attribute-разрез). Only hits that carry an element land here. */
  ownerElem = new Map<string, Map<string, number>>()
  endReason?: string
  /** set by an encounter mechanic that ends the battle in defeat (e.g. all characters Dreamed) */
  forcedDefeat?: string
  lastHitTarget?: Unit
  lastUltOutOfTurn = false
  /** unit ids granted an immediate turn (manual mode): act first at the next zero-AV slot */
  /** battle-start phase (initBattle): battle-start debuffs are NOT ability actions (transcript #18)
   *  — Acheron gains no Slashed Dream from them; only an action can wrap/enclose a debuff. */
  inBattleStart = false
  /** team-shared Punchline pool (Path of Elation) — scales Elation DMG */
  punchline = 0
  /** highest the shared pool reached this battle (Aha drains it back to 0) */
  _punchlinePeak = 0
  currentActor?: Unit
  /** Unit whose turn is currently executing inside TurnManager.takeTurn. */
  activeTurnActor?: Unit
  /** Ally whose turn is currently active when an out-of-turn Ultimate resolves. */
  ultDuringActor?: Unit
  /** toughness actually reduced by the current/most recent hit (Xueyi Karma reads it in onAfterAttack) */
  toughRed = 0
  /** toughness damage of the current attack incl. already-Broken targets (Dahlia Super Break conversion) */
  attackToughRed = 0
  /** per-target toughness damage accumulated during the current attack (incl. already-Broken targets) */
  attackToughByTarget: Record<string, number> = {}
  /** whether each attacked target was already Broken at the start of the current attack */
  attackBrokenBefore: Record<string, boolean> = {}
  /** toughness key of the current attack; DamagePipeline resets attackToughRed on a new attack */
  toughKey = ''
  /** ally targeted by the current action ('team' = every-ally cast); reset per ultimate */
  lastAbilityTarget?: Unit | 'team'
  /** every buff application, incl. re-applies; lets checks verify transient buffs after the battle */
  buffLog: BuffLogEntry[] = []
  battleTurn = 0
  turnCount = new Map<string, number>()
  /** forced-target / Taunt marks, keyed by the ATTACKER's unit id (see combat/TargetOverride) */
  targetOverrides = new Map<string, TargetOverride>()

  // ---- controlled operations for related state changes --------------------------------

  beginBattleStart(): void { this.inBattleStart = true }
  endBattleStart(): void { this.inBattleStart = false }

  /** Advance the shared timeline clock by one delta. */
  advanceClock(delta: number): void { this.avElapsed += delta; this.totalAv += delta }
  /** Rewind only the display clock at a new wave (cumulative totalAv keeps running). */
  resetWaveClock(avElapsed: number): void { this.avElapsed = avElapsed }
  enterWave(): number { return ++this.wave }
  enterCycle(cycle: number): void { this.cycle = cycle }
  finish(reason: string): void { this.endReason = reason }
  setForcedDefeat(reason: string): void { this.forcedDefeat = reason }

  /** Start one unit turn: increments the global battle turn and this unit's own turn index. */
  beginUnitTurn(unitId: string): number {
    this.battleTurn++
    const next = (this.turnCount.get(unitId) ?? 0) + 1
    this.turnCount.set(unitId, next)
    return next
  }

  recordRoll(): number { return ++this.rollCount }
  recordLogLine(line: string): void { this.logLines.push(line) }
  setPunchline(value: number): number {
    this.punchline = value
    if (value > this._punchlinePeak) this._punchlinePeak = value
    return value
  }

  setCurrentActor(u: Unit | undefined): Unit | undefined {
    const prev = this.currentActor; this.currentActor = u; return prev
  }
  setActiveTurnActor(u: Unit | undefined): Unit | undefined {
    const prev = this.activeTurnActor; this.activeTurnActor = u; return prev
  }
  setUltDuringActor(u: Unit | undefined): Unit | undefined {
    const prev = this.ultDuringActor; this.ultDuringActor = u; return prev
  }
  setLastUltOutOfTurn(v: boolean): void { this.lastUltOutOfTurn = v }
  setLastAbilityTarget(t: Unit | 'team' | undefined): void { this.lastAbilityTarget = t }
  setLastHitTarget(u: Unit | undefined): void { this.lastHitTarget = u }

  /** Open one resolved hit's attack identity. Non-sequential hits keep prior attack/activation ids. */
  beginAttackIdentity(atkKey: string, actKey: string, toughKey: string, sequential: boolean): { newAttack: boolean; newToughness: boolean } {
    let newAttack = false
    if (sequential && atkKey !== this.atkKey) {
      this.atkKey = atkKey
      this.attackSeq++
      newAttack = true
    }
    if (sequential) this.atkAct = actKey
    const newToughness = toughKey !== this.toughKey
    if (newToughness) this.toughKey = toughKey
    return { newAttack, newToughness }
  }
  /** Kit-requested new activation: next hit starts a new attack sequence at equal AV. */
  resetAttackActivation(): void {
    this.atkKey = ''
    this.toughKey = ''
    this.actSeq++
  }
  /** Enemy built-in attack bypasses DamagePipeline but must still own a fresh attack sequence. */
  mintEnemyAttackIdentity(actorId: string, totalAv: number): void {
    this.attackSeq++
    this.actSeq++
    this.atkKey = `${actorId}|enemy|${totalAv}`
    this.atkAct = `${actorId}|${this.actSeq}`
  }
  setToughRed(v: number): void { this.toughRed = v }
  addToughRed(v: number): void { this.toughRed += v }
  addAttackToughRed(v: number): void { this.attackToughRed += v }
  recordAttackTough(targetId: string, red: number): void {
    if (red <= 0) return
    this.attackToughByTarget[targetId] = (this.attackToughByTarget[targetId] ?? 0) + red
  }
  noteAttackBrokenBefore(targetId: string, broken: boolean): void {
    if (!(targetId in this.attackBrokenBefore)) this.attackBrokenBefore[targetId] = broken
  }
  resetAttackToughWindow(): void {
    this.attackToughRed = 0
    this.attackToughByTarget = {}
    this.attackBrokenBefore = {}
  }

  setTargetOverride(attackerId: string, override: TargetOverride): void { this.targetOverrides.set(attackerId, override) }
  deleteTargetOverride(attackerId: string): void { this.targetOverrides.delete(attackerId) }
  clearTargetOverridesFrom(sourceId: string): void {
    for (const [attackerId, override] of this.targetOverrides) if (override.sourceId === sourceId) this.targetOverrides.delete(attackerId)
  }

  /** Damage report bookkeeping: per-source name totals and owner-folded skill/axis/element maps. */
  addDamageAccount(name: string, skill: string, dmg: number): void {
    let a = this.accounts.get(name)
    if (!a) { a = { total: 0, bySkill: {} }; this.accounts.set(name, a) }
    a.total += dmg
    a.bySkill[skill] = (a.bySkill[skill] ?? 0) + dmg
  }
  foldOwnerDamage(ownerId: string, skill: string, dmg: number, bucket: string, elem?: string): void {
    this.ownerDamage.set(ownerId, (this.ownerDamage.get(ownerId) ?? 0) + dmg)
    let s = this.ownerSkill.get(ownerId)
    if (!s) { s = new Map(); this.ownerSkill.set(ownerId, s) }
    s.set(skill, (s.get(skill) ?? 0) + dmg)
    let x = this.ownerAxis.get(ownerId)
    if (!x) { x = new Map(); this.ownerAxis.set(ownerId, x) }
    x.set(bucket, (x.get(bucket) ?? 0) + dmg)
    if (elem) {
      let el = this.ownerElem.get(ownerId)
      if (!el) { el = new Map(); this.ownerElem.set(ownerId, el) }
      el.set(elem, (el.get(elem) ?? 0) + dmg)
    }
  }
}
