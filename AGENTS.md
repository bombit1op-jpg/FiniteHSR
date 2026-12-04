# AGENTS.md — FiniteHSR / Honkai: Star Rail Battle Simulator

## 0. Назначение и порядок чтения

Цель проекта: **deterministic, inspectable, verifiable combat engine**, а не генератор
правдоподобных чисел.

Источники истины, по приоритету:

1. текущий запрос пользователя;
2. raw data: `hsr-data/characters.json`, `hsr-data/data/*.json`;
3. `docs/combat_mechanics/*.md`;
4. `TODO.md` — что делать сейчас;
5. этот файл — инженерные инварианты;
6. verification fixtures и тесты — уже проверенное поведение;
7. `reference/hsr_simulator_unified_guide.txt` — целевая архитектура и debug;
8. внешние реализации — только cross-check, не канон.

Если источники конфликтуют: не угадывать. Найти конкретное правило, код и тест;
исправить код под raw. Сознательное расхождение записать в
`verification/raw-audit/findings.md` или `TECH_DEBT.md`.

Не дублировать здесь списки персонажей, конусов, историю фиксов и транскрипты.

---

## 1. Приоритет работ

Приоритет задаёт `TODO.md`. Не начинать одновременно с correctness-задачей:

- новых персонажей/конусов/реликов;
- optimizer;
- крупный UI;
- несвязанные refactors.

Контент добавлять только если он разблокирует correctness-задачу, минимально.

---

## 2. Обязательная самопроверка

Полный протокол: `.opencode/plans/self-verification-protocol.md`.
План по персонажам: `.opencode/plans/ally-mechanics-reaudit.md`.
Skill: `mechanics-verification`. Command: `/audit-mechanics`.

Пользователь не должен быть первым тестировщиком. Агент сам:

1. читает raw-поля (`skills`, `levels`, `param_list`, `ranks`, `bonus_abilities`,
   memosprite skills, `sp_base`) и выписывает ожидаемое поведение;
2. генерирует **свой** лог (`runBattle`/`prepareBattle`/lab harness, фиксированный seed);
3. проходит матрицу: E0/E1/E2/E4/E6; min/L10/L15; solo/3 цели/команда 4; multi-wave;
   0/полные ресурсы; delay/advance/extra turn; state enter/refresh/exit; dispel/death/
   revive; summon/memosprite lifecycle; enemy attack/break/control;
4. проверяет семантику событий и карточек, а не только числа;
5. видит падающий probe до фикса;
6. исправляет общий корень, а не один вызов;
7. добавляет regression, падающую на старом коде;
8. прогоняет `tsc`, focused tests, `verify <kit>`, UI tests, полный `npm test`;
   сравнивает **набор** падений, а не только количество;
9. записывает expected/actual/root cause/check id в `findings.md`.

Запрещено: «наверное работает», один happy-path как доказательство, `NOTE` вместо
state/resource/timeline события, self-buff как debuff из-за одного отрицательного мода,
`EXTRA_TURN` вместо advance 100%, прямая мутация HP/energy/SP/Charge в обход API,
удаление неудобной регрессии, новое падение под тем же общим числом.

---

## 3. Архитектурный контракт

```text
RAW DATA → RULE INTERPRETATION → BUILD/TEAM/ENCOUNTER CONFIG
        → RULES SNAPSHOT → BATTLE STATE → TIMELINE → ACTION
        → ATTACK CONTEXT → EVENTS/TRIGGERS → EFFECTS/DAMAGE/RESOURCES
        → STATE TRANSITIONS → EVENT STREAM
        → combat log / debug trace / state diff / damage trace
        → verification / sweep / regression
```

Не смешивать: source data, rule interpretation, build/team config, runtime state.
Внутри runtime разделять: character definition, build state, battle state, stage rules.

Simulator — orchestration. `BattleState` — mutable state. `Timeline` — scheduling.
`Action` — что происходит. `AttackContext` — identity атаки. `Event` — что случилось.
`Trigger` — реакция. `Effect` — изменение состояния.

Не строить engine вокруг `character.attack()`.

---

## 4. Non-standard mechanics

Не предполагать: `Ultimate == Energy Full`, `Turn == One Ability`,
`Ability == One Attack`, `Attack == One Hit`, `Hit == One Damage Event`,
`Damage == HP Loss`, `FUA == Recursive Attack`, `Summon == Character`,
`Buff == Direct Stat Mutation`, `Resource == Energy`, `Alive == Can Act`.

