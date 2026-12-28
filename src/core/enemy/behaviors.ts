import type { EnemyBehavior } from './ai'
import { BEHAVIORS, enemyBehavior, registerEnemyBehavior, unregisterEnemyBehavior } from './behaviorRegistry'
import { BOSS_BEHAVIORS } from './profiles'
import { MOB_BEHAVIORS } from './mob-profiles'

/** ?54 ? seeds the shared behavior registry with production profiles and re-exports its API. */
for (const [name, behavior] of Object.entries({ ...BOSS_BEHAVIORS, ...MOB_BEHAVIORS })) BEHAVIORS.set(name, behavior)

// Aliases for raw-title variants that share a base behavior.
if (BEHAVIORS.has('Cirrus') && !BEHAVIORS.has('Cirrus (Boss)')) BEHAVIORS.set('Cirrus (Boss)', BEHAVIORS.get('Cirrus')!)

export { enemyBehavior, registerEnemyBehavior, unregisterEnemyBehavior }
export type { EnemyBehavior }
