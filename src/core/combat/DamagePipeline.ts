import type { AbilityType, DmgType, Unit } from '../entities/Unit'
import type { Mod } from '../effects/Buff'
import type { HitOpts } from '../kit'
import { dealDamage, dealElationDamage } from './DamageCalculator'
import { buffSum, eff, isDebuff, runtimeString, unitWithBuffs } from './StatResolver'
import { dispelAlienDreamOnHit } from '../effects/AlienDream'
import { dispelTerrorGripOnAttack } from './Control'
import type { DamageHost } from '../battle/Capabilities'
import { dmgBucket } from './DamageBucket'
import { absorbWithShields } from './ShieldResolver'
import { applyIncomingDamage } from './HpChange'
import { recordBlackTideDamage } from './BlackTide'
import type { HitFact } from './CombatFacts'

/** Fallback pressed-ability for a hit with no explicit tag and no perform context: map the damage
 *  type back onto the ability that most likely produced it. `fua`/`add` hits are their own ability
 *  axis; `dot`/`break`/`elation` are not authored abilities, so they stay `other` (a Basic/Skill
 *  gate must not treat them as one). Unset type follows the pipeline's `?? 'skill'` convention. */
function deriveAbility(type: DmgType | undefined): AbilityType {
  switch (type) {
    case 'basic': return 'basic'
    case 'skill': return 'skill'
    case 'ult': return 'ult'
    case 'fua': return 'fua'
    case 'add': return 'add'
    case undefined: return 'skill'
    default: return 'other'
  }
}

/** the attack shape the hit belongs to — the Counter gate needs the *attack's* scope, not the
 *  hit's (a lone hit is single; Blast/AoE/Random wrap their hits and carry the outer shape). */
export type AttackScope = 'single' | 'blast' | 'aoe' | 'random'

/** One attack landing on one target, threaded through the digit pipeline: who attacks
 *  (attacker), how (HitOpts), and which visible digit of a possibly multi-digit attack
 *  this resolution is (frac/first/last/multi). Attack-IDENTITY state (atkKey/attackSeq/
 *  attackAct) stays on Simulator — kits read it via `sim.attackNo()`/`attackAct()`. */
interface AttackContext {
  attacker: Unit
  target: Unit
  o: HitOpts
  frac: number
  first: boolean
  last: boolean
  multi: boolean
  scope: AttackScope
  /** pressed ability this hit belongs to — captured at the attack boundary so a nested attack's
   *  context swap mid-chain cannot leak into the outer attack's `onAfterAttack` window (§13) */
  ability: AbilityType
  hitIndex: number
}

/** Damage orchestration: turns one ability declaration into resolved hits.
 *
 *  The FORMULAS live in combat/DamageCalculator.ts (pure); this class owns everything impure about landing a
 *  hit — attack sequencing (attackSeq/atkAct/toughRed), gear per-hit conditionals applied as
 *  transient `_gearhm`/`_ic` buffs around the roll, crit/non-crit cone+kit hooks, damage
 *  accounting, and the toughness/break resolution order (hit and Break DMG both land while the
 *  enemy is still intact at ×0.9; `broken` is set only after). Simulator owns the state it
 *  mutates; this class drives it. */
export class DamagePipeline {
  constructor(private s: DamageHost) {}

  /** gear per-hit conditionals (Fermata/Wastelander/Pioneer/Prisoner); consumed as transient buffs in hit(). defIgnore lands on the target, the rest on the attacker */
  gearHitMods(attacker: Unit, target: Unit, type: DmgType): { att: Mod[]; tgt: Mod[] } {
    const g = this.s.gearOfAttacker(attacker)
    const out = { att: [] as Mod[], tgt: [] as Mod[] }
    if (!g) return out
    const push = (m: Mod): void => { (m.stat === 'defIgnore' || m.stat.startsWith('critDmgTaken') ? out.tgt : out.att).push(m) }
    ;(g.relicSets4 ?? []).forEach(s => s.hitMods?.(this.s.kitApi, attacker, target, type)?.forEach(push))
    g.planar?.hitMods?.(this.s.kitApi, attacker, target, type)?.forEach(push)
    g.cone?.hitMods?.(this.s.kitApi, attacker, target, type, g.coneSi)?.forEach(push)
    return out
  }

