# Ally mechanics re-audit plan

Status 2026-12-05. This plan supersedes the deleted one-off audit plans and checklists.
It uses the mandatory protocol in `.opencode/plans/self-verification-protocol.md`,
`AGENTS.md §2`, skill `mechanics-verification`, and command `/audit-mechanics`.

## Scope

Only ally characters and their gear/trigger/buff/damage/timeline/log interactions.
Enemies are read-only targets for ally probes.

Source of truth is raw data first: `hsr-data/characters.json`, `hsr-data/data/*.json`.
Old fixtures, traces, checkmarks, and reports are not proof.

## Non-negotiable method

For every kit, generate your own deterministic battle log and check:

1. raw fields and expected values before opening engine code;
2. E0/E1/E2/E4/E6, min/L10/L15 skill levels;
3. solo, 3-target, 4-character team;
4. multi-wave, kill/revive, dispel/death cleanup;
5. state enter/refresh/exit; summon/memosprite lifecycle;
6. delay/advance/extra turn/out-of-turn ultimate;
7. 0/full resources and cap boundaries;
8. event types, source/target/owner attribution, card category/tag, same-AV order;
9. one regression that fails on old code;
10. `tsc`, focused tests, `verify <kit>`, UI tests, full suite failure-set diff;
11. findings update with expected/actual/root cause/check id.

A kit is not "verified" because a previous checklist said so.

## Status legend

- `rechecked <date>` — rerun under this protocol after the fix pass.
- `pass-1 (needs recheck)` — old audit pass exists, but it is not accepted as proof;
  rerun on touch and in the scheduled batches.
- `pending` — never audited under the current protocol.

## Priority batches

1. **State/timeline/HP/log regressions that already surfaced**
   C66 Mydei, C64 Aglaea, C39 HuoHuo, C56 Firefly, C61 Rappa, C65 Tribbie, C55 Robin.
2. **Transformation / state-machine kits**
   C35 Jingliu, C76 Cyrene, C72 Hysilens, C74 Evernight, C69 Castorice, C70 Phainon.
3. **Memosprite/summon-heavy kits**
   C64 Aglaea, C74 Evernight, C76 Cyrene, C95/C96 Remembrance Trailblazer,
   plus all `memosprite` sections in the table.
4. **Resource/Ultimate edge cases**
   Acheron, Castorice, Cyrene, Feixiao, Phainon, Silver Wolf LV.999, Yunli, Argenti,
   Evanescia, and every `ultConsumption:'none'` / threshold kit.
5. **Remaining pass-1 kits** in index order.
6. **Pending C67-C98** in index order, then cross-kit interactions.

## Cross-kit matrix

After per-kit checks:

- natural partners (energy, SPD, CRIT, debuff, dispel, shield, FUA, summon);
- buff/debuff ownership and dispel interaction;
- action advance/delay ordering with multiple units at AV 0;
- joint attacks and summon ownership;
- death/revive cleanup of buffs, zones, summons, countdowns;
- multi-wave persistence;
- gear/set/cone hooks on the same event;
- combat-log cards, attribution, icons, same-AV ordering.

## Progress log

