import type { KitRuntime, SimApi } from './kit'
import type { DmgType, Elem, Unit } from './entities/Unit'
import { mult } from './progression'
import { eff } from './combat/StatResolver'
import { elationLevelMultiplier } from './combat/LevelMultiplier'

/** Aha Instant participant IDs (in-game "Participant ID" under each Elation Skill).
 *  Turn order is ascending by this ID; Aha itself is the special ID 0 that always acts
 *  last. Names/skills are the canonical display strings used by the combat log. */
export interface ElationParticipantInfo {
  id: number
  name: string
  skills: string[]
}

export const ELATION_PARTICIPANTS: Record<string, ElationParticipantInfo> = {
  pearl: { id: 104, name: 'Pearl', skills: ['Dissolve Reason into Elation'] },
  yao_guang: { id: 116, name: 'Yao Guang', skills: ['Let Thy Fortune Burst in Flames'] },
  trailblazer_elation: { id: 120, name: 'Trailblazer (Elation)', skills: ['I Said "Elation," Did I Stutter?'] },
  sparxie: { id: 144, name: 'Sparxie', skills: ['Signal Overflow: The Great Encore!'] },
  evanescia: { id: 146, name: 'Evanescia', skills: ['Scarlet: Elation or Execution'] },
  aventurine_waveflair: { id: 156, name: 'Aventurine • Waveflair', skills: ["Cheers! To Summer's Blaze", "All In! To Summer's Blaze"] },
  silver_wolf_lv999: { id: 999, name: 'Silver Wolf LV.999', skills: ['Pro-Gamer Move', 'Honkai-DMG Demo'] },
  // "Always gets used at the end of Aha Instant regardless of Participant ID"
  aeon_aha: { id: 100000, name: 'Aeon ★ Aha', skills: ['Yes Aha At Full Moon'] },
}

/** Participant ID used for Aha Instant ordering (unknown kits sort after the known ones). */
export function elationParticipantId(kitId?: string): number {
  return (kitId && ELATION_PARTICIPANTS[kitId]?.id) || 10000
}

/** Canonical Elation Skill name; picks the state variant (All In/Honkai-DMG) from the hit labels. */
export function elationParticipantSkill(kitId: string | undefined, labels: string[]): string | undefined {
  const p = kitId ? ELATION_PARTICIPANTS[kitId] : undefined
  if (!p) return undefined
  if (p.skills.length === 1) return p.skills[0]
  const text = labels.join(' ').toLowerCase()
  for (const s of p.skills) {
    const words = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
    if (words.length && words.every(w => text.includes(w))) return s
  }
  return p.skills[0]
}

// ============================================================
// Elation subsystem (Punchline economy) — common to every Elation-path kit.
//
// All scaling values live in the character's data (PROG[char].abilities):
//   el_skill / el_skill_a2 / el_skill_a3 — the Elation Skill (the Great Encore)
//   engage / engage_a2                  — per-use Engagement Farming Bloom boost
//
// Punchline is a TEAM-SHARED pool (docs/combat_mechanics/Punchline.md):
// "Punchline is shared by the whole team. The more Punchline taken into
// account, the higher the Elation DMG." Stored on the Simulator (sim.punchline).
//
// Elation DMG formula (docs/combat_mechanics/Elation DMG.md):
//   Base × CRIT × (1+Elation) × PunchlineMult × (1+Merrymake)
//   × DEF × RES × Vuln × Mitigation × Broken
// NOT affected by DMG Boost effects. dealElationDamage handles the DEF/RES/Vuln/
// Mitigation/Broken (no DMG Boost); the Elation/Punchline/Merrymake multipliers
// are folded into `mult` here.
// ============================================================

/** Punchline Multiplier (attacker-side multiplier on Elation DMG).
 *  docs: `1 + P×5/(P+240)` — used with the SHARED pool for Elation Skills /
 *  regular Elation hits, and with a character's Certified Banger total for
 *  CB-produced Elation DMG (talent procs like Sparxie Sleight). */
export function punchlineMult(punchline: number): number {
  return 1 + (punchline * 5) / (punchline + 240)
}

