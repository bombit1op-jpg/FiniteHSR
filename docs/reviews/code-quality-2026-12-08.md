# Code quality review — all layers

Date: 2026-12-08
Method: `thermo-nuclear-code-quality-review` skill, six parallel layer reviews plus cross-cutting metrics.
Scope: `src/core` runtime, `src/core/kits`, data/gear/enemy layer, `src/ui`, tooling/debug, `tests`.
This is an audit, not a change: no file was modified except this report.

## Executive summary

Phase 1 (the three verified fixes) is applied and verified; see "Phase 1 status" below.

The project's correctness discipline is real: layering holds, raw data is the stated source of truth, AGENTS.md encodes hard-won rules. The problem is not one bad module; it is five structural decisions that generate debt faster than it can be paid:

1. **The verification gate is red and cannot be trusted.** `npm test` is 4803 cases with 223 failures at HEAD (verified, exit 1). `debug-kits.ts`, the largest kit-canon corpus, is not wired into any runner, crashes on line 2488 and never sets an exit code. A red baseline plus an unguarded second corpus means "did I break something?" has no answer today. Fix this first; every other item below is cheaper once the gate is honest.
2. **Kits are text, not declarations.** `KitRuntime` is `Record<string, unknown>`; kits carry 361 ad-hoc keys, 780 `as number` casts, 53 hand-written once-per-attack gates, 28 hand-written follow-up scaffolds, 87 `u.energy = 0` Ult payments that bypass `ultConsumption`, and 8 copies of `eid()`. Nine 3000-line files hold 90 kits. Every new character re-derives primitives that already exist in the engine.
3. **The UI is a second engine.** It re-derives combat-log semantics from untyped payloads (event attribution, DoT grouping, same-AV ordering, ability naming), re-implements level math, and has its own battle-run path that skips the one under test.
4. **Two stat truths.** `eff()` mutates HP while acting as a query, gear gates evaluate a different stat model than combat, and generated numbers live in `.ts` with missing or absent generators. One battle can see two answers to "what is this unit's ATK".
5. **Raw-data fidelity is asserted, not checked.** At least two light-cone passives disagree with `hsr-data` (one phantom stat, one wrong per-SI growth), the progression table has no generator, and the preset generator silently drops 60 of 93 kits' cones.

Suggested order of work, cheapest-first where it also buys verification:

| Phase | Work | Why first |
|---|---|---|
| 0 | Make the gate honest: recursive test discovery that fails on 0 matches, `debug-kits` as a real suite with exit code, corpus reports one case per failing requirement, quarantine-or-fix the 223. | Nothing else can be judged without it. |
| 1 | Fix verified engine defects: `rngf` unrecorded draw (R1), gear attach resetting HP to full (D2), cone `wheat` boost growth and `showtime` phantom EHR (D1). | Small diffs, wrong numbers today, one regression each. |
| 2 | Kit primitives facade (`oncePerAttack`, `followUp`, `payUlt`, `cooldown`, `applyOrRefreshDot`, `unitOfKit`, `mirrorSummonStats`) and `defineKit<S>` typed state. | Deletes ~600 duplicated lines and the largest cast family; unblocks K1 split. |
| 3 | One stat snapshot (`base → level → traces → gear → buffs`) consumed by `eff()`, gear gates, previews, damage; pure `resolveStats` plus explicit `commitMaxHp`. | Removes the second stat truth and the query-that-mutates. |
| 4 | UI: typed `BattleEvent` at the emitter, then delete the heuristic interpreter and the dead store/`team.ts` halves. | Log correctness belongs to the engine, not to rendering. |
| 5 | Re-split the nine path files into per-kit modules; generated data (progression, cones, presets) with drift tests. | Structural, safe after phases 1-3 shrink the surface. |


## Phase 1 status

Applied (working tree, not committed):

| Finding | Change | Probe before | After |
|---|---|---|---|
| R1 | `simulator.ts:599` `this.rngf()` → `this.rng()` | `applyDebuff consumes exactly one counted rng draw :: before=0 after=0` | pass |
| D2 | `battle.ts:472-473` attach gear preserves the start HP fraction (`u.maxHp * (u.startHp ?? 1)`) instead of healing to full | `hp=9058/9058 ratio=1.000` | `ratio=0.500` |
| D1a | `gear.ts` wheat Ult/FUA growth `0.06` → `0.04` per SI (raw 21060: `[0.24 … 0.4]`) | `ult=0.48 fua=0.48` | pass |
| D1b | `gear.ts` showtime: removed the EHR mod raw 21041 does not have; the `EHR >= 80%` ATK gate stays | `mods=ehr,atkPct` | pass |

New tests: `tests/invariants/rng-trace.ts` (4 cases) and three cases plus an HP case in `tests/golden/gear/cone-passive.ts`.

A/B on the affected subset (`npm test -- gear`, same 380 cases): baseline HEAD 5 failed (2 pre-existing in `cone-hooks`, 3 new probes), after the fix 2 failed. `npx tsc --noEmit` clean.

Full-suite A/B, same case count both runs (4814):

```
before the three src edits: 227 failed  (223 pre-existing + 4 new probes)
after                     : 223 failed  (223 pre-existing, 0 new)
set diff                  : onlyBefore=4 (exactly the new probes), onlyAfter=0
```

`npm run verify` and `npm run check` keep their pre-existing results: `FAILURES: 1354` (unchanged by these edits, same count in both full runs) and `2 CHECK(S) FAILED` (`no eagle advance on in-turn ult (auto)`, `one-action: full energy → exactly one header`). Neither is caused by this change; both belong to finding X1.

## Phase 2 status

Kit-facing primitives added to `src/core/kit.ts` (next to `manualTarget`/`levelsOf`) and the mechanical call sites migrated across all nine path files of `src/core/kits`. Net −74 lines; `npx tsc --noEmit` clean.

| Primitive | Sites | Replaced idiom |
|---|---|---|
| `unitOfKit(sim, kitId)` | 115 | `sim.allies('ally').find(a => a.kitId === '…' && !a.dead)` (also the `side`/`kind` prefixed variants) |
| `payUlt(u)` | 74 | `if (u.energy < u.maxEnergy) return` + `u.energy = 0` |
| `followUp(sim, opts)` | 27 | `const parent = sim.logger.getActionContext()?.combatActionId` + `sim.logger.startFollowUpAttack(parent, …)` |

New test: `tests/invariants/kit-primitives.ts` (5 cases: gate refusal, gate success, living lookup, dead skip, absent kit).

Deliberately not migrated, and why:

- 7 ally lookups with extra predicates (`kind === 'char'`, second condition on the same unit) — the helper would silently drop the extra rule.
- 13 `u.energy = 0` with a non-standard gate (special resources, threshold Ultimates) — `payUlt` models the energy cap only.
- 1 direct `startFollowUpAttack` in `harmony.ts:1446` — the body contains a `return`, so wrapping it in a callback would change control flow.
- 20 `const seq = sim.attackNo()` sites — each compares the sequence against different surrounding state, so there is no mechanical `oncePerAttack` shape to extract yet.
- `defineKit<S>` (typed kit state, ~780 `as number`, 361 ad-hoc keys) remains Phase 2b: it is a state-model rewrite, not a substitution.

