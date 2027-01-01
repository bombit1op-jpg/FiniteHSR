// Ellen Joe — Destruction / Ice. Memosprite-like summon "Sharkboo" (Follow-Up ATK), "Bite Mark",
// "Shark's Gotta Bite" charges and the enhanced Basic ATK "Ice Sea Diving".
import { levelsOf, manualTarget, payUlt, unitOfKit, type KitDef, type KitRuntime, type SimApi } from '../kit'
import { eff } from '../combat/StatResolver'
import type { Unit } from '../entities/Unit'
import { mult, PROG } from '../progression'

const PID = 'ellen'
const MARK = 'ellen_bite_mark'
const MAX_BITES = 6
const DIVE_COST = 3

interface ERt {
  bites?: number
  sharkDone?: boolean
  diveTriggers?: number
  zoned?: boolean
  talentAtk?: string
  inDive?: boolean
  revelry?: number
  roamingSync?: boolean
}

const ert = (sim: SimApi, u: Unit): ERt => sim.rt(u) as ERt
const sharkOf = (sim: SimApi, u: Unit): Unit | undefined => sim.find(`shark_${u.id}`)

function markedTarget(sim: SimApi, u: Unit): Unit | undefined {
  return sim.livingEnemiesOf(u).find(e => e.buffs.some(b => b.id === MARK))
}

/** Bite Mark: Basic ATK DMG taken + #5 (Skill), #4 turns. One target at a time. */
function applyMark(sim: SimApi, u: Unit, target: Unit, lv: ReturnType<typeof levelsOf>): void {
  for (const e of sim.livingEnemiesOf(u)) sim.removeBuff(e, MARK)
  sim.addBuff(target, {
    id: MARK, name: 'Bite Mark', sourceId: u.id, debuff: true, turns: mult(PID, 'skill_a4', lv.skill),
    mods: [{ stat: 'vulnType:basic', value: mult(PID, 'skill_a5', lv.skill) }],
  })
  sim.log(`${target.name} is marked with Bite Mark (Basic ATK DMG taken +${(mult(PID, 'skill_a5', lv.skill) * 100).toFixed(0)}%)`)
}

/** "Shark's Gotta Bite": cap 6. Gaining while already full advances Ellen by 10% (Diving Status,
 *  at most twice per Ellen turn). */
export 
function applyRoamingMode(sim: SimApi, u: Unit): void {
  // A2 Roaming Mode: per ally other than Ellen that provides Ellen with >=1 active buff, CRIT DMG +64% (max 2). If 2, DMG +48%.
  const rt = ert(sim, u)
  if (rt.roamingSync) return
  rt.roamingSync = true
  try {
    const allies = sim.allies(u.side).filter((a: Unit) => a.id !== u.id && !a.dead)
    let count = 0
    for (const a of allies) {
      const has = u.buffs.some(b => b.sourceId === a.id && b.id !== 'ellen_roaming_mode')
      if (has) count++
      if (count >= 2) break
    }
    const cd = Math.min(2, count) * 0.64
    const dmg = count >= 2 ? 0.48 : 0
    sim.removeBuff(u, 'ellen_roaming_mode')
    if (cd > 0 || dmg > 0) {
      sim.addBuff(u, {
        id: 'ellen_roaming_mode', name: 'Roaming Mode', sourceId: u.id, turns: Infinity,
        mods: [
          ...(cd > 0 ? [{ stat: 'critDmg', value: cd }] : []),
          ...(dmg > 0 ? [{ stat: 'dmgAll', value: dmg }] : []),
        ] as never,
      })
    }
  } finally {
    rt.roamingSync = false
  }
}
export function gainBites(sim: SimApi, u: Unit, _ctx: KitRuntime, n: number): void {
  const rt = ert(sim, u)
  if (n <= 0) return
  const before = rt.bites ?? 0
  const total = before + n
  const after = Math.min(MAX_BITES, total)
  rt.bites = after
  const excess = Math.max(0, total - MAX_BITES)
  if (excess > 0) {
    const used = (rt.diveTriggers as number) ?? 0
    const trig = Math.min(excess, Math.max(0, 2 - used))
    rt.diveTriggers = used + trig
    for (let i = 0; i < trig; i++) {
      sim.advance(u, 0.1)
      sim.log(`Diving Status: ${u.name} advances 10% (excess Shark's Gotta Bite)`)
    }
  }
  if (after !== before) sim.log(`${u.name}: Shark's Gotta Bite ${before} → ${after}`)
}

