# Enemy Mechanics Re-audit — Bosses & Elites

Начат 2026-12-09. Источники истины: `hsr-data/enemies.json` (skills / gameplayNotes /
toughness / resist), `docs/combat_mechanics/*.md`, authored behavior в
`src/core/enemy/profiles.ts` и `mob-profiles.ts`.

## Зачем

`docs/enemies/implementation-matrix.md` показывает только «профиль зарегистрирован».
После того как все 250 базовых имён получили authored behavior, матрица перестала
показывать реальные пробелы. Нужен слой проверки, который отвечает:

1. все ли объявленные способности достижимы из AI;
2. какие raw-способности (атаки / таланты / пассивы / призывы) не смоделированы;
3. действительно ли босс/элита использует свою особую механику в бою.

## Инструменты

- `npx tsx src/core/enemy/mechanics-audit-report.ts` →
  `docs/enemies/mechanics-audit.md` — raw skills без modeled ability + dead abilities.
- `tests/golden/enemies/behavior-reachability.ts` — gate: каждая объявленная
  способность обязана быть в `PatternAI`, каждый id паттерна обязан существовать.
  Ловит «authored on paper, dead at runtime».
- `npx tsx src/core/enemy/inventory-report.ts` — прежняя привязка ability → тест.

## Batch 1 — 2026-12-09

Статический аудит нашёл 5 профилей с объявленными, но недостижимыми способностями.
Все добавлены в ротацию:

| Враг | Способность |
|---|---|
| Abundant Ebon Deer | Last Spring (heal allies 25%) |
| Annihilator of Desolation Mistral | Tit for Tat (counter stance) |
| Anti-Creator, Hatred Inundate | Resist and Destroy (charge AoE) |
| Opportunistic Provocateur | Non-Living (energy drain) |
| Phantylia the Undying | Kalpa Descend, Black Prana's Snare |

Регрессия: `behavior-reachability` (6 cases) падает на старом коде (5 dead abilities),
проходит после. Полный прогон: **4225 cases, 0 unexpected, 123 known**.

Проверен phase-body Savage God, Mad King, Incarnation of Strife:
бой 8 циклов, boss HP 3M, seed 7. События `PHASE_START` = `savage_p1 → savage_p2`;
использованы все 8 способностей, включая phase-2 набор
(`savage_worldsplitting_spine`, `savage_survivors`, `savage_pyre`, `savage_ruination`).
Вердикт: §56 whitelist и HP-триггер работают.

## Batch 2 — 2026-12-14 (Tutorial-driven action logic)

Источник: `verification/raw-audit/tutorials-vs-engine.md`, `docs/tutorials/` (66 туториалов).

| Механика | Что сделано | Регрессия |
|---|---|---|
| Moon Rage | Countdown entity с raw fixed SPD 105 (60 при Howling Casket); joining units copy pack Bloodlust; Howling Casket "Moon Rage Mimicry" входит в состояние через общий `enterMoonRage` | `enemy-moon-rage` |
| Terror Grip | Delayed control: первый ход обычный, второй съедает `Terrified` (action lock); атака кастера один раз снимает; `TERROR_GRIP`/`DISPEL` события | `enemy-terror-grip` |
| Hoolay (Complete) | Отдельный variant profile: Decimation применяет Terror Grip всей команде; Crimson Moon's Might +5% DMG за каст | `enemy-terror-grip` |

Попутно: `endgame.ts` строит level curves лениво. Раньше `coverage-report` падал
с `Cannot access 'byTitle' before initialization` из-за цикла import (profiles → passive →
endgame → enemy index). Матрица снова генерируется.

Открытые пункты из туториалов: HP Count / HP Overload / Shared HP, enemy Exo-Toughness,
Black Tide Fever composite DoT, Antinomy HP cost, Glory/Titanic Corpus, Hoolay Summon the Pack
и Moonhowl Lupus.

## Batch 3 — 2026-12-14 (остальные туториальные механики врагов)

