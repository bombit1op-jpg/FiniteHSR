import type { GearConfig, RelicPiece } from './entities/Unit'

/** Canonical six-slot order. Equipment is always represented as individual per-slot pieces. */
export const EQUIPMENT_SLOTS = ['head', 'hands', 'body', 'feet', 'sphere', 'rope'] as const
export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number]

const CAVERN_SLOTS: EquipmentSlot[] = ['head', 'hands', 'body', 'feet']

/**
 * Canonical GearConfig normalization. Explicit per-slot pieces win. Legacy shorthand
 * (`relicSets`/`planarId`) is compatibility-only input and is migrated into set-only pieces
 * (blank main => set bonus without fabricated piece stats), matching the old shorthand behavior.
 */
export function canonicalGearPieces(cfg: GearConfig | undefined): RelicPiece[] {
  if (!cfg) return []
  const explicit = (cfg.pieces ?? []).filter(p => !!p.setId)
    .map(p => ({ ...p, subs: p.subs ?? [] }))
  if (explicit.length) {
    const hasPlanar = explicit.some(p => p.slot === 'sphere' || p.slot === 'rope')
    if (!hasPlanar && cfg.planarId) {
      explicit.push(
        { slot: 'sphere', setId: cfg.planarId, main: '', subs: [] },
        { slot: 'rope', setId: cfg.planarId, main: '', subs: [] },
      )
    }
    return sortPieces(explicit)
  }
  const out: RelicPiece[] = []
  const legacySets = cfg.relicSets ?? []
  const expanded = legacySets.flatMap(id => [id, id]).slice(0, CAVERN_SLOTS.length)
  expanded.forEach((setId, i) => {
    if (setId) out.push({ slot: CAVERN_SLOTS[i]!, setId, main: '', subs: [] })
  })
  if (cfg.planarId) {
    out.push(
      { slot: 'sphere', setId: cfg.planarId, main: '', subs: [] },
      { slot: 'rope', setId: cfg.planarId, main: '', subs: [] },
    )
  }
  return sortPieces(out)
}

export function sortPieces<T extends { slot: EquipmentSlot }>(pieces: T[]): T[] {
  return [...pieces].sort((a, b) => EQUIPMENT_SLOTS.indexOf(a.slot) - EQUIPMENT_SLOTS.indexOf(b.slot))
}
