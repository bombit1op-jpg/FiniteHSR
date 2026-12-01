/**
 * P1.39 Safeguard: raw lifecycle plus interaction with the shared enemy damage receiver.
 * Pins intact mitigation, Weakness-Break shatter, recovery restoration, and a redirected hit
 * carrying the resolved amount through HP_REDIRECT into the linked recipient.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { registerEnemyDefense, unregisterEnemyDefense } from '../../src/core/enemy'
import type { Unit } from '../../src/core/entities/Unit'
import type { Simulator } from '../../src/core/simulator'
import { raw } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Ev = { type: string; targetId?: string; payload?: Record<string, unknown> }

const evOf = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const evIds = (sim: Simulator, match: (e: Ev) => boolean): number[] => evOf(sim).flatMap((e, i) => match(e) ? [i + 1] : [])
const spec = (name: string): EnemySpec => ({ name, count: 1, hp: 1e9, spd: 1, level: 80, toughness: 10, weaknesses: ['Fire', 'Lightning'], atk: 800 })
const hit = (sim: Simulator, from: Unit, to: Unit, mult = 8, toughDmg = 0): number => sim.hit(from, to, { type: 'basic', mult, canCrit: false, toughDmg, label: 'sg probe' })

const mk = (): { sim: Simulator; ally: Unit; enemy: Unit } => {
  const sim = prepareBattle({ cycles: 3, seed: 7, log: { debug: 5 }, team: [{ kitId: 'hook' }], enemy: spec('Planeshred Claws') })
  return {
    sim,
    ally: sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!,
    enemy: sim.roster.find(u => u.name === 'Planeshred Claws')!,
  }
}

const has = (sim: Simulator, u: Unit, id: string): boolean => sim.hasBuff(u, id)

export default function (): Case[] {
  const cases: Case[] = []

  const mechanics = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Safeguard'] as { text: string; tables: Array<Array<Record<string, string>>> }
  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Safeguard.md'), 'utf8')
  const carriers = ['Memory Zone Meme "Heartbreaker"', 'Memory Zone Meme "Shell of Faded Rage"']
  const mobs = readFileSync(join(REPO_ROOT, 'src/core/enemy/mob-profiles.ts'), 'utf8')
  const elites = readFileSync(join(REPO_ROOT, 'src/core/enemy/profiles.ts'), 'utf8')
  const carriersOk = carriers.every(n => mechanics.text.includes(n) && (n.includes('Heartbreaker') ? mobs.includes(n) : elites.includes(n)))
  cases.push(raw('P1.39.DATA.001 — Safeguard canon lists statuses and carriers',
    mechanics.text.includes('DMG taken decreases') && mechanics.text.includes('DMG taken increases') &&
    mechanics.tables[1]?.[0]?.Description?.includes('50%') === true &&
    mechanics.tables[1]?.[1]?.Description?.includes('100%') === true &&
    docs.includes('recovers from being Weakness Broken') && carriersOk,
    `tables=${mechanics.tables.length} carriers=${carriersOk}`))

  cases.push(...(() => {
    const { sim, ally, enemy } = mk()
    const intact = hit(sim, ally, enemy)
    sim.removeBuff(enemy, 'safeguardMit')
    const plain = hit(sim, ally, enemy)
    const ratio = plain > 0 ? intact / plain : 0
    return [
      t.eq('P1.39.DMG.001 — Safeguard mitigation ratio is 0.4', Number(ratio.toFixed(3)), 0.4),
      raw('P1.39.DMG.001 — mitigation reaches the shared damage pipeline', intact > 0 && plain > intact, `intact=${intact} plain=${plain} ratio=${ratio.toFixed(3)}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, enemy } = mk()
    hit(sim, ally, enemy, 8, 100)
    const withVuln = hit(sim, ally, enemy)
    sim.removeBuff(enemy, 'safeguardBroken')
    const noVuln = hit(sim, ally, enemy)
    const ratio = noVuln > 0 ? withVuln / noVuln : 0
    return [
      raw('P1.39.DMG.002 — Safeguard Broken applies +50% through shared pipeline', Math.abs(ratio - 1.5) < 0.02, `vuln=${withVuln} plain=${noVuln} ratio=${ratio.toFixed(3)}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, enemy } = mk()
    hit(sim, ally, enemy, 8, 100)
    const broken = enemy.buffs.find(b => b.id === 'safeguardBroken')
      const applied = evIds(sim, e => e.type === 'DEBUFF_APPLIED' && e.payload?.id === 'safeguardBroken')
    const delayed = evIds(sim, e => e.type === 'ACTION_DELAY' && e.targetId === enemy.id)
    const shatter = sim.logLines.filter(l => l.includes('Safeguard shatters')).length
    return [
      raw('P1.39.LIFE.001 — break removes mitigation and installs vulnerability',
        !has(sim, enemy, 'safeguardMit') && broken?.mods?.some(m => m.stat === 'vulnAll' && Math.abs(m.value - 0.5) < 1e-9) === true,
        `mit=${has(sim, enemy, 'safeguardMit')} vuln=${broken?.mods?.[0]?.value ?? 'none'}`),
      raw('P1.39.LIFE.001 — break transition events are observable',
        applied.length > 0 && delayed.length > 0 && shatter > 0,
          `DEBUFF_APPLIED=${applied.join('|')} ACTION_DELAY=${delayed.join('|')} shatter=${shatter}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, enemy } = mk()
    hit(sim, ally, enemy, 8, 100)
    const beforeRecovery = has(sim, enemy, 'safeguardBroken')
    sim.turnPrologue(enemy)
    const restored = has(sim, enemy, 'safeguardMit')
    const cleared = !has(sim, enemy, 'safeguardBroken')
    const flagCleared = sim.rt(enemy).safeguardBroken === false
    hit(sim, ally, enemy, 8, 100)
    const rebroken = has(sim, enemy, 'safeguardBroken')
    const delays = evIds(sim, e => e.type === 'ACTION_DELAY' && e.targetId === enemy.id)
    return [
      raw('P1.39.LIFE.002 — recovery clears broken state and restores Safeguard',
        beforeRecovery && restored && cleared && flagCleared,
        `before=${beforeRecovery} restored=${restored} cleared=${cleared} flag=${String(sim.rt(enemy).safeguardBroken)}`),
      raw('P1.39.LIFE.002 — restored Safeguard can shatter again after recovery', rebroken && delays.length >= 2, `rebroken=${rebroken} delays=${delays.join('|')}`),
    ]
  })())

  cases.push(...(() => {
    registerEnemyDefense('Planeshred Claws', { links: [{ relationship: 'DAMAGE_REDIRECT', target: 'Redirect Sink', damageRouting: 'redirect_to' }] })
    const sim = prepareBattle({ cycles: 3, seed: 7, log: { debug: 5 }, team: [{ kitId: 'hook' }], enemy: spec('Planeshred Claws'), enemyWaves: [[spec('Planeshred Claws'), spec('Redirect Sink')]] })
    const ally = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
    const src = sim.roster.find(u => u.name === 'Planeshred Claws')!
    const sink = sim.roster.find(u => u.name === 'Redirect Sink')!
    const preSrc = src.hp
    const preSink = sink.hp
    const incoming = hit(sim, ally, src)
    const redirects = evIds(sim, e => e.type === 'HP_REDIRECT' && e.payload?.by === 'redirect_to')
    const redirect = evOf(sim).find(e => e.type === 'HP_REDIRECT' && e.payload?.by === 'redirect_to')
    const applied = Number(redirect?.payload?.applied ?? -1)
    const loss = preSink - sink.hp
    unregisterEnemyDefense('Planeshred Claws')
    return [
      raw('P1.39.EXEC.001 — redirect leaves Safeguard source HP untouched', src.hp === preSrc, `${preSrc} -> ${src.hp}`),
      t.eq('P1.39.EXEC.001 — HP_REDIRECT applied equals recipient HP loss', applied, loss),
      raw('P1.39.EXEC.001 — redirection emits one routed event with resolved amount',
        redirects.length === 1 && applied === incoming && applied > 0,
        `HP_REDIRECT=${redirects.join('|')} incoming=${incoming} applied=${applied}`),
    ]
  })())

  return cases
}
