/**
 * C14 kafka — 1100504 Talent trigger cap (#5=2) with +1 regained at Kafka's turn end; A6 Thorns also
 * restores 1 triggerable Follow-Up count after the Ultimate.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'kafka', energyStartFrac: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C14 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const k = sim.roster.find(u => u.kitId === 'kafka')!
  const kit = sim.kits.get('kafka')!
  sim.rt(k).fuUses = 2
  k.energy = k.maxEnergy

  kit.perform(sim, k, { kind: 'ult' }, sim.rt(k))
  const afterUlt = sim.rt(k).fuUses
  kit.onTurnEnd!(sim, k, sim.rt(k))
  const afterTurnEnd = sim.rt(k).fuUses

  const multiHit = prepareBattle({
    team: [
      { kitId: 'kafka', stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } },
      { kitId: 'welt', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } },
    ],
    enemy: { name: 'C14 Multi-hit', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning', 'Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  multiHit.initBattle()
  const welt = multiHit.roster.find(u => u.kitId === 'welt')!
  const foe = multiHit.roster.find(u => u.side === 'enemy')!
  multiHit.addBuff(foe, { id: 'test_slow', name: 'Test Slow', mods: [{ stat: 'spdDown', value: 0.1 }], turns: 2, debuff: true })
  multiHit.kits.get('welt')!.perform!(multiHit, welt, { kind: 'skill' }, multiHit.rt(welt))
  const fuaHits = (multiHit.logger.events as Array<{ type: string; source?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.source === 'Kafka' && e.payload?.label === 'Gentle but Cruel').length
  const detonate = prepareBattle({
    team: [{ kitId: 'kafka', stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C14 Burn', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  detonate.initBattle()
  const k3 = detonate.roster.find(u => u.kitId === 'kafka')!
  const foe3 = detonate.roster.find(u => u.side === 'enemy')!
  detonate.applyDot(foe3, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: k3 })
  detonate.kits.get('kafka')!.perform!(detonate, k3, { kind: 'skill' }, detonate.rt(k3))
  const detonationElems = (detonate.logger.events as Array<{ type: string; element?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'DoT Detonation')
    .map(e => e.element)
  const plunder = prepareBattle({
    team: [
      { kitId: 'kafka', stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } },
      { kitId: 'welt', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } },
    ],
    enemy: { name: 'C14 Shocked', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning', 'Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  plunder.initBattle()
  const k2 = plunder.roster.find(u => u.kitId === 'kafka')!
  const w2 = plunder.roster.find(u => u.kitId === 'welt')!
  const [shock1, shock2] = plunder.roster.filter(u => u.side === 'enemy')
  plunder.applyDot(shock1, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: 100, sourceUnit: w2 })
  const beforeOwn = k2.energy
  plunder.kill(k2, shock1)
  const ownGain = k2.energy - beforeOwn
  plunder.applyDot(shock2, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: 100, sourceUnit: w2 })
  const beforeAlly = k2.energy
  plunder.kill(w2, shock2)
  const allyGain = k2.energy - beforeAlly

  // Basic ATK must honour the selected target (and its Da Capo)
  const basicTgt = prepareBattle({
    team: [{ kitId: 'kafka', eidolon: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C14 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50, effectRes: 0 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  basicTgt.initBattle()
  const bk = basicTgt.roster.find(u => u.kitId === 'kafka')!
  const bfoes = basicTgt.roster.filter(u => u.side === 'enemy')
  const bmark = basicTgt.logger.events.length
  basicTgt.kits.get('kafka')!.perform!(basicTgt, bk, { kind: 'basic', targetId: bfoes[1].id }, basicTgt.rt(bk))
  const basicHits = (basicTgt.logger.events.slice(bmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Midnight Tumult').map(e => e.target)
  const basicE1 = bfoes.map(e => basicTgt.hasBuff(e, 'kafka_e1'))

  // Skill detonation / Da Capo only on the designated enemy + adjacent targets
  const scope = prepareBattle({
    team: [{ kitId: 'kafka', eidolon: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C14 Line', count: 4, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50, effectRes: 0 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  scope.initBattle()
  const sk = scope.roster.find(u => u.kitId === 'kafka')!
  const sfoes = scope.roster.filter(u => u.side === 'enemy')
  for (const e of sfoes) scope.applyDot(e, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: sk })
  const smark = scope.logger.events.length
  scope.kits.get('kafka')!.perform!(scope, sk, { kind: 'skill', targetId: sfoes[1].id }, scope.rt(sk))
  const detTargets = new Set((scope.logger.events.slice(smark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'DoT Detonation').map(e => e.target))
  const e1On = sfoes.map(e => scope.hasBuff(e, 'kafka_e1'))
  const expected = new Set([sfoes[0].name, sfoes[1].name, sfoes[2].name])

  return [
    t.eq('Ultimate (A6 Thorns) restores 1 triggerable Follow-Up count', afterUlt, 1),
    t.eq('Talent regains 1 triggerable Follow-Up count at Kafka turn end', afterTurnEnd, 0),
    t.eq('Talent fires once per ally attack, not per hit', fuaHits, 6),
    t.eq('DoT Detonation keeps the source DoT element', detonationElems.join(','), 'Fire'),
    t.eq('A4 Plunder grants +5 on Kafka kill of a Shock from any source', ownGain, 15),
    t.eq('A4 Plunder grants +5 on ally kill of a Shock from any source', allyGain, 5),
    t.ok('Basic ATK hits the selected target', basicHits.length > 0 && basicHits.every(n => n === bfoes[1].name), basicHits.join(',')),
    t.ok('Basic ATK Da Capo only lands on the selected target', basicE1[0] === false && basicE1[1] === true, basicE1.join(',')),
    t.ok('Skill detonates only the designated enemy and adjacent targets',
      detTargets.size === 3 && [...detTargets].every(n => expected.has(n as string)), [...detTargets].join(',')),
    t.ok('Skill Da Capo only lands on the designated enemy and adjacent targets',
      !e1On[3] && e1On[0] && e1On[1] && e1On[2], e1On.join(',')),
  ]
}