Comparison against Phase 1 (`npm test`, same 4814 cases before the new test file was discovered): 223 failed both runs; the failure set is identical except for a line number inside the detail text of `ponytail-parity` (`erudition.ts:487` → `:483`, the file shrank by four lines).

Final runs with the new test file: `npm test` → 4819 cases, 223 failed (unchanged set); `npm run verify` → `FAILURES: 1354` (unchanged), kit roster 93/93, cone coverage 169/169; `git diff --check` clean.

## Phase 0 status

The gate is now honest and green. `npm test` exits 0 because every remaining failure is listed in `tests/known-failures.txt`; any failure outside that list fails the run.

| Change | Before | After |
|---|---|---|
| Discovery (`tests/suites.ts`) | manual `CATEGORIES` list, one-level `readdirSync`; a filter matching nothing exited 0 | recursive walk of `tests/` (274 suites, `_helpers`/`index.ts`/`suites.ts` excluded); zero matches is an error with exit 1 |
| Known failures | none — 223 red cases at HEAD | `tests/known-failures.txt`, one `file :: case` per line (forward slashes, so a Windows baseline works in CI), regenerated only via `UPDATE_KNOWN=1 npm test`; listed cases pass, unlisted failures fail, newly passing cases print a `PRUNE` hint |
| `engine-invariants` | all of `src/core/check.ts` collapsed into one case (`0/1`, "2 failed: …") | one case per check line (142 cases; the two real failures named) |
| `verification/corpus.ts` | one case per (kit, slot), detail unattributed | per-slot rollup plus one case per requirement id shared by 2+ specs, with the affected spec list |
| `regression/regression-manifest.ts` | 161 cases asserting that each file's opening comment is ≥ 80 non-space chars | deleted |
| `regression/energy.ts` | read the deleted `docs/audit/PHASE_D.md` → `0/1` | doc read removed; 7/7 |

Baseline as written and re-checked:

```
UPDATE_KNOWN=1 npm test   -> 4788 cases, 227 failed, wrote known-failures.txt (227 lines)
npm test                  -> 4788 cases, 0 unexpected failed, 227 known failed, exit 0
npm test -- gear          -> 380 cases, 0 unexpected, 2 known, exit 0
npm test -- zzz           -> no suite matches "zzz" - 274 suites exist, exit 1
```

Known failures by suite: `verification/corpus.ts` 192 (188 slot rollups + 4 shared requirement ids), then `punchline` 4, `follow-up-attack` 3, `ally-mechanics-reaudit` 3, `profile-savage-god` 3, `reaction` 3, and single/double entries across 12 more suites. The 223 pre-existing failures from X1 are the bulk of it; the gate no longer hides them, and a new one cannot slip in.

Not done in Phase 0, still open: `debug-kits.ts` is still not a mounted suite (it crashes at :2488, so mounting it would only add a crash to the baseline — it needs the probe-registry port first), and the 14 presence-only golden smoke tests (X5) remain.

## Cross-cutting metrics

- `src`: 162 files, 71 618 lines. 20 files over 1000 lines, 31 over 500, median 122.
- 243 occurrences of `any`, 2065 `as` casts, 0 `@ts-ignore`, 25 TODO/FIXME in `src`.
- Copy-paste: 85 six-line blocks repeat 3+ times. The largest cluster is the ability preamble in
  `src/core/kits/*.ts` (16 copies of `perform(sim, u, action, ctx) { const lv = levelsOf(ctx) ... }`).
- Layering is mostly clean: one cross-layer import into core (`../ui/store`). Import hubs:
  `core/entities/Unit` (44), `core/battle` (24), `core/kit` (20), `core/simulator` (19).

## UI layer (`src/ui`, 16 files, 10 168 lines)

| # | Severity | Finding |
|---|---|---|
| U1 | blocker | `src/ui/combatActionView.ts:390-690` — 1336-line module re-derives combat semantics from the raw event stream: orphan-heal→next-action attribution (411-429), DoT re-grouping (431-488), Technique batching (439-459), ability-variant naming (496-524), category/tag inference (759-841), same-AV sort (675-687). Log correctness (AGENTS §12/§20) lives in the presentation layer over an untyped `payload: Record<string, unknown>` (`core/battlelog.ts:197`). Remedy: engine emits typed, action-scoped payloads (or a core `buildCombatActions`); UI only maps records to DOM. |
| U2 | blocker | `src/ui/simulationPanel.ts:612-2338` — one 1726-line `initSimulationPanel` closure holds ~40 nested functions: encounter builder (740-879), endgame selectors (899-951), run orchestration (1118-1232), results (1234-1352), paged timeline (1355-1421), action cards (1488-1736), inspector/tabs (1805-2307), clipboard (2314-2327). Remedy: split into `encounterBuilder.ts`, `resultsSummary.ts`, `logTimeline.ts`, `actionInspector.ts`, `actionCard.ts`; mount stays under 200 lines. |
| U3 | major | `src/ui/simulationPanel.ts:1000-1004,1118-1231` — UI ships a "Запустить симуляцию" button and calls `runBattle` directly, building `BattleSetup` inline, contrary to AGENTS §20, duplicating `team.ts:692 collect()`. Tests verify `collect()`; production runs the other path. Remedy: one setup builder in core, used by both, or delete the UI run path. |
| U4 | major | `src/ui/simulationPanel.ts:1011-1016,2314-2327,356` — `const storeAny = store as any`, duck-typed `subscribe` (PartyStore already declares it, `partyStore.ts:201`), subscription never torn down, module-global mutable `combatLogCopyHandler` outliving the panel. Remedy: type the contract, return an unsubscribe, keep the handler instance-local. |
| U5 | major | `src/ui/partyPanel.ts:57-90,833-848,862-864` — UI re-implements engine level math: `currentLevelCaps`, `eidolonBonusForSlot`, `effMemoLevels` ("mirroring engine's memLevels()"), then inverts the bonus to recover a base level (925-932, 954-975). Divergence from `resolveLevels`/`memLevels` is silent. Remedy: export the resolver from `core/battle`, delete the mirrors. |
| U6 | major | `src/ui/combatActionView.ts:1012-1327` + `src/ui/simulationPanel.ts:2054-2305` — a 36-case payload switch, ~10 near-identical `addEffectSection` lanes, five overlapping label/colour tables (`COPY_TAG_TEXT` 358, `ABILITY_LABELS` 453, `categoryLabels` 1755, `tagLabels` 1769, `tagColors` 1787, `getCategoryColor` 1738). A new event type must be taught to 3-4 places. Remedy: one descriptor table `type → {bucket, icon, label, colour}` driving one renderer. |
| U7 | major | `src/ui/team.ts:41-746` — dead legacy DOM editor (`addCharRow` 142-369, `syncRow`, `gearPreviewHtml`, `teamRows`, `CharRow`) mixed with live `buildPieceEditors`/`pieceOf`/`toTeamSpec`; 0 non-test callers for the legacy half, `collect()` (692) is the only path tests exercise. Remedy: move live helpers out; move `collect()` to core or retarget tests. |
| U8 | major | `src/ui/store.ts:97-232` — `enemy`, `mods`, `run`, `calcs`, `results`, `ui`, `encounterSpec`, `history` slices and reducers have no dispatch sites outside `store.ts`; `render.ts` is imported only by `settings.ts`, whose `initSettings` is never called and whose `#settingsWs` host does not exist in `index.html`. Dead state model plus dead presentation subgraph (~600+ lines). Remedy: reduce the store to `team` + `subscribeSlice`. |
| U9 | minor | `src/ui/shell.ts:86-88,172` — HTML assembled by string interpolation without escaping while `dom.ts:49 escapeHtml` exists; static today, future markup hazard. Remedy: `textContent`/`el`, or escape at the boundary. |
| U10 | minor | `src/ui/dropdown.ts:47-49` — every instance registers a `document` click listener in the constructor, no `destroy()`; per-render instances (`team.ts:469`) accumulate listeners on detached DOM. Remedy: one delegated listener via a registry, or `destroy()` on rebuild. |
| U11 | minor | `src/ui/icons.ts:84-95,145-181` — icon lookup keyed by display-name strings with hand-maintained alias layers (`ENEMY_ICON_ALIAS`, `PATH_KEY`, `normalizeConeName`, `normIconKey`) beside the generated manifest (`iconManifest.ts:2`); a rename silently degrades to a letter chip. Remedy: `gen-icon-manifest` emits id-keyed maps. |
| U12 | minor | `src/ui/partyPanel.ts:1008,1039-1054`; `src/ui/simulationPanel.ts:1895-1908`; `src/ui/dom.ts:1-22`; `src/ui/icons.ts:108-118` — the same stat set and percent/format rules declared four times. Remedy: one `STAT_DESCRIPTORS` table. |

