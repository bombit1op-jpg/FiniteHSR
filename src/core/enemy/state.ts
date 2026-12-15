import type { Mod, Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { BattleLogger } from '../battlelog'
import type { EnemyAbilityDefinition } from './ability'

/** §56c — generalized REVERSIBLE enemy state machine.
 *
 *  §56 `phases` are forward-only transformations (HP thresholds, stat/weakness rewrites). Bosses
 *  like the Banacademic Office, Bronya's Tacit Teamwork and Svarog's Arm Unit need a different
 *  shape: a small set of named states that cycle many times, gated by data (hit counters, ability
 *  use, break, buffs) and readable by ability `require` gates through one marker buff per state.
 *
 *  Everything here is data: a profile declares `states` + `transitions` + optional
 *  `dynamicModifiers`; the engine evaluates on turn start and after each ability resolves, so no
 *  kit/enemy code owns a private state machine. State transitions emit PHASE_START / PHASE_END so
 *  the combat log shows them like any other state change. */

export type EnemyStateTrigger =
  /** hits taken while in the CURRENT state reach this count (per attack+target, like onHitTaken) */
  | { hitCountAtLeast: number }
  /** the actor is Weakness Broken */
  | { broken: true }
  /** the actor just used this ability id */
  | { abilityUsed: string }
  /** after ANY authored ability resolved (team toggles, e.g. Tacit Teamwork) */
  | { afterAction: true }
  /** at least N enemy turns have been taken */
  | { turnAtLeast: number }
  /** the actor carries this buff id */
  | { buff: string }
  /** free predicate (last resort; keep profile logic data-first) */
  | { predicate: (sim: SimApi, actor: Unit, rt: EnemyStateRuntime) => boolean }

export interface EnemyStateDefinition {
  id: string
  name?: string
  /** marker buff carried while in this state; ability `require: { buff }` gates read it */
  buff?: string
  /** stat modifiers applied while in this state (buff id `state:<id>`) */
  statModifiers?: Mod[]
  /** whitelist of usable ability ids while in this state */
  availableAbilities?: string[]
  /** blacklist of usable ability ids while in this state */
  disabledAbilities?: string[]
  /** team states: per-member payload keyed by enemy display name (Tacit Teamwork). When present
   *  the `buff` / `statModifiers` / ability lists above are ignored and each listed unit gets its
   *  own bundle. */
  members?: Record<string, {
    buff?: string
    statModifiers?: Mod[]
    availableAbilities?: string[]
    disabledAbilities?: string[]
    /** Support-state Toughness Protection: buff payload flag read by `enemyToughnessImmune`. */
    toughnessImmune?: boolean
  }>
  onEnter?: (sim: SimApi, actor: Unit, from: string | undefined) => void
  onExit?: (sim: SimApi, actor: Unit, to: string) => void
}

export interface EnemyStateTransition {
  /** current states this transition applies from (omit = any state) */
  from?: string[]
  to: string
  when: EnemyStateTrigger
}

export interface EnemyStateMachineDefinition {
  initial: string
  states: EnemyStateDefinition[]
  transitions: EnemyStateTransition[]
  /** team-scoped machine: every enemy declaring the same key shares ONE runtime and state
   *  (Tacit Teamwork alternates the Main Attacker between Gepard and Bronya). */
  sharedKey?: string
  /** continuous modifiers recomputed on every evaluation, keyed to buff `state:dynamic`
   *  (Intensifying Cold: +X% DMG per Frozen target) */
  dynamicModifiers?: (sim: SimApi, actor: Unit, rt: EnemyStateRuntime) => Mod[]
}

export interface EnemyStateRuntime {
  /** current state id; undefined = not entered yet */
  state?: string
  /** hits taken in the current state */
  hits: number
  /** ability id currently resolving (set by the caller around execute) */
  lastAbility?: string
  /** turn counter fed by the evaluator (turnAtLeast) */
  turn?: number
  /** team-state bundles applied by the current state (member name -> buffs) */
  applied?: Array<{ name: string; buff?: string; statBuff?: string }>
}

const STATE_RT = new WeakMap<Unit, EnemyStateRuntime>()
/** team-scoped runtimes: one per (battle, sharedKey) */
const SHARED_RT = new WeakMap<SimApi, Map<string, EnemyStateRuntime>>()

export function enemyStateRuntimeOf(actor: Unit): EnemyStateRuntime {
  let r = STATE_RT.get(actor)
  if (!r) { r = { hits: 0 }; STATE_RT.set(actor, r) }
  return r
}

/** runtime for this machine: the unit's own, or the battle-wide shared one for `sharedKey`. */
export function stateRuntimeOf(sim: SimApi, actor: Unit, machine: EnemyStateMachineDefinition): EnemyStateRuntime {
  if (!machine.sharedKey) return enemyStateRuntimeOf(actor)
  let map = SHARED_RT.get(sim)
  if (!map) { map = new Map(); SHARED_RT.set(sim, map) }
  let r = map.get(machine.sharedKey)
  if (!r) { r = { hits: 0 }; map.set(machine.sharedKey, r) }
  return r
}

/** drop a unit's state-machine runtime (new battle / wave revive) */
export function resetEnemyState(actor: Unit): void { STATE_RT.delete(actor) }

/** count one hit taken in the current state (DamagePipeline hitPost, per attack+target). */
export function noteEnemyHitTaken(actor: Unit): void {
  const rt = STATE_RT.get(actor)
  if (rt) rt.hits++
}

const stateBuffId = (id: string) => `state:${id}`
const DYNAMIC_BUFF = 'state:dynamic'

function stateById(machine: EnemyStateMachineDefinition, id: string): EnemyStateDefinition | undefined {
  return machine.states.find(s => s.id === id)
}

function triggerMet(sim: SimApi, actor: Unit, rt: EnemyStateRuntime, t: EnemyStateTrigger): boolean {
  if ('hitCountAtLeast' in t) return rt.hits >= t.hitCountAtLeast
  if ('broken' in t) return actor.broken === true
  if ('abilityUsed' in t) return rt.lastAbility === t.abilityUsed
  if ('afterAction' in t) return rt.lastAbility !== undefined
  if ('turnAtLeast' in t) return (rt.turn ?? 0) >= t.turnAtLeast
  if ('buff' in t) return actor.buffs.some(b => b.id === t.buff)
  return t.predicate(sim, actor, rt)
}

type AppliedBundle = { name: string; buff?: string; statBuff?: string }
const appliedOf = (rt: EnemyStateRuntime): AppliedBundle[] => (rt.applied ??= [])

function memberUnit(sim: SimApi, side: Unit['side'], name: string): Unit | undefined {
  return sim.units().find(u => u.side === side && !u.dead && u.name === name)
}

function removeBundle(sim: SimApi, side: Unit['side'], b: AppliedBundle): void {
  const u = memberUnit(sim, side, b.name)
  if (!u) return
  if (b.statBuff) sim.removeBuff(u, b.statBuff)
  if (b.buff) sim.removeBuff(u, b.buff)
}

/** enter a state: marker buff, stat buff, PHASE_START. Exits the previous state first. */
function enterState(
  sim: SimApi, logger: BattleLogger, actor: Unit,
  machine: EnemyStateMachineDefinition, rt: EnemyStateRuntime, to: string,
): void {
  const from = rt.state
  if (from === to) return
  if (from) {
    const prev = stateById(machine, from)
    if (prev) {
      for (const b of appliedOf(rt)) removeBundle(sim, actor.side, b)
      rt.applied = []
      if (!prev.members) {
        if (prev.statModifiers?.length) sim.removeBuff(actor, stateBuffId(prev.id))
        if (prev.buff) sim.removeBuff(actor, prev.buff)
      }
      prev.onExit?.(sim, actor, to)
      logger.emit({ type: 'PHASE_END', source: actor.name, sourceId: actor.id, payload: { phase: prev.id, index: machine.states.indexOf(prev), state: true, next: to } })
    }
  }
  const next = stateById(machine, to)
  rt.state = to
  rt.hits = 0
  rt.lastAbility = undefined
  if (!next) return
  if (next.members) {
    // Team states (Tacit Teamwork): each listed unit gets its own marker/stat bundle, so the
    // Support unit is restricted while the Main Attacker keeps its full set.
    for (const [name, m] of Object.entries(next.members)) {
      const u = memberUnit(sim, actor.side, name)
      if (!u) continue
      const bundle: AppliedBundle = { name }
      if (m.buff) {
        sim.addBuff(u, {
          id: m.buff, name: next.name ?? next.id, mods: [], turns: Infinity, sourceId: actor.id,
          toughnessImmune: m.toughnessImmune === true,
        })
        bundle.buff = m.buff
      }
      if (m.statModifiers?.length) {
        const id = `${stateBuffId(next.id)}:${name}`
        sim.addBuff(u, { id, name: next.name ?? next.id, mods: m.statModifiers, turns: Infinity, sourceId: actor.id })
        bundle.statBuff = id
      }
      appliedOf(rt).push(bundle)
    }
  } else {
    if (next.buff) sim.addBuff(actor, { id: next.buff, name: next.name ?? next.id, mods: [], turns: Infinity, sourceId: actor.id })
    if (next.statModifiers?.length) sim.addBuff(actor, { id: stateBuffId(next.id), name: next.name ?? next.id, mods: next.statModifiers, turns: Infinity, sourceId: actor.id })
  }
  next.onEnter?.(sim, actor, from)
  logger.emit({ type: 'PHASE_START', source: actor.name, sourceId: actor.id, payload: { phase: next.id, index: machine.states.indexOf(next), state: true, from } })
}

/** Enter the initial state if needed, refresh dynamic modifiers, then advance through every
 *  transition whose trigger currently holds (a transition may chain). `turn` feeds turnAtLeast. */
export function evaluateEnemyStates(
  sim: SimApi, logger: BattleLogger, actor: Unit,
  machine: EnemyStateMachineDefinition, turn = 0,
): EnemyStateRuntime {
  const rt = stateRuntimeOf(sim, actor, machine)
  rt.turn = turn
  if (!rt.state) enterState(sim, logger, actor, machine, rt, machine.initial)
  if (machine.dynamicModifiers) {
    const mods = machine.dynamicModifiers(sim, actor, rt)
    sim.removeBuff(actor, DYNAMIC_BUFF)
    if (mods.length) sim.addBuff(actor, { id: DYNAMIC_BUFF, name: 'Dynamic State', mods, turns: Infinity, sourceId: actor.id })
  }
  let moved = true
  let guard = 0
  while (moved && guard++ < 16) {
    moved = false
    for (const tr of machine.transitions) {
      if (tr.from && !tr.from.includes(rt.state ?? '')) continue
      if (!triggerMet(sim, actor, rt, tr.when)) continue
      if (tr.to === rt.state) continue
      enterState(sim, logger, actor, machine, rt, tr.to)
      moved = true
      break
    }
  }
  return rt
}

/** Force a state by id (scripted transition, e.g. "Change Banasyllabus" on a countdown). */
export function forceEnemyState(
  sim: SimApi, logger: BattleLogger, actor: Unit, machine: EnemyStateMachineDefinition, id: string,
): EnemyStateRuntime {
  const rt = stateRuntimeOf(sim, actor, machine)
  if (!rt.state) enterState(sim, logger, actor, machine, rt, machine.initial)
  enterState(sim, logger, actor, machine, rt, id)
  return rt
}

/** The state's ability filter (whitelist then blacklist). Team states read the member bundle for
 *  THIS unit; a unit not listed in the state keeps its full set. */
export function stateAbilityFilter(
  abilities: EnemyAbilityDefinition[], machine: EnemyStateMachineDefinition, rt: EnemyStateRuntime, actorName?: string,
): EnemyAbilityDefinition[] {
  const st = rt.state ? stateById(machine, rt.state) : undefined
  if (!st) return abilities
  const source = st.members ? (actorName ? st.members[actorName] : undefined) : st
  if (!source) return abilities
  let list = abilities
  if (source.availableAbilities) { const s = new Set(source.availableAbilities); list = list.filter(a => s.has(a.id)) }
  if (source.disabledAbilities) { const s = new Set(source.disabledAbilities); list = list.filter(a => !s.has(a.id)) }
  return list
}
