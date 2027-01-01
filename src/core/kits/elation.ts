// Kits of the Elation path, merged from the former per-character modules (7 kits).
// Bodies are verbatim; only module-local names that collided across kits are suffixed with their kit id.
import { levelsOf, eid, blastTargetsOf, manualTarget, decideByPattern, unitOfKit, payUlt, type KitDef, type KitRuntime, type SimApi } from '../kit'
import type { DmgType, Unit, Elem } from '../entities/Unit'
import type { Buff } from '../effects/Buff'
import { mult, PROG } from '../progression'
import { eff } from '../combat/StatResolver'
import { engageFarming, engagePoolsReset, greatEncore, gainPunchline, isElation, elationAscended, elationAscensionLevel, elationHit, elationSkillHit, punchlineMult, bonusCbElationHit, bonusElationHit, bonusElationSkillHit, elationParticipantId } from '../elation'
import { elationLevelMultiplier } from '../combat/LevelMultiplier'

// ===== sparxie  (was sparxie.ts) =====
function pick(sim: SimApi, u: Unit): Unit | undefined {
  const list = sim.livingEnemiesOf(u)
  if (!list.length) return undefined
  return list.reduce((m, e) => (e.hp < m.hp ? e : m), list[0])
}

/** Main + adjacent targets of a Blast attack (the same set `hitBlast` hits).
 *  150104 resolves its "adjacent" Elation hit and its random Talent instances
 *  against the enemies actually attacked, not the whole field. */
/** Thrill offsets Sparxie's Skill Point consumption (consuming Thrill counts as consuming SP). */
function spendSpWithThrill(sim: SimApi, u: Unit, rt: KitRuntime): boolean {
  const thrill = (rt.thrill as number) ?? 0
  const before = sim.sp()
  if (thrill > 0) {
    rt.thrill = thrill - 1
    sim.spendEquivalentSp(1, 'Thrill')
    sim.log(`${u.name} spends 1 SP from Thrill (Thrill ${rt.thrill}, SP pool ${before}→${sim.sp()})`)
    // E2 #AudienceKnows: each Thrill consumed → CRIT DMG +10% for 2 turns, up to 4 stacks
    if (((rt.eidolon as number) ?? 0) >= 2) {
      const st = Math.min(4, ((rt.sparxieE2 as number) ?? 0) + 1)
      rt.sparxieE2 = st
      sim.removeBuff(u, 'sparxie_e2')
      sim.addBuff(u, { id: 'sparxie_e2', name: '#AudienceKnows', mods: [{ stat: 'critDmg', value: 0.10 * st }], turns: 2 })
    }
    return true
  }
  const ok = sim.spendSp(1)
  if (ok) sim.log(`${u.name} spends 1 Skill Point (SP ${before}→${sim.sp()})`)
  return ok
}

/** Bloom! Winner Takes All: the enhanced Basic finisher. Uses the current Engagement
 *  Farming stacks, grants its own 40 Energy / +1 SP and then the caller ends the state. */
function sparxieBloom(sim: SimApi, u: Unit, rt: KitRuntime, lv: ReturnType<typeof levelsOf>, t: Unit): void {
  const stacks = Math.max(1, (rt.engageCount as number) ?? 1)
  const main = mult('sparxie', 'basic_en', lv.basic) + stacks * mult('sparxie', 'engage', lv.skill)
  const adj = mult('sparxie', 'basic_en_a2', lv.basic) + stacks * mult('sparxie', 'engage_a2', lv.skill)
  sim.gainSp(1)
  sim.gainEnergy(u, 40)
  const attacked = blastTargetsOf(sim, u, t)
  sim.hitBlast(u, t,
    { type: 'basic', elem: 'Fire', mult: main, toughDmg: 20, label: 'Bloom (main)' },
    { type: 'basic', elem: 'Fire', mult: adj, toughDmg: 10, label: 'Bloom (adj)' })
  const adjT = attacked.filter(e => e.id !== t.id)
  bonusCbElationHit(sim, u, t, mult('sparxie', 'talent_a3', lv.talent), 'Sleight (main)')
  for (const e of adjT) if (!e.dead) bonusCbElationHit(sim, u, e, mult('sparxie', 'talent_a4', lv.talent), 'Sleight (adj)')
  for (let i = 0; i < stacks; i++) {
    const live = attacked.filter(e => !e.dead)
    if (!live.length) break
    bonusCbElationHit(sim, u, sim.rngPick(live), mult('sparxie', 'talent', lv.talent), `Sleight (stream ${i + 1}/${stacks})`, 'Fire')
  }
}

/** Effective SP available to Sparxie = pool + Thrill banks. */
function effSp(sim: SimApi, rt: KitRuntime): number {
  return sim.sp() + ((rt.thrill as number) ?? 0)
}

/** A4 (Dazzling! Persona Kaleidoscope): per #Elation chars on team, Ult additionally
 *  gains 2/4/8 Punchline and 1/1/4 Thrill. */
function a4Dazzling(sim: SimApi, u: Unit, rt: KitRuntime): void {
  const elationCount = sim.allies('ally').filter(a => isElation(sim, a)).length
  const punchlineGain = elationCount >= 3 ? 8 : elationCount === 2 ? 4 : 2
  const thrillGain = elationCount >= 3 ? 4 : 1
  gainPunchline(sim, punchlineGain, u)
  rt.thrill = ((rt.thrill as number) ?? 0) + thrillGain
  sim.log(`${u.name} A4 Dazzling! (+${punchlineGain} Punchline, +${thrillGain} Thrill, ${elationCount} Elation ally)`)
}

/** A2 Frenzy! Palette of Truth and Lies: all allies +8% CRIT DMG per current Punchline (cap +80%).
 *  E1 #GoingViral #WhoIsShe: all allies +1.5% All-Type RES PEN per Punchline (cap +15%).
 *  Both ride the shared Punchline pool, so they are re-derived whenever it changes. */
function refreshSparxiePunchlineBuffs(sim: SimApi, u: Unit): void {
  const pool = sim.punchline
  const eid = (sim.rt(u).eidolon as number) ?? 0
  const cd = Math.min(0.8, pool * 0.08)
  const pen = eid >= 1 ? Math.min(0.15, pool * 0.015) : 0
  for (const a of sim.allies('ally')) {
    if (a.kind !== 'char' || a.dead) continue
    sim.removeBuff(a, 'sparxie_a2')
    if (cd > 0) sim.addBuff(a, { id: 'sparxie_a2', name: 'Frenzy! Palette of Truth and Lies', mods: [{ stat: 'critDmg', value: cd }], turns: Infinity })
    sim.removeBuff(a, 'sparxie_e1')
    if (pen > 0) sim.addBuff(a, { id: 'sparxie_e1', name: '#GoingViral #WhoIsShe RES PEN', mods: [{ stat: 'resPenAll', value: pen }], turns: Infinity })
  }
}

export const sparxieKit: KitDef = {
  id: 'sparxie',
  name: 'Sparxie',
  elem: 'Fire',
  energyMax: 160,
  base: { ...PROG.sparxie.base, level: 80, critRate: 0.05, critDmg: 0.5, path: 'Elation' },
  // 150107 "Content Monetization": Fire DMG 50% ATK to all enemies + 2 Skill Points at battle start.
  technique: {
    name: 'Content Monetization',
    kind: 'attack',
    apply(sim, u) {
      if (!sim.livingEnemiesOf(u).length) return
      sim.hitAoe(u, { type: 'basic', elem: 'Fire', mult: 0.5, toughDmg: 10, label: 'Content Monetization' })
      sim.gainSp(2)
    },
  },
  onStart(sim, u, ctx) {
    u.aggro = 100
    const rt = sim.rt(u)
    rt.thrill = 0
    rt.livestream = false
    rt.engageLeft = 0
    rt.engageCount = 0
    rt.skillUses = 0
    // Gift pools per skill chain (real law, vash transcript "The Actual Probability of Sparxie's Skill")
    rt.engageGrand = 3
    rt.engageMinor = 25
    rt.engagePity = 0
    const atk = eff(u).atk
    if (atk > 2000) {
      const elat = Math.min(0.8, Math.floor((atk - 2000) / 100) * 0.05)
      sim.addBuff(u, { id: 'sparxie_a0', name: 'Sweet! Punchline Signing', mods: [{ stat: 'elation', value: elat }], turns: Infinity })
    }
    // E6 BuiltDifferent: All-Type RES PEN +20% (permanent)
    if (((ctx.eidolon as number) ?? 0) >= 6) {
      sim.addBuff(u, { id: 'sparxie_e6', name: '#BuiltDifferent #GoingExtinct', mods: [{ stat: 'resPenAll', value: 0.20 }], turns: Infinity })
    }
    rt.sparxieE2 = 0
    refreshSparxiePunchlineBuffs(sim, u)
  },
  onTurnStart(sim, u) {
    refreshSparxiePunchlineBuffs(sim, u)
  },
  onAllyTurnStart(sim, _ally) {
    const u = unitOfKit(sim, 'sparxie')
    if (u) refreshSparxiePunchlineBuffs(sim, u)
  },
  onPunchlineChange(sim, u) {
    refreshSparxiePunchlineBuffs(sim, u)
  },
  onElationAscension(sim, _u, active) {
    // Faces of Elation ★ Hat Trick: ascended allies ignore 15% DEF when dealing DMG.
    for (const a of sim.allies('ally')) {
      if (a.kind !== 'char' || a.dead) continue
      sim.removeBuff(a, 'sparxie_hattrick_def')
      if (active) sim.addBuff(a, { id: 'sparxie_hattrick_def', name: 'Faces of Elation ★ Hat Trick', mods: [{ stat: 'defIgnore', value: 0.15 }], turns: Infinity })
    }
  },
  decide(sim, u, _ctx) {
    if (u.energy >= u.maxEnergy) return { kind: 'ult' }
    const rt = sim.rt(u)
    // Enhancement loop: start/refresh Engagement Farming with Skill (costs 1 SP/Thrill),
    // then finish with the enhanced Basic. Auto builds up to 3 stacks before Bloom.
    if (rt.livestream === true && ((rt.engageCount as number) ?? 0) < 2 && ((rt.skillUses as number) ?? 0) < 20 && effSp(sim, rt) >= 1) return { kind: 'skill' }
    if (rt.livestream === true && (rt.engageLeft as number) > 0) return { kind: 'basic' }
    if (effSp(sim, rt) >= 1) return { kind: 'skill' }
    return { kind: 'basic' }
  },
  /** Aha Instant: Sparxie uses her Elation Skill (the Great Encore) 1 time. The
   *  simulator grants her a Certified Banger state (punchline taken into the
   *  instant) afterwards — see simulator.ahaTurn. */
  onAhaInstant(sim, u, ctx) {
    greatEncore(sim, u, ctx)
  },
  onAhaEnd(sim, u, ctx) {
    const eid = (ctx.eidolon as number) ?? 0
    const rt = sim.rt(u)
    // E1 #GoingViral: at the end of Aha Instant, gain 5 Punchline.
    if (eid >= 1) sim.gainPunchline(5, u)
    // E2 #AudienceKnows: at the end of Aha Instant, gain 1 extra turn and 2 Thrill.
    if (eid >= 2) {
      rt.thrill = ((rt.thrill as number) ?? 0) + 2
      sim.grantExtraTurn(u)
    }
    refreshSparxiePunchlineBuffs(sim, u)
  },
  perform(sim, u, action, ctx) {
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return
    const lv = levelsOf(ctx)
    const rt = sim.rt(u)
    const eid = (ctx.eidolon as number) ?? 0

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      gainPunchline(sim, 2, u)
      if (eid >= 4) {
        gainPunchline(sim, 5, u)
        sim.addBuff(u, { id: 'sparxie_e4', name: '#LockedIn #FaceCard', mods: [{ stat: 'elation', value: 0.36 }], turns: 3 })
      }
      a4Dazzling(sim, u, rt)
      refreshSparxiePunchlineBuffs(sim, u)
      const elation = eff(u).elation
      const multUlt = mult('sparxie', 'ult', lv.ult) + mult('sparxie', 'ult_a2', lv.ult) * elation
      for (const e of enemies) sim.hit(u, e, { type: 'ult', elem: 'Fire', mult: multUlt, toughDmg: 15, label: "Party's Wildin'" })
      // Sleight (ult): CB-produced Elation DMG — no CB → no damage. 150104 is a Talent,
      // so its multiplier scales with the Talent level (E5), not the Ultimate level.
      if (sim.cbOf(u) <= 0) sim.log(`${u.name}: Ultimate Sleight skipped (no Certified Banger)`)
      for (const e of enemies) bonusCbElationHit(sim, u, e, mult('sparxie', 'talent_a2', lv.talent), 'Sleight (Ult)')
      return
    }

    if (action.kind === 'skill' && spendSpWithThrill(sim, u, rt)) {
      // 150102 sp_base is null: the skill grants no Energy. One turn: start/refresh the
      // livestream, run Engagement Farming (each press costs 1 SP/Thrill), then Bloom.
      sim.logger.emit({ type: 'ABILITY_USED', source: u.name, sourceId: u.id, payload: { action: 'skill', abilityName: "Boom! Sparxicle's Poppin'" } })
      rt.skillUses = ((rt.skillUses as number) ?? 0) + 1
      if ((rt.skillUses as number) > 20) {
        rt.livestream = false
        rt.engageLeft = 0
        rt.engageCount = 0
        engagePoolsReset(sim, u)
        sim.log(`${u.name}: Enhancement disabled (SkillUseCount > 20)`)
        return
      }
      if (rt.livestream !== true) {
        rt.livestream = true
        rt.engageCount = 1
        rt.engageLeft = mult('sparxie', 'skill', lv.skill)
      } else {
        rt.engageCount = Math.min(20, ((rt.engageCount as number) ?? 0) + 1)
      }
      engageFarming(sim, u)
      refreshSparxiePunchlineBuffs(sim, u)
      while (((rt.engageCount as number) ?? 0) < 20 && effSp(sim, rt) >= 1 && spendSpWithThrill(sim, u, rt)) {
        rt.engageCount = ((rt.engageCount as number) ?? 0) + 1
        engageFarming(sim, u)
        refreshSparxiePunchlineBuffs(sim, u)
      }
      const t = manualTarget(sim, action, pick(sim, u)!)
      if (t) sparxieBloom(sim, u, rt, lv, t)
      rt.livestream = false
      rt.engageLeft = 0
      rt.engageCount = 0
      rt.skillUses = 0
      engagePoolsReset(sim, u)
      sim.log(`${u.name} Boom! → Engagement Farming → Bloom (one action)`)
      return
    }

    // basic
    if (rt.livestream === true && (rt.engageLeft as number) > 0) {
      refreshSparxiePunchlineBuffs(sim, u)
      const t = manualTarget(sim, action, pick(sim, u)!)
      // Every skill press adds one stack (+20% main / +10% adjacent and one Talent
      // instance); the first press already counts as stack 1.
      const stacks = Math.max(1, (rt.engageCount as number) ?? 1)
      const main = mult('sparxie', 'basic_en', lv.basic) + stacks * mult('sparxie', 'engage', lv.skill)
      const adj = mult('sparxie', 'basic_en_a2', lv.basic) + stacks * mult('sparxie', 'engage_a2', lv.skill)
      // 150108 is a Basic ATK action: sp_base 40 Energy, bp_add 1 Skill Point.
      sim.gainSp(1)
      sim.gainEnergy(u, 40)
      // snapshot the attacked set before any of them can die
      const attacked = blastTargetsOf(sim, u, t)
      sim.hitBlast(u, t,
        { type: 'basic', elem: 'Fire', mult: main, toughDmg: 20, label: 'Bloom (main)' },
        { type: 'basic', elem: 'Fire', mult: adj, toughDmg: 10, label: 'Bloom (adj)' })
      // Sleight: CB-produced Elation DMG — no CB → no damage. 150104: #3% to the primary
      // target and #4% to its adjacent targets (not both to the primary).
      const adjT = attacked.filter(e => e.id !== t.id)
      bonusCbElationHit(sim, u, t, mult('sparxie', 'talent_a3', lv.talent), 'Sleight (main)')
      for (const e of adjT) if (!e.dead) bonusCbElationHit(sim, u, e, mult('sparxie', 'talent_a4', lv.talent), 'Sleight (adj)')
      // 150104: for every Engagement Farming instance, one extra instance of #1% Fire
      // Elation DMG "to 1 random attacked enemy target" — the Bloom's main + adjacent set.
      const stream = stacks
      for (let i = 0; i < stream; i++) {
        const live = attacked.filter(e => !e.dead)
        if (!live.length) break
        bonusCbElationHit(sim, u, sim.rngPick(live), mult('sparxie', 'talent', lv.talent), `Sleight (stream ${i + 1}/${stream})`, 'Fire')
      }
      // Raw 150108: Bloom finalizes the livestream; the next skill press starts a new chain.
      rt.livestream = false
      rt.engageLeft = 0
      rt.engageCount = 0
      rt.skillUses = 0
      engagePoolsReset(sim, u)
      refreshSparxiePunchlineBuffs(sim, u)
      sim.log(`${u.name} Bloom finalizes the livestream`)
    } else {
      engagePoolsReset(sim, u)  // skill chain ended with a basic attack: pools → 3/25, pity carries
      sim.gainSp(1)
      sim.gainEnergy(u, 20)
      const t = manualTarget(sim, action, pick(sim, u)!)
      sim.hit(u, t, { type: 'basic', elem: 'Fire', mult: mult('sparxie', 'basic', lv.basic), toughDmg: 10, label: 'Cat Got Your Flametongue?' })
    }
  },
}


