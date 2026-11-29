# Combat mechanics category index

Source: `hsr-data/data/combat_mechanics.json`. Task label says 52 categories; raw data has 55. Keep all 55.

## Additional DMG
- Primary: `src/core/combat/DamagePipeline.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/progression.ts`, `src/core/kits/harmony.ts`, `src/core/kits/hunt.ts`, `src/core/kits/nihility.ts`, `src/core/kits/destruction.ts`, `src/core/kits/erudition.ts`, `src/core/kits/preservation.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Additional%20DMG`

## Aggro
- Primary: `src/core/combat/TargetResolver.ts`, `src/core/entities/Unit.ts`, `src/core/kits/destruction.ts`
- Scan: `src/core/combat/TargetResolver.ts`, `src/core/kits/destruction.ts`, `src/core/kits/hunt.ts`, `src/core/debug-kits.ts`, `src/core/gear.ts`, `src/core/kits/remembrance.ts`, `src/core/entities/Unit.ts`, `src/core/kits/nihility.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Aggro`

## Aha Instant
- Primary: `src/core/kits/elation.ts`, `src/core/elation.ts`, `src/core/battle/TurnManager.ts`, `src/core/simulator.ts`, `src/core/kit.ts`
- Scan: `src/core/kits/elation.ts`, `src/core/debug-kits.ts`, `src/core/battle/TurnManager.ts`, `src/core/simulator.ts`, `src/core/gear.ts`, `src/core/check.ts`, `src/core/battle/BattleEngine.ts`, `src/core/kit.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Aha%20Instant`

## Alien Dream
- Primary: `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`
- Scan: `src/core/enemy/profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Alien%20Dream`

## ATK
- Primary: `src/core/charStats.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`, `src/core/gear.ts`
- Scan: `src/core/gear.ts`, `src/core/kits/harmony.ts`, `src/core/test-battle.ts`, `src/core/kits/erudition.ts`, `src/core/kits/destruction.ts`, `src/core/kits/nihility.ts`, `src/core/debug-kits.ts`, `src/core/enemy/profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#ATK`

## Atrophy DMG
- Primary: `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`
- Scan: `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Atrophy%20DMG`

## Auto-Battle
- Primary: `src/core/autoai.ts`, `src/core/debug-autorole.ts`, `src/core/battle.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/battle.ts`, `src/core/debug-autorole.ts`, `src/core/kits/harmony.ts`, `src/core/kits/hunt.ts`, `src/core/autoai.ts`, `src/core/kits/erudition.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Auto-Battle`

## Barrier
- Primary: `src/core/enemy/passive.ts`, `src/core/enemy/defense.ts`, `src/core/battle/Lifecycle.ts`, `src/core/combat/ShieldResolver.ts`
- Scan: `src/core/enemy/mob-profiles.ts`, `src/core/enemy/defense.ts`, `src/core/debug-kits.ts`, `src/core/battle/Lifecycle.ts`, `src/core/simulator.ts`, `src/core/battlelog.ts`, `src/core/debug-sweep.ts`, `src/core/kit.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Barrier`

## Break Effect
- Primary: `src/core/combat/BreakResolver.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/combat/StatResolver.ts`, `src/core/gear.ts`
- Scan: `src/core/gear.ts`, `src/core/kits/harmony.ts`, `src/core/kits/nihility.ts`, `src/core/battlelog.ts`, `src/core/debug-sweep.ts`, `src/core/kits/destruction.ts`, `src/core/check.ts`, `src/core/combat/BreakResolver.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Break%20Effect`

## Certified Banger
- Primary: `src/core/kits/elation.ts`, `src/core/elation.ts`
- Scan: `src/core/kits/elation.ts`, `src/core/debug-kits.ts`, `src/core/elation.ts`, `src/core/check.ts`, `src/core/kit.ts`, `src/core/battle/TurnManager.ts`, `src/core/progression.ts`, `src/core/simulator.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Certified%20Banger`

## Corrosion
- Primary: `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`
- Scan: `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Corrosion`

