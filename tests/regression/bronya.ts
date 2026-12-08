/**
 * C04 bronya — Skill "Combat Redeployment" (110102): dispels a debuff from a single ally, grants them
 * an immediate action + a DMG buff; with no other ally Bronya targets herself (no extra action).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; target?: string; payload?: { id?: string; label?: string } }

export default (): Case[] => {
  // --- dispel + buff on the chosen ally ---
  const sim = prepareBattle({
    team: [
      { kitId: 'bronya', stats: { hp: 12000, atk: 1200, def: 800, spd: 110 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C04 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('bronya')!
  sim.addBuff(seele, { id: 'probe_debuff', name: 'Probe Debuff', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  const mark = sim.logger.events.length
  kit.perform(sim, bronya, { kind: 'skill' }, sim.rt(bronya))
  const dispelled = (sim.logger.events as Ev[]).slice(mark).some(e => e.type === 'DISPELLED' && e.target === seele.name)

  const cases: Case[] = [
    t.ok('Skill dispels a debuff from the ally', !seele.buffs.some(b => b.id === 'probe_debuff') && dispelled),
    t.ok('Skill grants the ally the Combat Redeployment DMG buff', seele.buffs.some(b => b.id === 'bronya_dmg')),
  ]

  // --- solo self-cast: Buff lands on Bronya, no "act again" needed, no crash ---
  const solo = prepareBattle({
    team: [{ kitId: 'bronya', stats: { hp: 12000, atk: 1500, def: 800, spd: 110 } }],
    enemy: { name: 'C04 Solo Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  solo.initBattle()
  const b2 = solo.roster.find(u => u.kitId === 'bronya')!
  solo.addBuff(b2, { id: 'probe_self_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  solo.kits.get('bronya')!.perform(solo, b2, { kind: 'skill' }, solo.rt(b2))
  cases.push(t.ok('solo Bronya self-casts: dispels own debuff and gains the DMG buff',
    !b2.buffs.some(b => b.id === 'probe_self_debuff') && b2.buffs.some(b => b.id === 'bronya_dmg')))

  // --- E4 Take by Surprise: ally Basic on a Wind-weak enemy, once per Bronya turn, no Energy ---
  const e4 = prepareBattle({
    team: [
      { kitId: 'bronya', stats: { hp: 12000, atk: 1200, def: 800, spd: 110 }, eidolon: 4 },
      { kitId: 'sushang', stats: { hp: 12000, atk: 2000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C04 Wind Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e4.initBattle()
  const eb = e4.roster.find(u => u.kitId === 'bronya')!
  const es = e4.roster.find(u => u.kitId === 'sushang')!
  const ee = e4.livingEnemiesOf(eb)[0]!
  eb.energy = 0
  const e4Mark = e4.logger.events.length
  e4.kits.get('bronya')!.onAfterAttack!(e4, es, ee, 'basic', e4.rt(eb))
  e4.kits.get('bronya')!.onAfterAttack!(e4, es, ee, 'basic', e4.rt(eb))
  const e4Hits = (e4.logger.events as Ev[]).slice(e4Mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Take by Surprise (FUA)').length
  e4.kits.get('bronya')!.onTurnStart!(e4, eb, e4.rt(eb))
  e4.kits.get('bronya')!.onAfterAttack!(e4, es, ee, 'basic', e4.rt(eb))
  const e4HitsAfterTurn = (e4.logger.events as Ev[]).slice(e4Mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Take by Surprise (FUA)').length
  cases.push(t.eq('E4 FUA fires once per Bronya turn', e4Hits, 1))
  cases.push(t.eq('E4 FUA re-arms on Bronya turn start', e4HitsAfterTurn, 2))
  cases.push(t.eq('E4 FUA does not grant Energy', eb.energy, 0))

  // --- A6 Military Might is removed when Bronya leaves the field ---
  const a6 = prepareBattle({
    team: [
      { kitId: 'bronya', stats: { hp: 12000, atk: 1200, def: 800, spd: 110 } },
      { kitId: 'sushang', stats: { hp: 12000, atk: 2000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C04 A6 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7,
  })
  a6.initBattle()
  const ab = a6.roster.find(u => u.kitId === 'bronya')!
  const as = a6.roster.find(u => u.kitId === 'sushang')!
  a6.kits.get('bronya')!.onUnitDeath!(a6, ab, a6.rt(ab))
  cases.push(t.ok('A6 Military Might drops when Bronya dies', !as.buffs.some(b => b.id === 'bronya_a6')))

  // --- Basic ATK must honour the selected target (not the lowest-HP fallback) ---
  const tgt = prepareBattle({
    team: [{ kitId: 'bronya', stats: { hp: 12000, atk: 1200, def: 800, spd: 110 } }],
    enemy: { name: 'C04 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tb = tgt.roster.find(u => u.kitId === 'bronya')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('bronya')!.perform(tgt, tb, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tb))
  const basicTargets = (tgt.logger.events.slice(tmark) as Ev[])
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Windrider Bullet').map(e => e.target)
  cases.push(t.ok('Basic ATK hits the selected target, not the lowest-HP enemy',
    basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')))

  return cases
}