// ===== yao_guang  (was yao_guang.ts) =====
/** Skill effect: "Decalight Unveils All" zone — allies gain a share of Yao Guang's Elation, +Punchline. */
function yaoSkill(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const lv = levelsOf(ctx)
  const rt = sim.rt(u)
  sim.gainEnergy(u, 30)
  rt.ygZone = mult('yao_guang', 'skill', lv.skill)
  // The Elation share is a converted stat: it must not include the Elation this same Zone
  // already grants (otherwise every recast grows the conversion). Subtract the live Zone's
  // own contribution (its share + E2's +16%) before multiplying.
  const zoneNow = sim.hasBuff(u, 'yg_zone') ? ((rt.ygZoneEl as number) ?? 0) : 0
  const elat = mult('yao_guang', 'skill_a2', lv.skill) * (eff(u).elation - zoneNow)
  const e2 = eid(ctx) >= 2 ? 0.16 : 0
  rt.ygZoneEl = elat + e2
  for (const a of sim.allies('ally')) {
    if (a.kind !== 'char' || a.dead) continue
    const mods: Array<{ stat: 'elation' | 'spdPct'; value: number }> = [{ stat: 'elation', value: elat }]
    if (eid(ctx) >= 2) {
      mods.push({ stat: 'elation', value: 0.16 }) // E2: additionally +16% Elation
      mods.push({ stat: 'spdPct', value: 0.12 }) // E2: all ally SPD+12%
    }
    sim.addBuff(a, { id: 'yg_zone', name: 'Decalight Unveils All', mods: mods as never, turns: Infinity })
  }
  // Skill 150202: while the Zone is active, using Basic or Skill grants #3 Punchline.
  sim.gainPunchline(mult('yao_guang', 'skill_a3', lv.skill), u)
  sim.log(`${u.name} Skill: Decalight Unveils All (zone, Elation share)`)
}

function yaoElationSkill(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const lv = levelsOf(ctx)
  const elv = lv.el_skill ?? lv.skill
  const enemies = sim.livingEnemiesOf(u)
  const pool = sim.punchlinePool()
  const boost = eid(ctx) >= 6 ? 2 : 1
  sim.fireElationSkill(u, 'let_thy_fortune')
  const woe = mult('yao_guang', 'el_skill_a3', elv)
  const turns = mult('yao_guang', 'el_skill_a4', elv)
  for (const e of enemies) sim.addBuff(e, { id: 'yg_woe', name: "Woe's Whisper DMG Taken+", mods: [{ stat: 'vulnAll', value: woe }], turns, debuff: true })
  for (const e of [...sim.allies('enemy')]) {
    if (!e.dead) elationSkillHit(sim, u, e, mult('yao_guang', 'el_skill_a2', elv) * boost, 'Let Thy Fortune Burst', u.elem, true, pool)
  }
  for (let i = 0; i < mult('yao_guang', 'el_skill_a5', elv); i++) {
    const targets = sim.allies('enemy').filter(x => !x.dead)
    if (!targets.length) break
    elationSkillHit(sim, u, sim.rngPick(targets), mult('yao_guang', 'el_skill_a6', elv) * boost, 'Let Thy Fortune (random)', u.elem, true, pool)
  }
  sim.gainSp(1)
}

export const yao_guangKit: KitDef = {
  id: 'yao_guang',
  name: 'Yao Guang',
  elem: 'Physical',
  energyMax: 180,
  base: { ...PROG.yao_guang.base, level: 80, critRate: 0.05, critDmg: 0.5 },
  cbDurationBonus: 1,
  // 150201 "Untethered Glimmer Sails Far": auto-uses Skill 1× at battle start, no SP.
  technique: {
    name: 'Untethered Glimmer Sails Far',
    kind: 'buff',
    zone: true,
    apply(sim, u, ctx) { yaoSkill(sim, u, ctx) },
  },
  decide(sim, u, ctx) {
    if ((ctx.skillPriority as number) < 0) return { kind: 'basic' }
    const zone = (sim.rt(u).ygZone as number) ?? 0
    // Skill only deploys/refreshes the Decalight Zone; while it is up, Basic is the
    // SP-positive/Punchline action. Spamming Skill just drains the team's SP.
    if (zone <= 0 && sim.sp() >= 1) return { kind: 'skill' }
    return { kind: 'basic' }
  },
  onAhaInstant(sim, u, ctx) {
    yaoElationSkill(sim, u, ctx)
  },
  perform(sim, u, action, ctx) {
    const enemies = sim.allies('enemy').filter(e => !e.dead)
    if (!enemies.length) return
    const lv = levelsOf(ctx)

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      sim.gainPunchline(mult('yao_guang', 'ult', lv.ult), u)
      // Faces of Elation ★ Mind Reading: while ascended, Ultimate restores 12 fixed Energy
      // and grants 10 Bliss (Punchline).
      if (elationAscended(sim)) {
        sim.gainEnergyFlat(u, 12)
        sim.gainPunchline(10, u)
        sim.log(`${u.name} Faces of Elation ★ Mind Reading: +12 Energy, +10 Bliss`)
      }
      for (const a of sim.allies('ally')) {
        if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'yg_rpen', name: 'Hexagram of Feathered Fortune', mods: [{ stat: 'resPenAll', value: mult('yao_guang', 'ult_a2', lv.ult) }], turns: mult('yao_guang', 'ult_a3', lv.ult) })
      }
      const fixP = eid(ctx) >= 1 ? 40 : mult('yao_guang', 'ult_a4', lv.ult)
      const ahaApi = sim as unknown as { aha?: Unit }
      const aha = ahaApi.aha
      if (aha) {
        if (eid(ctx) >= 4) {
          for (const a of sim.allies('ally')) {
            if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'yg_e4', name: 'Auspices Mirrored In Decalight', mods: [{ stat: 'elSkillDmg', value: 0.5 }], turns: 1, sourceId: aha.id, tickOnSource: true })
          }
        }
        // Extra Aha Instant with fixed Punchline; Aha's main timeline AV is untouched.
        sim.grantAhaExtra(fixP)
        sim.log(`${u.name}: Aha granted an extra Aha Instant (fixed Punchline ${fixP})`)
      }
      return
    }

    if (action.kind === 'skill') {
      if (sim.spendSp(1)) yaoSkill(sim, u, ctx)
      return
    }

    sim.gainSp(1) // Basic ATK regenerates 1 Skill Point
    sim.gainEnergy(u, 30) // Basic ATK Energy increases to 30
    const primary = manualTarget(sim, action, enemies[0])
    sim.hitBlast(u, primary, { type: 'basic', mult: mult('yao_guang', 'basic', lv.basic), elem: 'Physical', toughDmg: 30, label: 'Whistlebolt Sings Joy' }, { type: 'basic', mult: mult('yao_guang', 'basic_a2', lv.basic), elem: 'Physical', toughDmg: 15, label: 'Whistlebolt (adjacent)' })
  },

  onStart(sim, u, ctx) {
    const rt = sim.rt(u)
    rt.ygZone = 0
    rt.ygBoonBusy = false
    // A0 Amaze-In Grace: SPD ≥120 → Elation +30% + 1%/SPD (cap 200)
    const spd = u.base.spd
    if (spd >= 120) {
      const elat = 0.30 + Math.min(200, spd - 120) * 0.01
      sim.addBuff(u, { id: 'yg_a0', name: 'Amaze-In Grace', mods: [{ stat: 'elation', value: elat }], turns: Infinity })
    }
    // A1 Poised and Sated: CRIT DMG +60%
    sim.addBuff(u, { id: 'yg_a1', name: 'Poised and Sated', mods: [{ stat: 'critDmg', value: 0.6 }], turns: Infinity })
    // E1: while dealing Elation DMG, all allies ignore 20% of the target's DEF.
    if (eid(ctx) >= 1) {
      for (const a of sim.allies('ally')) {
        if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'yg_e1', name: 'Chuckle Chimes Where Jade Falls', mods: [{ stat: 'defIgnoreElation', value: 0.2 }], turns: Infinity })
      }
    }
    // E6: all allies Merrymake +25%
    if (eid(ctx) >= 6) {
      for (const a of sim.allies('ally')) {
        if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'yg_e6', name: 'Ferried Along the Astral Arc', mods: [{ stat: 'merrymake', value: 0.25 }], turns: Infinity })
      }
    }
  },

  onTurnStart(sim, u, _ctx) {
    const rt = sim.rt(u)
    if ((rt.ygZone as number) > 0) {
      rt.ygZone = (rt.ygZone as number) - 1
      if ((rt.ygZone as number) <= 0) {
        sim.log(`${u.name}: Decalight Zone ends`)
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'yg_zone')
      }
    }
  },

  /** Great Boon is a per-HIT reaction (golden: main hit → Boon → adjacent hit → Boon). It is safe
   *  per-hit because the talent's own Elation DMG no longer re-procs it (see `onAfterAttack`); the
   *  old `'attack'` window only masked the runaway loop and diverged from the verified trace. */
  onAfterAttack(sim, attacker, target, dmgType, ctx, _dmg, _tough, _ability, _applied, elationSkillAttack) {
    if (target.side !== 'enemy' || attacker.side !== 'ally') return
    const u = unitOfKit(sim, 'yao_guang')
    if (!u) return
    const rt = sim.rt(u)
    if (attacker === u && dmgType === 'basic' && sim.oncePerAttack('yao_guang:skill-punchline')) {
      // Skill 150202: while the Zone is active, a Basic ATK grants #3 Punchline.
      if ((rt.ygZone as number) > 0) sim.gainPunchline(mult('yao_guang', 'skill_a3', levelsOf(ctx).skill), u)
    }
    // Talent: Great Boon — while holding Certified Banger, ally attacks deal Elation DMG.
    // Boon sources the Elation/CB from the ally with the HIGHER Elation (attacker if it
    // beats Yao Guang's, else Yao Guang), while the hit is owned by the attacker (kills
    // -> attacker energy). Aha instant: only Elation Skill damage procs it.
    // "After an ally target USES AN ATTACK" → one Great Boon per attack (+1 more if the attack
    // spends Skill Points), regardless of how many hits/targets the attack has. Dedup by attackNo.
    // Boon's own Elation DMG must not re-proc the talent (it is emitted with noAfterAttack),
    // but a real Elation Skill attack DOES count (Yao's Elation Skill triggers Great Boon).
    if (dmgType === 'elation' && !elationSkillAttack) return
    if (rt.ygBoonBusy) return
    if (sim.cbOf(u) <= 0) return
    if (!sim.oncePerAttack('yao_guang:great-boon')) return
    rt.ygBoonBusy = true
    const lv = levelsOf(ctx)
    // "If this attack consumes Skill Points, additionally triggers Great Boon 1 time":
    // read the real per-action SP spend, not the ability type (free Skills spend nothing).
    const count = 1 + (sim.spentSpThisAction() ? 1 : 0)
    const src = eff(attacker).elation >= eff(u).elation ? attacker : u
    // "to 1 random target hit": stay inside the attack's hit target instead of any living
    // enemy. The per-attack dedup above resolves this on the first hit of the attack.
    const boonBase = mult('yao_guang', 'talent', lv.talent) * (elationAscended(sim) ? 1.2 : 1)
    for (let i = 0; i < count; i++) {
      if (!target || target.dead) break
      bonusCbElationHit(sim, attacker, target, boonBase, 'Great Boon', attacker.elem, src)
    }
    rt.ygBoonBusy = false
  },
}

// ===== trailblazer_elation  (was trailblazer_elation.ts) =====
const TID = 'trailblazer_elation'

/** Talent That Smile Hits Different: Lightning Elation DMG using the HIGHEST
 *  Certified Banger among all allies (docs: CB-based effects use the char's own CB;
 *  this specific talent reads the whole team). Static talents stack via max. */
function tbMaxCbHit(sim: SimApi, u: Unit, base: number, label: string): void {
  let hi = 0
  for (const a of sim.allies('ally')) hi = Math.max(hi, sim.cbOf(a))
  if (hi <= 0) return
  const elation = eff(u).elation
  const merrymake = eff(u).merrymake
  const m = elationLevelMultiplier(u.base.level) * base * (1 + elation) * punchlineMult(hi) * (1 + merrymake)
  for (const e of [...sim.livingEnemiesOf(u)]) {
    sim.hit(u, e, { type: 'elation', elem: 'Lightning', statValue: 1, mult: m, label, noSeq: true, noAfterAttack: true })
  }
}

/** I Said "Elation," Did I Stutter? — the TB Elation Skill.
 *  `fixedPunchline` = fixed Punchline points taken into account (when granted by the
 *  Ultimate with ult_a5), else the shared team pool. */
