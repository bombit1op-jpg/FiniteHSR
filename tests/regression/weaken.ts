/**
 * P1.54 Weaken: pins outgoing-DMG-down semantics across damage paths and runtime actors.
 * Raw canon makes Weaken source-side (1 - Weaken), additive, clamped at zero, and exempt for
 * Break-related and Elation DMG; this suite also pins Cipher/Natasha/Luocha application.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { computeBreakDamage, computeDotDamage, dealDamage, dealElationDamage, makeRng } from '../../src/core/combat/DamageCalculator'
import type { Buff } from '../../src/core/effects/Buff'
import type { DmgType, Elem, Unit } from '../../src/core/entities/Unit'
import { mob, raw, run } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
const flat = (s: string): string => s.replace(/\s+/g, ' ')
const modBuffs = (mods: Mods, id: string, stacks = 1): Buff[] => mods.map(([stat, value], i) => ({
  id: `${id}_${i}`, name: `${id}_${i}`, turns: 99, stacks,
  mods: [{ stat: stat as Buff['mods'][number]['stat'], value }],
}) as Buff)
function mkUnit(side: 'ally' | 'enemy', elem: Elem, mods: Mods = []): Unit {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem,
    base: { level: 80, hp: 1000, atk: 1000, def: 0, spd: 100, critRate: 0.5, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0,
    buffs: modBuffs(mods, `p54_${side}`), dots: [],
    toughness: 0, maxToughness: 0, broken: false, weaknesses: [], res: {},
  } as unknown as Unit
}
const attack = (a: Unit, target: Unit, elem: Elem, type: DmgType = 'skill'): number => dealDamage({
  attacker: a, target, elem, type, statValue: 1000, mult: 1, canCrit: false,
}, makeRng(7)).dmg
const strike = (attackerMods: Mods = [], targetMods: Mods = []): number =>
  attack(mkUnit('ally', 'Fire', attackerMods), mkUnit('enemy', 'Fire', targetMods), 'Fire')
const dotDmg = (attackerMods: Mods = [], targetMods: Mods = []): number => computeDotDamage(
  mkUnit('ally', 'Wind', attackerMods), mkUnit('enemy', 'Wind', targetMods),
  { kind: 'WindShear', elem: 'Wind', baseDmg: 1000, turns: 2 },
)
const breakDmg = (attackerMods: Mods = []): number => computeBreakDamage({
  attacker: mkUnit('ally', 'Fire', attackerMods), target: mkUnit('enemy', 'Fire'),
  elem: 'Fire', kind: 'break', baseDmgOverride: 1000,
})
const elationDmg = (attackerMods: Mods = []): number => dealElationDamage({
  attacker: mkUnit('ally', 'Fire', attackerMods), target: mkUnit('enemy', 'Fire'),
  elem: 'Fire', type: 'elation', statValue: 1000, mult: 1, canCrit: false,
}, makeRng(7)).dmg
function battle(allyWeaken = 0, foeWeaken = 0) {
  const sim = prepareBattle({
    cycles: 1, seed: 7, team: [{ kitId: 'kafka', stats: { atk: 1000 }, traces: false, eidolon: 0 }],
    enemy: { name: 'P54 Foe', count: 1, hp: 1e9, spd: 1, level: 95, toughness: 0, weaknesses: [], atk: 800 },
  })
  const ally = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  const foe = sim.roster.find(u => u.name === 'P54 Foe')!
  if (allyWeaken) sim.addBuff(ally, { id: 'p54_ally_weaken', name: 'p54_ally_weaken', turns: 99, mods: [{ stat: 'weaken', value: allyWeaken }] })
  if (foeWeaken) sim.addBuff(foe, { id: 'p54_foe_weaken', name: 'p54_foe_weaken', turns: 99, mods: [{ stat: 'weaken', value: foeWeaken }] })
  return { sim, ally, foe }
}
const allyHit = (attackerWeaken: number, targetWeaken: number): number => {
  const { sim, ally, foe } = battle(attackerWeaken, targetWeaken)
  return sim.hit(ally, foe, { type: 'skill', elem: 'Fire', mult: 1, statValue: 1000, canCrit: false, label: 'P54 probe' })
}
const enemyHit = (attackerWeaken: number, targetWeaken: number): number => {
  const { sim, ally, foe } = battle(targetWeaken, attackerWeaken)
  const before = ally.hp
  ;(sim as unknown as { turns: { enemyTurn(e: Unit, tc: number): void } }).turns.enemyTurn(foe, 1)
  return before - ally.hp
}

export default function (): Case[] {
  const cases: Case[] = []
  const cm = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')).Weaken as {
    text: string
    tables: Array<Array<Record<string, string>>>
  }
  const rawText = flat(cm.text)
  const md = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Weaken.md'), 'utf8'))
  const abilities = cm.tables[0] ?? []
  const bonus = cm.tables[1] ?? []
  const eidolons = cm.tables[2] ?? []
  const enemies = cm.tables[3] ?? []
  cases.push(raw('P1.54.DATA.001 raw Weaken definition + carrier tables',
    rawText.includes('hidden stat') && rawText.includes('decreases DMG dealt by a percentage') &&
    rawText.includes('both characters and enemies') &&
    rawText.includes('1 &#x2212; Weaken') &&
    rawText.includes('Weakness Break -related DMG and Elation DMG are not affected') &&
    md.includes('1 - Weaken') && abilities.length === 2 && bonus.length === 1 &&
    eidolons.length === 1 && enemies.length === 7,
    `abilities=${abilities.length} bonus=${bonus.length} eidolons=${eidolons.length} enemies=${enemies.length}`))
  cases.push(raw('P1.54.DATA.002 raw carrier values',
    flat(JSON.stringify([abilities, bonus, eidolons])).includes('10%') &&
    flat(JSON.stringify(abilities)).includes('30%') &&
    flat(JSON.stringify(bonus)).includes('15%') &&
    flat(JSON.stringify(eidolons)).includes('12%')))

  const plain = strike()
  cases.push(t.near('P1.54.CHAIN.001 attacker Weaken scales outgoing DMG', strike([['weaken', 0.4]]) / plain, 0.6, 1e-6))
  cases.push(t.ok('P1.54.CHAIN.002 target Weaken does not change incoming DMG', strike([], [['weaken', 0.4]]) === plain))
  const stacked = strike([['weaken', 0.2], ['weaken', 0.15], ['weaken', 0.05]])
  cases.push(t.near('P1.54.CHAIN.003 Weaken sources add before one multiplier', stacked / plain, 0.6, 1e-6))
  cases.push(t.ok('P1.54.CHAIN.004 Weaken clamps at zero', strike([['weaken', 1.5]]) === 0))

  const dotPlain = dotDmg()
  cases.push(t.near('P1.54.PATH.001 DoT is affected by source Weaken', dotDmg([['weaken', 0.4]]) / dotPlain, 0.6, 1e-6))
  cases.push(t.ok('P1.54.PATH.002 DoT ignores target Weaken', dotDmg([], [['weaken', 0.4]]) === dotPlain))
  const breakPlain = breakDmg()
  cases.push(t.ok('P1.54.PATH.003 Break DMG is exempt', breakDmg([['weaken', 0.4]]) === breakPlain))
  const elationPlain = elationDmg()
  cases.push(t.ok('P1.54.PATH.004 Elation DMG is exempt', elationDmg([['weaken', 0.4]]) === elationPlain))

  const runtimeAllyPlain = allyHit(0, 0)
  cases.push(t.near('P1.54.EXEC.001 ally attacks apply their Weaken to hits', allyHit(0.4, 0) / runtimeAllyPlain, 0.6, 0.002))
  const runtimeEnemyPlain = enemyHit(0, 0)
  cases.push(t.near('P1.54.EXEC.002 default enemy attacks apply enemy Weaken', enemyHit(0.4, 0) / runtimeEnemyPlain, 0.6, 0.02))
  cases.push(t.ok('P1.54.EXEC.003 weakened target does not take more DMG',
    allyHit(0, 0.4) === runtimeAllyPlain && enemyHit(0, 0.4) === runtimeEnemyPlain))

  const cipherSim = prepareBattle({
    cycles: 1, seed: 7, team: [{ kitId: 'cipher' }],
    enemy: { name: 'P54 Cipher Foe', count: 1, hp: 1e9, spd: 1, level: 95, toughness: 0, weaknesses: [], atk: 800 },
  })
  const cipher = cipherSim.roster.find(u => u.kitId === 'cipher')!
  const cipherFoe = cipherSim.roster.find(u => u.name === 'P54 Cipher Foe')!
  cipherSim.performAbility(cipherSim.kits.get('cipher')!, cipher, { kind: 'skill' }, cipherSim.rt(cipher))
  const cipherWeaken = cipherFoe.buffs.find(b => b.id === 'cipher_weaken')
  cases.push(raw('P1.54.APPLY.001 Cipher Skill applies real Weaken for 2 turns',
    !!cipherWeaken && cipherWeaken.turns === 2 &&
    cipherWeaken.mods.some(m => m.stat === 'weaken' && Math.abs(m.value - 0.1) < 1e-9),
    JSON.stringify(cipherWeaken)))

  const natasha = run({ team: [{ kitId: 'natasha' }], enemy: mob({ count: 2 }), techniques: ['natasha'], cycles: 1 })
  const natashaWeaken = natasha.buffLog.filter(b => b.id === 'natasha_tech_weaken' &&
    (b.mods ?? []).some(m => m.stat === 'weaken' && Math.abs(m.value - 0.3) < 1e-9))
  cases.push(raw('P1.54.APPLY.002 Natasha Technique applies 30% Weaken to all enemies',
    natashaWeaken.length === 2, `entries=${natashaWeaken.length}`))

  const luocha = run({ team: [{ kitId: 'luocha', eidolon: 4 }], enemy: mob({ count: 2 }), techniques: ['luocha'], cycles: 1 })
  const luochaWeaken = luocha.buffLog.filter(b => b.id === 'luocha_e4' &&
    (b.mods ?? []).some(m => m.stat === 'weaken' && Math.abs(m.value - 0.12) < 1e-9))
  cases.push(raw('P1.54.APPLY.003 Luocha E4 applies 12% Weaken while Zone is active',
    luochaWeaken.length === 2, `entries=${luochaWeaken.length}`))

  return cases
}
