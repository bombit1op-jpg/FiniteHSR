/**
 * C17 yukong — 120701 Basic is a SINGLE hit normally; only when enhanced by Talent Seven Layers,
 * One Arrow (this turn's talent proc) is it dealt in 3 hits 20/20/60 plus the extra #1 hit.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const countLabel = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'yukong', stats: { hp: 12000, atk: 2000, def: 800, spd: 107 } }],
    enemy: { name: 'C17 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const yk = sim.roster.find(u => u.kitId === 'yukong')!
  const kit = sim.kits.get('yukong')!

  // Non-talent turn: single-hit Basic
  sim.rt(yk).talentCd = 1
  let mark = sim.logger.events.length
  kit.perform(sim, yk, { kind: 'basic' }, sim.rt(yk))
  const baseHits = countLabel(sim, mark, 'Arrowslinger')
  const seven1 = countLabel(sim, mark, 'Seven Layers, One Arrow')

  // Talent turn: enhanced 3-hit Basic + the extra Seven Layers hit
  sim.rt(yk).talentCd = 0
  mark = sim.logger.events.length
  kit.perform(sim, yk, { kind: 'basic' }, sim.rt(yk))
  const enhancedHits = countLabel(sim, mark, 'Arrowslinger')
  const seven2 = countLabel(sim, mark, 'Seven Layers, One Arrow')

  return [
    t.eq('non-talent Basic is a single hit', baseHits, 1),
    t.eq('non-talent turn has no Seven Layers extra hit', seven1, 0),
    t.eq('talent-enhanced Basic is 3 hits', enhancedHits, 3),
    t.eq('talent turn adds the Seven Layers extra hit', seven2, 1),
  ]
}
