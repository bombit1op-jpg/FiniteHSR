// Astra Yao — Harmony / Quantum. Team ATK buff, enhanced Basic "Cadenza Cascade", "Astral Encore"
// Zone with Basic-ATK Additional DMG, "Syncopation" stacks and the Ellen "Zoned In on Zero" pair.
import { levelsOf, manualTarget, payUlt, unitOfKit, type KitDef, type KitRuntime, type SimApi } from '../kit'
import { eff } from '../combat/StatResolver'
import type { Unit } from '../entities/Unit'
import { mult, PROG } from '../progression'
import { autoDive, gainBites, consumeRevelryAfterZoned } from './ellen'

const PID = 'astra_yao'
const SYNC = 'astra_sync'
const ATK = 'astra_atk'
const ZONE = 'astra_zone'
const TOUR = 'astra_tour'

interface ARt {
  sync?: number
  cadenza?: number
  zone?: number
  e6Ult?: number
  syncAtk?: string
  zoneHit?: { key: string; ids: string[] }
}

const art = (sim: SimApi, u: Unit): ARt => sim.rt(u) as ARt
const ellenOf = (sim: SimApi): Unit | undefined =>
  sim.units().find(x => x.kitId === 'ellen' && x.kind === 'char' && !x.dead)

function refreshTeamBuffs(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const lv = levelsOf(ctx)
  const rt = art(sim, u)
  const sync = rt.sync ?? 0
  const eid = (sim.rt(u).eidolon as number) ?? 0
  for (const a of sim.allies(u.side)) {
    if (a.kind !== 'char' || a.dead) continue
    sim.removeBuff(a, SYNC)
    if (sync > 0) {
      sim.addBuff(a, {
        id: SYNC, name: 'Syncopation', sourceId: u.id, turns: mult(PID, 'talent_a2', lv.talent),
        mods: [{ stat: 'boost:basic', value: sync * mult(PID, 'talent', lv.talent) }],
      })
    }
    sim.removeBuff(a, TOUR)
    if (sync > 0) sim.addBuff(a, { id: TOUR, name: "Nevennight Tour", sourceId: u.id, turns: Infinity, mods: [{ stat: 'dmgAll', value: 0.4 }] })
    // E2: each Syncopation grants 4% CRIT DMG, capped at 40%.
    sim.removeBuff(a, 'astra_e2_cd')
    if (eid >= 2 && sync > 0) {
      sim.addBuff(a, { id: 'astra_e2_cd', name: 'The Sun Sets in Her Eyes', sourceId: u.id, turns: Infinity, mods: [{ stat: 'critDmg', value: Math.min(0.4, sync * 0.04) }] })
    }
  }
}

function cadenzaDamage(sim: SimApi, u: Unit, lv: ReturnType<typeof levelsOf>, eid: number): void {
  const bonus = eid >= 4 ? 1.6 : 1
  sim.hitAoe(u, { type: 'basic', elem: 'Quantum', mult: mult(PID, 'basic_en', lv.basic) * bonus, toughDmg: 20, label: 'Cadenza Cascade' })
  // Trace "Filigree Aria": +10 Energy (E1 raises it to 20).
  sim.gainEnergy(u, eid >= 1 ? 20 : 10)
}

