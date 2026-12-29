import type { Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { EnemyAIRuntime } from './ai'
import type { EnemyPhaseRuntime } from './phase'
import type { EnemyStateRuntime } from './state'
import type { EnemyCounterDef } from './counter'
import type { EnemyDefenseRuntime } from './defense'

export interface EnemyCounterRuntimeEntry {
  def: EnemyCounterDef
  firedSeq: number
}

/** One simulator-owned runtime record per unit: AI, phases, states, counters, defense, pending
 *  HP-bar transitions. Modules keep only stateless logic and read/write through this table. */
export class EnemyRuntimeTable {
  readonly ai = new WeakMap<Unit, EnemyAIRuntime>()
  readonly phases = new WeakMap<Unit, EnemyPhaseRuntime>()
  readonly pendingHpPhases = new WeakSet<Unit>()
  readonly states = new WeakMap<Unit, EnemyStateRuntime>()
  readonly sharedStates = new Map<string, EnemyStateRuntime>()
  readonly counters = new WeakMap<Unit, EnemyCounterRuntimeEntry>()
  readonly defenses = new WeakMap<Unit, EnemyDefenseRuntime>()
}

/** Compatibility table for bare unit probes/tests that never construct a Simulator. */
export const DEFAULT_ENEMY_RUNTIME = new EnemyRuntimeTable()

const UNIT_RUNTIME = new WeakMap<Unit, EnemyRuntimeTable>()

/** Attach a unit to its simulator's runtime table. Migrates pre-bind runtime entries
 *  (e.g. memosprite CC immunity set before registerUnit) so they survive the bind. */
export function bindEnemyRuntime(unit: Unit, table: EnemyRuntimeTable): void {
  const prev = UNIT_RUNTIME.get(unit) ?? DEFAULT_ENEMY_RUNTIME
  if (prev !== table) {
    const def = prev.defenses.get(unit)
    if (def !== undefined && !table.defenses.has(unit)) table.defenses.set(unit, def)
  }
  UNIT_RUNTIME.set(unit, table)
}

/** Table owning a unit; bare test units land in the default compatibility table. */
export function enemyRuntimeTableOfUnit(unit: Unit): EnemyRuntimeTable {
  return UNIT_RUNTIME.get(unit) ?? DEFAULT_ENEMY_RUNTIME
}

/** Table owning a simulator; minimal test stubs without `mechanics` use the fallback table. */
export function enemyRuntimeTableOfSim(sim: SimApi | undefined): EnemyRuntimeTable {
  const mechanics = (sim as { mechanics?: { runtime?: EnemyRuntimeTable } } | undefined)?.mechanics
  return mechanics?.runtime ?? DEFAULT_ENEMY_RUNTIME
}
