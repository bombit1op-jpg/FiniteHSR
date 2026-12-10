# Raw Audit Findings
> Gap closure pass 2026-12-03: per-character `Remaining gap` lines below are historical.
> See `### Gap closure pass` near the end for current status.

## 2026-12-10 — Elation / Remembrance deep recheck (C64, C69, C71, C74, C76-C79, C81, C82, C87, C88, C95-C98)

Scope: every Elation and Remembrance kit plus the Remembrance Trailblazer variants, re-read
against `hsr-data/characters.json` skills, ranks and bonus abilities.

### Engine bugs fixed

- **Elation Skill used the wrong ability level.** `greatEncore` (Sparxie),
  `yaoElationSkill`, the TB Elation `elationSkill`, and Pearl's `onAhaInstant`
  read `skill`/`talent` instead of `lv.el_skill`. Raw E3/E5 bump only the Elation
  Skill, so every damage number after E3 was low (and Pearl's E3 number was high).
  All four now use `lv.el_skill ?? lv.skill`.
- **Cyrene's same-turn follow-up was unbounded.** `allowSecondUlt` stayed true while
  Ripples had 12+ Recollection, so the turn-start and action Ultimates could both
  fire every turn. It is now armed only by the Verse ◦ Vow ∞ cast and cleared by the
  Reunion at First Sight cast; the regression asserts exactly one extra Ult.
- **Pearl Talent mitigation was hard-coded `30%`.** It now reads
  `talent_a4` (`30%` at L10, `37.5%` at L15). A2's per-ally-turn CB gain now stops
  at the raw 50-point budget and resets on Pearl's turn. A3 Aesthetic Firewall
  re-arms on Pearl's next Ultimate.
- **Aventurine • Waveflair A2 did not stack.** "Can trigger up to 6 times" now uses
  `maxStacks: 6` on the team CRIT DMG buff instead of refreshing one +48% copy.
- **Trailblazer (Remembrance) Enhanced Basic charge** used level 1 instead of the
  current Basic ATK level.

### Evidence

- `tests/regression/pearl.ts` 11/11 adds the A2 50-CB cap and A3 re-arm.
- `tests/regression/ally-mechanics-reaudit.ts` adds the Waveflair A2 stacking case.
- `tests/regression/cyrene.ts` 5/5 asserts the immediate Reunion and the single
  same-turn follow-up.
- `npm run verify -- <kit>` passes for sparxie, yao_guang, pearl, evanescia,
  silver_wolf_lv999, aventurine_waveflair, trailblazer_elation, aglaea, castorice,
  hyacine, evernight, cyrene, robin_summeretto, trailblazer_remembrance.
  Goldens were re-recorded for the kits whose Elation Skill level changed and for
  Cyrene's Reunion; the affected requirement numbers were updated to the raw-correct
  values.

### Checked in the follow-up pass (2026-12-10)

- **Yao Guang SP-spent Great Boon**: `ResourceSystem.spend` / `spendEquivalentSp`
  now stamp the current `combatActionId`; `sim.spentSpThisAction()` drives the second
  Great Boon proc. A real SP-spending attack procs twice, a free Skill once, a Basic
  once. `yao_guang.ts` 14/14.
- **Yao Guang E1 Elation-only DEF ignore**: new `defIgnoreElation` stat, applied only
  by `dealElationDamage`. E1 no longer boosts Basic/Skill physical damage; the
  requirement asserts the Elation-only stat.
- **Yao Guang Basic ATK had no SP gain**: the Basic branch only granted Energy, so the
  card's `ОД` never moved. It now regenerates 1 SP like every Basic ATK. `yao_guang.ts`
  15/15; yao_guang goldens re-recorded.
- **Support damage is not a joint attack**: Sparxie's card showed `Sparxie + Pearl`
  because Pearl's Deep Learning hits appear inside the action. The combat-log header
  now always names the turn owner; the damage split still shows `(Pearl)` separately.
  No core change: the extra damage is legitimate, only the title was wrong.
- **Crowd-Control immunity**: `DotSystem.apply` now rejects Freeze/Imprisonment/
  Entanglement for any unit at `controlRes >= 1`, whichever path applies the CC.
  `phainon.ts` asserts Khaslana blocks a directly applied Freeze while a normal ally
  still receives it.
- **Silver Wolf LV.999 Enhanced Basic**: the 336% ATK total is now 100 real bounces
  (34 + 34 + 32, each on its own random enemy) and the Final Hit is split evenly
  across all enemies. `silverwolf_lv999.ts` 5/5 asserts 100 bounce hits and one
  final hit per enemy.

### Remaining gaps

- Sparxie's livestream exit / per-Engagement-Farming SP policy is unchanged.
- Silver Wolf LV.999 does not yet re-implant Absolute Weakness for enemies that enter
  after a wave start.

## 2026-12-10 — Khaslana extra-turn countdown (Phainon 140803/140805)

Raw 140803: "Khaslana does not enter his own turn, but has 8 Khaslana's extra turns,
with a SPD set at 60% of Khaslana's base SPD. When the last of Khaslana's extra turns
starts, immediately launches a final hit..." E1 raises the inheritance ratio to 66%
plus 1.5% per kill; E2's Verdict adds one more extra turn.

### Engine fix

- Extra-turn SPD reads Phainon's **base** SPD × the E1 ratio, not the live in-combat
  SPD. At the reported signature build (base 106, E0) that is 63.6 SPD, so the whole
  stance window is `10000 / 63.6 = 157.23 AV`.
- The 8 extra turns are distributed **inside that one window**, not one per window:
  the first action is immediate at the Ultimate's AV, later actions land
  `157.23 / 8 = 19.654 AV` apart. The kit sets `avDivisor = 8` and `endTick`
  re-schedules the transformed unit at `baseAv / 8`.
- Each action is logged as an extra turn (`EXTRA_TURN`, `ACTION_START.extra = true`),
  so Khaslana never takes a normal `[Атака]` turn.
- The 8th extra turn starts with the final hit (960% ATK at L10, evenly split), then
  `clearTerritory` ends the stance.
- E1 raises the ratio (66% + 1.5% per kill → shorter window and shorter per-action
  AV); E2's Verdict extra turn adds one more action at the same interval.
- Soulscorch resolves every enemy's turn synchronously when the Edict is cast.
  Khaslana is targetable while transformed (the old resolver excluded
  `kind:'transformed'`, so enemies had zero targets and their turns were skipped).
  The Counter waits until every advanced enemy has acted; an enemy that dies counts
  as finished. A summon/countdown owned by a departed character (DHPT's Souldragon)
  is off the order and cannot act before Khaslana.
- The lethal final-hit reduction keeps working.

### Evidence

- `tests/regression/phainon.ts` 26/26 adds: SPD = 60% of base, exactly 8
  `EXTRA_TURN` events, zero non-extra `ACTION_START` turns, one final hit on the 8th.
- Probe at base 106: 63.6 SPD, 157.23 AV window, actions at 19.65/39.31/.../157.23,
  final hit on 157.23.
- `npm run verify -- phainon` 41/41; phainon goldens re-recorded for the new
  fractional SPD and 8-in-window spacing. `khaslana.ts` 4/4.

### Remaining gaps

- The multi-wave Khaslana matrix (wave clears mid-window, re-transform while the
  window is live) is still broader than the regression.

## 2026-12-10 — Phainon Coreflame sources + Cyrene Ode to Worldbearing

### Coreflame

- Pyric Corpus now counts only **single-target** ally abilities (`markAlliedTarget`
  carries a `single` flag; `team` buffs no longer feed Coreflame).
- DHPT's Bondmate designation (`designateBondmate`) now calls the ally-target hook,
  so both its Skill and Technique grant +1 Coreflame when Phainon is chosen.
- Cerydra's Technique now has a caster during pre-combat (`techniqueCaster`) without
  changing `currentActor`, so `applyMerit` reaches Phainon's hook while technique
  event attribution stays identical.
- `gainEnergyFlat` now fires `onEnergyRegenReceived` for Energy-less kits, so trace
  / light-cone / technique Energy Regeneration from a teammate grants +1 Coreflame.
- `gainCoreflame` never clamps down; the Ode can push the pool to 18 (6 excess).

### Ode to Worldbearing (Cyrene)

- Demiurge now prioritises applying "This Ode" to every living ally before starting
  Minuet/Ode to Ego damage. Phainon is scored first (the Ode is Phainon-specific);
  the buff/log names the concrete Ode (`Ode to Worldbearing (Support)`), and long
  Odes are permanent (`Infinity`) per "effective for the entire battle".
- Entering Ripples now fills every living teammate's Energy bar to its maximum before
  activating their Ultimates (a 0-Energy teammate still casts).
- The combat log separates the verse Ultimate, the Ripples state entry and the Ode
  buff application into three action cards (`This Ode: <name>` is its own card).
- Applying Ode to Worldbearing to Phainon gives +6 Coreflame and sets
  `eternalIgnition`.
- On transform: excess Coreflame above 12 gives Khaslana +12% CRIT DMG per point
  (cap +72%); Eternal Ignition gives +16% CRIT Rate for the battle.
- With Eternal Ignition, depleted extra turns refresh to 8 and grant +4 Scourge
  instead of ending the stance. Every extra turn starts with 15% current-HP cost,
  and every Khaslana attack adds 5×10%-ATK Fire Additional DMG to random enemies.

### Evidence

- `tests/regression/coreflame.ts` 7/7: Cerydra/DHPT Skill+Technique, team-buff
  exclusion, teammate/own flat Energy Regeneration.
- `tests/regression/ode.ts` 12/12: Ode priority/name, +6 Coreflame, Eternal
  Ignition, +72% CRIT DMG, +16% CRIT Rate, 15% HP cost, 5 Fire AD, refresh/+4
  Scourge.
- Full suite 4279 cases, 2 unexpected (missing `reference/total_guide.txt`), 115 known.

### Buff inheritance into Khaslana

- On transformation Khaslana now inherits every non-debuff buff Phainon had. Stat
  mods already baked into the mirrored base/crit (`atkPct/flat`, `defPct/flat`,
  `hpPct/flat`, `spdPct/flat`, `critRate`, `critDmg`) are stripped, so ATK/CRIT are
  not double-counted; the rest (DMG%, RES PEN, Elation, shields, …) carries over.
- Inherited buffs get `turns: Infinity`, so Khaslana's turns never tick them down.
- `phainon.ts` 29/29 asserts the inherited buff keeps its dmgAll mod, stays after
  three end-ticks, and that an ATK% buff is not copied.

### Military Merit display / icons

- Added a visible `cerydra_merit` buff on the carrier named "Military Merit",
  `turns: Infinity`, with `stacks` equal to Cerydra's Charge (refresh on every
  Charge change / Peerage revert). It now renders as a stacked buff chip and uses
  the committed `/icons/buffs/Military Merit.png`.
- Buff/effect icons now always resolve to an image: the generic Buff/Shield/DoT PNG
  is the fallback, and small (<=32px) effect icons load eagerly instead of lazy so
  scroll cards cannot leave them blank. `cerydra.ts` 32/32 asserts the buff + stacks.

### Transformation Ultimate

- Phainon's Ultimate `perform` fell through into the Basic branch after transforming,
  so the ult card also contained Stride to Deliverance. Added the missing `return`;
  the TurnManager also aborts the rest of a normal turn when an Ultimate departs the
  caster. `phainon.ts` 30/30 asserts zero Stride hits in the transformation turn.

### Enemy field cap

- Aurumaton Gatekeeper's Sanction summon used `livingEnemiesOf(self)`, which flips to
  the opposite side for an enemy, so the 5-unit cap never applied. Because the newly
  spawned Dragonfish can die inside the same multi-hit action, a living-count check
  still respawned them and the action card listed 6+. The Talent now spawns its two
  Dragonfish exactly once per battle (`sanctionSummoned`), keeps the 5-unit field cap
  and uses a unique `#seq` name. `field-cap.ts` 4/4.

### Coup de Main integration

- Added a regression that goes through `sim.performAbility` (not only a direct
  `onBeforeAction` call): the copy resolves and the original is re-issued as an
  Extra Turn. `cerydra.ts` 30/30.
- Cerydra now resolves the Peerage carrier through the transformed owner id, and
  Khaslana's extra-turn skills route through `sim.tryBeforeAction`, so Coup de Main
  also duplicates Khaslana's Soulscorch/Verdict skills while the stance is active.
- The Coup card now uses the **copied ability name** and its own `coupDeMain`
  category/tag (`Coup de Main`), not `followUpAttack`/bonus-attack. The original is
  still re-issued as an Extra Turn. `cerydra.ts` 33/33.
- E2's Verdict 4+ Scourge extra turn now advances the next Khaslana turn to the same
  AV (`pendingAdvancePct = 1`), i.e. an immediate extra action, instead of merely
  adding a future turn to the countdown.
- Cerydra's Peerage follow-up card is now category `extraTurn` (Доп.Ход), not
  bonus-attack.
- Khaslana's extra-turn cards get their concrete ability name before the action
  starts (`summonActionName`): Creation: Bloodthorn Ferry, Calamity: Soulscorch
  Edict, Foundation: Stardeath Verdict, Final: Let There Be Light. Buff-only Edict
  no longer shows a generic "ability" title.
- Coup de Main order is now **original first, then the paid copy** (user-specified,
  and both cards are visible): the carrier's own skill card resolves with no
  SP/resource spend, then the copy resolves on its own `coupDeMain` card with
  Cerydra's bonuses and pays the cost. The earlier "copy first, original as a
  re-issued Extra Turn" model produced an empty carrier card and is removed.
- A Coup-de-Main free original does not spend resources: Verdict reads the Scourge
  pool without zeroing it (and does not grant E2's extra turn) while `coupOriginal`
  is set; Bloodthorn does not bank its +2. The copy zeroes the pool and grants the
  E2 extra turn. `phainon.ts` 38/38 asserts two separate Verdict cards.
- `action-deferral.ts` 9/9 covers the order, single SP payment and flag cleanup.

### Cyrene Odes beyond Worldbearing, Anaxa Talent naming (2026-12-10)

- `This Ode, to All Lives` used to hand out a bare `dmgAll` buff for every ally;
  only Ode to Worldbearing had a real effect. Added:
  - **Ode to Reason (Anaxa)**: +1 SP for the team, Anaxa acts immediately
    (`immediateAction`), Skill gets +3 DMG instances for 1 turn, and the next
    Basic/Skill grants **True Knowledge** (Erudition ATK% + Skill DMG% for 1 turn).
  - **Ode to Earth (DHPT)**: Bondmate +X% DMG while the Ode is held, Souldragon
    advances 100%, its next 3 attacks add Bondmate-type Additional DMG
    (`#4% × Bondmate's Shield Effect`), and the next Souldragon action is
    Ultimate-enhanced (150% shield) **without** consuming `dhEnh`.
  - **Ode to Law (Cerydra)**: Military Merit holder +X% CRIT DMG; after Coup de
    Main ends Cerydra gains +1 Charge.
  `ode.ts` 23/23.
- Ode to Ego: the Story-fueled Demiurge extra turn now **auto-casts Minuet**; it
  no longer spends the turn on another `This Ode` (`cyDemiMinuet`).
- Anaxa Talent additional Skill: the extra-turn card now carries the Skill name
  (`Fractal, Exiles Fallacy`) instead of the Basic the SP check would pick, and a
  Cerydra Coup copy no longer chains the Talent (raw: the additional Skill cannot
  trigger the effect again). `anaxa.ts` 3/3.
- Still unimplemented Odes: Genesis, Romance, Passage, Strife, Life and Death,
  Sky, Trickery, Ocean, Time — they apply only the shared `dmgAll` buff.

### Remaining gaps

- Cyrene's auto Ode target is still a heuristic (Phainon first, then long Ode/ATK);
  a full per-team carrier policy is not modelled.
- Ode effects exist for Worldbearing, Reason, Earth, Law; the other Chrysos Odes
  still need their raw mechanics.

## C01 — March 7th (Preservation/Ice) — verified 2026-12-02

Raw sections: `hsr-data/characters.json` skills `100101`, `100102`, `100103`, `100104`,
`100106`, `100107`; `eidolons` E1–E6; `bonus_abilities` Purify/Reinforce/Ice Spell.
Raw `id`/`names` are null, so the kit was matched by `name` + `base_type` + `damage_type`.

Engine: `src/core/kits/preservation.ts` (`march7thKit`).
Fixtures: `verification/characters/march7th/{skill,eidolons,technique}.json`.
Regression: `tests/regression/march7th.ts` (12 cases) + `march7th-technique.ts` (6 cases).

### Raw → engine

- Basic `100101` Frigid Cold Arrow: L6 `1.0`, L10 `1.4` ATK. Engine uses
  `mult('march7th', 'basic', lv.basic)`; E3 raises the level by 1.
- Skill `100102` The Power of Cuteness: L10 shield = `57% DEF + 760`, 3 turns; A4
  Reinforce extends it to 4 turns. Purify (A2) dispels 1 debuff from the shielded ally.
- Ultimate `100103` Glacial Cascade: L10 `150% ATK`; Freeze base chance `50%`, 1 turn,
  Frozen additional DMG `60% ATK`. A6 Ice Spell raises the Freeze chance to `65%`.
- Talent `100104` Girl Power: L10 counter = `100% ATK`, 2 per turn; E5 raises the
  multiplier to `110%`; E4 raises the cap to 3 and adds `30% DEF` flat damage.
- Technique `100107` Freezing Beauty: 100% base chance to Freeze one random enemy for
  1 turn; Frozen DoT = `50% ATK`.
- E1 +6 Energy per Freeze; E2 battle-start shield = `24% DEF + 320`, 3 turns;
  E6 heal = `4% Max HP + 106` at the shielded unit's turn start.

### Engine bug fixed

E6 self-heal was absent. `onAllyTurnStart` intentionally excludes the acting unit, and
March's own `onTurnStart` only reset counters, so March never healed herself. Added
`marchE6Heal` and call it from both `onTurnStart` and `onAllyTurnStart`; it requires
`eidolon >= 6` and an active `march_shield`. Verified by the raw `e6` fixture previously
showing 0 `HEAL_APPLIED` events.

### Evidence

- `tests/regression/march7th.ts` uses `sim.logger.events` (`BattleLogger`) to assert
  `HEAL_APPLIED.amount` (E6 self/ally), `DAMAGE_DEALT` label `Girl Power (Counter)`
  (E4 cap/flat), shield amount/duration (E2), Purify dispel (A2), and the low-HP
  aggro gate.
- Existing `e4` fixture never exercised the +1 counter cap (5 counters in both `e3`
  and `e4`), so the cap is covered by the direct `onAllyHit` regression case.
- `npm test`: 4470 cases, 0 failed (heap 7168 MB). `npm run verify`: all specs,
  roster 93/93, gear 169/169 · 32/32 · 28/28. `tsc --noEmit` clean.

## C02–C30 — verified 2026-12-03

These sections were checked off in the old master checklist (deleted 2026-12-05).
Engine/spec mismatches found so far are fixed; later re-checks follow
`.opencode/plans/self-verification-protocol.md`. Remaining core gaps stay listed per
character below.

### C02 — Dan Heng (The Hunt/Wind) — verified 2026-12-03

- Raw `sp_need` is `100`; spec had `130`. Fixed
  `verification/characters/danheng/skill.json` and confirmed engine `energyMax: 100`.
- Talent `100204` now uses true ally-ability targeting: `markAlliedTarget` fires a
  new `onAllyTargeted` kit hook, so Dan Heng arms Wind RES PEN only when an ally
  ability actually selects him. Removed the old `onAllyTurnStart` / `onAllyUlt`
  approximation.
- Talent retrigger is gated by a 2-turn cooldown that ticks at each Dan Heng turn
  end; E2 cuts it to 1 turn. `debug-kits` no longer treats the Talent as always-on.
- Deviation: raw notes also exclude “the turn it is started by his Basic ATK or
  Skill” from cooldown ticks; the engine currently ticks on every Dan Heng turn end.
- `tests/regression/danheng.ts` now covers ally-target arming, retrigger block during
  cooldown, rearms after two turn ends, and E2’s 1-turn cooldown.

### C03 — Himeko (Erudition/Fire) — verified 2026-12-03

- Raw Ultimate cost is `120`; spec had `130`. Fixed
  `verification/characters/himeko/skill.json`.
- E6 extra Ultimate instances now go through `uiWrap`, so E2's `+15% DMG` applies.
- A4 Magma is multiplicative (`×1.2`), not additive `+20%`. Updated spec expectations:
  primary last hit `0.96`, adjacent last hit `0.576`.
- Starfire now applies Burn to every enemy hit by the Skill. Updated Burn/dot
  structure counts in the fixture.
- A6 Benchmark now syncs on any HP loss (`onAllyHpLoss`) and on heal, so DoT ticks
  below 80% remove the CRIT buff and healing back restores it.
- E4 now grants +1 extra Charge for each enemy the Skill Weakness Breaks, not +1 per
  Skill cast. Covered by the multi-enemy regression case.

### C04 — Welt (Nihility/Imaginary)

- Spec Ultimate/Talent reference IDs corrected (`1100403` Ultimate, `1100404` Talent).
- E1 is `40%` of Ultimate multiplier, not `60%`.
- Talent fires per damage instance. The once-per-target gate was removed; Welt
  regression expects `5` `Time Distortion` `HIT_START` events for one pre-slowed enemy.
- E2 energy count `17` restored in `verification/characters/welt/eidolons.json`.
- Ultimate Imprison now rolls through `applyDebuff` (Effect RES honored); a
  target with 100% Effect RES keeps Weightless but avoids Imprison.
- Remaining core gap: Weightless is a generic `Buff`, not a first-class
  status/zone object; its attacked-delay cap uses `ctx.wtHits` reset on Welt's
  turn, while raw says per target per turn.

### C05 — Kafka (Nihility/Lightning)

- Talent FUA is gated once per ally attack via activation identity.
- `ctx.fuUses` now counts consumed triggers; Kafka's turn end restores `talent_a4`
  (`1`) up to the cap, and A6 restores `1` after Ultimate.
- E1 Da Capo now uses `sim.applyDebuff` and is marked `debuff: true`.
- Fixed `newAttack()` to start a fresh activation identity even at equal AV
  (`BattleState.actSeq`), so once-per-activation gates survive manual/engine
  re-activation boundaries.
- Updated Kafka spec: 6 Follow-Ups × 6 hits = `36` `HIT_START`; `2` Ultimate
  detonations; `185` Energy in the duo fixture.
- A4 Plunder now grants `+5` Energy for a kill while the target has Shock from
  any source; `onKill` and `onAllyKill` are mutually exclusive, so no double-fire.
- Remaining core gap: `DamagePipeline.hitBlast` hits every living enemy, not
  primary + adjacent; Kafka Skill detonation also loops every living enemy.
  Positional blast targeting is not modeled in the core.
- Known gap: Kafka Talent FUA does not trigger after a Summon attack
  (`Souldragon`/Bondmate). Current `onAfterAttack` filters `attacker.kind !== 'char'`;
  raw `1100504` says "teammate", so decide whether Bondmate/memosprite actions count
  as a teammate attack.

### C06 — Silver Wolf (Nihility/Quantum) — verified 2026-12-03

- Raw Basic `1100601` is 3 hits `25% + 25% + 50%`; L10 total `1.4` ATK. Engine
  `split: [0.25, 0.25, 0.5]` matches.
- Raw Skill `1100602`: L15 `140%` base chance; implant RES `−20%` for 3 turns
  only when that Type is not already present; All-Type RES `−14.25%` for 2 turns
  at `100%` base chance; damage `245%` ATK.
- Raw Ultimate `1100603`: L15 `140%` base chance, DEF `−49.5%` for 3 turns,
  `456%` ATK to all enemies.
- Raw Talent `1100604`: Bugs reduce ATK `12.5%`, DEF `15%`, SPD `7.5%`; L15
  `120%` base chance, 3 turns, `+1` from Generate = 4 turns.
- Traces: Generate extends Bug duration and rolls a Bug on Weakness Break; Inject
  gives `+20` Energy at battle start and `+5` at Silver Wolf turn start; Side Note
  gives `+10%` ATK per 10% EHR, cap `50%`.
- E1 `+7` Energy per debuff, max 5; E2 `+20%` DMG taken on combat entry and a Bug
  on ally attacks; E4 `20%` ATK Additional DMG per debuff, max 5 per target; E6
  `+20%` DMG per debuff, cap `100%`.

### Engine bugs fixed

- Bug application was rolled after every hit, so a multi-hit ally attack could
  implant several Bugs. Added `ctx.swBugAct` / `ctx.swBugTargets` gate: one roll
  per attacked enemy per attack (`src/core/kits/nihility.ts:764`).
- Bugs were emitted as `BUFF_APPLIED` and the ATK Bug used positive `atkPct`,
  so E1/E4/E6 undercounted Bugs and the ATK reduction was inverted. All Bugs are
  now `debuff: true`; ATK uses negative `atkPct`.
- Weakness transfer filtered only by the transferred Type. It now also rejects
  any target already tracked in `swWeak`, matching “hasn't been implanted with
  Weakness by Silver Wolf” (`src/core/kits/nihility.ts:694`).
- A stale `swWeak` entry could transfer a Weakness the victim no longer had.
  Transfer now checks the victim's actual Weakness list before moving.
- Regression additions: E2 one Bug per attacked enemy per attack; implanted
  Weakness transfers on defeat; stale implant does not transfer. Silver Wolf
  goldens refreshed for `BUFF_APPLIED` → `DEBUFF_APPLIED`.

### Remaining core gaps

- Re-implant/replacement is not modeled. `already` blocks a second implant
  (`src/core/kits/nihility.ts:841`); raw allows repeated same-Type implants and
  says only the most recent implant is retained. Need native-vs-implanted
  Weakness provenance plus removal/timer cleanup.
- Raw conflict: Skill text says “prioritizing” the first lineup character, while
  notes say every valid Type has an equal chance. Engine keeps first-character
  priority; not changed without a decisive rule.
- `swWeak` is not cleared when a Weakness expires or is replaced
  (`src/core/kits/nihility.ts:849`); transfer now guards against a stale victim,
  but a stale map entry can still exclude a valid transfer target. Needs a
  Weakness-expiry hook.
- E2 “enemy enters combat” only runs for initial enemies (`onStart`,
  `src/core/kits/nihility.ts:747`); later-wave entry has no hook.
- Bugs share `sw_bug`; `BuffSystem` refreshes the same id
  (`src/core/effects/BuffSystem.ts:108`), so at most one Bug Type coexists. Raw
  names three Bug Types but does not state stacking; needs distinct IDs/stack
  model if confirmed.

### C07 — Arlan (Destruction/Lightning) — verified 2026-12-03

- Basic `100801` is 2 hits `30% + 70%`, L10 `140%` ATK; engine split matches.
- Skill `100802` costs `15%` Max HP, is SP-free, and deals `120%..300%` ATK.
  `hpChange(..., 'cost')` floors HP at 1, so an insufficient-HP cast still ends
  at 1 HP.
- Ultimate `100803` is Blast `192%..384%` primary / `96%..192%` adjacent, 3 hits
  split `30% + 10% + 60%`; engine `hitBlast` split and adjacency match.
- Talent `100804` scales `dmgAll` linearly with missing HP, capped at
  `36%..90%`. It now refreshes on any ally HP loss (`onAllyHpLoss`: attack, DoT,
  drain, self-cost) and on heal (`onAllyHeal`), not only enemy attacks.
- A2 Revival heals `20%` Max HP on a kill at `≤30%` HP with no once-per-battle
  gate. A4 Endurance adds `50%` DoT-debuff RES. A6 Repel arms at battle start
  when HP `≤50%`, nullifies non-DoT damage until the first attack, and does not
  consume on DoT ticks.
- E1 Skill `+10%` at `≤50%` HP; E2 dispels one debuff on Skill/Ultimate; E3/E5
  level boosts; E4 revives once to `25%` Max HP and expires after 2 turn ends;
  E6 gives Ultimate `+20%` and raises adjacent damage to the primary multiplier
  at `≤50%` HP.
- Engine fixes: E4 revive moved from `onAllyHit` to `onAllyHpLoss`, so fatal DoT
  or other HP loss can trigger it, not only an enemy attack. Removed duplicate
  Talent refreshes from the attack/self-cost/A2 paths; the shared HP-change and
  heal hooks now own them.
- `tests/regression/arlan.ts` 5/5 adds Talent refresh on HP loss/heal and E4
  revive on fatal HP loss. `npm run verify -- arlan`:
  `PASS 38 FAIL 0 DIVERGED 0 DEVIATIONS 0`.

### C08 — Asta (Harmony/Fire) — verified 2026-12-03

- Basic `100901` Spectrum Beam is `50%..140%` ATK, Fire. Skill `100902`
  Meteor Storm is `25%..62.5%` ATK, 1 designated + 4 random hits, +1 hit at E1.
- Ultimate `100903` Astral Blessing grants flat SPD for 2 turns. Talent `100904`
  Astrometry gains 1 Charging stack per distinct enemy hit, +1 if that enemy is
  Fire-weak, capped at 5, and grants all allies ATK. Technique `100907` Miracle
  Flash hits all enemies and grants Charging at battle start.
- E1 adds one Skill hit; E2 skips the next Charging reduction after the
  Ultimate; E6 reduces the per-turn loss from 3 to 2. E4 grants Energy
  Regeneration while Charging is at least 2.
- Engine fixes: Fire-weak extra now counts distinct Fire-weak enemies, not
  hits; Charging reduction moved from post-action gather to Asta's turn start,
  starting turn 2; Technique now seeds Charging from its hits; Ignite aura is
  removed when Asta dies.
- `tests/regression/asta.ts` 7/7 covers distinct Fire-weak counting, first-turn
  no-reduction, second-turn `-3`, and Technique seeding. `npm run verify -- asta`:
  `PASS 26 FAIL 0 DIVERGED 0 DEVIATIONS 0`.
- Spec `verification/characters/asta/skill.json` corrected Ultimate id from
  `100904` to `100903`.

### C09 — Herta (Erudition/Ice) — verified 2026-12-03

- Basic `101301` is `50%..140%` ATK, Ice; E1 adds `40%` ATK Ice Additional DMG
  when the Basic target is at `<=50%` HP after the hit.
- Skill `101302` is `50%..125%` ATK over 2 hits (`30% + 70%`); at target HP
  `>=50%` it gains `20%` DMG, and A2 Efficiency adds another `25%`.
- Ultimate `101303` is `120%..240%` ATK AoE. A6 Icing adds `20%` DMG against
  Frozen targets. Talent `101304` launches a `25%..47.5%` ATK AoE Follow-Up
  when an ally attack causes HP to fall to `<=50%`, and grants `+5` Energy.
- E2 grants `+3%` CRIT Rate per Talent trigger, cap 5; E4 grants `+10%` DMG on
  Talent trigger; E6 grants `+25%` ATK for 1 turn after Ultimate. Technique
  `101307` grants `+40%` ATK for 3 turns at battle start; A4 Puppet grants
  `35%` control RES.
- Engine fix: Talent previously re-fired on every ally attack while the target
  was already `<=50%` HP. It now fires only on the hit that crosses the
  threshold, using `appliedDmg` to reconstruct pre-hit HP.
- `tests/regression/herta.ts` 7/7 covers Icing, no re-fire below 50%, crossing
  trigger, E1 Additional DMG, E2 cap, and E4 DMG. `npm run verify -- herta`:
  `herta` 50/50, `the_herta` 51/51, `ALL SPECS PASSED`.
- Spec `verification/characters/herta/skill.json` corrected the low-HP fixture
  expectation from 3 Talent triggers to 1 crossing trigger.

### C10 — Saber (Destruction/Wind) — verified 2026-12-03

- Basic `101401` is `50%..140%` ATK. Skill `101402` is `75%..187.5%` ATK on the
  main target and `37.5%..93.75%` on adjacent targets, split `10/10/10/70` over
  4 hits. With Core Resonance she may consume all of it to refill Energy and
  add `7%..17.5%` ATK per point to that Skill's multiplier; otherwise she gains
  3 CR. E2 adds another `7%` per CR and 1% DEF-ignore per CR gained this battle.
- Ultimate `101403` is `140%..350%` AoE plus 10 random-target instances of
  `55%..137.5%`. After it the next Basic becomes Release, the Golden Scepter
  (`75%..210%` AoE, +2 CR, extra hit at 2/1 enemies).
- Talent `101404` starts combat with 1 CR; any ally Ultimate grants 3 CR,
  25 Energy, and a `30%..75%` DMG buff for 2 turns. Each CR consumed restores
  8 Energy. Technique grants `35%` ATK for 2 turns and 2 CR.
- E1 gives Ultimate `+60%` and 1 CR after Basic/Skill; E4 gives `+8%` Wind RES
  PEN plus `+4%` per Ultimate, cap 3; E6 gives Ultimate `+20%` Wind RES PEN,
  overflow cap 200 (max Energy 560), and `+300` Energy on Ultimate 1 and every
  3rd Ultimate.
- Engine fixes: E6 now raises `maxEnergy` to 560; Saber's own Ultimate triggers
  Dragon Reactor Core via the new `onSelfUlt` caster hook; A2 Mana Burst is
  armed on combat/Enhanced Basic and consumed by a qualifying Skill instead of
  firing immediately after Enhanced Basic; Core Resonance Skill multiplier is
  additive, not multiplicative.
- `tests/regression/saber.ts` 6/6 covers E0/E6 max Energy, self-Ult talent,
  additive Skill boost, and Mana Burst. `npm run verify -- saber`:
  60 rows passed, goldens refreshed. `tsc --noEmit` clean.
- Spec fixes: removed a non-existent 7.5% Skill heal; self-Ult energy total
  corrected from 265 to 290; Talent assertion now checks `saber_talent`.

### C11 — Archer (The Hunt/Quantum) — verified 2026-12-03

- Basic `101501` is `50%..140%` ATK over 3 hits (`30/35/35`). Skill `101502`
  is `180%..450%` ATK, costs 2 SP, and enters Circuit Connection: each use
  grants a `60%..120%` Skill DMG Boost stack (cap 2, E6 cap 3), the turn
  continues for up to 5 uses, and the state exits when the next 2-SP Skill
  cannot be paid or the wave ends. Basic ATK is forbidden in Circuit Connection.
- Ultimate `101503` is `600%..1200%` ATK over 15 hits (`4% × 14 + 44%`) and
  grants 2 Charge, cap 4. E2 applies `-20%` Quantum RES and Quantum Weakness
  for 2 turns; E4 adds a `+150%` Ultimate DMG Boost; E6 adds 1 SP at turn start,
  +1 Circuit stack, and 20% Skill DEF-ignore.
- Talent `101504` consumes 1 Charge after a teammate attack and launches a
  `100%..250%` ATK Follow-Up on the primary target, recovering 1 SP; if the
  target died, it redirects to a random living enemy. Technique deals `200%`
  AoE and gains 1 Charge. A0 raises max SP by 2; A2 starts with 1 Charge; A3
  grants `+120%` CRIT DMG for 1 turn when the team reaches 4 SP.
- Engine fixes: E2 now applies `resRed:Quantum` instead of Quantum vulnerability;
  Circuit Connection exits without falling back to a forbidden Basic when SP is
  below 2; the Skill stack is a `boost:skill` DMG Boost instead of a base
  multiplier; E4 is a `boost:ult` DMG Boost; Talent redirect no longer picks an
  empty target.
- `tests/regression/archer.ts` 7/7 covers E2 RES, CC exit/no Basic, additive
  Skill boost, and E4 boost. `npm run verify -- archer`: 51 rows passed, goldens
  refreshed. `tsc --noEmit` clean.
- Spec fixes: Energy cap corrected from 130 to 220; E2 stat corrected from
  vulnerability to RES reduction; E4/E5 payload expectations updated for the
  DMG Boost model; stale “chained re-casts are free” claim removed.
- Remaining gap: Skill End `101509` is not modeled as an action; auto AI never
  selects it. Circuit extra-turn Ultimate queueing remains immediate rather than
  being pushed behind the Ultimate/Extra Turn queue.

### C12 — Bronya (Harmony/Wind) — verified 2026-12-03

- Basic `110101` is `50%..140%` ATK, forced CRIT by A2 Command, then Bronya
  self-advances by the Talent `15%..37.5%`. Skill `110102` dispels one debuff,
  grants the target `33%..82.5%` DMG for 1 turn, and gives an immediate action;
  self-targeting does not act again. E6 extends the DMG buff to 2 turns.
- Ultimate `110103` grants all allies `33%..66%` ATK and CRIT DMG equal to
  `12%..18%` of Bronya's CRIT DMG plus `12%..24%` flat for 2 turns. E3/E5
  level bumps; E1 Skill has a 50% SP refund with a 1-turn cooldown; E2 grants
  the Skill target `+30%` SPD after their action.
- E4 Take by Surprise: another ally character's Basic on a Wind-weak enemy
  triggers an `80%`-Basic-DMG Follow-Up once per Bronya turn. A4 Battlefield
  gives all allies `+20%` DEF for 2 turns; A6 Military Might gives all allies
  `+10%` DMG while Bronya is on the field. Technique grants `+15%` ATK for 2
  turns to all allies.
- Engine fixes: E4 used the wrong runtime key (`ctx` cast to `Unit`), so its
  once-per-turn gate was shared; it now uses Bronya's runtime, only fires for
  ally characters, and no longer grants a non-canonical `+5` Energy. A6 is now
  removed from all allies when Bronya dies.
- `tests/regression/bronya.ts` 7/7 covers dispel/self-cast, E4 once-per-turn,
  E4 re-arm, no E4 Energy, and A6 death cleanup. `npm run verify -- bronya`:
  47 rows passed. `tsc --noEmit` clean.
- Spec fix: Ultimate id corrected from `110104` to `110103`.

### C13 — Seele (The Hunt/Quantum) — verified 2026-12-03

- Basic `1110201` is `50%..140%` ATK over 2 hits (`30/70`). Skill `1110202`
  is `180%..450%` ATK over 4 hits (`20/10/10/60`), grants `+25%` SPD for 3
  turns, and auto-casts for free once per turn after an ally attacks a target
  at `<=50%` HP. Auto-cast redirects to the lowest-HP% enemy if the original
  target died.
- Ultimate `1110203` is `360%..900%` ATK and enters Amplification. Talent
  `1110204` grants `+40%..100%` DMG and Quantum RES PEN 25% for 3 turns, plus
  an Extra Turn on a kill; kills during that Extra Turn do not chain another
  Resurgence. A2 Nightshade grants `+50%` DMG for 3 turns, stack 3; A3 Rippling
  Waves advances Seele `20%` after Basic.
- Technique `1110207` now enters Amplification and deals Skill-multiplier
  Quantum DMG to a random enemy with guaranteed CRIT. E1 applies `+15%` CRIT
  Rate and 20% DEF-ignore while the target is at `<=80%` HP; E2 stacks the Skill
  SPD buff twice; E4 restores 15 Energy on a kill.
- E6 Butterfly Flurry marks the Ultimate target for 3 turns: each incoming
  attack takes one True-DMG instance equal to 30% of the Ultimate damage. The
  mark is now cleared when Seele dies, and an ally killing the marked target
  triggers Resurgence.
- Engine fixes: Technique now enters Amplification; E1 is re-evaluated per hit
  instead of once before the Skill; E6 ally-kill triggers Resurgence and
  clears on Seele death. Spec fixes: Basic hit split corrected to `30/70`;
  bonus labels corrected to Nightshade / Lacerate / Rippling Waves.
- `tests/regression/seele.ts` 9/9 covers the passive, free auto Skill,
  Technique Amplification, per-hit E1, E6 ally-kill trigger, and E6 cleanup.
  `npm run verify -- seele`: 75 rows passed. `tsc --noEmit` clean.
- Remaining gap: E6 says “defeated by any unit”; only ally kills are hooked
  (`onAllyKill`). Enemy kills on a marked target are not observed. Resurgence
  Extra Turns are still immediate rather than queued behind the Ultimate/Extra
  Turn queue.

### C14 — Serval (Erudition/Lightning) — verified 2026-12-03

- Basic `110301` is `50%..140%` ATK. Skill `110302` is `70%..175%` main and
  `30%..75%` adjacent Lightning DMG, with `80%` base Shock chance (+20% from A2),
  2 turns, and a `40%..130%` ATK Shock DoT. Ultimate `110303` is `108%..216%`
  AoE and extends existing Shock by 2 turns; E4 applies Shock to un-Shocked
  targets at 100% base chance.
- Talent `110304` deals `36%..90%` ATK Additional Lightning DMG to all Shocked
  enemies once per attack. E1 adds a `60%` Basic-DMG hit to an adjacent enemy;
  E2 restores 4 Energy per Talent trigger; E6 adds `+30%` DMG against Shocked
  enemies. A4 gives +15 Energy at battle start; A6 grants +20% ATK for 2 turns
  on a kill.
- Technique `110307` deals `50%` ATK to a random enemy and applies a 3-turn
  Shock with its own `50%` ATK DoT.
- Engine fixes: Technique Shock now uses its own 50% ATK DoT instead of the
  Skill DoT ladder. E6 now wraps Basic, Skill, E1 and Technique hits, and a
  permanent `serval_e6_dot` buff applies the 30% boost to Shock DoT ticks.
- `tests/regression/serval.ts` 6/6 covers the Talent pop, Technique DoT,
  E6 on Basic/Skill/DoT, and E4 Ultimate Shock. `npm run verify -- serval`:
  52 rows passed. `tsc --noEmit` clean.
- Spec fixes: raw ids corrected to `110301..110307`; raw ability names and
  engine labels distinguished; E4 marked as regression-covered.

### C15 — Gepard (Preservation/Ice) — verified 2026-12-03

- Basic `110401` is `50%..140%` ATK over 2 hits (`50/50`). Skill `110402` is
  `100%..250%` ATK over 3 hits (`15/35/50`), with `65%` base Freeze chance
  (+35% at E1) for 1 turn; Frozen targets take `30%..75%` ATK Additional DMG at
  turn start. Ultimate `110403` shields all allies for `30%..52.5%` DEF +
  `150..768.75`, 3 turns, and deals no damage.
- Talent `110404` revives Gepard once per battle at `25%..62.5%` Max HP on a
  killing blow; Commander refills his Energy, E6 adds 50% Max HP and an
  immediate action. A1 Integrity raises aggro; A3 Grit refreshes `ATK +35%` of
  current DEF each turn; E4 grants all allies `+20%` Effect RES while Gepard is
  in battle; E2 applies `-20%` SPD for 1 turn when his Freeze ends.
- Engine fix: E4 now drops from all allies when Gepard dies, matching “while
  Gepard is in battle.”
- `tests/regression/gepard.ts` 3/3 covers the team Shield, E4 presence, and E4
  death cleanup. `npm run verify -- gepard`: 47 rows passed. `tsc --noEmit`
  clean.
- Spec fixes: bonus-ability names corrected to Integrity / Commander / Grit;
  Skill element corrected to Ice; Ultimate name corrected to Enduring Bulwark;
  Grit description corrected.
- Remaining gaps: Talent revive is hooked on enemy hit (`onAllyHit`); a fatal
  DoT/HP-loss path is not covered. E2 only observes Freeze ending at turn start,
  not early dispel/removal.

### C16 — Natasha (Abundance/Physical) — verified 2026-12-03

- Basic `110501` is `50%..140%` ATK. Skill `110502` heals the weakest ally for
  `7%..12.25%` Max HP + `70..358.75`, dispels one debuff (Soothe), and applies a
  `4.8%..8.4%` Max HP + `48..246` HoT for 2 turns; Recuperation extends it to 3.
- Ultimate `110503` heals all allies for `9.2%..16.1%` Max HP + `92..471.5`.
  E2 adds a 1-turn HoT (`6%` Max HP + 160) to allies at `<=30%` before the heal.
- Talent `110504` increases Natasha's Outgoing Healing by `25%..62.5%` when
  healing an ally at `<=30%` HP; this also applies to HoT ticks. Healer adds
  `+10%` Outgoing Healing. E1 self-heals `15%` Max HP + 400 once at `<=30%` after
  being attacked; E4 restores 5 Energy after being attacked; E6 adds `40%` Max
  HP Physical DMG to Basic.
- Technique `110507` deals `80%` ATK to a random enemy and applies 30% Weaken
  for 1 turn at 100% base chance.
- Engine fix: Innervation is now target-conditional per heal/HoT tick instead
  of a global buff that boosted heals on healthy allies whenever any ally was
  low. Spec fixes: flat-param indices corrected (#4/#5 for Skill, #2 for Ult);
  bonus names corrected to Soothe / Healer / Recuperation.
- `tests/regression/natasha.ts` 4/4 covers Soothe, Skill SP cost, Innervation on
  a low-HP target, and no Innervation on a healthy target. `npm run verify --
  natasha`: 39 rows passed. `tsc --noEmit` clean.
- Remaining gaps: E1/E4 are hooked on enemy hit (`onAllyHit`); fatal-DoT paths
  are not covered. E2 HoT is not separately asserted by the spec.

### C17 — Pela (Nihility/Ice) — verified 2026-12-03

- Basic `110601` is `50%..140%` ATK over 2 hits (`50/50`). Skill `110602` is
  `105%..262.5%` ATK and dispels 1 positive enemy buff. E2 gives `+10%` SPD for
  2 turns after a dispel; E4 applies `-12%` Ice RES for 2 turns.
- Ultimate `110603` is `60%..120%` AoE with 100% base chance Exposed
  (`DEF -30%..45%`, 2 turns). Technique deals `80%` ATK and applies `DEF -20%`
  for 2 turns. Talent `110604` restores `5..12.5` Energy once per attack when an
  attacked enemy is debuffed; E6 deals `40%` ATK Additional DMG once per attack
  against a debuffed enemy; E1 restores 5 Energy on a kill.
- Bash trace: `+20%` DMG against debuffed targets. Wipe Out trace: `+20%` DMG
  for the next attack after dispelling a buff.
- Engine fixes: Bash now also wraps Ultimate, Technique and E6 damage, and
  counts DoT-only targets as debuffed; E6 is gated once per attack instead of
  once per hit. Spec fixes: Bash/Wipe Out/Secret Strategy labels corrected;
  E4 canon corrected to `resRed:Ice`.
- `tests/regression/pela.ts` 5/5 covers E4, Data Collecting, Bash on Ultimate,
  and E6 once per attack. `npm run verify -- pela`: 64 rows passed.
  `tsc --noEmit` clean.
- Remaining gap: E6 evaluates before same-attack Exposed/E4 application, so an
  attack that first applies the debuff does not trigger E6 on itself.

### C18 — Clara (Destruction/Physical) — verified 2026-12-03

- Basic `110701` is `50%..140%` ATK. Skill `110702` is `60%..150%` AoE, plus
  `60%..150%` to marked enemies as 4 hits of 25% before the main hit with no
  Toughness DMG; marks are removed after the Skill unless E1.
- Ultimate `110703` deals no damage: extra `15%..30%` DMG reduction and high
  aggro for 2 turns, and enhances Svarog's Counter by `96%..192%` with 50%
  adjacent damage and 2 charges (E6: 3).
- Talent `110704` gives Clara 10% DMG reduction and a `80%..200%` ATK Counter
  that marks the attacker. Revenge trace raises Counter DMG by 30%; Kinship
  gives a 35% dispel chance when attacked; Under Protection gives 35% control
  RES. E2 gives ATK +30% for 2 turns after Ultimate; E4 gives 30% mitigation
  after being hit until Clara's next turn; E6 adds a 50% ally-hit Counter and
  one extra enhanced Counter charge.
- No engine change was needed. Spec fix: Revenge was mislabeled as “BA Revenge”
  and is now the Revenge trace.
- `npm run verify -- clara`: 40 rows passed. `tsc --noEmit` clean.
- Remaining nuances: counters are fired per enemy hit; raw wording is per enemy
  attack. Enhanced counters also apply the Mark through the shared
  `fireCounter` path, although the Ultimate text does not explicitly grant it.

### C19 — Sampo (Nihility/Wind) — verified 2026-12-03

- Basic `110801` is `50%..140%` ATK over 3 hits (`30/30/40`). Skill `110802`
  deals `28%..70%` ATK on the main target plus 4 random bounces (E1: +1); each
  hit rolls Wind Shear.
- Ultimate `110803` is `96%..192%` AoE over 4 hits (`25%` each), applies
  `DoT taken +20%..35%` for 2 turns at 100% base chance, and rolls Wind Shear
  4 times per enemy. A2 Defensive Position adds 10 Energy on cast.
- Talent `110804`: attacks have `65%` base chance to inflict Wind Shear,
  `20%..65%` ATK Wind DoT, 3 turns (Trap: 4), stack cap 5. E6 raises the DoT
  multiplier by 15%; E4 makes a Skill hit on a 5-stack target deal 8% of current
  Wind Shear DMG; E2 spreads 1 stack to all enemies when a Wind-Sheared enemy
  dies; A4 Spice Up gives Sampo 15% mitigation during a Wind-Sheared enemy's turn.
- Engine fix: A4 mitigation is now cleared at that enemy's turn end; previously
  it could persist into a non-Wind-Sheared enemy's turn.
- `tests/regression/sampo.ts` 3/3 covers A4 apply/clear/non-Sheared enemy.
  `npm run verify -- sampo`: 55 rows passed. `tsc --noEmit` clean.
- Remaining gaps: E2 kill-spread is not exercised by the spec fixture. Technique
  blind/delay conditional is applied as an unconditional 25% delay at battle
  start.

### C20 — Hook (Destruction/Fire) — verified 2026-12-03

- Basic `110901` is `50%..140%` ATK. Skill `110902` is `120%..300%` ATK,
  applies Burn at 100% base chance for 2 turns (E2: 3), and deals a
  `25%..81.25%` ATK Burn DoT. Enhanced Skill `110909` is `140%..350%` main +
  `40%..100%` adjacent and also applies Burn.
- Ultimate `110903` is `240%..480%` ATK split `30/70`; after it the next Skill
  is Enhanced. Playing With Fire trace advances Hook 20% and gives 5 Energy.
- Talent `110904`: attacking a Burned target deals `50%..125%` ATK Additional
  DMG, restores 5 Energy, and heals Hook 5% Max HP. E4 also applies Burn to
  adjacent enemies at 100% base chance; E6 gives `+20%` DMG to Burned enemies.
  Technique deals `50%` ATK and applies a 3-turn Burn with `50%` ATK DoT.
- Engine fixes: E6 now applies to Enhanced Skill adjacent hits and Burn DoT
  ticks, and to Technique hits on an already-Burned target. Spec fixes: raw ids
  corrected (`110903` Ultimate, `110904` Talent, `110909` Enhanced Skill),
  Energy corrected to 120, Playing With Fire labeled as a trace, E4 claim fixed.
- `tests/regression/hook.ts` 2/2 covers E6 on Enhanced adjacent and Burn DoT.
  `npm run verify -- hook`: 55 rows passed, goldens refreshed. `tsc --noEmit`
  clean.

### C21 — Lynx (Abundance/Quantum) — verified 2026-12-03

- Basic `111001` is `25%..70%` of Lynx's Max HP. Skill `111002` heals the
  lowest-HP-share ally for `8%..14%` Max HP + `80..410`, grants Survival
  Response (`+5%..8.75%` Max HP + `50..256`, 2 turns; aggro for
  Destruction/Preservation), and applies the Talent HoT.
- Ultimate `111003` dispels 1 debuff from all allies and heals the team for
  `9%..15.75%` Max HP + `90..461.25`. Talent `111004` applies a HoT of
  `2.4%..4.2%` Max HP + `24..123` for 2 turns (A6: 3), plus the Survival
  Response bonus `3%..5.25%` Max HP + `30..153.75`. Technique grants the HoT
  to all allies for 2 turns.
- E1 boosts healing by 20% at `<=50%` HP; E2 gives Survival Response one
  debuff resist; E4 grants the target `ATK +3%` of Lynx Max HP for 1 turn;
  E6 adds `+6%` Max HP to Survival Response and `+30%` Effect RES. A2 restores
  2 Energy when a Survival Response holder is hit.
- Engine fix: Skill now applies the Talent HoT after Survival Response, as the
  Talent requires for both Skill and Ultimate. Spec fixes: raw ids/names
  corrected (`111001..111007`), and fixture end HP corrected to 13631 after the
  added HoT.
- `tests/regression/lynx.ts` 6/6 covers SR, heal, Max HP buff, Skill HoT, and
  E2 debuff resist. `npm run verify -- lynx`: 36 rows passed. `tsc --noEmit`
  clean.
- Remaining gap: E1/E4/E6 Survival Response effects are engine-supported but
  not observable in the current fixtures.

### C22 — Luka (Nihility/Physical) — verified 2026-12-03

- Basic `111101` is `50%..140%` ATK. At 2+ Fighting Will it becomes Sky-Shatter
  Fist `111108`: 3 Direct Punches at `10%..28%` each plus Rising Uppercut at
  `40%..112%`, consuming 2 stacks; each punch has a 50% chance for one extra hit.
- Skill `111102` is `60%..150%` ATK, dispels 1 buff, applies Bleed at 100% base
  chance for 3 turns (`24%` target Max HP DoT, capped at `130%..422.5%` ATK),
  and grants 1 Fighting Will; E2 adds 1 more against a Physical-weak target.
- Ultimate `111103` is `198%..396%` ATK, grants 2 Fighting Will, and applies
  `DMG taken +12%..24%` for 3 turns. Talent starts Luka with 1 Fighting Will
  (cap 4). A4 restores 3 Energy per stack actually gained; E1 gives `+15%` DMG
  against Bleeding targets; E4 gives `+5%` ATK per stack; E6 adds `8%` of Bleed
  DMG per Direct Punch hit to the Rising Uppercut burst.
- Engine fix: A4 no longer grants Energy for stacks that were clamped at the
  4-stack cap; only actual gained stacks pay 3 Energy.
- `tests/regression/luka.ts` 4/4 covers Sky-Shatter, Rising Uppercut, Bleed
  Burst, and the A4 cap. `npm run verify -- luka`: 80 rows passed.
  `tsc --noEmit` clean.
- Spec fixes: raw ids corrected (`111103` Ultimate, `111104` Talent, `111108`
  Enhanced Basic, `111107` Technique); E2 energy expectations corrected to 16
  because the fixture reaches the Fighting Will cap.

### C23 — Topaz & Numby (The Hunt/Fire) — verified 2026-12-03

- Basic `111201` is `50%..140%` ATK and counts as a Follow-Up ATK (Overdraft).
  Skill `111202` is `75%..187.5%` ATK, applies Proof of Debt (`FUA DMG taken
  +25%..50%`, most recent target), and deals 7 hits of `1/7`; during Windfall it
  deals 8 hits (`10% × 7 + 30%`) and counts as both Skill and FUA.
- Ultimate `111203` enters Windfall Bonanza: Numby DMG `+75%..187.5%`, CRIT DMG
  `+12.5%..31.25%`, ally Basic/Skill/Ultimate on a PoD target advances Numby
  `50%`, and Numby exits after 2 attacks (E6: 3).
- Talent `111204` summons Numby at SPD 80. Numby attacks the PoD target for
  `75%..187.5%` ATK; ally FUAs on PoD advance Numby `50%` (not during Numby's own
  turn), and Numby disappears when Topaz dies.
- E1 Debtor adds `+25%` FUA CRIT DMG taken, stack 2; E2 restores 5 Energy after
  Numby acts; E4 advances Topaz `20%` when Numby's turn begins; E6 adds one
  Windfall attack and `10%` Fire RES PEN. A4 gives `+15%` DMG to Fire-weak
  targets; A6 restores 10 Energy on Windfall attacks; Technique gives 60 Energy
  after Numby's first attack.
- Engine fix: Numby's Windfall attack now uses the 8-hit `10% × 7 + 30%` split;
  previously it kept the normal 7-hit split. Spec updated to final hit `1.125`.
- `tests/regression/topaz.ts` 4/4 covers PoD, Numby advance gating, and the
  Windfall 8-hit split. `npm run verify -- topaz`: 67 rows passed.
  `tsc --noEmit` clean.
- Remaining gaps: attacks inserted between Numby and the next unit are considered
  Numby's turn by canon but are not distinguished by the advance gate. E2's
  +5 Energy is not separately asserted by the spec.

### C24 — Qingque (Erudition/Quantum) — verified 2026-12-03

- Basic `120101` is `50%..140%` ATK and tosses 1 tile from the fewest-held suit.
  Skill `120102` draws 2 tiles, grants a `14%..35%` + Bide Time `10%` DMG boost
  per stack (cap 4) until end of turn, deals no damage, and grants an Extra
  Turn; Tile Battle restores 1 SP once per battle. E4 has a 24% chance to arm
  Self-Sufficer for a 100%-DMG Follow-Up from the next Basic.
- Ultimate `120103` is `120%..240%` AoE and refills the hand with 4 same-suit
  tiles. Talent `120104` draws 1 tile at an ally's turn start (including
  Qingque's own), hand cap 4. Starting a turn with a quartet enters Hidden Hand:
  ATK `+36%..90%`, Basic becomes Cherry on Top! (`120%..336%` main,
  `50%..140%` adjacent, no SP except E6). Winning Hand gives `+10%` SPD after
  Cherry; E2 restores 1 Energy per draw; E1 adds `+10%` Ultimate DMG.
- Engine fix: Talent now draws on Qingque's own turn start too; previously only
  other allies' turn starts drew a tile.
- `tests/regression/qingque.ts` 2/2 covers own-turn draw and E4 Self-Sufficer.
  `npm run verify -- qingque`: 85 rows passed, goldens refreshed.
  `tsc --noEmit` clean.
- Remaining gaps: the empty-hand toss branch is now unreachable in normal play
  because the own-turn draw always seeds the hand. Skill Extra Turns are still
  immediate rather than queued behind the Ultimate/Extra Turn queue.

### C25 — Tingyun (Harmony/Lightning) — verified 2026-12-03

- Basic `120201` is `50%..140%` ATK over 2 hits (`30/70`); A4 Knell Subdual
  raises Basic DMG by 40%. Skill `120202` grants Benediction for 3 turns:
  `+25%..62.5%` of target ATK, capped at `15%..30%` of Tingyun's current ATK.
  The holder's attacks add `20%..50%` of their ATK as Lightning Additional DMG
  once per attack; E4 raises that multiplier by 20%. A2 gives Tingyun `+20%`
  SPD for 1 turn after Skill.
- Ultimate `120203` restores 50 Energy to one ally (60 at E6) and grants
  `+20%..65%` DMG for 2 turns. Talent `120204` makes the Benediction ally add
  `30%..75%` of their ATK when Tingyun attacks an enemy, once per attack.
- E1 now triggers on the Benediction ally's own Ultimate (`+20%` SPD, 1 turn),
  not on Tingyun's Ultimate target. E2 restores 5 Energy when the Benediction
  ally kills an enemy, once per turn. A6 restores 5 Energy at Tingyun's turn
  start; Technique restores 50 Energy, up to 2 uses.
- Engine fix: E1 timing corrected to the Benediction holder's Ultimate.
- `tests/regression/tingyun.ts` 3/3 covers Benediction, once-per-attack Talent,
  and E1 timing. `npm run verify -- tingyun`: 48 rows passed. `tsc --noEmit`
  clean.
- Spec fixes: Ultimate id/name corrected to `120203` Amidst the Rejoicing
  Clouds; Talent `120204` Violet Sparknado.
- Remaining gaps: Benediction's AoE additional hit uses the first hit target
  rather than a random hit target. A4 Basic +40% is modeled as a base multiplier
  rather than a DMG Boost.

### C26 — Luocha (Abundance/Imaginary) — verified 2026-12-03

- Basic `120301` is `50%..140%` ATK over 3 hits (`30/30/40`). Skill `120302`
  heals one ally for `40%..70%` ATK + `200..1025` and grants 1 Abyss Flower;
  the auto-trigger at `<=50%` HP costs no SP, heals, restores 30 Energy, and
  grants a Flower with a 2-turn cooldown. E2 adds +30% healing below 50% or a
  shield (`18%` ATK + 240, 2 turns) at/above 50%; A2 dispels 1 debuff.
- Ultimate `120303` dispels 1 buff per enemy, deals `120%..240%` ATK AoE, and
  grants 1 Abyss Flower. E6 applies All-Type RES `-20%` for 2 turns.
- Talent `120304` consumes 2 Abyss Flowers to deploy the Zone for 2 turns;
  allies attacking enemies in the Zone heal `12%..21%` ATK + `60..307.5`, and
  A4 Sanctified side-heals other allies for `7%` ATK + 93. E4 weakens Zone
  enemies by 12%; the Zone is removed when Luocha dies.
- Engine fixes: Zone healing is now gated once per attack, not once per hit;
  the auto-triggered Skill now also applies A2 Cleansing Revival's debuff dispel.
- `tests/regression/luocha.ts` 4/4 covers Skill dispel, once-per-attack Zone
  healing, and auto-Skill dispel. `npm run verify -- luocha`: 63 rows passed.
  `tsc --noEmit` clean.
- Spec fixes: raw ids/names corrected to `120301..120307`; Field heal count
  corrected from 8 to 6 after the once-per-attack gate.
- Remaining gap: E1's Zone ATK +20% is refreshed on ally turn starts rather than
  applied immediately when the Zone deploys.

### C27 — Jing Yuan (Erudition/Lightning) — verified 2026-12-03

- Basic `120401` is `50%..140%` ATK over 2 hits (`45/55`). Skill `120402` is
  `50%..125%` AoE over 3 hits (`40/30/30`) and adds 2 Lightning-Lord Hits Per
  Action; War Marshal gives `+10%` CRIT Rate for 2 turns. Ultimate `120403` is
  `120%..240%` AoE and adds 3 Hits Per Action.
- Talent `120404` summons Lightning-Lord at SPD 60 with 3 base Hits Per Action
  (cap 10). Each hit is a Follow-Up dealing `33%..82.5%` ATK to a random enemy,
  with adjacent hits at 25% (E1: 50%); each extra Hit Per Action gives `+10` SPD.
  Battalia Crush gives `+25%` CRIT DMG when Hits Per Action is `>=6`.
- E2 gives Jing Yuan `+20%` DMG for 2 turns after Lightning-Lord acts; E4 restores
  2 Energy per hit; E6 applies Vulnerable (`+12%` DMG taken, stack 3) to hit
  targets until the end of that Lightning-Lord turn. A4 starts with +15 Energy;
  Technique adds 3 Hits Per Action in the first turn.
- Engine fix: E6 Vulnerable now applies per hit only to the enemies actually hit
  and is cleared at the end of the Lightning-Lord turn; previously it was applied
  to every enemy before the hits.
- `tests/regression/jingyuan.ts` 6/6 covers summon/CC/death, E6 target scoping,
  and cleanup. `npm run verify -- jingyuan`: 80 rows passed. `tsc --noEmit`
  clean.
- Remaining gaps: Crowd Control detection for Lightning-Lord is limited to
  Freeze, Imprisonment and Alien Dream. E6 Vulnerable applies after the hit, so
  the first hit does not benefit from its own stack.

### C28 — Blade (Destruction/Wind) — verified 2026-12-03

- Basic `1120501` is `25%..70%` Max HP over 2 hits (`50/50`). Skill `1120502`
  consumes `30%` Max HP, enters Hellscape for 3 turns (`+12%..40%` DMG), enhances
  Basic to Forest of Swords, and grants an Extra Turn; the first enhanced Basic
  under that Extra Turn does not consume Hellscape. Forest of Swords
  `1120508` costs `10%` Max HP, deals `65%..130%` Max HP to the primary (2 hits
  `50/50`) and `26%..52%` to adjacent targets, and grants no SP.
- Ultimate `1120503` sets HP to 50%, deals `90%..150%` Max HP + `72%` of the
  HP-loss tally to the primary and `36%` + `36%` of the tally to adjacent
  targets; the tally is capped at `90%` Max HP. A1 Vita Infinita clears 50% of
  the tally after the Ultimate.
- Talent `1120504` gains 1 Charge when Blade loses HP (attack, DoT, or HP cost),
  max 1 per attack, up to 5 (4 at E6). At full Charge it launches Shuhu's Gift:
  AoE `65%..130%` Max HP over 3 hits (`33/33/34`), self-heals `25%` Max HP, and
  grants `10 + 15` Energy (A6 Cyclone of Destruction); A6 also adds `+20%` FUA
  DMG, E6 adds `+50%` Max HP. E1 adds `+150%` of the tally to the designated
  Enhanced Basic / Ultimate target; E2 adds `+15%` CRIT Rate in Hellscape; E4
  grants `+20%` Max HP (2 stacks) when HP crosses to `<=50%`.
- Engine fixes: HP loss now goes through `onAllyHpLoss`, so DoT ticks, HP costs,
  and enemy attacks all feed the Ultimate tally and Charge; shields that absorb
  the hit grant no Charge. Shuhu's Gift is held while Blade is under Crowd
  Control and releases when control clears. The Extra Turn's first enhanced
  Basic no longer consumes a Hellscape turn.
- `tests/regression/blade.ts` 8/8 covers the 2-hit Basic, full-Charge FUA, DoT
  Charge/tally, CC-held FUA, and Hellscape turn retention. `npm run verify --
  blade`: 90 rows passed (includes `mortenax_blade`). `tsc --noEmit` clean.
- Remaining gaps: Crowd Control release is not immediate if an ally dispels the
  debuff mid-turn; it waits for the next HP loss, turn start, or buff expiry.
  DoT-control expiration is likewise observed at the next turn start. The CC
  family list may miss exotic control markers outside the standard set.

### C29 — Sushang (The Hunt/Physical) — verified 2026-12-03

- Basic `120601` is `50%..140%` ATK single-target. Skill `120602` is
  `105%..262.5%` ATK over 2 hits (`30/70`), with a 33% Sword Stance chance on
  the final hit for `50%..125%` ATK Additional DMG; guaranteed against a
  Weakness-Broken target. Ultimate `120603` is `192%..384%` ATK, immediately
  grants an Extra Turn, and gives `+18%..36%` ATK plus 2 extra Sword Stance
  chances for 2 turns at 50% damage.
- Talent `120604` gives `+15%..22.5%` SPD for 2 turns while any enemy is
  Weakness Broken. E1 refunds 1 SP after Skill vs a Broken enemy; E2 gives
  `-20%` DMG taken for 1 turn after Sword Stance; E4 gives `+40%` Break Effect;
  E6 allows the Talent SPD boost to stack twice and grants 1 stack at battle
  start. A2 Riposte adds `+2%` Sword Stance DMG per trigger (max 10); A6
  Vanquisher advances Sushang 15% after Basic/Skill while any enemy is Broken.
- Engine fixes: E2 now also fires for the two extra Sword Stance procs from
  Dawn Herald, not only the base proc. E6's turn-start re-gate now refreshes
  duration without adding a stack; only an actual Weakness Break adds the
  second stack.
- `tests/regression/sushang.ts` 7/7 covers the 2-hit Skill, E1 SP refund,
  guaranteed Sword Stance, E2 on primary + 2 extra procs, and E6 stack rules.
  `npm run verify -- sushang`: 42 rows passed. `tsc --noEmit` clean.
- Remaining gaps: `docs/combat_mechanics/DMG Boost.md` lists Riposte at 2.5%
  per stack while raw `characters.json` and `Status Effect.md` say 2%; engine
  and spec keep the raw 2%. The verification fixtures do not break the target,
  so E1/E2/Talent-break paths are covered only by the regression test.

### C30 — Yukong (Harmony/Imaginary) — verified 2026-12-03

- Basic `120701` is `50%..140%` ATK; when enhanced by Talent it is dealt in
  3 hits (`20/20/60`) and adds `40%..100%` ATK Imaginary DMG plus 100% extra
  Toughness Reduction, re-triggering after 1 turn. Skill `120702` grants 2
  stacks of Roaring Bowstrings (max 2), giving all allies `+40%..100%` ATK; one
  stack is consumed at the end of each ally turn, except the Skill turn that
  granted it. Ultimate `120703` deals `228%..456%` ATK; while Roaring is active
  it also gives all allies `+21%..31.5%` CRIT Rate and `+39%..78%` CRIT DMG for
  1 turn. Technique grants 2 Roaring stacks at battle start.
- E1 gives all allies `+10%` SPD for 2 turns at battle start; E2 gives Yukong
  +5 Energy when any ally reaches full Energy, once per ally and reset by
  Yukong's Ultimate; E4 gives Yukong `+30%` DMG while Roaring is active; E6
  grants 1 Roaring stack on Ultimate. A4 gives all allies `+12%` Imaginary DMG
  while Yukong is on the field; A6 gives Yukong +2 Energy whenever an ally acts
  while Roaring is active.
- Engine fixes: Roaring now drains at the end of every ally action, including
  solo Yukong, with the Skill gain turn exempt. A6 now fires for Yukong's own
  actions as well as other allies. E2 now triggers on any ally energy gain that
  reaches the cap, not only on an ally Ultimate. A4's aura is removed when
  Yukong dies.
- `tests/regression/yukong.ts` 15/15 covers Basic/Talent hit shapes, Roaring
  drain and Skill-turn exemption, A6, E2 trigger/reset, and A4 cleanup.
  `npm run verify -- yukong`: 48 rows passed. `tsc --noEmit` clean.
- Remaining gaps: A2 Archerion's one-shot debuff resist with 2-turn cooldown is
  not implemented. E6's Ultimate-gained stack can be consumed by that same turn
  end; the raw text does not pin the interaction. The Talent extra damage is
  modeled as a separate Basic hit, so on-hit effects can see it as a second
  attack.

## C31 — Fu Xuan (Preservation/Quantum) — verified 2026-12-03

Raw sections: `hsr-data/characters.json` skills `120801`-`120804`, `120806`,
`120807`; ranks E1-E6; bonus abilities Taiyi, Dunjia, Liuren. Engine:
`src/core/kits/preservation.ts` (`fuxuanKit`). Fixtures:
`verification/characters/fuxuan/*.json`; goldens refreshed after the changes.

- Energy ceiling is 135, not 120; the old spec note/claim was corrected. Talent
  starts with 1 charge and caps at 2, matching the raw default.
- Technique now activates Matrix **and** Knowledge for 2 turns; Skill does both
  for 3 turns. Knowledge uses `tickOnSource` on Fu Xuan's Matrix clock, and
  Matrix expiry/removal drops Knowledge and clamps current HP.
- Matrix redirect no longer applies the unsupported `1.5x Max HP` cap. The
  pre-shield loss interceptor is retained; raw explicitly says "before this DMG
  is mitigated by any Shields".
- E2 moved from `onAllyHit` to `onAllyHpLoss`: every ally struck by a killing
  blow in the same action is revived to 70% Max HP, once per battle.
- E4 now grants 5 Energy once per attacked ally per action, not per redirect
  event.
- E6 tally now starts on the first Matrix activation, counts every ally HP-loss
  event (including redirects/DoTs), caps at 120% Max HP, and resets on Ultimate.
- Liuren is implemented with a generic `onDebuffIncoming` pre-apply hook: one
  enemy action's Crowd Control (`Control`/`Freeze`/`Entanglement`/`Imprisonment`)
  is resisted, reset by the next Matrix activation.
- Residual limitation: Liuren intercepts the `applyDebuff` path; a direct
  `applyDot` CC bypass would not be seen by the hook.
- `npm run verify -- fuxuan`: 48/48 requirements, `ALL SPECS PASSED`;
  `tests/index.ts fuxuan` 4/4.

## C32 — Yanqing (Hunt/Ice) — verified 2026-12-03

Raw sections: skills `120901`-`120904`, `120906`, `120907`; ranks E1-E6; bonus
abilities Icing on the Kick, Frost Favors the Brave, Gentle Blade. Engine:
`src/core/kits/hunt.ts` (`yanqingKit`). Fixtures:
`verification/characters/yanqing/*.json`; goldens refreshed.

- `120907 The One True Sword` is now gated to targets at >=50% HP per hit; the
  Technique no longer carries an unconditional +30% `dmgAll`.
- E6 extends Soulsteel Sync/Ultimate duration on any enemy defeat via `onKill`
  and `onAllyKill`, not only Yanqing's own kill.
- A2/E1 additional damage now resolves after the Soulsteel FUA as well as after
  the triggering attack.
- Level caps raised to canon: Basic 10, Skill/Ultimate/Talent 15.
- `npm run verify -- yanqing`: 67/67 requirements, `ALL SPECS PASSED`.

## C33 — Guinaifen (Nihility/Fire) — verified 2026-12-03

Raw sections: skills `121001`-`121004`, `121006`, `121007`; ranks E1-E6; bonus
abilities High Poles, Bladed Hoop, Walking on Knives. Engine:
`src/core/kits/nihility.ts` (`guinaifenKit`). Fixtures:
`verification/characters/guinaifen/*.json`; goldens refreshed.

- Basic now uses the selected target instead of `enemies[0]`.
- Skill applies Burn only to the primary and its adjacent targets. The row-order
  blast helper filters spread/distant targets.
- A6 is applied per hit/target through `onBeforeHit`/`onAfterHit`, including
  Technique, primary + adjacent Skill hits, Ultimate, and Burn detonation.
- Burn detonation now triggers Firekiss and E4 energy for Guinaifen's own Burn.
  The E4 fixture was updated to four `ENERGY_GAIN n=2` events: two Burn ticks and
  two Ultimate detonations.
- E6 Firekiss cap remains 4; E3/E5 caps raised to Basic 10, Skill/Ultimate/Talent
  15. Regression header corrected from C06 to C33.
- Project decision: A6 is not baked into Burn DoT ticks; the verified E2 fixture
  expects the base 2003 tick at E0/E1. A6 remains a direct-damage buff.
- `npm run verify -- guinaifen`: 62/62 requirements, `ALL SPECS PASSED`;
  `tests/index.ts guinaifen` 4/4.

## C34 — Bailu (Abundance/Lightning) — verified 2026-12-03

Raw sections: skills `121101`-`121104`, `121106`, `121107`; ranks E1-E6; bonus
abilities Qihuang Analects, Vidyadhara Ichor Lines, Aquatic Benediction. Engine:
`src/core/kits/abundance.ts` (`bailuKit`). Fixtures:
`verification/characters/bailu/*.json`; no golden divergence.

- Revive moved to `onAllyHpLoss`, so fatal DoT/HP-loss paths revive as well as
  direct hits. It skips Bailu herself and refuses to revive while Bailu is
  Crowd Controlled. E6 still grants the second revive.
- E1 now fires on natural Invigoration expiry and on removal/dispel via the new
  generic `onAnyBuffRemoved` hook.
- `HealingPipeline.apply` now returns the true overflow amount; Qihuang Analects
  triggers on actual overheal, including a heal at full HP.
- Level caps raised to Basic 10, Skill/Ultimate/Talent 15.
- `npm run verify -- bailu`: 38/38 requirements, `ALL SPECS PASSED`.

## C35 - Jingliu (Destruction/Ice) - verified 2026-12-03, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `1121201`, `1121202`, `1121203`,
`1121204`, `1121206`, `1121207`, `1121209`; ranks E1–E6; `bonus_abilities`
Deathrealm, Sword Champion, Frost Wraith. Raw `id`/`names` are null, so the kit was
matched by `name` + `base_type` + `damage_type`. Skill `1121206` is MazeAttack
metadata with no separate in-battle ability.

Engine: `src/core/kits/destruction.ts` (`jingliuKit`), `src/core/progression.ts`.
Fixtures: `verification/characters/jingliu/{skill,eidolons,technique}.json`
(goldens refreshed with `--golden`). Regression: `tests/regression/jingliu.ts`
(11 cases).

### Raw → engine

- Basic `1121201` L1 `0.25` → L10 `0.7` Max HP; notes give a `30% + 70%`
  two-hit split. Engine now uses `split: [0.3, 0.7]`; fixtures use default Basic
  L6 `0.5`, so asserted split multipliers are `0.15` first / `0.35` last.
- Skill `1121202`, Ult `1121203`, Enhanced Skill `1121209` use existing
  progression arrays. Talent `1121204` now uses raw-driven arrays: ally HP drain
  `0.05`, enter advance `1`, Moonlight cap `5`, Spectral entry stacks `2`.
- Spectral entry grants talent #5 `2` + talent #6 `1` Syzygy; E6 adds `2`
  stacks and raises the cap by `1`; Moonlight CRIT DMG cap is `5` stacks
  (`2.2` at L10 and `#4`).
- Syzygy counting now covers both ally damage taken and ally HP consumption:
  `onAllyHit` and `onAllyHpLoss` share `allyHpEvent` dedup by `attackNo` +
  target. `drainAllies` goes through `sim.fireAllyHpLoss` only, avoiding double
  counting.
- Spectral exit is deferred through `jlExitPending` and `onTurnEnd`; an Ultimate
  used before end of turn extends the state. `availability` suppresses Basic and
  exposes Enhanced Skill while in Spectral.
- Rank E1 is unconditional on Ult/Enhanced Skill with `1`-turn `+36%` CRIT DMG
  and an additional `80%` Max HP Ice hit; E2 applies `+80%` only to the next
  Enhanced Skill. E3–E6 and Deathrealm (`effRes 0.35`, `boost:ult 0.2`), Sword
  Champion (`+15`/`+8` Energy), and Frost Wraith (`defIgnore 0.25`) match raw.
- Technique `1121207` Shine of Truth: `+15` Energy, `+1` Syzygy, Freeze via
  `sim.applyDot` (so `DOT_APPLIED`/`CONTROL_APPLIED` are observable), and `80%`
  Max HP Ice Additional DMG at each Frozen enemy turn start.

### Evidence

- `npx tsx src/verification/index.ts jingliu`: `ALL SPECS PASSED`, 78 rows,
  `FAIL 0 DIVERGED 0 DEVIATIONS 0`; skill 26, eidolons 49, technique 3.
- `npm run verify`: `ALL SPECS PASSED`, 321 specs, 6375/6375 requirements;
  roster 93/93, gear 169/169 · 32/32 · 28/28.
- `npx tsx tests/index.ts jingliu`: 11/11; `npx tsx tests/index.ts prefight`:
  124/124. `npx tsc --noEmit` clean; `git diff --check` clean.
- Full `npm test` now completes with `--max-old-space-size=8192`: 4596 cases,
  8 failures in unrelated pre-existing suites (`energy` missing
  `docs/audit/PHASE_D.md`, `follow-up-attack` Herta FUA, `ponytail-parity` debt
  marker, `reaction` enhanced counters). All C31-C35 targeted suites pass.

### Gap closure pass — 2026-12-03

Closed from the C01–C30 gap list:

- C02 Dan Heng: Talent cooldown no longer ticks on a turn started by Basic/Skill.
- C04 Welt: Weightless delay cap is now per target per turn (target runtime + turn count).
- C06 Silver Wolf: repeated same-Type implants replace the previous implant; `swWeak`
  clears on expiry; E2 covers later waves via `onWaveStart`; the three Bug types use
  distinct ids.
- C15 Gepard: Talent revive moved to `onAllyHpLoss`, covering fatal DoT/HP-loss.
- C16 Natasha: E2 HoT is asserted; E1/E4 remain on `onAllyHit` because raw says
  “after being attacked” (DoT is not an attack).
- C17 Pela: E6 now evaluates after the same Skill/Ult applies E4/Exposed.
- C18 Clara: one Counter per enemy attack on Clara; Ultimate enhanced Counters no
  longer apply Mark of Counter.
- C19 Sampo: E2 kill-spread is asserted; Technique delay is the raw 100% fixed chance.
- C23 Topaz: E2 +5 Energy is asserted.
- C25 Tingyun: A4 Basic +40% is now a DMG Boost, not a base-multiplier rewrite.
- C26 Luocha: E1 Zone ATK applies immediately when the Zone deploys.
- C27 Jing Yuan: Lightning-Lord uses the shared Crowd Control check; E6 after-hit
  application is raw-consistent.
- C28 Blade: Crowd Control uses the shared family list.
- C29 Sushang: `DMG Boost.md` Riposte value normalized to the raw 2%.
- C30 Yukong: A2 Archerion implemented (one-shot debuff resist, 2-turn re-arm).

Remaining architecture / raw ambiguity:

- C04 Weightless is still a generic `Buff`, not a first-class status/zone object.
- C05 `hitBlast` still hits all living enemies; positional primary+adjacent blast is
  not modeled in the core.
- C06 Skill implant priority conflicts between text and notes; engine keeps
  first-lineup priority.
- C11 Archer Skill End action is not modeled; Circuit extra-turn Ultimate queueing is
  immediate.
- C13 E6 “defeated by any unit” enemy-kill path is not separately observable;
  Resurgence extra turns are immediate.
- C15 E2 only observes Freeze ending at turn start, not early dispel/removal.
- C21 Lynx E1/E4/E6 are engine-supported but not observable in current fixtures.
- C23 inserted attacks between Numby and the next unit are not distinguished by the
  advance gate.
- C24 Qingque empty-hand branch is unreachable; Skill extra turns are immediate.
- C25 Benediction’s AoE Additional DMG still uses the first hit target, not a random
  enemy hit by the attack.
- C28 Blade pending FUA is not released immediately on mid-turn CC dispel; DoT-control
  expiry is observed at the next turn start.
- C30 E6’s Ultimate-gained Roaring stack can be consumed by that same turn end; the
  Talent extra damage is modeled as a separate Basic hit.

### Current evidence

- Targeted: Yukong 18/18, Sushang 7/7, Blade 8/8, Jing Yuan 6/6, Luocha 5/5, Tingyun 3/3, Qingque 2/2, Topaz 5/5,
  Luka 4/4, Lynx 6/6, Hook 2/2, Sampo 4/4, Clara 4/4, Pela 6/6,
  Natasha 5/5, Gepard 4/4, Serval 6/6, Seele 9/9, Bronya 7/7, Archer 7/7,
  Saber 6/6, Herta 7/7, Asta 7/7, Arlan 5/5, Silver Wolf 5/5, Kafka 5/5,
  Himeko 5/5, Welt 9/9, Dan Heng 8/8, March 12/12.
- `npm run verify -- silverwolf`: `PASS 71 FAIL 0 DIVERGED 0 DEVIATIONS 0`;
  `npm run verify -- asta`: `PASS 26 FAIL 0 DIVERGED 0 DEVIATIONS 0`;
  `npm run verify -- herta`: `ALL SPECS PASSED`, 101 rows;
  `npm run verify -- saber`: `ALL SPECS PASSED`, 60 rows;
  `npm run verify -- archer`: `ALL SPECS PASSED`, 51 rows;
  `npm run verify -- bronya`: `ALL SPECS PASSED`, 47 rows;
  `npm run verify -- seele`: `ALL SPECS PASSED`, 75 rows;
  `npm run verify -- serval`: `ALL SPECS PASSED`, 52 rows;
  `npm run verify -- gepard`: `ALL SPECS PASSED`, 47 rows;
  `npm run verify -- natasha`: `ALL SPECS PASSED`, 39 rows;
  `npm run verify -- pela`: `ALL SPECS PASSED`, 64 rows;
  `npm run verify -- clara`: `ALL SPECS PASSED`, 40 rows;
  `npm run verify -- sampo`: `ALL SPECS PASSED`, 55 rows;
  `npm run verify -- hook`: `ALL SPECS PASSED`, 55 rows;
  `npm run verify -- lynx`: `ALL SPECS PASSED`, 36 rows;
  `npm run verify -- luka`: `ALL SPECS PASSED`, 80 rows;
  `npm run verify -- topaz`: `ALL SPECS PASSED`, 67 rows;
  `npm run verify -- qingque`: `ALL SPECS PASSED`, 85 rows;
  `npm run verify -- tingyun`: `ALL SPECS PASSED`, 48 rows;
  `npm run verify -- luocha`: `ALL SPECS PASSED`, 63 rows;
  `npm run verify -- jingyuan`: `ALL SPECS PASSED`, 80 rows;
  `npm run verify -- blade`: `ALL SPECS PASSED`, 90 rows;
  `npm run verify -- sushang`: `ALL SPECS PASSED`, 42 rows;
  `npm run verify -- yukong`: `ALL SPECS PASSED`, 48 rows. Full `npm test`
  now OOMs at ~4 GB after the autoai self-check; targeted suites pass.
  `tsc --noEmit` clean. Full `debug-kits` remains blocked by a pre-existing
  `aglaea` crash at `src/core/debug-kits.ts:2488`.

## C36 — Dan Heng • Imbibitor Lunae (Destruction/Imaginary) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `121301`, `121302`, `121303`,
`121304`, `121306`, `121307`, `121308`, `121309`, `121310`, `121312`; ranks E1–E6;
bonus Star Veil/Aqua Reign/Jolt Anew.

Engine: `src/core/kits/destruction.ts` (`danhengilKit`). Regression:
`tests/regression/danhengil.ts` (7/7).

### Raw → engine

- Beneficent Lotus `121301` L10 = `140%` ATK, 2 hits `30% + 70%`; engine split matches.
- Transcendence `121308` L10 = `364%` ATK, 3 hits `33/33/34`; engine stage split matches.
- Divine Spear `121310` L10 = `532%` main / `84%` adjacent; main 5 hits `20%` each,
  adjacent 2 hits `50% + 50%`.
- Fulgurant Leap `121312` L10 = `700%` main / `252%` adjacent; main 7 hits
  `14.2×6 + 14.8`; adjacent 4 hits `25%` each.
- Ultimate `121303` L10 = `300%` main / `140%` adjacent, 3 hits `30/30/40`,
  grants `2` Squama (E2 `+1`), cap `3`.
- Talent `121304` L10 = `10%` DMG per Righteous Heart, max `6`; E1 raises the cap
  by `4` and gives an extra stack per hit.
- Dracore Libre `121302` L10 = `12%` CRIT DMG per Outroar, max `4`, starting from
  the fourth hit; E4 extends the duration to the end of the next turn.
- Dracore Libre is a same-turn Basic stage selection `0-3`, not a separate turn
  action. Stage N costs N SP; Squama Sacrosancta pays as an SP equivalent.
  Stage 0 is Beneficent Lotus and restores `+1` SP.
- Star Veil `+15` Energy at battle start; Aqua Reign `+35%` control RES; Jolt Anew
  `+24%` CRIT DMG against Imaginary-weak targets.

### Fixed

- Divine Spear adjacent damage was a single hit. Added the raw `50% + 50%` split.
- Adjacent Divine Spear/Fulgurant damage is a simultaneous part of hits 4..N, not
  extra hits for Outroar/Righteous Heart. The 2026-12-04 adjacent callbacks were
  reverted on 2026-12-09 after the raw `notes`/`simple_desc` were rechecked (see
  the recheck below).
- Dracore Libre no longer consumes a turn as a separate `enhance` action. Each
  Basic action selects stage `0-3` from `SP + Squama`; the stage is clamped so
  an unaffordable enhanced Basic cannot deal free damage. Stage `0` is the
  normal Beneficent Lotus and restores `+1` SP.
- Squama-equivalent spending follows the same SP-spend hooks as real SP,
  including DHIL's EX counter.
- A6 now uses `critDmgVsWeak:Imaginary`; E2 uses `pendingAdvancePct` so the
  100% advance lands on the next action after AV rebase.

### 2026-12-09 recheck

- Raw `simple_desc` for 121310/121312: "For each of the last 2/4 hits, obtains 1
  stack of Outroar just before the hit." The attack itself "unleashes 5/7 hits";
  adjacent damage is simultaneous with hits 4..N. Removed the adjacent
  Outroar/Righteous Heart callbacks. 3-target Divine Spear now grants 5 Righteous
  Heart / 2 Outroar (was 6/4), matching a solo target.
- E6 "Reign, Returned" was a persistent `resPen:Imaginary` buff on every attack.
  It is now a transient buff around the next Fulgurant Leap only; Divine
  Spear/Transcendence/Ultimate no longer receive the 20%/stack. 3-stack cap kept.
- Regression `danhengil.ts` 15/15 (new: 3-target hit accounting, E6 scoping);
  `verify danhengil` 57/57, golden re-recorded.

### Remaining gaps
  adjacent targets. Adjacent hits therefore see the primary's final Outroar stack
  (2/4) instead of the per-hit ramp (1..2 / 1..4). The hit count and final stacks
  now match raw; only the early-adjacent damage is slightly high.
- The runtime supports stages `0-3`, but the auto-decider always picks the
  highest affordable stage; there is no explicit action-payload field for a
  manual stage choice.
- Technique overworld movement is not modelled; only the battle-start AoE and
  `+1` Squama are applied.
- `npm run verify -- danhengil`: 57/57 requirements, `ALL SPECS PASSED`;
  goldens refreshed.

## C37 — Xueyi (Destruction/Quantum) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `121401`, `121402`, `121403`,
`121404`, `121406`, `121407`; ranks E1–E6; bonus Clairvoyant Loom/Intrepid
Rollerbearings/Perspicacious Mainframe.

Engine: `src/core/kits/destruction.ts` (`xueyiKit`). Regression:
`tests/regression/xueyi.ts` (targeted suite).

### Raw → engine

- Basic `121401` L10 = `140%` ATK, 2 hits `40% + 60%`; engine split matches.
- Skill `121402` L10 = `140%` main / `70%` adjacent; engine Blast multipliers match.
- Ultimate `121403` L10 = `250%` ATK, 3-hit ultimate boost per 10 Toughness
  (`15%` per 10, cap `60%` at 40 Toughness); engine uses `ult_a2` / `ult_a3`.
- Talent `121404` L10 = 3 Follow-Up hits at `90%` ATK each; Karma max `8`,
  `1` per `10` own Toughness damage and `1` per teammate attack.
- Technique `121407` = `80%` ATK Quantum AoE; engine matches.
- E1 `+40%` Follow-Up DMG; E2 Follow-Up pierces Weakness, Quantum Break, heals
  `5%` Max HP; E4 Ultimate grants `+40%` Break Effect for 2 turns; E6 lowers Karma
  cap to `6`.
- A1 Clairvoyant Loom = `+100%` Break Effect as DMG, cap `+240%`; A2 `+10%`
  Ultimate DMG vs target at `>=50%` Toughness; A3 tallies overflow up to `6`.

### Fixed

- No code change required in this pass: the engine already matched the raw
  multipliers, Karma/FUA flow, E2 pierce/break/heal, E4 Break Effect, E6 Karma
  cap, A2 toughness gate, and A3 overflow tally.

### Remaining gaps

- A1 Clairvoyant Loom is snapshotted at battle start from `sim.effBe(u)`.
  Raw says “equal to 100% of Break Effect”, so later BE changes (notably E4's
  `+40%` on Ultimate) should update the DMG bonus. The engine has no dynamic
  BE→DMG stat resolver, so this remains a model simplification.
- Follow-Up Karma gain from teammate attacks is counted per attack/hit with
  toughness reduction; raw text does not spell out multi-target granularity.

### 2026-12-09 recheck

Probe: a 60-Toughness Skill grants 6 Karma; the second triggers the 3-bounce FUA
and applies 4 overflow; at E6 the 6-stack cap triggers on one 60-Toughness Skill.
No new mismatch. Teammate multi-target granularity remains the gap above.

## C38 — Hanya (Harmony/Physical) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `121501`, `121502`, `121503`,
`121504`, `121506`, `121507`; ranks E1–E6; bonus Scrivener/Netherworld/Reanimated.

Engine: `src/core/kits/harmony.ts` (`hanyaKit`). No dedicated regression suite was
found for Hanya; behavior is covered indirectly by multi-kit fixtures.

### Raw → engine

- Basic `121501` L10 = `140%` ATK; engine matches.
- Skill `121502` L10 = `240%` ATK + Burden; Burden recovers 1 SP every 2 qualifying
  ally abilities and expires after `2` recoveries; engine uses `skill_a2` stacks
  and `payload` parity.
- Ultimate `121503` L10 = target ATK `+60%`, SPD `+20%` of Hanya SPD, `2` turns;
  engine uses `ult_a3` duration and E4 adds 1 turn.
- Talent `121504` L10 = `+30%` DMG for 2 turns when an ally uses Basic/Skill/Ultimate
  on a Burden target; E6 adds `+10%`.
- Technique `121507` applies Burden to a random enemy after entering combat;
  engine also applies `50%` ATK damage before combat.
- E1 `+15%` Hanya advance on an Ultimate-holder kill, once per turn; E2 Skill
  `+20%` SPD for 1 turn; E4 Ultimate duration `+1`; E6 Talent `+10%`.
- A1 Scrivener `+10%` ATK for triggering ally; A2 Netherworld `+1` SP if a
  Burden target dies with trigger count `<=1`; A3 Reanimated `+2` Energy to Hanya.

### Fixed

- No code change required in this pass. The engine already matches the raw
  multipliers, Burden stacks/expiry, SP parity, A1/A2/A3 hooks, and E1/E2/E4/E6.

### Remaining gaps

- Sanction is added from `onAfterAttack`, so the attack that first applies the
  buff is not amplified by its own `+30%`. Raw wording can be read as applying
  to that same attack; no pre-hit buff hook exists.
- Technique `121507` carries no raw damage parameter. The engine's `50%` ATK hit
  is a project convention, not a value present in the raw skill text.
- Raw “once per turn” for E1 is interpreted as Hanya's own turn (`advThisTurn`
  reset in `onTurnStart`); the source does not explicitly say whose turn.

### 2026-12-09 recheck

Probe: Skill counts as the first Burden use (`payload 1`); ally Basic #1 triggers the
first SP recovery (`payload 0`), #2 does not, #3 triggers the second and removes
Burden; Sanction grants `+30%` DMG to the attacker. No new mismatch. SP caps at 5,
so the probe's second recovery is invisible when the pool is already full.

## C39 - Huohuo (Abundance/Wind) - reaudited 2026-12-04, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `1121701`, `1121702`, `1121703`,
`1121704`, `1121706`, `1121707`; ranks E1–E6; bonus Fearful to Act/The Cursed
One/Stress Reaction to Horror.

Engine: `src/core/kits/abundance.ts` (`huohuoKit`). Regression: `huohuo.ts`
(10/10).

### Raw → engine

- Basic `1121701` scales from Max HP, 4 hits `20/20/20/40`; engine matches.
- Skill `1121702` L10 = target `24%` Max HP + `640`, adjacent `19.2%` Max HP +
  `512`, dispels `1` debuff from the designated ally; only adjacent allies are
  healed by the secondary component.
- Ultimate `1121703` L10 = `20%` Max-Energy regen and `40%` ATK for 2 turns to
  all allies except Huohuo.
- Talent `1121704` L10 = `4.5%` Max HP + `120`, heals the triggering ally +
  lowest-HP ally + allies at `≤50%` HP, dispels 1 debuff. The 6-use budget gates
  only the dispel; healing continues while Divine Provision lasts.
- Technique `1121707`: 100% base chance, ATK `−25%` for 2 turns on all enemies.
- E1 adds 1 Divine Provision turn, `+20%` Outgoing Healing, `+12%` SPD to all
  allies while active; E2 revive to `50%` HP twice per battle; E4 up to `+80%`
  healing at low HP; E6 healed ally `+50%` DMG for 2 turns.
- A2/A6: `+30` Energy + Divine Provision at battle start; Talent trigger gives
  Huohuo `+1` Energy. A4: `+35%` control RES and `+24%` ATK for allies with
  Max Energy `≥160` during the Ultimate.

### Fixed
- Talent's 50% HP clause now includes the triggering ally (and the lowest-HP ally), so they can receive the second heal.

- Skill did not honor the action target: it always selected the lowest-HP ally.
  It now uses `manualTarget(action, lowestHP)` so Auto-Battle/UI target choice
  reaches the kit.
- Skill's secondary heal hit every other ally. It now heals only the designated
  target's immediate party neighbors, per raw “adjacent” wording.
- Adjacent skill healing now applies E4's missing-HP multiplier per recipient
  instead of reusing the primary target's ratio.

### Remaining gaps

- Talent dispels a debuff only from the triggering ally. Raw says the dispel
  applies to “that target”; whether the lowest-HP and `≤50%` recipients should
  each be dispelled is not explicit.
- Ultimate note: if used during an ally's turn, that ally's buff duration must
  not tick down at the end of that same turn. The engine has no per-ally
  “skip next duration tick” marker for `tailwind`.
- `npm run verify -- huohuo` is stale after the Auto-Battle changes: it expects
  Skill spam and has no `manualTarget` skill target, while current auto policy
  chooses Basic above 80% HP. Not a Huohuo raw mismatch.

## C40 — Jiaoqiu (Nihility/Fire) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `121801`, `121802`, `121803`,
`121804`, `121806`, `121807`; ranks E1–E6; bonus Pyre Cleanse/Hearth
Kindle/Seared Scent.

Engine: `src/core/kits/nihility.ts` (`jiaoqiuKit`). New regression:
`tests/regression/jiaoqiu.ts` (1/1).

### Raw → engine

- Basic `121801` L10 = `140%` ATK Fire; engine matches.
- Skill `121802` L10 = `150%` primary / `90%` adjacent, 100% base chance for
  1 Ashen Roast on the primary; engine Blast + `skill_a3` roll match.
- Ultimate `121803` L10 = `100%` AoE, sets every enemy's Ashen Roast to the
  battlefield max, Zone `3` turns, ult DMG taken `+15%`, Zone action roast `60%`
  chance up to `6` times; engine matches.
- Talent `121804` L10 = 100% roast chance, `+15%` DMG taken at 1 stack and
  `+5%` per extra stack, cap `5`, 2 turns, plus Burn DoT `1.8×` ATK.
- Technique `121807` = `100%` ATK AoE + 100% chance of 1 roast; engine matches.
- E1 `+40%` ally DMG to roast targets and `+1` stack on Talent inflict; E2 Burn
  multiplier `×4`; E4 Zone enemy ATK `−15%`; E6 cap `9`, `−3%` All-Type RES per
  stack, defeated roast target transfers stacks to the lowest-roast enemy.
- A1 `+15` Energy start; A2 EHR over 80% → `+60%` ATK per 15%, cap `+240%`;
  A3 Zone entry roast at the active maximum, minimum 1.

### Fixed

- E6 stack transfer on defeat was missing. Added a pre-death stack mirror on
  each target (`rt.jqRoast`), cleared when Ashen Roast is removed, and an
  `onKill`/`onAllyKill` transfer to the living enemy with the fewest stacks.
- Added `tests/regression/jiaoqiu.ts` covering the transfer.

### Remaining gaps

- Ashen Roast “ignores the target's Burn RES”: engine applies Burn directly
  through `applyDot` rather than a Burn-resistance roll, so this is satisfied by
  construction but not represented as an explicit resistance exception.
- The raw E6 transfer wording does not say whether the transferred stacks are
  added to the recipient's existing stacks or replace them; engine adds them.

### Post-audit FUA identity fix — 2026-12-04

- Topaz Basic/Skill were tagged only with `also: ['fua']`; downstream kit hooks
  that gate on the incoming attack type saw `basic`/`skill`, not `fua`. Both now
  set `afterAttackType: 'fua'` while keeping their original damage type.
- The action log only added the `bonusAttack` tag from
  `actionCategory/actionKind`; it ignored damage-level `fua`. The UI aggregator
  now also reads `attackType === 'fua'` and `payload.tags` containing `fua`.
  Topaz Skill and Numby turns therefore show `Бонус-атака`.
- Clara's Svarog Counter was rechecked through a real battle loop and through
  `aggregateCombatActions`: it is a `bonusAttack` + `counter` action with
  `attackType: 'fua'`. Added `tests/ui/fua-tags.ts` to keep Topaz/Numby/Clara
  identity covered.
- Root cause for missing Clara counters on enemy abilities: enemy ability
  attack/blast/AoE/bounce effects resolve through `DamagePipeline.hit`, while
  `fireAllyHit`/`fireAllyHpLoss` were wired only into `TurnManager.enemyHit`.
  DamagePipeline now fires both hooks for enemy→ally-character damage, so
  Clara/Yunli counters and HP-loss passives react to real enemy abilities too.
  `tests/regression/clara.ts` now covers the DamagePipeline path (5/5).
- Clara E6 could fire several Svarog Counters when one enemy AoE hit several
  allies. Counter dedup is now keyed by the enclosing enemy action, with a
  separate once-per-attack E6 roll; Clara's own hit still gets her normal Counter
  if the E6 roll fails, but at most one Counter resolves per enemy attack.
- Action Advance 100% used `av -= baseAv`, which left residual AV when the unit
  had been delayed beyond one base turn. `Timeline.advance` now makes `pct >= 1`
  set AV to 0 (immediate), matching “advances by 100%”. This fixes Robin •
  Summeretto's Ascend That Rhapsody in Blue advancing the designated ally.
  `tests/regression/ally-mechanics-reaudit.ts` C92 covers it.
- `BattleEngine.loop` now re-reads the timeline after the pre-turn out-of-turn
  Ultimate window. If an Ultimate advanced another unit to 0 AV, that unit gets
  the current action instead of the previously chosen `next` acting first.
  This covers the “Robin ult after Clara's action → Clara should act next” case.
- Turn contract corrected: an Ultimate no longer replaces the unit's normal
  action. `charTurn` resolves a ready Ultimate first, then still performs the
  Basic/Skill for that turn (and a kit-decided Ultimate does the same).
  `tests/regression/auto-battle.ts` P1.07.EXEC.011 pins `ultimate + basic` in
  one turn.

### 2026-12-09 recheck

Probe: Basic/Skill/Ult apply Ashen Roast at the Talent chance; the Skill's explicit
roll hits the primary only; the Ult equalizes every enemy to the battlefield max,
then the Talent adds 1 per enemy; the Zone sets `vulnType:ult` 0.15 (0.162 at E5's
Lv+2) and E4 ATK `-15%` only at E4+. E1 adds `+40%` vulnerability and the extra
Talent stack. No new mismatch.

## C41 — Feixiao (The Hunt/Wind) — audited 2026-12-09

Raw sections: `hsr-data/characters.json` skills `122001`, `122002`, `122003`,
`122004`, `122007`, `122008`, `122009`, `122014`; ranks E1–E6; bonus
Heavenpath/Formshift/Boltcatch.

Engine: `src/core/kits/hunt.ts` (`feixiaoKit`). Regression:
`tests/regression/feixiao.ts` (4/4).

### Raw → engine

- Boltsunder `122001` L10 = `140%`, 3 hits `20/20/60`; engine split matches.
- Waraxe `122002` L10 = `200%`, 3 hits `34/33/33`, then 1 extra Talent FUA
  against the target; engine matches.
- Terrasplit `122003` L10 = 6 Blitz/Skyward strikes (`60% + 30%` conditional)
  plus the finishing `160%` (total `700%`); Flying Aureus cost `6`, max `12`.
  Blitz `122008` is 2 hits `10/90` when broken; Skyward `122009` is 1 hit when
  intact.
- Talent `122004` L10 = FUA `110%`, once per turn, `+60%` DMG for 2 turns;
  1 FA per 2 ally attacks; A1 `+3` at battle start and a no-FUA turn counts as
  1 attack; E2 `+1` FA per ally FUA, 6/turn.
- Technique `122007`: `+1` FA, wave-start AoE `200% +100%` per extra enemy
  (cap `1000%`), guaranteed CRIT.
- E1 `+10%` Ult DMG per strike (max 5); E4 FUA Toughness `+100%` and SPD `+8%`
  for 2 turns; E6 retags Talent FUA as Ultimate, `+140%` mult, `+20%`
  All-Type RES PEN.

### Fixed

- A1 Heavenpath was gated by `skillPriority >= 0`; the bonus ability is now
  always applied (`+3` FA at battle start).
- Talent FUA fizzled when the attacked primary was already dead. It now
  retargets a random living enemy per the raw "if there is no primary target"
  clause.
- Terrasplit WBE used the `ult_a2` table (the `700%` total-damage parameter)
  instead of the raw `100%` WBE parameter, and applied after a break. It now
  gives `+100%` only while the target is unbroken.
- E6's retagged Talent FUA now receives the `20%` All-Type RES PEN (transient
  buff around the FUA), matching "Talent FUA is considered Ultimate DMG".
- Fixture expectations for E1/E3 corrected to the base `payload.mult`
  (`1.6`/`1.728`); the old `2.4`/`2.592` values included E1's `+50%` damage
  boost, which `payload.mult` does not carry. Skill/SP counts updated to the
  corrected A1 rotation (5 casts).

### Remaining gaps

- Memosprite/summon attacks do not trigger the Talent FUA (`kind === 'char'`
  gate); the raw says "teammates" without spelling out summons.
- The Technique's wave-2+ Toughness pierce quirk (the raw note calls it a
  possible bug) is not modeled.
