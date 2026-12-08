/**
 * Verification corpus gate: every spec under `verification/characters/*` and
 * `verification/interactions/*` must pass as part of `npm test` (guide Phase 1 №7).
 *
 * Runs the verification CLI in a child process (`node --import tsx src/verification/index.ts`)
 * and parses its report, so a failure names the kit, the slot and the failing requirement.
 * One spec gets one rollup case; each failing requirement line gets its own case, so one shared
 * defect shows up as N named requirements instead of hiding behind a single slot.
 *
 * The child isolates stdout from the test reporter and keeps the CLI's exit contract
 * (`ALL SPECS PASSED` / `FAILURES: n`) untouched for the standalone `npm run verify` gate.
 */

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { case_, type Case, REPO_ROOT } from '../suites'

const SPEC_LINE = /^(\S+) \/ (\S+)\s+PASS (\d+)\s+FAIL (\d+)\s+DIVERGED (\d+)/
const DETAIL_LINE = /^\s{4}FAIL\s+(.*)$/

interface SpecRow {
  kit: string
  slot: string
  pass: number
  fail: number
  diverged: number
  details: string[]
}

export default function (): Case[] {
  const cli = join(REPO_ROOT, 'src', 'verification', 'index.ts')
  const r = spawnSync(process.execPath, ['--max-old-space-size=12288', '--import', 'tsx', cli], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: process.env,
    timeout: 300_000,
  })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  const tail = out.split(/\r?\n/).slice(-15).join('\n')

  if (r.error) return [case_('verification child process ran', false, r.error.message)]

  const specs: SpecRow[] = []
  let cur: SpecRow | undefined
  for (const line of out.split(/\r?\n/)) {
    const m = SPEC_LINE.exec(line)
    if (m) {
      cur = { kit: m[1]!, slot: m[2]!, pass: +m[3]!, fail: +m[4]!, diverged: +m[5]!, details: [] }
      specs.push(cur)
      continue
    }
    const d = DETAIL_LINE.exec(line)
    if (d && cur) cur.details.push(d[1]!.trim())
  }

  if (!specs.length) {
    // the CLI printed no report at all — crashed before the first spec, or discovered nothing
    return [case_('verification corpus produced a report', false, `exit ${r.status}\n${tail}`)]
  }

  const cases: Case[] = []
  const reqKits = new Map<string, Set<string>>()
  for (const s of specs) {
    const ok = s.fail === 0 && s.diverged === 0
    cases.push(case_(`${s.kit} / ${s.slot}`, ok,
      ok ? '' : s.details.slice(0, 3).join(' | ') || `PASS ${s.pass} FAIL ${s.fail} DIVERGED ${s.diverged}`))
    if (ok) continue
    for (const d of s.details) {
      // detail shape: `[category] requirement_id — description :: assert`
      const id = /^\[[^\]]+\]\s+(\S+)/.exec(d)?.[1] ?? d
      const set = reqKits.get(id) ?? new Set<string>()
      set.add(`${s.kit}/${s.slot}`)
      reqKits.set(id, set)
    }
  }
  // One case per *shared* failing requirement id (2+ specs), not per (kit, requirement): a single
  // root defect then has one name and a spec list instead of hundreds of look-alike failures.
  // Single-spec requirement failures stay inside their slot rollup detail above.
  for (const [req, kits] of reqKits) {
    if (kits.size < 2) continue
    const list = [...kits]
    cases.push(case_(`requirement ${req}`, false,
      `${list.length} specs: ${list.slice(0, 5).join(', ')}${list.length > 5 ? ', …' : ''}`))
  }

  const roster = /KIT ROSTER: (\d+)\/(\d+) covered/.exec(out)
  cases.push(case_(
    'kit roster covered by specs',
    !!roster && roster[1] === roster[2],
    roster ? `${roster[1]}/${roster[2]}` : 'KIT ROSTER line missing',
  ))
  cases.push(case_(
    'ALL SPECS PASSED',
    out.includes('ALL SPECS PASSED') && r.status === 0,
    r.status === 0 ? '' : `exit ${r.status}\n${tail}`,
  ))

  // §30 ability matrix is content-driven: the slots below track requirement `ability` tags in the
  // spec JSON (see TODO L191), so a dropped tag silently lowers coverage. Pin a floor to catch that.
  // `base` is fed by the data-fidelity layer, not a spec tag.
  const abil = /(\d+) kits · covering: base (\d+) · basic (\d+) · skill (\d+) · talent (\d+) · ultimate (\d+) · technique (\d+)/.exec(out)
  const cov = abil && { base: +abil[2]!, basic: +abil[3]!, skill: +abil[4]!, talent: +abil[5]!, ultimate: +abil[6]!, technique: +abil[7]! }
  cases.push(case_(
    '§30 ability matrix covers base/basic/skill/talent/ultimate/technique',
    !!cov && cov.base >= 93 && cov.basic >= 93 && cov.skill >= 93 && cov.talent >= 93 && cov.ultimate >= 93 && cov.technique >= 93,
    cov ? abil![0] : 'ABILITY COVERAGE line missing',
  ))
  const baseLine = /BASE STATS COVERAGE — (\d+)\/(\d+) kits match hsr-data\/characters\.json/.exec(out)
  cases.push(case_(
    '§30 base stats match hsr-data/characters.json',
    !!baseLine && baseLine[1] === baseLine[2],
    baseLine ? `${baseLine[1]}/${baseLine[2]}` : 'BASE STATS COVERAGE line missing',
  ))
  return cases
}
