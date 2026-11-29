/**
 * P1.17 DEF: pins the wiki/JSON DEF formula and both sides of the DEF stage. Target
 * `defBonus`/`defRed`/`defIgnore` and attacker `defIgnore` join one modifier with a zero floor,
 * so DEF Multiplier reaches 1.0 when DEF is reduced or ignored to zero. Hit-local extra ignore
 * stacks with both sides; source-side ignore must not leak to another attacker.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import type { DmgTrace } from '../../src/core/combat/DamageCalculator'
import { defMultiplier } from '../../src/core/combat/StatResolver'
import type { Unit } from '../../src/core/entities/Unit'
import type { Mod } from '../../src/core/effects/Buff'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
type Ev = { eventId: number; type: string; sourceId?: string; targetId?: string; payload: Record<string, unknown> }
type HitSpec = { attacker: 'a' | 'b'; defIgnore?: number }

interface ProbeOpts {
  sourceMods?: Mods
  otherMods?: Mods
  enemyMods?: Mods
  hits?: HitSpec[]
}

interface Probe {
  sim: ReturnType<typeof prepareBattle>
  a: Unit
  b: Unit
  e: Unit
  traces: DmgTrace[]
  events: Ev[]
  starts: Ev[]
  calcs: Ev[]
  dealt: Ev[]
  ends: Ev[]
}

function probe(opts: ProbeOpts = {}): Probe {
  const hits = opts.hits ?? [{ attacker: 'a' }, { attacker: 'b' }]
  const setup: BattleSetup = {
    team: [
      { kitId: 'danheng', name: 'P17 Source', level: 80, traces: false, eidolon: 0,
        stats: { atk: 1000, critRate: 0, critDmg: 0.5 } },
      { kitId: 'danheng', name: 'P17 Other', level: 80, traces: false, eidolon: 0,
        stats: { atk: 1000, critRate: 0, critDmg: 0.5 } },
    ],
    enemy: mob({ hp: 1e9, level: 95, res: {}, toughness: 0, toughnessBars: [] }),
    cycles: 1, seed: 7,
    manualMods: (opts.enemyMods ?? []).map(([stat, value]) => ({ side: 'enemy' as const, stat, value })),
    log: { debug: 6 },
  }
  const sim = prepareBattle(setup)
  const a = sim.roster.find(u => u.name === 'P17 Source')!
  const b = sim.roster.find(u => u.name === 'P17 Other')!
  const e = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  const add = (u: Unit, id: string, mods: Mods): void => {
    if (mods.length) sim.addBuff(u, { id, name: id, mods: mods.map(([stat, value]) => ({ stat: stat as Mod['stat'], value })), turns: Infinity })
  }
  add(a, 'p17_source', opts.sourceMods ?? [])
  add(b, 'p17_other', opts.otherMods ?? [])
  for (const hit of hits) {
    sim.hit(hit.attacker === 'a' ? a : b, e, {
      type: 'skill', elem: 'Wind', mult: 1, flat: 0, canCrit: false,
      ...(hit.defIgnore === undefined ? {} : { defIgnore: hit.defIgnore }),
      label: 'P1.17 probe',
    })
  }
  const events = sim.logger.events as unknown as Ev[]
  return {
    sim, a, b, e, traces: sim.logger.damage.slice(), events,
    starts: events.filter(v => v.type === 'HIT_START'),
    calcs: events.filter(v => v.type === 'DAMAGE_CALCULATED'),
    dealt: events.filter(v => v.type === 'DAMAGE_DEALT'),
    ends: events.filter(v => v.type === 'HIT_END'),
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
  return Math.floor(base * crit * boost * weaken * def * t.resMult * (1 + Math.min(2.5, Math.max(0, t.vuln))) * t.mitMult * (t.broken ? 1 : 0.9) * (1 + t.final))
}

const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9
const expectedDefMult = (mod: number): number => 1000 / ((200 + 10 * 95) * Math.max(0, mod) + 1000)

const flat = (s: string): string => s
  .replace(/&#x2212;|−/g, '-')
  .replace(/&#xd7;|×/g, '×')
  .replace(/&#xa0;|&nbsp;|\u00a0/g, ' ')
  .replace(/\\/g, '')
  .replace(/\s+/g, ' ')

export default function (): Case[] {
  const md = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/DEF.md'), 'utf8'))
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text?: string }>
  const rawDef = flat(raw.DEF?.text ?? '')
  const formula = 'DEF Multiplier = 1 - ((DEF)/(DEF + 200 + 10 × Level_Attacker))'
  const cap = "When a unit's DEF becomes 0 due to DEF Reduction/Ignore, the DEF Multiplier will reach the cap of 100%."
  const total = 'Total DEF = Base DEF × (1 + % DEF Bonus - % DEF Reduction) + Additive DEF Bonus'
  const enemyMod = 'max0,1+%DEF Bonus-%DEF Reduction-%DEF Ignore'

  const pStat = probe({ sourceMods: [['defIgnore', 0.5]], enemyMods: [['defBonus', 0.2], ['defRed', 0.1], ['defIgnore', 0.3]], hits: [{ attacker: 'a', defIgnore: 0.2 }] })
  const pSourceBonus = probe({ sourceMods: [['defBonus', 0.5]], hits: [{ attacker: 'a' }] })
  const pExec = probe({ sourceMods: [['defIgnore', 0.5]], hits: [{ attacker: 'a' }] })
  const pLeak = probe({ sourceMods: [['defIgnore', 0.5]] })
  const pTarget = probe({ enemyMods: [['defIgnore', 0.4]] })
  const pFloor = probe({ sourceMods: [['defIgnore', 0.5]], enemyMods: [['defIgnore', 0.6], ['defRed', 0.1]], hits: [{ attacker: 'a', defIgnore: 0.4 }] })
  const pBonus = probe({ sourceMods: [['defIgnore', 0.4]], enemyMods: [['defBonus', 0.25], ['defIgnore', 0.2]], hits: [{ attacker: 'a' }] })
  const pLog = probe({ sourceMods: [['defIgnore', 0.5]], enemyMods: [['defRed', 0.2]], hits: [{ attacker: 'a', defIgnore: 0.2 }] })

  const execIds = [pExec.starts[0]!.eventId, pExec.calcs[0]!.eventId, pExec.dealt[0]!.eventId, pExec.ends[0]!.eventId]
  const logKeys = ['boost', 'broken', 'crit', 'critRate', 'defPen', 'dmg', 'mit', 'mult', 'noBoost', 'res', 'resPen', 'sourceId', 'stat', 'targetId', 'trace', 'vuln', 'weaken'].sort()
  const breakdown = pLog.dealt[0]!.payload.breakdown as Record<string, unknown> | undefined

  return [
    t.ok('P1.17.DATA.001 raw DEF text fixes formula, cap and enemy modifier floor',
      md.includes(formula) && md.includes(total) && md.includes(enemyMod)
      && rawDef.includes(cap) && rawDef.includes('DEF Multiplier = 1 - (')),
    t.ok('P1.17.STAT.001 attacker ignore, target mods and hit-local ignore resolve one floored DEF Pen',
      near(defMultiplier(80, 95, pStat.e, 0.2, pStat.a.buffs), expectedDefMult(0.1))
      && near(pStat.traces[0]!.defPen, 0.9)
      && near(Number(pStat.calcs[0]!.payload.defPen), 0.9)
      && pStat.traces[0]!.dmg === rawChain(pStat.traces[0]!),
      `defPen=${pStat.traces[0]!.defPen} direct=${defMultiplier(80, 95, pStat.e, 0.2, pStat.a.buffs)} expected=${expectedDefMult(0.1)} dmg=${pStat.traces[0]!.dmg} raw=${rawChain(pStat.traces[0]!)}`),
    t.ok('P1.17.STAT.002 source-side defBonus is not DEF Ignore',
      near(defMultiplier(80, 95, pSourceBonus.e, 0, pSourceBonus.a.buffs), expectedDefMult(1))
      && near(pSourceBonus.traces[0]!.defPen, 0)
      && near(Number(pSourceBonus.calcs[0]!.payload.defPen), 0)),
    t.ok('P1.17.EXEC.001 real source-ignore hit keeps full event chain and resolved damage',
      execIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > execIds[i - 1]!))
      && pExec.starts[0]!.sourceId === pExec.a.id && pExec.calcs[0]!.sourceId === pExec.a.id
      && pExec.calcs[0]!.targetId === pExec.e.id && pExec.dealt[0]!.targetId === pExec.e.id
      && near(pExec.traces[0]!.defPen, 0.5) && near(Number(pExec.calcs[0]!.payload.defPen), 0.5)
      && Number(pExec.calcs[0]!.payload.dmg) === pExec.traces[0]!.dmg
      && pExec.traces[0]!.dmg === rawChain(pExec.traces[0]!)
      && Number(pExec.dealt[0]!.payload.amount) === pExec.traces[0]!.dmg,
      `ids=${execIds.join(',')} defPen=${pExec.traces[0]!.defPen} dmg=${pExec.traces[0]!.dmg}`),
    t.ok('P1.17.EXEC.002 source-side ignore stays with its owner; other attacker unchanged',
      near(pLeak.traces[0]!.defPen, 0.5) && near(pLeak.traces[1]!.defPen, 0)
      && pLeak.calcs[0]!.sourceId === pLeak.a.id && pLeak.calcs[1]!.sourceId === pLeak.b.id
      && pLeak.traces[0]!.dmg > pLeak.traces[1]!.dmg,
      `ids=${pLeak.calcs.map(v => v.eventId).join(',')} defPen=${pLeak.traces.map(v => v.defPen).join(',')}`),
    t.ok('P1.17.EXEC.003 target-side ignore applies to every attacker',
      near(pTarget.traces[0]!.defPen, 0.4) && near(pTarget.traces[1]!.defPen, 0.4)
      && pTarget.traces[0]!.dmg === pTarget.traces[1]!.dmg,
      `ids=${pTarget.calcs.map(v => v.eventId).join(',')} defPen=${pTarget.traces.map(v => v.defPen).join(',')}`),
    t.ok('P1.17.DMG.001 combined DEF reduction and ignore floor DEF Multiplier at 100%',
      near(pFloor.traces[0]!.defPen, 1)
      && near(defMultiplier(80, 95, pFloor.e, 0.4, pFloor.a.buffs), 1)
      && pFloor.traces[0]!.dmg === rawChain(pFloor.traces[0]!)
      && near(pBonus.traces[0]!.defPen, 0.35)
      && near(defMultiplier(80, 95, pBonus.e, 0, pBonus.a.buffs), expectedDefMult(0.65))
      && pBonus.traces[0]!.dmg === rawChain(pBonus.traces[0]!),
      `ids=${pFloor.calcs[0]!.eventId},${pBonus.calcs[0]!.eventId} floor=${pFloor.traces[0]!.dmg} bonus=${pBonus.traces[0]!.dmg}`),
    t.ok('P1.17.LOG.001 DEF Pen is resolved in trace/breakdown but not added to event payload',
      pLog.sim.logger.damageBreakdown().includes('DEF Pen     = 90.0%')
      && near(Number(breakdown?.defPen), 0.9) && breakdown?.defPen === pLog.traces[0]!.defPen
      && near(Number(pLog.calcs[0]!.payload.defPen), 0.9)
      && Object.keys(pLog.calcs[0]!.payload).sort().every(k => logKeys.includes(k))
      && Object.keys(pLog.calcs[0]!.payload).length === logKeys.length
      && pLog.sim.logger.damage[Number(pLog.calcs[0]!.payload.trace) - 1] === pLog.traces[0]!,
      `ids=${pLog.starts[0]!.eventId},${pLog.calcs[0]!.eventId},${pLog.dealt[0]!.eventId},${pLog.ends[0]!.eventId} defPen=${pLog.traces[0]!.defPen} keys=${Object.keys(pLog.calcs[0]!.payload).sort().join(',')} bd=${breakdown?.defPen} has=${pLog.sim.logger.damageBreakdown().includes('DEF Pen     = 90.0%')} same=${pLog.sim.logger.damage[Number(pLog.calcs[0]!.payload.trace) - 1] === pLog.traces[0]!}`),
  ]
}
