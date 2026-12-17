/**
 * §Party Setup — persistence + the single bridge between the party collection and the battle store.
 *
 * The party collection is the source of truth for the SETUP tab; the battle store's `team` slice is
 * the source of truth for `collect()`/the engine. This module keeps them in sync: the ACTIVE party's
 * slots are mirrored into `store.team` so a run always uses exactly what the setup tab shows, and a
 * party switch replaces that slice wholesale (no row from the previous party leaks in).
 *
 * Persistence: versioned JSON in `localStorage` under `FiniteHSR.parties`. Reading is defensive —
 * an unparsable or older payload degrades to a valid empty collection instead of throwing, and the
 * legacy single-team array (if a future/older build ever wrote one) is migrated into one party.
 */
import { store, type PieceState, type TeamRowState } from './store'
import { RELIC_SLOTS, relicToPiece, type RelicItem, type RelicSlot } from '@/core/relics'
import { getRecommendedMainStat } from '@/core/relicScore'
import { SLOT_MAINS } from '@/core/gear'
import { kitById } from '@/core/kits'
import { DEFAULT_LEVELS } from '@/core/kit'
import {
  type Party, type PartyCollection,
  emptyCollection, createParty, selectParty, renameParty, deleteParty,
  updatePartySlots, addSlot, removeSlot, activeParty, partyById, MAX_SLOTS,
} from '@/core/party'

export const PARTIES_KEY = 'FiniteHSR.parties'
const SCHEMA = 1

/** a new/empty party starts with a single slot; the user grows it via "+ Слот" up to MAX_SLOTS */
const DEFAULT_SLOTS = 1

interface Persisted { schema: number; collection: PartyCollection }

// ---------------------------------------------------------------- blank row

export const BLANK_STATS: TeamRowState['stats'] = {
  atk: undefined, spd: undefined, critRate: undefined, critDmg: undefined, be: undefined,
}

let rowSeq = 0
/** a fresh empty slot row (no character selected). id is unique per session. */
export function blankSlot(): TeamRowState {
  return {
    id: `s${rowSeq++}`,
    kitId: '',
    stats: { ...BLANK_STATS },
    coneId: '', si: 1, relic1: '', relic2: '', planar: '',
    eidolon: 0,
    ex: false,
    levels: { ...DEFAULT_LEVELS },
    traces: true,
    level: 80,
    coneLevel: 80,
    energyStartFrac: undefined,
    techniqueUses: 0,
    skillPriority: 0, skillPattern: 'auto', skillRotation: '',
    strategy: {},
    pieces: [],
  }
}

/** re-key a restored row so it can never collide with a live session row id */
function rekey(s: TeamRowState): TeamRowState {
  return { ...s, id: `s${rowSeq++}` }
}

// ---------------------------------------------------------------- validation

function isRow(v: unknown): v is TeamRowState {
  return !!v && typeof v === 'object' && typeof (v as TeamRowState).id === 'string'
}

/** accept a persisted collection only when it structurally matches; otherwise empty */
function validate(v: unknown): PartyCollection {
  if (!v || typeof v !== 'object') return emptyCollection()
  const c = v as PartyCollection
  if (!Array.isArray(c.parties)) return emptyCollection()
  const parties: Party[] = []
  for (const p of c.parties) {
    if (!p || typeof p.id !== 'string' || !Array.isArray(p.slots)) continue
    const slots = p.slots.filter(isRow).slice(0, MAX_SLOTS).map(s =>
      kitById(s.kitId)?.exFromEidolon7 === true && (s.eidolon ?? 0) >= 7 ? { ...s, eidolon: 6, ex: true } : s)
    parties.push({ id: p.id, name: typeof p.name === 'string' ? p.name : 'Отряд', slots })
  }
  const activeId = typeof c.activeId === 'string' && parties.some(p => p.id === c.activeId)
    ? c.activeId : (parties[0]?.id ?? null)
  return { parties, activeId }
}

// ---------------------------------------------------------------- load / save

