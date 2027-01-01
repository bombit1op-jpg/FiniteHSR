/** Stage 4: extracted runtime systems depend on capability host interfaces, not Simulator. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { case_, REPO_ROOT, type Case } from '../suites'

export default (): Case[] => {
  const dirs = ['src/core/battle', 'src/core/combat', 'src/core/effects']
  const runtimeFiles: string[] = []
  for (const d of dirs) {
    for (const f of readdirSync(join(REPO_ROOT, d))) if (f.endsWith('.ts')) runtimeFiles.push(`${d}/${f}`)
  }
  runtimeFiles.push('src/core/enemy/defense.ts', 'src/core/enemy/mechanics.ts', 'src/core/battlelog.ts')
  // Composition root is the one module allowed to instantiate the concrete Simulator.
  const compositionRoots = new Set(['src/core/battle/factory.ts'])

  const offenders: string[] = []
  for (const f of runtimeFiles) {
    if (compositionRoots.has(f)) continue
    const src = readFileSync(join(REPO_ROOT, f), 'utf8')
    if (/from\s+['"][^'"]*simulator['"]/.test(src)) offenders.push(f)
  }
  const capSrc = readFileSync(join(REPO_ROOT, 'src/core/battle/Capabilities.ts'), 'utf8')
  const hasHosts = [
    'ActionDispatchHost', 'ResourceHost', 'BuffHost', 'EffectHost', 'DamageHost',
    'LifecycleHost', 'BattleFlowHost', 'TurnHost', 'EnemyMechanicsHost', 'EnemyDefenseHost',
  ].every(h => new RegExp(`export interface ${h}\\b`).test(capSrc))
  const simThin = !/import\s+type\s+\{\s*Simulator/.test(capSrc)
  const noFullSimInheritance = !/\bextends\s+SimApi\b/.test(capSrc)
    && capSrc.includes('interface KitApiBridge')
  const arch = spawnSync(process.execPath, ['scripts/check-architecture.mjs'], { cwd: REPO_ROOT, encoding: 'utf8' })

  return [
    case_('CAP.001 runtime systems do not import concrete Simulator', offenders.length === 0, offenders.join('|')),
    case_('CAP.002 capability host contracts are declared', hasHosts, capSrc.slice(0, 60)),
    case_('CAP.003 capability module itself does not depend on Simulator', simThin, ''),
    case_('CAP.004 capability hosts are narrow/Pick-based with a kit API bridge', noFullSimInheritance, ''),
    case_('CAP.005 architecture lint passes', arch.status === 0, (arch.stdout || arch.stderr || '').trim()),
  ]
}
