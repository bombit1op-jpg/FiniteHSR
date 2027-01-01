import type { Unit } from '../entities/Unit'
import type { EnemyDefenseHost } from '../battle/Capabilities'
import { applyHpChange } from '../combat/HpChange'
import { enemyRuntimeTableOfUnit } from './runtime'
import { ENEMY_MECHANIC_REGISTRY } from './mechanicRegistry'

export const ENEMY_BARRIER_BUFF_ID = 'shield_barrier'

/** §57–58 — enemy defensive state and linked entities, DATA-DRIVEN and per-unit, keyed by exact
 *  display name exactly like enemy behaviors. Nothing here is reached through `if (enemyId === ...)`;
 *  the engine only ever consults a unit's resolved defense profile. Incoming HP damage is routed
 *  through `routeEnemyDamage` (the §57 DamageReceiver), toughness through `enemyToughnessImmune`,
 *  CC application through `enemyControlImmune` (buff and DoT pressure points) and timeline delay
 *  through `enemyDelayImmune` in `sim.delay`.
 *
 *  Shape follows total_guide §57 `EntityLink` + §58 `DefenseState`: a profile owns flags + an
 *  optional HP shield + a link set; links carry their §57 relationship and, when `damageRouting` is
 *  set, redefine where THIS unit's incoming damage lands (Echoes of Faded Dreams → Harmonious
 *  Choir is `redirect_to`). */

export type EnemyRelationship =
  | 'SUMMON' | 'PROXY' | 'SHIELD_SOURCE' | 'DAMAGE_REDIRECT' | 'LINKED_TARGET' | 'PHASE_OBJECT' | 'ADD' | 'MIRROR'

export interface EnemyLinkDef {
  relationship: EnemyRelationship
  /** the OTHER unit: a roster id or a display name (resolved against the live roster at route time) */
  target: string
  /** where `this` unit's incoming HP damage goes instead (§57 DamageReceiver) */
  damageRouting?: 'redirect_to' | 'redistribute'
  lifecycleRule?: string
  targetingRule?: string
}

export interface EnemyDefenseState {
  /** no incoming HP damage lands */
  invulnerable?: boolean
  /** incoming HP damage is scaled to this fraction (0..1) */
  partial?: number
  /** no toughness damage / Weakness Break */
  toughnessImmune?: boolean
  /** Action Delay no-ops */
  delayImmune?: boolean
  /** debuff-buff and control-DoT application no-ops */
  controlImmune?: boolean
  /** an HP shield absorbed before HP damage lands */
  shield?: number
  /** §57 linked entities + §58 damage routing */
  links?: EnemyLinkDef[]
}

export interface EnemyDefenseRuntime {
  defense: EnemyDefenseState
  shield: number
  links: EnemyLinkDef[]
  barrierPending?: boolean
}

const DEFENSES = ENEMY_MECHANIC_REGISTRY.defenses

export function registerEnemyDefense(name: string, d: EnemyDefenseState): void { DEFENSES.set(name, d) }
export function unregisterEnemyDefense(name: string): void { DEFENSES.delete(name) }

