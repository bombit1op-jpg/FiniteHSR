import { isFieldUnit, type Unit } from '../entities/Unit'
import { dotDisplayName, type DoT, type Mod } from '../effects/Buff'
import { computeDotDamage } from '../combat/DamageCalculator'
import { buffSum, defMultiplier, eff, isDebuff, mitigationMult, resFactor, runtimeString, vulnMult } from '../combat/StatResolver'
import { levelMultiplier } from '../combat/LevelMultiplier'
import { elationAscended, elationHit, elationParticipantId, isElation, type CBStack } from '../../core/elation'
import { autoDecide, autoPickUlts, autoTargetAction } from '../../core/autoai'
import type { Action, KitDef, KitRuntime } from '../../core/kit'
import type { EnemyExt, Simulator } from '../../core/simulator'
import { aggroWeight } from '../combat/StatResolver'
import { tickOverride } from '../combat/TargetOverride'
import { resolveTargets, type TargetSelection } from '../combat/TargetResolver'
import { abilityAvailable } from '../combat/Availability'
import { absorbWithShields } from '../combat/ShieldResolver'
import { resolveIncoming } from '../combat/IncomingDamage'
import type { EnemyBehavior } from '../enemy/ai'
import type { EnemyAbilityDefinition, EnemyTargetRule } from '../enemy/ability'
import { dispelAlienDreamOnHit, tickAlienDream } from '../effects/AlienDream'
import { isControlDot, isCrowdControlBuff, tickTerrorGrip } from '../combat/Control'
import { tickBlackTideFever } from '../combat/BlackTide'
import { applyHpChange } from '../combat/HpChange'

/** Turn execution: who acts, what they do, and how the turn unwinds. Owns every method that
 *  consumes or mutates the action order (takeTurn/takeTurnI, ult resolution, DoT ticks, end-of-turn
 *  bookkeeping, enemy AI). Simulator keeps the state and the event bus; this class drives them. */
export class TurnManager {
  constructor(private s: Simulator) {}

  async outOfTurnUlts(alive: Unit[], next: Unit): Promise<void> {
    const attempted = new Set<string>()
    for (let round = 0; round < 16; round++) {
      const ready = alive.filter(u => u.kind === 'char' && !u.dead && u.kitId && !attempted.has(u.id) && this.canUltimate(this.s.kits.get(u.kitId)!, u))
      if (!ready.length) return
      const picked = await this.s.io!.pickUlts(ready, this.s.view(next.id))
      if (!picked.length) return
      let firedAny = false
      for (const p of picked) {
        if (p.dead || !this.canUltimate(this.s.kits.get(p.kitId!)!, p)) {
          attempted.add(p.id)
          this.s.logger.emit({ type: 'ACTION_CANCELLED', source: p.name, sourceId: p.id, payload: { reason: p.dead ? 'died' : 'not_ready', action: 'ult_out_of_turn' } })
          continue
        }
        attempted.add(p.id)
        if (this.castUlt(this.s.kits.get(p.kitId!)!, p, this.s.rt(p), true)) firedAny = true
      }
      if (!firedAny) return
    }
  }

  /** Auto-mode ult window: same point as the manual window, no IO. Reloads after every cast so a
   *  newly-ready ally (Ultimate/FUA feeding them the resource) fires in the SAME window. */
  autoOutOfTurnUlts(alive: Unit[], ignoreHold = false): void {
    if (!this.s.roster.some(u => !u.dead && u.side === 'enemy')) return
    const attempted = new Set<string>()
    for (let round = 0; round < 16; round++) {
      const ready = alive.filter(u => {
        if (u.kind !== 'char' || u.dead || !u.kitId || attempted.has(u.id)) return false
        const kit = this.s.kits.get(u.kitId)!
        return this.canUltimate(kit, u) && (ignoreHold || !kit.holdUlt?.(this.s, u, this.s.rt(u)))
      })
      if (!ready.length) return
      let firedAny = false
      for (const p of autoPickUlts(this.s, ready)) {
        if (!this.s.roster.some(u => !u.dead && u.side === 'enemy')) return
        if (p.dead || this.departed(p) || !this.canUltimate(this.s.kits.get(p.kitId!)!, p)) {
          attempted.add(p.id)
          continue
        }
        attempted.add(p.id)
        if (this.castUlt(this.s.kits.get(p.kitId!)!, p, this.s.rt(p), true)) firedAny = true
      }
      if (!firedAny) return
    }
  }

  /** Single Ultimate readiness gate — every activation path (auto-ult, out-of-turnUlts,
   *  departedUlt, activateAllyUlt) routes through it. Default = energy >= maxEnergy; kits with
   *  half-thresholds (Argenti/Yunli/Evanescia), partial gauges (Feixiao) or non-Energy
   *  resources (Castorice Newbud, Phainon Coreflame, Cyrene Recollection, SW LV.999, Acheron
   *  Slashed Dream) declare `KitDef.ultActivation`. */
  canUltimate(kit: KitDef, u: Unit): boolean {
    // §19: an Ultimate suppressed by the unit's current availability mode (e.g. Firefly's Ult
    // during Complete Combustion) is not castable, even at full energy — otherwise the generic
    // ult path would burn the turn on a kit-level no-op.
    if (!abilityAvailable(this.s.availableAbilities(u), 'ult')) return false
    // Zandar "Antinomy": the Ultimate is activated regardless of Energy. Using it costs 50%
    // Max HP (Shield first, non-fatal); letting the debuff expire restores the previous Energy.
    if (u.buffs.some(b => b.id === 'antinomy')) return true
    const act = kit.ultActivation
    if (!act) return u.maxEnergy > 0 && u.energy >= u.maxEnergy
    if (act.kind === 'energy') {
      const at = act.at === 'half' ? u.maxEnergy / 2 : act.at ?? u.maxEnergy
      return u.maxEnergy > 0 && u.energy >= at
    }
    return act.check(this.s, u, this.s.rt(u))
  }

/** A char is off the action order while either (a) an ally 'transformed' unit (Phainon's Khaslana)
 *  is on the field (Ruinous Irontomb) or (b) its own kit parks it there (Moze: "Prey" on the field).
 *  Departed chars stay rooted (no turns, no buff/DoT ticks), are not valid enemy targets, and
 *  re-enter at their SPD position once the state ends. */
  departed(u: Unit): boolean {
    // Summons/memosprites follow their departed owner and leave the field, except Souldragon,
    // which is bound to DHPT's Bondmate and opts in via `actsWhileOwnerDeparted`.
    if (u.side === 'ally' && u.kind === 'summon') {
      const ownerId = this.s.rt(u).ownerId
      const owner = ownerId ? this.s.find(String(ownerId)) : undefined
      if (owner && owner.kind === 'char' && this.departed(owner) && u.actsWhileOwnerDeparted !== true) return true
    }
    if (u.side !== 'ally' || u.kind !== 'char') return false
    if (u.departedFlag) return true
    return this.s.roster.some(v => v !== u && !v.dead && v.side === 'ally' && v.kind === 'transformed')
  }

  /** Departed char whose kit opts into off-order Ult (Moze). Resolves the Ult without a turn:
   *  no turnPrologue (DoT ticks stay frozen), no endTick (buffs/CB keep their counters). */
  departedUlt(u: Unit): boolean {
    if (u.dead || !this.departed(u)) return false
    const kit = u.kitId ? this.s.kits.get(u.kitId) : undefined
    return kit?.ultWhileDeparted === true && this.canUltimate(kit, u)
  }

  takeTurn(u: Unit): void {
    if (u.dead) return
    const prevActive = this.s.activeTurnActor
    this.s.activeTurnActor = u
    try {
      if (this.departed(u)) {
        if (this.departedUlt(u)) { this.castUlt(this.s.kits.get(u.kitId!)!, u, this.s.rt(u), true); return }
        this.s.log(`.. ${u.name} departs — cannot act`)
        this.s.logger.emit({ type: 'ACTION_SKIPPED', target: u.name, targetId: u.id, payload: { reason: 'departed', action: 'turn' } })
        if (u.av <= 0) u.av = this.s.baseAv(u)
        return
      }
const p = this.turnPrologue(u)
      // DPAV metric: divisor = AV at the unit's last actual action (auto-ult counts as the
      // turn's action). Unset for units that never acted (departed/frozen skips).
      u.lastActAv = this.s.totalAv
      if (p === 'done') { this.s.logger.emit({ type: 'ACTION_CANCELLED', target: u.name, targetId: u.id, payload: { reason: 'died_in_prologue', action: 'turn' } }); this.endTick(u); return }
      if (p === 'frozen') return
      this.dispatchTurn(u)
      this.s.drainExtraTurns()
      this.drainEnemyExtraTurns()
      this.drainAhaExtras()
      this.endTick(u)
      this.drainEnemyImmediateTurns()
    } finally {
      this.s.activeTurnActor = prevActive
    }
  }