function elationSkill(sim: SimApi, u: Unit, ctx: KitRuntime, fixedPunchline?: number): void {
  const lv = levelsOf(ctx)
  const elv = lv.el_skill ?? lv.skill
  const eid = (ctx.eidolon as number) ?? 0
  sim.fireElationSkill(u, 'trailblazer_elation')
  const enemies = sim.livingEnemiesOf(u)
  // E4: enemies take +10% DMG (vulnAll) for 2 turns
  if (eid >= 4) {
    for (const e of enemies) sim.addBuff(e, { id: 'tb_ela_e4', name: 'Save the World, Just Because DMG Taken+', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 2 })
  }
  // E6: self CRIT DMG +100%, 3 turns
  if (eid >= 6) sim.addBuff(u, { id: 'tb_ela_e6', name: 'The Cosmic Legend Cometh', mods: [{ stat: 'critDmg', value: 1.0 }], turns: 3 })
  if (enemies.length === 0) return
  const el = eff(u).elation
  const merry = eff(u).merrymake
  const skill = eff(u).elSkillDmg
  const pmult = punchlineMult(fixedPunchline ?? sim.punchlinePool())
  const m = (base: number) => elationLevelMultiplier(u.base.level) * base * (1 + el) * pmult * (1 + merry) * (1 + skill)
  const n = mult(TID, 'el_skill', elv) // 8 random-target instances
  for (let i = 0; i < n; i++) {
    const e = sim.rngPick(enemies)
    if (e.dead || e.hp <= 0) continue
    sim.hit(u, e, { type: 'elation', elem: 'Lightning', statValue: 1, mult: m(mult(TID, 'el_skill_a2', elv)), label: 'I Said "Elation," Did I Stutter? (random)' })
  }
  // last: el_skill_a3%, split evenly among all enemies
  const each = mult(TID, 'el_skill_a3', elv) / enemies.length
  for (const e of enemies) {
    if (e.dead || e.hp <= 0) continue
    sim.hit(u, e, { type: 'elation', elem: 'Lightning', statValue: 1, mult: m(each), label: 'I Said "Elation," Did I Stutter? (split)' })
  }
}

// {NICKNAME} — The Elation path
export const trailblazerElationKit: KitDef = {
  id: TID,
  name: 'Trailblazer (Elation)',
  elem: 'Lightning',
  energyMax: 160,
  base: { ...PROG.trailblazer_elation.base, level: 80, critRate: 0.05, critDmg: 0.5, path: 'Elation' },
  // #800713 "We Are So Back!" (Technique): all allies' Elation +30% (low-roll) or +20% (high-roll) for 3 turns.
  technique: {
    name: 'We Are So Back!',
    kind: 'buff',
    apply(sim, u, _ctx) {
      const v = sim.rng() < 0.1 ? 0.3 : 0.2
      for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'tb_el_tech', name: 'We Are So Back! (Elation)', mods: [{ stat: 'elation', value: v }], turns: 3 })
      sim.log(`${u.name} Technique: allies +${Math.round(v * 100)}% Elation (3t)`)
    },
  },

  onStart(sim, u, _ctx) {
    // A2 "Screw It, We Ball": CRIT Rate +15%.
    sim.addBuff(u, { id: 'tb_el_crit', name: 'Screw It, We Ball', mods: [{ stat: 'critRate', value: 0.15 }], turns: Infinity })
    const atk = eff(u).atk
    if (atk > 1000) {
      const elat = Math.min(0.6, Math.floor((atk - 1000) / 200) * 0.1)
      sim.addBuff(u, { id: 'tb_el_a0', name: 'On Cloud Nine', mods: [{ stat: 'elation', value: elat }], turns: Infinity })
    }
  },

  decide(sim, u, ctx) {
    if (u.energy >= u.maxEnergy) return { kind: 'ult' }
    return decideByPattern(sim, u, ctx) // skill-priority: builds Certified Banger
  },

  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const rt = sim.rt(u)
    const enemies = sim.livingEnemiesOf(u)

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      gainPunchline(sim, mult(TID, 'ult_a6', lv.ult), u) // +5 Punchline
      const e1 = eid >= 1 ? Math.min(3, (rt.tbElaE1 as number) ?? 0) : 0
      // Enchanted Praise: one designated ally
      const allies = sim.allies('ally').filter(a => a.kind === 'char' && a.id !== u.id)
      const ela = allies.filter(a => isElation(sim, a))
      let pick: Unit | undefined
      if (ela.length) pick = ela[0]
      else if (allies.length) pick = allies.reduce((best, a) => (eff(a).atk > eff(best).atk ? a : best), allies[0])
      const chosen = action.targetId ? sim.find(action.targetId) : undefined
      if (chosen && chosen.side === u.side && chosen.kind === 'char' && !chosen.dead && chosen.id !== u.id) pick = chosen
      if (pick) {
        sim.addBuff(pick, { id: 'tb_ela_ult', name: 'May the Trailblaze Fly You Starward', mods: [{ stat: 'critDmg', value: mult(TID, 'ult', lv.ult) }], turns: mult(TID, 'ult_a2', lv.ult) })
        // 800903: also dispels Crowd Control debuffs on the target.
        sim.dispel(pick, u)
        if (eid >= 2) sim.addBuff(pick, { id: 'tb_ela_e2', name: 'History in the Making', mods: [{ stat: 'elation', value: 0.12 }], turns: 2 })
        if (isElation(sim, pick)) {
          // has an Elation Skill: +CB, immediately use that Elation Skill 1 time
          // with the fixed Punchline amount ult_a5
          const eps = mult(TID, 'ult_a4', lv.ult) + 2 * e1
          sim.addCb(pick, eps)
          const fixedP = mult(TID, 'ult_a5', lv.ult)
          if (pick === u) elationSkill(sim, u, ctx, fixedP)
          else sim.elationSkillOf(pick, fixedP)
        } else if (e1 > 0) {
          sim.addCb(pick, 2 * e1) // E1: extra CB to ally targets
          sim.advance(pick, mult(TID, 'ult_a3', lv.ult))
        } else {
          sim.advance(pick, mult(TID, 'ult_a3', lv.ult))
        }
      }
      rt.tbElaE1 = 0
      sim.gainSp(1) // Screw It, We Ball: after ult, +1 SP
      return
    }

    if (action.kind === 'skill' && sim.spendSp(1)) {
      sim.gainEnergy(u, 30)
      for (const e of enemies) {
        sim.hit(u, e, { type: 'skill', elem: 'Lightning', mult: mult(TID, 'skill', lv.skill), toughDmg: 10, label: 'Let the Storm Rage On' })
      }
      sim.addCb(u, mult(TID, 'skill_a2', lv.skill)) // 20 CB to self
      rt.tbElaE1 = Math.min(3, ((rt.tbElaE1 as number) ?? 0) + 1) // E1 stack
      // Aha, Sic 'Em!: ally Elation Skill → TB's next Skill +2 CB
      if ((rt.tbElaAhaLeft as number) > 0) {
        sim.addCb(u, 2)
        rt.tbElaAhaLeft = (rt.tbElaAhaLeft as number) - 1
      }
      // Talent: while holding CB, Skill additionally deals Lightning Elation DMG
      // (highest CB among all allies)
      if (sim.cbOf(u) > 0) tbMaxCbHit(sim, u, mult(TID, 'talent_a3', lv.talent), 'That Smile Hits Different')
      return
    }

    sim.gainSp(1)
    sim.gainEnergy(u, 20)
    const t = manualTarget(sim, action, enemies[0])
    sim.hit(u, t, { type: 'basic', elem: 'Lightning', mult: mult(TID, 'basic', lv.basic), toughDmg: 10, label: 'Make Some Noise', split: [0.5, 0.5] })
  },

  // Talent That Smile Hits Different: after using an attack, +talent% Energy and
  // +talent_a2 Punchline (once per attack).
  onAfterAttack(sim, attacker, _target, _dmgType, ctx) {
    if (attacker.kitId !== TID) return
    if (!sim.oncePerAttack('trailblazer_elation:talent')) return
    sim.gainEnergyFlat(attacker, mult(TID, 'talent', levelsOf(ctx).talent))
    gainPunchline(sim, mult(TID, 'talent_a2', levelsOf(ctx).talent), attacker)
  },

  // Aha Instant ({K}nutty Banger): TB uses her own Elation Skill
  onAhaInstant(sim, u, ctx) {
    elationSkill(sim, u, ctx)
  },

  // A3 "Aha, Sic 'Em!": either the TB or an ally using an Elation Skill arms +2 CB for TB's next Skill.
  onElationSkill(sim, _user, _ctx) {
    const tb = unitOfKit(sim, TID)
    if (!tb) return
    const rt = sim.rt(tb)
    rt.tbElaAhaLeft = ((rt.tbElaAhaLeft as number) ?? 0) + 1
  },
}

// ===== pearl  (was pearl.ts) =====
const PID = 'pearl'

function rt(sim: SimApi, u: Unit): KitRuntime {
  return sim.rt(u)
}

function pearlOf(sim: SimApi): Unit | undefined {
  return sim.allies('ally').find(a => a.kitId === PID)
}

/** Elation-path characters on the team (drives Pearl's tiered Elation effects). */
function elationCount(sim: SimApi): number {
  return sim.allies('ally').filter(a => a.kind === 'char' && isElation(sim, a)).length
}

/** Pearl's Certified Banger = Repellency pool. 1 CB = 200 Repellency; cap 50 CB
 *  (10000), or 75 while Path of Elation is ascended (Faces of Elation ★ Leaping Off the Page). */
function addRep(sim: SimApi, r: KitRuntime, pts: number): void {
  const cap = (elationAscended(sim) ? 75 : 50) * 200
  r.pearlRep = Math.min(cap, ((r.pearlRep as number) ?? 0) + pts * 200)
}
function rep(r: KitRuntime): number {
  return (r.pearlRep as number) ?? 0
}

/** Elation DMG whose Elation/Punchline/Merrymake come from `src` while the hit is owned by `owner`. */
function elationFrom(sim: SimApi, owner: Unit, src: Unit, t: Unit, base: number, elem: Elem, label: string, elSkill = false): void {
  const skill = elSkill ? eff(src).elSkillDmg : 0
  const m = elationLevelMultiplier(owner.base.level) * base * (1 + eff(src).elation) * punchlineMult(sim.punchlinePool()) * (1 + eff(src).merrymake) * (1 + skill)
  sim.hit(owner, t, { type: 'elation', elem, statValue: 1, mult: m, label })
}

function pickArchetype(sim: SimApi, u: Unit, ctx: KitRuntime): Unit | undefined {
  const chars = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== u.id)
  if (!chars.length) return undefined
  const main = ctx.mainDpsId as string | undefined
  if (main) {
    const m = chars.find(a => a.id === main || a.kitId === main)
    if (m) return m
  }
  const ela = chars.filter(a => isElation(sim, a))
  const pool = ela.length ? ela : chars
  return pool.reduce((b, a) => (eff(a).atk > eff(b).atk ? a : b), pool[0])
}

/** A2 Sensory Latitude: Enhanced Basic ATK or Skill dispels 1 debuff from all allies. */
function pearlDispel(sim: SimApi, u: Unit): void {
  sim.dispelAllies(u)
}

/**
 * Pearl — Elation (Ice), DEF-scaling healer/support (id 78).
 * Basic "Brushstroke: Trace the Severed Stream": Ice %DEF single.
 * Skill "Relume Life's Light": +15 Certified Banger + DEF heal all (+ extra lowest-HP).
 * Ult "Appraise Soul's Ground": +20 CB, "Deep Learning" on a designated ally (Aesthetic Archetype),
 *   advance (tiered by Elation count) + extra turn at 4+ Elation; enhanced Basic ATK while active.
 * Talent "Grow Grace from Grit": CB = Repellency (200/CB, cap 50) blocks 60% incoming ally DMG;
 *   ally ≤50% HP takes −30%.
 * Elation Skill "Dissolve Reason into Elation": allies deal extra Elation DMG after their next attack.
 */
