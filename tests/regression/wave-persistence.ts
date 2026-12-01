/**
 * P2.17 wave transition persistence: joining a new wave must NOT reset the allies' carried state
 * (HP / Energy) — only the incoming enemy spawn is refreshed. Buff duration survival across a wave
 * is pinned separately in buff-lifetime (P2.05); event ordering in scenarios/endgame/transitions.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const mob = (name: string) =>
  ({ name, count: 1, hp: 200_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'] as never, atk: 60 })

type EngineAdvance = { engine: { advanceWave(): void } }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'seele', stats: { hp: 12000, atk: 2000, def: 800, spd: 120 }, skillPriority: 2 }],
    enemy: mob('WP Wave 1'),
    enemyWaves: [[mob('WP Wave 1')], [mob('WP Wave 2')]],
    cycles: 2, seed: 7,
  })
  sim.initBattle()
  const ally = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!

  // carried battle state: a wounded ally at partial energy keeps both across the transition
  ally.energy = 42
  ally.hp = Math.max(1, ally.hp - 500)
  const before = { hp: ally.hp, energy: ally.energy }

  ;(sim as unknown as EngineAdvance).engine.advanceWave()

  return [
    t.eq('wave advanced to 2', sim.wave, 2),
    t.eq('ally Energy persists across the wave transition', ally.energy, before.energy),
    t.eq('ally HP persists across the wave transition', ally.hp, before.hp),
    t.ok('incoming wave enemy is on the field at full HP',
      sim.currentWaveEnemies().length > 0 && sim.currentWaveEnemies().every(e => e.hp === e.maxHp),
      sim.currentWaveEnemies().map(e => `${e.name}:${e.hp}/${e.maxHp}`).join(',')),
  ]
}