| Механика | Что сделано | Регрессия |
|---|---|---|
| HP Count | `hpCount` на Unit: атака снимает 1 счётчик, HP не меняется, 0 = knockdown; Military Might Unstoppable (15, authored) | `enemy-hp-pools` |
| HP Overload | `overload`-пул: HP не ниже 1, избыток в пул, лечение сначала закрывает пул; Dying Struggle на всех | `enemy-hp-pools` |
| Shared HP | `sharedHp` группа: урон зеркалится, смерть группы | `enemy-shared-hp` |
| Exo-Toughness | `enemyExoToughnessPct`: временная полоска после первого break, второй break, затем снятие | `enemy-exo-toughness` |
| Black Tide Fever | Revel in Destruction (countdown 80 SPD), 4 DoT-тика в начале хода, refresh при стаках, full HP / конец Revel снимают | `enemy-black-tide` |
| Antinomy | Ульта доступна без энергии, стоит 50% Max HP (щит первым, non-fatal), эффект расходуется | `enemy-antinomy` |
| Glory / Titanic Corpus | Стаки Glory от Skill/Ult (Ravaged — за SP), атака снимает Corpus на число Glory, 0 = shatter; Corpus заменяет War Armor | `enemy-glory` |
| Dual Battlefield | `battlefieldSplit`: две арены, таргетинг и AoE не пересекают границу | `enemy-dual-battlefield` |
| Hoolay pack | Summon the Pack (105 SPD, summons + re-arm), Irate от атак в Moon Rage, порог = реальный Extra Action | `enemy-hoolay-pack` |

Осталось: Death Rattle fatal timer (нет raw значений), Respite By The Waters attack-count advance,
Revel/Black Tide hit-count economy, Hoolay phases (1/2/4 summon counts, Muster), полный Back Row,
и encounter-состояния Weather / Live Showdown / Alloy Mechatron / Leviathan's Might.

## Подтверждённые пробелы (не исправлено)

- **Banacademic Office (Charmony / Assistanana / Dreamweaver / Fortune).** Канон
  (`gameplayNotes`): в Off-Class канале юнит использует свою Off-Class способность и
  получает **Extra Action**, чтобы вернуть Classroom через "Change Banasyllabus".
  В engine враг делает это отдельным обычным ходом. Нужен enemy extra-action primitive
  (не `advance 100%`: это другой механизм по §11). Пока записано как deviation.
- **Phase-body боссы кроме Savage God.** `phases` authored только у одного профиля;
  у остальных второй набор способностей лежит в общей ротации либо отсутствует.
- **Summon-боссы.** Pedicel / фрукты / рыцари / Ichor Memosprite / Cirrus — призывы
  в основном не смоделированы; нужен owner/stat/timeline.

## Текущая картина (mechanics-audit.md)

- Boss/elite базовых имён: **117**
- Полностью покрыт raw-список: **23 / 117**
- Raw skills без modeled ability: **326**
- Недостижимых объявленных способностей: **0**

326 — это не 326 багов: сюда входят таланты, пассивы, призывы и phase-body,
для которых может не хватать примитивов. Приоритет — сверху вниз, но с проверкой
типа механики.

## Следующие батчи (черновик)

1. **Phase-body боссы.** Сейчас `phases` authored только у Savage God. Проверить
   второй набор способностей, HP-триггер, смену ability set, сохранение дебаффов.
2. **Summon-боссы.** Abundant Ebon Deer (Pedicels / fruits), Unwaning Ageless Immortal,
   Silver Knight, Arbiter of the Lost Abyss, Cirrus. Нужен owner/stat/timeline для
   каждого призыва, а не «одна атака за босса».
3. **Channel/minigame боссы.** Banacademic family, Super Idol, Daring Diceroller,
   Lord of Saṃvartasthāyi. Проверить state machine и AI-gating.
4. **Passive/talent-only боссы.** Starbane Doombringer, Doomsday Beast, First Genius,
   Zandar, Guide of Withering and Decay. Сначала raw semantics, потом primitive.
5. **Coefficient audit.** Для уже смоделированных прямых атак сверить `mult` с
   raw-описанием; расхождения фиксировать отдельно.

## Правила проверки

- Сначала raw `enemies.json` + mechanics doc, потом код.
- Свой лог: `runBattle` с фиксированным seed, имя врага = baseName.
- Матрица: 1 / 3 / 5 целей, 1 / несколько волн, E0/E2/E6 у союзников, break/no-break,
  control/dispel, death/revive, phase transition.
- Проверять event semantics (source/target/owner/payload), а не только урон.
- Regression обязан падать на старом коде.
- Не выдавать «implemented» за «verified».
