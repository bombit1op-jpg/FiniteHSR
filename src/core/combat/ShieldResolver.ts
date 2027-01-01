import type { Unit } from '../entities/Unit'
import type { ShieldHost } from '../battle/Capabilities'

/** The one character-shield hull (`reference/docs/combat_mechanics/Shield.md`: a shield is "a buff
 *  applied to characters that will absorb DMG taken in place of HP"; a leftover overflow "will be
 *  dealt to the character").
 *
 *  Every HP-reducing path that lands on a character routes its incoming damage through here first, so
 *  a shield behaves identically whether the damage came from an enemy basic attack (TurnManager.enemyHit),
 *  a data-driven enemy ability / counter through the hit pipeline (DamagePipeline.hitDigitInner), a
 *  DoT / Entanglement tick, or Elation chip damage. Before this hull the absorption lived ONLY inside
 *  the bespoke enemyHit path, so every other ally-damage source leaked straight through the shield.
 *
 *  Shields do not stack: effective value is the highest standing shield, every shield absorbs the
 *  full incoming hit simultaneously, and only damage past the highest value reaches HP. A lower
 *  shield can break in the background while a higher one survives; an emptied shield is removed
 *  (SHIELD_BROKEN). Enemy units keep their own §58 defense shield (enemy/defense.ts::routeEnemyDamage) —
 *  this hull is for character shields. Returns the damage left to land on HP. */
export function absorbWithShields(s: ShieldHost, target: Unit, incoming: number, reportedIncoming = incoming): number {
  const shields = target.buffs.filter(b => b.shield !== undefined)
  if (!shields.length) return incoming
  // old enemyHit quirk: a zero hit reports one standing shield and leaves values untouched
  if (incoming <= 0) {
    const b = shields[0]!
    const srcName = b.sourceId ? s.find(b.sourceId)?.name : undefined
    s.logger.emit({ type: 'SHIELD_ABSORBED', source: srcName, target: target.name, sourceId: b.sourceId, targetId: target.id, payload: { id: b.id, name: b.name, amount: 0, remaining: b.shield, incoming: reportedIncoming, sourceId: b.sourceId, appliedById: b.appliedById, targetId: target.id } })
    return incoming
  }
  const effective = Math.max(...shields.map(b => b.shield ?? 0))
  const overflow = Math.max(0, incoming - effective)
  for (const b of shields) {
    const abs = Math.min(Math.max(0, b.shield ?? 0), incoming)
    b.shield = (b.shield ?? 0) - abs
    const srcName = b.sourceId ? s.find(b.sourceId)?.name : undefined
    s.logger.emit({ type: 'SHIELD_ABSORBED', source: srcName, target: target.name, sourceId: b.sourceId, targetId: target.id, payload: { id: b.id, name: b.name, amount: abs, remaining: b.shield, incoming: reportedIncoming, sourceId: b.sourceId, appliedById: b.appliedById, targetId: target.id } })
    if (b.shield <= 0) {
      s.logger.emit({ type: 'SHIELD_BROKEN', source: srcName, target: target.name, sourceId: b.sourceId, targetId: target.id, payload: { id: b.id, name: b.name, absorbed: abs, sourceId: b.sourceId, appliedById: b.appliedById, targetId: target.id } })
      s.removeBuff(target, b.id)
    }
  }
  return overflow
}