export function loadCollection(): PartyCollection {
  const ls = globalThis.localStorage
  if (!ls) return emptyCollection()
  let raw: string | null = null
  try { raw = ls.getItem(PARTIES_KEY) } catch { return emptyCollection() }
  if (!raw) return emptyCollection()
  try {
    const parsed = JSON.parse(raw) as Persisted | TeamRowState[]
    // legacy shape: a bare array of team rows -> one party (safe migration, nothing dropped)
    if (Array.isArray(parsed)) {
      const slots = parsed.filter(isRow).map(rekey).map(stripLegacyPlan).slice(0, MAX_SLOTS)
      if (!slots.length) return emptyCollection()
      const created = createParty(emptyCollection(), slots)
      return { ...created, parties: created.parties.map(p => ({ ...p, name: 'Отряд 1' })) }
    }
    if (!parsed || typeof parsed !== 'object') return emptyCollection()
    const col = validate(parsed.collection)
    return { parties: col.parties.map(p => ({ ...p, slots: p.slots.map(rekey).map(stripLegacyPlan) })), activeId: col.activeId }
  } catch {
    return emptyCollection()
  }
}

/** drop old starter set-plan shorthand so a row with no piece rows means "no equipment" */
function stripLegacyPlan(s: TeamRowState): TeamRowState {
  if ((s.pieces?.length ?? 0) > 0) return s
  if (!s.relic1 && !s.relic2 && !s.planar) return s
  return { ...s, relic1: '', relic2: '', planar: '' }
}

export function saveCollection(c: PartyCollection): void {
  const ls = globalThis.localStorage
  if (!ls) return
  try { ls.setItem(PARTIES_KEY, JSON.stringify({ schema: SCHEMA, collection: c } satisfies Persisted)) } catch { /* quota/unavailable: ignore */ }
}

// ---------------------------------------------------------------- store bridge

/** replace the battle store's team slice with exactly these slots (drops any rows of the old party) */
export function pushSlotsToStore(slots: TeamRowState[]): void {
  const cur = store.getState().team
  for (const r of cur) store.dispatch({ type: 'team/remove', id: r.id })
  for (const s of slots) store.dispatch({ type: 'team/add', row: s })
}

/** refresh the store slice from a collection's active party (used on switch/create) */
export function syncActiveToStore(c: PartyCollection): void {
  pushSlotsToStore(activeParty(c)?.slots ?? [])
}

// ---------------------------------------------------------------- live controller

/**
 * Controls the live collection backed by the store. Every mutator persists immediately and mirrors
 * the active party into `store.team`, so the setup tab and a run never diverge.
 */
/** keep the row-level set plan (`relic1`/`relic2`/`planar`) in sync with its pieces */
export function syncRowPlan(pieces: PieceState[]): Pick<TeamRowState, 'relic1' | 'relic2' | 'planar'> {
  const relicRows = pieces.filter(p => p.slot !== 'sphere' && p.slot !== 'rope' && !!p.setId)
  const relicIds = [...new Set(relicRows.map(p => p.setId))]
  const primary = relicRows.find(p => p.slot === 'head')?.setId ?? relicIds[0] ?? ''
  const secondary = relicIds.find(id => id !== primary) ?? primary
  const planar = pieces.find(p => p.slot === 'sphere')?.setId
    ?? pieces.find(p => p.slot === 'rope')?.setId
    ?? ''
  return { relic1: primary, relic2: secondary, planar }
}

const samePieces = (a: PieceState[], b: PieceState[]): boolean =>
  a.length === b.length && a.every((p, i) =>
    p.slot === b[i].slot && p.setId === b[i].setId && p.main === b[i].main
    && p.relicId === b[i].relicId && JSON.stringify(p.subs) === JSON.stringify(b[i].subs))

const sortPieces = (pieces: PieceState[]): PieceState[] =>
  [...pieces].sort((a, b) => RELIC_SLOTS.indexOf(a.slot) - RELIC_SLOTS.indexOf(b.slot))

