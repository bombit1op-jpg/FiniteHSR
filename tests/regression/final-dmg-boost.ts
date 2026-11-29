/**
 * P1.29 Final DMG Boost: pins the doc-defined character-only stat, its raw sources, and the
 * final post-pool multiplier across normal, Elation, DoT, Break and Super Break paths. Final
 * composes multiplicatively with DMG Boost; the only kit source writing the stat is Anaxa E6.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import {
  computeBreakDamage, computeDotDamage, dealDamage, dealElationDamage, traceDamage,
  type DmgTrace,
} from '../../src/core/combat/DamageCalculator'
import type { Buff } from '../../src/core/effects/Buff'
import type { Unit } from '../../src/core/entities/Unit'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
type Path = 'normal' | 'elation' | 'dot' | 'break'

const ratioOk = (base: number, actual: number, expected: number): boolean =>
  base > 0 && Number.isFinite(actual) && Math.abs(actual / base - expected) < 0.002

const buffs = (mods: Mods): Buff[] => mods.map(([stat, value], i) => ({
  id: `p29_${i}`, name: `p29_${i}`, turns: Infinity,
  mods: [{ stat: stat as never, value }],
}) as unknown as Buff)

function mkUnit(side: 'ally' | 'enemy', mods: Mods = [], maxToughness = 0): Unit {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem: 'Wind',
    base: { level: side === 'ally' ? 80 : 95, hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0, buffs: buffs(mods), dots: [],
    toughness: 0, maxToughness, broken: false, weaknesses: [], res: { Wind: 0 },
  } as unknown as Unit
}

function damageOf(path: Path, mods: Mods): number {
  const a = mkUnit('ally', mods)
  const e = mkUnit('enemy', [], 0)
  const ctx = { attacker: a, target: e, elem: 'Wind' as const, statValue: 100_000, mult: 1, canCrit: false }
  if (path === 'normal') return dealDamage({ ...ctx, type: 'skill' }, () => 0).dmg
  if (path === 'elation') return dealElationDamage({ ...ctx, type: 'elation' }, () => 0).dmg
  if (path === 'dot') return computeDotDamage(a, e, { kind: 'Burn', elem: 'Wind', baseDmg: 100_000, turns: 2 })
  return computeBreakDamage({ attacker: a, target: e, elem: 'Wind', kind: 'break' })
}

interface SourceProbe {
  sim: ReturnType<typeof prepareBattle>
  unit: Unit
  finals: Buff[]
}

function sourceProbe(kitId: string, eidolon: number): SourceProbe {
  const sim = prepareBattle({
    cycles: 1, seed: 7, log: { debug: 5 },
    team: [{
      kitId, name: `P29 ${kitId}`, level: 80, eidolon, traces: false, path: 'Erudition',
      stats: { hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0, critDmg: 0.5 },
    }],
    enemy: mob({ hp: 1e9, level: 95, res: {}, toughness: 0, toughnessBars: [] }),
  })
  sim.initBattle()
  const unit = sim.roster.find(u => u.kitId === kitId)!
  return { sim, unit, finals: unit.buffs.filter(b => b.mods.some(m => m.stat === 'finalDmgBoost')) }
}

function superProbe(withFinal: boolean) {
  const { sim, unit } = sourceProbe('kafka', 0)
  const target = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  target.broken = true
  if (withFinal) sim.addBuff(unit, {
    id: 'p29_sb_final', name: 'Probe Final', turns: 99,
    mods: [{ stat: 'finalDmgBoost', value: 0.3 }],
  })
  const before = target.hp
  sim.superBreak(unit, target, 60, 1)
  const event = sim.logger.events.find(e => e.type === 'SUPERBREAK') as
    | { eventId: number; sourceId?: string; targetId?: string; payload?: Record<string, unknown> }
    | undefined
  return { amount: before - target.hp, event, sourceId: unit.id, targetId: target.id }
}

type Rank = { desc: string; param_list: number[] }
type Char = { name: string; ranks: Record<string, Rank> }

export default function (): Case[] {
  const cases: Case[] = []
  const doc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Final DMG Boost.md'), 'utf8')
  const guide = readFileSync(join(REPO_ROOT, 'reference/total_guide.txt'), 'utf8')
  const endgame = readFileSync(join(REPO_ROOT, 'hsr-data/endgame.json'), 'utf8')
  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as Char[]
  const anaxa = chars.find(c => c.name === 'Anaxa')!
  const nova = chars.find(c => c.name === 'Himeko • Nova')!
  const anaxa6 = Object.values(anaxa.ranks)[5]!
  const nova2 = Object.values(nova.ranks)[1]!

  cases.push(t.ok('P1.29.DATA.001 — Final DMG Boost canon and raw sources',
    doc.includes('Final DMG Boost is a character-only stat') &&
    doc.includes('increasing outgoing DMG by a percentage') &&
    doc.includes('It is separate from other multipliers') &&
    guide.includes('finalDmgBoost is a distinct post-pool modifier') &&
    anaxa6.desc.includes('DMG dealt by Anaxa is 130%') && anaxa6.param_list[0] === 1.3 &&
    nova2.desc.includes('Ultimate and Assist Skill becomes 130%') && nova2.param_list.includes(1.3) &&
    endgame.includes('more final DMG') && endgame.includes('cannot take CRIT hits'),
    `anaxa=${JSON.stringify(anaxa6.param_list)} nova=${JSON.stringify(nova2.param_list)}`))

  const anaxa6Probe = sourceProbe('anaxa', 6)
  const anaxa5Probe = sourceProbe('anaxa', 5)
  const nova2Probe = sourceProbe('himeko_nova', 2)
  cases.push(t.eq('P1.29.STAT.001 — Anaxa E6 writes finalDmgBoost 0.30',
    anaxa6Probe.finals[0]?.mods[0]?.value ?? -1, 0.3))
  cases.push(t.eq('P1.29.STAT.001 — Anaxa E5 has no finalDmgBoost source', anaxa5Probe.finals.length, 0))
  cases.push(t.eq('P1.29.STAT.001 — Himeko Nova E2 has no finalDmgBoost buff', nova2Probe.finals.length, 0))

  const base = damageOf('normal', [])
  const boosted = damageOf('normal', [['dmgAll', 0.5]])
  const withFinal = damageOf('normal', [['dmgAll', 0.5], ['finalDmgBoost', 0.3]])
  const additive = damageOf('normal', [['dmgAll', 0.8]])
  cases.push(t.ok('P1.29.EXEC.001 — normal hit applies final ×1.3 after DMG Boost',
    ratioOk(base, withFinal, 1.95) && ratioOk(boosted, withFinal, 1.3),
    `base=${base} boost=${boosted} final=${withFinal}`))
  cases.push(t.ok('P1.29.EXEC.001 — final is not folded into additive DMG Boost pool',
    withFinal !== additive && ratioOk(boosted, withFinal, 1.3),
    `final=${withFinal} additive=${additive}`))

  const paths: Array<[string, Path]> = [
    ['normal', 'normal'], ['Elation', 'elation'], ['DoT', 'dot'], ['Break', 'break'],
  ]
  for (const [label, path] of paths) {
    const plain = damageOf(path, [])
    const final = damageOf(path, [['finalDmgBoost', 0.3]])
    cases.push(t.ok(`P1.29.EXEC.002 — ${label} path applies final ×1.3`,
      ratioOk(plain, final, 1.3), `${plain} -> ${final}`))
  }

  const sb0 = superProbe(false)
  const sb1 = superProbe(true)
  cases.push(t.ok('P1.29.EXEC.003 — Super Break applies final ×1.3',
    ratioOk(sb0.amount, sb1.amount, 1.3), `${sb0.amount} -> ${sb1.amount}`))
  cases.push(t.eq('P1.29.LOG.001 — SUPERBREAK event amount matches HP loss',
    Number(sb1.event?.payload?.amount ?? -1), sb1.amount))
  cases.push(t.ok('P1.29.LOG.001 — SUPERBREAK event keeps stable source and target ids',
    Number(sb1.event?.eventId ?? 0) > 0 &&
    sb1.event?.sourceId === sb1.sourceId && sb1.event?.targetId === sb1.targetId,
    `event=${JSON.stringify({ id: sb1.event?.eventId, sourceId: sb1.event?.sourceId, targetId: sb1.event?.targetId })}`))

  const traces: DmgTrace[] = []
  const detach = traceDamage(traces)
  const traceAttacker = mkUnit('ally', [['dmgAll', 0.5], ['finalDmgBoost', 0.3]])
  const traceTarget = mkUnit('enemy')
  const traced = dealDamage({
    attacker: traceAttacker, target: traceTarget, elem: 'Wind', type: 'skill',
    statValue: 100_000, mult: 1, canCrit: false,
  }, () => 0)
  detach()
  const tr = traces[traces.length - 1]
  cases.push(t.ok('P1.29.LOG.001 — damage trace records final contribution and ids',
    tr?.final === 0.3 && tr?.boost === 0.5 && tr?.dmg === traced.dmg &&
    tr?.whoId === traceAttacker.id && tr?.foeId === traceTarget.id,
    JSON.stringify({ final: tr?.final, boost: tr?.boost, dmg: tr?.dmg, dmgResult: traced.dmg })))

  return cases
}
