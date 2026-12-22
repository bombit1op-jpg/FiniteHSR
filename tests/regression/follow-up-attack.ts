/**
 * P1.30 Follow-Up Attack: pins FUA activation identity, once-per-attack/turn gates, target
 * selection, and owner attribution against raw skill text and the activation/event guide.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec, type TeamSpec } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
type Char = {
  name: string
  skills: Record<string, { desc?: string; notes?: string }>
  ranks: Record<string, { desc?: string }>
}

const stats = { hp: 6000, atk: 1200, def: 600, spd: 120, critRate: 0, critDmg: 0.5 }

function mk(team: TeamSpec[], enemy: EnemySpec = mob({ hp: 1e9 })): Sim {
  const sim = prepareBattle({ team, enemy, cycles: 2, seed: 7, log: { debug: 6 } })
  sim.initBattle()
  return sim
}

const unitOf = (sim: Sim, kitId: string) => sim.roster.find(u => u.kitId === kitId && !u.dead)!
const foesOf = (sim: Sim) => sim.roster.filter(u => u.side === 'enemy' && !u.dead)
const eventsSince = (sim: Sim, at: number): BattleEvent[] => sim.logger.events.slice(at)
const fuaStarts = (evs: BattleEvent[], sourceId?: string): BattleEvent[] => evs.filter(e =>
  e.type === 'ACTION_START' && e.payload.actionKind === 'followUpAttack' &&
  (!sourceId || e.sourceId === sourceId))
const fuaDamage = (evs: BattleEvent[], sourceId: string): BattleEvent[] => evs.filter(e =>
  e.type === 'DAMAGE_DEALT' && e.attackType === 'fua' && e.sourceId === sourceId)
const damageSum = (evs: BattleEvent[], sourceId: string): number => evs.reduce((n, e) =>
  e.type === 'DAMAGE_DEALT' && e.sourceId === sourceId ? n + Number(e.payload.amount ?? 0) : n, 0)

function skillText(chars: Char[], name: string, id: string): string {
  const skill = chars.find(c => c.name === name)?.skills[id]
  return `${skill?.desc ?? ''} ${skill?.notes ?? ''}`
}

function rankText(chars: Char[], name: string, rank: number): string {
  return Object.values(chars.find(c => c.name === name)?.ranks ?? {})[rank - 1]?.desc ?? ''
}

function topazBasicDamage(withPod: boolean): number {
  const sim = mk([{ kitId: 'topaz', stats, skillPriority: -1 }], mob({ hp: 1e9, weaknesses: ['Fire'] }))
  const u = unitOf(sim, 'topaz')
  const foe = foesOf(sim)[0]!
  if (withPod) sim.addBuff(foe, {
    id: 'topaz_pod', name: 'Proof of Debt', turns: Infinity,
    mods: [{ stat: 'vulnType:fua', value: 0.5 }],
  } as never)
  const at = sim.logger.events.length
  sim.newAttack()
  sim.kits.get('topaz')!.perform!(sim, u, { kind: 'basic' } as never, sim.rt(u))
  return damageSum(eventsSince(sim, at), u.id)
}

export default function (): Case[] {
  const cases: Case[] = []
  const doc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Follow-Up Attack.md'), 'utf8')
  const guide = readFileSync(join(REPO_ROOT, 'reference/total_guide.txt'), 'utf8')
  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as Char[]

  cases.push(t.ok('P1.30.DATA.001 — FUA canon and raw sources',
    doc.includes('triggered automatically') && doc.includes('ignore turn order') &&
    guide.includes('distinct activation/event') && guide.includes('FOLLOW_UP_TRIGGERED') &&
    skillText(chars, 'Herta', '101304').includes('HP percentage to fall to #1[i]% or lower') &&
    skillText(chars, 'Kafka', '1100504').includes('primary target') &&
    skillText(chars, 'Kafka', '1100504').includes('up to #5[i] time(s)') &&
    skillText(chars, 'Feixiao', '122004').includes('once per turn') &&
    skillText(chars, 'Moze', '122303').includes('random single enemy') &&
    skillText(chars, 'Topaz & Numby', '111201').includes('considered a follow-up attack') &&
    skillText(chars, 'Xueyi', '121404').includes('For every 10 Toughness Reduction')))

  const fan = mk([
    { kitId: 'herta', stats },
    { kitId: 'kafka', stats },
  ])
  const fanFoe = foesOf(fan)[0]!
  fanFoe.hp = Math.floor(fanFoe.maxHp * 0.5) + 1
  const herta = unitOf(fan, 'herta')
  const kafka = unitOf(fan, 'kafka')
  const fanAt = fan.logger.events.length
  fan.newAttack()
  fan.hit(herta, fanFoe, { type: 'skill', mult: 0.01, label: 'P30 fanout' })
  const fanEvs = eventsSince(fan, fanAt)
  const fanStarts = fuaStarts(fanEvs)
  const fanHerta = fuaStarts(fanEvs, herta.id)
  const fanKafka = fuaStarts(fanEvs, kafka.id)
  cases.push(t.ok('P1.30.EXEC.001 — one ally attack fans out to distinct owner FUA activations',
    fanHerta.length === 1 && fanKafka.length > 0 &&
    new Set(fanStarts.map(e => e.actionId)).size === fanStarts.length &&
    new Set(fanStarts.map(e => e.combatActionId)).size === fanStarts.length,
    `herta=${fanHerta.length} kafka=${fanKafka.length}`))
  cases.push(t.ok('P1.30.LOG.001 — FUA actions carry owner source ids and explicit ability names',
    fanHerta[0]?.sourceId === herta.id && fanKafka[0]?.sourceId === kafka.id &&
    typeof fanHerta[0]?.payload.action === 'string' && typeof fanKafka[0]?.payload.action === 'string' &&
    fuaDamage(fanEvs, herta.id).length > 0 && fuaDamage(fanEvs, kafka.id).length > 0,
    JSON.stringify(fanStarts.map(e => ({ sourceId: e.sourceId, action: e.payload.action })))))

  const multi = mk([
    { kitId: 'kafka', stats },
    { kitId: 'danheng', stats },
  ])
  const multiFoe = foesOf(multi)[0]!
  multiFoe.hp = Math.floor(multiFoe.maxHp * 0.4)
  const multiKafka = unitOf(multi, 'kafka')
  const multiAlly = unitOf(multi, 'danheng')
  const multiAt = multi.logger.events.length
  multi.newAttack()
  multi.hit(multiAlly, multiFoe, { type: 'skill', mult: 0.01, split: [1 / 3, 1 / 3, 1 / 3], label: 'P30 multi-hit' })
  const multiStarts = fuaStarts(eventsSince(multi, multiAt), multiKafka.id)
  cases.push(t.eq('P1.30.EXEC.002 — Kafka FUA is once per attack, not once per hit', multiStarts.length, 1))

  const lethal = mk([
    { kitId: 'herta', stats },
    { kitId: 'danheng', stats },
  ])
  const lethalFoe = foesOf(lethal)[0]!
  lethalFoe.hp = 1
  const lethalHerta = unitOf(lethal, 'herta')
  const lethalAlly = unitOf(lethal, 'danheng')
  const lethalAt = lethal.logger.events.length
  lethal.newAttack()
  lethal.hit(lethalAlly, lethalFoe, { type: 'basic', mult: 1, statValue: 100000, label: 'P30 lethal' })
  const lethalStarts = fuaStarts(eventsSince(lethal, lethalAt), lethalHerta.id)
  cases.push(t.eq('P1.30.EXEC.003 — Herta Talent fires when the qualifying hit kills the target', lethalStarts.length, 1))

  const moze = mk([
    { kitId: 'moze', stats },
    { kitId: 'danheng', stats },
  ], mob({ hp: 1e9, count: 2 }))
  const mozeFoes = foesOf(moze)
  mozeFoes[0]!.hp = 1
  const mozeUnit = unitOf(moze, 'moze')
  mozeUnit.energy = mozeUnit.maxEnergy
  const mozeAt = moze.logger.events.length
  moze.newAttack()
  moze.kits.get('moze')!.perform!(moze, mozeUnit, { kind: 'ult' } as never, moze.rt(mozeUnit))
  const mozeEvs = eventsSince(moze, mozeAt)
  const mozeHits = fuaDamage(mozeEvs, mozeUnit.id)
  cases.push(t.ok('P1.30.TGT.001 — Moze Ult FUA retargets random living enemy after primary dies',
    mozeHits.length > 1 && mozeHits.slice(1).every(e => e.targetId === mozeFoes[1]!.id),
    `targets=${JSON.stringify(mozeHits.map(e => e.targetId))}`))

  const feixiao = mk([
    { kitId: 'feixiao', stats },
    { kitId: 'danheng', stats },
  ], mob({ hp: 1e9, count: 2 }))
  const fxFoes = foesOf(feixiao)
  const feixiaoUnit = unitOf(feixiao, 'feixiao')
  const fxAlly = unitOf(feixiao, 'danheng')
  const fxAt = feixiao.logger.events.length
  feixiao.newAttack()
  feixiao.hit(fxAlly, fxFoes[1]!, { type: 'basic', mult: 0.01, label: 'P30 primary' })
  feixiao.newAttack()
  feixiao.hit(fxAlly, fxFoes[0]!, { type: 'basic', mult: 0.01, label: 'P30 second attack' })
  const fxEvs = eventsSince(feixiao, fxAt)
  const fxStarts = fuaStarts(fxEvs, feixiaoUnit.id)
  const fxHits = fuaDamage(fxEvs, feixiaoUnit.id)
  cases.push(t.ok('P1.30.TGT.002 — Feixiao FUA hits primary target once per turn',
    fxStarts.length === 1 && fxHits.length > 0 && fxHits.every(e => e.targetId === fxFoes[1]!.id),
    `starts=${fxStarts.length} targets=${JSON.stringify(fxHits.map(e => e.targetId))}`))

  const fxCombo = mk([
    { kitId: 'feixiao', stats, skillPriority: 1 },
    { kitId: 'march7th_the_hunt', stats, eidolon: 2 },
  ], mob({ hp: 1e9, count: 1 }))
  const comboFox = unitOf(fxCombo, 'feixiao')
  const comboMarch = unitOf(fxCombo, 'march7th_the_hunt')
  const comboBoss = foesOf(fxCombo)[0]!
  fxCombo.kits.get('march7th_the_hunt')!.perform!(fxCombo, comboMarch, { kind: 'skill', targetId: comboFox.id } as never, fxCombo.rt(comboMarch))
  const comboAt = fxCombo.logger.events.length
  fxCombo.kits.get('feixiao')!.perform!(fxCombo, comboFox, { kind: 'skill', targetId: comboBoss.id } as never, fxCombo.rt(comboFox))
  const comboFxStarts = fuaStarts(eventsSince(fxCombo, comboAt), comboFox.id)
  cases.push(t.eq('P1.30.EXEC.014 — Waraxe extra FUA occupies the once-per-turn Talent trigger', comboFxStarts.length, 1))

  const podless = topazBasicDamage(false)
  const podded = topazBasicDamage(true)
  cases.push(t.ok('P1.30.EXEC.004 — Topaz Basic counts as FUA for Proof of Debt',
    podded > podless * 1.05, `podless=${podless} podded=${podded}`))

  const kafka6 = mk([
    { kitId: 'kafka', stats, eidolon: 6 },
    { kitId: 'danheng', stats },
  ])
  const k6Foe = foesOf(kafka6)[0]!
  const k6 = unitOf(kafka6, 'kafka')
  const k6Ally = unitOf(kafka6, 'danheng')
  const k6At = kafka6.logger.events.length
  for (let i = 0; i < 2; i++) {
    kafka6.newAttack()
    kafka6.hit(k6Ally, k6Foe, { type: 'basic', mult: 0.01, label: `P30 charge ${i + 1}` })
  }
  k6.energy = k6.maxEnergy
  kafka6.newAttack()
  kafka6.kits.get('kafka')!.perform!(kafka6, k6, { kind: 'ult' } as never, kafka6.rt(k6))
  kafka6.newAttack()
  kafka6.hit(k6Ally, k6Foe, { type: 'basic', mult: 0.01, label: 'P30 after ult' })
  const k6Starts = fuaStarts(eventsSince(kafka6, k6At), k6.id)
  cases.push(t.eq('P1.30.EXEC.005 — Kafka A6 restores one Talent FUA charge after Ult; E6 adds no extra restore', k6Starts.length, 3))

  const xueyi = mk([{ kitId: 'xueyi', stats }], mob({ hp: 1e9, weaknesses: ['Quantum'] }))
  const xyFoe = foesOf(xueyi)[0]!
  xyFoe.toughness = 1000
  xyFoe.maxToughness = 1000
  const xy = unitOf(xueyi, 'xueyi')
  const xyAt = xueyi.logger.events.length
  xueyi.newAttack()
  xueyi.hit(xy, xyFoe, { type: 'skill', mult: 0.01, toughDmg: 80, label: 'P30 Karma' })
  const xyStarts = fuaStarts(eventsSince(xueyi, xyAt), xy.id)
  cases.push(t.eq('P1.30.EXEC.006 — Xueyi gains Karma per 10 own Toughness Reduction', xyStarts.length, 1))

  const himeko = mk([
    { kitId: 'himeko', stats },
    { kitId: 'danheng', stats },
  ])
  const hmFoe = foesOf(himeko)[0]!
  const hm = unitOf(himeko, 'himeko')
  const hmAlly = unitOf(himeko, 'danheng')
  himeko.rt(hm).charge = 3
  const hmAt = himeko.logger.events.length
  himeko.newAttack()
  himeko.hit(hmAlly, hmFoe, { type: 'fua', mult: 0.01, label: 'P30 ally FUA' })
  const hmStarts = fuaStarts(eventsSince(himeko, hmAt), hm.id)
  cases.push(t.eq('P1.30.EXEC.007 — Himeko fires after another ally FUA when fully charged', hmStarts.length, 1))

  cases.push(t.eq('P1.30.DATA.002 — Kafka E6 raw buffs Shock, not Talent charges',
    rankText(chars, 'Kafka', 6).includes('DMG multiplier increase of 156%') &&
    rankText(chars, 'Kafka', 6).includes('lasts 1 turn(s) longer'), true))

  return cases
}
