/**
 * C20 hook — E6 applies to Burned targets on every damage path: enhanced-skill adjacent hits
 * and Burn DoT ticks included.
 */
import { prepareBattle } from '../../src/core/battle'
import { computeDotDamage } from '../../src/core/combat/DamageCalculator'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { id?: string } }

const make = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'hook', stats: { hp: 5000, atk: 2000, def: 800, spd: 110 }, eidolon }],
    enemy: { name: 'C20 Foe', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'hook')!
  return { sim, h, kit: sim.kits.get('hook')! }
}

const burn = (sim: ReturnType<typeof prepareBattle>, u: ReturnType<typeof prepareBattle>['roster'][number], e: ReturnType<typeof prepareBattle>['roster'][number]) => {
  sim.applyDot(e, { kind: 'Burn', elem: 'Fire', baseDmg: 1000, turns: 3, sourceUnit: u } as never)
}

export default (): Case[] => {
  const e6 = make(6)
  const [, adj] = e6.sim.livingEnemiesOf(e6.h)
  burn(e6.sim, e6.h, adj)
  e6.h.energy = e6.h.maxEnergy
  e6.kit.perform(e6.sim, e6.h, { kind: 'ult' }, e6.sim.rt(e6.h))
  const mark = e6.sim.logger.events.length
  e6.kit.perform(e6.sim, e6.h, { kind: 'skill' }, e6.sim.rt(e6.h))
  const adjE6 = (e6.sim.logger.events as Ev[]).slice(mark).some(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'hook_e6')

  const tick = (eidolon: number): number => {
    const s = make(eidolon)
    const e = s.sim.livingEnemiesOf(s.h)[0]
    burn(s.sim, s.h, e)
    return computeDotDamage(s.h, e, e.dots.find(d => d.kind === 'Burn')!)
  }

  return [
    t.ok('E6 applies to Enhanced Skill adjacent Burned targets', adjE6),
    t.ok('E6 boosts Burn DoT ticks', tick(6) > tick(0)),
  ]
}
