/**
 * C38 sunday — Ultimate "Ode to Caress and Cicatrix". "The Beatified" only takes effect on the most
 * recent Ultimate target, and it is dispelled from all allies when Sunday is knocked down. This pins
 * both: a recast keeps Beatified on one target only, and Sunday's death clears it entirely.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'sunday', stats: { hp: 6000, atk: 1200, def: 800, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 2000, def: 800, spd: 90 } },
      { kitId: 'pela', stats: { hp: 5000, atk: 1500, def: 800, spd: 95 } },
    ],
    enemy: { name: 'C38 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const sun = sim.roster.find(u => u.kitId === 'sunday')!
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!
  const pela = sim.roster.find(u => u.kitId === 'pela')!
  sim.addBuff(bronya, { id: 'beatified', name: 'The Beatified', mods: [], turns: 3 })
  sim.addBuff(pela, { id: 'beatified', name: 'The Beatified', mods: [], turns: 3 })

  sun.energy = sun.maxEnergy
  sim.kits.get('sunday')!.perform(sim, sun, { kind: 'ult' }, sim.rt(sun))
  const beatified = () => [bronya, pela].filter(a => a.buffs.some(b => b.id === 'beatified')).length
  const afterUlt = beatified()

  sim.kits.get('sunday')!.onUnitDeath!(sim, sun, sim.rt(sun))
  const afterDeath = beatified()

  return [
    t.eq('Beatified only on the most recent Ultimate target', afterUlt, 1),
    t.eq('Sunday death dispels Beatified from all allies', afterDeath, 0),
  ]
}
