/**
 * Tutorial "Exo-Toughness": the first Weakness Break grants a temporary Toughness bar; draining
 * it triggers a second Weakness Break and removes the effect.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'Automaton Direwolf', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 }, enemyExoToughnessPct: 0.4,
  })
  sim.initBattle()
  const hero = sim.allies('ally')[0]!
  const foe = sim.allies('enemy')[0]!
  sim.applyToughness(hero, foe, 'Physical', 200, 0)
  const firstBreak = foe.broken
  const exo = foe.exoToughness
  const bar = exo?.current ?? 0

  sim.applyToughness(hero, foe, 'Physical', 20, 0)
  const partial = foe.exoToughness?.current ?? -1
  const breaksBefore = sim.logger.events.filter(e => e.type === 'WEAKNESS_BREAK' && e.targetId === foe.id).length
  sim.applyToughness(hero, foe, 'Physical', 30, 0)
  const removed = foe.exoToughness === undefined
  const breaksAfter = sim.logger.events.filter(e => e.type === 'WEAKNESS_BREAK' && e.targetId === foe.id).length

  // Exo-Toughness drains with ANY attack Type regardless of Weakness (enemy is weak only to Physical;
  // Gepard is Ice) and is fully restored when the enemy recovers from Weakness Break.
  const sim2 = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'Automaton Direwolf', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 }, enemyExoToughnessPct: 0.4,
  })
  sim2.initBattle()
  const hero2 = sim2.allies('ally')[0]!
  const foe2 = sim2.allies('enemy')[0]!
  sim2.applyToughness(hero2, foe2, 'Physical', 200, 0)
  sim2.applyToughness(hero2, foe2, 'Ice', 20, 0)
  const offWeak = foe2.exoToughness?.current ?? -1
  sim2.applyToughness(hero2, foe2, 'Ice', 30, 0)
  const removed2 = foe2.exoToughness === undefined
  sim2.refillToughness(foe2)
  const restored = foe2.exoToughness?.current ?? -1

  return [
    raw('the first Break grants an Exo-Toughness bar', firstBreak && bar === 48, `broken=${firstBreak} bar=${bar}`),
    raw('temporary Toughness drains while Broken', partial === 28, `exo=${partial}`),
    raw('emptying the temporary bar triggers a second Weakness Break', breaksAfter === breaksBefore + 1, `breaks=${breaksBefore}->${breaksAfter}`),
    raw('Exo-Toughness is removed after the second Break', removed, `removed=${removed}`),
    raw('off-weakness attack drains Exo-Toughness by its full Toughness Reduction (48→28)', offWeak === 28, `exo=${offWeak}`),
    raw('off-weakness attack can empty Exo-Toughness', removed2, `exo=${foe2.exoToughness}`),
    raw('Exo-Toughness is fully restored on recovery from Weakness Break', restored === 48, `restored=${restored}`),
  ]
}
