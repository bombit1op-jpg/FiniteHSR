/**
 * C19 sampo — A4 Spice Up is a per-enemy-turn mitigation: only the Wind-Sheared enemy's
 * turn gets the 15% reduction, and the buff is cleared at that enemy's turn end.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'sampo', stats: { hp: 5000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C19 Foe', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const s = sim.roster.find(u => u.kitId === 'sampo')!
  const [e1, e2] = sim.livingEnemiesOf(s)
  const kit = sim.kits.get('sampo')!

  sim.applyDot(e1, { kind: 'WindShear', elem: 'Wind', baseDmg: 100, turns: 3 } as never)
  kit.onEnemyTurnStart!(sim, s, e1, sim.rt(s))
  const during = sim.hasBuff(s, 'sampo_a4')
  kit.onEnemyTurnEnd!(sim, s, e1, sim.rt(s))
  const after = sim.hasBuff(s, 'sampo_a4')
  kit.onEnemyTurnStart!(sim, s, e2, sim.rt(s))
  const nonShear = sim.hasBuff(s, 'sampo_a4')
  sim.rt(s).eidolon = 2
  kit.onKill!(sim, s, e1, sim.rt(s))
  const spread = e2.dots.some(d => d.kind === 'WindShear')
  return [
    t.ok('A4 Spice Up applies on a Wind-Sheared enemy turn', during),
    t.ok('A4 Spice Up clears at that enemy turn end', !after),
    t.ok('A4 Spice Up does not apply for a non-Sheared enemy', !nonShear),
    t.ok('E2 spreads Wind Shear on a Wind-Sheared kill', spread),
  ]
}
