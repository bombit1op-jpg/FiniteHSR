# Raw Audit Findings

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

## C02–C05 — fixes applied, full section audit still open

These sections are not checked off in the master checklist yet. The engine/spec
mismatches found so far are fixed; remaining deviations are listed per character.

### C02 — Dan Heng (The Hunt/Wind)

- Raw `sp_need` is `100`; spec had `130`. Fixed
  `verification/characters/danheng/skill.json` and confirmed engine `energyMax: 100`.
- Known deviation: Talent `100204` cooldown/trigger is still an approximation.
  `src/core/debug-kits.ts` documents “E2 Talent CD collapsed to always-on”; the
  kit uses `onAllyTurnStart` + `onAllyUlt`, not true ally-ability targeting + 2-turn CD.

### C03 — Himeko (Erudition/Fire)

- Raw Ultimate cost is `120`; spec had `130`. Fixed
  `verification/characters/himeko/skill.json`.
- E6 extra Ultimate instances now go through `uiWrap`, so E2's `+15% DMG` applies.
- A4 Magma is multiplicative (`×1.2`), not additive `+20%`. Updated spec expectations:
  primary last hit `0.96`, adjacent last hit `0.576`.
- Starfire now applies Burn to every enemy hit by the Skill. Updated Burn/dot
  structure counts in the fixture.
- Remaining: A6 HP-threshold buff removal does not observe DoT-tick HP loss;
  E4 “one extra Charge per Skill Weakness Break” is still modeled per break event,
  not per broken enemy.

### C04 — Welt (Nihility/Imaginary)

- Spec Ultimate/Talent reference IDs corrected (`1100403` Ultimate, `1100404` Talent).
- E1 is `40%` of Ultimate multiplier, not `60%`.
- Talent fires per damage instance. The once-per-target gate was removed; Welt
  regression expects `5` `Time Distortion` `HIT_START` events for one pre-slowed enemy.
- E2 energy count `17` restored in `verification/characters/welt/eidolons.json`.
- Remaining: Ultimate Imprison/Weightless resistance-roll simplification;
  `welt_weightless` / `welt_slow` are not yet routed through full `applyDebuff`
  semantics.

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
- Remaining: A4 `onKill` / `onAllyKill` double-fire is suspected but unverified.

### Current evidence

- Targeted: Kafka 3/3, Himeko 2/2, Welt 5/5, Dan Heng 2/2, March 12/12.
- `npm test`: 4473 cases, 0 failed. `npm run verify`: all specs passed,
  roster 93/93, gear 169/169 · 32/32 · 28/28. `tsc --noEmit` clean.