function summonSharkboo(sim: SimApi, u: Unit, lv: ReturnType<typeof levelsOf>): Unit {
  const s: Unit = {
    id: `shark_${u.id}`, name: 'Sharkboo', side: 'ally', kind: 'summon', elem: 'Ice',
    sharesOwnerBuffs: true,
    base: { ...u.base, hp: 1, spd: mult(PID, 'talent', lv.talent) },
    hp: 1, maxHp: 1, energy: 0, maxEnergy: 0, av: 0,
    buffs: [], dots: [], toughness: 0, maxToughness: 0, broken: false,
    weaknesses: [], res: {}, kitId: u.kitId,
  }
  ;(sim.rt(s) as { ownerId?: string }).ownerId = u.id
  sim.registerUnit(s)
  sim.log(`${u.name} summons Sharkboo (SPD ${mult(PID, 'talent', lv.talent)})`)
  return s
}

/** Ice Sea Diving's per-use eidolon mods: E1/E6 Ice RES PEN, E4 DEF ignore. */
export function diveMods(eid: number): Array<{ stat: string; value: number }> {
  const pen = (eid >= 1 ? 0.2 : 0) + (eid >= 6 ? 0.2 : 0)
  return [
    ...(pen > 0 ? [{ stat: 'resPen:Ice', value: pen }] : []),
    ...(eid >= 4 ? [{ stat: 'defIgnore', value: 0.24 }] : []),
  ]
}

/** "Zoned In on Zero" auto use of Ice Sea Diving: does NOT consume Shark's Gotta Bite and adds
 *  `#1` ATK extra bounces (`#2` bounces total) among the primary target and its neighbours. */

export function consumeRevelryAfterZoned(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  const eid = (ctx.eidolon as number) ?? 0
  const rt = ert(sim, u)
  if (eid < 6 || (rt.revelry ?? 0) <= 0) return
  rt.revelry = (rt.revelry ?? 0) - 1
  gainBites(sim, u, ctx, 6)
  sim.log(`E6: Revelry Instant spent after Zoned In on Zero - ${u.name} gains an extra turn (${rt.revelry} left)`)
  sim.grantExtraTurn(u, true)
}
export function autoDive(sim: SimApi, u: Unit, zoned: boolean): void {
  const rt = ert(sim, u)
  const lv = levelsOf(sim.rt(u))
  const enemies = sim.livingEnemiesOf(u)
  if (!enemies.length) return
  rt.inDive = true
  try {
    const main = markedTarget(sim, u) ?? enemies.reduce((m, e) => (e.hp > m.hp ? e : m), enemies[0])
    applyMark(sim, u, main, lv)
    const adj = enemies.filter(e => e !== main).slice(0, 2)
    sim.hit(u, main, { type: 'basic', elem: 'Ice', mult: mult(PID, 'basic_en', lv.basic), toughDmg: 20, label: 'Ice Sea Diving' })
    for (const e of adj) sim.hit(u, e, { type: 'basic', elem: 'Ice', mult: mult(PID, 'basic_en_a2', lv.basic), toughDmg: 10, label: 'Ice Sea Diving (adj)' })
    if (zoned) {
      const pool = [main, ...adj].filter(e => !e.dead)
      const bounces = mult(PID, 'talent_en_a2', lv.talent)
      for (let i = 0; i < bounces && pool.length; i++) {
        const e = pool[Math.floor(sim.rng() * pool.length)]
        sim.hit(u, e, { type: 'basic', elem: 'Ice', mult: mult(PID, 'talent_en', lv.talent), toughDmg: 0, label: 'Zoned In on Zero (bounce)' })
      }
    }
    sim.log(`${u.name} Zoned In on Zero: Ice Sea Diving without consuming Shark's Gotta Bite`)
  } finally {
    rt.inDive = false
  }
}

