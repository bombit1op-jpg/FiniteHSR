# Enemy Omissions — work list

Источник: сверка JP-wiki описаний (элиты и боссы, 4.x) с `hsr-data/enemies.json`, `src/core/enemy/profiles.ts`, `src/core/enemy/mob-profiles.ts`, `src/core/enemy/passive.ts`, `src/core/enemy/ability.ts`, `src/core/enemy/behaviorRegistry.ts`.

Файл — чек-лист того, что реально отсутствует или смоделировано приближённо. Пункты не означают, что базовый профиль врага отсутствует: обычно базовая ротация есть, но варианты/механики/призывы неполные.

## Подтверждённые сопоставления (справочник, не задачи)

- `天罰の先兵` = `Furiae Praetor` (элита Amphoreus, фракция Titankin).
- `天罰の闘士` = `Furiae Warrior`; `Titankin` (`タイタンの眷属`) — название фракции, а не отдельный юнит.
- `天罰の先兵` призывает/поглощает `Furiae Warrior` через `Rise from the Grave`.
- `浮煙` = `Cirrus (Boss)`; версия для Apocalyptic Shadow = `Cirrus (Complete)`.
- `承露天人` = `The Ascended` (базовый элит), `Celestial Maiden` — вариант `The Ascended` для Apocalyptic Shadow.
- `Celestial Cherub` = вариант `Disciples of Sanctus Medicus: Shape Shifter` для Apocalyptic Shadow, не `Furiae Praetor` и не `Celestial Maiden`.
- `Abyssal Beast Protomer` (`淵獣のプロトマー`) — официальное EN-имя `Depth Crawler Protoplasm`, элита Dusk Leviathan (4.7); raw-описание найдено на Fandom API и добавлено в `hsr-data/enemies.json`, профиль добавлен в `profiles.ts`.
- `Automaton Juke` (`自動機兵・ジューク`) — EN-имя `Automaton Beetle` (nanoka: `1012030 Automaton Beetle / 自動機兵・ジューク`), не `Automaton Spider`. `Automaton Spider` — это `パウーク` (Paw, self-destruct `Timed Module`/`Self-Exploding Module`). Отдельной элитной карточки у Juke нет, это обычный `MinionLv2`.
- `Black Tide Creature` (`暗黒の潮の造物`) — название фракции; в призывах `Synergy Duo: Bloodbound Dark Duelist` это рядовые мобы фракции (`Black Tide's Decrepit Bow` / `Black Tide's Axe` и т.п.), не отдельный юнит.
- `永冬の幻影` — скриптовый/ивентовый алиас `Everwinter Shadewalker` с изменённым отображаемым именем; отдельного шаблона нет.
- `楽変天人・始` / `楽変天人・終` — динамически спавнящиеся дочерние сущности `Joy Ascendant` (тот же базовый ID, сниженные HP/стойкость, отдельных записей в бестиарии нет).
- Проверенные сопоставления: `金人・勾魂` = `Aurumaton Spectral Envoy`; `ベテラン社員・チームリーダー` = `Senior Staff: Team Leader`; `エクセスウェルダン` = `Dreamjolt Troupe's Beyond Overcooked`; `怒りの抜け殻` = `Memory Zone Meme "Shell of Faded Rage"`; `暗黒の潮の魔獣` = `Black Tide's Corroded Daemon`; `暗黒の潮の闘将` = `Black Tide's Champion`; `エクリプスグリフォン` = `Dark Sun Gryphon`.

## 1. Системное: варианты врагов

- [ ] В `enemyBehavior()` суффиксы `(Bug)`, `(Spec)`, `(Complete)`, `(Projection)`, `(Illusion)`, `(Apocalyptic Shadow)`, `(Aether Spirit Enemy)`, `(Phase N)` срезаются до базового профиля.
- [ ] Отдельные ключи поведения сейчас есть только для части вариантов (`Sweet Gorilla (Bug)`, `Argenti (Complete)`, `Hoolay (Complete)`, `Cocolia (Complete)`, `Something Unto Death (Complete)`, `Aventurine (Complete)`); точечные проверки имени есть у `Stormbringer`, `Automaton Direwolf`, `Automaton Grizzly`, `Ichor Memosprite: Winged Serpent`.
- [ ] Нужна диспетчеризация профиля по варианту/режиму (или отдельные ключи/ветки поведения) для всех `(Bug)/(Spec)/(Complete)/(Apocalyptic Shadow)`, у которых JP-описание отличается от базы.

