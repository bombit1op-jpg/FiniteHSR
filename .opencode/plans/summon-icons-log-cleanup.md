# Summon icons + combat log cleanup

completion_promise: ICONS_AND_LOG_CLEANUP_DONE

## Overview

Две задачи после запушенного `b7d231a`:

1. Стянуть локальные иконки для summon/memosprite entities и подключить их к UI вместо generic `Summon`/`Memosprite`.
2. Убрать мусорные group-строки `Эффект / Техника / Система` и `Система`-actions из combat log, оставив category badges на action cards.

Источники: Fandom MediaWiki API по образцу `src/core/fetch-fandom-icons.ts` и `src/core/fetch-ability-icons.ts`; манифест `public/icons/_manifest.json`; генератор `src/core/gen-icon-manifest.ts`.

Ограничения:
- Не коммитить без явной просьбы.
- Не трогать unrelated dirty `src/core/fetch-all-eidolon-icons-nanoka.ts` и `src/core/fetch-all-eidolon-icons.ts`.
- Не добавлять комментарии/debug.
- Не чинить baseline `tsc` ошибки и baseline `npm run verify` failures, если они не вызваны этими правками.
- Не выдумывать Fandom file names: только проверенный API-результат или явный fallback.

## Tasks

- [x] **Зафиксировать список entities и source matrix**
  - Target names из `src/core/kits/*` и `hsr-data/characters.json`: `Demiurge`, `Evey`, `Fuyuan`, `Garmentmaker`, `Lightning-Lord`, `Little Ica`, `Mem`, `Netherwing: Pollux`, `Numby`, `Souldragon`, `Summer Songbirds`.
  - Разделить на `summons` и `memosprites`; зафиксировать mapping engine name → Fandom file title → local filename.
  - Проверенные кандидаты: `NPC Lightning Lord Icon.png`, `NPC Garmentmaker Icon.png`, `NPC Pollux.png`/`NPC Netherwing.png`, `NPC Little Ica.png`, `NPC Evey.png`, `NPC Mem.png`, `NPC Summer Songbirds.png`, `Character Topaz & Numby Icon.png`.
  - Для `Fuyuan`, `Souldragon`, `Demiurge`, `Numby` сначала сделать API search; если прямого файла нет — явно указать alias на owner/character icon или generic fallback, без silent guessing.
  - Verify: table из 11 names с resolved source/fallback причиной.

- [x] **Добавить fetch script по образцу существующих**
  - Создать `src/core/fetch-summon-icons.ts` или минимально расширить существующий script, если это чище.
  - Использовать Fandom API `action=query&titles=File:...&prop=imageinfo&iiprop=url`; categorymembers — только если category реально содержит нужные файлы.
  - Сохранить PNG в `public/icons/summons/` и/или `public/icons/memosprites/`.
  - Санитизировать имена для Windows: `:`, `&`, `?`, `/`, `\`, `*`, `"`, `<`, `>`, `|`.
  - Обновить `public/icons/_manifest.json` новыми категориями.
  - Verify: script executed; files exist; manifest JSON valid; unrelated dirty files не затронуты.

- [x] **Подключить новые иконки к manifest/UI**
  - Добавить новые категории в `src/core/gen-icon-manifest.ts` (`SIMPLE` или явный mapping).
  - Перегенерировать `src/ui/iconManifest.ts`.
  - Добавить resolver в `src/ui/icons.ts`: `summonIconUrl(name)` / `memospriteIconUrl(name)` или один unified helper с alias map.
  - В `src/ui/simulationPanel.ts::unitIconUrl()` заменить hardcoded fallback (`Souldragon|Numby|Lightning-Lord` → owner icon, прочие → generic) на вызов resolver; сохранить owner/generic fallback для unresolved.
  - Verify: direct unit icon tests показывают реальный PNG для resolved names, generic только для unresolved; другие иконки без регрессий.

- [x] **Очистить combat log от group headers и system rows**
  - В `src/ui/simulationPanel.ts` удалить создание `simLogCategoryHeader`, `sectionCounts`, `lastCategory` и связанный rendering block.
  - В `src/ui/combatActionView.ts` не пропускать `category === 'system'` в итоговый список; убрать `system` из UI filter/labels/colors, но оставить внутреннюю engine-taxonomy `ACTION_START/END` без изменений.
  - В `src/style.css` удалить только осиротевшие стили category header; category badges на карточках оставить.
  - Verify: в DOM нет `.simLogCategoryHeader`; нет option/filter `Система`; `Эффект`/`Техника` badges остаются на action cards.

- [x] **Обновить тесты**
  - `tests/ui/simulation-panel.ts`: обновить fixture с `category: 'system'` и expectations; добавить проверки отсутствия category headers/system rows и presence category badges.
  - Добавить icon assertions для representative resolved names: `Lightning-Lord`, `Garmentmaker`, `Netherwing: Pollux`, `Mem`; `Numby`/`Souldragon` — по выбранному alias/fallback.
  - Verify: `rtk npm test -- simulation-panel` pass.

- [x] **Финальная верификация и handoff**
  - Run: `rtk npm test -- simulation-panel`, `rtk npm test`, `rtk npm run check`, `rtk npm run lab`, `rtk git diff --check`.
  - Full test result сравнить с baseline `3136 cases / 60 failed`; failures должны не вырасти.
  - `rtk npm run verify` опционально только если тронуты engine paths; ожидаемый baseline `FAILURES: 207`.
  - `tsc --noEmit` ожидаемо baseline-fails; новые ошибки недопустимы.
  - Проверить `git status`: только targeted files; unrelated dirty fetch scripts не затронуты.
