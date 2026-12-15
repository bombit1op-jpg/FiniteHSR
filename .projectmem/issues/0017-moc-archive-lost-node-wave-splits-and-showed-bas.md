# #0017 MoC archive lost Node wave splits and showed base enemy HP (fandom flattening, no stage modifiers)

- 2026-12-14T13:26:06Z `issue`: MoC archive lost Node wave splits and showed base enemy HP (fandom flattening, no stage modifiers) [hsr-data/endgame.json]
- 2026-12-14T13:26:06Z `fix`: Added scripts/build-endgame-moc.mjs generating hsr-data/endgame-moc.json from static.nanoka.cc (rotations->versions, real waves, EliteGroup/HardLevelGroup HP/ATK/DEF/SPD); endgame.ts merges it for MoC and enemyAtLevel prefers raw per-level rows. archive-stats 6/6, archive-rooms 17/17, battle-params 19/19, full suite only known env/flake failures