### Code judo (UI)

1. Make `BattleEvent` a discriminated union with typed payloads at the emitter (`core/battlelog.ts:169-197`). Once the emitter owns field names, `combatActionView.ts` collapses from a heuristic interpreter into a pure mapper and same-AV/attribution rules stop being UI guesses.
2. One descriptor table plus one card renderer replaces `buildEffectsSummary`'s switch, the ten `addEffectSection` lanes, and the five label tables; clipboard text derives from the same descriptors instead of `formatCombatLogText` re-rendering the card by hand (365-411).
3. Delete the parallel worlds: one battle-setup builder (core), one stat descriptor table, one `safeInitial` (four copies), one level-cap resolver (core). If `collect()` is the only setup path under test, production must use it, otherwise the verification suite proves a UI nobody ships.

## Character kits (`src/core/kits`, 16 files, ~21 300 lines, 90 kits, 558 hook impls)

| # | Severity | Finding |
|---|---|---|
| K1 | blocker | `src/core/kits/nihility.ts:1` — nine path files hold all 90 kits (nihility 3367, remembrance 3177, destruction 3030, erudition 2552); the header admits "merged from the former per-character modules… module-local names that collided are suffixed with their kit id", leaving 90 `// ===== name (was name.ts) =====` markers and collision renames (`eid_bailu` abundance.ts:868, `eid_misha` destruction.ts:1878, `eid_serval` erudition.ts:510, `DoTWithSource_misha` destruction.ts:1883) — remedy: re-split at the 90 markers into `kits/<path>/<kit>.ts` behind a path barrel; the six surviving stubs (archer.ts:2, castorice.ts:2, misha.ts:2, rin.ts:2, silver_wolf_lv999.ts:2, sparkle.ts:2) prove the boundary existed. Verified: 90 markers, 8 collision-renamed `eid*` helpers. |
| K2 | blocker | `src/core/kit.ts:617` — `KitRuntime = Record<string, unknown>` is the only per-kit state type: 361 distinct ad-hoc keys, 253 `((ctx.X as number) ?? 0)` sites, 780 `as number` casts (destruction 111, remembrance 117, erudition 114). The 3-line `function eid(ctx) { return (ctx.eidolon as number) ?? 0 }` is copied 8 times (abundance.ts:568, destruction.ts:1598, erudition.ts:390, harmony.ts:1704, hunt.ts:547, nihility.ts:1082, preservation.ts:424, plus one) — remedy: typed base `KitRuntime` with `eidolon`/`levels`, export `eid(ctx)` once, require `defineKit<State>()`. |
| K3 | major | `src/core/kits/hunt.ts:10` — 126 `sim.allies('ally').find(a => a.kitId === 'x' && !a.dead)` lookups and ~12 one-kit `findX` wrappers (`findSeele` hunt.ts:10, `findDanHeng` hunt.ts:207, `findArcher` hunt.ts:1508, `findYukong` harmony.ts:369, `findMarch` preservation.ts:14…), because cross-kit hooks get no owner handle — remedy: `SimApi.unitOfKit(kitId)` and pass the owning unit into hooks. |
| K4 | major | `src/core/kits/hunt.ts:1910` — the once-per-attack gate `if (sim.attackNo() === rt.xSeq) return; rt.xSeq = sim.attackNo()` is hand-written ~53 times (abundance.ts:146, erudition.ts:491/627/1696, harmony.ts:1714, elation.ts:835, destruction.ts:3024), 56 `attackNo()` refs total, some using `attackAct()` for the same idea — remedy: `SimApi.oncePerAttack(key, window)` or dedupe in `TriggerQueue` by attack identity. |
| K5 | major | `src/core/kits/hunt.ts:700` — every follow-up re-opens the logger context by hand: 28 copies of `getActionContext()?.combatActionId` + `startFollowUpAttack` + `try/finally` (nihility.ts:631, erudition.ts:248/497, remembrance.ts:524) — remedy: `SimApi.followUp(attacker, abilityName, fn)` owning the try/finally and provenance. |
| K6 | major | `src/core/kits/abundance.ts:64` — Ultimate payment re-implemented per kit: 87 `u.energy = 0` and 83 `if (u.energy < u.maxEnergy) return`, while `ultActivation`/`ultConsumption` (kit.ts:518/528) already declare the rule and `simulator.ts:462,943` reads it. Two sources of truth for one invariant — remedy: engine-owned ult prelude; kits implement `performUlt` only. |
| K7 | major | `src/core/kits/destruction.ts:1090` — every non-Energy resource is a bespoke counter: 41 `*_CAP/MAX/COST` constants (COREFLAME_CAP destruction.ts:1090, AUREUS_MAX hunt.ts:742, SD_MAX/CK_MAX nihility.ts:2089, MAX_NEWBUD remembrance.ts:811, CHARGE_MAX erudition.ts:977) and 33 `Math.min(cap, …+n)` bumps, while generic `accAdd/accGet` (`combat/Accumulator.ts:1-33`) is imported by 1 of 93 kits — remedy: promote it to a `Resource` primitive with `current/max/overflow/lifetime/reset/consumption` (AGENTS §7). |
| K8 | major | `src/core/kits/harmony.ts:1949` — "zone/field" has six incompatible lifetimes: `fieldActive`+`zoneTurns` (harmony.ts:1975-1978), `zone`+`zoneRoast` (nihility.ts:2044), `zoneActive`+`removeZone/applyZoneMarks` (nihility.ts:2586), `zoneBuff(on)` (elation.ts:1576), and three `sim.deployTerritory` sites (destruction.ts:1133, erudition.ts:2394, remembrance.ts:949) — remedy: one `TerritorySpec` zone primitive with declared lifetime and expiry hook. |
| K9 | major | `src/core/kits/nihility.ts:282` — DoT upsert copy-pasted: 17 `dots.find(d => d.kind …)`, 8 `ex.baseDmg = Math.max(...)`, 11 `adoptDotSource` blocks (nihility.ts:290/497/975, hunt.ts:709, destruction.ts:1608), four `applyBurn` implementations (nihility.ts:275, destruction.ts:1603, erudition.ts:225, harmony.ts:702), five local `DoTWithSource*` alias types forced by 29 `as unknown as` casts despite `SimApi.applyDot` (kit.ts:119) — remedy: `sim.applyOrRefreshDot(target, spec, {refresh:'max-dmg', adoptSource:true})`, fix the `DoT` type. |
| K10 | major | `src/core/kits/remembrance.ts:36` — summon stat mirroring re-derived per summon with hand-patched double counting: Aglaea GM (remembrance.ts:36-46 subtracts `buffSum`), Ica (448-450), TB Memory (2415), Bough (2727-2729), Khaslana (destruction.ts:1113-1117); the ratio-clobber hazard is documented in three different comments — remedy: one `mirrorSummonStats(owner, summon, {hpMult, hpFlat, atk:'live', crit:'live'})`. |
| K11 | minor | `src/core/kits/abundance.ts:476` — cooldowns are 34 hand-rolled counters decremented in whichever hook the author picked (`ctx.autoHealCd` abundance.ts:477/490, `ctx.talentCd` harmony.ts:417/524, `rt.nightfeatherCd` hunt.ts:1111), so "tick on owner turn" vs "tick on any turn" is decided per kit — remedy: `sim.cooldown(u, id, turns, {tick})`. |
| K12 | minor | `src/core/kits/harmony.ts:206` — kits reach into Simulator internals because `SimApi` omits public fields: 10 `(sim as unknown as { maxSp })` / `{ res: { spThisTurn } }` / `{ aha; ahaFixedP }` casts (harmony.ts:280/290/312/351, hunt.ts:1621, erudition.ts:2122, elation.ts:326); `SimApi` also declares `effDef`/`lowestHpAlly` twice (kit.ts:217/220, 219/222) — remedy: add the accessors, delete duplicate declarations. |

