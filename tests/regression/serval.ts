/**
 * C25 serval — Talent "Galvanic Chords": after Serval attacks, she deals Lightning Additional DMG to
 * all Shocked enemies. This pins that a Basic attack on a Shocked enemy deals more total damage than
 * the same Basic on an un-Shocked enemy with the same seed (the only extra source is the Talent pop).
 */
import { prepareBattle } from '../../src/core/battle'
import { computeDotDamage } from '../../src/core/combat/DamageCalculator'
import { t, type Case } from '../suites'

const basicDamage = (shock: boolean): number => {
  const sim = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C25 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const s = sim.roster.find(u => u.kitId === 'serval')!
  const e = sim.livingEnemiesOf(s)[0]!
  if (shock) sim.applyDot(e, { kind: 'Shock', elem: 'Lightning', baseDmg: 100, turns: 2 } as never)
  const before = e.hp
  sim.kits.get('serval')!.perform(sim, s, { kind: 'basic' }, sim.rt(s))
  return before - e.hp
}

type Ev = { type: string; payload?: { id?: string } }

export default (): Case[] => {
  const plain = basicDamage(false)
  const shocked = basicDamage(true)

  // Technique Shock uses its own 50% ATK DoT, not the Skill's DoT ladder.
  const tech = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 1000, def: 800, spd: 100 } }],
    enemy: { name: 'C25 Tech Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tech.initBattle()
  const ts = tech.roster.find(u => u.kitId === 'serval')!
  const te = tech.livingEnemiesOf(ts)[0]!
  tech.kits.get('serval')!.technique!.apply(tech, ts, tech.rt(ts))
  const techShock = te.dots.find(d => d.kind === 'Shock')

  // E6 must wrap Basic and Skill hits too, not only Ultimate/Talent.
  const e6 = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon: 6 }],
    enemy: { name: 'C25 E6 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e6.initBattle()
  const es = e6.roster.find(u => u.kitId === 'serval')!
  const ee = e6.livingEnemiesOf(es)[0]!
  e6.applyDot(ee, { kind: 'Shock', elem: 'Lightning', baseDmg: 100, turns: 2 } as never)
  const basicMark = e6.logger.events.length
  e6.kits.get('serval')!.perform(e6, es, { kind: 'basic' }, e6.rt(es))
  const basicE6 = (e6.logger.events as Ev[]).slice(basicMark).some(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'serval_e6')
  const skillMark = e6.logger.events.length
  e6.kits.get('serval')!.perform(e6, es, { kind: 'skill' }, e6.rt(es))
  const skillE6 = (e6.logger.events as Ev[]).slice(skillMark).some(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'serval_e6')

  const e4 = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon: 4 }],
    enemy: { name: 'C25 E4 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e4.initBattle()
  const e4s = e4.roster.find(u => u.kitId === 'serval')!
  const e4e = e4.livingEnemiesOf(e4s)[0]!
  e4s.energy = e4s.maxEnergy
  e4.kits.get('serval')!.perform(e4, e4s, { kind: 'ult' }, e4.rt(e4s))
  const e4Shock = e4e.dots.find(d => d.kind === 'Shock')

  const shockTick = (eidolon: number): number => {
    const sim = prepareBattle({
      team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon }],
      enemy: { name: 'C25 Tick Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
      cycles: 1, seed: 7,
    })
    sim.initBattle()
    const s = sim.roster.find(u => u.kitId === 'serval')!
    const e = sim.livingEnemiesOf(s)[0]!
    sim.applyDot(e, { kind: 'Shock', elem: 'Lightning', baseDmg: 1000, turns: 2 } as never)
    return computeDotDamage(s, e, e.dots.find(d => d.kind === 'Shock')!)
  }

  // Skill Shock only on the designated enemy + adjacent targets
  const scoped = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C25 Line', count: 4, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50, effectRes: 0 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  scoped.initBattle()
  const ss = scoped.roster.find(u => u.kitId === 'serval')!
  const sfoes = scoped.roster.filter(u => u.side === 'enemy')
  scoped.kits.get('serval')!.perform(scoped, ss, { kind: 'skill', targetId: sfoes[1].id }, scoped.rt(ss))
  const scopedShock = sfoes.map(e => e.dots.some(d => d.kind === 'Shock'))

  // E1 Echo Chamber only hits a target adjacent to the selected enemy
  const echo = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon: 1 }],
    enemy: { name: 'C25 Echo', count: 4, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50, effectRes: 0 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  echo.initBattle()
  const esv = echo.roster.find(u => u.kitId === 'serval')!
  const efoes = echo.roster.filter(u => u.side === 'enemy')
  const emark = echo.logger.events.length
  echo.kits.get('serval')!.perform(echo, esv, { kind: 'basic', targetId: efoes[1].id }, echo.rt(esv))
  const echoTargets = (echo.logger.events.slice(emark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Echo Chamber').map(e => e.target)

  // Talent still resolves when the attack's own target dies, hitting other Shocked enemies
  const kill = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C25 Kill', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50, effectRes: 0 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  kill.initBattle()
  const ks = kill.roster.find(u => u.kitId === 'serval')!
  const kfoes = kill.roster.filter(u => u.side === 'enemy')
  kill.applyDot(kfoes[1], { kind: 'Shock', elem: 'Lightning', baseDmg: 100, turns: 2, sourceId: ks.id } as never)
  kfoes[0].hp = 1
  const kmark = kill.logger.events.length
  kill.kits.get('serval')!.perform(kill, ks, { kind: 'basic', targetId: kfoes[0].id }, kill.rt(ks))
  const talentTargets = (kill.logger.events.slice(kmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Talent Additional').map(e => e.target)

  return [
    t.ok('Talent: attack on a Shocked enemy deals extra Lightning DMG', shocked > plain, `${plain} vs ${shocked}`),
    t.eq('Technique Shock DoT is 50% ATK', techShock?.baseDmg, Math.floor(tech.effAtk(ts) * 0.5)),
    t.ok('E6 wraps Basic hits on Shocked targets', basicE6),
    t.ok('E6 wraps Skill hits on Shocked targets', skillE6),
    t.ok('E6 boosts Shock DoT ticks', shockTick(6) > shockTick(0)),
    t.eq('E4 Ultimate applies Shock to an un-Shocked target', e4Shock?.turns, 2),
    t.ok('Skill Shock lands only on the designated enemy and adjacent targets',
      scopedShock[0] && scopedShock[1] && scopedShock[2] && !scopedShock[3], scopedShock.join(',')),
    t.ok('E1 Echo Chamber only hits an adjacent target',
      echoTargets.length > 0 && echoTargets.every(n => n === efoes[0].name || n === efoes[2].name), echoTargets.join(',')),
    t.ok('Talent Additional still resolves when the hit kills its own target',
      talentTargets.length > 0 && talentTargets.every(n => n === kfoes[1].name), talentTargets.join(',')),
  ]
}