## 2. Элиты

- [ ] `Voidranger: Trampler (Bug)` — 5-ходовой паттерн, дополнительные lock-on/End of Bow, `Anti-Matter Oppression`; сейчас используется базовый 3-ходовой паттерн.
- [ ] `Ice Out of Space (Bug)` — T1 Frost → AoE Freeze; T2+ single/Blast со снятием Freeze → AoE Freeze; сейчас только базовый профиль.
- [ ] `Blaze Out of Space (Bug)` — чередование T2/T3, снятие всех Burn с накоплением DMG Boost, `Bomb Warning` / `Bomb en Masse`; сейчас только базовый профиль.
- [ ] `Guardian Shadow (Bug)` — AoE-контр-атака при нарушении Ban; базовый `guardianPunish` остаётся single.
- [ ] `Decaying Shadow (Spec)` — отдельный toughness/паттерн/задержка 75% и отличия Spec; базовый профиль использует `advanceSelf` вместо явного charge-телеграфа.
- [ ] `Frigid Prowler (Bug)` — summon 4 вместо 2, `Blazing Freeze` с числом хитов от поглощённых, отдельный паттерн; базовый профиль вызывает `Everwinter Shadewalker` и дублирует summon.
- [ ] `Searing Prowler (Bug)` — второй паттерн (Ardor → AoE+Burn → Charge → взрыв Burn/Blast → single); сейчас только базовый.
- [ ] `Stormbringer (Bug)` — max 10 стаков Cyclone, сброс Weakness Break, чередование чётных ходов с summon 4 `Windspawn`; сейчас 5 стаков / 2 хода и общий паттерн.
- [ ] `Silvermane Lieutenant (Spec)` — отдельный паттерн summon 2+2, массовая задержка AV и два counter-стака.
- [ ] `Automaton Grizzly (Complete)` — полная Complete-ротация (Paw/`Automaton Juke`/`Automaton Spider`, 4 автоматона, T1/T2/T3); сейчас только приближённый `Firepower Refactor` (countdown +30% DMG).
- [ ] `Automaton Direwolf (Bug)` — двойной lock-on и 3-ходовой паттерн.
- [ ] `Disciples of Sanctus Medicus: Shape Shifter (Complete)` — 15% HP cost, 4 summon включая `Internal Alchemist`, heal 3%; базовый профиль использует 10% / 2 `Mara-Struck Soldier` / 2.5%.
- [ ] `Aurumaton Gatekeeper (Bug / 慎刑)` — вторая форма: SPD +75%, lock-on 3, только Imprisonment-атака, 3 хода.
- [ ] `Abundance Sprite: Malefic Ape (Bug)` — `Simian Howl`, lock-on/Gusto-механика bug-версии.
- [ ] `Senior Staff: Team Leader` — `Performance Points` (seize/grant to player), summon до 4 сотрудников, полный второй паттерн/KPI-взрыв; сейчас 1 summon и упрощённые points.
- [ ] `Dreamjolt Troupe's Sweet Gorilla` — shield-conditional отражение/self-DMG/self-DEF-down, `SoulGlad Party` summons; Bug-версия есть частично.
- [ ] `Dreamjolt Troupe's Beyond Overcooked` — `Stove Heating`, `Kitchen Mishap`, `Flame-Forged Feast`, `Inferno Stove`, пороги 6/4/12 хитов High Heat.
- [ ] `Memory Zone Meme "Shell of Faded Rage"` — полный Exo-Toughness/стак-цикл `Flame of Wrath` и `Disembodied Shell`.
- [ ] `"Past Confined and Caged"` — sweep-направления и отдельный charge-телеграф (lock-on, chains, разделение урона и break-clear уже есть).
- [ ] `"Present Inebriated in Revelry"` — два отдельных стакаемых DoT (`宴の罪` / `宴荒らしの罪`) вместо `WindShear/Shock oneOf`; lock-on по целям с DoT.
- [ ] `"Tomorrow in Harmonious Chords"` — полная проверка `聖なる夜` и break-сброса/фазы.
- [ ] `Howling Casket` — точный порог Bloodlust (4 для Howling Casket / 2 в JP-описании), Bug-вариант, `Slaughter Algorithm`/`Borisin Instinct` в полном объёме.
- [ ] `Banacademic Office's Charmony BananAdvisor` — `Collective Banashment!`, `Monkey No! Emergency Tutoring!`, `Teach Monkeys a Banalesson`, `Disrupt Banasyllabus`, полный state machine.
- [ ] `Celestial Cherub` (AS-вариант Shape Shifter) — `Thudding Calamity` как отдельная атака (сейчас в профиле только Thunder-Shock/Punishing Bolts).
- [ ] `Celestial Maiden` (AS-вариант The Ascended) — `Black Prana's Snare` (Prana-Siphon) и `Vitals Drained`.
- [ ] `Noontide Gryphon (サンライトグリフォン)` — `Aquila's Mark` комбо (2 стака → True DMG + EP−40, снятие убийством), summon `Meteoric Eagle` до 4 вместо 3, точное sweep-направление.
- [ ] `Moonlit Pegasus` — lock-on 2 целей, sweep 3 справа, связка `Aquila + Oronyx` (25% Max HP True DMG + EP−); базовые метки и снятие Ultimate есть.
- [ ] `Dark Sun Gryphon` — полный `Corrosion`-обмен и follow-up `Eclipse Archer`; сейчас приближённая карта corrosion и упрощённый follow-up.
- [ ] `Black Tide's Champion` — `Duel`-прогресс, `Morale`, `Spirit Breaker`, `Fated End`.
- [ ] `Black Tide's Corroded Daemon` — экономика Corrosion и цепочка Filth → Depravation.
- [ ] `Elegy Siren: Insatiable Leviathan` — `Embrace From the Waves`, `Revel in Destruction`, `Respite By The Waters`, `Phantom Illusion`.
- [ ] `Lady of Crashing Waves` — `Embrace From the Waves`, `Respite By The Waters`, полный `Feast of Ruin`, all-type RES down (сейчас `defRed`).
- [ ] `Ichor Memosprite: Winged Serpent` — `Corkscrew Charge`, точная задержка/формула после charge.
- [ ] `Cyclonic Swarm Mother` — `Incubation` как countdown-сущность, `Respite By The Waters`, полный `Oceanic Quickening` (Toughness Protection).
- [ ] `Rocking Rebel` — `Charging`-эксклюзивность, `Music Madness`, `Aha Instant`/`Punchline`/`Frenzied Rendition`.
- [ ] `Canvas Peacock` — `無色`/`色彩`, накопление 6 слоёв, смена weak/resist, `Hue Overflow`, `Chromatic Threshold`, `The Art of Color`.
- [ ] `Daybreak Squadron` — точное число `Shadow Dance`, момент `Disheartened`, элем. механики.
- [ ] `Joy Ascendant` — `Illwish Fission` (распад на `Prelude`/`Finale`), совместные механики с `Paramount Bliss`.
- [ ] `God-Devourer Offspring` — `Rite of Expiation`, `Sacred Regurgitation`, точный возврат ATK/HP.
- [ ] `Lighthouse` — `Navigation Guide`, полная логика `Lost`/`Ruined` и `All Wishes`.
- [ ] `Furiae Praetor (天罰の先兵)` — `Drowned in the Crimson Sea` (1200% AoE + Vulnerability), полный `Polis Protector`/stack-loss, Bug-версия (4 summon, 8 armor) не отделена.