export const pearlKit: KitDef = {
  id: PID,
  name: 'Pearl',
  elem: 'Ice',
  energyMax: 180,
  base: {
    ...PROG.pearl.base,
    level: 80,
    critRate: 0.05,
    critDmg: 0.5,
  },
  // #150904 "Recast Masterwork in Nacre" (Technique): +20 Certified Banger (Repellency) and
  // "Deep Learning" (2 charges) on the Aesthetic Archetype ally.
  technique: {
    name: 'Recast Masterwork in Nacre',
    kind: 'buff',
    apply(sim, u, ctx) {
      const r = rt(sim, u)
      addRep(sim, r, 20)
      const arch = pickArchetype(sim, u, ctx)
      if (arch) {
        r.pearlArchetype = arch.id
        r.pearlDeep = 2
        sim.addBuff(arch, { id: 'pearl_deep', name: 'Deep Learning', mods: [], turns: 999 })
        // E6 "while in Deep Learning" also covers the Technique's Deep Learning.
        if (((ctx.eidolon as number) ?? 0) >= 6) {
          for (const a of sim.allies('ally')) sim.addBuff(a, { id: 'pearl_e6', name: 'Compute Life From One Shell', mods: [{ stat: 'resPenAll', value: 0.2 }], turns: 999 })
        }
        sim.log(`Pearl Technique: +20 CB, Deep Learning (2) on ${arch.name}`)
      } else {
        sim.log('Pearl Technique: +20 CB (no Aesthetic Archetype ally)')
      }
    },
  },

  onStart(sim, u, ctx) {
    const eid = (ctx.eidolon as number) ?? 0
    const r = rt(sim, u)
    r.pearlRep = 0
    r.pearlDeep = 0
    r.pearlArchetype = undefined
    r.pearlE1 = 2
    r.pearlFirewall = 1
    r.pearlA2Gain = 0

    // A0 Panoptic Vision: DEF≥2400 → Elation +32%, +3% per 100 DEF over (cap 3600 excess); OHB = 20% Elation
    const def = sim.effDef(u)
    const excess = Math.min(3600, Math.max(0, def - 2400))
    const el = def >= 2400 ? 0.32 + 0.03 * (excess / 100) : 0
    if (el > 0) sim.addBuff(u, { id: 'pearl_a0', name: 'Panoptic Vision', mods: [{ stat: 'elation', value: el }], turns: 999 })
    const totEl = eff(u).elation + el
    sim.addBuff(u, { id: 'pearl_a0_ohb', name: 'Panoptic Vision OHB', mods: [{ stat: 'outHeal', value: 0.2 * totEl }], turns: 999 })

    // E1 Nestle That Pearl in Uninked Tides: all-allies Elation +10/20/60% by Elation count (2/3/4+)
    if (eid >= 1) {
      const ec = elationCount(sim)
      const v = ec >= 4 ? 0.6 : ec >= 3 ? 0.2 : ec >= 2 ? 0.1 : 0
      if (v > 0) for (const a of sim.allies('ally')) sim.addBuff(a, { id: 'pearl_e1', name: 'Nestle That Pearl in Uninked Tides', mods: [{ stat: 'elation', value: v }], turns: 999 })
    }
    // E2 Crop That Dappled Dawn: Merrymake all allies' Elation DMG +15%
    if (eid >= 2) for (const a of sim.allies('ally')) {
      if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'pearl_e2', name: 'Crop That Dappled Dawn', mods: [{ stat: 'merrymake', value: 0.15 }], turns: 999 })
    }

    // Talent Grow Grace from Grit: CB-as-Repellency interceptor + ≤50%-HP DMG-taken −30%
    const pearlRef = u
    sim.addLossInterceptor((t, dmg) => {
      if (t.kind !== 'char' || t.side !== 'ally' || pearlRef.dead) return 0
      const rr = rt(sim, pearlRef)
      let left = dmg
      let absorbed = 0
      if (t.maxHp > 0 && t.hp / t.maxHp <= 0.5) {
        const m = left * mult(PID, 'talent_a4', levelsOf(ctx).talent)
        absorbed += m
        left -= m
      }
      const repNow = (rr.pearlRep as number) ?? 0
      if (repNow > 0 && left > 0) {
        const b = Math.min(repNow, left * 0.6)
        absorbed += b
        left -= b
        rr.pearlRep = repNow - b
      }
      if (absorbed > 0 && !rr.pearlRepLogged) {
        rr.pearlRepLogged = true
        sim.log(`Pearl Repellency blocks ${Math.round(absorbed)} (${t.name})`)
      }
      return absorbed
    })
  },

  // Talent: Pearl's Certified Banger IS Repellency (1 CB = 200). Global CB sources (battle
  // start, Aha Instant end, ally-granted CB) must feed the same pool as her Skill/Ult grants.
  onCbGain(sim, gainer, pts, _ctx) {
    if (gainer.kitId !== PID) return
    addRep(sim, rt(sim, gainer), pts)
  },

  // A2 Sensory Latitude: ally turn begins → Pearl +5 CB, up to 50 per Pearl turn;
  // while holding CB, all allies gain Effect RES +50% for 2 turns.
  onAllyTurnStart(sim, _ally, _ctx) {
    const p = pearlOf(sim)
    if (!p || p.dead) return
    const r = rt(sim, p)
    const already = (r.pearlA2Gain as number) ?? 0
    if (already < 50) {
      addRep(sim, r, 5)
      r.pearlA2Gain = already + 5
    }
    if (rep(r) > 0) {
      for (const a of sim.allies('ally')) if (a.kind === 'char') sim.addBuff(a, { id: 'pearl_a2', name: 'Sensory Latitude', mods: [{ stat: 'effRes', value: 0.5 }], turns: 2 })
    }
  },
  // A2: the 50-CB budget resets at the start of Pearl's own turn.
  onTurnStart(sim, u) {
    rt(sim, u).pearlA2Gain = 0
  },

  // E1: fatal damage on an ally → restore 50% Max HP instead of knockdown (2×/battle)
  onAllyHit(sim, _attacker, target, _dmg, _ctx) {
    const p = pearlOf(sim)
    if (!p || p.dead) return
    const r = rt(sim, p)
    if (target.side !== 'ally' || target.kind !== 'char') return
    if (target.hp <= 0 && ((r.pearlE1 as number) ?? 0) > 0) {
      sim.revive(target, Math.round(target.maxHp * 0.5), p)
      r.pearlE1 = ((r.pearlE1 as number) ?? 0) - 1
      sim.log(`Pearl E1: ${target.name} saved from defeat (${target.hp} HP)`)
    }
  },

  // A3 Aesthetic Firewall: after combat+ult, the Elation Archetype's next Ult → +90 flat Energy for Pearl
  onAllyUlt(sim, ally, _ctx) {
    const p = pearlOf(sim)
    if (!p || p.dead) return
    const r = rt(sim, p)
    if (ally.id === (r.pearlArchetype as string) && isElation(sim, ally) && ((r.pearlFirewall as number) ?? 0) > 0) {
      r.pearlFirewall = 0
      sim.gainEnergyFlat(p, 90)
      sim.log('Pearl A3 Aesthetic Firewall: +90 Energy')
    }
  },

  onAfterAttack(sim, attacker, target, _dmgType, _ctx, _dmg) {
    const pearl = pearlOf(sim)
    if (!pearl || pearl.dead) return
    const r = rt(sim, pearl)
    // guard: the extra Elation hit below fires onAfterAttack again
    if (r.pearlBusy) return
    r.pearlBusy = true
    try {
      // Elation Skill "Dissolve Reason into Elation": the ally's next attack additionally deals
      // Elation DMG of that ally's Type to the ATTACK TARGET only.
      if (sim.hasBuff(attacker, 'pearl_el') && sim.oncePerAttack('pearl:elation-buff')) {
        const pct = (r.pearlElPct as number) ?? 0
        if (!target.dead) elationFrom(sim, attacker, attacker, target, pct, attacker.elem, 'Dissolve Reason into Elation', true)
        sim.removeBuff(attacker, 'pearl_el')
      }
    } finally {
      r.pearlBusy = false
    }
  },

  // Aha Instant: Pearl uses her Elation Skill
  onAhaInstant(sim, u, ctx) {
    const lv = levelsOf(ctx)
    const elv = lv.el_skill ?? lv.skill
    const eid = (ctx.eidolon as number) ?? 0
    const ec = elationCount(sim)
    let base = ec >= 4 ? mult(PID, 'el_skill_a4', elv) : ec >= 3 ? mult(PID, 'el_skill_a3', elv) : ec >= 2 ? mult(PID, 'el_skill_a2', elv) : mult(PID, 'el_skill', elv)
    if (eid >= 4) base *= 2
    const r = rt(sim, u)
    r.pearlElPct = base
    r.pearlElSeq = -1
    for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'pearl_el', name: 'Dissolve Reason into Elation', mods: [], turns: 2 })
    sim.fireElationSkill(u, 'pearl')
    sim.log(`Pearl Dissolve Reason into Elation (${Math.round(base * 1000) / 10}% Elation, ${ec} Elation chars)`)
  },

  decide(sim, u, _ctx) {
    if (u.energy >= u.maxEnergy) return { kind: 'ult' }
    const r = rt(sim, u)
    // While Deep Learning is active Pearl's Basic ATK is enhanced and heals the whole team,
    // so prefer that SP-positive heal over spending SP on Skill.
    if (((r.pearlDeep as number) ?? 0) > 0) return { kind: 'basic' }
    const low = sim.lowestHpAlly(u)
    // Skill is a heal/CB button, not a default. Basic is SP-positive and still hits;
    // use Skill only when someone needs healing or Repellency is low.
    const needHeal = !!low && low.maxHp > 0 && low.hp / low.maxHp < 0.7
    const needCb = ((r.pearlRep as number) ?? 0) < 3000
    // Do not default to Skill at 1 SP: keep a 3-SP buffer, or heal/CB when actually needed.
    if (sim.sp() >= 3 || (sim.sp() >= 1 && (needHeal || needCb))) return { kind: 'skill' }
    return { kind: 'basic' }
  },

  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const r = rt(sim, u)

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      addRep(sim, r, mult(PID, 'ult_a3', lv.ult)) // +20 Certified Banger
      const arch = pickArchetype(sim, u, ctx)
      if (arch) {
        const prev = r.pearlArchetype as string | undefined
        if (prev && prev !== arch.id) {
          const p = sim.find(prev)
          if (p) sim.removeBuff(p, 'pearl_deep')
        }
        r.pearlArchetype = arch.id
        r.pearlDeep = mult(PID, 'ult', lv.ult) // Deep Learning charges (3)
        r.pearlFirewall = 1 // A3 re-arms "after entering combat or using Ultimate"
        sim.addBuff(arch, { id: 'pearl_deep', name: 'Deep Learning', mods: [], turns: 999 })
        sim.log(`Pearl Ult: Deep Learning on ${arch.name}`)
        if (eid >= 6) for (const a of sim.allies('ally')) sim.addBuff(a, { id: 'pearl_e6', name: 'Compute Life From One Shell', mods: [{ stat: 'resPenAll', value: 0.2 }], turns: 999 })
        const ec = elationCount(sim)
        const pct = ec >= 3 ? mult(PID, 'ult_a6', lv.ult) : ec >= 2 ? mult(PID, 'ult_a5', lv.ult) : mult(PID, 'ult_a4', lv.ult)
        // advance targets the waiting Archetype (and other Elation chars at E2), never self mid-own-turn → real
        sim.advance(arch, pct)
        if (eid >= 2) for (const a of sim.allies('ally')) if (a.kind === 'char' && isElation(sim, a) && a.id !== u.id && a.id !== arch.id) sim.advance(a, pct)
        sim.log(`Pearl Ult: advance ${arch.name} ${Math.round(pct * 100)}%${eid >= 2 ? ' + Elation chars' : ''}`)
        if (ec >= 4) {
          const mul = eid >= 2 ? 2 : 1
          const cbGain = mult(PID, 'ult_a8', lv.ult) * mul // #8 CB to the Aesthetic Archetype
          const punch = mult(PID, 'ult_a7', lv.ult) * mul // #7 Punchline, temporary
          // Granted at the actual start of the Archetype's extra turn and removed at its end.
          // Faces of Elation ★ Leaping Off the Page retains 10% of both when ascended.
          sim.grantExtraTurn(arch, false, false, {
            onStart: () => { sim.addCb(arch, cbGain); sim.gainPunchline(punch, u) },
            onEnd: () => {
              const keep = elationAscended(sim) ? 0.1 : 0
              const cbRemove = cbGain - Math.round(cbGain * keep)
              if (cbRemove > 0) sim.removeCb(arch, cbRemove)
              const pRemove = punch - punch * keep
              if (pRemove > 0) sim.gainPunchline(-pRemove, u)
              if (keep > 0) sim.log(`Pearl Faces of Elation ★ Leaping Off the Page: retains 10% of temporary CB/Punchline`)
            },
          })
        }
      }
      // +5 energy from castUlt
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      sim.gainEnergy(u, 30)
      addRep(sim, r, mult(PID, 'skill', lv.skill)) // +15 Certified Banger
      const heal = sim.effDef(u) * mult(PID, 'skill_a2', lv.skill) + mult(PID, 'skill_a3', lv.skill)
      for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) sim.heal(a, heal, u)
      const low = sim.lowestHpAlly(u)
      if (low) sim.heal(low, heal, u)
      pearlDispel(sim, u) // A2 Sensory Latitude: Skill dispels 1 debuff from all allies
      sim.log(`Pearl Skill: Relume Life's Light (+15 CB, heal ${Math.round(heal)})`)
      return
    }

    // basic
    sim.gainSp(1)
    const deep = ((r.pearlDeep as number) ?? 0)
    sim.gainEnergy(u, deep > 0 ? 30 : 20)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return
    if (deep > 0) {
      // Deep Learning enhances Pearl's own Basic ATK while charges remain.
      const arch = r.pearlArchetype ? sim.units().find(a => a.id === r.pearlArchetype) : undefined
      const isEl = !!arch && isElation(sim, arch)
      const label = isEl ? 'Brushstroke: Imagenate the Starry Night' : 'Brushstroke: Render the Great Wave'
      const base = mult(PID, isEl ? 'basic_en' : 'basic_en2', lv.basic)
      for (const e of enemies) {
        if (e.dead) continue
        sim.hit(u, e, { type: 'basic', elem: 'Ice', scaleStat: 'def', mult: base, toughDmg: 30, label })
      }
      const heal = sim.effDef(u) * mult(PID, isEl ? 'basic_en_a2' : 'basic_en2_a2', lv.basic) +
        mult(PID, isEl ? 'basic_en_a4' : 'basic_en2_a4', lv.basic)
      for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) sim.heal(a, heal, u)
      const low = sim.lowestHpAlly(u)
      if (low) sim.heal(low, heal, u)
      const src = arch ?? u
      for (const e of sim.livingEnemiesOf(u)) elationFrom(sim, u, src, e, mult(PID, 'ult_a2', lv.ult), 'Ice', 'Deep Learning')
      // Elation-path Archetype: extra Ice Elation DMG while Pearl holds Certified Banger.
      if (isEl && rep(r) > 0) for (const e of sim.livingEnemiesOf(u)) elationFrom(sim, u, u, e, mult(PID, 'basic_en_a5', lv.basic), 'Ice', 'Imagenate the Starry Night (CB)')
      // E6: Pearl's Enhanced Basic ATK additionally deals 240% Ice Elation DMG.
      if (eid >= 6) for (const e of sim.livingEnemiesOf(u)) elationFrom(sim, u, src, e, 2.4, 'Ice', 'Compute Life From One Shell (E6)')
      // A2 Sensory Latitude: the Enhanced Basic ATK dispels 1 debuff from all allies.
      pearlDispel(sim, u)
      r.pearlDeep = deep - 1
      if ((r.pearlDeep as number) <= 0) {
        r.pearlArchetype = undefined
        if (arch) sim.removeBuff(arch, 'pearl_deep')
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'pearl_e6')
      }
      return
    }
    const t = manualTarget(sim, action, enemies[0])
    if (!t) return
    sim.hit(u, t, { type: 'basic', elem: 'Ice', scaleStat: 'def', mult: mult(PID, 'basic', lv.basic), toughDmg: 30, label: 'Brushstroke: Trace the Severed Stream' })
  },
}


// ===== evanescia  (was evanescia.ts) =====
const PID_evanescia = 'evanescia'
function rt_evanescia(sim: SimApi, u: Unit): KitRuntime {
  return sim.rt(u)
}

function evanesciaOf(sim: SimApi): Unit | undefined {
  return sim.allies('ally').find(a => a.kitId === PID_evanescia)
}

/** E2 "Voyage: A Wish for Everbloom" doubles the trace conversions (50% -> 100% of the CB gained). */
function convRate(ctx: KitRuntime): number {
  return ((ctx.eidolon as number) ?? 0) >= 2 ? 1 : 0.5
}

/** E2 on the "Best All Blooms" trace: base 50% + an additional 100% of the gained CB = 150%. */
function convEndRate(ctx: KitRuntime): number {
  return ((ctx.eidolon as number) ?? 0) >= 2 ? 1.5 : 0.5
}

/** Evanescia's own CB state: 2 turns, E6 "Maiden: A Step into Dreams" +1 turn. */
function addCb(sim: SimApi, u: Unit, pts: number, ctx: KitRuntime): void {
  if (pts <= 0) return
  sim.addCb(u, pts, ((ctx.eidolon as number) ?? 0) >= 6 ? 3 : 2)
}

/** Talent: Elation = 20% of current CRIT DMG (kept live, not a battle-start snapshot). */
function refreshEvElation(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const value = mult(PID_evanescia, 'talent_a5', levelsOf(ctx).talent) * sim.effCritDmg(u)
  const b = u.buffs.find(x => x.id === 'ev_el')
  if (b?.mods[0]) b.mods[0].value = value
  else sim.addBuff(u, { id: 'ev_el', name: 'Youth: Halcyon Evermore (Elation)', mods: [{ stat: 'elation', value }] })
}

/** E6: +15% Merrymake plus 2% per 100 CB held (1000 CB counted at most). */
function applyMerrymake(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  if (((ctx.eidolon as number) ?? 0) < 6) return
  const steps = Math.min(10, Math.floor(Math.min(1000, sim.cbOf(u)) / 100))
  sim.addBuff(u, { id: 'ev_e6_merry', name: 'Maiden: A Step into Dreams', mods: [{ stat: 'merrymake', value: 0.15 + 0.02 * steps }] })
}

/** Elation DMG whose Punchline punctuation uses the owner's CB, floored at `cbMin`
 *  (Talent: the Ult counts at least Max Energy worth of CB). */
function cbElationMin(sim: SimApi, u: Unit, t: Unit, base: number, label: string, cbMin: number): void {
  const cb = sim.cbOf(u)
  if (cb <= 0) return
  const m = elationLevelMultiplier(u.base.level) * base * (1 + eff(u).elation) * punchlineMult(Math.max(cb, cbMin)) * (1 + eff(u).merrymake)
  sim.hit(u, t, { type: 'elation', elem: 'Physical', statValue: 1, mult: m, canCrit: true, label, noSeq: true, noAfterAttack: true })
}

