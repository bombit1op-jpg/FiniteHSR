import type { AbilityType, DmgType, Unit } from '../entities/Unit'
import type { Buff, DoT } from '../effects/Buff'
import type { Action } from '../kit'
import type { HitFact } from '../combat/CombatFacts'
import type { DebuffCategory } from '../combat/StatResolver'
import type { RosterQueries } from './RosterQueries'
import type { ActionDispatchHost } from './Capabilities'

/** Hook dispatch for battle facts: decides kit/gear/enemy/season listeners and invokes them in the
 *  contract defined by EventCatalog. TriggerQueue windows are preserved; nothing here categorizes
 *  or chooses actions (ActionInterception owns that). */
export class KitHookDispatcher {
  constructor(private s: ActionDispatchHost, private q: RosterQueries) {}

  fireGear(kind: 'onAfterSkill' | 'onAfterUlt' | 'onKill', u: Unit, extra?: Unit, outOfTurn = false): void {
    const g = this.s.gearMap.get(u.id)
    if (!g) return
    if (kind === 'onAfterSkill') g.cone?.onAfterSkill?.(this.s, u, extra, g.coneSi, this.s.rt(u))
    else if (kind === 'onAfterUlt') g.cone?.onAfterUlt?.(this.s, u, g.coneSi, this.s.rt(u))
    else if (kind === 'onKill') g.cone?.onKill?.(this.s, u, extra!, g.coneSi)
    for (const s of g.relicSets4 ?? []) {
      if (kind === 'onAfterSkill') s.onAfterSkill?.(this.s, u, extra)
      else if (kind === 'onAfterUlt') s.onAfterUlt?.(this.s, u, outOfTurn, extra)
      else if (kind === 'onKill') s.onKill?.(this.s, u, extra!)
    }
  }

  fireAfterAttack(attacker: Unit, target: Unit, dmgType: DmgType, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, memoSkill?: boolean, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number, hit?: HitFact): void {
    // depth-first: the default per-hit window resolves at the event that spawned it, even when that
    // event happens inside another reaction (a FUA spawned mid-reaction).
    const attackerOwner = attacker.sharesOwnerBuffs ? String(this.s.rt(attacker).ownerId ?? '') : ''
    // reverse slot order: follow-ups / Additional DMG fire last-slot-first (in-game event queue)
    for (const u of this.q.reverseAllyKitChars()) {
      if (u.dead) continue
      const kit = this.s.kits.get(u.kitId!)
      if (kit?.onAfterAttack) {
        const call = () => kit.onAfterAttack!(this.s, attacker, target, dmgType, this.s.rt(u), dmg, atkToughRed, abilityType, appliedDmg, elationSkillAttack, preHitHp)
        // per-mechanic window: kits that resolve after the WHOLE attack (Great Boon) defer to the
        // attack boundary instead of the per-hit drain; everyone else keeps the per-hit order.
        if (kit.afterAttackWindow && kit.afterAttackWindow !== 'hit') this.s.triggers.push(call, kit.afterAttackWindow)
        else call()
      }
      const g = this.s.gearMap.get(u.id)
      if (u === attacker || u.id === attackerOwner) {
        g?.cone?.onAfterAttack?.(this.s, u, target, dmgType, g.coneSi)
        g?.relicSets4?.forEach(s => s.onAfterAttack?.(this.s, u, target, dmgType, abilityType))
      }
      g?.planar?.onAfterAttack?.(this.s, u, attacker, target, dmgType)
      g?.relicSets4?.forEach(s => s.onAllyAttack?.(this.s, u, attacker, target, dmgType))
      g?.cone?.onAllyAttack?.(this.s, u, attacker, target, dmgType, g.coneSi, memoSkill)
    }
    // MoC "Memory Turbulence": per-ally-attack trigger counting (hits / Charge for the season).
    if (attacker.side === 'ally' && attacker.kind === 'char') {
      this.s.fireSeasonAllyAttack(attacker, abilityType, dmgType)
    }
    // Enemy reactions to a target receiving a hit (Kafka "Cruelty", Spectral Reverberation).
    for (const e of this.q.livingEnemies()) {
      if (e.dead) continue
      this.s.mechanics.onTargetAttacked(e, attacker, target, abilityType, hit)
    }
  }