- E1's `+10%` per strike is applied as a `boost:ult` buff; the raw "10% of the
  original DMG" is approximated as an additive multiplier.

## C42 — Yunli (Destruction/Physical) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `122101`, `122102`, `122103`,
`122104`, `122106`, `122107`; ranks E1–E6; bonus Fiery Wheel/Demon Quell/True
Sunder.

Engine: `src/core/kits/destruction.ts` (`yunliKit`). No dedicated regression suite
was found.

### Raw → engine

- Basic `122101` L10 = `140%` ATK; engine matches.
- Skill `122102` L10 = `120%` primary / `60%` adjacent and heals `30%` ATK + `200`;
  engine Blast + heal match.
- Ultimate `122103` costs `120`, max pool `240`; Parry/Taunt, next Counter CRIT DMG
  `+100%`, Intuit Slash/Cull, 6 Cull extra hits (`9` at E1), each `72%` ATK.
- Talent `122104` L10 = Counter `120%` primary / `60%` adjacent + `15` Energy.
- Technique `122107` = Intuit Cull at `+80%` DMG on battle entry.
- E1 Intuit `+20%` and `+3` Cull hits; E2 Counter ignores `20%` DEF; E4 Effect RES
  `+50%` after Intuit; E6 enemy active ability triggers Cull while Parry is up and
  Intuit gets `+15%` CRIT Rate / `20%` Physical RES PEN.
