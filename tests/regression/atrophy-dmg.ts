/**
 * P1.06 Atrophy DMG: fixed HP loss bypassing shields/interceptors, raw enemy sources, target shape,
 * state-gated/converted attacks, and structured DAMAGE_DEALT evidence.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { BOSS_BEHAVIORS } from '../../src/core/enemy/profiles'
import { MOB_BEHAVIORS } from '../../src/core/enemy/mob-profiles'
import { executeEnemyAbility, type EnemyAbilityDefinition } from '../../src/core/enemy/ability'
import { raw as check } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'

type Ev = { type: string; sourceId?: string; targetId?: string; attackType?: string; element?: string; payload?: Record<string, unknown> }

const ev = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const count = (list: Ev[], type: string, pred?: (e: Ev) => boolean): number => list.filter(e => e.type === type && (!pred || pred(e))).length
const atrophy = (sim: Simulator): Ev[] => ev(sim).filter(e => e.type === 'DAMAGE_DEALT' && e.attackType === 'atrophy')
const amount = (e: Ev): number => typeof e.payload?.amount === 'number' ? e.payload.amount : NaN

function setup(count = 1): { sim: Simulator; heroes: ReturnType<Simulator['addChar']>[]; foe: ReturnType<Simulator['addEnemy']> } {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const heroes = Array.from({ length: count }, (_, i) => sim.addChar('gepard', `Probe Ally ${i + 1}`, { hp: 20_000, spd: 100 }))
  const foe = sim.addEnemy({ name: 'Probe Enemy', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Imaginary'], atk: 800 })
  return { sim, heroes, foe }
}

const ability = (table: Record<string, { abilities: EnemyAbilityDefinition[] }>, enemy: string, id: string): EnemyAbilityDefinition =>
  table[enemy]!.abilities.find(a => a.id === id)!

export default function (): Case[] {
  const mechanics = readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')
  const enemies = readFileSync(join(REPO_ROOT, 'hsr-data/enemies.json'), 'utf8')
  const profileJson = JSON.stringify({ ...BOSS_BEHAVIORS, ...MOB_BEHAVIORS })
  const dataOk = mechanics.includes('cannot be offset by Shields or distributed') &&
    enemies.includes('30% Target Max HP') && enemies.includes('15% Target Max HP') &&
    enemies.includes('8% Target Max HP') && enemies.includes('above a certain percentage (50%)') &&
    enemies.includes('800% ATK') && profileJson.includes('"op":"atrophy"') &&
    profileJson.includes('"fromMaxHp":0.3')

  const shield = setup()
  const hero = shield.heroes[0]!
  let intercepted = 0
  shield.sim.addBuff(hero, { id: 'probe_shield', name: 'Probe Shield', mods: [], shield: 10_000, turns: Infinity, sourceId: shield.foe.id })
  shield.sim.addLossInterceptor((_u, dmg) => { intercepted += dmg; return dmg })
  const hpBefore = hero.hp
  shield.sim.atrophyDamage(shield.foe, hero, 3_000, { elem: 'Quantum' })
  const shieldBuff = hero.buffs.find(b => b.id === 'probe_shield')
  const shieldLog = ev(shield.sim)
  const directOk = hpBefore - hero.hp === 3_000 && shieldBuff?.shield === 10_000 && intercepted === 0 &&
    count(shieldLog, 'SHIELD_ABSORBED') === 0 && count(shieldLog, 'HP_INTERCEPT') === 0

  const normal = setup()
  const normalHero = normal.heroes[0]!
  let normalIntercepted = 0
  normal.sim.addBuff(normalHero, { id: 'probe_shield', name: 'Probe Shield', mods: [], shield: 10_000, turns: Infinity, sourceId: normal.foe.id })
  normal.sim.addLossInterceptor((_u, dmg) => { normalIntercepted += dmg; return dmg })
  normal.sim.hit(normal.foe, normalHero, { mult: 1, type: 'basic', elem: 'Quantum', label: 'Normal Probe' })
  const probe = normal.sim.interceptLoss(normalHero, 1_000)
  const normalOk = probe === 1_000 && normalIntercepted === 1_000 && normalHero.hp === normalHero.maxHp &&
    count(ev(normal.sim), 'SHIELD_ABSORBED') > 0

  const mourn = setup(4)
  executeEnemyAbility(mourn.sim, mourn.foe, ability(BOSS_BEHAVIORS, 'Guide of Withering and Decay', 'guide_mourn'), [])
  const mournEvents = atrophy(mourn.sim)
  const mournTargets = [...new Set(mournEvents.map(e => e.targetId))]
  const polluxMourn = setup(4)
  executeEnemyAbility(polluxMourn.sim, polluxMourn.foe, ability(BOSS_BEHAVIORS, 'Pollux, Netherwing Husk, Ferry of Souls', 'pollux_mourn'), [])
  const polluxMournEvents = atrophy(polluxMourn.sim)
  const polluxMournTargets = [...new Set(polluxMournEvents.map(e => e.targetId))]
  const mournOk = mournEvents.length === 3 && mournTargets.length === 3 && polluxMournEvents.length === 3 && polluxMournTargets.length === 3 &&
    [...mournEvents, ...polluxMournEvents].every(e => e.element === 'Quantum' && amount(e) === 6_000) &&
    count(ev(mourn.sim), 'HIT_START') === 0 && count(ev(polluxMourn.sim), 'HIT_START') === 0

  const stayHigh = setup()
  executeEnemyAbility(stayHigh.sim, stayHigh.foe, ability(BOSS_BEHAVIORS, 'Pollux, Netherwing Husk, Ferry of Souls', 'pollux_stay'), [stayHigh.heroes[0]!])
  const highEvents = atrophy(stayHigh.sim)
  const stayLow = setup()
  stayLow.heroes[0]!.hp = 10_000
  executeEnemyAbility(stayLow.sim, stayLow.foe, ability(BOSS_BEHAVIORS, 'Pollux, Netherwing Husk, Ferry of Souls', 'pollux_stay'), [stayLow.heroes[0]!])
  const convertOk = highEvents.length === 1 && amount(highEvents[0]!) === 3_800 && count(ev(stayHigh.sim), 'HIT_START') === 0 &&
    atrophy(stayLow.sim).length === 0 && count(ev(stayLow.sim), 'HIT_START', e => e.element === 'Quantum') === 1

  const buryHigh = setup(3)
  executeEnemyAbility(buryHigh.sim, buryHigh.foe, ability(BOSS_BEHAVIORS, 'Pollux, Netherwing Husk, Ferry of Souls', 'pollux_bury'), [])
  const buryHighEvents = atrophy(buryHigh.sim)
  const buryLow = setup(3)
  for (const hero of buryLow.heroes) hero.hp = 10_000
  executeEnemyAbility(buryLow.sim, buryLow.foe, ability(BOSS_BEHAVIORS, 'Pollux, Netherwing Husk, Ferry of Souls', 'pollux_bury'), [])
  const buryOk = buryHighEvents.length === 3 && buryHighEvents.every(e => e.element === 'Quantum' && amount(e) === 3_600) &&
    count(ev(buryHigh.sim), 'HIT_START') === 0 && atrophy(buryLow.sim).length === 0 &&
    count(ev(buryLow.sim), 'HIT_START', e => e.element === 'Quantum') === 3

  const gated = setup()
  executeEnemyAbility(gated.sim, gated.foe, ability(BOSS_BEHAVIORS, 'Guide of Withering and Decay', 'guide_stay'), [gated.heroes[0]!])
  const ungatedAtrophy = atrophy(gated.sim).length
  const fragrant = setup()
  fragrant.sim.addBuff(fragrant.foe, { id: 'fragrance_of_death', name: 'Fragrance of Death', mods: [], turns: Infinity, sourceId: fragrant.foe.id })
  executeEnemyAbility(fragrant.sim, fragrant.foe, ability(BOSS_BEHAVIORS, 'Guide of Withering and Decay', 'guide_stay'), [fragrant.heroes[0]!])
  const gateOk = ungatedAtrophy === 0 && atrophy(fragrant.sim).length === 1 && amount(atrophy(fragrant.sim)[0]!) === 3_000 &&
    count(ev(fragrant.sim), 'HIT_START', e => e.element === 'Quantum') === 1

  const guideBury = setup(3)
  executeEnemyAbility(guideBury.sim, guideBury.foe, ability(BOSS_BEHAVIORS, 'Guide of Withering and Decay', 'guide_bury'), [])
  const guideBuryUngated = atrophy(guideBury.sim).length
  const guideBuryFragrant = setup(3)
  guideBuryFragrant.sim.addBuff(guideBuryFragrant.foe, { id: 'fragrance_of_death', name: 'Fragrance of Death', mods: [], turns: Infinity, sourceId: guideBuryFragrant.foe.id })
  executeEnemyAbility(guideBuryFragrant.sim, guideBuryFragrant.foe, ability(BOSS_BEHAVIORS, 'Guide of Withering and Decay', 'guide_bury'), [])
  const guideBuryEvents = atrophy(guideBuryFragrant.sim)
  const guideBuryOk = guideBuryUngated === 0 && guideBuryEvents.length === 3 &&
    guideBuryEvents.every(e => e.element === 'Quantum' && amount(e) === 3_000) &&
    count(ev(guideBuryFragrant.sim), 'HIT_START', e => e.element === 'Quantum') === 3

  // Raw "The Dead Shan't Avoid" (enemies.json, The Long Arms of Sorrow): Blast 100% ATK Quantum to one
  // target and its adjacent targets; against targets with HP above 50%, deals Quantum Atrophy DMG of
  // 50% ATK + 5% Target Max HP instead (ATK 800, Max HP 20,000 -> 400 + 1,000 = 1,400; at/below 50% -> 100% ATK).
  // TurnManager/TargetResolver resolve targetRule 'blast' to [primary]; adjacency comes from roster order.
  const sorrowDead = ability(MOB_BEHAVIORS, 'The Long Arms of Sorrow', 'sorrow_dead')
  const armsHigh = setup(3)
  executeEnemyAbility(armsHigh.sim, armsHigh.foe, sorrowDead, [armsHigh.heroes[1]!])
  const armsHighEv = atrophy(armsHigh.sim)

  const armsEdge = setup(3)
  executeEnemyAbility(armsEdge.sim, armsEdge.foe, sorrowDead, [armsEdge.heroes[0]!])
  const armsEdgeEv = atrophy(armsEdge.sim)

  const armsLow = setup(3)
  for (const h of armsLow.heroes) h.hp = 10_000 // exactly 50% is NOT "above 50%"
  executeEnemyAbility(armsLow.sim, armsLow.foe, sorrowDead, [armsLow.heroes[1]!])
  const armsLowEv = atrophy(armsLow.sim)

  const armsMixed = setup(3)
  armsMixed.heroes[1]!.hp = 10_000
  executeEnemyAbility(armsMixed.sim, armsMixed.foe, sorrowDead, [armsMixed.heroes[1]!])
  const armsMixedAtrophy = atrophy(armsMixed.sim)
  const armsMixedHits = ev(armsMixed.sim).filter(e => e.type === 'HIT_START' && e.element === 'Quantum')

  const armsOk = armsHighEv.length === 3 &&
    armsHighEv.every(e => e.element === 'Quantum' && amount(e) === 1_400) &&
    armsHigh.heroes.every(h => armsHighEv.some(e => e.targetId === h.id)) &&
    count(ev(armsHigh.sim), 'HIT_START') === 0 &&
    armsEdgeEv.length === 2 && !armsEdgeEv.some(e => e.targetId === armsEdge.heroes[2]!.id) &&
    armsLowEv.length === 0 &&
    armsLow.heroes.every(h => count(ev(armsLow.sim), 'HIT_START', e => e.element === 'Quantum' && e.targetId === h.id) === 1) &&
    armsMixedAtrophy.length === 2 && !armsMixedAtrophy.some(e => e.targetId === armsMixed.heroes[1]!.id) &&
    armsMixedHits.length === 1 && armsMixedHits[0]!.targetId === armsMixed.heroes[1]!.id

  const logEvents = atrophy(mourn.sim)
  const logged = logEvents[0]
  const logOk = !!logged && logged.sourceId === mourn.foe.id && logged.payload?.label === 'To Mourn the Departing' &&
    logged.payload?.ignoresShields === true && logged.payload?.distributable === false &&
    typeof logged.payload?.hpAfter === 'number' && typeof logged.payload?.maxHp === 'number'

  return [
    check('P1.06.DATA.001', dataOk, 'raw Atrophy definition + 15%/30%/8% sources + 50% conversion'),
    check('P1.06.DMG.001', directOk, `loss=${hpBefore - hero.hp} shield=${shieldBuff?.shield} intercept=${intercepted} shieldEvents=${count(shieldLog, 'SHIELD_ABSORBED')}`),
    check('P1.06.DMG.002', normalOk, `normalIntercept=${normalIntercepted} normalHp=${normalHero.hp}/${normalHero.maxHp}`),
    check('P1.06.TGT.001', mournOk, `guide=${mournEvents.length}/${mournTargets.length}/${mournEvents.map(amount).join(',')} pollux=${polluxMournEvents.length}/${polluxMournTargets.length}/${polluxMournEvents.map(amount).join(',')} hits=${count(ev(mourn.sim), 'HIT_START') + count(ev(polluxMourn.sim), 'HIT_START')}`),
    check('P1.06.EXEC.001', convertOk, `high=${highEvents.length}/${highEvents.map(amount).join(',')} lowHits=${count(ev(stayLow.sim), 'HIT_START')}`),
    check('P1.06.EXEC.002', gateOk, `ungated=${ungatedAtrophy} gated=${atrophy(fragrant.sim).length} amount=${amount(atrophy(fragrant.sim)[0]!)}`),
    check('P1.06.EXEC.003', armsOk, `high=${armsHighEv.length}/${armsHighEv.map(amount).join(',')} edge=${armsEdgeEv.length} low=${armsLowEv.length}/${count(ev(armsLow.sim), 'HIT_START')} mixed=${armsMixedAtrophy.length}/${armsMixedHits.length}`),
    check('P1.06.EXEC.004', buryOk, `high=${buryHighEvents.length}/${buryHighEvents.map(amount).join(',')} lowAtrophy=${atrophy(buryLow.sim).length} lowHits=${count(ev(buryLow.sim), 'HIT_START')}`),
    check('P1.06.EXEC.005', guideBuryOk, `ungated=${guideBuryUngated} gated=${guideBuryEvents.length}/${guideBuryEvents.map(amount).join(',')} hits=${count(ev(guideBuryFragrant.sim), 'HIT_START')}`),
    check('P1.06.LOG.001', logOk, `source=${logged?.sourceId} label=${String(logged?.payload?.label)} flags=${String(logged?.payload?.ignoresShields)}/${String(logged?.payload?.distributable)}`),
  ]
}
