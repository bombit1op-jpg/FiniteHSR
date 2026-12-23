import { ACTION_ORDER_LINKS, type EnemyActionOrderLink } from './actionOrderLinks'
import type { EnemyBehavior } from './ai'
import type { EnemyDefenseState } from './defense'

/** One central registry of enemy mechanic definitions. Every subsystem reads/writes its table
 *  through this object instead of owning a private module-level map. */
export interface EnemyMechanicRegistry {
  behaviors: Map<string, EnemyBehavior>
  defenses: Map<string, EnemyDefenseState>
  actionOrderLinks: Record<string, EnemyActionOrderLink>
}

export const ENEMY_MECHANIC_REGISTRY: EnemyMechanicRegistry = {
  behaviors: new Map<string, EnemyBehavior>(),
  defenses: new Map<string, EnemyDefenseState>(),
  actionOrderLinks: ACTION_ORDER_LINKS,
}
