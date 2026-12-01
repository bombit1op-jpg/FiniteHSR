/**
 * C15 silverwolf — 1100601 Basic is 3 hits 25/25/50; 1100602 Skill applies All-Type RES down
 * (100% base) and implants a weakness of a party type not native to the target; 1100603 Ult DEF-down.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'silverwolf', stats: { hp: 12000, atk: 2000, def: 800, spd: 107, ehr: 1.0 } }],
    enemy: { name: 'C15 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const sw = sim.roster.find(u => u.kitId === 'silverwolf')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('silverwolf')!
  const cases: Case[] = []

  // Basic: 3 hits 25/25/50
  let mark = sim.logger.events.length
  kit.perform(sim, sw, { kind: 'basic' }, sim.rt(sw))
  const syswarn = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'System Warning').length
  cases.push(t.eq('Basic System Warning is 3 hits', syswarn, 3))

  // Skill: All-Type RES down (100% base) applied
  kit.perform(sim, sw, { kind: 'skill' }, sim.rt(sw))
  cases.push(t.ok('Skill applies All-Type RES down', foe.buffs.some(b => b.id === 'sw_resall')))

  return cases
}