  fireAdditionalDamage(attacker: Unit, target: Unit, dmg?: number, appliedDmg?: number): void {
    for (const u of this.q.reverseAllyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onAdditionalDamage?.(this.s, attacker, target, this.s.rt(u), dmg, appliedDmg)
    }
  }

  fireElationSkill(u: Unit, identity?: string): void {
    const g = this.s.gearMap.get(u.id)
    g?.relicSets4?.forEach(s => s.onElationSkill?.(this.s, u))
    g?.cone?.onElationSkill?.(this.s, u, g.coneSi, identity)
    for (const listener of this.q.allyKitChars()) {
      this.s.kits.get(listener.kitId!)?.onElationSkill?.(this.s, u, this.s.rt(listener))
    }
  }

  fireAhaInstant(): void {
    for (const u of this.q.allyChars()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAhaInstant?.(this.s, u, g.coneSi)
    }
  }

  fireAfterAbility(actor: Unit, action: Action): void {
    if (actor.side !== 'ally' || (actor.kind !== 'char' && actor.kind !== 'transformed')) return
    for (const u of this.q.allyKitChars()) {
      this.s.kits.get(u.kitId!)?.onAfterAbility?.(this.s, actor, action, this.s.rt(u))
    }
  }

  fireAllyTurnStart(ally: Unit): void {
    for (const u of this.q.allyKitCharsExcept(ally.id)) {
      this.s.kits.get(u.kitId!)?.onAllyTurnStart?.(this.s, ally, this.s.rt(u))
    }
  }

  fireAllyUlt(ally: Unit): void {
    for (const u of this.q.allyKitCharsExcept(ally.id)) {
      this.s.kits.get(u.kitId!)?.onAllyUlt?.(this.s, ally, this.s.rt(u))
    }
  }

  fireAllyTargeted(target: Unit, caster: Unit, single = true): void {
    for (const u of this.q.allyKitCharsExcept(caster.id)) {
      this.s.kits.get(u.kitId!)?.onAllyTargeted?.(this.s, target, caster, this.s.rt(u), single)
    }
  }

  fireBreak(breaker: Unit, victim: Unit, dmg?: number): void {
    this.s.triggers.push(() => this.resolveBreak(breaker, victim, dmg))
    this.s.triggers.drain()
  }

  private resolveBreak(breaker: Unit, victim: Unit, dmg?: number): void {
    for (const u of this.q.allyKitChars()) {
      this.s.kits.get(u.kitId!)?.onBreak?.(this.s, breaker, victim, this.s.rt(u), dmg)
    }
  }

  fireAllyHit(src: Unit, target: Unit, dmg: number): void {
    this.s.triggers.push(() => this.resolveAllyHit(src, target, dmg))
    this.s.triggers.drain()
  }

  private resolveAllyHit(src: Unit, target: Unit, dmg: number): void {
    for (const u of this.q.allyKitChars()) {
      const kit = this.s.kits.get(u.kitId!)
      kit?.onAllyHit?.(this.s, src, target, dmg, this.s.rt(u))
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAllyHit?.(this.s, u, target, g.coneSi)
    }
    // gear hook for the hit target itself (Longevous Disciple; cone gets the enemy attacker for Trend Burn)
    const g = this.s.gearMap.get(target.id)
    g?.relicSets4?.forEach(s => s.onHitTaken?.(this.s, target))
    g?.cone?.onHitTaken?.(this.s, target, g.coneSi, src)
  }

  fireAllyHpLoss(target: Unit, amt: number): void {
    if (amt <= 0 || target.side !== 'ally') return
    for (const u of this.q.allyKitChars()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAllyHpLoss?.(this.s, u, target, amt, g.coneSi)
      this.s.kits.get(u.kitId!)?.onAllyHpLoss?.(this.s, u, target, amt, this.s.rt(u))
    }
  }

  fireMemospriteSummon(u: Unit, summon?: Unit): void {
    this.fireMemospriteEvent(u, 'summon')
    if (!summon) return
    for (const a of this.q.allyKitChars()) {
      this.s.kits.get(a.kitId!)?.onAllyMemospriteSummon?.(this.s, a, summon, this.s.rt(a))
    }
  }

