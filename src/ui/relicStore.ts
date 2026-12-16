/**
 * Persisted relic inventory (`FiniteHSR.relics`).
 *
 * Equip ownership is derived from party rows (`PieceState.relicId`), so this store owns only the
 * item data. Imported relics are deduplicated by content signature; generated relics are always
 * appended as distinct items.
 */
import { RELIC_SLOTS, relicSignature, type RelicItem, type RelicSlot } from '../core/relics'

export const RELICS_KEY = 'FiniteHSR.relics'
const SCHEMA = 1

interface Persisted { schema: number; items: readonly RelicItem[] }

function isSub(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false
  const s = v as { stat?: unknown; tier?: unknown; rolls?: unknown }
  return typeof s.stat === 'string' && (s.tier === 0 || s.tier === 1 || s.tier === 2)
    && typeof s.rolls === 'number' && s.rolls > 0
}

export function isRelicItem(v: unknown): v is RelicItem {
  if (!v || typeof v !== 'object') return false
  const r = v as Partial<RelicItem>
  return typeof r.id === 'string' && r.id.length > 0
    && typeof r.setId === 'string'
    && typeof r.slot === 'string' && RELIC_SLOTS.includes(r.slot as RelicSlot)
    && typeof r.main === 'string'
    && Array.isArray(r.subs) && r.subs.every(isSub)
}

export function validateRelics(v: unknown): RelicItem[] {
  if (!v || typeof v !== 'object') return []
  const list = Array.isArray(v) ? v : (v as { items?: unknown }).items
  if (!Array.isArray(list)) return []
  const out: RelicItem[] = []
  const seen = new Set<string>()
  for (const raw of list) {
    if (!isRelicItem(raw) || seen.has(raw.id)) continue
    seen.add(raw.id)
    const item: RelicItem = {
      id: raw.id,
      setId: raw.setId,
      slot: raw.slot,
      main: raw.main,
      subs: raw.subs.map(s => ({ ...s, ...(s.spread ? { spread: [...s.spread] } : {}) })),
      level: typeof raw.level === 'number' ? raw.level : 15,
      rarity: typeof raw.rarity === 'number' && raw.rarity >= 2 && raw.rarity <= 5 ? raw.rarity : 5,
      source: raw.source === 'enka' || raw.source === 'generated' ? raw.source : 'manual',
      ...(typeof raw.ownerKitId === 'string' && raw.ownerKitId ? { ownerKitId: raw.ownerKitId } : {}),
      ...(typeof raw.enkaUid === 'string' && raw.enkaUid ? { enkaUid: raw.enkaUid } : {}),
    }
    out.push(item)
  }
  return out
}

export function loadRelics(): RelicItem[] {
  const ls = globalThis.localStorage
  if (!ls) return []
  let raw: string | null = null
  try { raw = ls.getItem(RELICS_KEY) } catch { return [] }
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as Persisted | RelicItem[]
    return validateRelics(parsed)
  } catch {
    return []
  }
}

export function saveRelics(items: readonly RelicItem[]): void {
  const ls = globalThis.localStorage
  if (!ls) return
  try { ls.setItem(RELICS_KEY, JSON.stringify({ schema: SCHEMA, items } satisfies Persisted)) } catch { /* quota/unavailable */ }
}

export class RelicStore {
  private items: RelicItem[]
  private listeners: Array<(items: readonly RelicItem[]) => void> = []

  constructor(items: RelicItem[] = loadRelics()) {
    this.items = validateRelics(items)
  }

  get all(): readonly RelicItem[] { return this.items }

  get(id: string): RelicItem | undefined { return this.items.find(r => r.id === id) }

  bySlot(slot: RelicSlot): RelicItem[] { return this.items.filter(r => r.slot === slot) }

  /** add imported relics, skipping any whose content signature already exists */
  addImported(incoming: readonly RelicItem[]): RelicItem[] {
    const sigs = new Set(this.items.map(relicSignature))
    const ids = new Set(this.items.map(r => r.id))
    const added: RelicItem[] = []
    for (const raw of incoming) {
      if (!isRelicItem(raw)) continue
      const sig = relicSignature(raw)
      if (sigs.has(sig)) continue
      let item = raw
      if (ids.has(item.id)) {
        let n = 2
        while (ids.has(`${item.id}-${n}`)) n++
        item = { ...item, id: `${item.id}-${n}` }
      }
      sigs.add(sig)
      ids.add(item.id)
      added.push(item)
    }
    if (added.length) this.set([...this.items, ...added])
    return added
  }

  /** append one generated/manual relic with a guaranteed unique id */
  add(item: RelicItem): RelicItem {
    let next = item
    if (this.items.some(r => r.id === next.id)) {
      let n = 2
      while (this.items.some(r => r.id === `${next.id}-${n}`)) n++
      next = { ...next, id: `${next.id}-${n}` }
    }
    this.set([...this.items, next])
    return next
  }

  addMany(items: readonly RelicItem[]): RelicItem[] {
    return items.map(i => this.add(i))
  }

  update(item: RelicItem): void {
    if (!isRelicItem(item)) return
    const idx = this.items.findIndex(r => r.id === item.id)
    if (idx < 0) return
    const next = [...this.items]
    next[idx] = { ...item, subs: item.subs.map(s => ({ ...s, ...(s.spread ? { spread: [...s.spread] } : {}) })) }
    this.set(next)
  }

  /** one bound relic per character/slot: bind this item and clear any previous bound item in that slot */
  bindToCharacter(relicId: string, kitId: string, slot: RelicSlot): void {
    let changed = false
    const next = this.items.map(r => {
      if (r.id === relicId) {
        if (r.ownerKitId === kitId) return r
        changed = true
        return { ...r, ownerKitId: kitId }
      }
      if (kitId && r.ownerKitId === kitId && r.slot === slot) {
        changed = true
        const { ownerKitId: _drop, ...rest } = r
        void _drop
        return rest
      }
      return r
    })
    if (changed) this.set(next)
  }

  remove(id: string): void {
    const next = this.items.filter(r => r.id !== id)
    if (next.length !== this.items.length) this.set(next)
  }

  replaceAll(items: readonly RelicItem[]): void {
    this.set(validateRelics(items))
  }

  subscribe(fn: (items: readonly RelicItem[]) => void): () => void {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter(l => l !== fn) }
  }

  private set(next: RelicItem[]): void {
    this.items = next
    saveRelics(this.items)
    for (const fn of [...this.listeners]) fn(this.items)
  }
}

export const relicStore = new RelicStore()
