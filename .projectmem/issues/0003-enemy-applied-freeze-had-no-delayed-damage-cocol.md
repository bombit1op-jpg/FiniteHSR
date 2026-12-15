# #0003 Enemy-applied Freeze had no delayed damage (Cocolia 150% ATK, Yanqing 120%)

- 2026-12-14T07:31:47Z `issue`: Enemy-applied Freeze had no delayed damage (Cocolia 150% ATK, Yanqing 120%) [src/core/enemy/ability.ts]
- 2026-12-14T07:31:47Z `fix`: control.mult feeds Freeze baseDmg from applier ATK; TurnManager deals it on the frozen turn for enemy sources only; enemy-moc-actions.ts 18/18