export const ellenKit: KitDef = {
  id: PID,
  name: 'Ellen',
  elem: 'Ice',
  energyMax: 240,
  base: { ...PROG.ellen.base, level: 80, critRate: 0.05, critDmg: 0.5, path: 'Destruction' },
  // #151407 Roaming Hunt: +3 Shark's Gotta Bite, +10 Energy, Ice AoE on entering combat.
  technique: {
    name: 'Roaming Hunt',
    kind: 'attack',
    apply(sim, u, ctx) {
      gainBites(sim, u, ctx, 3)
      sim.gainEnergy(u, 10)
      for (const e of sim.livingEnemiesOf(u))
        sim.hit(u, e, { type: 'skill', elem: 'Ice', mult: 0.5, toughDmg: 0, label: 'Roaming Hunt' })
      sim.log(`${u.name} Technique: Roaming Hunt (+3 Shark's Gotta Bite, +10 Energy)`)
    },
  },
  onStart(sim, u, ctx) {
    ert(sim, u).bites = 3 // Diving Status
    summonSharkboo(sim, u, levelsOf(ctx))
    applyRoamingMode(sim, u)
  },
  onTurnStart(sim, u, ctx) {
    const rt = ert(sim, u)
    rt.diveTriggers = 0
    if (((ctx.eidolon as number) ?? 0) >= 1) gainBites(sim, u, ctx, 4)
    applyRoamingMode(sim, u)
  },
  onBuffApplied(sim, u, b, _ctx, src) {
    if (!src || src.id === u.id) return
    if (b.id === 'ellen_roaming_mode') return
    applyRoamingMode(sim, u)
  },
  onBuffRemoved(sim, u, b, _ctx) {
    if (b.id === 'ellen_roaming_mode') return
    if (b.sourceId && b.sourceId !== u.id) applyRoamingMode(sim, u)
  },
  decide(sim, u, ctx) {
    if (u.energy >= u.maxEnergy) return { kind: 'ult' }
    if ((ert(sim, u).bites ?? 0) >= DIVE_COST) return { kind: 'basic' } // enhanced basic
    if (sim.sp() >= 1) return { kind: 'skill' }
    return { kind: 'basic' }
  },
  perform(sim, u, action, ctx) {
    const lv = levelsOf(ctx)
    const eid = (ctx.eidolon as number) ?? 0
    const rt = ert(sim, u)
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return

    if (action.kind === 'ult') {
      if (!payUlt(u)) return
      sim.gainEnergy(u, 5)
      sim.hitAoe(u, { type: 'ult', elem: 'Ice', mult: mult(PID, 'ult', lv.ult), toughDmg: 20, label: 'Welcome to the Ice Age' })
      for (const e of [...sim.livingEnemiesOf(u)]) {
        if (!e.buffs.some(b => b.id === MARK)) continue
        sim.hit(u, e, { type: 'ult', elem: 'Ice', mult: mult(PID, 'ult_a2', lv.ult), toughDmg: 0, label: 'Welcome to the Ice Age (Bite Mark)' })
      }
      // E6 "Fed, Rested, and Left Alone": +1 Revelry Instant (max 2), spent after her turn.
      if (eid >= 6) {
        rt.revelry = Math.min(2, (rt.revelry ?? 0) + 1)
        sim.log(`E6: ${u.name} gains Revelry Instant (${rt.revelry}/2)`)
      }
      // 151405 "Zoned In on Zero" (Astra Yao in the team): dispel her CC, auto Ice Sea Diving, then
      // Astra Yao's Minuet Pianissimo and an extra turn for her to insert an Ultimate.
      const astra = sim.units().find(x => x.kitId === 'astra_yao' && x.kind === 'char' && !x.dead)
      if (astra) {
        sim.dispelAll(astra) // CC dispel
        autoDive(sim, u, true)
        const alv = levelsOf(sim.rt(astra))
        const enemies2 = sim.livingEnemiesOf(astra)
        if (enemies2.length) {
          const main = enemies2.reduce((m, e) => (e.hp > m.hp ? e : m), enemies2[0])
          sim.hitBlast(astra, main,
            { type: 'basic', elem: 'Quantum', mult: mult('astra_yao', 'basic_en2', alv.basic), toughDmg: 10, label: 'Minuet Pianissimo' },
            { type: 'basic', elem: 'Quantum', mult: mult('astra_yao', 'basic_en2_a2', alv.basic), toughDmg: 5, label: 'Minuet Pianissimo (adj)' })
        }
        sim.grantExtraTurn(astra)
        sim.log(`Zoned In on Zero: ${astra.name} gains an extra turn to insert an Ultimate`)
        consumeRevelryAfterZoned(sim, u, ctx)
      }
      return
    }

    if (action.kind === 'skill') {
      if (!sim.spendSp(1)) return
      sim.gainEnergy(u, 30)
      // #3 Shark's Gotta Bite comes from the Talent trigger on this attack (one per attack).
      const main = manualTarget(sim, action, markedTarget(sim, u) ?? enemies[0])!
      applyMark(sim, u, main, lv)
      sim.hitBlast(u, main,
        { type: 'skill', elem: 'Ice', mult: mult(PID, 'skill', lv.skill), toughDmg: 20, label: 'Blizzard du Jour' },
        { type: 'skill', elem: 'Ice', mult: mult(PID, 'skill_a2', lv.skill), toughDmg: 10, label: 'Blizzard du Jour (adj)' })
      return
    }

    // Enhanced Basic ATK "Ice Sea Diving" when Shark's Gotta Bite >= 3, otherwise Saw Teeth Trimming.
    if ((rt.bites ?? 0) >= DIVE_COST) {
      const consumed = rt.bites ?? 0
      rt.bites = 0
      rt.inDive = true
      sim.actionContext.renameCurrent('Ice Sea Diving')
      sim.gainEnergy(u, 20)
      // E1/E6: Ice RES PEN for this use; E4: this use ignores DEF.
      const mods = diveMods(eid)
      if (mods.length) sim.addBuff(u, { id: 'ellen_dive_pen', name: 'Ice Sea Diving (Eidolon)', mods: mods as never, turns: 1 })
      const main = manualTarget(sim, action, markedTarget(sim, u) ?? enemies[0])!
      applyMark(sim, u, main, lv)
      const adj = enemies.filter(e => e !== main).slice(0, 2)
      const primaryDmg = sim.hit(u, main, { type: 'basic', elem: 'Ice', mult: mult(PID, 'basic_en', lv.basic), toughDmg: 20, label: 'Ice Sea Diving' })
      for (const e of adj)
        sim.hit(u, e, { type: 'basic', elem: 'Ice', mult: mult(PID, 'basic_en_a2', lv.basic), toughDmg: 10, label: 'Ice Sea Diving (adj)' })
      const extra = Math.max(0, consumed - DIVE_COST)
      const pool = [main, ...adj].filter(e => !e.dead)
      for (let i = 0; i < extra && pool.length; i++) {
        const e = pool[Math.floor(sim.rng() * pool.length)]
        sim.hit(u, e, { type: 'basic', elem: 'Ice', mult: mult(PID, 'basic_en_a3', lv.basic), toughDmg: 0, label: 'Ice Sea Diving (extra bite)' })
      }
      sim.removeBuff(u, 'ellen_dive_pen')
      sim.removeBuff(u, 'ellen_e2_cd') // E2: the CRIT DMG bonus covers this use only
      rt.inDive = false
      sim.log(`${u.name} Ice Sea Diving (consumed ${consumed} Shark's Gotta Bite, extra ${extra}, primary ${Math.round(primaryDmg)})`)
      if (eid >= 1 && consumed >= MAX_BITES) {
        sim.advance(u, 0.25)
        sim.log(`E1: ${u.name} advances 25% after a 6-charge Ice Sea Diving`)
      }
      if (eid >= 2) sharkFollowUp(sim, u, ctx, 'Pinch a Smile at the Mirror E2')
      return
    }

    sim.gainSp(1)
    sim.gainEnergy(u, 20)
    const t = manualTarget(sim, action, enemies[0])!
    sim.hit(u, t, { type: 'basic', elem: 'Ice', mult: mult(PID, 'basic', lv.basic), toughDmg: 10, label: 'Saw Teeth Trimming' })
  },

  /** Talent "Better Call Bangboo": Sharkboo's turn is a Follow-Up ATK on the Bite Mark target. */
  onSummonTurn(sim, shark, owner, ctx) {
    sharkFollowUp(sim, owner, ctx, 'Sharkboo')
    if (!shark.dead) {
      const rt = ert(sim, owner)
      rt.sharkDone = true
    }
  },

  /** Talent: ally Basic/Skill/Ultimate attacks grant 1 Shark's Gotta Bite (Ice Sea Diving excluded).
   *  "When there are no Bite Mark targets at an ally turn start/action" → re-mark the highest-HP
   *  enemy. */
  onAfterAttack(sim, attacker, target, dmgType) {
    const u = unitOfKit(sim, 'ellen')
    if (!u || attacker.side !== 'ally' || target.side !== 'enemy') return
    const rt = ert(sim, u)
    if (rt.inDive) return // Ice Sea Diving cannot trigger Better Call Bangboo's charge
    if (dmgType !== 'basic' && dmgType !== 'skill' && dmgType !== 'ult') return
    // one grant per attack, not per hit
    if (!sim.oncePerAttackTarget('ellen:talent', `${attacker.id}|${target.id}`)) return
    gainBites(sim, u, sim.rt(u), mult(PID, 'talent_a3', levelsOf(sim.rt(u)).talent))
  },
  onAllyTurnStart(sim, ally) {
    const u = unitOfKit(sim, 'ellen')
    if (!u || ally.id === u.id) return
    if (markedTarget(sim, u)) return
    const enemies = sim.livingEnemiesOf(u)
    if (!enemies.length) return
    applyMark(sim, u, enemies.reduce((m, e) => (e.hp > m.hp ? e : m), enemies[0]), levelsOf(sim.rt(u)))
  },
  /** E6 "Fed, Rested, and Left Alone": after her turn, spend 1 Revelry Instant for an extra turn. */
  onTurnEnd(sim, u, ctx) {
    const rt = ert(sim, u)
    if (((ctx.eidolon as number) ?? 0) < 6 || (rt.revelry ?? 0) <= 0) return
    rt.revelry = (rt.revelry ?? 0) - 1
    gainBites(sim, u, ctx, 6)
    sim.log(`E6: Revelry Instant spent — ${u.name} gains an extra turn (${rt.revelry} left)`)
    sim.grantExtraTurn(u, true)
  },
}

