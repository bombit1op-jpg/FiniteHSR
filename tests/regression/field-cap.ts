/**
 * Enemy field cap: Aurumaton Gatekeeper's Sanction summon must never exceed the
 * 5-enemy HSR field limit and must not spawn duplicate Dragonfish pairs on every proc.
 */
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { sanctionSummon } from '../../src/core/enemy/passive'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const gate = sim.addEnemy({
    name: 'Aurumaton Gatekeeper', hp: 5_000_000, spd: 120, level: 80, toughness: 300,
    weaknesses: ['Physical'], atk: 100,
  })
  const ally = sim.addChar('seele', 'Probe Ally', { hp: 9000, atk: 1500, spd: 120 })
  const passive = sanctionSummon({ threshold: 3, count: 2 })
  passive.onSpawn?.(sim, gate)
  for (let i = 0; i < 6; i++) {
    passive.onHitTaken?.(sim, gate, ally, 'skill')
  }
  const living = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
  const names = living.map(u => u.name)
  const dragonfish = names.filter(n => n.startsWith('Entranced Ingenium: Illumination Dragonfish'))
  const summonNotes = sim.logLines.filter(l => l.includes('summons Entranced Ingenium: Illumination Dragonfish'))
  return [
    t.ok('Enemy field never exceeds 5 units', living.length <= 5, `living=${living.length}:${names.join(',')}`),
    t.ok('Sanction summon spawns exactly the two Dragonfish once', summonNotes.length === 2, `summons=${summonNotes.length}`),
    t.ok('Sanction summon does not duplicate the Dragonfish pair', dragonfish.length <= 2, `dragonfish=${dragonfish.join(',')}`),
    t.ok('Summon names keep a unique sequence', new Set(names).size === names.length, names.join(',')),
  ]
}
