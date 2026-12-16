// Aeon ★ Aha — Elation / Quantum. Wishpower Ultimate gauge, "Emanator of Elation" ally state,
// Aha Instant Elation Skill, Elation Debt and the Faces of Elation state.
import { levelsOf, manualTarget, unitOfKit, type KitDef, type KitRuntime, type SimApi } from '../kit'
import { eff } from '../combat/StatResolver'
import type { Unit } from '../entities/Unit'
import { mult, PROG } from '../progression'
import { elationHit, elationSkillHit } from '../elation'

const PID = 'aeon_aha'
const EMANATOR = 'aha_emanator'
const DEBT = 'aha_debt'
const CRIT_TEAM = 'aha_team_cd'

interface ARt {
  wish?: number
  faces?: number
  instantTally?: number
  punchHit?: boolean
  carnivalUsed?: boolean
  firstUlt?: boolean
  debtMin?: boolean
}

const art = (sim: SimApi, u: Unit): ARt => sim.rt(u) as ARt
const wishThreshold = (ctx: KitRuntime): number => mult(PID, 'talent_a8', levelsOf(ctx).talent)
const wishCap = (ctx: KitRuntime): number => Math.max(wishThreshold(ctx), mult(PID, 'talent_a11', levelsOf(ctx).talent))

function gainWish(sim: SimApi, u: Unit, ctx: KitRuntime, n: number): void {
  if (n <= 0) return
  const rt = art(sim, u)
  const before = rt.wish ?? 0
  const cap = wishCap(ctx)
  rt.wish = Math.min(cap, before + n)
  sim.logger.emit({
    type: 'RESOURCE_CHANGED', source: u.name, sourceId: u.id, target: u.name, targetId: u.id,
    payload: { resource: 'Wishpower', action: 'gain', amount: rt.wish - before, total: rt.wish, max: wishThreshold(ctx), overflow: cap - wishThreshold(ctx), reason: 'Work Wonders with THEM' },
  })
  if (rt.wish !== before) sim.log(`Work Wonders with THEM: ${u.name} gains ${rt.wish - before} Wishpower (${rt.wish}/${wishThreshold(ctx)})`)
}

/** Ultimate consumes the 8-point threshold; excess Wishpower (overflow up to 10) carries over. */
function consumeWishForUlt(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const rt = art(sim, u)
  const before = rt.wish ?? 0
  const cost = wishThreshold(ctx)
  rt.wish = Math.max(0, before - cost)
  const spent = before - rt.wish
  sim.logger.emit({
    type: 'RESOURCE_CHANGED', source: u.name, sourceId: u.id, target: u.name, targetId: u.id,
    payload: { resource: 'Wishpower', action: 'consume', amount: spent, total: rt.wish, max: wishThreshold(ctx), overflow: wishCap(ctx) - wishThreshold(ctx), reason: 'Aha! Let There Be Laughter' },
  })
  sim.log(`${u.name} consumes ${spent} Wishpower (${before} → ${rt.wish})`)
}

function emanatorTarget(sim: SimApi, u: Unit): Unit | undefined {
  return sim.allies(u.side).find(a => a.kind === 'char' && a.id !== u.id && a.buffs.some(b => b.id === EMANATOR))
}

/** Resolve an ally-only Skill target; an enemy auto-target id must never receive Emanator. */
function allyTargetOf(sim: SimApi, action: { targetId?: string }, allies: Unit[]): Unit | undefined {
  if (!action.targetId) return undefined
  const t = sim.find(action.targetId)
  return t && !t.dead ? allies.find(a => a.id === t.id) : undefined
}

/** Talent "Work Wonders with THEM": after Basic/Skill/Elation Skill Aha gains #7 Wishpower. */
function onOwnAbility(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  gainWish(sim, u, ctx, mult(PID, 'talent_a7', levelsOf(ctx).talent))
}

