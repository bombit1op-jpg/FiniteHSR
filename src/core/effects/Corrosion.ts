import type { Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { Buff } from './Buff'
import type { EffectHost } from '../battle/Capabilities'

export const CORROSION_ID = 'corrosion'
export const CORROSION_RENEWAL_ID = 'corrosion_renewal'
export const CORROSION_RESTORE_RATIO = 0.2
export const CORROSION_RENEWAL_BOOST = 0.3

interface CorrosionRuntime {
  restoreAttack?: number
  restoredTargets?: string[]
  restoreAmount?: number
  renewalAttack?: number
}

function runtime(s: Pick<SimApi, 'rt'>, u: Unit): CorrosionRuntime {
  const rt = s.rt(u)
  if (!rt.corrosion) rt.corrosion = {}
  return rt.corrosion as CorrosionRuntime
}

export function corrosionOf(u: Unit): Buff | undefined {
  return u.buffs.find(b => b.id === CORROSION_ID)
}

export function corrosionAmount(u: Unit): number {
  return Math.max(0, corrosionOf(u)?.payload ?? 0)
}

export class CorrosionSystem {
  healGuard = 0

  constructor(private s: EffectHost) {}

  of(u: Unit): Buff | undefined {
    return u.buffs.find(b => b.id === CORROSION_ID)
  }

  amount(u: Unit): number {
    return Math.max(0, this.of(u)?.payload ?? 0)
  }

  apply(source: Unit, target: Unit, amount: number, abilityId?: string, abilityName?: string): void {
    if (target.dead || amount <= 0) return
    const total = this.amount(target) + amount
    const existing = this.of(target)
    const provenance = { sourceKind: 'enemyAbility' as const, abilityId, abilityName, triggeredByUnitId: source.id }
    if (existing) {
      existing.payload = total
      existing.turns = Infinity
      existing.sourceId = source.id
      existing.appliedById = source.id
      existing.provenance = provenance
    } else {
      this.s.addBuff(target, {
        id: CORROSION_ID,
        name: 'Corrosion',
        mods: [],
        turns: Infinity,
        debuff: true,
        sourceId: source.id,
        appliedById: source.id,
        payload: total,
        provenance,
      })
      const fresh = this.of(target)
      if (fresh) fresh.payload = total
    }
    this.resource(target, 'apply', amount, total, source)
  }

  restore(target: Unit, amount: number, src?: Unit): number {
    if (target.dead || amount <= 0 || !this.of(target)) return 0
    const before = target.hp
    this.healGuard++
    try { this.s.heal(target, amount, src) }
    finally { this.healGuard-- }
    const restored = target.hp - before
    if (restored <= 0) return 0
    const b = this.of(target)
    if (!b) return restored
    const left = Math.max(0, this.amount(target) - restored)
    b.payload = left
    if (left <= 0) this.expire(target, b, 'restored')
    this.resource(target, 'restore', restored, left, src)
    return restored
  }

  onHeal(target: Unit, healer?: Unit): void {
    if (this.healGuard > 0 || target.dead) return
    const b = this.of(target)
    if (!b) return
    const pool = this.amount(target)
    const source = b.sourceId ? this.s.find(b.sourceId) : undefined
    this.s.logger.emit({
      type: 'DISPELLED',
      source: source?.name,
      target: target.name,
      sourceId: b.sourceId,
      targetId: target.id,
      payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, dispelledBy: healer?.id, dispelledByName: healer?.name, reason: 'heal', targetId: target.id },
      provenance: b.provenance,
    })
    this.expire(target, b, 'heal')
    this.resource(target, 'dispel', pool, 0, healer, { dispelledBy: healer?.id })
    this.grantRenewal(target, source ?? healer)
  }

  onDispel(target: Unit, b: Buff, pool = 0): void {
    if (b.id !== CORROSION_ID) return
    this.resource(target, 'dispel', pool, 0, undefined, { dispelledBy: this.s.currentActor?.id })
    this.grantRenewal(target, b.sourceId ? this.s.find(b.sourceId) : undefined)
  }

  prepareAttack(attacker: Unit): void {
    const rt = runtime(this.s, attacker)
    const seq = this.s.attackNo()
    if (!attacker.buffs.some(b => b.id === CORROSION_RENEWAL_ID)) return
    const prev = typeof rt.renewalAttack === 'number' ? rt.renewalAttack : undefined
    if (prev !== undefined && prev !== seq) this.clearRenewal(attacker, 'consumed')
    if (rt.renewalAttack === seq) return
    rt.renewalAttack = seq
    this.resource(attacker, 'renewal_attack', CORROSION_RENEWAL_BOOST, CORROSION_RENEWAL_BOOST)
  }

  endAction(attacker: Unit): void {
    const rt = runtime(this.s, attacker)
    if (rt.renewalAttack === undefined) return
    this.clearRenewal(attacker, 'consumed')
  }

  restoreOnAttack(attacker: Unit, target: Unit): void {
    if (attacker.side !== 'ally' || target.side !== 'enemy' || !this.of(attacker)) return
    const rt = runtime(this.s, attacker)
    const seq = this.s.attackNo()
    if (rt.restoreAttack !== seq) {
      rt.restoreAttack = seq
      rt.restoredTargets = []
      rt.restoreAmount = Math.floor(this.amount(attacker) * CORROSION_RESTORE_RATIO)
    }
    const restored = rt.restoredTargets as string[]
    if (restored.includes(target.id)) return
    restored.push(target.id)
    const amount = typeof rt.restoreAmount === 'number' ? rt.restoreAmount : 0
    if (amount > 0) this.restore(attacker, amount, attacker)
  }

  private expire(u: Unit, b: Buff, reason: string): void {
    u.buffs = u.buffs.filter(x => x !== b)
    this.s.logger.emit({
      type: 'DEBUFF_EXPIRED',
      source: b.sourceId ? this.s.find(b.sourceId)?.name : undefined,
      target: u.name,
      sourceId: b.sourceId,
      targetId: u.id,
      payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, reason, targetId: u.id },
      provenance: b.provenance,
    })
  }

  private grantRenewal(u: Unit, source?: Unit): void {
    const sourceId = source?.id
    this.s.addBuff(u, {
      id: CORROSION_RENEWAL_ID,
      name: 'Renewal',
      mods: [{ stat: 'dmgAll', value: CORROSION_RENEWAL_BOOST }],
      turns: Infinity,
      sourceId,
      appliedById: sourceId,
      provenance: { sourceKind: 'passive', abilityName: 'Renewal', triggeredByUnitId: sourceId },
    })
    runtime(this.s, u).renewalAttack = undefined
    this.resource(u, 'renewal', CORROSION_RENEWAL_BOOST, CORROSION_RENEWAL_BOOST, source)
  }

  private clearRenewal(u: Unit, reason: string): void {
    const b = u.buffs.find(x => x.id === CORROSION_RENEWAL_ID)
    if (!b) return
    u.buffs = u.buffs.filter(x => x !== b)
    runtime(this.s, u).renewalAttack = undefined
    this.s.logger.emit({
      type: 'BUFF_EXPIRED',
      source: b.sourceId ? this.s.find(b.sourceId)?.name : undefined,
      target: u.name,
      sourceId: b.sourceId,
      targetId: u.id,
      payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, reason, targetId: u.id },
      provenance: b.provenance,
    })
  }

  private resource(u: Unit, action: string, amount: number, total: number, source?: Unit, extra?: Record<string, unknown>): void {
    this.s.log(`${u.name}: Corrosion ${action} ${amount} (total ${total})`, {
      type: 'RESOURCE_CHANGED',
      source: source?.name,
      target: u.name,
      sourceId: source?.id,
      targetId: u.id,
      payload: { resource: 'Corrosion', action, amount, total, ...extra },
    })
  }
}
