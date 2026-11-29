/**
 * P1.04 Alien Dream: data variants, application/source, two-turn action lock with Max HP regen,
 * vulnerability window, dispel-on-attack, and event attribution through shared primitives.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { raw as check } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { BOSS_BEHAVIORS } from '../../src/core/enemy/profiles'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { vulnMult } from '../../src/core/combat/StatResolver'
import { ALIEN_DREAM_ID, ALIEN_DREAM_NAME, alienDreamOf, applyAlienDream } from '../../src/core/effects/AlienDream'

type Ev = { type: string; sourceId?: string; targetId?: string; payload?: Record<string, unknown> }

const ev = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const find = (list: Ev[], type: string, pred?: (e: Ev) => boolean): Ev | undefined => list.find(e => e.type === type && (!pred || pred(e)))
const count = (list: Ev[], type: string, pred?: (e: Ev) => boolean): number => list.filter(e => e.type === type && (!pred || pred(e))).length

function setup(): { sim: Simulator; hero: ReturnType<Simulator['addChar']>; foe: ReturnType<Simulator['addEnemy']> } {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const hero = sim.addChar('gepard', 'Probe Ally', { hp: 20_000, spd: 100 })
  const foe = sim.addEnemy({ name: 'Probe Enemy', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Imaginary'], atk: 800 })
  return { sim, hero, foe }
}

function mark(sim: Simulator, foe: ReturnType<Simulator['addEnemy']>, hero: ReturnType<Simulator['addChar']>): void {
  applyAlienDream(sim, foe, hero, { chance: 1, healPct: 0.35, vuln: 0.5, abilityId: 'probe_calm', abilityName: 'All Is Calm' })
}

function manualMark(sim: Simulator, foe: ReturnType<Simulator['addEnemy']>, hero: ReturnType<Simulator['addChar']>): void {
  sim.addBuff(hero, {
    id: ALIEN_DREAM_ID, name: ALIEN_DREAM_NAME, mods: [{ stat: 'vulnAll', value: 0.5 }],
    turns: 2, debuff: true, payload: 0.35, sourceId: foe.id, appliedById: foe.id,
  })
}

function damage(sim: Simulator, label: string): number {
  const e = find(ev(sim), 'DAMAGE_DEALT', x => x.payload?.label === label)
  return typeof e?.payload?.amount === 'number' ? e.payload.amount : NaN
}

export default function (): Case[] {
  const mechanics = readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')
  const enemies = readFileSync(join(REPO_ROOT, 'hsr-data/enemies.json'), 'utf8')
  const profileJson = JSON.stringify(BOSS_BEHAVIORS)
  const dataOk = mechanics.includes('(2 Turns)') && mechanics.includes('(5% Max HP)') && mechanics.includes('(35% Max HP)') &&
    mechanics.includes('(50%)') && mechanics.includes('(20%)') && enemies.includes('200% Base Chance') &&
    enemies.includes('120% Base Chance') && profileJson.includes('"healPct":0.35') && profileJson.includes('"healPct":0.05')

  const stat = setup()
  mark(stat.sim, stat.foe, stat.hero)
  const statBuff = alienDreamOf(stat.hero)
  const statOk = !!statBuff && statBuff.sourceId === stat.foe.id && statBuff.payload === 0.35 &&
    statBuff.mods.some(m => m.stat === 'vulnAll' && m.value === 0.5) &&
    Math.abs(vulnMult(stat.hero, 'Imaginary', 'skill') - 1.5) < 1e-9

  const apply = setup()
  executeEnemyAbility(apply.sim, apply.foe, {
    id: 'probe_calm', name: 'All Is Calm', targetRule: 'single',
    effects: [{ op: 'alienDream', chance: 1, healPct: 0.35, vuln: 0.5 }],
  }, [apply.hero])
  const applyEvents = ev(apply.sim)
  const applied = find(applyEvents, 'DEBUFF_APPLIED', e => e.payload?.id === ALIEN_DREAM_ID)
  const control = find(applyEvents, 'CONTROL_APPLIED', e => e.payload?.id === ALIEN_DREAM_ID)
  const applyOk = !!applied && !!control && applied.sourceId === apply.foe.id && control.sourceId === apply.foe.id

  const life = setup()
  mark(life.sim, life.foe, life.hero)
  life.hero.hp = 10_000
  const p1 = life.sim.turns.turnPrologue(life.hero)
  const hp1 = life.hero.hp
  const p2 = life.sim.turns.turnPrologue(life.hero)
  const lifeEvents = ev(life.sim)
  const skips = count(lifeEvents, 'ACTION_SKIPPED', e => e.payload?.reason === 'alien_dream')
  const heals = count(lifeEvents, 'HEAL_APPLIED', e => e.sourceId === life.foe.id)
  const expiry = find(lifeEvents, 'CONTROL_EXPIRED', e => e.payload?.id === ALIEN_DREAM_ID)
  const lifeOk = p1 === 'frozen' && p2 === 'frozen' && hp1 > 10_000 && heals >= 2 && skips === 2 && !!expiry && !alienDreamOf(life.hero)

  const plain = setup()
  plain.sim.hit(plain.foe, plain.hero, { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Alien Probe' })
  const hit = setup()
  manualMark(hit.sim, hit.foe, hit.hero)
  hit.sim.hit(hit.foe, hit.hero, { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Alien Probe' })
  const plainDamage = damage(plain.sim, 'Alien Probe')
  const markedDamage = damage(hit.sim, 'Alien Probe')
  const hitEvents = ev(hit.sim)
  const dmgIdx = hitEvents.findIndex(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Alien Probe')
  const dispelIdx = hitEvents.findIndex(e => e.type === 'DISPELLED' && e.payload?.id === ALIEN_DREAM_ID)
  const hitOk = plainDamage > 0 && Math.abs(markedDamage / plainDamage - 1.5) < 0.01 && dmgIdx >= 0 && dispelIdx > dmgIdx && !alienDreamOf(hit.hero)

  const add = setup()
  manualMark(add.sim, add.foe, add.hero)
  add.sim.hit(add.sim.allies('enemy')[0]!, add.hero, { mult: 1, elem: 'Imaginary', type: 'add', label: 'Alien Additional' })
  const addOk = !!alienDreamOf(add.hero) && count(ev(add.sim), 'DISPELLED', e => e.payload?.id === ALIEN_DREAM_ID) === 0

  const builtinPlain = setup()
  builtinPlain.sim.turns.enemyTurn(builtinPlain.foe, 1)
  const builtinMarked = setup()
  mark(builtinMarked.sim, builtinMarked.foe, builtinMarked.hero)
  builtinMarked.sim.turns.enemyTurn(builtinMarked.foe, 1)
  const builtinPlainLoss = builtinPlain.hero.maxHp - builtinPlain.hero.hp
  const builtinMarkedLoss = builtinMarked.hero.maxHp - builtinMarked.hero.hp
  const builtinDispel = find(ev(builtinMarked.sim), 'DISPELLED', e => e.payload?.id === ALIEN_DREAM_ID)
  const builtinOk = builtinPlainLoss > 0 && Math.abs(builtinMarkedLoss / builtinPlainLoss - 1.5) < 0.01 && !!builtinDispel && !alienDreamOf(builtinMarked.hero)

  const log = setup()
  mark(log.sim, log.foe, log.hero)
  log.hero.hp = 10_000
  log.sim.turns.turnPrologue(log.hero)
  log.sim.hit(log.foe, log.hero, { mult: 1, elem: 'Imaginary', type: 'skill', label: 'Alien Log' })
  const logEvents = ev(log.sim)
  const heal = find(logEvents, 'HEAL_APPLIED')
  const dispel = find(logEvents, 'DISPELLED', e => e.payload?.id === ALIEN_DREAM_ID)
  const logOk = heal?.sourceId === log.foe.id && dispel?.payload?.dispelledBy === log.foe.id && dispel.sourceId === log.foe.id

  return [
    check('P1.04.DATA.001', dataOk, 'raw variants + authored enemy specs'),
    check('P1.04.STAT.001', statOk, `source=${statBuff?.sourceId} payload=${statBuff?.payload} vuln=${vulnMult(stat.hero, 'Imaginary', 'skill')}`),
    check('P1.04.EXEC.001', applyOk, `debuff=${!!applied} control=${!!control}`),
    check('P1.04.LIFE.001', lifeOk, `p1=${p1} p2=${p2} hp1=${hp1} skips=${skips} heals=${heals}`),
    check('P1.04.TRG.001', hitOk, `plain=${plainDamage} marked=${markedDamage} dmgIdx=${dmgIdx} dispelIdx=${dispelIdx}`),
    check('P1.04.TRG.002', addOk, `buff=${!!alienDreamOf(add.hero)} dispels=${count(ev(add.sim), 'DISPELLED', e => e.payload?.id === ALIEN_DREAM_ID)}`),
    check('P1.04.TRG.003', builtinOk, `plainLoss=${builtinPlainLoss} markedLoss=${builtinMarkedLoss} dispel=${!!builtinDispel}`),
    check('P1.04.LOG.001', logOk, `healSrc=${heal?.sourceId} dispelBy=${String(dispel?.payload?.dispelledBy)} originalSrc=${dispel?.sourceId}`),
  ]
}
