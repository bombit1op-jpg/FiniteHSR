# projectmem - FiniteHSR

_Last updated: 2026-12-16_

## Project purpose
A deterministic, inspectable and verifiable combat simulator for **Honkai: Star Rail**.

## Recent issues
- [DONE] #0002 tsc fails: tests/ui/custom-encounter.ts:39 Event not assignable to InputEvent [tests/ui/custom-encounter.ts:39] (fixed)
- [DONE] #0001 Post-unification full suite has 194 unexpected failures; verification corpus diverged on CYCLE_START [0,1] vs [0,0] after journal boundary stamping, plus UI trace-copy regression [src/ui/combatActionView.ts] (fixed)

## Decisions
- No decisions logged yet.

## Notes
- Merge: chore(projectmem): refresh summary
- gotcha: UI copy-feedback timers make DOM assertions order-dependent; keep copied state stable or pin pending timers in the test [src/ui/simulationPanel.ts]
- Merge: fix(sw999): convert Hidden MMR overflow to CRIT DMG at 100% CRIT Rate
- New feature: feat(ui): group composite actions into expandable stages [src/style.css]
- New feature: feat(relics): split set/item generators and rework inventory filter/layout [src/style.css]
- New feature: feat(relics): add piece set selector with slot restriction and global piece settings [src/style.css]

## Key files
- `src/style.css`
- `tests/ui/custom-encounter.ts`
- `src/ui/simulationPanel.ts`
- `src/ui/relicPanel.ts`
- `tests/ui/relics.ts`
- `src/ui/combatActionView.ts`
- `tests/ui/simulation-panel.ts`
- `src/core/kits/elation.ts`
- `src/core/elation.ts`
- `src/core/simulator.ts`
- `tests/ui/composite-actions.ts`
- `verification/golden/acheron/base-solo.json`
- `verification/characters/silver_wolf_lv999/eidolons.json`
- `verification/golden/acheron/e3.json`
- `verification/golden/acheron/e2.json`
- `verification/golden/acheron/e0.json`
- `verification/golden/acheron/e1.json`
- `tests/known-failures.txt`
- `src/core/debug-kits.ts`
- `hsr-data/characters.json`

## Open questions
- None logged yet.
