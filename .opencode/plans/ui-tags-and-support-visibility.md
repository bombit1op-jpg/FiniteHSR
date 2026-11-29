# UI tags and support visibility

## Overview
Finish pending UI fixes, then extend combat action categorisation from one label to multiple mechanic tags. Support actions must stay visible when HP is already full or a shield is already present. Generate a local-only audit report, clean temporary artifacts, verify, and push intended code only.

completion_promise: ALL TAGS AUDITED AND SUPPORT VISIBLE

## Tasks
- [x] **Finish pending UI fixes** — verify enemy vitals hide EN/ОД and show white toughness, split damage colors after `/`, exclude `SUMMON_CREATED` from target list when hits exist, green `tests/ui/simulation-panel.ts`.
- [x] **Map current tag/category system** — trace `BattleEvent`, `aggregateCombatActions`, `classifyAction`, renderer, and existing `simActionCategory` tests with codegraph; identify all sources of ability/mechanic semantics.
- [x] **Implement multi-tag action model** — add tags `Бонус-атака`, `Контратака`, `DoT`, `Восстановление из пробития` alongside `Эффект`, `Техника`, `Атака Врага`, `Ультимейт`, `Атака`, `Доп.Ход`; render all applicable tags for one action.
- [x] **Auto-detect combined tags** — derive tags from events/payload/provenance, not kit ids; cover examples: Seele extra turn + attack, Souldragon follow-up + attack, Yunli ult-effect + ult, Yunli enhanced counter + follow-up + ult, Castorice ult + summon.
- [x] **Show support at full HP/shields** — keep heal and shield rows when HP is full, shield already exists, or applied amount is fully wasted; add regressions.
- [x] **Audit playable kits** — run a script over all playable characters/light cones/ summons and enumerate observed or statically derivable tag combinations; add engine checks where detection misses.
- [x] **Write personal report** — create untracked `list.txt` at repo root listing every possible tag combination among playable characters with concrete examples; never stage/commit it.
- [x] **Clean temporary artifacts** — remove unused temp files, logs, `.bak`/backup/old copies created during work; keep tracked project files and the untracked report.
- [x] **Verify and ship** — run targeted tests, full test suite, verification harness, tsc baseline comparison, `git diff --check`; review status/diff; stage only intended files; commit and push.