## 3. Боссы

- [ ] `Svarog` — `Overload`-режим `Auxiliary Robot Arm Unit`, `Controlled Blasting`, полная phase-механика, `Disabling Field` в связке с Restraint.
- [ ] `Bronya` — summon Silvermane, Toughness Protection, `Tacit Teamwork`, Illusion.
- [ ] `Gepard` — summon Gunner/Cannoneer, `Collective Shield` + Toughness Protection, `Will of Steel`, `Tit for Tat`, Balanced Warfare phase.
- [ ] `Cocolia` — `Punishment of Endless Winter` (сейчас authored AoE), полные Complete/Illusion дополнительные тела, `Intensifying Cold`.
- [ ] `Cloud Knight Lieutenant: Yanqing` — `Cascading Laceration`, 4 Flying Swords/Sword Formation, Chilling Light, Qi Converge, Frostthorn, phase machine.
- [ ] `Abundant Ebon Deer` — Pedicel summons, Rebirth/Everlife, Flamboyant Gore, Surrounded Protection, Illusion/Pure Fiction.
- [ ] `Stellaron Hunter: Kafka` — `Tremble`, `Cruelty`, `Griever`, `Dominated` и триггеры.
- [ ] `Swarm: True Sting` — `Entomon Eulogy`, `Propagation`/`Meiotic Division`, Lesser Sting summons, phase-экономика.
- [ ] `Argenti` — Speartip/Shield/Honored summons в цикле босса, `Soulfreed`, killing-blow talents, `Diadem Barrier`, Honors, phase machine.
- [ ] `Cirrus (浮煙)` — `Soulsplit` (нельзя выбрать/атаковать напрямую, HP−5% за каждого убитого).
- [ ] `Memory Zone Meme "Something Unto Death"` — `Fading Radiance`, `Losing Eventide Light`, `Toward Moonrise`, `Watery Dissolution`, `Desolation Without Lamentation`, `Sombrous Sepulcher`.
- [ ] `Stellaron Hunter: Sam` — `Secondary Combustion`, `Molten Core/Engine`, `Immolation`, блокировка SP-экономики, фазы.
- [ ] `Ten Stonehearts: Aventurine of Stratagems` — `Stratagems' Wagering` (кости/debt/coin-flip), `Eyes Once/Twice/Thrice`.
- [ ] `The Past, Present, and Eternal Show` — `Hearing, Together As One`, `Appeal/Decree`, `Enact, Heed Thy Command`, `Dance for Synchrony`, общая механика кукол.
- [ ] `Borisin Warhead: Hoolay` — `Warhead Moon Rage`, `Moonhowl Lupus`, `To My Howls the Pack Obeys`, `狼群召集`, полный `愤激` cycle.
- [ ] `Wonder Forest's Banacademic Office Staff` — `Pride of the Monkey Pack` shared HP, `Banacademic Curriculum`, экзамены.
- [ ] `Savage God, Mad King, Incarnation of Strife` — `Calamity Eternal`, `All Realms Leveled`, `Polis Protector`, `Valorous Death`.
- [ ] `The Giver, Master of Legions, Lance of Fury` — `Glory`, `The Fallen Feeds My Might`, `Polis Protector`, `Tyrant of the Vanquished`, revive/phase.
- [ ] `Flame Reaver of the Deepest Dark` / `Flame Reaver of Doomsday Led Astray` — `Pain of Parting`, `Lost Sacrifice`, `Resolute Farewell`, `Long-Shattered Vessel`, `Mutual Sacrifice`, `Calamity Power`, `Shackle Shatter`.
- [ ] `First Genius, Entelechy, Zandar` — `Evolution/Disputation` mode machine, `Mythos Axiom`, `Logos ALG`, `Titankin`/`Black Tide Creature` summons, `Stormride`, `Corporeal Formula`.
- [ ] `Ichor Memosprite: Judge of Oblivion` — `Pheasant` summons, `Corrosion/Renewal`, `Hemotort Corruption`, `Execution in Place`, penalty phase.
- [ ] `Harbinger of Death: Swarm Nightmare` — `Whirling Carapace`, `Symbiosis, Swarm, Gnaw`, `Universal Blight`, `Gene Duplication`/`Juvenile Sting` summons.
- [ ] `@SparxiConOfficial` — `Get On the Mic`/Live Showdown sub-field, `Commence Chat Bombing`, `Bullet Comments`, `Friendship Level`, `Fan Frenzy`, Aha/Elation sub-field.
- [ ] `Alloy Mechatron: King Pom-Pom` — `Scrubber's Mutiny`, `Venue Protocol Enforcer`, `Alloy Pommy` summon, `Lasting Antibac`, Punchline, порядок действий 2-й фазы.
- [ ] `Paramount Bliss Inverted: Illwish Archlotus` — `Happiness`/`Happiness Puppet`, `Illwish Lotus` summons, `Laughter's End`, `Wicked Grin` cap/economy, `All Wishes`.
- [ ] `Murata Graphia, Founding Artist` — `Phantasmal Fiend-Sketch` summon `God-Devourer Offspring`, `Beyond-Human Realm`, `Grudge Ablaze` Endure/Extinguish, `Grand Vista: Devourer`.
- [ ] `Blood of the Fallen God: Yabuli` — `Linked Cluster Stress Response`, `Myriad Aspects of the Beast Eye`, `Dream of Embryos`, `Blood-Brain Barrier`, `Homeostatic Imbalance`, corrosion/seed economy.