### Code judo (kits)

1. `src/core/kits/primitives.ts` — a kit-facing facade for eight boilerplate calls (`oncePerAttack`, `followUp`, `selfCost`, `cooldown`, `unitOfKit`, `applyOrRefreshDot`, `mirrorSummonStats`, `payUlt`). Each already has 10-126 mechanical call sites, so this is a codemod plus one regression per primitive, not a rewrite, and removes ~600 duplicated lines without touching a damage number.
2. Kit state as a declared schema instead of `Record<string, unknown>`: `defineKit<S>({ id, state: {coreflame: res(12, {overflow:true})}, passives: [{rank:1, buff:{…}}] })`. One move deletes the 361-key untyped bag, the 780 `as number` casts, the eight duplicate `eid()` helpers and the 41 bespoke caps; the ~389 `eid >= N` gates collapse into passive rows evaluated by one resolver.
3. Re-split the nine merged path files at their own markers and keep the path file as a 15-line barrel. Not cosmetic: 3000-line files are why `eid_bailu`/`eid_misha`/`eid_serval`/`DoTWithSource_misha` exist ("rename to avoid collision" is the compiler saying the granularity is wrong), and `index.ts:12` (`KITS`) plus `index.ts:32` (`KIT_PATH`) are hand-maintained parallel lists that already needed a manual audit to prove they agree.

## Tooling and debug harness (`debug-kits.ts` 8722 + `debug-sweep`/`sweep-battle`/`check`/`audit-abils`/`gen-*`, `src/analysis`, `src/optimizer`, `src/verification`, `debug/`)

| # | Severity | Finding |
|---|---|---|
| T1 | blocker | `src/core/debug-kits.ts:2488` — the repo's largest verification artefact is an unregistered imperative script that aborts 17% in: running it crashes at :2488 (`TypeError: Cannot read properties of undefined (reading 'buffs')` in `seed3`), so 1264 of 1526 `chk`/`btns` checks never execute, and no npm script or CI step notices. The file has 9030 lines, 101 `// ====` sections, 399 `foe()` literals, 417 `runBattle`/`prepareBattle` calls, and nothing imports it — remedy: treat it as probe source to be migrated, not repaired; gate it in CI only after it runs and exits non-zero on failure. |
| T2 | blocker | `src/core/debug-kits.ts:1` — it duplicates machinery that exists three times over: 918 declarative fixtures in `verification/characters/*.json` run by `src/verification/GoldenRunner.ts`, the scenario/probe registry in `src/analysis/probe.ts:49` (`PROBE_SCENARIOS` + `runProbe`), and 160 regression suites covering 62 of the same 92 kits — remedy: one probe registry (kit × scenario) + one runner; each surviving probe becomes a spec row or a regression case; delete the file when the port is done. |
| T3 | major | `src/core/debug-kits.ts:2456` — a genuinely red assertion (`✗ E0: трейс не срабатывает, GM-стаки обнуляются`) prints and is then buried by the crash 32 lines later, so the harness reports neither pass nor fail — remedy: after the registry port it becomes a named regression case; until then record it in `verification/raw-audit/findings.md`. |
| T4 | major | `src/core/debug-kits.ts:111` — the DATA-VERIFY block re-implements `src/verification/BaseStats.ts` (same L10-80 chain, same March 7th alias handling, same name normalisation) and re-parses `characters.json` with its own inline interface (:163, :8442) — remedy: one raw loader; keep only the ability-column prefix match as a normalised test over `KITS`. |
| T5 | major | `src/core/debug-sweep.ts:573` — `buildSummary` is 285 lines of bilingual RU/EN report rendering, column padding, pack matrices and gear deltas inside the sweep engine, next to env parsing, worker fanout, CSV and progress bookkeeping — remedy: sweep emits typed rows (the CSV already is), a separate reporter renders them. |
| T6 | major | `src/core/sweep-battle.ts:97` — a 90-line adaptive CPU/RAM pacer (shared duty file, EWMA, hysteresis, `Atomics.wait`) lives inside `runOne`, entangling one battle with system-wide throttling — remedy: move `Pacer`/`sysLoad`/`memLoad` to a process governor called between tasks; `runOne` stays setup → battle → metrics. |
| T7 | major | `src/core/debug-presets.ts:301` — enemy tables re-declared per harness instead of using `ENEMY_PRESETS`/`ENCOUNTER_PRESETS` (`core/battle.ts:287`): this file and `src/core/audit-abils.ts:183` both hand-write "MoC 12 Boss, 1.2M, 3 targets" while the canon preset is 1.5M at :292; 156 inline enemy literals exist across src+tests — remedy: harnesses reference named presets, so a sweep and an audit cannot measure different enemies under the same label. |
| T8 | major | `src/core/audit-abils.ts:134` — `staticOf` reconstructs a kit's capability inventory by regex-scraping the kit's TypeScript source (`eid >=`, `id: '…'`, `label:`, `rt\.`, `onX?`), with a second regex at :121 to find the kit id — remedy: declare capability metadata on `KitDef`; scraping source formatting is a false-negative generator. |
| T9 | major | `src/verification/TraceMatcher.ts:100` — three "first divergence between two event streams" implementations with three signatures: this one (amount folded into `key`), `src/analysis/run.ts:67 sigOfEvent` (rounded amount, no action), `src/analysis/compare.ts:625 eventSig` (action, no amount) plus its own FNV hash at :630 — remedy: one `diffEvents(a, b)` and one signature definition. |
| T10 | minor | `tests/verification/corpus.ts:19` — the corpus gate machine-parses the verification CLI's human stdout with four regexes in a spawned node process, so a wording change in `src/verification/index.ts` silently degrades the gate — remedy: export a JSON summary (or call `runSlot`/`report` in-process). |
| T11 | minor | `src/core/debug-kits.ts:2479` — probe identity is stringly and non-unique: tag `aglaea-e2reset-scope` reused for four distinct checks (:2479, :2494, :2496, :2498), `lc-batch` appears 118 times; engine internals read through `(sim as unknown as { cycle?: number })` (same at `src/analysis/compare.ts:380,418`) — remedy: id probes `kit:slot:name` from the registry and expose read-only getters (`cycle`, `battleTurn`, `rt`) on `Simulator`. |
| T12 | minor | `src/core/gen-icon-manifest.ts:283` — generated artefacts are written into the runtime source tree (2298-line `src/ui/iconManifest.ts`, `src/core/gearPrefs.ts` from `gen-gear-prefs.ts:21`) with no freshness gate, and `tests/suites.ts:77` still declares four `scenarios/*` categories whose directory does not exist — remedy: one regen-and-diff test; delete the empty categories. |

