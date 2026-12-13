# Tutorials vs combat simulator — action-logic audit

Source: `docs/tutorials/` (66 tutorials, alioth.wiki pages 1–7). Audit date: 2026-12-13.

## Core action systems — match

- **Action Order / AV / SPD** — `src/core/timeline/Timeline.ts` (`BASE_AV/SPD`, advance, delay) and the timeline scheduler match the tutorial: lower AV acts first, SPD changes AV.
- **Action Advance / Delay / Weakness Break delay** — `ACTION_ADVANCE`, `ACTION_DELAY`, break delay are separate events; 100% advance sets AV 0.
- **Extra Turn** — `grantExtraTurn` is a real extra action, does not consume the next timeline slot; default path forbids an Ultimate during the extra turn.
- **Energy / Ultimate / Cast / Skill Point** — shared resource APIs, Energy gain/loss events, SP pool + Thrill-equivalent path.
- **Weakness / Toughness / Break / Super Break / DoT / Shield** — shared break and DoT pipelines, break state and delayed break damage.
- **Enemy Rank / Enemy actions** — authored enemy abilities, telegraphs, target rules, counters and summons all run through the shared pipeline.
- **War Armor** — `warArmor` matches tutorial: hit-count stacks, shatter damage, delay, attacker energy, post-break damage, refill at the enemy's turn end.
- **Moon Rage** — fixed in this pass: a real `Moon Rage` countdown entity is inserted into the Action Order, and its turn dispels the state across the capable pack (`tests/regression/enemy-moon-rage.ts`). The countdown now uses the raw fixed SPD (105, 60 with Howling Casket), and joining units copy the pack's Bloodlust.
- **Terror Grip** — fixed in this pass: delayed control. The first owner turn passes; the second is consumed by `Terrified` (action lock); attacking the caster once before then dispels the grip (`tests/regression/enemy-terror-grip.ts`).
- **Hoolay (Complete)** — resolves to its own authored kit: Decimation applies Terror Grip to the whole team and each cast stacks Crimson Moon's Might (+5% DMG).

## Partial / deviations found

- **Extra Turn + Ultimate**: the universal tutorial says Ultimates cannot be used during an extra turn, but several kit paths call `grantExtraTurn(..., true)`. Flagged; not changed in this pass (kit-specific intent needs one-by-one review).
- **HP Count** — no enemy runtime `hpCount` pool; units always lose HP directly.
- **HP Overload / Overloadable** — marker buffs exist, but overflow damage is not converted into a separate HP-Overload pool.
- **Shared HP** — no generic shared-HP group for enemy packs; some composite bosses approximate it with one unit.
- **Exo-Toughness** — Exo bars exist for Fugue's Cloudflame (`registerExoBar`), but enemy-side Exo-Toughness is not authored.
- **Black Tide Fever** — no composite WindShear/Burn/Shock/Bleed per-turn state or full-HP dispel.
- **Antinomy** — marker only; no "Ultimate activates but costs massive HP" rule.
- **Glory / Titanic Corpus** — not modelled; stack consumption on attack is absent.
- **Dual Battlefield / Back Row Target** — Back Row targeting exists as a `backup` flag, but the two-battlefield split is not enforced.
- **Moonhowl Lupus / Summon the Pack** — Hoolay's Irate accumulator and the Pack countdown/summons are still not modelled (raw damage value for Lupine Chase is absent from the skill list).
- **Weather / Live Showdown / Alloy Mechatron / Leviathan's Might / etc.** — encounter-specific states still need per-enemy behavior implementation.

## Next enemy-action batch

1. Enemy-side HP Count / HP Overload / Shared HP primitives (state pools with observed events).
2. Enemy Exo-Toughness bars + break event semantics.
3. Black Tide Fever composite DoT and dispel conditions.
4. Antinomy HP-cost activation, Glory/Titanic Corpus stacks.
5. Hoolay Summon the Pack / Moonhowl Lupus (Irate → Lupine Chase).
6. Then re-run the full MoC 1.0 roster + tutorial-specific probes.
