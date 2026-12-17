import type { EnemyBehavior } from './ai'

/** ?54 enemy behavior runtime registry (seeded by `behaviors.ts` from authored profiles). */
export const BEHAVIORS = new Map<string, EnemyBehavior>()

export function registerEnemyBehavior(name: string, behavior: EnemyBehavior): void {
  BEHAVIORS.set(name, behavior)
}

export function enemyBehavior(name: string): EnemyBehavior | undefined {
  const key = name.replace(/ #\d+$/, '')
  const base = key.replace(/ \((?:Boss|Complete|Illusion|Aether Spirit Enemy|Bug|Apocalyptic Shadow|Projection|Giant|Synthetic|Phase \d+)\)$/, '')
  return BEHAVIORS.get(key) ?? (base !== key ? BEHAVIORS.get(base) : undefined)
}

export function unregisterEnemyBehavior(name: string): void {
  BEHAVIORS.delete(name)
}