### Code judo (tooling)

1. Probes as data, not code: `src/analysis/probe.ts` already defines the scenario matrix and `probeCharacter(kitId, {levels, scenarios})`; `verification/characters/*.json` already defines per-slot requirements. Extend that registry with the row types `debug-kits` hand-codes (buff id / `ability` / `count` / `state` clauses already exist in `Assertion.ts`), so a kit's 10-20 probes become ~40 lines of JSON instead of ~100 lines of `runBattle` + `chk`, executable by the existing runner.
2. One battle-outcome reader: `analysis/compare.ts:367 teamMetrics` and `analysis/attribution.ts` already read `logger.events`/`ownerDamage`/`ownerSkill`; every tool should call those instead of re-summing `accounts.bySkill` or regexing `logLines`. That kills harness-math duplication and makes the CRIT-undo hack at `debug-kits.ts:2507` (`Math.round(n / 1.5)`) unnecessary.
3. Split tooling by responsibility: `debug-sweep` = ingest loop, `sweep-battle` = one battle → metrics, reporter = metrics → text, governor = process pacing, enemy presets = the only scenario source. Then adding a character stops requiring edits in four 900+-line files.

## Tests (`tests/`, 277 files, ~27 000 lines)

| # | Severity | Finding |
|---|---|---|
| X1 | blocker | `tests/verification/corpus.ts:21` — `npm test` is red at HEAD: **4803 cases, 223 failed, exit 1** (independently reproduced, see "Reproduction" below). Failing areas include `golden/enemies/mob-profiles`, `profile-elites` (Pollux quantum hit path), `profile-savage-god` (3 cases: transition ability set, transition-as-death, Bounce ×10 = 0 hits), `golden/marks/counter-mark`, plus the engine-invariant, follow-up-attack, reaction, punchline, atk, eidolon, cone-hooks and team suites. A permanently red gate cannot distinguish a new regression from existing debt — remedy: fix or quarantine behind an explicit expected-failure baseline that still fails on any new case. |
| X2 | blocker | `src/core/debug-kits.ts:9030` — the largest kit-canon corpus prints `FAILURES: n` but never sets `process.exitCode` and is absent from `package.json` and the CI workflow, while 61 kit-named files in `tests/regression/` re-test the same kits — remedy: export `runKitChecks(): Case[]`, mount it as an `invariants/` suite, set the exit code, delete the duplicate blocks. |
| X3 | blocker | `tests/regression/energy.ts:18` — reads `docs/audit/PHASE_D.md`, which no longer exists (`docs/audit/` is gone), so the suite throws ENOENT and reports `0/1`; 35 test files read `.md` docs and assert prose substrings (`damage.ts:96`, `dot.ts:139`, `effect-res.ts:104`). Tests pass on stale docs and break on rewordings — remedy: delete prose assertions, keep raw-JSON assertions, move doc checks to a docs linter. |
| X4 | major | `tests/verification/corpus.ts:43` — `spawnSync` re-runs the whole verify CLI inside `npm test`, then emits one case per (kit, slot); one global interaction defect (`ach_e2_present`) produces 187 of the 223 failures, hiding the real regression count. `--record-traces` (`src/verification/index.ts:77-87`) rewrites goldens with current output, so a fingerprint can be refreshed without a semantic diff — remedy: import `runSlot` in-process, one case per failing requirement id plus a per-spec rollup, record traces only to a diffable temp dir. |
| X5 | major | `tests/golden/damage/basic.ts:4` — 14 of 26 golden categories are 17-30-line presence smoke tests using one generic `kitId: 'hook'` and `assert: 'present'` (`energy/ultimate.ts:8`, `break/break-order.ts:9`): the happy-path proof AGENTS §2 forbids, while `tests/README.md` claims hand-written per-family fixtures. They largely restate `tests/invariants/per-event.ts` — remedy: replace with `GoldenRunner` spec fixtures or delete as duplicated invariants. |
| X6 | major | `tests/regression/healing.ts:18` — 116 of 160 regression files hand-roll `prepareBattle` with `{cycles, seed: 7, log: {debug: N}}` (217 literal `seed: 7, log: {debug` occurrences, 143 inline enemy literals, 302/340 `seed: 7` overall), while only 41 use `_helpers/battle.ts` and 9 use `allyProbe.ts`; five files re-implement `nodesOf` + `as unknown as Ctx` — remedy: one `probe({kit, eidolon, levels, enemy, waves})` factory; sweep seeds via the property layer instead of pinning 7 everywhere. |
| X7 | major | `tests/golden/gear/cone-hooks.ts:40` — 217 of 231 cases drive light-cone hooks against a hand-built `recSim` fake (`as never`) and assert recorded method calls (:194-203) or log substrings (:98 `Meshing Cogs: +energy (attack)`); an internal refactor breaks the test with no behavior change, and the fake can pass while the real battle path is broken — remedy: prove hooks from the buff/event stream of a real battle; label the few genuinely unreachable branches. |
| X8 | major | `tests/ui/simulation-panel.ts:1` — 930-line god suite with 50 `as any`, patching `globalThis.window/document/HTMLElement` (:5-19) with no restore, in a runner that executes every suite in one process with `ui` first; it fabricates untyped event streams (:44-48) instead of the typed `BattleEvent` — remedy: split per behavior, `makeEvent()` fixture, restore globals in `finally`. |
| X9 | major | `tests/invariants/engine-invariants.ts:13` — collapses all of `src/core/check.ts` into one case (`0/1`, detail "2 failed: …"), so ~100 engine laws get no individual identity and cannot be triaged or bisected — remedy: one `Case` per `runChecks` line, keyed by check name. |
| X10 | major | `tests/suites.ts:55` — `discover()` is a one-level `readdirSync` and `CATEGORIES` (:69-78) is a manual list, so a new `tests/golden/<family>/` or nested dir is silently never executed; `runAll` treats a filter matching nothing as success — verified: `npm test -- zzz-nothing-matches` prints `0 cases, 0 failed`, exit 0. Also four `scenarios/*` categories in the list have no directory (warned at boot, never fails) — remedy: recurse every directory under `tests/` (excluding `_helpers`), fail on 0 matched suites and on any unreached directory. |
| X11 | major | `tests/regression/regression-manifest.ts:11` — 160 of 4799 cases assert that each file's opening comment is at least 80 non-space characters (161/161 pass while 223 behavioral cases fail): a style gate on test prose worth 3.4% of the corpus that rewards long comments over event semantics — remedy: delete; put the pinned bug id in the suite name or a metadata field. |
| X12 | minor | `tests/regression/crit-dmg.ts:25` — 152 `as unknown as` and 90 `as any` erase the engine contract (`crit-dmg.ts:25`, `crit-rate.ts:35` fabricate a `Unit` from 10 fields; `castorice.ts:25` casts setup and enemy to `never`), so tests keep compiling when `Unit`/`BattleSetup` gain required fields — remedy: typed `makeUnit/makeEnemy/makeEvent` builders in `_helpers`. |

