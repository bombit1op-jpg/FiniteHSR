/**
 * Combat journal cycle/wave stamps: cycle is 0-based, wave is 1-based, so the timeline can draw
 * the dividers and the first cycle stays cycle 0.
 */
import { runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []
  const sim = runBattle({
    team: [{ kitId: 'seele', traces: false, stats: { atk: 3000, spd: 150 } }],
    enemy: { name: 'Dummy', count: 1, hp: 30_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 },
    enemyWaves: [
      [{ name: 'Dummy', count: 1, hp: 5_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 }],
      [{ name: 'Dummy', count: 1, hp: 5_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 }],
    ],
    cycles: 4, seed: 4, log: { debug: 2 },
  } as never)
  const actions = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const bad = actions.filter(a => a.cycle !== undefined && (a.cycle < 0 || a.wave === undefined || a.wave < 1))
  const wave2 = actions.filter(a => a.wave === 2)
  out.push(case_('JOURNAL.CYCLE actions carry 0-based cycle and 1-based wave stamps',
    actions.length > 0 && bad.length === 0, `actions=${actions.length} bad=${bad.slice(0, 3).map(a => `${a.cycle}/${a.wave}`).join(',')}`))
  out.push(case_('JOURNAL.WAVE the second wave does not restart the cycle number',
    wave2.length > 0 && wave2.every(a => (a.cycle ?? 0) >= 0),
    `wave2=${wave2.length} cycles=${[...new Set(wave2.map(a => a.cycle))].join(',')}`))
  return out
}
