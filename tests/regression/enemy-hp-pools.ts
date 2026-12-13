/**
 * Tutorials "HP Count" and "HP Overload":
 *  - HP Count units do not lose HP; each attack removes one count and the unit dies at 0.
 *  - Overloadable units cannot drop below 1 HP; excess damage becomes HP Overload, which healing
 *    restores before HP.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const countSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Greatsword Guardian: Vanguard Wallbreaker', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Imaginary'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  countSim.initBattle()
  const guardian = countSim.roster.find(u => u.side === 'enemy')!
  const behavior = enemyBehavior('Greatsword Guardian: Vanguard Wallbreaker')!
  const might = behavior.abilities.find(a => a.id === 'gguard_might')!
  executeEnemyAbility(countSim, guardian, might, [])
  const hero = countSim.allies('ally')[0]!
  const allTagged = countSim.units().filter(u => u.kind !== 'timer' && !u.dead).every(u => u.hpCount === 15)
  const hp0 = hero.hp
  for (let i = 0; i < 14; i++) countSim.hit(guardian, hero, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'HP Count probe' })
  const hpKept = hero.hp === hp0
  const countLeft = hero.hpCount
  const aliveAtOne = !hero.dead
  countSim.hit(guardian, hero, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'HP Count final' })
  const deadAtZero = hero.dead === true

  const overloadSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Guide of Withering and Decay', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Quantum'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  overloadSim.initBattle()
  const guide = overloadSim.roster.find(u => u.side === 'enemy')!
  const victim = overloadSim.allies('ally')[0]!
  const tagged = overloadSim.units().filter(u => u.kind !== 'timer' && !u.dead).every(u => u.overload !== undefined && u.buffs.some(b => b.id === 'overloadable'))
  overloadSim.hit(guide, victim, { type: 'basic', mult: 1000, canCrit: false, toughDmg: 0, label: 'HP Overload probe' })
  const floored = victim.hp === 1 && !victim.dead
  const overloaded = (victim.overload ?? 0) > 0
  const poolBefore = victim.overload ?? 0
  const hpBeforeHeal = victim.hp
  const healer = overloadSim.allies('ally').find(u => u !== victim)!
  overloadSim.heal(victim, Math.floor(poolBefore / 2), healer)
  const poolAfter = victim.overload ?? 0
  const hpStillOne = victim.hp === 1
  overloadSim.heal(victim, poolAfter + 500, healer)
  const poolEmptied = (victim.overload ?? 0) === 0 && victim.hp > 1

  return [
    raw('Military Might Unstoppable gives every unit HP Count 15', allTagged, `tagged=${allTagged}`),
    raw('HP Count attacks do not reduce HP', hpKept, `hp=${hero.hp}/${hp0}`),
    raw('one attack removes exactly one HP Count', countLeft === 1, `count=${countLeft}`),
    raw('the unit stays alive at HP Count 1', aliveAtOne, `alive=${aliveAtOne}`),
    raw('HP Count 0 knocks the unit down', deadAtZero, `dead=${hero.dead}`),
    raw('Dying Struggle makes every unit Overloadable', tagged, `tagged=${tagged}`),
    raw('Overloadable HP floors at 1 and the unit survives', floored, `hp=${victim.hp} dead=${victim.dead}`),
    raw('excess damage accumulates as HP Overload', overloaded, `overload=${poolBefore}`),
    raw('healing restores HP Overload before HP', poolAfter < poolBefore && hpStillOne, `pool=${poolBefore}->${poolAfter} hp=${hpBeforeHeal}->${victim.hp}`),
    raw('HP restores only after the Overload pool is empty', poolEmptied, `hp=${victim.hp} overload=${victim.overload}`),
  ]
}
