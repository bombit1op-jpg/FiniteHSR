# FiniteHSR — полный переаудит механик союзных персонажей

## Overview
- Scope: **только союзные персонажи и их gear/trigger/buff/damage interaction**. Врагов не трогать, кроме чтения их как цели для проверки союзных механик.
- Source of truth: `hsr-data/characters.json`, `hsr-data/data/*.json`, `docs/combat_mechanics/*.md`, затем код симулятора.
- Старые тесты и debug-kits **не считать доказательством**: они могли устареть. Каждая механика проверяется заново от raw-описания.
- Protocol для каждой задачи: прочитать raw-описание ability/rank/trace → выписать ожидаемое поведение → построить минимальный battle probe → сравнить логи/события/урон/баффы → исправить корень → добавить новый focused check → прогнать targeted + full verification.
- Verification: `npm test`, `npm run verify`, `npx tsc --noEmit`, `git diff --check`.
- Не committing без явной просьбы.

completion_promise: ALL_ALLY_MECHANICS_REAUDITED

## Tasks

- [x] **P0.01 Инвентаризировать данные** `hsr-data/characters.json` + `hsr-data/data/*.json`: посчитать персонажей, abilities, eidolons, bonus abilities, memosprite skills, light cones, relic sets, mechanic categories.
- [x] **P0.02 Построить map `kitId → raw character name`** для всех KITS, включая trailblazer variants и `march7th_the_hunt`.
- [x] **P0.03 Построить индекс всех союзных механик** из `skills`, `ranks`, `bonus_abilities`, `memosprite` и сохранить как рабочий чеклист.
- [x] **P0.04 Построить индекс всех категорий из `combat_mechanics.json`** (52 категории) и связать их с кодовыми модулями.
- [x] **P0.05 Проверить `skill_hits.json`**: данные почти пустые; решить, где хранить hits/split/ability shape и как проверять количество ударов.
- [x] **P0.06 Создать независимый probe-harness** для audits: малый battle setup, фиксированный seed, event/log dump, buff snapshots до/после хита.
- [x] **P0.07 Создать mechanism audit report format**: expected, actual, deviation, root cause, fix, check id.
- [x] **P0.08 Разделить проверки по слоям**: data parsing, stat application, targeting, execution, hit shape, damage pipeline, trigger fanout, state lifetime, events/log.

## P1. Cross-cutting mechanics from `combat_mechanics.json`