- A1 Fiery Wheel: a used Intuit Slash makes the next Slash become Cull; A2 Demon
  Quell Parry mitigation `20%` + CC resist; A3 True Sunder Counter `+30%` ATK 1t.

### Fixed

- A1 Fiery Wheel was missing. `launchCounter` now tracks a per-Yunli “next Slash
  becomes Cull” flag, consumes it on the fallback Simulated/Ultimate Slash, and
  leaves it intact when a Talent-triggered Cull occurs instead.
- Enemy ability damage now routes through the same `onAllyHit`/HP-loss hooks as
  normal enemy attacks, so Yunli's Talent Counter also fires against ability hits
  that use `DamagePipeline.hit`.

### Remaining gaps

- E6 is hooked at `onEnemyTurnStart`, not at the moment an enemy “actively uses
  an ability”. A skipped/CC-locked enemy turn can still trigger the Cull in the
  current model.
- E2 is represented as a target `defIgnore` buff for one turn; whether the raw
  intended a Counter-only DEF shred versus a general debuff is not explicit in
  the dataset.

### 2026-12-09 recheck

- Technique `122107` now casts the full Intuit: Cull — main + adjacent Blast
  plus the `#4` extra random hits — with E1's `+20%`/`+3` hits and the `+80%`
  technique boost. Previously it skipped adjacent damage and E1 scaling.
