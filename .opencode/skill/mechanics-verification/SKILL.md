---
name: mechanics-verification
description: Use for any engine, kit, gear, resource, timeline, or combat-log change in FiniteHSR. Enforces raw-data-first verification with self-generated battle logs, edge-case matrix, log taxonomy checks, regressions, and a full-suite diff before reporting done.
---

# Mechanics verification

Mandatory companion to `AGENTS.md §0.2` and `.opencode/plans/self-verification-protocol.md`.

## When this applies

Any change that can alter a number, event, card, turn order, resource, buff/debuff,
summon, status, or attribution. If the task is purely cosmetic CSS, this protocol can be
scoped down, but the log/card checks still apply.

## Hard sequence

1. Read the raw fields first: `skills`, `levels`, `param_list`, `ranks`,
   `bonus_abilities`, memosprite skills, `sp_base`.
2. Write the expected table before opening engine code: value, timing, target,
   duration, ownership, event type, card type.
3. Build a deterministic probe with `runBattle` / `prepareBattle` / the lab harness.
   Generate your own event log; never ask the user for one.
4. Walk the matrix in `.opencode/plans/self-verification-protocol.md §3`:
   E0/E1/E2/E4/E6, min/L10/L15, solo/3-target/4-person team, multi-wave,
   zero/full resources, delay/advance/extra turn, state enter/refresh/exit,
   dispel/death/revive, summon/memosprite lifecycle.
5. Check event semantics, not only totals:
   - self-state → `STAT_CHANGED {state, active}` + buff with `debuff:false`;
   - enemy control/DoT → `DEBUFF_APPLIED` / `DOT_APPLIED` / `CONTROL_APPLIED`;
   - 100% advance → `ACTION_ADVANCE`, real extra action → `EXTRA_TURN`;
   - HP cost, HP loss, damage, heal are different events;
   - correct source/target/owner attribution and card category/tag;
   - stable same-AV ordering based on action identity.
6. See the failing probe before the fix. Fix the shared root cause, not one caller.
7. Add a regression that fails on the old code and passes now.
8. Run: `tsc`, focused kit tests, `verify <kit>`, UI tests, full `npm test`.
   Compare the full failure set, not only the count.
9. Update `verification/raw-audit/findings.md` with expected/actual/root cause/check id.
10. Only then report done. State explicitly anything not tested.

## Commands

```powershell
$env:PATH='C:\nvm4w\nodejs;'+$env:PATH
npx tsc --noEmit
npm test -- <kit>
npm run verify -- <kit>
npm test -- ui
npm test
git diff --check
```

## Red lines

- No "probably works".
- No single happy-path run presented as verification.
- No NOTE-only state/resource/timeline change.
- No debuff classification by the sign of one mod.
- No extra turn for plain Action Advance 100%.
- No hidden HP/energy/SP/Charge mutation outside the resource API.
- No deleting a regression because it is inconvenient.
- No new full-suite failure hidden by a same total.