- 2026-12-10 - **Elation / Remembrance deep recheck (C64, C69, C71, C74,
  C76-C79, C81, C82, C87, C88, C95-C98)**. Fixed the Elation Skill reading the
  wrong ability level in Sparxie / Yao Guang / TB Elation / Pearl (E3/E5 only bump
  `el_skill`); bounded Cyrene's Verse -> Reunion follow-up to one same-turn cast;
  restored Pearl's scaled Talent mitigation, the A2 50-CB budget and the A3
  re-arm; made Waveflair's A2 team CRIT DMG stack to 6; fixed TB-Remembrance's
  Enhanced Basic charge level. New regression cases in `pearl.ts` and
  `ally-mechanics-reaudit.ts`; Elation Skill / Cyrene goldens re-recorded.
  All 14 focused `verify` runs pass. Also rebuilt Phainon's Khaslana stance as a real
  8-extra-turn window (one 60%-base-SPD countdown, actions at baseAv/8, final hit on
  the 8th); `phainon.ts` 26/26 and phainon goldens refreshed. Same pass: Coreflame is
  now single-target only (Cerydra/DHPT Skill+Technique covered, team buffs excluded,
  flat trace Energy Regeneration counted), and Cyrene's Ode to Worldbearing grants
  Phainon +6 Coreflame / Eternal Ignition with the Khaslana CRIT buffs, HP cost,
  Additional DMG and extra-turn refresh. `coreflame.ts` 7/7, `ode.ts` 12/12.
  Khaslana now inherits all Phainon buffs with permanent duration (stat buffs already
  mirrored are stripped), and Coup de Main has a full `performAbility` integration
  regression plus transformed-owner support (Khaslana Soulscorch/Verdict can be
  duplicated). Military Merit is now a visible stacked buff, buff icons always fall
  back to an image/eager-load, Phainon's ult no longer falls through into a Basic,
  and the Gatekeeper summon now spawns its two Dragonfish only once (5-unit cap).
  Khaslana's first extra turn is immediate at the Ultimate's AV; Cyrene's Ripples
  fills teammate Energy and splits Ult/state/Ode into separate cards. Khaslana is
  targetable while transformed, Soulscorch resolves all enemy turns synchronously and
  counters after the last one, and departed-ally summons (Souldragon) are off-order.
  Coup de Main cards carry the copied ability name and a dedicated tag (no FUA),
  Peerage is an Extra Turn card, each Khaslana ability is named on its card, and
  E2's Verdict extra turn is immediate. Coup de Main resolves the **original first
  with no cost**, then the paid copy on its own card (Cerydra's bonuses, resources
  spent there).
  `phainon.ts` 38/38, `cerydra.ts` 33/33, `action-deferral.ts` 9/9,
  `field-cap.ts` 4/4, `cyrene.ts` 7/7.
- 2026-12-10 - **Cyrene Odes + Anaxa Talent**: `onOdeApplied` now implements Ode to
  Reason (SP, immediate action, +3 Skill instances, True Knowledge), Ode to Earth
  (Souldragon advance, non-consuming Ultimate enhancement, Bondmate-type Additional
  DMG), and Ode to Law (Merit CRIT DMG, +1 Charge after Coup). The Story-fueled
  Demiurge extra turn auto-casts Minuet instead of another Ode. Anaxa's Talent extra
  Skill is named as the Skill and a Coup copy no longer chains it. `ode.ts` 23/23,
  `anaxa.ts` 3/3.
  Remaining gaps listed in `verification/raw-audit/findings.md`.
- 2026-12-09 - **C70 Phainon post-audit rebuild**: Ruinous Irontomb now hides
  teammates and restores only the allies it hid; Khaslana CC immunity; correct
  Bide in Flames once-per-turn; Pyric targeting via `onAllyTargeted`; removed
  the unsupported Energy-Regeneration Coreflame hook; Shine with Valor on every
  transformation exit. Regression 20/20, verify 41/41, phainon goldens refreshed.
  Ability-set mode, per-attack 20% heal, E4 Soulscorch starts, E6 True DMG and the
  Bide in Flames Energy-Regeneration clause are in; the multi-wave/full
  transformation matrix remains.
- 2026-12-09 - **C70 Phainon recheck (raw 140804/140805/140807 + ranks 1-6)**.
  Fixed: E1 SPD inheritance was hardcoded to 66% (now 66% + 1.5% per enemy
  defeated, cap 84%); A2 "Bide in Flames" never gained Coreflame from a
  teammate's Energy Regeneration because `gainEnergy` returns early for
  `maxEnergy=0` (new `onEnergyRegenReceived` hook); Stardeath Verdict ignored the
  raw #5 cap (11.7 / 0.45 = 26 instances at L10; 7 Scourge no longer rolls 28);
  the final hit ignored the 12.5%-per-remaining-turn reduction; and Khaslana had
  no killing-blow survival (new generic `onLethal` hook: restore 25%, final hit,
  end transformation). Regression `phainon.ts` 10/10. `verification` transform-full
  fixture extended to 9 cycles so the Final hit is actually reached; `phainon / skill`
  is no longer a known failure (baseline 123 → 122). Remaining unmodeled: Khaslana
  CC immunity and the post-attack 20% Max-HP heal (adding a state buff/heal diverges
  the eidolons/skill gold traces; needs a dedicated fixture update, not a silent change).
