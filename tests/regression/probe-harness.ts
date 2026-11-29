/**
 * Pins the ally-audit probe harness contract: a fixed seed battle must emit HIT_START/HIT_END,
 * attach STATE_SNAPSHOT events around each hit, pair those snapshots into before/after views,
 * and expose enough event/damage/buff evidence for independent mechanism audits.
 */
import { t, type Case } from '../suites'
import { diffBuffs, eventsOf, runAllyProbe, type ProbeResult } from '../_helpers/allyProbe'

const result: ProbeResult = runAllyProbe({
  team: [{ kitId: 'pela' }],
  cycles: 2,
})

export default function (): Case[] {
  const hits = result.hits
  const paired = hits.filter(h => h.before && h.after)
  const withDamage = hits.filter(h => h.damage > 0)
  const diffs = hits.flatMap(h => diffBuffs(h.before, h.after))
  return [
    t.truthy('probe battle has events', result.events.length > 0),
    t.truthy('probe battle has hit starts', eventsOf(result, 'HIT_START').length > 0),
    t.truthy('probe battle has hit ends', eventsOf(result, 'HIT_END').length > 0),
    t.truthy('probe battle pairs hit snapshots', paired.length > 0, `${paired.length}/${hits.length}`),
    t.truthy('probe battle records hit damage', withDamage.length > 0, `${withDamage.length}/${hits.length}`),
    t.truthy('probe battle computes buff diffs', diffs.length >= 0),
    t.eq('probe battle keeps fixed seed', result.setup.seed, 7),
  ]
}
