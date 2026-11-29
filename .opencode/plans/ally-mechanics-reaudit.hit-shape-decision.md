# Hit-shape decision

## Source of truth
- Canonical hit count/split source: `hsr-data/characters.json` → `skills[id].notes` / `memosprite.skills[id].notes`, then `desc` if notes are absent.
- `hsr-data/data/skill_hits.json` is a stale skeleton: 25 keys, each with empty `abilities`. Do not treat it as populated data.

## Storage decision
- Keep runtime data untouched for now.
- Store the derived working index at `.opencode/plans/ally-mechanics-reaudit.hit-shape-index.json`.
- Store this decision + verification contract at `.opencode/plans/ally-mechanics-reaudit.hit-shape-decision.md`.
- If a runtime hit-shape resolver becomes necessary, generate it from raw notes; do not hand-maintain a second truth.

## Verification contract
- Expected shape comes from the raw note: scope, `hitCount`, and ordered `split` fractions.
- Actual shape comes from event stream: count `HIT_START` events for the ability/attack, read `payload.frac`, and compare to raw split.
- For Blast/AoE, verify shape separately per target scope: `primary`, `adjacent`, `default` (all enemies).
- Treat `HIT_END.payload.amount` as evidence of damage distribution, not as the canonical split source; crit/DEF/RES/target HP can differ.
- If note gives no explicit hit count/split, mark `unknown`; do not infer single-hit.

## Current parse summary
- total abilities: 726
- notes with hit mentions: 137
- parsed: 107
- needs review: 1
- mentions hits only: 29