Engine должен уметь представлять: альтернативные Ultimate-ресурсы, charges/counters/
gauges, overflow, HP damage/loss/consumption/redirect, persistent accumulators,
state machines, динамические ability sets, multi-tag attacks, counters, zones,
summons/memosprites с owner, joint attacks, marks, team-level state, Technique state,
event-driven actions.

Generic mechanic не решать через `if (kitId === ...)`, если есть reusable primitive.
Character-specific handler допустим только для действительно уникальной механики.

---

## 5. Action / Attack / Hit / Trigger

Различать:

```text
Action        — запланированное или принудительное действие
Activation    — одна активация способности/цепочки
Attack        — логическая атака внутри activation
Hit           — конкретное попадание
Damage Event  — изменение через damage pipeline
Trigger       — реакция на event
```

`AttackContext`: `actionId`, `activationId`, `attackId`, `sourceId`, `ownerId`, `type`,
`element`, `hitIndex`, `hitCount`, `tags`, `triggerSource`.

В текущем engine:

- `attackNo`/`attackSeq` — identity конкретной атаки;
- `attackAct` — identity активации.

`attackNo()` нельзя использовать для gate «один раз за activation»; `attackAct()` —
для gate «один раз за attack». Это критично для multi-hit, FUA, retyped hits,
Additional DMG, counters и nested actions.

---

## 6. Turn / Ultimate

`charTurn` = один action slot. Ultimate по умолчанию **заменяет действие этого хода**,
а не идёт дополнительно. `grantExtraTurn` и explicit extra-action — отдельная механика.
Полная энергия во время действия не даёт автоматически ещё одно действие.

Ultimate не должен быть жёстко связан с Energy:

```text
UltimateAvailability → UltimateActivation → UltimateConsumption → Action
```

Классы activation: `energy_full`, `energy_threshold`, `special_resource_threshold`,
`charges`, `counter`, `gauge`, `state_condition`, `external_trigger`, `custom predicate`.

Half-threshold Energy — отдельный класс от non-Energy resource. Не создавать fake
`energyMax`, чтобы заставить special Ultimate работать.

---

## 7. Resources

Ресурс ≠ Energy. Generic resource: `current`, `max/threshold`, optional overflow,
`owner`, `lifetime`, `reset`, `consumption`, `generation sources`, optional stat
contribution.

Классы: Energy, Skill Points, Stacks, Charges, Counters, Gauges, Persistent
Accumulators, Team Resources, Special Character Resources.

Любое изменение — через API и наблюдаемое как state/event transition. Не делать
`u.energy += x` или `sim.sp -= x` там, где есть resource API.

---

## 8. HP semantics

Не смешивать: incoming damage, HP loss, HP consumption, drain, redirect, restore,
revival.

```text
Damage calculation → resolved incoming damage
→ HP-change / shield / interceptor layer
→ actual HP mutation → HP-related events
```

«HP loss» нельзя автоматически заменять на `DamageDealt`. Redirect/interceptor не
прятать внутрь DamageCalculator. Любая прямая мутация HP классифицируется как
legitimate internal mutation или engine bypass.

---

## 9. State lifetime и state machines

Для runtime state явно фиксировать:

```text
owner, lifetime, initial value, reset condition, expiration condition,
stack rule, source
```

Lifetime: `PER_HIT`, `PER_ATTACK`, `PER_ACTIVATION`, `PER_ACTION`, `PER_TURN`,
`PER_WAVE`, `PER_CYCLE`, `PER_BATTLE`, `PERSISTENT`.

Это обязательно для FUA gates, one-per-turn effects, buff/debuff duration, countdowns,
accumulators, summon state, wave/cycle mechanics, transformations.

Transformation — state machine, а не статический buff:

```text
NORMAL → TRANSITION → TRANSFORMED → STATE-SPECIFIC ABILITIES/RULES → EXIT
```

`Alive`, `CanAct`, `CanReact`, `CanBeTargeted`, `VisibleOnTimeline` — разные свойства.

Self-state (Vendetta, Supreme Stance, Sealform, ...) — buff с `debuff: false` и
`STAT_CHANGED {state, active}`, даже если один мод отрицательный (DEF = 0).

---

## 10. Summon / memosprite

Не предполагать `summon == character`. Явно определять: owner, ownerId, stat source,
crit source, timeline behavior, action behavior, lifecycle, spawn/despawn events,
post-action behavior, damage attribution.

Модели: normal AV summon, memosprite с own AV, event-driven summon, countdown entity,
off-turn summon, joint attacker.