/** legacy set-plan rows (pieces: []) expanded into set-only pieces so one slot can be edited safely */
function legacyPieces(row: TeamRowState): PieceState[] {
  if ((row.pieces?.length ?? 0) > 0 || !row.kitId) return row.pieces ?? []
  const out: PieceState[] = []
  for (const slot of RELIC_SLOTS) {
    const planar = slot === 'sphere' || slot === 'rope'
    const setId = planar ? row.planar : (slot === 'head' || slot === 'hands' ? row.relic1 : row.relic2)
    if (!setId) continue
    const main = getRecommendedMainStat(row.kitId, slot) ?? SLOT_MAINS[slot][0] ?? ''
    out.push({ slot, setId, main, subs: [] })
  }
  return out
}

export interface RelicOwner { partyId: string; rowId: string; kitId: string; slot: RelicSlot }

export class PartyStore {
  private col: PartyCollection

  constructor(col: PartyCollection = loadCollection()) {
    this.col = col
    if (!this.col.parties.length) this.col = createParty(this.col, Array.from({ length: DEFAULT_SLOTS }, blankSlot))
    this.adoptLiveTeam()
    this.commit()
  }

  /**
   * One-time reconciliation with the battle store: if the active party is still all-blank but the
   * store already holds real rows (typed on the Настройка боя page), adopt those rows so both views
   * show the same team instead of the party tab silently starting empty. The store slice stays the
   * single source of truth for `collect()`; the party layer only mirrors it.
   */
  private adoptLiveTeam(): void {
    const p = activeParty(this.col)
    if (!p || p.slots.some(s => s.kitId)) return
    const live = store.getState().team.filter(r => r.kitId)
    if (!live.length) return
    const padded = live.slice(0, MAX_SLOTS)
    this.col = { ...this.col, parties: this.col.parties.map(x => x.id === p.id ? { ...x, slots: padded } : x) }
  }

  get collection(): PartyCollection { return this.col }
  get active(): Party | undefined { return activeParty(this.col) }

  create(): Party {
    // guard: creating an empty party twice in one tick still yields distinct ids (nextId is monotonic)
    this.col = createParty(this.col, Array.from({ length: DEFAULT_SLOTS }, blankSlot))
    this.commit()
    return activeParty(this.col)!
  }

  select(id: string): void { this.col = selectParty(this.col, id); this.commit() }
  rename(name: string, id?: string): void { this.col = renameParty(this.col, name, id ?? this.col.activeId ?? ''); this.commit() }
  remove(id: string): void { this.col = deleteParty(this.col, id); this.commit() }

  addSlot(): TeamRowState | null {
    const p = this.active
    if (!p || p.slots.length >= MAX_SLOTS) return null
    const row = blankSlot()
    this.col = addSlot(this.col, p.id, row)
    this.commit()
    return row
  }

  removeSlot(rowId: string): void { if (this.col.activeId) { this.col = removeSlot(this.col, this.col.activeId, rowId); this.commit() } }

  /** patch one slot in the active party (the row-editor's write path) */
  patchSlot(rowId: string, patch: Partial<TeamRowState>): void {
    const id = this.col.activeId
    if (!id) return
    this.col = updatePartySlots(this.col, id, slots => slots.map(s => (s.id === rowId ? { ...s, ...patch } : s)))
    this.commit()
  }

  /** drag & drop: move the character to an empty slot, or swap two occupied slots.
   *  Slot ids stay put so the row editors/DOM identities do not churn. */
  moveSlot(fromId: string, toId: string): void {
    if (fromId === toId) return
    const id = this.col.activeId
    const party = this.active
    if (!id || !party) return
    const from = party.slots.find(s => s.id === fromId)
    const to = party.slots.find(s => s.id === toId)
    if (!from || !to || !from.kitId) return
    this.col = updatePartySlots(this.col, id, slots => slots.map(s => {
      if (s.id === fromId) return { ...to, id: s.id }
      if (s.id === toId) return { ...from, id: s.id }
      return s
    }))
    this.commit()
  }

