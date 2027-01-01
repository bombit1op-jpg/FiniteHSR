import { preset, presetTeams, presetTeamOrder } from '../presets'
import { KIT_PATH } from '../kits'
import { DEFAULT_LEVELS } from '../kit'
import { applyBuild } from '../build'
import { canonicalGearPieces } from '../equipment'
import { resolveEncounter, type EncounterSpec } from '../encounter'
import { buildRulesSnapshot } from './BattleRules'
import type { AbilityLevels, GearConfig } from '../entities/Unit'
import type { BattleSetup, EnemySpec, ResolvedBattleSetup, ResolvedTeamSpec, TeamSpec } from './contracts'

/** resolve effective ability levels given eidolon rank */
/** Per-character eidolon ability-level deltas, keyed by minimum eidolon.
 *  Complete for all 93 kits — `probe-eidolon-ladder.ts` re-derives it from
 *  hsr-data/characters.json and fails on drift, so there is no generic fallback. */
export const EIDOLON_LV: Record<string, Record<number, { basic?: number; skill?: number; ult?: number; talent?: number; el_skill?: number }>> = {
  // canon: E3 Sword Savant = Skill+2/Basic+1, E5 Surging Strife = Ult+2/Talent+2
  yanqing: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },
  // canon: E3 Rise From Fame = Ult+2/Talent+2, E5 Prevail via Taixu = Skill+2/Basic+1
  sushang: { 3: { ult: 2, talent: 2 }, 5: { skill: 2, basic: 1 } },
  // canon: E3 Vestige of Happiness = Ult+2/Basic+1, E5 Genesis of First Love = Skill+2/Talent+2
  misha: { 3: { ult: 2, basic: 1 }, 5: { skill: 2, talent: 2 } },
  // canon: E3 Duḥkha = Skill+2/Basic+1, E5 Deva = Ult+2/Talent+2
  xueyi: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },
  // canon: E3 Three Temptations = Skill+2/Basic+1, E5 Five Skandhas = Ult+2/Talent+2
  hanya: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },
  // canon: E3 Big Money! = Skill+2/Basic+1, E5 Huuuuge Money! = Ult+2/Talent+2
  sampo: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },
  // canon: E3 Bear Weight of Worlds = Ult+2/Basic+1, E5 The Path of Permanence Sweeps Far = Skill+2/Talent+2
  danhengperman: { 3: { ult: 2, basic: 1 }, 5: { skill: 2, talent: 2 } },
  // canon: E3 Blade: A Feast on Evils = Ult+2/Basic+1/Elation Skill+1, E5 Arcadia: A Glimpse of Fates = Skill+2/Talent+2/Elation Skill+1
  evanescia: { 3: { ult: 2, basic: 1, el_skill: 1 }, 5: { skill: 2, talent: 2, el_skill: 1 } },
  // canon: E3 Across the Shore = Ult+2/Talent+2, E5 I Severed My Woes = Skill+2/Basic+1
  mortenax_blade: { 3: { ult: 2, talent: 2 }, 5: { skill: 2, basic: 1 } },
  // canon: E3 A Rendezvous Served Chilled = Skill+2/Talent+2/Elation Skill+1,
  //       E5 Into the Eye of the Jackpot = Ult+2/Basic+1/Elation Skill+1
  aventurine_waveflair: { 3: { skill: 2, talent: 2, el_skill: 1 }, 5: { ult: 2, basic: 1, el_skill: 1 } },
  // canon: E3 An Ocean in the Soul = Ult+2/Basic+1, E5 Oho, the Answer = Skill+2/Talent+2
  himeko_nova: { 3: { ult: 2, basic: 1 }, 5: { skill: 2, talent: 2 } },
  // canon: E3 Basic+1/Skill+2/Elation Skill+1, E5 Ult+2/Talent+2/Elation Skill+1 (Lv.15/10 caps)
  silver_wolf_lv999: { 3: { skill: 2, basic: 1, el_skill: 1 }, 5: { ult: 2, talent: 2, el_skill: 1 } },
  // canon: E3 Read Between the Tiles = Ult+2/Talent+2, E5 Gambit for the Tiles = Skill+2/Basic+1
  qingque: { 3: { ult: 2, talent: 2 }, 5: { skill: 2, basic: 1 } },
  // canon: E3 Echoes Left Along the Way = Skill+2/Talent+2 (Memosprite Talent+1 handled in the kit,
  //       ladder caps at Lv.10), E5 To Chase the Dawn Anew = Ult+2/Basic+1 (Memosprite Skill+1 in the kit)
  robin_summeretto: { 3: { skill: 2, talent: 2 }, 5: { ult: 2, basic: 1 } },
  ellen: { 3: { skill: 2, talent: 2 }, 5: { ult: 2, basic: 1 } },
  astra_yao: { 3: { skill: 2, talent: 2 }, 5: { ult: 2, basic: 1 } },
  aeon_aha: { 3: { ult: 2, basic: 1, el_skill: 1 }, 5: { skill: 2, talent: 2, el_skill: 1 } },
  // canon: E3 Sharp Wit in Martial Might = Skill+2/Basic+1, E5 Sword Delights, Sugar Blights = Ult+2/Talent+2
  march7th_the_hunt: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },
  // canon: E3 By Thy Being, As I've Written = Ult+2/Talent+2 (Memosprite Skill+1, ladder caps at Lv.10),
  //       E5 Gaze, Steeped in Yesterbloom = Skill+2/Basic+1 (Memosprite Talent+1)
  cyrene: { 3: { ult: 2, talent: 2 }, 5: { skill: 2, basic: 1 } },
  // canon: E3 Amidst Silenced Stars, I Deep Sleep = Skill+2/Basic+1, E5 From Undreamt Night, I Thence Shine = Ult+2/Talent+2
  // (basic/basic_en ladders cap at Lv.10 ⇒ the E3 Basic+1 clamps, same as robin_summeretto's memosprite ladders)
  firefly: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },
  // canon: E3 Bequeath in the Coalescence of Dew = Skill+2/Basic+1/Memosprite Talent+1,
  //       E5 Weave Under the Shroud of Woe = Ult+2/Talent+2/Memosprite Skill+1.
  // The two memosprite ladders (1140201 Thorned Snare, 1140203 SPD boost) are 10 deep and
  // already pinned at Lv.10 ⇒ both memosprite bumps clamp, as does the E3 Basic+1.
  aglaea: { 3: { skill: 2, basic: 1 }, 5: { ult: 2, talent: 2 } },

  // ---- generated from hsr-data/characters.json `ranks.3` / `ranks.5` (canon eidolon ladder text).
  // `rtk npx tsx probe-eidolon-ladder.ts` re-derives these and fails on any drift;
  // `--emit` prints this block. Only `robin` (above) uses the generic fallback below.
  seele: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  jingyuan: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  bronya: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  pela: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  guinaifen: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  sparkle: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  gallagher: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  huohuo: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  march7th: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  danheng: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  himeko: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  welt: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  kafka: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  silverwolf: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  luocha: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  yukong: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  blade: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  luka: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  danhengil: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  fuxuan: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  asta: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  arlan: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  herta: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  serval: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  gepard: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  natasha: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  lynx: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  topaz: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  jingliu: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  tingyun: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  blackswan: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  sparxie: { 3: { basic: 1, skill: 2, el_skill: 1 }, 5: { ult: 2, talent: 2, el_skill: 1 } },
  yao_guang: { 3: { basic: 1, skill: 2, el_skill: 1 }, 5: { ult: 2, talent: 2, el_skill: 1 } },
  hyacine: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  tribbie: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  sunday: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  cipher: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  cerydra: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  castorice: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  phainon: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  aventurine: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  fugue: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  clara: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  hook: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  bailu: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  jiaoqiu: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  feixiao: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  yunli: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  lingsha: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  argenti: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  ruanmei: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  dr_ratio: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  moze: { 3: { ult: 2, talent: 2 }, 5: { basic: 1, skill: 2 } },
  acheron: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  jade: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  boothill: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  rappa: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  the_herta: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  mydei: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  anaxa: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  hysilens: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  evernight: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  saber: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  archer: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  rin: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  gilgamesh: { 3: { basic: 1, skill: 2 }, 5: { ult: 2, talent: 2 } },
  trailblazer_preservation: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  trailblazer_harmony: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  trailblazer_remembrance: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  trailblazer_destruction: { 3: { skill: 2, talent: 2 }, 5: { basic: 1, ult: 2 } },
  trailblazer_elation: { 3: { skill: 2, talent: 2, el_skill: 1 }, 5: { basic: 1, ult: 2, el_skill: 1 } },
  pearl: { 3: { basic: 1, ult: 2, el_skill: 1 }, 5: { skill: 2, talent: 2, el_skill: 1 } },
  ashveil: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  the_dahlia: { 3: { basic: 1, ult: 2 }, 5: { skill: 2, talent: 2 } },
  // canon: Robin's E3/E5 happen to be the generic shape (Skill+2/Ult+2, Basic+1/Talent+2).
  // Listed explicitly so the fallback below is dead code and the probe covers all 93 kits.
  robin: { 3: { skill: 2, ult: 2 }, 5: { basic: 1, talent: 2 } },
}

