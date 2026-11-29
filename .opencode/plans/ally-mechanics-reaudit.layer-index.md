# Audit layer index

`checkId` format: `<task>.<layer>.<nnn>`. Use one layer per check; cross-layer findings get a second check id.

| Layer | Name | Primary modules | Typical checks |
| --- | --- | --- | --- |
| `DATA` | data parsing | `hsr-data/characters.json`, `hsr-data/data/*.json`, `src/core/kits/index.ts`, `src/core/presets.ts`, `src/core/build.ts` | ability ids; skill/rank/bonus/memosprite structure; hit notes and split arrays; gear ids and SI |
| `STAT` | stat application | `src/core/charStats.ts`, `src/core/combat/StatResolver.ts`, `src/core/effects/Buff.ts`, `src/core/build.ts` | base/percent/flat order; conditional mods; source-dependent stats; caps |
| `TGT` | targeting | `src/core/combat/TargetResolver.ts`, `src/core/combat/TargetOverride.ts`, `src/core/kits/*.ts` | primary/adjacent/aoe; forced/manual target; fallback; aggro |
| `EXEC` | execution | `src/core/kit.ts`, `src/core/simulator.ts`, `src/core/battle/TurnManager.ts`, `src/core/timeline/*.ts` | availability; state machines; ability replacement; extra/immediate actions |
| `HIT` | hit shape | `src/core/combat/DamagePipeline.ts`, `hsr-data/characters.json`, `hsr-data/data/skill_hits.json` | `HIT_START` count; `payload.frac`; multi-hit totals; blast/aoe/random shape |
| `DMG` | damage pipeline | `src/core/combat/DamageCalculator.ts`, `src/core/combat/BreakResolver.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/elation.ts` | crit; boost; DEF; RES; vulnerability; break/superbreak; true/additional/elation paths |
| `TRG` | trigger fanout | `src/core/battle/EventBus.ts`, `src/core/battle/TriggerQueue.ts`, `src/core/kits/*.ts`, `src/core/gear.ts` | hook audience; once-per gate; nested FUA; simultaneous order |
| `LIFE` | state lifetime | `src/core/effects/BuffSystem.ts`, `src/core/effects/Buff.ts`, `src/core/effects/DotSystem.ts`, `src/core/battle/TurnManager.ts` | expire/refresh/replace; owner clock; wave/cycle scope; runtime resource lifetime |
| `LOG` | events/log | `src/core/battlelog.ts`, `src/verification/TraceMatcher.ts`, `src/verification/EventMatcher.ts`, `tests/_helpers/allyProbe.ts` | event stream completeness; trace identity; snapshot before/after hit; log dump determinism |

Machine-readable copy: `.opencode/plans/ally-mechanics-reaudit.layer-index.json`.
