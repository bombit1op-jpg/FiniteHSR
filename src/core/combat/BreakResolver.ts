import type { Elem, Unit } from '../entities/Unit'
import type { DoT } from '../effects/Buff'
import { computeBreakDamage } from './DamageCalculator'
import { buffSum, debuffResMult, eff, effectHitRateOf, effectResOf, stdMultipliers, type DebuffCategory } from './StatResolver'
import { levelMultiplier } from './LevelMultiplier'
import { applyHpDamage } from './HpChange'
import type { BreakHost } from '../battle/Capabilities'
import type { DamagePipeline } from './DamagePipeline'
import { ToughnessBars } from './ToughnessBars'
import type { BreakPolicy } from './ToughnessBars'

/** Break resolution: the toughness state machine and everything it triggers.
 *
 *  Split out of DamagePipeline, which keeps attack sequencing only. The order rule is the whole
 *  point of this file: a hit that zeroes toughness and its Break DMG BOTH resolve while the enemy
 *  is still intact (x0.9), and `broken` is set only afterwards (transcript "Techniques are
 *  Cursed"). `gearHitMods` / `ironCavPen` stay on DamagePipeline - they are per-hit gear
 *  conditionals, not break rules - so this class holds a reference to the pipeline. */
export class BreakResolver {
  readonly bars: ToughnessBars
  constructor(private s: BreakHost, private dmg: DamagePipeline) {
    this.bars = new ToughnessBars(this.s.kitApi, this)
  }
  applyToughness(attacker: Unit, target: Unit, elem: Elem, toughDmg: number, wbeBonus: number, pierceRatio?: number): void {
    this.applyToughnessCore(attacker, target, elem, toughDmg, wbeBonus, pierceRatio, true)
  }
  /** Fixed Toughness Reduction: ignores Weakness Type/WBE and never counts as the attack's Toughness Reduction. */
  applyFixedToughness(attacker: Unit, target: Unit, elem: Elem, toughDmg: number): void {
    this.applyToughnessCore(attacker, target, elem, toughDmg, 0, 1, false)
  }
  /** Toughness Protection state: remember the attack's would-be Toughness Reduction for Zone/Super
   *  Break conversion without touching the protected bar. */
  noteImmuneToughness(_attacker: Unit, target: Unit, elem: Elem, toughDmg: number, wbeBonus: number, pierceRatio?: number): void {
    if (toughDmg <= 0) return
    const wbe = Math.min(3, 1 + wbeBonus)
    const weak = target.weaknesses.includes(elem)
    const red = weak ? toughDmg * wbe : pierceRatio !== undefined ? toughDmg * wbe * pierceRatio : 0
    if (red <= 0) return
    this.s.state.noteAttackBrokenBefore(target.id, target.broken)
    this.s.state.addAttackToughRed(red)
    this.s.state.recordAttackTough(target.id, red)
  }
  private applyToughnessCore(attacker: Unit, target: Unit, elem: Elem, toughDmg: number, wbeBonus: number, pierceRatio: number | undefined, countAttack: boolean): void {
    const wbe = Math.min(3, 1 + wbeBonus)
    if (countAttack) this.s.state.noteAttackBrokenBefore(target.id, target.broken)
    if (target.broken) {
      // Already Broken: no main-bar Toughness left. Super Break conversion uses the attack's full
      // Toughness Reduction (WBE applied, ignoring Weakness Type); actual main-bar removal stays 0
      // (Xueyi Karma = real removal only). Exo-Toughness bars drain by the same toughness-equivalent.
      const effective = toughDmg * wbe
      if (effective > 0 && countAttack) {
        this.s.state.addAttackToughRed(effective)
        this.s.state.recordAttackTough(target.id, effective)
      }
      // Enemy "Exo-Toughness": the temporary bar drains with any Type of attack regardless of Weakness.
      if (target.exoToughness && effective > 0) {
        const before = target.exoToughness.current
        target.exoToughness.current = Math.max(0, before - effective)
        this.s.logger.emit({ type: 'TOUGHNESS_DAMAGE', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: elem, payload: { amount: before - target.exoToughness.current, before, after: target.exoToughness.current, exo: true } })
        this.s.log(`${target.name}: Exo-Toughness ${before} → ${target.exoToughness.current}`)
        if (target.exoToughness.current <= 0) {
          target.exoToughness = undefined
          this.s.rt(target).exoConsumed = true
          this.fullBreak(attacker, target, elem, 'Exo-Toughness Break')
          this.s.log(`${target.name}: Exo-Toughness removed after the second Break`)
        }
      }
      // Source-bound exo bars (Fugue Cloudflame) also ignore Weakness Type.
      if (toughDmg > 0) this.bars.consume(attacker, target, elem, effective)
      return
    }
    const weak = target.weaknesses.includes(elem)
    let red: number
    if (weak) red = toughDmg * wbe
    else if (pierceRatio !== undefined) red = toughDmg * wbe * pierceRatio
    else return
    const before = target.toughness
    target.toughness -= red
    const actual = before - target.toughness
    this.s.state.addToughRed(actual)
    if (countAttack) {
      this.s.state.addAttackToughRed(actual)
      this.s.state.recordAttackTough(target.id, actual)
    }
    this.s.logger.emit({ type: 'TOUGHNESS_DAMAGE', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: elem, payload: { amount: before - target.toughness, before, after: Math.max(0, target.toughness), wbe, pierceRatio, weak } })
if (target.toughness <= 0) {
      target.toughness = 0
      if (this.policyFor(target) === 'damage-only') {
        // intrinsic multi-layer, non-last bar: damage-only Break. The layer empties into Break DMG on
        // the still-intact target (x0.9) but the enemy is NOT broken — no delay, no elemental break
        // debuff, no `broken`, no break triggers. The next bar becomes current. Overflow past the bar
        // boundary in one hit is dropped (no carry postulate — revisit with canon on carry/multi-hop).
        const pen = this.dmg.ironCavPen(attacker, false)
        const bhm = this.dmg.gearHitMods(attacker, target, 'break')
        if (pen) this.s.addBuff(target, { id: '_ic', name: 'Iron Cavalry Break pen', mods: [{ stat: 'defIgnore', value: pen }], turns: Infinity })
        if (bhm.tgt.length) this.s.addBuff(target, { id: '_gearhm', name: 'Gear hit mods', mods: bhm.tgt, turns: Infinity })
        const bdmg = computeBreakDamage({ attacker, target, elem, kind: 'break' })
        if (bhm.tgt.length) this.s.removeBuff(target, '_gearhm')
        if (pen) this.s.removeBuff(target, '_ic')
        this.applyTargetBreak(attacker, target, bdmg, 'Weakness Break', 'break')
        if (target.dead) return
        const bars = target.toughnessBars!
        const next = (target.toughBarIndex ?? 0) + 1
        target.toughBarIndex = next
        target.maxToughness = bars[next]!
        target.toughness = bars[next]!
        this.s.log(`>> ${target.name} toughness bar ${next}/${bars.length} depleted (not Weakness Broken) — Break DMG ${bdmg}`)
        this.s.logger.emit({ type: 'TOUGHNESS_BAR_DEPLETED', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: elem, payload: { bar: next, bars: bars.length, maxToughness: bars[next]!, breakDamage: bdmg, hpAfter: target.hp } })
        if (target.side === 'enemy') this.s.mechanics.onToughnessBarDepleted(target, elem, next, bars.length)
        return
      }
      this.fullBreak(attacker, target, elem, 'Weakness Break')
    }
  }

