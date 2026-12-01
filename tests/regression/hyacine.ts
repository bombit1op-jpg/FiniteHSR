/**
 * C36 hyacine — Skill "Love Over the Rainbow" summons Little Ica and heals, and the A2 Stormy Caress
 * trace makes Skill/Ultimate dispel one debuff from every ally. This pins that using the Skill both
 * summons Little Ica and cleanses a debuff off an ally.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'hyacine', stats: { hp: 8000, atk: 1000, def: 800, spd: 110 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C36 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hy = sim.roster.find(u => u.kitId === 'hyacine')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  sim.addBuff(ally, { id: 'c36_debuff', name: 'Test Debuff', mods: [{ stat: 'atkPct', value: -0.5 }], turns: 2, debuff: true })
  sim.kits.get('hyacine')!.perform(sim, hy, { kind: 'skill' }, sim.rt(hy))

  return [
    t.ok('Skill summons Little Ica', !!sim.roster.find(u => u.name === 'Little Ica')),
    t.ok('Stormy Caress: Skill dispels a debuff from the ally', !sim.hasBuff(ally, 'c36_debuff')),
  ]
}
