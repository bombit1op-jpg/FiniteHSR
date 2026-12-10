/**
 * Yao Guang Ultimate grants an EXTRA Aha Instant with fixed Punchline; it must not move Aha's
 * main timeline AV (the main Aha Instant stays where it was in the action bar).
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'yao_guang', energyStartFrac: 1, stats: { hp: 12000, atk: 1600, def: 800, spd: 110 } },
      { kitId: 'sparxie', energyStartFrac: 1, stats: { hp: 12000, atk: 2000, def: 800, spd: 105 } },
      { kitId: 'silver_wolf_lv999', energyStartFrac: 1, stats: { hp: 12000, atk: 1200, def: 800, spd: 100 } },
      { kitId: 'pearl', energyStartFrac: 1, stats: { hp: 12000, atk: 1000, def: 2400, spd: 95 } },
    ],
    enemy: { name: 'Aha AV probe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const yao = sim.roster.find(u => u.kitId === 'yao_guang')!
  const aha = sim.aha!
  const before = aha.av
  yao.energy = yao.maxEnergy
  sim.kits.get('yao_guang')!.perform(sim, yao, { kind: 'ult' }, sim.rt(yao))
  const after = aha.av
  return [
    raw('Yao Ultimate queues an extra Aha Instant', sim.ahaExtraQueue.length === 1, `queue=${sim.ahaExtraQueue.length}`),
    raw('the extra Aha Instant does not move Aha main AV', Math.abs(before - after) < 1e-9, `${before} -> ${after}`),
  ]
}
