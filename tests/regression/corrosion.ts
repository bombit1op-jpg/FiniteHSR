/**
 * P1.11 Corrosion: enemy HP-loss conversion, permanent non-DoT lifetime, 20% restore per attacked
 * target, restorative-dispel Renewal, next-attack damage window, and event/source attribution.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { raw as check } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { CORROSION_ID, CORROSION_RENEWAL_ID, corrosionAmount, corrosionOf } from '../../src/core/effects/Corrosion'

type Ev = { type: string; sourceId?: string; targetId?: string; payload?: Record<string, unknown> }

const ev = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const find = (list: Ev[], type: string, pred?: (e: Ev) => boolean): Ev | undefined => list.find(e => e.type === type && (!pred || pred(e)))
const count = (list: Ev[], type: string, pred?: (e: Ev) => boolean): number => list.filter(e => e.type === type && (!pred || pred(e))).length

function setup(): { sim: Simulator; hero: ReturnType<Simulator['addChar']>; foes: ReturnType<Simulator['addEnemy']>[] } {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const hero = sim.addChar('gepard', 'Probe Ally', { hp: 20_000, spd: 100 })
  const foes = [
    sim.addEnemy({ name: 'Probe Foe A', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Imaginary'], atk: 800 }),
    sim.addEnemy({ name: 'Probe Foe B', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Imaginary'], atk: 800 }),
  ]
  return { sim, hero, foes }
}

function damage(sim: Simulator, label: string): number {
  const e = find(ev(sim), 'DAMAGE_DEALT', x => x.payload?.label === label)
  return typeof e?.payload?.amount === 'number' ? e.payload.amount : NaN
}

export default function (): Case[] {
  const mechanics = readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')
  const enemies = readFileSync(join(REPO_ROOT, 'hsr-data/enemies.json'), 'utf8')
  const dataOk = mechanics.includes('20% Per Target') && mechanics.includes('Renewal.') &&
    mechanics.includes("The next attack's DMG dealt increases by 30%.") &&
    enemies.includes("Black Tide's Corroded Daemon") && enemies.includes('Filth Eater') &&
    enemies.includes('Corrosion') && enemies.includes('Renewal')

  const exec = setup()
  executeEnemyAbility(exec.sim, exec.foes[0], {
    id: 'probe_corrode', name: 'Corroding Strike', targetRule: 'single',
    effects: [
      { op: 'attack', mult: 1, elem: 'Physical', type: 'skill' },
      { op: 'corrosion', hpRatio: 0.5 },
    ],
  }, [exec.hero])
  const execEvents = ev(exec.sim)
  const applied = find(execEvents, 'DEBUFF_APPLIED', e => e.payload?.id === CORROSION_ID)
  const loss = exec.hero.maxHp - exec.hero.hp
  const execOk = !!applied && applied.sourceId === exec.foes[0].id &&
    Math.abs(corrosionAmount(exec.hero) - Math.floor(loss * 0.5)) <= 1 &&
    count(execEvents, 'DOT_APPLIED') === 0 && count(execEvents, 'DOT_TICK') === 0

  const life = setup()
  life.sim.applyCorrosion(life.foes[0], life.hero, 1000, 'probe_corrode', 'Corroding Strike')
  const turns = corrosionOf(life.hero)?.turns
  life.sim.turns.turnPrologue(life.hero)
  const lifeEvents = ev(life.sim)
  const lifeOk = turns === Infinity && !!corrosionOf(life.hero) && corrosionAmount(life.hero) === 1000 &&
    count(lifeEvents, 'DOT_APPLIED') === 0 && count(lifeEvents, 'DOT_TICK') === 0 &&
    count(lifeEvents, 'ACTION_SKIPPED', e => e.payload?.reason === 'corrosion') === 0

  const hits = setup()
  hits.sim.applyCorrosion(hits.foes[0], hits.hero, 1000, 'probe_corrode', 'Corroding Strike')
  hits.hero.hp = 10_000
  hits.sim.hitAoe(hits.hero, { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Corrosion AoE' })
  const restored = hits.hero.hp - 10_000
  const hitOk = restored >= 398 && restored <= 402 && corrosionAmount(hits.hero) === 1000 - restored &&
    count(ev(hits.sim), 'HEAL_APPLIED', e => e.sourceId === hits.hero.id) === 2

  const plain = setup()
  plain.sim.hit(plain.hero, plain.foes[0], { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Renewal Probe' })
  const renewed = setup()
  renewed.sim.applyCorrosion(renewed.foes[0], renewed.hero, 1000, 'probe_corrode', 'Corroding Strike')
  renewed.sim.heal(renewed.hero, 1, renewed.foes[0])
  const hasRenewal = renewed.hero.buffs.some(b => b.id === CORROSION_RENEWAL_ID && b.mods.some(m => m.stat === 'dmgAll' && m.value === 0.3))
  renewed.sim.hit(renewed.hero, renewed.foes[0], { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Renewal Probe' })
  renewed.sim.events.fireAllyActionEnd(renewed.hero)
  const baseDamage = damage(plain.sim, 'Renewal Probe')
  const boostDamage = damage(renewed.sim, 'Renewal Probe')
  const dmgOk = baseDamage > 0 && hasRenewal && Math.abs(boostDamage / baseDamage - 1.3) < 0.01 &&
    !renewed.hero.buffs.some(b => b.id === CORROSION_RENEWAL_ID)

  const logs = setup()
  logs.sim.applyCorrosion(logs.foes[0], logs.hero, 1000, 'probe_corrode', 'Corroding Strike')
  logs.hero.hp = 10_000
  logs.sim.hit(logs.hero, logs.foes[0], { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Corrosion Log' })
  const dispel = setup()
  dispel.sim.applyCorrosion(dispel.foes[0], dispel.hero, 1000, 'probe_corrode', 'Corroding Strike')
  dispel.sim.heal(dispel.hero, 1, dispel.foes[0])
  const logEvents = ev(logs.sim)
  const dispelEvents = ev(dispel.sim)
  const resource = find(logEvents, 'RESOURCE_CHANGED', e => e.payload?.action === 'restore')
  const heal = find(logEvents, 'HEAL_APPLIED', e => e.sourceId === logs.hero.id)
  const dispelled = find(dispelEvents, 'DISPELLED', e => e.payload?.id === CORROSION_ID)
  const renewalApplied = find(dispelEvents, 'BUFF_APPLIED', e => e.payload?.id === CORROSION_RENEWAL_ID)
  const logOk = !!resource && resource.sourceId === logs.hero.id && !!heal && !!dispelled &&
    dispelled.payload?.dispelledBy === dispel.foes[0].id && !!renewalApplied && !corrosionOf(dispel.hero)

  return [
    check('P1.11.DATA.001 raw Corrosion and Renewal contract', dataOk),
    check('P1.11.EXEC.001 enemy HP loss converts to sourced Corrosion, no DoT', execOk, `loss=${loss} pool=${corrosionAmount(exec.hero)}`),
    check('P1.11.LIFE.001 Corrosion is permanent and never ticks', lifeOk, `turns=${String(turns)}`),
    check('P1.11.HIT.001 AoE restores 20% per distinct target', hitOk, `restored=${restored} pool=${corrosionAmount(hits.hero)}`),
    check('P1.11.DMG.001 Renewal boosts next attack by 30% then expires', dmgOk, `base=${baseDamage} boost=${boostDamage}`),
    check('P1.11.LOG.001 Corrosion restore and restorative dispel are observable', logOk,
      `res=${!!resource} heal=${!!heal} dispel=${JSON.stringify(dispelled?.payload)} renewal=${!!renewalApplied}`),
  ]
}
