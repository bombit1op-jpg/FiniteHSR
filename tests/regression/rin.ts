/**
 * C84 Rin Tohsaka — 150804/150809: battle-start Gem Energy, the enhanced Skill
 * gate, and the 3-Gem random-instance cycle.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'rin', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Quantum'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const u = sim.roster.find(x => x.kitId === 'rin')!
  const kit = sim.kits.get('rin')!
  const ctx = sim.rt(u)
  const cases: Case[] = [
    t.eq('Talent grants 20 Gem Energy at battle start', ctx.gem, 20),
  ]

  // Enhanced gate: 15 Gem (or 7 SP) → Second Magic Experiment, 3 Gem per instance.
  ctx.gem = 15
  sim.drainSp(Math.max(0, sim.sp() - 2))
  const at = sim.logger.events.length
  sim.newAttack()
  kit.perform!(sim, u, { kind: 'skill' }, ctx)
  const evs: BattleEvent[] = sim.logger.events.slice(at)
  const instances = evs.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Second Magic instance')
  const aoe = evs.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Second Magic (AoE)')
  cases.push(t.eq('Second Magic consumes 15 Gem into 5 random instances', instances.length, 5))
  cases.push(t.eq('Second Magic AoE lands 4 hits', aoe.length, 4))
  cases.push(t.eq('Enhanced Skill leaves the SP pool at the 2-point floor', sim.sp(), 2))

  return cases
}