  /** shared pre-turn resolution: DoTs, Freeze skip, enemy break recovery */
  turnPrologue(u: Unit): 'go' | 'done' | 'frozen' {
    this.s.currentActor = u
    this.s.battleTurn++
    this.s.turnCount.set(u.id, (this.s.turnCount.get(u.id) ?? 0) + 1)
    // per-turn SP spend counter (Tengoku planar gate)
    if (u.side === 'ally' && u.kind === 'char') this.s.res.spThisTurn = 0
    if (u.side === 'ally' && u.kind === 'char') this.s.res.spHigh = false
    // action-target signal resets each turn (ally-target gear gates)
    this.s.lastAbilityTarget = undefined

    // fire kit onTurnStart hook
    const kit = u.kitId ? this.s.kits.get(u.kitId) : undefined
    kit?.onTurnStart?.(this.s, u, this.s.rt(u))
// fire gear onTurnStart hooks (Guard etc.)
    this.s.gearMap.get(u.id)?.relicSets4?.forEach(s => s.onTurnStart?.(this.s, u))
    this.s.gearMap.get(u.id)?.cone?.onTurnStart?.(this.s, u, this.s.gearMap.get(u.id)!.coneSi)

    // fire onAllyTurnStart for other kits when an ally's turn begins
    if (u.side === 'ally' && u.kind === 'char') this.s.fireAllyTurnStart(u)

    if (u.side === 'ally' && u.kind === 'char') tickBlackTideFever(this.s, u)
    if (u.dots.length) this.tickDots(u)
    // A turn-start DoT can kill the unit in the prologue: it must not tick Entanglement, Freeze,
    // or take its action (it already has no HP to act with).
    if (u.dead) return 'done'
    this.tickEntanglement(u)
    if (u.dead) return 'done'

    if (tickAlienDream(this.s, u)) {
      u.av = this.s.baseAv(u) * 0.5
      return 'frozen'
    }

    const frozenAll = u.dots.filter(d => d.kind === 'Freeze')
    if (frozenAll.length) {
      // Freeze is one status: a break debuff (applyBreakDebuff) and a kit freeze can land on the
      // same target in one action, so collapse duplicates into the dot that carries frozen
      // damage (latest applier) — one status = one skipped turn = one frozen-damage tick
      const frozen = frozenAll.filter(d => d.baseDmg > 0).pop() ?? frozenAll[frozenAll.length - 1]
      const dropped = frozenAll.length - 1
      u.dots = u.dots.filter(d => d.kind !== 'Freeze' || d === frozen)
      const droppedDot = dropped > 0 ? frozenAll.find(d => d !== frozen) : undefined
      if (droppedDot) this.s.logger.emit({ type: 'DOT_EXPIRED', source: droppedDot.sourceId ? this.s.find(droppedDot.sourceId)?.name : undefined, target: u.name, sourceId: droppedDot.sourceId, targetId: u.id, payload: { id: droppedDot.kind, name: droppedDot.kind, kind: droppedDot.kind, stacks: droppedDot.stacks ?? 1, sourceId: droppedDot.sourceId, reason: 'merged_duplicate' }, provenance: droppedDot.provenance })
      this.s.log(`.. ${u.name} is Frozen — turn skipped`)
      this.s.fireFrozenTurn(u)
      // Enemy-inflicted Freeze carries its own "Delayed DMG" (Cocolia 150% ATK). Player freezes are
      // paid by the freezer's kit `onFrozenTurn`, which keys on its own source unit, so this
      // central path deliberately only covers enemy sources and never double-counts.
      if (frozen.baseDmg > 0 && frozen.sourceUnit?.side === 'enemy') {
        this.s.hit(frozen.sourceUnit, u, {
          type: 'add', elem: 'Ice', statValue: frozen.baseDmg * (frozen.stacks ?? 1), mult: 1,
          canCrit: false, noDmgBoost: true, defIgnore: frozen.defIgnore, label: 'Frozen Additional DMG', noSeq: true,
        })
      }
      this.s.logger.emit({ type: 'ACTION_SKIPPED', target: u.name, targetId: u.id, payload: { reason: 'frozen', action: 'turn', turns: frozen.turns } })
      if (--frozen.turns <= 0) {
        u.dots = u.dots.filter(d => d.kind !== 'Freeze')
        this.s.logger.emit({ type: 'DOT_EXPIRED', source: frozen.sourceId ? this.s.find(frozen.sourceId)?.name : undefined, target: u.name, sourceId: frozen.sourceId, targetId: u.id, payload: { id: frozen.kind, name: frozen.kind, kind: frozen.kind, stacks: frozen.stacks ?? 1, sourceId: frozen.sourceId, reason: 'turns_elapsed' }, provenance: frozen.provenance })
        this.s.logger.emit({ type: 'CONTROL_EXPIRED', source: frozen.sourceId ? this.s.find(frozen.sourceId)?.name : undefined, target: u.name, sourceId: frozen.sourceId, targetId: u.id, payload: { id: frozen.kind, name: frozen.kind, kind: frozen.kind, stacks: frozen.stacks ?? 1, sourceId: frozen.sourceId, reason: 'turns_elapsed' }, provenance: frozen.provenance })
      }
      u.av = this.s.baseAv(u) * 0.5
      return 'frozen'
    }

    // Action lock (Anaxa Sublimation on targets without Control RES): the turn is consumed and
    // the lock expires at its start. Enemy-turn-start kit hooks still fire so the source kit can
    // restore the temporary state (Sublimation weakness removal).
    // Terror Grip converts to Terrified on the owner's second turn (delayed control), so it is
    // resolved before the lock check to consume that same turn.
    if (u.side === 'ally' && u.kind === 'char') tickTerrorGrip(this.s, u)
    const lock = u.buffs.find(b => b.actionLock === true)
    if (lock) {
      if (u.side === 'enemy') this.fireEnemyTurnStartHooks(u)
      this.s.log(`.. ${u.name} cannot act (${lock.name})`)
      this.s.logger.emit({ type: 'ACTION_SKIPPED', target: u.name, targetId: u.id, payload: { reason: 'action_lock', action: 'turn', id: lock.id, name: lock.name } })
      if (this.s.hasBuff(u, lock.id)) this.s.removeBuff(u, lock.id)
      u.av = this.s.baseAv(u)
      return 'frozen'
    }

    if (u.side === 'enemy' && u.broken) {
      let keepBroken = false
      for (const a of this.s.roster) {
        if (a.dead || a.side !== 'ally' || a.kind !== 'char' || !a.kitId) continue
        if (this.s.kits.get(a.kitId)?.onEnemyBreakRecover?.(this.s, a, u, this.s.rt(a))) keepBroken = true
      }
      if (keepBroken) {
        // Rebloom-style extension: the enemy's recovery attempt is delayed and its turn is used up
        // (canon: "works similarly to the Frozen status effect ... using up the enemy's turn").
        if (u.dead) return 'go'
        u.av = this.s.baseAv(u) + Math.max(0, u.av)
        this.s.log(`.. ${u.name} loses its turn (Weakness Break recovery delayed)`)
        this.s.logger.emit({ type: 'ACTION_SKIPPED', target: u.name, targetId: u.id, payload: { reason: 'break_recovery_delayed', action: 'turn' } })
        return 'frozen'
      }
      u.broken = false
      this.s.refillToughness(u)
      this.s.log(`.. ${u.name} recovered from Weakness Break`)
    }
    return 'go'
  }

  private dispatchTurn(u: Unit): void {
    if (u.kind === 'char') this.charTurn(u)
    else if (u.kind === 'enemy') this.enemyTurn(u, this.s.turnCount.get(u.id)!)
    else if (u.kind === 'summon' || u.kind === 'transformed') this.summonTurn(u)
    else if (u.kind === 'timer') this.timerTurn(u)
    else if (u.kind === 'aha') this.ahaTurn()
  }
  async takeTurnI(u: Unit): Promise<void> {
    if (u.dead) return
    const prevActive = this.s.activeTurnActor
    this.s.activeTurnActor = u
    try {
      if (this.departed(u)) {
        if (this.departedUlt(u)) { this.castUlt(this.s.kits.get(u.kitId!)!, u, this.s.rt(u), true); return }
        this.s.log(`.. ${u.name} departs — cannot act in Khaslana's territory`)
        this.s.logger.emit({ type: 'ACTION_SKIPPED', target: u.name, targetId: u.id, payload: { reason: 'departed', action: 'turn' } })
        if (u.av <= 0) u.av = this.s.baseAv(u)
        return
      }
const p = this.turnPrologue(u)
      // DPAV metric: divisor = AV at the unit's last actual action (auto-ult counts as the
      // turn's action). Unset for units that never acted (departed/frozen skips).
      u.lastActAv = this.s.totalAv
      if (p === 'done') { this.s.logger.emit({ type: 'ACTION_CANCELLED', target: u.name, targetId: u.id, payload: { reason: 'died_in_prologue', action: 'turn' } }); this.endTick(u); return }
      if (p === 'frozen') return
      // nested immediateTurn (Bronya skill) resolves via auto AI — sync kits can't await prompts
      if (u.kind === 'char') await this.charTurnI(u)
      else this.dispatchTurn(u)
      this.s.drainExtraTurns()
      this.drainEnemyExtraTurns()
      this.drainAhaExtras()
      this.endTick(u)
      this.drainEnemyImmediateTurns()
    } finally {
      this.s.activeTurnActor = prevActive
    }
  }

  private async charTurnI(u: Unit): Promise<void> {
    const kit = this.s.kits.get(u.kitId!)!
    const ctx = this.s.rt(u)
    const seq = await this.s.io!.planTurn(u, this.s.view(u.id))
    for (const c of seq) {
      if (u.dead) break
      if (c.kind === 'ult') {
        this.castUlt(kit, u, ctx, false)
        this.drainAhaExtras()
        if (this.consumeEndTurnRequest(u)) break
        continue
      }
      this.s.lastAbilityTarget = undefined
      this.s.performAbility(kit, u, c, ctx)
      if (c.kind === 'skill') this.s.fireGear('onAfterSkill', u, this.skillGearTarget())
      if (this.consumeEndTurnRequest(u)) break
    }
    ctx.inExtraTurn = false
  }

