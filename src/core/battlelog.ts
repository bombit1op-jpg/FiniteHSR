/**
 * BattleLogger — the event system behind the two log views required by
 * `reference/hsr_log_format.txt` (§41: one event -> combat formatter + JSON event writer).
 *
 * Design notes (why this shape, not a rewrite of `Simulator.log`):
 *  - 1408 `log(...)` call sites across 46 files exist and ~600 `debug-kits.ts` assertions parse
 *    `sim.logLines` by exact string. Rewriting them into typed emitters would change every
 *    transcript and break every check, so `Simulator.log(msg)` keeps pushing the identical
 *    legacy line; the logger receives it as a `NOTE` event and additionally accepts an optional
 *    structured payload at the engine choke points where real data exists.
 *  - `DEBUG=0` (default) short-circuits every emit before any work: a normal sweep pays one
 *    comparison per event and behaves exactly as before.
 *  - SHA-256 is implemented in-file (K/H derived from prime roots at load) instead of importing
 *    `node:crypto`: the simulator also runs in the vite browser UI, where `node:crypto` does not
 *    exist, and state hashing must be identical in both.
 */
import { traceDamage, type DmgTrace } from './combat/DamageCalculator'
import { auditSummary, verifyInvariants, InvariantWatcher } from './battle/Invariants'
import type { Simulator } from './simulator'
import { eff, effectHitRateOf, effectResOf, isDebuff } from './combat/StatResolver'
import { dotDisplayName, dotStacks, type BuffProvenance, type DoT } from './effects/Buff'

/** DEBUG levels (§32). 0 = OFF, 1 = SUMMARY, 2 = ACTIONS, 3 = EFFECTS, 4 = DAMAGE,
 *  5 = FULL EVENT TRACE, 6 = STATE SNAPSHOT + DIFF, 7 = RNG + EVERYTHING. */
export type DebugLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** §42 run manifest. A 7-level battle takes a few hundred thousand rolls; cap the recording so a
 *  broken loop cannot grow this without bound (the raw LCG stream re-derives from the seed). */
const MAX_ROLLS = 200000

/** event vocabulary (§31). */
export type EventType =
  | 'BATTLE_START' | 'BATTLE_END'
  | 'WAVE_START' | 'WAVE_END'
  | 'CYCLE_START' | 'CYCLE_END'
  | 'ACTION_SCHEDULED' | 'ACTION_START' | 'ACTION_END' | 'ACTION_CANCELLED' | 'ACTION_SKIPPED'
  | 'ABILITY_USED' | 'TECHNIQUE_APPLIED'
  | 'HIT_START' | 'HIT_END'
  | 'DAMAGE_CALCULATED' | 'DAMAGE_DEALT'
  | 'HEAL_CALCULATED' | 'HEAL_APPLIED'
  | 'BUFF_APPLIED' | 'BUFF_STACKED' | 'BUFF_REFRESHED' | 'BUFF_EXPIRED'
  | 'DEBUFF_APPLIED' | 'DEBUFF_STACKED' | 'DEBUFF_REFRESHED' | 'DEBUFF_EXPIRED' | 'DISPELLED'
  | 'ENERGY_GAIN' | 'ENERGY_LOSS' | 'ENERGY_FULL'
  | 'SP_GAIN' | 'SP_LOSS'
  | 'RESOURCE_CHANGED'
  | 'TOUGHNESS_DAMAGE' | 'WEAKNESS_BREAK' | 'BREAK_DAMAGE' | 'SUPERBREAK' | 'SECONDARY_BAR_EMPTIED' | 'TOUGHNESS_BAR_DEPLETED'
  | 'DOT_APPLIED' | 'DOT_TICK' | 'DOT_EXPIRED'
  | 'ACTION_ADVANCE' | 'ACTION_DELAY' | 'EXTRA_TURN'
  | 'SUMMON_CREATED' | 'SUMMON_DESPAWNED'
  | 'PHASE_START' | 'PHASE_END'
  | 'BOSS_RESET' | 'ENEMY_SPAWN' | 'ENEMY_DESPAWN'
  | 'OBJECTIVE_COMPLETE' | 'ENCOUNTER_VICTORY' | 'ENCOUNTER_DEFEAT'
  | 'SHIELD_APPLIED' | 'SHIELD_ABSORBED' | 'SHIELD_BROKEN'
  | 'HP_INTERCEPT' | 'HP_REDIRECT'
  | 'CONTROL_APPLIED' | 'CONTROL_EXPIRED'
  | 'DEATH' | 'REVIVAL' | 'FLEE'
  | 'TARGET_SELECTED'
  | 'STAT_CHANGED'
  | 'STATE_SNAPSHOT'
  | 'NOTE'

/** minimum DEBUG level that records an event type (§32). */
const MIN_DEBUG: Partial<Record<EventType, DebugLevel>> = {
  BATTLE_START: 1, BATTLE_END: 1,
  ACTION_START: 2, ACTION_END: 2, ACTION_SCHEDULED: 2, ACTION_CANCELLED: 2, ACTION_SKIPPED: 2,
  ABILITY_USED: 2, TECHNIQUE_APPLIED: 2, EXTRA_TURN: 2, HIT_START: 2, HIT_END: 2, TARGET_SELECTED: 2,
  DAMAGE_CALCULATED: 4, DAMAGE_DEALT: 4, TOUGHNESS_DAMAGE: 4, WEAKNESS_BREAK: 4,
  BREAK_DAMAGE: 4, SUPERBREAK: 4, TOUGHNESS_BAR_DEPLETED: 4,
  BUFF_APPLIED: 3, BUFF_STACKED: 3, BUFF_REFRESHED: 3, BUFF_EXPIRED: 3,
  DEBUFF_APPLIED: 3, DEBUFF_STACKED: 3, DEBUFF_REFRESHED: 3, DEBUFF_EXPIRED: 3, DISPELLED: 3,
  ENERGY_GAIN: 3, ENERGY_LOSS: 3, ENERGY_FULL: 3, SP_GAIN: 3, SP_LOSS: 3, RESOURCE_CHANGED: 3,
  DOT_APPLIED: 3, DOT_TICK: 3, DOT_EXPIRED: 3, HEAL_CALCULATED: 6, HEAL_APPLIED: 3,
  SHIELD_APPLIED: 3, SHIELD_ABSORBED: 3, SHIELD_BROKEN: 3, HP_INTERCEPT: 3, HP_REDIRECT: 3,
  SUMMON_CREATED: 3, SUMMON_DESPAWNED: 3,
  PHASE_START: 2, PHASE_END: 2,
  BOSS_RESET: 2, ENEMY_SPAWN: 2, ENEMY_DESPAWN: 2,
  OBJECTIVE_COMPLETE: 2, ENCOUNTER_VICTORY: 1, ENCOUNTER_DEFEAT: 1,
  CONTROL_APPLIED: 3, CONTROL_EXPIRED: 3, DEATH: 3, REVIVAL: 3, FLEE: 3,
  ACTION_ADVANCE: 3, ACTION_DELAY: 3, STAT_CHANGED: 3, NOTE: 2,
  STATE_SNAPSHOT: 6,
}

