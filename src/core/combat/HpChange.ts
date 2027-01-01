import type { Unit } from '../entities/Unit'

/** §8 HP semantics — the typed choke-point for HP mutation OUTSIDE the damage/heal pipelines.
 *
 *  The pipelines (`DamagePipeline`/`BreakResolver`/`TurnManager` ticks/`HealingPipeline`) own
 *  resolved incoming damage and keep their own application sites + events. Everything else a kit or
 *  piece of gear does to HP — self-cost, team drain, redirect, absolute set, restore — must classify
 *  its intent here instead of writing `unit.hp -= x`/`unit.hp = y` directly, so the kind is explicit
 *  and the clamp policy lives in one place.
 *
 *  Kinds (§8 "Не смешивать") — non-damage HP mutations only; incoming damage belongs to
 *  `applyHpDamage` / `HP_DAMAGE_POLICY`:
 *    cost        own HP paid for an ability / summon cost (default floor 1)
 *    drain       HP removed from others into a pool or resource (default floor 1)
 *    redirect    HP moved from one ally onto another entity (default floor 0)
 *    heal/revive restore (default ceil maxHp)
 *    set         absolute assignment / clamp (no default clamp)
 *    spawn/init  entity creation / battle-setup bookkeeping — allowed to write `unit.hp` directly
 */
export type HpChangeKind =
  | 'cost' | 'drain' | 'redirect'
  | 'heal' | 'revive' | 'set'
  | 'spawn' | 'init'

export interface HpChangeOpts {
  /** lower bound the change may reach (default: 1 for 'cost'/'drain', else 0) */
  floor?: number
  /** upper bound the change may reach (default: maxHp for 'heal'/'revive', else Infinity) */
  ceil?: number
}

/** Apply a signed HP delta (negative = loss, positive = restore) with explicit bounds; returns the
 *  actual signed delta applied.
 *
 *  Pure mutation: it does NOT fire `onAllyHpLoss` hooks nor resolve death. Callers keep their
 *  existing hook/kill ordering, so converting a raw write to `hpChange` cannot reorder events. */
export function applyHpChange(target: Unit, delta: number, kind: HpChangeKind, opts: HpChangeOpts = {}): number {
  const before = target.hp
  const floor = opts.floor ?? (kind === 'cost' || kind === 'drain' ? 1 : kind === 'spawn' || kind === 'init' ? -Infinity : 0)
  const ceil = opts.ceil ?? (kind === 'heal' || kind === 'revive' ? target.maxHp : Infinity)
  const next = Math.min(ceil, Math.max(floor, before + delta))
  target.hp = next
  return next - before
}

export interface HpDamageResult {
  /** HP actually lost */
  hpLoss: number
  /** damage converted into the HP Overload pool */
  overloadGain: number
  /** HP Count units: counts removed by this instance */
  hpCountLost: number
  /** this instance knocked the unit out of the fight */
  lethal: boolean
}

/**
 * Damage-to-HP policy table. Every incoming damage path names its policy instead of writing
 * `unit.hp -= x`:
 *  - normal/secondary: HP Count consumes one count on attack (no HP change); Overloadable floors
 *    at 1 HP and banks excess; normal targets allow overkill (sub-zero HP).
 *  - dot/additional/break: no HP Count consumption; still honor Overload floor; overkill allowed.
 *  - true: bypasses shields/interceptors/HP Count/Overload (direct HP subtraction, overkill allowed);
 *    shared HP and death still follow the normal caller path.
 *  - atrophy: bypasses shields/interceptors/HP Count/Overload and clamps at 0 HP.
 * Shared-HP propagation, death/kill and HP-loss hook broadcast stay with the pipeline caller, so
 * event ordering remains explicit per path.
 */
export type HpDamageKind = 'normal' | 'secondary' | 'dot' | 'additional' | 'break' | 'true' | 'atrophy'
export interface HpDamagePolicy {
  useHpCount: boolean
  useOverload: boolean
  floor: number
}
export interface HpDamageOpts {
  /** true for an attack instance (only normal/secondary consume one HP Count). */
  attack?: boolean
  /** explicit lower bound override; e.g. `0` for mechanics that intentionally clamp damage. */
  floor?: number
  /** Simulator wrapper option: broadcast onAllyHpLoss for ally-char targets (default true). */
  notifyAllyLoss?: boolean
}

export const HP_DAMAGE_POLICY: Record<HpDamageKind, HpDamagePolicy> = {
  normal: { useHpCount: true, useOverload: true, floor: -Infinity },
  secondary: { useHpCount: true, useOverload: true, floor: -Infinity },
  dot: { useHpCount: false, useOverload: true, floor: -Infinity },
  additional: { useHpCount: false, useOverload: true, floor: -Infinity },
  break: { useHpCount: false, useOverload: true, floor: -Infinity },
  true: { useHpCount: false, useOverload: false, floor: -Infinity },
  atrophy: { useHpCount: false, useOverload: false, floor: 0 },
}

/** Apply one resolved incoming damage instance under an explicit HP policy. */
export function applyHpDamage(
  target: Unit,
  amount: number,
  kind: HpDamageKind,
  opts: HpDamageOpts = {},
): HpDamageResult {
  const none: HpDamageResult = { hpLoss: 0, overloadGain: 0, hpCountLost: 0, lethal: false }
  if (amount <= 0 || target.dead) return none
  const policy = HP_DAMAGE_POLICY[kind]
  if (policy.useHpCount && opts.attack === true && target.hpCount !== undefined) {
    const before = target.hpCount
    target.hpCount = Math.max(0, before - 1)
    return { hpLoss: 0, overloadGain: 0, hpCountLost: before - target.hpCount, lethal: target.hpCount === 0 }
  }
  if (policy.useOverload && target.overload !== undefined) {
    const takeable = Math.max(0, target.hp - 1)
    const hpLoss = Math.min(amount, takeable)
    const overflow = amount - hpLoss
    target.hp -= hpLoss
    if (overflow > 0) target.overload += overflow
    return { hpLoss, overloadGain: overflow, hpCountLost: 0, lethal: false }
  }
  const before = target.hp
  target.hp = Math.max(opts.floor ?? policy.floor, before - amount)
  return { hpLoss: before - target.hp, overloadGain: 0, hpCountLost: 0, lethal: target.hp <= 0 }
}

/** Compatibility wrapper used by normal/DoT incoming paths. */
export function applyIncomingDamage(target: Unit, amount: number, attack = false): HpDamageResult {
  return applyHpDamage(target, amount, 'normal', { attack })
}
