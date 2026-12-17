import type { Unit } from '../entities/Unit'
import type { Simulator } from '../simulator'
import { buffVal } from './StatResolver'
import { archerOnSpChange } from '../kits/archer'
import { rinOnSpChange } from '../kits/rin'
import { redHerringOnSpSpend } from '../kits/sparkle'
import { mishaOnSpSpend } from '../kits/misha'
import { dhilOnSpSpend } from '../kits/destruction'
import { swOnSpSpend } from '../kits/silver_wolf_lv999'
import { gloryOnSpSpend } from './Glory'

/** Team resources: shared SP pool, per-turn SP counters, Energy regen.
 *  Extracted from Simulator (TODO L86 ResourceManager); Simulator keeps thin
 *  `sp`/`gainSp`/`spendSp`/`gainEnergy`/`gainEnergyFlat` delegates so the
 *  800+ call sites stay untouched. */
export class ResourceSystem {
  /** shared SP pool (start 3, cap = sim.maxSp) */
  pool = 3
  /** SP spent by the acting character within their current turn */
  spThisTurn = 0
  /** true once the acting char's turn has crossed >=4 SP (team SP-gate cones, once per turn) */
  spHigh = false

  constructor(private s: Simulator) {}

  sp(): number { return this.pool }

  gain(n: number): void {
    if (!Number.isFinite(n) || n <= 0) return
    const before = this.pool
    this.pool = Math.max(0, Math.min(this.s.maxSp, this.pool + n))
    const gained = this.pool - before
    if (gained <= 0) return
    if (this.s.logger.on) this.s.logger.emit({ type: 'SP_GAIN', source: this.s.currentActor?.name, sourceId: this.s.currentActor?.id, payload: { n: gained, total: this.pool } })
    // Archer A3 Guardian: allies gained SP → if pool ≥ 4, Archer CRIT DMG +120% 1t
    archerOnSpChange(this.s)
    // Rin talent: SP recovered → ally CRIT DMG + CD buff 2t, Rin +7 Energy per point
    rinOnSpChange(this.s, true, gained)
  }

  spend(n: number): boolean {
    if (!Number.isFinite(n) || n <= 0 || this.pool < n) return false
    this.pool -= n
    if (this.s.logger.on) this.s.logger.emit({ type: 'SP_LOSS', source: this.s.currentActor?.name, sourceId: this.s.currentActor?.id, payload: { n, total: this.pool } })
    this.s.markSpSpentThisAction()
    this.onSpSpent(n)
    dhilOnSpSpend(this.s, n)
    return true
  }

  /** enemy drain: clamp to available SP and emit SP_LOSS without ally-spend hooks */
  drain(n: number): void {
    if (!Number.isFinite(n) || n <= 0) return
    const amount = Math.min(this.pool, n)
    if (amount <= 0) return
    this.pool -= amount
    if (this.s.logger.on) this.s.logger.emit({ type: 'SP_LOSS', source: this.s.currentActor?.name, sourceId: this.s.currentActor?.id, payload: { n: amount, total: this.pool } })
  }

  /** Alternative-resource spend (Sparxie Thrill / DHIL Squama): observable as SP consumption
   *  without touching the shared pool. Payload keeps only a string marker so the numeric
   *  fingerprint used by verification goldens stays intact. */
  spendEquivalentSp(n: number, resource: string): boolean {
    if (!Number.isFinite(n) || n <= 0) return false
    if (this.s.logger.on) this.s.logger.emit({ type: 'SP_LOSS', source: this.s.currentActor?.name, sourceId: this.s.currentActor?.id, payload: { n, total: this.pool, equivalent: resource } })
    this.s.markSpSpentThisAction()
    this.onSpSpent(n)
    dhilOnSpSpend(this.s, n)
    return true
  }