- [x] **P1.01 Additional DMG** — проверить tag `add`, источник, DSM/counters, триггеры, урон без двойного счёта.
- [x] **P1.02 Aggro** — проверить targeting weight, taunt/forced target, aggro buffs.
- [x] **P1.03 Aha Instant** — проверить инициацию, выбор получателя, один раз за событие, interaction с Elation.
- [x] **P1.04 Alien Dream** — проверить наложение/тик/снятие/источник.
- [x] **P1.05 ATK** — проверить base/percent/flat/source-dependent ATK, order и snapshot в уроне.
- [x] **P1.06 Atrophy DMG** — проверить отдельный damage path и его источники.
- [x] **P1.07 Auto-Battle** — проверить выбор abilities без ручного UI, приоритеты и ult gate.
- [x] **P1.08 Barrier** — проверить屏障/redirect/interceptor semantics.
- [x] **P1.09 Break Effect** — проверить BE источники, cap, break/superbreak/д的花? перевести: проверить вклад BE в Break DMG и Super Break.
- [x] **P1.10 Certified Banger** — проверить генерацию, cap,消耗, damage conversion, события.
- [x] **P1.11 Corrosion** — проверить DoT-like состояние, источник, duration, tick.
- [x] **P1.12 CRIT DMG** — проверить тип-зависимые бонусы (`critDmg:fua` и др.), source, cap, snapshot.
- [x] **P1.13 CRIT Rate** — проверить caps, conditional rate, force crit, guarantee window.
- [x] **P1.14 Damage** — проверить полную формулу и stage order на реальных кейсах.
- [x] **P1.15 Damage RES** — проверить RES reduction cap, RES PEN floor, elem/all RES, source/target стороны.
- [x] **P1.16 Debuff RES** — проверить chance formula, category columns, control debuffs.
- [x] **P1.17 DEF** — проверить DEF ignore/reduce/source-side vs target-side, caps/floor.
- [x] **P1.18 DMG Boost** — проверить type/elem/all boosts, `also` tags, conditional boosts.
- [x] **P1.19 DMG Mitigation** — проверить мытигацию/уменьшение входящего, порядок до HP.
- [x] **P1.20 DoT** — проверить application/tick/source BE/DEF ignore/provenance/expire.
- [x] **P1.21 Effect Hit Rate** — проверить всех дебафферов и формулу шанса.
- [x] **P1.22 Effect RES** — проверить target RES и debuff RES раздельно.
- [x] **P1.23 Eidolon** — проверить levels +2/+1 и все eidolon gates для союзников.
- [x] **P1.24 Elation (Stat)** — проверить генерацию/indow/expiration, cap.
- [x] **P1.25 Elation DMG** — проверить отдельный damage pipeline и tags.
- [x] **P1.26 Energy** — проверить start energy, gain sources, cap, consumption, special resources vs fake energy.
- [x] **P1.27 Energy Regeneration Rate** — проверить ERR на flat/multiplicative gain, не применять к special resource.
- [x] **P1.28 Extra Turn** — проверить grantExtraTurn/releaseAsExtraTurn/id/order/cancel.
- [x] **P1.29 Final DMG Boost** — проверить final stage и источники.
- [x] **P1.30 Follow-Up Attack** — проверить trigger fanout, once-per-turn/attack/activation gates, target selection, owner attribution.
- [x] **P1.31 Healing** — проверить formula, OHB, incoming heal, overheal, source attribution.
- [x] **P1.32 HP** — проверить HP loss/consume/drain/restore/revive/redirect раздельно.
- [x] **P1.33 Joint ATK** — проверить multi-source ownership/damage credit/timeline.
- [x] **P1.34 Memosprite** — проверить owner, stats source, crit source, timeline, action identity, lifecycle.
- [x] **P1.35 Merrymake** — проверить стек/logic/expiration.
- [x] **P1.36 Outgoing Healing Boost** — проверить везде, где heal.
- [x] **P1.37 Path** — проверить path-gated effects для всех союзников.
- [x] **P1.38 Punchline** — проверить gain/spend/cap/source.
- [x] **P1.39 Safeguard** — проверить interaction с damage routing.
- [x] **P1.40 Shield** — проверить apply/absorb/break/expire/source/order.
- [x] **P1.41 Skill Point** — проверить gain/spend caps, hooks, turn counters.
- [x] **P1.42 Speed** — проверить SPD buffs, action advance/delay, AV rounding, timeline order.
- [x] **P1.43 Status Effect** — проверить все статусы из wiki, dispel/duration/source.
- [x] **P1.44 Summon** — проверить spawn/action/despawn/owner attribution.
- [x] **P1.45 Territory** — проверить zone/field lifetime, refresh/replace, enter/exit.
- [x] **P1.46 Toughness** — проверить toughness damage, WBE, pierce, break timing, multi-bar.
- [x] **P1.47 Trace** — проверить minor traces, stat bonuses, eidolon level boosts.
- [x] **P1.48 Trailblaze Companions** — проверить所有 companion variants.
- [x] **P1.49 True DMG** — проверить bypass и источники.
- [x] **P1.50 Type** — проверить elem weakness, type-specific buffs/debuffs, type tags.
- [x] **P1.51 Untargetable** — проверить target eligibility/fallback.
- [x] **P1.52 Vulnerability** — проверить cap, source/target side, elem/all/type vulnerability.
- [x] **P1.53 War Armor** — проверить enemy state только как внешний триггер союзников.
- [x] **P1.54 Weaken** — проверить outgoing damage weakening source-side.
- [x] **P1.55 Zone** — проверить zone как state object, precedence, wave persistence.

## P2. Engine trigger/buff architecture

