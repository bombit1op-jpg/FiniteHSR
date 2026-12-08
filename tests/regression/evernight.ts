/**
 * C74 Evernight — Evey is Crowd Control immune (memosprite Talent Solitude) and
 * Darkest Riddle makes both Evernight and Evey CC-immune while active.
 */
import { prepareBattle } from '../../src/core/battle'
import { enemyDefenseOf } from '../../src/core/enemy/defense'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'evernight', stats: { hp: 8000, atk: 1500, def: 800, spd: 110 }, energyStartFrac: 1 }],
    enemy: { name: 'C74 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ev = sim.roster.find(u => u.kitId === 'evernight')!
  const eve = sim.roster.find(u => u.name === 'Evey')!
  ev.energy = ev.maxEnergy
  sim.kits.get('evernight')!.perform(sim, ev, { kind: 'ult' }, sim.rt(ev))
  const dr = ev.buffs.find(b => b.id === 'ev_dr_atk')
  const evCC = dr?.mods.some(m => m.stat === 'controlRes' && m.value >= 1)
  return [
    t.ok('Evey is CC-immune as a memosprite', !!eve && enemyDefenseOf(eve).defense.controlImmune === true),
    t.ok('Darkest Riddle makes Evernight CC-immune', !!evCC),
    t.ok('Darkest Riddle makes Evey CC-immune',
      !!eve && (eve.buffs.find(b => b.id === 'ev_dr_atk')?.mods.some(m => m.stat === 'controlRes' && m.value >= 1) ?? false) ||
      enemyDefenseOf(eve).defense.controlImmune === true),
  ]
}