  private onSpSpent(n: number): void {
    this.spThisTurn += n
    gloryOnSpSpend(this.s, n)
    if (this.s.currentActor?.side === 'ally' && this.s.currentActor.kind === 'char') {
      const g = this.s.gearMap.get(this.s.currentActor.id)
      g?.planar?.onSpSpend?.(this.s, this.s.currentActor, this.spThisTurn)
      g?.cone?.onSpSpend?.(this.s, this.s.currentActor, this.spThisTurn, g.coneSi)
      // team SP-gate (Flickering Stars Radiant Crown): once per turn when >=4 SP spent
      if (this.spThisTurn >= 4 && !this.spHigh) {
        this.spHigh = true
        for (const a of this.s.roster) {
          if (a.dead || a.side !== 'ally' || a.kind !== 'char') continue
          const ag = this.s.gearMap.get(a.id)
          ag?.cone?.onTurnSpHigh?.(this.s, a, this.spThisTurn, ag.coneSi)
        }
      }
    }
    // Sparkle talent: each SP spent grants a Figment stack; A4 threshold still checks once
    redHerringOnSpSpend(this.s, n)
    // Misha talent: every SP spent adds a hit and Energy
    mishaOnSpSpend(this.s, n)
    // Rin talent: SP consumed → ally CRIT DMG + CD buff 2t, Rin +1 Gem per point
    rinOnSpChange(this.s, false, n)
    // Silver Wolf LV.999: SP spent inside her Zone may trigger Top Loot Box, 1 roll per point
    swOnSpSpend(this.s, n)
  }

  /** ERR from buffs multiplies flat regen */
  gainEnergy(u: Unit, base: number, reason?: string): void {
    if (u.maxEnergy <= 0) {
      // Energy-less kits still SEE the regen effect (Phainon A2 → +1 Coreflame); the normal
      // onAllyEnergy hook is skipped because there is no bar to fill.
      const kit = u.kitId ? this.s.kits.get(u.kitId) : undefined
      kit?.onEnergyRegenReceived?.(this.s, u, base, this.s.rt(u))
      return
    }
    const err = buffVal(u, 'err')
    const amount = base * (1 + err)
    const wasFull = u.energy >= u.maxEnergy
    const before = u.energy
    u.energy = Math.min(u.maxEnergy, u.energy + amount)
    const gained = u.energy - before
    this.bankOverflow(u, Math.max(0, amount - gained))
    if (this.s.logger.on && u.energy > before) {
      this.s.logger.emit({ type: 'ENERGY_GAIN', source: this.s.currentActor?.name ?? u.name, target: u.name, sourceId: this.s.currentActor?.id ?? u.id, targetId: u.id, payload: { n: gained, total: u.energy, max: u.maxEnergy, err, ...(reason ? { reason } : {}) } })
      if (!wasFull && u.energy >= u.maxEnergy) this.s.logger.emit({ type: 'ENERGY_FULL', source: this.s.currentActor?.name ?? u.name, target: u.name, sourceId: this.s.currentActor?.id ?? u.id, targetId: u.id })
    }
    if (!wasFull && u.energy >= u.maxEnergy && this.s.turns.departedUlt(u)) this.s.immediateTurn(u)
    if (u.side === 'ally' && u.kind === 'char') {
      for (const listener of this.s.kitListeners()) {
        const kit = this.s.kits.get(listener.kitId!)
        kit?.onAllyEnergy?.(this.s, u, amount, gained, this.s.rt(listener))
      }
    }
  }