- E2's DEF-ignore is removed after the Counter instead of lingering as a
  one-turn target debuff for every ally.
- Regression `yunli.ts` 6/6 (new). The Cull `8-hit` split note (`12%×7 + 16%`)
  is still modelled as the aggregate main/adjacent/extra multipliers; total
  damage matches.

## C43 — Lingsha (Abundance/Fire) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `122201`, `122202`, `122203`,
`122204`, `122206`, `122207`; ranks E1–E6; bonus Vermilion Waft/Sylvan
Smoke/Ember's Echo.

Engine: `src/core/kits/abundance.ts` (`lingshaKit`). No dedicated regression suite
was found.

### Raw → engine

- Basic `122201` L10 = `140%` ATK + A2 `10` Energy; engine matches.
- Skill `122202` L10 = `80%` AoE, heal `14%` ATK + `420`, Fuyuan advance `20%`;
  engine matches.
- Ultimate `122203` L10 = `150%` AoE, heal `12%` ATK + `360`, Befog `+25%` Break
  DMG for 2 turns, Fuyuan advance `100%`; engine matches.
- Talent `122204`: Fuyuan SPD `90`, initial count `3`, cap `5`; on action,
  `75%` AoE + `75%` random single, dispel 1 debuff from all allies, heal `12%`
  ATK + `360`; E4 lowest-HP `40%` ATK.
- Technique `122207`: summon Fuyuan + Befog all enemies for 2 turns; engine.
- E1 WBE `+50%` and Break DEF `−20%`; E2 Ultimate `+40%` Break Effect 3t; E6
  Fuyuan on field → enemy All-Type RES `−20%`, four extra `50%` ATK hits with
  `5` Toughness each on Fire-weak/unbroken priority.
- A1 Vermilion Waft = ATK `25%`/OHB `10%` of Break Effect caps `50%`/`20%`;
  A2 Basic `+10` Energy; A3 Ember's Echo Fuyuan FUA on ally HP loss at `≤60%`,
  once per 2 turns.

### Fixed

- Fuyuan's extra single hit and E6 extra hits chose uniformly random enemies.
  They now prioritize targets with Toughness `>0` and Fire Weakness, matching
  both Talent/E6 notes.
- E6 All-Type RES was applied only when Fuyuan was summoned. `onWaveStart` now
  reapplies it to newly spawned enemies while Fuyuan is alive.
- Ember's Echo only listened to `onAllyHit` and decremented its cooldown on every
  ally hit. It now also listens to `onAllyHpLoss`, and the cooldown ticks on
  Lingsha's own turn start.

### Remaining gaps

- A1 Vermilion Waft is snapshotted at battle start from the current Break Effect.
  Raw describes a conversion of Break Effect, so later BE changes should update
  the ATK/OHB share; the engine has no dynamic BE→ATK/OHB resolver.
- Technique `122207` summons Fuyuan with engine count `2`; raw does not state a
  count for the Technique summon, while the Talent initial count is `3`.
- “Prioritizes targets with Toughness >0 and Fire Weakness” falls back to a
  uniform random enemy when none qualify; raw does not define the fallback.

### 2026-12-09 recheck

- Fuyuan now despawns when Lingsha is knocked down, and E6 All-Type RES is
  cleared (raw 122204). Regression `lingsha.ts` 3/3.

## C44 — Moze (The Hunt/Thunder) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `122301`, `122302`, `122303`,
`122304`, `122306`, `122307`; ranks E1–E6; bonus Nightfeather/Daggerhold/Vengewise.

Engine: `src/core/kits/hunt.ts` (`mozeKit`). Regression: `tests/regression/moze.ts`.

### Raw → engine

- Basic `122301` L10 = `140%` ATK; engine matches after target fix.
- Skill `122302` L10 = `150%` ATK, 3 hits `15/15/70`, Charge `9`; engine matches.
- Ultimate `122303` L10 = `270%` ATK + one Talent FUA; engine uses `talent` FUA
  after the ultimate hit, retargeting if the chosen enemy died.
- Talent `122304` L10 = `30%` Additional DMG on Prey, consume 1 Charge, every
  `3` Charge → 1 FUA at `160%` ATK over 6 hits (`8×5 + 60`); engine matches.
- E1 `+20` Energy start and `+2` Energy per Additional; E2 Prey takes `+40%`
  CRIT DMG from allies; E4 Ultimate `+30%` DMG for 2t; E6 FUA multiplier `+25%`.
- A1 Nightfeather: +1 SP after Talent FUA, once per turn; A2 Daggerhold:
  `+20%` advance when Departed ends and `+30%` at wave start; A3 Vengewise:
  Ultimate counts as FUA and Prey takes `+25%` FUA DMG.
- Technique `122307` = `+30%` DMG for 2t at battle start.

### Fixed

- Moze's Basic ignored the action target and always hit `enemies[0]`; now uses
  `manualTarget`, so Auto-Battle/UI target choice reaches the kit.

### Remaining gaps

- E4 is added after the Ultimate hit, so the Ultimate itself does not receive
  its own `+30%`. Raw wording can be read either way.
- Talent Prey triggers filter `attacker.kind === 'char'`; memosprite/summon
  attacks do not count as “ally” attacks for Moze's Additional/FUA cascade.
- E2 is modeled as a target-side `critDmgTaken` buff on the Prey; numerically
  equivalent for ally attacks, but not an attacker-conditional stat.

### 2026-12-09 recheck

- The 9th Charge point now launches the third Talent FUA before Prey is
  dispelled. The old `charge > 0` gate skipped the FUA at 0. Regression
  `moze.ts` 3/3 (nine Additional hits → three 6-hit FUAs).

## C45 — March 7th • The Hunt (The Hunt/Imaginary) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `122401`, `122402`, `122403`,
`122404`, `122406`, `122407`, `122408`; ranks E1–E6; bonus Swan Soar/Filigree/
Tide Tamer.

Engine: `src/core/kits/hunt.ts` (`march7thTheHuntKit`). Regression:
`march7th.ts` + `march7th-technique.ts` (18/18).

### Raw → engine

- Basic `122401` L10 = `140%` ATK, 2 hits `40/60`, +1 Charge; engine matches.
- Skill `122402` L10 = Shifu SPD `+10%`; striker Paths add `20%` ATK Additional
  per Basic/Enhanced hit, support Paths add `100%` Toughness Reduction.
- Ultimate `122403` L10 = `240%` ATK, next Enhanced Basic `+2` initial hits and
  `+20%` extra-hit chance.
- Talent `122404` L10 = 7 Charge, Ascended DMG `+80%`, cap `10`; Enhanced
  Basic consumes 7 Charge and locks Skill.
- Enhanced Basic `122408` L10 = 3 initial hits at `112%` ATK, `60%` chance for
  up to 3 extra hits.
- E1 Shifu on field → March `+10%` SPD; E2 Shifu Basic/Skill → `60%` FUA +
  Path effect +1 Charge once per turn; E4 turn-start `+5` Energy; E6 next
  Enhanced Basic `+50%` CRIT DMG.
- A1 Swan Soar = `25%` advance at battle start; A2 Filigree = can reduce
  Toughness through Shifu's Type and trigger Imaginary Break; A3 Tide Tamer =
  Shifu `+60%` CRIT DMG / `+36%` Break Effect 2t after Enhanced Basic.

### Fixed

- Ultimate, Basic, and Enhanced Basic ignored the action target and always hit
  `enemies[0]`. They now use `manualTarget`, so Auto-Battle/UI target choice is
  honored.
- `shifuOf` no longer returns a dead Shifu, and `onAllyDeath` refreshes E1
  immediately when Shifu dies instead of waiting for March's next turn.

### Remaining gaps

- E2’s “once per turn” gate uses the global `sim.battleTurn`, not an explicit
  Shifu-turn or March-turn ownership model.
- Enhanced Basic’s extra-hit loop makes independent `60%` rolls up to 3; raw
  does not state whether the additional hits are independent or one capped roll.
- A2 Filigree is represented by `pierceRatio` when the target is weak to
  Shifu’s Type; the Imaginary Break itself follows the engine’s normal Break
  element, not a dedicated Filigree break object.

### 2026-12-09 recheck

Probe: Skill designates Shifu (SPD `+10%` at L10), seven Shifu attacks reach 7
Charge and Ascend; the Enhanced Basic consumes 7 Charge, applies Tide Tamer
(`+60%` CRIT DMG / `+36%` BE) and does not restore SP; E2 adds its FUA and `+1`
Charge (8 before the Enhanced Basic at E2). No new mismatch.

## C46 — Fugue (Nihility/Fire) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `122501`, `122502`, `122503`,
`122504`, `122506`, `122507`, `122508`; ranks E1–E6; bonus Verdantia
Renaissance/Sylvan Enigma/Phecda Primordia.

Engine: `src/core/kits/nihility.ts` (`fugueKit`). Verification:
`fugue / skill` and `fugue / eidolons` fixtures.

### Raw → engine

- Basic `122501` L10 = `140%` ATK; Enhanced Basic `122508` = `140%` primary /
  `70%` adjacent, cannot recover SP.
- Skill `122502` L10 = Foxian Prayer `+30%` Break Effect / weakless Toughness
  `50%`, Torrid Scorch `3` turns, 100% base chance for DEF `−18%` for 2 turns.
- Ultimate `122503` L10 = `200%` AoE, 5 hits `60/10/10/10/10`, ignores Weakness
  for Toughness, Fire Break. E2 advances allies 24% and grants 3 Energy on
  enemy Weakness Break.
- Talent `122504` = Cloudflame Luster `40%` Max Toughness exo bar, re-Break
  when emptied, and Super Break conversion `100%` of the attack's Toughness
  reduction.
- E1 Foxian Prayer `+50%` WBE; E4 `+20%` Break DMG; E6 Fugue `+50%` WBE and
  Foxian Prayer on all allies while Torrid Scorch is active.
- A1 Verdantia Renaissance: ally Weakness Break delays victim `15%`;
  A2 Sylvan Enigma `+30%` Break Effect and first Skill restores 1 SP;
  A3 Phecda Primordia ally Break Effect stacks on Break.

### Fixed

- `Fiery Caress` used the same unconditional `sim.gainSp(1)` as Radiant
  Streak. SP recovery now happens only on the non-enhanced Basic, matching
  “Enhanced Basic ATK cannot recover Skill Points.”
- Basic/Enhanced Basic ignored `action.targetId`; now use `manualTarget`.
- A1 Verdantia Renaissance delay was missing from `onBreak`; ally breaks now
  delay the victim by 15%.
- E6’s own `+50%` Weakness Break Efficiency was missing; added a permanent
  self `wbe` buff at battle start.

### Remaining gaps

- E2 excludes Fugue herself from the 24% advance because advancing during her
  own turn would be wiped; raw says “all allies,” which may include her.
- Foxian Prayer and Torrid Scorch are tracked separately (`fox_prayer` buff
  turns vs `rt.scorch`); if one is removed early, the other is not always
  removed immediately, although the raw notes say either removal clears both.
- Ultimate Toughness reduction uses a flat `30` per enemy; raw gives hit
  distribution but not an explicit total toughness number in the dataset.

### 2026-12-09 recheck

- Foxian Prayer is now removed from the previous bearer when the Skill targets
  a new ally (raw: "only the most recent target").
- Torrid Scorch and Foxian Prayer now end together: the Scorch countdown or the
  bearer's death removes the prayer; prayer expiry zeroes Scorch. The enemy
  DEF-down debuff no longer removes the prayer.
- Solar Splendor now passes `pierceRatio: 1`, so it reduces Toughness on
  non-Fire-weak enemies and triggers the Fire Break.