  /** Iron Cavalry 4pc: Break DMG ignores 10% DEF at BE>=150%; Super Break adds 15% more at BE>=250% (relicsets.json) */
  ironCavPen(attacker: Unit, superBreak: boolean): number {
    const g = this.s.gearOfAttacker(attacker)
    if (!g || !(g.relicSets4 ?? []).some(s => s.id === 'iron_cavalry')) return 0
    const be = eff(attacker).be
    if (be < 1.5) return 0
    return superBreak ? (be >= 2.5 ? 0.25 : 0.10) : 0.10
  }

  /** damage accumulated per open attack (outermost index = the attack under way) */
  private attackDmg: number[] = []

  /** open one attack frame; the outermost close fires the kits' `onAttackEnd` with the total. */
  private attackFrame<T>(attacker: Unit, body: () => T): T {
    this.attackDmg.push(0)
    try { return body() } finally {
      const total = this.attackDmg.pop()!
      if (this.attackDmg.length) this.attackDmg[this.attackDmg.length - 1] += total
      else this.s.fireAttackEnd(attacker, total)
    }
  }

  hit(attacker: Unit, target: Unit, o: HitOpts, scope: AttackScope = 'single'): number {
    // attack boundary: a lone hit is the whole attack; a Blast/AoE nests its hits inside so the
    // attack window only resolves once every hit landed (§13).
    this.s.triggers.enterAttack()
    try {
      return this.attackFrame(attacker, () => this.hitInner(attacker, target, o, scope))
    } finally { this.s.triggers.exitAttack() }
  }

  private hitInner(attacker: Unit, target: Unit, o: HitOpts, scope: AttackScope): number {
if (!target || (target.dead && !o.overkill) || (attacker.dead && !o.fromDeadAttacker)) return 0
    // Mortenax Blade E2 "Ash Was My Heart": an ally's Ultimate damage is considered a Follow-Up
    // ATK. A per-unit runtime flag retags the hit generically (FUA boosts + FUA-facing triggers)
    // while the pressed ability stays 'ult'.
    if (o.type === 'ult' && o.also?.includes('fua') !== true &&
        attacker.side === 'ally' && attacker.kind === 'char' && this.s.rt(attacker).ultAsFua === true) {
      o = { ...o, also: [...(o.also ?? []), 'fua'], afterAttackType: o.afterAttackType ?? 'fua' }
    }
    this.s.state.setToughRed(0)
    // identity uses the cumulative clock: the display clock rewinds at wave transitions
    const atkKey = `${attacker.id}|${o.type ?? 'skill'}|${this.s.totalAv}`
    const actKey = `${attacker.id}|${this.s.actSeq}|${this.s.totalAv}`
    const ids = this.s.state.beginAttackIdentity(atkKey, actKey, atkKey, !o.noSeq)
    if (ids.newAttack) this.s.actionContext.beginAttack()
    this.s.corrosion.prepareAttack(attacker)
    if (ids.newToughness) this.s.resetAttackTough()
    this.s.state.setLastHitTarget(target)
    const ability = o.abilityType ?? this.s.pressedAbility(attacker.id) ?? deriveAbility(o.type)
    const frac = o.split
    if (frac && frac.length > 1) return this.hitSplit(attacker, target, o, frac, scope, ability)
    const ctx: AttackContext = { attacker, target, o, frac: 1, first: true, last: true, multi: false, scope, ability, hitIndex: 1 }
    const preHp = target.hp
    const part = this.hitDigit(ctx)
    this.hitPost(ctx, part.dmg, part.crit, part.nonOverflow, preHp, part.fact)
    return part.dmg
  }

