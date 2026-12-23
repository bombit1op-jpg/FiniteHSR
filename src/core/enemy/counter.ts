import type { Unit } from '../entities/Unit'
import type { EnemyAbilityDefinition } from './ability'
import { enemyRuntimeTableOfUnit } from './runtime'

/** §61 — enemy Counter state (canon: Silvermane Lieutenant "Shield Reflect" — "When attacked by
 *  a single character, acts immediately and casts 'Pierce' on the attacker"). The state lives
 *  PER_BATTLE, off the Unit (mirrors `EnemyAIRuntime`); entering fires from an enemy ability
 *  effect `{ op: 'counter' }`; the trigger is wired once in DamagePipeline (any single-target
 *  ally attack on a countering enemy casts its counter ability at the attacker). */
export interface EnemyCounterDef {
  /** the ability cast at the attacker when the counter fires */
  ability: EnemyAbilityDefinition
  /** 'once': clears after the first fire; 'manual': persists until reset/battle end (canon
   *  Lieutenant keeps Counter state until its summoned allies are defeated). */
  exit: 'once' | 'manual'
}

const statesOf = (u: Unit) => enemyRuntimeTableOfUnit(u).counters

export function enemyCounterOf(u: Unit): EnemyCounterDef | undefined {
  return statesOf(u).get(u)?.def
}

/** enter a counter state; the first state wins (no stacking). */
export function enterEnemyCounter(u: Unit, def: EnemyCounterDef): void {
  const states = statesOf(u)
  if (states.has(u)) return
  states.set(u, { def, firedSeq: -1 })
}

export function resetEnemyCounter(u: Unit): void {
  statesOf(u).delete(u)
}

export function counterFiredSeq(u: Unit): number {
  return statesOf(u).get(u)?.firedSeq ?? -1
}

export function markCounterFired(u: Unit, seq: number): void {
  const st = statesOf(u).get(u)
  if (st) st.firedSeq = seq
}