/**
 * Debuff RES resolution — `debuffResMult` maps a debuff category to the target's `Unit.debuffRes`
 * column (raw order [Bleed, Burn, Frozen, Shock, Wind Shear, Entanglement, Imprisonment, Control
 * Effects]) and `applyDebuff(..., kind)` multiplies the landing chance by it BEFORE the cap:
 *
 *   chance = baseChance × (1+EHR) × (1−Effect RES) × (1−Debuff RES)
 *
 * Control debuffs (Freeze/Entanglement/Imprisonment) multiply the type column by the Control
 * Effects RES column (canon: an overlap with a different RES multiplies). `undefined` profile (all
 * allies, most enemies) = unaffected. `kind` never changes the number of `rngf` draws, so wiring it
 * changes only the threshold, not RNG ordering.
 */
import { debuffResMult } from '../../src/core/combat/StatResolver'
import { Simulator } from '../../src/core/simulator'
import { enemyAtLevel } from '../../src/core/endgame'
import { ENEMY_PRESETS } from '../../src/core/battle'
import { executeEnemyAbility } from '../../src/core/enemy'
import type { Unit } from '../../src/core/entities/Unit'
import { eventsOf, runAllyProbe } from '../_helpers/allyProbe'
import { t, type Case } from '../suites'

const unit = (side: 'ally' | 'enemy', debuffRes?: number[], effectRes = 0, ehr = 0, id = 'U'): Unit => ({
  id, name: id, side, kind: side === 'enemy' ? 'enemy' : 'char', elem: 'Physical',
  base: { level: 80, hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0.05, critDmg: 0.5, ehr },
  hp: 1000, maxHp: 1000, energy: 0, maxEnergy: 100, av: 100,
  buffs: [], dots: [], weaknesses: [], res: {}, debuffRes, effectRes,
} as unknown as Unit)

// [Bleed, Burn, Frozen, Shock, WindShear, Entanglement, Imprisonment, Control]
const COCOLIA = [0, 0, 1, 0, 0, 0, 0, 0.5]

