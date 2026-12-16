/**
 * Aha Instant wave carry-over: if the wave is cleared by an earlier participant, the remaining
 * participants continue in the next wave inside the same Aha Instant action.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const weak = { name: 'Weak Wave', count: 1, hp: 100, spd: 100, level: 80, toughness: 0, weaknesses: ['Quantum', 'Ice', 'Fire'] as never[], atk: 100 }
  const strong = { name: 'Strong Wave', count: 1, hp: 10_000_000, spd: 100, level: 80, toughness: 0, weaknesses: ['Quantum', 'Ice', 'Fire'] as never[], atk: 100 }
  const sim = prepareBattle({
    team: [
      { kitId: 'yao_guang', skillPriority: 2 },
      { kitId: 'pearl', skillPriority: 2 },
      { kitId: 'trailblazer_elation', skillPriority: 2 },
    ],
    enemy: weak,
    enemyWaves: [[weak], [strong]],
    cycles: 3, seed: 7, log: { debug: 6, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  sim.initBattle()
  const aha = sim.aha!
  const waveBefore = sim.wave
  sim.takeTurn(aha)
  const waveAfter = sim.wave
  const events = sim.logger.events as any[]
  const startIdx = events.findIndex(e => e.type === 'ACTION_START' && e.source === 'Aha' && String(e.payload?.action ?? '') === 'aha_instant')
  const endIdx = events.findIndex((e, i) => i > startIdx && e.type === 'ACTION_END' && e.source === 'Aha')
  const wave2Start = events.findIndex((e, i) => i > startIdx && i < (endIdx >= 0 ? endIdx : events.length) && e.type === 'WAVE_START' && Number(e.payload?.wave) === 2)
  const actions = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const ahaAction = actions.find(a => a.abilityName === 'Aha Instant')
  const wave2Foe = sim.roster.find(u => u.side === 'enemy' && u.wave === 2 && !u.dead)
  const wave2Damaged = events.some((e, i) => i > wave2Start && e.type === 'DAMAGE_DEALT' && e.targetId === wave2Foe?.id && Number(e.payload?.amount ?? 0) > 0)
  const participants = ahaAction?.participants ?? []
  const damageParticipants = participants.filter(p => p.damage > 0)
  const actionSpansWave = !!ahaAction && (ahaAction.events.some(e => e.type === 'WAVE_START' && Number(e.payload?.wave) === 2))

  return [
    raw('wave transitions inside the Aha Instant turn', waveBefore === 1 && waveAfter === 2, `wave=${waveBefore}->${waveAfter}`),
    raw('WAVE_START for wave 2 occurs inside the Aha Instant action', wave2Start > startIdx && (endIdx < 0 || wave2Start < endIdx), `start=${startIdx} wave2=${wave2Start} end=${endIdx}`),
    raw('remaining Aha Instant participants act on the next wave', wave2Damaged, `wave2Foe=${wave2Foe?.name ?? 'none'}`),
    raw('the same Aha Instant action record spans both waves', actionSpansWave, `events=${ahaAction?.events.length ?? 0}`),
    raw('participant damage is attributed on the Aha Instant participants', participants.length >= 2 && damageParticipants.length >= 1, `participants=${participants.length} withDamage=${damageParticipants.length}`),
  ]
}
