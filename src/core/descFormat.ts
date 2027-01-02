/**
 * Text helpers for readable game descriptions: replaces raw `#N[i]` / `#N[f1]` / `#N[f2]`
 * placeholders with level-specific values and exposes compact lookups for skills, eidolons and
 * Light Cones. The big description dataset is lazily loaded via `ensureDescriptions()`.
 */
import { descriptionsData } from './descData'
import { LIGHT_CONES } from './gear'
import type { EidolonSeriesEntry as GenEidolonSeriesEntry } from './descriptions'

export interface EidolonSeriesEntry { kitId: string; name: string; text: string }
export interface DescText { name: string; type?: string; text: string; series?: EidolonSeriesEntry[]; kitId?: string }

function cleanText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter((line, i, arr) => line.length > 0 || (i > 0 && i < arr.length - 1))
    .join('\n')
    .replace(/\s+([.,;:!?])/g, '$1')
}

/** Fill a raw description template with one level's params. */
export function fillDesc(template: string, params: readonly number[]): string {
  const p = (i: string): number => Number(params[Number(i) - 1] ?? 0)
  return cleanText(template)
    .replace(/#(\d+)\[i\]%/g, (_, i: string) => `${Math.round(p(i) * 100)}%`)
    .replace(/#(\d+)\[f1\]%/g, (_, i: string) => `${(p(i) * 100).toFixed(1)}%`)
    .replace(/#(\d+)\[f2\]%/g, (_, i: string) => `${(p(i) * 100).toFixed(2)}%`)
    .replace(/#(\d+)\[i\]/g, (_, i: string) => `${Math.round(p(i))}`)
    .replace(/#(\d+)\[f1\]/g, (_, i: string) => `${p(i).toFixed(1)}`)
    .replace(/#(\d+)\[f2\]/g, (_, i: string) => `${p(i).toFixed(2)}`)
}

function paramsAt(levels: readonly (readonly number[])[], level: number): readonly number[] {
  if (!levels.length) return []
  const idx = Math.max(0, Math.min(levels.length - 1, Math.round(level) - 1))
  return levels[idx] ?? levels[levels.length - 1] ?? []
}

const SLOT_TO_CATEGORY: Record<string, string> = {
  basic: 'basic', basic_en: 'basic', basic2: 'basic',
  skill: 'skill', skill_en: 'skill', skill_en2: 'skill',
  ult: 'ult', ult_en: 'ult', ult_en2: 'ult', ult_en3: 'ult',
  talent: 'talent', talent2: 'talent',
  el_skill: 'el_skill', el_skill2: 'el_skill', el_skill_en: 'el_skill',
  mem_skill: 'mem_skill', mem_skill2: 'mem_skill',
  mem_talent: 'mem_talent', mem_talent2: 'mem_talent',
}

/** All versions of one ability category (e.g. several Basic ATK variants) at a level. */
export function abilityVersions(kitId: string, slotOrCategory: string, level: number): DescText[] {
  const category = SLOT_TO_CATEGORY[slotOrCategory] ?? slotOrCategory
  const list = descriptionsData()?.ABILITY_VERSIONS[kitId]?.[category] ?? []
  return list.map(data => ({
    name: data.name,
    type: data.type,
    text: fillDesc(data.desc, paramsAt(data.levels, level)),
    ...(data.kitId ? { kitId: data.kitId } : {}),
  }))
}

export function abilityDesc(kitId: string, slot: string, level: number): DescText | undefined {
  return abilityVersions(kitId, slot, level)[0]
}

export function eidolonDesc(kitId: string, eidolon: number): DescText | undefined {
  const data = descriptionsData()?.EIDOLON_DESCS[kitId]?.[eidolon - 1]
  if (!data) return undefined
  return {
    name: data.name,
    type: `E${eidolon}`,
    text: fillDesc(data.desc, data.params ?? []),
    ...(data.series ? { series: data.series as GenEidolonSeriesEntry[] } : {}),
  }
}

export function coneDesc(coneId: string, si: number): DescText | undefined {
  const cone = LIGHT_CONES.find(c => c.id === coneId)
  if (!cone) return undefined
  const data = descriptionsData()?.CONE_DESCS[cone.name]
  if (!data) return undefined
  return {
    name: data.name,
    type: `S${Math.max(1, Math.min(5, Math.round(si)))}${data.refinement ? ` · ${data.refinement}` : ''}`,
    text: fillDesc(data.desc, paramsAt(data.levels, si)),
  }
}