- Regression `fugue.ts` 4/4 (new): prayer handoff, Scorch Blast, Ultimate
  pierce, bearer-death cleanup.

## C47 — Gallagher (Abundance/Fire) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `130101`, `130102`, `130103`,
`130104`, `130106`, `130107`, `130108`; ranks E1–E6; bonus Novel
Concoction/Organic Yeast/Bottoms Up.

Engine: `src/core/kits/abundance.ts` (`gallagherKit`). Regression:
`tests/regression/gallagher.ts` (3/3).

### Raw → engine

- Basic `130101` L10 = `140%` ATK, 2 hits `50/50`; engine matches.
- Skill `130102` L10 = flat heal `1600`, plus Novel Concoction `50%` of Break
  Effect capped at `75%`.
- Ultimate `130103` L10 = `150%` AoE, Besotted `2` turns (E4 `3`), next Basic
  enhanced to Nectar Blitz.
- Talent `130104` L10 = Besotted `+12%` Break DMG taken and attacking ally
  healed `640`.
- Technique `130107` = Besotted `2` turns + `50%` ATK AoE.
- Nectar Blitz `130108` = `350%` ATK over 3 hits `25/15/60`, target ATK `−19%`
  for 2 turns.
- E1 `+20` Energy / `+50%` Effect RES at battle start; E2 Skill dispels 1 debuff
  and grants `+30%` Effect RES 2t; E6 `+20%` Break Effect and `+20%` WBE.
- A1 healing bonus from Break Effect; A2 Ultimate advances Gallagher `100%`;
  A3 Nectar Blitz on Besotted also heals teammates.

### Fixed

- E6 only granted `+20%` Break Effect in the persistent stat layer; the `+20%`
  WBE was only passed as a per-hit `wbeBonus`. It now lives as a proper `wbe`
  buff, with the per-hit duplicate removed.
- Gallagher Basic/Nectar Blitz ignored `action.targetId`; they now use
  `manualTarget`, so UI/Auto-Battle target choice is honored.

### Remaining gaps

- A2 “advances action by 100%” is modeled as `grantExtraTurn`, not a pure AV
  advance, because an advance during Gallagher's own turn would be wiped by
  end-of-turn rebasing.
- Besotted is one shared buff id; reapplying from Technique/Ultimate refreshes
  the same state rather than tracking separate sources.
- The Talent heal uses Gallagher's Outgoing-Healing bonus and flat payload; raw
  does not specify whether the 640 is affected by the target's Incoming Healing.

### 2026-12-09 recheck

- A4 Organic Yeast now queues a real 100% Action Advance (`pendingAdvancePct`
  in-turn, `advance` out-of-turn) instead of an `EXTRA_TURN`; the next action
  still resolves as Nectar Blitz. Regression `gallagher.ts` 4/4.

## C48 — Argenti (Erudition/Physical) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `130201`, `130202`, `130203`,
`130204`, `130206`, `130207`, `130214`; ranks E1–E6; bonus
Piety/Generosity/Courage.

Engine: `src/core/kits/erudition.ts` (`argentiKit`). No dedicated regression
suite was found.

### Raw → engine

- Basic `130201` L10 = `140%` ATK; engine matches.
- Skill `130202` L10 = `120%` AoE.
- Ultimate `130203` costs `90`, L10 `160%` AoE. Enhanced `130214` costs `180`,
  `280%` AoE + six `95%` random hits.
- Talent `130204` L10 = `+3` Energy and one Apotheosis stack per enemy hit,
  CRIT Rate `+2.5%` per stack, cap `10` (E4 cap `12`).
- Technique `130207` = `80%` ATK AoE + `15` Energy at battle start.
- E1 Apotheosis also gives `+4%` CRIT DMG per stack; E2 3+ enemies → `+40%` ATK
  1t after Ultimate; E4 starts with 2 Apotheosis and cap +2; E6 Ultimate ignores
  `30%` DEF.
- A1 Piety `+1` Apotheosis at turn start; A2 Generosity `+2` Energy on enemy
  entry; A3 Courage `+15%` DMG to enemies at `≤50%` HP.

### Fixed

- Piety was applied both in `onStart` and in `onTurnStart`, giving Argenti one
  extra Apotheosis stack before his first turn. `onStart` now only seeds E4’s
  battle-start 2 stacks; Piety is applied at turn start.

### Remaining gaps

- Apotheosis CRIT Rate / E1 CRIT DMG buffs are refreshed at turn start; stacks
  gained mid-action do not retroactively change the current attack’s CRIT stats.
- Technique Daze (enemies not actively attacking before combat) is not modeled;
  only the battle-start AoE and Energy are applied.
- E2 is added after the Ultimate’s damage, so the Ultimate itself does not gain
  its own `+40%` ATK.

### 2026-12-09 recheck

- A2 Generosity was missing. Enemies entering combat now grant `2` Energy each
  at every wave start (including battle start). Regression `argenti.ts` 1/1
  (`energyStartFrac 0`, three enemies → 6 Energy).

## C49 — Ruan Mei (Harmony/Ice) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `130301`, `130302`, `130303`,
`130304`, `130306`, `130307`; ranks E1–E6; bonus Inert
Respiration/Days Wane/Candle Lights.

Engine: `src/core/kits/harmony.ts` (`ruanmeiKit`). Verification:
`ruanmei / skill` fixtures.

### Raw → engine

- Basic `130301` L10 = `140%` ATK.
- Skill `130302` L10 = ally DMG `+32%` and WBE `+50%` for 3 turns; A3 Candle
  Lights adds up to `+36%` from Break Effect over 120%.
- Ultimate `130303` L10 = Zone 2 turns, `+25%` All-Type RES PEN, Thanatoplum
  Rebloom on attacks; E6 adds 1 turn and `+200%` Talent Break multiplier.
- Talent `130304` L10 = teammates `+10%` SPD and ally Break deals `120%` of Ruan
  Mei Ice Break DMG.
- Technique `130307` auto-triggers the Skill for free and grants its Energy.
- E1 Zone → allies ignore 20% DEF; E2 allies `+40%` ATK vs Broken; E4 Break →
  Ruan Mei `+100%` Break Effect 3t.
- A1 all allies `+20%` Break Effect; A2 `+5` Energy at turn start; A3 Candle
  Lights as above.

### Fixed

- E1’s `20%` DEF ignore was attached to **enemy** buffs (`rm_e1` on targets),
  where `defMultiplier` never reads it. It is now an ally `defIgnore` buff while
  the Zone is active and is cleared with the Zone.
- Thanatoplum Rebloom now runs through a pre-recovery hook before
  `refillToughness`; a marked enemy stays Broken for that recovery attempt
  instead of restoring its Toughness bar, and the delayed action/Break DMG still
  resolves. `tests/regression/zone.ts` pins both the block and the next-turn
  recovery.

### Remaining gaps

- Overtone’s `rm_overtone_*` buffs expire on the ally turn clock while
  `ctx.overtoneTurns` ticks on Ruan Mei’s turn; the two can desync by one turn.
- Technique’s SU/DU-only weakness/Toughness clauses are intentionally not
  modeled.
- Zone removal on Ruan Mei’s death is handled only by normal buff expiry; there
  is no dedicated owner-death cleanup hook for `rm_field` / `rm_e1`.

### 2026-12-09 recheck

Probe: Skill applies Overtone DMG/WBE to all allies, Zone `+25%` All-Type RES
PEN for 2 turns (E6 3), A2 Days Wane `+5` Energy at her turn start, and the
owner-death hook removes the Zone/auras. No new mismatch.

## C50 — Aventurine (Preservation/Imaginary) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `130401`, `130402`, `130403`,
`130404`, `130406`, `130407`; ranks E1–E6; bonus Leverage/Hot Hand/Bingo!.

Engine: `src/core/kits/preservation.ts` (`aventurineKit`). Verification:
`aventurine / skill` fixtures.

### Raw → engine

- Basic `130401` scales from DEF and deals `140%` DEF; E2 reduces target All-RES
  `12%` for 3 turns.
- Skill `130402` L10 = shield `24%` DEF + `320` for 3 turns, repeated grants
  stack up to `200%` of the Skill shield.
- Ultimate `130403` L10 = random `1..7` Blind Bet, Unnerved `+15%` CRIT DMG taken
  for 3 turns, `270%` DEF Imaginary damage.
- Talent `130404` L10 = FW Effect RES `+50%`, `+1` Blind Bet on attacked FW
  allies (Aventurine gets an extra `+1`), 7 Blind Bet → 7 hits of `25%` DEF,
  Toughness `10/3` each, cap `10`.
- E1 Ult shields allies and gives FW `+20%` CRIT DMG; E4 FUA first gives
  `+40%` DEF 2t and `+3` hits; E6 `+50%` DMG per shielded teammate, cap `150%`.
- A1 Leverage: `+2%` CRIT per 100 DEF above 1600, cap `48%`; A2 Hot Hand
  battle-start shield; A3 Bingo `7.2%` DEF + `96` shield after Talent FUA.

### Fixed

- No code change required in this pass; multipliers, Blind Bet flow, FW
  stacking, E2/E4/E6, and A1/A2/A3 matched the raw data.

### Remaining gaps

- A1 Leverage is snapshotted at battle start from `eff(u).def`; later DEF buffs
  (Technique, Skill, E4) do not update the CRIT Rate share.
- Talent’s “resist Crowd Control” once every 2 turns is modeled only as FW
  Effect RES; no explicit CC immunity/cooldown state exists.
- E6 is refreshed on Aventurine’s turn start; shield gains/losses between turns
  do not immediately change the damage bonus.

### 2026-12-09 recheck

Probe: A2 Hot Hand shields all allies at battle start, Talent adds Blind Bet on
FW hits (extra when Aventurine is hit), 7 Blind Bet rolls the 7-hit DEF-scaled
FUA, A3 Bingo shields all + lowest, and E4 adds the 3 hits and `+40%` DEF. No
new mismatch.

## C51 — Dr. Ratio (The Hunt/Imaginary) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `130501`, `130502`, `130503`,
`130504`, `130506`, `130507`; ranks E1–E6; bonus Summation/Inference/Deduction.

Engine: `src/core/kits/hunt.ts` (`dr_ratioKit`). Verification:
`dr_ratio / eidolons` fixtures.

### Raw → engine

- Basic `130501` L10 = `140%` ATK.
- Skill `130502` L10 = `150%` ATK; Summation `+2.5%` CR / `+5%` CD per target
  debuff, cap 6; Inference 100% base chance `−10%` Effect RES 2t.
- Ultimate `130503` L10 = `240%` ATK, Wiseman’s Folly 2 triggers (E6 3).
- Talent `130504` L10 = Skill FUA chance `40% + 20%` per debuff, `270%` ATK FUA,
  random retarget if the original target dies.
- E1 Summation cap +4 and 4 battle-start stacks; E2 FUA per-debuff Additional
  `20%` ATK max 4; E4 FUA `+15` Energy; E6 Wiseman +1 and FUA `+50%`.
- A1 Summation; A2 Inference; A3 Deduction `+10%` per debuff at `≥3`, cap `50%`.

### Fixed

- `debuffCount` used a narrow stat allowlist, missing `debuff: true` states and
  negative `resAll` / `atkPct`. It now counts the explicit debuff flag plus the
  existing stat patterns, so Summation/Inference/E2/Deduction and Wiseman
  targeting see the full debuff count.

### Remaining gaps

- “Debuff” is still inferred from `buff.debuff` plus selected stat shapes; a
  future debuff that marks neither will be missed.
- Deduction is applied as a temporary `dmgAll` buff around each damage action,
  not as a permanent per-target conditional stat.
- Wiseman’s Folly consumes one charge per ally attack, but the engine does not
  model the exact “most recent Ultimate target” replacement ordering beyond the
  stored target id.

### 2026-12-09 recheck

- Wiseman's Folly charges were consumed per hit; a 3-hit ally Basic spent both
  charges and launched two FUAs. The hook now gates on `attackNo()`, so one
  attack = one charge/FUA. Regression `dr_ratio.ts` 2/2.

## C52 — Sparkle (Harmony/Quantum) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `1130601`, `1130602`,
`1130603`, `1130604`, `1130606`, `1130607`; ranks E1–E6; bonus
Almanac/Artificial Flower/Nocturne.

Engine: `src/core/kits/harmony.ts` (`sparkleKit`). Regression:
`tests/regression/sparkle.ts` (4/4).

### Raw → engine

- Basic `1130601` L10 = `140%` ATK; A1 Almanac adds `+10` Energy.
- Skill `1130602` L10 = target CRIT DMG `24%` of Sparkle CD + `45%` for 2t,
  advance `50%`; self does not advance.
- Ultimate `1130603` L10 = recover `6` SP (E4 `7`), overflow Mask cap `10`,
  Cipher 3t.
- Talent `1130604` L10 = max SP `+2` (E4 `+3`), Figment `+4%` DMG taken per
  consumed SP, 2t, cap 3.
- Technique `1130607` = `+3` SP / `+20` Energy.
- E1 Cipher `+40%` ATK and Sparkle `+15%` SPD; E2 Figment `−10%` DEF per stack;
  E4 Ult `+1` SP and max SP `+1`; E6 Skill CD `+30%` of Sparkle CD and spreads
  the CD boost to all Cipher allies.
- A2 Artificial Flower: 3+ SP in one turn makes the next Skill free; A3 Nocturne
  all allies `+45%` ATK and CD holders `+10%` RES PEN.

### Fixed

- E6’s Cipher spread checked the stale marker `cipher_dmg`; it now checks
  `sparkle_cipher`, so Skill CD bonus actually spreads to Cipher allies.
- Basic now uses `manualTarget` instead of always hitting the first enemy.

### Remaining gaps

- Figment is a shared enemy debuff refreshed by SP spends; the engine does not
  distinguish separate Figment instances from different skill/ult applications.
- E6’s Ult spread copies the Skill CD buff from one holder to Cipher allies, but
  the exact “single ally who benefits” choice when several holders exist is
  implementation-defined.
- Damage-taken Figment and E2 DEF reduction are stored as target debuffs, not as
  attacker-conditional Sparkle auras.

### 2026-12-09 recheck

Probe: Skill grants Dreamdiver CD + advance 50%, Ult restores 6 SP (E4 7) with
overflow Mask, Cipher on allies, Figment cap 3, A4 free-Skill flag, A2 Basic
+10 Energy, A6 Nocturne +45% ATK. No new mismatch.

## C53 — Black Swan (Nihility/Wind) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `1130701`, `1130702`,
`1130703`, `1130704`, `1130706`, `1130707`; ranks E1–E6; bonus Viscera’s
Disquiet/Goblet’s Dredges/Candleflame’s Portent.

Engine: `src/core/kits/nihility.ts` (`blackswanKit`). Regression:
`blackswan.ts` + DoT suites (26/26).

### Raw → engine

- Basic `1130701` L10 = `140%` ATK.
- Skill `1130702` L10 = `90%` primary/adjacent, 100% base chance DEF `−20.8%`
  for 3 turns.
- Ultimate `1130703` L10 = `120%` AoE, Epiphany `+25%` DMG taken, 2 turns;
  Arcana infliction gets a `50%` extra-stack chance and does not halve during
  Epiphany.
- Talent `1130704` L10 = Arcana `240%` ATK + `12%` per stack, cap 50, Wind DoT,
  ignores 20% DEF, adjacent splash at `180%` ATK.
- Technique `1130707` = 150% base chance, chained at 50% per success.
- E1 DoT-state RES `−25%` per corresponding element; E2 entering enemies get 30
  Arcana; E4 Epiphany `+20%` DMG taken and `+8` Energy on Arcana turn/kill; E6
  cap `+30`, teammate attacks 65% 1 Arcana, inflicts one extra stack.
- A1 Black Swan attacks → 65% 5 Arcana; A2/A3 DEF shred and EHR→DMG aura.

### Fixed

- E1 used a `vuln` increase, but raw says the corresponding RES is reduced.
  It now applies `resRed:<elem>` `25%`.
- Skill applied A1/Goblet Arcana/DEF shred to **all** living enemies; now only
  the primary and adjacent Blast targets.
- Arcana’s adjacent splash applied Wind DoT to every other enemy; now only the
  two adjacent enemies around the Arcana target.

### Remaining gaps

- Arcana is one DoT kind; “also considered Wind Shear/Bleed/Burn/Shock” is
  approximated in E1 only, not as synthetic DoT statuses for other checks.
- A2/E2 combat-entry Arcana and A6 EHR→DMG are applied only at battle start /
  onStart, not to later-wave enemies dynamically.
- E4’s “start of every turn” Energy is tied to an Arcana tick; an Epiphany target
  without Arcana does not grant it.

### 2026-12-09 recheck

- E6 "attacked by Black Swan's teammates" was rolling once per hit. A 3-hit
  ally Basic could roll three 65% Arcana inflictions. It is now gated on
  `attackNo()`, one roll per attack. Regression `blackswan.ts` 3/3.

## C54 — Acheron (Nihility/Thunder) — reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `130801`, `130802`, `130803`,
`130804`, `130806`, `130807`, `130814`, `130815`, `130816`, `130817`; ranks
E1–E6; bonus Red Oni/The Abyss/Thunder Core.

Engine: `src/core/kits/nihility.ts` (`acheronKit`). Verification:
`acheron / skill`, `acheron / eidolons`, `acheron / technique`.

### Raw → engine

- Basic `130801` L10 = `140%` ATK, +1 SD.
- Skill `130802` L10 = `160%` main / `60%` adjacent, 4 hits `10/10/10/70`,
  +1 SD, +1 CK.
- Ultimate `130803` = 3 Rainblade + Stygian Resurge; CK removal bursts,
  All-Type RES down during the Ult.
- Talent `130804` L10 = SD cap `9`; debuff infliction by any unit → +1 SD/CK;
  defeated enemy CK transfers to the most-stacked enemy.
- Technique `130807` = 200% ATK wave-start AoE, Toughness pierce; after Ult,
  +1 SD +1 CK.
- E1 `+18%` CRIT Rate vs debuffed; E2 `+1` SD/CK at turn start and lowers Abyss
  requirement; E4 enemies take `+8%` Ult DMG; E6 `+20%` Ult RES PEN, Basic/Skill
  count as Ult DMG and pierce Toughness.
- A1 Red Oni 5 SD/CK start; A2 The Abyss `115%/160%`; A3 Thunder Core.

### Fixed

- Crimson Knot transfer on enemy death was missing. `setCK` now mirrors stacks
  into `rt.achCk` and `onKill`/`onAllyKill` transfer them to the most-stacked
  living enemy.
- Quadrivalent Ascendance’s post-Ult `+1 SD +1 CK` was missing; added behind
  `ctx.achTech`.
- E6 Basic/Skill now carry `also: ['ult']` and `pierceRatio: 1`, matching
  “considered Ultimate DMG and reduce Toughness regardless of Weakness.”

### Remaining gaps

- E1 `+18%` CRIT Rate is flattened as always-on, not gated on the target being
  debuffed.
- A3 Thunder Core stack refresh/expiry uses a 3-turn buff; the dataset does not
  state the exact turn ownership.
- Technique’s overworld instant-kill / no-enemy clause is not modeled.

### 2026-12-09 recheck

- Talent `130804` hook received the **debuff source** in its `u` parameter and
  wrote Slashed Dream to that unit's runtime, so ally debuffs never fed Acheron
  (only enemies still received Crimson Knot). It now resolves Acheron via
  `unitOfKit`.
- The same talent is now gated on `attackAct()`, matching "once for every ability
  use": one multi-target debuff ability grants 1 SD / 1 CK, not one per enemy.
- Regression `acheron.ts` 2/2. This also changes Acheron team traces (SD builds
  correctly now); goldens re-recorded.

## C55 - Robin (Harmony/Physical) - reaudited 2026-12-04, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `130901`, `130902`, `130903`,
`130904`, `130906`, `130907`; ranks E1–E6; bonus Coloratura
Cadenza/Impromptu Flourish/Sequential Passage.

Engine: `src/core/kits/harmony.ts` (`robinKit`). Verification:
`robin` fixtures.

### Raw → engine

- Basic `130901` L10 = `140%` ATK, 3 hits `33/33/34`.
- Skill `130902` L10 = team DMG `+50%` for 3 turns, ticking on Robin.
- Ultimate `130903` L10 = Concerto, ATK `+22.8%` of Robin ATK + `200`, ally
  immediate actions, Additional DMG `120%` ATK with fixed `100%` CRIT / `150%`
  CRIT DMG, SPD-90 countdown.
- Talent `130904` L10 = team CRIT DMG `+20%`, Robin `+2` Energy per ally attack.
- Technique `130907` = `+5` Energy at each wave; A1 advance `25%`; A2 FUA CRIT
  DMG `+25%`; A3 Skill `+5` Energy.
- E1 Concerto RES PEN `24%`; E2 SPD `16%` and Talent +1 Energy; E4 CC dispel +
  Effect RES `50%`; E6 first 8 Additional DMG procs gain `+450%` CRIT DMG.

### Fixed
- Concerto now gives Robin `controlRes:1` (Crowd Control immunity); regression also pins one Additional DMG and one Talent Energy per ally attack, not per hit.

- Basic now uses `manualTarget` instead of always lowest-HP enemy.

### Remaining gaps

- Concerto Additional DMG uses the first hit’s target for a multi-target attack
  rather than a random enemy hit by that attack.
  to suppress.
- Technique’s overworld dimension/taunt behavior is not modeled; only the
  per-wave Energy is applied.

## C56 - Firefly (Destruction/Fire) - reaudited 2026-12-04, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `1131001`, `1131002`,
`1131003`, `1131004`, `1131006`, `1131007`, `1131008`, `1131009`; ranks
E1-E6; bonus Module alpha/beta/gamma.

Engine: `src/core/kits/destruction.ts` (`fireflyKit`). Verification:
`firefly` 8/8, `break-effect`.

Recheck 2026-12-08: raw-driven regression `jingliu.ts` 11/11; no new engine mismatch. The historical evidence block below predates the pulled auto-battle baseline.

### Raw -> engine

- Basic `1131001` L10 = `140%` ATK, +20 Energy.
- Skill `1131002` L10 = consume `40%` max HP, deal `200%` ATK, restore
  `60%` max Energy (65% at L15), advance next action `25%`.
- Ultimate `1131003` L10 = Complete Combustion: enhanced Basic/Skill,
  `+20%` Break DMG, SPD `+60`, countdown SPD `70`, +5 Energy.
- Talent `1131004` L10 = HP-scaled DMG reduction, `+30%` at low HP;
  dispel all debuffs when Energy reaches max.
- Enhanced Basic `1131008` L10 = `#1` ATK Fire DMG, heal `20%` max HP,
  no Energy.
- Enhanced Skill `1131009` L10 = main `#5 x BE + #1%`, adjacent
  `#6 x BE + #2%`, BE cap `360%`, heal `25%` max HP, Fire Weakness on
  primary and adjacent for 2 turns.
- Technique `1131007` = wave-start Fire Weakness for 2 turns + `200%` ATK AoE.
- E1 Enhanced Skill free and ignores `15%` DEF; E2 extra turn on CC
  kill/break; E4 `+50%` Effect RES in CC; E6 `+50%` WBE, `+20%` Fire RES PEN.
- Modules: alpha `+25%` BE in CC + countdown delay; beta Super Break vs
  broken; gamma BE from ATK above 1800.

### Fixed

- Enhanced Skill applied Fire Weakness to every living enemy. Now only the
  primary and its adjacent enemies, matching Blast.
- `ccAttack` applied adjacent damage to every non-primary enemy. Now only
  the primary and immediate neighbours.
- E1 `15%` DEF ignore was attached to enemy targets, where the damage
  pipeline does not read it. Moved to Firefly's attacker buff for the attack.
- Module alpha countdown delay on a CC-state Weakness Break was missing.
  Added `10%` delay, capped at 3 per Complete Combustion.
- Normal Skill's 25% next-action advance uses `pendingAdvancePct`; the old
  same-turn AV write was already corrected. Regression pins HP cost 40%,
  Energy 60% and advance 25%.

### Remaining gaps

- E2 extra-turn gate is approximated with a per-turn flag; nested extra-turn
  and kill-vs-break source ordering are not independently tracked.
- Technique overworld behaviour is not modeled; only wave-start Weakness and
  AoE damage are applied.
## C57 - Misha (Destruction/Ice) - reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `131201`, `131202`, `131203`,
`131204`, `131206`, `131207`; ranks E1-E6; bonus Release, Interlock,
Transmission.

Engine: `src/core/kits/destruction.ts` (`mishaKit`), `src/core/battle.ts`
(level caps), and `ResourceSystem` -> `mishaOnSpSpend`. Fixtures:
`verification/characters/misha/*.json`; goldens refreshed.

### Raw -> engine

- Basic `131201`: `100%` at L6, `140%` at L10.
- Skill `131202`: primary `200%`, adjacent `80%`, and `+1` next-Ultimate hit.
- Ultimate `131203`: 3 base hits; each hit `60%` at L10; 20% base Freeze;
  Frozen Additional DMG `30%` ATK; cap 10 hits.
- Talent `131204`: every ally SP spend gives `+1` next-Ultimate hit and
  `2` Energy at L10.
- E1 adds `+1` hit per living enemy (max `+5`); E2 rolls DEF `-16%` before each
  hit; E4 adds `+0.06` to each Ultimate hit multiplier; E6 gives `+30%` DMG
  until turn end and refunds 1 SP on the next Skill.
- Bonus: Release `+80%` first-hit Freeze chance; Interlock `+60%` EHR during
  the Ultimate; Transmission `+30%` CRIT DMG against Frozen targets.

### Fixed

- Skill Blast was hitting every living enemy. It now hits the primary and only
  its two positional neighbours; the A3 per-target CRIT DMG gate is preserved.
- E4 was implemented as `x1.06`; raw increases the multiplier by 6 percentage
  points, so it is now `+0.06` (`0.648 -> 0.708`).
- Verification annotations were corrected: Basic L10 is `140%` (not a 100%
  ceiling), Skill `#3` is an Ultimate hit (not a Skill Point), Ultimate `#1`
  is the base hit count (not `300%`), and Talent L10 Energy is `2` (not `1`).
- Added `misha` level caps: Basic 10, Skill/Ultimate/Talent 15.
- Verified the existing ally-SP hook: 5 SP spends in the fixture now produce
  the correct +5 talent hits and `+2` Energy each; fixture energy is `249`.
- Split E1 verification by fixture because E6's SP refund changes the rotation:
  e0 `10`, e1 `16`, e2-e5 `18`, e6 `27` random hits.

### Evidence

- `npm run verify -- misha`: `ALL SPECS PASSED`, 63 rows, `PASS 63 FAIL 0
  DIVERGED 0 DEVIATIONS 0`.
- `npx tsc --noEmit`: clean.

### Remaining gaps

- Technique overworld Dream Prison and the "only one Dimension Effect" limit
  are not modeled; only the next-Ultimate `+2` hits are applied.
- E1's fixture hit totals depend on the rotation/RNG (documented per rung),
  not on a closed-form hit count.

### 2026-12-09 recheck

Probe: Skill is a 3-target Blast primary/adjacent, next-Ultimate hit +1, Ult
base 3 hits + extras (cap 10), E1 +1 hit per enemy (cap +5), E4 +6 percentage
points, E6 +30% DMG / free next Skill, A2 +60% EHR during the Ult. No new
mismatch.

## C58 - Sunday (Harmony/Imaginary) - reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `131301`, `131302`, `131303`,
`131304`, `131306`, `131307`; ranks E1-E6; bonus Rest Day's Longing, Exalted
Sweep, Haven in Palm.

Engine: `src/core/kits/harmony.ts` (`sundayKit`), `src/core/battle.ts`
(level caps). Verification: `npm run verify -- sunday` 51/51; regression:
`tests/regression/sunday.ts` (5/5).

### Raw -> engine

- Skill `131302`: target + summon immediate action, `+30%` DMG (`+50%` with a
  summon) for 2 turns; Harmony-path targets do not get the immediate action.
- Ultimate `131303`: restores `20%` of the target's Max Energy (min `40`),
  applies The Beatified to the latest target + summon for 3 source-ticked turns,
  CRIT DMG `30% of Sunday's CD + 12%` at L10.
- Talent `131304`: Skill grants `+20%` CRIT Rate for 3 turns; E6 makes it
  stackable to 3 and adds one turn, with CR overflow converted to CRIT DMG at
  `2%` per `1%` over 100%.
- E1 `16%/40%` DEF ignore for target/summon; E2 first-Ult `+2 SP` and Beatified
  `+30%` DMG; E4 `+8` Energy at turn start; E6 also applies Talent on Ultimate.
- A2 `+25` Energy at battle start; A3 Skill dispels one debuff; Technique makes
  the first ally-target ability grant `+50%` DMG for 2 turns.

### Fixed

- Skill/Ult/Basic target selection now honors the action target, then declared
  main DPS, then damage-oriented Paths before raw ATK. This prevents a
  high-ATK Preservation tank from stealing Sunday's buff from DHIL.
- Ultimate energy now goes through `sim.gainEnergyFlat`, so it emits
  `ENERGY_GAIN` instead of silently mutating `t.energy`.
- Added Sunday level caps: Basic 10, Skill/Ultimate/Talent 15.
- Regression now pins E6 stack cap 3 and the CR-overflow-to-CRIT-DMG conversion.

### Remaining gaps

- Technique-specific overworld behavior is not modeled; only the first
  ally-target ability buff is applied.
- The `sunday_cr2cd` overflow buff refreshes on reapplication; it does not
  independently track separate overflow sources beyond the live CR value.

### 2026-12-09 recheck

Probe: Skill buffs target + summon, advances non-Harmony targets, dispels 1,
recovers 1 SP on a Beatified target; Ult restores max(40, 20% max Energy),
Beatified `critDmg` for 3 source-ticked turns; E2 first-Ult +2 SP and +30%
Beatified DMG; E4 +8 Energy; E6 Talent on Ult + CR overflow → CD. No new
mismatch.