  /** Phainon's Fate: Divine Vessel ends the active ally's turn early after the transformation. */
  private consumeEndTurnRequest(u: Unit): boolean {
    const ctx = this.s.rt(u) as { endTurnRequested?: boolean }
    if (ctx.endTurnRequested !== true) return false
    delete ctx.endTurnRequested
    this.s.log(`${u.name}'s current turn ends (Phainon transformed into Khaslana)`)
    return true
  }

  endTick(u: Unit): void {
    // Morbid Dream traps the character: abilities still resolve, but its durations do not tick.
    const morbidTrapped = u.buffs.some(b => b.id === 'morbid_dream')
    // tickOnSource buffs: duration counts down on the SOURCE's turn end, not the holder's
    // (Robin Pinion's Aria "decreases by 1 at the start of Robin's every turn")
    if (!u.dead && !morbidTrapped) this.s.buffs.expireOnSource(u)
    // end-of-turn hooks: the unit's own kit + gear (Venture Forth Luminflux removal, DH Permanent, Hyacine After Rain)
    if (!u.dead) {
      this.s.kits.get(u.kitId ?? '')?.onTurnEnd?.(this.s, u, this.s.rt(u))
      const eg = this.s.gearMap.get(u.id)
      eg?.cone?.onTurnEnd?.(this.s, u, eg.coneSi)
    }
    this.s.fireAllyActionEnd(u)
    // tick Weakness timers before buff expiry: a buff-expire hook that implants Weakness must not
    // immediately lose a turn of its stated duration.
    if (!morbidTrapped) {
      this.s.expireWeaknesses(u)
      this.s.expireBuffs(u)
    }
    // Certified Banger stacks tick at the end of the HOLDER's own turn (independent durations)
    const cbArr = this.s.rt(u).cbStacks as CBStack[] | undefined
    if (cbArr?.length) {
      const keep: CBStack[] = []
      const spent: number[] = []
      for (const s of cbArr) {
        if (s.turns - 1 > 0) keep.push({ pts: s.pts, turns: s.turns - 1 })
        else spent.push(s.pts)
      }
      this.s.rt(u).cbStacks = keep
      // hooks after the swap, so a listener's own addCb on another unit can't be overwritten
      for (const pts of spent) {
        const raw = `${u.name}'s Certified Banger state expires (${pts} pts)`
        this.s.log(raw)
        this.s.logger.emit({ type: 'RESOURCE_CHANGED', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { resource: 'Certified Banger', action: 'expire', amount: pts, total: this.s.cbOf(u), turns: 0, stacks: (this.s.rt(u).cbStacks as CBStack[]).length }, raw })
        if (u.side !== 'ally' || u.kind !== 'char') continue
        for (const listener of this.s.kitListeners()) {
          const kit = this.s.kits.get(listener.kitId!)
          kit?.onCbEnd?.(this.s, u, pts, this.s.rt(listener))
        }
      }
    }
    if (u.dead) return
    // Khaslana's stance fits N extra turns into ONE inherited-SPD window: the kit sets
    // `avDivisor = N`, so each action lands at baseAv/N (19.65 AV at E0/spd 106).
    if (u.av <= 0) u.av = this.s.baseAv(u) / (Number(this.s.rt(u).avDivisor) || 1)
    // own-turn action advance lands on the NEXT action; kits set this instead of calling
    // sim.advance during their own turn (end-of-turn AV rebase would wipe it).
    const pending = this.s.rt(u).pendingAdvancePct as number | undefined
    if (pending && pending > 0) {
      delete this.s.rt(u).pendingAdvancePct
      this.s.advance(u, pending)
    }
  }

  private tickDots(u: Unit): void {
    const all = [...u.dots]
    const ticks = [
      ...all.filter(d => d.kind !== 'Arcana' && d.kind !== 'Freeze' && d.kind !== 'Imprisonment' && d.kind !== 'Entanglement'),
      ...all.filter(d => d.kind === 'Arcana'), // Arcana last (canon)
    ]
    for (const d of ticks) {
      const dot = d as DoT
      const attacker = this.s.dotSource(dot, u)
      const lvlM = levelMultiplier(attacker.base.level)
      const maxToughM = 0.5 + u.maxToughness / 40
      let base: number
      if (d.kind === 'HastenedDeath') {
        // Pollux talent: non-fatal DoT scaling with the target's current HP percentage.
        base = Math.max(1, Math.round(u.hp * 0.10))
        base = Math.min(base, Math.max(0, u.hp - 1))
      } else if (d.baseDmg) base = d.baseDmg
      else switch (d.kind) {
        case 'Bleed': base = Math.min((u.rank === 'elite' || u.rank === 'boss' ? 0.07 : 0.16) * u.maxHp, 2 * lvlM * maxToughM); break

        case 'Burn': base = lvlM; break
        case 'Shock': base = 2 * lvlM; break
        case 'WindShear': base = lvlM; break
        default: base = d.baseDmg || lvlM
      }
	const dotMult = (attacker.kitId ? this.s.kits.get(attacker.kitId)?.dotDamageMult?.(this.s, attacker, u, dot, this.s.rt(attacker)) : undefined) ?? 1
	const dmg = computeDotDamage(attacker, u, { ...d, baseDmg: base * (d.sourceBe !== undefined ? 1 + d.sourceBe : 1) }, dotMult)
      const applied = resolveIncoming(this.s, u, {
        kind: 'dot', source: attacker, elem: d.elem, base: dmg, label: `DoT ${d.kind}`,
        // DoT ticks keep DOT_TICK as their only damage event
        emitDamage: false,
      })
      const real = applied.applied
      this.s.account(attacker, `DoT ${d.kind}`, real, 'dot', d.elem)
      this.s.log(`${u.name} takes ${real} [DoT ${d.kind}]`)
      this.s.logger.emit({ type: 'DOT_TICK', source: attacker.name, target: u.name, sourceId: attacker.id, targetId: u.id, element: d.elem, payload: { kind: d.kind, name: dotDisplayName(d.kind), amount: real, computed: dmg, stacks: d.stacks ?? 1, hpAfter: applied.hpAfter, intercepted: applied.intercepted }, provenance: d.provenance })
      this.s.fireAllyHpLoss(u, Math.min(real, applied.hpBefore))
      this.s.notifyDoTDamage(attacker, u, d, real, 'tick')
      if (u.side === 'enemy') this.s.mechanics.onDotTaken(u, attacker)
      if (u.side === 'enemy' && (u.elationDebt ?? 0) > 0) this.s.claimElationDebt(u, attacker, 'dot')
      if (u.hp <= 0) { this.s.kill(attacker, u, 'dot'); break }
    }
    u.dots = u.dots.filter(d => {
      if (d.kind === 'Entanglement' || d.kind === 'Freeze') return true
      if (--d.turns > 0) return true
      this.s.logger.emit({ type: 'DOT_EXPIRED', source: d.sourceId ? this.s.find(d.sourceId)?.name : undefined, target: u.name, sourceId: d.sourceId, targetId: u.id, payload: { id: d.kind, name: d.kind, kind: d.kind, stacks: d.stacks ?? 1, sourceId: d.sourceId, reason: 'turns_elapsed' }, provenance: d.provenance })
      return false
    })
    if (!u.dots.some(d => d.kind === 'Imprisonment')) this.s.removeBuff(u, 'imprisonSpd')
  }

