# TODO — FiniteHSR

Дата обновления: 2026-11-03

Легенда: `[ ]` — задача, `[~]` — частично, `[x]` — выполнено

## Этап 1: Исправление ID атак и контекстов действий [x]
- [x] Оптимизирован AGENTS.md (43751 → 27999 символов)
- [x] Исправлен beginAttack() — не перезаписывает attackId из actNo.atkNo
- [x] Исправлен nextActionIds() — не инкрементирует attackIdSeq при создании контекста
- [x] Исправлен grantExtraTurn() — try/finally, независимая генерация ID
- [x] Исправлен releaseAsExtraTurn() — try/finally, независимая генерация ID
- [x] Исправлен castUlt() — try/finally, независимая генерация ID
- [x] Подключено логирование FUA в DamagePipeline.ts (строка 236)
- [x] Согласована категория FUA с CombatActionView (bonusAttack)
- [x] Все проверки проходят: npm run check ✅, npm test (3067 тестов, 3 пропущены)

## Этап 2: Оптимизация больших файлов [~]
- [~] battlelog.ts (48553 символов > 30904)
- [~] simulator.ts (47139 символов > 30904)
- [~] TurnManager.ts (37193 символов > 30904)
  - Вариант А: разбить на модули
  - Вариант Б: увеличить context_file_max_chars

## Этап 3: Верификация FUA [~]
- [~] Провести тесты для Acheron SD
- [~] Провести тесты для Castorice
- [~] Провести тесты для Cyrene
- [~] Провести тесты для Feixiao
- [~] Провести тесты для Phainon
- [~] Провести тесты для Silver Wolf LV.999
- [~] Провести тесты для Topaz (Numby FUA)
- [~] Провести тесты для Yanqing (Soulsteel Sync FUA)

## Этап 4: UI/Party Setup [ ]
- [ ] UI: 1 слот → 4pc (2pc + 2pc), 2 слота → 2+2 (LightCone1: "2+2" + Relic1, LightCone2: Relic2)
- [ ] UI: Drag'n'Drop для всех 4 слотов отряда
- [ ] UI: Редактирование: персонаж, конус, SI, уровень конуса, эйдолоны, уровни навыков, реликвии/плоские/сетовые, следы, стартовая энергия, претехника
- [ ] UI: Выбор (пикер): выбор из всех персонажей, выбор из всех конусов, выбор из всех реликвий/плоских/сетовых
- [ ] UI: Отображение (view): уровни, следы, уровни навыков, реликвии/плоские/сетовые
- [ ] UI: Конфигурация (config): перемещение, удаление, копирование, сохранение, сброс
- [ ] UI: Валидация: предупреждения об ошибках, валидация данных, валидация сетов
- [ ] UI: Кнопки: сохранить, сбросить, экспортировать, импортировать
- [ ] UI: Иконки: иконки всех персонажей в public/icons/abilities
- [ ] UI: E6/Эйдолоны: отображение, редактирование, выбор
- [ ] UI: Реликвии: 4, с "+ 4pc"

## Этап 5: Тесты [ ]
- [ ] Регрессионные тесты для FUA
- [ ] Тесты для всех персонажей с FUA
- [ ] Тесты для grantExtraTurn
- [ ] Тесты для castUlt

## Этап 6: Враги — проверка боссов и элит [~]
- [~] Статический аудит достижимости способностей: `tests/golden/enemies/behavior-reachability.ts`
- [~] Отчёт raw vs modeled: `npx tsx src/core/enemy/mechanics-audit-report.ts` → `docs/enemies/mechanics-audit.md`
- [x] Batch 1: 5 недостижимых способностей добавлены в AI-ротацию
- [ ] Phase-body боссы: второй ability set, HP-триггер, сохранение состояния
- [ ] Summon-боссы: owner/timeline/stat attribution для призывов
- [ ] Channel/minigame боссы: state machine и AI-gating
- [ ] Passive/talent-only боссы: raw semantics → reusable primitive
- План: `.opencode/plans/enemy-mechanics-reaudit.md`

## Команды для проверки
```bash
npx tsc --noEmit
npm test
npm run check
npm run build
```
