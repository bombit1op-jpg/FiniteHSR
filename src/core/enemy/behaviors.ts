import type { EnemyBehavior } from './ai'
import { BOSS_BEHAVIORS } from './profiles'
import { MOB_BEHAVIORS } from './mob-profiles'

/** §54 — the enemy behavior registry. `enemyTurn` looks a unit up by display name; a hit uses
 *  the declarative behavior, a miss keeps the built-in default attack (so existing enemies and
 *  every current scenario are untouched). Name is a lookup key here, not identity: the mapping
 *  is authored data (`profiles.ts`), never derived from raw prose (which carries no structured
 *  effects). The map seeds from the production profiles; `registerEnemyBehavior` still overrides
 *  for tests. */
const BEHAVIORS = new Map<string, EnemyBehavior>(Object.entries({ ...BOSS_BEHAVIORS, ...MOB_BEHAVIORS }))

export function registerEnemyBehavior(name: string, behavior: EnemyBehavior): void {
  BEHAVIORS.set(name, behavior)
}

export function enemyBehavior(name: string): EnemyBehavior | undefined {
  // Duplicate spawns in one group get a " #N" display suffix (battle.ts spawn loop). The behavior is
  // authored under the base name, so strip that suffix before the fallback — multi-enemy waves of an
  // authored enemy otherwise silently dropped to the default attack.
  const key = name.replace(/ #\d+$/, '')
  // Endgame cards carry the raw variant title ("Gepard (Boss)", "Bronya (Boss)"); the authored
  // behavior is registered under the base display name. Variant titles inherit the original
  // behavior — modes differ by stats, not by skills — unless a variant-specific profile exists.
  // Exact variant keys still win, so an authored mode profile overrides the fallback.
  const base = key.replace(/ \((?:Boss|Complete|Illusion|Aether Spirit Enemy|Bug|Apocalyptic Shadow|Projection|Giant|Synthetic|Phase \d+)\)$/, '')
  return BEHAVIORS.get(key) ?? (base !== key ? BEHAVIORS.get(base) : undefined)
}

export function unregisterEnemyBehavior(name: string): void {
  BEHAVIORS.delete(name)
}
