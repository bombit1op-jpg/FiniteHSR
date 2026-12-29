/**
 * Tutorial "Moon Rage": Bloodlust stacks enter Moon Rage and put a countdown on the Action Order;
 * when the countdown acts, Moon Rage is dispelled across the pack.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Sableclaw Wolftrooper', count: 2, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 300 },
    cycles: 3, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const pack = sim.roster.filter(u => u.side === 'enemy')
  const passive = enemyBehavior('Sableclaw Wolftrooper')!.passive!
  for (let i = 0; i < 6; i++) passive.onAllyAttack!(sim, pack[0]!, pack[0]!, [], undefined)
  const raging = pack.filter(u => u.buffs.some(b => b.id === 'moonRage')).length
  const timer = sim.roster.find(u => u.kind === 'timer' && u.name === 'Moon Rage')
  if (timer) sim.takeTurn(timer)
  const after = pack.filter(u => u.buffs.some(b => b.id === 'moonRage')).length
  return [
    raw('Bloodlust threshold enters Moon Rage for the whole capable pack', raging === 2, `raging=${raging}`),
    raw('Moon Rage creates a real Action-Order countdown', !!timer, `timer=${!!timer}`),
    raw('the countdown dispels Moon Rage across the pack', after === 0, `after=${after}`),
  ]
}