/** COMBAT LOG section banner per event type (§5-§29). */
const SECTION: Partial<Record<EventType, string>> = {
  BATTLE_START: 'BATTLE', BATTLE_END: 'BATTLE',
  WAVE_START: 'WAVE', WAVE_END: 'WAVE',
  CYCLE_START: 'TIMELINE', CYCLE_END: 'TIMELINE',
  ACTION_START: 'ACTION', ACTION_END: 'ACTION', ACTION_SCHEDULED: 'TIMELINE',
  ACTION_ADVANCE: 'TIMELINE', ACTION_DELAY: 'TIMELINE', EXTRA_TURN: 'ACTION',
  HIT_START: 'HIT', HIT_END: 'HIT', ABILITY_USED: 'ACTION', TECHNIQUE_APPLIED: 'BATTLE',
  DAMAGE_CALCULATED: 'DAMAGE', DAMAGE_DEALT: 'DAMAGE',
  TOUGHNESS_DAMAGE: 'TOUGHNESS',
  WEAKNESS_BREAK: 'BREAK', BREAK_DAMAGE: 'BREAK', SUPERBREAK: 'BREAK', TOUGHNESS_BAR_DEPLETED: 'BREAK',
  BUFF_APPLIED: 'BUFF', BUFF_STACKED: 'BUFF', BUFF_REFRESHED: 'BUFF', BUFF_EXPIRED: 'BUFF',
  DEBUFF_APPLIED: 'DEBUFF', DEBUFF_STACKED: 'DEBUFF', DEBUFF_REFRESHED: 'DEBUFF',
  DEBUFF_EXPIRED: 'DEBUFF',
  ENERGY_GAIN: 'ENERGY', ENERGY_LOSS: 'ENERGY', ENERGY_FULL: 'ENERGY',
  SP_GAIN: 'SKILL POINTS', SP_LOSS: 'SKILL POINTS', RESOURCE_CHANGED: 'RESOURCE',
  DOT_APPLIED: 'DoT', DOT_TICK: 'DoT', DOT_EXPIRED: 'DoT',
  SHIELD_APPLIED: 'SHIELD', SHIELD_ABSORBED: 'SHIELD', SHIELD_BROKEN: 'SHIELD',
  HP_INTERCEPT: 'HP LOSS INTERCEPTOR', HP_REDIRECT: 'HP LOSS INTERCEPTOR',
  SUMMON_CREATED: 'SUMMON', SUMMON_DESPAWNED: 'SUMMON',
  PHASE_START: 'PHASE', PHASE_END: 'PHASE',
  BOSS_RESET: 'WAVE', ENEMY_SPAWN: 'WAVE', ENEMY_DESPAWN: 'WAVE',
  OBJECTIVE_COMPLETE: 'OBJECTIVE',
  ENCOUNTER_VICTORY: 'ENCOUNTER', ENCOUNTER_DEFEAT: 'ENCOUNTER',
  DEATH: 'DEATH', REVIVAL: 'DEATH', FLEE: 'FLEE', HEAL_CALCULATED: 'HEAL', HEAL_APPLIED: 'HEAL',
  TARGET_SELECTED: 'TARGET SELECTION', STAT_CHANGED: 'STAT',
  CONTROL_APPLIED: 'CONTROL', CONTROL_EXPIRED: 'CONTROL',
  NOTE: 'NOTE',
}

/** `--event=` groups (§33). */
export const EVENT_GROUPS: Record<string, EventType[]> = {
  damage: ['DAMAGE_CALCULATED', 'DAMAGE_DEALT', 'TOUGHNESS_DAMAGE'],
  break: ['WEAKNESS_BREAK', 'BREAK_DAMAGE', 'SUPERBREAK', 'TOUGHNESS_BAR_DEPLETED'],
  buff: ['BUFF_APPLIED', 'BUFF_STACKED', 'BUFF_REFRESHED', 'BUFF_EXPIRED'],
  debuff: ['DEBUFF_APPLIED', 'DEBUFF_STACKED', 'DEBUFF_REFRESHED', 'DEBUFF_EXPIRED'],
  energy: ['ENERGY_GAIN', 'ENERGY_LOSS', 'ENERGY_FULL'],
  sp: ['SP_GAIN', 'SP_LOSS'],
  resource: ['RESOURCE_CHANGED'],
  timeline: ['ACTION_ADVANCE', 'ACTION_DELAY', 'ACTION_START', 'ACTION_END', 'EXTRA_TURN'],
  dot: ['DOT_APPLIED', 'DOT_TICK', 'DOT_EXPIRED'],
  heal: ['HEAL_CALCULATED', 'HEAL_APPLIED', 'SHIELD_APPLIED', 'SHIELD_ABSORBED'],
  shield: ['SHIELD_APPLIED', 'SHIELD_ABSORBED', 'SHIELD_BROKEN'],
  death: ['DEATH', 'REVIVAL', 'FLEE'],
  summon: ['SUMMON_CREATED', 'SUMMON_DESPAWNED'],
  wave: ['WAVE_START', 'WAVE_END', 'BOSS_RESET', 'ENEMY_SPAWN', 'ENEMY_DESPAWN'],
  encounter: ['OBJECTIVE_COMPLETE', 'ENCOUNTER_VICTORY', 'ENCOUNTER_DEFEAT'],
  target: ['TARGET_SELECTED'],
  state: ['STATE_SNAPSHOT', 'STAT_CHANGED'],
}

/** command-line-shaped filter (§33). */
export interface LogFilter {
  character?: string
  enemy?: string
  event?: string[]
  ability?: string
  turn?: number
  fromAv?: number
  toAv?: number
  action?: number
  seed?: number
}

export interface LogConfig {
  /** §32. Default 0 = OFF, i.e. a plain sweep pays one comparison and changes nothing. */
  debug?: DebugLevel
  filter?: LogFilter
  /** emit a state snapshot + diff after these event types (§29). Needs debug >= 6. */
  snapshotOn?: EventType[]
  /** §10/§27: run the invariant watcher after EVERY event and throw on the first violation that
   *  event produces, so a broken state fails next to its cause instead of at battle end. Opt-in —
   *  off by default so a mass sweep pays nothing. */
  verifyPerEvent?: boolean
  /** Capture UI history snapshots for historical replay in the simulation panel.
   *  When enabled, STATE_SNAPSHOT events are emitted for each snapshotOn trigger
   *  regardless of debug level. This is independent of the technical debug trace. */
  captureUiHistory?: boolean
  /** write the §40 file tree on flush. */
  dir?: string
  /** file sink for `dir`. Required when there is no CJS `require` (ESM/tsx): pass
   *  `write: (path, body) => writeFileSync(path, body)`. Injected rather than imported so the
   *  simulator still bundles for the vite browser UI, where `node:fs` does not exist. */
  write?: (path: string, body: string) => void
}

/** one event (§41). `payload` carries whatever the emitter had; `raw` is the legacy log line. */
export interface BattleEvent {
  eventId: number
  time: number
  turn: number
  actionId: number
  /** §6 dotted trace chain, stamped only where the emitter knows its own level:
   *  ACT `182`, HIT `182.3`, DMG `182.3.1`. Absent when logging is off, and for event types with
   *  no level of their own (buffs, energy, SP...). The `TRG` level of the spec is deliberately not
   *  stamped: the engine has no trigger events to number, and inventing one here would fake the
   *  chain - it belongs to the trigger queue (§27). */
  traceId?: string
  type: EventType
  source?: string
  target?: string
  sourceId?: string
  targetId?: string
  attackType?: string
  element?: string
  /** Provenance information for effects and abilities */
  provenance?: {
    sourceKind: 'ability' | 'technique' | 'talent' | 'passive' | 'trace' | 'lightCone' | 'relic' | 'enemyAbility' | 'manual' | 'preCombat' | 'environment' | 'unknown'
    abilityId?: string
    abilityName?: string
    abilitySlot?: 'basic' | 'skill' | 'ult' | 'talent' | 'technique' | 'memo'
    triggeredByUnitId?: string
    triggeredByUnitName?: string
  }
  payload: Record<string, unknown>
  raw?: string
  /** §Combat Action View — links events to gameplay actions */
  combatActionId?: string
  attackId?: string
  parentActionId?: string
  actionCategory?: 'attack' | 'bonusAttack' | 'extraTurn' | 'ultimate' | 'system' | 'followUpAttack' | 'coupDeMain' | 'effect' | 'counterAttack' | 'assistSkill'
}

export interface StateSnapshot {
  snapshotId: string
  turn: number
  actionId: number
  time: number
  sp: number
  maxSp: number
  /** shared Elation Punchline pool at snapshot time */
  punchline?: number
  units: Record<string, {
    id: string
    name: string
    side: string
    kind: string
    level: number
    hp: number
    maxHp: number
    /** Elation Debt claimed absolute HP (bottom of MaxHP bar), present when > 0 */
    elationDebt?: number
    shield: number
    energy: number
    maxEnergy: number
    av: number
    toughness: number
    maxToughness: number
    toughnessBars?: number
    toughnessBarIndex?: number
    /** Exo-Toughness bars (legacy MoC bar and/or source-bound Cloudflame) */
    exoBars?: Array<{ id: string; current: number; max: number; label: string; name?: string }>
    broken: boolean
    dead: boolean
    buffs: Array<{ id: string; name: string; stacks: number; maxStacks?: number; turns: number; mods: any[]; sourceId?: string; appliedById?: string; provenance?: BuffProvenance; shield?: number }>
    debuffs: Array<{ id: string; name: string; stacks: number; maxStacks?: number; turns: number; mods: any[]; sourceId?: string; appliedById?: string; provenance?: BuffProvenance }>
    dots: Array<{ id: string; name: string; element: string; damage: number; turns: number; stacks?: number; maxStacks?: number; sourceId?: string; sourceName?: string; sourceBe?: number; defIgnore?: number; provenance?: BuffProvenance }>
    controls: Array<{ id: string; name: string; turns: number; sourceId?: string; appliedById?: string; provenance?: BuffProvenance }>
    atk: number
    def: number
    spd: number
    critRate: number
    critDmg: number
    be: number
    ehr: number
    effRes: number
    wave: number
    kitId?: string
    ownerId?: string
    sharesOwnerBuffs?: boolean
    eidolon?: number
    rank?: string
    weaknesses?: string[]
    resistances?: Record<string, number>
    /** non-Energy Ultimate gauge, when the kit declares one (SD/Newbud/Coreflame/...) */
    ultResource?: { label: string; value: number; max: number }
    /** current certified Banger (Elation cached Punchline) */
    cb?: number
    runtime?: Record<string, unknown>
  }>
}

