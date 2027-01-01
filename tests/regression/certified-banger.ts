/**
 * Pinned bug: Certified Banger skipped the battle-start 20-point grant, duration extensions
 * were scattered across kit hooks, and CB gain/expiry produced no structured resource events.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec, type TeamSpec } from '../../src/core/battle'
import { BattleEngine } from '../../src/core/battle/BattleEngine'
import { cbElationHit, punchlineMult } from '../../src/core/elation'
import { KITS } from '../../src/core/kits'
import type { Unit } from '../../src/core/entities/Unit'
import { Simulator } from '../../src/core/simulator'
import { raw } from '../_helpers/battle'
import { t, REPO_ROOT, type Case } from '../suites'

type Ev = { type: string; payload?: Record<string, unknown> }
type CB = { pts: number; turns: number }

const events = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const enemy = (): EnemySpec => ({ name: 'CB Target', count: 1, hp: 1_000_000, spd: 1, level: 95, toughness: 60, weaknesses: ['Physical'], atk: 800 })
const started = (team: TeamSpec[]): Simulator => {
  const sim = prepareBattle({ cycles: 3, seed: 7, log: { debug: 5 }, team, enemy: enemy() })
  new BattleEngine(sim).initBattle()
  return sim
}
const unit = (sim: Simulator, kitId: string): Unit => sim.roster.find(u => u.side === 'ally' && u.kind === 'char' && u.kitId === kitId)!
const stacks = (sim: Simulator, u: Unit): CB[] => (sim.rt(u).cbStacks ?? []) as CB[]

export default function (): Case[] {
  const cases: Case[] = []

  const mechanics = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Certified Banger'] as { text: string; tables: unknown[][] }
  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Certified Banger.md'), 'utf8')
  cases.push(raw('P1.10.DATA.001 — raw Certified Banger rules',
    mechanics.text.includes('lasting for 2 turns') &&
    mechanics.text.includes('Punchline points taken into account for multiple "Certified Banger" states are combined for the calculation.') &&
    mechanics.text.includes('The duration of each "Certified Banger" state is tracked independently.') &&
    mechanics.text.includes('all Elation characters gain 20 Certified Banger points when entering battle') &&
    mechanics.tables.length >= 4,
    `tables=${mechanics.tables.length}`))
  cases.push(raw('P1.10.DATA.001 — raw Punchline Multiplier formula',
    docs.includes('Punchline Multiplier=1+ Certified Banger× 5') && docs.includes('Certified Banger+240'),
    `docs=${docs.length}`))
  cases.push(t.near('P1.10.DATA.001 — multiplier at 240 CB', punchlineMult(240), 3.5, 1e-12))
  cases.push(t.ok('P1.10.DATA.001 — multiplier has no hard cap', punchlineMult(100_000) > punchlineMult(1_000), `${punchlineMult(1_000)} -> ${punchlineMult(100_000)}`))

  const start = started([
    { kitId: 'yao_guang', stats: { spd: 130 } },
    { kitId: 'aventurine_waveflair', stats: { spd: 120 } },
    { kitId: 'gepard', stats: { spd: 100 } },
  ])
  const yao = unit(start, 'yao_guang')
  const aw = unit(start, 'aventurine_waveflair')
  const gepard = unit(start, 'gepard')
  cases.push(t.eq('P1.10.EXEC.001 — entering battle grants 20 CB to Elation characters', start.cbOf(yao), 20))
  cases.push(t.eq('P1.10.EXEC.001 — entering battle grants no CB to non-Elation allies', start.cbOf(gepard), 0))
  cases.push(t.eq('P1.10.LIFE.001 — Yao Guang extends every CB gain to 3 turns', stacks(start, yao)[0]?.turns ?? -1, 3))
  cases.push(t.eq('P1.10.LIFE.001 — Aventurine Waveflair extends every CB gain to 3 turns', stacks(start, aw)[0]?.turns ?? -1, 3))

  const life = started([{ kitId: 'yao_guang', stats: { spd: 130 } }])
  const lifeYao = unit(life, 'yao_guang')
  life.endTick(lifeYao)
  life.endTick(lifeYao)
  cases.push(t.eq('P1.10.LIFE.001 — 3-turn CB survives two holder end ticks', life.cbOf(lifeYao), 20))
  life.endTick(lifeYao)
  cases.push(t.eq('P1.10.LIFE.001 — 3-turn CB expires on third holder end tick', life.cbOf(lifeYao), 0))

  const independent = started([{ kitId: 'gepard', stats: { spd: 100 } }])
  const holder = unit(independent, 'gepard')
  independent.addCb(holder, 10)
  independent.addCb(holder, 20)
  independent.endTick(holder)
  cases.push(t.eq('P1.10.EXEC.002 — independent CB stacks keep each duration', JSON.stringify(stacks(independent, holder)), JSON.stringify([{ pts: 10, turns: 1 }, { pts: 20, turns: 1 }])))
  cases.push(t.eq('P1.10.EXEC.002 — CB total sums all cached states', independent.cbOf(holder), 30))
  independent.endTick(holder)
  cases.push(t.eq('P1.10.EXEC.002 — expired CB stacks stop contributing', independent.cbOf(holder), 0))

  const dmg = started([{ kitId: 'yao_guang', stats: { spd: 130 } }])
  const dmgYao = unit(dmg, 'yao_guang')
  const target = dmg.roster.find(u => u.side === 'enemy')!
  const mult = (pts: number, pool: number): number => {
    dmg.rt(dmgYao).cbStacks = []
    dmg.state.setPunchline(pool)
    dmg.addCb(dmgYao, pts)
    const from = events(dmg).length
    cbElationHit(dmg, dmgYao, target, 1, 'CB Probe', 'Physical')
    return Number(events(dmg).slice(from).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'CB Probe')?.payload?.mult ?? NaN)
  }
  dmg.rt(dmgYao).cbStacks = []
  dmg.state.setPunchline(1_000)
  const gated = cbElationHit(dmg, dmgYao, target, 1, 'CB Gated', 'Physical')
  const m20 = mult(20, 0)
  const m20Shared = mult(20, 1_000)
  const m40 = mult(40, 0)
  cases.push(t.eq('P1.10.DMG.001 — CB-gated Elation DMG deals nothing without CB', gated, 0))
  cases.push(t.near('P1.10.DMG.001 — CB-produced DMG uses summed CB multiplier', m40 / m20, punchlineMult(40) / punchlineMult(20), 1e-9))
  cases.push(t.eq('P1.10.DMG.001 — CB-produced DMG ignores shared Punchline pool', m20Shared, m20))

  const logSim = started([{ kitId: 'gepard', stats: { spd: 100 } }])
  const logHolder = unit(logSim, 'gepard')
  logSim.addCb(logHolder, 25)
  logSim.endTick(logHolder)
  logSim.endTick(logHolder)
  const cbEvents = events(logSim).filter(e => e.type === 'RESOURCE_CHANGED')
  const gain = cbEvents.find(e => e.payload?.action === 'gain')
  const expire = cbEvents.find(e => e.payload?.action === 'expire')
  cases.push(raw('P1.10.LOG.001 — CB gain emits RESOURCE_CHANGED with resource payload',
    gain?.payload?.resource === 'Certified Banger' && Number(gain.payload?.amount) === 25 && Number(gain.payload?.turns) === 2,
    `gain=${JSON.stringify(gain?.payload)}`))
  cases.push(raw('P1.10.LOG.001 — CB expiry emits RESOURCE_CHANGED with resource payload',
    expire?.payload?.resource === 'Certified Banger' && Number(expire.payload?.amount) === 25 && Number(expire.payload?.total) === 0,
    `expire=${JSON.stringify(expire?.payload)}`))

  const gates = new Simulator({ cycles: 1, seed: 1 })
  for (const k of KITS) gates.kits.set(k.id, k)
  cases.push(t.ok('P1.10.EXEC.002 - resource gate exposes cbOf and addCb API', gates.cbOf(unit(started([{ kitId: 'gepard' }]), 'gepard')) === 0 && typeof gates.addCb === 'function', 'api'))

  const intSim = started([{ kitId: 'sparxie' }])
  const intUnit = unit(intSim, 'sparxie')
  intSim.rt(intUnit).cbStacks = []
  intSim.addCb(intUnit, 4.7)
  intSim.addCb(intUnit, 1.2)
  cases.push(t.ok('P1.10.RES.003 - CB grants round to integer points', stacks(intSim, intUnit).every(s => Number.isInteger(s.pts)), stacks(intSim, intUnit).map(s => s.pts).join(',')))
  cases.push(t.ok('P1.10.RES.003 - CB total stays integral', Number.isInteger(intSim.cbOf(intUnit)) && intSim.cbOf(intUnit) === 6, String(intSim.cbOf(intUnit))))

  return cases
}
