# FiniteHSR

Детерминированный симулятор боя Honkai: Star Rail с проверяемыми расчётами.
Каждый шаг — таймлайн, действия, события, триггеры, эффекты и урон — можно
воспроизвести и сверить с сырыми данными игры.

> [!IMPORTANT]
> **Включите аппаратное ускорение в браузере.** Размытие фона за модальными окнами
> (`backdrop-filter`) работает через GPU. Без аппаратного ускорения интерфейс и
> открытие модалок заметно тормозят. В Chrome/Edge откройте
> `chrome://settings/system` (или `edge://settings/system`), включите
> «Использовать аппаратное ускорение», затем перезапустите браузер.

## Быстрый старт

Нужны **Node.js 20+** (рекомендуется LTS 22 или новее), **npm** и **Git**.

```bash
git clone https://github.com/bombit1op-jpg/FiniteHSR.git
cd FiniteHSR
npm install
npm run dev
```

Откройте `http://127.0.0.1:5173`.

Сборка для статического хостинга:

```bash
npm run build     # результат в dist/
npm run preview   # локальный просмотр сборки
```

## Интерфейс

В приложении четыре раздела в левой навигации:

- **Отряд** — сборка команды: персонажи, световые конусы, уровни, эйдолоны,
  реликвии, следы, техники и стартовая энергия.
- **Реликвии** — импорт, генератор и инвентарь реликвий.
- **Энкаунтер** — настройка своих волн врагов или выбор эндгейм-этапа.
- **Симуляция** — запуск боя, сводка результата и боевой журнал.

Скриншоты ниже сделаны на демо-собранном отряде; данные примера не входят в
репозиторий и создаются в `localStorage` при работе в браузере.

### Отряд

![Вкладка «Отряд»](docs/screenshots/team.png)

1. **Левая навигация** — переключение разделов и групп `Отряд` / `Бой`.
2. **Управление отрядами** — имя отряда открывает список сохранённых отрядов;
   рядом кнопки переименования, создания нового отряда и удаления. Карточки
   персонажей можно перетаскивать между слотами.
3. **Карточка персонажа** — портрет (клик открывает выбор персонажа, крестик
   убирает из слота), уровень, имя, стихия, путь и текущий эйдолон.
4. **Эйдолоны** — переключатели E1–E6 (для отдельных персонажей доступен
   дополнительный слот).
5. **Световой конус** — выбор конуса, его уровень и наложение S1–S5; подсказки
   показывают описание способности конуса.
6. **Характеристики** — итоговые статы из движка с учётом уровня, конуса,
   следов и реликвий: HP, ATK, DEF, SPD, CRIT Rate/DMG, Effect Hit Rate,
   Effect RES, Break Effect, Energy Regen, Max Energy, Outgoing Healing,
   Elation DMG Boost и бонусы стихий.
7. **Трейсы и ресурсы** — отметки больших следов, техники и стартовой энергии.
8. **Уровни навыков** — Basic ATK, Skill, Ultimate и Talent с кнопками `-`/`+`.
   Подсказки показывают все версии навыка по уровням, длинное описание можно
   раскрыть кликом по иконке.
9. **Реликвии** — шесть слотов: голова, руки, тело, ноги, планарная сфера,
   верёвка. В слоте видны основная характеристика, сабстаты, оценка под
   персонажа и владелец; клик по слоту открывает выбор реликвии.

### Реликвии

![Вкладка «Реликвии»](docs/screenshots/relics.png)

1. **Левая навигация**.
2. **Импорт из Enka по UID** — загрузка реликвий персонажа по UID; импортированные
   части попадают в инвентарь и могут автоматически экипироваться выбранному
   персонажу.
3. **Генератор реликвий** — выбор персонажа, сета реликвий и планарного сета,
   основных характеристик по слотам, полезных сабстатов, числа полезных роллов
   и целевой скорости (если выбран SPD). Можно сгенерировать как весь сет, так и
   отдельную часть; конфигурация запоминается для каждого персонажа.
4. **Панель персонажей** — фильтр по стихиям и путям и кнопки персонажей,
   у которых есть реликвии в инвентаре. Клик по персонажу фильтрует список.
5. **Инвентарь и экипированные реликвии** — заголовок списка и переключатели
   фильтров.
6. **Фильтры инвентаря** — по сетам, основным характеристикам и сабстатам.
7. **Карточка реликвии** — слот, уровень, оценка, сет, основная характеристика,
   сабстаты с кубиками роллов, иконка владельца, редактируемые поля и удаление.
   Карточки строятся лениво и переиспользуются при фильтрации.

### Энкаунтер