  private tickEntanglement(u: Unit): void {
    const ent = u.dots.find(d => d.kind === 'Entanglement') as DoT | undefined
    if (!ent) return
    const attacker = this.s.dotSource(ent, u)
    const stacks = ent.stacks ?? 1
    const lvlM = levelMultiplier(attacker.base.level)
    const maxToughM = 0.5 + u.maxToughness / 40
    // Raw enemy Entanglement carries its own "Delayed DMG Per Stack" (Dawn's Left Hand 50%,
    // Stardevourer Swarm 60% of ATK). Break Entanglement (baseDmg 0) keeps the break formula.
    const rawPerStack = (ent as DoT).baseDmg
    const baseDmg = rawPerStack > 0 ? rawPerStack * stacks : 0.6 * stacks * lvlM * maxToughM
    const be = eff(attacker).be
    // Entanglement is NOT Break DMG and NOT a DoT (docs/combat_mechanics/Toughness.md:84, "Is DoT: No";
    // it is a Quantum Additional DMG instance at the target's turn start). So it must NOT pick up
    // Break-DMG boosts (boost:break — NFF cone, Firefly) or Break-taken debuffs (vulnType:break —
    // Gallagher, Lingsha, Rappa A6) and must NOT be mitigated by DoT-taken debuffs (dotVuln):
    // Frozen/Entanglement Additional DMG from Weakness Break cannot CRIT and ignores DMG Boost:
    // no dmg:<elem>, dmgAll or boost:<type>. Break Effect itself IS part of the 20% delay.
    const boostM = 1
    const defM = defMultiplier(attacker.base.level, u.base.level, u, 0, attacker.buffs)
    const resM = resFactor(u, attacker.buffs, ent.elem)
    const vulnM = vulnMult(u, ent.elem, 'add')
    const mitM = mitigationMult(u, 'add')
    const brokenM = u.maxToughness > 0 ? (u.broken ? 1.0 : 0.9) : 1.0
    const dmg = Math.floor(baseDmg * (1 + be) * boostM * defM * resM * vulnM * mitM * brokenM)
    const applied = resolveIncoming(this.s, u, {
      kind: 'additional', source: attacker, elem: ent.elem, base: dmg,
      label: `Entanglement ×${stacks}`, provenance: ent.provenance,
    })
    this.s.account(attacker, 'Additional DMG Entanglement', applied.applied, 'add', ent.elem)
    this.s.log(`${u.name} takes ${applied.applied} [Entanglement ×${stacks}]`)
    this.s.fireAllyHpLoss(u, Math.min(applied.applied, applied.hpBefore))
    u.dots = u.dots.filter(d => d.kind !== 'Entanglement')
    this.s.logger.emit({ type: 'DOT_EXPIRED', source: ent.sourceId ? this.s.find(ent.sourceId)?.name : undefined, target: u.name, sourceId: ent.sourceId, targetId: u.id, payload: { id: ent.kind, name: ent.kind, kind: ent.kind, stacks, sourceId: ent.sourceId, reason: 'tick_resolved' }, provenance: ent.provenance })
    if (u.side === 'enemy' && (u.elationDebt ?? 0) > 0) this.s.claimElationDebt(u, attacker)
    if (applied.hpAfter <= 0) this.s.kill(attacker, u)
  }

/** full state suffix for turn headers: eff stats + B/D counters + kit runtime + buffs/debuffs/DoTs with name, stacks, turns, source */
  private fmtMods(mods?: Mod[]): string {
    if (!mods?.length) return ''
    return mods.map(m => `${m.stat}=${Math.abs(m.value) >= 1 ? Math.round(m.value) : (m.value * 100).toFixed(1) + '%'}`).join(',')
  }
  private stateSuffix(u: Unit): string {
    const e = eff(u)
    const stats = `ATK:${Math.round(e.atk)} DEF:${Math.round(e.def)} SPD:${e.spd.toFixed(2)} CR:${(e.critRate * 100).toFixed(1)} CD:${(e.critDmg * 100).toFixed(1)} BE:${(e.be * 100).toFixed(1)}`
    const nb = u.buffs.filter(b => !isDebuff(b)).length
    const nd = u.buffs.length - nb
    const parts: string[] = []
    for (const b of u.buffs) {
      const src = b.sourceId ? this.s.roster.find(x => x.id === b.sourceId)?.name ?? b.sourceId : ''
      const st = (b.stacks ?? 1) > 1 ? `×${b.stacks}` : ''
      const tr = b.turns === Infinity || b.turns === undefined ? '' : ` ${b.turns}t`
      const mods = (b.mods?.length ?? 0) ? ` ${this.fmtMods(b.mods)}` : ''
      const sh = b.shield !== undefined ? `|sh${Math.round(b.shield)}` : ''
      parts.push(src ? `${b.name}${st}${tr}${mods}${sh}(${src})` : `${b.name}${st}${tr}${mods}${sh}`)
    }
    for (const d of u.dots) {
      parts.push(`DoT:${d.kind}${(d.stacks ?? 1) > 1 ? `×${d.stacks}` : ''} ${d.turns}t`)
    }
    const rt = runtimeString(this.s.rt(u))
    const joy = isElation(this.s, u) ? ` CB:${this.s.cbOf(u)} P:${this.s.punchline}` : ''
    return ` ${stats} B:${nb} D:${nd}${joy}${rt ? ' R:{' + rt + '}' : ''}${parts.length ? ' | ' + parts.join(', ') : ''}`
  }

  /** "Outrage" forced action: strike a random living ally of the same side, then tick the status. */
  private outragedAction(u: Unit, outrage: { id: string; turns?: number; sourceId?: string }): void {
    this.s.logger.turnStart(u.name, 'attack', { hp: u.hp, maxHp: u.maxHp, outraged: true }, u.id)
    const allies = this.s.allies(u.side).filter(a => a !== u && a.kind === 'char')
    const victim = allies.length ? this.s.rngPick(allies) : undefined
    if (victim) {
      this.s.log(`${u.name} is Outraged — strikes ${victim.name}`)
      this.s.logger.emit({ type: 'TARGET_SELECTED', source: u.name, target: victim.name, sourceId: u.id, targetId: victim.id, payload: { mode: 'outrage', targets: [victim.name], reason: 'outrage' } })
      this.s.hit(u, victim, { type: 'basic', elem: u.elem, mult: 1.0, toughDmg: 0, label: 'Outrage' })
    } else {
      this.s.log(`${u.name} is Outraged — no ally to strike, turn wasted`)
    }
    if ((outrage.turns ?? 1) <= 1) {
      this.s.removeBuff(u, outrage.id)
      this.s.logger.emit({ type: 'CONTROL_EXPIRED', source: outrage.sourceId ? this.s.find(outrage.sourceId)?.name : undefined, target: u.name, sourceId: outrage.sourceId, targetId: u.id, payload: { id: outrage.id, name: 'Outrage', reason: 'turns_elapsed' } })
    } else {
      outrage.turns = (outrage.turns ?? 1) - 1
    }
    this.s.logger.turnEnd(u.name, 'attack', u.id)
  }

  /** the target an ally-targeting Skill actually hit: the ability target the kit recorded via
   *  markAlliedTarget (a single ally char), falling back to the last battle hit (enemy) for
   *  enemy-targeting Skills. lastHitTarget is DamagePipeline's per-hit record and only ever holds
   *  an enemy, so cones gated on "Skill used on an ally char" (A Grounded Ascent, Epoch Etched)
   *  would never fire in real combat without this lookup. */
  private skillGearTarget(): Unit | undefined {
    const t = this.s.lastAbilityTarget
    if (t && t !== 'team') return t
    return this.s.lastHitTarget
  }

