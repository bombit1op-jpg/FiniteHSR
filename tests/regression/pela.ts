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

  // Bash is a global DMG boost vs debuffed targets, including Ultimate and DoT-only debuffs.
  const bash = prepareBattle({
    team: [{ kitId: 'pela', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  bash.initBattle()
  const bp = bash.roster.find(u => u.kitId === 'pela')!
  const bf = bash.roster.find(u => u.side === 'enemy')!
  bash.applyDot(bf, { kind: 'Shock', elem: 'Lightning', baseDmg: 100, turns: 2 } as never)
  bp.energy = bp.maxEnergy
  const ultMark = bash.logger.events.length
  bash.kits.get('pela')!.perform(bash, bp, { kind: 'ult' }, bash.rt(bp))
  const ultBash = bash.logger.events.slice(ultMark).some(e => e.type === 'BUFF_APPLIED' && (e.payload as { id?: string } | undefined)?.id === 'pela_a2')

  // E6 fires once per attack, not once per Basic hit.
  const e6 = prepareBattle({
    team: [{ kitId: 'pela', eidolon: 6, stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  e6.initBattle()
  const ep = e6.roster.find(u => u.kitId === 'pela')!
  const ef = e6.roster.find(u => u.side === 'enemy')!
  e6.addBuff(ef, { id: 'pela_e6_probe', name: 'Debuff', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  const e6Mark = e6.logger.events.length
  e6.kits.get('pela')!.perform(e6, ep, { kind: 'basic' }, e6.rt(ep))
  const e6Hits = e6.logger.events.slice(e6Mark).filter(e => e.type === 'DAMAGE_DEALT' && (e.payload as { label?: string } | undefined)?.label === 'E6 Feeble Pursuit').length

  const e6Skill = prepareBattle({
    team: [{ kitId: 'pela', eidolon: 6, stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  e6Skill.initBattle()
  const sp = e6Skill.roster.find(u => u.kitId === 'pela')!
  const skillMark = e6Skill.logger.events.length
  e6Skill.kits.get('pela')!.perform(e6Skill, sp, { kind: 'skill' }, e6Skill.rt(sp))
  const e6OnSkill = e6Skill.logger.events.slice(skillMark).filter(e => e.type === 'DAMAGE_DEALT' && (e.payload as { label?: string } | undefined)?.label === 'E6 Feeble Pursuit').length
  cases.push(t.ok('Bash applies to Ultimate vs a debuffed target', ultBash))
  cases.push(t.eq('E6 fires once per attack, not per Basic hit', e6Hits, 1))
  cases.push(t.eq('E6 sees the same-Skill E4 debuff', e6OnSkill, 1))

  // Basic ATK follows the selected target, not the lowest-HP fallback
  const tgt = prepareBattle({
    team: [{ kitId: 'pela', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C17 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tp = tgt.roster.find(u => u.kitId === 'pela')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('pela')!.perform(tgt, tp, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tp))
  const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Frost Shot').map(e => e.target)
  cases.push(t.ok('Basic ATK hits the selected target',
    basicTargets.length === 2 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')))
  return cases
}