/** Per-kit level ceilings (absolute max including eidolons). Default 7/12/12/12/12. */
export const LEVEL_CAPS: Record<string, Partial<AbilityLevels>> = {
  silver_wolf_lv999: { basic: 10, skill: 15, ult: 15, talent: 15, el_skill: 15 },
  robin_summeretto: { basic: 10, skill: 15, ult: 15, talent: 15 },
  ellen: { basic: 10, skill: 15, ult: 15, talent: 15 },
  astra_yao: { basic: 10, skill: 15, ult: 15, talent: 15 },
  aeon_aha: { basic: 10, skill: 15, ult: 15, talent: 15, el_skill: 15 },
  // canon: data-лестницы 1224xx — basic 10 ур., skill/ult/talent 15 ур.
  march7th_the_hunt: { basic: 10, skill: 15, ult: 15, talent: 15 },
  // canon: data-лестницы 1415xx — basic 10 ур., skill/ult/talent 15 ур.
  cyrene: { basic: 10, skill: 15, ult: 15, talent: 15 },
  // canon: 141201 basic L10; 141202 skill / 141203 ult / 141204 talent L15; E3/E5 text caps 10/15.
  cerydra: { basic: 10, skill: 15, ult: 15, talent: 15 },
  // canon: data-лестницы 1402xx — basic 10 ур. (140201/140208), skill/ult/talent 15 ур.
  // (140202/140209, 140203, 140204); мемоспрайт-лестницы 1140201/1140203 — 10 ур.
  aglaea: { basic: 10, skill: 15, ult: 15, talent: 15 },
  fuxuan: { basic: 10, skill: 15, ult: 15, talent: 15 },
  yanqing: { basic: 10, skill: 15, ult: 15, talent: 15 },
  guinaifen: { basic: 10, skill: 15, ult: 15, talent: 15 },
  bailu: { basic: 10, skill: 15, ult: 15, talent: 15 },
  misha: { basic: 10, skill: 15, ult: 15, talent: 15 },
  sunday: { basic: 10, skill: 15, ult: 15, talent: 15 },
  jade: { basic: 10, skill: 15, ult: 15, talent: 15 },
  boothill: { basic: 10, skill: 15, ult: 15, talent: 15 },
  rappa: { basic: 10, skill: 15, ult: 15, talent: 15 },
  the_dahlia: { basic: 10, skill: 15, ult: 15, talent: 15 },
  the_herta: { basic: 10, skill: 15, ult: 15, talent: 15 },
  tribbie: { basic: 10, skill: 15, ult: 15, talent: 15 },
  mydei: { basic: 10, skill: 15, ult: 15, talent: 15 },
  // canon: data-1408xx - basic L10, skill/ult/talent L15 (E3/E5 text).
  phainon: { basic: 10, skill: 15, ult: 15, talent: 15 },
}

