/**
 * C12 himeko — 100304 Talent: breaking an Elite/Boss grants +3 Charge AND immediately performs the
 * Victory Rush Follow-Up (not just the charge). Also Victory Rush fires when fully charged on an ally attack.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const rushHits = (sim: { logger: { events: unknown[] } }) =>
  (sim.logger.events as Ev[]).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Victory Rush').length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'himeko', stats: { hp: 12000, atk: 2200, def: 800, spd: 96 } }],
    enemy: { name: 'Himeko Elite', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hm = sim.roster.find(u => u.kitId === 'himeko')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  foe.rank = 'elite'
  const kit = sim.kits.get('himeko')!
  sim.rt(hm).charge = 0

  const before = rushHits(sim)
  kit.onBreak!(sim, hm, foe, sim.rt(hm))
  const after = rushHits(sim)

  return [
    t.ok('Elite break immediately performs Victory Rush FUA', after > before, `${after - before} hits`),
    t.eq('Charge is consumed by the immediate Victory Rush', sim.rt(hm).charge, 0),
  ]
}