![Вкладка «Энкаунтер»](docs/screenshots/encounter.png)

1. **Левая навигация**.
2. **Выбор энкаунтера** — переключатель между своим энкаунтером и эндгеймом.
3. **Режим** — «Свой энкаунтер» (ручной конструктор) или «Эндгейм» с выбором
   доступных режимов, версий, этапов и комнат.
4. **Конструктор энкаунтера** — волны и группы врагов: можно добавлять волны и
   группы, выбирать врага и задавать HP, уровень, прочность, число фаз, DEF,
   SPD, ATK и Effect RES.
5. **Слабости врага** — переключатели стихий для каждой строки.
6. **Предпросмотр** — иконки врагов, слабости, HP, DEF, SPD и прочность по
   волнам. Эти настройки затем используются при запуске боя во вкладке
   «Симуляция».

### Симуляция

![Вкладка «Симуляция»](docs/screenshots/simulation.png)

1. **Левая навигация**.
2. **Активный отряд** — слоты команды, экипировка и эйдолоны; пустые слоты
   можно заполнить прямо отсюда.
3. **Параметры боя** — выбранный энкаунтер, число циклов, seed и детализация
   лога от `0` (только итог) до `7` (RNG и полное состояние). Один и тот же
   seed и отряд дают воспроизводимый результат.
4. **Запустить симуляцию** — запуск детерминированного расчёта.
5. **Итог боя** — победа/поражение/таймаут, общий урон, DMG/AV, длительность
   в AV и число циклов.
6. **Урон союзных персонажей** — вклад каждого персонажа: урон, доля и число
   действий.
7. **Боевой журнал** — карточки действий по волнам и циклам: теги типа
   (эффект, техника, атака, бонус-атака и т.д.), источник, цель, способность,
   HP/EN/SP и статусы, урон, криты, число попаданий, раскрываемые эффекты и
   события; доступны копирование/просмотр trace и сохранённый последний лог.

### Выбор реликвии

![Модальное окно выбора реликвии](docs/screenshots/relic-picker.png)

Открывается кликом по слоту реликвии в карточке персонажа.

1. **Встроенный фильтр по персонажам** — иконки стихий и путей и круглая
   панель персонажей слева, как на вкладке «Реликвии».
2. **Фильтры списка** — сеты, основные статы и сабстаты.
3. **Карточки реликвий** — компактная сетка: уровень, оценка, сет, основная
   характеристика, сабстаты и иконка владельца. Неэкипированные реликвии идут
   первыми, затем лучшие по оценке. Клик экипирует реликвию, а при конфликте
   переносит её с другого персонажа.
4. **Снять реликвию** — очищает слот.

## Функционал

- **Сборка отряда**: несколько сохранённых отрядов, 4 слота, переименование,
  выбор персонажа, уровня, эйдолонов, светового конуса и наложения, следов,
  техники, стартовой энергии и уровней навыков.
- **Реликвии**: импорт из Enka по UID, генератор сетов и отдельных частей с
  целевой скоростью, инвентарь с фильтрами и редактированием, оценки реликвий
  под персонажа, автоматическая экипировка и учёт уникальности.
- **Энкаунтеры**: конструктор волн/групп врагов с параметрами и слабостями,
  выбор эндгейм-этапов, предпросмотр состава.
- **Бой**: детерминированный запуск по seed, несколько циклов, выбор
  детализации лога, сводка урона, боевой журнал и trace.
- **CLI и анализ**: запуск боёв из терминала, аудит отряда, анализ урона,
  атрибуция, профилирование, валидация конфигов и доступ к API движка.
- **Проверка**: юнит-, сценарные, регрессионные, golden- и UI-тесты,
  верификация спеков и покрытия, отдельные debug/lab-прогоны.

## Архитектура

Проект разделён на UI по методологии Feature-Sliced Design и доменное ядро
движка. UI не пересчитывает статы и урон: он читает результаты резолверов и
пишет действия пользователя в сторы.

### Поток данных

```text
hsr-data/*.json + docs/combat_mechanics/*.md
        ↓
разбор правил и конфигурация сборки / отряда / энкаунтера
        ↓
Rules Snapshot → BattleState → Timeline → Action
        ↓
AttackContext → Event Bus → Trigger Queue
        ↓
Effects / Damage / Resources / HP / Break / Timeline transitions
        ↓
Event Stream → combat log / trace / state diff / damage trace
        ↓
UI (vanilla TypeScript DOM-виджеты) + verification / sweep / CLI
```

Ключевые инварианты движка:

