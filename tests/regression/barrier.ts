/**
 * P1.08 Barrier: pins raw nullification, DoT bypass, shield hull, damage redirect and HP intercept.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { absorbWithShields } from '../../src/core/combat/ShieldResolver'
import { ENEMY_BARRIER_BUFF_ID, registerEnemyDefense, unregisterEnemyDefense } from '../../src/core/enemy'
import type { Unit } from '../../src/core/entities/Unit'
import type { Simulator } from '../../src/core/simulator'
import { normalize } from '../../src/verification/TraceMatcher'
import { all, raw, type Ctx } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

const nodesOf = (sim: Simulator): Ctx => ({ nodes: normalize(sim.logger.events), sim, buffLog: sim.buffLog, logLines: sim.logLines } as unknown as Ctx)

const spec = (name: string): EnemySpec => ({
  name, count: 1, hp: 1e9, spd: 1, level: 80, toughness: 0, weaknesses: ['Fire', 'Lightning'], atk: 800,
})

const mk = (name = 'Test Vessel', waves?: EnemySpec[][]): { sim: Simulator; byName: (n: string) => Unit; ally: Unit; enemy: Unit } => {
  const sim = prepareBattle({ cycles: 3, seed: 7, log: { debug: 5 }, team: [{ kitId: 'march7th' }], enemy: spec(name), enemyWaves: waves })
  const byName = (n: string): Unit => {
    const u = sim.roster.find(x => x.name === n)
    if (!u) throw new Error(`unit ${n} not spawned`)
    return u
  }
  return { sim, byName, ally: sim.roster.find(x => x.side === 'ally' && x.kind === 'char')!, enemy: byName(name) }
}

const grantBarrier = (sim: Simulator, u: Unit): void => {
  sim.addBuff(u, { id: ENEMY_BARRIER_BUFF_ID, name: 'Barrier', mods: [], turns: Infinity, barrier: true })
}

const hit = (sim: Simulator, from: Unit, to: Unit): number => sim.hit(from, to, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0 })

export default function (): Case[] {
  const cases: Case[] = []

  const mechanics = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Barrier'] as { text: string; tables: unknown[][] }
  const enemies = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/enemies.json'), 'utf8')) as Array<{ title?: string; skills?: Array<{ description?: string }> }>
  const doc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Barrier.md'), 'utf8')
  const carriers = ['The Shield', 'Automaton Beetle', 'Gepard (Boss)', 'Gepard (Illusion)']
  const carriersOk = carriers.every(n => enemies.some(e => e.title?.replace(/^"|"$/g, '') === n && JSON.stringify(e.skills ?? []).includes('Barrier')))
  cases.push(raw('P1.08.DATA.001 — Barrier nullifies non-DoT DMG and lists carriers',
    mechanics.text.includes('Nullifies all DMG received except for DoT') && doc.includes('exception of DoT triggers') &&
    mechanics.tables.length >= 4 && carriersOk,
    `tables=${mechanics.tables.length} carriers=${carriersOk}`))

  cases.push(...(() => {
    const { sim, ally, enemy } = mk()
    grantBarrier(sim, enemy)
    const pre = enemy.hp
    const incoming = hit(sim, ally, enemy)
    const ev = all(nodesOf(sim), 'HP_INTERCEPT').find(n => n.payload?.reason === 'barrier')
    return [
      raw('P1.08.EXEC.001 — Barrier nullifies incoming attack HP damage', pre - enemy.hp === 0, `loss=${pre - enemy.hp} incoming=${incoming}`),
      t.eq('P1.08.EXEC.001 — Barrier intercept amount equals raw hit', Number(ev?.payload?.amount ?? -1), incoming),
      raw('P1.08.EXEC.001 — Barrier is consumed after attack resolves', !sim.hasBuff(enemy, ENEMY_BARRIER_BUFF_ID), `buffs=${enemy.buffs.map(b => b.id).join(',')}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, enemy } = mk()
    grantBarrier(sim, enemy)
    const pre = enemy.hp
    sim.applyDot(enemy, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 5000, sourceUnit: ally })
    sim.turnPrologue(enemy)
    return [
      raw('P1.08.EXEC.002 — DoT bypasses Barrier', pre - enemy.hp > 0, `loss=${pre - enemy.hp}`),
      raw('P1.08.EXEC.002 — Barrier survives DoT tick', sim.hasBuff(enemy, ENEMY_BARRIER_BUFF_ID), `buffs=${enemy.buffs.map(b => b.id).join(',')}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally } = mk()
    sim.addBuff(ally, { id: 'probe_shield', name: 'Probe Shield', mods: [], turns: 2, shield: 100 })
    const left = absorbWithShields(sim, ally, 150)
    const c = nodesOf(sim)
    return [
      t.eq('P1.08.EXEC.003 — shield overflow reaches HP', left, 50),
      t.eq('P1.08.EXEC.003 — shield reports absorbed amount', Number(all(c, 'SHIELD_ABSORBED')[0]?.payload?.amount ?? -1), 100),
      raw('P1.08.EXEC.003 — emptied shield emits SHIELD_BROKEN', all(c, 'SHIELD_BROKEN').some(n => n.payload?.id === 'probe_shield'), `broken=${all(c, 'SHIELD_BROKEN').length}`),
    ]
  })())

  cases.push(...(() => {
    registerEnemyDefense('Barrier Redirect', { links: [{ relationship: 'DAMAGE_REDIRECT', target: 'Barrier Sink', damageRouting: 'redirect_to' }] })
    const { sim, ally, byName } = mk('Barrier Redirect', [[spec('Barrier Redirect'), spec('Barrier Sink')]])
    const src = byName('Barrier Redirect')
    const sink = byName('Barrier Sink')
    const preSrc = src.hp
    const preSink = sink.hp
    hit(sim, ally, src)
    const ev = all(nodesOf(sim), 'HP_REDIRECT').find(n => n.payload?.by === 'redirect_to')
    unregisterEnemyDefense('Barrier Redirect')
    return [
      raw('P1.08.EXEC.004 — redirect leaves source HP untouched', src.hp === preSrc, `${preSrc} -> ${src.hp}`),
      raw('P1.08.EXEC.004 — redirect moves damage to sink', sink.hp < preSink, `${preSink} -> ${sink.hp}`),
      t.eq('P1.08.EXEC.004 — HP_REDIRECT carries applied amount', Number(ev?.payload?.applied ?? -1), preSink - sink.hp),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally } = mk()
    const fn = (_u: Unit, dmg: number): number => Math.min(40, dmg)
    sim.addLossInterceptor(fn, 'intercept')
    const absorbed = sim.interceptLoss(ally, 100, 'attack')
    const ev = all(nodesOf(sim), 'HP_INTERCEPT').find(n => n.payload?.by === 'interceptor')
    return [
      t.eq('P1.08.LOG.001 — HP loss interceptor returns absorbed amount', absorbed, 40),
      t.eq('P1.08.LOG.001 — HP_INTERCEPT reports interceptor amount', Number(ev?.payload?.amount ?? -1), 40),
      raw('P1.08.LOG.001 — interceptor payload exposes remaining damage', Number(ev?.payload?.remaining ?? -1) === 60, `remaining=${String(ev?.payload?.remaining)}`),
    ]
  })())

  return cases
}
