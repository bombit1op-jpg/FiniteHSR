/**
 * C11 danheng (base, Hunt/Wind) — decide() on an extra turn must not force a Skill that then fails
 * to spend SP (the old Seele-style `inExtraTurn → skill` wasted the turn at 0 SP).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'danheng', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C11 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const dh = sim.roster.find(u => u.kitId === 'danheng')!
  const kit = sim.kits.get('danheng')!
  const rt = sim.rt(dh)
  rt.inExtraTurn = true

  // 0 SP → must NOT pick Skill (it would fail spendSp and waste the extra turn)
  while (sim.sp() > 0) sim.spendSp(1)
  const atZero = kit.decide!(sim, dh, rt)

  // with an SP and skill priority → Skill
  sim.gainSp(1)
  rt.skillPriority = 1
  const withSp = kit.decide!(sim, dh, rt)

  return [
    t.ok('extra turn at 0 SP does not force a (failing) Skill', atZero.kind !== 'skill', atZero.kind),
    t.eq('extra turn with SP + priority picks Skill', withSp.kind, 'skill'),
  ]
}
