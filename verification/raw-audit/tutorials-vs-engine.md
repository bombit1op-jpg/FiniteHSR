# Tutorials vs combat simulator — action-logic audit

Source: `docs/tutorials/` (66 tutorials, alioth.wiki pages 1–7). Audit dates: 2026-12-13 (core systems) and 2026-12-14 (remaining enemy tutorial mechanics).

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
- **HP Count** — `Military Might Unstoppable` gives every unit 15 HP Count (authored; raw has no value): attacks remove one count, HP does not change, shields/healing cannot prevent it, 0 knocks down (`tests/regression/enemy-hp-pools.ts`).
- **HP Overload** — `Dying Struggle` makes every unit Overloadable: HP floors at 1, excess damage becomes an HP Overload pool, healing restores that pool first (`enemy-hp-pools.ts`).
- **Shared HP** — enemy groups tagged `sharedHp` mirror every HP loss and die together (`enemy-shared-hp.ts`).
- **Exo-Toughness** — encountered via `enemyExoToughnessPct`: the first Weakness Break grants a temporary bar, draining it triggers a second Break and removes the effect (`enemy-exo-toughness.ts`).
- **Black Tide Fever** — Revel in Destruction (80-SPD countdown) enables Undine's fever: Wind Shear/Burn/Shock/Bleed ticks at turn start, stacking refreshes, full HP dispels, Revel end dispels the pack (`enemy-black-tide.ts`).
- **Antinomy** — Ultimate is available regardless of Energy; casting costs 50% Max HP (Shield first, non-fatal) and consumes the effect (`enemy-antinomy.ts`).
- **Glory / Titanic Corpus** — Skill/Ultimate use adds Glory stacks; each stack buffs the holder; attacks remove Corpus stacks equal to Glory; 0 Corpus shatters for 10% Max HP. The Ravaged variant gains Glory per Skill Point spent (`enemy-glory.ts`).
- **Dual Battlefield** — `battlefieldSplit` assigns two battlefields; targeting and AoE cannot cross the boundary (`enemy-dual-battlefield.ts`).
- **Moonhowl Lupus / Summon the Pack** — real 105-SPD Pack countdown that summons Wolftroopers and re-arms; Irate builds from attacks while Hoolay rages and the threshold queues a real Extra Action (`enemy-hoolay-pack.ts`).

## Partial / deviations still open

- **Extra Turn + Ultimate**: the universal tutorial says Ultimates cannot be used during an extra turn, but several kit paths call `grantExtraTurn(..., true)`. Flagged; kit-specific intent needs one-by-one review.
- **Death Rattle fatal timer**: HP Overload accumulation is modelled, but the "after N turns take fatal damage" part and its raw threshold/turn count are not published.
- **Titanic Corpus stack count**: raw publishes no value; 9 is authored from the War Armor tier, and Corpus consumption is Glory-gated.
- **Black Tide Respite By The Waters**: the attack-count action advance (5 hits / 4 on Cyclonic Swarm Mother) is still not modelled.
- **Black Tide Death Rattle / Revel hit-count economy** and the Black Tide Creature summons are not modelled.
- **Hoolay phases**: Phase 3 auto-Moon Rage, Muster's Pack SPD increase, and phase-dependent summon counts (1/2/4) are not modelled; one count per action is authored.
- **Lupine Chase Calls Bloody Gleam** has no published damage value, so the Extra Action reuses Hoolay's authored rotation.
- **Back Row Target** — `backup` targeting exists, but the full Back Row/front-row formation rules are still encounter-specific.
- **Weather / Live Showdown / Alloy Mechatron / Leviathan's Might / etc.** — encounter-specific states still need per-enemy behavior implementation.

## Next enemy-action batch

1. Death Rattle fatal timer and Revel/Respite hit-count economy.
2. Enemy phase machines (Hoolay, other phase-body bosses).
3. Weather / Live Showdown / Alloy Mechatron / Leviathan's Might encounter states.
4. Then re-run the full MoC 1.0 roster + tutorial-specific probes.
