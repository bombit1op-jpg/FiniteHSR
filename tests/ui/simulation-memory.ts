/**
 * Simulation workspace memory: encounter settings and the last log survive a reload, bad payloads
 * degrade to "nothing saved", and an oversized trace is truncated instead of blowing the quota.
 */
import { case_, type Case } from '../suites'
import { loadSimulationState, saveEncounterPrefs, saveLastLog, type EncounterPrefs } from '../../src/ui/simulationStore'

const memory = (): Storage => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, String(v)) },
    removeItem: (k: string) => { m.delete(k) },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size },
  } as Storage
}

export default (): Case[] => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const out: Case[] = []
  try {
    Object.defineProperty(globalThis, 'localStorage', { value: memory(), configurable: true })

    const prefs: EncounterPrefs = {
      mode: 'endgame',
      cycles: 6,
      seed: 1234,
      debug: 5,
      endgame: { mode: 'MoC', version: '4.7', stage: '12', room: '1', battle: '0' },
      custom: { id: 'custom', mode: 'Custom', cycles: 6, waves: [[{ name: 'Dummy', count: 1, hp: 25000, spd: 132, level: 80, toughness: 30, weaknesses: ['Fire'] }]] },
    }
    saveEncounterPrefs(prefs)
    const loaded = loadSimulationState().prefs
    out.push(case_('SIM.MEMORY encounter choice and run settings survive a reload',
      loaded?.mode === 'endgame' && loaded.seed === 1234 && loaded.debug === 5 && loaded.cycles === 6
      && loaded.endgame.version === '4.7' && loaded.endgame.room === '1'
      && loaded.custom.waves[0]?.[0]?.name === 'Dummy',
      JSON.stringify(loaded)))

    saveLastLog({ at: 1, result: 'win', stats: [['Общий урон', '1000']], damage: [{ name: 'Ellen', damage: '1000', share: '100%', actions: '3' }], trace: 'line' })
    const log = loadSimulationState().lastLog
    out.push(case_('SIM.MEMORY last log keeps summary rows, damage table and the trace',
      log?.result === 'win' && log.stats[0]?.[1] === '1000' && log.damage[0]?.name === 'Ellen'
      && log.trace === 'line' && log.traceTruncated === false,
      JSON.stringify(log)))

    saveLastLog({ at: 2, result: 'timeout', stats: [], damage: [], trace: 'x'.repeat(400_001) })
    const big = loadSimulationState().lastLog
    out.push(case_('SIM.MEMORY an oversized trace is truncated and flagged',
      big?.traceTruncated === true && (big?.trace.length ?? 0) < 400_100 && /обрезана/.test(big?.trace ?? ''),
      `len=${big?.trace.length}`))

    globalThis.localStorage.setItem('FiniteHSR.simulation', '{not json')
    out.push(case_('SIM.MEMORY a corrupt payload reads as "nothing saved"',
      loadSimulationState().prefs === undefined && loadSimulationState().lastLog === undefined, ''))

    // quota fallback: first write throws, the retry without the trace succeeds
    let calls = 0
    const quota = memory()
    const failing = {
      ...quota,
      getItem: quota.getItem.bind(quota),
      setItem: (k: string, v: string) => {
        calls++
        if (calls === 1 && v.length > 1000) throw new Error('QuotaExceededError')
        quota.setItem(k, v)
      },
    } as Storage
    Object.defineProperty(globalThis, 'localStorage', { value: failing, configurable: true })
    saveLastLog({ at: 3, result: 'lose', stats: [], damage: [], trace: 'y'.repeat(5000) })
    const fallback = loadSimulationState().lastLog
    out.push(case_('SIM.MEMORY a full storage drops only the trace and keeps the summary',
      fallback?.result === 'lose' && fallback.trace === '' && fallback.traceTruncated === true,
      JSON.stringify(fallback)))
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete (globalThis as { localStorage?: Storage }).localStorage
  }
  return out
}
