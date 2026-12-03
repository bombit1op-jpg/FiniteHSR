# Raw Mechanics Audit

New verification suite for ally kits. Replaces opaque `GOLDEN` event-key snapshots
with raw-data checks rendered through the same `BattleLogger` used by the site.

## Source of truth

`hsr-data/characters.json` wins over every existing fixture, trace, or note.

## Master list

- Human list: `.opencode/plans/ally-mechanics-reaudit.mechanics-checklist.md`
- Machine list: `manifest.json` (generated from the human list; do not hand-edit)
- Coverage: 98 raw sections / 93 unique kits, 1616 checks — 673 skills, 588 eidolons,
  294 bonuses, 53 memosprites, 8 memosprite lifecycle. The five Trailblazer kits each have
  two raw sections, so their checks appear twice.

## Status

C01 March 7th, C02 Dan Heng, C03 Himeko, C04 Welt, C05 Kafka, C06 Silver Wolf, C07 Arlan, C08 Asta, C09 Herta, C10 Saber, C11 Archer, C12 Bronya, C13 Seele, C14 Serval, C15 Gepard, C16 Natasha, C17 Pela, C18 Clara, C19 Sampo, C20 Hook, C21 Lynx, C22 Luka, C23 Topaz & Numby, C24 Qingque, C25 Tingyun, C26 Luocha, C27 Jing Yuan, C28 Blade, C29 Sushang, and C30 Yukong are verified; the rest are `pending`. Re-verify kit by kit. When raw text
contradicts an existing spec/fixture, rewrite the spec and its trace; never keep a hybrid.

## Output format

Use `BattleLogger` (`src/core/battlelog.ts`), not raw key skeletons:

- `combatLog()` — readable top-to-bottom battle view.
- `damageBreakdown()` — multiplier chain per damage event.
- `errorLog()` — replayable failure report.

The legacy CLI now exposes this:

```text
npx tsx src/verification/index.ts <kit> --log
npx tsx src/verification/index.ts <kit> --log-damage
npx tsx src/verification/index.ts --record-traces   # alias: --golden
```

The 286 traces left in `verification/golden/` are temporary guardrails. Delete
each one when its kit is re-verified here.
