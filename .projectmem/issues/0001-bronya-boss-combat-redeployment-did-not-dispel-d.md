# #0001 Bronya (Boss) Combat Redeployment did not dispel debuffs from the chosen ally

- 2026-12-14T07:23:13Z `issue`: Bronya (Boss) Combat Redeployment did not dispel debuffs from the chosen ally [src/core/enemy/profiles.ts]
- 2026-12-14T07:23:16Z `fix`: extraAction.dispel removes all removable debuffs from the same recipient (sim.dispel emits DISPELLED); enemy-moc-actions.ts 15/15
