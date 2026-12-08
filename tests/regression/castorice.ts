/**
 * C69 Castorice — E1 applies only to Boneclaw, Claw, Breath and Wings.
 * "Silence, Wraithfly's Caress" (normal Skill) must not gain the low-HP multiplier.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const setup = (enemyHp: number) => {
  const sim = prepareBattle({
    team: [{ kitId: 'castorice', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 }, eidolon: 1 }],
    enemy: { name: 'C69 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const cast = sim.roster.find(u => u.kitId === 'castorice')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  foe.hp = enemyHp
  const mark = sim.logger.events.length
  sim.kits.get('castorice')!.perform(sim, cast, { kind: 'skill', targetId: foe.id }, sim.rt(cast))
  const hit = (sim.logger.events.slice(mark) as any[])
    .find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Wraithfly Caress (main)')
  return hit?.payload?.amount ?? 0
}

export default (): Case[] => {
  const full = setup(5_000_000)
  const low = setup(1_000_000)
  return [
    t.eq('E1 does not boost normal Skill Wraithfly Caress at low enemy HP', low, full),
  ]
}
