# FiniteHSR

A deterministic, inspectable and verifiable combat simulator for **Honkai: Star Rail**.

The goal is not just "plausible numbers" — it is an engine whose every step (timeline, action,
attack context, events, triggers, effects, damage) can be reproduced, traced and checked against
the raw game data.

## Highlights

- **93 playable character kits** implemented with Eidolons E0–E6 and bonus abilities (traces).
- **Full enemy roster** — 250 base enemy types and 631 abilities, driven by declarative profiles.
- **Deterministic, seeded combat** with an Action-Value timeline, energy/SP, and a single
  event → trigger → effect stream.
- **Combat systems:** damage/crit/DEF/RES/Vulnerability, Break / Super Break, DoT, control,
  shields and healing.
- **Non-standard mechanics are first-class:** alternative Ultimate resources, charges/stacks/gauges,
  summons and memosprites, follow-up attacks / counters / reactions, phases and state transformations,
  zones, marks, and team-level resources.
- **Verification layer:** per-character specs, golden traces, coverage reports and a deviations
  audit — all reproducible from the raw data.

## UI

The browser app is a **single page — team builder** (route `team`). You can pick each slot's
character, Light Cone + superimposition, level, Eidolons, skill levels, relics/ornaments, traces,
starting energy and pre-combat Techniques, and preview the **engine-computed** final stats.

The UI does not recompute stats or damage itself: it reads the engine resolvers and writes team
state to a local store. There is intentionally **no in-browser battle-run page** — the battle is
run from the core/CLI for determinism and inspection.

## Quick Start

    git clone https://github.com/bombit1op-jpg/FiniteHSR.git
    cd FiniteHSR
    npm install
    npm run dev        # http://localhost:5173  (team builder)
    npm run test       # full test suite
    npm run verify     # specs + golden traces + coverage
    npm run build      # tsc --noEmit + vite build

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (team-builder UI) |
| `npm run build` | Type-check and production build |
| `npm run test` | Unit / scenario / regression / golden / UI tests |
| `npm run verify` | Verification specs against golden traces |
| `npm run verify:deviations` | Deviations / known-gap audit |
| `npm run check` | Engine self-checks |
| `npm run lab` | Debug lab harness (also `lab:damage`, `lab:timeline`, …) |
| `npm run probe-eidolon` | Eidolon ladder probe |

## Structure

    FiniteHSR/
    ├── src/
    │   ├── core/           # Engine: battle loop, timeline, damage/break/DoT pipelines,
    │   │                   #   resources, effects, kits, enemies, gear, verification
    │   ├── ui/             # Single-page team builder (Vite shell)
    │   ├── analysis/       # Run comparison / attribution / profile tooling
    │   └── optimizer/      # Build-space search (generation, not an in-page feature)
    ├── tests/              # unit, scenario, regression, golden, UI
    ├── verification/       # Per-character/enemy/gear specs + golden traces
    ├── hsr-data/           # Raw game data (characters, enemies, lightcones, relics) + pipeline
    ├── docs/               # combat_mechanics/, enemies/, audit reports, sources
    ├── public/             # Portraits and icons used by the UI
    ├── debug/lab/          # Lab harness and checks
    ├── .opencode/plans/    # Working plans and per-item audit reports
    ├── index.html          # Vite entry
    ├── package.json
    └── tsconfig.json

## Data

Raw values (character stats/skills/eidolons, enemy stats, Light Cones, relic sets) live under
`hsr-data/` and are treated as the source of truth for rule interpretation. Mechanics rules live
in `docs/combat_mechanics/`. When fixtures and raw data disagree, the raw data wins and fixtures
are rewritten + goldens regenerated.

## Notes

- The engine is TypeScript, run with `tsx`; there is no separate compile step for tests.
- Two regression fixtures read an external `reference/total_guide.txt` that is not part of the
  repository, so `npm run test` reports those two as `ENOENT` baseline failures without it;
  everything else passes.
- See `AGENTS.md` for engineering invariants and `TODO.md` for current status.
