/**
 * C20 danhengil — 121302 Dracore Libre enhances the Basic (Transcendence/Divine Spear/Fulgurant Leap),
 * which cost 1/2/3 SP; Squama Sacrosancta offsets the cost. Fulgurant Leap is a 7-hit primary.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const cnt = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'danhengil', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
    enemy: { name: 'C20 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const d = sim.roster.find(u => u.kitId === 'danhengil')!
  const kit = sim.kits.get('danhengil')!

  // stage 3 (Fulgurant Leap): 7-hit primary; Squama(1) offsets, 2 SP paid
  sim.rt(d).stage = 3
  sim.rt(d).squama = 1
  const spBefore = sim.sp()
  const mark = sim.logger.events.length
  kit.perform(sim, d, { kind: 'basic' }, sim.rt(d))
  const fulg = cnt(sim, mark, 'Fulgurant Leap')
  const spAfter = sim.sp()
  const squamaAfter = sim.rt(d).squama

  return [
    t.eq('Fulgurant Leap primary is 7 hits', fulg, 7),
    t.eq('Squama Sacrosancta offsets 1 of the 3 SP cost', squamaAfter, 0),
    t.eq('2 SP paid for Fulgurant Leap after the Squama offset', spBefore - spAfter, 2),
  ]
}
