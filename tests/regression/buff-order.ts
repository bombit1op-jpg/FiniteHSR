/**
 * P2.07 Buff order: raw DHIL Righteous Heart stacks after each hit, so later digits
 * of one attack gain DMG while the generating digit stays unboosted; Outroar stacks
 * before hits four onward, so its CRIT DMG applies to the current and later hits.
 */
import { prepareBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: Record<string, unknown> }

function probe(eidolon: number, stage: 1 | 3): {
  traces: Array<{ boost: number; critDmg: number }>
  events: Ev[]
} {
  const sim = prepareBattle({
    team: [{
      kitId: 'danhengil', name: 'DHIL', level: 80, traces: false, eidolon,
      levels: { basic: 10, skill: 10, ult: 10, talent: 10 },
      stats: { atk: 1000, critRate: 0, critDmg: 0.5 },
    }],
    enemy: mob({ hp: 1e9, toughness: 0, weaknesses: [], res: { Imaginary: 0 } }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  const u = sim.allies('ally').find(x => x.kitId === 'danhengil')!
  const ctx = sim.rt(u)
  ctx.stage = stage
  ctx.squama = 0
  sim.kits.get('danhengil')!.perform!(sim, u, { kind: 'basic' }, ctx)
  return { traces: sim.logger.damage.map(x => ({ boost: x.boost, critDmg: x.critDmg })), events: sim.logger.events as unknown as Ev[] }
}

function indexOf(events: Ev[], pred: (e: Ev) => boolean): number[] {
  return events.flatMap((e, i) => pred(e) ? [i] : [])
}

const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9
const seq = (a: number[], b: number[]): string => JSON.stringify({ actual: a, expected: b })

export default (): Case[] => {
  const plain = probe(0, 1)
  const heart = plain.events.map(e => e.type)
  const heartBoost = plain.traces.map(x => Number(x.boost.toFixed(2)))
  const heartStart = indexOf(plain.events, e => e.type === 'HIT_START')
  const heartEnd = indexOf(plain.events, e => e.type === 'HIT_END')
  const heartBuff = indexOf(plain.events, e =>
    (e.type === 'BUFF_APPLIED' || e.type === 'BUFF_STACKED') && e.payload?.id === 'dhl_heart')

  const e1 = probe(1, 1)
  const e1Boost = e1.traces.map(x => Number(x.boost.toFixed(2)))

  const leap = probe(0, 3)
  const outroarBonus = leap.traces.map(x => Number((x.critDmg - 0.5).toFixed(2)))
  const leapStart = indexOf(leap.events, e => e.type === 'HIT_START')
  const leapEnd = indexOf(leap.events, e => e.type === 'HIT_END')
  const outroarBuff = indexOf(leap.events, e =>
    (e.type === 'BUFF_APPLIED' || e.type === 'BUFF_STACKED') && e.payload?.id === 'dhl_outroar')

  return [
    t.truthy('P2.07.HIT.001 Righteous Heart boosts later hits of the same attack, not the generating hit',
      plain.traces.length === 3 && heartBoost.join(',') === '0,0.1,0.2' && heart.includes('BUFF_APPLIED'),
      JSON.stringify({ heartBoost, events: heart.length })),
    t.truthy('P2.07.HIT.001 Righteous Heart is applied after HIT_END and before the next HIT_START',
      heartStart.length === 3 && heartEnd.length === 3 && heartBuff.length === 3 &&
      heartEnd[0] < heartBuff[0] && heartBuff[0] < heartStart[1] &&
      heartEnd[1] < heartBuff[1] && heartBuff[1] < heartStart[2],
      JSON.stringify({ start: heartStart, end: heartEnd, buff: heartBuff })),
    t.truthy('P2.07.HIT.001 E1 grants two Righteous Heart stacks per hit',
      e1.traces.length === 3 && e1Boost.join(',') === '0,0.2,0.4', seq(e1Boost, [0, 0.2, 0.4])),
    t.truthy('P2.07.HIT.002 Outroar CRIT DMG applies from the fourth hit onward',
      leap.traces.length === 7 && outroarBonus.join(',') === '0,0,0,0.12,0.24,0.36,0.48',
      seq(outroarBonus, [0, 0, 0, 0.12, 0.24, 0.36, 0.48])),
    t.truthy('P2.07.HIT.002 Outroar stack lands before HIT_START of the fourth hit',
      leapStart.length === 7 && leapEnd.length === 7 && outroarBuff.length === 4 &&
      leapEnd[2] < outroarBuff[0] && outroarBuff[0] < leapStart[3] &&
      leapEnd[3] < outroarBuff[1] && outroarBuff[1] < leapStart[4],
      JSON.stringify({ start: leapStart, end: leapEnd, buff: outroarBuff })),
    t.ok('P2.07.HIT.002 Outroar uses the level-10 skill value', near(outroarBonus[3] ?? 0, 0.12), `${outroarBonus[3]}`),
  ]
}