  hitSplit(attacker: Unit, target: Unit, o: HitOpts, frac: number[], scope: AttackScope, ability: AbilityType): number {
    const preHp = target.hp
    let dmg = 0
    let crit = false
    let nonOverflow = 0
    let lastFact: HitFact | undefined
    for (let i = 0; i < frac.length; i++) {
      if (target.dead && !o.overkill) break
      const part = this.hitDigit({ attacker, target, o, frac: frac[i], first: i === 0, last: i === frac.length - 1, multi: true, scope, ability, hitIndex: i + 1 })
      dmg += part.dmg
      crit = crit || part.crit
      nonOverflow += part.nonOverflow
      lastFact = part.fact
    }
    this.hitPost({ attacker, target, o, frac: 1, first: true, last: true, multi: true, scope, ability, hitIndex: 1 }, dmg, crit, nonOverflow, preHp, lastFact)
    return dmg
  }

  /** compact stack/B/D tail appended to FUA/Additional/Elation hit lines */
  private actTag(attacker: Unit, type: string | undefined): string {
    if (type !== 'fua' && type !== 'add' && type !== 'elation') return ''
    const nb = attacker.buffs.filter(b => !isDebuff(b)).length
    const nd = attacker.buffs.length - nb
    const rt = runtimeString(this.s.rt(attacker))
    return ` | ${attacker.name} B:${nb} D:${nd}${rt ? ' R:{' + rt + '}' : ''}`
  }

  /** resolve a single visible digit of an attack (base + frac, its own crit roll). */
  private hitDigit(ctx: AttackContext): { dmg: number; crit: boolean; nonOverflow: number; fact: HitFact } {
    const { attacker } = ctx
    const owner = attacker.sharesOwnerBuffs ? this.s.find(String(this.s.rt(attacker).ownerId ?? '')) : undefined
    return this.hitDigitInner(ctx, owner)
  }

