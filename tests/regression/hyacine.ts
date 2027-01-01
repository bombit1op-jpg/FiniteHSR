/**
 * C36 hyacine — Skill "Love Over the Rainbow" summons Little Ica and heals, and the A2 Stormy Caress
 * trace makes Skill/Ultimate dispel one debuff from every ally. This pins that using the Skill both
 * summons Little Ica and cleanses a debuff off an ally.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { enemyDefenseOf } from '../../src/core/enemy/defense'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'hyacine', stats: { hp: 8000, atk: 1000, def: 800, spd: 110 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C36 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hy = sim.roster.find(u => u.kitId === 'hyacine')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  sim.addBuff(ally, { id: 'c36_debuff', name: 'Test Debuff', mods: [{ stat: 'atkPct', value: -0.5 }], turns: 2, debuff: true })
  sim.kits.get('hyacine')!.perform(sim, hy, { kind: 'skill' }, sim.rt(hy))
  const ica = sim.roster.find(u => u.name === 'Little Ica')

  const e1 = prepareBattle({
    team: [
      { kitId: 'hyacine', stats: { hp: 8000, atk: 1000, def: 800, spd: 110 }, eidolon: 1, energyStartFrac: 1 },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C36 E1 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e1.initBattle()
  const e1Hy = e1.roster.find(u => u.kitId === 'hyacine')!
  const e1Ally = e1.roster.find(u => u.kitId === 'bronya')!
  const preMax = eff(e1Ally).hp
  e1Hy.energy = e1Hy.maxEnergy
  e1.kits.get('hyacine')!.perform(e1, e1Hy, { kind: 'ult' }, e1.rt(e1Hy))
  const postMax = eff(e1Ally).hp

  // Memosprite Talent 1140903: while After Rain is active, Little Ica casts Rainclouds immediately
  // after Hyacine uses ANY ability — including Basic. The engine fireAfterAbility hook is the one
  // call site; Skill/Ultimate must not also fire it twice.
  const act = prepareBattle({
    team: [
      { kitId: 'hyacine', stats: { hp: 8000, atk: 1000, def: 800, spd: 110 }, energyStartFrac: 1 },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C36 Hook Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  act.initBattle()
  const actHy = act.roster.find(u => u.kitId === 'hyacine')!
  const actAlly = act.roster.find(u => u.kitId === 'bronya')!
  const actKit = act.kits.get('hyacine')!
  const rainCount = (): number => act.logger.events.filter(e => e.type === 'ACTION_START' && e.payload.action === 'Rainclouds, Time to Go!').length
  actHy.energy = actHy.maxEnergy
  ;(act.rt(actHy) as { hyTally?: number }).hyTally = 1000
  act.performAbility(actKit, actHy, { kind: 'ult' }, act.rt(actHy))
  const afterUlt = rainCount()
  ;(act.rt(actHy) as { hyTally?: number }).hyTally = 1000
  act.performAbility(actKit, actHy, { kind: 'basic' }, act.rt(actHy))
  const afterBasic = rainCount()
  ;(act.rt(actHy) as { hyTally?: number }).hyTally = 1000
  act.performAbility(actKit, actHy, { kind: 'skill' }, act.rt(actHy))
  const afterSkill = rainCount()
  act.performAbility(act.kits.get('bronya')!, actAlly, { kind: 'basic' }, act.rt(actAlly))
  const afterOtherActor = rainCount()

  // Unified action-context primitives: metadata of the open ability + one-shot gate per action.
  act.actionContext.turnStart('Hyacine', 'skill', { actionKind: 'skill', abilityId: '140902' }, actHy.id)
  const onceFirst = act.oncePerAction('probe')
  const onceSecond = act.oncePerAction('probe')
  const ability = act.currentAbility()
  act.actionContext.turnEnd('Hyacine', 'skill', actHy.id)
  act.actionContext.turnStart('Hyacine', 'skill', { actionKind: 'skill' }, actHy.id)
  const onceNextAction = act.oncePerAction('probe')
  act.actionContext.turnEnd('Hyacine', 'skill', actHy.id)

  // Little Ica Max HP must mirror 50% of Hyacine's current Max HP even after
  // After Rain/E1/Tempestuous buffs (no double count on the memosprite), and
  // Hyacine's Skill must actually restore Ica's HP.
  const mirror = prepareBattle({
    team: [
      { kitId: 'hyacine', eidolon: 1, energyStartFrac: 1, stats: { hp: 6000, atk: 1000, def: 600, spd: 210 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C36 Ica Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  mirror.initBattle()
  const mh = mirror.roster.find(u => u.kitId === 'hyacine')!
  const mk = mirror.kits.get('hyacine')!
  mirror.gainSp(5)
  mk.perform(mirror, mh, { kind: 'skill' }, mirror.rt(mh))
  const mica = mirror.roster.find(u => u.id === `ica_${mh.id}`)!
  const skillIcaMax = eff(mica).hp
  const skillHpMax = eff(mh).hp
  mh.energy = mh.maxEnergy
  mk.perform(mirror, mh, { kind: 'ult' }, mirror.rt(mh))
  const ultIcaMax = eff(mica).hp
  const ultHpMax = eff(mh).hp
  mica.hp = 100
  const healMark = mirror.logger.events.length
  mirror.gainSp(5)
  mk.perform(mirror, mh, { kind: 'skill' }, mirror.rt(mh))
  const icaHeal = (mirror.logger.events.slice(healMark) as Array<{ type: string; sourceId?: string; targetId?: string; payload?: { amount?: number } }>)
    .find(e => e.type === 'HEAL_APPLIED' && e.targetId === mica.id && Number(e.payload?.amount) > 0)
  const icaAfter = mica.hp

  return [
    t.ok('Skill summons Little Ica', !!ica),
    t.ok('Stormy Caress: Skill dispels a debuff from the ally', !sim.hasBuff(ally, 'c36_debuff')),
    t.ok('Little Ica is immune to debuffs', !!ica && enemyDefenseOf(ica).defense.controlImmune === true),
    t.ok('E1 After Rain gives +50% Max HP on top of the base 30%+600',
      postMax >= preMax * 1.75, `${preMax} -> ${postMax}`),
    t.ok('After Rain: Little Ica casts once after Ultimate', afterUlt === 1, `rain=${afterUlt}`),
    t.ok('After Rain: Little Ica casts once after Basic', afterBasic === 2, `rain=${afterBasic}`),
    t.ok('After Rain: Little Ica casts once after Skill (no duplicate)', afterSkill === 3, `rain=${afterSkill}`),
    t.ok('After Rain: another ally ability does not trigger Little Ica', afterOtherActor === 3, `rain=${afterOtherActor}`),
    t.ok('oncePerAction gates one shot per open ability action', onceFirst && !onceSecond && onceNextAction,
      `${onceFirst}/${onceSecond}/${onceNextAction}`),
    t.ok('currentAbility exposes the open action metadata',
      ability?.type === 'skill' && ability?.name === 'skill' && !!ability?.id && ability.actorId === actHy.id,
      JSON.stringify(ability)),
    t.eq('Little Ica Max HP mirrors 50% of Hyacine Max HP after Skill/Tempestuous',
      skillIcaMax, Math.max(1, Math.round(skillHpMax * 0.5))),
    t.eq('Little Ica Max HP mirrors 50% of Hyacine Max HP during E1 After Rain',
      ultIcaMax, Math.max(1, Math.round(ultHpMax * 0.5))),
    t.ok('Hyacine Skill actually heals Little Ica',
      !!icaHeal && icaAfter > 100 && Number(icaHeal.payload?.amount) > 0,
      `heal=${icaHeal?.payload?.amount} hp=${icaAfter}`),
  ]
}