  charTurn(u: Unit): void {
    // "Outrage" (Abundant Ebon Deer / Twig of Wintry Wind): the unit acts, but against its own
    // side. It replaces the normal action; the debuff ticks down each such turn.
    const outrage = u.buffs.find(b => b.id === 'outrage')
    if (outrage) {
      this.outragedAction(u, outrage)
      const octx = this.s.rt(u)
      octx.turnIndex = ((octx.turnIndex as number) ?? 0) + 1
      octx.inExtraTurn = false
      return
    }
    const kit = this.s.kits.get(u.kitId!)!
    const ctx = this.s.rt(u)
    const isExtra = !!ctx.inExtraTurn

    const holdUlt = kit.holdUlt ? kit.holdUlt(this.s, u, ctx) : false
    // HSR Ultimate contract: an Ultimate does not replace the unit's normal action. It resolves
    // immediately when ready, then the unit still performs its Basic/Skill for the turn.
    let ultThisTurn = false
    if (this.canUltimate(kit, u) && !isExtra && !holdUlt) {
      ultThisTurn = true
      this.s.logger.turnStart(u.name, 'ultimate', { hp: u.hp, maxHp: u.maxHp, energy: u.energy, maxEnergy: u.maxEnergy, extra: isExtra }, u.id)
      this.s.log(`>>> ${u.name} [ULT] HP:${Math.round(u.hp)}/${u.maxHp} EN:${u.energy.toFixed(2)}/${u.maxEnergy}${this.stateSuffix(u)}`)
      this.castUlt(kit, u, ctx, false)
      this.s.logger.turnEnd(u.name, 'ultimate', u.id)
      this.drainAhaExtras()
      if (this.consumeEndTurnRequest(u)) {
        ctx.inExtraTurn = false
        ctx.turnIndex = ((ctx.turnIndex as number) ?? 0) + 1
        return
      }
      // A transformation Ultimate (Ruinous Irontomb) removes the caster from the order:
      // he must not resolve a normal Phainon Basic/Skill after becoming Khaslana.
      if (this.departed(u)) {
        this.s.log(`.. ${u.name} leaves the action order after the Ultimate`)
        ctx.inExtraTurn = false
        ctx.turnIndex = ((ctx.turnIndex as number) ?? 0) + 1
        return
      }
    }
    if (!u.dead) {
      let chosen = autoDecide(this.s, u, ctx, kit) ?? kit.decide(this.s, u, ctx)
      // An Ultimate already resolved this turn must not be chosen a second time unless the kit
      // explicitly permits it (Cyrene: Verse ◦ Vow ∞ -> immediate Reunion at First Sight).
      if (ultThisTurn && chosen.kind === 'ult' && !kit.allowSecondUlt?.(this.s, u, ctx))
        chosen = { kind: this.s.sp() >= 1 ? 'skill' : 'basic' }
      const targeted = autoTargetAction(this.s, u, chosen)
      // §P4: a granted Assist Skill replaces the actor's own ability for this turn (Himeko • Nova
      // Talent 151004 — an ally may spend its turn using the Assist Skill instead of acting).
      // A provider entering her OWN turn only yields to an explicit Skill maintenance decision
      // (Nova's Skill refreshes Semaphore/Assist uses); when she would Basic, her stronger self
      // Assist branch is used.
      const assist = targeted.kind !== 'ult' ? this.s.events.assistAction(u) : undefined
      const useAssist = assist && (assist.provider.id !== u.id || targeted.kind !== 'skill')
      const action: Action = useAssist ? assist!.action : targeted
      if (action.kind === 'ult') {
        // ready-but-not-auto window (isExtra/holdUlt): decide picked the Ult itself — route
        // through castUlt so ENERGY_LOSS/refund/onAfterUlt/onAllyUlt match the auto path
        this.s.logger.turnStart(u.name, 'ultimate', { hp: u.hp, maxHp: u.maxHp, energy: u.energy, maxEnergy: u.maxEnergy, extra: isExtra }, u.id)
        this.s.log(`>>> ${u.name} [ULT] HP:${Math.round(u.hp)}/${u.maxHp} EN:${u.energy.toFixed(2)}/${u.maxEnergy}${this.stateSuffix(u)}`)
        this.castUlt(kit, u, ctx, false)
        this.s.logger.turnEnd(u.name, 'ultimate', u.id)
        this.drainAhaExtras()
        if (this.departed(u)) {
          this.s.log(`.. ${u.name} leaves the action order after the Ultimate`)
          ctx.inExtraTurn = false
          ctx.turnIndex = ((ctx.turnIndex as number) ?? 0) + 1
          return
        }
        // The Ultimate does not consume the turn: resolve the unit's normal action now.
        let normal = autoDecide(this.s, u, ctx, kit) ?? kit.decide(this.s, u, ctx)
        if (normal.kind === 'ult') normal = { kind: this.s.sp() >= 1 ? 'skill' : 'basic' }
        const normalAction = autoTargetAction(this.s, u, normal)
        const normalLabel = normalAction.kind === 'skill' ? 'SKILL' : normalAction.kind === 'enhance' ? 'ENHANCE' : 'BASIC'
        this.s.logger.turnStart(u.name, normalAction.kind, { hp: u.hp, maxHp: u.maxHp, energy: u.energy, maxEnergy: u.maxEnergy, extra: isExtra, sp: this.s.sp(), ...(normalAction.abilityName ? { abilityName: normalAction.abilityName } : {}), ...(normalAction.abilityId ? { abilityId: normalAction.abilityId } : {}) }, u.id)
        this.s.log(`>>> ${u.name} [${normalLabel}] HP:${Math.round(u.hp)}/${u.maxHp} EN:${u.energy.toFixed(2)}/${u.maxEnergy}${this.stateSuffix(u)}`)
        this.s.performAbility(kit, u, normalAction, ctx)
        if (normalAction.kind === 'skill') this.s.fireGear('onAfterSkill', u, this.skillGearTarget())
        this.s.logger.turnEnd(u.name, normalAction.kind, u.id)
        if (this.consumeEndTurnRequest(u)) {
          ctx.inExtraTurn = false
          ctx.turnIndex = ((ctx.turnIndex as number) ?? 0) + 1
          return
        }
      } else {
        const isAssist = action.kind === 'assist'
        const logKind = isAssist ? 'skill' : action.kind
        const label = isAssist ? 'ASSIST' : action.kind === 'skill' ? 'SKILL' : action.kind === 'enhance' ? 'ENHANCE' : 'BASIC'
        // Assist Skill belongs to the provider (Himeko • Nova) in the combat log; the ally still
        // spends the turn (turn/animation resources remain on `u`).
        const logSource = useAssist ? assist!.provider : u
        this.s.logger.turnStart(logSource.name, logKind, { hp: u.hp, maxHp: u.maxHp, energy: u.energy, maxEnergy: u.maxEnergy, extra: isExtra, sp: this.s.sp(), ...(isAssist ? { abilitySlot: 'skill', assist: true, assistUserId: u.id, assistUserName: u.name } : {}), ...(action.abilityName ? { abilityName: action.abilityName } : {}), ...(action.abilityId ? { abilityId: action.abilityId } : {}) }, logSource.id)
        this.s.log(`>>> ${logSource.name} [${label}] HP:${Math.round(logSource.hp)}/${logSource.maxHp} EN:${logSource.energy.toFixed(2)}/${logSource.maxEnergy}${this.stateSuffix(logSource)}`)
        this.s.performAbility(kit, u, action, ctx)
        if (action.kind === 'skill' || action.kind === 'assist') this.s.fireGear('onAfterSkill', u, this.skillGearTarget())
        this.s.logger.turnEnd(logSource.name, logKind, logSource.id)
        if (this.consumeEndTurnRequest(u)) {
          ctx.inExtraTurn = false
          ctx.turnIndex = ((ctx.turnIndex as number) ?? 0) + 1
          return
        }
      }
    }
    ctx.inExtraTurn = false
    // rotation/phases are indexed by this; extra turns don't advance it
    ctx.turnIndex = ((ctx.turnIndex as number) ?? 0) + 1
  }

  /** resolve one Ultimate; fires gear hooks with the out-of-turn marker (gates advance-forward effects) */
  private castUlt(kit: KitDef, u: Unit, ctx: KitRuntime, outOfTurn: boolean): boolean {
    const before = u.energy
    const overflowBefore = this.s.energyOverflow(u)
    const seqBefore = (ctx.ultCastSeq as number) ?? 0
    const prevActor = this.s.currentActor
    const prevDuringActor = this.s.ultDuringActor
    this.s.currentActor = u
    this.s.ultDuringActor = this.s.activeTurnActor && this.s.activeTurnActor.id !== u.id
      ? this.s.activeTurnActor
      : undefined
    this.s.lastUltOutOfTurn = outOfTurn
    this.s.lastAbilityTarget = undefined

    // Get current combatActionId before creating new context
    const parentActionId = this.s.logger.getActionContext()?.combatActionId

    if (outOfTurn) {
      // Use new independent ID generation for out-of-turn ult
      const ids = this.s.logger.nextActionIds('ultimate', parentActionId)

      this.s.logger.pushActionContext({
        combatActionId: ids.combatActionId,
        attackId: ids.attackId,
        actionId: this.s.logger.actNo,
        actionCategory: 'ultimate',
        parentActionId: ids.parentActionId,
        provenance: { sourceKind: 'ability', abilityName: kit.name, abilitySlot: 'ult', triggeredByUnitId: u.id, triggeredByUnitName: u.name },
        source: u.name,
        sourceId: u.id,
        abilityName: kit.name,
        abilityType: 'ult',
      })
      const ultPayload = { action: 'ultimate', actionKind: 'ultimate', extra: true, hp: u.hp, maxHp: u.maxHp, energy: u.energy, maxEnergy: u.maxEnergy }
      this.s.logger.emit({ type: 'ACTION_START', source: u.name, sourceId: u.id, payload: ultPayload })
      this.s.logger.emit({ type: 'ABILITY_USED', source: u.name, sourceId: u.id, payload: ultPayload })
    }

    try {
      try {
        // "Antinomy": using the Ultimate consumes 50% Max HP (Shield first, never fatal).
        const antinomy = u.buffs.find(b => b.id === 'antinomy')
        if (antinomy) {
          const cost = Math.round(u.maxHp * 0.5)
          const afterShield = absorbWithShields(this.s, u, cost)
          const hpCost = Math.max(0, Math.min(afterShield, u.hp - 1))
          applyHpChange(u, -hpCost, 'cost', { floor: 1 })
          this.s.logger.emit({ type: 'STAT_CHANGED', source: u.name, target: u.name, sourceId: u.id, targetId: u.id, payload: { stat: 'hp', before: u.hp + hpCost, after: u.hp, amount: hpCost, reason: 'antinomy', requested: cost, shielded: cost - afterShield } })
          this.s.log(`${u.name}: Antinomy Ultimate costs ${cost} HP (Shield first) — ${hpCost} HP lost`)
          this.s.removeBuff(u, 'antinomy')
          this.s.logger.emit({ type: 'CONTROL_EXPIRED', target: u.name, targetId: u.id, payload: { id: 'antinomy', name: 'Antinomy', reason: 'ultimate_used' } })
        }
        this.s.performAbility(kit, u, { kind: 'ult' }, ctx)

        // fired = Energy payment, an explicit non-Energy cast marker, or readiness flipping false.
        // ENERGY_LOSS + the sp_base +5 refund follow Energy payment only (`ultConsumption: 'none'`
        // = no refund, canon: the 6 non-Energy kits per Energy.md); hooks fire whenever the cast happened.
        // Keep all of this INSIDE the out-of-turn ult context so heal/buff events fired by ally
        // reactions (HuoHuo Talent on an ally Ultimate) land on the ult card, not the parent action.
        const paid = u.energy < before || this.s.energyOverflow(u) < overflowBefore
        const fired = paid || ((ctx.ultCastSeq as number) ?? 0) > seqBefore
        if (!fired && this.canUltimate(kit, u)) return false
        const paidAmount = kit.energyOverflowCap !== undefined && paid ? before : before - u.energy
        if (paid && kit.ultConsumption !== 'none') this.s.logger.emit({ type: 'ENERGY_LOSS', source: u.name, sourceId: u.id, payload: { amount: Number(paidAmount.toFixed(2)), energy: Number(u.energy.toFixed(2)), reason: 'ult_cost' } })
        if (paid && kit.ultConsumption !== 'none') this.s.gainEnergy(u, 5)
        this.s.fireGear('onAfterUlt', u, this.skillGearTarget(), outOfTurn)
        if (u.side === 'ally' && u.kind === 'char') {
          this.s.fireAllyUlt(u)
          kit.onSelfUlt?.(this.s, u, ctx)
        }
        return true
      } finally {
        this.s.lastUltOutOfTurn = false
        if (outOfTurn) {
          this.s.flushEnemyPhaseTransitions()
          this.s.logger.emit({ type: 'ACTION_END', source: u.name, sourceId: u.id, payload: { action: 'ultimate' } })
          this.s.logger.popActionContext()
        }
      }
    } finally {
      this.s.currentActor = prevActor
      this.s.ultDuringActor = prevDuringActor
      // Out-of-turn Ultimates have no enclosing takeTurn to drain the queue: resolve the
      // fixed-Punchline extra Aha Instant immediately, after the Ultimate's own action closes.
      if (outOfTurn) this.drainAhaExtras()
    }
  }

