/**
 * C05 pela — per hsr-data/characters.json:
 *   E4 Full Analysis: Skill reduces the enemy's Ice RES by 12% (resRed:Ice), not a vulnerability.
 *   110604 Data Collecting: talent Energy only when the attacked enemy is DEBUFFED (a positive
 *   enemy buff must not trigger it).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type BuffLike = { id: string; mods: Array<{ stat: string; value: number }> }
const foeSpec = { name: 'C05 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Ice'] as never, atk: 50 }

export default (): Case[] => {
  // E4 Ice RES reduction
  const sim = prepareBattle({
    team: [{ kitId: 'pela', eidolon: 4, stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const pela = sim.roster.find(u => u.kitId === 'pela')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  sim.kits.get('pela')!.perform(sim, pela, { kind: 'skill' }, sim.rt(pela))
  const e4 = (foe.buffs as BuffLike[]).find(b => b.id === 'pela_e4')?.mods.find(m => m.stat === 'resRed:Ice')?.value
  const cases: Case[] = [t.eq('E4 lowers Ice RES by 12% (resRed:Ice)', e4, 0.12)]

  // Data Collecting: positive buff alone must not trigger; a debuff does
  const t2 = prepareBattle({
    team: [{ kitId: 'pela', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  t2.initBattle()
  const p2 = t2.roster.find(u => u.kitId === 'pela')!
  const f2 = t2.roster.find(u => u.side === 'enemy')!
  t2.addBuff(f2, { id: 'pela_pos_probe', name: 'Positive', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 3 })
  let from = t2.logLines.length
  t2.kits.get('pela')!.perform(t2, p2, { kind: 'basic' }, t2.rt(p2))
  const talentOnPositive = t2.logLines.slice(from).some(l => /Pela Talent/.test(l))
  t2.addBuff(f2, { id: 'pela_neg_probe', name: 'Debuff', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  from = t2.logLines.length
  t2.kits.get('pela')!.perform(t2, p2, { kind: 'basic' }, t2.rt(p2))
  const talentOnDebuff = t2.logLines.slice(from).some(l => /Pela Talent/.test(l))

  cases.push(t.ok('Data Collecting ignores a positive enemy buff', !talentOnPositive))
  cases.push(t.ok('Data Collecting fires on a debuffed enemy', talentOnDebuff))
  return cases
}
