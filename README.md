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

## Что нужно установить

- **Node.js 20+** (рекомендуется LTS 22 или новее) и **npm** — идут вместе.
- **Git** — чтобы клонировать репозиторий.
- Браузер (Chrome / Edge / Firefox).

Проверка версий:

```bash
node --version
npm --version
git --version
```

## Запуск сайта

```bash
git clone https://github.com/bombit1op-jpg/FiniteHSR.git
cd FiniteHSR
npm install
npm run dev
```

Откройте `http://127.0.0.1:5173`.

В интерфейсе две вкладки:

- **Отряд** — сборка команды: персонажи, световые конусы, уровни, эйдолоны,
  реликвии, следы, стартовая энергия и техники.
- **Симуляция** — запуск боя, эндгейм-сценарии и журнал.


Готовые файлы появятся в `dist/` — их можно раздавать любым статическим сервером.

## Проверки

```bash
npm test              # все тесты
npm run verify        # спеки + golden traces + coverage
npm run verify -- cyrene  # спеки/трассы по одному киту
npm run check         # само-проверки движка
npm run lint          # FSD + проверка циклов импортов
npm run ci            # типы + lint + тесты + lab
npx tsc --noEmit      # только типы
```

## CLI

Единая точка входа для всех возможностей проекта: `npm run cli -- <command>` (или `npm run trace -- ...` для боя).

```bash
npm run cli -- --help
npm run cli -- list kits
npm run cli -- list enemies "Dark Sun Gryphon"
npm run cli -- list presets castorice
npm run cli -- list endgame MoC 4.8

# Тот же бой у разных врагов; Trace — по умолчанию
npm run trace -- --team castorice@2,evernight@2,robin_summeretto@1,hyacine@1 \
  --enemy "Dark Sun Gryphon" --seed 7 --cycles 4 --show trace
npm run trace -- --preset castorice --enemy boss --seed 7 --show summary,trace,damage
npm run trace -- --team-json team.json --enemy-json enemy.json --seed 7 --show json --out result.json
npm run trace -- --preset castorice --encounter mob --show summary-json
npm run trace -- --preset castorice --endgame MoC:4.8:Stage_12 --seed 7 --show trace

# Сохранённые отряды: экспортируйте значение localStorage['FiniteHSR.parties'] в файл
npm run cli -- parties list --file parties.json
npm run cli -- trace --party-file parties.json --party "Мой отряд" --enemy boss --show trace

# Настройки браузера (settings + simulation prefs + active party)
# В DevTools Console:
#   copy(JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))))
# Сохраните результат как finitehsr-storage.json в корне проекта (CLI подхватит его сам),
# либо передайте путь/FINITEHSR_STORAGE/--browser-storage:
npm run cli -- storage show --browser-storage finitehsr-storage.json
npm run trace -- --browser-storage finitehsr-storage.json --show trace
npm run trace -- --browser-storage finitehsr-storage.json --enemy "Dark Sun Gryphon" --show summary
npm run trace -- --browser-storage - --show summary < storage.json

# Аудит/анализ одного боя
npm run cli -- audit --team castorice --enemy boss --seed 7
npm run cli -- analyze --team castorice --enemy boss --seed 7 --json
npm run cli -- attribution --team castorice --enemy boss --json
npm run cli -- profile --team castorice --enemy boss

# Валидация конфигов / каталог возможностей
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
- `--enemy-count/level/hp/spd/toughness/atk/effect-res`, `--weakness Fire,Quantum`, `--enemy-hp-mult 50` (HP и HP-фазы ×50)
- `--browser-storage <file|json|->` / `FINITEHSR_STORAGE` / `finitehsr-storage.json` — применяет:
  - `FiniteHSR.settings`: `defaultSeed`, `debugLevel` как дефолты;
  - `FiniteHSR.simulation.prefs`: последний `mode` (`custom` encounter или `endgame` выбор), `cycles`, `seed`, `debug`;
  - `FiniteHSR.parties`: активный сохранённый отряд + его техники (или `--party <name|id|index>`).
  Явные флаги CLI (`--seed`, `--debug`, `--cycles`, `--team`, `--enemy`, `--endgame`, ...) всегда перекрывают сохранённые значения. `--no-browser-storage` отключает авто-подхват файла.

## Структура проекта

```text
FiniteHSR/
├── src/
│   ├── app/         точка входа UI, маршруты, стор
│   ├── pages/       страницы/вкладки интерфейса
│   ├── widgets/     крупные UI-блоки (панель симуляции, журнал боя)
│   ├── features/    прикладные сценарии UI
│   ├── entities/    представления доменных сущностей (в т.ч. combat-log)
│   ├── shared/      общие UI-утилиты
│   ├── core/        движок: бой, таймлайн, урон, break/DoT, ресурсы,
│   │                эффекты, персонажи, враги, снаряжение
│   ├── analysis/    сравнение прогонов и разбор урона
│   ├── optimizer/   поиск сборок
│   └── verification/ спеки/coverage, запускаемые через npm run verify
├── tests/           юнит-, сценарные, регрессионные, golden и UI-тесты
├── verification/    эталонные трассы и артефакты raw-аудита
├── hsr-data/        сырые данные игры и скрипты обновления
├── docs/            механики, враги, отчёты
├── public/          иконки и портреты
├── debug/lab/       отладочные прогоны
├── scripts/         служебные проверки (циклы импортов и т.п.)
├── index.html       точка входа Vite
├── package.json
└── tsconfig.json
```

## Данные

Сырые значения (`hsr-data/characters.json`, `hsr-data/enemies.json`,
`hsr-data/data/*.json`) — источник истины. Правила механик описаны в
`docs/combat_mechanics/`. Если фикстура расходится с сырыми данными, правится
код и фикстура, а не подгоняются числа.

## Примечания

- Тесты и CLI запускаются через `tsx`, отдельная компиляция не нужна.
- Некоторые регрессии читают внешний `reference/`, которого нет в репозитории;
  без него соответствующие тесты отмечаются как baseline-падения.
- `dist/`, `node_modules/`, сырые справочники и локальные служебные папки в
  репозиторий не попадают.
