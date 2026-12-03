/**
 * C24 qingque — Talent Celestial Jade draws on Qingque's own turn start too; E4 Self-Sufficer
 * launches its Follow-Up from the next Basic.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }

const make = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'qingque', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon }],
    enemy: { name: 'C24 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const q = sim.roster.find(u => u.kitId === 'qingque')!
  return { sim, q, kit: sim.kits.get('qingque')! }
}

export default (): Case[] => {
  const draw = make(0)
  draw.sim.rt(draw.q).hand = [0, 0, 0]
  draw.kit.onTurnStart!(draw.sim, draw.q, draw.sim.rt(draw.q))
  const hand = draw.sim.rt(draw.q).hand as number[]

  const e4 = make(4)
  e4.sim.rt(e4.q).selfSufficer = true
  const mark = e4.sim.logger.events.length
  e4.kit.perform(e4.sim, e4.q, { kind: 'basic' }, e4.sim.rt(e4.q))
  const fua = (e4.sim.logger.events as Ev[]).slice(mark)
    .some(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'E4 Self-Sufficer (FUA)')

  return [
    t.eq('Talent draws at Qingque own turn start', hand[0] + hand[1] + hand[2], 1),
    t.ok('E4 Self-Sufficer launches a Follow-Up from Basic', fua),
  ]
}