// ---------------------------------------------------------------- SHA-256 (§38)

const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n))
const frac32 = (x: number): number => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0

/** SHA-256 round constants: fractional parts of the cube roots of the first 64 primes, and the
 *  initial state: fractional parts of the square roots of the first 8 primes. Derived instead of
 *  hard-coded — 72 magic numbers with no source beats 72 magic numbers without one. */
const SHA_K = ((): Uint32Array => {
  const isPrime = (n: number): boolean => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true }
  const out = new Uint32Array(64)
  let n = 2
  for (let i = 0; i < 64; n++) if (isPrime(n)) out[i++] = frac32(Math.cbrt(n))
  return out
})()
const SHA_H = ((): Uint32Array => {
  const isPrime = (n: number): boolean => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true }
  const out = new Uint32Array(8)
  let n = 2
  for (let i = 0; i < 8; n++) if (isPrime(n)) out[i++] = frac32(Math.sqrt(n))
  return out
})()

export function sha256Hex(msg: string): string {
  const bytes = new TextEncoder().encode(msg)
  const blocks = new Uint8Array((((bytes.length + 8) >> 6) + 1) << 6)
  blocks.set(bytes)
  blocks[bytes.length] = 0x80
  const dv = new DataView(blocks.buffer)
  dv.setUint32(blocks.length - 8, Math.floor((bytes.length * 8) / 4294967296))
  dv.setUint32(blocks.length - 4, (bytes.length * 8) >>> 0)
  const H = SHA_H.slice()
  const w = new Uint32Array(64)
  for (let off = 0; off < blocks.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2]
      w[i] = (w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3))
        + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) >>> 0
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7]
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0
  }
  let hex = ''
  for (const x of H) hex += x.toString(16).padStart(8, '0')
  return hex.toUpperCase()
}

/** key-sorted JSON so a hash does not depend on property insertion order. */
export function stableJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null'
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${stableJson(o[k])}`).join(',')}}`
}

const num = (n: number): string => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2))
const pad = (n: number, w = 3): string => String(n).padStart(w, '0')
const BAR = '═'.repeat(60)
const THIN = '─'.repeat(60)

/** §Combat Action View — one open action frame. `actionId` is fixed at ACTION_START; the global
 *  `actNo` keeps advancing for nested actions, so closing events must use the stored value. */
interface ActionContextFrame {
  combatActionId: string
  attackId: string
  actionId: number
  actionCategory: BattleEvent['actionCategory']
  parentActionId?: string
  provenance?: BattleEvent['provenance']
  source?: string
  sourceId?: string
  abilityName?: string
  abilityId?: string
  /** ability kind of the open action: basic/skill/ult/enhance/assist, or followUpAttack/coupDeMain/extraTurn/effect */
  abilityType?: string
  /** per-action one-shot flags (`oncePerAction`) live on the frame, so nested actions stay independent */
  onceKeys?: Set<string>
  attackUsed: boolean
  parentAtkNo?: number
  parentHitNo?: number
  parentDmgNo?: number
  parentTrgNo?: number
}

// ---------------------------------------------------------------- the logger

export class BattleLogger {
  readonly events: BattleEvent[] = []
  /** §12 raw multiplier chains, filled only while the engine's damage trace sink is ours. */
  readonly damage: DmgTrace[] = []
  readonly errors: string[] = []

  private eventId = 0
  private turnNo = 0
  actNo = 0
  private atkNo = 0
  private hitNo = 0
  private dmgNo = 0
  private trgNo = 0
  private lastSnapshot?: StateSnapshot
  /** §10/§27 per-event invariant checker; present only when `cfg.verifyPerEvent`. */
  private watcher?: InvariantWatcher
  /** installed by `attachDamageTrace`; released in flush() so a second battle re-registers. */
  private ownTrace = false
  private detachTrace: () => void = () => {}

  /** §Combat Action View — context stack for tracking current gameplay action */
  private actionContextStack: ActionContextFrame[] = []

  private counts: Record<string, number> = {}
  private spSpent = 0
  private spGained = 0
  private spStart = 0
  /** Independent sequence for combatActionId uniqueness across the battle */
  private combatActionSeq = 0
  /** Independent sequence for attackId uniqueness across the battle */
  private attackIdSeq = 0

  /** Independent sequence for snapshotId uniqueness across the battle */
  private snapshotSeq = 0

  constructor(private sim: Simulator, readonly cfg: LogConfig = {}) {
    this.spStart = sim.sp()
    if (this.cfg.verifyPerEvent) this.watcher = new InvariantWatcher(() => sim.units(), () => ({ sp: sim.sp(), maxSp: sim.maxSp }))
    if (this.on && this.cfg.debug! >= 4) this.attachDamageTrace()
  }

  /** §Combat Action View — push a new gameplay action context */
  pushActionContext(ctx: Omit<ActionContextFrame, 'attackUsed'>): void {
    this.actionContextStack.push({ ...ctx, attackUsed: false })
  }

  /** §Combat Action View — pop the current gameplay action context */
  popActionContext(): void {
    this.actionContextStack.pop()
    if (this.actionContextStack.length === 0) this.flushEnemyPhaseTransitions()
  }

  /** Generate unique IDs for a combat action (independent combatActionId and attackId) */
  nextActionIds(actionCategory: string, parentActionId?: string): {
    combatActionId: string
    attackId: string
    parentActionId?: string
    actionCategory: string
  } {
    this.combatActionSeq++
    this.attackIdSeq++
    return {
      combatActionId: `${this.combatActionSeq}`,
      attackId: `${this.attackIdSeq}`,
      parentActionId,
      actionCategory,
    }
  }

  /** Generate a unique combatActionId for out-of-turn/extra actions (deprecated, use nextActionIds) */
  nextCombatActionId(prefix: string): string {
    return this.nextActionIds(prefix, undefined).combatActionId
  }

  /** §Combat Action View — get the current gameplay action context */
  getActionContext(): ActionContextFrame | undefined {
    return this.actionContextStack[this.actionContextStack.length - 1]
  }

  /** One-shot gate scoped to the open ability action (returns true on the first call for `key`). */
  markOnce(key: string): boolean {
    const ctx = this.getActionContext()
    if (!ctx) return false
    const seen = ctx.onceKeys ?? (ctx.onceKeys = new Set<string>())
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }

  /** §32: 0 = OFF. Everything else returns early before allocating an event. */
  get on(): boolean { return (this.cfg.debug ?? 0) > 0 }
  get debug(): DebugLevel { return this.cfg.debug ?? 0 }
  /** true only when `Simulator.rng` must append to the §28 roll array */
  get traceRng(): boolean { return this.debug >= 7 }
  get turn(): number { return this.turnNo }
  get actionId(): number { return this.actNo }
  get actNoValue(): number { return this.actNo }
  get atkNoValue(): number { return this.atkNo }

