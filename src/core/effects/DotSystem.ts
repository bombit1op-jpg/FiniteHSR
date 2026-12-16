import type { DoT, DotApplySpec } from './Buff'
import { dotDisplayName } from './Buff'
import type { Unit } from '../entities/Unit'
import type { Simulator } from '../simulator'
import { enemyControlImmune } from '../enemy/defense'
import { buffSum } from '../combat/StatResolver'

/** CC debuffs that a 100% Control RES unit must never receive, whichever path applies them. */
const CC_DOT_KINDS = new Set(['Freeze', 'Imprisonment', 'Entanglement'])

/** A refreshed DoT keeps the existing status object, so every source-owned field must move with it:
 *  sourceUnit/sourceId for tick attribution, sourceBe/noDmgBoost for break-DoT math, defIgnore for
 *  per-DoT pierce. Omitted source fields are cleared because the newest infliction replaces the old
 *  source; provenance is replaced only when the new ability supplies one. */
export function adoptDotSource(
  dot: DoT,
  source: Unit,
  fields: Pick<DoT, 'sourceBe' | 'noDmgBoost' | 'defIgnore' | 'provenance'> = {},
): void {
  dot.sourceUnit = source
  dot.sourceId = source.id
  dot.sourceBe = fields.sourceBe
  dot.noDmgBoost = fields.noDmgBoost
  dot.defIgnore = fields.defIgnore
  if (fields.provenance !== undefined) dot.provenance = fields.provenance
}

/** DoT ownership: the single application path, so DOT_APPLIED always has a choke point. */
export class DotSystem {
  constructor(private s: Simulator) {}

  /** Resolve the unit a DoT belongs to: the applier (sourceUnit), then sourceId in the roster,
   *  then the supplied fallback. Tick/trigger damage attribution must use this, not the actor. */
  sourceOf(dot: DoT, fallback?: Unit): Unit {
    if (dot.sourceUnit) return dot.sourceUnit
    const id = dot.sourceId
    if (id) {
      const hit = this.s.roster.find(u => u.id === id)
      if (hit) return hit
    }
    return fallback ?? this.s.currentActor ?? this.s.roster[0]!
  }

  /** the one DoT application path. 19 kit/gear call sites used to `unit.dots.push(...)` directly,
   *  which left DOT_APPLIED with no choke point and every control debuff invisible until it ticked;
   *  they all go through here now. CONTROL_APPLIED rides along for the three control debuffs
   *  (Freeze / Imprisonment / Entanglement), which DO gate actions rather than deal damage. */
  apply(target: Unit, dot: DoT): DoT {
    // §58 control-immune: no DoT lands (no DOT_APPLIED/CONTROL_APPLIED), one NOTE. Same gate that
    // keeps debuff-buffs off an immune enemy — profiles are per-enemy data, so everything else
    // keeps its pre-§58 behavior.
    if (enemyControlImmune(target)
      || (CC_DOT_KINDS.has(dot.kind) && buffSum(target.buffs, 'controlRes') >= 0.999)) {
      this.s.log(`${target.name} is immune to ${dot.kind} (control-immune)`)
      return dot
    }
    const src = dot.sourceUnit ?? (dot.sourceId ? this.s.roster.find(u => u.id === dot.sourceId) : undefined)
    if (dot.sourceId === undefined && src?.id !== undefined) dot.sourceId = src.id
    target.dots.push(dot as NonNullable<Unit['dots']>[number])
    const name = dotDisplayName(dot.kind)
    const payload = {
      id: dot.kind, kind: dot.kind, name, element: dot.elem, turns: dot.turns,
      stacks: dot.stacks ?? 1, baseDmg: Math.round(dot.baseDmg), sourceId: dot.sourceId,
    }
    this.s.logger.emit({ type: 'DOT_APPLIED', source: src?.name, target: target.name, sourceId: dot.sourceId ?? src?.id, targetId: target.id, element: dot.elem, payload, provenance: dot.provenance })
    if (dot.kind === 'Freeze' || dot.kind === 'Imprisonment' || dot.kind === 'Entanglement') {
      this.s.logger.emit({ type: 'CONTROL_APPLIED', source: src?.name, target: target.name, sourceId: dot.sourceId ?? src?.id, targetId: target.id, payload: { id: dot.kind, kind: dot.kind, name, turns: dot.turns, stacks: dot.stacks ?? 1, sourceId: dot.sourceId }, provenance: dot.provenance })
      if (src) this.s.notifyEnemyCrowdControl(src, target)
    }
    return dot
  }

  /** Apply a DoT, merging/refreshing an existing one of the same kind instead of duplicating it.
   *  Shared by every kit that previously hand-edited `dots.find(kind)` fields. */
  applyOrRefresh(target: Unit, spec: DotApplySpec): DoT {
    const existing = target.dots.find(d => d.kind === spec.kind) as DoT | undefined
    if (!existing) {
      return this.apply(target, {
        kind: spec.kind, elem: spec.elem, turns: spec.turns, baseDmg: spec.baseDmg,
        stacks: spec.stacks, stackCount: spec.stackCount, maxStacks: spec.maxStacks,
        sourceUnit: spec.sourceUnit, sourceId: spec.sourceId,
        sourceBe: spec.sourceBe, noDmgBoost: spec.noDmgBoost,
        defIgnore: spec.defIgnore, tag: spec.tag, provenance: spec.provenance,
      })
    }
    const baseMode = spec.baseMode ?? 'max'
    if (baseMode === 'max') existing.baseDmg = Math.max(existing.baseDmg ?? 0, spec.baseDmg)
    else if (baseMode === 'replace') existing.baseDmg = spec.baseDmg
    const turnsMode = spec.turnsMode ?? 'max'
    if (turnsMode === 'max') existing.turns = Math.max(existing.turns, spec.turns)
    else if (turnsMode === 'replace') existing.turns = spec.turns
    if (spec.stackCount !== undefined) existing.stackCount = spec.stackCount
    if (spec.maxStacks !== undefined) existing.maxStacks = spec.maxStacks
    if (spec.tag !== undefined) existing.tag = spec.tag
    if (spec.stackAdd !== undefined) {
      existing.stacks = Math.min(spec.stackCap ?? Number.POSITIVE_INFINITY, (existing.stacks ?? 1) + spec.stackAdd)
    }
    if (spec.stackCap !== undefined) existing.maxStacks = spec.stackCap
    if (spec.sourceUnit && !spec.preserveSource) {
      adoptDotSource(existing, spec.sourceUnit, {
        sourceBe: spec.sourceBe, noDmgBoost: spec.noDmgBoost, defIgnore: spec.defIgnore,
        provenance: spec.provenance,
      })
      existing.tag = spec.tag
    } else if (spec.provenance !== undefined) {
      existing.provenance = spec.provenance
    }
    return existing
  }
}
