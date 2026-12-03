# Raw Audit Findings
> Gap closure pass 2026-12-03: per-character `Remaining gap` lines below are historical.
> See `### Gap closure pass` near the end for current status.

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

These sections are checked off in the master checklist. Engine/spec mismatches
found so far are fixed; remaining core gaps are listed per character and mirrored
under `Known gaps` in `.opencode/plans/ally-mechanics-reaudit.md`.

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

## C35 — Jingliu (Destruction/Ice) — verified 2026-12-03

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
