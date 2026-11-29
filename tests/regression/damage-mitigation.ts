/**
 * P1.19 DMG Mitigation: pins multiplicative incoming-damage reduction from raw docs through
 * StatResolver and every damage path. Mitigation resolves before shields/HP; Break, Elation,
 * DoT and Entanglement share it. Temporary buffs expire and logs expose it without changing
 * DAMAGE_CALCULATED payload fingerprints.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import { computeBreakDamage, computeDotDamage, dealElationDamage, type DmgTrace } from '../../src/core/combat/DamageCalculator'
import { mitigationMult, stdMultipliers } from '../../src/core/combat/StatResolver'
import type { Buff, DoT, Mod } from '../../src/core/effects/Buff'
import type { DmgType, Unit } from '../../src/core/entities/Unit'
import { LIGHT_CONES, RELIC_SETS } from '../../src/core/gear'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
type Ev = { eventId: number; type: string; sourceId?: string; targetId?: string; payload: Record<string, unknown> }

interface ProbeOpts {
  targetMods?: Mods
  sourceMods?: Mods
  broken?: boolean
  toughness?: number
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
  hpBefore: number
  hpAfter: number
}

const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9
const flat = (s: string): string => s
  .replace(/&#x2212;|−/g, '-')
  .replace(/&#xd7;|×/g, '×')
  .replace(/&#xa0;|&nbsp;|\u00a0/g, ' ')
  .replace(/\\/g, '')
  .replace(/\s+/g, ' ')

const buffs = (mods: Mods): Buff[] => mods.map(([stat, value], i) => ({
  id: `p19_${i}`, name: `p19_${i}`, turns: Infinity,
  mods: [{ stat: stat as Mod['stat'], value }],
}) as Buff)

function mkUnit(side: 'ally' | 'enemy', mods: Mods = [], maxToughness = 0): Unit {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem: 'Wind',
    base: { level: side === 'ally' ? 80 : 95, hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0, buffs: buffs(mods), dots: [],
    toughness: 0, maxToughness, broken: false, weaknesses: [], res: { Wind: 0 },
  } as unknown as Unit
}

function addMods(sim: ReturnType<typeof prepareBattle>, u: Unit, mods: Mods, id: string, turns = Infinity): void {
  if (!mods.length) return
  sim.addBuff(u, { id, name: id, turns, mods: mods.map(([stat, value]) => ({ stat: stat as Mod['stat'], value })) })
}

function probe(opts: ProbeOpts = {}): Probe {
  const toughness = opts.toughness ?? 0
  const setup: BattleSetup = {
    team: [{
      kitId: 'danheng', name: 'P19 Source', level: 80, traces: false, eidolon: 0, path: 'Erudition',
      stats: { atk: 1000, critRate: 0, critDmg: 0.5 },
    }],
    enemy: mob({ hp: 1e9, level: 95, res: { Wind: 0 }, toughness, toughnessBars: toughness > 0 ? [toughness] : [] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  }
  const sim = prepareBattle(setup)
  const a = sim.roster.find(u => u.name === 'P19 Source')!
  const e = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  if (opts.broken) e.broken = true
  addMods(sim, a, opts.sourceMods ?? [], 'p19_source')
  addMods(sim, e, opts.targetMods ?? [], 'p19_target')
  const hpBefore = e.hp
  sim.hit(a, e, { type: 'skill' as DmgType, elem: 'Wind', mult: 1, flat: 0, canCrit: false, label: 'P1.19 probe' })
  const events = sim.logger.events as unknown as Ev[]
  return {
    sim, a, e, trace: sim.logger.damage[0]!, events,
    start: events.find(v => v.type === 'HIT_START')!,
    calc: events.find(v => v.type === 'DAMAGE_CALCULATED')!,
    dealt: events.find(v => v.type === 'DAMAGE_DEALT')!,
    end: events.find(v => v.type === 'HIT_END')!,
    hpBefore, hpAfter: e.hp,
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

function enemyAttack(mit: boolean) {
  const s = prepareBattle({
    team: [{ kitId: 'danheng', name: 'P19 Tank', level: 80, traces: false, eidolon: 0, stats: { hp: 1e9, def: 1000, spd: 100 } }],
    enemy: { name: 'P19 Foe', count: 1, hp: 5_000_000, spd: 200, level: 95, toughness: 0, weaknesses: ['Wind'] as never, atk: 100000 },
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  s.initBattle()
  const a = s.roster.find(u => u.name === 'P19 Tank')!
  const e = s.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  if (mit) addMods(s, a, [['mitigation', 0.3], ['mitigation', 0.2]], 'p19_enemy_mit')
  s.addBuff(a, { id: 'p19_shield', name: 'p19_shield', mods: [], shield: 30000, sourceId: 'probe', turns: 99 })
  const hpBefore = a.hp
  const from = s.logger.events.length
  s.enemyTurn(e, 1)
  const events = (s.logger.events as unknown as Ev[]).slice(from)
  return {
    s, a, e, events, hpBefore, hpAfter: a.hp,
    absorbed: events.find(v => v.type === 'SHIELD_ABSORBED' && v.targetId === a.id),
    mult: mitigationMult(a),
  }
}

function entLoss(targetMods: Mods): number {
  const s = prepareBattle({
    team: [{ kitId: 'danheng', name: 'P19 Ent Source', level: 80, traces: false, eidolon: 0, stats: { atk: 1000 } }],
    enemy: mob({ hp: 1e9, level: 95, res: { Quantum: 0 }, toughness: 60, toughnessBars: [60] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  s.initBattle()
  const a = s.roster.find(u => u.name === 'P19 Ent Source')!
  const t = s.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  addMods(s, t, targetMods, 'p19_ent_mit')
  s.applyDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: 0, sourceUnit: a } as DoT & { sourceUnit: Unit })
  const before = t.hp
  s.turnPrologue(t)
  return before - t.hp
}

export default function (): Case[] {
  const mitMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/DMG Mitigation.md'), 'utf8'))
  const dmgMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Damage.md'), 'utf8'))
  const elationMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Elation DMG.md'), 'utf8'))
  const toughMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Toughness.md'), 'utf8'))
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text?: string }>
  const rawMit = flat(raw['DMG Mitigation']?.text ?? '')
  const rawElation = flat(raw['Elation DMG']?.text ?? '')

  const twoUnit = mkUnit('enemy', [['mitigation', 0.3], ['mitigation', 0.2]])
  const stackedUnit = mkUnit('enemy', [['mitigation', 0.3]])
  stackedUnit.buffs[0]!.stacks = 3
  const immuneUnit = mkUnit('enemy', [['mitigation', 1]])
  const overUnit = mkUnit('enemy', [['mitigation', 1.5]])
  const inertUnit = mkUnit('enemy', [['dmgAll', 0.5]])

  const journey = LIGHT_CONES.find(c => c.id === 'journey_peaceful')!
  const guard = RELIC_SETS.find(s => s.id === 'guard')!
  const wildfire = LIGHT_CONES.find(c => c.id === 'wildfire')!
  const texture = LIGHT_CONES.find(c => c.id === 'texture_memories')!
  const journeyMit = journey.mods!(3).find(m => m.stat === 'mitigation')?.value
  const guardMit = guard.twoPc.find(m => m.stat === 'mitigation')?.value
  const wildfireCalls: Array<{ id: string; mods: Mod[] }> = []
  const wildSim = { allies: () => [mkUnit('ally')], heal: () => 0, addBuff: (_u: Unit, b: { id: string; mods: Mod[] }) => wildfireCalls.push(b) } as never
  wildfire.onStart!(wildSim, mkUnit('ally'), 3)
  const textureCalls: Array<{ id: string; mods: Mod[] }> = []
  const textureSim = { addBuff: (_u: Unit, b: { id: string; mods: Mod[] }) => textureCalls.push(b) } as never
  const shielded = mkUnit('ally')
  shielded.buffs.push({ id: 'texture_shield', name: 'texture_shield', mods: [] } as Buff)
  texture.onHitTaken!(textureSim, shielded, 3)

  const pHit = probe({ targetMods: [['mitigation', 0.3], ['mitigation', 0.2]] })
  const hitIds = [pHit.start.eventId, pHit.calc.eventId, pHit.dealt.eventId, pHit.end.eventId]
  const pLog = probe({ targetMods: [['mitigation', 0.3], ['mitigation', 0.2]] })
  const logIds = [pLog.start.eventId, pLog.calc.eventId, pLog.dealt.eventId, pLog.end.eventId]
  const allowedKeys = ['boost', 'broken', 'crit', 'critRate', 'defPen', 'dmg', 'mit', 'mult', 'noBoost', 'res', 'resPen', 'sourceId', 'stat', 'targetId', 'trace', 'vuln', 'weaken'].sort()
  const breakdown = pLog.dealt.payload.breakdown as DmgTrace | undefined

  const plainEnemy = enemyAttack(false)
  const mitEnemy = enemyAttack(true)
  const plainAbsorbedEvent = plainEnemy.absorbed
  const mitAbsorbedEvent = mitEnemy.absorbed
  const plainRaw = (plainEnemy.hpBefore - plainEnemy.hpAfter) + 30000
  const absorbedPlain = Number(plainAbsorbedEvent?.payload.amount ?? -1)
  const absorbedMit = Number(mitAbsorbedEvent?.payload.amount ?? -1)

  const layered = mkUnit('enemy', [['mitigation', 0.3], ['mitigation', 0.2]])
  const single = mkUnit('enemy', [['mitigation', 0.44]])
  const stdAttacker = mkUnit('ally')
  const dot: DoT = { kind: 'Burn', elem: 'Wind', turns: 99, baseDmg: 1000 }
  const breakStack = computeBreakDamage({ attacker: mkUnit('ally'), target: mkUnit('enemy', [['mitigation', 0.3], ['mitigation', 0.2]], 60), elem: 'Wind', kind: 'break' })
  const breakSingle = computeBreakDamage({ attacker: mkUnit('ally'), target: mkUnit('enemy', [['mitigation', 0.44]], 60), elem: 'Wind', kind: 'break' })
  const elationStack = dealElationDamage({ attacker: mkUnit('ally'), target: layered, elem: 'Wind', type: 'elation', statValue: 1000, mult: 1, canCrit: false }, () => 0).dmg
  const elationSingle = dealElationDamage({ attacker: mkUnit('ally'), target: single, elem: 'Wind', type: 'elation', statValue: 1000, mult: 1, canCrit: false }, () => 0).dmg
  const dotStack = computeDotDamage(mkUnit('ally'), layered, dot)
  const dotSingle = computeDotDamage(mkUnit('ally'), single, dot)
  const entStack = entLoss([['mitigation', 0.3], ['mitigation', 0.2]])
  const entSingle = entLoss([['mitigation', 0.44]])

  const life = prepareBattle({
    team: [{ kitId: 'danheng', name: 'P19 Life', level: 80, traces: false, eidolon: 0, stats: { atk: 1000, critRate: 0, critDmg: 0.5 } }],
    enemy: mob({ hp: 1e9, level: 95, res: { Wind: 0 }, toughness: 0, toughnessBars: [] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  const lifeA = life.roster.find(u => u.name === 'P19 Life')!
  const lifeE = life.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  addMods(life, lifeE, [['mitigation', 0.5]], 'p19_life', 1)
  const beforeExpire = mitigationMult(lifeE)
  life.expireBuffs(lifeE, 1)
  const afterExpire = mitigationMult(lifeE)
  const lifeEvents = life.logger.events as unknown as Ev[]
  const expired = lifeEvents.find(v => v.type === 'BUFF_EXPIRED' && v.payload.id === 'p19_life')
  life.hit(lifeA, lifeE, { type: 'skill' as DmgType, elem: 'Wind', mult: 1, flat: 0, canCrit: false, label: 'P1.19 life probe' })
  const lifeTrace = life.logger.damage[0]!
  const lifeCalc = lifeEvents.find(v => v.type === 'DAMAGE_CALCULATED')
  const lifeDealt = lifeEvents.find(v => v.type === 'DAMAGE_DEALT')
  const clean = probe()
  const lifeIds = [expired?.eventId ?? -1, lifeCalc?.eventId ?? -1, lifeDealt?.eventId ?? -1]

  return [
    t.ok('P1.19.DATA.001 raw docs pin multiplicative mitigation and stage after Vulnerability before Broken',
      mitMd.includes('multiplicatively decreases DMG taken by a target')
      && mitMd.includes('different sources of DMG Mitigation stack multiplicatively')
      && mitMd.includes('DMG Mitigation Multiplier_Total= (1-DMG Mitigation_1)')
      && dmgMd.includes('DMG Mitigation Multiplier_Target × Broken Multiplier_Target')
      && elationMd.includes('DMG Mitigation Multiplier_Target')
      && toughMd.includes('DMG Mitigation Multiplier_Target')
      && rawMit.includes('different sources of DMG Mitigation stack multiplicatively')
      && rawElation.includes('DMG Mitigation Multiplier Target'),
      `mit=${mitMd.includes('different sources of DMG Mitigation stack multiplicatively')} dmg=${dmgMd.includes('DMG Mitigation Multiplier_Target × Broken Multiplier_Target')} elation=${elationMd.includes('DMG Mitigation Multiplier_Target')} tough=${toughMd.includes('DMG Mitigation Multiplier_Target')} raw=${rawMit.includes('different sources of DMG Mitigation stack multiplicatively')} rawEla=${rawElation.includes('DMG Mitigation Multiplier Target')}`),
    t.ok('P1.19.STAT.001 separate mitigation sources multiply; stacks scale value; immunity floors at zero',
      near(mitigationMult(twoUnit), 0.56)
      && near(mitigationMult(stackedUnit), 0.1)
      && near(mitigationMult(immuneUnit), 0)
      && near(mitigationMult(overUnit), 0)
      && near(mitigationMult(inertUnit), 1),
      `separate=${mitigationMult(twoUnit)} stacked=${mitigationMult(stackedUnit)} immune=${mitigationMult(immuneUnit)} over=${mitigationMult(overUnit)} inert=${mitigationMult(inertUnit)}`),
    t.ok('P1.19.STAT.002 gear sources feed mitigation with SI scaling and shield gate',
      near(journeyMit ?? -1, 0.16) && near(guardMit ?? -1, 0.08)
      && wildfireCalls.length === 1 && wildfireCalls[0]!.id === 'wildfire_mit'
      && near(wildfireCalls[0]!.mods.find(m => m.stat === 'mitigation')?.value ?? -1, 0.12)
      && textureCalls.length === 1 && textureCalls[0]!.id === 'texture_mit'
      && near(textureCalls[0]!.mods.find(m => m.stat === 'mitigation')?.value ?? -1, 0.18)
      && near(mitigationMult(mkUnit('enemy', [['mitigation', journeyMit ?? 0], ['mitigation', guardMit ?? 0]])), 0.7728),
      `journey=${journeyMit} guard=${guardMit} wildfire=${JSON.stringify(wildfireCalls)} texture=${JSON.stringify(textureCalls)}`),
    t.ok('P1.19.EXEC.001 real hit pipeline applies mitigation before Broken and HP delta',
      hitIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > hitIds[i - 1]!))
      && pHit.start.sourceId === pHit.a.id && pHit.calc.targetId === pHit.e.id && pHit.dealt.targetId === pHit.e.id
      && near(pHit.trace.mit, 0.5) && near(pHit.trace.mitMult, 0.56)
      && pHit.trace.dmg === rawChain(pHit.trace)
      && Number(pHit.calc.payload.dmg) === pHit.trace.dmg
      && Number(pHit.dealt.payload.amount) === pHit.trace.dmg
      && pHit.hpBefore - pHit.hpAfter === pHit.trace.dmg
      && Number(pHit.start.payload.hpBefore) === pHit.hpBefore
      && Number(pHit.dealt.payload.hpAfter) === pHit.hpAfter,
      `ids=${hitIds.join(',')} mit=${pHit.trace.mit} mult=${pHit.trace.mitMult} dmg=${pHit.trace.dmg} raw=${rawChain(pHit.trace)} hp=${pHit.hpBefore}->${pHit.hpAfter}`),
    t.ok('P1.19.EXEC.002 built-in enemy attack mitigates before shield absorption and HP loss',
      near(plainEnemy.mult, 1) && near(mitEnemy.mult, 0.56)
      && plainAbsorbedEvent !== undefined && mitAbsorbedEvent !== undefined
      && Number.isFinite(plainAbsorbedEvent.eventId) && Number.isFinite(mitAbsorbedEvent.eventId)
      && absorbedPlain === 30000 && absorbedMit > 0 && absorbedMit < absorbedPlain
      && Math.abs(absorbedMit - Math.floor(plainRaw * 0.56)) <= 1
      && plainEnemy.hpBefore - plainEnemy.hpAfter === plainRaw - absorbedPlain
      && mitEnemy.hpBefore === mitEnemy.hpAfter
      && Number(mitAbsorbedEvent.payload.remaining) > 0,
      `ids=${plainAbsorbedEvent?.eventId},${mitAbsorbedEvent?.eventId} mult=${mitEnemy.mult} absorbed=${absorbedPlain}/${absorbedMit} expected=${Math.floor(plainRaw * 0.56)} hpLoss=${plainEnemy.hpBefore - plainEnemy.hpAfter}/${mitEnemy.hpBefore - mitEnemy.hpAfter} reserve=${mitAbsorbedEvent?.payload.remaining}`),
    t.ok('P1.19.DMG.001 Break, Super Break, Elation, DoT and Entanglement share target mitigation',
      near(stdMultipliers(stdAttacker, layered, 'Wind', 'skill'), stdMultipliers(stdAttacker, single, 'Wind', 'skill'))
      && breakStack === breakSingle && elationStack === elationSingle
      && dotStack === dotSingle && entStack === entSingle && entStack > 0,
      `std=${stdMultipliers(stdAttacker, layered, 'Wind', 'skill')}/${stdMultipliers(stdAttacker, single, 'Wind', 'skill')} break=${breakStack}/${breakSingle} elation=${elationStack}/${elationSingle} dot=${dotStack}/${dotSingle} ent=${entStack}/${entSingle}`),
    t.ok('P1.19.LIFE.001 temporary mitigation expires via shared buff lifetime and damage returns',
      near(beforeExpire, 0.5) && near(afterExpire, 1)
      && lifeIds.every(v => Number.isFinite(v) && v >= 0)
      && lifeIds[0]! < lifeIds[1]! && lifeIds[1]! < lifeIds[2]!
      && near(lifeTrace.mitMult, 1)
      && lifeTrace.dmg === clean.trace.dmg
      && lifeE.buffs.every(b => b.id !== 'p19_life')
      && Number(lifeCalc?.payload.dmg ?? -1) === lifeTrace.dmg,
      `ids=${lifeIds.join(',')} before=${beforeExpire} after=${afterExpire} dmg=${lifeTrace.dmg}/${clean.trace.dmg} residual=${lifeE.buffs.some(b => b.id === 'p19_life')}`),
    t.ok('P1.19.LOG.001 resolved mitigation lives in trace/breakdown, not in new payload numeric fields',
      logIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > logIds[i - 1]!))
      && near(pLog.trace.mit, 0.5) && near(Number(pLog.calc.payload.mit), 0.5)
      && pLog.sim.logger.damageBreakdown().includes('Mitigation  = 0.560')
      && near(breakdown?.mit ?? -1, 0.5) && near(breakdown?.mitMult ?? -1, 0.56)
      && breakdown?.mitMult === pLog.trace.mitMult
      && Object.keys(pLog.calc.payload).sort().every(k => allowedKeys.includes(k))
      && Object.keys(pLog.calc.payload).length === allowedKeys.length
      && pLog.sim.logger.damage[Number(pLog.calc.payload.trace) - 1] === pLog.trace,
      `ids=${logIds.join(',')} mit=${pLog.trace.mit} mult=${pLog.trace.mitMult} keys=${Object.keys(pLog.calc.payload).sort().join(',')} bd=${breakdown?.mitMult} has=${pLog.sim.logger.damageBreakdown().includes('Mitigation  = 0.560')}`),
  ]
}
