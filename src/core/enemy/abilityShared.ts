import type { Unit, Elem, DmgType } from '../entities/Unit'
import type { Mod, DoT } from '../effects/Buff'
import type { SimApi } from '../kit'
import type { EnemyAbilityDefinition } from './ability'
import type { DebuffCategory } from '../combat/StatResolver'
import { debuffResMult, effectHitRateOf, effectResOf } from '../combat/StatResolver'
import { ENEMY_BARRIER_BUFF_ID } from './defense'

/** Shared primitives for enemy ability handlers. */
export function rollsResist(sim: SimApi, actor: Unit, target: Unit, baseChance: number, kind?: DebuffCategory): boolean {
  const p = baseChance * (1 + effectHitRateOf(actor)) * (1 - effectResOf(target)) * debuffResMult(target, kind)
  return p < 1 && sim.rng() >= p
}

export function hitOpts(mult: number, ability: EnemyAbilityDefinition, type?: DmgType, elem?: Elem, defIgnore?: number) {
  return { type: type ?? 'basic', mult, scaleStat: 'atk' as const, elem, canCrit: false, label: ability.name, energyGain: ability.energy, ...(defIgnore ? { defIgnore } : {}) }
}

export const DOT_ELEM: Record<'Burn' | 'Bleed' | 'Shock' | 'WindShear', Elem> = {
  Burn: 'Fire', Bleed: 'Physical', Shock: 'Lightning', WindShear: 'Wind',
}

export const ENEMY_LOCK = 'enemy_lockon'

export function recipients(
  sim: SimApi, actor: Unit,
  to: 'self' | 'allies' | 'alliesOther' | 'targets' | 'allyRandom' | 'allyRandomOther' = 'self',
  targets: Unit[] = [],
): Unit[] {
  if (to === 'allies') return sim.allies(actor.side).filter(u => !u.dead)
  if (to === 'alliesOther') return sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id)
  if (to === 'allyRandom') {
    const alive = sim.allies(actor.side).filter(u => !u.dead)
    return alive.length ? [sim.rngPick(alive)] : []
  }
  if (to === 'allyRandomOther') {
    const alive = sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id)
    return alive.length ? [sim.rngPick(alive)] : []
  }
  if (to === 'targets') return targets.filter(u => !u.dead)
  return [actor]
}

export { ENEMY_BARRIER_BUFF_ID }
export type { Mod, DoT, EnemyAbilityDefinition }
