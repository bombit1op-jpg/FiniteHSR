/**
 * C36 danhengil — 121302 Dracore Libre selects Basic stage 0-3 in the same turn,
 * costs 1/2/3 SP (Squama offsets the cost), and stage 0 restores 1 SP.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const cnt = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'danhengil', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
    enemy: { name: 'C20 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const d = sim.roster.find(u => u.kitId === 'danhengil')!
  const kit = sim.kits.get('danhengil')!

  // stage 3 (Fulgurant Leap): 7-hit primary; Squama(1) offsets, 2 SP paid
  sim.rt(d).stage = 3
  sim.rt(d).squama = 1
  const spBefore = sim.sp()
  const mark = sim.logger.events.length
  kit.perform(sim, d, { kind: 'basic' }, sim.rt(d))
  const fulg = cnt(sim, mark, 'Fulgurant Leap')
  const spAfter = sim.sp()
  const squamaAfter = sim.rt(d).squama

  const cases: Case[] = [
    t.eq('Fulgurant Leap primary is 7 hits', fulg, 7),
    t.eq('Squama Sacrosancta offsets 1 of the 3 SP cost', squamaAfter, 0),
    t.eq('2 SP paid for Fulgurant Leap after the Squama offset', spBefore - spAfter, 2),
  ]

  const mk = () => {
    const battle = prepareBattle({
      team: [{ kitId: 'danhengil', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
      enemy: { name: 'C36 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    battle.initBattle()
    return { battle, unit: battle.roster.find(u => u.kitId === 'danhengil')!, kit: battle.kits.get('danhengil')! }
  }

  const zero = mk()
  zero.battle.drainSp(zero.battle.sp())
  const zeroCtx = zero.battle.rt(zero.unit)
  const zeroAction = zero.kit.decide(zero.battle, zero.unit, zeroCtx)
  const zeroSp = zero.battle.sp()
  zero.kit.perform(zero.battle, zero.unit, zeroAction, zeroCtx)
  cases.push(t.ok('Stage 0 is a normal Basic in the same turn', zeroAction.kind === 'basic' && zeroCtx.stage === 0))
  cases.push(t.eq('Stage 0 restores 1 SP', zero.battle.sp() - zeroSp, 1))

  const one = mk()
  one.battle.drainSp(one.battle.sp())
  one.battle.gainSp(1)
  const oneCtx = one.battle.rt(one.unit)
  const oneAction = one.kit.decide(one.battle, one.unit, oneCtx)
  const decidedStage = oneCtx.stage
  const oneMark = one.battle.logger.events.length
  const oneSp = one.battle.sp()
  one.kit.perform(one.battle, one.unit, oneAction, oneCtx)
  const transcendence = cnt(one.battle, oneMark, 'Transcendence')
  cases.push(t.ok('Stage 1 is selected inside the same Basic action', oneAction.kind === 'basic' && decidedStage === 1, `${oneAction.kind}/${String(decidedStage)}/spBefore=${oneSp}/spAfter=${one.battle.sp()}`))
  cases.push(t.eq('Stage 1 spends 1 SP and deals Transcendence', oneSp - one.battle.sp() === 1 && transcendence > 0, true))

  // Hit accounting: adjacent splash is part of the same 5/7 hits, not extra hits for the
  // Talent (Righteous Heart) or Outroar. Raw 121310/121312 notes split adjacent DMG across
  // 2/4 hits, but the attack itself only "unleashes 5/7 hits".
  const three = (stage: number) => {
    const battle = prepareBattle({
      team: [{ kitId: 'danhengil', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
      enemy: { name: 'C36 Foes', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    battle.initBattle()
    const unit = battle.roster.find(u => u.kitId === 'danhengil')!
    battle.gainSp(5)
    const ctx = battle.rt(unit)
    ctx.stage = stage
    battle.kits.get('danhengil')!.perform(battle, unit, { kind: 'basic' }, ctx)
    const stacks = (id: string) => unit.buffs.filter(b => b.id === id).reduce((a, b) => a + (b.stacks ?? 0), 0)
    return { heart: stacks('dhl_heart'), outroar: stacks('dhl_outroar') }
  }
  const spear = three(2)
  const leap = three(3)
  cases.push(t.eq('Divine Spear grants 5 Righteous Heart stacks (one per hit)', spear.heart, 5))
  cases.push(t.eq('Divine Spear grants 2 Outroar stacks (hits 4-5 only)', spear.outroar, 2))
  cases.push(t.eq('Fulgurant Leap caps Righteous Heart at 6', leap.heart, 6))
  cases.push(t.eq('Fulgurant Leap grants Outroar cap 4', leap.outroar, 4))

  // E6 consumes its RES PEN only on the next Fulgurant Leap, never on Divine Spear.
  const e6Battle = (stage: number, e6: boolean) => {
    const battle = prepareBattle({
      team: [{ kitId: 'danhengil', eidolon: 6, stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
      enemy: { name: 'C36 Foe', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
      cycles: 1, seed: 11, log: { debug: 5 },
    })
    battle.initBattle()
    const unit = battle.roster.find(u => u.kitId === 'danhengil')!
    const kit = battle.kits.get('danhengil')!
    const ctx = battle.rt(unit)
    if (e6) { kit.onAllyUlt!(battle, unit, ctx); kit.onAllyUlt!(battle, unit, ctx) }
    battle.gainSp(5)
    ctx.stage = stage
    const mark = battle.logger.events.length
    kit.perform(battle, unit, { kind: 'basic' }, ctx)
    const dmg = (battle.logger.events as { type: string; payload?: { amount?: number } }[])
      .slice(mark).filter(e => e.type === 'DAMAGE_DEALT').reduce((a, e) => a + (e.payload?.amount ?? 0), 0)
    return { dmg, ctx, unit, battle }
  }
  const spearNoE6 = e6Battle(2, false)
  const spearE6 = e6Battle(2, true)
  cases.push(t.ok('E6 does not boost Divine Spear', spearE6.dmg === spearNoE6.dmg, `${spearE6.dmg}/${spearNoE6.dmg}`))
  cases.push(t.ok('E6 stays pending after Divine Spear', (spearE6.ctx.dhlE6 as number) === 2))
  const leapNoE6 = e6Battle(3, false)
  const leapE6 = e6Battle(3, true)
  cases.push(t.ok('E6 boosts Fulgurant Leap', leapE6.dmg > leapNoE6.dmg, `${leapE6.dmg}/${leapNoE6.dmg}`))
  cases.push(t.ok('E6 is consumed by Fulgurant Leap', (leapE6.ctx.dhlE6 as number) === 0 && !leapE6.unit.buffs.some(b => b.id === 'dhl_e6')))

  return cases
}