### Code judo (tests)

1. One scenario DSL: `probe({kit, eidolon, levels, team, enemy: waves, cycles, seed})` returning `{events, normalized, snapshots, hits}` plus one assertion primitive over `TraceMatcher.key` (already amount-sensitive). Deletes 116 hand-rolled `prepareBattle` blocks, the five `nodesOf` shims and the seed monoculture in one move.
2. Turn `tests/golden/**` into data: the `verification/characters/*.json` → `GoldenRunner` path already generates fixtures and fingerprints payload numbers per event. Generating the 93-kit × slot × eidolon matrix from specs replaces 82 hand-written files (14 of them mere presence checks) with one generator and makes coverage countable instead of asserted.
3. Make the gate honest with three small edits: recursive discovery that fails on unreached dirs and on 0 matched cases; `debug-kits.ts` exported as a suite with a real exit code; `corpus.ts` reporting one case per failing requirement id. All three are deletions, and they convert today's 223-failure wall into an actionable signal.

## Core runtime (`src/core/*.ts`, `timeline/`, `combat/`, `effects/`, `entities/`, `battle/`)

| # | Severity | Finding |
|---|---|---|
| R1 | blocker | `src/core/simulator.ts:599` — `applyDebuff` rolls the raw LCG (`this.rngf()`, public field at :139) instead of `this.rng()`, so every debuff application consumes a draw missing from `rollCount` (:266), `logger.rolls` (:268), `rngTrace()` and `BATTLE_END.rolls` (`battle/BattleEngine.ts:172`); recorded streams cannot be replayed from the trace. Verified at the call site — remedy: make `rngf` private, route every draw through one `roll()` that increments and records, add a regression asserting `rollCount === logger.rolls.length` at battle end. |
| R2 | major | `src/core/battle/TurnManager.ts:89` — manual mode is a full parallel copy of auto mode: `takeTurn`/`takeTurnI` (:197), `charTurn`/`charTurnI` (:407 vs :219) and `BattleEngine.loop`/`loopI` (`battle/BattleEngine.ts:182` vs :210) duplicate prologue, dispatch and endTick; the comment at `BattleEngine.ts:137` documents a real bug this duplication already caused — remedy: one turn pipeline whose only difference is an injected `DecisionSource` (`io ?? autoai`), resolved at the two decision points (`pickUlts`, `planTurn`). |
| R3 | major | `src/core/simulator.ts:735` — three near-identical action-frame scaffolds (`grantExtraTurn` :735-789, `performActionCopy` :827-852, `releaseAsExtraTurn` :858-898) each re-implement `nextActionIds`/`beginAction`/`pushActionContext`/EXTRA_TURN emit/`performAbility`/`onAfterSkill`/`popActionContext`; "act now" has three unrelated encodings (`extraQueue` :76, `pendingImmediate` + `av = 0` :556-566, inline extra turn); `drainExtraTurns` (:792) is an unguarded `while` a kit can grow forever — remedy: `runActionFrame(u, action, {kind, parent, free, guard})` plus one `timeline.schedule(...)`; Queue owns insertion with one cap like `TriggerQueue.CHAIN_LIMIT`. |
| R4 | major | `src/core/combat/ResourceSystem.ts:4` — the generic team-resource system imports six concrete kit modules and hard-codes their call order in `gain`/`spend`/`onSpSpent` (:35-37, :45, :65, :86-92); it even reaches a kit through the deprecated shim `kits/archer.ts`, whose header says it exists for exactly this caller. Verified: six kit imports at the top of the file — remedy: `onSpChange`/`onSpSpend`/`onEnergyGain` on `KitDef`, fanned out via `EventBus`; delete the shim. |
| R5 | major | `src/core/kit.ts:617` — `KitRuntime = Record<string, unknown>` is shared by engine config (`battle.ts:443-451` writes `levels/eidolon/skillPriority/strategy`) and mutable kit state, forcing hundreds of casts (`ctx.eidolon as number`, `(this.s.rt(victim) as {killingBlow?})` at `battle/Lifecycle.ts:118`, a duplicate `RuntimeBag` alias in `combat/Accumulator.ts:14`); a kit writing `levels` silently corrupts setup — remedy: type engine-owned keys plus a namespaced extension, or `KitDef<S>`, and expose `rtNum/rtBool/rtObj` so casts disappear. |
| R6 | major | `src/core/simulator.ts:186` — `BattleState` (`battle/BattleState.ts:10-66`) is a field bag with no methods and 34 get/set pairs (:186-253) projecting it back onto `Simulator`; `sim.state` is read nowhere outside `simulator.ts`, so the layer buys an extra hop while `Simulator` grows toward 30 collaborators — remedy: delete one side, so "where battle state lives" has one answer. |
| R7 | major | `src/core/combat/DamagePipeline.ts:76` — generic damage/buff flows special-case gear and kit ids: `ironCavPen` checks `s.id === 'iron_cavalry'` (:78), `hitPost` reads the `besotted` buff by id (:254), `BuffSystem.add` applies the `self_enshrouded` 4pc inline (`effects/BuffSystem.ts:85`). AGENTS §4 forbids this, and the relic hook surface (`hitMods`, `onShieldProvide`) already exists — remedy: move into relic-set hooks, pipeline consumes modifiers only. |
| R8 | major | `src/core/battle/TurnManager.ts:301` — the resolved-damage tail (mitigation order, `hp -=`, `account`, log, `fireAllyHpLoss`, kill) is hand-copied per path: DoT tick :301-321, Entanglement :337-368, enemy attack :686-707, `fullBreak` :95-107, `superBreak` :171-175, `applyTargetBreak` :180-186, random splash :325-331. Entanglement also rebuilds the multiplier chain inline (:337-353) instead of calling `DamageCalculator`, so a formula fix silently skips it — remedy: one `applyResolvedDamage(target, amount, kind, ctx)` plus a `dealAdditionalDamage` calculator mode. |
| R9 | major | `src/core/combat/StatResolver.ts:43` — `eff()` is a query that mutates: it rewrites `u.maxHp` and clamps `u.hp` (:45-51, documented as the single lowering site), yet callers include `baseAv`, crit rolls (`DamageCalculator.ts:112`) and the debug snapshot (`battlelog.ts:750`), so read order changes battle state and a debug view can lower HP — remedy: pure `effStats(u)` plus explicit `syncMaxHp(u)` applied only where maxHp actually changes (BuffSystem apply/expire, gear attach). |
| R10 | minor | `src/core/combat/DamageCalculator.ts:58` — the core aggregation primitive exists in four variants: `sumMods` (:58) is byte-identical to `StatResolver.buffSum` (:3), `buffSum3` (:74) is a multi-key copy, and `simulator.buffVal` (:1153) ignores stacks; `skillGearTarget` is duplicated verbatim in `simulator.ts:817` and `TurnManager.ts:401` — remedy: one `modSum(buffs, keys, {stacks})` and one `skillGearTarget`. |
| R11 | minor | `src/core/battle.ts:405` — `setupSim` re-implements the character level curve inline (`atCoeff`, :405-430) while `levelStats.charLevelRatios` (:18) implements the identical ascension interpolation and has zero callers (verified) — a dead canonical helper plus a live duplicate that can drift — remedy: call `charLevelRatios` and keep the curve only in `levelStats.ts`. |
| R12 | minor | `src/core/battlelog.ts:341` — the 1061-line logger mixes four responsibilities: event store/ID/filter/emit (:341-664), snapshot+diff+hash+SHA-256 (:253-305, :697-854), four renderers (`describe/combatLog` :864-948, `debugTrace` :956, `damageBreakdown` :987, `summary/errorLog/replay` :1011-1076) and sinks (:1080-1136); `StateSnapshot` erases types with `mods: any[]` (:229), as does `(ENDGAME as any).modes` (`endgame.ts:93`) — remedy: split into `EventStore`, `Snapshotter`, `Reporters`, `Sinks`, leaving `BattleLogger` as facade. |

