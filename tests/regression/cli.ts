/**
 * Unified CLI entrypoint (`npm run cli -- ...` / `npm run trace -- ...`):
 * catalogs, arbitrary battle simulation, saved parties import, API escape hatch.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { case_, type Case, REPO_ROOT } from '../suites'

const CLI = join(REPO_ROOT, 'src', 'core', 'cli.ts')
function runCli(args: string[]): { ok: boolean; out: string; err: string } {
  const r = spawnSync(process.execPath, ['--import', 'tsx', CLI, ...args], {
    cwd: REPO_ROOT, encoding: 'utf8', timeout: 120_000,
  })
  return { ok: r.status === 0, out: r.stdout ?? '', err: r.stderr ?? '' }
}

export default (): Case[] => {
  const out: Case[] = []
  {
    const r = runCli(['trace', '--team', 'castorice', '--enemy', 'mob', '--cycles', '1', '--seed', '7', '--debug', '4', '--show', 'summary-json'])
    let parsed: any
    try { parsed = JSON.parse(r.out) } catch { parsed = undefined }
    out.push(case_('CLI.AUDIT.001 trace runs an arbitrary team/enemy and prints summary JSON',
      r.ok && parsed?.seed === 7 && parsed?.cycles === 1 && Number(parsed?.totalDamage) >= 0,
      `ok=${r.ok} seed=${parsed?.seed} cycles=${parsed?.cycles} err=${r.err.slice(0, 120)}`))
  }
  {
    const team = JSON.stringify([{ kitId: 'anaxa', eidolon: 1 }, { kitId: 'cyrene', eidolon: 1 }])
    const enemy = JSON.stringify({ name: 'CLI Dummy', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Wind', 'Ice'], atk: 50 })
    const r = runCli(['trace', '--team-json', team, '--enemy-json', enemy, '--cycles', '1', '--seed', '11', '--debug', '4', '--show', 'summary-json'])
    let parsed: any
    try { parsed = JSON.parse(r.out) } catch { parsed = undefined }
    out.push(case_('CLI.AUDIT.002 trace accepts inline TeamSpec[] and custom EnemySpec JSON',
      r.ok && parsed && typeof parsed.totalDamage === 'number',
      `ok=${r.ok} damage=${parsed?.totalDamage} err=${r.err.slice(0, 120)}`))
  }
  {
    const dir = mkdtempSync(join(tmpdir(), 'finitehsr-cli-'))
    const file = join(dir, 'parties.json')
    try {
      const parties = {
        schema: 1,
        collection: {
          activeId: 'p1',
          parties: [{
            id: 'p1', name: 'Saved Team', slots: [
              { id: 's0', kitId: 'castorice', eidolon: 2, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, level: 80, techniqueUses: 0, skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [] },
              { id: 's1', kitId: 'evernight', eidolon: 2, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, level: 80, techniqueUses: 0, skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [] },
            ],
          }],
        },
      }
      writeFileSync(file, JSON.stringify(parties), 'utf8')
      const list = runCli(['parties', 'list', '--file', file])
      const run = runCli(['trace', '--party-file', file, '--party', 'Saved Team', '--enemy', 'mob', '--cycles', '1', '--seed', '7', '--debug', '4', '--show', 'summary-json'])
      let parsed: any
      try { parsed = JSON.parse(run.out) } catch { parsed = undefined }
      out.push(case_('CLI.AUDIT.003 saved FiniteHSR.parties export is listed and runnable',
        list.ok && list.out.includes('Saved Team') && run.ok && !!parsed && typeof parsed.totalDamage === 'number',
        `list=${list.ok} run=${run.ok} err=${list.err.slice(0, 80)}${run.err.slice(0, 80)}`))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  {
    const r = runCli(['api', 'src/core/combat/LevelMultiplier.ts', 'levelMultiplier', '80'])
    const n = Number(r.out.trim())
    out.push(case_('CLI.AUDIT.004 api calls any exported project function with JSON args',
      r.ok && Number.isFinite(n) && n > 0, `ok=${r.ok} out=${r.out.trim().slice(0, 80)} err=${r.err.slice(0, 80)}`))
  }
  {
    const dir = mkdtempSync(join(tmpdir(), 'finitehsr-cli-storage-'))
    const file = join(dir, 'finitehsr-storage.json')
    try {
      const storage = {
        'FiniteHSR.settings': JSON.stringify({ defaultSeed: 33, debugLevel: 3 }),
        'FiniteHSR.simulation': JSON.stringify({
          prefs: {
            mode: 'custom', cycles: 5, seed: 44, debug: 4,
            endgame: { mode: 'MoC', version: '4.8', stage: 'Stage_1', room: '0', battle: '0' },
            custom: {
              id: 'cli-storage-custom', mode: 'Custom', cycles: 5,
              waves: [[{ name: 'CLI Storage Dummy', count: 1, hp: 500_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Fire'], atk: 50 }]],
            },
          },
        }),
        'FiniteHSR.parties': JSON.stringify({
          schema: 1,
          collection: {
            activeId: 'p1',
            parties: [{
              id: 'p1', name: 'Browser Team', slots: [
                { id: 's0', kitId: 'castorice', eidolon: 2, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, level: 80, techniqueUses: '1', skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [] },
              ],
            }],
          },
        }),
      }
      writeFileSync(file, JSON.stringify(storage), 'utf8')
      const run = runCli(['trace', '--browser-storage', file, '--enemy', 'mob', '--show', 'json'])
      let parsed: any
      try { parsed = JSON.parse(run.out) } catch { parsed = undefined }
      const ctx = parsed?.context
      out.push(case_('CLI.AUDIT.005 browser storage supplies active party, seed, cycles and debug defaults',
        run.ok && ctx?.team?.[0]?.kitId === 'castorice' && ctx.team[0].eidolon === 2 &&
        String(ctx?.teamSource ?? '').startsWith('browser-active:') &&
        ctx?.enemy?.name === 'Ice Edge' && ctx?.cycles === 5 && ctx?.seed === 44 && ctx?.debug === 4 &&
        Array.isArray(ctx?.techniques) && ctx.techniques.length === 1 && ctx.techniques[0] === 'castorice',
        `ok=${run.ok} team=${ctx?.team?.[0]?.kitId}@${ctx?.team?.[0]?.eidolon} source=${ctx?.teamSource} enemy=${ctx?.enemy?.name} cycles=${ctx?.cycles} seed=${ctx?.seed} debug=${ctx?.debug} tech=${JSON.stringify(ctx?.techniques)} err=${run.err.slice(0, 100)}`))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  return out
}
