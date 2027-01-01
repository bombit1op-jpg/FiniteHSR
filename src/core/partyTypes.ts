import type { AbilityLevels, RelicPiece } from './entities/Unit'
import type { SkillPattern } from './battle/contracts'

export interface SubState { stat: string; tier: 0 | 1 | 2; rolls: number; spread?: number[] }
export interface PieceState { slot: RelicPiece['slot']; setId: string; main: string; subs: SubState[]; relicId?: string }

export interface TeamRowState {
  id: string
  kitId: string
  stats: Partial<Record<'hp' | 'atk' | 'def' | 'spd' | 'critRate' | 'critDmg' | 'be' | 'ehr', number>>
  coneId: string
  si: number
  /** @deprecated compatibility/migration view of `pieces`; never authoritative */
  relic1: string
  /** @deprecated compatibility/migration view of `pieces`; never authoritative */
  relic2: string
  /** @deprecated compatibility/migration view of `pieces`; never authoritative */
  planar: string
  eidolon: number
  ex?: boolean
  levels: AbilityLevels
  /** minor traces: `true` = all, `false` = none, array = per-trace flags (raw order) */
  traces: boolean | boolean[]
  /** character level 1..80 (engine default 80) */
  level?: number
  /** Light Cone level 1..80 (engine default 80) */
  coneLevel?: number
  /** start energy as a fraction of max (engine default 0.5 when absent) */
  energyStartFrac?: number
  /** pre-fight Technique uses for this character (?84.6.1): 0/absent = not activated */
  techniqueUses?: number
  skillPriority: number
  skillPattern: SkillPattern
  skillRotation: string
  strategy: Record<string, boolean>
  pieces: PieceState[]
}
