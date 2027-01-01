import type { AbilityType, DmgType, Unit } from '../entities/Unit'
import type { HitFact } from '../combat/CombatFacts'
import type { Buff } from '../effects/Buff'
import type { Action } from '../kit'
import { RosterQueries } from './RosterQueries'
import { ActionInterception } from './ActionInterception'
import { KitHookDispatcher } from './KitHookDispatcher'
import type { ActionDispatchHost } from './Capabilities'

/** Battle-event facade. Dispatch semantics live in three explicit pieces:
 *  - `RosterQueries`: who is eligible to listen (living ally chars / kit chars / reverse order / enemies);
 *  - `ActionInterception`: decision hooks for before-action hijack and Assist Skill;
 *  - `KitHookDispatcher`: typed fan-out calls with per-event audience, order and TriggerQueue window.
 *  See `EventCatalog.ts` for the full contract table. Depth-first per-hit resolution and explicit
 *  TriggerQueue drains are unchanged. Nothing here mutates battle state directly. */
export class EventBus {
  private readonly q: RosterQueries
  private readonly intercept: ActionInterception
  private readonly dispatch: KitHookDispatcher

  constructor(s: ActionDispatchHost) {
    this.q = new RosterQueries(s)
    this.intercept = new ActionInterception(s, this.q)
    this.dispatch = new KitHookDispatcher(s, this.q)
  }

  fireGear(kind: 'onAfterSkill' | 'onAfterUlt' | 'onKill', u: Unit, extra?: Unit, outOfTurn = false): void {
    this.dispatch.fireGear(kind, u, extra, outOfTurn)
  }

  fireAfterAttack(attacker: Unit, target: Unit, dmgType: DmgType, dmg?: number, atkToughRed?: number, abilityType?: AbilityType, memoSkill?: boolean, appliedDmg?: number, elationSkillAttack?: boolean, preHitHp?: number, hit?: HitFact): void {
    this.dispatch.fireAfterAttack(attacker, target, dmgType, dmg, atkToughRed, abilityType, memoSkill, appliedDmg, elationSkillAttack, preHitHp, hit)
  }

  fireAdditionalDamage(attacker: Unit, target: Unit, dmg?: number, appliedDmg?: number): void {
    this.dispatch.fireAdditionalDamage(attacker, target, dmg, appliedDmg)
  }

  fireElationSkill(u: Unit, identity?: string): void {
    this.dispatch.fireElationSkill(u, identity)
  }

  fireAhaInstant(): void {
    this.dispatch.fireAhaInstant()
  }

  fireAfterAbility(actor: Unit, action: Action): void {
    this.dispatch.fireAfterAbility(actor, action)
  }

  fireAllyTurnStart(ally: Unit): void {
    this.dispatch.fireAllyTurnStart(ally)
  }

  fireAllyUlt(ally: Unit): void {
    this.dispatch.fireAllyUlt(ally)
  }

  fireAllyTargeted(target: Unit, caster: Unit, single = true): void {
    this.dispatch.fireAllyTargeted(target, caster, single)
  }

  fireBreak(breaker: Unit, victim: Unit, dmg?: number): void {
    this.dispatch.fireBreak(breaker, victim, dmg)
  }

  fireAllyHit(src: Unit, target: Unit, dmg: number): void {
    this.dispatch.fireAllyHit(src, target, dmg)
  }

  fireAllyHpLoss(target: Unit, amt: number): void {
    this.dispatch.fireAllyHpLoss(target, amt)
  }

  fireMemospriteSummon(u: Unit, summon?: Unit): void {
    this.dispatch.fireMemospriteSummon(u, summon)
  }

  fireMemospriteTurnStart(u: Unit): void {
    this.dispatch.fireMemospriteTurnStart(u)
  }

  fireMemospriteDisappear(u: Unit): void {
    this.dispatch.fireMemospriteDisappear(u)
  }

  fireWaveStart(): void {
    this.dispatch.fireWaveStart()
  }

  fireWaveEnd(): void {
    this.dispatch.fireWaveEnd()
  }

  fireCycle(kind: 'start' | 'end', cycle: number): void {
    this.dispatch.fireCycle(kind, cycle)
  }

  fireAllyHeal(target: Unit, amount: number, src?: Unit): void {
    this.dispatch.fireAllyHeal(target, amount, src)
  }

  fireAllyShield(target: Unit, amount: number, src?: Unit): void {
    this.dispatch.fireAllyShield(target, amount, src)
  }

  fireFrozenTurn(u: Unit): void {
    this.dispatch.fireFrozenTurn(u)
  }

  fireAllyActionEnd(actor: Unit): void {
    this.dispatch.fireAllyActionEnd(actor)
  }

  fireAllyMemospriteTurnStart(summon: Unit): void {
    this.dispatch.fireAllyMemospriteTurnStart(summon)
  }

  fireAllyMemospriteAct(summon: Unit): void {
    this.dispatch.fireAllyMemospriteAct(summon)
  }

