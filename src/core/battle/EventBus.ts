import type { AbilityType, DmgType, Unit } from '../entities/Unit'
import type { Buff } from '../effects/Buff'
import type { Simulator } from '../../core/simulator'
import type { Action } from '../kit'

/** Event dispatch: turns one battle fact ("ally X hit Y", "wave 2 began") into the kit/gear hook
 *  calls every listener registered for it.
 *
 *  These are the ONLY place that fans an event out across the roster. Listener filters differ per
 *  event on purpose — some exclude the actor, some take the victim's own gear, some are cone-only —
 *  so each event keeps its own loop rather than sharing one generic walk. Nothing here mutates
 *  battle state directly; the hooks they call do. Simulator owns the state. */
export class EventBus {
  constructor(private s: Simulator) {}

  /** living ally char listeners (the usual fan-out audience) */
  private listeners(): Unit[] {
    return this.s.roster.filter(u => !u.dead && u.side === 'ally' && u.kind === 'char')
  }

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

  fireAfterAttack(attacker: Unit, target: Unit, dmgType: DmgType, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, memoSkill?: boolean, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number): void {
    // depth-first: the default per-hit window resolves at the event that spawned it, even when that
    // event happens inside another reaction (a FUA spawned mid-reaction). Routing this through
    // `push`+`drain` deferred those nested reactions to the outer FIFO loop and inverted the order
    // (goldens encode depth-first). Opt-in non-`hit` windows still defer inside `resolveAfterAttack`.
    this.resolveAfterAttack(attacker, target, dmgType, dmg, atkToughRed, abilityType, memoSkill, appliedDmg, elationSkillAttack, preHitHp)
  }

  fireAdditionalDamage(attacker: Unit, target: Unit, dmg?: number, appliedDmg?: number): void {
    for (const u of [...this.s.roster].reverse()) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      this.s.kits.get(u.kitId)?.onAdditionalDamage?.(this.s, attacker, target, this.s.rt(u), dmg, appliedDmg)
    }
  }

  private resolveAfterAttack(attacker: Unit, target: Unit, dmgType: DmgType, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, memoSkill?: boolean, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number): void {
    // A buff-inheriting summon counts as its wearer for the wearer's own after-attack hooks: it
    // uses all of the wearer's buffs, so the wearer's set bonuses fire for it (Valorous 4pc).
    const attackerOwner = attacker.sharesOwnerBuffs ? String(this.s.rt(attacker).ownerId ?? '') : ''
    // reverse slot order: follow-ups / Additional DMG fire last-slot-first (in-game event queue)
    for (const u of [...this.s.roster].reverse()) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      const kit = this.s.kits.get(u.kitId)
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
    const season = this.s.season
    if (season?.onAllyAttack && attacker.side === 'ally' && attacker.kind === 'char') {
      season.onAllyAttack(this.s, attacker, abilityType, dmgType, this.s.seasonState)
    }
    // Enemy reactions to a target receiving a hit (Kafka "Cruelty", Spectral Reverberation).
    for (const e of this.s.allies('enemy')) {
      if (e.dead) continue
      this.s.mechanics.onTargetAttacked(e, attacker, target, abilityType)
    }
  }

  /** §P5 cross-kit action interception. Forward slot order (the first kit to claim the action wins);
   *  a hijack short-circuits so later kits never see it. */
  resolveBeforeAction(actor: Unit, action: Action): boolean {
    for (const u of this.s.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      if (this.s.kits.get(u.kitId)?.onBeforeAction?.(this.s, actor, action, this.s.rt(u))) return true
    }
    return false
  }

  /** §P4 first living ally kit (including actor itself, e.g. Nova's own Assist) offering a use. */
  assistProviderFor(actor: Unit): Unit | undefined {
    for (const u of this.s.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char' || !u.kitId) continue
      if (this.s.kits.get(u.kitId)?.assistReady?.(this.s, u, actor, this.s.rt(u))) return u
    }
    return undefined
  }

  /** §P4 resolved Assist action metadata for the actor, or undefined when not offered. */
  assistAction(actor: Unit): { action: Action; provider: Unit } | undefined {
    const provider = this.assistProviderFor(actor)
    if (!provider?.kitId) return undefined
    const kit = this.s.kits.get(provider.kitId)!
    return {
      provider,
      action: {
        kind: 'assist',
        abilityName: kit.assistAbilityName ?? 'Assist Skill',
        abilityId: kit.assistAbilityId,
      },
    }
  }

  /** §P4 does any living ally kit offer `actor` an Assist Skill right now? */
  assistOffered(actor: Unit): boolean {
    return this.assistProviderFor(actor) !== undefined
  }

  /** §P4 run `actor`'s Assist Skill through the first provider kit offering it. Returns true if one
   *  ran. */
  runAssist(actor: Unit): boolean {
    const u = this.assistProviderFor(actor)
    if (!u?.kitId) return false
    const kit = this.s.kits.get(u.kitId)
    if (!kit?.runAssist) return false
    kit.runAssist(this.s, u, actor, this.s.rt(u))
    return true
  }

  fireElationSkill(u: Unit, identity?: string): void {
    const g = this.s.gearMap.get(u.id)
    g?.relicSets4?.forEach(s => s.onElationSkill?.(this.s, u))
    g?.cone?.onElationSkill?.(this.s, u, g.coneSi, identity)
    // kit-level observers (Trailblazer Elation A3 "Aha, Sic 'Em!")
    for (const listener of this.listeners()) {
      if (listener.side !== 'ally' || listener.kind !== 'char' || !listener.kitId) continue
      this.s.kits.get(listener.kitId)?.onElationSkill?.(this.s, u, this.s.rt(listener))
    }
  }

  fireAhaInstant(): void {
    for (const u of this.listeners()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAhaInstant?.(this.s, u, g.coneSi)
    }
  }

  /** After an ally char finishes an ability (Basic/Skill/Ult/Enhance/Assist) — one choke point for
   *  "after X uses an ability" triggers (e.g. Little Ica's After Rain extra action). */
  fireAfterAbility(actor: Unit, action: Action): void {
    if (actor.side !== 'ally' || (actor.kind !== 'char' && actor.kind !== 'transformed')) return
    for (const u of this.listeners()) {
      if (!u.kitId) continue
      this.s.kits.get(u.kitId)?.onAfterAbility?.(this.s, actor, action, this.s.rt(u))
    }
  }

  fireAllyTurnStart(ally: Unit): void {
    for (const u of this.listeners()) {
      if (!u.kitId || u.id === ally.id) continue
      this.s.kits.get(u.kitId)?.onAllyTurnStart?.(this.s, ally, this.s.rt(u))
    }
  }

  fireAllyUlt(ally: Unit): void {
    for (const u of this.listeners()) {
      if (!u.kitId || u.id === ally.id) continue
      this.s.kits.get(u.kitId)?.onAllyUlt?.(this.s, ally, this.s.rt(u))
    }
  }

  fireAllyTargeted(target: Unit, caster: Unit, single = true): void {
    for (const u of this.listeners()) {
      if (!u.kitId || u.id === caster.id) continue
      this.s.kits.get(u.kitId)?.onAllyTargeted?.(this.s, target, caster, this.s.rt(u), single)
    }
  }

  fireBreak(breaker: Unit, victim: Unit, dmg?: number): void {
    this.s.triggers.push(() => this.resolveBreak(breaker, victim, dmg))
    this.s.triggers.drain()
  }

  private resolveBreak(breaker: Unit, victim: Unit, dmg?: number): void {
    for (const u of this.listeners()) {
      if (!u.kitId) continue
      this.s.kits.get(u.kitId)?.onBreak?.(this.s, breaker, victim, this.s.rt(u), dmg)
    }
  }

