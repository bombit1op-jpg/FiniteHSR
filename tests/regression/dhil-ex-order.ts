/**
 * EX follow-up ordering: when Dan Heng • Imbibitor Lunae's own enhanced Basic spends the SP that
 * crosses the EX threshold, "Moonset Stills the Deep" must resolve after the Basic's hits (the
 * Basic used to lose its targets to the EX AoE and log 0 hits).
 */
import { prepareBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'danhengil', ex: true, traces: false, stats: { atk: 3000, spd: 120 } }],
    enemy: { name: 'EX Order Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  } as never)
  sim.initBattle()
  const dhil = sim.roster.find(u => u.kitId === 'danhengil')!
  const kit = sim.kits.get('danhengil')!
  const ctx = sim.rt(dhil) as { dhlExSp?: number; stage?: number; squama?: number }
  sim.res.pool = 10
  ctx.dhlExSp = 4
  ctx.stage = 3
  ctx.squama = 0
  const at = sim.logger.events.length
  sim.newAttack()
  kit.perform!(sim, dhil, { kind: 'basic' }, sim.rt(dhil))
  const evs = sim.logger.events.slice(at) as Array<{ type: string; payload?: Record<string, unknown> }>
  const fulgHits = evs.filter(e => e.type === 'HIT_START' && String(e.payload?.label ?? '').startsWith('Fulgurant Leap'))
  const fulgDmg = evs
    .filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload?.label ?? '').startsWith('Fulgurant Leap'))
    .reduce((s, e) => s + Number(e.payload?.amount ?? 0), 0)
  const fulgIdx = evs.findIndex(e => e.type === 'HIT_START' && String(e.payload?.label ?? '').startsWith('Fulgurant Leap'))
  const moonIdx = evs.findIndex(e => e.type === 'HIT_START' && String(e.payload?.label ?? '').startsWith('Moonset Stills the Deep'))
  return [
    case_('DHIL.EX enhanced Basic lands its hits before the SP-spending EX follow-up',
      fulgHits.length > 0 && fulgDmg > 0 && moonIdx > fulgIdx && fulgIdx >= 0,
      `fulgHits=${fulgHits.length} fulgDmg=${fulgDmg} fulgIdx=${fulgIdx} moonIdx=${moonIdx}`),
  ]
}