  /** Route the engine's `DmgTrace` recorder into this logger. DamageCalculator fans every trace out
   *  to all registered consumers, so this coexists with probe-damage-chain instead of losing to it. */
  private attachDamageTrace(): void {
    this.damage.length = 0
    this.detachTrace = traceDamage(this.damage, t => this.emit({
      type: 'DAMAGE_CALCULATED', source: t.who, target: t.foe, sourceId: t.whoId, targetId: t.foeId, element: t.elem, attackType: t.type,
      payload: {
        dmg: t.dmg, crit: t.crit, stat: Math.round(t.stat), mult: Number(t.mult.toFixed(4)),
        critRate: Number(t.critRate.toFixed(4)), boost: Number(t.boost.toFixed(4)),
        defPen: Number(t.defPen.toFixed(4)), res: Number(t.res.toFixed(4)), resPen: Number(t.resPen.toFixed(4)),
        vuln: Number(t.vuln.toFixed(4)), mit: Number(t.mit.toFixed(4)), weaken: Number(t.weaken.toFixed(4)),
        broken: t.broken, noBoost: t.noBoost, trace: this.damage.length,
      },
    }))
    this.ownTrace = true
  }

  /** §11/§42 determinism: the raw 32-bit LCG stream in draw order, plus each roll's outcome. */
  readonly rolls: { n: number; raw: number }[] = []
  recordRng(raw: number, n: number): void {
    if (this.rolls.length < MAX_ROLLS) this.rolls.push({ n, raw })
  }

  // ---------- ID system (§3): ACT -> ATK -> HIT -> DMG / TRG

  beginAction(): number { return ++this.actNo }
  /** A unit's action begins: new turn number, new combat action context with independent IDs. */
  turnStart(source: string, action: string, payload?: Record<string, unknown>, sourceId?: string): void {
    this.turnNo++
    const actionId = this.beginAction()
    this.atkNo = 0; this.hitNo = 0; this.dmgNo = 0; this.trgNo = 0

    // Determine action category
    const isExtra = payload?.extra === true
    const actionKind = payload?.actionKind ?? action
    const isUlt = actionKind === 'ult' || actionKind === 'ultimate'
    const category = isUlt ? 'ultimate' : isExtra ? 'extraTurn' : 'attack'

    // Use new independent ID generation
    const ids = this.nextActionIds(category, payload?.parentActionId as string | undefined)

    this.pushActionContext({
      combatActionId: ids.combatActionId,
      attackId: ids.attackId,
      actionId,
      actionCategory: ids.actionCategory as BattleEvent['actionCategory'],
      parentActionId: ids.parentActionId,
      provenance: payload?.provenance as BattleEvent['provenance'],
      source,
      sourceId,
      abilityName: typeof payload?.abilityName === 'string' ? payload.abilityName : (typeof payload?.ability === 'string' ? payload.ability : action),
      abilityId: typeof payload?.abilityId === 'string' ? payload.abilityId : undefined,
      abilityType: String(actionKind),
    })

    this.emit({ type: 'ACTION_START', source, sourceId, trace: 'ACT', payload: { action, actionKind, extra: isExtra, ...payload } })
    this.emit({ type: 'ABILITY_USED', source, sourceId, trace: 'ACT', payload: { action, actionKind, extra: isExtra, abilityId: payload?.abilityId, abilityName: payload?.abilityName } })
  }
  /** Pop the current action context and flush deferred phase transitions at the top-level end. */
  private flushEnemyPhaseTransitions(): void {
    const s = this.sim as { flushEnemyPhaseTransitions?: () => void }
    if (typeof s.flushEnemyPhaseTransitions === 'function') s.flushEnemyPhaseTransitions()
  }

  /** A unit's action ends (all effects resolved). */
  turnEnd(source: string, action: string, sourceId?: string): void {
    const ctx = this.getActionContext()
    if (this.actionContextStack.length === 1) this.flushEnemyPhaseTransitions()
    try {
      this.emit({ type: 'ACTION_END', source, sourceId, payload: { action }, actionId: ctx?.actionId })
    } finally {
      if (ctx) this.popActionContext()
    }
  }

  /** Start a Follow-Up Attack with its own combatActionId */
  startFollowUpAttack(parentActionId: string | undefined, meta: { source: string; sourceId: string; abilityName: string; provenance?: BattleEvent['provenance']; deathRattle?: boolean; counter?: boolean; category?: 'followUpAttack' | 'coupDeMain' | 'extraTurn' | 'effect' | 'counterAttack' | 'assistSkill'; assist?: { abilityId?: string; userId?: string; userName?: string } }): void {
    const category = meta.category ?? 'followUpAttack'
    const ids = this.nextActionIds(category, parentActionId)
    const parentAtkNo = this.atkNo
    const parentHitNo = this.hitNo
    const parentDmgNo = this.dmgNo
    const parentTrgNo = this.trgNo
    // ACT stays globally monotonic; the frame remembers the ID opened here.
    const actionId = this.beginAction()
    this.pushActionContext({
      combatActionId: ids.combatActionId,
      attackId: ids.attackId,
      actionId,
      actionCategory: category,
      parentActionId: ids.parentActionId,
      provenance: meta.provenance,
      source: meta.source,
      sourceId: meta.sourceId,
      abilityName: meta.abilityName,
      abilityType: category,
      parentAtkNo,
      parentHitNo,
      parentDmgNo,
      parentTrgNo,
    })

    const counterTag = meta.counter === true ? { counter: true } : {}
    const assistTag = meta.assist
      ? { assist: true, abilitySlot: 'skill', ...(meta.assist.abilityId ? { abilityId: meta.assist.abilityId } : {}), ...(meta.assist.userId ? { assistUserId: meta.assist.userId } : {}), ...(meta.assist.userName ? { assistUserName: meta.assist.userName } : {}) }
      : {}
    this.emit({ type: 'ACTION_START', source: meta.source, sourceId: meta.sourceId, trace: 'ACT', actionId, payload: { action: meta.abilityName, actionKind: category, extra: true, provenance: meta.provenance, ...(meta.deathRattle ? { deathRattle: true } : {}), ...counterTag, ...assistTag } })
    this.emit({ type: 'ABILITY_USED', source: meta.source, sourceId: meta.sourceId, trace: 'ACT', actionId, payload: { action: meta.abilityName, actionKind: category, extra: true, ...counterTag, ...assistTag } })
  }