- **Детерминизм**: фиксированный seed и одинаковые входы дают одинаковый поток
  событий; случайные решения фиксируются событиями `RNG_ROLL`.
- **Разделение сущностей**: `Action`, `Activation`, `Attack`, `Hit` и
  `Damage Event` различаются; у атаки есть identity для multi-hit, FUA,
  дополнительного урона и counter-механик.
- **Таймлайн**: только `Timeline`/`ActionQueue` планируют порядок; action
  advance, delay, extra turn и immediate action — разные операции.
- **Ресурсы**: Energy, Skill Points, стаки, заряды, счётчики, шкалы и особые
  ресурсы меняются через API и наблюдаемые события, а не прямой мутацией полей.
- **HP и урон**: входящий урон, потеря HP, расход HP, перенаправление, щиты,
  лечение и воскрешение проходят разные слои; расчёт урона отделён от
  изменения HP.
- **Состояния и эффекты**: у баффов/дебаффов общий жизненный цикл
  (apply/stack/refresh/replace/expire), у состояний и трансформаций — явные
  состояния и lifetime.
- **Призывы и мемоспрайты**: имеют владельца, источник статов/крита, поведение
  на таймлайне и жизненный цикл.
- **Сырые данные — источник истины**: при расхождении с фикстурой правится код
  под `hsr-data/`, а осознанные расхождения фиксируются в
  `verification/raw-audit/findings.md` или `TECH_DEBT.md`.

### Структура репозитория

```text
FiniteHSR/
├── src/
│   ├── app/             оболочка, hash-роутер, ленивые страницы, глобальные стили
│   ├── pages/           страницы-маршруты: team, relics, simulation, encounter
│   ├── widgets/         крупные UI-блоки: partyPanel, relicPanel, simulationPanel, пикеры
│   ├── features/        сценарии UI: party-editor, выборы и модалки
│   ├── entities/        UI-сущности и сторы: party, relic, combat-log, icon, simulation
│   ├── shared/          общие UI-утилиты, тултипы, конфиг и capability-флаги
│   ├── core/            движок и правила
│   │   ├── battle/      BattleEngine, BattleState, EventBus, TriggerQueue, TurnManager
│   │   ├── combat/      DamageCalculator/Pipeline, BreakResolver, StatResolver, ресурсы, щиты
│   │   ├── effects/     BuffSystem, DotSystem, Corrosion, AlienDream
│   │   ├── timeline/    ActionQueue, Timeline
│   │   ├── kits/        механики персонажей и путей
│   │   ├── enemy/       парсинг врагов, механики, фазы, AI, профили
│   │   ├── entities/    Unit и базовые типы боя
│   │   └── *.ts         battle, simulator, kit, gear, relics, build, encounter, endgame, presets…
│   ├── analysis/        audit, analyzeRun, attribution, compare, profile, probe
│   ├── optimizer/       поиск/оценка сборок: beam, exact, MC, ablation, calibration
│   └── verification/    спеки, golden runner, coverage, matchers событий/состояний/трасс
├── tests/               юнит-, сценарные, golden-, property-, regression- и UI-тесты
├── verification/        эталонные трассы, спеки и артефакты raw-аудита
├── hsr-data/            сырые данные игры и скрипты обновления
├── docs/                механики, враги, отчёты и скриншоты README
├── public/              иконки, портреты, арты
├── debug/lab/           отладочные прогоны по механикам
├── scripts/             проверки циклов импортов, архитектуры и служебные скрипты
├── index.html
├── package.json
└── tsconfig.json
```

### UI-слой

- `src/app` монтирует оболочку и ленивые чанки страниц; все страницы используют
  общий экземпляр `PartyStore`.
- `widgets/party` отвечает за карточки персонажей, инлайн-переименование,
  тултипы навыков/эйдолонов/конусов и модалку выбора реликвии.
- `widgets/relics` — импорт, генератор, левая панель персонажей, фильтры и
  инвентарь с редактором реликвий.
- `widgets/simulation` — конструктор энкаунтеров, параметры боя, запуск,
  сводка урона и боевой журнал.
- `features/party-editor` — общие пикеры, модальные окна и стек overlay с
  обработкой `Esc`.
- `shared/ui/tooltip` — общий менеджер hover/focus-подсказок с асинхронной
  загрузкой описаний и раскрытием длинных текстов.

## Проверки и разработка

```bash
npm test                    # все тесты (параллельно через tests/worker.mjs)
npm test -- relics          # тесты по подстроке имени
TEST_WORKERS=4 npm test     # ограничить число воркеров
npm run verify              # спеки + golden traces + coverage
npm run verify -- cyrene    # проверка по одному киту
npm run check               # само-проверки движка
npm run lint                # FSD-границы, циклы импортов, архитектурные проверки
npm run ci                  # типы + lint + тесты + lab
npx tsc --noEmit            # только типы
npm run lab                 # все debug/lab-прогоны
```

