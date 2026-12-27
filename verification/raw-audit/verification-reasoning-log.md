# Verification and Reasoning Log (enemy raw-mechanics pass)

Date: 2026-12-27
Scope: enemy boss/elite raw-description audit and fixes in `src/core/enemy/*`, supporting engine primitives, regressions, and audit docs.

## Source order used

1. User request (finish remaining raw-described mechanics/deviation tail).
2. Raw data: `hsr-data/enemies.json` (skills, desc, gameplayNotes, values). Read with Python/Node snippets; did not guess numbers.
3. Project docs: `docs/combat_mechanics/*.md` and `docs/tutorials/*` when a named mechanic needed rule context (Weather, Live Showdown, Amphorean Hatred, Antinomy, Status Effect).
4. Existing code behavior and tests/golden fixtures.
5. Generated audit artifact: `docs/enemies/mechanics-audit.md` (`npx tsx src/core/enemy/mechanics-audit-report.ts`).

## Reasoning flow

- Started from the audit tail (`mechanics-audit.md` missing raw skills / `Deviation:` comments in profiles) and selected high-impact bosses first.
- For each target enemy, extracted raw skill names/descriptions/notes from `hsr-data/enemies.json` and listed expected runtime behavior (trigger, target, amount, state/resource/timeline effect).
- Located implementation points with `codegraph` explore + `git grep`/`rg`/`Select-String` (profiles, mob-profiles, passive/effects/ability/TurnManager/simulator/kit).
- Checked whether an existing primitive could model the mechanic; extended shared primitives only when needed (examples: enemy summon spawn contract, `unregisterUnit` despawn, `HastenedDeath` DoT kind, `atrophy` options, battlefield/aha targeting constraints, passive hooks).
- Preferred reusable/profile-level hooks over per-hit hacks; kept character-specific logic only where the mechanic is truly unique.
- Preserved existing contracts: MoC sweep expectations, inventory counts, behavior reachability, no new mode-profile keys outside the explicit allowlist.

## Verification flow

1. Static/type check after edits:
   - `node node_modules/typescript/lib/tsc.js --noEmit` (used local TS; `npx tsc --noEmit` can resolve a different TS version on this machine).
2. Focused regressions after each batch:
   - `npm test -- enemy-raw-gaps`
   - `npm test -- inventory.ts`
   - `npm test -- behavior-reachability`
   - plus targeted suites when touched (`enemy-summons`, `enemy-states`, `atrophy-dmg`, `raw-values`, `enemy-moc-roster`, `enemy-dual-battlefield`, `profile-aurumaton`, etc.).
3. Added/updated regressions for new raw behavior:
   - `tests/regression/enemy-raw-gaps.ts` expanded with probes for Silver Knight, Soulhook, Pollux partner, Antinomy, Guide/Long Arms, Swarm, Provocateur, Unwaning, Septimus/Cacophonic, Feixiao/Wolflord, Beyond Overcooked/Blaznana/Diceroller/Yabuli, Asat Gambit, Anti-Creator Descent, Sublime mirror/Tides Below, Live Showdown/Arbiter split/Asat faces.
4. Inventory/golden maintenance:
   - Updated `tests/golden/enemies/inventory.ts` when ability/passive counts changed.
5. Full test run:
   - `npm test` (baseline known failures tracked; compared failure set, not only count).
6. End-to-end MoC audit runs:
   - `tmp_moc_audit.ts` with saved browser storage (`C:\Users\view-\AppData\Local\Temp\opencode\finitehsr-browser-storage.json`), all MoC versions/parties/enemies, `--hp-mult 10000 --cycles 8 --seed 7`.
   - Compared failed-case keys before/after; accepted only the known expected self-kill/Insatiable Vanity set.
7. Audit artifacts:
   - Regenerated `docs/enemies/mechanics-audit.md`.
   - Recorded discoveries/fixes/root causes/checks in `verification/raw-audit/findings.md`.

## Evidence standard

- A passing existing test was not treated as proof of raw correctness.
- Raw desc/notes were compared against emitted events/state/timeline (summon spawn/despawn, HastenedDeath, Death Rattle, Fragrance, Live Showdown fields, etc.).
- For risky mechanics, added a regression before/with the fix and ran focused + full suites.
- MoC sweep used as stability/invariant check across saved parties; not as sole correctness proof.

## Known limits after pass

- `mechanics-audit.md` reports 0 missing same-name raw skills, but some encounter-level behavior remains approximated (full Singularity Split choreography edge cases, Live Showdown popularity/durability economy details, exact unquantified raw constants).
- Separate working-tree UI edits (`enemyPicker.ts`, `simulationPanel.ts`) can fail UI suites unrelated to enemy mechanics.
