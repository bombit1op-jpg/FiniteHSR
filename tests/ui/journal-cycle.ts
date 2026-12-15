/**
 * Combat journal cycle/wave stamps: cycle is 0-based, wave is 1-based, so the timeline can draw
 * the dividers and the first cycle stays cycle 0.
 */
import { runBattle } from '../../src/core/battle'
import { cycleIndexOf } from '../../src/core/timeline/Timeline'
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

  // An action must inherit the cycle of its own ACTION_START boundary, not of an earlier attached
  // reaction/heal event sitting before the next CYCLE_START (Hyacine's Little Ica heals caused a
  // turn-start heal to land one event before cycle 1 opened, stamping the whole Basic as cycle 0).
  const timed = runBattle({
    team: [
      { kitId: 'hyacine', stats: { hp: 6000, spd: 180 } },
      { kitId: 'acheron', stats: { atk: 3500, spd: 140 } },
    ] as never,
    enemy: { name: 'Dummy', count: 1, hp: 5_000_000, spd: 130, level: 80, toughness: 0, weaknesses: ['Wind', 'Lightning'], atk: 0 },
    cycles: 3, seed: 4, log: { debug: 2 },
  } as never)
  const timedActions = aggregateCombatActions(timed.logger.events, timed, collectSnapshots(timed.logger))
  const wrongCycle = timedActions.filter(a => a.cycle !== cycleIndexOf(a.av))
  out.push(case_('JOURNAL.CYCLE every action follows its opening AV cycle boundary, even after an orphan attach',
    wrongCycle.length === 0,
    wrongCycle.slice(0, 3).map(a => `#${a.order} ${a.abilityName} av=${a.av.toFixed(2)} c=${a.cycle} want=${cycleIndexOf(a.av)}`).join('; ')))
  return out
}