  /** the break policy of the current (intrinsic) bar: every layer but the last is a damage-only
   *  break; only the last layer (and scalar toughness) ends in a full Weakness Break. */
  private policyFor(target: Unit): BreakPolicy {
    const bars = target.toughnessBars
    if (bars && (target.toughBarIndex ?? 0) < bars.length - 1) return 'damage-only'
    return 'full-break'
  }

  /** unified "a bar empties → full Weakness Break" consequence path. Shared by the enemy's last
   *  intrinsic bar and by exo bars (re-Break): the breaking hit and Break DMG both resolve while the
   *  enemy is still intact (x0.9) and `broken` is set only afterwards; a re-Break on an already
   *  broken target runs the same delay / break debuff / break hooks at full damage (×1.0 brokenM). */
  fullBreak(attacker: Unit, target: Unit, elem: Elem, label: string): number {
    const pen = this.dmg.ironCavPen(attacker, false)
    const bhm = this.dmg.gearHitMods(attacker, target, 'break')
    if (pen) this.s.addBuff(target, { id: '_ic', name: 'Iron Cavalry Break pen', mods: [{ stat: 'defIgnore', value: pen }], turns: Infinity })
    if (bhm.tgt.length) this.s.addBuff(target, { id: '_gearhm', name: 'Gear hit mods', mods: bhm.tgt, turns: Infinity })
    const bdmg = computeBreakDamage({ attacker, target, elem, kind: 'break' })
    if (bhm.tgt.length) this.s.removeBuff(target, '_gearhm')
    if (pen) this.s.removeBuff(target, '_ic')
    const hpRes = applyHpDamage(target, bdmg, 'break')
    this.s.mechanics.syncSharedHp(target, -hpRes.hpLoss, attacker)
    this.s.account(attacker, label, bdmg, 'break', elem)
    this.s.log(`>> ${target.name} WEAKNESS BROKEN — Break DMG ${bdmg}`)
    this.s.logger.emit({ type: 'WEAKNESS_BREAK', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: elem, payload: { breakDamage: bdmg, hpAfter: target.hp, toughness: 0 } })
    this.s.logger.emit({ type: 'BREAK_DAMAGE', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: elem, payload: { amount: bdmg, hpAfter: target.hp, be: eff(attacker).be, kind: 'break' } })
    target.broken = true
    if (target.side === 'enemy') this.s.mechanics.resetActionOrder(target)
    this.s.delay(target, 0.25)
    this.applyBreakDebuff(attacker, target, elem)
    if (target.side === 'enemy') {
      this.s.mechanics.onBreak(target, elem)
      for (const ally of this.s.allies(target.side)) {
        if (ally.dead || ally === target) continue
        this.s.mechanics.onAllyBreak(ally, target, elem)
      }
    }
    if (target.side === 'enemy' && target.exoToughnessPct !== undefined && !this.s.rt(target).exoConsumed && !target.exoToughness) {
      const max = Math.max(1, Math.round(target.maxToughness * target.exoToughnessPct))
      target.exoToughness = { current: max, max }
      this.s.logger.emit({ type: 'TOUGHNESS_BAR_DEPLETED', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: elem, payload: { exo: true, maxToughness: max, breakDamage: bdmg } })
      this.s.log(`${target.name}: Exo-Toughness bar added (${max})`)
    }
    if (attacker.side === 'ally' && attacker.kind === 'char') this.s.fireBreak(attacker, target, bdmg)
    if (target.side === 'ally') this.s.gainEnergy(target, 10)
    if (target.side === 'enemy' && (target.elationDebt ?? 0) > 0) this.s.claimElationDebt(target)
    if (target.hp <= 0) this.s.kill(attacker, target)
    return bdmg
  }

