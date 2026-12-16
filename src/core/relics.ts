/**
 * Relic inventory model + Enka HSR conversion + random relic generator.
 *
 * Pure domain logic: no DOM, no persistence. UI layers own fetch/persistence.
 * Relic stats use the engine's existing `SubState` shape so an equipped relic maps 1:1 to a
 * `PieceState` in a party row.
 */
import type { RelicPiece } from './entities/Unit'
import type { PieceState, SubState } from '../ui/store'
import { SUBSTAT_TIERS, SLOT_MAINS, RELIC_SETS, PLANAR_SETS, validMain } from './gear'
import { buildMeta, getRecommendedMainStat } from './relicScore'
import { RELIC_WEIGHTS } from './relicWeights'
import { GEAR_PREFS } from './gearPrefs'
import {
  ENKA_MAIN_AFFIXES, ENKA_SUB_AFFIXES, ENKA_SET_SLUGS, ENKA_AVATAR_KITS,
} from './relicEnkaData'

export type RelicSlot = RelicPiece['slot']
export type RelicSource = 'enka' | 'generated' | 'manual'

export interface RelicItem {
  id: string
  setId: string
  slot: RelicSlot
  main: string
  subs: SubState[]
  level: number
  source: RelicSource
  /** character this relic was imported/scanned or generated for (pin icon when in inventory) */
  ownerKitId?: string
  /** Enka uid the relic came from */
  enkaUid?: string
}

export const RELIC_SLOTS: RelicSlot[] = ['head', 'hands', 'body', 'feet', 'sphere', 'rope']

export const SLOT_TITLES: Record<RelicSlot, string> = {
  head: 'Голова',
  hands: 'Руки',
  body: 'Тело',
  feet: 'Ноги',
  sphere: 'Планарная сфера',
  rope: 'Связующий канат',
}

export const isPlanarSlot = (slot: RelicSlot): boolean => slot === 'sphere' || slot === 'rope'

export function slotSetKind(slot: RelicSlot): 'relic' | 'planar' {
  return isPlanarSlot(slot) ? 'planar' : 'relic'
}

/** canonical content key used to deduplicate Enka imports */
export function relicSignature(r: Pick<RelicItem, 'setId' | 'slot' | 'main' | 'subs' | 'level'>): string {
  const subs = (r.subs ?? [])
    .map(s => {
      const spread = s.spread?.length ? s.spread : Array.from({ length: Math.max(1, s.rolls) }, () => s.tier)
      return `${s.stat}:${spread.join('.')}`
    })
    .sort()
    .join(',')
  return `${r.setId}|${r.slot}|${r.main}|${r.level ?? 15}|${subs}`
}