## 4. Отсутствующие/несопоставленные сущности и призывы

- [x] `Abyssal Beast Protomer` / `Depth Crawler Protoplasm` — raw добавлен в `hsr-data/enemies.json` (Fandom API: `Depth_Crawler_Protoplasm`, skills `Intercept Predatory Behavior`, `Breath of Hunger`, `Primordial Communion`, `Luminous Mimicry Lure`), профиль добавлен в `profiles.ts` (Primordial Communion как `cast:1`-телеграф; Beast Toxin → Paralysis). Остаётся: точная проверка `Beast Toxin` Ultimate-lock/Elation-dispel и `Paralysis` Energy−30/action-lock в общем engine-примитиве.
- [ ] `Automaton Juke` — в raw это `Automaton Beetle` (`1012030`, JP `自動機兵・ジューク`), не `Automaton Spider`; проверить и использовать `Automaton Beetle` в `Automaton Grizzly (Complete)` и его призывах (сейчас `profiles.ts` использует `Automaton Spider` для Detonation Order).
- [ ] `Titankin` — фракция; использовать `Furiae Warrior` в `Rise from the Grave`/`Synergy Duo: Ironclad White Guard`/`Greatsword Guardian`.
- [ ] `Black Tide Creature` — фракция; заменить generic-призывы на конкретных мобов (`Black Tide's Decrepit Bow`, `Black Tide's Axe`, и т.д.) там, где описание требует призыв.
- [ ] `永冬の幻影` — алиас `Everwinter Shadewalker`; при необходимости поддержать отображаемое имя/ивентовый alias без нового шаблона.
- [ ] `楽変天人・始` / `楽変天人・終` — динамические дочерние сущности `Joy Ascendant`; реализовать spawn с тем же базовым ID, сниженным HP/Toughness и соответствующей фазой.
- [ ] `Frenzied Beast's Seed Germ`, `Conquer or Be Conquered`, `Comediologist`, `Meteoric Eagle`, `Alloy Pommy`, `Gnaw Sting`, `Hallucinogenic Mermaid`, `Warm-Up Act` — проверить полноту их профилей и участия в призывах (часть уже добавлена в `profiles.ts`/`mob-profiles.ts`, часть связана с отсутствующими механиками выше).

