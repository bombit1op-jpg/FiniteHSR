import type { AbilityType } from '../entities/Unit'

/** One resolved hit as game logic sees it: who hit whom, for how much and with what identity.
 *  This is independent of BattleLogger: it exists even when logging is fully disabled. */
export interface HitFact {
  sourceId: string
  targetId: string
  /** applied incoming damage after routing/shields, before HP mutation (the number damage-based
   *  enemy mechanics consume). */
  amount: number
  /** damage type string (basic/skill/ult/fua/add/dot/break/elation/true/atrophy/...). */
  attackType: string
  abilityType?: AbilityType
  element: string
  label?: string
  adjacent?: boolean
  crit?: boolean
}

/** Typed domain ledger for damage/hit facts read by enemy mechanics.
 *  BattleLogger is a consumer of these facts (for the log), never their owner. */
export class CombatFacts {
  private lastByTargetSource = new Map<string, HitFact>()
  private lastByTarget = new Map<string, HitFact>()
  private lastPositiveBySource = new Map<string, HitFact>()
  private windows = new Map<string, HitFact[]>()

  /** Record a resolved hit (called by DamagePipeline and the direct damage primitives). */
  record(hit: HitFact): void {
    this.lastByTargetSource.set(`${hit.targetId}|${hit.sourceId}`, hit)
    this.lastByTarget.set(hit.targetId, hit)
    if (hit.amount > 0) this.lastPositiveBySource.set(hit.sourceId, hit)
    for (const [actorId, hits] of this.windows) {
      if (hit.sourceId === actorId) hits.push(hit)
    }
  }

  /** Begin a per-actor action window (enemy onBeforeAttack); damage dealt by that actor during the
   *  action accumulates here for onAfterAttack queries (Fated End, Vigor Draining, ...). */
  beginWindow(actorId: string): void {
    this.windows.set(actorId, [])
  }

  windowHits(actorId: string): readonly HitFact[] {
    return this.windows.get(actorId) ?? []
  }

  windowDamage(actorId: string, targetId: string): number {
    let total = 0
    for (const h of this.windowHits(actorId)) if (h.targetId === targetId) total += h.amount
    return total
  }

  windowHitCount(actorId: string): number {
    return this.windowHits(actorId).length
  }

  lastDamageTo(targetId: string, sourceId?: string): HitFact | undefined {
    if (sourceId !== undefined) return this.lastByTargetSource.get(`${targetId}|${sourceId}`)
    return this.lastByTarget.get(targetId)
  }

  lastPositiveDamageBy(sourceId: string): HitFact | undefined {
    return this.lastPositiveBySource.get(sourceId)
  }
}

/** Direct hook hit amount; falls back to the last recorded fact for manual probe calls that invoke
 *  a passive hook without the pipeline-provided HitFact. */
export function hitFactAmount(facts: CombatFacts | undefined, hit: HitFact | undefined, targetId: string, sourceId?: string): number {
  if (hit) return hit.amount
  return facts?.lastDamageTo(targetId, sourceId)?.amount ?? 0
}