## CRIT DMG
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/relicWeights.ts`, `src/core/debug-kits.ts`, `src/core/gear.ts`, `src/core/kits/harmony.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/destruction.ts`, `src/core/kits/hunt.ts`, `src/core/check.ts`
- Ref: `hsr-data/data/combat_mechanics.json#CRIT%20DMG`

## CRIT Rate
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/relicWeights.ts`, `src/core/gear.ts`, `src/core/debug-kits.ts`, `src/core/progression.ts`, `src/core/check.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/hunt.ts`, `src/core/kits/destruction.ts`
- Ref: `hsr-data/data/combat_mechanics.json#CRIT%20Rate`

## Damage
- Primary: `src/core/combat/DamagePipeline.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/simulator.ts`, `src/core/battlelog.ts`
- Scan: `src/core/battlelog.ts`, `src/core/debug-kits.ts`, `src/core/simulator.ts`, `src/core/check.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/kit.ts`, `src/core/combat/BreakResolver.ts`, `src/core/debug-sweep.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Damage`

## Damage RES
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/erudition.ts`, `src/core/kits/harmony.ts`, `src/core/kits/nihility.ts`, `src/core/kits/destruction.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/kits/hunt.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Damage%20RES`

## Debuff RES
- Primary: `src/core/combat/StatResolver.ts`, `src/core/simulator.ts`, `src/core/enemy/ability.ts`, `src/core/endgame.ts`
- Scan: `src/core/check.ts`, `src/core/enemy/parse.ts`, `src/core/enemy/types.ts`, `src/core/simulator.ts`, `src/core/battle.ts`, `src/core/combat/StatResolver.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/endgame.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Debuff%20RES`

## DEF
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/gear.ts`, `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/kits/destruction.ts`, `src/core/kits/harmony.ts`, `src/core/kits/erudition.ts`, `src/core/kits/hunt.ts`, `src/core/kits/preservation.ts`
- Ref: `hsr-data/data/combat_mechanics.json#DEF`

## DMG Boost
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/gear.ts`, `src/core/debug-kits.ts`, `src/core/check.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/kits/nihility.ts`, `src/core/battle/TurnManager.ts`, `src/core/kits/erudition.ts`, `src/core/charStats.ts`
- Ref: `hsr-data/data/combat_mechanics.json#DMG%20Boost`

## DMG Mitigation
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/gear.ts`, `src/core/kits/destruction.ts`, `src/core/kits/hunt.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/kits/preservation.ts`, `src/core/enemy/passive.ts`
- Ref: `hsr-data/data/combat_mechanics.json#DMG%20Mitigation`

## DoT
- Primary: `src/core/effects/DotSystem.ts`, `src/core/battle/TurnManager.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/kits/nihility.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/battle/TurnManager.ts`, `src/core/enemy/profiles.ts`, `src/core/effects/DotSystem.ts`, `src/core/gear.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/battlelog.ts`
- Ref: `hsr-data/data/combat_mechanics.json#DoT`

## Effect Hit Rate
- Primary: `src/core/combat/StatResolver.ts`, `src/core/simulator.ts`, `src/core/enemy/ability.ts`
- Scan: `src/core/enemy/types.ts`, `src/core/enemy/parse.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Effect%20Hit%20Rate`

## Effect RES
- Primary: `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`, `src/core/enemy/ability.ts`
- Scan: `src/core/check.ts`, `src/core/enemy/types.ts`, `src/core/enemy/parse.ts`, `src/core/battle.ts`, `src/core/simulator.ts`, `src/core/enemy/ability.ts`, `src/core/enemy/resolve.ts`, `src/core/combat/StatResolver.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Effect%20RES`

## Eidolon
- Primary: `src/core/progression.ts`, `src/core/charStats.ts`, `src/core/kit.ts`, `src/core/battle.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/fetch-all-eidolon-icons-fandom.ts`, `src/core/fetch-all-eidolon-icons.ts`, `src/core/progression.ts`, `src/core/fetch-eidolon-icons.ts`, `src/core/kits/destruction.ts`, `src/core/kits/nihility.ts`, `src/core/kits/erudition.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Eidolon`

