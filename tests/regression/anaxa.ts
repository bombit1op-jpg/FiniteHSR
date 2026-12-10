/**
 * C67 Anaxa — Talent's additional Skill retargets a random living enemy when the
 * stored Disclosure target died before the extra instance.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'anaxa', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C67 A', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const u = sim.roster.find(x => x.kitId === 'anaxa')!
  const foes = sim.roster.filter(x => x.side === 'enemy')
  const dead = foes[0]
  dead.dead = true
  dead.hp = 0
  sim.rt(u).axaExtraTurn = true
  sim.rt(u).axaExtraTarget = dead.id
  const mark = sim.logger.events.length
  sim.kits.get('anaxa')!.perform(sim, u, { kind: 'basic' }, sim.rt(u))
  const hits = (sim.logger.events.slice(mark) as any[])
    .filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload?.label ?? '').startsWith('Fractal'))

  // ---- extra Skill card carries the Skill name even when the SP check would pick a Basic ----
  const b = prepareBattle({
    team: [{ kitId: 'anaxa', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C67 B', count: 2, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  b.initBattle()
  const bu = b.roster.find(x => x.kitId === 'anaxa')!
  for (const e of b.livingEnemiesOf(bu)) {
    b.addBuff(e, { id: 'axa_disclosure', name: 'Tetrad Wisdom Reigns Thrice', mods: [], turns: Infinity, debuff: true } as never)
  }
  while (b.sp() > 0) b.spendSp(1)
  const bMark = b.logger.events.length
  b.takeTurn(bu)
  const extra = (b.logger.events.slice(bMark) as any[]).filter(e => e.type === 'EXTRA_TURN')
  const extraName = String(extra[0]?.payload?.abilityName ?? '')
  const extraKind = String(extra[0]?.payload?.action ?? '')

  // ---- a Cerydra Coup copy is a copy, not a new initial Skill: it must not chain the Talent ----
  const c = prepareBattle({
    team: [
      { kitId: 'anaxa', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } },
      { kitId: 'cerydra', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
    ],
    enemy: { name: 'C67 C', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  c.initBattle()
  const cu = c.roster.find(x => x.kitId === 'anaxa')!
  const foe = c.livingEnemiesOf(cu)[0]!
  c.addBuff(foe, { id: 'axa_disclosure', name: 'Tetrad Wisdom Reigns Thrice', mods: [], turns: Infinity, debuff: true } as never)
  c.rt(cu).coupCopyAction = true
  const cMark = c.logger.events.length
  c.performAbility(c.kits.get('anaxa')!, cu, { kind: 'skill' }, c.rt(cu))
  const copyExtra = (c.logger.events.slice(cMark) as any[]).filter(e => e.type === 'EXTRA_TURN').length

  return [
    t.ok('Extra Skill retargets a living enemy when the stored target is dead',
      hits.length > 0 && hits.every(e => e.targetId !== dead.id), `hits=${hits.length}`),
    t.ok('Talent extra turn card is the Skill, not a Basic', extraKind === 'skill' && extraName === 'Fractal, Exiles Fallacy', `${extraKind}/${extraName}`),
    t.eq('Coup copy does not chain the Talent extra Skill', copyExtra, 0),
  ]
}
