/**
 * Relic / planar set effect descriptions (used by set pickers, set filter cards and piece tooltips).
 * Kept separate from the large per-character skill description data.
 */
import RELIC_SET_DATA from '../../hsr-data/data/relicsets.json'
import { RELIC_SETS, PLANAR_SETS } from './gear'

const SET_NAME_ALIASES: Record<string, string> = {
  'Talia- Kingdom of Banditry': 'Talia: Kingdom of Banditry',
  'Firmament Frontline- Glamoth': 'Firmament Frontline: Glamoth',
}
const SET_DATA_BY_NAME = new Map<string, { set_bonuses?: Record<string, { desc?: string; param_list?: number[] }> }>(
  Object.values(RELIC_SET_DATA as Record<string, any>).map(s => [String(s.name), s]),
)

export interface SetEffectLine { pieces: number; text: string }

export function setDisplayName(setId: string): string {
  return RELIC_SETS.find(s => s.id === setId)?.name
    ?? PLANAR_SETS.find(s => s.id === setId)?.name
    ?? setId
}

function cleanSetText(raw: string): string {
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
    .filter(line => line.length > 0)
    .join('\n')
    .replace(/\s+([.,;:!?])/g, '$1')
}

function fillSetDesc(template: string, params: readonly number[]): string {
  const p = (i: string): number => Number(params[Number(i) - 1] ?? 0)
  return cleanSetText(template)
    .replace(/#(\d+)\[i\]%/g, (_, i: string) => `${Math.round(p(i) * 100)}%`)
    .replace(/#(\d+)\[f1\]%/g, (_, i: string) => `${(p(i) * 100).toFixed(1)}%`)
    .replace(/#(\d+)\[f2\]%/g, (_, i: string) => `${(p(i) * 100).toFixed(2)}%`)
    .replace(/#(\d+)\[i\]/g, (_, i: string) => `${Math.round(p(i))}`)
    .replace(/#(\d+)\[f1\]/g, (_, i: string) => `${p(i).toFixed(1)}`)
    .replace(/#(\d+)\[f2\]/g, (_, i: string) => `${p(i).toFixed(2)}`)
}

/** Relic/planar set bonuses keyed by required piece count (1/2/4). */
export function setEffectEntries(setId: string): SetEffectLine[] {
  const name = setDisplayName(setId)
  const data = SET_DATA_BY_NAME.get(SET_NAME_ALIASES[name] ?? name)
  const bonuses = data?.set_bonuses
  if (!bonuses) return []
  const out: SetEffectLine[] = []
  for (const key of Object.keys(bonuses).map(Number).filter(n => Number.isFinite(n)).sort((a, b) => a - b)) {
    const bonus = bonuses[String(key)]
    if (!bonus?.desc) continue
    out.push({ pieces: key, text: fillSetDesc(bonus.desc, bonus.param_list ?? []) })
  }
  return out
}
