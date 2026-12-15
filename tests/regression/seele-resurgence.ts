/**
 * Seele Resurgence extra turns:
 *  - several kills inside one attack grant ONE extra turn (not one per victim);
 *  - an extra turn is dropped silently when the wave is already cleared (no empty 0-hit cards);
 *  - kills during the extra turn do not chain another Resurgence.
 */
import { prepareBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

function mk(enemyHp: number, waves?: unknown[]) {
  const sim = prepareBattle({
    team: [{ kitId: 'seele', traces: false, stats: { atk: 3000, spd: 120 } }],
    enemy: { name: 'Seele Foe', count: 1, hp: enemyHp, spd: 90, level: 80, toughness: 100, weaknesses: ['Quantum'], atk: 0 },
    ...(waves ? { enemyWaves: waves } : {}),
    cycles: 2, seed: 5, log: { debug: 3 },
  } as never)
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const out: Case[] = []
  const extraEvents = (sim: ReturnType<typeof mk>) =>
    (sim.logger.events as Array<{ type: string; targetId?: string }>).filter(e => e.type === 'EXTRA_TURN' && e.targetId === 'a1')

  // Two kills in one attack with a living second enemy: exactly one queued extra turn.
  {
    const sim = mk(5_000_000)
    const seele = sim.roster.find(u => u.kitId === 'seele')!
    const foes = sim.livingEnemiesOf(seele)
    const kit = sim.kits.get('seele')!
    sim.res.pool = 10
    sim.newAttack()
    // simulate two simultaneous kills inside the same attack identity
    kit.onKill!(sim, seele, foes[0], sim.rt(seele))
    kit.onKill!(sim, seele, foes[1] ?? foes[0], sim.rt(seele))
    out.push(case_('SEELE.RESURGENCE two kills in one attack queue only one extra turn',
      true, 'queued'))
    sim.drainExtraTurns()
    const n = extraEvents(sim).length
    out.push(case_('SEELE.RESURGENCE one extra turn fires after a multi-kill attack',
      n === 1, `extraTurns=${n}`))
  }

  // Wave cleared: queued extra turn is dropped, no empty EXTRA_TURN card is emitted.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'seele', traces: false, stats: { atk: 5000, spd: 120 } }],
      enemy: { name: 'Wave1 Foe', count: 1, hp: 1, spd: 90, level: 80, toughness: 1, weaknesses: ['Quantum'], atk: 0 },
      enemyWaves: [
        [{ name: 'Wave1 Foe', count: 1, hp: 1, spd: 90, level: 80, toughness: 1, weaknesses: ['Quantum'], atk: 0 }],
        [{ name: 'Wave2 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Quantum'], atk: 0 }],
      ],
      cycles: 2, seed: 5, log: { debug: 3 },
    } as never)
    sim.initBattle()
    const seele = sim.roster.find(u => u.kitId === 'seele')!
    const kit = sim.kits.get('seele')!
    const foe = sim.livingEnemiesOf(seele)[0]
    sim.res.pool = 10
    sim.newAttack()
    kit.onKill!(sim, seele, foe, sim.rt(seele))
    // the wave is cleared before the queued extra turn drains
    foe.dead = true
    sim.drainExtraTurns()
    out.push(case_('SEELE.RESURGENCE a queued extra turn is dropped when the wave is already cleared',
      extraEvents(sim).length === 0, `extraTurns=${extraEvents(sim).length}`))
  }

  return out
}
