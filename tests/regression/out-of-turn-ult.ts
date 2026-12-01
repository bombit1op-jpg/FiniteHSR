/**
 * P2.19 out-of-turn Ultimate window: an explicitly activated ally Ult (Cyrene-style
 * `activateAllyUlt`) must resolve its action and spend the gauge WITHOUT consuming that ally's
 * turn/AV (timeline order intact) and must mint a fresh attack identity for its hits.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'seele', energyStartFrac: 1 },
      { kitId: 'bronya', energyStartFrac: 1 },
    ],
    enemy: { name: 'P219 Foe', count: 1, hp: 500_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const avBefore = seele.av
  const energyBefore = seele.energy
  const seqBefore = sim.attackNo()

  const fired = sim.turns.activateAllyUlt(seele)

  return [
    t.ok('out-of-turn ally Ult resolves', fired === true),
    t.ok('out-of-turn Ult spends the ally gauge', seele.energy < energyBefore, `${energyBefore} -> ${seele.energy}`),
    t.ok('out-of-turn Ult does NOT consume the ally turn (AV unchanged)', seele.av === avBefore, `av ${avBefore} -> ${seele.av}`),
    t.ok('out-of-turn Ult mints a fresh attack identity', sim.attackNo() > seqBefore, `${seqBefore} -> ${sim.attackNo()}`),
    t.ok('out-of-turn Ult actually resolves into damage', sim.logger.events.some(e => e.type === 'DAMAGE_DEALT' && e.sourceId === seele.id),
      `${sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === seele.id).length} hits`),
  ]
}
