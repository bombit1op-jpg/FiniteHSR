/**
 * Relic inventory model + Enka HSR conversion + random relic generator.
 *
 * Pure domain logic: no DOM, no persistence. UI layers own fetch/persistence.
 * Relic stats use the engine's existing `SubState` shape so an equipped relic maps 1:1 to a
 * `PieceState` in a party row.
 */
import type { RelicPiece } from './entities/Unit'
import type { PieceState, SubState } from './partyTypes'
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
  /** 5★ / 4★ / 3★ rarity (drives icon rarity color) */
  rarity?: number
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
export function relicSignature(r: Pick<RelicItem, 'setId' | 'slot' | 'main' | 'subs' | 'level' | 'rarity'>): string {
  const subs = (r.subs ?? [])
    .map(s => {
      const spread = s.spread?.length ? s.spread : Array.from({ length: Math.max(1, s.rolls) }, () => s.tier)
      return `${s.stat}:${spread.join('.')}`
    })
    .sort()
    .join(',')
  return `${r.setId}|${r.slot}|${r.main}|${r.level ?? 15}|${r.rarity ?? 5}|${subs}`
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
  const upgrade = Math.max(0, Math.floor(step) || 0)
  // matches Fribbels rollCounter: first `count` upgrades make rolls mid, further upgrades high
  const mids = Math.min(upgrade, rolls)
  const highs = Math.min(rolls, Math.max(0, upgrade - rolls))
  for (let i = 0; i < mids; i++) spread[i] = 1
  for (let i = 0; i < highs; i++) spread[i] = 2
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
    setId, slot, main: mainDef.stat, subs, level, rarity: grade, source: 'enka' as const,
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

  // Prefer the local Vite dev/preview proxy: Enka's API has no CORS headers for browsers.
  try {
    const proxyRes = await fetchImpl(`/__enka-hsr?uid=${encodeURIComponent(clean)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    if (proxyRes.ok) {
      let body: unknown
      try { body = await proxyRes.json() } catch { body = undefined }
      if (body && typeof body === 'object' && (body as { proxy?: unknown }).proxy === true) {
        const p = body as { ok?: boolean; status?: number; detail?: string; data?: unknown }
        if (p.ok) return convertEnkaPayload(p.data, clean)
        throw new Error(`Enka API вернул ${p.status ?? 500}${p.detail ? `: ${p.detail}` : ''}`)
      }
    }
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Enka API вернул')) throw e
    // proxy unavailable — fall through to the direct request below
  }

  const url = `https://enka.network/api/hsr/uid/${clean}`
  let res: Response
  try {
    res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
  } catch {
    throw new Error('Не удалось получить данные Enka. Перезапустите dev-сервер (npm run dev), чтобы поднялся прокси /__enka-hsr.')
  }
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

/** a fully upgraded 5★ relic with 4 substat lines has 9 rolls (4 initial + 5 upgrades) */
export const RELIC_TOTAL_ROLLS = 9
/** a single generated piece can receive at most 5 useful rolls */
export const RELIC_MAX_USEFUL_ROLLS_PER_PIECE = 5

export interface GenerateRelicOptions {
  kitId: string
  slot: RelicSlot
  setId: string
  main?: string
  usefulStats: string[]
  /** useful rolls for this piece (clamped to physical capacity) */
  usefulRolls: number
  /** optional per-piece useful-roll cap (defaults to 5; set generation may allow physical capacity) */
  maxUsefulPerPiece?: number
  /** total rolls on the piece (defaults to 9 for a +15 5★ relic) */
  totalRolls?: number
  /** pin to this character; `null` leaves the generated relic unbound in inventory */
  ownerKitId?: string | null
  /** exact substat lines with pre-rolled tier spreads (e.g. SPD rolls reserved for a speed target) */
  forcedSubs?: Array<{ stat: string; spread: number[] }>
  rng?: () => number
}

let genSeq = 0

function randomOf(rng: () => number): number {
  const v = rng()
  return Number.isFinite(v) ? Math.min(0.9999999, Math.max(0, v)) : Math.random()
}

function shuffled<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(randomOf(rng) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export interface UsefulAllocPart {
  usefulStats: string[]
  main: string
  maxUseful?: number
  /** forced substat lines/rolls already occupying physical slots (e.g. target SPD rolls) */
  forcedLines?: number
  forcedRolls?: number
}

/** physical maximum useful rolls on one 4-line piece (rolls total minus minimum rolls on non-useful lines) */
export function maxUsefulRolls(
  usefulStats: readonly string[],
  main: string,
  totalRolls = RELIC_TOTAL_ROLLS,
  maxPerPiece = RELIC_MAX_USEFUL_ROLLS_PER_PIECE,
): number {
  const total = Math.max(4, Math.floor(Number(totalRolls) || RELIC_TOTAL_ROLLS))
  const useful = [...new Set(usefulStats)].filter(s => s !== main && !!SUBSTAT_TIERS[s])
  if (!useful.length) return 0
  const minNonUsefulLines = Math.max(0, 4 - Math.min(4, useful.length))
  return Math.min(
    maxPerPiece,
    Math.max(0, Math.min(total, total - minNonUsefulLines)),
  )
}

/** max useful rolls left on a piece after forced substat lines/rolls are reserved */
export function maxRemainingUsefulRolls(
  usefulStats: readonly string[],
  main: string,
  forcedLines: number,
  forcedRolls: number,
  totalRolls = RELIC_TOTAL_ROLLS,
  maxPerPiece = RELIC_MAX_USEFUL_ROLLS_PER_PIECE,
): number {
  const total = Math.max(4, Math.floor(Number(totalRolls) || RELIC_TOTAL_ROLLS))
  const forcedL = Math.max(0, Math.min(4, Math.floor(Number(forcedLines) || 0)))
  const forcedR = Math.max(0, Math.floor(Number(forcedRolls) || 0))
  const useful = [...new Set(usefulStats)].filter(s => s !== main && !!SUBSTAT_TIERS[s])
  const linesLeft = Math.max(0, 4 - forcedL)
  if (!useful.length || linesLeft === 0) return 0
  const rem = Math.max(0, total - forcedR)
  const minNonUseful = Math.max(0, linesLeft - Math.min(linesLeft, useful.length))
  return Math.min(maxPerPiece, Math.max(0, rem - minNonUseful))
}

/** split a total useful-roll budget across pieces (set generation) or all onto one piece */
export function distributeUsefulRolls(
  total: number,
  parts: readonly UsefulAllocPart[],
  totalRolls = RELIC_TOTAL_ROLLS,
  rng: () => number = Math.random,
): number[] {
  const caps = parts.map(p =>
    (p.forcedLines || p.forcedRolls)
      ? maxRemainingUsefulRolls(p.usefulStats, p.main, p.forcedLines ?? 0, p.forcedRolls ?? 0, totalRolls, p.maxUseful ?? RELIC_MAX_USEFUL_ROLLS_PER_PIECE)
      : maxUsefulRolls(p.usefulStats, p.main, totalRolls, p.maxUseful))
  const capSum = caps.reduce((a, b) => a + b, 0)
  let remaining = Math.max(0, Math.min(Math.floor(Number(total) || 0), capSum))
  const out = parts.map(() => 0)
  const order = parts.map((_, i) => i)
  while (remaining > 0) {
    const sh = shuffled(order, rng)
    let progressed = false
    for (const i of sh) {
      if (remaining <= 0) break
      if (out[i] < caps[i]) { out[i]++; remaining--; progressed = true }
    }
    if (!progressed) break
  }
  return out
}

/** generate one random 5★ +15 relic with 4 substat lines and exactly the requested useful rolls */
export function generateRelic(cfg: GenerateRelicOptions): RelicItem {
  const rng = cfg.rng ?? Math.random
  const kind = slotSetKind(cfg.slot)
  const pool = kind === 'planar' ? PLANAR_SETS : RELIC_SETS
  const setId = pool.some(s => s.id === cfg.setId) ? cfg.setId : (recommendedSets(cfg.kitId)[kind])
  const main = cfg.main && validMain(cfg.slot, cfg.main)
    ? cfg.main
    : (recommendedMains(cfg.kitId)[cfg.slot] || SLOT_MAINS[cfg.slot][0] || '')

  const totalRolls = Math.max(4, Math.floor(Number(cfg.totalRolls) || RELIC_TOTAL_ROLLS))
  const allStats = Object.keys(SUBSTAT_TIERS).filter(s => s !== main)
  const forced = (cfg.forcedSubs ?? [])
    .filter(f => f.stat !== main && !!SUBSTAT_TIERS[f.stat] && f.spread.length > 0)
    .slice(0, 4)
    .map(f => ({ stat: f.stat, spread: [...f.spread] }))
  const forcedSet = new Set(forced.map(f => f.stat))
  const forcedRollsTotal = forced.reduce((n, f) => n + f.spread.length, 0)
  const useful = [...new Set(cfg.usefulStats)].filter(s => s !== main && !forcedSet.has(s) && !!SUBSTAT_TIERS[s])
  const usefulSet = new Set(useful)
  const filler = allStats.filter(s => !usefulSet.has(s) && !forcedSet.has(s))

  const alloc = (count: number, lines: number): number[] => {
    if (lines <= 0) return []
    const out = Array.from({ length: lines }, () => (count >= lines ? 1 : 0))
    let left = Math.max(0, count - lines)
    if (count < lines) left = 0
    for (let i = 0; i < left; i++) {
      const idx = Math.floor(randomOf(rng) * lines) % lines
      out[idx]++
    }
    return out
  }
  const makeSpread = (n: number): number[] => Array.from({ length: n }, () => Math.floor(randomOf(rng) * 3))
  const lines: Array<[string, number[]]> = []

  if (forced.length > 0) {
    const linesLeft = Math.max(0, 4 - forced.length)
    const rem = Math.max(0, totalRolls - forcedRollsTotal)
    const maxUseful = maxRemainingUsefulRolls(useful, main, forced.length, forcedRollsTotal, totalRolls, cfg.maxUsefulPerPiece)
    const wantUseful = Math.max(0, Math.min(maxUseful, Math.floor(Number(cfg.usefulRolls) || 0)))
    const wantFiller = Math.max(0, rem - wantUseful)
    let uLines = Math.min(linesLeft, useful.length, wantUseful)
    if (wantFiller > 0) uLines = Math.min(uLines, Math.max(0, linesLeft - 1))
    const fLines = linesLeft - uLines
    const usefulChosen = shuffled(useful, rng).slice(0, uLines)
    const fillerPool = filler.filter(s => !usefulChosen.includes(s))
    let fillerChosen = shuffled(fillerPool, rng).slice(0, fLines)
    if (fillerChosen.length < fLines) {
      const rest = allStats.filter(s => !forcedSet.has(s) && !usefulChosen.includes(s) && !fillerChosen.includes(s))
      fillerChosen = [...fillerChosen, ...shuffled(rest, rng).slice(0, fLines - fillerChosen.length)]
    }
    const usefulCounts = alloc(wantUseful, usefulChosen.length)
    const fillerCounts = alloc(wantFiller, fillerChosen.length)
    for (const f of forced) lines.push([f.stat, f.spread])
    usefulChosen.forEach((stat, i) => { if (usefulCounts[i] > 0) lines.push([stat, makeSpread(usefulCounts[i])]) })
    fillerChosen.forEach((stat, i) => { if (fillerCounts[i] > 0) lines.push([stat, makeSpread(fillerCounts[i])]) })
    for (const stat of allStats) {
      if (lines.length >= 4) break
      if (!lines.some(([s]) => s === stat)) lines.push([stat, [Math.floor(randomOf(rng) * 3)]])
    }
  } else {
    const maxUseful = maxUsefulRolls(useful, main, totalRolls, cfg.maxUsefulPerPiece)
    const wantUseful = Math.max(0, Math.min(maxUseful, Math.floor(Number(cfg.usefulRolls) || 0)))
    const wantFiller = totalRolls - wantUseful

    // always exactly 4 distinct substat lines; reserve one non-useful line for filler rolls
    let uLines = Math.min(4, useful.length, wantUseful)
    if (wantFiller > 0) uLines = Math.min(uLines, 3)
    const fLines = 4 - uLines

    const usefulChosen = shuffled(useful, rng).slice(0, uLines)
    const fillerPool = filler.filter(s => !usefulChosen.includes(s))
    let fillerChosen = shuffled(fillerPool, rng).slice(0, fLines)
    if (fillerChosen.length < fLines) {
      // edge case: almost every stat is marked useful — fill remaining lines from leftover stats
      const rest = allStats.filter(s => !usefulChosen.includes(s) && !fillerChosen.includes(s))
      fillerChosen = [...fillerChosen, ...shuffled(rest, rng).slice(0, fLines - fillerChosen.length)]
    }
    const usefulCounts = alloc(wantUseful, usefulChosen.length)
    const fillerCounts = alloc(wantFiller, fillerChosen.length)
    usefulChosen.forEach((stat, i) => { if (usefulCounts[i] > 0) lines.push([stat, makeSpread(usefulCounts[i])]) })
    fillerChosen.forEach((stat, i) => { if (fillerCounts[i] > 0) lines.push([stat, makeSpread(fillerCounts[i])]) })
  }
  // if an edge allocation left a line empty, make sure we still expose 4 substats with >=1 roll
  for (const stat of allStats) {
    if (lines.length >= 4) break
    if (!lines.some(([s]) => s === stat)) lines.push([stat, [Math.floor(randomOf(rng) * 3)]])
  }

  const subs: SubState[] = lines.map(([stat, spread]) => ({
    stat,
    tier: spread[0] as 0 | 1 | 2,
    rolls: spread.length,
    spread,
  }))
  const id = `gen-${Date.now().toString(36)}-${(genSeq++).toString(36)}-${Math.floor(randomOf(rng) * 1e6).toString(36)}`
  const ownerKitId = cfg.ownerKitId === undefined ? cfg.kitId : (cfg.ownerKitId ?? undefined)
  return {
    id,
    setId,
    slot: cfg.slot,
    main,
    subs,
    level: 15,
    rarity: 5,
    source: 'generated',
    ...(ownerKitId ? { ownerKitId } : {}),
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