/** Faces of Elation: CRIT Rate +12%/20%, DEF ignore 30%/60% (Innate Trace; E2 raises it to Lv.2). */
function refreshFaces(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const rt = art(sim, u)
  const lvIdx = ((ctx.eidolon as number) ?? 0) >= 2 ? 2 : 1
  sim.removeBuff(u, 'aha_faces_cr')
  sim.removeBuff(u, 'aha_faces_pen')
  if ((rt.faces ?? 0) > 0) {
    sim.addBuff(u, { id: 'aha_faces_cr', name: 'Faces of Elation (CRIT Rate)', mods: [{ stat: 'critRate', value: mult(PID, 'innate_a3', lvIdx) }], turns: Infinity })
    sim.addBuff(u, { id: 'aha_faces_pen', name: 'Faces of Elation (DEF ignore)', mods: [{ stat: 'defIgnore', value: mult(PID, 'innate_a2', lvIdx) }], turns: Infinity })
  }
}

/** Talent "Work Wonders with THEM": after allies' Punchline reaches #2, Aha immediately gains
 *  Wishpower and the team gains CRIT DMG; can trigger again after Aha's turn ends. */
function tryPunchTalent(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const rt = art(sim, u)
  const lv = levelsOf(ctx)
  if (rt.punchHit || sim.punchlinePool() < mult(PID, 'talent_a2', lv.talent)) return
  rt.punchHit = true
  gainWish(sim, u, ctx, mult(PID, 'talent_a3', lv.talent))
  const cd = mult(PID, 'talent_a9', lv.talent)
  for (const a of sim.allies(u.side)) if (a.kind === 'char') {
    sim.addBuff(a, { id: CRIT_TEAM, name: 'Work Wonders with THEM', sourceId: u.id, turns: mult(PID, 'talent_a10', lv.talent), mods: [{ stat: 'critDmg', value: cd }] })
  }
  sim.log(`Work Wonders with THEM: allies +${(cd * 100).toFixed(0)}% CRIT DMG (Punchline ${mult(PID, 'talent_a2', lv.talent)})`)
}

/** E4: Elation DMG also counts 100% of the Certified Banger held by teammates. */
function elationPool(sim: SimApi, u: Unit, eid: number): number | undefined {
  if (eid < 4) return undefined
  let extra = 0
  for (const a of sim.allies(u.side)) if (a.kind === 'char' && a.id !== u.id && !a.dead) extra += sim.cbOf(a)
  return sim.punchlinePool() + extra
}

/** Aeonic Authority / E6: Elation Debt on the damaged enemy = #1 of HP loss, capped at #3 Max HP.
 *  Debt claims the bottom of the HP bar: any current HP inside the claimed portion is lost. */
function applyDebt(sim: SimApi, u: Unit, target: Unit, hpLoss: number, eid: number): void {
  if (!target || target.dead || hpLoss < 0) return
  const lv = levelsOf(sim.rt(u))
  const cap = target.maxHp * (mult(PID, 'authority_a3', lv.talent) || 0.1)
  const amount = Math.min(cap, hpLoss * mult(PID, 'authority', lv.talent))
  const floor = eid >= 6 ? target.maxHp * mult(PID, 'e6_debt', 1) : 0
  const current = Math.max(0, target.elationDebt ?? 0)
  const total = Math.min(Math.max(cap, floor), current + amount)
  const debt = Math.max(total, floor)
  target.elationDebt = debt
  // Marker debuff for the effect list; the numeric claim lives on Unit.elationDebt (absolute HP).
  if (!target.buffs.some(b => b.id === DEBT)) {
    sim.addBuff(target, { id: DEBT, name: 'Elation Debt', sourceId: u.id, debuff: true, unremovable: true, turns: Infinity, mods: [] })
  }
  if (debt !== current) {
    sim.logger.emit({
      type: 'RESOURCE_CHANGED', source: u.name, target: target.name, sourceId: u.id, targetId: target.id,
      payload: { resource: 'Elation Debt', action: 'set', amount: Math.round(debt), total: Math.round(debt), max: Math.round(Math.max(cap, floor)), maxHp: target.maxHp, percent: debt / Math.max(1, target.maxHp) },
    })
  }
  // The claimed bottom of the HP bar is unavailable: any current HP inside it is lost immediately.
  sim.claimElationDebt(target, u)
}

