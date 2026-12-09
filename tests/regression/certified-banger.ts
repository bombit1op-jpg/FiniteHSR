/**
 * Certified Banger is an integer resource (game UI never shows fractional points).
 * Every grant is rounded, so summed CB stacks and `cbOf` stay integral even when a
 * multiplier source produces 4.8 / 1.2.
 */
import { prepareBattle } from '../../src/core/battle'
import { case_ } from '../suites'

export default () => {
  const sim = prepareBattle({
    team: [{ kitId: 'sparxie' }, { kitId: 'pearl' }],
    enemy: { name: 'CB Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const u = sim.roster.find(x => x.kitId === 'sparxie')!
  sim.rt(u).cbStacks = []
  sim.addCb(u, 4.7)
  sim.addCb(u, 1.2)
  const stacks = (sim.rt(u).cbStacks as Array<{ pts: number }> | undefined) ?? []
  const total = sim.cbOf(u)
  return [
    case_('CB grants round to integers', stacks.every(s => Number.isInteger(s.pts)), stacks.map(s => s.pts).join(',')),
    case_('CB total is an integer', Number.isInteger(total) && total === 6, String(total)),
  ]
}
