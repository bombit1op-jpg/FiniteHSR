/**
 * P1.47 Trace: minor-trace stat bonuses and eidolon ability-level boosts.
 * Pins raw `stat_bonus` fidelity into PROG traces, live stat resolution, per-trace selection,
 * and raw E3/E5 rank text driving resolveLevels plus ability multipliers.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveLevels } from '../../src/core/battle'
import { charFinalStats } from '../../src/core/charStats'
import { KITS } from '../../src/core/kits/index'
import { mult, PROG } from '../../src/core/progression'
import { REPO_ROOT, t, type Case } from '../suites'

type Mod = { stat: string; value: number }
type CharRec = { name: string; base_type: string; damage_type: string; stat_bonus?: Array<{ property: string; value: number }>; ranks: Record<string, { desc?: string }> }
type Level = { basic?: number; skill?: number; ult?: number; talent?: number; el_skill?: number }

const ELEM: Record<string, string> = {
  Physical: 'Physical', Fire: 'Fire', Ice: 'Ice', Thunder: 'Lightning', Lightning: 'Lightning',
  Wind: 'Wind', Quantum: 'Quantum', Imaginary: 'Imaginary',
}
const WIKI: Record<string, string> = {
  HPAddedRatio: 'hpPct', AttackAddedRatio: 'atkPct', DefenceAddedRatio: 'defPct', DefenseAddedRatio: 'defPct',
  CriticalChanceBase: 'critRate', CriticalDamageBase: 'critDmg', StatusProbabilityBase: 'ehr',
  StatusResistanceBase: 'effRes', BreakDamageAddedRatioBase: 'be',
  ElationDamageAddedRatioBase: 'elation', SpeedDelta: 'spdFlat',
}
const ALIAS: Record<string, string> = { march7th_the_hunt: 'March 7th' }
const TB_PATH: Record<string, string> = {
  trailblazer_destruction: 'Destruction', trailblazer_preservation: 'Preservation',
  trailblazer_harmony: 'Harmony', trailblazer_remembrance: 'Remembrance', trailblazer_elation: 'Elation',
}
const norm = (s: string): string => s.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]+/g, '')
const asMod = (b: { property: string; value: number }): Mod => {
  const known = WIKI[b.property]
  if (known) return { stat: known, value: b.value }
  const elem = b.property.replace(/AddedRatio$/, '')
  return { stat: `dmg:${ELEM[elem] ?? elem}`, value: b.value }
}
const sameMods = (a: Mod[], b: Mod[]): boolean =>
  a.length === b.length && a.every(m => b.some(x => x.stat === m.stat && Math.abs(x.value - m.value) < 5e-4))
const fmt = (mods: Mod[]): string => mods.map(m => `${m.stat}=${m.value}`).join(',')

function derive(): { chars: CharRec[]; missing: string[]; mismatch: string[] } {
  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as CharRec[]
  const claimed = new Set<CharRec>()
  const missing: string[] = []
  const mismatch: string[] = []
  for (const kit of KITS) {
    const path = TB_PATH[kit.id]
    const c = chars.find(x => !claimed.has(x) && (path
      ? x.name === '{NICKNAME}' && x.base_type === path
      : norm(x.name) === norm(ALIAS[kit.id] ?? kit.name)))
    if (!c) { missing.push(kit.id); continue }
    claimed.add(c)
    const want = (c.stat_bonus ?? []).map(asMod)
    const got = (PROG[kit.id]?.traces ?? []) as Mod[]
    if (!sameMods(want, got)) mismatch.push(`${kit.id}: raw[${fmt(want)}] vs prog[${fmt(got)}]`)
  }
  return { chars, missing, mismatch }
}

function rankLevels(desc: string): Level {
  const out: Level = {}
  const labels: Array<[string, keyof Level]> = [
    ['Basic ATK', 'basic'], ['Elation Skill', 'el_skill'], ['Skill', 'skill'], ['Ultimate', 'ult'], ['Talent', 'talent'],
  ]
  for (const m of desc.matchAll(/(Basic ATK|Elation Skill|Skill|Ultimate|Talent) Lv\. \+(\d)/g)) {
    const key = labels.find(([label]) => label === m[1])?.[1]
    if (key) out[key] = (out[key] ?? 0) + Number(m[2])
  }
  return out
}

export default (): Case[] => {
  const rawTrace = (JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Trace'] as { text: string }).text
  const cases: Case[] = [
    t.ok('P1.47.DATA.001 — raw Trace definition: three Bonus Abilities, ten stat boosts',
      /unlock three\s+Bonus Abilities/.test(rawTrace) && /total of 10 stat boosts distributed across three character-specific stats/.test(rawTrace),
      'combat_mechanics.json#Trace'),
  ]

  const { chars, missing, mismatch } = derive()
  cases.push(t.ok('P1.47.DATA.002 — all 93 PROG trace mods equal raw stat_bonus',
    KITS.length === 93 && missing.length === 0 && mismatch.length === 0,
    `kits=${KITS.length}, missing=${missing.join(',') || 'none'}, mismatch=${mismatch.length}${mismatch.length ? `; ${mismatch[0]}` : ''}`))

  const off = charFinalStats({ kitId: 'kafka', traces: false })!
  const on = charFinalStats({ kitId: 'kafka', traces: true })!
  const sel = charFinalStats({ kitId: 'kafka', traces: [true, false, false] })!
  cases.push(t.ok('P1.47.EXEC.001 — raw minor traces drive live stats and per-trace selection',
    Math.abs(on.atk / off.atk - 1.28) < 1e-6 && Math.abs(on.hp - off.hp - 109) <= 1
      && Math.abs(on.ehr - off.ehr - 0.18) < 1e-6
      && Math.abs(sel.atk / off.atk - 1.28) < 1e-6 && Math.abs(sel.hp - off.hp) <= 1
      && Math.abs(sel.ehr - off.ehr) < 1e-6,
    `off=${JSON.stringify({ atk: off.atk, hp: off.hp, ehr: off.ehr })}, on=${JSON.stringify({ atk: on.atk, hp: on.hp, ehr: on.ehr })}, selected=${JSON.stringify({ atk: sel.atk, hp: sel.hp, ehr: sel.ehr })}`))

  const gallagher = chars.find(c => c.name === 'Gallagher')!
  const e3 = rankLevels(gallagher.ranks['3']?.desc ?? '')
  const e5 = rankLevels(gallagher.ranks['5']?.desc ?? '')
  const e0Lv = resolveLevels({ kitId: 'gallagher', eidolon: 0 })
  const e5Lv = resolveLevels({ kitId: 'gallagher', eidolon: 5 })
  const rawOk = e3.basic === 1 && e3.skill === 2 && e5.ult === 2 && e5.talent === 2
  cases.push(t.ok('P1.47.EXEC.002 — raw E3/E5 level boosts reach resolveLevels and multipliers',
    rawOk && e0Lv.basic === 6 && e0Lv.skill === 10 && e0Lv.ult === 10 && e0Lv.talent === 10
      && e5Lv.basic === 7 && e5Lv.skill === 12 && e5Lv.ult === 12 && e5Lv.talent === 12
      && mult('gallagher', 'skill', 12) > mult('gallagher', 'skill', 10)
      && mult('gallagher', 'ult', 12) > mult('gallagher', 'ult', 10),
    `rawE3=${JSON.stringify(e3)}, rawE5=${JSON.stringify(e5)}, E0=${JSON.stringify(e0Lv)}, E5=${JSON.stringify(e5Lv)}`))

  return cases
}