  /** Rename the action currently on top of the stack (and its already-emitted ACTION_START).
   *  Used when a queued effect's display title is only known after its resolution. */
  renameCurrentAction(name: string): void {
    const ctx = this.getActionContext()
    if (!ctx) return
    ctx.abilityName = name
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i]
      if (e.combatActionId !== ctx.combatActionId) continue
      if (e.type === 'ACTION_START' || e.type === 'ABILITY_USED') {
        e.payload = { ...e.payload, action: name }
        if (e.type === 'ACTION_START') break
      }
    }
  }

  /** End a Follow-Up Attack */
  endFollowUpAttack(): void {    const ctx = this.getActionContext()
    if (!ctx || (ctx.actionCategory !== 'followUpAttack' && ctx.actionCategory !== 'coupDeMain' && ctx.actionCategory !== 'extraTurn' && ctx.actionCategory !== 'effect' && ctx.actionCategory !== 'counterAttack' && ctx.actionCategory !== 'assistSkill')) return
    if (this.actionContextStack.length === 1) this.flushEnemyPhaseTransitions()
    try {
      this.emit({ type: 'ACTION_END', source: ctx.source, sourceId: ctx.sourceId, actionId: ctx.actionId, payload: { action: ctx.abilityName } })
    } finally {
      this.popActionContext()
      // Sub-counters belong to the resumed parent; ACT itself never moves backwards.
      if (ctx.parentAtkNo !== undefined) this.atkNo = ctx.parentAtkNo
      if (ctx.parentHitNo !== undefined) this.hitNo = ctx.parentHitNo
      if (ctx.parentDmgNo !== undefined) this.dmgNo = ctx.parentDmgNo
      if (ctx.parentTrgNo !== undefined) this.trgNo = ctx.parentTrgNo
    }
  }

  beginAttack(): number {
    this.atkNo++
    this.hitNo = 0
    
    const ctx = this.getActionContext()
    if (ctx) {
      if (!ctx.attackUsed) {
        // First attack in this context - use the reserved attackId from nextActionIds
        ctx.attackUsed = true
        // attackId is already set in context from nextActionIds()
      } else {
        // Subsequent attacks get their own unique ID
        this.attackIdSeq++
        ctx.attackId = `${this.attackIdSeq}`
      }
    }
    return this.atkNo
  }
  beginHit(): number { return ++this.hitNo }
  beginDamage(): number { return ++this.dmgNo }
  beginTrigger(): number { return ++this.trgNo }

  id(kind: 'ACT' | 'ATK' | 'HIT' | 'DMG' | 'TRG'): string {
    const act = this.getActionContext()?.actionId ?? this.actNo
    switch (kind) {
      case 'ACT': return `${act}`
      case 'ATK': return `${act}.${this.atkNo}`
      case 'HIT': return `${act}.${this.atkNo}.${this.hitNo}`
      case 'DMG': return `${act}.${this.atkNo}.${this.hitNo}.${this.dmgNo}`
      case 'TRG': return `${act}.${this.atkNo}.${this.hitNo}.T${pad(this.trgNo, 2)}`
    }
  }

  /** §2 the permanent prefix: `[AV 012.453][T014][ACT 183][EVT 492]`. */
  prefix(e: BattleEvent): string {
    return `[AV ${e.time.toFixed(3).padStart(8)}][T${pad(e.turn)}][ACT ${e.actionId}][EVT ${e.eventId}]`
  }

  // ---------- emit

  /** One event, fanned out to the combat formatter and the JSON writer (§41). */
  emit(e: {
    type: EventType
    source?: string
    target?: string
    /** §43 stable unit ids: identity, not the display name above. Merged into the payload as
     *  `sourceId`/`targetId`/`ownerId` (string keys — the golden numeric fingerprint ignores them). */
    sourceId?: string
    targetId?: string
    ownerId?: string
    attackType?: string
    element?: string
    payload?: Record<string, unknown>
    raw?: string
    /** override the level gate (rare: a NOTE forced out at debug 2, a BATTLE_END at debug 1). */
    minDebug?: DebugLevel
    /** §6 chain level, when the emitter knows it (see `BattleEvent.traceId`). */
    trace?: 'ACT' | 'ATK' | 'HIT' | 'DMG'
    /** §Combat Action View — provenance and action categorization */
    provenance?: BattleEvent['provenance']
    combatActionId?: string
    attackId?: string
    parentActionId?: string
    actionCategory?: BattleEvent['actionCategory']
    /** explicit owner of an ACTION_START/ACTION_END pair, when the global ACT has moved on. */
    actionId?: number
  }): BattleEvent | undefined {
    if (!this.on) return undefined
    const gate = e.minDebug ?? MIN_DEBUG[e.type] ?? 2
    if (this.debug < gate) return undefined

    // Auto-attach action context for events that don't explicitly provide it
    const ctx = this.getActionContext()
    const combatActionId = e.combatActionId ?? ctx?.combatActionId
    const attackId = e.attackId ?? ctx?.attackId
    const parentActionId = e.parentActionId ?? ctx?.parentActionId
    const actionCategory = e.actionCategory ?? ctx?.actionCategory
    const provenance = e.provenance ?? ctx?.provenance

    // filter before the id is burned, so a filtered run's EVT sequence has no gaps
    const ids: Record<string, unknown> = {}
    if (e.sourceId !== undefined) ids.sourceId = e.sourceId
    if (e.targetId !== undefined) ids.targetId = e.targetId
    if (e.ownerId !== undefined) ids.ownerId = e.ownerId
    const ev: BattleEvent = {
      eventId: this.eventId + 1,
      time: this.sim.avElapsed,
      turn: this.turnNo,
      actionId: e.actionId ?? ctx?.actionId ?? this.actNo,
      traceId: e.trace ? this.id(e.trace) : undefined,
      type: e.type,
      source: e.source, target: e.target,
      sourceId: e.sourceId,
      targetId: e.targetId,
      attackType: e.attackType, element: e.element,
      provenance,
      combatActionId,
      attackId,
      parentActionId,
      actionCategory,
      payload: (e.sourceId !== undefined || e.targetId !== undefined || e.ownerId !== undefined)
        ? { ...ids, ...(e.payload ?? {}) }
        : (e.payload ?? {}),
      raw: e.raw,
    }
    if (this.filtered(ev)) return undefined
    ev.eventId = ++this.eventId
    this.events.push(ev)
    this.counts[e.type] = (this.counts[e.type] ?? 0) + 1
    const n = Number(ev.payload.n ?? 0)
    if (ev.type === 'SP_LOSS') this.spSpent += n
    if (ev.type === 'SP_GAIN') this.spGained += n
    if (this.cfg.snapshotOn?.includes(e.type)) this.snapshot()
    if (this.watcher) {
      const bad = this.watcher.check(ev)
      if (bad.length) {
        const prev = this.events[this.events.length - 2]
        throw new Error(
          `invariant violation after EVT ${ev.eventId} (${ev.type} ${ev.source ?? ''}${ev.target ? ' -> ' + ev.target : ''}): ${bad.join('; ')}` +
          `\n  seed=${this.sim.cfg.seed} turn=${ev.turn} act=${ev.actionId} prev=${prev ? prev.type : '(none)'}`,
        )
      }
    }
    return ev
  }

  /** §33. Filtered events are dropped entirely — the views must not lie about what they show. */
  private filtered(e: BattleEvent): boolean {
    const f = this.cfg.filter
    if (!f) return false
    if (f.seed !== undefined && f.seed !== this.sim.cfg.seed) return true
    if (f.turn !== undefined && f.turn !== e.turn) return true
    if (f.action !== undefined && f.action !== e.actionId) return true
    if (f.fromAv !== undefined && e.time < f.fromAv) return true
    if (f.toAv !== undefined && e.time > f.toAv) return true
    if (f.ability && e.attackType !== f.ability) return true
    if (f.character && e.source !== f.character && e.target !== f.character) return true
    if (f.enemy && e.target !== f.enemy && e.source !== f.enemy) return true
    if (f.event?.length) {
      const wanted = new Set(f.event.flatMap(g => EVENT_GROUPS[g] ?? [g as EventType]))
      if (!wanted.has(e.type)) return true
    }
    return false
  }

  /** legacy free-text line from `Simulator.log` — the 1408 kit call sites land here. */
  note(msg: string): void { this.emit({ type: 'NOTE', raw: msg, minDebug: 2 }) }

  /** §28 RNG trace. `Simulator.rng()` appends to `rolls` directly (`recordRng`); this renders it.
   *  A per-roll EVENT was pruned — 200k events dwarf every other type and the array already holds
   *  the whole sequence, so it ships as its own `rng.json` / trace section instead. */
  rngTrace(): string {
    const out = [THIN, `RNG TRACE (${this.rolls.length} of ${MAX_ROLLS} rolls, seed ${this.sim.cfg.seed})`, THIN]
    for (const r of this.rolls) out.push(`#${r.n}\t${r.raw}`)
    return out.join('\n')
  }

  // ---------- §29 state snapshot / diff / §38 hash

