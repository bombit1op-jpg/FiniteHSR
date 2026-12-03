import type { Unit } from '../entities/Unit'

const CC_NAMES = [
  'freeze', 'entanglement', 'imprisonment', 'dominance', 'outrage',
  'strong reverberation', 'alien dream', 'snarelock', 'terrified',
  'action lock', 'happiness puppet', 'grudge ablaze',
]

const norm = (v: string): string => v.toLowerCase().replace(/[\s_-]+/g, ' ')

/** Shared Crowd Control check: control DoTs plus debuff/action-lock buffs. */
export function isCrowdControlled(u: Unit): boolean {
  if (u.dots.some(d => d.kind === 'Freeze' || d.kind === 'Entanglement' || d.kind === 'Imprisonment')) return true
  return u.buffs.some(b => b.actionLock === true || (b.debuff === true && CC_NAMES.some(n => norm(`${b.id} ${b.name}`).includes(n))))
}