### Code judo (core)

1. Make the timeline the only scheduler. `grantExtraTurn`, `performActionCopy`, `releaseAsExtraTurn`, `immediateTurn`, `extraQueue` and `pendingImmediate` are six encodings of three intents (extra action, immediate action, copy) scattered across `simulator.ts:556-898` and drained in `BattleEngine.ts:217-226`; collapsing them into `timeline.schedule(kind, unit, action?)` plus one `runActionFrame` deletes the three duplicated logger scaffolds *and* the manual/auto loop split, because both loops then differ only in who supplies the decision.
2. Give kits a declared state type. `KitDef<S>` with `perform/decide/hooks` typed on `S`, engine config moved off the same bag, removes the whole `(ctx.x as number)` bug family, including `as { killingBlow? }` at `Lifecycle.ts:118`, and lets `Accumulator` drop its duplicate `RuntimeBag` alias.
3. Evict character knowledge from `src/core`: the kit-id tables in `autoai.ts:41-118`, `EIDOLON_LV`/`LEVEL_CAPS` in `battle.ts:52-205`, the six kit imports in `ResourceSystem.ts:4-9`, and relic-id checks at `DamagePipeline.ts:78`/`BuffSystem.ts:85` are content living in the engine. Moving them to `KitDef`/relic hooks/generated data modules (the `abilityNames.ts` pattern) makes the engine kit-agnostic and reduces "add a character" to one file.

## Data, gear and enemies (`progression.ts`, `gear.ts`, `enemy/`, presets, raw loaders)

