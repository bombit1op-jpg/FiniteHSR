import type { BuffProvenance } from '../effects/Buff'
import type { Elem, Unit } from '../entities/Unit'
import type { IncomingDamageHost } from '../battle/Capabilities'
import type { LossKind } from '../kit'
import { applyHpDamage, type HpDamageKind } from './HpChange'
import { absorbWithShields } from './ShieldResolver'

/** the four ways damage reaches a unit from outside the attack pipeline */
export type IncomingKind = 'attack' | 'dot' | 'additional' | 'true'

export interface IncomingInstance {
  kind: IncomingKind
  source: Unit
  elem: Elem
  /** pre-stage damage: the caller's resolved base (ability scaling or the DoT base table) */
  base: number
  label?: string
  /** amount reported to shields (SHIELD_ABSORBED.incoming); defaults to the post-interceptor value */
  reportedIncoming?: number
  /** false for DoT ticks — they keep `DOT_TICK` as their only damage event */
  emitDamage?: boolean
  provenance?: BuffProvenance
}

export interface AppliedDamage {
  /** base after the caller's scaling, before interceptors and shields */
  resolved: number
  /** what actually left HP */
  applied: number
  intercepted: number
  hpBefore: number
  hpAfter: number
}

/**
 * Interceptor labels are per-path today, not per-kind: the DoT tick passes `add`, Entanglement
 * passes `dot`. Preserved verbatim here; unifying the labels is a separate decision because
 * interceptors and shields can branch on them.
 */
const INTERCEPT_LABEL: Record<IncomingKind, LossKind> = {
  attack: 'attack', dot: 'add', additional: 'dot', true: 'attack',
}

const ATTACK_TYPE: Record<IncomingKind, string> = {
  attack: 'basic', dot: 'dot', additional: 'add', true: 'add',
}

/**
 * Resolve one incoming damage instance: interceptor → shield → interceptor for allies, then apply
 * the HP change and (unless suppressed) emit the damage trace.
 *
 * Overkill stays sub-zero: the HP floor is `-Infinity` here, matching the previous raw
 * `hp -= dmg` writes that combat mechanics depend on.
 */
export function resolveIncoming(sim: IncomingDamageHost, target: Unit, instance: IncomingInstance): AppliedDamage {
  const resolved = instance.base
  const label = INTERCEPT_LABEL[instance.kind]
  const policy: HpDamageKind = instance.kind === 'true' ? 'true'
    : instance.kind === 'dot' ? 'dot'
      : instance.kind === 'additional' ? 'additional' : 'normal'
  let applied = resolved
  if (target.side === 'ally' && policy !== 'true') {
    applied = Math.max(0, applied - sim.interceptPreShieldLoss(target, applied, label, instance.source))
    applied = absorbWithShields(sim, target, applied, instance.reportedIncoming)
    applied = Math.max(0, applied - sim.interceptLoss(target, applied, label, instance.source))
  }
  const hpBefore = target.hp
  const hpRes = applyHpDamage(target, applied, policy, { attack: instance.kind === 'attack' })
  if (hpRes.overloadGain > 0) {
    sim.logger.emit({ type: 'STAT_CHANGED', source: target.name, target: target.name, sourceId: target.id, targetId: target.id, payload: { stat: 'hpOverload', before: target.overload! - hpRes.overloadGain, after: target.overload, gained: hpRes.overloadGain } })
    sim.log(`${target.name}: ${hpRes.overloadGain} converted to HP Overload (${target.overload})`)
  }
  if (hpRes.hpCountLost > 0) {
    sim.logger.emit({ type: 'STAT_CHANGED', source: instance.source.name, target: target.name, sourceId: instance.source.id, targetId: target.id, payload: { stat: 'hpCount', before: target.hpCount! + hpRes.hpCountLost, after: target.hpCount, lost: hpRes.hpCountLost } })
  }
  sim.mechanics.syncSharedHp(target, -hpRes.hpLoss, instance.source)
  sim.facts.record({
    sourceId: instance.source.id, targetId: target.id, amount: applied,
    attackType: ATTACK_TYPE[instance.kind], element: instance.elem, label: instance.label,
  })
  if (instance.emitDamage !== false) {
    sim.logger.emit({
      type: 'DAMAGE_DEALT', trace: 'DMG',
      source: instance.source.name, target: target.name,
      sourceId: instance.source.id, targetId: target.id,
      attackType: ATTACK_TYPE[instance.kind], element: instance.elem,
      payload: {
        kind: instance.kind, label: instance.label, amount: applied, crit: false,
        hpAfter: target.hp, maxHp: target.maxHp,
      },
      provenance: instance.provenance,
    })
  }
  return { resolved, applied, intercepted: resolved - applied, hpBefore, hpAfter: target.hp }
}