## Elation (Stat)
- Primary: `src/core/elation.ts`, `src/core/kits/elation.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/kits/elation.ts`, `src/core/debug-kits.ts`, `src/core/elation.ts`, `src/core/gear.ts`, `src/core/progression.ts`, `src/core/check.ts`, `src/core/simulator.ts`, `src/core/enemy/mob-profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Elation%20(Stat)`

## Elation DMG
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/kits/elation.ts`
- Scan: `src/core/kits/elation.ts`, `src/core/debug-kits.ts`, `src/core/gear.ts`, `src/core/progression.ts`, `src/core/elation.ts`, `src/core/check.ts`, `src/core/simulator.ts`, `src/core/combat/DamageCalculator.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Elation%20DMG`

## Energy
- Primary: `src/core/combat/ResourceSystem.ts`, `src/core/simulator.ts`, `src/core/entities/Unit.ts`, `src/core/kit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/kits/destruction.ts`, `src/core/kits/erudition.ts`, `src/core/kits/harmony.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/hunt.ts`, `src/core/kits/elation.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Energy`

## Energy Regeneration Rate
- Primary: `src/core/combat/ResourceSystem.ts`, `src/core/simulator.ts`, `src/core/combat/StatResolver.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/relicWeights.ts`, `src/core/kits/elation.ts`, `src/core/kits/remembrance.ts`, `src/core/gear.ts`, `src/core/kits/destruction.ts`, `src/core/simulator.ts`, `src/core/debug-sweep.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Energy%20Regeneration%20Rate`

## Extra Turn
- Primary: `src/core/battle/TurnManager.ts`, `src/core/simulator.ts`, `src/core/kit.ts`
- Scan: `src/core/kits/remembrance.ts`, `src/core/kits/erudition.ts`, `src/core/kits/hunt.ts`, `src/core/kits/destruction.ts`, `src/core/simulator.ts`, `src/core/debug-kits.ts`, `src/core/kit.ts`, `src/core/kits/elation.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Extra%20Turn`

## Final DMG Boost
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/check.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/debug-kits.ts`, `src/core/combat/BreakResolver.ts`, `src/core/entities/Unit.ts`, `src/core/kits/erudition.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Final%20DMG%20Boost`

## Follow-Up Attack
- Primary: `src/core/battle/EventBus.ts`, `src/core/battle/TriggerQueue.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/kit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/hunt.ts`, `src/core/kits/nihility.ts`, `src/core/kits/destruction.ts`, `src/core/gear.ts`, `src/core/progression.ts`, `src/core/kits/erudition.ts`, `src/core/kits/preservation.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Follow-Up%20Attack`

## Healing
- Primary: `src/core/combat/HealingPipeline.ts`, `src/core/charStats.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/abundance.ts`, `src/core/kits/remembrance.ts`, `src/core/gear.ts`, `src/core/kits/destruction.ts`, `src/core/combat/HealingPipeline.ts`, `src/core/progression.ts`, `src/core/test-battle.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Healing`

## HP
- Primary: `src/core/combat/HpChange.ts`, `src/core/battle/Lifecycle.ts`, `src/core/simulator.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/gear.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/preservation.ts`, `src/core/debug-kits.ts`, `src/core/simulator.ts`, `src/core/kits/destruction.ts`, `src/core/battle/EventBus.ts`, `src/core/battle/TurnManager.ts`
- Ref: `hsr-data/data/combat_mechanics.json#HP`

## Joint ATK
- Primary: `src/core/combat/DamagePipeline.ts`, `src/core/kits/remembrance.ts`, `src/core/battle/BattleState.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/destruction.ts`, `src/core/progression.ts`, `src/core/kits/erudition.ts`, `src/core/battle/BattleState.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/gear.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Joint%20ATK`

## Memosprite
- Primary: `src/core/kits/remembrance.ts`, `src/core/battle/EventBus.ts`, `src/core/simulator.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/kits/remembrance.ts`, `src/core/gear.ts`, `src/core/debug-kits.ts`, `src/core/progression.ts`, `src/core/kit.ts`, `src/core/battle/EventBus.ts`, `src/core/simulator.ts`, `src/core/check.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Memosprite`