  fireMemospriteTurnStart(u: Unit): void { this.fireMemospriteEvent(u, 'turnstart') }
  fireMemospriteDisappear(u: Unit): void { this.fireMemospriteEvent(u, 'disappear') }

  private fireMemospriteEvent(u: Unit, kind: 'summon' | 'turnstart' | 'disappear'): void {
    const g = this.s.gearMap.get(u.id)
    const c = g?.cone
    if (!c) return
    if (kind === 'summon') c.onMemospriteSummon?.(this.s, u, g.coneSi)
    else if (kind === 'turnstart') c.onMemospriteTurnStart?.(this.s, u, g.coneSi)
    else c.onMemospriteDisappear?.(this.s, u, g.coneSi)
  }

  fireWaveStart(): void {
    for (const u of this.q.allyChars()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onWaveStart?.(this.s, u, g.coneSi)
      if (u.kitId) this.s.kits.get(u.kitId)?.onWaveStart?.(this.s, u, this.s.rt(u))
    }
  }

  fireWaveEnd(): void {
    for (const u of this.q.allyChars()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onWaveEnd?.(this.s, u, g.coneSi)
      if (u.kitId) this.s.kits.get(u.kitId)?.onWaveEnd?.(this.s, u, this.s.rt(u))
    }
  }

  fireCycle(kind: 'start' | 'end', cycle: number): void {
    for (const u of this.q.allyChars()) {
      const g = this.s.gearMap.get(u.id)
      if (kind === 'start') {
        g?.cone?.onCycleStart?.(this.s, u, cycle, g.coneSi)
        if (u.kitId) this.s.kits.get(u.kitId)?.onCycleStart?.(this.s, u, cycle, this.s.rt(u))
      } else {
        g?.cone?.onCycleEnd?.(this.s, u, cycle, g.coneSi)
        if (u.kitId) this.s.kits.get(u.kitId)?.onCycleEnd?.(this.s, u, cycle, this.s.rt(u))
      }
    }
  }

  fireAllyHeal(target: Unit, amount: number, src?: Unit): void {
    for (const u of this.q.allyKitChars()) {
      const kit = this.s.kits.get(u.kitId!)
      kit?.onAllyHeal?.(this.s, target, amount, this.s.rt(u), src)
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAllyHeal?.(this.s, u, target, amount, g.coneSi, src)
    }
  }

  fireAllyShield(target: Unit, amount: number, src?: Unit): void {
    for (const u of this.q.allyKitChars()) {
      this.s.kits.get(u.kitId!)?.onAllyShield?.(this.s, target, amount, this.s.rt(u), src)
    }
  }

  fireFrozenTurn(u: Unit): void {
    for (const a of this.q.allyKitChars()) {
      this.s.kits.get(a.kitId!)?.onFrozenTurn?.(this.s, u, this.s.rt(a))
    }
  }

  fireAllyActionEnd(actor: Unit): void {
    this.s.corrosion.endAction(actor)
    for (const u of this.q.allyKitCharsExcept(actor.id)) {
      this.s.kits.get(u.kitId!)?.onAllyActionEnd?.(this.s, actor, this.s.rt(u))
    }
  }

  fireAllyMemospriteTurnStart(summon: Unit): void {
    if (summon.side !== 'ally' || summon.kind !== 'summon' || summon.sharesOwnerBuffs) return
    const prevActor = this.s.currentActor
    this.s.currentActor = summon
    try {
      for (const u of this.q.allyKitChars()) {
        this.s.kits.get(u.kitId!)?.onAllyMemospriteTurnStart?.(this.s, u, summon, this.s.rt(u))
      }
    } finally {
      this.s.currentActor = prevActor
    }
  }

  fireAllyMemospriteAct(summon: Unit): void {
    if (summon.side !== 'ally' || summon.kind !== 'summon' || summon.sharesOwnerBuffs) return
    const prevActor = this.s.currentActor
    this.s.currentActor = summon
    try {
      for (const u of this.q.allyKitChars()) {
        this.s.kits.get(u.kitId!)?.onAllyMemospriteAct?.(this.s, u, summon, this.s.rt(u))
      }
    } finally {
      this.s.currentActor = prevActor
    }
  }