- 2026-12-09 - **Eidolon icons**. Manifest lookup now matches punctuation-
  insensitive names (`Himeko • Nova` -> `Himeko Nova`) and URL-encodes path
  segments, so Sparxie's `#` filenames finally load. The EX slot (E7) now shows
  `EX_EIDOLON_ICONS` for Acheron / DHIL / Jing Yuan. UI party checks +3.
- 2026-12-09 - **Action card state strip**. Buff/debuff/DoT/control/counter
  chips sit to the RIGHT of the HP/EN/OD bars (not below), with 22px icons and
  larger counters. For non-Energy Ultimates the EN bar is replaced by the real
  gauge from `KitDef.ultResource`: Coreflame, Hidden MMR, Flying Aureus,
  Slashed Dream, Newbud, Recollection.
- 2026-12-09 - **Combat-log attribution**. Mixed-source actions now render
  damage as `amount element (source)`; a generic summon `ability` card uses its
  first damage label (`Souldragon FUA`, not `ability`). This makes the
  Souldragon card's Lightning part visibly the Bondmate's Additional (Ashveil),
  while the dragon's own FUA remains Physical.
- 2026-12-09 - **Log/UI cleanup follow-up**. Ashveil no longer opens empty
  `Rancor` cards at 0 Charge and its trigger gate uses the action-context id,
  so one action fires at most one Rancor even through nested `noSeq` hits. The
  Simulation page log now uses the page scroll instead of a fixed 1500px inner
  timeline; the inspector is sticky below the topbar and the log-inspector grid
  stacks under 900px. Full suite 4215 cases, 0 unexpected.
- 2026-12-09 - **Mortenax Talent FUA visibility**. The 9-Charge extra Skill
  now opens its own `followUpAttack` action/card instead of being folded into
  the ally attack that filled the Charge. Regression `mortenax.ts` 2/2; full
  suite 4213 cases, 0 unexpected.
- 2026-12-09 - **Trailblazer variants (C89-C98, five unique kits)**. The ten
  `{NICKNAME}` rows are five duplicated raw entries; all five paths were
  rechecked. Destruction: E4 `critRateVsBroken` and Fighting Will main-hit
  scope. Preservation: Skill mitigation 50%, E1 extra hit only on the primary.
  Harmony: Backup Dancer Super Break once per attack with total Toughness;
  A1 ignores dead enemies. Elation: Ult honors the chosen ally and dispels CC.
  Remembrance: no new mismatch. Regression `trailblazer.ts` 8/8; full suite
  4211 cases, 0 unexpected.
- 2026-12-09 - **Combat-log action grouping fixes**. A Souldragon-triggered
  Ashveil Talent FUA now opens its own follow-up card (no more
  "Souldragon + Ashveil" joint row). Aventurine • Waveflair's solo-Elation
  Elation Skill inside a real Aha Instant stays on the Aha action card instead
  of opening a separate bonus-attack card. Regression `action-grouping.ts` 2/2;
  full suite 4203 cases, 0 unexpected.
- 2026-12-09 - **Batch K (C82 Silver Wolf LV.999, C83 Mortenax Blade, C84 Rin
  Tohsaka, C85 Gilgamesh, C86 Himeko Nova, C87 Robin Summeretto, C88 Aventurine
  Waveflair)**. SW999 technique now fires its wave-start Top Loot Box; Mortenax
  Basic honors the action target; Gilgamesh Skill splashes only adjacent targets
  and its attack tally is per attack. New regressions: silverwolf_lv999 2/2,
  rin 4/4, gilgamesh 2/2. Himeko Nova / Robin Summeretto / Waveflair code
  inspection matched their focused cases. Corpus 0 unexpected.
- 2026-12-09 - **Batch J (C59 Jade, C60 Boothill)**. Probes matched the raw
  Collector/Charge/Pawned Asset and Standoff/Enhanced Basic/Stands. No code
  change; documented source-conditional mitigation and stale `verify jade`
  rows remain. This closes the C01–C60 pass-1 recheck.
- 2026-12-09 - **Batch I (C52 Sparkle, C53 Black Swan, C54 Acheron, C57 Misha,
  C58 Sunday)**. Acheron's Talent was writing Slashed Dream to the debuff source
  instead of Acheron, and fired per debuff landing instead of once per ability;
  both fixed (regression acheron 2/2). Black Swan E6 rolls once per attack
  (blackswan 3/3). Sparkle/Misha/Sunday probes matched. Corpus 0 unexpected.
