# Mechanism audit report format

One report per mechanism check. Same `checkId` appears in the regression case name.

## Required fields

| Field | Rule |
| --- | --- |
| `checkId` | `<task>.<layer>.<nnn>`; examples: `C56.HIT.001`, `P1.30.TRG.002`, `G02.DATA.001`. |
| `task` | Plan task id/title, copied verbatim. |
| `layer` | One id from `.opencode/plans/ally-mechanics-reaudit.layer-index.json`. |
| `rawRef` | Source path/fragment in `hsr-data/` or mechanics doc; no memory, no stale debug-kit. |
| `expected` | Raw-derived behavior: numbers, timing, target rule, event, lifetime. |
| `actual` | Probe result from `tests/_helpers/allyProbe.ts`: events, damage, snapshots, runtime. |
| `deviation` | `none` or exact difference with observed value. |
| `rootCause` | File:line and broken rule; empty only when `deviation` is `none`. |
| `fix` | Minimal change that fixes the shared path; empty when no fix needed. |
| `verification` | Focused check id plus commands run. |
| `status` | `pending`, `reproduced`, `fixed`, or `verified`. |

## Rules

- `expected` comes only from raw data, mechanics docs, or checked fixtures.
- `actual` must include event ids and buff/runtime snapshot evidence when the layer touches runtime.
- No report may cite `src/core/debug-kits.ts` or old tests as source of truth.
- A report with `deviation: none` still stores `actual` evidence.
- A fix report must name the layer and add a regression case before status becomes `verified`.

## JSON template

```json
{
  "checkId": "C00.DATA.001",
  "task": "P0.01 Инвентаризировать данные",
  "layer": "DATA",
  "rawRef": "hsr-data/characters.json#/0/skills/100001",
  "expected": "",
  "actual": "",
  "deviation": "none",
  "rootCause": "",
  "fix": "",
  "verification": [],
  "status": "pending"
}
```
