/**
 * C32 blackswan — Arcana + Arcana-as-4-DoT. At E2, enemies enter combat with 30 Arcana stacks (100%
 * base chance); the A4 trace also applies the Skill's DEF reduction on combat entry. This pins both:
 * the Arcana Wind DoT is present with a positive base DMG, and the enemy carries the DEF-down debuff.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'blackswan', eidolon: 2, stats: { hp: 6000, atk: 2000, def: 800, spd: 102 } }],
    enemy: { name: 'C32 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const bs = sim.roster.find(u => u.kitId === 'blackswan')!
  const e = sim.livingEnemiesOf(bs)[0]!
  const arcana = e.dots.find(d => d.kind === 'Arcana')

  const cases: Case[] = [
    t.ok('E2: enemy enters with the Arcana Wind DoT', !!arcana && arcana.baseDmg > 0, `base=${arcana?.baseDmg}`),
    t.ok('A4: combat entry applies the Skill DEF-down', e.buffs.some(b => b.id === 'bs_def' && b.mods.some(m => m.stat === 'defRed' && m.value > 0))),
  ]

  // E6: a 3-hit ally attack rolls the 65% Arcana infliction once, not once per hit.
  const e6 = prepareBattle({
    team: [
      { kitId: 'blackswan', eidolon: 6, stats: { hp: 6000, atk: 2000, def: 800, spd: 102 } },
      { kitId: 'danheng', stats: { hp: 12000, atk: 2000, def: 800, spd: 120, ehr: 10 } },
    ],
    enemy: { name: 'C32 E6 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  e6.initBattle()
  const bs6 = e6.roster.find(u => u.kitId === 'blackswan')!
  const ally = e6.roster.find(u => u.kitId === 'danheng')!
  const foe = e6.livingEnemiesOf(bs6)[0]!
  const before = ((e6.rt(bs6).arcana as Record<string, number> | undefined)?.[foe.id]) ?? 0
  e6.newAttack()
  e6.hit(ally, foe, { type: 'basic', mult: 0.01, toughDmg: 10, split: [1 / 3, 1 / 3, 1 / 3] })
  const after = ((e6.rt(bs6).arcana as Record<string, number> | undefined)?.[foe.id]) ?? 0
  cases.push(t.eq('E6 rolls once per ally attack (3 hits -> +2 Arcana at E6)', after - before, 2))

  return cases
}
