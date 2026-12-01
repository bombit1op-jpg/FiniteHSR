/**
 * P1.20 DoT: pins application/tick/source BE/DEF ignore/provenance/expire from raw docs through the
 * shared DotSystem and TurnManager paths. Break-sourced DoTs carry source BE, ignore character DMG
 * Boost, and keep provenance from application through tick to expiry; sourceId-only DoTs resolve
 * their real source instead of billing the afflicted unit.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { computeDotDamage } from '../../src/core/combat/DamageCalculator'
import { adoptDotSource } from '../../src/core/effects/DotSystem'
import { levelMultiplier } from '../../src/core/combat/LevelMultiplier'
import { registerEnemyDefense, unregisterEnemyDefense } from '../../src/core/enemy/defense'
import type { BuffProvenance, DoT, Mod } from '../../src/core/effects/Buff'
import type { Unit } from '../../src/core/entities/Unit'
import type { DoTWithSource } from '../../src/core/simulator'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Ev = {
  eventId: number
  type: string
  sourceId?: string
  targetId?: string
  source?: string
  element?: string
  provenance?: BuffProvenance
  payload: Record<string, unknown>
}

type DotOpts = Partial<DoT> & { sourceUnit?: Unit }

interface MkOpts {
  critRate?: number
  critDmg?: number
  allies?: number
}

interface TickResult {
  events: Ev[]
  ticks: Ev[]
  expired: Ev[]
  loss: number
  before: number
}

const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9
const flat = (s: string): string => s
  .replace(/&#x2212;|−/g, '-')
  .replace(/&#xd7;|×/g, '×')
  .replace(/&#xa0;|&nbsp;|\u00a0/g, ' ')
  .replace(/\\/g, '')
  .replace(/\s+/g, ' ')

function mk(name = 'P20 Foe', opts: MkOpts = {}) {
  const team = [
    {
      kitId: 'danheng', name: 'P20 Source A', level: 80, traces: false, eidolon: 0,
      stats: { atk: 1000, critRate: opts.critRate ?? 0, critDmg: opts.critDmg ?? 0.5 },
    },
    ...(opts.allies === 2 ? [{
      kitId: 'danheng', name: 'P20 Source B', level: 80, traces: false, eidolon: 0,
      stats: { atk: 1000, critRate: 0, critDmg: 0.5 },
    }] : []),
  ]
  const s = prepareBattle({
    team,
    enemy: mob({
      name, count: 1, hp: 1e9, spd: 100, level: 95, toughness: 60, toughnessBars: [60], atk: 600,
      weaknesses: ['Fire', 'Lightning', 'Wind', 'Physical', 'Quantum'] as never,
      res: { Fire: 0, Ice: 0, Lightning: 0, Wind: 0, Physical: 0, Quantum: 0, Imaginary: 0 },
    }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  s.initBattle()
  const a = s.roster.find(u => u.name === 'P20 Source A')!
  const b = s.roster.find(u => u.name === 'P20 Source B')!
  const target = s.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  return { s, a, b, t: target }
}

function eventsOf(s: ReturnType<typeof prepareBattle>): Ev[] {
  return s.logger.events.slice() as unknown as Ev[]
}

function addMods(s: ReturnType<typeof prepareBattle>, u: Unit, mods: Array<[string, number]>, id: string): void {
  s.addBuff(u, {
    id, name: id, turns: Infinity,
    mods: mods.map(([stat, value]) => ({ stat: stat as Mod['stat'], value })),
  })
}

function dot(kind: DoT['kind'], elem: DoT['elem'], baseDmg: number, extra: DotOpts = {}): DoTWithSource {
  return { kind, elem, turns: 3, baseDmg, ...extra } as DoTWithSource
}

function tick(s: ReturnType<typeof prepareBattle>, target: Unit, dots: DoTWithSource[]): TickResult {
  for (const d of dots) s.applyDot(target, d)
  const from = s.logger.events.length
  const before = target.hp
  s.turnPrologue(target)
  const events = eventsOf(s).slice(from)
  return {
    events,
    ticks: events.filter(e => e.type === 'DOT_TICK'),
    expired: events.filter(e => e.type === 'DOT_EXPIRED'),
    loss: before - target.hp,
    before,
  }
}

function prov(id: string): BuffProvenance {
  return {
    sourceKind: 'ability', abilityId: id, abilityName: id, abilitySlot: 'skill',
    triggeredByUnitId: 'p20-source', triggeredByUnitName: 'P20 Source A',
  }
}

function ids(events: Ev[]): string {
  return events.map(e => e.eventId).join(',')
}

function breakProbe(noDmgBoost: boolean, sourceBe: number, liveBe?: number) {
  const { s, a, t } = mk()
  addMods(s, a, [['dmgAll', 0.5], ['dmg:Fire', 0.5], ['boost:dot', 0.5]], 'p20_boost')
  const d = dot('Burn', 'Fire', 0, { sourceUnit: a, sourceBe, noDmgBoost, turns: 3 })
  s.applyDot(t, d)
  if (liveBe !== undefined) addMods(s, a, [['be', liveBe]], 'p20_live_be')
  const from = s.logger.events.length
  const before = t.hp
  s.turnPrologue(t)
  const events = eventsOf(s).slice(from)
  const tickEvent = events.find(e => e.type === 'DOT_TICK')!
  const baseDmg = (d.baseDmg || levelMultiplier(a.base.level)) * (d.sourceBe !== undefined ? 1 + d.sourceBe : 1)
  return { dmg: before - t.hp, tick: tickEvent, expected: computeDotDamage(a, t, { ...d, baseDmg }) }
}

export default function (): Case[] {
  const dotMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/DoT.md'), 'utf8'))
  const toughMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Toughness.md'), 'utf8'))
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text?: string }>
  const rawDot = flat(raw['DoT']?.text ?? '')
  const rawTough = flat(raw['Toughness']?.text ?? '')
  const dataFlags = [
    dotMd.toLowerCase().includes('dot cannot score crit'),
    dotMd.includes('Arcana'),
    rawDot.toLowerCase().includes("target's turn"),
    rawDot.includes('Character DoT'),
    rawDot.includes("does not take into account the character's DMG Boost stats"),
    rawTough.includes('150%'),
    toughMd.includes('150%'),
    toughMd.includes('Base DMG'),
  ]

  const ignore = mk('P20 Def Ignore')
  const noIgnoreDot = dot('Burn', 'Fire', 1000, { sourceUnit: ignore.a, turns: 3 })
  const ignoreDot = dot('Shock', 'Lightning', 1000, { sourceUnit: ignore.a, defIgnore: 0.5, turns: 3 })
  const ignoreRun = tick(ignore.s, ignore.t, [noIgnoreDot, ignoreDot])
  const ignoreAmounts = ignoreRun.ticks.map(e => Number(e.payload.amount))
  const ignoreExpected = computeDotDamage(ignore.a, ignore.t, ignoreDot)

  const snap = breakProbe(true, 0.5)
  const boosted = breakProbe(false, 0.5)
  const noBe = breakProbe(true, 0)
  const live = breakProbe(true, 0.5, 3)

  const apply = mk('P20 Apply')
  const applyProv = prov('p20_apply')
  const applyFrom = apply.s.logger.events.length
  apply.s.applyDot(apply.t, dot('Shock', 'Lightning', 1000, { sourceId: apply.a.id, provenance: applyProv, turns: 3 }))
  const applyEvents = eventsOf(apply.s).slice(applyFrom)
  const applied = applyEvents.find(e => e.type === 'DOT_APPLIED')

  const immuneName = 'P20 Immune'
  registerEnemyDefense(immuneName, { controlImmune: true })
  let immuneApplied = 0
  let immuneControl = 0
  let immuneDots = -1
  try {
    const immune = mk(immuneName)
    const immuneFrom = immune.s.logger.events.length
    immune.s.applyDot(immune.t, dot('Freeze', 'Ice', 1000, { sourceId: immune.a.id, provenance: applyProv, turns: 1 }))
    const immuneEvents = eventsOf(immune.s).slice(immuneFrom)
    immuneApplied = immuneEvents.filter(e => e.type === 'DOT_APPLIED').length
    immuneControl = immuneEvents.filter(e => e.type === 'CONTROL_APPLIED').length
    immuneDots = immune.t.dots.length
  } finally {
    unregisterEnemyDefense(immuneName)
  }

  const fallback = mk('P20 Fallback', { allies: 2 })
  const fallbackProv = prov('p20_fallback')
  fallback.s.applyDot(fallback.t, dot('Burn', 'Fire', 1000, { sourceId: fallback.b.id, provenance: fallbackProv, turns: 2 }))
  const fallbackFrom = fallback.s.logger.events.length
  const fallbackBefore = fallback.t.hp
  fallback.s.turnPrologue(fallback.t)
  const fallbackTick = eventsOf(fallback.s).slice(fallbackFrom).find(e => e.type === 'DOT_TICK')

  const plainDmg = mk('P20 Damage Plain', { critRate: 0, critDmg: 0.5 })
  const critDmg = mk('P20 Damage Crit', { critRate: 1, critDmg: 5 })
  for (const probe of [plainDmg, critDmg]) {
    addMods(probe.s, probe.a, [['finalDmgBoost', 0.1]], 'p20_final')
    addMods(probe.s, probe.t, [['vulnAll', 0.25], ['mitigation', 0.2], ['dotRes', 0.1]], 'p20_target')
    probe.t.broken = true
  }
  const plainDot = dot('Burn', 'Fire', 1000, { sourceUnit: plainDmg.a, turns: 3 })
  const critDot = dot('Burn', 'Fire', 1000, { sourceUnit: critDmg.a, turns: 3 })
  const plainWasBroken = plainDmg.t.broken
  const critWasBroken = critDmg.t.broken
  const plainExpected = computeDotDamage(plainDmg.a, plainDmg.t, plainDot)
  const plainRun = tick(plainDmg.s, plainDmg.t, [plainDot])
  const critRun = tick(critDmg.s, critDmg.t, [critDot])

  const life = mk('P20 Life')
  const lifeRun = tick(life.s, life.t, [
    dot('Arcana', 'Wind', 1000, { sourceUnit: life.a, turns: 1 }),
    dot('Burn', 'Fire', 1000, { sourceUnit: life.a, turns: 1 }),
    dot('Shock', 'Lightning', 1000, { sourceUnit: life.a, turns: 1 }),
  ])
  const secondFrom = life.s.logger.events.length
  life.s.turnPrologue(life.t)
  const secondEvents = eventsOf(life.s).slice(secondFrom)
  const lifeTicks = lifeRun.ticks.map(e => e.payload.kind)

  const log = mk('P20 Log')
  const logProv = prov('p20_log')
  log.s.applyDot(log.t, dot('Burn', 'Fire', 1000, { sourceId: log.a.id, defIgnore: 0.25, sourceBe: 0.4, provenance: logProv, turns: 1 }))
  const snapDots = log.s.logger.snapshot().units[log.t.id]?.dots ?? []
  const logFrom = log.s.logger.events.length
  log.s.turnPrologue(log.t)
  const logEvents = eventsOf(log.s).slice(logFrom)
  const logApplied = eventsOf(log.s).find(e => e.type === 'DOT_APPLIED' && e.targetId === log.t.id)
  const logTick = logEvents.find(e => e.type === 'DOT_TICK')!
  const logExpired = logEvents.find(e => e.type === 'DOT_EXPIRED')!
  const logIds = [logApplied?.eventId ?? -1, logTick.eventId, logExpired.eventId]
  const logProvJson = JSON.stringify(logProv)

  const adopt = mk('P20 Adopt', { allies: 2 })
  const oldProv = prov('p20_adopt_old')
  const newProv = prov('p20_adopt_new')
  const adopted = dot('Burn', 'Fire', 1000, {
    sourceUnit: adopt.a, sourceId: adopt.a.id, sourceBe: 0.4, noDmgBoost: true, defIgnore: 0.2, provenance: oldProv,
  })
  adoptDotSource(adopted, adopt.b)
  const adoptCleared = adopted.sourceUnit === adopt.b && adopted.sourceId === adopt.b.id
    && adopted.sourceBe === undefined && adopted.noDmgBoost === undefined && adopted.defIgnore === undefined
    && JSON.stringify(adopted.provenance) === JSON.stringify(oldProv)
  adoptDotSource(adopted, adopt.a, { sourceBe: 0.25, noDmgBoost: true, defIgnore: 0.1, provenance: newProv })
  const adoptReplaced = adopted.sourceUnit === adopt.a && adopted.sourceId === adopt.a.id
    && near(adopted.sourceBe ?? NaN, 0.25) && adopted.noDmgBoost === true && near(adopted.defIgnore ?? NaN, 0.1)
    && JSON.stringify(adopted.provenance) === JSON.stringify(newProv)

  return [
    t.ok('P1.20.DATA.001 raw docs pin turn-start no-CRIT DoT and BE-scaled break DoT without DMG Boost',
      dataFlags.every(Boolean),
      `dotCrit=${dataFlags[0]} arcana=${dataFlags[1]} rawTurn=${dataFlags[2]} rawChar=${dataFlags[3]} rawNoBoost=${dataFlags[4]} raw150=${dataFlags[5]} doc150=${dataFlags[6]} docBase=${dataFlags[7]}`),
    t.ok('P1.20.STAT.001 per-DoT defIgnore changes only the DoT carrying it',
      ignoreRun.ticks.length === 2
      && near(ignoreAmounts[0] ?? 0, computeDotDamage(ignore.a, ignore.t, noIgnoreDot))
      && (ignoreAmounts[1] ?? 0) > (ignoreAmounts[0] ?? 0)
      && near(ignoreAmounts[1] ?? 0, ignoreExpected)
      && near(ignoreRun.loss, ignoreAmounts.reduce((a, b) => a + b, 0))
      && ids(ignoreRun.ticks).split(',').every(v => Number.isFinite(Number(v))),
      `ids=${ids(ignoreRun.ticks)} amounts=${ignoreAmounts.join(',')} expected=${ignoreExpected} hpLoss=${ignoreRun.loss}`),
    t.ok('P1.20.STAT.002 break-sourced DoT snapshots BE and ignores character DMG Boost',
      snap.dmg > 0 && boosted.dmg > snap.dmg && snap.dmg > noBe.dmg
      && snap.dmg === snap.expected && live.dmg === snap.dmg
      && Number(snap.tick.payload.computed) === snap.dmg
      && ids([snap.tick, boosted.tick, noBe.tick, live.tick]).split(',').every(v => Number.isFinite(Number(v))),
      `ids=${ids([snap.tick, boosted.tick, noBe.tick, live.tick])} snapshot=${snap.dmg} boosted=${boosted.dmg} noBe=${noBe.dmg} liveBe=${live.dmg} lvlM80=${levelMultiplier(80)}`),
    t.ok('P1.20.EXEC.001 DotSystem is the application choke point with provenance and control-immune gate',
      applied !== undefined && applied.sourceId === apply.a.id
      && applied.element === 'Lightning' && apply.t.dots.length === 1
      && JSON.stringify(applied.provenance) === JSON.stringify(applyProv)
      && Number(applied.payload.kind === 'Shock') === 1
      && immuneApplied === 0 && immuneControl === 0 && immuneDots === 0
      && Number.isFinite(applied.eventId),
      `id=${applied?.eventId ?? -1} source=${applied?.sourceId} dots=${apply.t.dots.length} immune=${immuneApplied}/${immuneControl}/${immuneDots}`),
    t.ok('P1.20.EXEC.002 sourceId-only DoT resolves the real source and DOT_TICK carries provenance',
      fallbackTick !== undefined && fallbackTick.sourceId === fallback.b.id
      && fallbackTick.source === fallback.b.name && fallbackTick.targetId === fallback.t.id
      && fallbackTick.element === 'Fire' && JSON.stringify(fallbackTick.provenance) === JSON.stringify(fallbackProv)
      && Number(fallbackTick.payload.amount) === fallbackBefore - fallback.t.hp
      && Number.isFinite(fallbackTick.eventId),
      `id=${fallbackTick?.eventId ?? -1} source=${fallbackTick?.sourceId}/${fallbackTick?.source} target=${fallbackTick?.targetId} hpLoss=${fallbackBefore - fallback.t.hp}`),
    t.ok('P1.20.DMG.001 full DoT chain stages RES/VULN/Mitigation/dotRES/Broken and ignores CRIT',
      plainRun.loss > 0 && plainRun.loss === plainExpected
      && critRun.loss === plainRun.loss
      && Number(plainRun.ticks[0]?.payload.amount) === plainRun.loss
      && Number(critRun.ticks[0]?.payload.amount) === critRun.loss
      && plainWasBroken && critWasBroken,
      `plain=${plainRun.loss} crit=${critRun.loss} expected=${plainExpected} ids=${ids(plainRun.ticks)}/${ids(critRun.ticks)} broken=${plainWasBroken}/${critWasBroken} base=${levelMultiplier(80)}`),
    t.ok('P1.20.LIFE.001 Arcana ticks last, DoTs expire after their turns, and expired DoTs stop',
      lifeTicks.join(',') === 'Burn,Shock,Arcana'
      && lifeRun.expired.length === 3
      && lifeRun.ticks.length === 3
      && life.t.dots.length === 0
      && secondEvents.filter(e => e.type === 'DOT_TICK').length === 0
      && secondEvents.filter(e => e.type === 'DOT_EXPIRED').length === 0
      && ids(lifeRun.ticks).split(',').every(v => Number.isFinite(Number(v))),
      `ticks=${lifeTicks.join(',')} expired=${lifeRun.expired.length} secondTick=${secondEvents.filter(e => e.type === 'DOT_TICK').length} residual=${life.t.dots.length}`),
    t.ok('P1.20.LOG.001 provenance survives apply/tick/expire and snapshot exposes DoT ownership',
      logIds.every(v => Number.isFinite(v)) && logIds[0]! < logIds[1]! && logIds[1]! < logIds[2]!
      && JSON.stringify(logApplied?.provenance) === logProvJson
      && JSON.stringify(logTick.provenance) === logProvJson
      && JSON.stringify(logExpired.provenance) === logProvJson
      && snapDots.length === 1 && snapDots[0]?.sourceId === log.a.id
      && near(snapDots[0]?.sourceBe ?? -1, 0.4) && near(snapDots[0]?.defIgnore ?? -1, 0.25)
      && JSON.stringify(snapDots[0]?.provenance) === logProvJson,
      `ids=${logIds.join(',')} snapshot=${JSON.stringify(snapDots[0])}`),
    t.ok('P2.09.EXEC.001 re-owning a DoT replaces source id and clears stale break-only fields',
      adoptCleared && adoptReplaced,
      `unit=${adopted.sourceUnit?.name} id=${adopted.sourceId} be=${adopted.sourceBe} noBoost=${adopted.noDmgBoost} defIgnore=${adopted.defIgnore} prov=${adopted.provenance?.abilityId}`),
  ]
}
