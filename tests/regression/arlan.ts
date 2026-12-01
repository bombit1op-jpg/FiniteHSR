/**
 * C23 arlan — Skill 100802 Shackle Breaker consumes HP equal to 15% of Arlan's Max HP and costs no
 * Skill Point. This pins both the self HP-cost and the free-Skill-Point property against regressions.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'arlan', stats: { hp: 15000, atk: 2000, def: 800, spd: 102 } }],
    enemy: { name: 'C23 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const a = sim.roster.find(u => u.kitId === 'arlan')!
  const kit = sim.kits.get('arlan')!
  const hpBefore = a.hp
  const spBefore = sim.sp()
  kit.perform(sim, a, { kind: 'skill' }, sim.rt(a))

  return [
    t.ok('Skill consumes HP', a.hp < hpBefore, `${hpBefore} -> ${a.hp}`),
    t.eq('Skill costs no Skill Point', sim.sp(), spBefore),
  ]
}