/** per-kit ability level ceilings (pre-eidolon input caps) — the UI reads these instead of
 *  duplicating the ladder, so the picker can never offer a level the engine would clip. */
export function levelCaps(kitId: string): AbilityLevels {
  const cap = LEVEL_CAPS[kitId] ?? {}
  return {
    basic: cap.basic ?? 7,
    skill: cap.skill ?? 12,
    ult: cap.ult ?? 12,
    talent: cap.talent ?? 12,
    el_skill: cap.el_skill ?? 12,
  }
}

export function resolveLevels(t: TeamSpec): AbilityLevels {
  const e = t.eidolon ?? 0
  const lv = t.levels ?? DEFAULT_LEVELS
  const add = { basic: 0, skill: 0, ult: 0, talent: 0, el_skill: 0 }
  const per = EIDOLON_LV[t.kitId]
  // EIDOLON_LV is complete (probe-verified), so an unknown kitId just gets no bonus
  for (const [threshold, d] of Object.entries(per ?? {})) {
    if (e < Number(threshold)) continue
    add.basic += d.basic ?? 0
    add.skill += d.skill ?? 0
    add.ult += d.ult ?? 0
    add.talent += d.talent ?? 0
    add.el_skill += d.el_skill ?? 0
  }
  const cap = LEVEL_CAPS[t.kitId] ?? {}
  return {
    basic: Math.min(lv.basic + add.basic, cap.basic ?? 7),
    skill: Math.min(lv.skill + add.skill, cap.skill ?? 12),
    ult: Math.min(lv.ult + add.ult, cap.ult ?? 12),
    talent: Math.min(lv.talent + add.talent, cap.talent ?? 12),
    el_skill: Math.min((lv.el_skill ?? lv.skill) + add.el_skill, cap.el_skill ?? 12),
  }
}