function hashHex(s: string): string {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function relicToPiece(r: RelicItem): PieceState {
  return {
    slot: r.slot,
    setId: r.setId,
    main: r.main,
    subs: (r.subs ?? []).map(s => ({ stat: s.stat, tier: s.tier, rolls: s.rolls, spread: s.spread ? [...s.spread] : undefined })),
    relicId: r.id,
  }
}

// ---------------------------------------------------------------- Enka import

const GRADE_BY_PREFIX: Record<string, number> = { '6': 5, '5': 4, '4': 3, '3': 2 }
const SLOT_BY_PART: Record<string, RelicSlot> = {
  '1': 'head', '2': 'hands', '3': 'body', '4': 'feet', '5': 'sphere', '6': 'rope',
}

type RawSubAffix = { affixId?: number | string; cnt?: number; count?: number; step?: number; type?: string }
type RawRelic = { tid?: number | string; level?: number; mainAffixId?: number | string; subAffixList?: RawSubAffix[] }
type RawAvatar = { avatarId?: number | string; relicList?: RawRelic[] }
type EnkaPayload = { avatarDetailList?: RawAvatar[]; detailInfo?: { avatarDetailList?: RawAvatar[] } } & Record<string, unknown>

function subSpreadFromEnka(count: number, step: number): number[] {
  const rolls = Math.max(1, Math.min(6, Math.floor(count) || 1))
  const spread = Array.from({ length: rolls }, () => 0)
  let left = Math.max(0, Math.floor(step) || 0)
  // each upgrade raises one roll by one tier (low -> mid -> high)
  for (let i = 0; i < spread.length && left > 0; i++) {
    const add = Math.min(2, left)
    spread[i] += add
    left -= add
  }
  return spread
}

function convertEnkaRelic(raw: RawRelic, ownerKitId: string | undefined, uid: string): RelicItem | null {
  if (raw.tid === undefined || raw.tid === null) return null
  const tid = String(raw.tid)
  if (tid.length < 5) return null
  const grade = GRADE_BY_PREFIX[tid[0]] ?? 5
  const setIdNum = tid.substring(1, 4)
  const partId = tid.substring(4, 5)
  const setId = ENKA_SET_SLUGS[setIdNum]
  const slot = SLOT_BY_PART[partId]
  if (!setId || !slot) return null
  // cavern sets only fit armor slots; planar sets only fit sphere/rope
  const pool = isPlanarSlot(slot) ? PLANAR_SETS : RELIC_SETS
  if (!pool.some(s => s.id === setId)) return null

  const mainAffixId = raw.mainAffixId !== undefined ? String(raw.mainAffixId) : ''
  const mainDef = ENKA_MAIN_AFFIXES[`${grade}${partId}`]?.[mainAffixId]
  if (!mainDef || !validMain(slot, mainDef.stat)) return null

  const subTable = ENKA_SUB_AFFIXES[String(grade)] ?? ENKA_SUB_AFFIXES['5'] ?? {}
  const subs: SubState[] = []
  const seen = new Set<string>()
  for (const sub of raw.subAffixList ?? []) {
    if (sub.affixId === undefined || sub.affixId === null) continue
    const def = subTable[String(sub.affixId)]
    if (!def || !SUBSTAT_TIERS[def.stat] || def.stat === mainDef.stat || seen.has(def.stat)) continue
    const count = Number(sub.cnt ?? sub.count ?? 1)
    const step = Number(sub.step ?? 0)
    const spread = subSpreadFromEnka(count, step)
    seen.add(def.stat)
    subs.push({ stat: def.stat, tier: spread[0] as 0 | 1 | 2, rolls: spread.length, spread })
    if (subs.length >= 4) break
  }

  const level = Math.max(0, Math.min(15, Number(raw.level ?? 15) || 0))
  const unsigned = {
    setId, slot, main: mainDef.stat, subs, level, source: 'enka' as const,
    ...(ownerKitId ? { ownerKitId } : {}), enkaUid: uid,
  }
  const signature = relicSignature(unsigned)
  return { id: `enka-${uid}-${hashHex(signature)}`, ...unsigned }
}

/** Convert an Enka `/api/hsr/uid/{uid}` payload into inventory items (deduped inside the payload). */
export function convertEnkaPayload(payload: unknown, uid: string): { items: RelicItem[]; characters: Array<{ avatarId: string; kitId?: string; relicCount: number }> } {
  const data = (payload && typeof payload === 'object' ? payload : {}) as EnkaPayload
  const lists = [data.detailInfo?.avatarDetailList, data.avatarDetailList].filter((x): x is RawAvatar[] => Array.isArray(x))
  const byAvatar = new Map<string, RawAvatar>()
  for (const list of lists) {
    for (const a of list) {
      if (!a || typeof a !== 'object') continue
      const key = String(a.avatarId ?? '')
      const prev = byAvatar.get(key)
      if (!prev || (a.relicList?.length ?? 0) > (prev.relicList?.length ?? 0)) byAvatar.set(key, a)
    }
  }
  const items: RelicItem[] = []
  const seenSig = new Set<string>()
  const characters: Array<{ avatarId: string; kitId?: string; relicCount: number }> = []
  for (const [avatarId, avatar] of byAvatar) {
    const kitId = ENKA_AVATAR_KITS[avatarId]
    let count = 0
    for (const raw of avatar.relicList ?? []) {
      const item = convertEnkaRelic(raw, kitId, uid)
      if (!item) continue
      const sig = relicSignature(item)
      if (seenSig.has(sig)) continue
      seenSig.add(sig)
      items.push(item)
      count++
    }
    characters.push({ avatarId, ...(kitId ? { kitId } : {}), relicCount: count })
  }
  return { items, characters }
}

export async function fetchEnkaRelics(uid: string, fetchImpl: typeof fetch = globalThis.fetch): Promise<{ items: RelicItem[]; characters: Array<{ avatarId: string; kitId?: string; relicCount: number }> }> {
  const clean = String(uid).trim()
  if (!/^\d+$/.test(clean)) throw new Error('UID должен содержать только цифры')
  const res = await fetchImpl(`https://enka.network/api/hsr/uid/${clean}`, { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    let detail = ''
    try {
      const body = await res.json() as { detail?: string; message?: string }
      detail = body?.detail ?? body?.message ?? ''
    } catch { /* non-json error body */ }
    throw new Error(`Enka API вернул ${res.status}${detail ? `: ${detail}` : ''}`)
  }
  const data = await res.json()
  return convertEnkaPayload(data, clean)
}

// ---------------------------------------------------------------- generator config helpers

const RAW_WEIGHT_KEY: Record<string, string> = { atk: 'atkFlat', def: 'defFlat', hp: 'hpFlat' }
const rawWeightToStat = (key: string): string => RAW_WEIGHT_KEY[key] ?? key

/** substats with a positive weight in RELIC_WEIGHTS (mapped to engine stat keys), ordered by weight */
export function usefulSubstats(kitId: string): string[] {
  const raw = RELIC_WEIGHTS[kitId]?.stats
  const meta = buildMeta(kitId)
  const table: Record<string, number> = {}
  if (raw) {
    for (const [k, v] of Object.entries(raw)) {
      if (!(v > 0)) continue
      const stat = rawWeightToStat(k)
      if (SUBSTAT_TIERS[stat]) table[stat] = Math.max(table[stat] ?? 0, v)
    }
  } else if (meta) {
    for (const [stat, v] of Object.entries(meta.stats)) {
      if (v > 0 && SUBSTAT_TIERS[stat]) table[stat] = v
    }
  }
  return Object.entries(table).sort((a, b) => b[1] - a[1]).map(([stat]) => stat)
}

export function recommendedSets(kitId: string): { relic: string; planar: string } {
  const pref = GEAR_PREFS[kitId]
  const relic = pref?.relics?.[0]
  const planar = pref?.ornaments?.[0]
  return {
    relic: relic && RELIC_SETS.some(s => s.id === relic) ? relic : RELIC_SETS[0]?.id ?? '',
    planar: planar && PLANAR_SETS.some(s => s.id === planar) ? planar : PLANAR_SETS[0]?.id ?? '',
  }
}

export function recommendedMains(kitId: string): Record<RelicSlot, string> {
  const out = {} as Record<RelicSlot, string>
  for (const slot of RELIC_SLOTS) {
    const rec = kitId ? getRecommendedMainStat(kitId, slot) : undefined
    out[slot] = rec && SLOT_MAINS[slot].includes(rec) ? rec : SLOT_MAINS[slot][0] ?? ''
  }
  return out
}

// ---------------------------------------------------------------- random relic generator

export interface GenerateRelicOptions {
  kitId: string
  slot: RelicSlot
  setId: string
  main?: string
  usefulStats: string[]
  /** total useful rolls per piece (0..6) */
  usefulRolls: number
  rng?: () => number
}

let genSeq = 0

function randomOf(rng: () => number): number {
  const v = rng()
  return Number.isFinite(v) ? Math.min(0.9999999, Math.max(0, v)) : Math.random()
}

function pickOne<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(randomOf(rng) * arr.length) % arr.length]
}

