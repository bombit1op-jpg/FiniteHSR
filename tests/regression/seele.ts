/**
 * C01 seele — Skill passive + Resurgence per hsr-data/characters.json:
 *   #1110202: after an ALLY attacks a target at ≤50% HP, Seele auto-casts her Skill on it once per
 *   turn (free: no SP / no Energy), resetting at her turn start; self-attacks do not trigger it.
 *   #1110204 Resurgence: the Extra Turn is a NORMAL turn — the Skill still costs 1 SP.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }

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

  return [
    t.eq('ally attack on a ≤50% HP target fires the auto Skill (4 hits)', afterFirst - base0, 4),
    t.eq('auto Skill is free: it spends no Skill Point', spAfterAuto, spBefore),
    t.eq('the auto Skill triggers at most once per turn', afterSecond, afterFirst),
    t.eq("Seele's own attack does not trigger the auto Skill", afterSelf, beforeSelf),
    t.eq('a Resurgence extra turn Skill costs 1 SP (normal turn, not free)', spBeforeExtra - spAfterExtra, 1),
  ]
}
