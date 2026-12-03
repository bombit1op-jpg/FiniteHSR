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
  const duo = prepareBattle({
    team: [
      { kitId: 'silverwolf', eidolon: 2, stats: { hp: 12000, atk: 2000, def: 800, spd: 107, ehr: 1.0 } },
      { kitId: 'welt', stats: { hp: 12000, atk: 2000, def: 800, spd: 102 } },
    ],
    enemy: { name: 'C15 Duo', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  duo.initBattle()
  const w2 = duo.roster.find(u => u.kitId === 'welt')!
  const mark2 = duo.logger.events.length
  duo.kits.get('welt')!.perform!(duo, w2, { kind: 'skill' }, duo.rt(w2))
  const bugEvents = (duo.logger.events as Array<{ type: string; payload?: { id?: string } }>)
    .slice(mark2).filter(e => e.type === 'DEBUFF_APPLIED' && String(e.payload?.id).startsWith('sw_bug_')).length
  cases.push(t.eq('E2 implants one Bug per attacked enemy per attack', bugEvents, 1))
  const transfer = prepareBattle({
    team: [{ kitId: 'silverwolf', stats: { hp: 12000, atk: 2000, def: 800, spd: 107, ehr: 1.0 } }],
    enemy: { name: 'C15 Transfer', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7,
  })
  transfer.initBattle()
  const sw3 = transfer.roster.find(u => u.kitId === 'silverwolf')!
  const [e1, e2] = transfer.roster.filter(u => u.side === 'enemy')
  ;(transfer.rt(sw3) as { swWeak?: Record<string, string> }).swWeak = { [e1.id]: 'Quantum' }
  transfer.applyWeakness(sw3, e1, 'Quantum', 3)
  transfer.kill(sw3, e1)
  cases.push(t.ok('Talent transfers implanted Weakness on defeat', e2.weaknesses.includes('Quantum')))
  const stale = prepareBattle({
    team: [{ kitId: 'silverwolf', stats: { hp: 12000, atk: 2000, def: 800, spd: 107, ehr: 1.0 } }],
    enemy: { name: 'C15 Stale', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7,
  })
  stale.initBattle()
  const sw4 = stale.roster.find(u => u.kitId === 'silverwolf')!
  const [s1, s2] = stale.roster.filter(u => u.side === 'enemy')
  ;(stale.rt(sw4) as { swWeak?: Record<string, string> }).swWeak = { [s1.id]: 'Quantum' }
  stale.kill(sw4, s1)
  cases.push(t.ok('Expired implant does not transfer', !s2.weaknesses.includes('Quantum')))
  return cases
}
