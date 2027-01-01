/**
 * P1.13 CRIT Rate: pins the raw 5% base/probability contract, the 100% hit-roll clamp with uncapped
 * stat storage, conditional rate gates, guaranteed-crit execution, Sleep Like the Dead's Basic/Skill
 * ability gate plus three-wearer-turn cooldown and one-turn window, and the DAMAGE_CALCULATED trace.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type TeamSpec } from '../../src/core/battle'
import { computeBreakDamage, dealDamage } from '../../src/core/combat/DamageCalculator'
import { eff } from '../../src/core/combat/StatResolver'
import type { Buff } from '../../src/core/effects/Buff'
import type { AbilityType, DmgType, Unit } from '../../src/core/entities/Unit'
import { LIGHT_CONES } from '../../src/core/gear'
import type { SimApi } from '../../src/core/kit'
import { KITS } from '../../src/core/kits'
import { mob, raw } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'

type Mods = [string, number][]
type Ev = { eventId?: number; type: string; sourceId?: string; payload?: Record<string, unknown> }

function textOf(v: unknown): string {
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map(textOf).join(' ')
  if (v && typeof v === 'object') return Object.values(v).map(textOf).join(' ')
  return ''
}

function mkUnit(over: Record<string, unknown> = {}): Unit {
  return {
    id: 'probe', name: 'probe', side: 'ally', kind: 'char', elem: 'Physical',
    base: { level: 80, hp: 100000, atk: 100000, def: 500, spd: 100, critRate: 0.05, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0, buffs: [], dots: [],
    toughness: 0, maxToughness: 0, broken: false, weaknesses: [], res: {}, ...over,
  } as unknown as Unit
}

function attacker(critRate: number, critDmg = 0.5, mods: Mods = []): Unit {
  const u = mkUnit()
  u.base.critRate = critRate
  u.base.critDmg = critDmg
  if (mods.length)
    u.buffs.push({ id: 'probe', name: 'probe', turns: 99, mods: mods.map(([stat, value]) => ({ stat, value })) } as unknown as Buff)
  return u
}

function target(): Unit {
  return mkUnit({ side: 'enemy', kind: 'enemy', res: { Physical: 0.2 } })
}

function dmgProbe(o: { cr: number; cd?: number; mods?: Mods; rng: number; forceCrit?: boolean; canCrit?: boolean; type?: DmgType }) {
  return dealDamage({
    attacker: attacker(o.cr, o.cd ?? 0.5, o.mods), target: target(), elem: 'Physical',
    type: o.type ?? 'skill', statValue: 100000, mult: 1, noDmgBoost: true,
    forceCrit: o.forceCrit, canCrit: o.canCrit,
  }, () => o.rng)
}

function coneOf(id: string) {
  const c = LIGHT_CONES.find(x => x.id === id)
  if (!c) throw new Error(`missing cone ${id}`)
  return c
}

function coneMods(id: string, si: number, debuffs: number, enemies: number, hpFrac: number): number {
  const cone = coneOf(id)
  const u = attacker(0)
  u.hp = u.maxHp * hpFrac
  const foe = target()
  foe.buffs = Array.from({ length: debuffs }, (_, i) => ({ id: `debuff${i}`, name: 'debuff', debuff: true, mods: [] } as unknown as Buff))
  const sim = { livingEnemiesOf: () => Array.from({ length: enemies }) } as unknown as SimApi
  return cone.hitMods!(sim, u, foe, 'basic', si).find(m => m.stat === 'critRate')?.value ?? 0
}

function battle(team: TeamSpec[], techniques?: string[]) {
  return prepareBattle({
    team, enemy: mob({ hp: 5_000_000 }), cycles: 2, seed: 7, log: { debug: 5 },
    ...(techniques ? { techniques } : {}),
  })
}

function events(sim: { logger: { events: unknown[] } }): Ev[] {
  return sim.logger.events as Ev[]
}

function byKit(sim: { roster: Unit[] }, kitId: string): Unit {
  const u = sim.roster.find(x => x.kitId === kitId)
  if (!u) throw new Error(`missing unit ${kitId}`)
  return u
}

function buffValue(u: Unit, id: string): number {
  return u.buffs.find(b => b.id === id)?.mods.find(m => m.stat === 'critRate')?.value ?? NaN
}

export default function (): Case[] {
  const mechanicsRaw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text?: unknown }>
  const mechanics = textOf(mechanicsRaw['CRIT Rate']?.text).replace(/\s+/g, ' ')
  const chars = textOf(JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8'))).replace(/\s+/g, ' ')
  const cones = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/lightcones.json'), 'utf8')) as Record<string, {
    refinements: { desc: string; level: Record<string, { param_list: number[] }> }
  }>
  const sldDesc = textOf(cones['23012']!.refinements.desc).replace(/\s+/g, ' ')
  const sldS1 = cones['23012']!.refinements.level['1']!.param_list
  const sldS5 = cones['23012']!.refinements.level['5']!.param_list
  const rainDesc = textOf(cones['23007']!.refinements.desc).replace(/\s+/g, ' ')
  const demiseDesc = textOf(cones['20016']!.refinements.desc).replace(/\s+/g, ' ')
  const silenceDesc = textOf(cones['21003']!.refinements.desc).replace(/\s+/g, ' ')
  const dataOk = mechanics.includes('CRIT Rate is a character-only stat') &&
    mechanics.includes('base CRIT Rate of 5%') &&
    /DoT and Weakness Break\s*-related DMG cannot CRIT/.test(mechanics) &&
    /CRIT Multiplier\s*=\s*\{\s*1\s*\+\s*CRIT DMG/.test(mechanics) &&
    mechanics.includes('The CRIT Rate for Basic ATK increases to 100%.') &&
    mechanics.includes("Ultimate's CRIT Rate is set at 100%.") &&
    chars.includes('This DMG is a guaranteed CRIT Hit.') &&
    sldDesc.includes("Basic ATK or Skill DMG does not result in a CRIT Hit") &&
    sldDesc.includes('lasting for #3[i] turn(s). This effect can only trigger once every #4[i] turn(s).') &&
    sldS1[1] === 0.36 && sldS1[2] === 1 && sldS1[3] === 3 &&
    sldS5[1] === 0.6 && rainDesc.includes('#4[i] or more debuffs') &&
    demiseDesc.includes('current HP percentage is lower than #1[i]%') &&
    silenceDesc.includes('2 or fewer enemies on the field')

  const high = attacker(1.5, 0.5, [['critRate', 0.25], ['critDmg', 0.25]])
  const highEff = eff(high)
  const capped = dmgProbe({ cr: 1.5, mods: [['critRate', 0.25]], rng: 1 })
  const rolled = dmgProbe({ cr: 1.5, mods: [['critRate', 0.25]], rng: 0.999 })
  const plain = dmgProbe({ cr: 0, rng: 1, canCrit: false })
  const forced = dmgProbe({ cr: 1.5, mods: [['critRate', 0.25]], rng: 1, forceCrit: true })
  const statOk = Math.abs(highEff.critRate - 1.75) < 1e-9 && Math.abs(highEff.critDmg - 0.75) < 1e-9 &&
    !capped.crit && capped.dmg === plain.dmg && rolled.crit && rolled.dmg > capped.dmg &&
    forced.crit && forced.dmg > capped.dmg

  const rain2 = coneMods('incessant_rain', 1, 2, 1, 1)
  const rainS1 = coneMods('incessant_rain', 1, 3, 1, 1)
  const rainS5 = coneMods('incessant_rain', 5, 3, 1, 1)
  const silence1 = coneMods('only_silence', 1, 0, 1, 1)
  const silence3 = coneMods('only_silence', 1, 0, 3, 1)
  const demiseLow = coneMods('mutual_demise', 5, 0, 1, 0.79)
  const demiseFull = coneMods('mutual_demise', 5, 0, 1, 1)
  const tgtOk = rain2 === 0 && rainS1 === 0.12 && Math.abs(rainS5 - 0.2) < 1e-9 &&
    silence1 === 0.12 && silence3 === 0 && Math.abs(demiseLow - 0.24) < 1e-9 && demiseFull === 0

  const bronyaSim = battle([{ kitId: 'bronya', stats: { critRate: 0, atk: 1000 }, traces: false }])
  const bronya = byKit(bronyaSim, 'bronya')
  KITS.find(k => k.id === 'bronya')!.perform(bronyaSim, bronya, { kind: 'basic' }, bronyaSim.rt(bronya))
  const bronyaHit = events(bronyaSim).find(e => e.type === 'DAMAGE_DEALT' && e.sourceId === bronya.id)
  const seeleSim = battle([{ kitId: 'seele', stats: { critRate: 0, atk: 1000 }, traces: false }], ['seele'])
  const seele = byKit(seeleSim, 'seele')
  seeleSim.initBattle()
  const seeleHit = events(seeleSim).find(e => e.type === 'DAMAGE_DEALT' && e.sourceId === seele.id &&
    String(e.payload?.label ?? '').includes('Phantom Illusion'))
  const execOk = bronyaHit?.payload?.crit === true && seeleHit?.payload?.crit === true

  const abilityHit = (type: DmgType, ability?: AbilityType) => {
    const sim = battle([{ kitId: 'seele', stats: { critRate: 0 }, traces: false, gear: { coneId: 'sleep_like_dead', si: 1 } }])
    const u = byKit(sim, 'seele')
    const foe = sim.roster.find(x => x.side === 'enemy')!
    sim.state.setUnitTurnCount(u.id, 7)
    sim.hit(u, foe, { type, abilityType: ability, statValue: 100000, mult: 1, noDmgBoost: true, label: 'ability probe' })
    const applied = events(sim).filter(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'sld_cr')
    const mods = applied[0]?.payload?.mods as Array<{ stat: string; value: number }> | undefined
    return { applied, value: mods?.find(m => m.stat === 'critRate')?.value ?? NaN }
  }
  const ultAbility = abilityHit('ult', 'ult')
  const skillAbility = abilityHit('skill', 'skill')
  const retyped = abilityHit('fua', 'basic')
  const misTyped = abilityHit('basic', 'ult')
  const hitOk = ultAbility.applied.length === 0 && retyped.applied.length === 1 && misTyped.applied.length === 0 &&
    skillAbility.applied.length === 1 && Math.abs(skillAbility.value - 0.36) < 1e-9 && Math.abs(retyped.value - 0.36) < 1e-9

  const zero = dmgProbe({ cr: 0, rng: 1, canCrit: false })
  const cappedRoll = dmgProbe({ cr: 1.5, rng: 1 })
  const critRoll = dmgProbe({ cr: 1.5, rng: 0.999 })
  const forcedCrit = dmgProbe({ cr: 0, rng: 1, forceCrit: true })
  const forcedBarred = dmgProbe({ cr: 1.5, rng: 0, forceCrit: true, canCrit: false })
  const breakA = computeBreakDamage({ attacker: attacker(0), target: mkUnit({ side: 'enemy', maxToughness: 100 }), elem: 'Physical', kind: 'break' })
  const breakB = computeBreakDamage({ attacker: attacker(5), target: mkUnit({ side: 'enemy', maxToughness: 100 }), elem: 'Physical', kind: 'break' })
  const dmgOk = !cappedRoll.crit && cappedRoll.dmg === zero.dmg && critRoll.crit && critRoll.dmg > cappedRoll.dmg &&
    forcedCrit.crit && forcedCrit.dmg > zero.dmg && !forcedBarred.crit && forcedBarred.dmg === zero.dmg && breakA === breakB

  const sldSim = (si: number) => {
    const sim = battle([{ kitId: 'seele', stats: { critRate: 0 }, traces: false, gear: { coneId: 'sleep_like_dead', si } }])
    return { sim, u: byKit(sim, 'seele'), foe: sim.roster.find(x => x.side === 'enemy')! }
  }
  const window = sldSim(1)
  window.sim.state.setUnitTurnCount(window.u.id, 1)
  coneOf('sleep_like_dead').onNonCrit!(window.sim as unknown as SimApi, window.u, window.foe, 1, 'basic')
  const appliedOnce = window.u.buffs.find(b => b.id === 'sld_cr')
  const appliedTurns = appliedOnce?.turns
  const appliedEvents = events(window.sim).filter(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'sld_cr')
  window.sim.expireBuffs(window.u)
  const afterTick = window.u.buffs.find(b => b.id === 'sld_cr')
  const afterTickTurns = afterTick?.turns
  window.sim.expireBuffs(window.u)
  const afterWindow = window.u.buffs.find(b => b.id === 'sld_cr')
  const cooldown = sldSim(1)
  const cdRt = cooldown.sim.rt(cooldown.u) as { sldTurn?: number }
  for (const turn of [1, 2, 3, 4]) {
    cooldown.sim.state.setUnitTurnCount(cooldown.u.id, turn)
    coneOf('sleep_like_dead').onNonCrit!(cooldown.sim as unknown as SimApi, cooldown.u, cooldown.foe, 1, 'basic')
  }
  const cooldownApps = cooldown.sim.buffLog.filter(b => b.id === 'sld_cr').length
  const cooldownEvents = events(cooldown.sim).filter(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'sld_cr')
  const si5 = sldSim(5)
  si5.sim.state.setUnitTurnCount(si5.u.id, 1)
  coneOf('sleep_like_dead').onNonCrit!(si5.sim as unknown as SimApi, si5.u, si5.foe, 5, 'basic')
  const lifeOk = appliedTurns === 2 && afterTickTurns === 1 && !afterWindow &&
    cdRt.sldTurn === 4 && cooldownApps === 2 && Math.abs(buffValue(si5.u, 'sld_cr') - 0.6) < 1e-9

  const logSim = battle([{ kitId: 'seele', stats: { critRate: 0.5 }, traces: false }])
  const logUnit = byKit(logSim, 'seele')
  logSim.addBuff(logUnit, { id: 'probe_cr', name: 'probe', mods: [{ stat: 'critRate', value: 0.25 }] } as unknown as Buff)
  logSim.hit(logUnit, logSim.roster.find(x => x.side === 'enemy')!, {
    type: 'basic', statValue: 100000, mult: 1, noDmgBoost: true, forceCrit: true, label: 'crit log probe',
  })
  const calc = events(logSim).find(e => e.type === 'DAMAGE_CALCULATED' && e.sourceId === logUnit.id)
  const dealt = events(logSim).find(e => e.type === 'DAMAGE_DEALT' && e.sourceId === logUnit.id)
  const logOk = calc?.payload?.critRate === 0.75 && calc.payload.crit === true &&
    dealt?.payload?.crit === true && (calc?.eventId ?? Infinity) < (dealt?.eventId ?? 0)

  return [
    raw('P1.13.DATA.001 raw CRIT Rate contract, guarantee sources and Sleep Like the Dead params', dataOk),
    raw('P1.13.STAT.001 critRate stays uncapped while the hit roll clamps to 100%', statOk,
      `eff=${highEff.critRate}/${highEff.critDmg} capped=${capped.dmg} rolled=${rolled.dmg} plain=${plain.dmg} forced=${forced.dmg}`),
    raw('P1.13.TGT.001 conditional CRIT Rate gates read target debuffs, enemy count and wearer HP', tgtOk,
      `rain=${rain2}/${rainS1}/${rainS5} silence=${silence1}/${silence3} demise=${demiseLow}/${demiseFull}`),
    raw('P1.13.EXEC.001 guaranteed-crit kit hits stay CRIT at 0% CRIT Rate', execOk,
      `bronya=#${bronyaHit?.eventId} crit=${String(bronyaHit?.payload?.crit)} seele=#${seeleHit?.eventId} crit=${String(seeleHit?.payload?.crit)}`),
    raw('P1.13.HIT.001 Sleep Like the Dead gates on ability type, including retyped hits', hitOk,
      `ult=${ultAbility.applied.length} skill=${skillAbility.applied.length}#${skillAbility.applied[0]?.eventId}/${skillAbility.value} fua/basic=${retyped.applied.length}#${retyped.applied[0]?.eventId}/${retyped.value} basic/ult=${misTyped.applied.length}`),
    raw('P1.13.DMG.001 roll clamp, forceCrit override and no-crit paths keep the multiplier contract', dmgOk,
      `zero=${zero.dmg} capped=${capped.dmg} crit=${critRoll.dmg} forced=${forced.dmg} barred=${forcedBarred.dmg} break=${breakA}/${breakB}`),
    raw('P1.13.LIFE.001 Sleep Like the Dead window, cooldown and SI scaling follow raw timing', lifeOk,
      `turns=${String(appliedTurns)}->${String(afterTickTurns)}->${String(afterWindow?.turns)} apply=#${appliedEvents.map(e => e.eventId).join(',')} cooldown=#${cooldownEvents.map(e => e.eventId).join(',')} last=${cdRt.sldTurn} si5=${buffValue(si5.u, 'sld_cr')}`),
    raw('P1.13.LOG.001 DAMAGE_CALCULATED carries resolved critRate and crit before DAMAGE_DEALT', logOk,
      `calc=#${calc?.eventId} rate=${String(calc?.payload?.critRate)} crit=${String(calc?.payload?.crit)} dealt=#${dealt?.eventId} crit=${String(dealt?.payload?.crit)}`),
  ]
}
