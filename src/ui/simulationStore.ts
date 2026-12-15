/**
 * §84.15 — Simulation workspace memory.
 *
 * Remembers the last encounter choice (mode, endgame version/stage/half, custom waves) with its
 * run settings (cycles / seed / debug level) and the last generated log, so a reload continues
 * where the user left off. Persisted in `localStorage` under `FiniteHSR.simulation`; every read is
 * defensive and degrades to "nothing saved" instead of throwing.
 *
 * The stored log is a presentation snapshot (summary rows, damage table, technical trace text),
 * not engine state: replaying a fully interactive combat journal would require the whole event
 * stream, which does not fit the storage budget.
 */
import type { EncounterSpec } from '../core/encounter'

export interface EndgamePrefs {
  mode: string
  version: string
  stage: string
  room: string
  battle: string
}

export interface EncounterPrefs {
  mode: 'preset' | 'endgame' | 'custom'
  cycles: number
  seed: number
  debug: number
  endgame: EndgamePrefs
  custom: EncounterSpec
}

export interface LastLogDamageRow {
  name: string
  damage: string
  share: string
  actions: string
}

export interface LastLog {
  at: number
  result: string
  stats: Array<[string, string]>
  damage: LastLogDamageRow[]
  /** technical trace text; truncated when the payload would not fit the storage budget */
  trace: string
  traceTruncated: boolean
}

interface Persisted {
  prefs?: EncounterPrefs
  lastLog?: LastLog
}

const KEY = 'FiniteHSR.simulation'
/** one saved trace is capped so the whole payload stays well inside the ~5 MB localStorage quota */
const TRACE_LIMIT = 400_000

function read(): Persisted {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Persisted
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function write(state: Persisted): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(state))
  } catch {
    // over quota: drop the (large) trace and keep the rest
    try {
      if (state.lastLog) state.lastLog = { ...state.lastLog, trace: '', traceTruncated: true }
      globalThis.localStorage?.setItem(KEY, JSON.stringify(state))
    } catch { /* storage unavailable: ignore */ }
  }
}

export function loadSimulationState(): Persisted {
  return read()
}

export function saveEncounterPrefs(prefs: EncounterPrefs): void {
  const state = read()
  state.prefs = prefs
  write(state)
}

export function saveLastLog(log: Omit<LastLog, 'trace' | 'traceTruncated'> & { trace: string }): void {
  const state = read()
  const tooLong = log.trace.length > TRACE_LIMIT
  state.lastLog = {
    ...log,
    trace: tooLong ? `${log.trace.slice(0, TRACE_LIMIT)}\n… (сохранённая копия обрезана)` : log.trace,
    traceTruncated: tooLong,
  }
  write(state)
}