  /** An ALLY casts its Ultimate out of turn, right now (Cyrene 141503 "activates all teammates'
   *  Ultimate"). Gated on the same readiness the auto-ult uses (`canUltimate` — Energy kits
   *  need a full pool, special-resource kits their own gauge), so a not-ready ally must not be
   *  pushed into a kit whose own check is looser than its cap. `holdUlt` is deliberately
   *  bypassed — it suppresses the automatic ult, not an explicit activation. `currentActor` is
   *  restored so the caster's own ability (still resolving) keeps the actor.
   *  canon does not say whether a NOT-ready ally's ult fires; we require readiness
   *  (sim convention). If the wiki confirms "regardless of energy", drop the gate and give kits
   *  an explicit `forced` flag instead of relying on their own checks. */
  activateAllyUlt(ally: Unit): boolean {
    if (ally.dead || ally.side !== 'ally' || ally.kind !== 'char' || !ally.kitId) return false
    const kit = this.s.kits.get(ally.kitId)
    if (!kit || !this.canUltimate(kit, ally)) return false
    if (this.departed(ally)) return false
    const prevActor = this.s.currentActor
    this.s.currentActor = ally
    this.castUlt(this.s.kits.get(ally.kitId!)!, ally, this.s.rt(ally), true)
    this.s.currentActor = prevActor
    return true
  }

  /** Gear/kit "enemy turn starts" hooks (Anaxa Sublimation expiry, Mortenax-style reaction
   *  systems). Also fired for an action-locked turn that is skipped before dispatch. */
  private fireEnemyTurnStartHooks(e: Unit): void {
    for (const u of this.s.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char') continue
      const cg = this.s.gearMap.get(u.id)
      cg?.cone?.onEnemyTurnStart?.(this.s, u, e, cg.coneSi)
      if (u.kitId) this.s.kits.get(u.kitId)?.onEnemyTurnStart?.(this.s, u, e, this.s.rt(u))
    }
  }

  /** Resolve queued extra Aha Instants without moving Aha's main timeline AV. */
  drainAhaExtras(): void {
    while (this.s.ahaExtraQueue.length) {
      const item = this.s.ahaExtraQueue.shift()!
      const a = this.s.aha
      if (!a || a.dead) continue
      const prev = this.s.ahaFixedP
      this.s.ahaFixedP = item.fixedP
      try {
        this.s.log(`>> Aha gains an extra Aha Instant (fixed Punchline ${item.fixedP})`)
        this.ahaTurn(true)
      } finally {
        this.s.ahaFixedP = prev
      }
    }
  }

  /** Run queued enemy Extra/Immediate Actions.
   *  Immediate Actions run as the boss's full normal turn at the current AV (with its normal
   *  action count, e.g. two actions for a boss) after consuming its old scheduled slot. */
  private drainingEnemyImmediate = false
  drainEnemyImmediateTurns(): void {
    if (this.drainingEnemyImmediate) return
    this.drainingEnemyImmediate = true
    try {
      let guard = 0
      while (this.s.enemyImmediateQueue.length && guard++ < 32) {
        const e = this.s.enemyImmediateQueue.shift()!
        if (e.dead) continue
        e.av = 0
        this.takeTurn(e)
      }
      if (this.s.enemyImmediateQueue.length) {
        this.s.log(`.. enemy Immediate Action queue capped (${this.s.enemyImmediateQueue.length} dropped)`)
        this.s.enemyImmediateQueue.length = 0
      }
    } finally {
      this.drainingEnemyImmediate = false
    }
  }

  /** Run queued enemy Extra/Immediate Actions after the current action, without consuming AV.
   *  Depth guard keeps a mis-authored self-loop (e.g. an unconditional "act again") finite. */
  drainEnemyExtraTurns(): void {
    let guard = 0
    while (this.s.enemyExtraQueue.length && guard++ < 32) {
      const e = this.s.enemyExtraQueue.shift()!
      if (e.dead) continue
      this.s.log(`>> ${e.name} acts again [Extra Action]`)
      this.s.logger.emit({
        type: 'EXTRA_TURN', source: e.name, target: e.name, sourceId: e.id, targetId: e.id,
        payload: { extra: true, action: 'enemy_extra_action' },
      })
      this.enemyTurn(e, this.s.turnCount.get(e.id) ?? 0, true)
    }
    if (this.s.enemyExtraQueue.length) {
      this.s.log(`.. enemy Extra Action queue capped (${this.s.enemyExtraQueue.length} dropped)`)
      this.s.enemyExtraQueue.length = 0
    }
  }

  enemyTurn(e: Unit, tc: number, extra = false): void {
    // departed chars are off-field (untargetable) — the real "depart" gate: skip them as targets
    // Khaslana IS the field target while the stance is active; only hidden/departed units
    // are filtered out. (The old `kind !== 'transformed'` left enemies with zero targets and
    // skipped their turns, which also stalled Soulscorch's deferred Counter.)
    const targets = this.s.allies('ally').filter(a => isFieldUnit(a) && !this.departed(a) && this.s.sameBattlefield(e, a))
    if (!targets.length) return
    this.fireEnemyTurnStartHooks(e)
    const behavior = this.s.mechanics.behaviorOf(e)
    if (!e.dead) this.s.mechanics.onTurnStart(e)
    // a countdown entity that reached 0 in its own onTurnStart leaves the battle now (Trotter flee) —
    // it must not take its turn afterwards
    if (e.dead) return
    // Elite and boss enemies take two actions per turn (in the game's action order they occupy two
    // slots). Each action is its own ACTION_START/ACTION_END so the combat log renders two cards.
    // Double action applies when the encounter bound an explicit rank (picker/endgame variants);
    // the name-inferred fallback rank used by synthetic test dummies stays single-action.
    const defaultActions = (e as EnemyExt).rankExplicit === true && (e.rank === 'elite' || e.rank === 'boss') ? 2 : 1
    const actions = extra ? 1 : (this.s.mechanics.actionsPerTurnOf(e) ?? defaultActions)
    for (let i = 0; i < actions && !e.dead; i++) {
      const liveTargets = i === 0 ? targets : this.s.allies('ally').filter(a => isFieldUnit(a) && !this.departed(a) && this.s.sameBattlefield(e, a))
      if (!liveTargets.length) break
      const castingBefore = this.s.mechanics.aiRuntimeOf(e).casting
      if (behavior) this.runEnemyBehavior(e, tc, liveTargets, behavior, extra)
      else this.defaultEnemyAttack(e, tc, liveTargets, extra)
      // Charging consumes the rest of the turn (charged attack resolves on the next action).
      if (this.s.mechanics.aiRuntimeOf(e).casting && !castingBefore) break
      // An ability that grants an immediate Extra Action (Bronya's Combat Redeployment) resolves
      // before the same enemy's second action.
      if (i + 1 < actions) this.drainEnemyExtraTurns()
    }
    this.fireEnemyTurnEnd(e)
    if (!e.dead) this.s.mechanics.onTurnEnd(e)
  }

  /** built-in enemy action: single attack each turn, AoE every third turn against 2+ targets */
  private defaultEnemyAttack(e: Unit, tc: number, targets: Unit[], extra = false): void {
    // mint a fresh attack identity: this path bypasses `hit`/DamagePipeline, so without it a
    // once-per-attack gate (Mortenax A1, Jingliu tally) would leak one stale seq across the battle
    this.s.mintEnemyAttack(e)
    const atkPower = (e as EnemyExt).atkPower ?? 800
this.s.log(`>>> ${e.name} [ENEMY] HP:${Math.round(e.hp)}/${e.maxHp} Tough:${Math.round(e.toughness)}/${e.maxToughness}${this.stateSuffix(e)}`)
    this.s.logger.turnStart(e.name, 'attack', { hp: e.hp, maxHp: e.maxHp, toughness: e.toughness, maxToughness: e.maxToughness, turnCount: tc, ...(extra ? { extra: true, actionKind: 'extraTurn' } : {}) }, e.id)
    if (tc % 3 === 0 && targets.length > 1) {
      this.s.log(`${e.name} uses AoE attack`)
      this.emitTargetSelected(e, this.enemyTarget(e, targets, 'aoe'), 'aoe')
      for (const t of [...targets]) this.enemyHit(e, t, atkPower * 0.65)
    } else {
      const sel = this.enemyTarget(e, targets, 'single')
      this.emitTargetSelected(e, sel, sel.rule === 'forced' ? 'forced' : 'single')
      this.enemyHit(e, sel.targets[0]!, atkPower)
    }
    this.s.logger.turnEnd(e.name, 'attack', e.id)
  }

