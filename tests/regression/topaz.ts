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

  return [
    t.eq('Proof of Debt is on the enemy', sim.livingEnemiesOf(topaz).some(e => sim.hasBuff(e, 'topaz_pod')), true),
    t.eq('Non-FUA ally Basic does not advance Numby', avAfterAllyBasic, avAfterSkill),
    t.ok('Topaz (FUA) Basic advances Numby', avAfterTopazBasic < avAfterAllyBasic, `${avAfterAllyBasic} -> ${avAfterTopazBasic}`),
  ]
}
