import { store, type TeamRowState } from './store'
import { activeParty, MAX_SLOTS, type PartyCollection } from '@/core/party'

/**
 * Compatibility bridge to the legacy battle-store `team` slice. PartyCollection remains the
 * source of truth; this is the ONLY module allowed to mirror it into `store.team` for old readers.
 */
export function pushSlotsToStore(slots: TeamRowState[]): void {
  const cur = store.getState().team
  for (const r of cur) store.dispatch({ type: 'team/remove', id: r.id })
  for (const s of slots) store.dispatch({ type: 'team/add', row: s })
}

export function syncActiveToStore(c: PartyCollection): void {
  pushSlotsToStore(activeParty(c)?.slots ?? [])
}

/** Legacy migration only: adopt rows from the old battle-store team slice when the active party
 *  is still completely blank. New sessions use PartyCollection directly. */
export function adoptLegacyTeam(c: PartyCollection): PartyCollection {
  const p = activeParty(c)
  if (!p || p.slots.some(s => s.kitId)) return c
  const live = store.getState().team.filter(r => r.kitId)
  if (!live.length) return c
  const padded = live.slice(0, MAX_SLOTS)
  return { ...c, parties: c.parties.map(x => x.id === p.id ? { ...x, slots: padded } : x) }
}