export const aeonAhaKit: KitDef = {
  id: PID,
  name: 'Aeon ★ Aha',
  elem: 'Quantum',
  energyMax: 0,
  ultActivation: {
    kind: 'ready',
    check: (sim, u) => (art(sim, u).wish ?? 0) >= wishThreshold(sim.rt(u)) && sim.livingEnemiesOf(u).length > 0,
  },
  ultConsumption: 'none',
  ultResource: (sim, u) => ({ label: 'Wishpower', value: Math.round(art(sim, u).wish ?? 0), max: wishCap(sim.rt(u)) }),
  base: { ...PROG.aeon_aha.base, level: 80, critRate: 0.05, critDmg: 0.5, path: 'Elation' },
  // #151107 ABRACADABRA!: fixed 20 Punchline counted in an extra turn after entering combat.
  technique: {
    name: 'ABRACADABRA!',
    kind: 'buff',
    apply(sim, u) {
      sim.rt(u).ahaTechPunchline = 20
      sim.grantAhaExtra(20)
      sim.log(`${u.name} Technique: ABRACADABRA! — Optical Illusion; first turn counts 20 Punchline`)
    },
  },
  onStart(sim, u, ctx) {
    const eid = (ctx.eidolon as number) ?? 0
    art(sim, u).wish = eid >= 1 ? 5 : 0
    // Trace "A Box of Everything": SPD >= 125 / 150 → Elation +120% / +150%; combat start +30% advance.
    const spd = eff(u).spd
    const box = spd >= 150 ? 1.5 : spd >= 125 ? 1.2 : 0
    if (box > 0) sim.addBuff(u, { id: 'aha_box', name: 'A Box of Everything', mods: [{ stat: 'elation', value: box }], turns: Infinity })
    sim.advance(u, 0.3)
    // E1: all allies' Elation DMG merrymakes +15% while Aha is present.
    if (eid >= 1) for (const a of sim.allies(u.side)) if (a.kind === 'char') sim.addBuff(a, { id: 'aha_e1_mm', name: 'Who Giggled at the Primordial Hush?', sourceId: u.id, turns: Infinity, mods: [{ stat: 'merrymake', value: 0.15 }] })
    // E6: every enemy always carries Elation Debt worth at least 20% of Max HP.
    if (eid >= 6) for (const e of sim.livingEnemiesOf(u)) applyDebt(sim, u, e, 0, 6)
  },
  onWaveStart(sim, u, ctx) {
    if (((ctx.eidolon as number) ?? 0) < 6) return
    for (const e of sim.livingEnemiesOf(u)) applyDebt(sim, u, e, 0, 6)
  },
  onTurnStart(sim, u, ctx) {
    const rt = art(sim, u)
    const wasAscended = (rt.faces ?? 0) > 0
    if ((rt.faces ?? 0) > 0) {
      rt.faces = (rt.faces ?? 0) - 1
      if (rt.faces <= 0) sim.announceState(u, 'Faces of Elation', false)
    }
    refreshFaces(sim, u, ctx)
    if (wasAscended && (rt.faces ?? 0) <= 0) sim.refreshElationAscension()
  },
  onTurnEnd(sim, u, ctx) {
    // "This can trigger again after Aha's turn ends."
    art(sim, u).punchHit = false
    tryPunchTalent(sim, u, ctx)
  },
  onUnitDeath(sim, u) {
    art(sim, u).faces = 0
    sim.refreshElationAscension()
  },
  decide(sim, u, ctx) {
    if ((art(sim, u).wish ?? 0) >= wishThreshold(ctx) && sim.livingEnemiesOf(u).length) return { kind: 'ult' }
    const hasAlly = sim.allies(u.side).some(a => a.kind === 'char' && a.id !== u.id && !a.dead)
    if (hasAlly && sim.sp() >= 1) return { kind: 'skill' }
    return { kind: 'basic' }
  },
  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const rt = art(sim, u)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return

    if (action.kind === 'ult') {
      if ((rt.wish ?? 0) < wishThreshold(ctx)) return
      consumeWishForUlt(sim, u, ctx)
      ctx.ultCastSeq = ((ctx.ultCastSeq as number) ?? 0) + 1
      sim.advance(u, mult(PID, 'ult_a5', lv.ult))
      rt.faces = mult(PID, 'ult_a6', lv.ult)
      sim.announceState(u, 'Faces of Elation', true)
      refreshFaces(sim, u, ctx)
      sim.refreshElationAscension()
      for (const e of enemies) elationHit(sim, u, e, mult(PID, 'ult_a2', lv.ult), 'Aha! Let There Be Laughter', 'Quantum', true, elationPool(sim, u, eid))
      const instances = mult(PID, 'ult_a3', lv.ult)
      for (let i = 0; i < instances; i++) {
        const pool = sim.livingEnemiesOf(u)
        if (!pool.length) break
        const e = pool[Math.floor(sim.rng() * pool.length)]
        const base = mult(PID, 'ult_a4', lv.ult) * (eid >= 4 ? 1.25 : 1)
        elationHit(sim, u, e, base, 'Aha! Let There Be Laughter (bounce)', 'Quantum', true, elationPool(sim, u, eid))
      }
      if (eid >= 6 && !rt.firstUlt) {
        rt.firstUlt = true
        sim.advance(u, 1.0)
        sim.gainPunchline(100, u)
      }
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      // Enable the Emanator on the strongest other ally, then the Skill's Follow-Up ATK.
      const allies = sim.allies(u.side).filter(a => a.kind === 'char' && a.id !== u.id && !a.dead)
      if (allies.length) {
        const requested = allyTargetOf(sim, action, allies)
        const target = requested ?? allies.reduce((m, a) => (eff(a).atk > eff(m).atk ? a : m), allies[0])!
        for (const a of allies) sim.removeBuff(a, EMANATOR)
        sim.addBuff(target, { id: EMANATOR, name: 'Emanator of Elation', sourceId: u.id, turns: Infinity, mods: [{ stat: 'elation', value: mult(PID, 'skill', lv.skill) }] })
        sim.log(`This Emanator Was Certified by Aha™: ${target.name} is the Emanator of Elation (+${(mult(PID, 'skill', lv.skill) * 100).toFixed(0)}% Elation)`)
      }
      sim.runFollowUp({ source: u.name, sourceId: u.id, abilityName: 'This Emanator Was Certified by Aha™' }, () => {
        // Skill's Follow-Up ATK: Elation DMG tagged as a Follow-Up ATK (not an Elation Skill).
        for (const e of sim.livingEnemiesOf(u)) elationHit(sim, u, e, mult(PID, 'skill_a2', lv.skill), 'This Emanator Was Certified by Aha™', 'Quantum', true, elationPool(sim, u, eid), false, false, false, ['fua'], 'fua')
        // Bonus "A Prank on Aeons": additionally 20% Elation DMG of the Emanator's Type and +1 SP.
        const eman = emanatorTarget(sim, u)
        if (eman) {
          for (const e of sim.livingEnemiesOf(u)) elationHit(sim, u, e, 0.2, 'A Prank on Aeons', eman.elem, true, elationPool(sim, u, eid), true, false, true)
          sim.gainSp(1)
        }
      })
      onOwnAbility(sim, u, ctx)
      return
    }

    sim.gainSp(1)
    const t = manualTarget(sim, action, enemies[0])!
    elationHit(sim, u, t, mult(PID, 'basic', lv.basic), 'Starfrost, Showtime!', 'Quantum', true, elationPool(sim, u, eid))
    onOwnAbility(sim, u, ctx)
  },

  /** Punchline reached 40: trigger Wishpower + team CRIT DMG immediately on any pool change. */
  onPunchlineChange(sim, u, delta, _before, _after, ctx) {
    if (delta > 0) tryPunchTalent(sim, u, ctx)
  },

  /** Talent: allies' first Punchline of 40 grants Wishpower + team CRIT DMG; Aha Instant tally and
   *  Aeonic Authority debt ride every damaging hit. */
  onAfterAttack(sim, attacker, target, dmgType, ctx, dmg) {
    const u = unitOfKit(sim, PID)
    if (!u || attacker.side !== 'ally' || target.side !== 'enemy') return
    const rt = art(sim, u)
    const eid = (sim.rt(u).eidolon as number) ?? 0
    if (typeof dmg === 'number' && dmg > 0) {
      rt.instantTally = (rt.instantTally ?? 0) + dmg
      applyDebt(sim, u, target, dmg, eid)
    }
    tryPunchTalent(sim, u, sim.rt(u))
  },

  /** Aha Instant: Elation Skill "Yes Aha At Full Moon" — AoE Elation DMG + True DMG share of the
   *  non-True DMG allies dealt during the instant. */
  onAhaInstant(sim, u, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const rt = art(sim, u)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return
    sim.fireElationSkill(u, 'yes_aha_at_full_moon')
    elationSkillHit(sim, u, enemies[0], mult(PID, 'el_skill', lv.el_skill), 'Yes Aha At Full Moon', 'Quantum', true, elationPool(sim, u, eid))
    for (const e of enemies.slice(1)) elationSkillHit(sim, u, e, mult(PID, 'el_skill', lv.el_skill), 'Yes Aha At Full Moon', 'Quantum', true, elationPool(sim, u, eid))
    const tally = rt.instantTally ?? 0
    if (tally > 0) {
      const share = (tally * mult(PID, 'el_skill_a2', lv.el_skill) * (eid >= 4 ? 1.25 : 1)) / Math.max(1, enemies.length)
      for (const e of sim.livingEnemiesOf(u)) sim.trueDamage(u, e, Math.round(share))
      sim.log(`Yes Aha At Full Moon: ${Math.round(share)} True DMG per enemy from ${Math.round(tally)} ally DMG this instant`)
    }
    rt.instantTally = 0
    // Talent: after using Basic ATK, Skill, or Elation Skill, Aha gains Wishpower.
    onOwnAbility(sim, u, ctx)
  },

  /** Skill: the Emanator of Elation gains Wishpower for Aha at the start of their turn (#6). */
  onAllyTurnStart(sim, ally, ctx) {
    const u = unitOfKit(sim, PID)
    if (!u || !ally.buffs.some(b => b.id === EMANATOR)) return
    gainWish(sim, u, ctx, mult(PID, 'skill_a6', levelsOf(ctx).skill))
  },

  /** Bonus "A Carnival in Whimsy": healing/shield from a teammate grants 1 Wishpower once per Ult cycle. */
  onAllyHeal(sim, target, _amount, ctx, src) {
    const u = unitOfKit(sim, PID)
    if (!u || !src || src.id === u.id || target.id !== u.id) return
    const rt = art(sim, u)
    if (rt.carnivalUsed) return
    rt.carnivalUsed = true
    gainWish(sim, u, sim.rt(u), 1)
  },
  onAllyShield(sim, target, _amount, ctx, src) {
    const u = unitOfKit(sim, PID)
    if (!u || !src || src.id === u.id || target.id !== u.id) return
    const rt = art(sim, u)
    if (rt.carnivalUsed) return
    rt.carnivalUsed = true
    gainWish(sim, u, sim.rt(u), 1)
  },
  onSelfUlt(sim, u, ctx) {
    // Reset the Carnival per-Ult trigger and keep E6's minimum Elation Debt present.
    art(sim, u).carnivalUsed = false
    if (((ctx.eidolon as number) ?? 0) >= 6) for (const e of sim.livingEnemiesOf(u)) applyDebt(sim, u, e, 0, 6)
  },
}
