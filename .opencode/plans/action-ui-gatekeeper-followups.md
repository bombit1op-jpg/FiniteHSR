# Action UI, Gatekeeper, and effect-summary follow-ups

## Overview
FiniteHSR. Finish action-summary UI, Gatekeeper summon, Summer Songbirds HP, and buff/debuff source classification work against known-red baselines.

## Tasks
- [x] **Audit exact rendering and Gatekeeper paths** — verify: codegraph maps action label, damage block, heal/shield lines, toughness bar, Gatekeeper kit.
- [x] **Show action name next to action type label** — verify: UI text has `Type — Name` style; targeted tests pass.
- [x] **Rework damage/heal/shield summary** — verify: damage amount explicitly labeled, heal/shield on extra lines or slash, colors distinct from Wind/Ice, Elation rainbow outline; targeted tests pass.
- [x] **Add enemy toughness bar** — verify: enemy card displays toughness/maxToughness; targeted tests pass.
- [x] **Verify/fix Aurumaton Gatekeeper summon** — verify: skillset summon triggers and spawn adds; targeted test or debug check passes.
- [x] **Resolve Summer Songbirds HP bug** — verify: no HP drop from buff expiries/refresh; regression added if bug reproduced.
- [x] **Remove gear/traces from buff list** — verify: effect summary no longer renders `Снаряжение и следы`/neutral rows as buffs; targeted tests pass.
- [x] **Fix buff/debuff classification and source display** — verify: enemy-side `vulnAll`/relic-set effects classified as debuffs; source shows effect owner, not duplicated acting unit; targeted tests pass.
- [x] **Run checks and commit/push** — verify: targeted tests, full suite compared to baseline, tsc baseline, diff check; commit and push.

completion_promise: DONE
