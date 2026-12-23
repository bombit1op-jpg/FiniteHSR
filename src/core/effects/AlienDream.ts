import type { Unit } from '../entities/Unit'
import type { Buff } from '../effects/Buff'
import type { SimApi } from '../kit'

export const ALIEN_DREAM_ID = 'alien_dream'
export const ALIEN_DREAM_NAME = 'Alien Dream'
/** Attacker marker: its attacks do not wake a target from Alien Dream (Silent Night). */
export const ALIEN_DREAM_NO_WAKE = 'alien_dream_no_wake'

export interface AlienDreamSpec {
  healPct: number
  vuln: number
  turns?: number
  chance?: number
  abilityId?: string
  abilityName?: string
}

export function alienDreamOf(u: Unit): Buff | undefined {
  return u.buffs.find(b => b.id === ALIEN_DREAM_ID)
}

export function applyAlienDream(sim: SimApi, source: Unit, target: Unit, spec: AlienDreamSpec): void {
  if (target.dead) return
  const turns = spec.turns ?? 2
  const provenance = {
    sourceKind: 'enemyAbility' as const,
    ...(spec.abilityId ? { abilityId: spec.abilityId } : {}),
    ...(spec.abilityName ? { abilityName: spec.abilityName } : {}),
    triggeredByUnitId: source.id,
    triggeredByUnitName: source.name,
  }
  sim.applyDebuff(source, target, spec.chance ?? 1, () => {
    target.buffs = target.buffs.filter(b => b.id !== ALIEN_DREAM_ID)
    sim.addBuff(target, {
      id: ALIEN_DREAM_ID,
      name: ALIEN_DREAM_NAME,
      mods: [{ stat: 'vulnAll', value: spec.vuln }],
      turns,
      debuff: true,
      payload: spec.healPct,
      sourceId: source.id,
      appliedById: source.id,
      provenance,
    })
    sim.logger.emit({
      type: 'CONTROL_APPLIED',
      source: source.name,
      target: target.name,
      sourceId: source.id,
      targetId: target.id,
      payload: { id: ALIEN_DREAM_ID, name: ALIEN_DREAM_NAME, kind: ALIEN_DREAM_NAME, turns, healPct: spec.healPct, dmgTaken: spec.vuln, sourceId: source.id, appliedById: source.id, targetId: target.id },
      provenance,
    })
    sim.log(`.. ${target.name} enters Alien Dream (${source.name})`)
  }, ALIEN_DREAM_NAME, 'Control')
}

export function tickAlienDream(sim: SimApi, u: Unit): boolean {
  const b = alienDreamOf(u)
  if (!b) return false
  const source = sim.units().find(x => x.id === b.sourceId)
  const healPct = typeof b.payload === 'number' ? b.payload : 0
  if (healPct > 0) sim.heal(u, u.maxHp * healPct, source)
  const turns = b.turns ?? 1
  sim.logger.emit({
    type: 'ACTION_SKIPPED',
    target: u.name,
    targetId: u.id,
    payload: { reason: 'alien_dream', action: 'turn', turns, sourceId: b.sourceId, healPct },
    provenance: b.provenance,
  })
  sim.log(`.. ${u.name} cannot act — Alien Dream`)
  b.turns = turns - 1
  if (b.turns <= 0) expireAlienDream(sim, u, b, 'turns_elapsed')
  return true
}

export function expireAlienDream(sim: SimApi, u: Unit, b: Buff, reason: 'turns_elapsed'): void {
  if (!u.buffs.includes(b)) return
  u.buffs = u.buffs.filter(x => x !== b)
  sim.fireBuffExpire(u, b)
  const source = sim.units().find(x => x.id === b.sourceId)
  const payload = { id: b.id, name: b.name, stacks: b.stacks ?? 1, turns: b.turns, sourceId: b.sourceId, appliedById: b.appliedById, targetId: u.id, reason }
  sim.logger.emit({ type: 'DEBUFF_EXPIRED', source: source?.name, target: u.name, sourceId: b.sourceId, targetId: u.id, payload, provenance: b.provenance })
  sim.logger.emit({ type: 'CONTROL_EXPIRED', source: source?.name, target: u.name, sourceId: b.sourceId, targetId: u.id, payload, provenance: b.provenance })
  sim.log(`.. ${u.name} recovered from Alien Dream`)
}

export function dispelAlienDreamOnHit(sim: SimApi, attacker: Unit, target: Unit): boolean {
  const b = alienDreamOf(target)
  if (!b || target.dead) return false
  if (attacker.buffs.some(x => x.id === ALIEN_DREAM_NO_WAKE)) return false
  target.buffs = target.buffs.filter(x => x !== b)
  sim.logger.emit({
    type: 'DISPELLED',
    source: attacker.name,
    target: target.name,
    sourceId: b.sourceId ?? attacker.id,
    targetId: target.id,
    payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, turns: b.turns, sourceId: b.sourceId, appliedById: b.appliedById, dispelledBy: attacker.id, dispelledByName: attacker.name, reason: 'attacked', targetId: target.id },
    provenance: b.provenance,
  })
  sim.log(`.. ${target.name} awakened from Alien Dream by ${attacker.name}`)
  return true
}