  /** §54 — one enemy turn driven by a declarative behavior: AI picks an ability (or charges a
   *  §55 telegraph), targets resolve by the ability's `targetRule`, effects run through the shared
   *  pipeline. Falls back to the built-in attack when the AI yields nothing. */
  private runEnemyBehavior(e: Unit, tc: number, targets: Unit[], behavior: EnemyBehavior, extra = false): void {
    // §56 phases + §56c reversible states: evaluated before the choice so the gate reflects
    // this turn; state transitions are re-evaluated after the ability resolves.
    const active = this.s.mechanics.turnBehavior(e, tc) ?? behavior
    const action = this.s.mechanics.chooseAction(e, targets.length, active)
    if (!action) { this.defaultEnemyAttack(e, tc, targets, extra); return }
    const ab = action.ability
    this.s.log(`>>> ${e.name} [ENEMY] HP:${Math.round(e.hp)}/${e.maxHp} Tough:${Math.round(e.toughness)}/${e.maxToughness} [${ab.name}]${this.stateSuffix(e)}`)
    this.s.logger.turnStart(e.name, ab.name, { hp: e.hp, maxHp: e.maxHp, toughness: e.toughness, maxToughness: e.maxToughness, turnCount: tc, phase: action.phase, abilityId: ab.id, abilityName: ab.name, ...(extra ? { extra: true, actionKind: 'extraTurn' } : {}) }, e.id)
    if (action.phase === 'charge') {
      this.s.logger.note(`${e.name} is charging ${ab.name}`)
    } else {
      const chosen = this.selectBehaviorTargets(e, targets, ab.targetRule, ab)
      this.s.mechanics.onBeforeAttack(e, ab)
      this.s.mechanics.executeAbility(e, ab, chosen)
      this.s.mechanics.afterEnemyAbility(e, ab.id, tc)
      const passiveTargets = ab.targetRule === 'self' ? [] : (chosen.length ? chosen : targets)
      this.s.mechanics.onAfterAttack(e, passiveTargets, ab)
      for (const ally of this.s.allies('enemy')) {
        if (ally.dead || ally.id === e.id) continue
        this.s.mechanics.onAllyAttack(ally, e, passiveTargets, ab)
      }
    }
    this.s.logger.turnEnd(e.name, ab.id, e.id)
  }

  /** resolve the ability's targets by rule, reusing the §62 target resolver (forced-target + aggro) */
  private selectBehaviorTargets(e: Unit, pool: Unit[], rule: EnemyTargetRule = 'single', ability?: EnemyAbilityDefinition): Unit[] {
    if (rule === 'self') return []
    // [Bounce] resolves its own random targets inside the hit primitive — a pre-picked primary would
    // only emit a misleading TARGET_SELECTED for a unit the ability may never touch.
    if (rule === 'random') return []
    // Ability mark (Svarog "Disabling Field"): the buffed target is the only legal recipient.
    if (ability?.targetBuff) {
      const marked = pool.find(t => !t.dead && t.buffs.some(b => b.id === ability.targetBuff))
      if (marked) {
        this.emitTargetSelected(e, {
          targets: [marked], rule: 'single', reason: `ability_mark:${ability.targetBuff}`,
          candidates: pool.map(t => t.name), weights: pool.map(t => t.aggro ?? 100),
        }, 'marked')
        return [marked]
      }
    }
    if (rule === 'sweepLeft' || rule === 'sweepRight') {
      const sel = this.enemyTarget(e, pool, rule)
      this.emitTargetSelected(e, sel, rule)
      return sel.targets
    }
    if (rule === 'aoe') {
      this.emitTargetSelected(e, this.enemyTarget(e, pool, 'aoe'), 'aoe')
      return [...pool]
    }
    if (rule === 'blast') {
      const sel = this.enemyTarget(e, pool, 'blast', ability)
      this.emitTargetSelected(e, sel, 'blast')
      return sel.targets
    }
    const sel = this.enemyTarget(e, pool, 'single', ability)
    this.emitTargetSelected(e, sel, sel.rule === 'forced' ? 'forced' : 'single')
    return sel.targets
  }

  /** §62 — run the targeting pipeline for one enemy action. `aoe`/`self` ignore Taunt; single-target
   *  rules consult the forced-target mark first (which ticks on use), then fall to the weighted draw.
   *  `blast` selects a primary via forced/aggro and returns all other candidates as adjacent targets. */
  private enemyTarget(e: Unit, pool: Unit[], rule: 'single' | 'aoe' | 'self' | 'blast' | 'sweepLeft' | 'sweepRight', ability?: EnemyAbilityDefinition): TargetSelection {
    // Netherwing (1140703, "Backup") is not a valid enemy target at all: no active targeting and no
    // area selection. Its HP only changes through Breath's own cost, Mooncocoon bearing, and the
    // talent's HP conversion — never through enemy damage.
    if (rule !== 'self') {
      const candidates = pool.filter(t => !t.backup)
      const forced = this.forcedTargetFor(e, candidates)
      // Swarm Nightmare: Juvenile Sting prioritizes ally characters in Nemesis state (raw USE).
      const nemesisPref = !forced && e.name.startsWith('Juvenile Sting')
        ? candidates.filter(t => t.buffs.some(b => b.id === 'nemesis' || b.id === 'natural_enemy'))
        : []
      const preferred = nemesisPref.length ? nemesisPref
        : (!forced && ability?.preferDot ? candidates.filter(t => t.dots.some(d => d.kind === ability.preferDot)) : [])
      const primaryPool = preferred.length ? preferred : candidates
      const weights = primaryPool.map(t => aggroWeight(t))
      return resolveTargets({ actorId: e.id, rule, candidates: primaryPool, weights, forcedTarget: forced, rng: () => this.s.rng() })
    }
    return resolveTargets({ actorId: e.id, rule, candidates: pool.filter(t => !t.backup), rng: () => this.s.rng() })
  }

  /** §62 debug trail: `mode` keeps the legacy label; `rule`/`reason`/`candidates`/`weights` are the
   *  resolver's decision. Payload numbers stay in arrays so golden keys (scalar-number fingerprint)
   *  are unchanged. */
  private emitTargetSelected(e: Unit, sel: TargetSelection, mode: string): void {
    const first = mode === 'aoe' ? undefined : sel.targets[0]
    this.s.logger.emit({
      type: 'TARGET_SELECTED', source: e.name, target: first?.name, sourceId: e.id, targetId: first?.id,
      payload: {
        mode, targets: sel.targets.map(t => t.name), targetIds: sel.targets.map(t => t.id),
        rule: sel.rule, reason: sel.reason, candidates: sel.candidates, weights: sel.weights,
      },
    })
  }

  private fireEnemyTurnEnd(e: Unit): void {
    for (const u of this.s.roster) {
      if (u.dead || u.side !== 'ally' || u.kind !== 'char') continue
      if (u.kitId) this.s.kits.get(u.kitId)?.onEnemyTurnEnd?.(this.s, u, e, this.s.rt(u))
    }
  }

  /** §25 forced-target (Taunt): the attacker's mark (if any) pins its single-target selection onto
   *  the marked unit. Ticks one of the attacker's turns per use and expires at 0; a mark whose
   *  forced unit is dead / off-field / filtered out is dropped and selection falls back to aggro. */
  private forcedTargetFor(e: Unit, pool: Unit[]): Unit | undefined {
    const ov = this.s.targetOverrides.get(e.id)
    if (!ov) return undefined
    const live = this.s.find(ov.targetId)
    if (!live || !pool.includes(live)) {
      this.s.targetOverrides.delete(e.id)
      return undefined
    }
    // the mark forces the CURRENT attacker turn, then one arm is consumed; an N-turn taunt therefore
    // forces N picks and only expires after the last arm is spent (guide: "for N turns" = N forced picks)
    const next = tickOverride(ov)
    if (next) this.s.targetOverrides.set(e.id, next)
    else this.s.targetOverrides.delete(e.id)
    this.s.log(`${e.name} attacks ${live.name} instead [Taunt by ${this.s.find(ov.sourceId)?.name ?? ov.sourceId}, ${next ? next.turns : 0} turn(s) left]`)
    return live
  }

  private enemyHit(src: Unit, target: Unit, baseDmg: number): void {
    const weakenM = Math.max(0, 1 - buffSum(src.buffs, 'weaken'))
    const defM = defMultiplier(src.base.level, target.base.level, target, 0, src.buffs)
    const resM = resFactor(target, src.buffs, src.elem)
    const vulnM = vulnMult(target, src.elem, 'skill')
    const mitM = mitigationMult(target, 'skill')
    let dmg = Math.floor(baseDmg * weakenM * defM * resM * vulnM * mitM)
    const applied = resolveIncoming(this.s, target, {
      kind: 'attack', source: src, elem: src.elem, base: dmg, label: 'Enemy Attack', reportedIncoming: baseDmg,
    })
    dmg = applied.applied
    this.s.account(`ENEMY ${src.name}`, 'Attack', dmg, undefined, src.elem)
    this.s.log(`${src.name} hits ${target.name}: ${dmg}`)
    dispelAlienDreamOnHit(this.s, src, target)
    // non-Energy Ultimate resources (ultConsumption 'none': Aureus/Severed/Newbud/Coreflame/…) gain
    // nothing from being hit — only standard-Energy characters get energy on enemy attacks
    if (this.s.kits.get(target.kitId!)?.ultConsumption !== 'none') this.s.gainEnergy(target, 10)
// fire before the death check so kits can intercept a killing blow (Huohuo E2 revive)
    this.s.fireAllyHit(src, target, dmg)
    this.s.fireAllyHpLoss(target, Math.min(dmg, applied.hpBefore))
    if (applied.hpAfter <= 0) this.s.kill(src, target)
  }

