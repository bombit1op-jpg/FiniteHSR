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
  const afterUlt = sim.rt(k).fuUses
  kit.onTurnEnd!(sim, k, sim.rt(k))
  const afterTurnEnd = sim.rt(k).fuUses

  const multiHit = prepareBattle({
    team: [
      { kitId: 'kafka', stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } },
      { kitId: 'welt', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } },
    ],
    enemy: { name: 'C14 Multi-hit', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning', 'Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  multiHit.initBattle()
  const welt = multiHit.roster.find(u => u.kitId === 'welt')!
  const foe = multiHit.roster.find(u => u.side === 'enemy')!
  multiHit.addBuff(foe, { id: 'test_slow', name: 'Test Slow', mods: [{ stat: 'spdDown', value: 0.1 }], turns: 2, debuff: true })
  multiHit.kits.get('welt')!.perform!(multiHit, welt, { kind: 'skill' }, multiHit.rt(welt))
  const fuaHits = (multiHit.logger.events as Array<{ type: string; source?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.source === 'Kafka' && e.payload?.label === 'Gentle but Cruel').length

  return [
    t.eq('Ultimate (A6 Thorns) restores 1 triggerable Follow-Up count', afterUlt, 1),
    t.eq('Talent regains 1 triggerable Follow-Up count at Kafka turn end', afterTurnEnd, 0),
    t.eq('Talent fires once per ally attack, not per hit', fuaHits, 6),
  ]
}
