import type { Elem, Mod, Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { BattleLogger } from '../battlelog'
import type { EnemyAbilityDefinition } from './ability'
import { eff } from '../combat/StatResolver'
import { enemyRuntimeTableOfSim, enemyRuntimeTableOfUnit } from './runtime'

/** §56 — boss phase controller. A phase transition is a state-machine step, NOT death: the enemy
 *  keeps its identity and HP, only its stats / resistances / ability set change, and a
 *  PHASE_START / PHASE_END event is emitted. The controller only moves forward through the
 *  phase list (a boss never returns to an earlier phase). Runtime lives off the Unit (PER_BATTLE),
 *  so a fresh battle or `resetEnemyPhase` starts clean. */

export type EnemyPhaseCondition =
  /** current HP fraction < x */
  | { hpBelow: number }
  /** current HP fraction > x */
  | { hpAbove: number }
  /** toughness depleted */
  | { broken: true }
  /** timer: at least N enemy turns taken */
  | { turnAtLeast: number }
  /** scripted / special condition */
  | { predicate: (sim: SimApi, actor: Unit, turn: number) => boolean }

export interface EnemyPhaseDefinition {
  id: string
  name?: string
  /** condition to ENTER this phase from an earlier one; the first phase is entered unconditionally */
  start?: EnemyPhaseCondition
  /** stat modifiers applied to the actor while in this phase (owner-permanent buff) */
  statModifiers?: Mod[]
  /** ability ids disabled while in this phase */
  disabledAbilities?: string[]
  /** if set, ONLY these ability ids remain usable while in this phase */
  availableAbilities?: string[]
  /** weaknesses override while in this phase (the pre-phase list is restored on exit) */
  weaknesses?: Elem[]
  /** RES (absolute) override while in this phase (the pre-phase profile is restored on exit) */
  resistanceModifiers?: Partial<Record<Elem, number>>
  /** scripted on-enter effect (timeline / summons / victory); advanced hooks stay caller-side */
  onEnter?: (sim: SimApi, actor: Unit) => void
  onExit?: (sim: SimApi, actor: Unit) => void
}

/** per-battle phase state (stored off the Unit, like the AI runtime) */
export interface EnemyPhaseRuntime {
  /** current phase index, -1 = not entered yet */
  index: number
  savedWeak?: Elem[]
  savedRes?: Partial<Record<Elem, number>>
}

export function enemyPhaseRuntimeOf(actor: Unit): EnemyPhaseRuntime {
  const map = enemyRuntimeTableOfUnit(actor).phases
  let r = map.get(actor)
  if (!r) { r = { index: -1 }; map.set(actor, r) }
  return r
}

/** drop a unit's phase state (regen / new battle) */
export function resetEnemyPhase(actor: Unit): void { enemyRuntimeTableOfUnit(actor).phases.delete(actor) }

/** enter the first phase, then advance as far as the conditions allow. Returns the live runtime so
 *  the caller can read `index` / filter abilities for this turn. */
export function evaluateEnemyPhase(
  sim: SimApi,
  logger: BattleLogger,
  actor: Unit,
  phases: EnemyPhaseDefinition[],
  turn = 0,
): EnemyPhaseRuntime {
  const rt = enemyPhaseRuntimeOf(actor)
  if (!phases.length) return rt
  // Multi-phase archive HP bars own the transition timing/events. Authored {@link hpBelow}
  // thresholds are only the legacy approximation for units without hpPhases; sync the authored
  // phase (abilities/stat mods/onEnter) to the current HP bar silently to avoid a second
  // "Phase 2" transition.
  const multiHpBars = (actor.hpPhases?.length ?? 0) > 1
  const hpAuthored = phases.some(p => p.start && 'hpBelow' in p.start)
  if (multiHpBars && hpAuthored) {
    const target = Math.max(0, Math.min(phases.length - 1, actor.hpPhaseIndex ?? 0))
    if (rt.index < 0) enterPhase(sim, logger, actor, phases, 0, rt, false)
    while (rt.index < target) {
      exitPhase(sim, logger, actor, phases, rt, false)
      enterPhase(sim, logger, actor, phases, rt.index + 1, rt, false)
    }
    return rt
  }
  if (rt.index < 0) enterPhase(sim, logger, actor, phases, 0, rt)
  let moved = true
  while (moved) {
    moved = false
    for (let j = rt.index + 1; j < phases.length; j++) {
      if (condMet(sim, actor, turn, phases[j]!.start)) {
        exitPhase(sim, logger, actor, phases, rt)
        resetEnemyPhaseStatus(sim, actor)
        enterPhase(sim, logger, actor, phases, j, rt)
        moved = true
        break
      }
    }
  }
  return rt
}

/** Boss phase transition cleanup: action/attack-applied debuffs and DoTs are cleared (field auras stay),
 *  and Toughness (including exo bars) is restored fully. */
function resetEnemyPhaseStatus(sim: SimApi, actor: Unit): void {
  if (actor.dead) return
  sim.dispelPhaseDebuffs?.(actor)
  sim.restoreToughnessForPhase?.(actor)
  sim.fireEnemyPhaseChange?.(actor)
}

/** §56 — ability availability for the current phase (available = whitelist, disabled = blacklist) */
export function filterPhaseAbilities(
  abilities: EnemyAbilityDefinition[],
  phases: EnemyPhaseDefinition[],
  rt: EnemyPhaseRuntime,
): EnemyAbilityDefinition[] {
  const p = rt.index >= 0 ? phases[rt.index] : undefined
  if (!p) return abilities
  let list = abilities
  if (p.availableAbilities) { const s = new Set(p.availableAbilities); list = list.filter(a => s.has(a.id)) }
  if (p.disabledAbilities) { const s = new Set(p.disabledAbilities); list = list.filter(a => !s.has(a.id)) }
  return list
}

function condMet(sim: SimApi, actor: Unit, turn: number, c?: EnemyPhaseCondition): boolean {
  if (!c) return false
  if ('hpBelow' in c) return actor.maxHp > 0 && actor.hp / actor.maxHp < c.hpBelow
  if ('hpAbove' in c) return actor.maxHp > 0 && actor.hp / actor.maxHp > c.hpAbove
  if ('broken' in c) return actor.broken === true
  if ('turnAtLeast' in c) return turn >= c.turnAtLeast
  return c.predicate(sim, actor, turn)
}

const phaseBuffId = (id: string) => `phase:${id}`

function enterPhase(
  sim: SimApi, logger: BattleLogger, actor: Unit,
  phases: EnemyPhaseDefinition[], j: number, rt: EnemyPhaseRuntime, emit = true,
): void {
  rt.index = j
  const p = phases[j]!
  if (p.statModifiers?.length) {
    sim.addBuff(actor, { id: phaseBuffId(p.id), name: p.name ?? p.id, mods: p.statModifiers, turns: Infinity })
  }
  if (p.weaknesses) { if (!rt.savedWeak) rt.savedWeak = [...actor.weaknesses]; actor.weaknesses = [...p.weaknesses] }
  if (p.resistanceModifiers) { if (!rt.savedRes) rt.savedRes = { ...actor.res }; actor.res = { ...actor.res, ...p.resistanceModifiers } }
  p.onEnter?.(sim, actor)
  if (!emit) return
  logger.emit({
    type: 'PHASE_START', source: actor.name, sourceId: actor.id,
    payload: { phase: p.id, index: j, ...(p.name ? { name: p.name } : {}) },
  })
}

function exitPhase(
  sim: SimApi, logger: BattleLogger, actor: Unit,
  phases: EnemyPhaseDefinition[], rt: EnemyPhaseRuntime, emit = true,
): void {
  const p = phases[rt.index]
  if (!p) return
  if (p.statModifiers?.length) sim.removeBuff(actor, phaseBuffId(p.id))
  if (rt.savedWeak) { actor.weaknesses = rt.savedWeak; rt.savedWeak = undefined }
  if (rt.savedRes) { actor.res = rt.savedRes; rt.savedRes = undefined }
  p.onExit?.(sim, actor)
  if (!emit) return
  logger.emit({ type: 'PHASE_END', source: actor.name, sourceId: actor.id, payload: { phase: p.id, index: rt.index } })
}

const hpPhaseId = (index: number): string => `phase_${index + 1}`

/** Archive HP-bar phase count on a unit (1 for ordinary enemies, 2+ for multi-phase bosses). */
export function enemyHpBarCount(actor: Unit): number {
  return actor.hpPhases && actor.hpPhases.length > 1 ? actor.hpPhases.length : 1
}

/** Current boss HP bar index (1-based); falls back to the legacy 50% split for bosses whose
 *  profile only models the second bar by HP fraction. */
export function enemyHpBar(actor: Unit): number {
  if (actor.hpPhases && actor.hpPhases.length > 1) return (actor.hpPhaseIndex ?? 0) + 1
  return actor.hp / Math.max(1, actor.maxHp) <= 0.5 ? 2 : 1
}

/** Schedule the HP phase transition without letting leftover hits of the current action carry
 *  into the next bar. The transition flushes at the end of the current combat action (or
 *  immediately when there is no open action). */
export function requestEnemyHpPhase(actor: Unit): boolean {
  const phases = actor.hpPhases
  if (!phases || phases.length <= 1) return false
  const current = actor.hpPhaseIndex ?? 0
  if (current + 1 >= phases.length) return false
  enemyRuntimeTableOfUnit(actor).pendingHpPhases.add(actor)
  return true
}

/** Resolve all queued HP phase transitions at the action boundary (roster order). */
export function flushEnemyHpPhases(sim: SimApi, logger: BattleLogger): void {
  const table = enemyRuntimeTableOfSim(sim)
  const pending = sim.units().filter(u => u.side === 'enemy' && table.pendingHpPhases.has(u))
  const handledGroups = new Set<string>()
  for (const actor of pending) {
    table.pendingHpPhases.delete(actor)
    if (actor.dead) continue
    if (actor.sharedHp && sim.mechanics.isPool(actor)) {
      if (handledGroups.has(actor.sharedHp)) continue
      handledGroups.add(actor.sharedHp)
      const members = sim.mechanics.groupMembers(actor)
      for (const m of members) table.pendingHpPhases.delete(m)
      advanceSharedHpPhase(sim, logger, members)
      continue
    }
    advanceEnemyHpPhase(sim, logger, actor)
  }
}

/** Advance a shared-HP group together: one Phase card, every living member keeps the same
 *  shared HP pool and restores its own Toughness fully (phase reset). */
function advanceSharedHpPhase(sim: SimApi, logger: BattleLogger, members: Unit[]): boolean {
  const leader = members[0]
  if (!leader) return false
  const phases = leader.hpPhases
  if (!phases || phases.length <= 1) return false
  const current = leader.hpPhaseIndex ?? 0
  const next = current + 1
  if (next >= phases.length) return false
  const nextMax = Math.max(1, Math.round(phases[next]!))
  const sourceName = sim.mechanics.labelOf(leader)
  const sourceId = leader.id
  logger.emit({
    type: 'PHASE_END', source: sourceName, sourceId,
    payload: { phase: hpPhaseId(current), index: current, hpPhase: true, maxHp: leader.maxHp, sharedHp: leader.sharedHp },
  })
  for (const m of members) {
    if (m.dead) continue
    const list = m.hpPhases && m.hpPhases.length > 1 ? m.hpPhases : phases
    const mMax = Math.max(1, Math.round(list[next] ?? nextMax))
    m.hpPhaseIndex = next
    m.base.hp = mMax
    m.maxHp = eff(m).hp
    m.hp = m.maxHp
  }
  sim.mechanics.seedPoolFromLeader(members)
  for (const m of members) if (!m.dead) resetEnemyPhaseStatus(sim, m)
  logger.emit({
    type: 'PHASE_START', source: sourceName, sourceId,
    payload: {
      phase: hpPhaseId(next), index: next, hpPhase: true,
      name: `Фаза ${next + 1}`, fromPhase: hpPhaseId(current), fromIndex: current,
      hp: leader.hp, maxHp: leader.maxHp, phaseCount: phases.length, sharedHp: leader.sharedHp,
    },
  })
  // Shared-HP group keeps its own per-puppet action order after the phase switch.
  return true
}

/** Advance a multi-phase enemy to its next HP bar instead of resolving death. Returns true when
 *  a transition consumed the lethal hit; the unit stays alive with the next bar's full HP. */
export function advanceEnemyHpPhase(sim: SimApi, logger: BattleLogger, actor: Unit): boolean {
  const phases = actor.hpPhases
  if (!phases || phases.length <= 1) return false
  const current = actor.hpPhaseIndex ?? 0
  const next = current + 1
  if (next >= phases.length) return false
  const nextMax = Math.max(1, Math.round(phases[next]!))
  logger.emit({
    type: 'PHASE_END', source: actor.name, sourceId: actor.id,
    payload: { phase: hpPhaseId(current), index: current, hpPhase: true, maxHp: actor.maxHp },
  })
  actor.hpPhaseIndex = next
  actor.base.hp = nextMax
  actor.maxHp = eff(actor).hp
  actor.hp = actor.maxHp
  resetEnemyPhaseStatus(sim, actor)
  logger.emit({
    type: 'PHASE_START', source: actor.name, sourceId: actor.id,
    payload: {
      phase: hpPhaseId(next), index: next, hpPhase: true,
      name: `Фаза ${next + 1}`, fromPhase: hpPhaseId(current), fromIndex: current,
      hp: actor.hp, maxHp: actor.maxHp, phaseCount: phases.length,
    },
  })
  // Phase entry resolves as an Immediate Action: the boss's full normal turn happens at the
  // current AV right after this action (not an extra single action and not Action Advance).
  // Overkill from the previous bar is discarded (the next bar starts at full HP).
  sim.queueEnemyImmediateTurn(actor)
  return true
}
