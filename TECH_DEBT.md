# Technical Debt

Consolidated 2026-12-02 from `TODO.md`, verification specs, and historical `docs/audit/*`.
The old one-off audit plans/reports were deleted on 2026-12-05; verification now follows
`.opencode/plans/self-verification-protocol.md`.

## P1 — verification reset (active)

- [x] Delete stale event traces: 729 files older than 2026-12-01 removed; 286 recent traces kept
  as temporary guardrails (`verification/golden/`).
- [ ] Raw mechanics re-verification: 98 raw sections / 93 unique kits / 1616 checks (673 skill,
  588 eidolon, 294 bonus, 53 memosprite, 8 lifecycle). Five Trailblazer kits have two raw
  sections each. Machine list is `verification/raw-audit/manifest.json`. C01-C66 were audited;
  later bug-fix passes add regressions. C67-C98 remain `pending`. Every re-check follows
  `.opencode/plans/self-verification-protocol.md`; per-character status is in
  `.opencode/plans/ally-mechanics-reaudit.md`.
- [ ] Replace expected-key traces with readable `BattleLogger` output (`combatLog()`,
  `damageBreakdown()`, `errorLog()`) as each kit moves to `verification/raw-audit`.
- [ ] Sync per-character status after each audit: update `.opencode/plans/ally-mechanics-reaudit.md`
  and `verification/raw-audit/findings.md`; do not keep separate checklist copies.

## P2 — docs / process

- [ ] `TODO.md` is stale: dated 2026-11-03, claims ~3067 tests (current full run is 4470),
  and stages 3–5 still describe FUA/UI work that is closed or obsolete after the shell
  reduction (`993a3bf`: only the `team` page remains).
- [ ] `docs/audit/*` is historical: MATRIX/PHASE files describe multi-page UI, structured-event
  UI consumption, and precombat UI wiring that no longer exist. Triage and mark archived;
  do not treat them as active debt.
- [ ] `docs/gui/traceability.md` is historical (already flagged in `AGENTS.md`), not a source
  of truth.

## P3 — engine maintainability

- [ ] Large files exceed the maintainability budget: `src/core/battlelog.ts` and
  `src/core/simulator.ts` are past the 30k-char threshold in `TODO.md` stage 2. Refactor only
  with verification coverage in place.
- [ ] Documented interpretations need raw re-checks (project decisions, not raw guarantees):
  C30 Jingliu notes-level approximations; C90 Himeko Nova Ult HPB-vs-OAP ordering;
  C91 SW LV.999 wave-carried resumable Bonus Stage; C85 Dahlia A3 SPD subject.
- [ ] No CI gate enforces that every raw skill/eidolon/bonus has a raw-derived spec
  requirement. Current coverage is kit-level, not raw-item-level.
- [x] `npm test` OOM at the default 4 GB heap is fixed: `test`/`verify` now run `node --max-old-space-size=12288 --import tsx ...` (the `tsx` CLI strips memory flags from its child, so `--import tsx` is required).

## P4 — content / coverage

- [ ] Gear coverage is clean: cone 169/169, relic 32/32, planar 28/28 (the prior partial
  cone was fixed upstream in `f108eba`).
- [ ] Enemy verification (`docs/enemies/*` inventory/matrix) was not part of the ally
  mechanics reaudit; treat as a separate backlog.
- [ ] Downloader/manifest/provenance (`TODO.md` Phase G) remains YAGNI-deferred.

## Frozen / non-debt

- `verification/golden/` — 286 recent traces only; delete as kits move to `verification/raw-audit`.
