/**
 * C23 arlan — Skill 100802 Shackle Breaker consumes HP equal to 15% of Arlan's Max HP and costs no
 * Skill Point. This pins both the self HP-cost and the free-Skill-Point property against regressions.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'arlan', stats: { hp: 15000, atk: 2000, def: 800, spd: 102 } }],
    enemy: { name: 'C23 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const a = sim.roster.find(u => u.kitId === 'arlan')!
  const kit = sim.kits.get('arlan')!
  const hpBefore = a.hp
  const spBefore = sim.sp()
  kit.perform(sim, a, { kind: 'skill' }, sim.rt(a))
  const pain = () => a.buffs.find(b => b.id === 'arlan_pain')?.mods[0]?.value ?? 0
  a.hp = Math.floor(a.maxHp * 0.5)
  sim.fireAllyHpLoss(a, 1)
  const painLow = pain()
  sim.heal(a, Math.floor(a.maxHp * 0.4), a)
  const painHigh = pain()

  const e4 = prepareBattle({
    team: [{ kitId: 'arlan', eidolon: 4, stats: { hp: 15000, atk: 2000, def: 800, spd: 102 } }],
    enemy: { name: 'C23 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7,
  })
  e4.initBattle()
  const a4 = e4.roster.find(u => u.kitId === 'arlan')!
  a4.hp = 0
  e4.fireAllyHpLoss(a4, 1)

  return [
    t.ok('Skill consumes HP', a.hp < hpBefore, `${hpBefore} -> ${a.hp}`),
    t.eq('Skill costs no Skill Point', sim.sp(), spBefore),
    t.ok('Talent refreshes on HP loss', painLow > 0),
    t.ok('Talent refreshes on heal', painHigh < painLow, `${painLow} -> ${painHigh}`),
    t.ok('E4 revives on fatal HP loss', !a4.dead && a4.hp === Math.floor(a4.maxHp * 0.25), `${a4.hp}/${a4.maxHp}`),
  ]
}
