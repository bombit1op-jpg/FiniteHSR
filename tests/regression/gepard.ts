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

  const e4 = prepareBattle({
    team: [
      { kitId: 'gepard', stats: { hp: 6000, atk: 800, def: 2000, spd: 100 }, eidolon: 4 },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1000, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C26 E4 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7,
  })
  e4.initBattle()
  const e4g = e4.roster.find(u => u.kitId === 'gepard')!
  const e4b = e4.roster.find(u => u.kitId === 'bronya')!
  const before = e4b.buffs.some(b => b.id === 'gepard_e4')
  e4.kits.get('gepard')!.onUnitDeath!(e4, e4g, e4.rt(e4g))
  const dot = prepareBattle({
    team: [{ kitId: 'gepard', stats: { hp: 6000, atk: 800, def: 2000, spd: 100 } }],
    enemy: { name: 'C26 DoT Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7,
  })
  dot.initBattle()
  const dg = dot.roster.find(u => u.kitId === 'gepard')!
  const foe = dot.livingEnemiesOf(dg)[0]
  dg.hp = 100
  dot.applyDot(dg, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100000, sourceUnit: foe })
  dot.turnPrologue(dg)
  return [
    t.ok('Enduring Bulwark: every ally gains a positive Shield', allShielded,
      shielded.map(a => `${a.name}:${(a.buffs.find(b => b.id === 'gepard_shield')?.shield ?? 0)}`).join(', ')),
    t.ok('E4 Faith Moves Mountains is active while Gepard is in battle', before),
    t.ok('E4 Faith Moves Mountains drops when Gepard dies', !e4b.buffs.some(b => b.id === 'gepard_e4')),
    t.ok('Talent revive triggers on fatal DoT', !dg.dead && dg.hp > 0 && dot.rt(dg).gepard_revived === true),
  ]
}
