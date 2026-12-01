/**
 * C27 natasha — Soothe trace: using the Skill dispels 1 debuff from a single ally. This pins that
 * the healed ally (here the lowest-HP ally) has a debuff removed by the Skill, and that the Skill
 * still costs exactly 1 Skill Point.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'natasha', stats: { hp: 5000, atk: 1000, def: 800, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1000, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C27 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const n = sim.roster.find(u => u.kitId === 'natasha')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  ally.hp = Math.floor(ally.maxHp * 0.2) // make the ally the weakest target
  sim.addBuff(ally, { id: 'c27_debuff', name: 'Test Debuff', mods: [{ stat: 'atkPct', value: -0.5 }], turns: 2, debuff: true })
  const spBefore = sim.sp()
  sim.kits.get('natasha')!.perform(sim, n, { kind: 'skill' }, sim.rt(n))

  return [
    t.ok('Soothe: Skill dispels a debuff from the healed ally', !sim.hasBuff(ally, 'c27_debuff')),
    t.eq('Skill costs 1 Skill Point', sim.sp(), spBefore - 1),
  ]
}
