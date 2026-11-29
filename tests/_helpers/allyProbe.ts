import { ENEMY_PRESETS, runBattle, type BattleSetup, type EnemySpec, type TeamSpec } from '../../src/core/battle'
import type { BattleEvent, EventType, StateSnapshot } from '../../src/core/battlelog'

export const PROBE_SEED = 7

export type ProbeSim = ReturnType<typeof runBattle>

export interface ProbeOptions extends Omit<Partial<BattleSetup>, 'team' | 'enemy' | 'log'> {
  team: TeamSpec[]
  enemy?: EnemySpec
  log?: BattleSetup['log']
}

export interface ProbeResult {
  setup: BattleSetup
  sim: ProbeSim
  events: readonly BattleEvent[]
  snapshots: readonly StateSnapshot[]
  hits: readonly ProbeHit[]
  logLines: readonly string[]
  errors: readonly string[]
}

export interface ProbeHit {
  start: BattleEvent
  end?: BattleEvent
  before?: StateSnapshot
  after?: StateSnapshot
  damage: number
  events: readonly BattleEvent[]
}

export interface BuffView {
  id: string
  name: string
  stacks: number
  turns: number
  sourceId?: string
  mods: readonly { stat: string; value: number }[]
}

export interface UnitStateView {
  unitId: string
  name: string
  side: string
  kind: string
  hp: number
  energy: number
  toughness: number
  broken: boolean
  dead: boolean
  runtime: Record<string, unknown>
  buffs: readonly BuffView[]
  debuffs: readonly BuffView[]
}

export interface BuffDiffRow {
  unitId: string
  name: string
  before?: UnitStateView
  after?: UnitStateView
  added: readonly BuffView[]
  removed: readonly BuffView[]
  changed: boolean
}

export function probeSetup(opts: ProbeOptions): BattleSetup {
  const { team, enemy, log, ...rest } = opts
  return {
    cycles: 4,
    seed: PROBE_SEED,
    team,
    enemy: enemy ?? { ...ENEMY_PRESETS.mob, count: 1 },
    ...rest,
    log: {
      debug: 6,
      snapshotOn: ['HIT_START', 'HIT_END'],
      ...(log ?? {}),
    },
  }
}

export function runAllyProbe(opts: ProbeOptions): ProbeResult {
  const setup = probeSetup(opts)
  const sim = runBattle(setup)
  const events = sim.logger.events.slice()
  return {
    setup,
    sim,
    events,
    snapshots: snapshotsOf(events),
    hits: pairHits(events),
    logLines: sim.logLines.slice(),
    errors: sim.logger.errors.slice(),
  }
}

export function snapshotsOf(events: readonly BattleEvent[]): StateSnapshot[] {
  const out: StateSnapshot[] = []
  for (const e of events) {
    const state = e.payload.state
    if (e.type === 'STATE_SNAPSHOT' && state && typeof state === 'object') out.push(state as StateSnapshot)
  }
  return out
}

export function pairHits(events: readonly BattleEvent[]): ProbeHit[] {
  const out: ProbeHit[] = []
  let current: ProbeHit | undefined
  let awaitingAfter = false
  for (const e of events) {
    if (e.type === 'HIT_START') {
      if (current && !current.after) out.push(current)
      current = { start: e, damage: 0, events: [e] }
      awaitingAfter = false
      continue
    }
    if (!current) continue
    const hitEvents = current.events as BattleEvent[]
    hitEvents.push(e)
    if (e.type === 'STATE_SNAPSHOT') {
      const state = e.payload.state
      if (!state || typeof state !== 'object') continue
      const snapshot = state as StateSnapshot
      if (!current.before) current.before = snapshot
      else if (awaitingAfter && !current.after) {
        current.after = snapshot
        out.push(current)
        current = undefined
        awaitingAfter = false
      }
      continue
    }
    if (e.type === 'DAMAGE_DEALT') current.damage += Number(e.payload.amount ?? 0) || 0
    if (e.type === 'HIT_END') {
      current.end = e
      awaitingAfter = true
    }
  }
  if (current && !current.after) out.push(current)
  return out
}

export function eventsOf(result: ProbeResult, type: EventType): BattleEvent[] {
  return result.events.filter(e => e.type === type)
}

export function compactEvent(e: BattleEvent): string {
  const payload = JSON.stringify(e.payload)
  return [e.eventId, e.type, e.source ?? '', e.target ?? '', payload].join('\t')
}

export function dumpEvents(result: ProbeResult, filter?: (e: BattleEvent) => boolean): string[] {
  return result.events.filter(e => !filter || filter(e)).map(compactEvent)
}

export function unitState(snapshot: StateSnapshot | undefined, unitId: string): UnitStateView | undefined {
  if (!snapshot) return undefined
  const u = snapshot.units[unitId]
  if (!u) return undefined
  return {
    unitId: u.id,
    name: u.name,
    side: u.side,
    kind: u.kind,
    hp: u.hp,
    energy: u.energy,
    toughness: u.toughness,
    broken: u.broken,
    dead: u.dead,
    runtime: u.runtime ?? {},
    buffs: buffViews(u.buffs),
    debuffs: buffViews(u.debuffs),
  }
}

export function buffViews(buffs: ReadonlyArray<{
  id: string
  name: string
  stacks: number
  turns: number
  sourceId?: string
  mods: ReadonlyArray<{ stat: string; value: number }>
}> | undefined): BuffView[] {
  if (!buffs) return []
  return buffs.map(b => ({
    id: b.id,
    name: b.name,
    stacks: b.stacks,
    turns: b.turns,
    sourceId: b.sourceId,
    mods: b.mods.map(m => ({ stat: String(m.stat), value: Number(m.value) })),
  }))
}

function buffKey(b: BuffView): string {
  return [b.id, b.sourceId ?? '', b.name].join('|')
}

export function diffBuffs(before?: StateSnapshot, after?: StateSnapshot): BuffDiffRow[] {
  if (!before || !after) return []
  const ids = new Set([...Object.keys(before.units), ...Object.keys(after.units)])
  const out: BuffDiffRow[] = []
  for (const id of ids) {
    const b = unitState(before, id)
    const a = unitState(after, id)
    const beforeKeys = new Set((b?.buffs ?? []).map(buffKey))
    const afterKeys = new Set((a?.buffs ?? []).map(buffKey))
    const added = (a?.buffs ?? []).filter(x => !beforeKeys.has(buffKey(x)))
    const removed = (b?.buffs ?? []).filter(x => !afterKeys.has(buffKey(x)))
    const changed = JSON.stringify(b?.buffs ?? []) !== JSON.stringify(a?.buffs ?? [])
    out.push({ unitId: id, name: a?.name ?? b?.name ?? id, before: b, after: a, added, removed, changed })
  }
  return out.filter(r => r.changed || r.added.length || r.removed.length)
}