export const astraYaoKit: KitDef = {
  id: PID,
  name: 'Astra Yao',
  elem: 'Quantum',
  energyMax: 240,
  base: { ...PROG.astra_yao.base, level: 80, critRate: 0.05, critDmg: 0.5, path: 'Harmony' },
  // #151507 An Overture in Reverie: Skill free at battle start.
  technique: {
    name: 'An Overture in Reverie',
    kind: 'buff',
    apply(sim, u, ctx) {
      const lv = levelsOf(ctx)
      const rt = art(sim, u)
      rt.cadenza = mult(PID, 'skill_a2', lv.skill)
      const flat = Math.round(eff(u).atk * mult(PID, 'skill', lv.skill)) + mult(PID, 'skill_a3', lv.skill)
      for (const a of sim.allies(u.side)) {
        if (a.kind !== 'char' || a.dead) continue
        sim.addBuff(a, { id: ATK, name: 'Shine for You in Every Hue', sourceId: u.id, turns: mult(PID, 'skill_a2', lv.skill), mods: [{ stat: 'atkFlat', value: flat }] })
      }
      sim.log(`${u.name} Technique: An Overture in Reverie — Skill at battle start (+${flat} ATK)`)
    },
  },
  onStart(sim, u) {
    sim.addBuff(u, { id: 'astra_cr', name: 'Fantasia Scale', mods: [{ stat: 'critRate', value: 0.5 }], turns: Infinity })
    if (((sim.rt(u).eidolon as number) ?? 0) >= 6) {
      const rt = art(sim, u)
      rt.sync = 10
      // apply sync effects for initial 10 stacks
      for (const a of sim.allies(u.side)) {
        if (a.kind !== 'char') continue
        sim.addBuff(a, { id: SYNC, name: 'Syncopation', sourceId: u.id, turns: 3, stacks: 10, maxStacks: 10, mods: [{ stat: 'basicDmg', value: 0.5 }] as never })
        sim.addBuff(a, { id: TOUR, name: "Nevennight Tour", sourceId: u.id, turns: Infinity, mods: [{ stat: 'dmgAll', value: 0.4 }] })
      }
      sim.log(`${u.name} E6: starts with 10 Syncopation`)
    }
  },
  onTurnStart(sim, u, ctx) {
    const rt = art(sim, u)
    if ((rt.cadenza ?? 0) > 0) rt.cadenza = (rt.cadenza ?? 0) - 1
    if ((rt.zone ?? 0) > 0) {
      rt.zone = (rt.zone ?? 0) - 1
      if ((rt.zone ?? 0) <= 0) {
        sim.log(`${u.name}: Astral Encore Zone ends`)
        for (const e of sim.livingEnemiesOf(u)) sim.removeBuff(e, ZONE)
        for (const a of sim.allies(u.side)) sim.removeBuff(a, 'astra_e6_pen')
      }
    }
    if (eff(u).atk > 2000) {
      const cd = Math.min(2, Math.floor((eff(u).atk - 2000) / 200) * 0.2)
      sim.removeBuff(u, 'astra_cd')
      if (cd > 0) sim.addBuff(u, { id: 'astra_cd', name: 'Fantasia Scale CRIT DMG', mods: [{ stat: 'critDmg', value: cd }], turns: Infinity })
    }
    refreshTeamBuffs(sim, u, ctx)
  },
  decide(sim, u, ctx) {
    if (u.energy >= u.maxEnergy) return { kind: 'ult' }
    if ((art(sim, u).cadenza ?? 0) <= 0 && sim.sp() >= 1) return { kind: 'skill' }
    return { kind: 'basic' }
  },
  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const rt = art(sim, u)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      sim.gainEnergy(u, 5)
      const bonus = eid >= 4 ? 2 : 1
      sim.hitAoe(u, { type: 'ult', elem: 'Quantum', mult: mult(PID, 'ult', lv.ult) * bonus, toughDmg: 20, label: 'Astral Encore' })
      rt.zone = mult(PID, 'ult_a2', lv.ult)
      for (const e of sim.livingEnemiesOf(u))
        sim.addBuff(e, { id: ZONE, name: 'Astral Encore Zone', sourceId: u.id, debuff: true, field: true, turns: Infinity, mods: [{ stat: 'vulnAll', value: mult(PID, 'ult_a3', lv.ult) }] })
      if (eid >= 6) {
        for (const a of sim.allies(u.side)) if (a.kind === 'char') sim.addBuff(a, { id: 'astra_e6_pen', name: 'Until the Footlights Flare', sourceId: u.id, turns: Infinity, mods: [{ stat: 'resPenAll', value: 0.2 }] })
        // E6: refill 240 Energy on the first Ultimate, then once every 4 Ultimates used.
        if ((rt.e6Ult ?? 0) % 4 === 0) sim.gainEnergyFlat(u, 240)
        rt.e6Ult = (rt.e6Ult ?? 0) + 1
      }
      sim.log(`${u.name} Ultimate: Astral Encore (Zone ${rt.zone} turns)`)
      const ellen = ellenOf(sim)
      if (ellen) zonedAfterAstraUlt(sim, u, ellen, lv, ctx)
      else sim.gainEnergy(u, mult(PID, 'talent_en', lv.talent)) // no Ellen: +40 Energy
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      sim.gainEnergy(u, 30)
      rt.cadenza = mult(PID, 'skill_a2', lv.skill)
      const flat = Math.round(eff(u).atk * mult(PID, 'skill', lv.skill)) + mult(PID, 'skill_a3', lv.skill)
      for (const a of sim.allies(u.side)) {
        if (a.kind !== 'char' || a.dead) continue
        sim.removeBuff(a, ATK)
        sim.addBuff(a, { id: ATK, name: 'Shine for You in Every Hue', sourceId: u.id, turns: mult(PID, 'skill_a2', lv.skill), mods: [{ stat: 'atkFlat', value: flat }] })
      }
      if (eid >= 2) {
        for (const a of sim.allies(u.side)) if (a.kind === 'char') sim.addBuff(a, { id: 'astra_e2', name: 'The Sun Sets in Her Eyes', sourceId: u.id, turns: mult(PID, 'skill_a2', lv.skill), mods: [{ stat: 'atkFlat', value: Math.round(eff(u).atk * 0.12) }] })
        refreshTeamBuffs(sim, u, ctx)
      }
      sim.log(`${u.name} Skill: allies +${flat} ATK, Cadenza Cascade for ${rt.cadenza} turns`)
      return
    }

    if ((rt.cadenza ?? 0) > 0) {
      cadenzaDamage(sim, u, lv, eid)
      return
    }
    sim.gainSp(1)
    sim.gainEnergy(u, 20)
    const t = manualTarget(sim, action, enemies[0])!
    sim.hit(u, t, { type: 'basic', elem: 'Quantum', mult: mult(PID, 'basic', lv.basic), toughDmg: 10, label: 'Pirouette Pianissimo' })
  },

  /** Talent "Play the Galaxy's Message" + "Nevennight Tour" + Zone's Basic-ATK Additional DMG. */
  onAfterAttack(sim, attacker, target, dmgType, ctx) {
    const u = unitOfKit(sim, 'astra_yao')
    if (!u || attacker.side !== 'ally' || target.side !== 'enemy') return
    const lv = levelsOf(sim.rt(u))
    const rt = art(sim, u)
    // One Syncopation step and one Zone instance per ATTACK, not per hit.
    if (!sim.oncePerAttackTarget('astra:syncopation', `${attacker.id}|${dmgType}|${target.id}`)) return
    // Zone: after an ally Basic ATK, Astra deals one Quantum Additional DMG instance to the target.
    if ((rt.zone ?? 0) > 0 && dmgType === 'basic' && !target.dead) {
      const add = Math.round(eff(u).atk * mult(PID, 'ult_a4', lv.ult))
      if (add > 0) sim.hit(u, target, { type: 'add', elem: 'Quantum', flat: add, toughDmg: 0, noSeq: true, label: 'Astral Encore (Additional DMG)' })
    }
    // Syncopation: +1 per ally attack, an extra +1 for an ally Basic ATK (Nevennight Tour).
    if (attacker.id !== u.id || dmgType === 'basic') {
      const cap = mult(PID, 'talent_a3', lv.talent)
      rt.sync = Math.min(cap, (rt.sync ?? 0) + (dmgType === 'basic' && attacker.id !== u.id ? 2 : 1))
      if (rt.sync !== undefined && rt.sync > 0) refreshTeamBuffs(sim, u, sim.rt(u))
    }
    // E1: remember which enemies this Basic-ATK attack hit (the True DMG target is chosen at the
    // end of the whole attack, not per hit).
    if ((rt.zone ?? 0) > 0 && dmgType === 'basic' && !target.dead) {
      sim.attackSet('astra:zone-hit').add(target.id)
    }
  },

  /** E1 "Her Drumbeat Moves the Stars": while the Zone is active, a Basic-ATK attack additionally
   *  deals 24% of that attack's total DMG as True DMG to its highest-current-HP hit target. */
  onAttackEnd(sim, attacker, totalDmg, ctx) {
    const u = unitOfKit(sim, 'astra_yao')
    const eid = (ctx.eidolon as number) ?? 0
    if (!u || eid < 1 || attacker.side !== 'ally' || attacker.kind !== 'char' || totalDmg <= 0) return
    const rt = art(sim, u)
    if ((rt.zone ?? 0) <= 0) return
    const ids = [...sim.attackSet('astra:zone-hit')]
    if (!ids.length) return
    sim.attackSet('astra:zone-hit').clear()
    const targets = ids
      .map(id => sim.find(id))
      .filter((e): e is Unit => !!e && !e.dead)
    if (!targets.length) return
    const target = targets.reduce((m, e) => (e.hp > m.hp ? e : m), targets[0])
    const amount = Math.round(totalDmg * 0.24)
    if (amount <= 0) return
    sim.trueDamage(attacker, target, amount)
    sim.log(`E1: ${attacker.name}'s Basic ATK additionally deals ${amount} True DMG to ${target.name}`)
  },
}

