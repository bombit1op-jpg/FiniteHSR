/**
 * C01 seele — Skill passive + Resurgence per hsr-data/characters.json:
 *   #1110202: after an ALLY attacks a target at ≤50% HP, Seele auto-casts her Skill on it once per
 *   turn (free: no SP / no Energy), resetting at her turn start; self-attacks do not trigger it.
 *   #1110204 Resurgence: the Extra Turn is a NORMAL turn — the Skill still costs 1 SP.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { id?: string; label?: string } }

const autoHits = (sim: { logger: { events: unknown[] } }) =>
  (sim.logger.events as Ev[]).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Sheathed Blade (Auto)').length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'seele', stats: { hp: 12000, atk: 2000, def: 800, spd: 50 }, skillPriority: 1 },
      { kitId: 'pela', stats: { hp: 12000, atk: 1500, def: 800, spd: 120 }, skillPriority: 1 },
    ],
    enemy: { name: 'C01 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum', 'Ice'] as never, atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const pela = sim.roster.find(u => u.kitId === 'pela')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('seele')!
  const srt = sim.rt(seele)

  // --- ally attack on a ≤50% HP target: one free auto Skill, then no more this turn ---
  foe.hp = Math.floor(foe.maxHp * 0.4)
  const spBefore = sim.sp()
  const base0 = autoHits(sim)
  kit.onAfterAttack!(sim, pela, foe, 'basic', srt)
  const afterFirst = autoHits(sim)
  const spAfterAuto = sim.sp()
  kit.onAfterAttack!(sim, pela, foe, 'basic', srt) // same turn → gated
  const afterSecond = autoHits(sim)

  // --- Seele's own attack must not trigger the auto Skill ---
  sim.rt(seele).seeleAutoDone = false // reset the per-turn gate
  const beforeSelf = autoHits(sim)
  kit.onAfterAttack!(sim, seele, foe, 'basic', srt)
  const afterSelf = autoHits(sim)

  // --- Resurgence extra turn is a NORMAL turn: Skill spends 1 SP ---
  const spBeforeExtra = sim.sp()
  sim.rt(seele).inExtraTurn = true
  kit.perform(sim, seele, { kind: 'skill' }, srt)
  sim.rt(seele).inExtraTurn = false
  const spAfterExtra = sim.sp()

  const cases: Case[] = [
    t.eq('ally attack on a ≤50% HP target fires the auto Skill (4 hits)', afterFirst - base0, 4),
    t.eq('auto Skill is free: it spends no Skill Point', spAfterAuto, spBefore),
    t.eq('the auto Skill triggers at most once per turn', afterSecond, afterFirst),
    t.eq("Seele's own attack does not trigger the auto Skill", afterSelf, beforeSelf),
    t.eq('a Resurgence extra turn Skill costs 1 SP (normal turn, not free)', spBeforeExtra - spAfterExtra, 1),
  ]

  // --- Technique enters Amplification ---
  const tech = prepareBattle({
    team: [{ kitId: 'seele', stats: { hp: 12000, atk: 2000, def: 800, spd: 115 } }],
    enemy: { name: 'C01 Tech Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'] as never, atk: 50 },
    cycles: 1, seed: 7,
  })
  tech.initBattle()
  const ts = tech.roster.find(u => u.kitId === 'seele')!
  tech.kits.get('seele')!.technique!.apply(tech, ts, tech.rt(ts))
  cases.push(t.ok('Technique enters Amplification', ts.buffs.some(b => b.id === 'amplif')))

  // --- E1 checks the target HP on each hit, not only before the Skill ---
  const e1 = prepareBattle({
    team: [{ kitId: 'seele', stats: { hp: 12000, atk: 20000, def: 800, spd: 115 }, eidolon: 1 }],
    enemy: { name: 'C01 E1 Foe', count: 1, hp: 100_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'] as never, atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e1.initBattle()
  const es = e1.roster.find(u => u.kitId === 'seele')!
  const ee = e1.livingEnemiesOf(es)[0]!
  ee.hp = Math.floor(ee.maxHp * 0.85)
  const e1Mark = e1.logger.events.length
  e1.kits.get('seele')!.perform(e1, es, { kind: 'skill' }, e1.rt(es))
  const e1Applied = (e1.logger.events as Ev[]).slice(e1Mark).some(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'seele_e1')
  cases.push(t.ok('E1 re-checks <=80% HP per hit', e1Applied))
  const e1Event = (e1.logger.events as Array<{ type: string; payload?: { id?: string; mods?: Array<{ stat: string; value: number }> } }>)
    .slice(e1Mark).find(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'seele_e1')
  const e1Def = e1Event?.payload?.mods?.find(m => m.stat === 'defIgnore')?.value ?? 0
  cases.push(t.near('E1 DEF ignore sits on Seele (attacker side)', e1Def, 0.2, 1e-9))

  // --- E6: ally kill on a Butterfly Flurry target triggers Resurgence; Seele death clears it ---
  const e6 = prepareBattle({
    team: [
      { kitId: 'seele', stats: { hp: 12000, atk: 2000, def: 800, spd: 115 }, eidolon: 6 },
      { kitId: 'pela', stats: { hp: 12000, atk: 1500, def: 800, spd: 120 } },
    ],
    enemy: { name: 'C01 E6 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum', 'Ice'] as never, atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e6.initBattle()
  const es6 = e6.roster.find(u => u.kitId === 'seele')!
  const ep = e6.roster.find(u => u.kitId === 'pela')!
  const ee6 = e6.livingEnemiesOf(es6)[0]!
  e6.addBuff(ee6, { id: 'seele_e6', name: 'Butterfly Flurry', mods: [], turns: 3, sourceId: es6.id, payload: 1000 })
  e6.kits.get('seele')!.onAllyKill!(e6, ep, ee6, e6.rt(es6))
  cases.push(t.ok('E6 ally kill triggers Resurgence Amplification', es6.buffs.some(b => b.id === 'amplif')))
  e6.kits.get('seele')!.onUnitDeath!(e6, es6, e6.rt(es6))
  cases.push(t.ok('E6 Butterfly Flurry is removed when Seele dies', !ee6.buffs.some(b => b.id === 'seele_e6')))

  // --- Basic / Ult follow the selected target, not the lowest-HP fallback ---
  const tgt = prepareBattle({
    team: [{ kitId: 'seele', energyStartFrac: 1, stats: { hp: 12000, atk: 2000, def: 800, spd: 115 } }],
    enemy: { name: 'C01 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'] as never, atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tseele = tgt.roster.find(u => u.kitId === 'seele')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('seele')!.perform(tgt, tseele, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tseele))
  const thwack = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Thwack').map(e => e.target)
  const tmark2 = tgt.logger.events.length
  tseele.energy = tseele.maxEnergy
  tgt.kits.get('seele')!.perform(tgt, tseele, { kind: 'ult', targetId: tfoes[1].id }, tgt.rt(tseele))
  const ultHit = (tgt.logger.events.slice(tmark2) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Butterfly Flurry').map(e => e.target)
  cases.push(t.ok('Basic ATK hits the selected target', thwack.length > 0 && thwack.every(n => n === tfoes[1].name), thwack.join(',')))
  cases.push(t.ok('Ultimate hits the selected target', ultHit.length > 0 && ultHit.every(n => n === tfoes[1].name), ultHit.join(',')))

  return cases
}
