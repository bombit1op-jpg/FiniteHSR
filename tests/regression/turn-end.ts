/**
 * P2.18 turn-end ordering: on a unit's own turn the DoT ticks at the START (before it acts) and
 * both the DoT and the unit's timed buffs decrement by one at the END. Source-clock (tickOnSource)
 * buffs and Infinity/scopes are pinned in buff-lifetime (P2.05).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'seele', stats: { hp: 12000, atk: 2000, def: 800, spd: 120 } }],
    enemy: { name: 'P218 Foe', count: 1, hp: 400_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!

  // a 100-base Burn + a 2-turn buff on the foe
  foe.dots.push({ kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: seele } as never)
  sim.addBuff(foe, { id: 'p218_buff', name: 'P218 buff', mods: [], turns: 2 })
  sim.state.setUnitTurnCount(foe.id, 1)

  const hpBefore = foe.hp
  const dotBefore = foe.dots.find(d => d.kind === 'Burn')!.turns
  const buffBefore = foe.buffs.find(b => b.id === 'p218_buff')!.turns ?? 0

  sim.turns.takeTurn(foe)

  const burn = foe.dots.find(d => d.kind === 'Burn')
  const buff = foe.buffs.find(b => b.id === 'p218_buff')

  return [
    t.ok('DoT ticks at turn start (foe loses HP before it acts)', foe.hp < hpBefore, `hp ${hpBefore} -> ${foe.hp}`),
    t.ok('DoT duration decrements at turn end', !!burn && burn.turns === dotBefore - 1, `turns ${dotBefore} -> ${burn?.turns}`),
    t.ok('owner buff duration decrements at its own turn end', !!buff && buff.turns === buffBefore - 1, `turns ${buffBefore} -> ${buff?.turns}`),
    t.ok('DoT_TICK emitted for the foe this turn', sim.logger.events.some(e => e.type === 'DOT_TICK' && e.target === 'P218 Foe')),
  ]
}