/** Recommended team as runnable TeamSpecs, from the kit's preset: the carrier itself
 *  pre-loaded with its recommended relic/planar/lightcone gear, then its best teammates.
 *  Empty when the kit has no preset (no data in hsr-data/characters.json). */
export function presetTeam(kitId: string): TeamSpec[] {
  const p = preset(kitId)
  if (!p) return []
  const gear: GearConfig = {}
  if (p.lc[0]) gear.coneId = p.lc[0]
  if (p.relic4[0] || p.planar[0]) {
    gear.pieces = canonicalGearPieces({
      relicSets: p.relic4[0] ? [p.relic4[0], p.relic4[0]] : [],
      planarId: p.planar[0],
    })
  }
  const team: TeamSpec[] = presetTeamOrder(kitId, presetTeams(kitId)[0] ?? []).map((k) => ({ kitId: k, gear: k === kitId ? gear : undefined }))
  return team
}

export const ENEMY_PRESETS: Record<string, Omit<EnemySpec, 'count'>> = {
  mob: { name: 'Ice Edge', hp: 25_000, spd: 132, level: 80, toughness: 30, weaknesses: ['Fire', 'Lightning'] },
  elite: { name: 'Aurumaton Gatekeeper', hp: 340_000, spd: 145, level: 85, toughness: 90, weaknesses: ['Quantum', 'Fire'], res: { Physical: 0.2 }, rank: 'elite' },
  boss: { name: 'Sting', hp: 900_000, spd: 150, level: 90, toughness: 180, weaknesses: ['Fire', 'Imaginary'], res: { Quantum: 0.3, Wind: 0.2 }, atk: 1400, rank: 'boss' },
  // ---- endgame templates (numbers are tunable approximations of current-cycle content) ----
  moc12_boss: { name: 'MoC 12 Boss', hp: 1_500_000, spd: 158, level: 95, toughness: 240, weaknesses: ['Fire', 'Quantum'], res: {}, atk: 1600, effectRes: 0.3, rank: 'boss' },
  moc12_add: { name: 'MoC 12 Add', hp: 420_000, spd: 150, level: 95, toughness: 90, weaknesses: ['Fire', 'Quantum', 'Ice'], res: {}, atk: 1200, effectRes: 0.2, rank: 'elite' },
  pf_swarm: { name: 'PF Swarm', hp: 65_000, spd: 140, level: 90, toughness: 60, weaknesses: ['Fire', 'Wind', 'Imaginary'], res: {}, atk: 900, rank: 'mob' },
  pf_elite: { name: 'PF Elite', hp: 260_000, spd: 148, level: 90, toughness: 120, weaknesses: ['Fire', 'Wind'], res: {}, atk: 1300, rank: 'elite' },
  as_boss: { name: 'Apocalyptic Shadow Boss', hp: 2_200_000, spd: 154, level: 93, toughness: 360, weaknesses: ['Fire', 'Lightning'], res: { Ice: 0.2 }, atk: 1700, effectRes: 0.4, rank: 'boss' },
}

