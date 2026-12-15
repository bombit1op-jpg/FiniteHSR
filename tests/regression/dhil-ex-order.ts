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
    pendingAcrossWave(),
  ]
}

/** A Basic that clears the wave still lands its held EX follow-up (overkill on the wave it killed)
 *  and the consumed trigger never leaks into the next wave. */
export function pendingAcrossWave(): Case {
  const sim = prepareBattle({
    team: [{ kitId: 'danhengil', ex: true, traces: false, stats: { atk: 3000, spd: 200 } }],
    enemy: { name: 'W1 Foe', count: 1, hp: 1, spd: 10, level: 80, toughness: 0, weaknesses: ['Imaginary'], atk: 0 },
    enemyWaves: [
      [{ name: 'W1 Foe', count: 1, hp: 1, spd: 10, level: 80, toughness: 0, weaknesses: ['Imaginary'], atk: 0 }],
      [{ name: 'W2 Foe', count: 1, hp: 5_000_000, spd: 10, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 0 }],
    ],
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
  sim.newAttack()
  kit.perform!(sim, dhil, { kind: 'basic' }, sim.rt(dhil))
  const countMoon = () => (sim.logger.events as Array<{ type: string; payload?: Record<string, unknown> }>)
    .filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload?.label ?? '').startsWith('Moonset Stills the Deep')).length
  const hitsInWave1 = countMoon()
  // step only across the wave boundary: the consumed trigger must not fire again in wave 2
  ;(sim as unknown as { engine: { prologueCheck(n: number): string } }).engine.prologueCheck(1)
  const events = sim.logger.events as Array<{ type: string; payload?: Record<string, unknown> }>
  const wave2 = events.find(e => e.type === 'WAVE_START' && Number(e.payload?.wave) === 2)
  const hitsAfterWave2 = countMoon() - hitsInWave1
  return case_('DHIL.EX the wave-clearing Basic still lands EX in its own wave and never leaks to the next',
    !!wave2 && hitsInWave1 > 0 && hitsAfterWave2 === 0 && (ctx.dhlExSp ?? 0) < 5,
    `wave2=${!!wave2} wave1MoonHits=${hitsInWave1} wave2MoonHits=${hitsAfterWave2} exSp=${ctx.dhlExSp}`)
}