  /** Aha's turn: dispel Elation CC, then every Elation-Skill unit acts once in roster
   *  (participant-ID) order. Natural instants grant CB from the final pool, drain it,
   *  then regenerate 1 Punchline per living Elation char. Fixed-pool extra turns skip
   *  the drain/regeneration. With no Elation Skill, Aha uses Let There Be Laughter. */
  private ahaTurn(extra = false): void {
    const a = this.s.aha!
    const prevActor = this.s.currentActor
    const prevInAha = this.s.inAhaInstant
    this.s.currentActor = a
    this.s.inAhaInstant = true
    try {
      this.s.ahaSync(a)
      // Participant ID order: lower ID first (in-game "Participant ID" under the Elation Skill).
      const users = this.s.roster.filter(u =>
        u.side === 'ally' && u.kind === 'char' && !u.dead && u.kitId && this.s.kits.get(u.kitId)?.onAhaInstant)
        .sort((x, y) => elationParticipantId(x.kitId) - elationParticipantId(y.kitId))
      const fixed = this.s.ahaFixedP
      const pool = fixed ?? this.s.punchline
      this.s.log(`>>> Aha [AHA INSTANT] Punchline:${pool}${fixed !== undefined ? ' (fixed)' : ''} SPD:${Math.round(eff(a).spd * 10) / 10}${this.stateSuffix(a)}`)
      this.s.logger.turnStart('Aha', 'aha_instant', {
        punchline: pool, fixed: fixed ?? null, users: users.map(u => u.name), userIds: users.map(u => u.id),
        ...(extra ? { extra: true, actionKind: 'extraTurn' } : {}),
      }, a.id)
      for (const u of users) this.ahaDispel(a, u)
      this.s.fireAhaInstant()
      if (users.length) {
        for (const e of this.s.roster) {
          if (e.side === 'enemy' && !e.dead) this.s.mechanics.onAhaInstant(e)
        }
        for (let i = 0; i < users.length; i++) {
          const u = users[i]!
          if (u.dead) continue
          this.s.kits.get(u.kitId!)!.onAhaInstant!(this.s, u, this.s.rt(u))
          // A wave cleared mid-Aha Instant: the remaining participants continue in the next
          // wave inside the same Aha Instant action (no auto-Ult window mid-action).
          const remaining = users.slice(i + 1).some(v => !v.dead)
          if (remaining && this.s.currentWaveEnemies().length === 0 && this.s.wave < this.s.waveCount) {
            this.s.log(`>> Aha Instant continues in wave ${this.s.wave + 1}`)
            this.s.logger.emit({ type: 'NOTE', source: a.name, sourceId: a.id, payload: { reason: 'aha_instant_wave_transfer', fromWave: this.s.wave, toWave: this.s.wave + 1, remainingUsers: users.slice(i + 1).filter(v => !v.dead).map(v => v.name) } })
            this.s.advanceWaveDuringAha()
          }
        }
        for (const u of users) this.s.addCb(u, pool)
      } else {
        this.letThereBeLaughter(a)
      }
      let consumed = 0
      if (fixed === undefined && this.s.punchline > 0) {
        consumed = this.s.punchline
        this.s.log(`Aha consumes all Punchline (${consumed})`)
        this.s.gainPunchline(-consumed, a)
      }
      // Both a natural and a fixed (Yao Guang Ultimate) Aha Instant regenerate Punchline
      // by the number of Elation characters on the team at the end; only the drain is
      // skipped for the fixed instant.
      const elationCount = this.s.roster.filter(u => u.side === 'ally' && u.kind === 'char' && !u.dead && isElation(this.s, u)).length
      if (elationCount > 0) {
        this.s.gainPunchline(elationCount, a)
        this.s.log(`Aha regenerates ${elationCount} Punchline`)
      }
      for (const u of users) this.s.kits.get(u.kitId!)?.onAhaEnd?.(this.s, u, this.s.rt(u))
      // Faces of Elation "Ex Nihilo": ascended Bliss recovers 10% of the consumed Punchline
      // when Aha Instant ends (SW LV.999 converts that gain to Hidden MMR like any Punchline).
      if (consumed > 0 && elationAscended(this.s)) {
        const owner = this.s.roster.find(u => u.side === 'ally' && u.kind === 'char' && !u.dead && u.kitId === 'aeon_aha')
        const back = consumed * 0.1
        this.s.gainPunchline(back, owner ?? a)
        this.s.log(`Faces of Elation: Bliss recovers ${back} Punchline (10% of ${consumed} consumed)`)
      }
      this.s.ahaFixedP = undefined
      this.s.clearAhaSpdBonus(a)
      this.s.logger.turnEnd('Aha', 'aha_instant', a.id)
    } finally {
      this.s.currentActor = prevActor
      this.s.inAhaInstant = prevInAha
    }
  }

  private ahaDispel(a: Unit, u: Unit): void {
    const buffs = u.buffs.filter(b => isDebuff(b) && isCrowdControlBuff(b))
    for (const b of buffs) {
      this.s.removeBuff(u, b.id)
      this.s.logger.emit({ type: 'DISPELLED', source: a.name, target: u.name, sourceId: b.sourceId ?? a.id, targetId: u.id, payload: { id: b.id, name: b.name, stacks: b.stacks ?? 1, sourceId: b.sourceId, appliedById: b.appliedById, targetId: u.id }, provenance: b.provenance })
      this.s.log(`${u.name}: Aha dispelled ${b.name}`)
    }
    const dots = u.dots.filter(isControlDot)
    this.s.removeDots(u, isControlDot)
    for (const d of dots) {
      this.s.logger.emit({ type: 'DISPELLED', source: a.name, target: u.name, sourceId: d.sourceId ?? a.id, targetId: u.id, payload: { id: d.kind.toLowerCase(), name: d.kind, turns: d.turns, stacks: d.stacks ?? 1, targetId: u.id }, provenance: d.provenance })
      this.s.log(`${u.name}: Aha dispelled ${d.kind}`)
    }
  }

  /** Aha's Elation Skill when no unit can use one: up to 10 Quantum Elation bounce
   *  hits shared across both sides. Ally hits deal 1 damage and grant +2 Energy
   *  (modified by ERR). Hit mult 300%; Aha carries +200% Elation → 9× total. */
  private letThereBeLaughter(a: Unit): void {
    this.s.log(`Aha uses Let There Be Laughter (Quantum Elation bounce ×10)`)
    for (let i = 0; i < 10; i++) {
      const pool = this.s.roster.filter(u => !u.dead && (u.side === 'enemy' || (u.side === 'ally' && u.kind === 'char')))
      if (!pool.length) break
      const t = this.s.rngPick(pool)
      if (t.side === 'enemy') {
        elationHit(this.s, a, t, 3.0, 'Let There Be Laughter', 'Quantum', false)
      } else {
        let one = Math.max(0, 1 - this.s.interceptPreShieldLoss(t, 1, 'attack', a))
        one = absorbWithShields(this.s, t, one)
        one = Math.max(0, one - this.s.interceptLoss(t, one, 'attack', a))
        const hpBefore = t.hp
        t.hp -= one
        this.s.account('Aha', 'Let There Be Laughter', one, 'aha', 'Quantum')
        this.s.log(`Aha → ${t.name}: 1 [Let There Be Laughter]`)
        this.s.fireAllyHpLoss(t, Math.min(one, hpBefore))
        this.s.gainEnergy(t, 2)
        if (t.hp <= 0) this.s.kill(a, t)
      }
    }
  }

  private summonTurn(s: Unit): void {
    const ctx = this.s.rt(s)
    const owner = this.s.find(ctx.ownerId as string) ?? s
    this.s.fireMemospriteTurnStart(owner)
    const ownerKit = this.s.kits.get(owner.kitId!)
    // Summons own their turn via their kit's onSummonTurn (Lightning-Lord, Numby, Garmentmaker, ...).
    if (ownerKit?.onSummonTurn) {
      const extra = s.kind === 'transformed'
      this.s.fireAllyMemospriteTurnStart(s)
      if (extra) {
        this.s.log(`>> ${s.name} gains an Extra Turn!`)
        this.s.logger.emit({ type: 'EXTRA_TURN', target: s.name, targetId: s.id, sourceId: s.id, payload: { extra: true, ability: 'Extra Turn' } })
      }
      const actionName = extra ? (ownerKit.summonActionName?.(this.s, s, owner, this.s.rt(owner)) ?? 'Extra Turn') : 'ability'
      this.s.logger.turnStart(s.name, actionName, { kind: s.kind, owner: owner.name, ownerId: ctx.ownerId, extra, ...(extra ? { abilityName: actionName } : {}) }, s.id)
      ownerKit.onSummonTurn(this.s, s, owner, this.s.rt(owner))
      this.s.fireAllyMemospriteAct(s)
      this.s.logger.turnEnd(s.name, 'ability', s.id)
      return
    }
    // a summon without a turn hook is a passive/event-driven entity (e.g. Hyacine's Ica, SPD 0)
    // — it never meaningfully acts on its own, so it just stays out of the way.
    this.s.log(`-- ${s.name} has no summon turn`)
  }

  private timerTurn(t: Unit): void {
    const ctx = this.s.rt(t)
    const owner = this.s.roster.find(u => u.id === ctx.ownerId)
    this.s.log(`-- ${t.name} countdown finished`)
    // no ACTION_END: a countdown resolves inside its owner's action, so it must not claim an ACT of
    // its own, and an END without a START breaks the §3 ID pairing. SUMMON_DESPAWNED (unregisterUnit,
    // next line) already carries the fact that the timer unit is gone. verify() enforces the pairing.
    if (owner) {
      const kit = owner.kitId ? this.s.kits.get(owner.kitId) : undefined
      ;(kit as KitDef & { onCcEnd?: (sim: Simulator, u: Unit, ctx: KitRuntime) => void })?.onCcEnd?.(this.s, owner, this.s.rt(owner))
      ;(ctx.countdownOnEnd as ((sim: Simulator, u: Unit) => void) | undefined)?.(this.s, owner)
    }
    t.dead = true
    this.s.unregisterUnit(t.id)
  }
}