/** Astra's half of "Zoned In on Zero": auto Cadenza, Ellen's Saw Teeth (+1 Shark's Gotta Bite), then
 *  one more Ice Sea Diving that does not consume charges. */
function zonedAfterAstraUlt(sim: SimApi, astra: Unit, ellen: Unit, lv: ReturnType<typeof levelsOf>, ctx: KitRuntime): void {
  for (const t of [ellen, astra]) sim.dispelAll(t) // CC dispel
  sim.log(`Zoned In on Zero: ${astra.name} auto-casts Cadenza Cascade`)
  cadenzaDamage(sim, astra, lv, (sim.rt(astra).eidolon as number) ?? 0)
  const enemies = sim.livingEnemiesOf(ellen)
  if (!enemies.length) return
  const target = enemies.reduce((m, e) => (e.hp > m.hp ? e : m), enemies[0])
  const elv = levelsOf(sim.rt(ellen))
  sim.hit(ellen, target, { type: 'basic', elem: 'Ice', mult: mult('ellen', 'basic', elv.basic), toughDmg: 10, label: 'Saw Teeth Trimming' })
  gainBites(sim, ellen, sim.rt(ellen), 1)
  sim.log(`Zoned In on Zero: ${ellen.name} Saw Teeth Trimming (+1 Shark's Gotta Bite)`)
  autoDive(sim, ellen, true)
  consumeRevelryAfterZoned(sim, ellen, sim.rt(ellen) as never)
}