/** Elation Skill "Scarlet: Elation or Execution": Physical Elation DMG AoE + CB. */
function elSkill_evanescia(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const lv = levelsOf(ctx)
  const eid = (ctx.eidolon as number) ?? 0
  const lvl = lv.el_skill ?? lv.skill
  refreshEvElation(sim, u, ctx)
  applyMerrymake(sim, u, ctx)
  sim.fireElationSkill(u, PID_evanescia)
  const pct = mult(PID_evanescia, 'el_skill_a2', lvl)
  for (const e of sim.livingEnemiesOf(u)) elationSkillHit(sim, u, e, pct, 'Scarlet: Elation or Execution', 'Physical')
  const cb = mult(PID_evanescia, 'el_skill', lvl) + (eid >= 1 ? 10 : 0)
  addCb(sim, u, cb, ctx)
  sim.log(`Evanescia Elation Skill: Scarlet: Elation or Execution (${Math.round(pct * 1000) / 10}% Elation AoE, +${cb} CB)`)
}

/** "Master Fox" Follow-Up ATK (Talent, fires once per 240 accumulated Energy). */
  function masterFox(sim: SimApi, u: Unit, ctx: KitRuntime): void {
    const r = rt_evanescia(sim, u)
    if (r.evFox) return
    r.evFox = true
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    sim.runFollowUp({ source: u.name, sourceId: u.id, abilityName: 'Master Fox' }, () => {
      refreshEvElation(sim, u, ctx)
      applyMerrymake(sim, u, ctx)
      const base = mult(PID_evanescia, 'talent', lv.talent)
      for (const e of sim.livingEnemiesOf(u)) sim.hit(u, e, { type: 'fua', elem: 'Physical', mult: base, label: 'Master Fox' })
      if (sim.cbOf(u) > 0) {
        for (const e of sim.livingEnemiesOf(u)) bonusCbElationHit(sim, u, e, mult(PID_evanescia, 'talent_a2', lv.talent), 'Master Fox (CB)', 'Physical')
      }
      for (const e of sim.livingEnemiesOf(u)) {
        sim.applyDebuff(u, e, 1, () => sim.addBuff(e, { id: 'ev_a4_vuln', name: 'Weigh All Truths', mods: [{ stat: 'vulnAll', value: 0.12 }], turns: 3, debuff: true }), 'Weigh All Truths')
      }
      if (eid >= 1) elSkill_evanescia(sim, u, ctx)
      sim.gainEnergy(u, mult(PID_evanescia, 'talent_a4', lv.talent))
      sim.log(`Evanescia Master Fox: Follow-Up ATK ${Math.round(base * 100)}% ATK to all enemies`)
    })
    r.evFox = false
  }

/**
 * Evanescia — Elation (Physical), 480 Max Energy, ATK-scaling Elation nuker.
 * Basic "Syllabus: Pop Quiz": Physical %ATK single.
 * Skill "Discipline: Final Verdict": Blast (main in 4 hits 20/20/20/40) + 10 Punchline.
 * Ult "Swordsong: Absolution Denied": Physical AoE + 5 random bounces (A2: +1/2/4 by enemy count).
 * Talent "Youth: Halcyon Evermore": Elation = 20% of CRIT DMG; Energy <-> Certified Banger (1:1,
 *   <=100 pts per instance); every 240 accumulated Energy -> "Master Fox" FUA (+10 Energy).
 *   CB-gated Physical Elation DMG: Skill 8%, Ult 24% AoE + 28% to the bounce targets, FUA 25%.
 * Elation Skill "Scarlet: Elation or Execution": Physical Elation DMG AoE + 5 CB (+10 at E1).
 * the Energy<->CB exchange is one hop per instance (the real chain cascades, but its
 *   100-per-instance cap makes an unbounded loop in the sim — the termination guard in debug-kits.ts);
 *   `ult_a4` (88) has no text and is unused;
 *   Technique "Petalfall: Floral Reminiscence" (100% ATK AoE + 20 CB) is a Maze pre-fight, modelled below.
 */
export const evanesciaKit: KitDef = {
  id: PID_evanescia,
  name: 'Evanescia',
  elem: 'Physical',
  energyMax: 480,
  // canon (Energy.md): Evanescia's Ultimate is usable at HALF Max Energy (240), like Argenti/Yunli
  ultActivation: { kind: 'energy', at: 'half' },
  base: {
    ...PROG.evanescia.base,
    level: 80,
    critRate: 0.05,
    critDmg: 0.5,
  },

  // 150507 "Petalfall: Floral Reminiscence": AoE 100% ATK Physical + 20 Certified Banger. attack Technique.
  technique: {
    name: 'Petalfall: Floral Reminiscence',
    kind: 'attack',
    apply(sim, u) {
      if (!sim.livingEnemiesOf(u).length) return
      sim.hitAoe(u, { type: 'basic', elem: 'Physical', mult: 1.0, toughDmg: 10, label: 'Petalfall: Floral Reminiscence' })
      addCb(sim, u, 20, rt_evanescia(sim, u))
    },
  },

  onStart(sim, u, ctx) {
    const eid = (ctx.eidolon as number) ?? 0
    const r = rt_evanescia(sim, u)
    r.evAcc = 0
    r.evE6Ult = 0
    if (eid >= 1) sim.addBuff(u, { id: 'ev_e1', name: 'Home: A Prayer in Dance', mods: [{ stat: 'resPenAll', value: 0.2 }] })
    if (eid >= 2) sim.addBuff(u, { id: 'ev_e2_cd', name: 'Voyage: A Wish for Everbloom', mods: [{ stat: 'critDmg', value: 0.36 }] })
    if (eid >= 4) sim.addBuff(u, { id: 'ev_e4', name: 'Meadow: A Ruin by Vice', mods: [{ stat: 'defIgnore', value: 0.15 }] })
    if (eid >= 6) applyMerrymake(sim, u, ctx)
    // A2 "Watch All Revels": CRIT Rate +30%
    sim.addBuff(u, { id: 'ev_a2_crit', name: 'Watch All Revels', mods: [{ stat: 'critRate', value: 0.3 }] })
    // Talent: Elation = #5 (20%) of CRIT DMG
    refreshEvElation(sim, u, ctx)
  },

  /** Talent: Energy <-> Certified Banger, and the 240-Energy "Master Fox" accumulation. */
  onAllyEnergy(sim, unit, _amount, gained) {
    const ev = evanesciaOf(sim)
    if (!ev || unit.id !== ev.id || gained <= 0) return
    const ctx = rt_evanescia(sim, ev)
    const r = ctx
    const need = mult(PID_evanescia, 'talent_a3', levelsOf(ctx).talent)
    if (!r.evSwap) {
      r.evSwap = true
      addCb(sim, ev, Math.min(gained, 100), ctx) // <=100 pts per instance
      r.evSwap = false
    }
    const acc = Math.min(need, (r.evAcc as number) + Math.min(gained, need))
    r.evAcc = acc
    if (acc >= need) {
      r.evAcc = 0
      masterFox(sim, ev, ctx)
    }
  },

  /** Talent: CB gained -> equal Energy; A2: lower-Participant-ID Elation teammate's CB -> 50%/100% own CB. */
  onCbGain(sim, gainer, pts) {
    const ev = evanesciaOf(sim)
    if (!ev || ev.dead || pts <= 0) return
    const ctx = rt_evanescia(sim, ev)
    const r = ctx
    if (gainer.id === ev.id) {
      applyMerrymake(sim, ev, ctx)
      if (r.evSwap) return
      r.evSwap = true
      sim.gainEnergy(ev, Math.min(pts, 100))
      r.evSwap = false
      return
    }
    // A2 "Watch All Revels": only Elation-Skill teammates with a LOWER canonical Participant ID.
    if (!isElation(sim, gainer)) return
    if (elationParticipantId(gainer.kitId) >= elationParticipantId(PID_evanescia)) return
    addCb(sim, ev, convRate(ctx) * pts, ctx)
    applyMerrymake(sim, ev, ctx)
  },

  /** A6 "Best All Blooms": a teammate's expired CB -> 50%/100% of it as own CB. Any teammate, no Elation gate. */
  onCbEnd(sim, holder, pts) {
    const ev = evanesciaOf(sim)
    if (!ev || ev.dead || pts <= 0) return
    const ctx = rt_evanescia(sim, ev)
    if (holder.id !== ev.id) addCb(sim, ev, convEndRate(ctx) * pts, ctx)
    applyMerrymake(sim, ev, ctx)
  },

  /** Aha Instant: Evanescia uses her Elation Skill. */
  onAhaInstant(sim, u, ctx) {
    elSkill_evanescia(sim, u, ctx)
  },

  decide(sim, u) {
    if (u.energy >= u.maxEnergy / 2) return { kind: 'ult' }
    return { kind: sim.sp() >= 1 ? 'skill' : 'basic' }
  },

  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const r = rt_evanescia(sim, u)
    refreshEvElation(sim, u, ctx)

    if (action.kind === 'ult') {
      if (u.energy < u.maxEnergy / 2) return
      u.energy = 0
      const enemies = sim.livingEnemiesOf(u)
      for (const e of enemies) sim.hit(u, e, { type: 'ult', elem: 'Physical', mult: mult(PID_evanescia, 'ult', lv.ult), toughDmg: 30, label: 'Swordsong: Absolution Denied' })
      // A2: bounce count +1/2/4 when there are 3/2/1 enemy targets
      const extra = enemies.length >= 3 ? 1 : enemies.length === 2 ? 2 : enemies.length === 1 ? 4 : 0
      const inst = Math.round(mult(PID_evanescia, 'ult_a2', lv.ult)) + extra
      const perInst = mult(PID_evanescia, 'ult_a3', lv.ult)
      const bounced = new Set<string>()
      for (let i = 0; i < inst; i++) {
        const pool = sim.livingEnemiesOf(u)
        if (!pool.length) break
        const e = sim.rngPick(pool)
        if (e.dead || e.hp <= 0) continue
        sim.hit(u, e, { type: 'ult', elem: 'Physical', mult: perInst, label: 'Swordsong: Absolution Denied (bounce)' })
        bounced.add(e.id)
      }
      // CB-gated Elation: all enemies + the randomly-hit ones, counting at least Max Energy of CB
      if (sim.cbOf(u) > 0) {
        applyMerrymake(sim, u, ctx)
        for (const e of sim.livingEnemiesOf(u)) cbElationMin(sim, u, e, mult(PID_evanescia, 'talent_a6', lv.talent), 'Swordsong: Absolution Denied (CB)', u.maxEnergy)
        for (const id of bounced) {
          const e = sim.find(id)
          if (e && e.side === 'enemy' && !e.dead) cbElationMin(sim, u, e, mult(PID_evanescia, 'talent_a8', lv.talent), 'Swordsong: Absolution Denied (CB bounce)', u.maxEnergy)
        }
      }
      sim.log(`Evanescia Ult: Swordsong: Absolution Denied (${inst} bounce${inst === 1 ? '' : 's'})`)
      // E6: 1st Ult of the battle, then 1 for every 4 more (1st, 5th, 9th, ...).
      r.evE6Ult = ((r.evE6Ult as number) ?? 0) + 1
      if (eid >= 6 && ((r.evE6Ult as number) - 1) % 4 === 0) {
        sim.gainEnergyFlat(u, 120)
        sim.log('Evanescia E6: Maiden: A Step into Dreams (+120 Energy)')
      }
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      sim.gainEnergy(u, 30)
      gainPunchline(sim, mult(PID_evanescia, 'skill_a4', lv.skill), u)
      const enemies = sim.livingEnemiesOf(u)
      if (!enemies.length) return
      const t = manualTarget(sim, action, enemies[0])
      if (!t) return
      sim.hitBlast(
        u,
        t,
        { type: 'skill', elem: 'Physical', mult: mult(PID_evanescia, 'skill_a2', lv.skill), split: [0.2, 0.2, 0.2, 0.4], toughDmg: 30, label: 'Discipline: Final Verdict' },
        { type: 'skill', elem: 'Physical', mult: mult(PID_evanescia, 'skill_a3', lv.skill), label: 'Discipline: Final Verdict (adjacent)' },
      )
      if (sim.cbOf(u) > 0) {
        applyMerrymake(sim, u, ctx)
        for (const e of blastTargetsOf(sim, u, t)) {
          if (!e.dead) bonusCbElationHit(sim, u, e, mult(PID_evanescia, 'talent_a7', lv.talent), 'Discipline: Final Verdict (CB)', 'Physical')
        }
      }
      return
    }

    // basic
    sim.gainSp(1)
    sim.gainEnergy(u, 20)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return
    const t = manualTarget(sim, action, enemies[0])
    if (!t) return
    sim.hit(u, t, { type: 'basic', elem: 'Physical', mult: mult(PID_evanescia, 'basic', lv.basic), toughDmg: 10, label: 'Syllabus: Pop Quiz' })
  },
}


// ===== aventurine_waveflair  (was aventurine_waveflair.ts) =====
const PID_aventurine_waveflair = 'aventurine_waveflair'

function rt_aventurine_waveflair(sim: SimApi, u: Unit): KitRuntime {
  return sim.rt(u)
}

function awOf(sim: SimApi): Unit | undefined {
  return sim.allies('ally').find(a => a.kitId === PID_aventurine_waveflair)
}

/** Faces of Elation ★ Three-Card Monte: while ascended, if Aeon ★ Aha is the only
 *  Elation teammate, the solo-Elation branch of Revel in Raging Tides activates and is enhanced. */
function awAscensionTrace(sim: SimApi, aw: Unit): boolean {
  if (!elationAscended(sim)) return false
  const others = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== aw.id && isElation(sim, a))
  return others.length === 1 && others[0].kitId === 'aeon_aha'
}

function refreshAwAscension(sim: SimApi, aw: Unit): void {
  const on = awAscensionTrace(sim, aw)
  for (const a of sim.allies('ally')) {
    if (a.kind !== 'char' || a.dead) continue
    sim.removeBuff(a, 'aw_tcm_spd')
    if (on) sim.addBuff(a, { id: 'aw_tcm_spd', name: 'Faces of Elation ★ Three-Card Monte', mods: [{ stat: 'spdPct', value: 0.15 }], turns: Infinity })
  }
}

/** Fervor upper limit: talent_a4 (30), E2 "Idle as the Turning Tide" raises it to 50. */
function fervorCap(ctx: KitRuntime): number {
  return ((ctx.eidolon as number) ?? 0) >= 2 ? 50 : mult(PID_aventurine_waveflair, 'talent_a4', levelsOf(ctx).talent)
}

/** Talent "Fervor" checkpoints. E1 "A Holiday on the Line" adds 20/30, E2 adds 40/50. */
function fervorSteps(ctx: KitRuntime): number[] {
  const eid = (ctx.eidolon as number) ?? 0
  const base = mult(PID_aventurine_waveflair, 'talent', levelsOf(ctx).talent)
  const steps = [base]
  if (eid >= 1) steps.push(base * 2, base * 3)
  if (eid >= 2) steps.push(base * 4, base * 5)
  return steps
}

/** Elation Skill — "Cheers! To Summer's Blaze" (default) / "All In! To Summer's Blaze" (enhanced).
 *  `elSkill` fired by an Aha Instant; `forceCheers` = Talent Fervor proc (E1 "immediately uses"). */