- [x] **P2.01 EventBus fanout** — проверить все хуки и фильтры: who hears, attacker vs owner vs summon vs memosprite.
- [x] **P2.02 TriggerQueue windows** — проверить hit/attack/turn ordering и вложенные FUA.
- [x] **P2.03 Buff apply lifecycle** — fresh/stack/refresh/replace/expire/remove, events.
- [x] **P2.04 Buff provenance** — заполнять sourceKind/abilityId/abilitySlot/triggeredBy для всех новых баффов.
- [x] **P2.05 Buff lifetime** — owner/source clock, `tickOnSource`, Infinity, wave/cycle/battle scopes.
- [x] **P2.06 Conditional mods** — `whenAbility`, type/elem/state conditions, snapshot time.
- [x] **P2.07 Buff order in damage** — баффы, наложенные во время атаки, должны/не должны влиять на текущий хит по канону.
- [x] **P2.08 Debuff classification** — `isDebuff`, dispel categories, positive buff с плохим значением.
- [x] **P2.09 DoT provenance** — sourceId/sourceBe/defIgnore и наследование источника.
- [x] **P2.10 Attack identity** — `attackNo` vs `attackAct`, noSeq, retyped hits, multi-hit.
- [x] **P2.11 TargetResolver** — single/blast/aoe/random/manual/fallback, primary target rule.
- [x] **P2.12 Availability state** — disabled/replaced abilities, transformed states, off-turn entities.
- [x] **P2.13 Resource API** — special resources не должны проходить через ERR/energy events.
- [x] **P2.14 State machine / transformation** — enter/exit, available abilities, buff source, lifetime.
- [x] **P2.15 Event stream completeness** — каждый триггер должен быть виден в логе/events.
- [x] **P2.16 Damage trace attribution** — source/owner/attacker/abilityId везде.
- [x] **P2.17 Wave transition** — buff/technique/state persistence между волнами.
- [x] **P2.18 Turn end** — DoT, buff tick, source-clock buffs, one-per-turn gates.
- [x] **P2.19 Out-of-turn ult window** — не должно ломать identity и order.
- [x] **P2.20 Memosprite/summon ownership** — damage credit, crit/stat source, trigger source.

## P3. Per-character full reaudit (from scratch)

