import { isMemosprite, type Unit } from '../entities/Unit'

/** damage axis of a normal hit: Aha's Elation Skill (Let There Be Laughter) and memosprite
 *  skills are their own types, everything else uses its DmgType (basic/skill/ult/fua/add/elation). */
export function dmgBucket(attacker: Unit, type?: string): string {
  if (attacker.kind === 'aha') return 'aha'
  if (isMemosprite(attacker)) return 'mem_skill'
  return type ?? 'unknown'
}
