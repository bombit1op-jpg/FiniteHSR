/**
 * §84.15 — Settings workspace.
 *
 * UI-level preferences only (rule 84.1: no domain logic, no hidden engine defaults). These are
 * convenience defaults for the editors (seed / debug level). Whatever they are, the effective
 * value is shown again at run time — the run's RulesSnapshot remains the source of truth (§32).
 * Persisted in localStorage under `FiniteHSR.settings`.
 */

export interface UiSettings {
  defaultSeed: number
  debugLevel: number
}

const KEY = 'FiniteHSR.settings'
/** debugLevel 4 (damage) by default: an interactive UI run must record typed events so the
 *  Results/Analysis workspaces can render a structured log (§84.6/E); sweeps keep their own
 *  LogConfig at 0 and never read this. Set 0 to get the old off behavior for UI runs too. */
const DEFAULTS: UiSettings = { defaultSeed: 1, debugLevel: 4 }

export function loadSettings(): UiSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULTS }
    const p = JSON.parse(raw) as Partial<UiSettings>
    return { ...DEFAULTS, ...p }
  } catch {
    return { ...DEFAULTS }
  }
}