- [x] **C01 seele** — Basic/Skill/Ult/Talent, Resurgence, E1-E6, traces, hit splits, energy, FUA.
- [x] **C02 jingyuan** — Lightning Lord, summon turns, stacks, E1-E6, FUA attribution, AV.
- [x] **C03 firefly** — Complete Combustion state, Super Break, Enhanced Basic/Skill, E1-E6.
- [x] **C04 bronya** — Action Advance, ATK buff, Skill window, E1-E6, SP.
- [x] **C05 pela** — DEF debuff, team debuff, E1-E6, hit shape.
- [x] **C06 guinaifen** — Burn, Firekiss, E1-E6, DoT vulnerability.
- [x] **C07 sparkle** — Crit DMG buff, ATK, action advance, E1-E6.
- [x] **C08 gallagher** — Besotted, heal-on-hit, E1-E6, Enhanced Basic.
- [x] **C09 huohuo** — heal, energy, debuff RES, E1-E6.
- [x] **C10 march7th** — Shield, counter/FUA, freeze, E1-E6.
- [x] **C11 danheng** — pierce buff, E1-E6, skill shape.
- [x] **C12 himeko** — burn/trigger FUA, E1-E6.
- [x] **C13 welt** — Slow, Imprisonment, E1-E6.
- [x] **C14 kafka** — DoT detonation, Shock, E1-E6, follow-up.
- [x] **C15 silverwolf** — debuffs, weakness implant, E1-E6.
- [x] **C16 luocha** — Auto-heal field, heal, E1-E6.
- [x] **C17 yukong** — bowstrings/rousing, buff timing, E1-E6.
- [x] **C18 blade** — HP loss/consume, enhanced basic, E1-E6.
- [x] **C19 luka** — Bleed, enhanced basic, E1-E6.
- [x] **C20 danhengil** — squama, enhanced basics, E1-E6.
- [x] **C21 fuxuan** — damage redistribution, matrix, E1-E6.
- [x] **C22 asta** — SPD buff charge, E1-E6.
- [x] **C23 arlan** — low HP gating, E1-E6.
- [x] **C24 herta** — AoE/FUA, E1-E6. Fixed: Icing trace (Ult +20% vs Frozen).
- [x] **C25 serval** — Shock, area, E1-E6.
- [x] **C26 gepard** — shield, freeze, E1-E6.
- [x] **C27 natasha** — heal, E1-E6. Fixed: Soothe trace (Skill dispel); alchemist mark unremovable.
- [x] **C28 lynx** — heal, taunt/cleanse, E1-E6. Fixed: E2 (SR resists 1 debuff) via generic debuffResist charge.
- [x] **C29 topaz** — Numby, FUA, mark, E1-E6. Fixed: Numby advance gated to FUA / Windfall B-S-U.
- [x] **C30 jingliu** — Syzygy, HP consumption, enhanced state, E1-E6. Correct (notes-level approximations documented).
- [x] **C31 tingyun** — energy gift, attack buff, E1-E6. Fixed: Benediction/Talent add-ons once per attack.
- [x] **C32 blackswan** — Arcana,Epiphany, DoT, E1-E6. Correct.
- [x] **C33 sparxie** — Elation, Punchline/CB, E1-E6. Fixed: A2/E1-PEN/E2 implemented (+golden regen).
- [x] **C34 yao_guang** — Elation, Aha, E1-E6. Fixed: Great Boon once per attack (+golden regen).
- [x] **C35 aglaea** — Garmentmaker, Supreme Stance, memosprite, E1-E6. Fixed: Garmentmaker CC-immune.
- [x] **C36 hyacine** — memosprite, heal, sky dome, E1-E6. Fixed: Stormy Caress dispel; Ica debuff-immune.
- [x] **C37 tribbie** — zone, True DMG, follow-up, E1-E6. Fixed: Talent FUA once-per-character gate.
- [x] **C38 sunday** — action advance, summon buff, E1-E6. Fixed: Beatified most-recent-only + death dispel.
- [x] **C39 danhengperman** — Bondmate, summon, E1-E6. Correct.
- [x] **C40 cipher** — mark, damage record, E1-E6.
- [x] **C41 cerydra** — Coup de Main, extra action hijack, E1-E6.
- [x] **C42 castorice** — Newbud, memosprite, Death's Veil, E1-E6.
- [x] **C43 phainon** — Coreflame, transformation, Khaslana, E1-E6.
- [x] **C44 aventurine** — shields, FUA, E1-E6.
- [x] **C45 fugue** — Foxian Prayer, break, E1-E6.
- [x] **C46 clara** — counter, taunt, E1-E6.
- [x] **C47 sampo** — DoT, E1-E6.
- [x] **C48 hook** — burn, enhanced skill, E1-E6.
- [x] **C49 qingque** — tiles, enhanced basic, E1-E6.
- [x] **C50 yanqing** — Soulsteel Sync, FUA, E1-E6.
- [x] **C51 bailu** — heal, revival, E1-E6.
- [x] **C52 xueyi** — Karma, toughness, FUA, E1-E6.
- [x] **C53 hanya** — Burden, SP/ATK, E1-E6.
- [x] **C54 misha** — SP-consuming extra hit, E1-E6.
- [x] **C55 jiaoqiu** — Ashen Roast, Vulnerability, E1-E6.
- [x] **C56 feixiao** — Flying Aureus, Thunderhunt FUA, Terrasplit, Boltcatch, E1-E6.
- [x] **C57 yunli** — Parry, Intuit counters, E1-E6.
- [x] **C58 lingsha** — fumoise, break, heal, E1-E6.
- [x] **C59 argenti** — half-energy ult, AoE, E1-E6.
- [x] **C60 ruanmei** — zone, BE, weakness break efficiency, E1-E6.
- [x] **C61 dr_ratio** — debuff-gated FUA, E1-E6.
- [x] **C62 moze** — Departed, FUA, E1-E6.
- [x] **C63 acheron** — Slashed Dream, Crimson Knot, ult, E1-E6.
- [x] **C64 robin** — Concerto, team FUA, E1-E6.
- [x] **C65 jade** — Pawned Asset, FUA, E1-E6.
- [x] **C66 boothill** — Pocket Trickshot, break, E1-E6.
- [x] **C67 rappa** — Erudition/Elation hybrid, E1-E6.
- [x] **C68 the_herta** — Intelligent FUA, E1-E6.
- [x] **C69 mydei** — Vendetta, HP consumption, E1-E6.
- [x] **C70 anaxa** — weakness implant, E1-E6. Fixed: generic `Buff.actionLock` primitive; Sublimation now skips the turn of targets without Control RES and expires at that turn's start.
- [x] **C71 hysilens** — DoT, zone, E1-E6.
- [x] **C72 evernight** — memosprite, Rime, E1-E6.
- [x] **C73 cyrene** — Recollection, zone, E1-E6.
- [x] **C74 saber** — energy/ult spam, E1-E6.
- [x] **C75 archer** — SP guardian, E1-E6.
- [x] **C76 rin** — Rin Tohsaka, ATK, team interactions, E1-E6.
- [x] **C77 gilgamesh** — attribute stacking, E1-E6.
- [x] **C78 trailblazerPreservation** — shield, taunt, E1-E6.
- [x] **C79 trailblazerHarmony** — Super Break, E1-E6.
- [x] **C80 trailblazerRemembrance** — Mem, memosprite, E1-E6.
- [x] **C81 trailblazerDestruction** — trailblazer destruction, E1-E6.
- [x] **C82 trailblazerElation** — trailblazer elation, E1-E6. Fixed: A2 Screw It We Ball CRIT Rate +15%; A3 ally-Elation-Skill observer; Ultimate now makes another Elation ally use its Elation Skill once (fixed pool); Basic 2-hit 50/50 kept.
- [x] **C83 pearl** — Elation, Archetype, Deep Learning, E1-E6.
- [x] **C84 ashveil** — Bait/Charge/Gluttony/Flog/Rancor/Enmity Reprisal/Banquet, bonus attacks, E1-E6.
- [x] **C85 the_dahlia** — Zone/Wilt/Dance Partner/Super Break, E1-E6. Fixed: Ult Wilt weakness implant + E2 Wilt-on-entry, A1 heal/shield re-trigger, A3 generic ally-weakness hook (SPD +30% to Dahlia + implanter, Fire in-attack implant pays 20 Fire Toughness + 10% Max Energy cap 50%).
- [x] **C86 sushang** — Sword Stance/Dawn Herald, E1-E6. Verified: Skill 2-hit 30/70, guaranteed Stance on Broken, Ult extra turn + 2 extra Stance chances, talent/E1-E6.
- [x] **C87 evanescia** — CB/Energy exchange, E1-E6. Fixed: E2 Best All Blooms conversion 150% (50%+100%); Skill/Ult/talent traces verified.
- [x] **C88 mortenaxBlade** — 80 overflow energy, E1-E6. Fixed: E2 now retags ally Ultimate damage as Follow-Up ATK via a generic DamagePipeline flag and applies the +75% FUA boost persistently (not Zone-gated).
- [x] **C89 aventurineWaveflair** — Elation variant, E1-E6. Fixed: Ult Punchline (#3=6) / Fervor (#2=8) swap; Basic 4-hit 25%; A2 Sift Through Gilded Dreams.
- [x] **C90 himekoNova** — Assist/forced action, E1-E6. Verified: HPB/OAP/Final Hit, Source Energy, Assist/summon/territory. Ult HPB-vs-OAP ordering is a documented interpretation.
- [x] **C91 silverWolfLv999** — MMR, Zone, Top Loot Box, E1-E6. Fixed: Bonus Stage is now a resumable 34/34/32 set sequence; a wave clear pauses it without consuming the use, and it resumes on the next wave with an Extra Turn.
- [x] **C92 robinSummeretto** — Remembrance variant, E1-E6. Verified: Songbirds summon, Vibes→Fever, memosprite skill, E1-E6.
- [x] **C93 march7thTheHunt** — Hunt variant, E1-E6. Fixed: removed non-canon E2 battle-start shield; verified E2 Shifu FUA, 2-hit Basic, Enhanced Basic/E1-E6.

## P3T. Techniques (full reaudit)

- [x] **T01 Technique inventory** — each raw `type_name = Technique` has a `KitDef.technique`. Added the 3 missing ones (Gilgamesh/Enkidu, Jingliu/Shine of Truth, Robin/Overture of Inebriation); all 93 kits covered.
- [x] **T02 Activation gate** — fixed unconditional `onStart` effects in Ruan Mei, Aventurine, Gilgamesh; effects now require the kit in `techniques` via `sim.activeTechniques()`.
- [x] **T03 Pre-combat timing** — fixed Aventurine pre-battle DEF roll to run after `onStart` and only with his Technique; Ruan Mei free-Skill Energy uses `sp_base`; wave-1 flags set in `apply` are visible to `onWaveStart`.
- [x] **T04 Per-wave behavior** — added `onWaveStart` for Firefly, Feixiao, Acheron, Phainon; verified Firefly weakness, Feixiao scaling, Acheron hit, Phainon AoE fire on every wave. Full sweep found and fixed Silver Wolf: Force Quit Program now uses `pierceRatio: 1`, so it strips Toughness on a non-Quantum-weak enemy as raw requires. Added timed Weakness expiry for Firefly (2), Anaxa (3), Boothill (2), Archer E2 (2), and Silver Wolf (3).
- [x] **T05 Chance/target/roll** — verified RNG paths are logged (Seele `rngPick`, Aglaea `rng`, Elation 90/10 low/high, Hysilens debuff chance); no silent rolls.
- [x] **T06 Persistent technique state** — verified technique buffs/fields keep their owner and persist across waves; flags stored in `ctx` are not reset by wave transitions. Implanted Weakness now uses an explicit per-target timer instead of permanent state.
- [x] **T07 Technique events/provenance** — `TECHNIQUE_APPLIED` emits once per surviving activation with `sourceId`; new test asserts one event per Technique and zero without it.
- [x] **T08 Strategy/Swarm/DU-only clauses** — documented out-of-scope mode-only text (The Herta Treasure marking/True-DMG, Ruan Mei SU weakness); no mode-only effect implemented as combat.
- [x] **T09 Ruan Mei Silken Serenade** — removed unconditional battle-start Overtone; Technique now grants Overtone, 30 Energy, and the gated free Skill.
- [x] **T10 Full technique sweep** — ran every kit with and without its Technique and diffed runtime state: buffs/dots (owner and enemy), custom `ctx` resources, Energy, SP, Toughness, Weakness, hits, damage, and events. Reviewed all 93 raw Technique texts. Fixed Silver Wolf Toughness pierce; added `tests/regression/technique-audit.ts` (116 cases) including the non-Quantum-weak probe and timed-Weakness lifecycle. Full `npm run verify` reports 93/93 covered, ALL SPECS PASSED. The one systemic limitation found by the sweep, implanted Weakness duration, is now implemented.

## P4. Gear affecting allies

- [x] **G01 lightcones.json** — all declared hooks now have a behavioural owner; the last partial cone, Welcome to the Cosmic City, got its missing Basic-reset check. Gear coverage is 169/169 light cones verified.
- [x] **G02 relicsets.json** — fixed the activation bug: cavern 4pc hooks no longer fire from a 2pc equip. All relic/planar hooks use `relicSets4`; 32/32 relic sets and 28/28 planar sets verified.
- [x] **G03 relic_stats.json** — added `tests/golden/gear/relic-stats.ts`: 5-star substat tiers are parsed from the raw tables and the 5-star +15 main values are pinned (HP/ATK/DEF, percent, SPD, EHR, Break, ERR, OHB, CRIT, DMG).
- [x] **G04 planar/relic set hooks** — the 4pc gating fix covers onStart/onTurnStart/onAfterAttack/onAfterSkill/onAfterUlt/onKill/onAfterBreak/onAllyHeal/onDebuffInflict/onDefRedInflict/onAllyAbility/hitMods; planar hooks stay on their 2pc set.
- [x] **G05 signature cone mapping** — every existing `GEAR_PREFS.signature` resolves in `LIGHT_CONES` and matches the kit Path; all recommended relic/ornament ids resolve. Raw `characters.json.lightcones` is a recommendation list, not a signature field; the 12 differences are documented, not rewritten.
- [x] **G06 gear buff provenance** — `gearBuff` now records `sourceKind` (`lightCone`/`relic`), set/cone id and name, SI when applicable, and owner id. Added `tests/golden/gear/provenance.ts` for cone and relic buffs.

## P5. New checks and regression discipline

- [x] **V01 Создать `tests/regression/ally-mechanics-reaudit.ts`** — 46 independent cases, imports only `prepareBattle` + suite helpers; no debug-kits dependency. Covers C70, C82, C85-C93.
- [x] **V02 Для каждой исправленной механики добавить check** — C fixes live in `ally-mechanics-reaudit.ts`; T01-T10 in `technique-audit.ts` (119 cases); G01-G06 in gear coverage/provenance/relic-stats. Each pins raw numbers or events (hit fractions, resource deltas, buff ids/turns, weakness timers).
- [x] **V03 Проверять event stream** — focused checks read `HIT_START`, `DAMAGE_DEALT`, `ACTION_SKIPPED`, `ACTION_DELAY`, `EXTRA_TURN`, `TECHNIQUE_APPLIED`, `BUFF_APPLIED` and the battle log stream; no final-damage-only assertions.
- [ ] **V04 Проверять buff snapshot до и после хита.**
- [ ] **V05 Проверять multitarget/blast/aoe hit shape.**
- [ ] **V06 Проверять E0/E1/E2/E4/E6 отдельно.**
- [ ] **V07 Проверять wave 1/2 persistence.**
- [ ] **V08 Проверять manual target fallback.**
- [ ] **V09 Проверять trigger order при одновременных FUA/counter/Add.**
- [ ] **V10 Полный прогон после каждого character block.**

## Known gaps
- G05 source limitation: raw `characters.json.lightcones` is a recommendation list, not a dedicated signature field, so `GEAR_PREFS.signature` remains sourced from Fribbels `defaultLightCone`. Structural validation passes for every existing signature (id + Path). Pearl's raw recommendation references cone id 23055, absent from `lightcones.json`, so Pearl has no signature.
- Resolved (systemic): implanted Weakness duration is now modeled. `Unit.weaknessTimers` + `Simulator.applyWeakness(..., turns)` + `expireWeaknesses` on `TurnManager.endTick`; updated Firefly technique/enhanced Skill (2), Anaxa technique/Talent (3), Boothill technique/Ult (2), Archer E2 (2), Silver Wolf Skill/transfer (3). Added expiry/refresh/innate regression checks and regenerated affected goldens.
- Previously tracked gaps C70 (Sublimation action-lock), C85-A3 (ally-weakness trigger), C88-E2 (ally Ult as FUA) and C91-E6 (wave-carried Bonus Stage) are implemented:
  - C70: `Buff.actionLock` + `TurnManager.turnPrologue` skip.
  - C85-A3: `KitDef.onWeaknessApplied` fired from `Simulator.applyWeakness`.
  - C88-E2: `rt.ultAsFua` retag in `DamagePipeline.hitInner` (`also:['fua']`, FUA `afterAttackType`).
  - C91-E6: resumable 34/34/32 Bonus Stage with wave-clear pause and wave-start Extra Turn.

## Verification ledger
- Focused checks: `tests/regression/ally-mechanics-reaudit.ts` (C70, C82, C85-C93; 46 cases); `tests/regression/technique-audit.ts` (T01-T10; 119 cases); `tests/golden/gear/relic-stats.ts` (G03; 13); `tests/golden/gear/provenance.ts` (G06; 4).
- Last run: `npm test` 4436 cases, 2 baseline failures (missing `reference/total_guide.txt`); `npm run verify` ALL SPECS PASSED (6377/6377); gear coverage 169/169 cones, 32/32 relic sets, 28/28 planar sets; `npx tsc --noEmit` clean; `git diff --check` clean.

## Decision log
- **Raw-vs-fixture conflicts: option 1 ALWAYS** (user directive). When `hsr-data/characters.json` text contradicts an existing verification fixture / project interpretation, implement strictly per raw data, rewrite the outdated fixture(s) and their goldens, and re-verify. No "keep as-is" / "hybrid".

## Start order
1. P0 inventory done from raw data.
2. P2 trigger/buff architecture audit.
3. C84 ashveil — user-visible missing bonus attacks.
4. C56 feixiao — known incorrect Flying Aureus/FUA/Ult.
5. Continue C01..C93 in order, adding fixes and checks.