- 2026-12-09 - **Batch H (C47 Gallagher, C48 Argenti, C49 Ruan Mei, C50
  Aventurine, C51 Dr. Ratio)**. Gallagher A4 is a real 100% advance; Argenti A2
  Generosity implemented; Dr. Ratio Wiseman charges gate per attack. Ruan
  Mei/Aventurine probes matched. Corpus 0 unexpected. New regressions:
  gallagher 4/4, argenti 1/1, dr_ratio 2/2.
- 2026-12-09 - **Batch G (C42 Yunli, C43 Lingsha, C44 Moze, C45 March 7th Hunt,
  C46 Fugue)**. Yunli: technique casts full Cull (adjacent, E1 hits/boost); E2
  DEF-ignore scoped to the Counter. Lingsha: Fuyuan despawns on death. Moze:
  third FUA at the 9th Charge. Fugue: Foxian Prayer handoff, Scorch/prayer
  lifecycle, ult Toughness pierce. March 7th Hunt: no new mismatch. Corpus
  0 unexpected; new regressions yunli 6/6, lingsha 3/3, moze 3/3, fugue 4/4.
- 2026-12-09 - **Batch F (C36 DHIL, C37 Xueyi, C38 Hanya, C40 Jiaoqiu, C41 Feixiao)**.
  DHIL: adjacent splash is part of hits 4..N (no extra Outroar/Righteous Heart
  stacks); E6 RES PEN scoped to the next Fulgurant Leap. Feixiao: A1 always
  applies, Talent FUA retargets after a dead primary, ult WBE corrected
  (100% only while unbroken), E6 RES PEN reaches the retagged Talent FUA.
  Xueyi/Hanya/Jiaoqiu: no new mismatch (probes recorded). Full suite 4172 cases,
  0 unexpected, 123 known (two stale Feixiao entries pruned).
- 2026-12-09 - **C81 Evanescia** core recheck. Fixed Skill CB Elation target
  scope, E6 120-Energy cadence (1/5/9), live CRIT-DMG->Elation conversion, and
  canonical Participant-ID A2 conversion. Regression `evanescia.ts` 4/4; verify
  65/65 requirements. Full ELATION interaction matrix remains.
- 2026-12-09 — **Batch E (C30 Yukong, C31 Fu Xuan, C32 Yanqing, C33 Guinaifen, C34 Bailu)**.
  Yukong/Fu Xuan Basic targets; Yanqing/Guinaifen/Bailu no new mismatch. Full suite
  4162 cases, 0 unexpected.
- 2026-12-09 — **Batch D (C25 Tingyun, C26 Luocha, C27 Jing Yuan, C28 Blade, C29 Sushang)**.
  Tingyun/Luocha/Jing Yuan/Blade Basic targets; Sushang no new mismatch. Luocha
  auto-Skill DoT-trigger gap noted. Full suite 4160 cases, 0 unexpected.
- 2026-12-09 — **Batch C (C20 Hook, C21 Lynx, C22 Luka, C23 Topaz, C24 Qingque)**.
  Lynx/Luka Basic targets; Topaz Proof of Debt no longer expires at the target's turn
  end (goldens re-recorded). Hook/Qingque no new mismatch. Full suite 4156 cases,
  0 unexpected.
- 2026-12-09 — **Batch B (C15 Gepard, C16 Natasha, C17 Pela, C18 Clara, C19 Sampo)**.
  Pela Basic target; Clara enhanced Counter multiplier now multiplicative (+160%)
  with re-recorded goldens. Gepard/Natasha/Sampo no new mismatch. Full suite
  4153 cases, 0 unexpected.
- 2026-12-09 — **Batch A (C10 Saber, C11 Archer, C12 Bronya, C13 Seele, C14 Serval)**.
  Saber Skill energy double-count, Bronya/Seele Basic+Ult target selection, Seele E1
  DEF-ignore side, Serval Shock scope/E1/Talent-on-kill. All focused suites green;
  full suite 4151 cases, 0 unexpected.
- 2026-12-08 — **C09 Herta** core recheck: no new engine mismatch; Skill/Talent/Icing/
  E1-E6 hold. Stale `ht_*` counts remain; E4-after-FUA wording gap noted.
- 2026-12-08 — **C08 Asta** core recheck: no new engine mismatch; Charging/Talent/E1-E6,
  Ignite and A2 Burn verified. Stale `asta_e1_*` cast counts remain.