  private hitDigitInner(ctx: AttackContext, owner?: Unit): { dmg: number; crit: boolean; nonOverflow: number; fact: HitFact } {
    const { attacker, target, o, frac, first, last, multi, hitIndex } = ctx
    // Read-only per-hit view: buff-inheriting summons read owner buffs without mutating the entity.
    const view = (): Unit => owner ? unitWithBuffs(attacker, owner.buffs) : attacker
    const elem = o.elem ?? attacker.elem
    const scaleStat = o.scaleStat ?? 'atk'
    const L = this.s.logger
    this.s.actionContext.beginHit()
    o.onBeforeHit?.(target, hitIndex)
    const initial = view()
    const statValue = o.statValue ?? (scaleStat === 'atk' ? eff(initial).atk : scaleStat === 'hp' ? attacker.maxHp : eff(initial).def)
    L.emit({ type: 'HIT_START', trace: 'HIT', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, attackType: o.type ?? 'skill', element: elem, payload: { label: o.label ?? o.type, frac, statValue, hpBefore: target.hp, maxToughness: target.maxToughness, toughDmg: o.toughDmg ?? 0 } })
    const hm = this.gearHitMods(initial, target, o.afterAttackType ?? o.type ?? 'skill')
    if (hm.att.length) this.s.addBuff(attacker, { id: '_gearhm', name: 'Gear hit mods', mods: hm.att, turns: Infinity })
    if (hm.tgt.length) this.s.addBuff(target, { id: '_gearhm', name: 'Gear hit mods', mods: hm.tgt, turns: Infinity })
    const damageView = view()
    const dctx = {
      attacker: damageView, target, elem, type: o.type, also: o.also,
      statValue, mult: frac * (o.mult ?? 1), flat: last ? o.flat : 0, canCrit: o.canCrit, forceCrit: o.forceCrit,
      noDmgBoost: o.noDmgBoost,
      scaleStat,
      defIgnore: o.defIgnore,
    }
    const r = o.type === 'elation' ? dealElationDamage(dctx, () => this.s.rng()) : dealDamage(dctx, () => this.s.rng())
    if (target.side === 'enemy' && attacker !== target) {
      const mult = this.s.mechanics.damageTakenMult(target, damageView, o.type)
      if (mult && mult !== 1) r.dmg = Math.max(0, Math.floor(r.dmg * mult))
    }
    // Ledger for enemy skills that convert a percentage of DMG dealt into a delayed DoT
    // (Black Tide Fever). Uses the resolved hit value before shields, matching skill text.
    if (attacker.side === 'enemy' && target.side === 'ally') recordBlackTideDamage(attacker, target, r.dmg)
    if (hm.tgt.length) this.s.removeBuff(target, '_gearhm')
    if (hm.att.length) this.s.removeBuff(attacker, '_gearhm')
    const post = view()
    if (r.crit) {
      o.onCrit?.(target)
      const cg = this.s.gearOfAttacker(post)
      cg?.cone?.onCrit?.(this.s.kitApi, post, target, cg.coneSi)
    } else if (dctx.canCrit !== false) {
      const cg = this.s.gearOfAttacker(post)
      cg?.cone?.onNonCrit?.(this.s.kitApi, post, target, cg.coneSi, ctx.ability)
      const kt = attacker.kitId ? this.s.kits.get(attacker.kitId) : undefined
      kt?.onNonCrit?.(this.s.kitApi, post, target, this.s.rt(attacker))
    }
    // §57/§58: enemy defensive state routes incoming damage before it lands on HP
    // (redirect/redistribute mutate recipients inside routeEnemyDamage; it returns what THIS unit
    // actually takes — invulnerable→0, shield/partial absorb the rest). Character targets instead run
    // the shared shield hull, so a data-driven enemy ability/counter hitting an ally is absorbed by
    // March 7th-style shields exactly like a basic attack (TurnManager.enemyHit).
    const isDot = o.type === 'dot'
    const applied = target.side === 'enemy' ? this.s.mechanics.routeDamage(target, r.dmg, undefined, { dot: isDot }) : absorbWithShields(this.s.kitApi, target, r.dmg)
    const fact: HitFact = {
      sourceId: attacker.id, targetId: target.id, amount: applied,
      attackType: o.type ?? 'skill', abilityType: ctx.ability, element: elem,
      label: o.label, crit: r.crit,
    }
    this.s.facts.record(fact)
    const hpBefore = target.hp
    // HP Count is removed by the attack itself (shields/healing do not prevent it), so any
    // positive resolved damage consumes one count even when the whole hit was shielded.
    const hpAmount = target.hpCount !== undefined ? (r.dmg > 0 ? 1 : 0) : applied
    const hpRes = applyIncomingDamage(target, hpAmount, true)
    if (hpRes.hpCountLost > 0) {
      this.s.logger.emit({ type: 'STAT_CHANGED', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, payload: { stat: 'hpCount', before: target.hpCount! + hpRes.hpCountLost, after: target.hpCount, lost: hpRes.hpCountLost } })
      this.s.log(`${target.name}: HP Count ${target.hpCount! + hpRes.hpCountLost} → ${target.hpCount}`)
    }
    if (hpRes.overloadGain > 0) {
      this.s.logger.emit({ type: 'STAT_CHANGED', source: target.name, target: target.name, sourceId: target.id, targetId: target.id, payload: { stat: 'hpOverload', before: target.overload! - hpRes.overloadGain, after: target.overload, gained: hpRes.overloadGain } })
      this.s.log(`${target.name}: ${hpRes.overloadGain} converted to HP Overload (${target.overload})`)
    }
    this.s.mechanics.syncSharedHp(target, -hpRes.hpLoss, attacker)
    if (this.attackDmg.length) this.attackDmg[this.attackDmg.length - 1] += hpRes.hpLoss
    // Enemy abilities resolve through DamagePipeline.hit, not TurnManager.enemyHit. Surface the
    // same hit/HP-loss hooks so Counter kits (Clara/Yunli) and HP-loss passives react to them.
    if (attacker.side === 'enemy' && target.side === 'ally' && target.kind === 'char') {
      this.s.fireAllyHit(attacker, target, applied)
      this.s.fireAllyHpLoss(target, Math.min(applied, hpBefore))
    }
    this.s.actionContext.beginDamage()
    if (L.on) {
      // §15/§16 damage-trace attribution: `attackType` is the damage TYPE; the pressed ABILITY
      // (basic/skill/ult/talent/fua/add/other) and — for a summon/memosprite — the owning unit
      // must ride along so a hit can be traced to its source. String-only fields: the golden
      // amount fingerprint (numeric payload values only) is unaffected.
      const ownerId = this.s.rt(attacker).ownerId as string | undefined
      L.emit({
        type: 'DAMAGE_DEALT', trace: 'DMG', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, attackType: o.type ?? 'skill', element: elem,
        payload: {
          label: o.label, amount: applied, crit: r.crit, mult: frac * (o.mult ?? 1),
          statValue, scaleStat, hpAfter: target.hp, maxHp: target.maxHp, first, last,
          abilityType: ctx.ability,
          ...(o.dotKind ? { dotKind: o.dotKind } : {}),
          ...(ownerId ? { ownerId } : {}),
          ...(o.also ? { tags: [o.type ?? 'skill', ...o.also] } : {}),
          breakdown: L.lastDamage,
        },
      })
    }
    this.s.account(attacker, o.label ?? o.type, r.dmg, dmgBucket(attacker, o.type), elem)
    if (multi) {
      const critTag = r.crit ? ' (CRIT)' : ''
      this.s.log(`${attacker.name} → ${target.name}: ${applied}${critTag} [${o.label ?? o.type}]${this.actTag(post, o.type)}`)
    }
    const toughImmune = target.side === 'enemy' && this.s.mechanics.toughnessImmune(target)
    if (first && target.maxToughness > 0 && o.toughDmg) {
      const wbe = buffSum(post.buffs, 'wbe')
      // buff-driven weakless-ignore toughness (Fugue Foxian Prayer 122502 #6) adds to a kit's own
      // pierceRatio; pass undefined when the sum is zero so non-weak hits keep dealing 0 toughness
      const pierce = (o.pierceRatio ?? 0) + buffSum(post.buffs, 'toughPierce') || undefined
      if (toughImmune) this.s.breaks.noteImmuneToughness(attacker, target, elem, o.toughDmg, (o.wbeBonus ?? 0) + wbe, pierce)
      else this.s.breaks.applyToughness(attacker, target, elem, o.toughDmg, (o.wbeBonus ?? 0) + wbe, pierce)
    }
    L.emit({ type: 'HIT_END', source: attacker.name, target: target.name, sourceId: attacker.id, targetId: target.id, attackType: o.type ?? 'skill', element: elem, payload: { amount: r.dmg, hpAfter: target.hp, dead: target.hp <= 0 } })
    o.onAfterHit?.(target, hitIndex)
    return { dmg: r.dmg, crit: r.crit, nonOverflow: Math.min(applied, Math.max(0, hpBefore)), fact }
  }

