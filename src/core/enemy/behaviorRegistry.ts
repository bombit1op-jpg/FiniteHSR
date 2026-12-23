import type { EnemyBehavior } from './ai'
import { ENEMY_MECHANIC_REGISTRY } from './mechanicRegistry'

/** §54 enemy behavior runtime registry (seeded by `behaviors.ts` from authored profiles). */
export const BEHAVIORS = ENEMY_MECHANIC_REGISTRY.behaviors

export function registerEnemyBehavior(name: string, behavior: EnemyBehavior): void {
  BEHAVIORS.set(name, behavior)
}

const ENEMY_ALIASES: Record<string, string> = {
  '永冬の幻影': 'Everwinter Shadewalker',
}

export function enemyBehavior(name: string): EnemyBehavior | undefined {
  const key = name.replace(/ #\d+$/, '')
  const base = key.replace(/ \((?:Boss|Complete|Illusion|Aether Spirit Enemy|Bug|Apocalyptic Shadow|Projection|Giant|Synthetic|Phase \d+)\)$/, '')
  const alias = key.replace(/: (?:Prelude|Finale)$/, '')
  const mapped = ENEMY_ALIASES[key] ?? key
  return BEHAVIORS.get(key) ?? (base !== key ? BEHAVIORS.get(base) : undefined)
    ?? (alias !== key ? BEHAVIORS.get(alias) : undefined)
    ?? (mapped !== key ? BEHAVIORS.get(mapped) : undefined)
}

export function unregisterEnemyBehavior(name: string): void {
  BEHAVIORS.delete(name)
}
