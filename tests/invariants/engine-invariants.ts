/**
 * §44 `invariants/` — the engine-level invariant suite that already exists, reached from `tests/`.
 *
 * Bridge, not a copy. `src/core/check.ts` owns the asserts (break ordering, DMG boost
 * folding, memosprite CRIT mirroring, ...); this suite reports one Case per check line, so a
 * failing law keeps its own name instead of collapsing into a single "2 failed" case.
 * `npm test` and `npm run check` still cannot drift apart.
 */

import { runChecks } from '../../src/core/check'
import { case_, type Case } from '../suites'

export default async function (): Promise<Case[]> {
  const r = await runChecks()
  const cases: Case[] = []
  for (const line of r.text.split(/\r?\n/)) {
    if (line.startsWith('FAIL ')) {
      const body = line.slice(5)
      cases.push(case_(`check: ${body.split(':')[0]}`, false, body))
    } else if (line.startsWith('ok   ')) {
      cases.push(case_(`check: ${line.slice(5).split(' = ')[0]}`, true))
    }
  }
  if (!cases.length) cases.push(case_('src/core/check.ts produced check lines', false, r.text.slice(0, 200)))
  return cases
}