  applyBreakDebuff(source: Unit, target: Unit, elem: Elem): void {
    const be = eff(source).be
    const debuffKind: DebuffCategory =
      elem === 'Physical' ? 'Bleed' :
      elem === 'Fire' ? 'Burn' :
      elem === 'Ice' ? 'Freeze' :
      elem === 'Lightning' ? 'Shock' :
      elem === 'Wind' ? 'WindShear' :
      elem === 'Quantum' ? 'Entanglement' : 'Imprisonment'
    const mk = (kind: DoT['kind'], extra?: Partial<DoT>): DoT =>
      Object.assign({ kind, elem, turns: 2, baseDmg: 0, sourceUnit: source, sourceBe: be, noDmgBoost: true }, extra) as DoT
    const apply = (): void => {
      switch (elem) {
        case 'Physical': this.s.applyDot(target, mk('Bleed')); break
        case 'Fire': this.s.applyDot(target, mk('Burn')); break
        case 'Ice': this.s.applyDot(target, mk('Freeze', { turns: 1 })); break
        case 'Lightning': this.s.applyDot(target, mk('Shock')); break
        case 'Wind': {
          this.s.applyOrRefreshDot(target, {
            kind: 'WindShear', elem: 'Wind', turns: 2, baseDmg: 0, stacks: 3,
            sourceUnit: source, sourceBe: be, noDmgBoost: true,
            baseMode: 'keep', turnsMode: 'replace', stackAdd: 3, stackCap: 5, preserveSource: true,
          })
          break
        }
        case 'Quantum': {
          this.s.delay(target, 0.20 * (1 + be))
          this.s.applyOrRefreshDot(target, {
            kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: 0, stacks: 1,
            sourceUnit: source, sourceBe: be, noDmgBoost: true,
            baseMode: 'keep', turnsMode: 'replace', stackAdd: 1, stackCap: 5, preserveSource: true,
          })
          break
        }
        case 'Imaginary':
          this.s.delay(target, 0.30 * (1 + be))
          this.s.applyDot(target, mk('Imprisonment', { turns: 1 }))
          this.s.addBuff(target, { id: 'imprisonSpd', name: 'Imprisoned SPD-10%', mods: [{ stat: 'spdDown', value: 0.1 }] })
          break
      }
      this.s.log(`${target.name} afflicted by ${elem} break debuff`)
    }
    const chance = 1.5 * (1 + effectHitRateOf(source)) * (1 - effectResOf(target)) * debuffResMult(target, debuffKind)
    if (chance >= 1) apply()
    else this.s.applyDebuff(source, target, 1.5, () => apply(), `${elem} Weakness Break debuff`, debuffKind)
    const g = this.s.gearMap.get(source.id)
    g?.cone?.onAfterBreak?.(this.s.kitApi, source, target, g.coneSi)
    g?.relicSets4?.forEach(s => s.onAfterBreak?.(this.s.kitApi, source, target))
  }

