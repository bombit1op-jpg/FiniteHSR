/**
 * C11 danheng (base, Hunt/Wind) — decide() on an extra turn must not force a Skill that then fails
 * to spend SP (the old Seele-style `inExtraTurn → skill` wasted the turn at 0 SP). Also covers the
 * Talent ally-target trigger and its 2-turn / E2 1-turn cooldown.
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

  const duo = prepareBattle({
    team: [{ kitId: 'danheng', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }, { kitId: 'bronya', stats: { hp: 12000, atk: 1500, def: 800, spd: 134 } }],
    enemy: { name: 'C11 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  duo.initBattle()
  const dh2 = duo.roster.find(u => u.kitId === 'danheng')!
  const bronya = duo.roster.find(u => u.kitId === 'bronya')!
  const rt2 = duo.rt(dh2)
  const kit2 = duo.kits.get('danheng')!
  duo.setCurrentActor(bronya)
  duo.markAlliedTarget(dh2)
  const armed = duo.hasBuff(dh2, 'danheng_talent')
  duo.removeBuff(dh2, 'danheng_talent')
  duo.markAlliedTarget(dh2)
  const blocked = !duo.hasBuff(dh2, 'danheng_talent')
  kit2.onTurnEnd!(duo, dh2, rt2)
  kit2.onTurnEnd!(duo, dh2, rt2)
  duo.markAlliedTarget(dh2)
  const rearmed = duo.hasBuff(dh2, 'danheng_talent')
  rt2.eidolon = 2
  rt2.danhengTalentCd = 0
  duo.removeBuff(dh2, 'danheng_talent')
  duo.markAlliedTarget(dh2)
  const e2Cd = rt2.danhengTalentCd
  rt2.danhengTalentCd = 2
  kit2.onTurnEnd!(duo, dh2, rt2)
  const basicTurnCd = rt2.danhengTalentCd
  rt2.danhengTalentCd = 2
  kit2.onTurnEnd!(duo, dh2, rt2)
  const ultTurnCd = rt2.danhengTalentCd
  // A2 Hidden Dragon: Dan Heng only, and its 50% boundary is inclusive
  dh2.hp = Math.floor(dh2.maxHp * 0.5)
  kit2.onTurnStart!(duo, dh2, rt2)
  const a2OnDh = duo.hasBuff(dh2, 'danheng_a2')
  bronya.hp = Math.floor(bronya.maxHp * 0.2)
  kit2.onAllyHit!(duo, duo.roster.find(u => u.side === 'enemy')!, bronya, 100, rt2)
  const a2OnAlly = duo.hasBuff(bronya, 'danheng_a2')
  dh2.hp = dh2.maxHp
  kit2.onTurnStart!(duo, dh2, rt2)
  const a2Cleared = !duo.hasBuff(dh2, 'danheng_a2')
  return [
    t.ok('extra turn at 0 SP does not force a (failing) Skill', atZero.kind !== 'skill', atZero.kind),
    t.eq('extra turn with SP + priority picks Skill', withSp.kind, 'skill'),
    t.ok('Talent arms when an ally ability targets Dan Heng', armed),
    t.ok('Talent cannot retrigger during its 2-turn cooldown', blocked),
    t.ok('Talent rearms after two Dan Heng turn-ends', rearmed),
    t.eq('E2 cuts Talent cooldown to 1 turn', e2Cd, 1),
    t.eq('A normal (Basic/Skill) Dan Heng turn ticks the cooldown', basicTurnCd, 1),
    t.eq('An Ultimate Dan Heng turn also ticks the cooldown', ultTurnCd, 1),
    t.ok('A2 Hidden Dragon applies to Dan Heng at exactly 50% HP', a2OnDh),
    t.ok('A2 Hidden Dragon never applies to another low-HP ally', !a2OnAlly),
    t.ok('A2 Hidden Dragon clears when Dan Heng heals above 50%', a2Cleared),
  ]
}