function elSkill(sim: SimApi, u: Unit, ctx: KitRuntime, inAha: boolean, forceCheers = false): void {
  const r = rt_aventurine_waveflair(sim, u)
  const lv = levelsOf(ctx)
  const eid = (ctx.eidolon as number) ?? 0
  const lvl = lv.el_skill ?? lv.skill
  const soloFua = r.awSoloA1 === true || awAscensionTrace(sim, u)
  const alsoTags: DmgType[] | undefined = soloFua ? ['fua'] : undefined
  const afterAttackType: DmgType | undefined = soloFua ? 'fua' : undefined
  r.awElUses = ((r.awElUses as number) ?? 0) + 1
  // E6 "The Past in Fast Lane": after 2 uses every Elation Skill is enhanced
  const allIn = !forceCheers && ((inAha && r.awAllInNext) || (eid >= 6 && (r.awElUses as number) > 2))
  const label = allIn ? "All In! To Summer's Blaze" : "Cheers! To Summer's Blaze"
  // "Cheers!" takes into account a FIXED amount of Punchline (talent_a5); "All In!" uses the shared pool
  const fixedP = mult(PID_aventurine_waveflair, 'talent_a5', lv.talent)
  // the Talent proc fires from inside onAfterAttack (mid-attack): keep the nested Elation hits
  // in the interrupted attack's sequence, else its later hits re-open a new one and Fervor leaks
  const noSeq = !inAha
  // Inside the real Aha Instant turn the Elation Skill is part of the Aha action, not a new
  // follow-up card. A standalone `onAhaInstant` call (tests/probes) keeps the FUA wrapper.
  const inAhaTurn = inAha && sim.currentAbility()?.name === 'aha_instant'
  const wrapFua = soloFua && !inAhaTurn
  const cast = (): void => {
    sim.fireElationSkill(u, allIn ? 'all_in' : 'cheers')
    for (const e of sim.livingEnemiesOf(u)) {
      elationSkillHit(sim, u, e, mult(PID_aventurine_waveflair, allIn ? 'el_skill' : 'el_skill2', lvl), label, 'Quantum', true, allIn ? undefined : fixedP, noSeq, false, alsoTags, afterAttackType)
    }
    let bonus = 0
    if (allIn) {
      bonus = (r.awFervor as number) ?? 0
      // E6: outside an Aha Instant "All In!" no longer consumes Fervor
      if (!(eid >= 6 && !inAha)) { r.awFervor = 0; r.awThresh = 0 }
    }
    const fixed = Math.round(mult(PID_aventurine_waveflair, allIn ? 'el_skill_a3' : 'el_skill2_a2', lvl))
    const per = mult(PID_aventurine_waveflair, allIn ? 'el_skill_a4' : 'el_skill2_a3', lvl)
    const perFervor = mult(PID_aventurine_waveflair, 'el_skill_a2', lvl)
    for (let i = 0; i < fixed + bonus; i++) {
      const pool = sim.livingEnemiesOf(u)
      if (!pool.length) break
      const e = sim.rngPick(pool)
      if (e.dead || e.hp <= 0) continue
      bonusElationSkillHit(sim, u, e, i < fixed ? per : perFervor, `${label} (instance)`, 'Quantum', alsoTags, afterAttackType)
    }
    // only the Aha path CONSUMES the arming: the Talent proc's own forced "Cheers!" fires on
    // non-Aha and must leave `awAllInNext` set for the next Aha Instant (else "All In!" is unreachable)
    if (inAha) r.awAllInNext = false
    sim.log(`${u.name} Elation Skill: ${label} (${fixed} instance${fixed === 1 ? '' : 's'}${bonus ? ` + ${bonus} from Fervor` : ''})`)
    // E2: +4 Fervor after using an Elation Skill
    if (eid >= 2) addFervor(sim, u, ctx, 4)
  }
  if (wrapFua) {
    sim.runFollowUp({ source: u.name, sourceId: u.id, abilityName: label, provenance: { sourceKind: 'ability', abilityName: label, triggeredByUnitId: u.id, triggeredByUnitName: u.name } }, cast)
  } else {
    cast()
  }
}

/** Talent: EVERY newly crossed Fervor checkpoint fires its own "Cheers!" and arms the
 *  next Aha-Instant Elation Skill to be enhanced into "All In!". */
function checkFervor(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const r = rt_aventurine_waveflair(sim, u)
  const steps = fervorSteps(ctx)
  const f = (r.awFervor as number) ?? 0
  let idx = (r.awThresh as number) ?? 0
  const crossed: number[] = []
  while (idx < steps.length && f >= steps[idx]) { crossed.push(steps[idx]); idx++ }
  if (!crossed.length) return
  r.awThresh = idx // written BEFORE the procs: the elSkill call re-enters here
  r.awAllInNext = true
  // the log line is unchanged (one per checkpoint) — checkers count the procs
  for (const _step of crossed) {
    sim.log(`${u.name} reaches ${_step} Fervor — Talent uses Cheers! To Summer's Blaze`)
    elSkill(sim, u, ctx, false, true)
  }
}

function addFervor(sim: SimApi, u: Unit, ctx: KitRuntime, n: number): void {
  const r = rt_aventurine_waveflair(sim, u)
  r.awFervor = Math.min(fervorCap(ctx), ((r.awFervor as number) ?? 0) + n)
  checkFervor(sim, u, ctx)
}

/**
 * Aventurine • Waveflair — Elation (Quantum), 130 Max Energy, Punchline/Fervor Elation AoE nuker.
 * Basic "Dead Center, the Torrent Hits": Quantum %ATK single.
 * Skill "Kill Shot, the Sands Boil": Quantum AoE + Punchline (#2) + Fervor (#3).
 * Ult "Grand Slam, Crest That High Tide": Quantum AoE + Punchline + Fervor + SPD (#4/#5);
 *   while holding Certified Banger it also deals Elation DMG to all enemies (talent #3).
 * Skill likewise gets a CB-gated Elation AoE (talent #2).
 * Talent "Ante Up, the Abyss Answers": +1 turn of Certified Banger duration; every teammate attack
 *   grants Fervor (#7) + Punchline (#6); each Fervor checkpoint (#1, E1: 10/20/30, E2: 40/50) fires
 *   "Cheers! To Summer's Blaze" and arms the next Aha-Instant Elation Skill into "All In!", which
 *   consumes all Fervor for one extra Elation instance per point.
 * checkpoint spacing is 10 while the largest single Fervor grant is 6 (ult_a3), so natural
 *   play never crosses two checkpoints at once — the per-checkpoint loop is proven white-box (debug
 *   check `aw-multi`); the "All In!" punchline is a shared-pool value with no per-use gain in the
 *   data; Technique "Make Waves in Still Waters" (Maze pre-fight: AoE + Fervor + Certified Banger)
 *   is not modelled (Maze pre-fight, TODO §11).
 */
export const aventurineWaveflairKit: KitDef = {
  id: PID_aventurine_waveflair,
  name: 'Aventurine • Waveflair',
  elem: 'Quantum',
  hideElSkill2: true,
energyMax: 130,
  base: {
    ...PROG.aventurine_waveflair.base,
    level: 80,
    critRate: 0.05,
    critDmg: 0.5,
  },
  cbDurationBonus: 1,
  // #150207 "Make Waves in Still Waters" (Technique): AoE Quantum DMG = 100% ATK, +2 Fervor, +20 CB.
  technique: {
    name: 'Make Waves in Still Waters',
    kind: 'attack',
    apply(sim, u, ctx) {
      sim.hitAoe(u, { type: 'basic', elem: 'Quantum', mult: 1, toughDmg: 10, label: 'Make Waves in Still Waters' })
      addFervor(sim, u, ctx, 2)
      sim.addCb(u, 20)
    },
  },

  onStart(sim, u, ctx) {
    const eid = (ctx.eidolon as number) ?? 0
    const r = rt_aventurine_waveflair(sim, u)
    r.awFervor = 0
    r.awThresh = 0
    r.awAllInNext = false
    r.awElUses = 0
    r.awLastSeq = -1
    r.awSift = 0
    r.awSoloA1 = !sim.allies('ally').some(a => a.kind === 'char' && a.id !== u.id && isElation(sim, a))
    const spd = eff(u).spd
    if (spd >= 140) {
      const elat = 0.3 + Math.min(200, spd - 140) * 0.01
      sim.addBuff(u, { id: 'aw_a0', name: 'Party in Perfect Paradise', mods: [{ stat: 'elation', value: elat }], turns: Infinity })
    }
    if (sim.allies('ally').some(a => a.kind === 'char' && a.id !== u.id && isElation(sim, a))) {
      for (const a of sim.allies('ally')) {
        if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'aw_a1_party', name: 'Revel in Raging Tides', mods: [{ stat: 'elation', value: 0.2 }], turns: Infinity })
      }
      sim.addBuff(u, { id: 'aw_a1_self', name: 'Revel in Raging Tides', mods: [{ stat: 'elation', value: 0.8 }], turns: Infinity })
    }
    if (eid >= 1) sim.addBuff(u, { id: 'aw_e1', name: 'A Holiday on the Line', mods: [{ stat: 'resPenAll', value: 0.24 }] })
  // E6: Elation DMG merrymakes by 25%
    if (eid >= 6) sim.addBuff(u, { id: 'aw_e6', name: 'The Past in Fast Lane', mods: [{ stat: 'merrymake', value: 0.25 }] })
    // A2 "Sift Through Gilded Dreams": baseline CRIT DMG +48%.
    sim.addBuff(u, { id: 'aw_a2_self', name: 'Sift Through Gilded Dreams', mods: [{ stat: 'critDmg', value: 0.48 }], turns: Infinity })
  },
  onElationAscension(sim, u) {
    refreshAwAscension(sim, u)
  },

  /** Aha Instant: uses the Elation Skill ("Cheers!", or the enhanced "All In!" when the Talent armed it). */
  onAhaInstant(sim, u, ctx) {
    elSkill(sim, u, ctx, true)
  },

  /** Talent: after a TEAMMATE's attack -> Fervor + Punchline (once per attack sequence). */
  onAfterAttack(sim, attacker) {
    const aw = awOf(sim)
    if (!aw || aw.dead) return
    if (attacker.side !== 'ally' || attacker.kind !== 'char' || attacker.id === aw.id) return
    const r = rt_aventurine_waveflair(sim, aw)
    if (!sim.oncePerAttack('aventurine_waveflair:talent')) return
    const lv = levelsOf(r)
    const trace = awAscensionTrace(sim, aw)
    addFervor(sim, aw, r, mult(PID_aventurine_waveflair, 'talent_a7', lv.talent) + (trace ? 1 : 0))
    sim.gainPunchline(mult(PID_aventurine_waveflair, 'talent_a6', lv.talent) + (trace ? 1 : 0), aw)
    // A2 "Sift Through Gilded Dreams": up to 6 triggers, reset when AW uses Skill.
    if (((r.awSift as number) ?? 0) < 6) {
      r.awSift = ((r.awSift as number) ?? 0) + 1
      for (const a of sim.allies('ally')) {
        if (a.kind === 'char' && !a.dead) sim.addBuff(a, { id: 'aw_a2_team', name: 'Sift Through Gilded Dreams', mods: [{ stat: 'critDmg', value: 0.48 }], turns: 3, maxStacks: 6 })
      }
      addFervor(sim, aw, r, 2)
    }
    if (r.awSoloA1 === true || trace) {
      sim.addCb(aw, 2)
      sim.gainPunchline(1, aw)
      const aha = sim.units().find(x => x.kind === 'aha')
      if (aha) {
        const before = eff(aha).spd
        sim.rt(aha).ahaSpdBonus = 25
        sim.rt(aha).ahaSpdBonusSourceId = aw.id
        sim.ahaSync(aha)
        const after = eff(aha).spd
        if (after !== before) sim.log(`${aha.name}: SPD +${after - before} until Aha Instant ends`, { type: 'STAT_CHANGED', source: aw.name, sourceId: aw.id, target: aha.name, targetId: aha.id, payload: { stat: 'spd', before, after, reason: 'Revel in Raging Tides' } })
      }
    }
  },

  decide(sim, u) {
    if (u.energy >= u.maxEnergy) return { kind: 'ult' }
    return { kind: sim.sp() >= 1 ? 'skill' : 'basic' }
  },

  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      sim.hitAoe(u, { type: 'ult', elem: 'Quantum', mult: mult(PID_aventurine_waveflair, 'ult', lv.ult), toughDmg: 30, label: 'Grand Slam, Crest That High Tide' })
      sim.gainPunchline(mult(PID_aventurine_waveflair, 'ult_a3', lv.ult), u)
      addFervor(sim, u, ctx, mult(PID_aventurine_waveflair, 'ult_a2', lv.ult))
      sim.addBuff(u, { id: 'aw_ult_spd', name: 'Grand Slam: Crest That High Tide', mods: [{ stat: 'spdPct', value: mult(PID_aventurine_waveflair, 'ult_a4', lv.ult) }], turns: Math.round(mult(PID_aventurine_waveflair, 'ult_a5', lv.ult)) })
      if (sim.cbOf(u) > 0) {
        for (const e of sim.livingEnemiesOf(u)) bonusCbElationHit(sim, u, e, mult(PID_aventurine_waveflair, 'talent_a3', lv.talent), 'Grand Slam, Crest That High Tide (CB)', 'Quantum')
      }
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      rt_aventurine_waveflair(sim, u).awSift = 0
      sim.gainEnergy(u, 30)
      sim.gainPunchline(mult(PID_aventurine_waveflair, 'skill_a2', lv.skill), u)
      sim.hitAoe(u, { type: 'skill', elem: 'Quantum', mult: mult(PID_aventurine_waveflair, 'skill', lv.skill), toughDmg: 30, label: 'Kill Shot, the Sands Boil' })
      addFervor(sim, u, ctx, mult(PID_aventurine_waveflair, 'skill_a3', lv.skill))
      if (sim.cbOf(u) > 0) {
        for (const e of sim.livingEnemiesOf(u)) bonusCbElationHit(sim, u, e, mult(PID_aventurine_waveflair, 'talent_a2', lv.skill), 'Kill Shot, the Sands Boil (CB)', 'Quantum')
      }
      // E4 "Sunlight Runs No Tab": allies ignore 18% DEF for 3 turns
      if (eid >= 4) {
        for (const a of sim.allies('ally')) {
          sim.addBuff(a, { id: 'aw_e4_def', name: 'Sunlight Runs No Tab', mods: [{ stat: 'defIgnore', value: 0.18 }], turns: 3 })
        }
      }
      return
    }

    // basic
    sim.gainSp(1)
    sim.gainEnergy(u, 20)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return
    const t = manualTarget(sim, action, enemies[0])
    if (!t) return
    sim.hit(u, t, { type: 'basic', elem: 'Quantum', mult: mult(PID_aventurine_waveflair, 'basic', lv.basic), toughDmg: 10, split: [0.25, 0.25, 0.25, 0.25], label: 'Dead Center, the Torrent Hits' })
  },
}


// ===== silver_wolf_lv999  (was silver_wolf_lv999.ts) =====
const PID_silver_wolf_lv999 = 'silver_wolf_lv999'