## 5. Сквозные механики, которых не хватает нескольким врагам

- [ ] Полная экономика `Corrosion`/`侵蝕` (конвертация полученного урона, восстановление HP при атаке, обнуление/сброс, взаимодействие с `Shield`/`Heal`).
- [ ] Shared-HP / multi-body composites (`The Past, Present, and Eternal Show`, `Wonder Forest's Banacademic Office Staff`, `Ecliptic Inner Beast & Shadow of "Feixiao"`, `Sanerot Hearteater`, `Argenti` sculptures, `Anti-Creator`/`Mythos`/`Logos`).
- [ ] Action Order entities/countdown-ы: `Incubation`, `Venue Protocol Enforcer`, `Black Tide`, `Commandment`, `The Game Is On`, `狼群召集`, `Homeostatic Imbalance`, `Sombrous Sepulcher` и др.
- [ ] Стакаемые специальные статусы/метки: `Aquila's Mark`, `Oronyx's Mark`, `Prana-Siphon`, `Devour`, `Alien Dream`, `Happiness`, `KPI`, `Performance Points`, `All Wishes`, `Wicked Grin`, `War Armor/Polis Protector` (полный stack-loss/shatter), `Flame of Wrath`/Exo-Toughness.
- [ ] Enemy-side Punchline/Elation sub-systems и sub-field механики (`@SparxiConOfficial`, `Rocking Rebel`, `King Pom-Pom`, `Joy Ascendant`).
- [ ] Точные пороги/фазы, где сейчас стоят authored-значения: charge damage, summon count, HP cost %, stack caps, AV delay/advance, vulnerability/RES values.
- [ ] Charge-телеграфы и прерывание charge через Weakness Break/механику (где JP требует сброс в T1 / отмену действия).

## 6. Приоритет

1. Диспетчеризация вариантов `(Bug)/(Spec)/(Complete)/(Apocalyptic Shadow)` — закрывает сразу большую часть расхождений.
2. Отсутствующие summons/сущности и `Depth Crawler Protoplasm`.
3. Сквозные Corrosion/shared-HP/action-order механики.
4. Точечные authored-приближения по спискам выше с regression-тестами на каждый закрытый пункт.