/** named encounters (guide §21.3): wave composition + cycle limit, reusable by fixtures/configs */
export const ENCOUNTER_PRESETS: Record<string, EncounterSpec> = {
  mob: { id: 'mob', mode: 'Open field', cycles: 6, waves: [[{ ...ENEMY_PRESETS.mob, count: 1 }]] },
  boss: { id: 'boss', mode: 'Elite boss', cycles: 6, waves: [[{ ...ENEMY_PRESETS.boss, count: 1 }]] },
  moc12: { id: 'moc12', mode: 'Memory of Chaos 12', cycles: 8, waves: [[{ ...ENEMY_PRESETS.moc12_add, count: 2 }], [{ ...ENEMY_PRESETS.moc12_boss, count: 1 }]] },
  pf: { id: 'pf', mode: 'Pure Fiction', cycles: 4, waves: [[{ ...ENEMY_PRESETS.pf_swarm, count: 3 }], [{ ...ENEMY_PRESETS.pf_elite, count: 2 }]] },
  as: { id: 'as', mode: 'Apocalyptic Shadow', cycles: 6, waves: [[{ ...ENEMY_PRESETS.as_boss, count: 1 }]] },
}
/** Resolve declarative inputs (encounter, build, team, waves, mods, rules) before Simulator creation. */
export function resolveBattleSetup(setup: BattleSetup): ResolvedBattleSetup {
  const declared = typeof setup.encounter === 'string'
    ? ENCOUNTER_PRESETS[setup.encounter] ?? (() => { throw new Error(`unknown encounter: ${setup.encounter}`) })()
    : setup.encounter
  const resolvedEncounter = declared ? resolveEncounter(declared) : undefined
  const enemy = resolvedEncounter ? resolvedEncounter.enemy : setup.enemy
  const enemyWaves = (resolvedEncounter ? resolvedEncounter.enemyWaves : setup.enemyWaves) ?? [[enemy]]
  const cycles = resolvedEncounter?.cycles ?? setup.cycles
  const manualMods = [...(resolvedEncounter?.manualMods ?? []), ...(setup.manualMods ?? [])]
  const team: ResolvedTeamSpec[] = setup.team.map(raw => {
    const { build: _build, ...resolved } = applyBuild(raw)
    if (resolved.stats === undefined) return resolved
    const stats = Object.fromEntries(
      Object.entries(resolved.stats).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)),
    ) as TeamSpec['stats']
    return { ...resolved, stats }
  })
  const teamHasElation = team.some(t => (KIT_PATH[t.kitId] ?? '') === 'Elation')
  const addAha = setup.aha === true || (setup.aha === undefined && teamHasElation)
  const rules = buildRulesSnapshot({
    encounter: declared, enemyWaves, seed: setup.seed, cycles, techniques: setup.techniques,
  })
  return {
    team, encounter: declared, enemy, enemyWaves, cycles, seed: setup.seed,
    manualMods, season: setup.season, techniques: setup.techniques, log: setup.log,
    aha: setup.aha, addAha, battlefieldSplit: setup.battlefieldSplit,
    enemyExoToughnessPct: setup.enemyExoToughnessPct, rules,
  }
}