/** Silver Wolf LV.999 — 5★ Elation/Imaginary, E1-E6 + A1-A3 from hsr-data/characters.json.
 *
 *  Resource chain: Punchline (team pool) -> Hidden MMR -> CRIT Rate; the Ult consumes
 *  60 Hidden MMR. "Godmode Player" is a state, not a turn buff: it
 *  survives until the 3 Enhanced Basics are spent (E2 adds more), and it is what
 *  makes the Enhanced Basic an Elation hit and unlocks the Enhanced Elation Skill.
 *
 *  Known deviations (collapsed 100-bounce hits, E6 no re-entry,
 *  All-Type RES modelled as vulnAll, Godmode CC-immunity no-op, standard 10/30 toughness; TODO §11):
 *  - 100 bounce hits of "Bonus Stage: aWolf Instant" collapse into one logged hit
 *    (same convention as every other collapsed multi-hit kit here).
 *  - Hidden MMR CRIT Rate conversion caps total CRIT Rate at 100%; overflow points convert to
 *    CRIT DMG at talent_a6 (0.8% per point at Lv.10).
 *  - All-Type Weakness (E6) is applied to every living enemy on wave start; there
 *    is no re-entry trigger, so a later enemy is not implanted until the next wave.
 *  - All-Type Base RES -> 0 is modelled as vulnAll +20% (the project's standing
 *    approximation for an enemy-side RES shred, cf. castorice/mortenax).
 *  - The Enhanced Basic's Elation conversion is read as NOT CB-gated (its own
 *    sentence); the CB gate covers only the Basic/Skill bonus from the Talent and
 *    the Ult's per-SP Top Loot Box.
 *  - "Immune to Crowd Control" inside Godmode is a no-op: the sim has no CC stat
 *    (same standing gap as hyacine A2 / robin E4).
 *  - hsr-data carries no toughness value for her abilities, so the standard flat
 *    10 (Basic) / 30 (Skill) are used rather than inventing per-hit data.
 *  - "When dealing fatal damage to all enemies, this ends / after attackable
 *    enemies appear, gains an extra turn" needs a multi-wave enemy roster; single-
 *    wave sims never hit it, so the use count is simply consumed.
 *  - Technique "This? Absolute Meta!" (Maze, pre-fight) is not modelled.
 */

const ALL_ELEMS: Elem[] = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary']

const rt_silver_wolf_lv999 = (sim: SimApi, u: Unit): KitRuntime => sim.rt(u)

function mmrOf(r: KitRuntime): number {
  return (r.swMmr as number) ?? 0
}

/** Hidden MMR cap: talent (max 60) + overflow allowance (talent_a2 240; ascended 360,
 *  E2-enhanced ascension 999 from Faces of Elation ★ Holographic Mirage). */
function mmrCap(sim: SimApi, lv: ReturnType<typeof levelsOf>): number {
  const asc = elationAscensionLevel(sim)
  const overflow = asc === 0 ? mult(PID_silver_wolf_lv999, 'talent_a2', lv.talent) : asc === 2 ? 999 : 360
  return mult(PID_silver_wolf_lv999, 'talent', lv.talent) + overflow
}

/** Hidden MMR -> CRIT Rate (talent_a4). Once total CRIT Rate reaches 100% (including base,
 *  traces and other buffs), remaining Hidden MMR points convert to CRIT DMG (talent_a6). */
function applyMmr(sim: SimApi, u: Unit, r: KitRuntime, lv: ReturnType<typeof levelsOf>): void {
  const per = mult(PID_silver_wolf_lv999, 'talent_a4', lv.talent)
  const perCd = mult(PID_silver_wolf_lv999, 'talent_a6', lv.talent)
  const pts = Math.max(0, mmrOf(r))
  const prevCr = (u.buffs.find(b => b.id === 'sw_mmr')?.mods ?? [])
    .reduce((sum, m) => sum + (m.stat === 'critRate' ? m.value : 0), 0)
  const baseCr = eff(u).critRate - prevCr
  const crPts = per > 0
    ? Math.min(pts, Math.max(0, Math.ceil(Math.max(0, 1 - baseCr) / per - 1e-4)))
    : 0
  const cdPts = Math.max(0, pts - crPts)
  const mods: Array<{ stat: 'critRate' | 'critDmg'; value: number }> = [{ stat: 'critRate', value: crPts * per }]
  if (cdPts > 0) mods.push({ stat: 'critDmg', value: cdPts * perCd })
  sim.addBuff(u, { id: 'sw_mmr', name: 'I Carry, We Win (Hidden MMR)', mods, turns: Infinity })
}

/** Add Hidden MMR (capped) and run the E2 "every 120 points increased" payout. */
function addMmr(sim: SimApi, u: Unit, ctx: KitRuntime, n: number): void {
  if (n <= 0) return
  const r = rt_silver_wolf_lv999(sim, u)
  const lv = levelsOf(ctx)
  const before = mmrOf(r)
  r.swMmr = Math.min(mmrCap(sim, lv), before + n)
  applyMmr(sim, u, r, lv)
  if (r.swGod) e2Payout(sim, u, ctx)
  sim.log(`${u.name} Hidden MMR ${before} -> ${mmrOf(r)}`)
}

/** E2: for every 120 Hidden MMR increased (initial grant included) -> 1 extra turn
 *  + 1 restored Enhanced Basic use. Thresholds are counted cumulatively per entry. */
function e2Payout(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  if (((ctx.eidolon as number) ?? 0) < 2) return
  const r = rt_silver_wolf_lv999(sim, u)
  const step = 120
  let seen = (r.swE2Marks as number) ?? 0
  const total = Math.floor(mmrOf(r) / step)
  for (let i = seen; i < total; i++) {
    r.swEb = ((r.swEb as number) ?? 0) + 1
    // Queue like other HSR extra turns: the current action (and its FUAs) finishes first.
    sim.grantExtraTurn(u, false, true)
    sim.log(`${u.name} E2: Hidden MMR threshold ${(i + 1) * step} -> +1 Enhanced Basic use, extra turn`)
  }
  if (total > seen) r.swE2Marks = total
}

/** All buff durations on this unit +1 turn (E2 on entry, Enhanced Basic once/turn). */
function extendOwnBuffs(u: Unit, label: string, sim: SimApi): void {
  for (const b of u.buffs) {
    if (b.id === 'sw_mmr') continue
    if (b.turns === undefined || b.turns === Infinity) continue
    b.turns += 1
  }
  sim.log(`${u.name} extends own buff durations +1 (${label})`)
}

/** E1 "enemy targets in the Zone take 20% increased DMG" -> vulnAll on the field.
 *  The Zone itself exists at E0; only the +20% vulnerability is E1. */
function zoneBuff(sim: SimApi, u: Unit, on: boolean, e1 = false): void {
  for (const e of sim.livingEnemiesOf(u)) {
    if (on && e1) {
      const b: Buff = { id: 'sw_zone', name: 'Godmode Player (Zone)', mods: [{ stat: 'vulnAll', value: 0.2 }], debuff: true, field: true }
      sim.addBuff(e, b)
    } else {
      sim.removeBuff(e, 'sw_zone')
    }
  }
}

function enterGodmode(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const r = rt_silver_wolf_lv999(sim, u)
  const lv = levelsOf(ctx)
  r.swGod = true
  r.swEb = mult(PID_silver_wolf_lv999, 'talent_a5', lv.talent)
  r.swE2Marks = 0
  // resumable "Bonus Stage" sequence (wave-clear pause state)
  r.swResumeBounce = 0
  r.swResumeSet = 0
  r.swResumeBoxPending = false
  r.swResumeBoxes = 0
  r.swResumeFinal = false
  r.swPaused = false
  // A3 "Secret Level Maxed": +20 Hidden MMR on entry (E2 counts this initial grant)
  addMmr(sim, u, ctx, 20)
  // E2 "extends the duration of all buffs on this unit by 1 turn"
  if (((ctx.eidolon as number) ?? 0) >= 2) extendOwnBuffs(u, 'Godmode: ON!', sim)
  // Godmode CC immunity (talent): controlRes 1 blocks enemy CC debuffs/control DoTs.
  sim.addBuff(u, { id: 'sw_god_immune', name: 'Godmode Player (CC Immune)', mods: [{ stat: 'controlRes', value: 1 }], turns: Infinity, sourceId: u.id })
  zoneBuff(sim, u, true, ((ctx.eidolon as number) ?? 0) >= 1)
  sim.announceState(u, 'Godmode Player', true)
  sim.log(`${u.name} enters Godmode Player (${r.swEb} Enhanced Basic uses)`)
}

function exitGodmode(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const r = rt_silver_wolf_lv999(sim, u)
  const lv = levelsOf(ctx)
  r.swGod = false
  sim.removeBuff(u, 'sw_god_immune')
  zoneBuff(sim, u, false)
  r.swPaused = false
  r.swResumeBounce = 0
  r.swResumeSet = 0
  r.swResumeBoxPending = false
  r.swResumeBoxes = 0
  r.swResumeFinal = false
  // E1: 20% of Hidden MMR is retained instead of cleared
  const keep = ((ctx.eidolon as number) ?? 0) >= 1 ? Math.floor(mmrOf(r) * 0.2) : 0
  r.swMmr = keep
  r.swE2Marks = 0
  if (keep > 0) applyMmr(sim, u, r, lv)
  else sim.removeBuff(u, 'sw_mmr')
  sim.announceState(u, 'Godmode Player', false)
  sim.log(`${u.name} exits Godmode Player (Hidden MMR ${keep > 0 ? `-> ${keep}` : 'cleared'})`)
}

const LOOT_GIFTS = ['Big Flipping Sword', 'Kaboom Eggsplosion', 'Funky Munch Bean'] as const

/** Roll the Top Loot Box chance at trigger time (chance decay must happen before the next SP
 *  spend). The damage + gift stay in their original RNG order inside `topLootBoxApply`. */
function topLootBoxChance(sim: SimApi, u: Unit, ctx: KitRuntime, gated: boolean, force = false): boolean {
  const r = rt_silver_wolf_lv999(sim, u)
  const lv = levelsOf(ctx)
  const chance = force ? 1 : gated && sim.cbOf(u) <= 0 ? 0 : ((r.swLoot as number) ?? 0)
  if (chance <= 0) return false
  if (!force && sim.rng() >= chance) return false
  if (!force) r.swLoot = chance * mult(PID_silver_wolf_lv999, 'ult_a4', lv.ult)
  return true
}

function topLootBoxApply(sim: SimApi, u: Unit, ctx: KitRuntime, gated: boolean, cbOverride?: number): number {
  const r = rt_silver_wolf_lv999(sim, u)
  const lv = levelsOf(ctx)
  const enemies = sim.livingEnemiesOf(u)
  const base = mult(PID_silver_wolf_lv999, 'ult_a3', lv.ult)
  // "Deals ... Imaginary Elation DMG that is distributed evenly among all enemies."
  const share = enemies.length ? base / enemies.length : base
  let dealt = 0
  for (const e of enemies) {
    dealt += gated
      ? bonusCbElationHit(sim, u, e, share, 'Top Loot Box', 'Imaginary', undefined, cbOverride, 10)
      : bonusElationHit(sim, u, e, share, 'Top Loot Box', 'Imaginary', 10)
  }
  sim.log(`${u.name} Top Loot Box (Imaginary Elation ${dealt.toFixed(0)} total, chance -> ${(r.swLoot as number).toFixed(2)})`)

  const gift = sim.rngInt(3)
  if (gift === 0) {
    // Big Flipping Sword: True DMG = ult_a5 of the total damage just dealt, to the highest-HP enemy
    let top: Unit | undefined
    for (const e of enemies) if (!top || e.hp > top.hp) top = e
    if (top) {
      sim.trueDamage(u, top, dealt * mult(PID_silver_wolf_lv999, 'ult_a5', lv.ult))
      sim.log(`${u.name} Top Loot Box -> Big Flipping Sword on ${top.name}`)
    }
  } else if (gift === 1) {
    sim.gainSp(mult(PID_silver_wolf_lv999, 'ult_a7', lv.ult))
    sim.log(`${u.name} Top Loot Box -> Kaboom Eggsplosion (+${mult(PID_silver_wolf_lv999, 'ult_a7', lv.ult)} SP)`)
  } else {
    const n = mult(PID_silver_wolf_lv999, 'ult_a6', lv.ult)
    sim.gainPunchline(n, u)
    sim.log(`${u.name} Top Loot Box -> Funky Munch Bean (+${n} Punchline)`)
  }
  return gift
}

/** "Top Loot Box": Elation DMG split across enemies, then 1 random gift.
 *  Rolls the fixed chance first and cuts it by ult_a4 on a success.
 *  `gated` = the Ult's own "while holding Certified Banger" version; the Enhanced
 *  Basic triggers the box from its own sentence and is never CB-gated. */
function topLootBox(sim: SimApi, u: Unit, ctx: KitRuntime, gated: boolean, force = false, cbOverride?: number): boolean {
  if (!topLootBoxChance(sim, u, ctx, gated, force)) return false
  topLootBoxApply(sim, u, ctx, gated, cbOverride)
  return true
}

/** Talent: Basic ATK / Skill deal talent_a3 Imaginary Elation DMG while holding CB. */
function cbBonus(sim: SimApi, u: Unit, lv: ReturnType<typeof levelsOf>, targets: Unit[], label: string): void {
  if (sim.cbOf(u) <= 0) return
  for (const t of targets) bonusCbElationHit(sim, u, t, mult(PID_silver_wolf_lv999, 'talent_a3', lv.talent), `${label} (CB)`, 'Imaginary')
}

/** spendSp hook: any ally's SP spent inside the ZoneWay trigger one Top Loot Box
 *  per point spent, CB-gated by the Ult's own sentence. */
export function swOnSpSpend(sim: SimApi, n: number): void {
  const sw = unitOfKit(sim, PID_silver_wolf_lv999)
  if (!sw || !rt_silver_wolf_lv999(sim, sw).swGod) return
  const ctx = sim.rt(sw)
  for (let i = 0; i < n; i++) {
    if (!topLootBoxChance(sim, sw, ctx, true)) continue
    // One separate "Effect" card per successful box, titled by the gift rolled inside.
    sim.runFollowUp({
      source: sw.name, sourceId: sw.id, abilityName: 'Top Loot Box', category: 'effect',
    }, () => {
      const gift = topLootBoxApply(sim, sw, ctx, true)
      sim.actionContext.renameCurrent(LOOT_GIFTS[gift]!)
    })
  }
}

/** E6: enemies entering combat are implanted with "Absolute Weakness".
 *  "Has All-Type Weakness, and reduces their All-Type Base RES to 0. (If Base RES is already at
 *  0, then the corresponding Type RES decreases by 20% instead)." */
function implantWeaknessOn(sim: SimApi, u: Unit, ctx: KitRuntime, e: Unit): void {
  if (((ctx.eidolon as number) ?? 0) < 6 || e.dead) return
  if (e.buffs.some(b => b.id === 'sw_absweak')) return
  for (const el of ALL_ELEMS) sim.applyWeakness(u, e, el)
  const mods: Buff['mods'] = []
  for (const el of ALL_ELEMS) {
    const baseRes = e.res[el] ?? 0
    // Base RES -> 0 is a flat reduction equal to the current base value (do not mutate the
    // shared catalog res object); when Base RES is already 0 the Type RES drops by 20%.
    mods.push({ stat: `resRed:${el}`, value: baseRes > 0 ? baseRes : 0.2 })
  }
  sim.addBuff(e, {
    id: 'sw_absweak',
    name: 'Absolute Weakness',
    mods,
    debuff: true,
    turns: Infinity,
    sourceId: u.id,
  })
  sim.log(`${e.name} implanted with Absolute Weakness`)
}

function implantWeakness(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  if (((ctx.eidolon as number) ?? 0) < 6) return
  for (const e of sim.livingEnemiesOf(u)) implantWeaknessOn(sim, u, ctx, e)
}