  /** once-per-attack effects run once after the (possibly multi-digit) hit resolves. */
  private hitPost(ctx: AttackContext, dmg: number, crit: boolean, appliedDmg?: number, preHitHp?: number, hit?: HitFact): void {
    const { attacker, target, o, multi } = ctx
    if (target.side === 'enemy') this.s.mechanics.consumeBarrier(target, { dot: o.type === 'dot' })
    const ent = target.dots.find(d => d.kind === 'Entanglement')
    if (ent && !target.dead) {
      this.s.applyOrRefreshDot(target, {
        kind: 'Entanglement', elem: ent.elem, turns: ent.turns, baseDmg: ent.baseDmg,
        baseMode: 'keep', turnsMode: 'keep', stackAdd: 1, stackCap: 5, preserveSource: true,
      })
    }

    const attackLike = o.type !== 'add' && !o.noAfterAttack
    // Counter / "after being attacked" enemy passives react to attacks only, never DoT or Break DMG.
    const isAttackHit = attackLike && o.type !== 'dot' && o.type !== 'break'
    if (attackLike && target.hp > 0) dispelAlienDreamOnHit(this.s.kitApi, attacker, target)
    if (attackLike && target.side === 'enemy') dispelTerrorGripOnAttack(this.s.kitApi, attacker, target)
    if (attackLike) this.s.corrosion.restoreOnAttack(attacker, target)
    if (attackLike && attacker.side === 'ally' && attacker.kind === 'char') {
      const healOnHit = target.buffs.find(b => (b.healAttackerOnHit ?? 0) > 0)
      if (healOnHit) {
        const src = this.s.find(healOnHit.sourceId ?? '')
        if (src) this.s.heal(attacker, healOnHit.healAttackerOnHit!, src)
      }
    }

    if (!multi) {
      const critTag = crit ? ' (CRIT)' : ''
      this.s.log(`${attacker.name} → ${target.name}: ${dmg}${critTag} [${o.label ?? o.type}]${this.actTag(attacker, o.type)}`)
    }

    if (target.side === 'enemy' && (target.elationDebt ?? 0) > 0 && target.hp > 0) this.s.claimElationDebt(target, attacker, o.type)
    if (target.side === 'ally' && target.kind === 'char') this.s.gainEnergy(target, o.energyGain ?? 10)
    if (target.side === 'ally' && target.kind === 'char' && !target.dead) this.s.season?.onAllyHit?.(this.s.kitApi, target, this.s.seasonState)
    if (target.hp <= 0 || target.hpCount === 0) this.s.kill(attacker, target, o.type)
    if (attacker.side === 'ally' && (attacker.kind === 'char' || attacker.kind === 'summon' || attacker.kind === 'transformed')) {
      if (o.type === 'add') this.s.fireAdditionalDamage(attacker, target, dmg, appliedDmg)
      else if (attackLike) this.s.fireAfterAttack(attacker, target, o.afterAttackType ?? o.type, dmg, this.s.state.attackToughRed, ctx.ability, o.memoSkill, appliedDmg, o.elationSkillAttack, preHitHp, hit)
    }
    // §61 — enemy Counter state: a SINGLE-target ally-character attack on a countering enemy
    // makes it act immediately on the attacker (canon: Silvermane Lieutenant "Shield Reflect").
    // Blast/AoE/Random shapes are excluded (they are not "an attack by a single character").
    if (isAttackHit && ctx.scope === 'single' && target.side === 'enemy' && attacker.side === 'ally' && attacker.kind === 'char' && !target.dead)
      this.s.mechanics.fireCounter(target, attacker)
    // §57 enemy passive: a "reacts when attacked" status (War Armor). Once per attack-target, in the
    // same window as the Counter. Skipped when the attack is a unit hitting itself (no self-reaction).
    if (isAttackHit && target.side === 'enemy' && !target.dead && attacker !== target) {
      // Once per (attack, target): multi-hit abilities that issue several `sim.hit` calls inside
      // one attack sequence (repeated hits, bounces) must not count each hit as a new attack.
      if (this.s.oncePerAttackTarget('enemy:onHitTaken', target.id)) {
        // §56c generalized hit counter for reversible state machines (Classroom channel tally).
        this.s.mechanics.noteHitTaken(target)
        this.s.mechanics.onHitTaken(target, attacker, ctx.ability, hit)
      }
    }
  }