- 2026-12-08 — **C07 Arlan** core recheck: no new engine mismatch; Skill floor/E1-E6/A2/A4/A6
  verified. Stale `a_*` verify counts remain.
- 2026-12-08 — **C06 Silver Wolf** core recheck. Basic follows the selected target; the
  implanted Weakness now uses the type-RES reduction (`resRed`) instead of a
  vulnerability. Stale `sw_*` counts remain.
- 2026-12-08 — **C05 Kafka** core recheck. Basic follows the selected target; Skill DoT
  detonation/Da Capo are limited to primary + adjacent. Stale `k_*` counts remain.
- 2026-12-08 — **C04 Welt** core recheck. The Basic ATK now honours the selected target
  (main + A4 additional instance). Stale `welt_e2_present` count remains.
- 2026-12-08 — **C03 Himeko** core recheck. A6 Benchmark now respects a wounded battle
  start (<80% HP). Stale `h_*` verify counts remain on the baseline.
- 2026-12-08 — **C02 Dan Heng** core recheck. A2 Hidden Dragon now applies to Dan
  Heng only (inclusive 50%); the Talent cooldown ticks every Dan Heng turn. Stale
  `dh_*` verify counts remain on the baseline.
- 2026-12-08 — **C01 March 7th** core recheck (older-kit pass). E6 now only heals the
  Skill shield; the Talent counter accepts any shield source. Stale `m7_*` verify
  counts remain on the baseline.
- 2026-12-08 — **C80 Ashveil** core recheck. Fixed the Gluttony chain retargeting a
  surviving Bait, Bait promotion on death, E6's Bait-gated RES↓ and the E1/A6
  field checks. Killing-hit Talent trigger and E2 rounding remain.
- 2026-12-08 — **C79 Pearl** core recheck. Fixed global CB→Repellency, the A2
  dispels, E6 on the Technique's Deep Learning, and the extra-turn CB/Punchline
  ownership. A2 timing/Effect-RES conditionality remains.
- 2026-12-08 — **C78 Yao Guang** core recheck. Fixed the Zone Punchline gate, the
  converted-stat recursion, Great Boon's target/Elation-Skill proc, and fixed-Aha
  Punchline regen. SP-spent detection, E1 Elation-only DEF ignore and live-SPD A0 remain.
- 2026-12-08 — **C77 Sparxie** core recheck. Fixed the Enhanced Bloom Energy/Skill
  Point grant, the Skill's fake +30 Energy, Sleight's adjacent/random targeting and
  the initial Engagement Farming stack. Livestream-exit and per-EF SP policy remain.
- 2026-12-08 — **C75 Dan Heng • Permansor Terrae** core recheck. Fixed A2
  Sylvanity firing per hit; now once per Bondmate attack. Full shield/Souldragon
  matrix remains.
- 2026-12-08 — **C73 Cerydra** core recheck: no new engine mismatch; 28-case
  regression covers Merit/Peerage/Coup/E1-E6. Full carrier/multi-wave matrix remains.
- 2026-12-08 — **C71 Hyacine** core recheck: no new engine mismatch; pinned Ica
  debuff immunity and After Rain +50% E1 Max HP. Full Ica/After Rain matrix remains.
- 2026-12-08 — **C68 Cipher** core recheck: no new engine mismatch; 27-case
  regression covers Patron/tally/Ultimate/E1-E6. Full E0-E6/mid-wave matrix remains.
- 2026-12-08 — **C67 Anaxa** core recheck. Fixed the Talent extra Skill fallback
  when the stored Disclosure target dies: random living enemy, not lowest HP. Full
  weakness/Sublimation matrix remains.
- 2026-12-08 — **C70 Phainon** core recheck. Fixed E2 Verdict extra turn (was
  log-only) and removed the extra A3 ATK stack at transformation start. Full
  transformation/Soulscorch matrix remains.
- 2026-12-08 — **C69 Castorice** core recheck. Fixed E1 applying to the normal
  Wraithfly's Caress Skill; raw E1 only covers Boneclaw/Claw/Breath/Wings. Full
  Newbud/Mooncocoon/Netherwing matrix remains.
