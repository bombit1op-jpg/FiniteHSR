/**
 * C18 blade — 1120501 Shard Sword is 2 hits 50/50; 1120504 Talent: full Charge → Shuhu's Gift FUA
 * (AoE 3 hits) + self-heal.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const cnt = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'blade', stats: { hp: 30000, atk: 1500, def: 800, spd: 97 } }],
    enemy: { name: 'C18 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const b = sim.roster.find(u => u.kitId === 'blade')!
  const kit = sim.kits.get('blade')!

  // Shard Sword: 2 hits
  sim.rt(b).charge = 0
  let mark = sim.logger.events.length
  kit.perform(sim, b, { kind: 'basic' }, sim.rt(b))
  const shard = cnt(sim, mark, 'Shard Sword')
  // validate the two-hit shape via the split fracs recorded on HIT_START is implicit; count damage events
  // (split digits each emit DAMAGE_DEALT)
  const cases: Case[] = [t.eq('Shard Sword is 2 hits', shard, 2)]

  // Full Charge → Shuhu's Gift FUA
  sim.rt(b).charge = 4 // cap 5; the Skill's self HP-cost adds the 5th
  mark = sim.logger.events.length
  kit.perform(sim, b, { kind: 'skill' }, sim.rt(b))
  cases.push(t.ok("Full Charge triggers Shuhu's Gift FUA", cnt(sim, mark, "Shuhu's Gift (FUA)") > 0))

  return cases
}
