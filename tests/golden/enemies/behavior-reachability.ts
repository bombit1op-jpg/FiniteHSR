/**
 * §63.5 — enemy behavior reachability.
 *
 *  A behavior can declare an ability and still never use it: `PatternAI` silently skips ids that
 *  are missing from `abilities`, and an ability missing from the pattern is unreachable no matter
 *  how long the fight runs. That is exactly the "authored on paper, dead at runtime" failure this
 *  suite pins. Values stay data-driven (no per-enemy hand list): every base name, every declared
 *  ability and every pattern entry is checked for every authored behavior.
 */
import { t } from '../../suites'
import '../../../src/core/battle'
import { DEFINITIONS, enemyBehavior } from '../../../src/core/enemy'
import type { EnemyBehavior } from '../../../src/core/enemy'

function patternOf(behavior: EnemyBehavior): string[] | undefined {
  const pattern = (behavior.ai as unknown as { pattern?: unknown }).pattern
  return Array.isArray(pattern) && pattern.every(x => typeof x === 'string') ? pattern as string[] : undefined
}

export default () => {
  const resolved = DEFINITIONS.map(def => ({ def, behavior: enemyBehavior(def.baseName) }))
  const patterned = resolved.flatMap(({ def, behavior }) => {
    if (!behavior) return []
    const pattern = patternOf(behavior)
    return pattern ? [{ def, behavior, pattern }] : []
  })

  const deadAbilities = patterned.flatMap(({ def, behavior, pattern }) =>
    behavior.abilities
      .filter(a => !pattern.includes(a.id))
      .map(a => `${def.baseName}/${a.id}`),
  )
  const unknownPatternIds = patterned.flatMap(({ def, behavior, pattern }) =>
    pattern
      .filter(id => !behavior.abilities.some(a => a.id === id))
      .map(id => `${def.baseName}/${id}`),
  )
  const duplicateIds = patterned.flatMap(({ def, behavior }) => {
    const ids = behavior.abilities.map(a => a.id)
    return new Set(ids).size === ids.length ? [] : [def.baseName]
  })
  const emptyBehaviors = resolved.filter(({ behavior }) => !behavior || behavior.abilities.length === 0).map(({ def }) => def.baseName)

  return [
    t.eq('63.5 behavior: every catalog base name resolves an authored behavior', resolved.filter(r => !r.behavior).length, 0),
    t.eq('63.5 behavior: every authored behavior declares >=1 ability', emptyBehaviors.length, 0),
    t.eq('63.5 behavior: every declared ability is reachable from the AI pattern', deadAbilities.length, 0),
    t.eq('63.5 behavior: every AI pattern id resolves to a declared ability', unknownPatternIds.length, 0),
    t.eq('63.5 behavior: ability ids are unique inside a behavior', duplicateIds.length, 0),
    t.truthy('63.5 behavior: at least one boss/elite pattern is checked', patterned.some(p => p.def.defaultRank === 'boss') && patterned.some(p => p.def.defaultRank === 'elite')),
  ]
}