  superBreak(attacker: Unit, target: Unit, toughnessReduced: number, abilityMult: number): void {
    if (toughnessReduced <= 0) return
    const pen = this.dmg.ironCavPen(attacker, true)
    const bhm = this.dmg.gearHitMods(attacker, target, 'break')
    if (pen) this.s.addBuff(target, { id: '_ic', name: 'Iron Cavalry Super Break pen', mods: [{ stat: 'defIgnore', value: pen }], turns: Infinity })
    if (bhm.tgt.length) this.s.addBuff(target, { id: '_gearhm', name: 'Gear hit mods', mods: bhm.tgt, turns: Infinity })
    const breakInc = buffSum(attacker.buffs, 'boost:break')
    const brokenM = target.maxToughness > 0 ? (target.broken ? 1.0 : 0.9) : 1.0
    const sb = Math.floor(
      (toughnessReduced / 10) *
      levelMultiplier(attacker.base.level) *
      abilityMult * (1 + eff(attacker).be) *
      (1 + breakInc) *
      stdMultipliers(attacker, target, attacker.elem, 'break') *
      brokenM *
      (1 + buffSum(attacker.buffs, 'finalDmgBoost')),
    )
    if (bhm.tgt.length) this.s.removeBuff(target, '_gearhm')
    if (pen) this.s.removeBuff(target, '_ic')
    const hpRes = applyHpDamage(target, sb, 'break')
    this.s.mechanics.syncSharedHp(target, -hpRes.hpLoss, attacker)
    this.s.account(attacker, 'Super Break', sb, 'superbreak', attacker.elem)
    this.s.log(`${attacker.name} SUPER BREAK → ${target.name}: ${sb}`)
    this.s.logger.emit({ type: 'SUPERBREAK', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: attacker.elem, payload: { amount: sb, toughnessReduced, abilityMult, hpAfter: target.hp } })
    if (target.side === 'enemy' && (target.elationDebt ?? 0) > 0) this.s.claimElationDebt(target)
    if (target.hp <= 0) this.s.kill(attacker, target)
  }

  applyTargetBreak(attacker: Unit, target: Unit, amount: number, label: string, bucket = 'break'): number {
    if (amount <= 0 || target.dead) return 0
    const hpRes = applyHpDamage(target, amount, 'break')
    this.s.mechanics.syncSharedHp(target, -hpRes.hpLoss, attacker)
    this.s.account(attacker, label, amount, bucket, attacker.elem)
    this.s.log(`${attacker.name} ${label} → ${target.name}: ${amount}`)
    this.s.logger.emit({ type: 'BREAK_DAMAGE', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, element: attacker.elem, payload: { amount, label, bucket, hpAfter: target.hp } })
    if (target.side === 'enemy' && (target.elationDebt ?? 0) > 0) this.s.claimElationDebt(target)
    if (target.hp <= 0) this.s.kill(attacker, target)
    return amount
  }

  /** refill after Weakness Break recovery — the full multi-layer stack (all bars back, current = first),
   *  not just the bar that broke. Single-bar enemies keep their scalar max. Exo bars (source-bound
   *  secondary bars) refill to full too: recovery restores them whether they were drained partly or fully. */
  refillToughness(u: Unit, fireRecoverHooks = true): void {
    const bars = u.toughnessBars
    if (bars && bars.length) {
      u.toughBarIndex = 0
      u.maxToughness = bars[0]!
      u.toughness = bars[0]!
    } else {
      u.toughness = u.maxToughness
    }
    this.bars.resetTarget(u)
    if (u.side === 'enemy') {
      // Exo-Toughness restored to full when recovering from Weakness Break (even if depleted/partial).
      if (u.exoToughnessPct !== undefined) {
        const max = Math.max(1, Math.round(u.maxToughness * u.exoToughnessPct))
        u.exoToughness = { current: max, max }
        delete this.s.rt(u).exoConsumed
      }
      if (fireRecoverHooks) {
        this.s.mechanics.onRecover(u)
        for (const ally of this.s.allies(u.side)) {
          if (ally.dead || ally === u) continue
          this.s.mechanics.onAllyRecover(ally, u)
        }
      }
    }
  }
}