Если summon зеркалит CRIT владельца — использовать live lookup, если это канон.
В debug показывать owner, stat source, crit source, timeline source, action identity,
owner damage attribution.

---

## 11. Timeline

Timeline — единственное место scheduling. Kit может запросить advance/delay/extra
action/immediate/scheduled, но не реализует порядок queue сам.

Различать: Action Advance, Action Delay, Extra Turn, Immediate Action, Scheduled Action.
Не заменять всё одной операцией «100% advance».

Порядок централизован и deterministic. Новый fan-out/trigger обязан определить
priority, insertion point, source order, slot order, same-time tie-break.

`Action Advance 100%` обнуляет AV и игнорирует накопленный Delay. `EXTRA_TURN` — только
для настоящего extra turn. Advance до `ACTION_START` применяется к текущему ходу и не
создаёт второй ход.

---

## 12. Events / triggers

Единый event bus. Минимальные семейства:

- battle/wave/cycle: `BATTLE_START/END`, `WAVE_START/END`, `CYCLE_START/END`;
- actions: `ACTION_SCHEDULED/START/END/CANCELLED/SKIPPED`;
- abilities/hits: `ABILITY_USED`, `HIT_START/END`;
- damage/heal: `DAMAGE_CALCULATED/DEALT`, `HEAL_CALCULATED/APPLIED`;
- HP: `HP_LOSS`, `HP_CONSUMED`, `HP_REDIRECTED`;
- buffs/debuffs: `*_APPLIED/STACKED/REFRESHED/REPLACED/EXPIRED`, `DISPELLED`;
- resources: `ENERGY_GAIN/LOSS`, `SP_GAIN/LOSS`, `RESOURCE_CHANGED`;
- break: `TOUGHNESS_DAMAGE`, `WEAKNESS_BREAK`, `BREAK_DAMAGE`, `SUPERBREAK`;
- DoT/control: `DOT_APPLIED/TICK/EXPIRED`, `CONTROL_APPLIED/EXPIRED`;
- reactions: `FOLLOW_UP_*`, `COUNTER_TRIGGERED`, `REACTION_TRIGGERED`;
- timeline: `ACTION_ADVANCE`, `ACTION_DELAY`, `EXTRA_TURN`;
- summons: `SUMMON_CREATED/ACTION/DESPAWNED`;
- shields: `SHIELD_APPLIED/ABSORBED/BROKEN`;
- targets/state: `TARGET_SELECTED`, `DEATH`, `REVIVAL`, `STAT_CHANGED`, `RNG_ROLL`.

Не делать deep recursive chains. Предпочтительно:

```text
Event → collect matching triggers → Trigger Queue → resolve one by one
→ new Events → new Triggers
```

State transition нельзя логировать только как `NOTE`. У события должны быть корректные
`sourceId`, `targetId`, `ownerId`, payload и category/tag карточки.

---

## 13. Damage

Damage не рассчитывается в каждом kit. Цепочка:

```text
Ability/AttackContext → base scaling → source stat → base/flat terms
→ damage bonuses → crit → weaken → DEF → RES → vulnerability
→ mitigation → broken/target modifiers → final modifiers → final damage
```

Базовая формула проекта:

```text
DMG = Base × CRIT × (1+Type+Elem+All boost)
    × (1−Weaken) × DEFmult × RESmult × Vulnmult
    × ∏(1−mit) × broken/intact modifier
```

Проверенные project rules:

- CRIT Rate cap = 1.0;
- RES reduction cap = 90%, RES PEN floor = −100%;
- Vulnerability bonus cap = 2.50;
- `MaxToughnessMult = 0.5 + maxToughness / 40` — project canon, не менять на `/120`
  без нового доказательства.

Особые пути — явные типы/режимы: DoT, Break, Super Break, True Damage, Elation,
Additional DMG. Не скрытые bypass.

Damage trace минимум: source, target, attack type, element, base/final damage,
crit roll/rate/result/multiplier, modifier stages, HP before/after, toughness
before/after. Идеально — вклад каждого источника, а не только pooled multiplier.

---

## 14. Stats

StatResolver — единая точка: base → percent → flat → conditional/temporary → final.

Project convention: `hpFlat/atkFlat/defFlat` применяются после percentage stage.
Character-specific stat math в kit не писать; kit создаёт effect/modifier, resolver
применяет. Target-conditional stats явно называть conditional, не подменять глобальным.

---

## 15. Buff / Debuff

Buff/debuff — state objects: id, source, owner/target, stacks, maxStacks, duration,
refresh/replace/stack behavior, modifiers, triggers, payload.