## Merrymake
- Primary: `src/core/elation.ts`, `src/core/combat/StatResolver.ts`, `src/core/combat/DamageCalculator.ts`
- Scan: `src/core/kits/elation.ts`, `src/core/debug-kits.ts`, `src/core/elation.ts`, `src/core/progression.ts`, `src/core/check.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`, `src/core/combat/DamageCalculator.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Merrymake`

## Outgoing Healing Boost
- Primary: `src/core/combat/HealingPipeline.ts`, `src/core/entities/Unit.ts`, `src/core/gear.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/combat/HealingPipeline.ts`, `src/core/gear.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/abundance.ts`, `src/core/kits/elation.ts`, `src/core/entities/Unit.ts`, `src/core/gen-relic-weights.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Outgoing%20Healing%20Boost`

## Path
- Primary: `src/core/kit.ts`, `src/core/kits/index.ts`, `src/core/gear.ts`, `src/core/gen-gear-prefs.ts`
- Scan: `src/core/gear.ts`, `src/core/debug-kits.ts`, `src/core/gen-relic-weights.ts`, `src/core/fetch-eidolon-icons.ts`, `src/core/gen-gear-prefs.ts`, `src/core/kits/remembrance.ts`, `src/core/fetch-all-eidolon-icons-fandom.ts`, `src/core/fetch-trailblazer-assets.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Path`

## Punchline
- Primary: `src/core/elation.ts`, `src/core/kits/elation.ts`, `src/core/battle/TurnManager.ts`
- Scan: `src/core/kits/elation.ts`, `src/core/elation.ts`, `src/core/debug-kits.ts`, `src/core/check.ts`, `src/core/simulator.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/battle/TurnManager.ts`, `src/core/kit.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Punchline`

## Safeguard
- Primary: `src/core/enemy/passive.ts`, `src/core/enemy/profiles.ts`, `src/core/battle/Lifecycle.ts`
- Scan: `src/core/enemy/mob-profiles.ts`, `src/core/enemy/passive.ts`, `src/core/enemy/profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Safeguard`

## Shield
- Primary: `src/core/combat/ShieldResolver.ts`, `src/core/effects/BuffSystem.ts`, `src/core/kits/preservation.ts`, `src/core/gear.ts`
- Scan: `src/core/kits/preservation.ts`, `src/core/debug-kits.ts`, `src/core/gear.ts`, `src/core/battlelog.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/enemy/defense.ts`, `src/core/effects/BuffSystem.ts`, `src/core/combat/ShieldResolver.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Shield`

## Skill Point
- Primary: `src/core/combat/ResourceSystem.ts`, `src/core/simulator.ts`, `src/core/kit.ts`, `src/core/battle/Invariants.ts`
- Scan:
- Ref: `hsr-data/data/combat_mechanics.json#Skill%20Point`

## Speed
- Primary: `src/core/battle/TurnManager.ts`, `src/core/charStats.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/progression.ts`, `src/core/debug-kits.ts`, `src/core/relicWeights.ts`, `src/core/presets.ts`, `src/core/kits/remembrance.ts`, `src/core/gear.ts`, `src/core/check.ts`, `src/core/kits/hunt.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Speed`

## Status Effect
- Primary: `src/core/effects/BuffSystem.ts`, `src/core/effects/DotSystem.ts`, `src/core/enemy/ability.ts`, `src/core/battle/TurnManager.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/enemy/profiles.ts`, `src/core/battle/TurnManager.ts`, `src/core/kits/destruction.ts`, `src/core/kits/preservation.ts`, `src/core/kits/nihility.ts`, `src/core/enemy/ability.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Status%20Effect`

## Summon
- Primary: `src/core/kits/remembrance.ts`, `src/core/battle/EventBus.ts`, `src/core/simulator.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/remembrance.ts`, `src/core/enemy/profiles.ts`, `src/core/gear.ts`, `src/core/kits/harmony.ts`, `src/core/battle/EventBus.ts`, `src/core/simulator.ts`, `src/core/battlelog.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Summon`