/** §41-named spawns (`Boss #2`) resolve against the authored base name */
function authoredDefense(name: string): EnemyDefenseState {
  return DEFENSES.get(name.replace(/\s+#\d+$/, '')) ?? {}
}

export function enemyDefenseOf(u: Unit): EnemyDefenseRuntime {
  const runtime = enemyRuntimeTableOfUnit(u).defenses
  let rt = runtime.get(u)
  if (!rt) {
    const d = authoredDefense(u.name)
    rt = { defense: d, shield: d.shield ?? 0, links: d.links ?? [] }
    runtime.set(u, rt)
  }
  return rt
}

/** wipe the runtime (wave revive): shield accrual must not survive a respawn */
export function resetEnemyDefense(u: Unit): void { enemyRuntimeTableOfUnit(u).defenses.delete(u) }

export function consumeEnemyBarrier(sim: EnemyDefenseHost, unit: Unit, opts?: { dot?: boolean }): void {
  const rt = enemyDefenseOf(unit)
  if (!rt.barrierPending) return
  rt.barrierPending = false
  const b = unit.buffs.find(x => x.id === ENEMY_BARRIER_BUFF_ID && x.barrier === true)
  if (!b) return
  if (opts?.dot && b.barrierIgnoreDot) return
  const stacks = b.stacks ?? 1
  if (stacks > 1) {
    const next = stacks - 1
    if (b.sharedBarrier) {
      for (const u of sim.roster) {
        if (u.side !== unit.side) continue
        const bb = u.buffs.find(x => x.id === b.id && x.barrier === true)
        if (bb) bb.stacks = next
      }
    } else {
      b.stacks = next
    }
    return
  }
  if (b.sharedBarrier) {
    for (const u of [...sim.roster]) {
      if (u.side !== unit.side) continue
      const bb = u.buffs.find(x => x.id === b.id && x.barrier === true)
      if (bb) sim.removeBuff(u, bb.id)
    }
  } else {
    sim.removeBuff(unit, b.id)
  }
}

export function enemyInvulnerable(u: Unit): boolean { return enemyDefenseOf(u).defense.invulnerable === true }
export function enemyToughnessImmune(u: Unit): boolean {
  // §58 profile flag, or a live marker buff (Tacit Teamwork Support "Toughness Protection").
  if (enemyDefenseOf(u).defense.toughnessImmune === true) return true
  return u.buffs.some(b => b.toughnessImmune === true)
}
export function enemyDelayImmune(u: Unit): boolean { return enemyDefenseOf(u).defense.delayImmune === true }
export function enemyControlImmune(u: Unit): boolean { return enemyDefenseOf(u).defense.controlImmune === true }

function resolveLink(sim: EnemyDefenseHost, l: EnemyLinkDef): Unit | undefined {
  const byId = sim.find(l.target)
  if (byId) return byId
  return sim.roster.find(u => u.name === l.target)
}

/** §57/§58 applied amount: how much incoming HP damage actually lands on `unit`'s HP. Emits
 *  HP_INTERCEPT (invulnerable / partial), SHIELD_ABSORBED/SHIELD_BROKEN (shield) and HP_REDIRECT
 *  (redirect_to / redistribute). Default (no profile / no gates): returns `incoming` untouched. */
export function routeEnemyDamage(sim: EnemyDefenseHost, unit: Unit, incoming: number, seen?: Set<Unit>, opts?: { dot?: boolean }): number {
  const rt = enemyDefenseOf(unit)
  const guard = seen ?? new Set<Unit>()
  if (guard.has(unit)) return incoming // §57 cycle guard: a redirect loop collapses on the original target
  guard.add(unit)
  if (rt.defense.invulnerable === true) {
    sim.logger.emit({ type: 'HP_INTERCEPT', target: unit.name, targetId: unit.id, payload: { amount: incoming, remaining: 0, incoming, by: 'defense', reason: 'invulnerable' } })
    return 0
  }
  const barrier = unit.buffs.find(b => b.barrier === true)
  if (barrier && incoming > 0 && !(opts?.dot && barrier.barrierIgnoreDot)) {
    rt.barrierPending = true
    sim.logger.emit({ type: 'HP_INTERCEPT', target: unit.name, targetId: unit.id, payload: { amount: incoming, remaining: 0, incoming, by: 'defense', reason: 'barrier', id: barrier.id, name: barrier.name } })
    return 0
  }
  const routed = routeLinks(sim, unit, rt, guard, incoming, opts)
  if (routed !== undefined) return routed
  let remaining = incoming
  if (rt.shield > 0) {
    const absorb = Math.min(rt.shield, remaining)
    rt.shield -= absorb
    remaining -= absorb
    sim.logger.emit({ type: 'SHIELD_ABSORBED', source: unit.name, target: unit.name, sourceId: unit.id, targetId: unit.id, payload: { amount: absorb, id: 'enemy_shield', name: 'Defense Shield', remaining: rt.shield, stacks: 1, sourceId: unit.id, targetId: unit.id }, provenance: { sourceKind: 'environment' } })
    if (rt.shield <= 0) {
      sim.log(`${unit.name} Defense Shield broken`)
      sim.logger.emit({ type: 'SHIELD_BROKEN', source: unit.name, target: unit.name, sourceId: unit.id, targetId: unit.id, payload: { id: 'enemy_shield', name: 'Defense Shield', stacks: 1, sourceId: unit.id, targetId: unit.id }, provenance: { sourceKind: 'environment' } })
    }
  }
  if (rt.defense.partial !== undefined) {
    const keep = Math.floor(remaining * rt.defense.partial)
    const absorbed = remaining - keep
    if (absorbed > 0) {
      sim.logger.emit({ type: 'HP_INTERCEPT', target: unit.name, targetId: unit.id, payload: { amount: absorbed, remaining: keep, incoming, by: 'defense', reason: 'partial' } })
    }
    remaining = keep
  }
  return remaining
}

/** returns 0 when the link set absorbed the hit (target takes none); undefined when nothing routes */
function routeLinks(sim: EnemyDefenseHost, from: Unit, rt: EnemyDefenseRuntime, guard: Set<Unit>, incoming: number, opts?: { dot?: boolean }): number | undefined {
  const routed = rt.links.filter(l => l.damageRouting)
  if (!routed.length) return undefined
  const recv = routed
    .map(l => resolveLink(sim, l))
    .filter((u): u is Unit => !!u && !u.dead && !guard.has(u))
  if (!recv.length) return undefined
  if (routed[0]!.damageRouting === 'redirect_to') {
    const r = recv[0]!
    const applied = applyRouted(sim, r, incoming, guard, opts)
    emitRedirect(sim, from, routed[0]!, [r], [applied], incoming, 'redirect_to')
    return 0
  }
  const split = Math.floor(incoming / recv.length)
  const applied: number[] = []
  let rem = incoming
  for (const r of recv) {
    const amt = applyRouted(sim, r, Math.min(rem, split), guard, opts)
    applied.push(amt)
    rem -= split
  }
  emitRedirect(sim, from, routed[0]!, recv, applied, incoming, 'redistribute')
  return 0
}

function applyRouted(sim: EnemyDefenseHost, r: Unit, amount: number, guard: Set<Unit>, opts?: { dot?: boolean }): number {
  const applied = routeEnemyDamage(sim, r, amount, guard, opts)
  consumeEnemyBarrier(sim, r, opts)
  applyHpChange(r, -applied, 'redirect')
  sim.mechanics.syncSharedHp(r, -applied)
  if (r.side === 'enemy' && (r.elationDebt ?? 0) > 0 && r.hp > 0) sim.claimElationDebt(r)
  return applied
}

function emitRedirect(sim: EnemyDefenseHost, from: Unit, link: EnemyLinkDef, recv: Unit[], applied: number[], incoming: number, kind: 'redirect_to' | 'redistribute'): void {
  for (let i = 0; i < recv.length; i++) {
    sim.logger.emit({
      type: 'HP_REDIRECT', source: `${link.relationship}`, target: recv[i]!.name, sourceId: from.id,
      targetId: recv[i]!.id,
      payload: { amount: kind === 'redirect_to' ? incoming : Math.floor(incoming / recv.length), incoming, by: kind, to: recv[i]!.name, applied: applied[i] },
    })
  }
}