  fireBuffExpire(u: Unit, b: Buff): void {
    this.dispatch.fireBuffExpire(u, b)
  }

  fireBuffApplied(u: Unit, b: Buff, src?: Unit): void {
    this.dispatch.fireBuffApplied(u, b, src)
  }

  fireAttackEnd(attacker: Unit, totalDmg: number): void {
    this.dispatch.fireAttackEnd(attacker, totalDmg)
  }

  fireEnemyPhaseChange(enemy: Unit): void {
    this.dispatch.fireEnemyPhaseChange(enemy)
  }

  fireEnemyCrowdControl(source: Unit, target: Unit): void {
    this.dispatch.fireEnemyCrowdControl(source, target)
  }

  fireDebuffInflict(source: Unit, target: Unit): void {
    this.dispatch.fireDebuffInflict(source, target)
  }

  fireAnyBuffRemoved(u: Unit, b: Buff): void {
    this.dispatch.fireAnyBuffRemoved(u, b)
  }

  fireBuffRemoved(u: Unit, b: Buff): void {
    this.dispatch.fireBuffRemoved(u, b)
  }

  fireDoTDamage(attacker: Unit, target: Unit, dot: Parameters<KitHookDispatcher['fireDoTDamage']>[2], dmg: number, via: 'tick' | 'trigger'): void {
    this.dispatch.fireDoTDamage(attacker, target, dot, dmg, via)
  }

  fireDemiurgeSkill(): void {
    this.dispatch.fireDemiurgeSkill()
  }

  firePunchlineChange(delta: number, before: number, after: number): void {
    this.dispatch.firePunchlineChange(delta, before, after)
  }

  fireElationAscension(active: boolean): void {
    this.dispatch.fireElationAscension(active)
  }

  fireCbGain(gainer: Unit, pts: number): void {
    this.dispatch.fireCbGain(gainer, pts)
  }

  fireAllyEnergy(u: Unit, amount: number, gained: number): void {
    this.dispatch.fireAllyEnergy(u, amount, gained)
  }

  tryDebuffIncoming(source: Unit, target: Unit, kind?: Parameters<KitHookDispatcher['tryDebuffIncoming']>[2]): boolean {
    return this.dispatch.tryDebuffIncoming(source, target, kind)
  }

  /** §P5 cross-kit action interception. */
  resolveBeforeAction(actor: Unit, action: Action): boolean {
    return this.intercept.resolveBeforeAction(actor, action)
  }

  /** §P4 first living ally kit offering an Assist Skill. */
  assistProviderFor(actor: Unit): Unit | undefined {
    return this.intercept.assistProviderFor(actor)
  }

  assistAction(actor: Unit): { action: Action; provider: Unit } | undefined {
    return this.intercept.assistAction(actor)
  }

  assistOffered(actor: Unit): boolean {
    return this.intercept.assistOffered(actor)
  }

  runAssist(actor: Unit): boolean {
    return this.intercept.runAssist(actor)
  }

  fireStartHooks(): void {
    this.dispatch.fireStartHooks()
  }

  fireEnemyBreakRecover(enemy: Unit): boolean {
    return this.dispatch.fireEnemyBreakRecover(enemy)
  }

  fireCbEnd(holder: Unit, pts: number): void {
    this.dispatch.fireCbEnd(holder, pts)
  }

  fireEnemyTurnStart(enemy: Unit): void {
    this.dispatch.fireEnemyTurnStart(enemy)
  }

  fireEnemyTurnEnd(enemy: Unit): void {
    this.dispatch.fireEnemyTurnEnd(enemy)
  }

  fireAhaInstantKit(u: Unit): void {
    this.dispatch.fireAhaInstantKit(u)
  }

  fireAhaEndKit(u: Unit): void {
    this.dispatch.fireAhaEndKit(u)
  }

  fireOdeApplied(target: Unit, odeName: string): void {
    this.dispatch.fireOdeApplied(target, odeName)
  }

  fireDebuffResisted(target: Unit, blocker: Buff): void {
    this.dispatch.fireDebuffResisted(target, blocker)
  }

  fireWeaknessApplied(source: Unit, target: Unit, elem: import('../entities/Unit').Elem): void {
    this.dispatch.fireWeaknessApplied(source, target, elem)
  }

  fireKill(killer: Unit, victim: Unit): void {
    this.dispatch.fireKill(killer, victim)
  }

  fireUnitDeath(victim: Unit): void {
    this.dispatch.fireUnitDeath(victim)
  }

  fireAllyDeath(victim: Unit): void {
    this.dispatch.fireAllyDeath(victim)
  }

  fireKillGear(killer: Unit, victim: Unit): void {
    this.dispatch.fireKillGear(killer, victim)
  }

  fireResourceSp(event: import('../combat/ResourceEvents').ResourceChangedEvent, phase: 'gain' | 'spend'): void {
    this.dispatch.fireResourceSp(event, phase)
  }

  fireTurnSpHigh(spThisTurn: number): void {
    this.dispatch.fireTurnSpHigh(spThisTurn)
  }
}
