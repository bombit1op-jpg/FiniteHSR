# #0002 Svarog (Boss) Disabling Field ignored the Restrained target and break did not remove Restrain

- 2026-12-14T07:23:16Z `issue`: Svarog (Boss) Disabling Field ignored the Restrained target and break did not remove Restrain [src/core/enemy/profiles.ts]
- 2026-12-14T07:23:20Z `fix`: AbilityDefinition.targetBuff mark targets the Restrained hero (mode marked) and passive.onBreak dispels Restrain with DISPELLED; enemy-moc-actions.ts 15/15
