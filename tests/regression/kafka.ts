/**
 * C14 kafka — 1100504 Talent trigger cap (#5=2) with +1 regained at Kafka's turn end; A6 Thorns also
 * restores 1 triggerable Follow-Up count after the Ultimate.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'kafka', energyStartFrac: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C14 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const k = sim.roster.find(u => u.kitId === 'kafka')!
  const kit = sim.kits.get('kafka')!
  sim.rt(k).fuUses = 2
  k.energy = k.maxEnergy

  kit.perform(sim, k, { kind: 'ult' }, sim.rt(k))

  return [
    t.eq('Ultimate (A6 Thorns) restores 1 triggerable Follow-Up count', sim.rt(k).fuUses, 1),
  ]
}
