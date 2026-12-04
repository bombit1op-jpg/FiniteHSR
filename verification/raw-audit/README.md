# Raw Mechanics Audit

Verification suite for ally kits. Raw data wins over every fixture, trace, or note.

## Master protocol

- `.opencode/plans/self-verification-protocol.md` — mandatory workflow, edge-case matrix,
  log taxonomy, exit criteria.
- `.opencode/plans/ally-mechanics-reaudit.md` — per-character re-audit plan and status.
- `AGENTS.md §2` — short binding rules.
- `verification/raw-audit/manifest.json` — machine list of raw sections (98 sections /
  93 unique kits; five Trailblazer kits have two sections each).

## Status

Evidence lives in `verification/raw-audit/findings.md`, one section per kit check.
C01–C66 were reaudited; later bug-fix passes continue to add evidence and regressions.
C67–C98 are not audited yet. Do not treat old checkmarks or old traces as proof — rerun
the raw-data probe and record expected/actual/root cause/check id.

## Output format

Use `BattleLogger` (`src/core/battlelog.ts`):

- `combatLog()` — readable top-to-bottom battle view.
- `damageBreakdown()` — multiplier chain per damage event.
- `errorLog()` — replayable failure report.

CLI:

```text
npx tsx src/verification/index.ts <kit> --log
npx tsx src/verification/index.ts <kit> --log-damage
npx tsx src/verification/index.ts --record-traces   # alias: --golden
```

The traces in `verification/golden/` are temporary guardrails, not proof of canon.
A kit is verified only by the self-verification protocol above.
