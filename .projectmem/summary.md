# projectmem - FiniteHSR

_Last updated: 2026-12-16_

## Project purpose
A deterministic, inspectable and verifiable combat simulator for **Honkai: Star Rail**.

## Recent issues
- [DONE] #0020 Encounter tab rows stretched full width and the preview sat below all controls / split into two node columns [src/ui/simulationPanel.ts] (fixed)
- [DONE] #0019 Encounter tab showed icon-only preview, Seed/Cycles sat beside the half selector, Node waves had inner scrollbars [src/ui/simulationPanel.ts] (fixed)
- [DONE] #0018 Encounter picker had tiny buff text, stacked Node 2 under Node 1, and hardcoded max-stage assumptions [src/ui/endgamePicker.ts] (fixed)
- [DONE] #0017 MoC archive lost Node wave splits and showed base enemy HP (fandom flattening, no stage modifiers) [hsr-data/endgame.json] (fixed)
- [DONE] #0016 Encounter selection sat inside the simulation tab and the battle-params preview omitted waves for MoC [src/ui/simulationPanel.ts] (fixed)
- [DONE] #0015 MoC endgame preview lacked both rooms, room choice, MoC buff header, compact cards, default max stage, inline seed/cycles [src/ui/endgamePicker.ts] (fixed)
- [DONE] #0014 Battle params used radios/selects and had no MoC version picker with waves/stats [src/ui/simulationPanel.ts] (fixed)
- [DONE] #0013 MoC 1.1-2.0 roster had unmodelled active skills (Deer pedicels, Swarm propagation, Overcooked talents, Shifter summon, Yanqing swords) [src/core/enemy/profiles.ts] (fixed)
- [DONE] #0012 MoC residues: Guardian bans approximated by a counter, Frigid Prowler devour unmodelled, Direwolf comment stale [src/core/enemy/profiles.ts] (fixed)
- [DONE] #0011 Variant titles with Projection/Giant/Synthetic/Phase suffixes fell back to the default attack instead of the original behavior [src/core/enemy/behaviors.ts] (fixed)
- ...and 23 older fixed issues not shown (`pjm search`, or `get_issue(issue_id)` via MCP)

## Decisions
- hsr-data/fetch.py is the single data pipeline: subcommands chars/tags/lightcones/relicsets/combat/hits/eidolon-icons/status-icons/tutorials/presets/mechanics/all replace the ten former fetch_*.py, gen_presets.py, parse_mechanics.py and clean_lightcones.py scripts (commit b5f5a83). [hsr-data/fetch.py:1]
- Enemy reversible phase transitions live in one data-driven state machine (src/core/enemy/state.ts, behavior.states): named states with marker buffs/stat mods/ability gates, transitions on hit count/broken/ability/turn/buff/afterAction, sharedKey for team machines, members for per-unit bundles...
- Follow-Up ATK classification comes from characters.json tags (FOLLOW_UP_ABILITIES/FOLLOW_UP_KITS), not the fua damage type; generated lists include real abilities only (skills + memosprite skills), never eidolons/traces.
- Enemy variant rows are mode re-skins of the MoC original: stats come from the variant catalog row, behaviour inherits via suffix stripping; only explicitly authored mode profiles (Hoolay Complete, Cocolia Complete, Bronya/Gepard Illusion, Gorilla Bug) may differ.
- ST7735S: TFT_eSPI is Arduino-only, so init sequence/defines adapted into minimal HAL driver Core/Inc/st7735.h + Core/Src/st7735.c. SPI1 reconfigured in USER CODE 2 because CubeMX generated 1LINE/4BIT. [Core/Src/st7735.c]
- Refactor: refactor(data): compact memosprite skill level tables [hsr-data/fetch.py]
- Unified ability action context: sim.currentAbility()/actionKey()/oncePerAction()/runFollowUp(), engine onAfterAbility hook fired by performAbility, and journal cycle/wave stamping uses the action boundary event instead of min attached-event position. [src/core/kit.ts]
- All kits now use unified simulator primitives: sim.runFollowUp for every follow-up action, sim.oncePerAction/oncePerAttack/oncePerActivation/oncePerTurn for one-shot gates, onAfterAbility for after-ability triggers (Hyacine, Evernight), sim.removeDots/removeBuff for state cleanup; no direct... [src/core/kit.ts]
- Refactor: refactor(kits): migrate all characters to unified action/state primitives [src/core/enemy/mob-profiles.ts]
- All character/kit-specific auto-battle data moved to declarative AI_PROFILES attached to KitDef.ai; shared engine primitives for DoT merge (applyOrRefreshDot), per-attack target sets (attackSet/oncePerAttackTarget), mass dispel (dispelAll/dispelAllies), typed HP loss (loseHp), shared CC helper... [src/core/aiProfiles.ts]
- Refactor: refactor(core): unify remaining cross-character mechanics [src/core/aiProfiles.ts]

## Notes
- New feature: feat(ui): remember the encounter and the last log; fix card header wrapping [src/style.css]
- New feature: feat(moc): run the Memory Turbulence season, separate waves/cycles in the journal [src/core/battle.ts]
- New feature: feat(engine): unified ability action context and post-ability hook [src/core/battle/EventBus.ts]
- Merge: fix: restore green suite after unification
- DoT audit decisions: triggered DoT hits carry payload dotKind for UI icons; Kafka A6 FUA detonation is always-on; Hysilens Talent and Black Swan E6 roll per enemy target via oncePerAttackTarget.
- DoT audit: Black Swan Arcana turn-start splash is immediate Wind DoT damage (label 'Arcana Splash', 180% ATK, 20% def ignore), not a Wind Shear dot; Himeko E2 +15% vs <=50% HP is applied to DoT ticks/triggers via KitDef.dotDamageMult.
- UI combat cards: CombatHitRecord carries sourceId/sourceName; damageSourceParts splits damage by source + dot/direct, summary shows 'Урон: <source>' vs 'DoT <source>', hit rows show '<label> · <source> → <target>'; mixed turn cards keep enemy/ally direct damage separate from DoT ticks.
- App header shows package.json project version 0.4.2; updater polls GitHub raw package.json every 30 min (src/ui/updater.ts), shows 'Обновить' when remote version is newer, POST /__app-update (Vite dev/preview plugin) runs git pull --ff-only origin main then reloads; static hosts fall back to...
- New feature: feat(ui): show project version and add GitHub update button [src/main.ts]
- Update button is always visible but disabled until GitHub main commit differs from local/build HEAD; hover title shows current and new short commit hex; check runs on load and every 30 min via GitHub commits API + local GET /__app-update currentCommit; POST /__app-update pulls git.

## Key files
- `src/ui/simulationPanel.ts`
- `src/core/simulator.ts`
- `src/core/battle/TurnManager.ts`
- `src/ui/combatActionView.ts`
- `src/core/kit.ts`
- `src/core/kits/destruction.ts`
- `src/core/kits/remembrance.ts`
- `hsr-data/fetch.py`
- `src/style.css`
- `src/core/kits/nihility.ts`
- `src/core/kits/elation.ts`
- `src/core/enemy/profiles.ts`
- `tests/regression/castorice.ts`
- `tests/ui/simulation-panel.ts`
- `characters.json`
- `verification/golden/castorice/e0.json`
- `verification/golden/castorice/e2.json`
- `verification/golden/castorice/e1.json`
- `verification/golden/castorice/e3.json`
- `src/core/progression.ts`

## Open questions
- None logged yet.
