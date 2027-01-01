/**
 * Character "state" transitions are first-class log events.
 * Raw names each of these as a `state` (Vendetta, Supreme Stance, Sealform, ...), so the
 * combat timeline must show an entry/exit card instead of burying the change in buffs.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

function statesOf(sim: ReturnType<typeof prepareBattle>, unitId: string): string[] {
  return sim.logger.events
    .filter(e => e.type === 'STAT_CHANGED' && e.sourceId === unitId && typeof e.payload.state === 'string')
    .map(e => `${e.payload.state}:${e.payload.active === false ? 'off' : 'on'}`)
}

export default (): Case[] => {
  const cases: Case[] = []

  // Mydei E6 enters Vendetta at battle start.
  const mydei = prepareBattle({
    team: [{ kitId: 'mydei', stats: { hp: 9000, atk: 1200, def: 800, spd: 100 }, eidolon: 6 }],
    enemy: { name: 'C-states Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  mydei.initBattle()
  const mydeiUnit = mydei.roster.find(u => u.kitId === 'mydei')!
  cases.push(t.ok('Mydei Vendetta entry is a state event', statesOf(mydei, mydeiUnit.id).includes('Vendetta:on'), statesOf(mydei, mydeiUnit.id).join(',')))

  // Aglaea Ultimate enters Supreme Stance.
  const aglaea = prepareBattle({
    team: [{ kitId: 'aglaea', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C-states Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  aglaea.initBattle()
  const ag = aglaea.roster.find(u => u.kitId === 'aglaea')!
  ag.energy = ag.maxEnergy
  aglaea.kits.get('aglaea')!.perform(aglaea, ag, { kind: 'ult' }, aglaea.rt(ag))
  cases.push(t.ok('Aglaea Supreme Stance entry is a state event', statesOf(aglaea, ag.id).includes('Supreme Stance:on'), statesOf(aglaea, ag.id).join(',')))

  // Rappa Ultimate enters Sealform, and leaving it emits the exit transition.
  const rappa = prepareBattle({
    team: [{ kitId: 'rappa', stats: { hp: 8000, atk: 1500, def: 800, spd: 110 } }],
    enemy: { name: 'C-states Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  rappa.initBattle()
  const rap = rappa.roster.find(u => u.kitId === 'rappa')!
  rap.energy = rap.maxEnergy
  const rappaKit = rappa.kits.get('rappa')!
  rappaKit.perform(rappa, rap, { kind: 'ult' }, rappa.rt(rap))
  rappa.rt(rap).ink = 1
  rappaKit.perform(rappa, rap, { kind: 'basic', targetId: rappa.livingEnemiesOf(rap)[0].id }, rappa.rt(rap))
  const rapStates = statesOf(rappa, rap.id)
  cases.push(t.ok('Rappa Sealform entry and exit are state events',
    rapStates.includes('Sealform:on') && rapStates.includes('Sealform:off'), rapStates.join(',')))

  // "Immediately take action" is Action Advance 100% and ignores an Action Delay.
  const delayed = prepareBattle({
    team: [{ kitId: 'seele', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }],
    enemy: { name: 'C-states Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  delayed.initBattle()
  const su = delayed.roster.find(u => u.kitId === 'seele')!
  su.av = delayed.baseAv(su)
  delayed.delay(su, 0.5)
  const delayedAv = su.av
  delayed.immediateAction(su)
  cases.push(t.ok('Immediate action zeroes a delayed AV', delayedAv > 0 && su.av === 0, `before=${delayedAv.toFixed(1)} after=${su.av}`))

  // Before ACTION_START the current turn is already the AV-0 action: the advance must not queue
  // a second consecutive turn (Mydei entering Vendetta during his turn-start heal).
  su.av = 0
  delayed.setCurrentActor(su)
  delayed.immediateAction(su)
  cases.push(t.ok('Immediate action before ACTION_START does not queue a second turn',
    delayed.rt(su).pendingAdvancePct === undefined, `pending=${String(delayed.rt(su).pendingAdvancePct)}`))

  return cases
}