/** one tracked Certified Banger state (cached Punchline, 2 turns, independent durations) */
export interface CBStack { pts: number; turns: number }

/** Elation DMG: Base × (1+Elation) × PunchlineMult × (1+Merrymake), routed
 *  through the dedicated elation damage path (no DMG Boost).
 *  Base DMG = Level Multiplier × Ability Multiplier (docs/Elation DMG.md) — do
 *  NOT scale from ATK; `base` is the ability multiplier fraction (e.g. 0.5). */
/** Elation DMG: Base × (1+Elation) × PunchlineMult × (1+Merrymake), routed
 *  through the dedicated elation damage path (no DMG Boost).
 *  Base DMG = Level Multiplier × Ability Multiplier (docs/Elation DMG.md) — do
 *  NOT scale from ATK; `base` is the ability multiplier fraction (e.g. 0.5).
 *  `p` overrides the Punchline value taken into account (e.g. Aha's fixed
 *  Punchline from Yao Guang's Ult); default = shared team pool.
 *  `noSeq` keeps the hit inside the triggering attack's sequence, so an Elation
 *  hit fired from a hook mid-attack (Aventurine • Waveflair Fervor proc) does
 *  not break once-per-attack gates on the interrupted attack.
 *  Returns the damage dealt — Silver Wolf LV.999 scales "Big Flipping Sword"
 *  True DMG off the Top Loot Box hit that preceded it. */
export function elationHit(sim: SimApi, u: Unit, t: Unit, base: number, label: string, elem: Elem = 'Fire', canCrit = true, p?: number, noSeq = false, elSkill = false, bonus = false, also?: DmgType[], afterAttackType?: DmgType, toughDmg?: number): number {
  const elation = eff(u).elation
  const merrymake = eff(u).merrymake
  const elSkillDmg = elSkill ? eff(u).elSkillDmg : 0
  const m = elationLevelMultiplier(u.base.level) * base * (1 + elation) * punchlineMult(p ?? sim.punchlinePool()) * (1 + merrymake) * (1 + elSkillDmg)
  return sim.hit(u, t, { type: 'elation', elem, statValue: 1, mult: m, canCrit, label, noSeq: noSeq || bonus, noAfterAttack: bonus, also, afterAttackType, elationSkillAttack: elSkill, toughDmg })
}

export function elationSkillHit(sim: SimApi, u: Unit, t: Unit, base: number, label: string, elem: Elem = 'Fire', canCrit = true, p?: number, noSeq = false, bonus = false, also?: DmgType[], afterAttackType?: DmgType, toughDmg?: number): number {
  return elationHit(sim, u, t, base, label, elem, canCrit, p, noSeq, true, bonus, also, afterAttackType, toughDmg)
}

export function bonusElationHit(sim: SimApi, u: Unit, t: Unit, base: number, label: string, elem: Elem = 'Fire', toughDmg?: number): number {
  return elationHit(sim, u, t, base, label, elem, true, undefined, true, false, true, undefined, undefined, toughDmg)
}

export function bonusElationSkillHit(sim: SimApi, u: Unit, t: Unit, base: number, label: string, elem: Elem = 'Fire', also?: DmgType[], afterAttackType?: DmgType, toughDmg?: number): number {
  return elationSkillHit(sim, u, t, base, label, elem, true, undefined, true, true, also, afterAttackType, toughDmg)
}

/** Elation DMG produced by the **Certified Banger** state (Sparxie Sleight etc.).
 *  Gated: deals NO damage while the character holds no Certified Banger.
 *  Punctuation uses the character's cached CB total, NOT the shared Punchline pool
 *  (docs: Elation Skills use Punchline; CB-based effects use CB. See Aha transcript).
 *  `statsFrom` swaps the Elation/CB source while keeping hit ownership on `u`
 *  (Yao Guang Great Boon: attacker owns the kill, but takes Yao Guang's Elation
 *  when the attacker's own is lower).
 *  Returns the damage dealt (0 while CB-gated out) — Silver Wolf LV.999 scales
 *  "Big Flipping Sword" True DMG off the Top Loot Box hit that preceded it. */
