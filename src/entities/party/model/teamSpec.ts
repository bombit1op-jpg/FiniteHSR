import type { GearConfig, RelicPiece } from '@/core/entities/Unit'
import type { TeamSpec } from '@/core/battle/contracts'
import type { PieceState, TeamRowState } from '@/core/partyTypes'
import { kitById } from '@/core/kits'
import { SLOT_MAINS } from '@/core/gear'
import { getRecommendedMainStat } from '@/core/relicScore'
import { EQUIPMENT_SLOTS, sortPieces } from '@/core/equipment'

/** Compatibility/migration: expand a row's canonical pieces and fill any missing slots from the
 *  legacy set shorthand (`relic1`/`relic2`/`planar`). Saved piece rows always win. */
export function materializeRowPieces(row: TeamRowState): PieceState[] {
  const out: PieceState[] = []
  const saved = (row.pieces ?? []).filter(p => !!p.setId)
  const seen = new Set<string>()
  for (const p of saved) {
    if (seen.has(p.slot)) continue
    seen.add(p.slot)
    out.push({ ...p, subs: p.subs ?? [] })
  }
  if (!row.kitId) return sortPieces(out)
  for (const slot of EQUIPMENT_SLOTS) {
    if (seen.has(slot)) continue
    const planar = slot === 'sphere' || slot === 'rope'
    const setId = planar ? (row.planar ?? '') : (slot === 'head' || slot === 'hands' ? (row.relic1 ?? '') : (row.relic2 ?? ''))
    if (!setId) continue
    const main = getRecommendedMainStat(row.kitId, slot) ?? SLOT_MAINS[slot]?.[0] ?? ''
    out.push({ setId, slot, main, subs: [] })
  }
  return sortPieces(out)
}

/** Aggregate a party row into canonical per-slot gear (the engine's GearConfig.pieces format). */
export function gearOfRow(row: TeamRowState): GearConfig | undefined {
  const pieces: RelicPiece[] = []
  for (const p of materializeRowPieces(row)) {
    if (!p.setId) continue
    pieces.push({
      setId: p.setId,
      slot: p.slot,
      main: p.main,
      subs: p.subs.filter(s => s.stat && s.rolls > 0).map(s => ({ stat: s.stat, tier: s.tier, rolls: s.rolls, spread: s.spread })),
    })
  }
  if (!row.coneId && !pieces.length) return undefined
  return {
    coneId: row.coneId || undefined,
    si: row.si,
    coneLevel: row.coneLevel,
    pieces: pieces.length ? pieces : undefined,
  }
}

/** one party row → battle TeamSpec */
export function toTeamSpec(row: TeamRowState): TeamSpec {
  return {
    kitId: row.kitId,
    gear: gearOfRow(row),
    eidolon: Math.min(row.eidolon ?? 0, 6),
    ex: row.ex === true || (kitById(row.kitId)?.exFromEidolon7 === true && (row.eidolon ?? 0) >= 7),
    levels: row.levels,
    level: row.level,
    traces: row.traces,
    energyStartFrac: row.energyStartFrac,
    skillPriority: row.skillPriority,
    skillPattern: row.skillPattern,
    skillRotation: row.skillRotation,
    strategy: row.strategy,
  }
}
