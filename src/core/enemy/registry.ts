import { buildCatalog } from './parse'
import type { EnemyDefinition, EnemyVariant } from './types'

/** ?51 ? all definitions, grouped by `baseName` (the parsed raw `enemies.json`). */
export const DEFINITIONS: EnemyDefinition[] = buildCatalog()

const byId = new Map(DEFINITIONS.map(d => [d.id, d]))
const byTitle = new Map<string, EnemyVariant>()
for (const d of DEFINITIONS) for (const v of d.variants) byTitle.set(v.variantId, v)

export function getDefinition(baseName: string): EnemyDefinition | undefined {
  return byId.get(baseName)
}

/** exact title first (every endgame card is an exact title), else `baseName` ? its base
 *  (mode `''`) variant, else the first. Deterministic ? never "last row wins". */
export function getVariant(name: string): EnemyVariant | undefined {
  const exact = byTitle.get(name)
  if (exact) return exact
  const d = byId.get(name)
  return d ? (d.variants.find(v => v.mode === '') ?? d.variants[0]) : undefined
}

export function allDefinitions(): EnemyDefinition[] {
  return DEFINITIONS
}
