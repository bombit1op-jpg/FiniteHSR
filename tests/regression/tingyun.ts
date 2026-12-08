/**
 * C31 tingyun — Benediction + Violet Sparknado. The Skill grants Benediction (ATK buff) to one ally;
 * when Tingyun herself attacks, the Talent makes the Benediction ally deal one Lightning Additional
 * hit — "1 time" per attack, so a 2-hit Tingyun Basic must still produce exactly one Violet Sparknado.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'tingyun', stats: { hp: 5000, atk: 1200, def: 800, spd: 112 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1500, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C31 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ting = sim.roster.find(u => u.kitId === 'tingyun')!
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!

  sim.kits.get('tingyun')!.perform(sim, ting, { kind: 'skill' }, sim.rt(ting))
  const ben = bronya.buffs.find(b => b.id === 'benediction')

  sim.kits.get('tingyun')!.perform(sim, ting, { kind: 'basic' }, sim.rt(ting))
  const sparknado = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Violet Sparknado').length

  const e1 = prepareBattle({
    team: [
      { kitId: 'tingyun', eidolon: 1, stats: { hp: 5000, atk: 1200, def: 800, spd: 112 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1500, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C31 E1 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e1.initBattle()
  const et = e1.roster.find(u => u.kitId === 'tingyun')!
  const eb = e1.roster.find(u => u.kitId === 'bronya')!
  e1.kits.get('tingyun')!.perform(e1, et, { kind: 'skill' }, e1.rt(et))
  e1.kits.get('tingyun')!.onAllyUlt!(e1, eb, e1.rt(et))
  const e1Buff = eb.buffs.find(b => b.id === 'tingyun_e1')

  const tgt = prepareBattle({
    team: [{ kitId: 'tingyun', stats: { hp: 5000, atk: 1200, def: 800, spd: 112 } }],
    enemy: { name: 'C31 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tt = tgt.roster.find(u => u.kitId === 'tingyun')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('tingyun')!.perform(tgt, tt, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tt))
  const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Dislodged').map(e => e.target)

  return [
    t.ok('Skill grants Benediction to the ally', !!ben && ben.mods.some(m => m.stat === 'atkFlat' && m.value > 0)),
    t.eq('Talent Violet Sparknado fires once per (2-hit) attack', sparknado, 1),
    t.ok('E1 triggers when the Benediction ally uses Ultimate', !!e1Buff),
    t.ok('Basic ATK hits the selected target',
      basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')),
  ]
}