/** generate one random 5★ +15 relic with exactly `usefulRolls` useful rolls (6 rolls total) */
export function generateRelic(cfg: GenerateRelicOptions): RelicItem {
  const rng = cfg.rng ?? Math.random
  const kind = slotSetKind(cfg.slot)
  const pool = kind === 'planar' ? PLANAR_SETS : RELIC_SETS
  const setId = pool.some(s => s.id === cfg.setId) ? cfg.setId : (recommendedSets(cfg.kitId)[kind])
  const main = cfg.main && validMain(cfg.slot, cfg.main)
    ? cfg.main
    : (recommendedMains(cfg.kitId)[cfg.slot] || SLOT_MAINS[cfg.slot][0] || '')

  const allStats = Object.keys(SUBSTAT_TIERS)
  const useful = [...new Set(cfg.usefulStats)].filter(s => s !== main && !!SUBSTAT_TIERS[s])
  const usefulSet = new Set(useful)
  const filler = allStats.filter(s => s !== main && !usefulSet.has(s))
  const lines = new Map<string, number[]>()
  const canPick = (stat: string): boolean => lines.has(stat) || lines.size < 4

  const addRoll = (candidates: string[]): boolean => {
    let avail = candidates.filter(canPick)
    if (!avail.length && lines.size) avail = [...lines.keys()].filter(candidates.includes)
    if (!avail.length) return false
    const stat = pickOne(avail, rng)
    const tier = Math.floor(randomOf(rng) * 3)
    const arr = lines.get(stat) ?? []
    arr.push(tier)
    if (arr.length > 6) arr.length = 6
    lines.set(stat, arr)
    return true
  }

  const totalRolls = 6
  const usefulRolls = Math.max(0, Math.min(totalRolls, Math.floor(Number(cfg.usefulRolls) || 0)))
  for (let i = 0; i < usefulRolls; i++) {
    if (!addRoll(useful)) break
  }
  for (let i = usefulRolls; i < totalRolls; i++) {
    if (!addRoll(filler)) break
  }

  const subs: SubState[] = [...lines.entries()].map(([stat, spread]) => ({
    stat,
    tier: spread[0] as 0 | 1 | 2,
    rolls: spread.length,
    spread,
  }))
  const id = `gen-${Date.now().toString(36)}-${(genSeq++).toString(36)}-${Math.floor(randomOf(rng) * 1e6).toString(36)}`
  return {
    id,
    setId,
    slot: cfg.slot,
    main,
    subs,
    level: 15,
    source: 'generated',
    ...(cfg.kitId ? { ownerKitId: cfg.kitId } : {}),
  }
}

/** total useful rolls on a relic for a given useful-stat set */
export function countUsefulRolls(item: Pick<RelicItem, 'subs'>, useful: readonly string[]): number {
  const set = new Set(useful)
  let n = 0
  for (const s of item.subs) {
    if (set.has(s.stat)) n += s.rolls || s.spread?.length || 0
  }
  return n
}