## C59 - Jade (Erudition/Quantum) - reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `131401`, `131402`, `131403`,
`131404`, `131406`, `131407`; ranks E1-E6; bonus Reverse Repo, Collateral
Ticket, Asset Forfeiture.

Engine: `src/core/kits/erudition.ts` (`jadeKit`), `src/core/battle.ts`
(level caps). Regression: `tests/regression/hp-semantics.ts` covers the Debt
Collector HP cost hook; `npm run verify -- jade` remains affected by the pulled
baseline's stale auto-action/energy fixtures.

### Raw -> engine

- Basic `131401`: Blast main + adjacent.
- Skill `131402`: designates the Debt Collector, SPD +30, 3 turns; the
  Collector consumes 2% Max HP per attack and triggers one Quantum Additional
  DMG per enemy target hit.
- Talent `131404`: Charge `+1` per enemy target hit; at 8, launch the 5-hit AoE
  FUA and gain 5 Pawned Asset.
- Ultimate `131403`: AoE, enhances the next 2 Talent FUAs; enhanced FUA uses
  the `10/10/10/10/60` split.
- E1 `+32%` FUA and +2/+1 Charge at 1/2 targets hit; E2 CRIT Rate at 15 Pawn;
  E4 12% DEF ignore; E6 Quantum RES PEN while a Collector exists.

### Fixed

- Charge and Acquisition Surety now use **actual distinct targets hit**, not
  `livingEnemiesOf()` or the old `fua/ult = all enemies` proxy.
- Basic Charge uses the real Blast target count (primary + adjacent), and
  enhanced Talent FUA uses the correct `10/10/10/10/60` split.
- Debt Collector is cleared when the Collector or Jade dies; no orphan SPD buff
  or permanently blocked Skill.
- Skill target selection honors the action target, then declared main DPS, then
  damage-oriented Paths.
- Added Jade caps: Basic 10, Skill/Ultimate/Talent 15.

### Remaining gaps

- Jade's `verify` fixture values predate the pulled auto-battle changes (`8`
  skills, `2` Ultimates, extra Collector turns); the stale requirement rows are
  not yet re-baselined. The generic post-Ult `+5 Energy` event is also absent in
  the pulled fixture state and remains to be reconciled.

### 2026-12-09 recheck

Probe: Skill designates the Debt Collector (SPD `+30`), a Collector attack pays
`2%` Max HP, adds one Acquisition Surety instance and `+1` Charge; Charge 8
rolls the Talent FUA and `+5` Pawned Asset. No new mismatch. The stale `verify
jade` auto-action/energy rows remain a fixture-baseline issue, not a kit rule.

## C60 - Boothill (The Hunt/Physical) - reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `131501`, `131502`, `131503`,
`131504`, `131506`, `131507`, `131508`; ranks E1-E6; bonus Ghost Load, Above
Snakes, Point Blank.

Engine: `src/core/kits/hunt.ts` (`boothillKit`), `src/core/battle.ts`
(level caps). Regression: `aggro` 10/10, `state-clauses` 11/11; `verify
boothill` is affected by the pulled baseline's stale action/energy fixtures.

### Raw -> engine

- Basic `131501`: 2 hits `30/70`; Enhanced Basic `131508`: 6 hits, target
  locked to the Standoff enemy, no SP recovery.
- Skill `131502`: Standoff, Taunt, +15% DMG taken by the target, +15% taken by
  Boothill from that target, 2 turns, no Energy, Extra Turn.
- Talent `131504`: Pocket Trickshot increases Enhanced Basic Toughness damage;
  broken targets take 20/20/60 Break DMG shares; E6 adds 40% main and 70%
  adjacent.
- Ultimate `131503`: Physical Weakness 2t, 2 hits `20/80`, delay 40%.
- E1: +1 Trick at start and 16% DEF ignore on Boothill's damage.
- E2: Trick in Standoff → +1 SP, +30% BE 2t, once per turn.
- E4: Standoff target +12% vuln and Boothill's stance offset.
- A2 Above Snakes: 30% mitigation from non-Standoff sources.
- A6 Ghost Load: CR/CD from Break Effect, capped 30%/150%.
- Technique: first Skill applies Physical Weakness 2t.

### Fixed

- E1 DEF ignore was attached to the enemy target, where the damage pipeline
  cannot read it. It is now an attacker-side `bh_e1` buff on Boothill.
- Normal Basic now honors `action.targetId`; it no longer always hits
  `enemies[0]`.
- Added Boothill level caps: Basic 10, Skill/Ultimate/Talent 15.

### Remaining gaps

- Standoff vulnerability and the stance/Above Snakes mitigation are still
  global buffs; the engine lacks source-conditional `vuln`/`mitigation` gates,
  so damage from non-Standoff enemies and allies is only approximated.
- Talent Break DMG ignores the raw `16x base Toughness` cap because
  `computeBreakDamage` has no per-call Max-Toughness override.
- `verify boothill` action counts remain stale after the pulled auto-battle
  changes; targeted aggro/state regressions pass.

### 2026-12-09 recheck

Probe: Skill enters Standoff (target `+30%` DMG taken, Boothill `+15%` from that
target), Enhanced Basic lands 6 hits, and the `Pocket Trickshot`/Ghost Load
state is present. No new mismatch; the source-conditional mitigation remains
the documented approximation.

## C61 - Rappa (Erudition/Imaginary) - reaudited 2026-12-04, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `131701`, `131702`, `131703`,
`131704`, `131706`, `131707`, `131708`, `131710`, `131712`, `131718`; ranks
E1-E6; bonus Sky High, Sea Echo, Withered Leaf.

Engine: `src/core/kits/erudition.ts` (`rappaKit`), `src/core/progression.ts`,
`src/core/battle.ts` (level caps). Regression: `rappa.ts` 5/5. `verify rappa`
remains stale after the pulled auto-battle changes.

### Raw -> engine

- Skill `131702`: AoE, 2 hits `50/50`.
- Ultimate `131703`: Sealform, WBE `50%`, BE `30%`, 3 Chroma Ink, immediate
  Extra Turn; Enhanced Basic consumes Ink and exiting grants E1 `+20 Energy`.
- Enhanced Basic `131718`: first two hits main+adjacent, third hit all enemies;
  E2 boosts primary Toughness of the first two Enhanced Basics by 50%.
- Talent `131704`: Charge on breaks, 3rd Petalblade hit converts Charge into
  ignore-weakness Break DMG; E6 adds 5 Charge at start and after the 3rd hit.
- Technique: 30 ignore-weakness Toughness and 200% Imaginary Break DMG.

### Fixed

- Enhanced Basic Rappa base array now matches raw `131718` (`60% -> 132%`),
  replacing the inflated `150% -> 330%` ladder.
- Enhanced Basic and normal Basic now honor `action.targetId` instead of always
  selecting the lowest-HP enemy.
- E2 primary-Toughness boost is now limited to the first two Enhanced Basics of
  each Sealform and uses the raw `+50%` (30 -> 45), not a permanent `+10`.
- Enhanced Basic now models the raw 3-hit shape: two main+adjacent hits followed
  by an all-enemy third hit, with separate Toughness events and `5+5+10` Energy.
- Added Rappa level caps: Basic 10, Skill/Ultimate/Talent 15.

### Remaining gaps

- A2 Sea Echo checks the target's broken state before the hit; break-on-hit
  ordering is not independently verified.
- `verify rappa` action/damage rows predate the pulled auto-battle changes and
  were not blindly re-baselined.

## C62 - The Dahlia (Nihility/Fire) - reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `132101`, `132102`, `132103`,
`132104`, `132106`, `132107`; ranks E1-E6; bonus Yet Another Funeral /
Lament, Lost Soul / Outgrow the Old, Espouse the New.

Engine: `src/core/kits/nihility.ts` (`the_dahliaKit`), `src/core/battle.ts`
(level caps). Focused checks: `tests/regression/ally-mechanics-reaudit.ts`
(C62.*).

### Raw -> engine

- Basic `132101`: 140% ATK Fire, single target.
- Skill `132102`: Zone 3 turns, WBE +50%, 2 hits `50/50` Blast.
- Ultimate `132103`: Wilt (DEF -23%, both partners' Weakness types) for 4
  turns, 360% ATK distributed evenly, Toughness also distributed.
- Talent `132104`: 35 Energy at combat start, Dance Partner = highest-BE
  teammate; partner attacking a Broken enemy converts Toughness into Super
  Break; the other partner's attack triggers a 5-instance (E4 +5) random Fire
  FUA, once per turn.
- E1: Super Break conversion for all allies, partner +40%; partner attacks
  deal 25% Max Toughness (10-300) once per enemy until a killing blow.
- E2: enemies All-Type RES -20%, Wilt on entry.
- E4: FUA +5 instances; after FUA all enemies take +12% DMG for 2 turns.
- E6: Dance Partners +150% Break Effect; FUA advances both partners 20%.

### Fixed

- E1's 25% Max-Toughness drain was gated on the target already being Broken
  and only fired for the teammate partner. It now fires for both Dance
  Partners on any attacked enemy, once per enemy until a killing blow.
- E1's partner boost is now a multiplicative +40% on the Super Break
  multiplier instead of an absolute +0.4.
- E6's +150% Break Effect now lands on both Dance Partners (previously the
  teammate only).
- The Dance Partner is now re-picked (highest-BE living teammate, with the E6
  buff) when the current partner dies; the Skill Zone is dispelled when The
  Dahlia herself dies.
- Added level caps: Basic 10, Skill/Ultimate/Talent 15.

### Remaining gaps

- The Technique's "combat-triggering Toughness Reduction converts into one
  60% Super Break" clause is not modeled; the Technique only deploys the
  Zone.
- Zone duration is tracked in `rt.dahlZone` while the visible `dahl_zone`
  buffs are permanent; any path that removes the buffs without the counter
  (or vice versa) can desync them.
- `verify the_dahlia` still reports `dahl_energy_sum` 173 vs 163. The audit
  edits do not touch Energy generation, so this row is a stale baseline from
  the pulled auto-battle changes (`ca62619`), not re-baselined here.

## C63 - The Herta (Erudition/Ice) - reaudited 2026-12-04

Raw sections: `hsr-data/characters.json` skills `140101`, `140102`, `140103`,
`140104`, `140106`, `140107`, `140109`; ranks E1-E6; bonus Aloofly Honest /
Message From Beyond the Veil / Starved Landscape of Vacua.

Engine: `src/core/kits/erudition.ts` (`theHertaKit`), `src/core/battle.ts`
(level caps). Focused checks: C63.* in `ally-mechanics-reaudit.ts`;
`verify the_herta` 51/51 requirement rows.

### Raw -> engine

- Basic `140101`: 140% ATK Ice, single target.
- Skill `140102`: Blast, three waves of main + adjacent, +1 Interpretation on
  the designated enemy.
- Enhanced Skill `140109`: consumes 1 Inspiration, same three Blast waves,
  then a final AoE whose multiplier grows by 10%/5% (4%/2% per stack without
  2+ Erudition) per Interpretation stack.
- Ultimate `140103`: rearranges Interpretation numbers (elites first), AoE
  250% ATK +1% per Answer stack + E6 140/250/400%, self ATK +100% for 3
  turns, +1 Inspiration, immediate Extra Turn.
- Talent `140104`: +1 Interpretation on entry, +25 stacks on wave start
  (elite-first), reset primary to 1 (E1: 15) after Enhanced Skill, transfer
  on death.
- A1: +1 Interpretation on a hit target and 3 fixed Energy per target hit
  (cap 5); at 42 effective stacks, +50% Ice DMG.
- A2 (Message): 2+ Erudition -> +80% ally CRIT DMG, A1 counts >=3 targets,
  extra stacks to the highest-Interpretation target.
- A6: +1 Answer per Interpretation inflicted (cap 99); Ultimate +1% per
  stack.

### Fixed

- Skill and Enhanced Skill were hitting every living enemy. Both are Blast
  (`type_name: Blast`) and now resolve three main+adjacent waves via
  `hitBlast`; the Enhanced Skill still ends with a true all-enemy AoE.
- The Ultimate now actually rearranges Interpretation stacks, giving the
  highest counts to Elite/Boss targets.
- E1's "top Interpretation among primary + adjacent" no longer counts
  non-adjacent enemies.
- Added level caps: Basic 10, Skill/Ultimate/Talent 15.

### Remaining gaps

- A1 applies +1 Interpretation only to the first target of an attack (the
  per-attack guard in `onAfterAttack`), while its Energy grant counts up to 5
  hit targets. Per-target stack application for AoE allies is not modeled.
- `Message From Beyond the Veil` extra stacks are applied after the attack and
  choose the live highest-stack target, not strictly "among the hit targets".
- Interpretation transfer on death picks a random Elite when several exist
  instead of the highest-vulnerability/deterministic rule.

## C64 - Aglaea (Remembrance/Lightning) - reaudited 2026-12-04, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140201`, `140202`, `140203`,
`140204`, `140206`, `140207`, `140208`, `140209`; memosprite `1140201`,
`1140203`, `1140205`, `1140206`; ranks E1-E6; bonus The Myopic's Doom /
Last Thread of Fate / The Speeding Sol.

Engine: `src/core/kits/remembrance.ts` (`aglaeaKit`). `verify aglaea` 61/61;
`tests/regression/aglaea.ts` 14/14.

### Raw -> engine

- Basic `140201`: 3 hits `20/20/60`.
- Skill `140202`: heals Garmentmaker by 25-62.5% of its Max HP; summons it when
  absent and grants an immediate action.
- Ultimate `140203`: summons/restores Garmentmaker, Supreme Stance, SPD boost
  per stack (10-17.5%), SPD-100 countdown, immediate action.
- Enhanced Basic `140208`: joint Blast, Aglaea 4x25% + Garmentmaker 1 hit,
  no SP recovery.
- Talent `140204`: GM SPD = 35% of Aglaea SPD, Max HP = 44-77% + 180-990,
  Seam Stitch Additional DMG 12-39% ATK.
- Memosprite talents: SPD +44-63.8 per stitched hit (6 stacks, E4 7),
  +100% action advance on summon, +20 Energy on disappear.
- E1: stitched target takes +15% DMG and gives +20 Energy on hit.
- E2: 14% DEF ignore, 3 stacks, reset when another unit acts.
- E4: SPD-stack cap +1, Aglaea's attacks also grant GM a stack.
- E6: Lightning RES PEN +20% in Supreme; Joint ATK +10/30/60% at
  SPD >160/240/320.

### Fixed

- Seam Stitch Additional DMG now fires **once per attack**, not once per hit,
  and only from Aglaea's attacks (GM's Thorned Snare is not an Aglaea attack).
- E1 `+20 Energy` fires once per attacker's attack, not per hit.
- E4 GM SPD stack fires once per Aglaea attack, not per hit.
- Garmentmaker dying from enemy damage now ends Supreme Stance immediately,
  retains at most one SPD stack, grants the +20 Energy disappear refund and
  clears the Supreme countdown.
- Normal Basic now honors `action.targetId` instead of always hitting the
  lowest-HP enemy.

### Remaining gaps

- E2 stacks are applied only on attacks; the raw condition is "when Aglaea or
  Garmentmaker takes action", so a pure Skill (heal) does not add a stack.
- Supreme Stance uses the generic extra-turn + countdown model; the countdown's
  own SPD-100 lane is approximated through `scheduleCountdown`.
- Retention of one SPD stack (A2) is tracked on Aglaea's runtime and reapplied
  on re-summon, but there is no separate per-GM stack entity for traces/logs.

## C65 - Tribbie (Harmony/Quantum) - reaudited 2026-12-04, rechecked 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140301`, `140302`, `140303`,
`140304`, `140306`, `140307`; ranks E1-E6; bonus Lamb Outside the Wall... /
Glass Ball with Wings! / Pebble at Crossroads?.

Engine: `src/core/kits/harmony.ts` (`tribbieKit`). `verify tribbie`
requirement rows are partially stale after the pulled auto-battle changes;
`tests/regression/tribbie.ts` 4/4.

### Raw -> engine

- Basic `140301`: Blast, 42% Max HP main / 21% adjacent.
- Skill `140302`: Numinosity 3 turns, allies All-Type RES PEN 30%.
- Ultimate `140303`: Zone 2 turns, 37.5% Max HP AoE, enemies take +37.5% DMG;
  after any ally attacks, one Quantum Additional DMG per target hit at 15% Max
  HP to the highest-HP hit target.
- Talent `140304`: after another ally's Ultimate -> AoE FUA, once per
  character, reset by Tribbie's Ultimate.
- A1: after FUA, Tribbie +72% DMG for 3 turns, 3 stacks.
- A2: while Zone, Tribbie Max HP +9% of the sum of ally Max HP.
- A6: +30 Energy at battle start; 1.5 Energy per target hit by other allies.
- E1: 24% True DMG to targets that took Zone Additional DMG.
- E2: Zone Additional DMG x1.2 and one extra instance.
- E4: allies ignore 18% DEF during Numinosity.
- E6: Talent FUA after her own Ultimate, FUA DMG +729%.

### Fixed

- Basic now honors `action.targetId` instead of always hitting the lowest-HP
  enemy.
- The Zone Max-HP buff is labeled `Glass Ball with Wings!` (it was carrying
  the A1 name).
- Regression pins Zone Additional DMG to one instance per target hit (two with
  E2) and the Talent FUA once-per-character gate.

### Remaining gaps

- E1 True DMG is computed as 24% of each hit that lands on the Zone-marked
  target, not 24% of the whole attack's total DMG.
- Zone Additional DMG fires during the hit that adds the target and picks the
  highest-HP target "so far"; the raw resolves it after the attack over all
  hit targets.
- A6 Energy dedups per distinct target per attack, while the raw wording is
  "for each target hit".
- `verify tribbie` has 10 stale action/energy/state rows (skill cast count
  5 vs 4, Ultimate 9 vs 6 hits, 305 vs 272.5 Energy) from the pulled
  auto-battle baseline; not re-baselined here.

## C66 - Mydei (Destruction/Imaginary) - reaudited 2026-12-04, rechecked 2026-12-08
Second pass on 2026-12-08 followed the mandatory protocol: raw params for all skills and
ranks, E0/E2/E4/E6 probes, HP/dispel/A1/lifetime, energy and action-advance edges.

Raw sections: `hsr-data/characters.json` skills `140401`, `140402`, `140403`,
`140404`, `140407`, `140409`, `140411`; ranks E1-E6; bonus Earth and Water /
Thirty Tyrants / Bloodied Chiton.

Engine: `src/core/kits/destruction.ts` (`mydeiKit`), `src/core/battle.ts`
(level caps). `verify mydei` 48/48 requirement rows.

### Raw -> engine

- Basic `140401`: 70% Max HP Imaginary.
- Skill `140402`: free, costs 50% current HP, Blast `112.5% / 62.5%` Max HP.
- Kingslayer `140409`: free, costs 35% current HP, Blast `137.5% / 82.5%`,
  auto-used at the start of every Vendetta turn.
- Ult `140403`: heals 22.5% Max HP, +20 Charge, Blast `192% / 120%`, Taunt
  the target and adjacent for 2 turns; next Godslayer prioritizes the
  designated target.
- Talent `140404`: 1 Charge per 1% HP lost (cap 200); 100 -> Vendetta (heal
  25% at L10, Advance 100%, Max HP +50%, DEF 0); 150 Charge in Vendetta -> extra
  Godslayer (2x50% hits, E1 all enemies +30% primary).
- A1 Earth and Water: a killing blow during Vendetta does **not** exit Vendetta
  (bonus ability overrides the base Talent line), restores 50% current Max HP, clears
  Charge; 3 times per battle.
- A2 Thirty Tyrants: Crowd Control immunity in Vendetta.
- A3 Bloodied Chiton: per 100 Max HP over 4000 -> CRIT Rate +1.2%, Charge
  from enemy DMG +2.5%, Incoming Healing +0.75% (cap 4000 excess).
- E2: 15% DEF ignore in Vendetta; 40% of healing converts to Charge (tally
  40, reset after any unit acts).
- E4: +30% CRIT DMG in Vendetta, heal 10% Max HP after enemy attacks.
- E6: enter Vendetta at battle start; Godslayer threshold 100.

### Fixed

- A1 now follows the bonus ability, which overrides the base Talent line: on a
  killing blow Mydei clears Charge, **keeps Vendetta** (so the Max-HP/DEF buff and
  E2 DEF-ignore stay), restores 50% current Max HP, with 3 triggers per battle.
- Skill `140402` and Enhanced Skill `140409` restore the raw flat **30 Energy**
  (`sp_base`); previously the HP cost (thousands of HP) was used as the Energy
  gain, which refilled most of the Ultimate gauge.
- Vendetta's `defPct: -1` made the engine classify the stance as a debuff, so
  allied dispels could remove `mydei_vend` and drop the +50% Max HP mid-fight.
  It is now an explicit buff.
- Entering Vendetta before the unit's `ACTION_START` no longer queues a second
  consecutive turn: the current turn is already the AV-0 action the advance
  applies to.
- The next Godslayer now attacks the enemy designated by the latest Ultimate
  instead of always the lowest-HP enemy.
- Godslayer now locks Charge accumulation for its resolution and reads the raw
  `skill_en2_a3` threshold (E6 keeps the 100-point override).
- Added level caps: Basic 10, Skill/Ultimate/Talent 15.

### Remaining gaps

- Taunt on adjacent targets follows roster-index adjacency, not the enemy
  formation's actual neighbour model.

## Gap-closure pass - 2026-12-04

Closed the concrete gaps that had a direct engine fix:

- C36 DHIL: A6 is now a real target-conditional `critDmgVsWeak:Imaginary`
  bonus instead of always-on CRIT DMG. E2 and any own-turn 100% advance now
  defer to `pendingAdvancePct` and land on the next action after AV rebase.
- C42 Yunli E6 no longer triggers on an action-locked enemy turn that is
  skipped before an ability is used.
- C46 Fugue: E2 now advances Fugue herself too (deferred to her next action).
  Foxian Prayer and Torrid Scorch are removed together when either expires.
- C49 Ruan Mei: death now removes the Zone, E1 DEF ignore, Talent SPD, A2 BE,
  and E2 ATK auras.
- C53 Black Swan: E4 start-of-turn Energy now fires for any Epiphany target,
  not only on an Arcana tick. A4/E2 entry effects re-apply to enemies in later
  waves.
- C54 Acheron: E1 is now `critRateVsDebuffed`, real conditional CRIT Rate.
- C56 Firefly: Enhanced Skill Blast no longer hits every living enemy; E1 DEF
  ignore sits on the attacker; Module alpha countdown delay is implemented;
  the 25% next-action advance is deferred and lands after AV rebase.

### Remaining structural gaps

These need a broader model change or the raw text is ambiguous; they stay
documented rather than silently approximated further:

- Dynamic Break-Effect-to-DMG/stat conversions: Xueyi A1, Lingsha A1.
- Attacker-conditional stats not yet generalized: Aventurine A1 snapshot,
  Dr. Ratio Deduction model, Sparkle target-side auras.
- Buff duration ownership: Huohuo Tailwind same-turn tick, Ruan Mei Overtone
  source/holder desync.
- Ambiguous raw ordering: Hanya Sanction same attack, Moze/Argenti E4/E2
  self-buff timing, March 7th enhanced-hit roll model.
- Multi-instance/source fidelity: Sparkle Figment instances, Fugue Besotted
  shared source, Black Swan synthetic DoT statuses.
- System not present: ally CC immunity (Robin Concerto), overworld-only
  Technique clauses, SU/DU-only clauses, Aventurine CC cooldown.

## C76 - Cyrene (Remembrance/Ice) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `141501`, `141502`, `141503`,
`141504`, `141506`, `141507`, `141508`, `141514`; ranks E1-E6; bonus Child of
Remembrance/Ripples Across Time/Causality in Trichotomy; Demiurge memosprite.
Engine: `src/core/kits/remembrance.ts` (`cyreneKit`). Regression: `cyrene.ts` 4/4.

### Fixed

- Recollection was clamped to the 24-point activation cap. Raw allows an
  absolute maximum of 27 (3 overflow points), so `cyRec` now caps at 27 while
  activation still checks 24 (12 during Ripples).

### Verified in this pass

- Basic `141501` gains Recollection and scales from Max HP.
- Skill `141502` Zone percentage/turns and Recollection gain.
- Ultimate `141503` once-per-battle check, Demiurge summon, Ripples entry and
  the enhanced Basic single + all-enemy hits.
- Talent `141504` Future distribution/consumption, 24-point activation and
  12-point Ripples activation.

### Remaining gaps

- Full E0/E1/E2/E4/E6, multi-wave, Demiurge bounce/E4 stacks, Ode to Ego
  distinct-consumer scaling, and ally interaction matrix still need the full
  protocol pass.
- `NO_ODE` excludes Tribbie/Cipher by an earlier user decision, not by raw text.

## C72 - Hysilens (Nihility/Physical) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `141001`, `141002`, `141003`,
`141004`, `141006`, `141007`; ranks E1-E6; bonus Gladius/Bubble/Fiddle.
Engine: `src/core/kits/nihility.ts` (`hysilensKit`). Regression: `hysilens.ts` 3/3.

### Fixed

- Maelstrom Rhapsody ATK-down used the outgoing-DMG `weaken` stat. Raw 141003
  #6 is a flat enemy ATK reduction, so it now applies `atkPct: -15%`.

### Remaining gaps

- Full E0/E1/E2/E4/E6 and DoT/Zone trigger matrix (8/12 triggers, DoT detonation,
  every DoT type) still needs the full protocol pass.

## C74 - Evernight (Remembrance/Ice) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `141301`, `141302`, `141303`,
`141304`, `141306`, `141307`; ranks E1-E6; bonus Dark the Night/Rouse the
Flame/Kindle the Morn; memosprite Evey `1141301`, `1141303`, `1141305`,
`1141306`, `1141307`.
Engine: `src/core/kits/remembrance.ts` (`evernightKit`). Regression:
`evernight.ts` 3/3.

### Fixed

- Evey was not marked Crowd Control immune (memosprite Talent Solitude).
- Darkest Riddle did not grant Evernight/Evey CC immunity; both now carry
  `controlRes:1` while the state is active.

### Remaining gaps

- Full E0/E1/E2/E4/E6, Memoria/HP-loss triggers, Darkest Riddle charge lifecycle,
  Dream damage per Memoria and Skill/Ultimate interactions still need the full
  protocol matrix.

## C69 - Castorice (Remembrance/Quantum) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140701`, `140702`, `140703`,
`140704`, `140706`, `140707`, `140709`; ranks E1-E6; bonus Contained Dark
Tide/Inverted Torch/Where the West Wind Dwells; memosprite Netherwing
`1140701`, `1140702`, `1140703`, `1140705`, `1140706`, `1140712`.
Engine: `src/core/kits/remembrance.ts` (`castoriceKit`). Regression:
`castorice.ts` 1/1.

### Fixed

- E1 low-HP multiplier was applied to the normal Skill "Silence, Wraithfly's
  Caress". Raw E1 lists only Boneclaw, Claw, Breath and Wings, so the normal
  Skill no longer receives the 1.2/1.4 multiplier.

### Remaining gaps

- Full E0/E1/E2/E4/E6, Newbud cap/overflow, Mooncocoon absorption, Netherwing
  lifespan/Claw/Breath/Wings and multi-wave matrix still need the full pass.

## C70 - Phainon (Destruction/Physical) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140801`, `140802`, `140803`,
`140804`, `140805`, `140806`, `140807`, `140808`, `140809`, `140811`; ranks
E1-E6; bonus March to Oblivion/Bide in Flames/Shine with Valor.
Engine: `src/core/kits/destruction.ts` (`phainonKit`). Regression: `phainon.ts` 4/4.

### Fixed

- E2 "Verdict consumes 4 Scourge → 1 extra turn" only logged the effect. It now
  extends Khaslana's remaining extra turns by 1.
- A3 "Shine with Valor" was applied again at transformation start; raw grants
  the +50% ATK stack only on entering combat and when the transformation ends.

### Remaining gaps

- Full E0/E1/E3/E4/E5/E6 matrix, E1 kill-based SPD inheritance, final-hit
  multiplier decay after early death, Soulscorch enemy-action ordering and
  multi-wave Territory behavior still need the full pass.

## C67 - Anaxa (Erudition/Wind) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140501`, `140502`, `140503`,
`140504`, `140506`, `140507`; ranks E1-E6; bonus Roaming Signifier/
Imperative Hiatus/Qualitative Shift.
Engine: `src/core/kits/erudition.ts` (`anaxaKit`). Regression: `anaxa.ts` 1/1.

### Fixed

- Talent's extra Skill kept the stored Disclosure target even when it had died.
  Raw says to cast the extra instance on a random enemy in that case; it now
  picks a random living enemy.

### Remaining gaps

- Full E0/E1/E2/E4/E6, per-hit weakness implant/Qualitative Disclosure lifetime,
  Sublimation control lock and E2 mid-wave enemy entry still need the full pass.

## C68 - Cipher (Nihility/Quantum) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140601`, `140602`, `140603`,
`140604`, `140606`, `140607`; ranks E1-E6; bonus Empyrean Strides/300
Rogues/Sleight of Sky.
Engine: `src/core/kits/nihility.ts` (`cipherKit`). Regression: `cipher.ts` 27/27.

### Verified in this pass

- Patron selection, retargeting on death and Skill/Ultimate forced Patron.
- Tally sources: Patron 12%, non-Patron 8%, A0 50/100%, E1 150%, E6 +16%
  on Cipher FUA, non-overflow capping and 20% E6 return.
