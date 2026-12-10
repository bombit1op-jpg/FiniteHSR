/**
 * MoC 1.0 elite charge / state abilities with raw values:
 *  - Decaying Shadow: Binding grants 9 Gauge Recollection, Liberation bounces once per stack,
 *    each attack removes 1 stack.
 *  - Blaze Out of Space: Spontaneous Combustion enables Rain of Purifying Flames (5 hits).
 *  - Ice Out of Space: Freezing Point enables Everwinter Rain (AoE + Freeze roll).
 *  - Automaton Direwolf: Lock On → Felling Order (10 × 50% ATK).
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { raw } from '../_helpers/battle'
import { type Case } from '../suites'
import type { EnemySpec } from '../../src/core/battle'

const actorOf = (name: string, spec: Partial<EnemySpec> = {}) => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name, count: 1, hp: 2_000_000, spd: 120, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 400, ...spec },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const actor = sim.roster.find(u => u.side === 'enemy')!
  const abilities = enemyBehavior(name)!.abilities
  return { sim, actor, abilities }
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const { sim, actor, abilities } = actorOf('Decaying Shadow')
    const binding = abilities.find(a => a.id === 'decay_binding')!
    const liberation = abilities.find(a => a.id === 'decay_liberation')!
    executeEnemyAbility(sim, actor, binding, [])
    const gauge = actor.buffs.find(b => b.id === 'decay_gauge')
    cases.push(raw('Decaying Shadow Binding grants 9 Gauge Recollection stacks', gauge?.stacks === 9, `stacks=${gauge?.stacks}`))
    gauge!.stacks = 3
    const before = sim.logger.events.length
    executeEnemyAbility(sim, actor, liberation, [])
    const hits = sim.logger.events.slice(before).filter(e => e.type === 'HIT_START' && e.source === actor.name).length
    cases.push(raw('Liberation of the Golden Age bounces once per remaining stack', hits === 3, `hits=${hits}`))
    sim.addBuff(actor, { id: 'decay_gauge', name: 'Gauge Recollection', mods: [], turns: 2, stacks: 2 })
    enemyBehavior('Decaying Shadow')!.passive!.onHitTaken!(sim, actor, sim.roster.find(u => u.side === 'ally')!)
    cases.push(raw('each attack removes one Gauge Recollection stack', actor.buffs.find(b => b.id === 'decay_gauge')?.stacks === 1, `stacks=${actor.buffs.find(b => b.id === 'decay_gauge')?.stacks}`))
  }

  {
    const { sim, actor, abilities } = actorOf('Blaze Out of Space')
    executeEnemyAbility(sim, actor, abilities.find(a => a.id === 'blaze_absorption')!, [])
    const before = sim.logger.events.length
    executeEnemyAbility(sim, actor, abilities.find(a => a.id === 'blaze_rain')!, [])
    const later = sim.logger.events.slice(before)
    const hits = later.filter(e => e.type === 'HIT_START' && e.source === actor.name).length
    const dot = later.filter(e => e.type === 'DOT_APPLIED' && e.source === actor.name).length
    cases.push(raw('Rain of Purifying Flames is 5 hits + per-hit Enkindle', hits === 5 && dot > 0, `hits=${hits} dots=${dot}`))
  }

  {
    const { sim, actor, abilities } = actorOf('Ice Out of Space')
    executeEnemyAbility(sim, actor, abilities.find(a => a.id === 'ice_frosty')!, [])
    sim.rng = () => 0
    const before = sim.logger.events.length
    executeEnemyAbility(sim, actor, abilities.find(a => a.id === 'ice_rain')!, sim.roster.filter(u => u.side === 'ally' && !u.dead))
    const later = sim.logger.events.slice(before)
    cases.push(raw('Everwinter Rain hits all targets and can Freeze',
      later.some(e => e.type === 'HIT_START' && e.source === actor.name)
      && later.some(e => e.type === 'CONTROL_APPLIED' && e.payload?.kind === 'Freeze'),
      later.map(e => e.type).join(','),
    ))
  }

  {
    const { sim, actor, abilities } = actorOf('Automaton Direwolf')
    const before = sim.logger.events.length
    executeEnemyAbility(sim, actor, abilities.find(a => a.id === 'direwolf_felling')!, [sim.roster.find(u => u.side === 'ally')!])
    const hits = sim.logger.events.slice(before).filter(e => e.type === 'HIT_START' && e.source === actor.name).length
    cases.push(raw('Felling Order resolves as 10 × 50% ATK', hits === 10, `hits=${hits}`))
  }

  return cases
}