Некоторые регрессии читают внешний `reference/`, которого нет в репозитории;
без него соответствующие тесты отмечаются как известные baseline-падения.

## CLI

Единая точка входа: `npm run cli -- <command>` (или `npm run trace -- ...` для
запуска боя).

```bash
npm run cli -- --help
npm run cli -- list kits
npm run cli -- list enemies "Dark Sun Gryphon"
npm run cli -- list presets castorice
npm run cli -- list endgame MoC 4.8

# Бой с выводом trace
npm run trace -- --team castorice@2,evernight@2,robin_summeretto@1,hyacine@1 \
  --enemy "Dark Sun Gryphon" --seed 7 --cycles 4 --show trace
npm run trace -- --preset castorice --enemy boss --seed 7 --show summary,trace,damage
npm run trace -- --team-json team.json --enemy-json enemy.json --seed 7 --show json --out result.json
npm run trace -- --preset castorice --encounter mob --show summary-json
npm run trace -- --preset castorice --endgame MoC:4.8:Stage_12 --seed 7 --show trace

# Сохранённые отряды из localStorage['FiniteHSR.parties']
npm run cli -- parties list --file parties.json
npm run trace -- --party-file parties.json --party "Мой отряд" --enemy boss --show trace

# Настройки браузера: settings + simulation prefs + active party
# В DevTools Console:
#   copy(JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))))
# Сохраните результат как finitehsr-storage.json в корне проекта (CLI подхватит его сам),
# либо передайте путь/FINITEHSR_STORAGE/--browser-storage:
npm run cli -- storage show --browser-storage finitehsr-storage.json
npm run trace -- --browser-storage finitehsr-storage.json --show trace
npm run trace -- --browser-storage finitehsr-storage.json --enemy "Dark Sun Gryphon" --show summary
npm run trace -- --browser-storage - --show summary < storage.json

# Аудит и анализ одного боя
npm run cli -- audit --team castorice --enemy boss --seed 7
npm run cli -- analyze --team castorice --enemy boss --seed 7 --json
npm run cli -- attribution --team castorice --enemy boss --json
npm run cli -- profile --team castorice --enemy boss

# Валидация конфигов и каталог возможностей
npm run cli -- validate encounter --file encounter.json
npm run cli -- build resolve --file build.json
npm run cli -- capabilities

# Любая экспортируемая функция проекта
npm run cli -- api src/analysis/audit.ts --list
npm run cli -- api src/core/combat/LevelMultiplier.ts levelMultiplier 80
npm run cli -- api src/analysis/run.ts analyzeRun --args-file input.json

# Проброс существующих entrypoint'ов
npm run cli -- verify cyrene
npm run cli -- test cli.ts
npm run cli -- check
npm run cli -- lab damage
npm run cli -- sweep
npm run cli -- debug-kits
npm run cli -- data moc
```

Полезные параметры `trace`:

- `--show summary|trace|trace-full|combat|damage|events-jsonl|states-jsonl|damage-jsonl|summary-json|replay|context|json|all`
- `--out result.txt` или `--out-dir result-dir/` (context, summary, combat.log, trace, events/damage)
- `--techniques kit1,kit2`, `--manual-mod stat:side:value`, `--exo-toughness 0.4`, `--aha`, `--battlefield-split`
- `--enemy-count/level/hp/spd/toughness/atk/effect-res`, `--weakness Fire,Quantum`, `--enemy-hp-mult 50`
- `--browser-storage <file|json|->` / `FINITEHSR_STORAGE` / `finitehsr-storage.json` — подхват сохранённых настроек браузера; явные флаги CLI всегда перекрывают сохранённые значения, `--no-browser-storage` отключает авто-подхват.

## Данные и примечания

- Сырые значения (`hsr-data/characters.json`, `hsr-data/enemies.json`,
  `hsr-data/data/*.json`) — источник истины. Правила механик описаны в
  `docs/combat_mechanics/`.
- UI использует те же резолверы движка, что и CLI: изменения в движке сразу
  отражаются в карточках персонажей и симуляции.
- Тесты и CLI запускаются через `tsx`, отдельная компиляция не нужна.
- Скриншоты интерфейса лежат в `docs/screenshots/` и сделаны на тестовых
  данных, созданных в браузере.
- `dist/`, `node_modules/`, сырые справочники и локальные служебные папки в
  репозиторий не попадают.
