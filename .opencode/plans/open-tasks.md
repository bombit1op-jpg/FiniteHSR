# Open tasks — 2026-12-09

Только незакрытые задачи. Выполненное сюда не возвращается; история — в
`.opencode/plans/ally-mechanics-reaudit.md` и git log.

## Icons

- [x] Manifest audit: all 2438 paths exist and load from the dev server (status 200,
      image content-type). `tests/ui/icon-coverage.ts` pins files, magic, resolution,
      no `#` paths and no foreign art.
- [x] Sparxie `#` filenames renamed; Souldragon no longer points at Blade.
- [ ] Fandom/gachabase status-icon sync. Fandom image CDN is unreachable from this
      environment (`static.wikia.nocookie.net` timeout, `Special:FilePath` 403).
      The reviewed source list is `hsr-data/status-icon-sources.json`; script
      `hsr-data/fetch_status_icons.py` is ready but cannot finish here.
      Remaining runtime names are tracked by the audit script; no substitutions.
- [ ] Re-run the runtime status audit after the network source is reachable.

## Battle log / kits

- [x] **Sparxie**: livestream is an enhancement loop, not a state card. First Skill
      starts it and triggers Engagement Farming; further Skill presses spend SP/Thrill
      and add stacks; Bloom uses the stacks then finalizes. No `STAT_CHANGED` card.
      Video `The Actual Probability of Sparxie's Skill` confirms 3 Grand / 25 Minor /
      28 total, pity carries over EBA, odds reset on EBA, 20-use cap; log now prints
      the live grand chance and pity state.
- [x] **Cyrene**: Demiurge extra action is merged into Cyrene's Ultimate card (one
      displayed turn), with its hits/damage retained; no false `extraTurn` tag.
- [ ] **Phainon**: full raw rebuild of the Khaslana stance: allies leave the field,
      ability set swaps, stance state is visible in the log/UI, E1/A2/E2/E4/E6 and
      lethal/final-hit rules. Core recheck done: ally departure/return, CC immunity,
      Bide in Flames once-per-turn, Pyric targeting, Shine with Valor on exit, and
      refreshed goldens. Ability-set mode, per-attack 20% heal, E4 stacks, E6 True
      DMG, the Bide energy clause, and the Khaslana extra-turn window (8 extra turns
      inside one 60%-base-SPD countdown: baseAv/8 per action; final hit on the 8th)
      are in. Remaining: transformation triggered during an ally turn
      (buff extension/current-turn end) and the multi-wave matrix.
- [x] **Elation / Remembrance deep recheck** (2026-12-10): Elation Skill level
      (`el_skill`) fixed in Sparxie/Yao/TB/Pearl; Cyrene Verse -> Reunion bounded to one
      same-turn cast; Pearl Talent mitigation scale, A2 CB budget and A3 re-arm;
      Waveflair A2 CRIT DMG now stacks to 6; TB-Remembrance Enhanced Basic charge level.
      Focused verify passes for all 14 kits. Remaining Yao/Sparxie/CC/100-bounce gaps are
      tracked in `verification/raw-audit/findings.md`.
- [ ] Cyrene `This Ode` target review (auto currently prefers the long Ode / higher
      ATK carrier, so Cerydra can win over Anaxa).

## Enemies

- [ ] Per-mob mechanics audit against raw (not only the 250-behavior smoke).
- [ ] Boss/elite phase, summon and channel mechanics; fix root causes + regressions.

## UI

- [ ] DnD browser QA on `#/team` (portrait drag, empty slot, swap, touch).
- [ ] Verify non-Energy ult gauges visually (Phainon/SW/Feixiao/Acheron/Castorice/Cyrene).
