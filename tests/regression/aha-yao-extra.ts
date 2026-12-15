/**
 * Yao Guang Ultimate grants an EXTRA Aha Instant with fixed Punchline; it must not move Aha's
 * main timeline AV (the main Aha Instant stays where it was in the action bar).
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { eff } from '../../src/core/combat/StatResolver'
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

  // Starting the battle with a full-Energy Yao Ult (out-of-turn window) must resolve the
  // queued fixed-Punchline Aha Instant immediately, before any character's normal action.
  const live = prepareBattle({
    team: [
      { kitId: 'yao_guang', energyStartFrac: 1, stats: { hp: 12000, atk: 1600, def: 800, spd: 110 } },
      { kitId: 'sparxie', stats: { hp: 12000, atk: 2000, def: 800, spd: 105 } },
    ],
    enemy: { name: 'Aha order probe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  live.start()
  const granted = live.logLines.findIndex(l => l.includes('Yao Guang: Aha granted an extra Aha Instant'))
  const instant = live.logLines.findIndex(l => l.includes('>>> Aha [AHA INSTANT] Punchline:20 (fixed)'))
  const firstAction = live.logLines.findIndex(l => />>> (Yao Guang|Sparxie) \[(SKILL|BASIC)\]/.test(l))

  // Aha's opening timeline AV must use the synced team-derived SPD, not base 80.
  const speed = new Simulator({ cycles: 1, seed: 5, log: { debug: 5 } })
  for (const k of KITS) speed.kits.set(k.id, k)
  const spx = speed.addChar('sparxie', 'Sparxie', { spd: 107, atk: 2200 })
  speed.addAha()
  speed.addEnemy({ name: 'Speed Dummy', hp: 5_000_000, spd: 60, level: 95, toughness: 0, weaknesses: ['Fire'], atk: 800 })
  speed.initBattle()
  const expectedAhaSpd = 80 + 0.2 * eff(spx).spd
  speed.loop()
  const ahaFirst = speed.logger.events.find(e => e.type === 'ACTION_SCHEDULED' && e.target === 'Aha') as { payload?: { time?: number } } | undefined
  const ahaFirstTime = Number(ahaFirst?.payload?.time ?? NaN)
  const expectedFirstTime = 10000 / expectedAhaSpd

  return [
    raw('Yao Ultimate queues an extra Aha Instant', sim.ahaExtraQueue.length === 1, `queue=${sim.ahaExtraQueue.length}`),
    raw('the extra Aha Instant does not move Aha main AV', Math.abs(before - after) < 1e-9, `${before} -> ${after}`),
    raw('out-of-turn Yao Ult resolves the fixed Aha Instant immediately', granted >= 0 && instant > granted && (firstAction < 0 || instant < firstAction),
      `granted=${granted} instant=${instant} firstAction=${firstAction}`),
    raw('Aha first timeline turn uses synced SPD-based AV', Number.isFinite(ahaFirstTime) && Math.abs(ahaFirstTime - expectedFirstTime) < 0.01,
      `first=${ahaFirstTime} expected=${expectedFirstTime}`),
  ]
}
