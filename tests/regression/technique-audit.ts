/**
 * T01-T10 Technique reaudit checks, derived from hsr-data/characters.json only.
 *
 * Pins two invariants the per-kit goldens do not state directly: every playable kit resolves to
 * its raw Technique with the exact dataset name, and a Technique's opening effect stays gated on
 * the pre-fight activation (Aventurine DEF roll, Ruan Mei free Skill + Overtone, Gilgamesh
 * Interest + Enkidu hit). It also pins the per-wave re-application for the kits whose raw text
 * fires at the start of every wave (Feixiao, Acheron, Firefly, Phainon).
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KITS } from '../../src/core/kits'
import { prepareBattle, runBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const norm = (s: unknown): string => String(s).replace(/<[^>]*>/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const ALIAS: Record<string, string> = {
  march7th_the_hunt: 'March 7th',
  trailblazer_preservation: '{NICKNAME}',
  trailblazer_harmony: '{NICKNAME}',
  trailblazer_remembrance: '{NICKNAME}',
  trailblazer_destruction: '{NICKNAME}',
  trailblazer_elation: '{NICKNAME}',
}
interface Row {
  name: string
  byLevel?: Record<string, { hp: number; atk: number; def: number; spd: number }>
  skills?: Record<string, { type_name?: string; name?: string }>
}
const chars = JSON.parse(readFileSync(join(ROOT, 'hsr-data', 'characters.json'), 'utf8')) as Row[]
const byName = new Map<string, Row[]>()
for (const c of chars) {
  const k = norm(c.name)
  const arr = byName.get(k) ?? []
  arr.push(c)
  byName.set(k, arr)
}

const stats = { hp: 12000, atk: 2000, def: 900, spd: 110, critRate: 0.5, critDmg: 1.5 }
const unit = (kitId: string) => ({ kitId, stats })
const foe = (hp = 1) => ({ name: 'Foe', count: 1, hp, spd: 90, level: 80, toughness: 100, weaknesses: ['Wind', 'Lightning', 'Fire', 'Physical'] as never, atk: 0 })

export default (): Case[] => {
  const cases: Case[] = []

  for (const kit of KITS) {
    const rows = (byName.get(norm(ALIAS[kit.id] ?? kit.name)) ?? []).filter(r => r.byLevel?.[80])
    const row = rows.length === 1
      ? rows[0]
      : rows.slice().sort((a, b) => Math.abs(a.byLevel![80].spd - kit.base.spd) - Math.abs(b.byLevel![80].spd - kit.base.spd))[0]
    const tech = row && Object.values(row.skills ?? {}).find(s => s.type_name === 'Technique')
    const detail = !tech ? 'no raw Technique' : !kit.technique ? 'kit has no TechniqueDef' : kit.technique.name !== tech.name ? `kit "${kit.technique.name}" != raw "${tech.name}"` : ''
    cases.push(case_(`T01/T10 ${kit.id}: Technique matches dataset`, !!tech && !!kit.technique && kit.technique.name === tech.name, detail))
  }

  const init = (kitId: string, on: boolean) => {
    const sim = prepareBattle({ team: [unit(kitId)], enemy: foe(1_000_000), cycles: 1, seed: 7, techniques: on ? [kitId] : [], log: { debug: 5 } })
    sim.initBattle()
    return { sim, u: sim.roster.find(x => x.kitId === kitId)! }
  }

  {
    const off = init('ruanmei', false)
    const on = init('ruanmei', true)
    cases.push(case_('T02 ruanmei: Overtone absent without Technique', !off.u.buffs.some(b => b.id === 'rm_overtone_dmg')))
    cases.push(case_('T02/T09 ruanmei: Overtone granted with Technique', on.u.buffs.some(b => b.id === 'rm_overtone_dmg')))
    cases.push(case_('T09 ruanmei: free Skill grants sp_base Energy', on.u.energy - off.u.energy === 30, `${on.u.energy} vs ${off.u.energy}`))
    const ev = (sim: typeof on.sim) => sim.logger.events.filter((e: { type: string }) => e.type === 'TECHNIQUE_APPLIED').length
    cases.push(case_('T07 ruanmei: TECHNIQUE_APPLIED exactly once', ev(on.sim) === 1 && ev(off.sim) === 0, `${ev(on.sim)} / ${ev(off.sim)}`))
  }

  {
    const off = init('aventurine', false)
    const on = init('aventurine', true)
    const buff = on.u.buffs.find(b => b.id === 'av_tech')
    const def = buff?.mods.find(m => m.stat === 'defPct')?.value ?? 0
    cases.push(case_('T02 aventurine: DEF buff absent without Technique', !off.u.buffs.some(b => b.id === 'av_tech')))
    cases.push(case_('T02 aventurine: DEF buff granted with Technique', !!buff && def > 0, `defPct ${def}`))
    cases.push(case_('T02 aventurine: roll is one of 24/36/60%', [0.24, 0.36, 0.6].includes(Math.round(def * 100) / 100), `defPct ${def}`))
  }

  {
    const off = init('gilgamesh', false)
    const on = init('gilgamesh', true)
    const interest = (sim: typeof on.sim, kitId: string) => (sim.rt(sim.roster.find(x => x.kitId === kitId)!) as { interest?: number }).interest ?? 0
    const hit = (sim: typeof on.sim) => sim.logger.events.some((e: { type: string; payload?: { label?: string } }) => e.type === 'HIT_START' && e.payload?.label === 'Enkidu')
    cases.push(case_('T02 gilgamesh: no Interest without Technique', interest(off.sim, 'gilgamesh') === 0))
    cases.push(case_('T02 gilgamesh: +3 Interest with Technique', interest(on.sim, 'gilgamesh') === 3))
    cases.push(case_('T02 gilgamesh: Enkidu AoE hit only with Technique', !hit(off.sim) && hit(on.sim)))
  }

  {
    const noWeak = (on: boolean) => {
      const sim = prepareBattle({
        team: [unit('silverwolf')],
        enemy: { name: 'Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 100, weaknesses: [] as never, atk: 0 },
        cycles: 1, seed: 7, techniques: on ? ['silverwolf'] : [],
      })
      sim.initBattle()
      return sim.roster.find(x => x.side === 'enemy')!
    }
    const off = noWeak(false)
    const on = noWeak(true)
    cases.push(case_('T04 silverwolf: Technique strips Toughness regardless of Weakness', off.toughness === 100 && on.toughness === 90, `${off.toughness} / ${on.toughness}`))
  }

  {
    const sim = prepareBattle({ team: [unit('hook')], enemy: foe(1_000_000), cycles: 1, seed: 7 })
    sim.initBattle()
    const src = sim.roster.find(x => x.kitId === 'hook')!
    const enemy = sim.roster.find(x => x.side === 'enemy')!
    sim.applyWeakness(src, enemy, 'Quantum', 2)
    cases.push(case_('T04 timed weakness: implanted weakness starts with its raw duration', enemy.weaknesses.includes('Quantum') && enemy.weaknessTimers?.Quantum === 2, `${enemy.weaknessTimers?.Quantum}`))
    sim.endTick(enemy)
    cases.push(case_('T04 timed weakness: lasts through the first claimed turn', enemy.weaknesses.includes('Quantum') && enemy.weaknessTimers?.Quantum === 1))
    sim.applyWeakness(src, enemy, 'Quantum', 2)
    sim.endTick(enemy)
    sim.endTick(enemy)
    const expired = sim.logLines.find(l => /implanted Quantum Weakness expires/.test(l))
    cases.push(case_('T04 timed weakness: reapplication refreshes the timer', !enemy.weaknesses.includes('Quantum') && enemy.weaknessTimers?.Quantum === undefined))
    cases.push(case_('T04 timed weakness: expiry is visible in the log stream', !!expired, expired ?? 'no log line'))
    sim.applyWeakness(src, enemy, 'Fire', 2)
    sim.endTick(enemy)
    sim.endTick(enemy)
    cases.push(case_('T04 timed weakness: innate weakness is never expired', enemy.weaknesses.includes('Fire')))
  }

  for (const [kitId, elem, turns] of [['firefly', 'Fire', 2], ['anaxa', 'Wind', 3]] as const) {
    const sim = prepareBattle({
      team: [unit(kitId)],
      enemy: { name: 'Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 100, weaknesses: [] as never, atk: 0 },
      cycles: 1, seed: 7, techniques: [kitId],
    })
    sim.initBattle()
    const enemy = sim.roster.find(x => x.side === 'enemy')!
    cases.push(case_(`T04 ${kitId}: Technique implants its raw Weakness duration`, enemy.weaknesses.includes(elem) && enemy.weaknessTimers?.[elem] === turns, `${enemy.weaknessTimers?.[elem]}`))
  }

  for (const [kitId, label] of [
    ['feixiao', 'Stormborn'],
    ['acheron', 'Quadrivalent Ascendance'],
    ['firefly', 'Δ Order: Meteoric Incineration'],
    ['phainon', 'Beginning of the End'],
  ] as const) {
    const sim = runBattle({ cycles: 4, seed: 7, team: [unit(kitId)], enemy: foe(), enemyWaves: [[foe()], [foe()]], techniques: [kitId], log: { debug: 5 } })
    const hits = sim.logger.events.filter((e: { type: string; payload?: { label?: string } }) => e.type === 'HIT_START' && e.payload?.label === label).length
    cases.push(case_(`T04 ${kitId}: technique hit fires on each of 2 waves`, sim.wave === 2 && hits === 2, `wave ${sim.wave}, hits ${hits}`))
    const applied = sim.logger.events.filter((e: { type: string }) => e.type === 'TECHNIQUE_APPLIED').length
    cases.push(case_(`T07 ${kitId}: TECHNIQUE_APPLIED once across waves`, applied === 1, `n=${applied}`))
  }

  return cases
}
