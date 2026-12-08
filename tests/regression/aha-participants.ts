/**
 * Aha Instant combat-log card: every participating character must be listed with what it did,
 * in Participant ID order, and the per-participant damage must add up to the card total.
 */
import { runBattle } from '../../src/core/battle'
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
  const start = aha?.events.find(e => String(e.payload.action ?? e.payload.actionKind) === 'aha_instant')
  const userIds = (start?.payload.userIds as string[] | undefined) ?? []
  const userNames = (start?.payload.users as string[] | undefined) ?? []
  const parts = aha?.participants ?? []

  const orderOk = userIds.length > 0 && parts.length === userIds.length &&
    parts.every((p, i) => p.id === userIds[i] && p.name === userNames[i])
  const damageOk = !!aha && Math.abs(parts.reduce((s, p) => s + p.damage, 0) - aha.totalDamage) < 1
  const didOk = parts.every(p => p.hits > 0 && p.damage > 0 && !!p.abilityName && p.abilityName !== 'Great Boon')

  return [
    t.ok('An Aha Instant action is present', !!aha, `${actions.length} instant(s)`),
    t.ok('Aha Instant card is tagged as Aha and named Aha Instant',
      !!aha && aha.abilityName === 'Aha Instant' && aha.tags.includes('aha'), `${aha?.abilityName}/${aha?.tags.join(',')}`),
    t.ok('Every participant is listed in Participant ID order', orderOk, parts.map(p => `${p.id}:${p.name}`).join(' | ')),
    t.ok('Each participant shows its own ability and dealt damage', didOk,
      parts.map(p => `${p.name}=${p.abilityName}:${p.damage}/${p.hits}`).join(' | ')),
    t.ok('Participant damage adds up to the card total', damageOk,
      `${parts.reduce((s, p) => s + p.damage, 0)} vs ${aha?.totalDamage}`),
  ]
}