export default (): Case[] => {
  const cases: Case[] = []

  // no profile / no kind → unaffected
  cases.push(t.eq('no profile → 1', debuffResMult(unit('enemy'), 'Burn'), 1))
  cases.push(t.eq('no kind → 1', debuffResMult(unit('enemy', COCOLIA)), 1))
  cases.push(t.eq('ally (no profile) → 1', debuffResMult(unit('ally'), 'Freeze'), 1))

  // per-category column mapping
  const burnImmune = unit('enemy', [0, 1, 0, 0, 0, 0, 0, 0])
  cases.push(t.eq('Burn col (100%) → 0', debuffResMult(burnImmune, 'Burn'), 0))
  cases.push(t.eq('Burn col leaves Shock unaffected', debuffResMult(burnImmune, 'Shock'), 1))
  cases.push(t.eq('Shock col (100%) → 0', debuffResMult(unit('enemy', [0, 0, 0, 1, 0, 0, 0, 0]), 'Shock'), 0))
  cases.push(t.eq('WindShear col (100%) → 0', debuffResMult(unit('enemy', [0, 0, 0, 0, 1, 0, 0, 0]), 'WindShear'), 0))
  cases.push(t.eq('Bleed col (100%) → 0', debuffResMult(unit('enemy', [1, 0, 0, 0, 0, 0, 0, 0]), 'Bleed'), 0))

  // control debuffs multiply the type column × Control Effects RES column
  cases.push(t.eq('Freeze on Frozen 100% × Control 50% → 0', debuffResMult(unit('enemy', COCOLIA), 'Freeze'), 0))
  cases.push(t.eq('Freeze on Frozen 50% × Control 50% → 0.25', debuffResMult(unit('enemy', [0, 0, 0.5, 0, 0, 0, 0, 0.5]), 'Freeze'), 0.25))
  cases.push(t.eq('Control column applies to Imprisonment', debuffResMult(unit('enemy', [0, 0, 0, 0, 0, 0, 0, 0.4]), 'Imprisonment'), 0.6))
  cases.push(t.eq('Entanglement also control-gated', debuffResMult(unit('enemy', [0, 0, 0, 0, 0, 0.5, 0, 0.5]), 'Entanglement'), 0.25))
  cases.push(t.eq('Burn is NOT control-gated', debuffResMult(unit('enemy', [0, 0, 0, 0, 0, 0, 0, 0.5]), 'Burn'), 1))

  // landing: multiplied BEFORE the cap (0 roll on a Burn-immune enemy still resists)
  const sim = new Simulator({ cycles: 1, seed: 1 })
  const src = unit('ally')
  const foe = unit('enemy', [0, 1, 0, 0, 0, 0, 0, 0]) // Burn-immune
  let landed = 0
  sim.rngf = () => 0.0
  sim.applyDebuff(src, foe, 1.0, () => { landed++ }, 'probe', 'Burn')
  cases.push(t.eq('Burn-immune enemy resists even a 0 roll', landed, 0))
  sim.applyDebuff(src, foe, 1.0, () => { landed++ }, 'probe') // no kind → unaffected
  cases.push(t.eq('same enemy, no kind → unaffected', landed, 1))

  // Debuff RES shrinks chance (base 1.0 × 0.5 = 0.5), not just a post-roll gate
  const halfBurn = unit('enemy', [0, 0.5, 0, 0, 0, 0, 0, 0])
  sim.rngf = () => 0.6
  sim.applyDebuff(src, halfBurn, 1.0, () => { landed++ }, 'probe', 'Burn') // 0.5, roll 0.6 resists
  cases.push(t.eq('Burn 50%: chance 0.5, roll 0.6 resists', landed, 1))
  sim.rngf = () => 0.4
  sim.applyDebuff(src, halfBurn, 1.0, () => { landed++ }, 'probe', 'Burn') // 0.5, roll 0.4 lands
  cases.push(t.eq('Burn 50%: chance 0.5, roll 0.4 lands', landed, 2))

  // RNG draw count is unchanged by `kind` (one rngf per attempt) — no ordering divergence
  let draws = 0
  sim.rngf = () => { draws++; return 0.0 }
  sim.applyDebuff(src, foe, 1.0, () => {}, 'probe', 'Burn')
  sim.applyDebuff(src, foe, 1.0, () => {}, 'probe')
  cases.push(t.eq('one rngf draw per applyDebuff regardless of kind', draws, 2))

  // end-to-end: raw enemy → EnemySpec → Simulator.addEnemy carries the profile
  const sim2 = new Simulator({ cycles: 1, seed: 1 })
  const spec = enemyAtLevel('Blaze Out of Space', 80)!
  cases.push(t.eq('raw fire enemy carries Burn Debuff RES', spec.debuffRes?.[1], 1))
  const e = sim2.addEnemy({
    name: spec.name, hp: spec.hp, spd: spec.spd, level: spec.level, toughness: spec.toughness,
    weaknesses: spec.weaknesses, res: spec.res, atk: spec.atk, effectRes: spec.effectRes, debuffRes: spec.debuffRes,
  })
  cases.push(t.eq('spawned enemy keeps debuffRes', e.debuffRes?.[1], 1))
  let landed2 = 0
  sim2.rngf = () => 0.0
  sim2.applyDebuff(src, e, 1.0, () => { landed2++ }, 'probe', 'Burn')
  cases.push(t.eq('Burn never lands on the raw fire enemy', landed2, 0))

  const cocoliaRaw = enemyAtLevel('Cocolia (Boss)', 80)
  cases.push(t.eq('P1.16.DATA.001 raw 8-column Debuff RES profile', cocoliaRaw?.debuffRes, COCOLIA))

  cases.push(t.truthy('P1.16.STAT.001 resolver maps category columns and control overlap',
    debuffResMult(unit('enemy', [0, 1, 0, 0, 0, 0, 0, 0]), 'Burn') === 0
    && debuffResMult(unit('enemy', [0, 0, 0.5, 0, 0, 0, 0, 0.5]), 'Freeze') === 0.25
    && debuffResMult(unit('enemy', [0, 0, 0, 0, 0, 0, 0, 0.5]), 'Burn') === 1))

  const formulaSim = new Simulator({ cycles: 1, seed: 1, log: { debug: 6 } })
  const formulaSrc = unit('ally', undefined, 0, 0.25, 'p16_src')
  const formulaFoe = unit('enemy', [0, 0.5, 0, 0, 0, 0, 0, 0], 0.2, 0, 'p16_foe')
  formulaSim.roster.push(formulaSrc, formulaFoe)
  let formulaDraws = 0
  let observedChance = NaN
  formulaSim.rngf = () => { formulaDraws++; return formulaDraws === 1 ? 0.4 : 0.6 }
  formulaSim.applyDebuff(formulaSrc, formulaFoe, 1, (_roll, chance) => {
    observedChance = chance
    formulaSim.applyDot(formulaFoe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: formulaSrc })
  }, 'P1.16 formula', 'Burn')
  formulaSim.rngf = () => { formulaDraws++; return 0.6 }
  formulaSim.applyDebuff(formulaSrc, formulaFoe, 1, () => {}, 'P1.16 formula', 'Burn')
  formulaSim.logger.snapshot()
  const formulaNotes = formulaSim.logger.events.filter(e => e.type === 'NOTE').map(e => String(e.raw ?? ''))
  const formulaDOT = formulaSim.logger.events.find(e => e.type === 'DOT_APPLIED')
  const formulaResist = formulaSim.logger.events.find(e => e.type === 'NOTE' && /RESISTS/.test(String(e.raw ?? '')))
  const formulaSnapshot = formulaSim.logger.events.find(e => e.type === 'STATE_SNAPSHOT')

  cases.push(t.truthy('P1.16.EXEC.001 applyDebuff resolves full chance and gates callback',
    observedChance === 0.5 && formulaDraws === 2 && formulaDOT !== undefined
    && formulaNotes.some(n => /lands on/.test(n)) && formulaNotes.some(n => /RESISTS.*\(50% chance\)/.test(n)),
    JSON.stringify({ chance: observedChance, draws: formulaDraws, dotEvent: formulaDOT?.eventId, notes: formulaNotes })))

  const abilitySim = new Simulator({ cycles: 1, seed: 1, log: { debug: 6 } })
  const abilityActor = unit('enemy', undefined, 0, 0, 'p16_enemy')
  const burnVictim = unit('ally', [0, 1, 0, 0, 0, 0, 0, 0], 0, 0, 'p16_burn')
  const freezeVictim = unit('ally', [0, 0, 1, 0, 0, 0, 0, 0.5], 0, 0, 'p16_freeze')
  abilitySim.roster.push(abilityActor, burnVictim, freezeVictim)
  abilitySim.rngf = () => 0
  executeEnemyAbility(abilitySim, abilityActor, { id: 'p16_dot', name: 'P1.16 Burn', effects: [{ op: 'dot', kind: 'Burn', mult: 1, turns: 2 }] }, [burnVictim])
  executeEnemyAbility(abilitySim, abilityActor, { id: 'p16_ctrl', name: 'P1.16 Freeze', effects: [{ op: 'control', kind: 'Freeze', turns: 1 }] }, [freezeVictim])
  abilitySim.logger.snapshot()
  const abilityNotes = abilitySim.logger.events.filter(e => e.type === 'NOTE').map(e => String(e.raw ?? ''))
  cases.push(t.truthy('P1.16.EXEC.002 enemy dot/control honor category RES',
    burnVictim.dots.length === 0 && freezeVictim.dots.length === 0
    && abilityNotes.some(n => /resists Burn/.test(n)) && abilityNotes.some(n => /resists Freeze/.test(n)),
    JSON.stringify({ notes: abilityNotes, burnDots: burnVictim.dots.length, freezeDots: freezeVictim.dots.length })))

  const lifeSim = new Simulator({ cycles: 1, seed: 1 })
  const lifeSrc = unit('ally', undefined, 0, 0, 'p16_life_src')
  const lifeFoe = unit('enemy', [0, 1, 0, 0, 0, 0, 0, 0], 0, 0, 'p16_life_foe')
  let lifeDraws = 0
  lifeSim.rngf = () => { lifeDraws++; return 0 }
  lifeSim.applyDebuff(lifeSrc, lifeFoe, 1, () => {}, 'P1.16 life', 'Burn')
  lifeSim.applyDebuff(lifeSrc, lifeFoe, 1, () => {}, 'P1.16 life')
  cases.push(t.eq('P1.16.LIFE.001 one rngf draw per applyDebuff regardless of kind', lifeDraws, 2))

  cases.push(t.truthy('P1.16.LOG.001 NOTE carries resolved category chance and runtime snapshot',
    String(formulaResist?.raw ?? '').includes('(50% chance)') && formulaSnapshot !== undefined,
    JSON.stringify({ resistEvent: formulaResist?.eventId, raw: formulaResist?.raw, snapshotEvent: formulaSnapshot?.eventId })))

  const hysEnemy = { ...ENEMY_PRESETS.mob, count: 1, hp: 2_000_000, weaknesses: [] as Unit['weaknesses'] }
  const hysTeam = [{ kitId: 'hysilens', stats: { atk: 4000, spd: 140, ehr: 1 } }]
  const hysNormal = runAllyProbe({ team: hysTeam, enemy: hysEnemy, techniques: ['hysilens'], cycles: 2 })
  const hysImmune = runAllyProbe({
    team: hysTeam,
    enemy: { ...hysEnemy, debuffRes: [1, 1, 0, 1, 1, 0, 0, 0] },
    techniques: ['hysilens'],
    cycles: 2,
  })
  const hysKinds = ['Bleed', 'Burn', 'Shock', 'WindShear']
  const techniqueDots = (p: ReturnType<typeof runAllyProbe>) => eventsOf(p, 'DOT_APPLIED')
    .filter(e => e.eventId < 30 && hysKinds.includes(String(e.payload.kind)))
  const normalTechniqueDots = techniqueDots(hysNormal)
  const immuneTechniqueDots = techniqueDots(hysImmune)
  const immuneResist = hysImmune.events.find(e => e.type === 'NOTE' && /RESISTS At Ocean's Abode/.test(String(e.raw ?? '')))
  cases.push(t.truthy('P1.16.EXEC.003 Hys random DoT gate preserves RNG and blocks category RES',
    normalTechniqueDots.length === 2 && immuneTechniqueDots.length === 0 && immuneResist !== undefined
    && hysNormal.errors.length === 0 && hysImmune.errors.length === 0,
    JSON.stringify({ normal: normalTechniqueDots.map(e => ({ eventId: e.eventId, kind: e.payload.kind })), immune: immuneTechniqueDots.map(e => e.eventId), resist: { eventId: immuneResist?.eventId, raw: immuneResist?.raw } })))

  return cases
}
