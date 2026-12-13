/**
 * Tutorial "Shared HP": enemies in one shared-HP group lose the same HP together.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'Automaton Direwolf', count: 2, hp: 500_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 300, sharedHp: true },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hero = sim.allies('ally')[0]!
  const [a, b] = sim.allies('enemy')
  const hpA = a!.hp
  const hpB = b!.hp
  sim.hit(hero, a!, { type: 'basic', mult: 10, canCrit: false, toughDmg: 0, label: 'Shared HP probe' })
  const bothDropped = a!.hp < hpA && b!.hp < hpB && Math.abs((hpA - a!.hp) - (hpB - b!.hp)) <= 1

  sim.hit(hero, a!, { type: 'basic', mult: 10_000, canCrit: false, toughDmg: 0, label: 'Shared HP lethal' })
  const bothDead = a!.dead === true && b!.dead === true

  return [
    raw('damage to one shared-HP unit is mirrored onto the group', bothDropped, `a=${hpA}->${a!.hp} b=${hpB}->${b!.hp}`),
    raw('a lethal shared-HP hit knocks down every member', bothDead, `a=${a!.dead} b=${b!.dead}`),
  ]
}