- Skill Weaken/ATK buff scope, Blast adjacency, Basic manual target.
- Ultimate first 25% True split and 75% distributed Blast, E4 once-per-attack,
  E2 on Cipher hits.

### Remaining gaps

- Full E0/E1/E2/E4/E6 matrix, memosprite damage as an ally target, mid-wave
  Patron replacement and A0 SPD boundary re-evaluation still need the full pass.

## C71 - Hyacine (Remembrance/Wind) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `140901`, `140902`, `140903`,
`140904`, `140906`, `140907`; ranks E1-E6; bonus Gloomy Grin/Stormy
Caress/Tempestuous Halt; memosprite Little Ica `1140901`, `1140903`,
`1140905`, `1140906`.
Engine: `src/core/kits/remembrance.ts` (`hyacineKit`). Regression:
`hyacine.ts` 4/4.

### Verified in this pass

- Skill/Ultimate heal split (allies vs Little Ica), summon and A2 team dispel.
- Little Ica is immune to debuffs, 0 SPD and off the action order.
- After Rain Max HP: base 30% + 600, E1 additional 50%.
- E2 ally HP-loss SPD, E4 Tempestuous CRIT DMG, E6 Ica RES PEN and talent stack.

### Remaining gaps

- Full E0/E1/E4/E6, Ica auto-Rainclouds extra-turn timing, healing tally
  overflow, After Rain refreshes and multi-wave Ica lifecycle still need the
  full protocol matrix.

## C73 - Cerydra (Harmony/Wind) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `141201`, `141202`, `141203`,
`141204`, `141206`, `141207`; ranks E1-E6; bonus Veni/Vidi/Vici.
Engine: `src/core/kits/harmony.ts` (`cerydraKit`). Regression: `cerydra.ts` 28/28.

### Verified in this pass

- Military Merit target switching, Charge reset/cap 8, Peerage at 6, CC dispel.
- Coup de Main copy + original Extra Turn, SP cost, E1 Skill-only DEF ignore.
- Carrier ATK/Talent Additional DMG once per attack, Charge/A3 once per attack.
- E2/E6 carrier and self buffs, cleanup on carrier death.
- Technique auto-Skill without SP, Ult fallback first team character.

### Remaining gaps

- Full E0-E6 matrix with multiple carrier types, Peerage revert edge cases,
  Coup on support-target Skills and multi-wave Merit reselection remain.

## C75 - Dan Heng • Permansor Terrae (Preservation/Physical) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `141401`, `141402`, `141403`,
`141404`, `141406`, `141407`; ranks E1-E6; bonus Empyreanity/Sylvanity/Sublimity.
Engine: `src/core/kits/preservation.ts` (`danhengpermanKit`). Regression:
`danhengperman.ts` 2/2.

### Fixed

- A2 Sylvanity fired per hit: a multi-hit Bondmate attack granted +6 Energy and
  +15% Souldragon advance for every hit. Raw keys on "uses an attack", so it is
  now once per attack identity.

### Remaining gaps

- Full E0/E1/E2/E4/E6, shield stack/cap/duration, Ultimate-enhanced Souldragon
  action count, Bondmate death/switch and A6 lowest-shield targeting remain.

## C77 - Sparxie (Elation/Fire) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `150101`-`150104`, `150107`-`150110`,
`150120`; ranks E1-E6; bonuses Sweet!/Dazzling!/Frenzy!. Cross-check:
`reference/docs/vash/How Sparxie Actually Works ...txt`. Engine:
`src/core/kits/elation.ts` (`sparxieKit`), `src/core/elation.ts` (`engageFarming`,
`greatEncore`). Regression: `sparxie.ts` 9/9.

### Fixed

- **Enhanced Bloom Energy** (150108/150110 `sp_base` 40): the Bloom branch granted no
  Energy. It now grants +40 Energy and the `bp_add` +1 Skill Point of a Basic ATK
  action. Verified from 0 -> 40 in the probe and pinned by the regression.
- **Skill Energy** (150102 `sp_base` null): the Skill granted a fake +30 Energy
  (the fixture note was wrong). Removed; the transcript confirms the livestream start
  gives no Energy and the Bloom is the Energy source.
