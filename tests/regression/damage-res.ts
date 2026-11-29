/**
 * P1.15 Damage RES: pins the raw wiki/JSON formula and both sides of the RES stage. Attacker
 * `resPenAll`/`resPen:<elem>` and target `resAll`/`resRed:<elem>` resolve into one effective RES
 * clamped to [-1, 0.9]; `DmgTrace.resMult` records that resolved multiplier. The debug breakdown
 * must display it instead of recomputing `base - pen` and silently dropping target-side changes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import type { DmgTrace } from '../../src/core/combat/DamageCalculator'
import type { Elem, Unit } from '../../src/core/entities/Unit'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
type Ev = { eventId: number; type: string; sourceId?: string; targetId?: string; payload: Record<string, unknown> }

interface ProbeOpts {
  allyMods?: Mods
  enemyMods?: Mods
  res?: Partial<Record<Elem, number>>
  elem?: Elem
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
  const manualMods: BattleSetup['manualMods'] = [
    ...(opts.allyMods ?? []).map(([stat, value]) => ({ side: 'ally' as const, stat, value })),
    ...(opts.enemyMods ?? []).map(([stat, value]) => ({ side: 'enemy' as const, stat, value })),
  ]
  const setup: BattleSetup = {
    team: [{ kitId: 'danheng', name: 'RES Probe', level: 80, traces: false, eidolon: 0,
      stats: { atk: 1000, critRate: 0, critDmg: 0.5 } }],
    enemy: mob({ hp: 1e9, level: 95, res: opts.res ?? { Wind: 0.2, Fire: 0.4 },
      toughness: 0, toughnessBars: [] }),
    cycles: 1, seed: 7, manualMods, log: { debug: 6 },
  }
  const sim = prepareBattle(setup)
  const a = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  const e = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  sim.hit(a, e, { type: 'skill', elem: opts.elem ?? 'Wind', mult: 1, flat: 0,
    canCrit: false, label: 'P1.15 probe' })
  const events = sim.logger.events as unknown as Ev[]
  return {
    sim, a, e, trace: sim.logger.damage[0]!, events,
    start: events.find(v => v.type === 'HIT_START')!,
    calc: events.find(v => v.type === 'DAMAGE_CALCULATED')!,
    dealt: events.find(v => v.type === 'DAMAGE_DEALT')!,
    end: events.find(v => v.type === 'HIT_END')!,
  }
}

function rawChain(t: DmgTrace): number {
  const base = t.stat * t.mult * t.vsBroken + t.flat
  const crit = t.crit ? 1 + t.critDmg + t.critBonus : 1
  const boost = t.noBoost ? 1 : 1 + t.boost
  const weaken = Math.max(0, 1 - t.weaken)
  const atkDef = 200 + 10 * t.atkLvl
  const foeDef = (200 + 10 * t.foeLvl) * Math.max(0, 1 - t.defPen)
  const def = atkDef / (foeDef + atkDef)
  const vuln = 1 + Math.min(2.5, Math.max(0, t.vuln))
  const mit = t.mitMult
  const broken = t.broken ? 1 : 0.9
  const final = 1 + t.final
  return Math.floor(base * crit * boost * weaken * def * t.resMult * vuln * mit * broken * final)
}

const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9

const flat = (s: string): string => s
  .replace(/&#x2212;|−/g, '-')
  .replace(/&#xd7;|×/g, 'x')
  .replace(/&#xa0;|&nbsp;|\u00a0/g, ' ')
  .replace(/\\/g, '')
  .replace(/\s+/g, ' ')

const norm = (s: string): string => flat(s)
  .replace(/RES_Target/g, 'RES Target')
  .replace(/RES PEN_Attacker/g, 'RES PEN Attacker')
  .replace(/\(\s+/g, '(')
  .replace(/\s+\)/g, ')')

export default function (): Case[] {
  const mdDmg = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Damage.md'), 'utf8')
  const mdRes = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Damage RES.md'), 'utf8')
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text?: string }>
  const rawRes = raw['Damage RES']?.text ?? ''
  const formula = 'RES Multiplier = 1 - (RES Target - RES PEN Attacker)'
  const rangeRes = 'Damage RES ranges between -100% and 90%'
  const rangeMult = 'RES Multiplier ranges between 10% and 200%'

  const pStat = probe({ allyMods: [['resPenAll', 0.15], ['resPen:Wind', 0.25]],
    enemyMods: [['resAll', -0.3], ['resRed:Wind', 0.1]] })
  const pExec = probe({ allyMods: [['resPen:Wind', 0.2]], enemyMods: [['resAll', -0.1]] })
  const pCap = probe({ res: { Wind: 0.95 } })
  const pFloorPen = probe({ res: { Wind: 0.2 }, allyMods: [['resPenAll', 2]] })
  const pFloorRes = probe({ res: { Wind: -1.5 } })
  const pWind = probe()
  const pFire = probe({ elem: 'Fire' })
  const pRedWind = probe({ enemyMods: [['resRed:Wind', 0.2]] })
  const pRedWindFire = probe({ elem: 'Fire', enemyMods: [['resRed:Wind', 0.2]] })
  const pAllDownWind = probe({ enemyMods: [['resAll', -0.3]] })
  const pAllDownFire = probe({ elem: 'Fire', enemyMods: [['resAll', -0.3]] })
  const pAllUpWind = probe({ enemyMods: [['resAll', 0.3]] })
  const pBase = probe()
  const pAllyRes = probe({ allyMods: [['resAll', 0.9]] })
  const pEnemyPen = probe({ enemyMods: [['resPenAll', 2]] })
  const pAllyRed = probe({ allyMods: [['resRed:Wind', 0.9]] })
  const pEnemyElemPen = probe({ enemyMods: [['resPen:Wind', 2]] })
  const pMixed = probe({ res: { Wind: 0.8 },
    enemyMods: [['resAll', -0.2], ['resRed:Wind', 0.3]], allyMods: [['resPenAll', 0.9]] })
  const pExtreme = probe({ res: { Wind: 0.8 },
    enemyMods: [['resAll', -0.9], ['resRed:Wind', 0.9]], allyMods: [['resPenAll', 2]] })
  const pLog = probe({ allyMods: [['resPenAll', 0.15], ['resPen:Wind', 0.25]],
    enemyMods: [['resAll', -0.3], ['resRed:Wind', 0.1]] })

  const execIds = [pExec.start.eventId, pExec.calc.eventId, pExec.dealt.eventId, pExec.end.eventId]
  const elemCases: ReadonlyArray<readonly [Probe, number]> = [
    [pWind, 0.8], [pFire, 0.6], [pRedWind, 1], [pRedWindFire, 0.6],
    [pAllDownWind, 1.1], [pAllDownFire, 0.9], [pAllUpWind, 0.5],
  ]
  const logKeys = ['dmg', 'crit', 'stat', 'mult', 'critRate', 'boost', 'defPen', 'res', 'resPen',
    'vuln', 'mit', 'weaken', 'broken', 'noBoost', 'trace']
  const breakdown = pLog.dealt.payload.breakdown as Record<string, unknown> | undefined

  return [
    t.ok('P1.15.DATA.001 raw Damage RES text fixes formula and -100%/90% range',
      [norm(mdDmg), norm(mdRes), norm(rawRes)].every(s => s.includes(formula))
      && norm(mdRes).includes(rangeRes) && norm(rawRes).includes(rangeRes)
      && norm(mdRes).includes(rangeMult) && norm(rawRes).includes(rangeMult)),
    t.ok('P1.15.STAT.001 attacker pen and target RES mods resolve one clamped multiplier',
      near(pStat.trace.res, 0.2) && near(pStat.trace.resAll, -0.3)
      && near(pStat.trace.resRed, 0.1) && near(pStat.trace.resPen, 0.4)
      && near(pStat.trace.resMult, 1.6)
      && near(Number(pStat.calc.payload.res), 0.2)
      && near(Number(pStat.calc.payload.resPen), 0.4)
      && Number(pStat.calc.payload.dmg) === rawChain(pStat.trace)),
    t.ok('P1.15.EXEC.001 real RES hit keeps HIT_START → DAMAGE_CALCULATED → DAMAGE_DEALT → HIT_END',
      execIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > execIds[i - 1]!))
      && pExec.start.sourceId === pExec.a.id && pExec.calc.sourceId === pExec.a.id
      && pExec.calc.targetId === pExec.e.id && pExec.dealt.targetId === pExec.e.id
      && pExec.trace.dmg === Number(pExec.calc.payload.dmg)
      && Number(pExec.calc.payload.dmg) === rawChain(pExec.trace)),
    t.ok('P1.15.DMG.001 RES reduction caps at 90% and RES PEN floors at -100%',
      near(pCap.trace.resMult, 0.1) && pCap.trace.dmg === rawChain(pCap.trace)
      && near(pFloorPen.trace.resMult, 2) && pFloorPen.trace.dmg === rawChain(pFloorPen.trace)
      && near(pFloorRes.trace.resMult, 2) && pFloorRes.trace.dmg === rawChain(pFloorRes.trace)),
    t.ok('P1.15.DMG.002 element RES and signed all-type RES stay on the target',
      elemCases.every(([p, expected]) => near(p.trace.resMult, expected)
        && p.trace.dmg === rawChain(p.trace))),
    t.ok('P1.15.DMG.003 source-side RES stats never enter the target RES multiplier',
      near(pAllyRes.trace.resAll, 0) && near(pAllyRes.trace.resMult, pBase.trace.resMult)
      && pAllyRes.trace.dmg === pBase.trace.dmg
      && near(pEnemyPen.trace.resPen, 0) && near(pEnemyPen.trace.resMult, pBase.trace.resMult)
      && pEnemyPen.trace.dmg === pBase.trace.dmg
      && near(pAllyRed.trace.resRed, 0) && pAllyRed.trace.dmg === pBase.trace.dmg
      && near(pEnemyElemPen.trace.resPen, 0) && pEnemyElemPen.trace.dmg === pBase.trace.dmg),
    t.ok('P1.15.DMG.004 combined target/source modifiers obey the single shared clamp',
      near(pMixed.trace.resMult, 1.6) && pMixed.trace.dmg === rawChain(pMixed.trace)
      && near(pExtreme.trace.resMult, 2) && pExtreme.trace.dmg === rawChain(pExtreme.trace)),
    t.ok('P1.15.LOG.001 debug breakdown and trace expose resolved RES with both sides',
      pLog.sim.logger.damageBreakdown().includes('RES         = base 20% all -30% red 10% pen 40% -> 1.600')
      && near(Number(breakdown?.resAll), -0.3) && near(Number(breakdown?.resRed), 0.1)
      && near(Number(breakdown?.resMult), 1.6)
      && breakdown?.resAll === pLog.trace.resAll && breakdown?.resRed === pLog.trace.resRed
      && breakdown?.resMult === pLog.trace.resMult
      && logKeys.every(k => k in pLog.calc.payload)
      && !('resMult' in pLog.calc.payload)
      && pLog.sim.logger.damage[Number(pLog.calc.payload.trace) - 1] === pLog.trace),
  ]
}
