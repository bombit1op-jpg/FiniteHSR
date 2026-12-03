/**
 * C27 natasha — Soothe trace: using the Skill dispels 1 debuff from a single ally. This pins that
 * the healed ally (here the lowest-HP ally) has a debuff removed by the Skill, and that the Skill
 * still costs exactly 1 Skill Point.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'natasha', stats: { hp: 5000, atk: 1000, def: 800, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1000, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C27 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const n = sim.roster.find(u => u.kitId === 'natasha')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  ally.hp = Math.floor(ally.maxHp * 0.2) // make the ally the weakest target
  sim.addBuff(ally, { id: 'c27_debuff', name: 'Test Debuff', mods: [{ stat: 'atkPct', value: -0.5 }], turns: 2, debuff: true })
  const spBefore = sim.sp()
  sim.kits.get('natasha')!.perform(sim, n, { kind: 'skill' }, sim.rt(n))

  const talent = prepareBattle({
    team: [
      { kitId: 'natasha', stats: { hp: 5000, atk: 1000, def: 800, spd: 100 }, eidolon: 2 },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1000, def: 800, spd: 90 } },
      { kitId: 'seele', stats: { hp: 5000, atk: 1000, def: 800, spd: 110 } },
    ],
    enemy: { name: 'C27 Talent Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  talent.initBattle()
  const tn = talent.roster.find(u => u.kitId === 'natasha')!
  const tb = talent.roster.find(u => u.kitId === 'bronya')!
  const ts = talent.roster.find(u => u.kitId === 'seele')!
  tb.hp = Math.floor(tb.maxHp * 0.2)
  tn.energy = tn.maxEnergy
  talent.kits.get('natasha')!.perform(talent, tn, { kind: 'ult' }, talent.rt(tn))
  const heals = talent.logger.events.filter(e => e.type === 'HEAL_APPLIED') as Array<{ target: string; payload?: { ohb?: number } }>
  const woundedOhb = heals.find(e => e.target === tb.name)?.payload?.ohb ?? 0
  const healthyOhb = heals.find(e => e.target === ts.name)?.payload?.ohb ?? 0
  const beforeHot = talent.logger.events.filter(e => e.type === 'HEAL_APPLIED' && e.target === tb.name).length
  talent.turnPrologue(tb)
  const afterHot = talent.logger.events.filter(e => e.type === 'HEAL_APPLIED' && e.target === tb.name).length
  return [
    t.ok('Soothe: Skill dispels a debuff from the healed ally', !sim.hasBuff(ally, 'c27_debuff')),
    t.eq('Skill costs 1 Skill Point', sim.sp(), spBefore - 1),
    t.ok('Innervation applies to a ≤30% heal target', woundedOhb > 0.1),
    t.near('Innervation does not buff a healthy heal target', healthyOhb, 0.1, 1e-9),
    t.ok('E2 HoT heals the low-HP ally at turn start', afterHot > beforeHot),
  ]
}
