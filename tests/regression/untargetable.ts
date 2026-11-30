/**
 * P1.51 Untargetable: pins raw eligibility semantics, isFieldUnit filtering, resolver fallback for
 * forced/marked/locked/rules, and runtime enemy targeting against untargetable allies/enemies.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { resolveTargets, type TargetRule } from '../../src/core/combat/TargetResolver'
import { isFieldUnit, type Unit } from '../../src/core/entities/Unit'
import { raw } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Over = Partial<Pick<Unit, 'kind' | 'dead' | 'fled' | 'departedFlag' | 'untargetable' | 'sharesOwnerBuffs' | 'hp' | 'aggro'>>
const mkUnit = (id: string, over: Over = {}): Unit => ({
  id, name: id, side: 'enemy', kind: 'enemy', elem: 'Fire', hp: 1000, maxHp: 1000,
  aggro: 100, buffs: [], dots: [], ...over,
} as unknown as Unit)
const rng = (): number => 0.999
const rules: TargetRule[] = ['single', 'aggro', 'weighted_aggro', 'lowest_hp', 'highest_hp', 'random']

function battle(allyIds: string[], untargetable: string | undefined, count = 1) {
  const sim = prepareBattle({
    cycles: 2, seed: 11,
    team: allyIds.map(kitId => ({ kitId })),
    enemy: { name: 'P51 Foe', count, hp: 1e6, spd: 1, level: 95, toughness: 60, weaknesses: ['Lightning'], atk: 800 },
  })
  const foes = sim.roster.filter(u => u.side === 'enemy' && u.kind === 'enemy')
  if (untargetable) for (const u of sim.roster.filter(x => allyIds.includes(x.kitId ?? '') && x.name === untargetable)) u.untargetable = true
  const enemy = foes[0]!
  return { sim, foes, enemy, allies: allyIds.map(kitId => sim.roster.find(u => u.kitId === kitId)!) }
}

export default function (): Case[] {
  const cases: Case[] = []
  const cm = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')).Untargetable as {
    text: string
    tables: Array<Array<Record<string, string>>>
  }
  const bossRows = cm.tables[0] ?? []
  const bossNames = bossRows.map(r => r.Enemy)
  cases.push(raw('P1.51.DATA.001 raw Untargetable definition and eight boss rows',
    cm.text.includes('cannot be directly selected or attacked') &&
    cm.text.includes('temporary state') && cm.text.includes('last the entire battle') &&
    bossRows.length === 8 && bossNames.includes('Cirrus') && bossNames.includes('Cirrus (Complete)') &&
    bossNames.includes('Doomsday Beast') && bossNames.includes('Ten Stonehearts: Aventurine of Stratagems') &&
    bossNames.includes('The Giver, Master of Legions, Lance of Fury'),
    `rows=${bossRows.length}`))

  const normal = mkUnit('normal')
  const untargetable = mkUnit('untargetable', { untargetable: true })
  const fled = mkUnit('fled', { fled: true })
  const departed = mkUnit('departed', { departedFlag: true })
  const dead = mkUnit('dead', { dead: true })
  const timer = mkUnit('timer', { kind: 'timer' })
  const summon = mkUnit('summon', { kind: 'summon', sharesOwnerBuffs: true })
  const memosprite = mkUnit('memosprite', { kind: 'summon', sharesOwnerBuffs: false })
  cases.push(raw('P1.51.ELIG.001 isFieldUnit removes untargetable and all off-field kinds',
    isFieldUnit(normal) && isFieldUnit(memosprite) &&
    !isFieldUnit(untargetable) && !isFieldUnit(fled) && !isFieldUnit(departed) &&
    !isFieldUnit(dead) && !isFieldUnit(timer) && !isFieldUnit(summon)))

  const pool = [normal, untargetable, mkUnit('other', { hp: 500, aggro: 50 })]
  for (const rule of rules) {
    const sel = resolveTargets({ actorId: 'a', rule, candidates: pool, rng })
    cases.push(raw(`P1.51.RESOLVE.001 ${rule} excludes untargetable`, sel.targets.length === 1 &&
      !sel.targets.includes(untargetable) && !sel.candidates.includes(untargetable.name),
      `target=${sel.targets[0]?.name} rule=${sel.rule}`))
  }
  const aoe = resolveTargets({ actorId: 'a', rule: 'aoe', candidates: pool, rng })
  const self = resolveTargets({ actorId: 'a', rule: 'self', candidates: pool, rng })
  cases.push(raw('P1.51.RESOLVE.002 AoE excludes untargetable; self targets nobody',
    aoe.targets.length === 2 && !aoe.targets.includes(untargetable) && self.targets.length === 0))

  for (const key of ['forcedTarget', 'markedTarget', 'lockedTarget'] as const) {
    const sel = resolveTargets({ actorId: 'a', rule: 'single', candidates: pool, [key]: untargetable, rng })
    cases.push(raw(`P1.51.RESOLVE.003 untargetable ${key} falls back`, sel.targets.length === 1 &&
      !sel.targets.includes(untargetable) && sel.rule !== key.slice(0, -6), `rule=${sel.rule}`))
  }
  const empty = resolveTargets({ actorId: 'a', rule: 'single', candidates: [untargetable], rng })
  cases.push(raw('P1.51.RESOLVE.004 all-untargetable pool yields no target',
    empty.targets.length === 0 && empty.reason === 'no candidates'))

  const single = battle(['kafka', 'pela'], 'Pela')
  single.allies[1]!.untargetable = true
  single.allies[1]!.aggro = 1e6
  const hpBefore = single.allies.map(u => u.hp)
  ;(single.sim as unknown as { turns: { enemyTurn(e: Unit, tc: number): void } }).turns.enemyTurn(single.enemy, 1)
  cases.push(raw('P1.51.EXEC.001 enemy single-target skips untargetable ally and hits fallback',
    single.allies[1]!.hp === hpBefore[1] && single.allies[0]!.hp < hpBefore[0]!,
    `hp=${single.allies.map(u => Math.round(u.hp)).join(',')}`))

  const aoeBattle = battle(['kafka', 'pela'], 'Pela')
  aoeBattle.allies[1]!.untargetable = true
  const aoeHpBefore = aoeBattle.allies.map(u => u.hp)
  ;(aoeBattle.sim as unknown as { turns: { enemyTurn(e: Unit, tc: number): void } }).turns.enemyTurn(aoeBattle.enemy, 3)
  cases.push(raw('P1.51.EXEC.002 enemy AoE skips untargetable ally',
    aoeBattle.allies[1]!.hp === aoeHpBefore[1] && aoeBattle.allies[0]!.hp < aoeHpBefore[0]!))

  const taunt = battle(['kafka', 'pela'], 'Pela')
  taunt.allies[1]!.untargetable = true
  taunt.sim.addTargetOverride(taunt.enemy, taunt.allies[1]!, 2)
  const tauntHpBefore = taunt.allies.map(u => u.hp)
  ;(taunt.sim as unknown as { turns: { enemyTurn(e: Unit, tc: number): void } }).turns.enemyTurn(taunt.enemy, 1)
  cases.push(raw('P1.51.EXEC.003 forced target on untargetable ally is dropped',
    !taunt.sim.targetOverrides.has(taunt.enemy.id) &&
    taunt.allies[1]!.hp === tauntHpBefore[1] && taunt.allies[0]!.hp < tauntHpBefore[0]!))

  const enemySide = battle(['kafka'], undefined, 2)
  enemySide.foes[1]!.untargetable = true
  const ally = enemySide.allies[0]!
  const visible = enemySide.sim.livingEnemiesOf(ally)
  cases.push(t.ok('P1.51.EXEC.004 ally target pool excludes untargetable enemy',
    visible.length === 1 && visible[0] === enemySide.foes[0] && !visible.includes(enemySide.foes[1]!),
    `visible=${visible.map(u => u.name).join(',')}`))

  return cases
}