Использовать общий lifecycle: apply / stack / refresh / replace / expire / remove.
Не копировать `filter(buffs)` вручную. `Infinity`/permanent явно отличается от
тикающего duration.

Классификация `debuff` задаётся механикой, а не знаком одного мода. Self-state с
отрицательным компонентом должен иметь `debuff: false`.

---

## 16. Break / toughness

Всегда различать HP damage, toughness damage, break damage, super break.

Порядок:

```text
hit → toughness reduction → check break → break damage/effects
→ broken transition → post-break triggers
```

Правило проекта: удар, опустошивший Toughness, и его immediate Break DMG
разрешаются, пока цель ещё считается intact; `broken` ставится после расчёта Break DMG.
Не менять порядок случайно.

---

## 17. Abilities / targeting

Доступные способности могут зависеть от state. Не предполагать фиксированные
`basic/skill/ult`; использовать `getAvailableAbilities(entity, state)`.

Target selection — отдельный resolver. Не писать `target = enemies[0]` в kit.
Поддерживать single/blast/AoE/random/lowest/highest/marked/primary/adjacent/forced/
aggro-weighted/fallback. Время выбора — по спецификации, не обязательно в начале
действия. В debug показывать rule, candidates, filters, weights, RNG, selected target,
fallback reason.

---

## 18. Gear

Light Cone: raw stats/passive значения брать из `hsr-data/data/lightcones.json`, SI 1..5
через gear hooks. Stateful passive моделировать event hook, если возможно.

Relic: разделять `RelicDefinition`, `RelicPiece`, `Build`, `Runtime effect`; отдельно
проверять slot, main stat, substats, roll budget, set activation, conditional passive,
stack/refresh/expiration, interaction. `buildGear`/allocator — generation/allocation,
не optimizer.

---

## 19. Raw character data

Не угадывать поля `characters.json`.

Обычный skill:

```text
characters[N].skills.<id> → levels → { level, params[] }
```

Memosprite skill:

```text
characters[N].memosprite.skills.<id> → level → { level, param_list[] }
```

У memosprite skill нет ключа `levels`. `desc` — текст, `notes` — уточнения,
`sp_base` — SP/energy metadata. `description` может отсутствовать.
`type_name` и `Maze*`/`MazeAttack` — Technique-related, не memosprite.

Перед новым parser/helper смотреть реальную структуру JSON. Не добавлять «терпимые»
fallbacks, скрывающие неверное чтение, без документированной совместимости.

---

## 20. UI

UI не пересчитывает статы/урон: читает engine resolvers и пишет в store.
Финальные статы в превью — из `charStats.ts:charFinalStats` (prepareBattle → setupSim →
eff). Введённое значение ≠ фактическое: эйдолоны (`resolveLevels`) и `LEVEL_CAPS`
могут изменить результат.

Combat log — часть correctness: event type, source/target attribution, category/tag,
portraits/icons, same-AV ordering. State changes показываются state-карточками.
Death/despawn карточки принадлежат жертве, не убийце.

Не добавлять кнопку запуска боя без отдельного решения: `collect()`/`runBattle` живут
в core/CLI.

---

## 21. Рабочий процесс

Перед изменением:

1. прочитать raw и ожидаемое поведение;
2. найти все callers и общий root cause;
3. сгенерировать лог/probe;
4. сделать минимальное изменение в правильном слое;
5. добавить regression;
6. обновить findings/plan;
7. прогнать проверки.

Не расширять scope, не рефакторить соседний код, не удалять pre-existing dead code без
просьбы. Orphan imports/variables от своих изменений удалять.

Коммит/пуш — только когда пользователь просит или это часть явно согласованной задачи.
Не коммитить untracked `.projectmem/`, `.github/hooks/` и другие локальные файлы.

---

## 22. Команды и критерии завершения

```powershell
$env:PATH='C:\nvm4w\nodejs;'+$env:PATH
npx tsc --noEmit
npm test -- <kit>
npm run verify -- <kit>
npm test -- ui
npm test
git diff --check
```

Задача завершена только если:

- [ ] raw expected behavior записано;
- [ ] собственный лог для каждой применимой строки матрицы просмотрен;
- [ ] падающий probe увиден до фикса;
- [ ] regression падает на старом коде и проходит после;
- [ ] event types/categories/attribution соответствуют §12/§15;
- [ ] targeted tests, verify, UI tests проходят;
- [ ] в полном прогоне нет **новых** падений;
- [ ] findings/plan обновлены.

Если что-то не проверено — сказать явно. Не выдавать за verified.