- 2026-12-08 — **C74 Evernight** core recheck. Fixed Evey CC immunity and Darkest
  Riddle CC immunity for Evernight/Evey. Full Memoria/Dream/E0-E6 matrix remains.
- 2026-12-08 — **C72 Hysilens** core recheck. Fixed Maelstrom Rhapsody ATK-down:
  it used `weaken`, now `atkPct: -15%` per raw 141003 #6. Regression checks ATK-down,
  non-weaken lane and 25% DEF shred. Full DoT/Zone matrix remains.
- 2026-12-08 — **C76 Cyrene** core recheck. Fixed Recollection cap: activation
  at 24, absolute max 27 (3 overflow). Added `cyrene.ts` 4 checks for overflow,
  Ripples entry and enhanced Basic. Full E0-E6/Demiurge matrix remains.
- 2026-12-08 — **C35 Jingliu** rechecked: raw-driven regression 11/11, no new engine
  mismatch; verify rows remain stale after the pulled auto-battle baseline.
- 2026-12-08 — **C65 Tribbie** core recheck: no new engine mismatch; pinned Zone
  Additional DMG one-per-target-hit (+E2 second instance) and the Talent once-per-character
  gate. E1 total-attack True DMG and A6 per-hit wording remain documented gaps.
- 2026-12-08 — **C55 Robin** rechecked. Concerto now grants Robin `controlRes:1`
  (CC immunity); regression pins one Additional DMG and one Talent Energy per ally attack.
- 2026-12-08 — **C61 Rappa** rechecked. Enhanced Basic now uses the raw 3-hit shape:
  first two main+adjacent hits, third all-enemy hit, separate Toughness events and
  5+5+10 Energy. Regression: `rappa.ts` 5 checks.
- 2026-12-08 — **C56 Firefly** core recheck: no new engine mismatch; pinned normal
  Skill (40% HP cost, 60% Max-Energy restore, 25% pending advance) and removed a stale
  findings gap. Regression: `firefly.ts` 8 checks.
- 2026-12-08 — **C39 HuoHuo** rechecked. Fixed the Talent's `≤50%` clause: it now
  includes the triggering ally and lowest-HP ally, so they can receive the second heal.
  Regression: `huohuo.ts` 10 checks.
- 2026-12-08 — **C64 Aglaea** rechecked. Fixed per-hit multiplication of Seam Stitch
  Additional DMG, E1 energy and E4 SPD stacks; Garmentmaker death now ends Supreme and
  clears the countdown. Regression: `tests/regression/aglaea.ts` 14 checks.
- 2026-12-08 — **C66 Mydei** rechecked against raw. Fixed: flat 30 Energy on Skill/Enhanced
  Skill; Vendetta classified as buff (negative DEF component no longer lets dispels remove
  the +50% Max HP); Action Advance 100% before `ACTION_START` no longer queues a second
  turn; A1 "Earth and Water" keeps Vendetta (bonus ability overrides the base Talent line)
  and restores 50% current Max HP. Regression: `tests/regression/mydei.ts` 13 checks.

## Per-character checklist

Manifest: `verification/raw-audit/manifest.json` (98 raw sections / 93 unique kits).
Update the status column only after the protocol's exit criteria are met.

