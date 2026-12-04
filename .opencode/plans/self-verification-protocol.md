# Self-verification protocol — mechanics, interactions, and logs

Status: **mandatory** for every engine / kit / gear / UI-log change.
This file is the operational checklist behind `AGENTS.md §0.2`. It exists because
"targeted tests are green" is not evidence that a mechanic is correct.

## 1. Non-negotiables

1. **I generate the evidence, not the user.** Never ask for a log before building one.
   Use `runBattle` / `prepareBattle` probes, the lab harness, and the verification CLI.
2. **Raw first.** Read the exact raw fields (`skills`, `levels`, `param_list`, `ranks`,
   `bonus_abilities`, memosprite skills, `sp_base`) before reading engine code. Write the
   expected behavior down before looking at the current implementation.
3. **Every claim needs an observable event.** If a mechanic cannot be seen in the event
   stream, it is not verified. `NOTE`-only implementations are not acceptable for state,
   resource, HP, or timeline changes.
4. **All edge cases, not one happy path.** Run the matrix in §3.
5. **Log semantics are part of the feature.** A correct number with the wrong event type,
   card category/tag, source/target attribution, or Buff/Debuff classification is a bug.
6. **No new failures.** Compare the full-suite failure set before/after; a same-count run
   with different failures is still a regression.
7. **Record the result.** Update `verification/raw-audit/findings.md` (or the relevant plan)
   with expected/actual/root cause/fix/check id.

## 2. Work loop

```text
raw text
  -> expected table (values, timing, ownership, event type, card type)
  -> minimal deterministic probe
  -> generated event log + snapshots
  -> compare every row
  -> root cause (shared helper if possible)
  -> focused regression
  -> targeted suite
  -> full suite diff
  -> findings update
  -> only then report done
```

A fix without a regression that fails on the old code is unfinished.

## 3. Required matrix

For each changed mechanic, cover every row that can apply:

### Build / rank
- [ ] Base kit (E0, minimum traces)
- [ ] E1 / E2 / E4 / E6 separately
- [ ] Skill levels at min / L10 / L15 caps
- [ ] Light Cone SI1 / SI5, signature and a generic cone
- [ ] Relic set 2pc / 4pc, planar set, off-set pieces
- [ ] Missing / zero gear

### Battle shape
- [ ] Solo vs 1 enemy
- [ ] Solo vs 3 enemies (blast/adjacent/AoE)
- [ ] 4-character team with the mechanic's natural partners
- [ ] Multi-wave; transition while the state/buff/summon is active
- [ ] Enemy attacks, elite/boss, weakness break, control, DoT
- [ ] Kill / overkill / simultaneous death / revive
- [ ] 0 SP, 0 energy, full energy, overflow, cap boundary
- [ ] Action delay → advance → extra turn → out-of-turn ultimate
- [ ] State enter → refresh/replace → exit → re-enter
- [ ] Dispel / cleanse / expire / death cleanup

### Log / presentation
- [ ] Every event has correct `type`, `sourceId`, `targetId`, `ownerId` where applicable
- [ ] Damage has attack type, element, label, amount, crit, HP before/after
- [ ] HP loss vs HP consumption vs damage vs heal are distinct events
- [ ] Resource gain/loss is `ENERGY_*` / `SP_*` / `RESOURCE_CHANGED`, not a NOTE
- [ ] State transitions are `STAT_CHANGED` with `{ state, active }` and a state card
- [ ] Buff vs Debuff classification matches the mechanic (not the sign of one mod)
- [ ] Action advance is `ACTION_ADVANCE`, extra turn is `EXTRA_TURN`
- [ ] Card category/tag matches the action (`attack`, `ultimate`, `state`, `summon`, ...)
- [ ] Source/target names and icons survive despawn/death
- [ ] Ordering is stable at the same AV (action identity, not the first attached event)

## 4. Log taxonomy rules

These are semantic rules, not styling preferences.

| Mechanic | Must emit | Must NOT be modeled as |
|---|---|---|
| Self transformation state (Vendetta, Supreme Stance, Sealform, ...) | `STAT_CHANGED {state, active}` + buff with `debuff: false` | a debuff because one mod is negative (e.g. DEF = 0) |
| Enemy control / DoT / vulnerability | `DEBUFF_APPLIED` / `DOT_APPLIED` / `CONTROL_APPLIED` | a buff or a NOTE |
| Action Advance 100% | `ACTION_ADVANCE pct=1`, AV = 0 | `EXTRA_TURN` |
| Real extra turn ("gains 1 extra turn") | `EXTRA_TURN` + separate action context | `ACTION_ADVANCE` |
| HP cost of an ability | `HP_LOSS`/classified cost event + Charge/resource event | damage dealt to self |
| Healing | `HEAL_APPLIED` with `requested`/`applied` | only a NOTE |
| Summon/memosprite | `SUMMON_CREATED`, `SUMMON_ACTION`, `SUMMON_DESPAWNED`, explicit owner | a normal character card with no owner |
| State exit on death/dispel | `STAT_CHANGED {state, active:false}` + cleanup events | silently dropping the buff |

Attribution:
- killer/source events belong to the attacker;
- death/despawn cards belong to the victim;
- summon damage belongs to the summon's owner for credit, but the action source stays the summon;
- joint attacks keep both source ids.

## 5. Known bug classes to re-check explicitly

These already happened and must not be reintroduced:

1. A self-buff with a negative component (`defPct: -1`, `spdDown`, ...) was classified as a
   debuff, so allied dispels removed a stance and changed Max HP.
2. "Advance action 100%" before `ACTION_START` queued `pendingAdvancePct`, producing two
   consecutive turns after entering a stance.
3. An ability's HP cost was passed to `gainEnergy` instead of the raw `sp_base`, refilling
   the Ultimate.
4. Orphan heals attached to the next action carried an old event id, so a card sorted before
   the state transition it depended on.
5. A state change was logged only as a NOTE, so the timeline had no state card.
6. A summon or dead unit lost its source/target name or icon in the card.

## 6. Commands

```powershell
$env:PATH='C:\nvm4w\nodejs;'+$env:PATH
npx tsc --noEmit
npm test -- <kit>            # focused regressions
npm run verify -- <kit>      # requirement coverage
npm test -- ui               # card/label/icon changes
npm test                     # full suite; compare failure set
git diff --check
```

Own battle log (temporary probe, delete before commit):

```ts
import { runBattle } from './src/core/battle'
const sim = runBattle({ /* fixed seed, the matrix case */ log: { debug: 7 } })
for (const e of sim.logger.events) console.log(e.eventId, e.time, e.type, e.sourceId, e.targetId, e.payload)
```

## 7. Evidence format

In `verification/raw-audit/findings.md` (or a plan file):

```md
### Cxx — <mechanic> — <date>
Raw: `<skill id>` — expected ...
Probe: `<fixture>` seed N, E0/E6, solo/team, wave N
Observed: ...
Root cause: `<file:line>`
Fix: ...
Checks: `<test id>` (fails before, passes after)
Remaining: ...
```

## 8. Exit criteria

A task is done only when all are true:

- [ ] raw expected behavior is written down;
- [ ] a self-generated log for every matrix row was inspected;
- [ ] the failing probe was seen before the fix;
- [ ] a regression fails on the old code and passes now;
- [ ] log event types/categories/attribution match §4;
- [ ] targeted `tsc`, kit tests, verify, and UI tests pass;
- [ ] full-suite failure set has no new entries;
- [ ] findings/plan updated.

If any box is untested, say so explicitly. Do not present it as verified.
