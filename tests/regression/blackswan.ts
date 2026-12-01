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

  return [
    t.ok('E2: enemy enters with the Arcana Wind DoT', !!arcana && arcana.baseDmg > 0, `base=${arcana?.baseDmg}`),
    t.ok('A4: combat entry applies the Skill DEF-down', e.buffs.some(b => b.id === 'bs_def' && b.mods.some(m => m.stat === 'defRed' && m.value > 0))),
  ]
}
