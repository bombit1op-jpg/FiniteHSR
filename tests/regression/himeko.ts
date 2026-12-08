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

  hm.hp = hm.maxHp * 0.7
  kit.onAllyHpLoss!(sim, hm, hm, 100, sim.rt(hm))
  const benchmarkOff = !sim.hasBuff(hm, 'himeko_a6')
  hm.hp = hm.maxHp
  kit.onAllyHeal!(sim, hm, 100, sim.rt(hm))
  const benchmarkOn = sim.hasBuff(hm, 'himeko_a6')

  const multi = prepareBattle({
    team: [{ kitId: 'himeko', stats: { hp: 12000, atk: 2200, def: 800, spd: 96 } }],
    enemy: { name: 'Himeko Mob', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 1, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  multi.initBattle()
  const hm2 = multi.roster.find(u => u.kitId === 'himeko')!
  const rt2 = multi.rt(hm2)
  rt2.eidolon = 4
  rt2.charge = 0
  multi.gainSp(5)
  const foes2 = multi.livingEnemiesOf(hm2)
  for (const e of foes2) e.toughness = 1
  multi.kits.get('himeko')!.perform!(multi, hm2, { kind: 'skill', targetId: foes2[0].id }, rt2)
  const e4 = multi.logLines.find(l => l.includes('Himeko E4:')) ?? ''

  // A6 Benchmark must respect a wounded battle start (< 80% HP)
  const wounded = prepareBattle({
    team: [{ kitId: 'himeko', stats: { hp: 12000, atk: 2200, def: 800, spd: 96 }, hpFrac: 0.7 }],
    enemy: { name: 'Himeko Wounded', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  wounded.initBattle()
  const whm = wounded.roster.find(u => u.kitId === 'himeko')!
  const woundedBenchmark = wounded.hasBuff(whm, 'himeko_a6')

  return [
    t.ok('Elite break immediately performs Victory Rush FUA', after > before, `${after - before} hits`),
    t.eq('Charge is consumed by the immediate Victory Rush', sim.rt(hm).charge, 0),
    t.ok('Benchmark drops on HP loss below 80%', benchmarkOff),
    t.ok('Benchmark returns when healed above 80%', benchmarkOn),
    t.ok('E4 grants one extra Charge per enemy broken by the Skill', e4.includes('+3 Charge'), e4),
    t.ok('Benchmark is absent when Himeko starts below 80% HP', !woundedBenchmark),
  ]
}
