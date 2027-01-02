/**
 * Generates `src/core/descriptions.ts` from `hsr-data/characters.json` and
 * `hsr-data/data/lightcones.json`.
 *
 * Tooltips in Party Setup need real ability/eidolon/Light Cone descriptions with their
 * per-level parameters. The raw datasets are large, so only the compact text + params used
 * by the UI are extracted here. Re-run after dataset changes:
 *   npx tsx src/core/gen-descriptions.ts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CYRENE_ODE_KIT_BY_SKILL, KITS, KIT_PATH } from './kits'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT = join(ROOT, 'src', 'core', 'descriptions.ts')

interface RawSkillLevel { params?: number[]; param_list?: number[] }
interface RawSkill {
  id: number
  type: string | null
  type_name: string | null
  name: string
  desc?: string
  levels?: Record<string, RawSkillLevel>
  level?: RawSkillLevel
}
interface RawRank { id: number; name?: string; desc?: string; param_list?: number[] }
interface RawChar {
  name: string
  base_type: string
  damage_type: string
  skills: Record<string, RawSkill>
  ranks?: Record<string, RawRank>
  memosprite?: { skills: Record<string, RawSkill> }
  relics?: { avatar_id: number }
}
interface RawCone {
  id: string
  name: string
  refinements?: { desc?: string; name?: string; level?: Record<string, { param_list?: number[] }> }
}

/** ability category -> dataset type_name (+ memosprite source) */
const ABILITY_CATEGORIES: Array<{ key: string; type: string; memo?: boolean }> = [
  { key: 'basic', type: 'Basic ATK' },
  { key: 'skill', type: 'Skill' },
  { key: 'ult', type: 'Ultimate' },
  { key: 'talent', type: 'Talent' },
  { key: 'el_skill', type: 'Elation Skill' },
  { key: 'mem_skill', type: 'Memosprite Skill', memo: true },
  { key: 'mem_talent', type: 'Memosprite Talent', memo: true },
  { key: 'technique', type: 'Technique' },
]

const TRAILBLAZER_AVATAR_IDS: Record<string, number[]> = {
  trailblazer_destruction: [8001, 8002],
  trailblazer_preservation: [8003, 8004],
  trailblazer_harmony: [8005, 8006],
  trailblazer_remembrance: [8007, 8008],
  trailblazer_elation: [8009, 8010],
}

