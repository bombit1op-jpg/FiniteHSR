/** Stage 2 (P1): ResourceSystem stays kit-agnostic. Kits listen to typed SP events, and the
 *  legacy hook fan-out order (sparkle -> misha -> rin on spend, archer -> rin on gain) is preserved. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { case_, REPO_ROOT, type Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import type { KitDef } from '../../src/core/kit'

function wrappedClones(log: string[]): KitDef[] {
  const wrapSpend = new Set(['sparkle', 'misha', 'rin'])
  const wrapGain = new Set(['archer', 'rin'])
  return KITS.map(k => {
    const clone: KitDef = { ...k }
    if (wrapSpend.has(k.id)) {
      const orig = k.onSpSpent
      clone.onSpSpent = (sim, u, ev, ctx) => {
        log.push(`spend:${k.id}`)
        orig?.(sim, u, ev, ctx)
      }
    }
    if (wrapGain.has(k.id)) {
      const orig = k.onSpGained
      clone.onSpGained = (sim, u, ev, ctx) => {
        log.push(`gain:${k.id}`)
        orig?.(sim, u, ev, ctx)
      }
    }
    return clone
  })
}

export default (): Case[] => {
  const src = readFileSync(join(REPO_ROOT, 'src/core/combat/ResourceSystem.ts'), 'utf8')
  const noKitImports = !/from\s+['"][^'"]*\/kits\//.test(src) && !/from\s+['"]\.\.\/kits/.test(src)
  const noKitIds = !/kitId\s*===|PID_|silver_wolf|sparkle|misha|danhengil|archer|rinOn|redHerring|dhilOn|swOn/.test(src)

  const log: string[] = []
  const clones = wrappedClones(log)
  const sim = new Simulator({ cycles: 1, seed: 7 })
  for (const k of clones) sim.kits.set(k.id, k)
  for (const id of ['sparkle', 'misha', 'rin', 'archer']) sim.addChar(id, id, { spd: 100 })
  sim.setCurrentActor(sim.allies('ally').find(u => u.kitId === 'sparkle'))
  sim.maxSp = 5
  sim.res.pool = 1
  log.length = 0
  sim.gainSp(2)
  const gainOrder = log.filter(e => e.startsWith('gain:'))
  sim.res.pool = 5
  log.length = 0
  sim.spendSp(2)
  const spendOrder = log.filter(e => e.startsWith('spend:'))
  const gainOk = gainOrder.join(',') === 'gain:archer,gain:rin'
  const spendOk = spendOrder.join(',') === 'spend:sparkle,spend:misha,spend:rin'

  return [
    case_('RESOURCE.001 ResourceSystem does not import concrete kits or reference kit ids', noKitImports && noKitIds,
      `imports=${!noKitImports} ids=${!noKitIds}`),
    case_('RESOURCE.002 SP gain notifies kits in legacy order (archer -> rin)', gainOk, gainOrder.join('|')),
    case_('RESOURCE.003 SP spend notifies kits in legacy order (sparkle -> misha -> rin)', spendOk, spendOrder.join('|')),
  ]
}