function refreshFalseEnding(sim: SimApi, u: Unit): void {
  const spd = eff(u).spd
  if (spd < 160) {
    sim.removeBuff(u, 'sw_a1')
    return
  }
  const value = 0.5 + 0.02 * Math.min(100, spd - 160)
  sim.addBuff(u, { id: 'sw_a1', name: 'False Ending Speedrun', mods: [{ stat: 'elation', value }], turns: Infinity })
}

export const silverWolfLv999Kit: KitDef = {
  id: PID_silver_wolf_lv999,
  name: 'Silver Wolf LV.999',
  elem: 'Imaginary',
  energyMax: 0,
  // canon (Energy.md): SW LV.999 does not use the Energy system — ready = Hidden MMR ≥ talent
  // AND outside Godmode (mirrors decide/perform/holdUlt), no +5 after cast
  ultActivation: { kind: 'ready', check: (sim, u, ctx) => {
    const r = rt_silver_wolf_lv999(sim, u)
    return !r.swGod && mmrOf(r) >= mult(PID_silver_wolf_lv999, 'talent', levelsOf(ctx).talent)
  } },
  ultConsumption: 'none',
  ultResource: (sim, u, ctx) => {
    const r = rt_silver_wolf_lv999(sim, u)
    return { label: 'Hidden MMR', value: mmrOf(r), max: mult(PID_silver_wolf_lv999, 'talent', levelsOf(ctx).talent) }
  },
  base: { ...PROG.silver_wolf_lv999.base, level: 80, critRate: 0.05, critDmg: 0.5 },
  resourceHookOrder: 40,
  onSpSpent(sim, _u, ev) { swOnSpSpend(sim, ev.amount) },

  technique: {
    name: 'This? Absolute Meta!',
    kind: 'buff',
    apply(_sim, _u, ctx) {
      // Funky Munch Bean present → 1 Top Loot Box per wave carrying a fixed 99 CB (Ult #1).
      ctx.swTechBox = true
    },
  },

  onStart(sim, u, ctx) {
    const r = rt_silver_wolf_lv999(sim, u)
    const lv = levelsOf(ctx)
    r.swMmr = 0
    r.swGod = false
    r.swEb = 0
    r.swE2Marks = 0
    r.swLoot = 0
    r.swBuffExt = -1
    r.swResumeBounce = 0
    r.swResumeSet = 0
    r.swResumeBoxPending = false
    r.swResumeBoxes = 0
    r.swResumeFinal = false
    r.swPaused = false
    applyMmr(sim, u, r, lv)
    refreshFalseEnding(sim, u)
  },

  /** Talent: whenever Silver Wolf gains Punchline, she gains the same amount of Hidden MMR. */
  onPunchlineChange(sim, u, delta, _before, _after, ctx) {
    if (delta > 0) addMmr(sim, u, ctx, delta)
  },

  /** Faces of Elation ★ Holographic Mirage: while ascended, every Party Trick (CB) gained
   *  also grants 20% / 40% (Aeon ★ Aha E2) of that amount as Hidden MMR. */
  onCbGain(sim, gainer, pts, ctx) {
    if (gainer.kitId !== PID_silver_wolf_lv999) return
    const asc = elationAscensionLevel(sim)
    if (asc === 0 || pts <= 0) return
    const rate = asc === 2 ? 0.4 : 0.2
    addMmr(sim, gainer, ctx, pts * rate)
  },

  /** Faces of Elation ★ Holographic Mirage: while ascended, CRIT DMG +40%. */
  onElationAscension(sim, u, active) {
    sim.removeBuff(u, 'sw_holographic_cd')
    if (active) sim.addBuff(u, { id: 'sw_holographic_cd', name: 'Faces of Elation ★ Holographic Mirage', mods: [{ stat: 'critDmg', value: 0.4 }], turns: Infinity })
  },

  /** E6 Absolute Weakness applies to enemies that enter combat (wave start). */
  onWaveStart(sim, u, ctx) {
    // Technique: Funky Munch Bean triggers a guaranteed Top Loot Box worth a fixed 99 CB at
    // each wave start. The 99 is taken into account for THIS instance only (not a real CB stack).
    if (ctx.swTechBox) {
      topLootBox(sim, u, ctx, true, true, 99)
    }
    implantWeakness(sim, u, ctx)
    if (sim.wave > 1 && rt_silver_wolf_lv999(sim, u).swGod) zoneBuff(sim, u, true, ((ctx.eidolon as number) ?? 0) >= 1)
    // E6 / 150608: a paused "Bonus Stage" resumes on the new wave with an extra turn.
    if (rt_silver_wolf_lv999(sim, u).swPaused === true && rt_silver_wolf_lv999(sim, u).swGod) {
      sim.log(`${u.name} resumes Bonus Stage: aWolf Instant on wave ${sim.wave}`)
      sim.grantExtraTurn(u, true)
    }
  },

  /** Ult is locked until Hidden MMR reaches `talent` (60), and cannot be used inside Godmode. */
  holdUlt(sim, u, ctx) {
    const r = rt_silver_wolf_lv999(sim, u)
    if (r.swGod) return true
    return mmrOf(r) < mult(PID_silver_wolf_lv999, 'talent', levelsOf(ctx).talent)
  },

  decide(sim, u, ctx) {
    const r = rt_silver_wolf_lv999(sim, u)
    // only pick the Ult when perform will actually accept it (60 Hidden MMR, not in Godmode)
    if (!r.swGod && mmrOf(r) >= mult(PID_silver_wolf_lv999, 'talent', levelsOf(ctx).talent)) return { kind: 'ult' }
    if (r.swGod && ((r.swEb as number) ?? 0) > 0) return { kind: 'basic' }
    return { kind: sim.sp() >= 1 ? 'skill' : 'basic' }
  },

  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const r = rt_silver_wolf_lv999(sim, u)
    const enemies = sim.livingEnemiesOf(u)

    if (action.kind === 'ult') {
      // talent gate: locked below 60 Hidden MMR, and forbidden inside Godmode
      const cost = mult(PID_silver_wolf_lv999, 'talent', lv.talent)
      if (r.swGod || mmrOf(r) < cost) return
      ctx.ultCastSeq = ((ctx.ultCastSeq as number) ?? 0) + 1
      r.swMmr = Math.max(0, mmrOf(r) - cost)
      sim.log(`${u.name} consumes ${cost} Hidden MMR`)
      r.swLoot = 1
      sim.advance(u, 1)
      enterGodmode(sim, u, ctx)
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      const p = mult(PID_silver_wolf_lv999, 'skill_a2', lv.skill)
      sim.gainPunchline(p, u)
      sim.hitAoe(u, { type: 'skill', elem: 'Imaginary', mult: mult(PID_silver_wolf_lv999, 'skill', lv.skill), toughDmg: 10, label: 'Trigger Happy' })
      cbBonus(sim, u, lv, enemies, 'Trigger Happy')
      return
    }

    // ---- basic: Enhanced Basic inside Godmode, otherwise the plain One Punch! ----
    if (r.swGod) {
      if (((r.swEb as number) ?? 0) <= 0 && r.swPaused !== true) { exitGodmode(sim, u, ctx); return }
      // E6: Elation DMG during Enhanced Basic merrymakes by 50%
      if (eid >= 6) sim.addBuff(u, { id: 'sw_e6', name: 'God Mode: ON! (E6)', mods: [{ stat: 'merrymake', value: 0.5 }], turns: 1 })

      const step = mult(PID_silver_wolf_lv999, 'basic_en_a6', lv.basic)
      const maxStacks = mult(PID_silver_wolf_lv999, 'basic_en_a7', lv.basic)
      const perStack = mult(PID_silver_wolf_lv999, 'basic_en_a8', lv.basic)
      const stacks = Math.min(maxStacks, Math.floor(mmrOf(r) / step))
      const mmrMult = 1 + stacks * perStack
      const total = mult(PID_silver_wolf_lv999, 'basic_en', lv.basic) * mmrMult
      // 150608: the 336% ATK total is split evenly into 100 bounces (34 + 34 + 32 per
      // set), each bounce picking its own random enemy. Top Loot Box fires after each set,
      // up to basic_en_a5 = 3 times. The sequence is resumable across a wave clear.
      const bounces = Math.round(mult(PID_silver_wolf_lv999, 'basic_en_a3', lv.basic))
      const perBounce = total / Math.max(1, bounces)
      const setEnds = [34, 68, bounces]
      const maxBoxes = Math.round(mult(PID_silver_wolf_lv999, 'basic_en_a5', lv.basic))
      let bi = (r.swResumeBounce as number) ?? 0
      let boxPending = r.swResumeBoxPending === true
      let boxesDone = (r.swResumeBoxes as number) ?? 0
      let finalPending = r.swResumeFinal === true

      const pause = (why: string): void => {
        r.swResumeBounce = bi
        r.swResumeBoxPending = boxPending
        r.swResumeBoxes = boxesDone
        r.swResumeFinal = finalPending
        r.swPaused = true
        // "The first time this effect triggers in each turn, extends the duration of all buffs on this unit by 1 turn."
        if (sim.oncePerTurn('silver_wolf_lv999:buff-extend')) extendOwnBuffs(u, 'aWolf Instant', sim)
        if (eid >= 6) sim.removeBuff(u, 'sw_e6')
        sim.log(`${u.name} Enhanced Basic paused (${why}) - resumes with the next wave`)
      }

      while (true) {
        if (finalPending) {
          const pool = sim.livingEnemiesOf(u)
          if (!pool.length) { pause('final hit held'); return }
          // Final Hit: #4 = 140% ATK split evenly among all enemies and part of Enhanced Basic,
          // so the every-60-MMR +15% bonus applies to it as well.
          const perFinal = mult(PID_silver_wolf_lv999, 'basic_en_a4', lv.basic) * mmrMult / pool.length
          for (const e of pool) {
            elationHit(sim, u, e, perFinal, 'aWolf Instant: Final Hit', 'Imaginary', true, undefined, true)
          }
          finalPending = false
          break
        }
        if (boxPending) {
          if (!sim.livingEnemiesOf(u).length) { pause('Top Loot Box held'); return }
          // Bonus Stage: after each set of bounces Top Loot Box triggers deterministically
          // (not the Zone's decaying fixed chance, which belongs to the Ultimate method only).
          topLootBoxApply(sim, u, ctx, false)
          boxesDone++
          boxPending = false
          continue
        }
        if (bi >= bounces) { finalPending = true; continue }
        const pool = sim.livingEnemiesOf(u)
        if (!pool.length) { pause('bounces held'); return }
        const label = bi === 0 ? 'Bonus Stage: aWolf Instant' : 'Bonus Stage: aWolf Instant (bounce)'
        // Toughness 10 is split across the 100 bounces (0.1 each, total 10).
        elationHit(sim, u, sim.rngPick(pool), perBounce, label, 'Imaginary', true, undefined, true, false, false, undefined, undefined, 10 / bounces)
        bi++
        if (setEnds.includes(bi) && boxesDone < maxBoxes) boxPending = true
      }

      sim.log(`${u.name} Enhanced Basic (${bounces} bounces in 3 sets, ${stacks} MMR boost stack(s))`)
      r.swResumeBounce = 0
      r.swResumeBoxPending = false
      r.swResumeBoxes = 0
      r.swResumeFinal = false
      r.swPaused = false
      r.swEb = (r.swEb as number) - 1
      if (eid >= 6) sim.removeBuff(u, 'sw_e6')
      if (((r.swEb as number) ?? 0) <= 0) exitGodmode(sim, u, ctx)
      return
    }

    sim.gainSp(1)
    if (!enemies.length) return
    const t = manualTarget(sim, action, enemies[0])
    if (!t) return
    sim.hit(u, t, { type: 'basic', elem: 'Imaginary', mult: mult(PID_silver_wolf_lv999, 'basic', lv.basic), toughDmg: 10, label: 'One Punch!' })
    cbBonus(sim, u, lv, [t], 'One Punch!')
  },

  /** Aha Instant -> one Elation Skill: Enhanced ("Honkai-DMG Demo") inside Godmode,
   *  otherwise "Pro-Gamer Move" (Hidden MMR only, no damage per data). */
  onAhaInstant(sim, u, ctx) {
    const r = rt_silver_wolf_lv999(sim, u)
    const lv = levelsOf(ctx)
    const lvl = lv.el_skill ?? lv.skill
    const enhanced = !!r.swGod
    const taken = sim.punchlinePool()
    sim.fireElationSkill(u, enhanced ? 'honkai_dmg_demo' : 'pro_gamer_move')
    if (enhanced) {
      const instances = mult(PID_silver_wolf_lv999, 'el_skill_en_a2', lvl)
      const base = mult(PID_silver_wolf_lv999, 'el_skill_en', lvl)
      // E4 "I Came. I Saw. I One-Shot.": Honkai-DMG Demo additionally takes into account
      // Punchline equal to the original amount × 5 (the multiplier is not ×5).
      const e4P = ((ctx.eidolon as number) ?? 0) >= 4 ? sim.punchlinePool() * 5 : undefined
      for (let i = 0; i < instances; i++) {
        const pool2 = sim.livingEnemiesOf(u)
        if (!pool2.length) break
        elationSkillHit(sim, u, sim.rngPick(pool2), base, 'Honkai-DMG Demo', 'Imaginary', true, e4P, false, false, undefined, undefined, 10 / instances)
      }
      r.swLoot = 1
      sim.log(`${u.name} Honkai-DMG Demo (${instances} instances, Top Loot Box chance reset)`)
    } else {
      addMmr(sim, u, ctx, mult(PID_silver_wolf_lv999, 'el_skill', lvl))
      sim.log(`${u.name} Pro-Gamer Move`)
    }
    // Trace "True Ending Unlocked": Elation Skill at >=20 / >=40 Punchline taken into account
    // additionally grants 20 / 40 Hidden MMR.
    if (taken >= 20) addMmr(sim, u, ctx, taken >= 40 ? 40 : 20)
  },

  onTurnStart(sim, u) {
    refreshFalseEnding(sim, u)
  },

  /** E6: enemies entering combat later (summons) also receive Absolute Weakness. */
  onEnemyTurnStart(sim, u, enemy, ctx) {
    implantWeaknessOn(sim, u, ctx, enemy)
  },

  /** Exclusive Effect "McAwolfee 999": when an enemy inflicts Crowd Control on an ally,
   *  all allies gain Firewall for 1 turn (immune to enemy CC); at most once per wave. */
  onEnemyCrowdControl(sim, u, _source, _target, ctx) {
    const wave = sim.wave ?? 1
    if (((ctx.swFirewallWave as number) ?? 0) === wave) return
    ctx.swFirewallWave = wave
    for (const a of sim.allies('ally')) {
      if (a.kind !== 'char' || a.dead) continue
      sim.addBuff(a, {
        id: 'sw_firewall', name: 'Firewall',
        mods: [{ stat: 'controlRes', value: 1 }], turns: 1, sourceId: u.id,
      })
    }
    sim.log(`${u.name} McAwolfee 999: Firewall granted to all allies (wave ${wave})`)
  },

  onUnitDeath(sim, u) {
    const r = rt_silver_wolf_lv999(sim, u)
    r.swGod = false
    sim.removeBuff(u, 'sw_god_immune')
    for (const e of sim.livingEnemiesOf(u)) sim.removeBuff(e, 'sw_zone')
  },
}

