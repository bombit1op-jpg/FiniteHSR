/**
 * P1.09 Break Effect: pins BE sources, uncapped scaling, Break DMG, Super Break, break DoT and delay.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { computeBreakDamage } from '../../src/core/combat/DamageCalculator'
import { eff } from '../../src/core/combat/StatResolver'
import type { Unit } from '../../src/core/entities/Unit'
import type { Simulator } from '../../src/core/simulator'
import { normalize } from '../../src/verification/TraceMatcher'
import { all, raw, type Ctx } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

const nodesOf = (sim: Simulator): Ctx => ({ nodes: normalize(sim.logger.events), sim, buffLog: sim.buffLog, logLines: sim.logLines } as unknown as Ctx)

const spec = (name: string): EnemySpec => ({
  name, count: 1, hp: 1e9, spd: 1, level: 95, toughness: 60, weaknesses: ['Lightning'], atk: 800,
})

const mk = (be = 0): { sim: Simulator; ally: Unit; enemy: Unit } => {
  const sim = prepareBattle({ cycles: 3, seed: 7, log: { debug: 5 }, team: [{ kitId: 'kafka' }], enemy: spec('BE Target') })
  const ally = sim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  const enemy = sim.roster.find(u => u.name === 'BE Target')!
  enemy.weaknesses = [ally.elem]
  enemy.broken = false
  enemy.maxToughness = 60
  enemy.toughness = 60
  if (be > 0) sim.addBuff(ally, { id: 'probe_be', name: 'Probe BE', turns: 99, mods: [{ stat: 'be', value: be }] })
  return { sim, ally, enemy }
}

const wbeProbe = (wbe: number): { reduction: number; eventWbe: number } => {
  const { sim, ally, enemy } = mk(0)
  enemy.maxToughness = 1000
  enemy.toughness = 1000
  sim.breaks.applyToughness(ally, enemy, ally.elem, 60, wbe)
  const event = all(nodesOf(sim), 'TOUGHNESS_DAMAGE')[0]
  return { reduction: 1000 - enemy.toughness, eventWbe: Number(event?.payload?.wbe ?? -1) }
}

const breakProbe = (be: number) => {
  const { sim, ally, enemy } = mk(be)
  const expected = computeBreakDamage({ attacker: ally, target: enemy, elem: ally.elem, kind: 'break' })
  sim.breaks.applyToughness(ally, enemy, ally.elem, 60, 0)
  const event = all(nodesOf(sim), 'BREAK_DAMAGE').find(n => n.payload?.kind === 'break')
  return { amount: Number(event?.payload?.amount ?? -1), eventBe: Number(event?.payload?.be ?? -1), expected }
}

const superProbe = (be: number, withBoost = false) => {
  const { sim, ally, enemy } = mk(be)
  enemy.broken = true
  if (withBoost) {
    sim.addBuff(ally, { id: 'probe_dmgAll', name: 'Probe DMG Boost', turns: 99, mods: [{ stat: 'dmgAll', value: 1 }] })
    sim.addBuff(ally, { id: 'probe_crit', name: 'Probe Crit', turns: 99, mods: [{ stat: 'critRate', value: 1 }, { stat: 'critDmg', value: 5 }] })
  }
  const before = enemy.hp
  sim.breaks.superBreak(ally, enemy, 20, 0.5)
  const event = all(nodesOf(sim), 'SUPERBREAK')[0]
  return { amount: before - enemy.hp, payload: event?.payload }
}

const dotProbe = (be: number) => {
  const { sim, ally, enemy } = mk(be)
  sim.breaks.applyBreakDebuff(ally, enemy, ally.elem)
  const dot = enemy.dots.find(d => ['Shock', 'Bleed', 'Burn', 'WindShear'].includes(d.kind))!
  const hpBefore = enemy.hp
  ;(sim as unknown as { turnPrologue(u: Unit): void }).turnPrologue(enemy)
  const tick = all(nodesOf(sim), 'DOT_TICK')[0]
  return { dot, loss: hpBefore - enemy.hp, computed: Number(tick?.payload?.computed ?? -1) }
}

const delayProbe = (be: number, elem: 'Quantum' | 'Imaginary'): number[] => {
  const { sim, ally, enemy } = mk(be)
  sim.breaks.applyBreakDebuff(ally, enemy, elem)
  return all(nodesOf(sim), 'ACTION_DELAY').map(n => Number(n.payload?.pct ?? -1))
}

export default function (): Case[] {
  const cases: Case[] = []

  const mechanics = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Break Effect'] as { text: string; tables: unknown[][] }
  const toughnessRaw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Toughness'] as { text: string }
  const toughness = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Toughness.md'), 'utf8')
  const intro = mechanics.text.slice(0, mechanics.text.indexOf('Contents'))
  const tableBlob = JSON.stringify(mechanics.tables)
  const sourceOk = ['Rappa', 'Fugue', 'Ruan Mei', 'Firefly'].every(n => tableBlob.includes(n))
  cases.push(raw('P1.09.DATA.001 — BE raw effects, source tables and Toughness formula',
    intro.includes('Break Effect increases the following by its percentage:') &&
    intro.includes('Break DMG') && intro.includes('DoT/Delayed DMG dealt by inflicting Weakness Breaks') &&
    intro.includes('Action delay caused by Quantum and Imaginary Weakness Breaks') &&
    !intro.toLowerCase().includes('cap') &&
    mechanics.tables.length >= 6 && sourceOk &&
    toughness.includes('Max Toughness Multiplier=0.5+ Max Toughness_Target40') &&
    toughness.includes('(1+Break Effect)') &&
    toughness.includes('Broken Multiplier= cases0.9 if enemy has Toughness'),
    `tables=${mechanics.tables.length} sources=${sourceOk}`))

  cases.push(raw('P1.46.DATA.001 — raw Weakness Break Efficiency cap is 300%',
    /Weakness Break Efficiency\s+has a cap of\s+300%/i.test(toughnessRaw.text),
    'combat_mechanics.json#Toughness'))

  const wbe2 = wbeProbe(2)
  const wbe4 = wbeProbe(4)
  cases.push(t.eq('P1.46.EXEC.001 — WBE 200% gives ×3 Toughness Reduction', wbe2.reduction, 180))
  cases.push(t.eq('P1.46.EXEC.001 — WBE above cap stays ×3 Toughness Reduction', wbe4.reduction, 180))
  cases.push(t.eq('P1.46.LOG.001 — TOUGHNESS_DAMAGE reports capped WBE', wbe4.eventWbe, 3))

  const { sim: statSim, ally: statAlly } = mk(0)
  statSim.addBuff(statAlly, { id: 'probe_be_a', name: 'Probe BE A', turns: 99, mods: [{ stat: 'be', value: 0.3 }] })
  statSim.addBuff(statAlly, { id: 'probe_be_b', name: 'Probe BE B', turns: 99, stacks: 2, mods: [{ stat: 'be', value: 0.5 }] })
  cases.push(t.eq('P1.09.STAT.001 — BE buffs sum through eff()', eff(statAlly).be, 1.3))
  cases.push(t.eq('P1.09.STAT.001 — no global BE cap on eff()', eff(mk(4).ally).be, 4))

  const brk0 = breakProbe(0)
  const brk1 = breakProbe(1)
  const brk36 = breakProbe(3.6)
  const brk40 = breakProbe(4)
  cases.push(t.eq('P1.09.DMG.001 — Break DMG event equals computeBreakDamage', brk1.amount, brk1.expected))
  cases.push(t.ok('P1.09.DMG.001 — BE 100% doubles Break DMG', Math.abs(brk1.amount / brk0.amount - 2) < 0.01, `${brk0.amount} -> ${brk1.amount}`))
  cases.push(t.ok('P1.09.DMG.001 — no global BE cap at 360%', brk40.amount > brk36.amount, `${brk36.amount} -> ${brk40.amount}`))

  const sb0 = superProbe(0)
  const sb1 = superProbe(1)
  const sbBoost = superProbe(1, true)
  cases.push(t.ok('P1.09.DMG.002 — BE 100% doubles Super Break', Math.abs(sb1.amount / sb0.amount - 2) < 0.01, `${sb0.amount} -> ${sb1.amount}`))
  cases.push(t.eq('P1.09.DMG.002 — DMG Boost and CRIT do not affect Super Break', sbBoost.amount, sb1.amount))

  const dot0 = dotProbe(0)
  const dot1 = dotProbe(1)
  cases.push(t.eq('P1.09.EXEC.001 — break DoT records source BE', dot1.dot.sourceBe ?? -1, 1))
  cases.push(t.ok('P1.09.EXEC.001 — BE doubles Weakness Break DoT', Math.abs(dot1.computed / dot0.computed - 2) < 0.01, `${dot0.computed} -> ${dot1.computed}`))
  cases.push(t.ok('P1.09.EXEC.001 — break DoT HP loss scales with BE', dot1.loss > dot0.loss, `${dot0.loss} -> ${dot1.loss}`))

  const q0 = delayProbe(0, 'Quantum')
  const q1 = delayProbe(1, 'Quantum')
  const i0 = delayProbe(0, 'Imaginary')
  const i1 = delayProbe(1, 'Imaginary')
  cases.push(t.near('P1.09.EXEC.002 — Quantum break delay = 20% × (1+BE)', q1[0] ?? -1, 0.4, 1e-9))
  cases.push(t.near('P1.09.EXEC.002 — Imaginary break delay = 30% × (1+BE)', i1[0] ?? -1, 0.6, 1e-9))
  cases.push(t.ok('P1.09.EXEC.002 — zero BE uses base delay', Math.abs((q0[0] ?? -1) - 0.2) < 1e-9 && Math.abs((i0[0] ?? -1) - 0.3) < 1e-9, `q=${q0[0]} i=${i0[0]}`))

  cases.push(t.eq('P1.09.LOG.001 — BREAK_DAMAGE event reports BE', brk1.eventBe, 1))
  cases.push(t.eq('P1.09.LOG.001 — SUPERBREAK event reports amount', Number(sb1.payload?.amount ?? -1), sb1.amount))
  cases.push(raw('P1.09.LOG.001 — SUPERBREAK event carries toughnessReduced and abilityMult',
    Number(sb1.payload?.toughnessReduced ?? -1) === 20 && Number(sb1.payload?.abilityMult ?? -1) === 0.5,
    `payload=${JSON.stringify(sb1.payload)}`))

  return cases
}