export function cbElationHit(sim: SimApi, u: Unit, t: Unit, base: number, label: string, elem: Elem = 'Fire', statsFrom?: Unit, noSeq = false, bonus = false, cbOverride?: number, toughDmg?: number): number {
  const src = statsFrom ?? u
  const cb = cbOverride ?? sim.cbOf(src)
  if (cb <= 0) return 0
  const elation = eff(src).elation
  const merrymake = eff(src).merrymake
  const m = elationLevelMultiplier(u.base.level) * base * (1 + elation) * punchlineMult(cb) * (1 + merrymake)
  return sim.hit(u, t, { type: 'elation', elem, statValue: 1, mult: m, canCrit: true, label, noSeq: noSeq || bonus, noAfterAttack: bonus, toughDmg })
}

export function bonusCbElationHit(sim: SimApi, u: Unit, t: Unit, base: number, label: string, elem: Elem = 'Fire', statsFrom?: Unit, cbOverride?: number, toughDmg?: number): number {
  return cbElationHit(sim, u, t, base, label, elem, statsFrom, true, true, cbOverride, toughDmg)
}

/** Gain shared team Punchline (Ult bonus, E4, Engagement Farming gift, ...). */
export function gainPunchline(sim: SimApi, n: number, source?: Unit | string): void {
  sim.gainPunchline(n, source)
}

/** Path of Elation ascension level: 0 inactive, 1 ascended (Aha Faces), 2 E2-enhanced. */
export function elationAscensionLevel(sim: SimApi): 0 | 1 | 2 {
  const a = sim.allies('ally').find(x => x.kind === 'char' && !x.dead && x.kitId === 'aeon_aha')
  if (!a) return 0
  const r = sim.rt(a)
  if (((r.faces as number) ?? 0) <= 0) return 0
  return ((r.eidolon as number) ?? 0) >= 2 ? 2 : 1
}

export function elationAscended(sim: SimApi): boolean {
  return elationAscensionLevel(sim) > 0
}

/** Engagement Farming remuneration (#EngagementFarming, docs/Punchline.md + vash transcript
 *  "The Actual Probability of Sparxie's Skill"). Real law:
 *  - Gift pools per skill chain: 3 grand ("Straight Fire" 2P+2SP) + 25 minor ("Unreal Banger" 1P).
 *  - Pity counter `engagePity` = consecutive non-grand results; ≥6 AND grand remaining → forced grand.
 *  - Non-forced roll: grand with prob grand/(grand+minor) ≈ 10.7% at battle start (3/28).
 *  - Grand consumes a pool slot, resets pity to 0. Minor consumes a slot, pity+1.
 *  - Pools reset when the skill chain ends with a basic attack; pity carries over (engagePity not reset).
 *  State lives on the unit runtime so it survives across calls in a chain. */
export function engageFarming(sim: SimApi, u: Unit): void {
  const rt = sim.rt(u)
  const grand0 = (rt.engageGrand as number) ?? 3
  const minor0 = (rt.engageMinor as number) ?? 25
  const pity0 = (rt.engagePity as number) ?? 0
  const forced = pity0 >= 6 && grand0 > 0
  // Straight Fire pity: 1/7, then 1/6, 1/5 ... and guaranteed on the 7th SP spent.
  const remaining = Math.max(1, 7 - pity0)
  const chance = grand0 > 0 ? Math.min(1, 1 / remaining) : 0
  sim.log(`${u.name} Engagement Farming odds: 1/${remaining} (${(chance * 100).toFixed(1)}%)${forced ? ' — pity forces Grand' : ''}, pity ${pity0}`)
  const isGrand = forced || sim.rng() < chance
  sim.logger.emit({
    type: 'RESOURCE_CHANGED',
    source: u.name,
    target: u.name,
    sourceId: u.id,
    targetId: u.id,
    payload: {
      resource: 'Engagement Farming',
      action: isGrand ? 'grand' : 'minor',
      gift: isGrand ? 'Straight Fire' : 'Unreal Banger',
      grand: grand0,
      minor: minor0,
      chance,
      pity: pity0,
      forced,
      stack: (rt.engageCount as number) ?? 1,
    },
  })
  if (isGrand) {
    rt.engageGrand = Math.max(0, grand0 - 1)
    rt.engagePity = 0
    sim.gainPunchline(2, u)
    // Sparxie Faces of Elation "Hat Trick": while ascended, every 10 Party Trick (CB)
    // held adds 1 Bliss (Punchline) to Straight Fire, up to 8.
    let extra = 0
    if (u.kitId === 'sparxie' && elationAscended(sim)) {
      extra = Math.min(8, Math.floor(sim.cbOf(u) / 10))
      if (extra > 0) sim.gainPunchline(extra, u)
    }
    sim.gainSp(2)
    sim.log(`${u.name} Engagement Farming: Straight Fire (2${extra ? ` + ${extra} Hat Trick` : ''} Punchline, 2 SP) — pool ${sim.punchlinePool()}`)
  } else {
    rt.engageMinor = Math.max(0, minor0 - 1)
    rt.engagePity = pity0 + 1
    sim.gainPunchline(1, u)
    sim.log(`${u.name} Engagement Farming: Unreal Banger (1 Punchline) — pool ${sim.punchlinePool()}`)
  }
}

