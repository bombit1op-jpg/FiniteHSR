/**
 * Elation Debt display: the debuff chip/rows never show the raw HP-like debt value, and the
 * enemy HP bar renders the claimed bottom portion as a gray overlay sized from Max HP.
 */
import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'

export default async () => {
  const win = new Window({ url: 'http://localhost/' })
  const doc = win.document as unknown as Document
  const g = globalThis as unknown as Record<string, unknown>
  g.window = win
  g.document = doc
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.HTMLInputElement = (win as unknown as { HTMLInputElement: unknown }).HTMLInputElement
  g.HTMLSelectElement = (win as unknown as { HTMLSelectElement: unknown }).HTMLSelectElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.location = (win as unknown as { location: unknown }).location
  g.localStorage = (win as unknown as { localStorage: unknown }).localStorage
  g.innerWidth = 1280
  g.innerHeight = 900
  g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number
  doc.body.innerHTML = '<div id="simulationRoot"></div><div id="statusBar"></div>'

  const { initSimulationPanel, renderEffectSummary } = await import('../../src/ui/simulationPanel')
  const { PartyStore } = await import('../../src/ui/partyStore')
  const { prepareBattle } = await import('../../src/core/battle')

  // 1) Panel run with E6 Aha: action-strip chip hides the numeric debt.
  const store = new PartyStore()
  const firstSlot = store.active!.slots[0]
  store.patchSlot(firstSlot.id, { kitId: 'aeon_aha', eidolon: 6, skillPriority: 2 })
  const panelHost = doc.getElementById('simulationRoot') as HTMLElement
  initSimulationPanel(panelHost, store)
  const runBtn = panelHost.querySelector<HTMLButtonElement>('.simRunBtn')!
  await runBtn.onclick?.call(runBtn, undefined as unknown as PointerEvent)
  const debtChips = [...panelHost.querySelectorAll<HTMLElement>('.simActionStateChip')]
    .filter(c => /Elation Debt/i.test(c.title ?? '') || /Elation Debt/i.test(c.textContent ?? ''))
  const chipHasNumber = debtChips.some(c => /\d/.test((c.textContent ?? '').replace(/∞/g, '')))
  const card = debtChips[0]?.closest('.simCombatActionCard') as HTMLElement | null
  let debtWidth = ''
  let debtTitle = ''
  if (card) {
    card.click()
    const debtEl = doc.querySelector<HTMLElement>('.simVitalDebt')
    debtWidth = debtEl?.style.width ?? ''
    debtTitle = debtEl?.title ?? ''
  }

  // 2) Unified debuff row and effect tile also suppress the debt number.
  const sim = prepareBattle({
    team: [{ kitId: 'aeon_aha', eidolon: 6, traces: false }, { kitId: 'sparxie', traces: false }],
    enemy: { name: 'Debt Foe', count: 1, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  } as never)
  sim.initBattle()
  const aha = sim.roster.find(u => u.kitId === 'aeon_aha')!
  const foe = sim.livingEnemiesOf(aha)[0]!
  const snap = sim.logger.snapshot()
  const action = {
    combatActionId: 'probe_elation_debt', order: 0, category: 'effect', sourceId: aha.id, sourceName: aha.name,
    abilityName: 'Elation Debt Probe', av: 0, turn: 0, actionId: 0, targetIds: [foe.id], targetNames: [foe.name],
    attacks: [], totalDamage: 0, events: [], beforeSnapshot: snap, afterSnapshot: snap,
    effects: {
      buffs: [], debuffs: [], dots: [], controls: [], ticks: [], shields: [], shieldDamage: [],
      heals: [], removals: [], energyChanges: [], spChanges: [], breaks: [], breakDamage: [], other: [],
    },
  } as never
  const effectHost = doc.createElement('div')
  renderEffectSummary(action, sim, effectHost, foe.id)
  const debtRow = [...effectHost.querySelectorAll<HTMLElement>('.simUnitDebuffRow')]
    .find(r => r.dataset.name === 'Elation Debt')
  const debtTile = [...effectHost.querySelectorAll<HTMLElement>('.simInspectorEffectTile')]
    .find(t => /Elation Debt/.test(t.textContent ?? ''))
  const rowText = debtRow?.textContent ?? ''
  const tileMeta = debtTile?.textContent ?? ''
  const rowHasDigits = /\d/.test(rowText.replace(/∞/g, ''))
  const tileHasDigits = /\d/.test(tileMeta.replace(/∞/g, ''))

  return [
    raw('Elation Debt chip hides the raw debt value', debtChips.length > 0 && !chipHasNumber,
      `chips=${debtChips.map(c => `${c.textContent}|${c.title}`).join(';')}`),
    raw('enemy HP bar shows Elation Debt as a 20% gray Max-HP overlay',
      debtWidth === '20%' && debtTitle.includes('20.0% Max HP'),
      `width=${debtWidth} title=${debtTitle}`),
    raw('Elation Debt debuff row and effect tile omit the numeric debt value',
      !!debtRow && !rowHasDigits && !!debtTile && !tileHasDigits,
      `row=${rowText} tile=${tileMeta}`),
  ]
}
