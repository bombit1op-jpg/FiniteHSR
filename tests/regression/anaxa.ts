/**
 * C67 Anaxa — Talent's additional Skill retargets a random living enemy when the
 * stored Disclosure target died before the extra instance.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'anaxa', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C67 A', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const u = sim.roster.find(x => x.kitId === 'anaxa')!
  const foes = sim.roster.filter(x => x.side === 'enemy')
  const dead = foes[0]
  dead.dead = true
  dead.hp = 0
  sim.rt(u).axaExtraTurn = true
  sim.rt(u).axaExtraTarget = dead.id
  const mark = sim.logger.events.length
  sim.kits.get('anaxa')!.perform(sim, u, { kind: 'basic' }, sim.rt(u))
  const hits = (sim.logger.events.slice(mark) as any[])
    .filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload?.label ?? '').startsWith('Fractal'))
  return [
    t.ok('Extra Skill retargets a living enemy when the stored target is dead',
      hits.length > 0 && hits.every(e => e.targetId !== dead.id), `hits=${hits.length}`),
  ]
}