snapshot(): StateSnapshot {
    this.snapshotSeq++
    const snapshotId = `snap-${this.snapshotSeq}`
    const units: StateSnapshot['units'] = {}
    for (const u of this.sim.units()) {
      // Build detailed buff/debuff/dot info
      const buffs = u.buffs.filter(b => !isDebuff(b)).map(b => ({
        id: b.id,
        name: b.name,
        stacks: b.stacks ?? 1,
        maxStacks: b.maxStacks,
        turns: b.turns ?? Infinity,
        mods: b.mods ?? [],
        sourceId: b.sourceId,
        appliedById: b.appliedById,
        provenance: b.provenance,
        shield: b.shield,
      }))
      const debuffs = u.buffs.filter(b => isDebuff(b)).map(b => ({
        id: b.id,
        name: b.name,
        stacks: b.stacks ?? 1,
        maxStacks: b.maxStacks,
        turns: b.turns ?? Infinity,
        mods: b.mods ?? [],
        sourceId: b.sourceId,
        appliedById: b.appliedById,
        provenance: b.provenance,
      }))
      const dots = u.dots.map(d => ({
        id: d.kind,
        name: dotDisplayName(d.kind),
        element: d.elem,
        damage: d.baseDmg,
        turns: d.turns,
        stacks: dotStacks(d as DoT),
        maxStacks: d.maxStacks,
        sourceId: d.sourceId,
        sourceName: (d.sourceUnit ?? (d.sourceId ? this.sim.roster.find(x => x.id === d.sourceId) : undefined))?.name,
        sourceBe: d.sourceBe,
        defIgnore: d.defIgnore,
        provenance: d.provenance,
      }))
      const controls = u.buffs.filter(b => isDebuff(b) && (b.id.includes('control') || b.id.includes('imprison') || b.id.includes('freeze') || b.id.includes('shock') || b.id.includes('entangle') || b.id.includes('wind'))).map(b => ({
        id: b.id,
        name: b.name,
        turns: b.turns ?? 0,
        sourceId: b.sourceId,
        appliedById: b.appliedById,
        provenance: b.provenance,
      }))

      // Get final stats using the sim's eff function
      const stats = eff(u)

      // Get runtime data for historical replay
      const rt = this.sim.rt(u)
      const runtime: Record<string, string | number | boolean> = {}
      const keys = Object.keys(rt)
      for (const key of keys) {
        const value = (rt as Record<string, unknown>)[key]
        if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
          runtime[key] = value
        }
      }

units[u.id] = {
        id: u.id,
        name: u.name,
        side: u.side,
        kind: u.kind,
        level: u.base.level,
        hp: Math.round(u.hp * 100) / 100,
        maxHp: u.maxHp,
        ...(u.elationDebt && u.elationDebt > 0 ? { elationDebt: Math.round(u.elationDebt * 100) / 100 } : {}),
        shield: Math.max(0, ...u.buffs.map(b => b.shield ?? 0)),
        energy: Math.round(u.energy * 100) / 100,
        maxEnergy: u.maxEnergy,
        av: Math.round(u.av * 1000) / 1000,
        toughness: Math.round(u.toughness * 100) / 100,
        maxToughness: u.maxToughness,
        ...(Array.isArray(u.toughnessBars) && u.toughnessBars.length > 1 ? { toughnessBars: u.toughnessBars.length, toughnessBarIndex: (u.toughBarIndex ?? 0) + 1 } : {}),
        ...(u.side === 'enemy' && this.sim.exoToughnessBars(u).length ? { exoBars: this.sim.exoToughnessBars(u) } : {}),
        broken: !!u.broken,
        dead: !!u.dead,
        buffs: buffs,
        debuffs: debuffs,
        dots: dots.map(d => ({
          id: String(d.id),
          name: String(d.name),
          element: String(d.element),
          damage: Number(d.damage),
          turns: Number(d.turns),
          stacks: d.stacks,
          maxStacks: d.maxStacks,
          sourceId: d.sourceId,
          sourceName: d.sourceName,
          sourceBe: d.sourceBe,
          defIgnore: d.defIgnore,
          provenance: d.provenance,
        })),
        controls,
        atk: Math.round(stats.atk ?? u.base.atk ?? 0),
        def: Math.round(stats.def ?? u.base.def ?? 0),
        spd: Math.round((stats.spd ?? u.base.spd ?? 0) * 10) / 10,
        critRate: stats.critRate ?? 0,
        critDmg: stats.critDmg ?? 0,
        be: stats.be ?? 0,
        ehr: effectHitRateOf(u),
        effRes: effectResOf(u),
        wave: u.wave ?? 1,
        kitId: u.kitId,
        ownerId: (rt as Record<string, unknown>).ownerId as string | undefined,
        sharesOwnerBuffs: u.sharesOwnerBuffs,
        eidolon: (rt as Record<string, unknown>).eidolon as number | undefined,
        rank: u.rank,
        weaknesses: u.weaknesses,
        resistances: u.res,
        ultResource: this.sim.ultResourceOf(u),
        cb: this.sim.cbOf(u),
        runtime,
      }
    }
    const s: StateSnapshot = {
      snapshotId,
      turn: this.turnNo, actionId: this.actNo, time: this.sim.avElapsed,
      sp: this.sim.sp(), maxSp: this.sim.maxSp,
      punchline: this.sim.punchline,
      units,
    }
    // diff() stores `next` as the new baseline, so it must run BEFORE this snapshot is published
    const changes = this.debug >= 6 ? this.diff(s) : (this.lastSnapshot = s, [] as string[])
    if (this.debug >= 6) this.emit({ type: 'STATE_SNAPSHOT', payload: { state: s, hash: this.hash(s), diff: changes }, minDebug: 6 })
    else if (this.cfg.captureUiHistory) this.emit({ type: 'STATE_SNAPSHOT', payload: { state: s, hash: this.hash(s), diff: changes }, minDebug: 2 })
    return s
  }

  /** the trace of the damage instance just resolved, when the trace sink is ours (§12) */
  get lastDamage(): DmgTrace | undefined { return this.ownTrace ? this.damage[this.damage.length - 1] : undefined }

  /** field-by-field change list between the previous snapshot and `next`. */
  diff(next: StateSnapshot): string[] {
    const prev = this.lastSnapshot
    this.lastSnapshot = next
    if (!prev) return []
    const out: string[] = []
    const cmp = (path: string, a: unknown, b: unknown): void => {
      if (stableJson(a) !== stableJson(b)) out.push(`${path}: ${stableJson(a)} -> ${stableJson(b)}`)
    }
    for (const [name, u] of Object.entries(next.units)) {
      const p = prev.units[name]
      if (!p) { out.push(`${name}: <new unit>`); continue }
      for (const k of ['hp', 'energy', 'av', 'toughness', 'broken', 'dead'] as const) cmp(`${name}.${k}`, p[k], u[k])
      cmp(`${name}.buffs`, p.buffs, u.buffs)
      cmp(`${name}.dots`, p.dots, u.dots)
    }
    for (const name of Object.keys(prev.units)) if (!next.units[name]) out.push(`${name}: <removed>`)
    if (prev.sp !== next.sp) out.push(`team.sp: ${prev.sp} -> ${next.sp}`)
    return out
  }

  /** §38 state hash over the key-sorted snapshot. */
  hash(s: StateSnapshot = this.snapshot()): string { return sha256Hex(stableJson(s)) }

  /** §29.7/§38 event-stream hash over the key-sorted event list: same config + seed must
   *  reproduce the same stream, so the same hash. Empty when the log is off (nothing recorded). */
  eventHash(): string { return sha256Hex(stableJson(this.events)) }

  /** `ownerDamage`/`ownerAxis` are keyed by owner UNIT ID; reports want names. A despawned
   *  owner is gone from the roster, so fall back to the id. */
  private ownerName(id: string): string {
    return this.sim.units().find(u => u.id === id)?.name ?? id
  }

  // ---------- §4 COMBAT LOG

  /** one readable line for the combat view's non-damage events. */
  private describe(e: BattleEvent): string {
    const p = e.payload
    const who = e.source ?? ''
    switch (e.type) {
      case 'ABILITY_USED': return `${who} used ${String(p.action ?? '')}`
      case 'TECHNIQUE_APPLIED': return `${who} Technique: ${String(p.technique ?? '')}`
      case 'TOUGHNESS_DAMAGE': return `${e.target ?? ''} ${p.exo ? 'Exo-Toughness' : 'Toughness'} -${num(Number(p.amount ?? p.damage ?? 0))} (${p.before} -> ${p.after})`
      case 'WEAKNESS_BREAK': return `${e.target ?? ''} is Weakness Broken`
      case 'SECONDARY_BAR_EMPTIED': return `${e.target ?? ''} ${String(p.id ?? 'Exo-Toughness')} bar emptied (+${num(Number(p.breakDamage ?? 0))} Break DMG)`
      case 'TOUGHNESS_BAR_DEPLETED': return p.exo
        ? `${e.target ?? ''} Exo-Toughness bar added (${String(p.maxToughness ?? '')})`
        : `${e.target ?? ''} layer ${String(p.bar ?? '')}/${String(p.bars ?? '')} depleted (+${num(Number(p.breakDamage ?? 0))} Break DMG)`
      case 'BREAK_DAMAGE': return `${e.target ?? ''} took ${num(Number(p.amount ?? 0))} Break DMG`
      case 'SUPERBREAK': return `${e.target ?? ''} took ${num(Number(p.amount ?? 0))} Super Break DMG`
      case 'BUFF_APPLIED': case 'BUFF_STACKED': case 'BUFF_REFRESHED': case 'DEBUFF_APPLIED':
      case 'DEBUFF_STACKED': case 'DEBUFF_REFRESHED':
        return `${e.target ?? who} gained ${String(p.name ?? p.id ?? '')}${p.stacks ? ` x${p.stacks}` : ''}${p.turns ? ` (${p.turns}t)` : ''}`
      case 'BUFF_EXPIRED': case 'DEBUFF_EXPIRED': return `${e.target ?? who} lost ${String(p.name ?? p.id ?? '')}`
      case 'ENERGY_GAIN': return `${who} gained ${num(Number(p.amount ?? 0))} Energy (${p.before} -> ${p.after})`
      case 'ENERGY_LOSS': return `${who} spent ${num(Number(p.amount ?? 0))} Energy`
      case 'SP_GAIN': return `Team recovered ${Number(p.n ?? 0)} Skill Point(s) (${Number(p.total ?? 0) - Number(p.n ?? 0)} -> ${p.total})`
      case 'SP_LOSS': return `Team spent ${Number(p.n ?? 0)} Skill Point(s)${p.equivalent ? ` via ${String(p.equivalent)}` : ''} (${p.equivalent ? p.total : Number(p.total ?? 0) + Number(p.n ?? 0)} -> ${p.total})`
      case 'DOT_TICK': return `${e.target ?? ''} took ${num(Number(p.amount ?? 0))} ${String(p.dot ?? 'DoT')} DMG`
      case 'DOT_APPLIED': return `${e.target ?? ''} afflicted by ${String(p.dot ?? '')}`
      case 'HEAL_CALCULATED': return `${who ? `${who} → ` : ''}${e.target ?? ''} heal calc ${num(Number(p.requested ?? 0))} HP (OHB ${num(Number(p.ohb ?? 0))}, IHB ${num(Number(p.ihb ?? 0))})`
      case 'HEAL_APPLIED': return `${who ? `${who} → ` : ''}${e.target ?? ''} healed ${num(Number(p.amount ?? 0))} HP`
      case 'SHIELD_APPLIED': return `${who ? `${who} → ` : ''}${e.target ?? ''} gained ${num(Number(p.amount ?? 0))} Shield`
      case 'SHIELD_ABSORBED': return `${e.target ?? ''} absorbed ${num(Number(p.amount ?? 0))}`
      case 'DEATH': return `${e.target ?? ''} defeated`
      case 'REVIVAL': return `${e.target ?? ''} revived`
      case 'FLEE': return `${e.target ?? ''} fled the battle`
      case 'SUMMON_CREATED': return `${who} summoned ${String(p.name ?? e.target ?? '')}`
      case 'SUMMON_DESPAWNED': return `${who} despawned ${String(p.name ?? e.target ?? '')}`
      case 'ACTION_ADVANCE': return `${e.target ?? who} advanced ${(Number(p.pct ?? 0) * 100).toFixed(0)}%`
      case 'ACTION_DELAY': return `${e.target ?? who} delayed ${(Number(p.pct ?? 0) * 100).toFixed(0)}%`
      case 'EXTRA_TURN': return `${who} gains an Extra Turn`
      case 'TARGET_SELECTED': return `${who} targeted ${e.target ?? ''}`
      case 'HP_INTERCEPT': return `${e.target ?? ''} lost ${num(Number(p.amount ?? 0))} HP to ${String(p.by ?? 'interceptor')}`
      case 'HP_REDIRECT': return `${e.source ? e.source + ' ' : ''}redirected ${num(Number(p.amount ?? 0))} to ${String(p.to ?? e.target ?? '')}`
      case 'STAT_CHANGED': return `${who} ${String(p.stat ?? '')} ${p.before} -> ${p.after}`
      case 'RESOURCE_CHANGED': return `${who} ${String(p.resource ?? '')}: ${String(p.action ?? '')} ${num(Number(p.amount ?? 0))} (total ${num(Number(p.total ?? 0))}, ${String(p.turns ?? '')} turns)`
      case 'NOTE': return e.raw ?? ''
      default: return `${SECTION[e.type] ?? e.type}: ${who}${e.target ? ' -> ' + e.target : ''}`
    }
  }

  /** Readable top-to-bottom battle view (§4-§29): what happened, no arithmetic. */
  combatLog(): string {
    const out: string[] = []
    let block: BattleEvent[] = []
    const flush = (): void => {
      if (!block.length) return
      const head = block[0]
      const who = head.source ?? '—'
      const kind = String(head.payload.action ?? '').toUpperCase()
      out.push(BAR)
      out.push(`${this.prefix(head)} ${who}${kind ? ' — ' + kind : ''}`)
      out.push(BAR)
      let lastTarget: string | undefined
      for (const e of block) {
        if (e.type === 'ACTION_START' || e.type === 'HIT_START' || e.type === 'NOTE') continue
        // §2: every body line carries the same prefix as the header, so one regex finds any moment.
        const px = this.prefix(e) + ' '
        if (e.type === 'DAMAGE_DEALT') {
          const t = e.target ?? '—'
          if (t !== lastTarget) { out.push('', `${px}${t}`); lastTarget = t }
          out.push(`${px}  ${num(Number(e.payload.amount ?? 0))}${e.payload.crit ? ' CRIT' : ''}${e.element ? ' ' + e.element : ''} DMG`)
          if (e.payload.hpBefore !== undefined) {
            out.push(`${px}    HP: ${num(Number(e.payload.hpBefore))} -> ${num(Number(e.payload.hpAfter))}`)
          }
          continue
        }
        const s = SECTION[e.type]
        if (s) out.push(`${px}  ${s}: ${this.describe(e)}`)
      }
      out.push(BAR, '')
      block = []
    }
    for (const e of this.events) {
      if (e.type === 'ACTION_START' || e.type === 'BATTLE_START') flush()
      if (e.type === 'ACTION_END' || e.type === 'BATTLE_END') { block.push(e); flush(); continue }
      if (e.type === 'NOTE' && !block.length) continue
      block.push(e)
    }
    flush()
    return out.join('\n')
  }

  // ---------- §30 DEBUG TRACE

  /** Full technical trace: why it happened (§30, §42).
   *  Compact by default: one line per event. `STATE_SNAPSHOT` keeps only `hash` + `diff`
   *  (the full state lives in the inspector / states.jsonl), and `DAMAGE_DEALT` drops the
   *  multiplier-chain `breakdown` already carried by the paired `DAMAGE_CALCULATED` event. */
  debugTrace(opts: { full?: boolean } = {}): string {
    const out: string[] = []
    for (const e of this.events) {
      const meta: string[] = []
      if (e.source) meta.push(`actor=${e.source}`)
      if (e.target) meta.push(`target=${e.target}`)
      if (e.attackType) meta.push(`type=${e.attackType}`)
      if (e.element) meta.push(`element=${e.element}`)

      if (!opts.full && e.type === 'STATE_SNAPSHOT') {
        const p = e.payload as { hash?: string; diff?: string[] }
        if (p.hash) meta.push(`hash=${p.hash}`)
        if (p.diff?.length) meta.push(`diff=${p.diff.join('; ')}`)
        out.push(`${this.prefix(e)} STATE_SNAPSHOT ${meta.join(' ')}`)
        continue
      }

      for (const [k, v] of Object.entries(e.payload)) {
        if (v === undefined) continue
        if (!opts.full && k === 'breakdown' && e.type === 'DAMAGE_DEALT') continue
        meta.push(`${k}=${flat(v)}`)
      }
      if (e.raw) meta.push(`log=${e.raw}`)
      out.push(`${this.prefix(e)} ${e.type} ${meta.join(' ')}`)
    }
    return out.join('\n')
  }

  // ---------- §11 DAMAGE BREAKDOWN

  /** Damage breakdown (§11): the multiplier chain, opened by its own level, never in the combat log. */
  damageBreakdown(): string {
    const out: string[] = []
    for (const d of this.damage) {
      out.push(THIN, `DMG ${d.who} -> ${d.foe} (${d.type}/${d.elem})`, THIN)
      out.push('Base:', `  ATK = ${num(Math.round(d.stat))}`, `  Multiplier = ${d.mult.toFixed(3)}`,
        `  Raw = ${num(Math.round(d.stat * d.mult + d.flat))}`)
      out.push('Crit:', `  Crit Rate = ${(d.critRate * 100).toFixed(1)}%`,
        `  Result = ${d.crit ? 'CRIT' : 'no crit'}`, `  Crit DMG = ${(1 + d.critDmg + d.critBonus).toFixed(3)}`)
      out.push('Modifiers:',
        `  DMG Boost   = ${(1 + d.boost).toFixed(3)}${d.noBoost ? '  (boost skipped: noDmgBoost)' : ''}`,
        `  Weaken      = ${(1 - d.weaken).toFixed(3)}`,
        `  DEF Pen     = ${(d.defPen * 100).toFixed(1)}%`,
        `  RES         = base ${(d.res * 100).toFixed(0)}% all ${(d.resAll * 100).toFixed(0)}% red ${(d.resRed * 100).toFixed(0)}% pen ${(d.resPen * 100).toFixed(0)}% -> ${d.resMult.toFixed(3)}`,
        `  Vulnerability= ${(1 + d.vuln).toFixed(3)}`,
        `  Mitigation  = ${d.mitMult.toFixed(3)}`,
        `  Broken      = ${d.broken ? 1 : 0.9}`)
      out.push(`Final: ${num(d.dmg)}`, '')
    }
    return out.join('\n')
  }

  // ---------- §34/§35/§36/§37

  /** §34 combat summary. */
  summary(): string {
    const sim = this.sim
    const dur = sim.totalAv
    const byOwner = [...sim.ownerDamage].map(([id, total]) => ({ name:this.ownerName(id), total }))
      .sort((a, b) => b.total - a.total)
    const byType = new Map<string, number>()
    for (const axis of sim.ownerAxis.values()) for (const [k, v] of axis) byType.set(k, (byType.get(k) ?? 0) + v)
    const total = byOwner.reduce((a, o) => a + o.total, 0)
    const out = [BAR, 'BATTLE SUMMARY', BAR, '',
      'Result:', `  ${(sim.endReason ?? 'running').toUpperCase()}`, '',
      'Duration:', `  ${dur.toFixed(2)} AV`, '',
      'Actions:', `  ${this.actNo}`, '', 'Turns:', `  ${this.turnNo}`, '',
      'Total Damage:', `  ${num(Math.round(total))}`, '',
      'DPS:', `  ${total > 0 ? num(Math.round(total / Math.max(dur, 0.01))) : '0'}`, '',
      THIN, '', 'Damage by Owner', '']
    for (const o of byOwner) out.push(`${o.name.padEnd(16)}${num(Math.round(o.total)).padStart(10)}   ${pct(o.total, total)}`)
    out.push('', THIN, '', 'Damage by Type', '')
    for (const [k, v] of [...byType].sort((a, b) => b[1] - a[1])) out.push(`${k.padEnd(16)}${num(Math.round(v)).padStart(10)}`)
    out.push('', THIN, '',
      `Breaks:          ${this.counts.WEAKNESS_BREAK ?? 0}`,
      `Deaths:          ${this.counts.DEATH ?? 0}`, '',
      'Skill Points:', `  Started: ${this.spStart}`, `  Spent: ${this.spSpent}`,
      `  Generated: ${this.spGained}`, `  Final: ${sim.sp()}`, '', BAR)
    return out.join('\n')
  }

  /** §35 audit summary — invariant checks (extracted to battle/Invariants.ts, L88). */
  auditSummary(golden?: { passed: number; total: number }): string {
    return auditSummary(this.sim.units(), this.events, golden)
  }

  /** Invariant violations — delegates to battle/Invariants.ts (§35/§36 feed). */
  verify(): string[] {
    return verifyInvariants(this.sim.units(), this.events, { sp: this.sim.sp(), maxSp: this.sim.maxSp })
  }

  /** §36 error log: seed, time, action, event, character, previous event, state — enough to replay. */
  errorLog(): string {
    const bad = this.verify()
    if (!bad.length) return ''
    const out: string[] = ['╔' + BAR + '╗', '║ SIMULATION ERROR'.padEnd((BAR.length+1)) + '║', '╚' + BAR + '╝', '',
      'Seed:', `  ${this.sim.cfg.seed}`, '', 'Time:', `  ${this.sim.avElapsed.toFixed(3)}`, '',
      'Action:', `  ACT ${this.actNo}`, '', 'Event:', `  EVT ${this.eventId}`, '',
      'State hash:', `  SHA256 ${this.hash()}`, '', 'Failures:', ...bad.map(b => '  ' + b), '']
    this.errors.push(...bad)
    return out.join('\n')
  }

  /** §37 replay file: version + seed + config + failure point. */
  replay(): string {
    const sim = this.sim
    return JSON.stringify({
      version: 'engine-0.42.1',
      seed: sim.cfg.seed,
      config: {
        cycles: sim.cfg.cycles,
        techniques: sim.cfg.techniques ?? [],
        team: sim.units().filter(u => u.side !== 'enemy')
          .map(u => ({ id: u.kitId ?? u.id, name: u.name, side: u.side, kind: u.kind, elem: u.elem })),
        enemies: sim.units().filter(u => u.side === 'enemy')
          .map(u => ({ name: u.name, level: u.base.level, hp: u.maxHp, spd: u.base.spd, toughness: u.maxToughness, weaknesses: u.weaknesses, wave: u.wave ?? 1 })),
      },
      failAt: { event: this.eventId, action: this.actNo, av: Math.round(sim.avElapsed * 1000) / 1000 },
      stateHash: this.hash(),
    }, null, 2)
  }

  // ---------- §39 JSONL / §40 file tree

  /** §39 one event per line. */
  jsonl(): string {
    return this.events.map(e => JSON.stringify({
      id: e.eventId, time: e.time, turn: e.turn, actionId: e.actionId, type: e.type,
      source: e.source, target: e.target, attackType: e.attackType, element: e.element,
      ...e.payload, ...(e.raw !== undefined ? { log: e.raw } : {}),
    })).join('\n')
  }

  damageJsonl(): string { return this.damage.map(d => JSON.stringify(d)).join('\n') }
  statesJsonl(): string {
    return this.events.filter(e => e.type === 'STATE_SNAPSHOT')
      .map(e => JSON.stringify({ id: e.eventId, ...(e.payload as Record<string, unknown>) })).join('\n')
  }
  summaryJson(): string {
    return JSON.stringify({
      seed: this.sim.cfg.seed, cycles: this.sim.cfg.cycles, result: this.sim.endReason ?? 'running',
      avElapsed: this.sim.totalAv, actions: this.actNo, turns: this.turnNo,
      totalDamage: Math.round([...this.sim.ownerDamage.values()].reduce((a, b) => a + b, 0)),
      counts: this.counts,
      ownerDamage: Object.fromEntries([...this.sim.ownerDamage].map(([id, v]) => [this.ownerName(id), Math.round(v)])),
      ownerAxis: Object.fromEntries([...this.sim.ownerAxis].map(([id, m]) => [this.ownerName(id), Object.fromEntries(m)])),
      stateHash: this.hash(), failures: this.verify(),
    }, null, 2)
  }

  /** §40 file tree. Debug levels are chosen by the caller, so a sweep writes summaries only. */
  flush(): string[] {
    const written: string[] = []
    const dir = this.cfg.dir
    if (!dir) return written
    const sink = this.sinkFn()
    const put = (name: string, body: string): void => { sink(`${dir}/${name}`, body); written.push(`${dir}/${name}`) }
    put('config.json', this.replay())
    if (this.debug >= 2) put('combat.log', this.combatLog())
    if (this.debug >= 3) put('debug.jsonl', this.jsonl())
    if (this.debug >= 4) put('damage.jsonl', this.damageJsonl())
    if (this.debug >= 6) put('states.jsonl', this.statesJsonl())
    if (this.debug >= 7) put('rng.json', JSON.stringify({ seed: this.sim.cfg.seed, rolls: this.rolls.length, sequence: this.rolls }))
    put('summary.json', this.summaryJson())
    put('errors.json', JSON.stringify({ seed: this.sim.cfg.seed, failures: this.verify(), log: this.errorLog() }, null, 2))
    return written
  }

  /** release the shared damage-trace sink so another consumer can take it. */
  dispose(): void {
    if (this.ownTrace) { this.detachTrace(); this.ownTrace = false }
  }

  /** the configured writer, the injected one, or a CJS `require` as a fallback. */
  private sinkFn(): (path: string, body: string) => void {
    const req = (globalThis as { require?: (m: string) => { writeFileSync(p: string, b: string): void } }).require
    const w = this.cfg.write ?? (req ? (p: string, b: string) => req('node:fs').writeFileSync(p, b) : undefined)
    if (!w) throw new Error('flush(): no filesystem sink — pass LogConfig.write (tsx/ESM) or set LogConfig.dir only under CJS')
    return w
  }
}

// ---------------------------------------------------------------- helpers

const pct = (part: number, all: number): string => (all > 0 ? ((part / all) * 100).toFixed(1) + '%' : '0.0%')

function flat(v: unknown): string {
  if (v === null || typeof v !== 'object') return String(v)
  return stableJson(v)
}

/** one readable line for the combat view's non-damage events. */
