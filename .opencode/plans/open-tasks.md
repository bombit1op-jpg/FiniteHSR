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

- [x] Variant-title behavior resolution: MoC 1.0 `Gepard/Bronya/Cocolia/Svarog (Boss)`
      now resolve their authored behavior instead of the built-in attack.
      `tests/regression/enemy-moc-actions.ts`.
- [x] Real enemy Extra Action primitive (`extraAction`, queued after the current
      action, no AV rewrite). Bronya (Boss) Combat Redeployment uses it for exactly
      one non-Bronya ally; it no longer advances the whole enemy team.
- [x] First raw-value pass for the four MoC 1.0 bosses (Cocolia 300/200, Gepard
      Boss kit, Svarog 50% Max-HP Embrace/Field, Bronya Boss redeploy).
- [ ] MoC 1.0 roster audit, all 33 unique enemies. Order:
      1. Bosses: Gepard, Bronya, Cocolia, Svarog — remaining summon/phase/barrier
         details, multi-action windows, skill rotation vs raw.
      2. Elites: Guardian Shadow, Decaying Shadow, Stormbringer, Mask of No Thought,
         Blaze/Ice Out of Space, Searing/Frigid Prowler, Automaton Grizzly/Direwolf,
         Voidranger: Trampler.
      3. Mobs: Silvermane family, Shadewalkers, Frostspawn/Flamespawn, Weavers,
         Antibaryon/Baryon, Voidranger Reaver/Distorter/Eliminator, Automaton
         Beetle/Hound/Spider.
      For each: raw skill table, target rule, values, timing, buffs/debuffs/DoT,
      summons, phase, action economy, event/card semantics.
- [x] Enemy summon primitive (`summon` op): raw template, 5-unit cap, `ownerId`,
      `SUMMON_CREATED`; wired Gepard/Cocolia/Svarog/Bronya/Grizzly/Frigid/
      Silvermane Lieutenant. `tests/regression/enemy-summons.ts`.
- [x] Elite passives: `EnemyPassive.onAfterAttack`; Stormbringer Storm Cyclone,
      Searing Prowler Melt + SPD, Decaying Shadow Imprison; Ice Out of Space
      Frozen-target bonus. `tests/regression/enemy-elite-passives.ts`.
- [x] Elite state machines/support: Imaginary Weaver Defensive Position →
      charged Carolburst; Automaton Grizzly Enrage Order taunt; Silvermane
      Cannoneer Covering Support follow-up (`EnemyPassive.onAllyAttack`).
      `tests/regression/enemy-elite-mechanics.ts`.
- [x] Elite charge/state batch: Decaying Shadow 9-stack Gauge + Liberation bounce,
      Blaze Rain of Purifying Flames, Ice Everwinter Rain, Direwolf Felling Order.
      `tests/regression/enemy-elite-charges.ts`.
- [x] Mob batch 1: Trampler Spiral Arrow self-lock + 600%/Entanglement End of
      Bow; Automaton Beetle single-ally Barrier; Automaton Spider Timed Module →
      500% Self-Exploding Module → self-destruct. `enemy-mob-mechanics.ts`.
- [x] Grizzly Purge Order 360%; Blaze per-hit Enkindle; Voidranger/Hound/Mask
      cross-check. `enemy-elite-charges.ts`, `enemy-mob-mechanics.ts`.
- [x] Full MoC 1.0 roster regression: 10 stages × 2 nodes, 33 cards, all
      behaviors/patterns/87 ability executions, plus a real Stage 1 encounter.
      `tests/regression/enemy-moc-roster.ts`.
- [x] Variant mechanics: Grizzly (Complete) Firepower Recovery revive, Stormbringer
      (Bug) Willing Wind ×4, Direwolf (Aether) Pressure, summoned Spiders Timed
      Module/no Ram. `tests/regression/enemy-variants.ts`.
- [ ] Remaining approximations: Grizzly recovery duration/% and Direwolf Pressure
      magnitude are authored (raw has no values).
- [ ] Aether Spirit / Complete / Illusion variant behaviors where their mechanics
      differ from the base profile (Frigid Prowler Cryo-Extraction, Voidranger
      Trampler on-kill immediate action, Imaginary Weaver first-action advance).

## UI

- [ ] DnD browser QA on `#/team` (portrait drag, empty slot, swap, touch).
- [ ] Verify non-Energy ult gauges visually (Phainon/SW/Feixiao/Acheron/Castorice/Cyrene).
