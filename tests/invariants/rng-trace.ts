/**
 * §12/§44 RNG: every draw must be counted and recorded, otherwise a recorded trace cannot
 * replay the battle. `applyDebuff` used to call the raw LCG (`rngf`) directly, so a debuff
 * application consumed a draw that never reached `rollCount` or `logger.rolls`.
 */
import { prepareBattle, runBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

export default function (): Case[] {
  // debug >= 7 turns on traceRng, so `logger.rolls` records every counted draw
  const sim = prepareBattle({
    team: [{ kitId: 'seele' }], enemy: mob(), cycles: 1, seed: 7, log: { debug: 7 },
  })
  const src = sim.roster.find(u => u.kitId === 'seele')!
  const foe = sim.roster.find(u => u.side === 'enemy')!

  const before = sim.rollCount
  sim.applyDebuff(src, foe, 0.5, () => true, 'probe_debuff')
  const after = sim.rollCount

  const battle = runBattle({
    team: [{ kitId: 'silverwolf' }], enemy: mob(), cycles: 1, seed: 7, log: { debug: 7 },
  })

  return [
    t.ok('applyDebuff consumes exactly one counted rng draw', after === before + 1,
      `before=${before} after=${after}`),
    t.ok('applyDebuff draw is recorded in the rng trace', sim.logger.rolls.length === after,
      `rolls=${sim.logger.rolls.length} rollCount=${after}`),
    t.ok('battle consumes at least one rng draw', battle.rollCount > 0, `rollCount=${battle.rollCount}`),
    t.ok('battle rng trace records every counted draw', battle.logger.rolls.length === battle.rollCount,
      `rolls=${battle.logger.rolls.length} rollCount=${battle.rollCount}`),
  ]
}