/** Skill chain ended with a basic attack: gift pools reset to 3/25, pity carries over. */
export function engagePoolsReset(sim: SimApi, u: Unit): void {
  const rt = sim.rt(u)
  rt.engageGrand = 3
  rt.engageMinor = 25
}

/** Is this character an Elation-path kit? Gates use of the shared subsystem. */
export function isElation(sim: SimApi, u: Unit): boolean {
  return (u.base.path ?? (sim.rt(u).path as string)) === 'Elation'
}

/** The Great Encore — the shared Elation Skill (data-driven from PROG[char]).
 *  Docs: "Deals 25%-55% Fire Elation DMG to all enemies and deals
 *  `el_skill_a3` (20) additional DMG instances, each 12.5%-27.5% Fire Elation
 *  DMG to one random enemy. Grants 2 Thrill."
 *  Instance count is a fixed constant from data; E6 #BuiltDifferent adds +1 per
 *  Punchline (team pool) up to 40. Punchline is NOT spent to gate instances (it
 *  is a damage multiplier instead). */
export function greatEncore(sim: SimApi, u: Unit, ctx: KitRuntime): void {
  sim.fireElationSkill(u, 'great_encore') // diviner 4pc: once-per-battle team Elation buff on the wearer's Elation Skill
  const rt = sim.rt(u)
  const char = u.kitId ?? ''
  const lv = (ctx.levels as { el_skill?: number; skill?: number })?.el_skill ?? (ctx.levels as { skill?: number })?.skill ?? 10
  const eid = (ctx.eidolon as number) ?? 0
  const base = mult(char, 'el_skill_a3', lv) ?? 20
  const instances = eid >= 6 ? Math.min(40, base + sim.punchlinePool()) : base
  // Sparxie Faces of Elation ★ Hat Trick: ascended Elation Skill multiplier +50% of original.
  const ascMult = char === 'sparxie' && elationAscended(sim) ? 1.5 : 1

  for (const e of [...sim.livingEnemiesOf(u)]) {
    elationSkillHit(sim, u, e, mult(char, 'el_skill', lv) * ascMult, 'The Great Encore!')
  }
  const pool = [...sim.livingEnemiesOf(u)]
  for (let i = 0; i < instances; i++) {
    if (!pool.length) break
    const e = sim.rngPick(pool)
    if (e.dead || e.hp <= 0) continue
    bonusElationSkillHit(sim, u, e, mult(char, 'el_skill_a2', lv) * ascMult, 'Encore extra touch')
  }

  rt.thrill = ((rt.thrill as number) ?? 0) + 2 // Grants 2 Thrill
  sim.gainEnergy(u, 5) // 150120 sp_base 5 (the Elation Skill's own Energy grant)
  sim.log(`${u.name} The Great Encore (Elation Skill AoE + ${instances} extra touche(s), +2 Thrill)`)
}
