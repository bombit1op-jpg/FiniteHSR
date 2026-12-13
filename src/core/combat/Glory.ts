import type { Unit } from '../entities/Unit'
import type { Mod } from '../effects/Buff'
import type { SimApi } from '../kit'

/** Tutorial "Glory" (Savage God / The Giver / The Ravaged Unconquerable).
 *
 *  "Glory" is a stacking buff on the player team. Using a Skill or Ultimate adds one stack
 *  (the Ravaged Unconquerable variant instead adds one stack per Skill Point spent). Each stack
 *  buffs the holder — the Savage God family uses +30% DMG / +10% Energy Regeneration Rate per
 *  stack, the Ravaged Unconquerable uses +2% CRIT DMG per stack.
 *
 *  "Titanic Corpus" is the boss-side stack shield: when an attack lands, it loses a number of
 *  stacks equal to the attacker's Glory stacks. Its own consumption lives in `enemy/passive.ts`
 *  (it needs the War Armor constants); this module owns the Glory side. */

export const GLORY = 'glory'
export const GLORY_SP = 'glory_sp'

export interface GloryMods {
  dmgAll?: number
  err?: number
  critDmg?: number
  /** The Ravaged Unconquerable variant: stacks on Skill Point spend instead of Skill/Ult use. */
  perSp?: boolean
}

export function gloryStacks(u: Unit): number {
  const g = u.buffs.find(b => b.id === GLORY || b.id === GLORY_SP)
  return g ? (g.stacks ?? 1) : 0
}

export function applyGlory(sim: SimApi, targets: Unit[], mods: GloryMods): void {
  const id = mods.perSp ? GLORY_SP : GLORY
  const list: Mod[] = []
  if (mods.dmgAll) list.push({ stat: 'dmgAll', value: mods.dmgAll })
  if (mods.err) list.push({ stat: 'err', value: mods.err })
  if (mods.critDmg) list.push({ stat: 'critDmg', value: mods.critDmg })
  for (const t of targets) {
    if (t.dead || t.side !== 'ally' || t.kind !== 'char') continue
    sim.addBuff(t, { id, name: 'Glory', mods: list.map(m => ({ ...m })), turns: Infinity, maxStacks: 99, sourceId: t.id })
  }
}

export function gainGlory(sim: SimApi, u: Unit, n = 1): void {
  const g = u.buffs.find(b => b.id === GLORY)
  if (!g || n <= 0) return
  const before = g.stacks ?? 1
  for (let i = 0; i < n; i++) {
    sim.addBuff(u, { id: GLORY, name: 'Glory', mods: g.mods.map(m => ({ ...m })), turns: Infinity, maxStacks: 99, sourceId: u.id })
  }
  const after = u.buffs.find(b => b.id === GLORY)?.stacks ?? before
  sim.logger.emit({ type: 'STAT_CHANGED', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { stat: 'glory', before, after, gained: after - before } })
  sim.log(`${u.name}: Glory ${before} → ${after}`)
}

/** Skill Point spend hook (The Ravaged Unconquerable: one Glory stack per SP). */
export function gloryOnSpSpend(sim: SimApi, n: number): void {
  if (n <= 0) return
  for (const u of sim.units()) {
    if (u.dead || u.side !== 'ally' || u.kind !== 'char') continue
    const g = u.buffs.find(b => b.id === GLORY_SP)
    if (!g) continue
    const before = g.stacks ?? 1
    for (let i = 0; i < n; i++) {
      sim.addBuff(u, { id: GLORY_SP, name: 'Glory', mods: g.mods.map(m => ({ ...m })), turns: Infinity, maxStacks: 99, sourceId: u.id })
    }
    const after = u.buffs.find(b => b.id === GLORY_SP)?.stacks ?? before
    sim.logger.emit({ type: 'STAT_CHANGED', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { stat: 'glory', before, after, gained: after - before } })
    sim.log(`${u.name}: Glory ${before} → ${after} (Skill Point ${n})`)
  }
}
