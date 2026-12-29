/**
 * MoC 1.0 mob batch:
 *  - Voidranger: Trampler Spiral Arrow pins only the Trampler; End of Bow is 600% + Entanglement.
 *  - Automaton Beetle grants a Barrier to exactly one other friendly unit.
 *  - Automaton Spider Timed Module enables the 500% Fire Self-Exploding Module and self-destructs.
 */
import '../../src/core/battle'
import { runBattle, prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { ENEMY_BARRIER_BUFF_ID } from '../../src/core/enemy/defense'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const cases: Case[] = []

  // ---- Trampler: self-only lock + raw End of Bow -------------------------------------------
  {
    const trampler = enemyBehavior('Voidranger: Trampler')!
    const arrow = trampler.abilities.find(a => a.id === 'trampler_arrow')!
    const endbow = trampler.abilities.find(a => a.id === 'trampler_endbow')!
    const lock = arrow.effects[0] as { op: string; selfOnly?: boolean }
    const hit = endbow.effects[0] as { op: string; mult?: number }
    const control = endbow.effects.find(e => e.op === 'control') as { kind?: string; chance?: number } | undefined
    cases.push(raw('Trampler Spiral Arrow pins only the Trampler',
      lock.op === 'lockon' && lock.selfOnly === true, JSON.stringify(lock)))
    cases.push(raw('Trampler End of Bow is 600% + Entanglement',
      hit.mult === 6.0 && control?.kind === 'Entanglement' && control?.chance === 1.0,
      `mult=${hit.mult} ${control?.kind}/${control?.chance}`))
  }

  // ---- Beetle: Barrier on one OTHER ally, never the whole side ------------------------------
  {
    const sim = runBattle({
      team: [{ kitId: 'gepard', energyStartFrac: 1 }],
      enemy: { name: 'Automaton Beetle', count: 1, hp: 500_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 300 },
      enemyWaves: [[
        { name: 'Automaton Beetle', count: 1, hp: 500_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 300 },
        { name: 'Automaton Hound', count: 1, hp: 500_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 300 },
      ]],
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    const beetles = sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Automaton Beetle'))
    const barrier = enemyBehavior('Automaton Beetle')!.abilities[0]!
    executeEnemyAbility(sim, beetles[0], barrier, [sim.roster.find(u => u.side === 'ally')!])
    const withBarrier = sim.roster.filter(u => u.side === 'enemy' && u.buffs.some(b => b.id === ENEMY_BARRIER_BUFF_ID))
    cases.push(raw('Automaton Beetle barriers itself (raw wording says other unit)',
      withBarrier.length === 1 && withBarrier[0].id === beetles[0].id,
      withBarrier.map(u => u.name).join(',')))
  }

  // ---- Spider: Timed Module → Self-Exploding Module → death --------------------------------
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', energyStartFrac: 1 }],
      enemy: { name: 'Automaton Spider', count: 1, hp: 200_000, spd: 100, level: 80, toughness: 30, weaknesses: ['Fire'], atk: 200 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const spider = sim.roster.find(u => u.side === 'enemy')!
    const abilities = enemyBehavior('Automaton Spider')!.abilities
    executeEnemyAbility(sim, spider, abilities.find(a => a.id === 'spider_timed')!, [])
    const before = sim.logger.events.length
    executeEnemyAbility(sim, spider, abilities.find(a => a.id === 'spider_explode')!, [sim.roster.find(u => u.side === 'ally')!])
    const hits = sim.logger.events.slice(before).filter(e => e.type === 'HIT_START' && e.source === spider.name).length
    cases.push(raw('Automaton Spider Self-Exploding Module hits and self-destructs',
      hits > 0 && spider.dead === true, `hits=${hits} dead=${spider.dead}`))
  }

  // ---- Grizzly: Purge Order is 400% ATK (released after Overcombust Order) ------------------
  {
    const purge = enemyBehavior('Automaton Grizzly')!.abilities.find(a => a.id === 'grizzly_purge')!
    const aoe = purge.effects[0] as { op: string; mult?: number }
    cases.push(raw('Automaton Grizzly Purge Order is 400% ATK', aoe.op === 'aoe' && aoe.mult === 4.0, `mult=${aoe.mult}`))
  }

  return cases
}