  /** flat energy regen — NOT multiplied by ERR (light cones / sets / wave-start / techniques) */
  gainEnergyFlat(u: Unit, base: number): void {
    if (u.maxEnergy <= 0) {
      // Energy-less kits still SEE trace/gear Energy Regeneration (Phainon A2 → +1 Coreflame).
      const kit = u.kitId ? this.s.kits.get(u.kitId) : undefined
      kit?.onEnergyRegenReceived?.(this.s, u, base, this.s.rt(u))
      return
    }
    const amount = base
    const wasFull = u.energy >= u.maxEnergy
    const before = u.energy
    u.energy = Math.min(u.maxEnergy, u.energy + amount)
    const gained = u.energy - before
    this.bankOverflow(u, Math.max(0, amount - gained))
    if (this.s.logger.on && u.energy > before) {
      this.s.logger.emit({ type: 'ENERGY_GAIN', source: this.s.currentActor?.name ?? u.name, target: u.name, sourceId: this.s.currentActor?.id ?? u.id, targetId: u.id, payload: { n: gained, total: u.energy, max: u.maxEnergy, err: 0, flat: true } })
      if (!wasFull && u.energy >= u.maxEnergy) this.s.logger.emit({ type: 'ENERGY_FULL', source: this.s.currentActor?.name ?? u.name, target: u.name, sourceId: this.s.currentActor?.id ?? u.id, targetId: u.id })
    }
    if (!wasFull && u.energy >= u.maxEnergy && this.s.turns.departedUlt(u)) this.s.immediateTurn(u)
    if (u.side === 'ally' && u.kind === 'char') {
      for (const listener of this.s.kitListeners()) {
        const kit = this.s.kits.get(listener.kitId!)
        kit?.onAllyEnergy?.(this.s, u, amount, gained, this.s.rt(listener))
      }
    }
  }

  /** Current banked overflow Energy for kits with an overflow trace. */
  energyOverflow(u: Unit): number {
    return Number(this.s.rt(u).energyOverflow ?? 0) || 0
  }

  private overflowCap(u: Unit): number {
    const kit = u.kitId ? this.s.kits.get(u.kitId) : undefined
    const capDef = kit?.energyOverflowCap
    if (!capDef) return 0
    const cap = typeof capDef === 'function' ? capDef(this.s, u, this.s.rt(u)) : capDef
    return Math.max(0, Number(cap) || 0)
  }

  private bankOverflow(u: Unit, excess: number): void {
    if (excess <= 0) return
    const cap = this.overflowCap(u)
    if (cap <= 0) return
    const cur = this.energyOverflow(u)
    const next = Math.min(cap, cur + excess)
    if (next > cur) this.s.rt(u).energyOverflow = next
  }

  /** Raw Energy addition for kit-internal conversions: no ERR, no events, excess banks into overflow. */
  gainEnergyRaw(u: Unit, amount: number): void {
    if (u.maxEnergy <= 0 || amount <= 0) return
    const before = u.energy
    u.energy = Math.min(u.maxEnergy, u.energy + amount)
    this.bankOverflow(u, Math.max(0, amount - (u.energy - before)))
  }

  /** Clear the overflow bank and restore it into Energy (capped); returns the amount restored. */
  restoreEnergyOverflow(u: Unit): number {
    const rt = this.s.rt(u)
    const of = this.energyOverflow(u)
    if (rt.energyOverflow !== undefined) rt.energyOverflow = 0
    if (of <= 0) return 0
    const before = u.energy
    u.energy = Math.min(u.maxEnergy, u.energy + of)
    return u.energy - before
  }

  /** §7 energy drain: remove up to `base` Energy, clamped at 0 (enemy "drain %Max Energy",
   *  canon Mr. Domescreen "Startling Broadcast" −20%). Emits ENERGY_LOSS when any is removed;
   *  no ERR / onAllyEnergy hook (this is a loss, not a regen). */
  loseEnergy(u: Unit, base: number): void {
    if (u.maxEnergy <= 0) return
    const amount = Math.min(base, u.energy)
    if (amount <= 0) return
    u.energy -= amount
    if (this.s.logger.on) this.s.logger.emit({ type: 'ENERGY_LOSS', source: this.s.currentActor?.name ?? u.name, target: u.name, sourceId: this.s.currentActor?.id ?? u.id, targetId: u.id, payload: { amount, energy: u.energy, max: u.maxEnergy, reason: 'drain' } })
  }
}
