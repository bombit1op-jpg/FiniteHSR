/**
 * C48 Argenti — 13020x A2 Generosity: every enemy entering combat regenerates
 * 2 Energy (battle-start wave included).
 */
import { prepareBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 110, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'argenti', energyStartFrac: 0, stats }],
    enemy: mob({ hp: 1e9, count: 3, toughness: 300, weaknesses: ['Physical'] }),
    cycles: 1, seed: 7, log: { debug: 4 },
  })
  sim.initBattle()
  const u = sim.roster.find(x => x.kitId === 'argenti')!
  return [
    t.eq('A2 Generosity grants 2 Energy per enemy entering combat', Math.round(u.energy), 6),
  ]
}