/** fire onAllyHit hooks (March 7th counter) after an ally takes enemy damage */
  fireAllyHit(src: Unit, target: Unit, dmg: number): void {
    this.s.triggers.push(() => this.resolveAllyHit(src, target, dmg))
    this.s.triggers.drain()
  }

  private resolveAllyHit(src: Unit, target: Unit, dmg: number): void {
    for (const u of this.listeners()) {
      if (!u.kitId) continue
      const kit = this.s.kits.get(u.kitId)
      kit?.onAllyHit?.(this.s, src, target, dmg, this.s.rt(u))
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAllyHit?.(this.s, u, target, g.coneSi)
    }
    // gear hook for the hit target itself (Longevous Disciple; cone gets the enemy attacker for Trend Burn)
    const g = this.s.gearMap.get(target.id)
    g?.relicSets4?.forEach(s => s.onHitTaken?.(this.s, target))
    g?.cone?.onHitTaken?.(this.s, target, g.coneSi, src)
  }

  /** fire onAllyHpLoss hooks (Eclipse stacks, She Already Shut Her Eyes) after an ally loses HP by ANY cause */
  fireAllyHpLoss(target: Unit, amt: number): void {
    if (amt <= 0 || target.side !== 'ally') return
    for (const u of this.listeners()) {
      if (!u.kitId) continue
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAllyHpLoss?.(this.s, u, target, amt, g.coneSi)
      this.s.kits.get(u.kitId)?.onAllyHpLoss?.(this.s, u, target, amt, this.s.rt(u))
    }
  }

  /** fire the wearer's cone memosprite-event hooks (Shadowburn SP/energy, Reminiscence, Evernight)
   *  and, on summon, broadcast the newly summoned ally memosprite to every ally character kit. */
  fireMemospriteSummon(u: Unit, summon?: Unit): void {
    this.fireMemospriteEvent(u, 'summon')
    if (!summon) return
    for (const a of this.listeners()) {
      if (!a.kitId) continue
      this.s.kits.get(a.kitId)?.onAllyMemospriteSummon?.(this.s, a, summon, this.s.rt(a))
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

  /** fire cone + kit onWaveStart for every living char ally */
  fireWaveStart(): void {
    for (const u of this.listeners()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onWaveStart?.(this.s, u, g.coneSi)
      if (u.kitId) this.s.kits.get(u.kitId)?.onWaveStart?.(this.s, u, this.s.rt(u))
    }
  }

  /** fire cone + kit onWaveEnd for every living char ally */
  fireWaveEnd(): void {
    for (const u of this.listeners()) {
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onWaveEnd?.(this.s, u, g.coneSi)
      if (u.kitId) this.s.kits.get(u.kitId)?.onWaveEnd?.(this.s, u, this.s.rt(u))
    }
  }

  /** fire cone + kit onCycleStart/onCycleEnd for every living char ally */
  fireCycle(kind: 'start' | 'end', cycle: number): void {
    for (const u of this.listeners()) {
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

  /** fire onAllyHeal hooks (Himeko A6; cone Ninja Record HP-change CD) after an ally character is healed */
  fireAllyHeal(target: Unit, amount: number, src?: Unit): void {
    for (const u of this.listeners()) {
      if (!u.kitId) continue
      const kit = this.s.kits.get(u.kitId)
      kit?.onAllyHeal?.(this.s, target, amount, this.s.rt(u), src)
      const g = this.s.gearMap.get(u.id)
      g?.cone?.onAllyHeal?.(this.s, u, target, amount, g.coneSi, src)
    }
  }

  /** fire onAllyShield hooks (Phainon A2 shield half) after an ally receives a Shield buff */
  fireAllyShield(target: Unit, amount: number, src?: Unit): void {
    for (const u of this.listeners()) {
      if (!u.kitId) continue
      this.s.kits.get(u.kitId)?.onAllyShield?.(this.s, target, amount, this.s.rt(u), src)
    }
  }

  /** fire onFrozenTurn hooks (March 7th Frozen additional DMG) when a unit's turn is skipped */
  fireFrozenTurn(u: Unit): void {
    for (const a of this.listeners()) {
      if (!a.kitId) continue
      this.s.kits.get(a.kitId)?.onFrozenTurn?.(this.s, u, this.s.rt(a))
    }
  }

  /** fire onAllyActionEnd for every living ally kit after ANY unit finished acting (Hyacine Take Sky:
   *  canon <at the start of any target's turn or after any target takes action>). `endTick` is the
   *  single choke point for ally/enemy/summon/timer actions, so one call site covers them all. */
  fireAllyActionEnd(actor: Unit): void {
    this.s.corrosion.endAction(actor)
    for (const u of this.listeners()) {
      if (!u.kitId || u.id === actor.id) continue
      this.s.kits.get(u.kitId)?.onAllyActionEnd?.(this.s, actor, this.s.rt(u))
    }
  }

  /** An ALLY memosprite acted → tell every living ally char kit. A memosprite has two action paths and
   *  BOTH must fire: the AV-timeline turn (summonTurn) and the inline Extra Turn (grantExtraTurn, which
   *  bypasses endTick). `sharesOwnerBuffs` marks a true summon (Numby, Lightning-Lord, Souldragon,
   *  Fuyuan), not a memosprite, so it is filtered out here. */
  /** Begin an ally memosprite's AV-timeline turn (HuoHuo Talent "ally target's turn starts"). */
  fireAllyMemospriteTurnStart(summon: Unit): void {
    if (summon.side !== 'ally' || summon.kind !== 'summon' || summon.sharesOwnerBuffs) return
    const prevActor = this.s.currentActor
    this.s.currentActor = summon
    try {
      for (const u of this.listeners()) {
        if (!u.kitId) continue
        this.s.kits.get(u.kitId)?.onAllyMemospriteTurnStart?.(this.s, u, summon, this.s.rt(u))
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
      for (const u of this.listeners()) {
        if (!u.kitId) continue
        this.s.kits.get(u.kitId)?.onAllyMemospriteAct?.(this.s, u, summon, this.s.rt(u))
      }
    } finally {
      this.s.currentActor = prevActor
    }
  }

  /** fire onBuffExpire hooks (Fu Xuan Knowledge unwind) when a buff's countdown ends */
  fireBuffExpire(u: Unit, b: Buff): void {
    for (const a of this.listeners()) {
      if (!a.kitId) continue
      const kit = this.s.kits.get(a.kitId)
      kit?.onBuffExpire?.(this.s, u, b, this.s.rt(a))
    }
  }

  /** fire onBuffApplied hooks (spec §6 step 6, "Выполнить onApply") for every application
   *  outcome - fresh / stacked / refreshed. Mirrors `fireBuffExpire` on the apply side. */
  fireBuffApplied(u: Unit, b: Buff, src?: Unit): void {
    for (const a of this.listeners()) {
      if (!a.kitId) continue
      const kit = this.s.kits.get(a.kitId)
      kit?.onBuffApplied?.(this.s, u, b, this.s.rt(a), src)
    }
  }
}
