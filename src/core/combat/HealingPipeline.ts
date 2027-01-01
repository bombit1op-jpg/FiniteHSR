import { isMemosprite, isTrueSummon, type Unit } from '../entities/Unit'
import { buffSum } from './StatResolver'
import { dispelBlackTideOnFullHp } from './BlackTide'
import type { HealingHost } from '../battle/Capabilities'

/** Healing: the one application path (68 call sites reach it through `Simulator.heal`).
 *
 *  Owns the OHB/IHB multipliers and caps the restore at MaxHP, so `HEAL_APPLIED.amount` is always
 *  the HP actually restored — kits that feed on "healing done" (Hyacine tally, Robin Summeretto
 *  Vibes, Castorice Contained Dark Tide) read that number, not the requested one. */
export class HealingPipeline {
  constructor(private s: HealingHost) {}

  /** Outgoing-Healing Boost of `healer`, honoring per-mod ability gates. Cornucopia's OHB counts
   *  only while the heal originates from a Skill or Ultimate (`pressedAbility` is set across the
   *  healer's own action); all ungated OHB sources sum as before. */
  private ohb(healer: Unit): number {
    const ability = this.s.pressedAbility(healer.id)
    const own = healer.buffs
    const owner = isTrueSummon(healer) ? this.s.find(String(this.s.rt(healer).ownerId ?? '')) : undefined
    if (owner) healer.buffs = [...own, ...owner.buffs]
    try {
      let v = 0
      for (const b of healer.buffs) {
        const st = b.stacks ?? 1
        for (const m of b.mods) {
          if (m.stat !== 'outHeal') continue
          if (m.whenAbility && (!ability || !m.whenAbility.includes(ability))) continue
          v += m.value * st
        }
      }
      return v
    } finally {
      if (owner) healer.buffs = own
    }
  }

  apply(u: Unit, amount: number, src?: Unit): number {
    if (isTrueSummon(u) || u.kind === 'timer') return 0
    const healer = src ?? this.s.currentActor
    // Healing Boost Multiplier = 1 + OHB_Healer + IHB_Target − IHR_Target (canon formula, hsr-data
    // combat_mechanics.json "Healing"). OHB and IHB stack ADDITIVELY, not multiplicatively; the
    // target-side Anti-Heal (Incoming Healing Reduction) is folded into `inHeal` as a negative
    // value (signed IHB keeps the simple 1+IHB−IHR). Floor at 0: a 100%+ anti-heal nullifies
    // healing but never converts it into damage.
    const ihb = buffSum(u.buffs, 'inHeal')
    const ohb = healer && healer.side === 'ally' && healer.kind !== 'timer' ? this.ohb(healer) : 0
    const mult = Math.max(0, 1 + ihb + ohb)
    // Maximum Restorable HP cap (Conquered: −50%): healing never raises HP above this pool.
    const restorablePct = Math.max(0, Math.min(1, 1 + buffSum(u.buffs, 'maxRestorablePct')))
    const healCap = Math.max(0, Math.floor(u.maxHp * restorablePct))
    const before = u.hp
    const requested = Math.round(amount * mult)
    this.s.logger.emit({ type: 'HEAL_CALCULATED', source: healer?.name, target: u.name, sourceId: healer?.id, targetId: u.id, payload: { base: Math.round(amount), requested, mult, ohb, ihb } })
    // "Overloadable": healing restores the HP Overload pool before it restores HP.
    let overloadRestored = 0
    let toHp = requested
    if (u.overload !== undefined && u.overload > 0) {
      overloadRestored = Math.min(u.overload, requested)
      u.overload -= overloadRestored
      toHp -= overloadRestored
    }
    u.hp = Math.min(healCap, u.hp + toHp)
    const applied = u.hp - before
    if (u.sharedHp) this.s.mechanics.syncSharedHp(u, applied, healer)
    if (u.hp > before) this.s.events.fireAllyHeal(u, applied, healer)
    this.s.logger.emit({ type: 'HEAL_APPLIED', source: healer?.name, target: u.name, sourceId: healer?.id, targetId: u.id, payload: { amount: applied, requested, applied, hp: u.hp, maxHp: u.maxHp, ohb, ihb, ...(u.overload !== undefined ? { overloadRestored, overload: u.overload } : {}) } })
    dispelBlackTideOnFullHp(this.s, u)
    this.s.corrosion.onHeal(u, healer)
    if (this.s.hasBuff(u, 'indulging_slumber') && u.hp >= Math.ceil(u.maxHp * 0.5)) {
      this.s.removeBuff(u, 'indulging_slumber')
    }
    // the acting ally healed someone else -> fire their gear hook (Goddess Gentle Rain)
    if (healer && healer.side === 'ally' && healer !== u) {
      const gearOwner = isMemosprite(healer)
        ? this.s.find(String(this.s.rt(healer).ownerId ?? '')) ?? healer
        : healer
      if (gearOwner.kind === 'char')
        this.s.gearMap.get(gearOwner.id)?.relicSets4?.forEach(s => s.onAllyHeal?.(this.s, gearOwner))
    }
    return Math.max(0, requested - applied)
  }
}