  /** merge a whole row (already-mutated) back into the active party by id */
  putSlot(row: TeamRowState): void { this.patchSlot(row.id, row) }

  // -------------------------------------------------------------- relic inventory links

  /** equip one inventory relic into a row/slot; removes the same relic id from every other slot */
  equipRelic(rowId: string, relic: RelicItem): void {
    const piece = relicToPiece(relic)
    let changed = false
    const parties = this.col.parties.map(p => {
      let pChanged = false
      const slots = p.slots.map(r => {
        const isTarget = r.id === rowId
        const prev = r.pieces ?? []
        const base = isTarget ? legacyPieces(r) : prev
        let next = base.filter(x => !(x.relicId === relic.id && !(isTarget && x.slot === relic.slot)))
        if (isTarget) {
          next = sortPieces([...next.filter(x => x.slot !== relic.slot), piece])
        }
        if (samePieces(prev, next)) return r
        pChanged = true
        changed = true
        const pieces = sortPieces(next)
        return { ...r, pieces, ...syncRowPlan(pieces) }
      })
      return pChanged ? { ...p, slots } : p
    })
    if (changed) { this.col = { ...this.col, parties }; this.commit() }
  }

  /** clear the piece in one row/slot (manual or linked) */
  clearSlotPiece(rowId: string, slot: RelicSlot): void {
    let changed = false
    const parties = this.col.parties.map(p => {
      let pChanged = false
      const slots = p.slots.map(r => {
        if (r.id !== rowId) return r
        const prev = r.pieces ?? []
        const pieces = legacyPieces(r).filter(x => x.slot !== slot)
        if (samePieces(prev, pieces)) return r
        pChanged = true
        changed = true
        return { ...r, pieces, ...syncRowPlan(pieces) }
      })
      return pChanged ? { ...p, slots } : p
    })
    if (changed) { this.col = { ...this.col, parties }; this.commit() }
  }

  /** update every equipped copy of an edited relic across all parties */
  syncRelicItem(relic: RelicItem): void {
    const piece = relicToPiece(relic)
    let changed = false
    const parties = this.col.parties.map(p => {
      let pChanged = false
      const slots = p.slots.map(r => {
        const prev = r.pieces ?? []
        if (!prev.some(x => x.relicId === relic.id)) return r
        const next = sortPieces(prev.map(x => x.relicId === relic.id ? { ...piece, slot: x.slot } : x))
        if (samePieces(prev, next)) return r
        pChanged = true
        changed = true
        return { ...r, pieces: next, ...syncRowPlan(next) }
      })
      return pChanged ? { ...p, slots } : p
    })
    if (changed) { this.col = { ...this.col, parties }; this.commit() }
  }

  /** remove every reference to a deleted relic from party rows */
  dropRelic(relicId: string): void {
    let changed = false
    const parties = this.col.parties.map(p => {
      let pChanged = false
      const slots = p.slots.map(r => {
        const prev = r.pieces ?? []
        if (!prev.some(x => x.relicId === relicId)) return r
        const pieces = prev.filter(x => x.relicId !== relicId)
        pChanged = true
        changed = true
        return { ...r, pieces, ...syncRowPlan(pieces) }
      })
      return pChanged ? { ...p, slots } : p
    })
    if (changed) { this.col = { ...this.col, parties }; this.commit() }
  }