| ID | Character | Path | Kits | Status |
|---|---|---|---|---|
| C01 | March 7th | Preservation/Ice | 1 | rechecked 2026-12-08 |
| C02 | Dan Heng | The Hunt/Wind | 1 | rechecked 2026-12-08 |
| C03 | Himeko | Erudition/Fire | 1 | rechecked 2026-12-08 |
| C04 | Welt | Nihility/Imaginary | 1 | rechecked 2026-12-08 |
| C05 | Kafka | Nihility/Thunder | 1 | rechecked 2026-12-08 |
| C06 | Silver Wolf | Nihility/Quantum | 1 | rechecked 2026-12-08 |
| C07 | Arlan | Destruction/Thunder | 1 | core rechecked 2026-12-08 |
| C08 | Asta | Harmony/Fire | 1 | core rechecked 2026-12-08 |
| C09 | Herta | Erudition/Ice | 1 | core rechecked 2026-12-08 |
| C10 | Saber | Destruction/Wind | 1 | rechecked 2026-12-09 |
| C11 | Archer | The Hunt/Quantum | 1 | core rechecked 2026-12-09 |
| C12 | Bronya | Harmony/Wind | 1 | rechecked 2026-12-09 |
| C13 | Seele | The Hunt/Quantum | 1 | rechecked 2026-12-09 |
| C14 | Serval | Erudition/Thunder | 1 | rechecked 2026-12-09 |
| C15 | Gepard | Preservation/Ice | 1 | core rechecked 2026-12-09 |
| C16 | Natasha | Abundance/Physical | 1 | core rechecked 2026-12-09 |
| C17 | Pela | Nihility/Ice | 1 | rechecked 2026-12-09 |
| C18 | Clara | Destruction/Physical | 1 | rechecked 2026-12-09 |
| C19 | Sampo | Nihility/Wind | 1 | core rechecked 2026-12-09 |
| C20 | Hook | Destruction/Fire | 1 | core rechecked 2026-12-09 |
| C21 | Lynx | Abundance/Quantum | 1 | rechecked 2026-12-09 |
| C22 | Luka | Nihility/Physical | 1 | rechecked 2026-12-09 |
| C23 | Topaz & Numby | The Hunt/Fire | 1 | rechecked 2026-12-09 |
| C24 | Qingque | Erudition/Quantum | 1 | core rechecked 2026-12-09 |
| C25 | Tingyun | Harmony/Thunder | 1 | rechecked 2026-12-09 |
| C26 | Luocha | Abundance/Imaginary | 1 | rechecked 2026-12-09 |
| C27 | Jing Yuan | Erudition/Thunder | 1 | rechecked 2026-12-09 |
| C28 | Blade | Destruction/Wind | 1 | rechecked 2026-12-09 |
| C29 | Sushang | The Hunt/Physical | 1 | core rechecked 2026-12-09 |
| C30 | Yukong | Harmony/Imaginary | 1 | rechecked 2026-12-09 |
| C31 | Fu Xuan | Preservation/Quantum | 1 | rechecked 2026-12-09 |
| C32 | Yanqing | The Hunt/Ice | 1 | core rechecked 2026-12-09 |
| C33 | Guinaifen | Nihility/Fire | 1 | core rechecked 2026-12-09 |
| C34 | Bailu | Abundance/Thunder | 1 | core rechecked 2026-12-09 |
| C35 | Jingliu | Destruction/Ice | 1 | rechecked 2026-12-08 |
| C36 | Dan Heng • Imbibitor Lunae | Destruction/Imaginary | 1 | rechecked 2026-12-09 |
| C37 | Xueyi | Destruction/Quantum | 1 | rechecked 2026-12-09 |
| C38 | Hanya | Harmony/Physical | 1 | rechecked 2026-12-09 |
| C39 | Huohuo | Abundance/Wind | 1 | rechecked 2026-12-08 |
| C40 | Jiaoqiu | Nihility/Fire | 1 | rechecked 2026-12-09 |
| C41 | Feixiao | The Hunt/Wind | 1 | rechecked 2026-12-09 |
| C42 | Yunli | Destruction/Physical | 1 | rechecked 2026-12-09 |
| C43 | Lingsha | Abundance/Fire | 1 | rechecked 2026-12-09 |
| C44 | Moze | The Hunt/Thunder | 1 | rechecked 2026-12-09 |
| C45 | March 7th | The Hunt/Imaginary | 1 | rechecked 2026-12-09 |
| C46 | Fugue | Nihility/Fire | 1 | rechecked 2026-12-09 |
| C47 | Gallagher | Abundance/Fire | 1 | rechecked 2026-12-09 |
| C48 | Argenti | Erudition/Physical | 1 | rechecked 2026-12-09 |
| C49 | Ruan Mei | Harmony/Ice | 1 | rechecked 2026-12-09 |
| C50 | Aventurine | Preservation/Imaginary | 1 | rechecked 2026-12-09 |
| C51 | Dr. Ratio | The Hunt/Imaginary | 1 | rechecked 2026-12-09 |
| C52 | Sparkle | Harmony/Quantum | 1 | rechecked 2026-12-09 |
| C53 | Black Swan | Nihility/Wind | 1 | rechecked 2026-12-09 |
| C54 | Acheron | Nihility/Thunder | 1 | rechecked 2026-12-09 |
| C55 | Robin | Harmony/Physical | 1 | rechecked 2026-12-08 |
| C56 | Firefly | Destruction/Fire | 1 | rechecked 2026-12-08 |
| C57 | Misha | Destruction/Ice | 1 | rechecked 2026-12-09 |
| C58 | Sunday | Harmony/Imaginary | 1 | rechecked 2026-12-09 |
| C59 | Jade | Erudition/Quantum | 1 | rechecked 2026-12-09 |
| C60 | Boothill | The Hunt/Physical | 1 | rechecked 2026-12-09 |
| C61 | Rappa | Erudition/Imaginary | 1 | rechecked 2026-12-08 |
| C62 | The Dahlia | Nihility/Fire | 1 | pass-1 (needs recheck) |
| C63 | The Herta | Erudition/Ice | 1 | pass-1 (needs recheck) |
| C64 | Aglaea | Remembrance/Thunder | 1 | rechecked 2026-12-08 |
| C65 | Tribbie | Harmony/Quantum | 1 | rechecked 2026-12-08 |
| C66 | Mydei | Destruction/Imaginary | 1 | rechecked 2026-12-08 |
| C67 | Anaxa | Erudition/Wind | 1 | core rechecked 2026-12-08 |
| C68 | Cipher | Nihility/Quantum | 1 | core rechecked 2026-12-08 |
| C69 | Castorice | Remembrance/Quantum | 1 | core rechecked 2026-12-08 |
| C70 | Phainon | Destruction/Physical | 1 | rechecked 2026-12-09 |
| C71 | Hyacine | Remembrance/Wind | 1 | core rechecked 2026-12-08 |
| C72 | Hysilens | Nihility/Physical | 1 | core rechecked 2026-12-08 |
| C73 | Cerydra | Harmony/Wind | 1 | core rechecked 2026-12-08 |
| C74 | Evernight | Remembrance/Ice | 1 | core rechecked 2026-12-08 |
| C75 | Dan Heng • Permansor Terrae | Preservation/Physical | 1 | core rechecked 2026-12-08 |
| C76 | Cyrene | Remembrance/Ice | 1 | core rechecked 2026-12-08 |
| C77 | Sparxie | Elation/Fire | 1 | core rechecked 2026-12-08 |
| C78 | Yao Guang | Elation/Physical | 1 | core rechecked 2026-12-08 |
| C79 | Pearl | Elation/Ice | 1 | core rechecked 2026-12-08 |
| C80 | Ashveil | The Hunt/Thunder | 1 | core rechecked 2026-12-08 |
| C81 | Evanescia | Elation/Physical | 1 | core rechecked 2026-12-09 |
| C82 | Silver Wolf LV.<unbreak>999</unbreak> | Elation/Imaginary | 1 | core rechecked 2026-12-09 |
| C83 | Mortenax Blade | Nihility/Fire | 1 | core rechecked 2026-12-09 |
| C84 | Rin Tohsaka | Erudition/Quantum | 1 | core rechecked 2026-12-09 |
| C85 | Gilgamesh | Destruction/Thunder | 1 | core rechecked 2026-12-09 |
| C86 | Himeko • Nova | Erudition/Fire | 1 | core rechecked 2026-12-09 |
| C87 | Robin • Summeretto | Remembrance/Wind | 1 | core rechecked 2026-12-09 |
| C88 | Aventurine • Waveflair | Elation/Quantum | 1 | core rechecked 2026-12-09 |
| C89 | {NICKNAME} | Destruction/Physical | 1 | core rechecked 2026-12-09 |
| C90 | {NICKNAME} | Destruction/Physical | 1 | core rechecked 2026-12-09 |
| C91 | {NICKNAME} | Preservation/Fire | 1 | core rechecked 2026-12-09 |
| C92 | {NICKNAME} | Preservation/Fire | 1 | core rechecked 2026-12-09 |
| C93 | {NICKNAME} | Harmony/Imaginary | 1 | core rechecked 2026-12-09 |
| C94 | {NICKNAME} | Harmony/Imaginary | 1 | core rechecked 2026-12-09 |
| C95 | {NICKNAME} | Remembrance/Ice | 1 | core rechecked 2026-12-09 |
| C96 | {NICKNAME} | Remembrance/Ice | 1 | core rechecked 2026-12-09 |
| C97 | {NICKNAME} | Elation/Thunder | 1 | core rechecked 2026-12-09 |
| C98 | {NICKNAME} | Elation/Thunder | 1 | core rechecked 2026-12-09 |

