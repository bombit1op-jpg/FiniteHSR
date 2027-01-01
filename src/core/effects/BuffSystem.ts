import { isTrueSummon, type Unit } from '../entities/Unit'
import type { Buff } from './Buff'
import type { BuffHost } from '../battle/Capabilities'
import type { BuffLogEntry } from '../battle/BattleState'
import { buffSum, eff, isDebuff } from '../combat/StatResolver'
import { rescaleAvBySpeed } from '../timeline/Timeline'
import type { EventType } from '../battlelog'

/** Buff + debuff ownership: the one application path and the one countdown path.
 *
 *  Debuffs are not a separate system — they are the same `Buff` record tagged by `isDebuff(b)`,
 *  which only changes the emitted event group (`DEBUFF_*` vs `BUFF_*`) and is consulted in
 *  `StatResolver.eff` when aggregating mods. A `DebuffSystem` would be a one-method alias. */
export class BuffSystem {
  /** Re-entry guard: while an add/expire for one unit+buff is running (including its hook
   *  fan-out), a nested operation on the same pair is ignored instead of recursing/corrupting. */
  private readonly activeOps = new Set<string>()
  constructor(private s: BuffHost) {}

  private withReentryGuard(key: string, fn: () => void): void {
    if (this.activeOps.has(key)) return
    this.activeOps.add(key)
    try { fn() } finally { this.activeOps.delete(key) }
  }

  private speedRelevant(b: Buff): boolean {
    return b.mods.some(m => m.stat === 'spdPct' || m.stat === 'spdFlat' || m.stat === 'spdDown')
  }

  private rescaleSpeed(u: Unit, spdBefore?: number): void {
    if (spdBefore === undefined || this.s.inBattleStart) return
    rescaleAvBySpeed(u, spdBefore, eff(u).spd)
  }

  /** apply a buff: stack it if it already has a cap, refresh it if the id repeats, otherwise add.
   *  Shield amplification from the provider's gear and the Self-Enshrouded 4pc bonus live here
   *  because they can only be resolved once we know a NEW shield is being handed out. */
  add(u: Unit, b: Buff): void {
    this.withReentryGuard(`add:${u.id}:${b.id}`, () => this.addInner(u, b))
  }

  private addInner(u: Unit, b: Buff): void {
    if ((isTrueSummon(u) || u.kind === 'timer') && b.shield !== undefined) return
    // §58 control-immune: the debuff never lands (buffs for allies pass through — the profile is
    // enemy-only). No DEBUFF_APPLIED, one NOTE so the immunity is observable. Data-driven: only
    // enemies with a registered `controlImmune` profile are affected; everything else is untouched.
    // §58 control-immune: enemy profiles plus any unit carrying a full controlRes buff (Robin •
    // Summeretto's "Fever" immunity for herself and the Summer Songbirds).
    if (isDebuff(b) && (this.s.mechanics.controlImmune(u) || buffSum(u.buffs, 'controlRes') >= 0.999)) {
      // `log` already emits the NOTE event; a second emit made the immunity show twice.
      this.s.log(`${u.name} is immune to ${b.name} (control-immune)`)
      return
    }
    const spdBefore = this.speedRelevant(b) ? eff(u).spd : undefined
    const sourceId = b.sourceId ?? b.appliedById
    b.sourceId = sourceId
    b.appliedById = b.appliedById ?? sourceId
    const rec = (stacks: number, turns?: number, stored: Buff = b): void => {
      const e: BuffLogEntry = {
        unitName: u.name, av: this.s.avElapsed, id: stored.id, name: stored.name,
        turns: turns ?? stored.turns, maxStacks: stored.maxStacks, stacks,
        shield: stored.shield, mods: stored.mods,
        sourceId: stored.sourceId, appliedById: stored.appliedById,
      }
      this.s.state.appendBuffLog(e)
    }
    const ex = u.buffs.find(x => x.id === b.id)
    const deb = isDebuff(b)
    const grp = deb ? 'DEBUFF' : 'BUFF'
    const emit = (kind: 'APPLIED' | 'STACKED' | 'REFRESHED'): void => {
      const cur = u.buffs.find(x => x.id === b.id)
      const stored = cur ?? b
      const src = stored.sourceId ? this.s.find(stored.sourceId) : undefined
      this.s.logger.emit({
        type: `${grp}_${kind}` as EventType, source: src?.name, target: u.name, sourceId: stored.sourceId, targetId: u.id,
        payload: { id: stored.id, name: stored.name, stacks: stored.stacks ?? 1, maxStacks: stored.maxStacks, turns: stored.turns, shield: stored.shield, mods: stored.mods, debuff: deb, sourceId: stored.sourceId, appliedById: stored.appliedById },
        provenance: stored.provenance,
      })
      // spec §6 step 6 "Выполнить onApply", paired with the emit above. Hands over the STORED
      // record (`cur`), not the incoming spec: on the stacked/refreshed paths that is the one
      // carrying the post-application stacks/turns a reacting hook needs. Re-entry on the same
      // unit+buff is suppressed by activeOps.
      this.s.events.fireBuffApplied(u, cur ?? b, src)
    }
    const carry = (ex: Buff): void => {
      if (b.appliedById !== undefined) ex.appliedById = b.appliedById
      if (b.sourceId !== undefined) ex.sourceId = b.sourceId
      if (b.provenance !== undefined) ex.provenance = b.provenance
      if (b.debuff !== undefined) ex.debuff = b.debuff
      if (b.tickOnSource !== undefined) ex.tickOnSource = b.tickOnSource
      if (b.unremovable !== undefined) ex.unremovable = b.unremovable
      if (b.barrier !== undefined) ex.barrier = b.barrier
      if (b.maxStacks !== undefined) ex.maxStacks = b.maxStacks
      if (b.healAttackerOnHit !== undefined) ex.healAttackerOnHit = b.healAttackerOnHit
    }
    const amplifyShield = (): void => {
      if (b.shield === undefined || !b.sourceId) return
      const provider = this.s.gearMap.get(b.sourceId)
      if (provider && provider.shieldMult > 0) b.shield = Math.round(b.shield * (1 + provider.shieldMult))
      if (provider?.relicSets4?.some(s => s.id === 'self_enshrouded')) {
        this.add(u, { id: 'se_cd', name: 'Enshrouded CRIT DMG', mods: [{ stat: 'critDmg', value: 0.15 }], turns: b.turns ?? 1 })
      }
      const prov = this.s.find(b.sourceId)
      if (prov) provider?.cone?.onShieldProvide?.(this.s.kitApi, prov, u, provider.coneSi)
    }
    const emitShieldApplied = (stored: Buff): void => {
      this.s.logger.emit({
        type: 'SHIELD_APPLIED', source: stored.sourceId ? this.s.find(stored.sourceId)?.name : undefined,
        target: u.name, sourceId: stored.sourceId, targetId: u.id,
        payload: { amount: stored.shield, id: stored.id, name: stored.name, sourceId: stored.sourceId, appliedById: stored.appliedById, targetId: u.id },
      })
    }
    if (ex && b.maxStacks) {
      ex.stacks = Math.min(b.maxStacks, (ex.stacks ?? 1) + 1)
      ex.turns = b.turns
      if (b.mods.length) ex.mods = b.mods.map(m => ({ ...m }))
      carry(ex)
      this.rescaleSpeed(u, spdBefore)
      rec(ex.stacks, ex.turns, ex)
      emit('STACKED')
      return
    }
    if (ex) {
      ex.turns = b.turns ?? ex.turns
      if (b.mods.length) ex.mods = b.mods.map(m => ({ ...m }))
      carry(ex)
      if (b.shield !== undefined) {
        amplifyShield()
        ex.shield = b.shield
        this.s.events.fireAllyShield(u, ex.shield, b.sourceId ? this.s.find(b.sourceId) : undefined)
      }
      this.rescaleSpeed(u, spdBefore)
      rec(ex.stacks ?? 1, ex.turns, ex)
      emit('REFRESHED')
      if (b.shield !== undefined) emitShieldApplied(ex)
      return
    }
    amplifyShield()
    u.buffs.push({ ...b, mods: b.mods.map(m => ({ ...m })) })
    this.rescaleSpeed(u, spdBefore)
    if (b.shield !== undefined) this.s.events.fireAllyShield(u, b.shield, b.sourceId ? this.s.find(b.sourceId) : undefined)
    rec(b.stacks ?? 1)
    emit('APPLIED')
    if (b.shield !== undefined) emitShieldApplied(b)
  }

