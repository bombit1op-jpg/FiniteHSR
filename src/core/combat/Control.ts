import type { Unit } from '../entities/Unit'
import type { Buff } from '../effects/Buff'
import type { DoT } from '../effects/Buff'
import type { ControlHost } from '../battle/Capabilities'

const CC_NAMES = [
  'freeze', 'entanglement', 'imprisonment', 'dominance', 'outrage',
  'strong reverberation', 'alien dream', 'snarelock', 'terrified',
  'action lock', 'happiness puppet', 'grudge ablaze', 'paralysis',
]

const norm = (v: string): string => v.toLowerCase().replace(/[\s_-]+/g, ' ')

/** Control DoT kinds (Freeze / Imprisonment / Entanglement). */
export function isControlDot(d: Pick<DoT, 'kind'>): boolean {
  return d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement'
}

/** A debuff buff that represents Crowd Control (or carries an action lock). */
export function isCrowdControlBuff(b: Pick<Buff, 'id' | 'name' | 'debuff' | 'actionLock'>): boolean {
  return b.actionLock === true || (b.debuff === true && CC_NAMES.some(n => norm(`${b.id} ${b.name}`).includes(n)))
}

/** Shared Crowd Control check: control DoTs plus debuff/action-lock buffs. */
export function isCrowdControlled(u: Unit): boolean {
  if (u.dots.some(isControlDot)) return true
  return u.buffs.some(isCrowdControlBuff)
}

/** "Terror Grip" (Howling Casket "Lupitoxin Synthesis", Hoolay "Decimation of Roaring Storms"):
 *  enters "Terrified" at the start of the **second** turn; attacking the caster once before then
 *  dispels it. It is a delayed control, so it is not written as an action lock at application:
 *  the first owner turn passes normally, the second is consumed by Terrified. */
const TERROR_GRIP = 'terror grip'

export function isTerrorGrip(b: Buff): boolean {
  return norm(`${b.id} ${b.name}`).includes(TERROR_GRIP)
}

/** Turn-start tick for Terror Grip. Called from `turnPrologue` for player characters. */
export function tickTerrorGrip(sim: ControlHost, u: Unit): void {
  const grip = u.buffs.find(b => isTerrorGrip(b))
  if (!grip) return
  const rt = sim.rt(u)
  const seen = ((rt.terrorGripTurns as number) ?? 0) + 1
  rt.terrorGripTurns = seen
  if (seen < 2) {
    sim.log(`.. ${u.name}: Terror Grip tightens — Terrified at the start of the next turn unless the caster is attacked`)
    return
  }
  delete rt.terrorGripTurns
  const src = grip.sourceId ? sim.find(grip.sourceId) : undefined
  sim.removeBuff(u, grip.id)
  sim.logger.emit({ type: 'CONTROL_EXPIRED', source: src?.name, target: u.name, sourceId: grip.sourceId, targetId: u.id, payload: { id: grip.id, name: grip.name, reason: 'converted' } })
  sim.addBuff(u, { id: 'terrified', name: 'Terrified', mods: [], turns: 1, actionLock: true, debuff: true, sourceId: grip.sourceId })
  sim.logger.emit({ type: 'CONTROL_APPLIED', source: src?.name, target: u.name, sourceId: grip.sourceId, targetId: u.id, payload: { id: 'terrified', name: 'Terrified', turns: 1, reason: 'terror_grip' } })
  sim.log(`${u.name}: Terror Grip → Terrified (turn skipped)`)
}

/** Attacking the Terror Grip caster once dispels the grip before it becomes Terrified. */
export function dispelTerrorGripOnAttack(sim: ControlHost, attacker: Unit, caster: Unit): void {
  if (attacker.side !== 'ally' || attacker.kind !== 'char') return
  const grip = attacker.buffs.find(b => isTerrorGrip(b) && b.sourceId === caster.id)
  if (!grip) return
  delete sim.rt(attacker).terrorGripTurns
  sim.removeBuff(attacker, grip.id)
  sim.logger.emit({ type: 'DISPELLED', source: caster.name, target: attacker.name, sourceId: grip.sourceId, targetId: attacker.id, payload: { id: grip.id, name: grip.name, stacks: 1, reason: 'caster_attacked' } })
  sim.log(`${attacker.name}: Terror Grip dispelled by attacking ${caster.name}`)
}
