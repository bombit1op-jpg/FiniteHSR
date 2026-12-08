/**
 * C72 Hysilens — Maelstrom Rhapsody Zone reduces enemy ATK by 15% (raw #6),
 * not the outgoing-damage weaken lane. Also pins Zone DEF shred.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'hysilens', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 }, energyStartFrac: 1 }],
    enemy: { name: 'C72 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hys = sim.roster.find(u => u.kitId === 'hysilens')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  hys.energy = hys.maxEnergy
  sim.kits.get('hysilens')!.perform(sim, hys, { kind: 'ult' }, sim.rt(hys))
  const atk = foe.buffs.find(b => b.id === 'hys_zone_atk')
  const def = foe.buffs.find(b => b.id === 'hys_zone_def')
  const atkPct = atk?.mods.find(m => m.stat === 'atkPct')?.value
  const weaken = atk?.mods.find(m => m.stat === 'weaken')?.value
  const defRed = def?.mods.find(m => m.stat === 'defRed')?.value
  return [
    t.eq('Zone reduces enemy ATK by 15% via atkPct', atkPct ?? 0, -0.15),
    t.ok('Zone ATK-down is not the weaken lane', weaken === undefined, `weaken=${weaken}`),
    t.eq('Zone reduces enemy DEF by 25%', defRed ?? 0, 0.25),
  ]
}
