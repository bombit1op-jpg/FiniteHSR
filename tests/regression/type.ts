/**
 * P1.50 Type: pins the seven combat Types, kit/raw element identity, weakness/Toughness gating,
 * break debuff mapping, the Broken damage multiplier, and Type-keyed boost/vuln/RES/crit stats.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { dealDamage, makeRng } from '../../src/core/combat/DamageCalculator'
import { dmgBoostMult, resFactor, vulnMult } from '../../src/core/combat/StatResolver'
import { normElem, type DmgType, type Elem, type Unit } from '../../src/core/entities/Unit'
import type { Mod } from '../../src/core/effects/Buff'
import { KITS } from '../../src/core/kits'
import { raw } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
const ELEMS: Elem[] = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary']
const DMG_TYPES: DmgType[] = ['basic', 'skill', 'ult', 'fua', 'add', 'dot', 'break', 'elation']
const norm = (s: string): string => s.replace(/<[^>]*>/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const flat = (s: string): string => s.replace(/\s+/g, ' ')
const rawAlias: Record<string, string> = {
  march7th_the_hunt: 'March 7th',
  trailblazer_preservation: 'Trailblazer',
  trailblazer_harmony: 'Trailblazer',
  trailblazer_remembrance: 'Trailblazer',
  trailblazer_destruction: 'Trailblazer',
  trailblazer_elation: 'Trailblazer',
}
const charAlias: Record<string, string> = {
  march7th_the_hunt: 'March 7th',
  trailblazer_preservation: '{NICKNAME}',
  trailblazer_harmony: '{NICKNAME}',
  trailblazer_remembrance: '{NICKNAME}',
  trailblazer_destruction: '{NICKNAME}',
  trailblazer_elation: '{NICKNAME}',
}
const modBuffs = (mods: Mods, id: string) => mods.map(([stat, value], i) => ({
  id: `${id}_${i}`, name: `${id}_${i}`, turns: Infinity,
  mods: [{ stat: stat as Mod['stat'], value }],
}))

function mkUnit(side: 'ally' | 'enemy', elem: Elem, mods: Mods = [], maxToughness = 0): Unit {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem,
    base: { level: 80, hp: 1000, atk: 1000, def: 0, spd: 100, critRate: 0.5, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0,
    buffs: modBuffs(mods, `p50_${side}`), dots: [],
    toughness: maxToughness, maxToughness, broken: false, weaknesses: [], res: {},
  } as unknown as Unit
}

function battle(elem: Elem = 'Lightning') {
  const sim = prepareBattle({
    cycles: 1, seed: 7, team: [{ kitId: 'kafka' }],
    enemy: { name: 'P50 Foe', count: 1, hp: 1e9, spd: 1, level: 95, toughness: 60, weaknesses: [elem], atk: 800 },
  })
  const ally = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  const enemy = sim.roster.find(u => u.name === 'P50 Foe')!
  enemy.debuffRes = undefined
  enemy.effectRes = 0
  return { sim, ally, enemy }
}

export default function (): Case[] {
  const cases: Case[] = []
  const md = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Type.md'), 'utf8'))
  const typeRaw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')).Type as {
    text: string
    tables: Array<Array<Record<string, string>>>
  }
  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as Array<{ name: string; damage_type?: string }>

  const rows = typeRaw.tables.slice(0, 7).flat().filter(r => r['Combat Type'])
  const byType = new Map<string, string[]>()
  for (const row of rows) {
    const key = norm(String(row['Character']).replace(/&amp;/g, '&'))
    byType.set(key, [...(byType.get(key) ?? []), String(row['Combat Type'])])
  }
  const byChar = new Map<string, Array<{ name: string; damage_type?: string }>>()
  for (const c of chars) {
    const key = norm(c.name)
    byChar.set(key, [...(byChar.get(key) ?? []), c])
  }
  // Kits whose raw row exists must agree; brand-new kits may post-date the fandom snapshot.
  const kitRawOk = KITS.every(k => { const raw = byType.get(norm(rawAlias[k.id] ?? k.name)); return !raw || raw.includes(k.elem) })
  const kitCharOk = KITS.every(k => (byChar.get(norm(charAlias[k.id] ?? k.name)) ?? []).some(c => normElem(String(c.damage_type)) === k.elem))

  cases.push(raw('P1.50.DATA.001 raw Type definition and seven character tables',
    md.includes('There are seven Types in Honkai: Star Rail') &&
    md.includes('Each playable ally is assigned a single Type and their attacks deal matching DMG') &&
    md.includes('Allies do not have Toughness') &&
    md.includes('11.111...% more DMG') &&
    typeRaw.tables.length >= 7 && rows.length >= 93 && kitRawOk && kitCharOk,
    `tables=${typeRaw.tables.length} rows=${rows.length} kits=${KITS.length} raw=${kitRawOk} chars=${kitCharOk}`))

  for (const elem of ELEMS) {
    const other = ELEMS[(ELEMS.indexOf(elem) + 1) % ELEMS.length]!
    const boost = dmgBoostMult(modBuffs([[`dmg:${elem}`, 0.2], [`dmg:${other}`, 0.3]], 'boost'), elem, 'skill')
    const wrongBoost = dmgBoostMult(modBuffs([[`dmg:${elem}`, 0.2], [`dmg:${other}`, 0.3]], 'boost'), other, 'skill')
    const target = mkUnit('enemy', elem, [[`vuln:${elem}`, 0.2], [`vuln:${other}`, 0.3]])
    const vuln = vulnMult(target, elem, 'skill')
    const wrongVuln = vulnMult(target, other, 'skill')
    const resTarget = mkUnit('enemy', elem, [[`resRed:${elem}`, 0.2], [`resRed:${other}`, 0.3]])
    resTarget.res[elem] = 0.1
    resTarget.res[other] = 0.1
    const attacker = mkUnit('ally', elem, [[`resPen:${elem}`, 0.1], [`resPen:${other}`, 0.2]])
    const res = resFactor(resTarget, attacker.buffs, elem)
    const wrongRes = resFactor(resTarget, attacker.buffs, other)
    cases.push(t.ok(`P1.50.STAT.001 ${elem} keys apply only to matching element`,
      Math.abs(boost - 1.2) < 1e-9 && Math.abs(wrongBoost - 1.3) < 1e-9 &&
      Math.abs(vuln - 1.2) < 1e-9 && Math.abs(wrongVuln - 1.3) < 1e-9 &&
      Math.abs(res - 1.2) < 1e-9 && Math.abs(wrongRes - 1.4) < 1e-9,
      `dmg=${boost}/${wrongBoost} vuln=${vuln}/${wrongVuln} res=${res}/${wrongRes}`))
  }

  for (const type of DMG_TYPES) {
    const plain = dealDamage({ attacker: mkUnit('ally', 'Fire'), target: mkUnit('enemy', 'Fire'), elem: 'Fire', type, statValue: 1000, mult: 1, forceCrit: true }, makeRng(7)).dmg
    const tagged = dealDamage({
      attacker: mkUnit('ally', 'Fire', [[`critDmg:${type}`, 0.5]]),
      target: mkUnit('enemy', 'Fire', [[`critDmgTaken:${type}`, 0.25]]),
      elem: 'Fire', type, statValue: 1000, mult: 1, forceCrit: true,
    }, makeRng(7)).dmg
    cases.push(t.near(`P1.50.STAT.002 ${type} crit tags enter the same crit multiplier`, tagged / plain, 1.5, 1e-6))
  }

  const intact = dealDamage({ attacker: mkUnit('ally', 'Fire'), target: mkUnit('enemy', 'Fire', [], 60), elem: 'Fire', type: 'basic', statValue: 1e6, mult: 1, canCrit: false }, makeRng(7)).dmg
  const brokenTarget = mkUnit('enemy', 'Fire', [], 60)
  brokenTarget.broken = true
  const broken = dealDamage({ attacker: mkUnit('ally', 'Fire'), target: brokenTarget, elem: 'Fire', type: 'basic', statValue: 1e6, mult: 1, canCrit: false }, makeRng(7)).dmg
  cases.push(t.near('P1.50.DMG.001 Broken target takes 11.111...% more DMG', broken / intact, 1 / 0.9, 1e-5))

  const weak = battle('Lightning')
  weak.sim.breaks.applyToughness(weak.ally, weak.enemy, 'Lightning', 60, 0)
  const noWeak = battle('Lightning')
  noWeak.sim.breaks.applyToughness(noWeak.ally, noWeak.enemy, 'Fire', 60, 0)
  cases.push(t.eq('P1.50.EXEC.001 weak Type hit reduces Toughness, off-Type hit does not', weak.enemy.toughness, 0))
  cases.push(t.eq('P1.50.EXEC.002 off-Type hit leaves Toughness unchanged', noWeak.enemy.toughness, 60))

  const implant = battle('Fire')
  implant.sim.applyWeakness(implant.ally, implant.enemy, 'Fire')
  implant.sim.applyToughness(implant.ally, implant.enemy, 'Fire', 60, 0)
  implant.sim.applyWeakness(implant.ally, implant.ally, 'Lightning')
  cases.push(t.ok('P1.50.EXEC.003 implanted weakness applies; allies cannot gain weaknesses',
    implant.enemy.toughness === 0 && !implant.ally.weaknesses.length))

  const marks: Record<Elem, string> = {
    Physical: 'Bleed', Fire: 'Burn', Ice: 'Freeze', Lightning: 'Shock',
    Wind: 'WindShear', Quantum: 'Entanglement', Imaginary: 'Imprisonment',
  }
  for (const elem of ELEMS) {
    const b = battle()
    b.sim.breaks.applyBreakDebuff(b.ally, b.enemy, elem)
    const dot = b.enemy.dots.find(d => d.kind === marks[elem])
    cases.push(t.ok(`P1.50.EXEC.004 ${elem} break inflicts ${marks[elem]}`, !!dot, `dot=${dot?.kind}`))
  }

  const allyDot = battle()
  allyDot.sim.applyDot(allyDot.ally, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: allyDot.enemy })
  const hpBefore = allyDot.ally.hp
  ;(allyDot.sim as unknown as { turnPrologue(u: Unit): void }).turnPrologue(allyDot.ally)
  cases.push(t.ok('P1.50.EXEC.005 enemy Type debuff ticks on an ally without Toughness',
    allyDot.ally.hp < hpBefore && allyDot.ally.maxToughness === 0 && !allyDot.ally.broken,
    `hp=${hpBefore}->${allyDot.ally.hp}`))

  const recovery = battle()
  recovery.enemy.broken = true
  recovery.enemy.toughness = 0
  ;(recovery.sim as unknown as { turnPrologue(u: Unit): void }).turnPrologue(recovery.enemy)
  cases.push(t.ok('P1.50.EXEC.006 Broken state ends at the next turn start',
    !recovery.enemy.broken && recovery.enemy.toughness === recovery.enemy.maxToughness))

  return cases
}