  fireBuffExpire(u: Unit, b: Buff): void {
    for (const a of this.q.allyKitChars()) {
      this.s.kits.get(a.kitId!)?.onBuffExpire?.(this.s, u, b, this.s.rt(a))
    }
  }

  fireBuffApplied(u: Unit, b: Buff, src?: Unit): void {
    for (const a of this.q.allyKitChars()) {
      this.s.kits.get(a.kitId!)?.onBuffApplied?.(this.s, u, b, this.s.rt(a), src)
    }
  }

  // ---- events moved out of Simulator's inline fan-out loops (same order/filters) ----

  fireAttackEnd(attacker: Unit, totalDmg: number): void {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onAttackEnd?.(this.s, attacker, totalDmg, this.s.rt(u))
    }
  }

  fireEnemyPhaseChange(enemy: Unit): void {
    for (const a of this.q.allyKitChars()) {
      if (a.dead) continue
      this.s.kits.get(a.kitId!)?.onEnemyPhaseChange?.(this.s, enemy, this.s.rt(a))
    }
  }

  fireEnemyCrowdControl(source: Unit, target: Unit): void {
    if (source.side !== 'enemy' || target.side !== 'ally' || target.kind !== 'char') return
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onEnemyCrowdControl?.(this.s, u, source, target, this.s.rt(u))
    }
  }

  fireDebuffInflict(source: Unit, target: Unit): void {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onDebuffInflict?.(this.s, source, target, this.s.rt(u))
    }
  }

  fireAnyBuffRemoved(u: Unit, b: Buff): void {
    for (const a of this.q.livingKitUnits()) {
      if (a.dead) continue
      this.s.kits.get(a.kitId!)?.onAnyBuffRemoved?.(this.s, u, b, this.s.rt(a))
    }
  }

  fireBuffRemoved(u: Unit, b: Buff): void {
    this.s.kits.get(u.kitId!)?.onBuffRemoved?.(this.s, u, b, this.s.rt(u))
    this.fireAnyBuffRemoved(u, b)
  }

  fireDoTDamage(attacker: Unit, target: Unit, dot: DoT, dmg: number, via: 'tick' | 'trigger'): void {
    if (target.side !== 'enemy') return
    for (const a of this.q.allyKitChars()) {
      if (a.dead) continue
      const kit = this.s.kits.get(a.kitId!)
      if (kit?.onDoTDamage) kit.onDoTDamage(this.s, attacker, target, dot, this.s.rt(a), a, dmg, via)
      else if (via === 'tick') kit?.onDoTTick?.(this.s, attacker, target, dot, this.s.rt(a), a, dmg)
    }
    const cg = this.s.gearMap.get(attacker.id)
    cg?.cone?.onDoTTick?.(this.s, attacker, target, dot, cg.coneSi)
  }

  fireDemiurgeSkill(): void {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onDemiurgeSkill?.(this.s, u, this.s.rt(u))
    }
  }

  firePunchlineChange(delta: number, before: number, after: number): void {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onPunchlineChange?.(this.s, u, delta, before, after, this.s.rt(u))
    }
  }

  fireElationAscension(active: boolean): void {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      this.s.kits.get(u.kitId!)?.onElationAscension?.(this.s, u, active, this.s.rt(u))
    }
  }

  fireCbGain(gainer: Unit, pts: number): void {
    for (const listener of this.q.allyKitChars()) {
      this.s.kits.get(listener.kitId!)?.onCbGain?.(this.s, gainer, pts, this.s.rt(listener))
    }
  }

  fireAllyEnergy(u: Unit, amount: number, gained: number): void {
    if (u.side !== 'ally' || u.kind !== 'char') return
    for (const listener of this.q.allyKitChars()) {
      this.s.kits.get(listener.kitId!)?.onAllyEnergy?.(this.s, u, amount, gained, this.s.rt(listener))
    }
  }

  tryDebuffIncoming(source: Unit, target: Unit, kind?: DebuffCategory): boolean {
    if (source.side !== 'enemy' || target.side !== 'ally') return false
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      if (this.s.kits.get(u.kitId!)?.onDebuffIncoming?.(this.s, u, source, target, kind, this.s.rt(u))) return true
    }
    return false
  }
}