/** Sharkboo's Follow-Up ATK: priority on the Bite Mark target, DMG from #2 of Ellen's ATK. */
function sharkFollowUp(sim: SimApi, u: Unit, ctx: KitRuntime, label: string): void {
  const lv = levelsOf(ctx)
  const enemies = sim.livingEnemiesOf(u)
  if (!enemies.length) return
  const target = markedTarget(sim, u) ?? enemies.reduce((m, e) => (e.hp > m.hp ? e : m), enemies[0])
  const shark = sharkOf(sim, u) ?? u
  const dmg = eff(u).atk * mult(PID, 'talent_a2', lv.talent)
  sim.hit(shark, target, { type: 'fua', elem: 'Ice', flat: dmg, toughDmg: 10, label: 'Better Call Bangboo' })
  sim.log(`${label}: Sharkboo attacks ${target.name} (${Math.round(dmg)} Ice)`)
  gainBites(sim, u, ctx, 1) // Dining Etiquette: once per Sharkboo action
  if (((sim.rt(u).eidolon as number) ?? 0) >= 2) {
    gainBites(sim, u, ctx, 1) // E2: an extra charge per Sharkboo attack
    sim.addBuff(u, { id: 'ellen_e2_cd', name: 'Pinch a Smile at the Mirror (CRIT DMG)', mods: [{ stat: 'critDmg', value: 0.4 }], turns: Infinity })
  }
}