  hitAoe(attacker: Unit, o: HitOpts): void {
    this.s.triggers.enterAttack()
    try {
      this.attackFrame(attacker, () => {
        for (const e of [...this.s.livingEnemiesOf(attacker)]) this.hit(attacker, e, { ...o }, 'aoe')
      })
    } finally { this.s.triggers.exitAttack() }
  }

  hitBlast(attacker: Unit, primary: Unit, main: HitOpts, adj: HitOpts): void {
    this.s.triggers.enterAttack()
    try {
      this.attackFrame(attacker, () => {
        const list = [...this.s.livingEnemiesOf(attacker)]
        const idx = list.indexOf(primary)
        if (idx < 0) {
          this.hit(attacker, primary, { ...main }, 'blast')
          return
        }
        for (let i = 0; i < list.length; i++) {
          const e = list[i]
          if (e === primary) this.hit(attacker, e, { ...main }, 'blast')
          else if (Math.abs(i - idx) === 1) this.hit(attacker, e, { ...adj }, 'blast')
        }
      })
    } finally { this.s.triggers.exitAttack() }
  }

  hitRandom(attacker: Unit, n: number, o: HitOpts, adjacentRatio?: number): number {
    this.s.triggers.enterAttack()
    try {
      return this.attackFrame(attacker, () => this.hitRandomInner(attacker, n, o, adjacentRatio))
    } finally { this.s.triggers.exitAttack() }
  }