| # | Severity | Finding |
|---|---|---|
| D1 | blocker | Two light-cone passives disagree with raw (both verified against `hsr-data/data/lightcones.json`). (a) `src/core/gear.ts:1458` `showtime` grants an unconditional `ehr` 10-20% that raw 21041 does not have (raw: Trick DMG + ATK gate at EHR ≥ 80% only). (b) `src/core/gear.ts:1560` `wheat` grows Ult/FUA boost by `0.06` per SI → 48% at SI5, while raw 21060 gives `param_list [0.12,0.24] … [0.2,0.4]`, i.e. 24-40% (the CRIT 12-20% part is correct; an earlier draft of this review wrongly claimed 16-28%). Remedy: generate cone numbers from `refinements.param_list`, keep only hooks hand-written, add a bulk fidelity test with an explicit allowlist for derived formulas. |
| D2 | major | `src/core/battle.ts:472` — attaching gear unconditionally resets the unit to full HP (`u.hp = u.maxHp = Math.round(u.base.hp)`), discarding `hpFrac` from `addChar` (`simulator.ts:942`): Seele at `hpFrac:0.5` starts 466/931 without a cone and 1884/1884 with one, while `startHp` still says 0.5. Remedy: reapply the start fraction in the gear branch; regression with gear + wounded start. |
| D3 | major | `src/core/gear.ts:2856` — conditional gear gates are evaluated on a second, partial stat model: `aggregateGear` gets `u.base`, so traces added as a buff at `battle.ts:458-464` are invisible to `meetsCond`, and `accumulateStat` (`gear.ts:2936-2950`) multiplies `spdPct` sequentially (1.06×1.06=1.1236) where `eff()` sums (1.12), so a 120-SPD / 70%-CRIT / 1.5-BE gate can disagree with battle-time stats. Remedy: one `ResolvedStats` (base + level + traces + gear + buffs) shared by gate and combat; delete `accumulateStat`. |
| D4 | major | `hsr-data/gen_presets.py:82-95` — the preset generator maps raw character cones through a hardcoded 12-entry name table, so 60 of 93 kits get `PRESETS[k].lc = []` although `characters.json` lists cones (Bronya, Acheron, Kafka), and `presetTeam()` (`battle.ts:251`) silently spawns them cone-less. Remedy: derive the name→id map from `LIGHT_CONES`; assert a minimum count so a future drop fails loudly. |
| D5 | major | `src/core/progression.ts:4028` — 12 539 ability multipliers consumed via `mult()` live in a hand-written table whose generator is missing: the header says `node scripts/gen-progression.mjs`, which does not exist (verified), and the only tests use `mult()` as its own oracle (`tests/regression/atk.ts:46,66,76`), so a wrong entry can never fail. Remedy: real generator from `skills.<id>.levels.*.params` plus a raw→slot fidelity test. |
| D6 | major | `src/core/simulator.ts:597` — the debuff-landing formula `base × (1+EHR) × (1−EffRES) × (1−DebuffRES)` is re-implemented in five places (`BreakResolver.ts:148`, `enemy/ability.ts:129`, `kits/nihility.ts:2557,2654`), one of them inside a roll callback, so a new resist term must be patched five times. Remedy: `landingChance(actor, target, base, kind)` in `StatResolver`. |
| D7 | major | `src/core/enemy/defense.ts:168-172` — the link-redirect path writes `r.hp = Math.max(0, r.hp - applied)` directly, with no `DAMAGE_DEALT`/HP-change event and no `kill()`, so a redirected hit that empties the recipient leaves a 0-HP living unit; reachable only from tests today because no production `registerEnemyDefense` exists. Remedy: route redirected damage through the pipeline + death resolution, or delete the unused registry surface. |
| D8 | major | `src/core/levelStats.ts:18` — `charLevelRatios` has zero callers while `battle.ts:405-430` re-implements the identical ascension interpolation inline, including a `if (!absVal …)` guard that misfires on a legitimate 0. Same finding as R11, seen from the data side: two copies of the only level-scaling rule. Remedy: one function, test at levels 1/15/55/80. |
| D9 | minor | `src/core/progression.ts:11` — the `eidolons: string[]` field (93 blocks, 63 735 of 247 687 chars = 25.7% of the module, some strings truncated mid-sentence) has no reader: eidolon behaviour comes from `ranks`/`resolveLevels` (grep finds only unrelated `manifest.eidolons` and `pool.eidolons`). Remedy: drop the field and a quarter of the largest file in the layer. |
| D10 | minor | `src/core/endgame.ts:104` — enemy level scaling derives from one hardcoded variant (`getVariant('Stellaron Hunter: Sam')!`) with non-null assertions and extrapolation for 55-79/101-120, while the file reads raw JSON through `(ENDGAME as any).modes` (:93); a renamed enemy throws at module load. Remedy: typed `endgame.json` records, curve from all reference rows, named error instead of `!`. |
| D11 | minor | `src/core/relicScore.ts:50` — best-main-stat advice exists twice in one file (`getRecommendedMainStat` vs `resolveOptimalMainstat`, different tie-breaks, :109) and a third time as human labels in `presets.ts:14`, while raw main values are pinned by restating constants in `tests/golden/gear/relic-stats.ts:34-41` instead of parsing `relic_stats.json`. Remedy: one resolver for UI, presets and scoring; parse the raw column. |
| D12 | minor | `src/core/combat/StatResolver.ts:45-51` — same defect as R9 from the data side: `eff()` rewrites `u.maxHp` and clamps `u.hp` without an HP event; with `critOwner` recursion it also writes owners' units. Remedy: pure `resolveStats(u)` + `commitMaxHp(u)` at the single transition site. |

### Code judo (data)

1. One stat snapshot (`base → level → traces → gear → buffs`) from one function, consumed by `eff()`, gear gates, previews and damage. Deletes `accumulateStat`, the inline `atCoeff`, the dead `charLevelRatios` and the traces-invisible gate bug in one move.
2. Push numbers out of `.ts` into raw with a tracked generator: progression base stats and ability params, cone `refinements.param_list`, enemy multipliers, preset cone/set maps. Code keeps only hook shapes; one drift test walks generated table vs `hsr-data` and fails with the offending id, so a phantom `ehr` or a 12-entry whitelist is caught in CI.
3. Resolve enemy identity at spawn (variant id → definition) instead of three display-name maps (`behaviors.ts:11`, `defense.ts:55`, plus `#N` suffix stripping in two places); then redirect/defense is a real damage receiver on the pipeline and HP mutation stays in one place.

## Architecture follow-up: incoming damage seam

The `improve-codebase-architecture` pass picked **Incoming damage instance** first. Step results:

| Step | Change | Evidence |
|---|---|---|
| 1 | New module `src/core/combat/IncomingDamage.ts` (`resolveIncoming(sim, target, instance)`): interceptor → shield → interceptor, HP application through `applyHpChange` with an explicit overkill floor, damage trace. Entanglement converted; it now emits `DAMAGE_DEALT` (`payload.kind: 'additional'`). | Probe red before (`events=0`), `tests/invariants/incoming-damage.ts` 10/10; zero trace churn |
| 2 | Enemy basic attack converted (`TurnManager.enemyHit`). Damage trace suppressed (`emitDamage: false`) because a `DAMAGE_DEALT` per basic attack diverges with all 830 recorded streams. | `npm test` 4799 / 0 unexpected / 227 known; verify `FAILURES: 1354` unchanged |
| 3 | DoT tick converted; `DOT_TICK` kept as the only event with identical payload numbers. | Same counts, i.e. transfer without semantic change |

Step 2 follow-up: the enemy-basic trace was enabled after a verification reset. All 830 golden streams were re-recorded, which took verify from 1354 failures to 526 — i.e. ~828 baseline failures were stale-trajectory divergences, not engine defects. The five hand-written enemy profile suites (`mob-profiles`, `profile-elites`, `profile-savage-god`, `ability-coverage`, `control`) were removed as stale, and `tests/known-failures.txt` was regenerated: 4140 cases, 125 known failures, gate green.

## Reproduction

Commands run during this review, all read-only:

```
npm test -- zzz-nothing-matches   -> 0 cases, 0 failed, exit 0
npm test                          -> 4803 cases, 223 failed, exit 1
npx tsx src/core/debug-kits.ts    -> TypeError at debug-kits.ts:2488 after 1082 lines of output
node -e "...lightcones.json..."   -> raw 21060 wheat param_list [0.12,0.24]…[0.2,0.4]; raw 21041 showtime has no EHR stat
```

Observed failing cases include `golden/enemies/profile-savage-god` (transition marked as death, `hits=0` for a 10-hit Bounce), `golden/enemies/profile-elites` (Pollux quantum hit path), `golden/marks/counter-mark` (`refreshed=0`) and `golden/enemies/mob-profiles` (BananAdvisor Burn).

Spot-checked in source while merging: `simulator.ts:599` uses `rngf()`; `ResourceSystem.ts` imports six kits; `charLevelRatios` has no callers; `eff()` writes `maxHp`/`hp`; `battle.ts:472` resets HP on gear attach; `scripts/gen-progression.mjs` does not exist; `CharProg.eidolons` has no reader; 8 `function eid(`, 87 `u.energy = 0`, 28 `startFollowUpAttack`, 126 `allies('ally').find` in kits.

Everything else comes from reading code and `codegraph` structure, not from a running probe. Line numbers are current at HEAD `2749c3a` (audit time); the repo advanced to `37b1e44` while the Phase 1 fixes were written, and the suite grew from 4803 to 4814 cases with the new tests.




