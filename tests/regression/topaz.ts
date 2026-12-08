/**
 * C29 topaz — Proof of Debt / Numby advance. The Talent advances Numby 50% when a PoD enemy
 * receives an ally Follow-Up ATK; the Ultimate (Windfall) additionally lets an ally's Basic/Skill/
 * Ultimate advance Numby. This pins that a plain non-FUA ally Basic does NOT advance Numby, while
 * Topaz's own Basic (an Overdraft Follow-Up) does.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'topaz', stats: { hp: 6000, atk: 2000, def: 800, spd: 110 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C29 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const topaz = sim.roster.find(u => u.kitId === 'topaz')!
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!
  const numby = sim.roster.find(u => u.name === 'Numby')!

  // Topaz Skill applies Proof of Debt (its own damage counts as a Follow-Up too).
  sim.kits.get('topaz')!.perform(sim, topaz, { kind: 'skill' }, sim.rt(topaz))
  const avAfterSkill = numby.av

  // A non-FUA ally Basic on the PoD enemy must NOT advance Numby.
  sim.kits.get('bronya')!.perform(sim, bronya, { kind: 'basic' }, sim.rt(bronya))
  const avAfterAllyBasic = numby.av

  // Topaz's own Basic counts as a Follow-Up (Overdraft) → advances Numby.
  sim.kits.get('topaz')!.perform(sim, topaz, { kind: 'basic' }, sim.rt(topaz))
  const avAfterTopazBasic = numby.av

  const wind = prepareBattle({
    team: [{ kitId: 'topaz', stats: { hp: 6000, atk: 2000, def: 800, spd: 110 }, eidolon: 2 }],
    enemy: { name: 'C29 Wind Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  wind.initBattle()
  const wt = wind.roster.find(u => u.kitId === 'topaz')!
  const wn = wind.roster.find(u => u.name === 'Numby')!
  const we = wind.livingEnemiesOf(wt)[0]!
  wind.addBuff(we, { id: 'topaz_pod', name: 'Proof of Debt', mods: [{ stat: 'vulnType:fua', value: 0.5 }], turns: 0 })
  wind.rt(wn).numby = { cd: 0.25, attacks: 2 }
  wt.energy = 0
  const wmark = wind.logger.events.length
  wind.kits.get('topaz')!.onSummonTurn!(wind, wn, wt, wind.rt(wt))
  const numbyHits = (wind.logger.events as Array<{ type: string; payload?: { label?: string } }>)
    .slice(wmark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Numby').length
  const persist = prepareBattle({
    team: [{ kitId: 'topaz', stats: { hp: 6000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C29 Persist Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  persist.initBattle()
  const pt = persist.roster.find(u => u.kitId === 'topaz')!
  const pf = persist.livingEnemiesOf(pt)[0]
  persist.kits.get('topaz')!.perform(persist, pt, { kind: 'skill' }, persist.rt(pt))
  persist.endTick(pf)
  const podPersists = persist.hasBuff(pf, 'topaz_pod')

  return [
    t.eq('Proof of Debt is on the enemy', sim.livingEnemiesOf(topaz).some(e => sim.hasBuff(e, 'topaz_pod')), true),
    t.ok('Proof of Debt persists through the target turn end', podPersists),
    t.eq('Non-FUA ally Basic does not advance Numby', avAfterAllyBasic, avAfterSkill),
    t.ok('Topaz (FUA) Basic advances Numby', avAfterTopazBasic < avAfterAllyBasic, `${avAfterAllyBasic} -> ${avAfterTopazBasic}`),
    t.eq('Numby Windfall attack uses the 8-hit split', numbyHits, 8),
    t.ok('E2 restores +5 Energy on a Numby hit', wt.energy >= 15, `energy=${wt.energy}`),
  ]
}
