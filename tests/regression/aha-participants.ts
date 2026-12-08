/**
 * Aha Instant combat-log card: every participating character is listed with its canonical
 * Participant ID and Elation Skill name, in ascending Participant ID order, and the damage
 * sequence follows that order. (Aeon Aha / ID 0 is not modelled yet.)
 */
import { runBattle } from '../../src/core/battle'
import { ELATION_PARTICIPANTS } from '../../src/core/elation'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = runBattle({
    team: [
      { kitId: 'sparxie', stats: { hp: 9000, atk: 2000, def: 600, spd: 110 } },
      { kitId: 'yao_guang', stats: { hp: 9000, atk: 1500, def: 800, spd: 105 } },
      { kitId: 'evanescia', stats: { hp: 9000, atk: 1200, def: 700, spd: 115 } },
    ],
    enemy: { name: 'Aha Probe', count: 2, hp: 9_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  const records = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const actions = records.filter(r => r.participants && r.participants.length > 0)
  const aha = actions[0]
  const parts = aha?.participants ?? []
  const start = aha?.events.find(e => String(e.payload.action ?? e.payload.actionKind) === 'aha_instant')
  const userIds = (start?.payload.userIds as string[] | undefined) ?? []
  const expectedIds = ['yao_guang', 'sparxie', 'evanescia'].map(k => ELATION_PARTICIPANTS[k].id)
  const ordered = parts.map(p => p.participantId).every((id, i, arr) => i === 0 || arr[i - 1] < id)
  const userIdsMatch = parts.length === userIds.length && parts.every((p, i) => p.id === userIds[i])
  const skillsOk = parts.every(p => {
    const unit = sim.roster.find(u => u.id === p.id)
    const info = unit?.kitId ? ELATION_PARTICIPANTS[unit.kitId] : undefined
    return !!info?.skills.includes(p.abilityName)
  })
  const damageOk = !!aha && Math.abs(parts.reduce((s, p) => s + p.damage, 0) - aha.totalDamage) < 1

  return [
    t.ok('An Aha Instant action is present', !!aha, `${actions.length} instant(s)`),
    t.ok('Aha Instant card is tagged as Aha and named Aha Instant',
      !!aha && aha.abilityName === 'Aha Instant' && aha.tags.includes('aha'), `${aha?.abilityName}/${aha?.tags.join(',')}`),
    t.ok('Characters are listed in ascending Participant ID order (Yao 116, Sparxie 144, Evanescia 146)',
      ordered && parts.map(p => p.participantId).join(',') === expectedIds.join(','),
      parts.map(p => `${p.participantId}:${p.name}`).join(' | ')),
    t.ok('The damage sequence follows the Participant ID order', userIdsMatch && userIds.length === 3,
      `users=${userIds.join(',')}`),
    t.ok('Canonical Elation Skill names are shown', skillsOk, parts.map(p => `${p.name}=${p.abilityName}`).join(' | ')),
    t.ok('Participant damage adds up to the card total', damageOk,
      `${parts.reduce((s, p) => s + p.damage, 0)} vs ${aha?.totalDamage}`),
  ]
}
