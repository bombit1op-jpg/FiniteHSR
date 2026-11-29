/**
 * Effect Hit Rate landing resolution — raw formula is Base Chance × (1+EHR) × (1−Effect RES) × (1−Debuff RES),
 * capped at 100%. This pins stack-aware resolved EHR, raw enemy EHR plumbing, the shared applyDebuff path,
 * enemy dot/control rolls, Pela/Misha transient EHR sources, the 150% Weakness Break debuff roll, one
 * RNG draw per applyDebuff attempt, certain-break bypass, and NOTE-logged chance evidence.
 */
import { effectHitRateOf } from '../../src/core/combat/StatResolver'
import { Simulator } from '../../src/core/simulator'
import { enemyAtLevel } from '../../src/core/endgame'
import { executeEnemyAbility, type EnemyAbilityDefinition } from '../../src/core/enemy'
import { prepareBattle } from '../../src/core/battle'
import { probeSetup, runAllyProbe } from '../_helpers/allyProbe'
import type { Buff } from '../../src/core/effects/Buff'
import type { Unit } from '../../src/core/entities/Unit'
import { t, type Case } from '../suites'

const unit = (side: 'ally' | 'enemy', ehr = 0, effectRes = 0, debuffRes?: number[], id = 'U'): Unit => ({
  id, name: id, side, kind: side === 'enemy' ? 'enemy' : 'char', elem: 'Physical',
  base: { level: 80, hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0.05, critDmg: 0.5, ehr },
  hp: 1000, maxHp: 1000, energy: 0, maxEnergy: 100, av: 100,
  buffs: [], dots: [], weaknesses: [], res: {}, debuffRes, effectRes,
} as unknown as Unit)

const ehrBuff = (id: string, value: number, stacks = 1): Buff => ({ id, name: id, mods: [{ stat: 'ehr', value }], stacks } as unknown as Buff)