const norm = (s: unknown): string =>
  String(s).replace(/<[^>]*>/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const ALIAS: Record<string, string> = {
  march7th_the_hunt: 'March 7th',
  trailblazer_destruction: '{NICKNAME}',
  trailblazer_preservation: '{NICKNAME}',
  trailblazer_harmony: '{NICKNAME}',
  trailblazer_remembrance: '{NICKNAME}',
  trailblazer_elation: '{NICKNAME}',
}

const chars = JSON.parse(readFileSync(join(ROOT, 'hsr-data', 'characters.json'), 'utf8')) as RawChar[]
const cones = JSON.parse(readFileSync(join(ROOT, 'hsr-data', 'data', 'lightcones.json'), 'utf8')) as Record<string, RawCone>

const byName = new Map<string, RawChar[]>()
for (const c of chars) {
  const k = norm(c.name)
  const arr = byName.get(k) ?? []
  arr.push(c)
  byName.set(k, arr)
}

function rowFor(kitId: string, name: string, elem: string, path: string): RawChar | undefined {
  const rows = byName.get(norm(ALIAS[kitId] ?? name)) ?? []
  if (!rows.length) return undefined
  if (rows.length === 1) return rows[0]
  const tb = TRAILBLAZER_AVATAR_IDS[kitId]
  if (tb) {
    const byAvatar = rows.filter(r => r.relics?.avatar_id && tb.includes(r.relics.avatar_id))
    if (byAvatar.length) return byAvatar[0]
  }
  const byElem = rows.filter(r => r.damage_type === elem)
  if (byElem.length === 1) return byElem[0]
  const byPath = byElem.filter(r => r.base_type === path)
  return byPath[0] ?? byElem[0] ?? rows[0]
}

function skillsByType(skills: Record<string, RawSkill>, type: string): RawSkill[] {
  return Object.values(skills).filter(s => s.type_name === type)
}

function paramsOf(entry: RawSkillLevel | undefined): number[] {
  return entry?.params ?? entry?.param_list ?? []
}

/** Level-indexed params (index = level-1). Fills gaps by carrying the last defined entry. */
function levelsOf(skill: RawSkill): number[][] {
  const levels = skill.levels
  if (levels && typeof levels === 'object') {
    const keys = Object.keys(levels).filter(k => k !== 'desc').map(Number).filter(n => Number.isFinite(n)).sort((a, b) => a - b)
    if (!keys.length) return []
    const max = keys[keys.length - 1]
    if (max > 0 && max <= 32) {
      const out: number[][] = []
      let last: number[] = []
      for (let lv = 1; lv <= max; lv++) {
        const e = levels[String(lv)]
        if (e) last = paramsOf(e)
        out.push(last)
      }
      return out
    }
  }
  if (skill.level) return [paramsOf(skill.level)]
  return []
}

const out: Record<string, Record<string, Array<{ name: string; type: string; desc: string; levels: number[][]; kitId?: string }>>> = {}
const eidolons: Record<string, Array<{ name: string; desc: string; params: number[] }>> = {}
const missing: string[] = []

function fillTemplate(template: string, params: readonly number[]): string {
  const p = (i: string): number => Number(params[Number(i) - 1] ?? 0)
  return template
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/#(\d+)\[i\]%/g, (_, i: string) => `${Math.round(p(i) * 100)}%`)
    .replace(/#(\d+)\[f1\]%/g, (_, i: string) => `${(p(i) * 100).toFixed(1)}%`)
    .replace(/#(\d+)\[f2\]%/g, (_, i: string) => `${(p(i) * 100).toFixed(2)}%`)
    .replace(/#(\d+)\[i\]/g, (_, i: string) => `${Math.round(p(i))}`)
    .replace(/#(\d+)\[f1\]/g, (_, i: string) => `${p(i).toFixed(1)}`)
    .replace(/#(\d+)\[f2\]/g, (_, i: string) => `${p(i).toFixed(2)}`)
}

const cleanName = (s: string): string => String(s ?? '').replace(/<[^>]*>/g, '').replace(/\{NICKNAME\}/g, 'Trailblazer').trim()
const SERIES_NAME_ORDER = [
  'Silver Wolf LV.999', 'Evanescia', 'Sparxie', 'Yao Guang', 'Pearl',
  'Aventurine • Waveflair', 'Trailblazer', 'Aeon ★ Aha',
]

function kitIdForRawRow(row: RawChar): string {
  if (row.relics?.avatar_id) {
    for (const [kid, ids] of Object.entries(TRAILBLAZER_AVATAR_IDS)) {
      if (ids.includes(row.relics.avatar_id as number) && KITS.some(k => k.id === kid)) return kid
    }
  }
  const n = norm(row.name)
  const byName = KITS.find(k => norm(k.name) === n)
  if (byName) return byName.id
  return ''
}

function elationSeriesEntries(level: number): Array<{ kitId: string; name: string; text: string }> {
  const entries: Array<{ kitId: string; name: string; text: string }> = []
  for (const c of chars) {
    for (const skill of Object.values(c.skills ?? {})) {
      if (skill.type_name !== 'Innate Trace') continue
      const desc = skill.desc ?? ''
      if (!desc.includes('Path of Elation ascends') && !desc.includes('Path of Elation to ascend')) continue
      const levels = levelsOf(skill)
      const params = levels[Math.max(0, Math.min(levels.length - 1, level - 1))] ?? []
      entries.push({
        kitId: kitIdForRawRow(c),
        name: cleanName(c.name),
        text: fillTemplate(desc, params),
      })
    }
  }
  const order = (name: string): number => {
    const i = SERIES_NAME_ORDER.indexOf(name)
    return i < 0 ? SERIES_NAME_ORDER.length : i
  }
  entries.sort((a, b) => order(a.name) - order(b.name))
  // The two Trailblazer rows (Caelus/Stelle) carry identical text — show each effect once.
  const seen = new Set<string>()
  return entries.filter(e => {
    const key = `${e.name}|${e.text}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

for (const kit of KITS) {
  const row = rowFor(kit.id, kit.name, kit.elem, KIT_PATH[kit.id] ?? '')
  if (!row) { missing.push(`${kit.id}: no dataset row`); continue }
  const entry: Record<string, Array<{ name: string; type: string; desc: string; levels: number[][]; kitId?: string }>> = {}
  for (const cat of ABILITY_CATEGORIES) {
    const source = cat.memo ? row.memosprite?.skills ?? {} : row.skills ?? {}
    const list = skillsByType(source, cat.type)
    if (!list.length) continue
    entry[cat.key] = list.map(skill => {
      const name = String(skill.name ?? '').replace(/<[^>]*>/g, '').trim()
      const kitId = kit.id === 'cyrene' && cat.key === 'mem_skill' ? CYRENE_ODE_KIT_BY_SKILL[name] : undefined
      return {
        name,
        type: cat.type,
        desc: skill.desc ?? '',
        levels: levelsOf(skill),
        ...(kitId ? { kitId } : {}),
      }
    })
  }
  out[kit.id] = entry

  const allSkills = new Map<string, RawSkill>()
  for (const [id, s] of Object.entries(row.skills ?? {})) allSkills.set(id, s)
  for (const [id, s] of Object.entries(row.memosprite?.skills ?? {})) allSkills.set(id, s)

  const rankRows = row.ranks && typeof row.ranks === 'object'
    ? Object.entries(row.ranks)
      .map(([k, v]) => [Number(k), v] as const)
      .filter(([k]) => Number.isFinite(k))
      .sort((a, b) => a[0] - b[0])
    : []
  if (rankRows.length) {
    const arr: Array<{ name: string; desc: string; params: number[]; series?: Array<{ kitId: string; name: string; text: string }> }> = []
    for (const [num, rank] of rankRows) {
      if (num < 1 || num > 6) continue
      let desc = rank.desc ?? ''
      let series: Array<{ kitId: string; name: string; text: string }> | undefined
      // Series-skill reference macro: expand into every character's Elation ascension trace.
      desc = desc.replace(/#\{series_ref_skill_desc:[^}]*?,(\d+),(\d+)\}/g, (_, sid: string, lv: string) => {
        const lvl = Number(lv)
        if (sid === '151129') {
          series = elationSeriesEntries(lvl)
        }
        const skill = allSkills.get(sid)
        if (!skill) return ''
        const levels = levelsOf(skill)
        const params = levels[Math.max(0, Math.min(levels.length - 1, lvl - 1))] ?? []
        return series ? '' : fillTemplate(skill.desc ?? '', params)
      }).replace(/\s+/g, ' ').trim()
      arr[num - 1] = {
        name: String(rank.name ?? '').replace(/<[^>]*>/g, '').trim(),
        desc,
        params: rank.param_list ?? [],
        ...(series ? { series } : {}),
      }
    }
    eidolons[kit.id] = arr
  }
}

const coneOut: Record<string, { name: string; refinement: string; desc: string; levels: number[][] }> = {}
for (const rawId of Object.keys(cones).sort()) {
  const cone = cones[rawId]
  if (!cone?.refinements?.desc) continue
  const lvMap = cone.refinements.level ?? {}
  const levels: number[][] = []
  for (let si = 1; si <= 5; si++) levels.push(lvMap[String(si)]?.param_list ?? [])
  if (coneOut[cone.name]) {
    console.warn(`duplicate cone name: ${cone.name} (${rawId})`)
    continue
  }
  coneOut[cone.name] = {
    name: cone.name,
    refinement: cone.refinements.name ?? '',
    desc: cone.refinements.desc,
    levels,
  }
}

const body = `/**
 * GENERATED by src/core/gen-descriptions.ts - do not edit by hand.
 * Source: hsr-data/characters.json, hsr-data/data/lightcones.json
 *
 * Compact UI description data: desc templates keep #N[i]/#N[f1]/#N[f2] placeholders;
 * \`levels\` / \`params\` hold the raw numbers used by descFormat.fillDesc().
 */

export interface AbilityDescData { name: string; type: string; desc: string; levels: number[][]; kitId?: string }
export type AbilityVersions = Record<string, Record<string, AbilityDescData[]>>
export interface EidolonSeriesEntry { kitId: string; name: string; text: string }
export interface EidolonDescData { name: string; desc: string; params: number[]; series?: EidolonSeriesEntry[] }
export interface ConeDescData { name: string; refinement: string; desc: string; levels: number[][] }

export const ABILITY_VERSIONS: AbilityVersions = ${JSON.stringify(out)}

export const EIDOLON_DESCS: Record<string, EidolonDescData[]> = ${JSON.stringify(eidolons)}

export const CONE_DESCS: Record<string, ConeDescData> = ${JSON.stringify(coneOut)}
`

writeFileSync(OUT, body, 'utf8')
console.log(`wrote ${OUT} (${body.length} bytes, ${Object.keys(out).length} kits, ${Object.keys(coneOut).length} cones)`)
if (missing.length) console.log(`missing rows: ${missing.join('; ')}`)