- **Sleight adjacent hit** (150104 #4): the 20% "adjacent" Elation hit was dealt to the
  primary target. It now hits the Bloom's adjacent targets (Blast neighbours).
- **Talent instance targets** (150104 #1): "1 random attacked enemy target" picked any
  living enemy. It now samples the Bloom's main + adjacent set only.
- **Engagement Farming stack** (150109): the Skill's initial trigger was missing from
  the Bloom multiplier (first Bloom used 0 stacks). The stack total is now
  `engageCount + 1`, matching the instance count: first Bloom 1.2 main / 0.6 adjacent.
- **Elation Skill Energy** (`greatEncore`, 150120 `sp_base` 5): granted 30; now 5.
- **Talent level source**: the Ultimate's Sleight used the Ultimate level; a Talent-
  sourced multiplier now uses the Talent level.

### Remaining gaps

- Full E0/E1/E2/E4/E6 matrix and multi-wave Aha Instant.
- The engine models each livestream Basic as a Bloom that keeps the state and grows one
  Engagement Farming stack per turn. Raw: Engagement Farming stacks up to 20 before the
  single Bloom, each costs 1 SP (`bp_need` 1), and the Bloom exits the state. A faithful
  loop needs an explicit auto-play EF-count policy; left as a documented gap.

## C78 - Yao Guang (Elation/Physical) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `150201`-`150204`, `150207`,
`150220`; ranks E1-E6; bonuses Amaze-In Grace/Poised and Sated/Felicity
Ensemble. Cross-check: `reference/docs/vash/How Yao Guang Actually Works ...txt`.
Engine: `src/core/kits/elation.ts` (`yao_guangKit`), `src/core/battle/TurnManager.ts`,
`src/core/elation.ts`. Regression: `yao_guang.ts` 9/9, `aha-instant.ts` 13/13.

### Fixed

- **Zone Punchline clause** (150202): "while the Zone is active" a Basic grants 3
  Punchline. The Basic hook granted it unconditionally; now gated on a live Zone.
- **Converted-stat recursion**: the Zone's "20% of Yao Guang's Elation" fed the
  previously active Zone buff back into the next recast. The share now excludes the
  live Zone's own contribution (share + E2's +16%), so a recast no longer grows it.
- **Great Boon target** (150204): "1 random target hit" picked any living enemy. It now
  resolves on the attack's hit target.
- **Great Boon from Elation Skill attacks**: Elation Skill hits are attacks per the
  transcript, but the hook returned on every `elation` damage. Added a reusable
  `HitOpts.elationSkillAttack` flag threaded through `fireAfterAttack`, so an Elation
  Skill procs Great Boon once while plain Elation DMG still does not.
- **Fixed Aha Instant Punchline** (150203): a fixed-Punchline instant skipped both the
  drain and the end-of-instant regeneration. It now skips only the drain and still
  regenerates by the Elation-character count, as a normal instant does.

### Remaining gaps

- Great Boon's second proc is approximated by `dmgType === 'skill'`; free/duplicated
  Skills (negated SP cost) still over-proc. Needs an attack-scoped "actually spent SP"
  primitive.
- E1's "ignore 20% DEF when dealing Elation DMG" is flattened to all damage types.
- A0's SPD-to-Elation conversion snapshots base SPD at battle start instead of live SPD.
- Full E0-E6 matrix. `verify yao_guang` also keeps the pre-existing stale
  `yg_e2_locked` energy bound (275 > 250); untouched by this pass.

## C79 - Pearl (Elation/Ice) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `150301`-`150304`, `150307`,
`150308`, `150310`, `150320`; ranks E1-E6; bonuses Panoptic Vision/Sensory
Latitude/Aesthetic Firewall. Engine: `src/core/kits/elation.ts` (`pearlKit`),
`src/core/simulator.ts` (`removeCb`). Regression: `pearl.ts` 8/8.

### Fixed

- **CB → Repellency for global gains**: the battle-start 20 CB (and Aha Instant
  end / ally-granted CB) went only into `cbStacks`; Pearl's Repellency stayed 0.
  `onCbGain` now converts Pearl's own CB gains at 200 per point (cap 50), so she
  starts at 4000 Repellency.
- **A2 Sensory Latitude dispel** (150304 bonus): missing on both the Skill and the
  Enhanced Basic ATK. Both now dispel 1 debuff from all allies.
- **E6 "while in Deep Learning"**: the Technique's Deep Learning did not grant the
  +20% All-Type RES PEN (only the Ultimate did). Added.
- **Ult extra-turn CB/Punchline**: with 4+ Elation, #8=30 CB was added to Pearl's
  Repellency and #7=60 Punchline permanently. Raw gives both to the Aesthetic
  Archetype at the start of its extra turn and removes them at the end. They now
  go to the Archetype (`addCb`/`gainPunchline` before the synchronous extra turn,
  `removeCb`/`-gainPunchline` after); E2 still doubles both. Added a reusable
  `Simulator.removeCb` resource API.

### Remaining gaps

- A2 "+5 CB when an ally's turn begins" fires for other allies only, not Pearl's own
  turn; the "obtainable amount resets at Pearl's turn start" cap is approximated by
  the total 50-CB cap.
- A2 "while holding CB, allies +50% Effect RES" is a 2-turn refresh and can linger
  after Repellency reaches 0.
- The Elation Skill's "after their next attack" buff uses a 2-turn window.
- Full E0-E6 matrix.

### Aha Instant log (2026-12-08)

- Combat log card now tags the action as **Aha Instant**, lists every Elation participant with
  its canonical Participant ID (104 Pearl, 116 Yao Guang, 120 Trailblazer, 144 Sparxie,
  146 Evanescia, 156 Aventurine • Waveflair, 999 Silver Wolf LV.999), the canonical Elation
  Skill name and its own damage.
- Engine Aha turn now resolves participants in ascending Participant ID order.
- Aeon Aha (ID 0, "Yes Aha At Full Moon") is **not added yet** per user; the card keeps Aha as
  the turn owner only.

## C80 - Ashveil (The Hunt/Lightning) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `150401`-`150404`, `150407`;
ranks E1-E6; bonuses Damnation Trail/Phantom Limb/First Fang. Engine:
`src/core/kits/hunt.ts` (`ashveilKit`). Regression: `ashveil.ts` 16/16;
`verify ashveil` 37/37 requirements.

### Fixed

- **Gluttony chain retargeting** (150403): a surviving Bait was replaced by the
  lowest-HP enemy after every chain instance. Only a killing blow now promotes a
  new Bait.
- **Bait promotion on death** (150402): when the Bait dies, the lowest-HP living
  enemy immediately becomes the new Bait (checked after each ally attack).
- **Ultimate FUA kill transfer** (150403): if the free enhanced FUA kills the Bait,
  a new Bait is promoted before the Gluttony chain, so the chain continues instead
  of stopping on a dead Bait. If the Ultimate itself killed the Bait, the FUA starts
  on the new Bait; if every enemy is dead, the FUA ends.
- **E6 All-Type RES↓** (150406 rank): was applied from battle start. Raw says
  "while the Bait exists"; it is now applied by `ensureBait` and only then.
- **E1 / A6 field checks**: both read "while Ashveil is on the field" but persisted
  after her defeat. `onUnitDeath` now removes `ash_e1` from enemies and
  `ash_first_fang` from allies.
- **Log action grouping**: the triggered Talent FUA now opens its own
  follow-up action (`followUp`/`endFollowUpAttack`), so a Souldragon-triggered
  Ashveil FUA and the Souldragon's own FUA are separate cards instead of one
  joint action. `tests/regression/action-grouping.ts` pins it.
- **Ultimate FUA card** (150403): the free enhanced Talent FUA and its Gluttony
  chain now open their own `Enhanced Talent Follow-Up` action after the Ultimate
  card, instead of being folded into `Banquet: Insatiable Appetite`. The free hit
  is labeled `Enhanced Talent Follow-Up (Ultimate)`; ordinary ally-triggered
  Rancor FUAs keep their label. Covered by `ashveil.ts` and re-recorded goldens.
- **Ultimate FUA ordering** (150403): after-attack reactions are deferred while the
  Ultimate resolves its mandatory FUA. Order is now `Ultimate → Enhanced Talent
  Follow-Up → teammate on-ult reaction (e.g. Aventurine Cheers) → Rancor triggered
  by that reaction`, matching the raw "Then, immediately launches" wording.
- **Zero Charge / nested FUA**: the trigger no longer opens an empty
  `Rancor: Enmity Reprisal` card when Charge is 0, and the once-per-attack gate
  uses the action-context id (stable across a nested FUA and across the parent's
  `noSeq` hits) instead of `attackNo()`/`attackAct()`, so one multi-hit action
  cannot fire several Rancor casts.
- **Log attribution**: a generic summon `ability` card now takes the first
  damage label (e.g. `Souldragon FUA` instead of `ability`), and mixed-source
  actions label each damage part by owner. The Souldragon card's Lightning part
  is the Bondmate's (Ashveil) Additional DMG from Dan Heng's Ultimate, not the
  dragon's Physical FUA.

### Remaining gaps

- The Talent trigger is skipped when the killing hit kills the Bait itself (its
  buffs are cleared before `onAfterAttack`, so the kit cannot see it was the Bait).
- E2's 35% Gluttony refund is rounded up; raw does not state the rounding.
- The additional enhanced-FUA instances are emitted as attacks and can feed
  once-per-attack effects; raw says they do not increase attack counts.
- Bait promotion after a non-attack death (DoT) waits for the next ally attack.
- Full E0-E6/multi-wave matrix.

## C01 - March 7th (Preservation/Ice) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `100101`-`100104`, `100107`;
ranks E1-E6; traces Purify/Reinforce/Ice Spell. Engine:
`src/core/kits/preservation.ts` (`march7thKit`). Regression: `march7th.ts` 14/14.
Fixture: `verification/interactions/march7th/interactions.json`.

### Fixed

- **E6 Shield regen** (100104 rank E6): healed any `march_shield`, including the E2
  battle-start shield. Raw says "Allies under the protection of the Shield granted by
  the Skill". The Skill shield now carries `provenance: The Power of Cuteness` and
  only that shield triggers the 4% Max HP + 106 heal; the E2 shield is tagged
  `Memory of It`.
- **Talent counter shield gate** (100104): only `march_shield` counted as "Shielded".
  Raw says "After a Shielded ally is attacked"; the counter now accepts any shield
  source (Aventurine, Gepard, ...) via `hasShield`.
- Fixture: added an `e6-skill` battle (E2 shield on March, Skill shield on Bronya)
  and check the requested 506 heal (`requested`, not the capped applied amount).

### Remaining gaps

- Technique "Immediately attacks the enemy" is modelled only as the Freeze effect;
  raw carries no attack multiplier.
- `verify march7th` keeps 6 pre-existing stale count/energy requirements
  (`m7_girl_power_count`, `m7_freeze_control`, `m7_freeze_dot`, `m7_sp_gain`,
  `m7_energy`, `m7_e1_energy_locked`); they fail on the baseline too.
- Full E0-E6/min-L10-L15/multi-wave matrix and multi-shield-source cleanup.

## C02 - Dan Heng (The Hunt/Wind) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `100201`-`100204`, `100207`;
ranks E1-E6; traces Hidden Dragon/Faster Than Light/High Gale. Engine:
`src/core/kits/hunt.ts` (`danhengKit`). Regression: `danheng.ts` 11/11.

### Fixed

- **A2 Hidden Dragon scope**: the -50% aggro buff was applied to ANY ally at low HP.
  Raw is Dan Heng's own trace ("When Dan Heng's current HP percentage is 50% or
  lower"); it now refreshes only on Dan Heng, with the inclusive `<= 50%` boundary,
  at battle start, on his own turn start and when he is hit.
- **Talent cooldown** (100204): `danhengTalentCd` only ticked on turns where Dan Heng
  did not use a Basic/Skill, so a normal Basic/Skill rotation never re-armed
  "Superiority of Reach". It now ticks at the end of every Dan Heng turn (raw: "can be
  triggered again after 2 turn(s)"); E2 still halves it to 1.

### Remaining gaps

- `verify danheng` keeps 6 pre-existing stale rotation/energy count requirements
  (`dh_skill_action`, `dh_ult_action`, `dh_torrent_count`, `dh_sp_loss`,
  `dh_sp_gain`, `dh_energy`); they fail on the baseline too.
- A2 refresh after an instant heal above 50% lands on the next hit/turn check.
- Full E0-E6/min-L10-L15/multi-wave matrix.

## C03 - Himeko (Erudition/Fire) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `100301`-`100304`, `100307`;
ranks E1-E6; traces Starfire/Magma/Benchmark. Engine:
`src/core/kits/erudition.ts` (`himekoKit`). Regression: `himeko.ts` 6/6.

### Fixed

- **A6 Benchmark at battle start**: the +15% CRIT Rate buff was added unconditionally
  in `onStart`, even when Himeko began below 80% HP. It now goes through
  `syncBenchmark`, so a wounded start correctly has no Benchmark; the loss/heal hooks
  still toggle it.

### Remaining gaps

- `verify himeko` keeps 11 pre-existing stale rotation/count/energy requirements
  (`h_ult_action`, `h_skill_action`, `h_molten_*`, `h_heavenly`, `h_victory_rush`,
  `h_breaks`, `h_dots`, `h_sp_loss`, `h_energy`); they fail on the baseline too.
- E4 counts only still-living broken enemies; a Skill break that kills the target is
  missed by the extra-Charge check (the base `onBreak` still fires).
- Full E0-E6/min-L10-L15/multi-wave matrix.

## C04 - Welt (Nihility/Imaginary) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `1100401`-`1100404`, `1100407`;
ranks E1-E6; traces Retribution/Judgment/Punishment. Engine:
`src/core/kits/nihility.ts` (`weltKit`). Regression: `welt.ts` 10/10.

### Fixed

- **Basic ATK targeting**: the Basic (and its A4 Judgment additional instance) always
  hit `enemies[0]`, ignoring the selected target. Both now use `manualTarget`.

### Remaining gaps

- `verify welt` keeps the pre-existing stale `welt_e2_present` ENERGY_GAIN count
  (31 vs 17); it fails on the baseline too.
- E6 Prospect of Glory is not applied to the A4 Judgment / E1 additional instances
  (only the main Skill/Ult hits); raw wording "for the DMG dealt" is ambiguous.
- A6 Punishment reads EHR at battle start only (gear `onStart` EHR buffs are missed).
- Full E0-E6/min-L10-L15/multi-wave matrix.

## C05 - Kafka (Nihility/Lightning) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `1100501`-`1100504`, `1100507`;
ranks E1-E6; traces Torture/Plunder/Thorns. Engine:
`src/core/kits/nihility.ts` (`kafkaKit`). Regression: `kafka.ts` 10/10.

### Fixed

- **Basic ATK targeting**: the Basic and its E1 Da Capo always used `enemies[0]`.
  Both now use `manualTarget`; Da Capo lands only on the selected enemy.
- **Skill scope** (1100502): the DoT detonation and E1 Da Capo were applied to ALL
  living enemies. Raw limits them to "the designated enemy or the adjacent targets";
  both now run on `blastTargets` (primary + adjacent) only.

### Remaining gaps

- `verify kafka` keeps pre-existing stale count/energy requirements
  (`k_skill_hits`, `k_skill_split_tail`, `k_energy_solo`, `k_energy_duo`,
  `kafka_e4_energy_gain`, `kafka_e4_energy_gain_locked`); they fail on the baseline.
- A2 Torture reads EHR at battle start only.
- Full E0-E6/min-L10-L15/multi-wave matrix and DoT-detection edge cases.

## C06 - Silver Wolf (Nihility/Quantum) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `1100601`-`1100604`, `1100607`;
ranks E1-E6; traces Generate/Inject/Side Note. Engine:
`src/core/kits/nihility.ts` (`silverwolfKit`). Regression: `silverwolf.ts` 8/8.

### Fixed

- **Basic ATK targeting**: System Warning always hit `enemies[0]`; it now follows
  `manualTarget`.
- **Implanted Weakness RES**: the 20% type reduction was modelled as a vulnerability
  (`vuln:<elem>` = DMG taken+). Raw says "reduces the enemy's RES to that Weakness
  Type by 20%"; Skill and Talent-transfer now use `resRed:<elem>` 0.2. Updated the
  `sw_implant_stat` fixture to the correct stat.

### Remaining gaps

- `verify silverwolf` keeps pre-existing stale count/energy requirements
  (`sw_basic_hits`, `sw_basic_split_*`, `sw_ult_aoe`, `sw_energy_solo/trio`,
  `sw_e1_locked`); they fail on the baseline.
- The Ult's DEF↓ is applied after its own damage, so the Ult does not benefit from
  its own DEF shred and E6 does not count it (raw order unverified).
- E1/E4 are skipped when the Ult kills the target.
- A6 Side Note reads EHR at battle start only.
- Full E0-E6/min-L10-L15/multi-wave matrix.

## C07 - Arlan (Destruction/Lightning) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `100801`-`100804`, `100807`;
ranks E1-E6; traces Revival/Endurance/Repel. Engine:
`src/core/kits/destruction.ts` (`arlanKit`). Regression: `arlan.ts` 5/5;
`verify arlan` eidolons 15/15 and interactions 4/4.

### Verified in this pass

- Skill 100802: 15% Max HP cost floors at 1 HP, no SP cost, +30 Energy.
- Talent missing-HP DMG bonus, refreshed on HP loss/heal; E1 Skill +10% and
  E6 Ult +20% / adjacent = main at ≤50% HP.
- E2 Skill/Ult dispel; E4 one-time revive to 25% (armed 2 turns); A2 20% heal on
  a kill at ≤30% HP; A4 50% DoT RES; A6 Repel (non-DoT damage nullified until the
  first hit).

### Remaining gaps

- `verify arlan` keeps pre-existing stale count/energy requirements
  (`a_ult_main_hits`, `a_ult_adj_hits`, `a_energy`); they fail on the baseline.
- A6 Repel disarms only when a loss actually reaches Arlan; a fully shield-absorbed
  attack may leave it armed (raw "until he is attacked").
- Full E0-E6/min-L10-L15/multi-wave matrix.

## C08 - Asta (Harmony/Fire) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `100901`-`100904`, `100907`;
ranks E1-E6; traces Sparks/Ignite/Constellation. Engine:
`src/core/kits/harmony.ts` (`astaKit`). Regression: `asta.ts` 7/7.

### Verified in this pass

- Skill 5 hits (1 designated + 4 random, +1 at E1), Charging per distinct enemy
  (+1 Fire-weak), cap 5.
- Talent ATK per stack, first-turn retention / second-turn -3 (E6 -2), E2 skip after
  Ult.
- Ultimate SPD +50 for 2 turns; E4 ERR at ≥2 stacks; Ignite Fire DMG +18%; A2 Basic
  Burn (50% of the Basic hit, 80% base chance).

### Remaining gaps

- `verify asta` keeps the pre-existing stale `asta_e1_present` / `asta_e1_locked`
  cast-count requirements (engine 3 casts vs fixture 2); they fail on the baseline.
- A2 Burn uses the post-mitigation Basic hit damage as its base; raw "50% of DMG
  dealt" is ambiguous vs a 50% ATK scaling.
- Full E0-E6/min-L10-L15/multi-wave matrix.

## C09 - Herta (Erudition/Ice) - core recheck 2026-12-08

Raw sections: `hsr-data/characters.json` skills `101301`-`101304`, `101307`;
ranks E1-E6; traces Efficiency/Puppet/Icing. Engine:
`src/core/kits/erudition.ts` (`hertaKit`). Regression: `herta.ts` 7/7.

### Verified in this pass

- Skill 100% AoE + conditional 20% (>=50% HP) and the Efficiency trace boost;
  2-hit split; Basic E1 additional 40% at <=50% HP.
- Ult Icing +20% vs Frozen (per-target transient), E6 ATK +25% 1t.
- Talent FUA only on the HP crossing to <=50%, once per attack, +5 Energy; E2 CRIT
  stacks, E4 DMG buff; Technique ATK +40% 3t; A2 Puppet 35% CC RES.

### Remaining gaps

- `verify herta` keeps pre-existing stale count/energy requirements
  (`ht_skill_hits`, `ht_energy_total`, `ht_energy_total_lowhp`,
  `ht_skill_mult_unboosted`); they fail on the baseline.
- E4's +10% is applied after the triggering FUA, so the FUA itself does not benefit
  (raw wording "when Talent is triggered" is ambiguous).
- Efficiency's +25% is additive to the 20% Skill boost (45% total); the raw does not
  state additive vs multiplicative.
- Full E0-E6/min-L10-L15/multi-wave matrix.

## Batch A - C10 Saber / C11 Archer / C12 Bronya / C13 Seele / C14 Serval - 2026-12-09

### C10 Saber
- **Fixed**: the Skill's "can fully refill Energy" test double-counted the Skill's own
  +30 Energy (`u.energy` already includes it), so CR was consumed / the Skill boosted
  one cast early. Removed the extra +30 from both the check and the refill.
- Regression `saber.ts` 10/10 adds the 1-Energy-short and exact-refill boundaries.

### C11 Archer
- No new engine mismatch: Circuit Connection 2-SP chain, 5-use cap, E1 3-Skill gate,
  Ultimate Charge/E2/E4, Talent FUA/SP/Charge, A3 Guardian and A6 are present.
- Gap: "current turn does not end" is modelled as a queued extra turn.

### C12 Bronya
- **Fixed**: Basic ATK ignored the selected target (always lowest-HP). It now uses
  `manualTarget`; regression `bronya.ts` 8/8 covers target selection.

### C13 Seele
- **Fixed**: Basic and Ultimate ignored the selected target (lowest-HP fallback).
- **Fixed**: E1's 20% DEF-ignore was a buff on the *target*; `defMultiplier` reads it
  from the attacker, so it was inert. It now sits on Seele with the CRIT buff.
- Regression `seele.ts` 12/12 covers both targets and the attacker-side DEF ignore.

### C14 Serval
- **Fixed**: Skill applied Shock to ALL living enemies; raw 110302 says "enemies hit"
  (designated + adjacent). Scoped to the blast line.
- **Fixed**: E1 Echo Chamber picked any other enemy; raw says an adjacent target.
- **Fixed**: the Talent was skipped when its own hit killed the target; the Additional
  DMG still hits other Shocked enemies.
- Regression `serval.ts` 9/9 covers all three.

Full suite after the batch: 4151 cases, 0 unexpected, 125 known failed.

## Batch B - C15 Gepard / C16 Natasha / C17 Pela / C18 Clara / C19 Sampo - 2026-12-09

### C15 Gepard
- No new mismatch: Skill Freeze/E1/E2, Ult shield, Talent revive + Commander energy +
  E6 action, Grit, Integrity and E4 are present. Frozen turns skip `endTick`, so the
  E2 SPD↓ correctly survives into the enemy's next turn.

### C16 Natasha
- No new mismatch: Skill heal + 3-turn Regen (Trap +1), Ult + E2 HoT, Talent
  target-conditional OHB (also on HoT ticks), E1 self-heal, E4 energy, E6 HP-scaling
  Basic additional.

### C17 Pela
- **Fixed**: Basic ATK ignored the selected target (lowest-HP fallback). It now uses
  `manualTarget`; regression `pela.ts` 7/7.

### C18 Clara
- **Fixed**: the enhanced Svarog Counter added `ult_a2` as a flat term; raw Ult #2
  says the Counter multiplier "increases by 160%", i.e. multiplicative:
  `normal × (1 + ult_a2)` (with Revenge applied to the whole Counter). Re-recorded
  the Clara golden traces; regression `clara.ts` 6/6 pins the multiplier.

### C19 Sampo
- No new mismatch: per-hit Wind Shear rolls (raw 110804 notes confirm each hit),
  3/4/5-hit splits, E1 extra bounce, E2 spread on kill, E4 8%-of-current-WindShear,
  E6 +15%, A4 Spice Up and the Ult DoT-vulnerability are present.

Full suite after the batch: 4153 cases, 0 unexpected, 125 known failed.

## Batch C - C20 Hook / C21 Lynx / C22 Luka / C23 Topaz & Numby / C24 Qingque - 2026-12-09

### C20 Hook
- No new mismatch: Skill/Ult Burn application, enhanced Skill after Ult, Talent
  Oil-to-the-Flames per attack (+5 Energy, 5% heal, E4 adjacent Burn), E6 vs Burned,
  A4/A6 traces present.

### C21 Lynx
- **Fixed**: Basic ATK ignored the selected target (`enemies[0]`). It now uses
  `manualTarget`; regression `lynx.ts` 7/7.
- Skill heal/Survival Response/HoT, E1 ≤50% heal, E2 debuff resist, E4 ATK and E6
  MaxHP/Effect RES verified.

### C22 Luka
- **Fixed**: Basic ATK (both Direct Punch and Sky-Shatter Fist) ignored the selected
  target. It now uses `manualTarget`; regression `luka.ts` 5/5.
- Sky-Shatter/Rising Uppercut/Bleed burst, Skill dispel/Bleed, E1/E2/E4/E6 verified.

### C23 Topaz & Numby
- **Fixed**: Proof of Debt was applied with `turns: 0`, so it expired at the target's
  turn end; raw 111202 has no duration (it lasts until retargeted/dies). Now
  `turns: Infinity`; the ally-turn-start auto-reapply remains. Re-recorded the Topaz
  goldens; regression `topaz.ts` 6/6 adds the turn-end persistence check.

### C24 Qingque
- No new mismatch: tile draw/cap/toss, Hidden Hand at turn start, Skill draw+DMG stack
  +extra turn, Ult hand replacement, E1/E2/E4/E6 and traces are present.

Full suite after the batch: 4156 cases, 0 unexpected, 125 known failed.

## Batch D - C25 Tingyun / C26 Luocha / C27 Jing Yuan / C28 Blade / C29 Sushang - 2026-12-09

### C25 Tingyun
- **Fixed**: Basic ATK ignored the selected target. It now uses `manualTarget`;
  regression `tingyun.ts` 4/4.
- Benediction ATK/cap, Talent Violet Sparknado once per attack, Skill add-on,
  Ult energy/DMG, E1/E2/E6 verified.

### C26 Luocha
- **Fixed**: Basic ATK ignored the selected target. It now uses `manualTarget`;
  regression `luocha.ts` 6/6.
- Zone deploy/heal/E1/E4, auto-Skill at ≤50% (2-turn CD), E2 heal/shield, Ult
  dispel and E6 RES↓ verified.
- Gap: the auto-Skill trigger is wired to `onAllyHit`, so HP loss from DoTs/other
  non-attack sources at ≤50% does not arm it.

### C27 Jing Yuan
- **Fixed**: Basic ATK ignored the selected target. It now uses `manualTarget`;
  regression `jingyuan.ts` 7/7.
- Lightning-Lord lifecycle/HPA/SPD, E1 adjacent, E2 post-action buff, E4 energy,
  E6 Vulnerable, CC lockout and death despawn verified.

### C28 Blade
- **Fixed**: Basic ATK (Shard Sword and Forest of Swords) ignored the selected target.
  `doBasic` now receives the action and uses `manualTarget`; regression `blade.ts` 9/9.
- Hellscape/Extra Turn, Charge/tally, Ultimate set-to-50% and tally clear, E1/E4/E6
  verified.

### C29 Sushang
- No new mismatch: Sword Stance chance/guarantee/Broken gate, Riposte stacks,
  Vanquisher advance, Ult ATK + 2 extra chances + immediate action, E1/E2/E4/E6
  verified. Minor mapping note: the extra-chance loop reuses the duration param
  (`ult_a2` = 2); both values are 2, so no observable difference.

Full suite after the batch: 4160 cases, 0 unexpected, 125 known failed.

## Batch E - C30 Yukong / C31 Fu Xuan / C32 Yanqing / C33 Guinaifen / C34 Bailu - 2026-12-09

### C30 Yukong
- **Fixed**: Basic ATK (and the Talent's Seven Layers hit) ignored the selected
  target. It now uses `manualTarget`; regression `yukong.ts` 19/19.
- Roaring Bowstrings stack/skip/consumption, Ult CR/CD, A2/A4/A6 and E1/E2/E4/E6
  verified.

### C31 Fu Xuan
- **Fixed**: Basic ATK ignored the selected target. It now uses `manualTarget`;
  regression `fuxuan.ts` 5/5.
- Matrix 65% pre-shield redirect, Knowledge MaxHP/CRIT, Misfortune mitigation,
  Talent HP Restore charges, A2/A4, E2 revive-in-action, E4 energy and E6 HP-loss
  tally verified.

### C32 Yanqing
- No new mismatch: Soulsteel Sync stats/loss-on-hit, Talent FUA 60% / Freeze,
  E1 Svelte Saber, A2 Icing on the Kick (all Ice-weak enemies), E4/E6 verified.

### C33 Guinaifen
- No new mismatch: Skill/Basic Burn, E2 +40% while already Burning, Ult detonation
  and Firekiss, A2/A4/A6, E1/E4/E6 verified.

### C34 Bailu
- No new mismatch: Skill heal + 2 random bounces with 15% falloff, Ult Invigoration
  extend/apply, Talent heal-on-hit cap (+A4) and revive (E6 second), A2 overheal
  MaxHP, A6 mitigation, E1/E2/E4 verified.

Full suite after the batch: 4162 cases, 0 unexpected, 125 known failed.

## C81 - Evanescia (Elation/Physical) - core recheck 2026-12-09

Raw sections: `hsr-data/characters.json` skills `150501`, `150502`, `150503`,
`150504`, `150506`, `150507`, `150520`; ranks E1-E6; bonus Watch All Revels /
Weigh All Truths / Best All Blooms.

Engine: `src/core/kits/elation.ts` (`evanesciaKit`). Verification:
`evanescia` regression, `npm run verify -- evanescia` (65/65 requirements).

### Raw -> engine

- Basic `150501` L10 = 140% ATK single, +20 Energy, +1 SP.
- Skill `150502` L15 = 375% main in 4 hits 20/20/20/40 + 187.5% adjacent,
  +10 Punchline.
- Ultimate `150503` L15 = 200% ATK AoE + 5 random 144% ATK instances; half-energy
  threshold (240/480). CB-gated Elation adds 30% AoE + 35% to bounced targets,
  counting at least Max Energy of CB.
- Talent `150504` L15 = Elation 20% of CRIT DMG; Energy<->CB 1:1 per instance,
  max 100 per instance; every 240 accumulated Energy -> Master Fox FUA (125% ATK
  all + 31.25% CB Elation all) and +10 Energy.
- E1 RES PEN 20%, post-Master-Fox Elation Skill, +10 extra CB; E2 CRIT DMG 36%
  and 50%/100% extra trace conversions; E4 DEF ignore 15%; E6 CB duration +1,
  Merrymake 15% + 2%/100 CB (1000 cap), +120 Energy on Ult 1/5/9.
- A2 Watch All Revels: CRIT Rate 30%, Ultimate bounce +1/2/4 at >=3/2/1 enemies,
  and 50% CB conversion from lower-Participant-ID Elation teammates.
- A4 Weigh All Truths: Master Fox applies 12% vulnerability for 3 turns.
- A6 Best All Blooms: 50%/150% of a teammate's expired CB converted.

### Fixed

- Skill CB Elation hit every living enemy; raw restricts it to the attacked
  Blast targets (primary + adjacent). Now uses `blastTargets`.
- E6 120-Energy refund used Ult indices 1,6,11; raw cadence is 1st then every 4
  more (1,5,9). Fixed to `(ultIndex - 1) % 4 === 0`.
- Talent Elation was a battle-start CRIT DMG snapshot; it now refreshes from live
  CRIT DMG before every Evanescia action / Master Fox / Elation Skill.
- A2 lower-Participant-ID conversion used battle roster order; now uses canonical
  `ELATION_PARTICIPANTS` IDs (Evanescia 146).

### Remaining gaps

- Energy<->CB exchange is one hop per instance behind a recursion guard; the raw
  mutual conversion can cascade, but the 100-per-instance cap means the guard is
  an intentional termination model.
- `ult_a4 = 88` exists in raw params but has no descriptive use in the skill text;
  it remains unused.
- Full cross-kit ELATION Participant-ID / Aha ordering matrix (beyond the four
  regression checks) is not exhaustively re-probed.

## C82 - Silver Wolf LV.999 (Elation/Imaginary) - core recheck 2026-12-09

Raw sections: `150601`-`150618`; ranks E1-E6; bonus False Ending
Speedrun/True Ending Unlocked/Secret Level Maxed.

Engine: `src/core/kits/elation.ts` (`silverWolfLv999Kit`). Regressions:
`ally-mechanics-reaudit.ts` C91 blocks + `silverwolf_lv999.ts`.

### Fixed

- Technique `150607` added 99 Certified Banger at wave start but never fired
  the promised Top Loot Box. `onWaveStart` now forces one `topLootBox` (chance
  1, fixed CB pool) per wave.
- Zone SP-spend Top Loot Boxes now open one separate `effect` card per successful
  box, titled by the rolled gift (`Big Flipping Sword` / `Kaboom Eggsplosion` /
  `Funky Munch Bean`). Damage/gift RNG order is unchanged, so seeded verification
  counts stay stable; only the action card boundary/title changes.

### Remaining gaps

- The three Enhanced-Basic bounce sets are collapsed to one hit per set
  (34/34/32 bounces), not 100 individual digits.
- "If the target is defeated before it triggers, it will instead trigger on a
  newly entering enemy" is not modeled for the Top Loot Box.

## C83 - Mortenax Blade (Nihility/Fire) - core recheck 2026-12-09

Raw sections: `150701`-`150714`; ranks E1-E6; bonus Bone/Soul/Heart.

Engine: `src/core/kits/nihility.ts` (`mortenaxBladeKit`). Regression:
`ally-mechanics-reaudit.ts` C88 blocks.

### Fixed

- Basic ATK ignored the action target and always hit `enemies[0]`; it now uses
  `manualTarget` for both the normal and Infinite-Fury forms.
- The Talent's extra Skill at 9 Charge had `type:'fua'` damage but no action
  wrapper, so the combat log folded it into the triggering ally attack. It now
  opens its own `followUpAttack` action/card. Regression `mortenax.ts` 2/2.

### Remaining gaps

- Direct `perform` calls can use Skill outside Infinite Fury / at 1 HP; the
  auto-decider guards both, but the action itself does not.
- A0 overflow Energy and E2 ally-Ult-as-FUA are modeled as documented; the
  source-conditional standoff mitigation remains approximated.

## C84 - Rin Tohsaka (Erudition/Quantum) - core recheck 2026-12-09

Raw sections: `150801`-`150809`; ranks E1-E6; bonus Elegant Conduct/Ladylike
Poise/Inbound Prosperity.

Engine: `src/core/kits/erudition.ts` (`rinKit`). Regression: `rin.ts` 4/4.

### Raw -> engine

- Talent `150804` gives 20 Gem at battle start, +1 per ally SP change and a
  `+70%` CRIT DMG buff for 2 turns on the SP user.
- Enhanced Skill gate: Gem `>= 15` or SP `>= 7` (or Shadow Gem); AoE `90%` in 4
  hits, then 3 Gem per `90%` random instance, SP consumed down to 2 for 2 Gem
  each, max 33 instances.
- Ultimate `150803`: 600% main + 200% others, +1 SP, all enemies `+20%` DMG
  taken for 3 turns; A3 gives 12 Gem, E6 +24 and an extra turn.
- Freeform Tohsaka Style: Archer Skill at `<=3` SP or 5 Caladbolg uses triggers
  the joint FUA once per Rin turn.

### Fixed

- No new mismatch: the regression pins the 20-Gem start, the 15-Gem enhanced
  gate, 5 instances from 15 Gem, the 4-hit AoE, and the 2-SP floor.

## C85 - Gilgamesh (Destruction/Thunder) - core recheck 2026-12-09

Raw sections: `150901`-`150909`; ranks E1-E6; bonus Epic's Opening/Hero's
Hauteur/Hegemon's Strife.

Engine: `src/core/kits/destruction.ts` (`gilgameshKit`). Regression:
`gilgamesh.ts` 2/2.

### Fixed

- `150902` Gate of Babylon splashed every other enemy; it now hits only the
  primary's adjacent targets (Blast).
- `150905` "when Gilgamesh or Saber attacks, the attack tally increases by 1"
  was counted per hit. It is now gated on `attackAct()`, one point per attack.

### Remaining gaps

- The Joint FUA excludes all `fua`-typed hits to avoid self-counting; a genuine
  Saber/Gilgamesh FUA outside the Joint attack would also be skipped.

## C86 - Himeko Nova (Erudition/Fire) - core recheck 2026-12-09

Raw sections: `151001`-`151014`; ranks E1-E6; bonus Whither/Hark/Silver Rail.
Engine: `src/core/kits/erudition.ts` (`himekoNovaKit`). Focused coverage:
`ally-mechanics-reaudit.ts` C90 (Ultimate labels + Final Hit).

Code inspection matched the Ultimate rotation (6 particle beams, Source Energy
Orbital Pulse, 3 Final Hits), the Starblazer Assist Skill grants, and the
Navigator's Semaphore ally buff. No new mismatch found; the multi-wave held-
attack edge remains a documented fixture concern.

## C87 - Robin Summeretto (Remembrance/Wind) - core recheck 2026-12-09

Raw sections: `151201`-`151207`; ranks E1-E6; bonus Deviated Chords/Improvised
Blues/Rebuilt Harmony. Engine: `src/core/kits/remembrance.ts`
(`robinSummerettoKit`). Focused coverage: `ally-mechanics-reaudit.ts` C92.

The Ultimate advance (`100%`, energy share, Special Guest), Vibes/songbird
summon thresholds, and Technique bridge are covered by the focused cases. No
new mismatch found.

## C88 - Aventurine Waveflair (Elation/Quantum) - core recheck 2026-12-09

Raw sections: `151301`-`151307`; ranks E1-E6; bonus Party in Perfect
Paradise/Revel in Raging Tides/Sift Through Gilded Dreams. Engine:
`src/core/kits/elation.ts` (`aventurineWaveflairKit`). Focused coverage:
`ally-mechanics-reaudit.ts` C89.

The Basic 4-hit split, Fervor checkpoints (10/20/30; E1/E2 40/50), Talent
per-attack Fervor/Punchline, CB-gated Skill/Ult Elation, and "All In!" Aha
enhancement are covered. No new mismatch found.

### 2026-12-09 log grouping

- In a real Aha Instant turn, the solo-Elation Elation Skill no longer opens a
  separate `followUpAttack` card; its damage stays on the Aha Instant action
  (participant rows). A standalone `onAhaInstant` call still gets the FUA
  wrapper. Pinned by `tests/regression/action-grouping.ts`.

## C89-C98 - Trailblazer ({NICKNAME}) - 5 path variants - core recheck 2026-12-09

The ten `{NICKNAME}` rows collapse to five unique kit ids (the paired raw
entries share identical skill text): 8001/8002 Destruction, 8003/8004
Preservation, 8005/8006 Harmony, 8007/8008 Remembrance, 8009/8010 Elation.
Engine coverage is the five `trailblazer_*` kits. Regression:
`tests/regression/trailblazer.ts` 8/8.

### Destruction (`trailblazer_destruction`)

- Basic `800101` 140%; Skill `800102` 125% main + adjacent; Ult `800103`
  450% single or 270% + 162% Blast; Talent +20% ATK / +10% DEF per stack,
  max 2; E1 +10 Energy on Ult kills; E2 5% ATK heal on Physical-weak hits;
  E4 +25% CRIT Rate vs broken; E6 Talent on kill.
- Fixed: E4 was missing; added a new `critRateVsBroken` stat and the
  `tb_dest_e4` buff. Fighting Will was a one-turn target `vulnAll` (all
  allies' damage); it is now a +25% main-hit multiplier for Skill / RIP
  Home Run only.

### Preservation (`trailblazer_preservation`)

- Basic 140% +1 Magma Will (2 hits 50/50); Skill +50% mitigation, +1 Magma
  Will, Taunt; Ult 100% ATK + 150% DEF AoE; Talent 6% DEF + 80 shield 2t;
  enhanced Basic at 4 Magma Will consumes 4 for 180% + 72%; E1 +25%/+50% DEF
  extra; E2 shield +2% DEF + 27; E4 start 4 Magma Will; E6 DEF +10% x3.
- Fixed: Skill mitigation was 40%, raw is 50%. E1's enhanced extra hit hit
  every enemy; it now hits only the primary.

### Harmony (`trailblazer_harmony`)

- Basic 140%; Skill 50% main + 4 random 50% (E6 6), first-hit Toughness
  +100%; Ult Backup Dancer +30% BE 3t and Super Break conversion; Talent
  +10 Energy on break; A3 also delays the broken enemy 30%.
- Fixed: Backup Dancer Super Break fired per hit with a type-based Toughness
  guess. It now resolves once per attack (`afterAttackWindow:'attack'`,
  `attackNo` gate) using the attack's total Toughness Reduction. The A1
  enemy count now ignores dead enemies.

### Remembrance (`trailblazer_remembrance`)

- Basic 140%; Skill summons Mem / heals 60% Mem Max HP + 10% Charge; Ult
  summons Mem, +40% Charge, 240% Mem ATK AoE; Talent Mem 130 SPD, 80% TB
  Max HP + 640, +1% Charge per 10 team Energy; enhanced Basic consumes 1
  Epic for a joint 168% + 168% AoE + 10% Charge; Memosprite skills and
  Mem's Support true DMG; Technique delay 50% + 100% AoE.
- No new mismatch found. The 100% Charge "immediate action" is queued to the
  next turn/action-end flush rather than dispatched inside the charge gain.

### Elation (`trailblazer_elation`)

- Basic 140% 2 hits 50/50; Skill 60% AoE + 20 Certified Banger; Ult +5
  Punchline, ally +50% CRIT DMG 3t + CC dispel, Elation target +10 CB and an
  immediate Elation Skill at fixed 20 Punchline, non-Elation advance 50%;
  Talent +10 Energy / +3 Punchline per attack and 30% CB-scaled Elation on
  Skill; A3 +2 CB on the next Skill after an Elation Skill.
- Fixed: the Ult ignored `action.targetId` and picked the first Elation ally;
  it now honors the selected ally. Added the missing CC dispel on the target.
## C70 - Phainon post-audit rebuild - 2026-12-09

Follow-up on the open "full raw rebuild" task for Khaslana.

Engine: `src/core/kits/destruction.ts` (`phainonKit`). Verification:
`phainon.ts` 20/20, `npm run verify -- phainon` 41/41 requirements PASS,
phainon goldens re-recorded.

### Fixed

- Ruinous Irontomb now actually sets `departedFlag` on every other living
  character teammate and restores only those allies when the transformation
  ends. A teammate already Departed by its own kit is not overwritten.
- Khaslana gains `controlRes: 1`, matching the raw "immune to Crowd Control
  debuffs" clause.
- Bide in Flames now uses the correct name/effect: +45% DMG for 4 turns when a
  teammate heals or shields Phainon, at most once per turn. The old model added
  it on every heal/shield and labelled it March to Oblivion.
- Pyric Corpus now listens to teammate ability targeting (`onAllyTargeted`)
  instead of treating heal/shield as the only targeting path.
- Bide in Flames now covers its full raw text: the heal/shield +45% DMG buff
  (once per turn) and the teammate Energy-Regeneration -> +1 Coreflame clause.
  The first pass mistakenly removed the Coreflame clause from a partial raw copy.
- Shine with Valor is now granted on every transformation exit, including the
  killing-blow path. The duplicate end-of-turn grant was removed.

- Khaslana now exposes `availableAbilities().mode = 'khaslana'` with its own
  ability variant set, and the post-attack 20% Max-HP heal is applied by each
  attack branch instead of once at the end of the extra turn. Final-hit healing
  remains part of the killing-blow/final-turn path.

### Remaining gaps

- Full per-eidolon transformation matrix (E0/E1/E2/E4/E6, all three action
  branches, multi-wave and lethal) is still broader than the current regression.
- `sim.availableAbilities` is descriptive for Khaslana; the actual three-action
  policy remains in `onSummonTurn` because the availability interface exposes
  only basic/skill/ult, not a three-skill set.
- Transformation triggered during an ally target's turn does not yet extend that
  ally's buff durations by 1 turn or force the current turn to end.

## C71 - Enemy audit, MoC 1.0 action economy - 2026-12-10

Raw source: `hsr-data/endgame.json` (MoC 1.0 Stages 1-10), `hsr-data/enemies.json`
(Boss/Complete/Illusion/Aether Spirit variants), `docs/combat_mechanics`.

### Fixed

- Endgame cards keep the raw variant title (`Gepard (Boss)`, `Bronya (Boss)`,
  `Cocolia (Boss)`, `Svarog (Boss)`). `enemyBehavior()` only stripped ` #N`, so all
  four 1.0 bosses fell through to the built-in attack. It now falls back from a
  variant suffix (`Boss|Complete|Illusion|Aether Spirit Enemy|Bug|Apocalyptic
  Shadow`) to the authored base behavior, while exact variant keys still win.
- Added a real enemy `extraAction` primitive. It queues an Extra Action after the
  current action and does not rewrite AV, unlike `advance 100%`. It emits
  `EXTRA_TURN` (`enemy_extra_action`) and supports a paired buff on the same
  recipient.
- Bronya (Boss) "Combat Redeployment" now grants exactly one non-Bronya ally a real
  Extra Action. Old model advanced the whole enemy team by 100% and applied the
  Complete-only +20% DMG buff to every ally.
- Cocolia (Boss) restored to raw Boss values: Chill 300%, Icy Wind 200%, Wrath
  charge +25% DMG; removed Complete-only Reverberating Ice / Doomsday Ice Cascade.
- Gepard (Boss): removed Complete/Illusion-only Tit for Tat; Garrison Aura Field
  is a Barrier on another friendly unit; Siege Support keeps the lock-on.
- Svarog (Boss): Oppressive Embrace now restrains + 50% target Max HP, Disabling
  Field deals 50% Max HP; removed the placeholder 300% ATK versions.

### Second pass — summons and elite passives

- Added `EnemyEffect 'summon'`: resolves the raw enemy template through `enemyAtLevel`,
  joins the battle roster with `ownerId`, respects the 5-unit field cap, and emits
  `SUMMON_CREATED`. Wired:
  - Gepard (Boss) Siege Support: Gunner/Cannoneer + lock-on.
  - Cocolia (Boss) Omen of Everlasting Freeze: 2 Ice Edges.
  - Svarog (Boss) Boost Deployment: Auxiliary Robot Arm Unit.
  - Bronya (Boss) Coordinated Reinforcement: Soldier/Gunner.
  - Automaton Grizzly Detonation Order: 2 Automaton Spiders.
  - Frigid Prowler Summon Otherling: 2 Everwinter Shadewalkers.
  - Silvermane Lieutenant Reinforcement: Soldier/Gunner.
- Added `EnemyPassive.onAfterAttack` (resolved targets), fired by `TurnManager` after
  each authored ability. Restored:
  - Stormbringer Storm Cyclone (+8% ATK/stack, max 5, 2t) after hitting a Wind-Sheared target.
  - Searing Prowler Melt (+6% DMG/stack, max 5, 3t) after hitting a Burned target.
  - Decaying Shadow Fleeting Veil 20% base chance to Imprison (50% delay) the target it attacks.
  - Searing Prowler High-Temperature Operation now also grants SPD +100.
  - Ice Out of Space Chilling Lament +100% ATK vs a Frozen target.
- Check IDs: `tests/regression/enemy-summons.ts` (4),
  `tests/regression/enemy-elite-passives.ts` (3).

### Third pass — elite state machines and support

- Imaginary Weaver now follows raw: Reverberating Carol enters `Defensive Position`,
  and the next Carolburst resolves through a state-gated charged ability (250% × 1.8,
  then clears the state).
- Automaton Grizzly `Enrage Order` added: 50% base chance to Taunt every living
  character for 2 turns (shared forced-target mark; auto AI honours it).
- Silvermane Cannoneer `Covering Support` added: marks one non-Cannoneer ally; when
  that ally attacks, the Cannoneer performs a 220%/150% Physical follow-up blast.
  New `EnemyPassive.onAllyAttack` hook.
- Check ID: `tests/regression/enemy-elite-mechanics.ts` (4).

### Fourth pass — elite charge/state abilities

- Decaying Shadow `Binding of the Golden Age` grants 9 Gauge Recollection stacks;
  every attack removes one; `Liberation of the Golden Age` bounces 225% once per
  remaining stack and fails at zero. Added `bounce.hitsFromBuff`.
- Blaze Out of Space `Rain of Purifying Flames` added (5 × 100% Fire bounce,
  state-gated by Spontaneous Combustion). Per-hit Enkindle remains a deviation.
- Ice Out of Space `Everwinter Rain` added (200% AoE + 60% Freeze, state-gated by
  Freezing Point).
- Automaton Direwolf `Felling Order` added (10 × 50% ATK + Bleed, follows Lock On).
- Check ID: `tests/regression/enemy-elite-charges.ts` (6).

### Fifth pass — Trampler and mob mechanics

- Voidranger: Trampler Spiral Arrow now pins only the Trampler (`lockon.selfOnly`);
  End of Bow restored to 600% ATK + 100% base Entanglement.
- Automaton Beetle Unstable Forcefield no longer shields the whole side: it now
  grants the Barrier to exactly one other friendly unit (`barrier.allyRandomOther`).
  Gepard Garrison uses the same single-other-ally recipient.
- Automaton Spider Timed Module → Self-Exploding Module (500% Fire Blast) →
  self-destruct added (`selfDestruct` op).
- Check ID: `tests/regression/enemy-mob-mechanics.ts` (4).

### Sixth pass — Purge Order and per-hit Enkindle

- Automaton Grizzly `Overcombust Order` release (`Purge Order`) corrected from the
  300% placeholder to raw 360% ATK AoE.
- Blaze Out of Space `Rain of Purifying Flames` now applies Enkindle per bounce hit
  (5 rolls), not as a single post-ability DoT.
- Voidranger Reaver/Distorter/Eliminator, Automaton Hound and Mask of No Thought
  cross-checked against their raw pages: current values/mechanics match.
- Check IDs: `enemy-mob-mechanics` (5), `enemy-elite-charges` (6).

### Seventh pass — full MoC 1.0 roster regression

- Added `tests/regression/enemy-moc-roster.ts` (6 cases):
  - 10 stages × 2 nodes present;
  - every displayed card resolves an authored behavior;
  - every EnemySpec has positive HP/SPD/ATK and level;
  - every ability is reachable from the AI pattern and every pattern id exists;
  - all 87 authored ability executions run without throwing and emit events;
  - a real `endgameSetup('MoC','1.0','Stage_1')` encounter completes with enemy
    actions and no logger invariant errors.
- `queueEnemyExtraAction` now emits an observable log line when it queues a unit.

### Eighth pass — variant-specific recovery / summons / Pressure

- Automaton Grizzly (Complete): `Firepower Refactor` recovery countdown added. On lethal
  it schedules a `Firepower Recovery` timer; when it resolves the Grizzly revives at 50% HP
  with a stacking +30% DMG buff. Authored approximation because raw exposes no turn/% values.
  Normal Grizzly (MoC) still dies normally.
- Stormbringer (Bug): `Willing Wind` added (state-gated by the Bug marker), summons 4
  Windspawn. Normal Stormbringer skips it.
- Automaton Direwolf (Aether Spirit Enemy): starts with 3 Pressure stacks; Pressure raises
  ATK/SPD per stack; Combat Speed-Up adds 3; Felling Order can proc a Dismantle follow-up
  and +1 Pressure (chance scales with target lost HP). Authored 5%/stack because raw gives
  no magnitude.
- Grizzly Detonation Order now arms its 2 summoned Spiders with Timed Module immediately;
  Ram is gated off while Timed Module is active.
- Added `CountdownSpec.onEnd` for dead-owner recovery timers and `summon.initialBuff`.
- Check ID: `tests/regression/enemy-variants.ts` (7).

### Remaining gaps (MoC 1.0 roster, next batches)
- Remaining enemy gaps: Grizzly Firepower Refactor values are authored (raw has none);
  Direwolf Pressure magnitude authored at 5%/stack; Stormbringer/Grizzly summoned-unit
  behavior only tested through the variant markers.
- Frigid Prowler / Voidranger / Imaginary Weaver Aether Spirit variants (Cryo-
  Extraction, on-kill immediate action, first-action advance) are not in the 1.0
  roster but still use the normal behavior fallback.
- Per-mob audit for the 33 unique MoC 1.0 enemies is tracked in
  `.opencode/plans/open-tasks.md`; bosses + half the elites received the raw pass.
- Check IDs: `tests/regression/enemy-moc-actions.ts` (11),
  `tests/regression/enemy-summons.ts` (4),
  `tests/regression/enemy-elite-passives.ts` (3).

## 2026-12-10 — Aha / Pearl / SW999 / Sparxie correction pass

### Fixed

- Aha Instant damage summary no longer appends `(Sparxie)` / `(Yao Guang)` source
  annotations; Aha cards show element totals only.
- Pearl:
  - Deep Learning's additional Ice Elation DMG is owned by **Pearl** and scales from
    the Aesthetic Archetype's stats.
  - The Enhanced Basic CB extra and E6 240% extra are Pearl-owned Ice Elation DMG;
    only the Elation Skill's ally bonus is "Elation DMG of their corresponding Type".
  - Dissolve Reason now hits only the ally's **attack target**, not every enemy.
  - Pearl's Ultimate grants the temporary CB/Punchline at the actual start of the
    Aesthetic Archetype's extra turn and removes them at its end (grant callbacks on
    `grantExtraTurn`).
- Silver Wolf LV.999:
  - Hidden MMR now increases by the same amount whenever she gains Punchline
    (`KitDef.onPunchlineGain`), including Pearl's temporary extra-turn Punchline even
    when the Ultimate targeted another ally.
  - Removed the duplicate MMR adds on Trigger Happy / Funky Munch Bean / Honkai-DMG
    Demo, which previously double-counted Punchline.
- Sparxie:
  - Straight Fire pity is now 1/7, 1/6, 1/5 ... and guaranteed on the 7th SP spent;
    it still recovers 2 SP.
  - Copy/combat text now prints `ОД: +N` for SP gains, so the +2 is visible.
- Verification: Pearl/SW999/Sparxie fixtures and goldens re-recorded. SW999 E1
  seeded aWolf-Instant count is now 11 (MMR hook changes the loop).

### Team layout / Aha extra / light-cone raw audit

- Team card details: `.pcBody-details` no longer forces `display:flex`; the
  `pcDetailsGrid` two-column layout works, so ХАРАКТЕРИСТИКИ sits in the right
  column instead of below the cone/traces.
- Yao Guang Ultimate: fixed-Punchline Aha is now queued as an **extra Aha
  Instant** (`grantAhaExtra`) instead of setting `Aha.av = 0`; Aha's main timeline
  AV no longer moves. Regression `aha-yao-extra.ts`.
- Added the five raw light cones missing from the implementation:
  `See You at the World's End!`, `Colors for Tomorrow`,
  `Upon the First Echo of "Aha"`, `No Shifts on Rainy Days`,
  `Shine Bright Like Her` (stats/passives from `lightcones.json`, icons added).
- Added `tests/golden/gear/cone-raw-audit.ts`: raw/impl name parity, rarity/Path,
  level-80 base HP/ATK/DEF and a passive-declaration gate for all 174 cones.
- `LIGHT CONE COVERAGE — 174/174 exercised` in the verification report.