  /** auto-equip relics bound (ownerKitId) to this character into its empty slots */
  autoEquipBound(rowId: string, kitId: string, items: readonly RelicItem[]): number {
    if (!kitId) return 0
    const candidates = items.filter(r => r.ownerKitId === kitId)
    if (!candidates.length) return 0
    const bySlot = new Map<RelicSlot, RelicItem>()
    for (const r of candidates) {
      if (!bySlot.has(r.slot)) bySlot.set(r.slot, r)
    }
    const chosen = new Map<RelicSlot, RelicItem>()
    let changed = false
    const parties = this.col.parties.map(p => {
      let pChanged = false
      const slots = p.slots.map(r => {
        if (r.id !== rowId) return r
        const prev = r.pieces ?? []
        const base = legacyPieces(r)
        const map = new Map<RelicSlot, PieceState>()
        for (const pc of base) map.set(pc.slot, pc)
        for (const slot of RELIC_SLOTS) {
          if (map.get(slot)?.setId) continue
          const item = bySlot.get(slot)
          if (!item) continue
          chosen.set(slot, item)
          map.set(slot, relicToPiece(item))
        }
        const next = sortPieces([...map.values()])
        if (samePieces(prev, next)) return r
        pChanged = true
        changed = true
        return { ...r, pieces: next, ...syncRowPlan(next) }
      })
      return pChanged ? { ...p, slots } : p
    })
    if (!changed) return 0
    // uniqueness: remove chosen relic ids from any other row/slot
    const chosenIds = new Set([...chosen.values()].map(r => r.id))
    const cleaned = parties.map(p => {
      let pChanged = false
      const slots = p.slots.map(r => {
        if (r.id === rowId) return r
        const prev = r.pieces ?? []
        const pieces = prev.filter(x => !(x.relicId && chosenIds.has(x.relicId)))
        if (samePieces(prev, pieces)) return r
        pChanged = true
        return { ...r, pieces, ...syncRowPlan(pieces) }
      })
      return pChanged ? { ...p, slots } : p
    })
    this.col = { ...this.col, parties: cleaned }
    this.commit()
    return chosen.size
  }

  /** first row across parties currently holding a relic (active party preferred) */
  ownerOfRelic(relicId: string): RelicOwner | undefined {
    const ordered = this.col.activeId
      ? [...this.col.parties].sort((a, b) => Number(b.id === this.col.activeId) - Number(a.id === this.col.activeId))
      : this.col.parties
    for (const p of ordered) {
      for (const r of p.slots) {
        const piece = (r.pieces ?? []).find(x => x.relicId === relicId)
        if (piece) return { partyId: p.id, rowId: r.id, kitId: r.kitId, slot: piece.slot }
      }
    }
    return undefined
  }

  /** map relic id -> current owner row */
  equippedByRelic(): Map<string, RelicOwner> {
    const out = new Map<string, RelicOwner>()
    const ordered = this.col.activeId
      ? [...this.col.parties].sort((a, b) => Number(b.id === this.col.activeId) - Number(a.id === this.col.activeId))
      : this.col.parties
    for (const p of ordered) {
      for (const r of p.slots) {
        for (const piece of r.pieces ?? []) {
          if (piece.relicId && !out.has(piece.relicId)) {
            out.set(piece.relicId, { partyId: p.id, rowId: r.id, kitId: r.kitId, slot: piece.slot })
          }
        }
      }
    }
    return out
  }

  /** find a party row holding this character (active party preferred) */
  findRowForKit(kitId: string): TeamRowState | undefined {
    if (!kitId) return undefined
    const active = this.active?.slots.find(s => s.kitId === kitId)
    if (active) return active
    for (const p of this.col.parties) {
      const hit = p.slots.find(s => s.kitId === kitId)
      if (hit) return hit
    }
    return undefined
  }

  byId(id: string): Party | undefined { return partyById(this.col, id) }

  /** subscribe to changes in the active party or its slots */
  private listeners: Array<(party: Party | undefined) => void> = []
  subscribe(fn: (party: Party | undefined) => void): () => void {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter(l => l !== fn) }
  }
  private notify(): void {
    for (const fn of this.listeners) fn(this.active)
  }

  private commit(): void {
    saveCollection(this.col)
    syncActiveToStore(this.col)
    this.notify()
  }
}

/** test/init helper: read the persisted collection without constructing a controller */
export { validate as validateCollection }

let sharedStore: PartyStore | null = null

/** the live party store (one per app session); created lazily so tests can inject their own */
export function partyStore(): PartyStore {
  if (!sharedStore) sharedStore = new PartyStore()
  return sharedStore
}
