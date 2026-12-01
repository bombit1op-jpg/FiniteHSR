/**
 * C35 aglaea — Ultimate "Dance, Destined Weaveress" summons Garmentmaker, enters Supreme Stance, and
 * (canon) Garmentmaker is immune to Crowd Control debuffs. This pins the summon + Supreme state and the
 * control-immune flag placed on the memosprite.
 */
import { prepareBattle } from '../../src/core/battle'
import { enemyDefenseOf } from '../../src/core/enemy/defense'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'aglaea', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C35 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ag = sim.roster.find(u => u.kitId === 'aglaea')!
  ag.energy = ag.maxEnergy
  sim.kits.get('aglaea')!.perform(sim, ag, { kind: 'ult' }, sim.rt(ag))

  const gm = sim.roster.find(u => u.name === 'Garmentmaker')

  return [
    t.ok('Ultimate summons Garmentmaker', !!gm),
    t.eq('Ultimate enters Supreme Stance', sim.rt(ag).supreme, true),
    t.eq('Garmentmaker is Crowd Control immune', !!gm && enemyDefenseOf(gm).defense.controlImmune === true, true),
  ]
}