## Territory
- Primary: `src/core/battle/PreCombat.ts`, `src/core/effects/BuffSystem.ts`, `src/core/kits/harmony.ts`, `src/core/kits/elation.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/kits/harmony.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/elation.ts`, `src/core/progression.ts`, `src/core/battle/PreCombat.ts`, `src/core/enemy/mob-profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Territory`

## Toughness
- Primary: `src/core/combat/BreakResolver.ts`, `src/core/combat/ToughnessBars.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/combat/BreakResolver.ts`, `src/core/progression.ts`, `src/core/enemy/profiles.ts`, `src/core/simulator.ts`, `src/core/kits/remembrance.ts`, `src/core/battlelog.ts`, `src/core/kits/destruction.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Toughness`

## Trace
- Primary: `src/core/progression.ts`, `src/core/charStats.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/progression.ts`, `src/core/battlelog.ts`, `src/core/debug-kits.ts`, `src/core/battle.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/erudition.ts`, `src/core/build.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Trace`

## Trailblaze Companions
- Primary: `src/core/kits/index.ts`, `src/core/kits/preservation.ts`, `src/core/kits/destruction.ts`, `src/core/kits/harmony.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/elation.ts`
- Scan: `src/core/gen-icon-manifest.ts`, `src/core/kits/remembrance.ts`, `src/core/progression.ts`, `src/core/debug-kits.ts`, `src/core/fetch-fandom-icons.ts`, `src/core/fetch-all-eidolon-icons-fandom.ts`, `src/core/fetch-eidolon-icons.ts`, `src/core/gen-ability-names.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Trailblaze%20Companions`

## True DMG
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/entities/Unit.ts`, `src/core/kits/harmony.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/harmony.ts`
- Ref: `hsr-data/data/combat_mechanics.json#True%20DMG`

## Type
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/TargetResolver.ts`, `src/core/entities/Unit.ts`, `src/core/enemy/profiles.ts`
- Scan: `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/kits/nihility.ts`, `src/core/kits/erudition.ts`, `src/core/debug-kits.ts`, `src/core/kits/destruction.ts`, `src/core/kits/hunt.ts`, `src/core/kits/remembrance.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Type`

## Untargetable
- Primary: `src/core/combat/TargetResolver.ts`, `src/core/combat/TargetOverride.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/kits/preservation.ts`, `src/core/debug-kits.ts`, `src/core/enemy/profiles.ts`, `src/core/entities/Unit.ts`, `src/core/kits/hunt.ts`, `src/core/battle/TurnManager.ts`, `src/core/combat/TargetResolver.ts`, `src/core/kits/abundance.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Untargetable`

## Vulnerability
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/combat/StatResolver.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/gear.ts`, `src/core/check.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/kits/hunt.ts`, `src/core/enemy/profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Vulnerability`

## War Armor
- Primary: `src/core/enemy/passive.ts`, `src/core/enemy/profiles.ts`, `src/core/combat/DamagePipeline.ts`
- Scan: `src/core/enemy/passive.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/enemy/profiles.ts`, `src/core/battle.ts`, `src/core/combat/DamagePipeline.ts`, `src/core/enemy/ai.ts`
- Ref: `hsr-data/data/combat_mechanics.json#War%20Armor`

## Weaken
- Primary: `src/core/combat/DamageCalculator.ts`, `src/core/entities/Unit.ts`
- Scan: `src/core/enemy/profiles.ts`, `src/core/combat/DamageCalculator.ts`, `src/core/kits/abundance.ts`, `src/core/debug-kits.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/battlelog.ts`, `src/core/kits/nihility.ts`, `src/core/progression.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Weaken`

## Zone
- Primary: `src/core/battle/PreCombat.ts`, `src/core/effects/BuffSystem.ts`, `src/core/kits/harmony.ts`, `src/core/kits/elation.ts`, `src/core/kits/remembrance.ts`
- Scan: `src/core/debug-kits.ts`, `src/core/kits/nihility.ts`, `src/core/kits/harmony.ts`, `src/core/kits/remembrance.ts`, `src/core/kits/elation.ts`, `src/core/progression.ts`, `src/core/battle/PreCombat.ts`, `src/core/enemy/mob-profiles.ts`
- Ref: `hsr-data/data/combat_mechanics.json#Zone`
