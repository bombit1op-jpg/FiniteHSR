/**
 * P1.14 Damage: re-derives the full wiki/JSON formula on real Simulator hits, not hand-made units.
 * It pins canonical stage order, Base DMG inputs, event IDs, every DAMAGE_CALCULATED stage field,
 * intact-vs-broken positioning, and the product rule for stacked mitigation sources. Raw order is
 * Base × Original × CRIT × Boost × Weaken × DEF × RES × Vulnerability × Mitigation × Broken;
 * engine extensions (finalDmgBoost) are recorded explicitly, not mistaken for a raw stage.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import type { DmgTrace } from '../../src/core/combat/DamageCalculator'
import { mitigationMult } from '../../src/core/combat/StatResolver'
import type { Unit } from '../../src/core/entities/Unit'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
type Ev = { eventId: number; type: string; sourceId?: string; targetId?: string; payload: Record<string, unknown> }

interface ProbeOpts {
  mult?: number
  flat?: number
  crit?: boolean
  critDmg?: number
  toughness?: number
  broken?: boolean
  allyMods?: Mods
  enemyMods?: Mods
}

interface Probe {
  sim: ReturnType<typeof prepareBattle>
  a: Unit
  e: Unit
  trace: DmgTrace
  events: Ev[]
  start: Ev
  calc: Ev
  dealt: Ev
  end: Ev
}

function probe(opts: ProbeOpts = {}): Probe {
  const toughness = opts.toughness ?? 0
  const manualMods: BattleSetup['manualMods'] = [
    ...(opts.allyMods ?? []).map(([stat, value]) => ({ side: 'ally' as const, stat, value })),
    ...(opts.enemyMods ?? []).map(([stat, value]) => ({ side: 'enemy' as const, stat, value })),
  ]
  const setup: BattleSetup = {
    team: [{ kitId: 'danheng', name: 'Damage Probe', level: 80, traces: false, eidolon: 0,
      stats: { atk: 1000, critRate: 0, critDmg: opts.critDmg ?? 0.5 } }],
    enemy: mob({ hp: 1e9, level: 95, res: { Wind: 0.2 }, toughness,
      toughnessBars: toughness > 0 ? [toughness] : [] }),
    cycles: 1, seed: 7, manualMods, log: { debug: 6 },
  }
  const sim = prepareBattle(setup)
  const a = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  const e = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  if (opts.broken) e.broken = true
  sim.hit(a, e, { type: 'skill', elem: 'Wind', mult: opts.mult ?? 1, flat: opts.flat ?? 0,
    canCrit: !!opts.crit, forceCrit: !!opts.crit, label: 'P1.14 probe' })
  const events = sim.logger.events as unknown as Ev[]
  const start = events.find(v => v.type === 'HIT_START')!
  const calc = events.find(v => v.type === 'DAMAGE_CALCULATED')!
  const dealt = events.find(v => v.type === 'DAMAGE_DEALT')!
  const end = events.find(v => v.type === 'HIT_END')!
  return { sim, a, e, trace: sim.logger.damage[0]!, events, start, calc, dealt, end }
}

function rawChain(t: DmgTrace): number {
  const base = t.stat * t.mult * t.vsBroken + t.flat
  const crit = t.crit ? 1 + t.critDmg + t.critBonus : 1
  const boost = t.noBoost ? 1 : 1 + t.boost
  const weaken = Math.max(0, 1 - t.weaken)
  const atkDef = 200 + 10 * t.atkLvl
  const foeDef = (200 + 10 * t.foeLvl) * Math.max(0, 1 - t.defPen)
  const def = atkDef / (foeDef + atkDef)
  const res = 1 - Math.min(0.9, Math.max(-1, t.res - t.resPen))
  const vuln = 1 + Math.min(2.5, Math.max(0, t.vuln))
  const mit = t.mitMult
  const broken = t.broken ? 1 : 0.9
  const final = 1 + t.final
  return Math.floor(base * crit * boost * weaken * def * res * vuln * mit * broken * final)
}

function ordered(text: string, stages: string[]): boolean {
  const pos = stages.map(s => text.indexOf(s))
  return pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1]!))
}

export default function (): Case[] {
  const stages = ['Base DMG', 'Original DMG Multiplier', 'CRIT Multiplier', 'DMG Boost Multiplier',
    'Weaken Multiplier', 'DEF Multiplier', 'RES Multiplier', 'Vulnerability Multiplier',
    'DMG Mitigation Multiplier', 'Broken Multiplier']
  const flat = (s: string): string => s.replace(/&#xd7;|&times;/g, '×').replace(/&#x2212;|−/g, '-').replace(/&#xa0;/g, ' ').replace(/\\/g, '').replace(/\s+/g, ' ')
  const md = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Damage.md'), 'utf8')
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as { Damage?: { text?: string } }
  const rawText = flat(raw.Damage?.text ?? '')
  const mdFormula = flat(md.split('\n').find(l => l.includes('DMG=')) ?? '')

  const source = readFileSync(join(REPO_ROOT, 'src/core/combat/DamageCalculator.ts'), 'utf8')
  const deal = source.slice(source.indexOf('export function dealDamage'), source.indexOf('/** Break DMG'))
  const stageVars = ['const baseDmg', 'let critMult', 'const boostM', 'const weakenM', 'const defM',
    'const resM', 'const vulnM', 'const mitM', 'const brokenM', 'const finalM']
  const stagePositions = stageVars.map(s => deal.indexOf(s))
  const product = 'baseDmg * critMult * boostM * weakenM * defM * resM * vulnM * mitM * brokenM * finalM'

  const full = probe({ mult: 2, flat: 250, crit: true,
    allyMods: [['boost:skill', 0.3], ['dmg:Wind', 0.1], ['dmgAll', 0.2], ['weaken', 0.15],
      ['resPenAll', 0.2], ['finalDmgBoost', 0.2], ['critDmg:skill', 0.25]],
    enemyMods: [['defIgnore', 0.4], ['vulnAll', 0.4], ['mitigation', 0.2]] })
  const intact = probe({ toughness: 60 })
  const broken = probe({ toughness: 60, broken: true })

  const stacked = {
    buffs: [
      { id: 'mit1', name: 'mit1', mods: [{ stat: 'mitigation', value: 0.3 }] },
      { id: 'mit2', name: 'mit2', mods: [{ stat: 'mitigation', value: 0.2 }] },
    ],
  } as unknown as Unit
  const keys = ['dmg', 'crit', 'stat', 'mult', 'critRate', 'boost', 'defPen', 'res', 'resPen',
    'vuln', 'mit', 'weaken', 'broken', 'noBoost', 'trace']
  const ids = [full.start.eventId, full.calc.eventId, full.dealt.eventId, full.end.eventId]

  return [
    t.ok('P1.14.DATA.001 raw wiki/JSON formula fixes the ten canonical stage positions and mitigation product',
      ordered(mdFormula, stages) && ordered(rawText, stages)
      && rawText.includes('DMG Mitigation Multiplier Total = ( 1 - DMG Mitigation 1 ) × ( 1 - DMG Mitigation 2 )')),
    t.ok('P1.14.STAT.001 real hit Base DMG inputs are the resolved stat and passed Ability Multiplier',
      Number(full.start.payload.statValue) === full.trace.stat
      && Number(full.dealt.payload.statValue) === full.trace.stat
      && Number(full.dealt.payload.mult) === full.trace.mult
      && full.dealt.payload.scaleStat === 'atk'),
    t.ok('P1.14.EXEC.001 dealDamage computes and multiplies stages in the canonical raw order',
      stagePositions.every((p, i) => p >= 0 && (i === 0 || p > stagePositions[i - 1]!))
      && deal.includes(product)),
    t.ok('P1.14.HIT.001 real hit ids order HIT_START → DAMAGE_CALCULATED → DAMAGE_DEALT → HIT_END',
      ids.every((v, i) => Number.isFinite(v) && (i === 0 || v > ids[i - 1]!))
      && full.start.sourceId === full.a.id && full.calc.targetId === full.e.id),
    t.near('P1.14.DMG.001 real stacked hit re-derives the full raw chain',
      Number(full.calc.payload.dmg), rawChain(full.trace), 0),
    t.near('P1.14.DMG.002 stacked mitigation uses (1-0.3)×(1-0.2), not 1-(0.3+0.2)',
      mitigationMult(stacked), 0.56, 1e-12),
    t.ok('P1.14.DMG.003 Broken Multiplier is 0.9 intact and 1.0 broken at the raw stage',
      intact.trace.broken === false && broken.trace.broken === true
      && Number(intact.calc.payload.dmg) === rawChain(intact.trace)
      && Number(broken.calc.payload.dmg) === rawChain(broken.trace)
      && broken.trace.dmg > intact.trace.dmg),
    t.ok('P1.14.LOG.001 DAMAGE_CALCULATED exposes stage inputs and links to the resolved mitigation trace',
      keys.every(k => k in full.calc.payload)
      && (full.dealt.payload.breakdown as Record<string, unknown> | undefined)?.mitMult === full.trace.mitMult
      && full.calc.sourceId === full.a.id && full.calc.targetId === full.e.id
      && full.sim.logger.damage[Number(full.calc.payload.trace) - 1] === full.trace),
  ]
}
