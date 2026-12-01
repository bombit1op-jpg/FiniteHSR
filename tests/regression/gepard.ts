/**
 * C26 gepard — Ultimate "Enduring Bulwark" grants every ally a DEF-scaling Shield for several turns.
 * This pins that casting the Ult while at full Energy puts a positive Shield buff on the whole team.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'gepard', stats: { hp: 6000, atk: 800, def: 2000, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1000, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C26 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const g = sim.roster.find(u => u.kitId === 'gepard')!
  g.energy = g.maxEnergy
  sim.kits.get('gepard')!.perform(sim, g, { kind: 'ult' }, sim.rt(g))
  const shielded = sim.roster.filter(u => u.side === 'ally')
  const allShielded = shielded.every(a => a.buffs.some(b => b.id === 'gepard_shield' && (b.shield ?? 0) > 0))

  return [
    t.ok('Enduring Bulwark: every ally gains a positive Shield', allShielded,
      shielded.map(a => `${a.name}:${(a.buffs.find(b => b.id === 'gepard_shield')?.shield ?? 0)}`).join(', ')),
  ]
}