  /** the one countdown path: tick every timed buff, fire onBuffExpire as each ends, return the count
   *  decremented. endTick uses it for turn-end ticks; units that never take a turn (event-driven
   *  memosprites like Little Ica, whose Continuous Effects tick per her own ability) reuse it too. */
  expire(u: Unit, by = 1): number {
    let ticked = 0
    for (const b of [...u.buffs]) {
      if (b.turns === undefined || b.turns === Infinity) continue
      // tickOnSource buffs run on the SOURCE's clock — endTick's source pass owns them, so
      // ticking them here too would count every holder's turn as well (half the stated duration)
      if (b.tickOnSource) continue
      ticked += this.expireOne(u, b, by)
    }
    return ticked
  }

  expireOnSource(source: Unit, by = 1): number {
    let ticked = 0
    for (const holder of [...this.s.roster]) {
      if (holder.dead || holder === source) continue
      for (const b of [...holder.buffs]) {
        if (!b.tickOnSource || b.sourceId !== source.id) continue
        if (b.turns === undefined || b.turns === Infinity) continue
        ticked += this.expireOne(holder, b, by)
      }
    }
    return ticked
  }

  private expireOne(u: Unit, b: Buff, by: number): number {
    const key = `expire:${u.id}:${b.id}`
    if (this.activeOps.has(key)) return 0
    this.activeOps.add(key)
    try { return this.expireOneInner(u, b, by) } finally { this.activeOps.delete(key) }
  }

  private expireOneInner(u: Unit, b: Buff, by: number): number {
    const spdBefore = this.speedRelevant(b) ? eff(u).spd : undefined
    b.turns! -= by
    if (b.turns! > 0) return 1
    if (spdBefore !== undefined) {
      const live = u.buffs
      u.buffs = live.filter(x => x !== b)
      this.rescaleSpeed(u, spdBefore)
      u.buffs = live
    }
    this.s.events.fireBuffExpire(u, b)
    const src = b.sourceId ? this.s.find(b.sourceId)?.name : undefined
    this.s.logger.emit({ type: `${isDebuff(b) ? 'DEBUFF_EXPIRED' : 'BUFF_EXPIRED'}` as EventType, source: src, target: u.name, sourceId: b.sourceId, targetId: u.id, payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, targetId: u.id }, provenance: b.provenance })
    const i = u.buffs.indexOf(b)
    if (i >= 0) u.buffs.splice(i, 1)
    return 1
  }
}