export default (): Case[] => {
  const cases: Case[] = []

  const spec = enemyAtLevel('Stellaron Hunter: Sam', 100)
  const rawEhr = spec?.effectHitRate ?? -1
  const bp20 = 0.6 * (1 + 1.084) * (1 - 0.2)
  const bp30 = 0.6 * (1 + 1.381) * (1 - 0.3)
  const bp40 = 0.6 * (1 + 1.778) * (1 - 0.4)
  cases.push(t.ok('P1.21.DATA.001 raw EHR formula and breakpoints',
    Math.abs(rawEhr - 0.4) < 1e-9 && Math.abs(bp20 - 1) < 0.005 && Math.abs(bp30 - 1) < 0.005 && Math.abs(bp40 - 1) < 0.005,
    `level100 raw EHR=${rawEhr}; 60% base vs 20/30/40% RES → ${bp20.toFixed(4)}/${bp30.toFixed(4)}/${bp40.toFixed(4)}`))

  const stacked = unit('ally', 0.2)
  stacked.buffs = [ehrBuff('ehr', 0.1, 2)]
  const resolved = effectHitRateOf(stacked)
  const statSim = new Simulator({ cycles: 1, seed: 1 })
  let landed = 0
  statSim.rngf = () => 0.8
  statSim.applyDebuff(stacked, unit('enemy'), 0.6, () => { landed++ }, 'probe')
  cases.push(t.ok('P1.21.STAT.001 resolved EHR is base plus stack-aware buffs',
    Math.abs(resolved - 0.4) < 1e-9 && landed === 1,
    `resolved=${resolved}; chance=0.6×(1+${resolved})=${(0.6 * (1 + resolved)).toFixed(2)}, roll 0.8 landed=${landed}`))

  const enemySim = new Simulator({ cycles: 1, seed: 2 })
  const spawned = enemySim.addEnemy({
    name: spec!.name, hp: spec!.hp, spd: spec!.spd, level: spec!.level, toughness: spec!.toughness,
    weaknesses: spec!.weaknesses, res: spec!.res, atk: spec!.atk, effectRes: spec!.effectRes,
    effectHitRate: spec!.effectHitRate, debuffRes: spec!.debuffRes,
  })
  cases.push(t.ok('P1.21.STAT.002 raw enemy EHR reaches Unit.base.ehr',
    rawEhr === 0.4 && effectHitRateOf(spawned) === 0.4,
    `raw=${rawEhr}, spawned=${effectHitRateOf(spawned)}, addEnemy:${spawned.name}`))

  const formulaSim = new Simulator({ cycles: 1, seed: 3 })
  const formulaSrc = unit('ally', 0.5)
  const burnImmune = unit('enemy', 0, 0, [0, 1, 0, 0, 0, 0, 0, 0], 'immune')
  const halfBurn = unit('enemy', 0, 0.5, [0, 0.5, 0, 0, 0, 0, 0, 0], 'half')
  const uncapped = unit('enemy', 0, 0, undefined, 'open')
  let formulaLanded = 0
  formulaSim.rngf = () => 0.4
  formulaSim.applyDebuff(formulaSrc, burnImmune, 1, () => { formulaLanded++ }, 'probe', 'Burn')
  formulaSim.rngf = () => 0.3
  formulaSim.applyDebuff(formulaSrc, halfBurn, 1, () => { formulaLanded++ }, 'probe', 'Burn')
  formulaSim.rngf = () => 0.99
  formulaSim.applyDebuff(formulaSrc, uncapped, 2, () => { formulaLanded++ }, 'cap')
  cases.push(t.ok('P1.21.EXEC.001 chance multiplies EHR, Effect RES and Debuff RES before cap',
    formulaLanded === 2,
    `immune=0 roll0.4 resist; burn half+RES half chance=${(1.5 * 0.5 * 0.5).toFixed(3)} roll0.3 land; cap roll0.99 land; landed=${formulaLanded}`))

  const pelaProbe = runAllyProbe({ team: [{ kitId: 'pela' }], cycles: 1 })
  const pelaUnit = pelaProbe.sim.roster.find(u => u.side === 'ally' && u.kind === 'char')
  const pelaA4 = pelaUnit?.buffs.find(b => b.id === 'pela_a4')
  const pelaOk = !!pelaA4 && pelaA4.turns === Infinity && pelaA4.mods.some(m => m.stat === 'ehr' && m.value === 0.1)

  const mishaSim = prepareBattle(probeSetup({ team: [{ kitId: 'misha', energyStartFrac: 1, skillPriority: 1 }], cycles: 1 }))
  const added: string[] = []
  const origAddBuff = mishaSim.addBuff.bind(mishaSim)
  ;(mishaSim as any).addBuff = (u: Unit, b: Buff) => { added.push(b.id); return origAddBuff(u, b) }
  mishaSim.start()
  const mishaUnit = mishaSim.roster.find(u => u.side === 'ally' && u.kind === 'char')
  const mishaOk = added.includes('misha_a2_ehr') && !mishaUnit?.buffs.some(b => b.id === 'misha_a2_ehr') && mishaSim.logLines.some(l => /Misha Ult/.test(l))
  cases.push(t.ok('P1.21.EXEC.002 Pela A4 and Misha A2 feed the same EHR resolver',
    pelaOk && mishaOk,
    `pela_a4=${pelaOk}; misha applied=${added.includes('misha_a2_ehr')}, removed=${!mishaUnit?.buffs.some(b => b.id === 'misha_a2_ehr')}`))

  const breakSim = new Simulator({ cycles: 1, seed: 4, log: { debug: 6 } })
  const breaker = unit('ally', 0.5)
  const breakImmune = unit('enemy', 0, 0, [0, 1, 0, 0, 0, 0, 0, 0], 'breakImmune')
  const breakOpen = unit('enemy', 0, 0, undefined, 'breakOpen')
  let breakDraws = 0
  breakSim.rngf = () => { breakDraws++; return 0 }
  breakSim.applyBreakDebuff(breaker, breakImmune, 'Fire')
  breakSim.rngf = () => { breakDraws++; return 0.9 }
  breakSim.applyBreakDebuff(breaker, breakOpen, 'Fire')
  cases.push(t.ok('P1.21.EXEC.003 Weakness Break debuff rolls 150% base chance',
    breakImmune.dots.length === 0 && breakOpen.dots.some(d => d.kind === 'Burn') && breakDraws === 1,
    `Burn-immune dots=${breakImmune.dots.length}; open Burn dots=${breakOpen.dots.filter(d => d.kind === 'Burn').length}; draws=${breakDraws} (certain bypass)`))

  const enemyRollSim = new Simulator({ cycles: 1, seed: 5 })
  const enemyMob = unit('enemy', 0.5, 0, undefined, 'mob')
  const rollTarget = unit('ally', 0, 0.5, undefined, 'target')
  const dotAbility: EnemyAbilityDefinition = { id: 'p21_dot', name: 'Probe EHR DoT', effects: [{ op: 'dot', kind: 'Burn', mult: 0, turns: 1, chance: 0.5 }] }
  enemyRollSim.rngf = () => 0.4
  executeEnemyAbility(enemyRollSim, enemyMob, dotAbility, [rollTarget])
  const ehrResisted = rollTarget.dots.length === 0
  const landTarget = unit('ally', 0, 0.5, undefined, 'land')
  enemyRollSim.rngf = () => 0.3
  executeEnemyAbility(enemyRollSim, enemyMob, dotAbility, [landTarget])
  cases.push(t.ok('P1.21.LIFE.001 enemy dot uses actor EHR with one roll below certainty',
    ehrResisted && landTarget.dots.some(d => d.kind === 'Burn'),
    `base 0.5×(1+0.5)×(1−0.5)=0.375; roll0.4 resist=${ehrResisted}, roll0.3 land=${landTarget.dots.length > 0}`))

  const lifeSim = new Simulator({ cycles: 1, seed: 6 })
  let draws = 0
  lifeSim.rngf = () => { draws++; return 0 }
  lifeSim.applyDebuff(unit('ally'), burnImmune, 1, () => {}, 'probe', 'Burn')
  lifeSim.applyDebuff(unit('ally'), burnImmune, 1, () => {}, 'probe')
  cases.push(t.ok('P1.21.LIFE.002 one RNG draw per applyDebuff attempt and permanent Pela A4',
    draws === 2 && pelaOk,
    `draws=${draws}; pela_a4 turns=${pelaA4?.turns === Infinity ? 'Infinity' : pelaA4?.turns}`))

  const logSim = new Simulator({ cycles: 1, seed: 7, log: { debug: 6 } })
  const logSrc = unit('ally', 0.5)
  const logTgt = unit('enemy', 0, 0.5)
  logSim.rngf = () => 0.8
  logSim.applyDebuff(logSrc, logTgt, 1, () => {}, 'probe', 'Burn')
  logSim.rngf = () => 0.4
  logSim.applyDebuff(logSrc, logTgt, 1, () => {}, 'probe', 'Burn')
  const notes = logSim.logger.events.filter(e => e.type === 'NOTE' && /RESISTS|lands on/.test(String(e.raw)))
  const noteDetail = notes.map(e => `${e.eventId}:${String(e.raw)}`).join(' | ')
  cases.push(t.ok('P1.21.LOG.001 NOTE log exposes resolved chance and landing',
    notes.length === 2 && /75%/.test(noteDetail) && /lands on/.test(noteDetail),
    noteDetail))

  return cases
}