  private hitRandomInner(attacker: Unit, n: number, o: HitOpts, adjacentRatio?: number): number {
    let total = 0
    for (let i = 0; i < n; i++) {
      const pool = [...this.s.livingEnemiesOf(attacker)]
      if (!pool.length) return total
      const primary = this.s.rngPick(pool)
      const dmg = this.hit(attacker, primary, { ...o }, 'random')
      total += dmg
      if (!adjacentRatio || dmg <= 0) continue
      const after = this.s.livingEnemiesOf(attacker)
      const idx = after.indexOf(primary)
      if (idx < 0) continue // primary died; skip adjacent splash
      for (const [j, e] of after.entries()) {
        if (Math.abs(j - idx) !== 1) continue
        const subRaw = Math.floor(dmg * adjacentRatio)
        const sub = e.side === 'enemy' ? this.s.mechanics.routeDamage(e, subRaw, undefined, { dot: o.type === 'dot' }) : subRaw
        const preHp = e.hp
        const hpRes = applyIncomingDamage(e, sub, true)
        if (hpRes.hpCountLost > 0) {
          this.s.logger.emit({ type: 'STAT_CHANGED', source: attacker.name, target: e.name, sourceId: attacker.id, targetId: e.id, payload: { stat: 'hpCount', before: e.hpCount! + hpRes.hpCountLost, after: e.hpCount, lost: hpRes.hpCountLost } })
          this.s.log(`${e.name}: HP Count ${e.hpCount! + hpRes.hpCountLost} → ${e.hpCount}`)
        }
        if (hpRes.overloadGain > 0) {
          this.s.logger.emit({ type: 'STAT_CHANGED', source: e.name, target: e.name, sourceId: e.id, targetId: e.id, payload: { stat: 'hpOverload', before: e.overload! - hpRes.overloadGain, after: e.overload, gained: hpRes.overloadGain } })
          this.s.log(`${e.name}: ${hpRes.overloadGain} converted to HP Overload (${e.overload})`)
        }
        this.s.mechanics.syncSharedHp(e, -hpRes.hpLoss, attacker)
        total += sub
        this.s.account(attacker, (o.label ?? o.type) + ' (adj)', sub, dmgBucket(attacker, o.type), o.elem ?? attacker.elem)
        this.s.log(`${attacker.name} → ${e.name}: ${sub} [adjacent]`)
        this.s.facts.record({ sourceId: attacker.id, targetId: e.id, amount: sub, attackType: o.type ?? 'skill', element: o.elem ?? attacker.elem, label: o.label, adjacent: true })
        this.s.logger.emit({ type: 'DAMAGE_DEALT', source: attacker.name, target: e.name, sourceId: attacker.id, targetId: e.id, attackType: o.type ?? 'skill', element: o.elem ?? attacker.elem, payload: { label: o.label, amount: sub, adjacent: true, adjacentRatio, mainTarget: primary.name, mainTargetId: primary.id, hpAfter: e.hp } })
        if (attacker.side === 'enemy' && e.side === 'ally' && e.kind === 'char') {
          this.s.fireAllyHit(attacker, e, sub)
          this.s.fireAllyHpLoss(e, Math.min(sub, preHp))
        }
        if (e.side === 'enemy' && (e.elationDebt ?? 0) > 0 && e.hp > 0) this.s.claimElationDebt(e, attacker, o.type)
        if (e.hp <= 0 || e.hpCount === 0) this.s.kill(attacker, e, o.type)
      }
    }
    return total
  }
}