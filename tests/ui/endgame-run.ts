/**
 * Endgame run from the encounter tab: choosing MoC + version must produce a runnable battle
 * (the encounter object is passed through, not an unregistered id string).
 */
import { Window } from 'happy-dom'

export default async () => {
  const win = new Window({ url: 'http://localhost/' })
  const doc = win.document as unknown as Document
  const g = globalThis as unknown as Record<string, unknown>
  g.window = win
  g.document = doc
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.HTMLInputElement = (win as unknown as { HTMLInputElement: unknown }).HTMLInputElement
  g.HTMLSelectElement = (win as unknown as { HTMLSelectElement: unknown }).HTMLSelectElement
  g.HTMLButtonElement = (win as unknown as { HTMLButtonElement: unknown }).HTMLButtonElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.location = (win as unknown as { location: unknown }).location
  g.localStorage = (win as unknown as { localStorage: unknown }).localStorage
  g.innerWidth = 1280
  g.innerHeight = 900
  g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number
  doc.body.innerHTML = '<div id="simulationRoot"></div><div id="encounterRoot"></div><div id="statusBar"></div>'

  const { PartyStore } = await import('../../src/ui/partyStore')
  const { initSimulationPanel } = await import('../../src/ui/simulationPanel')
  const store = new PartyStore()
  store.patchSlot(store.active!.slots[0].id, { kitId: 'serval', skillPriority: 2 })

  const host = doc.getElementById('simulationRoot') as HTMLElement
  const enc = doc.getElementById('encounterRoot') as HTMLElement
  initSimulationPanel(host, store)

  enc.querySelector<HTMLButtonElement>('.encounterModeBtn[data-mode="endgame"]')!.click()
  const runBtn = host.querySelector<HTMLButtonElement>('.simRunBtn')!

  // Version 1.0 -> stage 1 keeps the probe fast.
  enc.querySelector<HTMLButtonElement>('.endgameVersionBtn')!.click()
  await new Promise(resolve => setTimeout(resolve, 0))
  ;(doc.querySelectorAll('.egVersionCard')[0] as HTMLElement | undefined)?.click()
  await new Promise(resolve => setTimeout(resolve, 0))
  const stageSel = [...enc.querySelectorAll<HTMLSelectElement>('select')]
    .find(sel => sel.closest('.encounterSelectLabel')?.textContent?.startsWith('Стадия'))
  if (stageSel) {
    const first = [...stageSel.options].findIndex(opt => /^Stage 1\b/.test(opt.textContent ?? ''))
    if (first >= 0) {
      stageSel.selectedIndex = first
      stageSel.onchange?.(new win.Event('change') as unknown as Event)
    }
  }

  await runBtn.onclick?.call(runBtn, undefined as unknown as PointerEvent)
  await new Promise(resolve => setTimeout(resolve, 400))

  const status = doc.getElementById('statusBar')?.textContent ?? ''
  const results = host.querySelector('.simResults')?.textContent ?? ''
  return [
    { name: 'endgame run starts from the encounter tab', ok: runBtn.disabled === false, detail: String(runBtn.disabled) },
    { name: 'endgame encounter resolves without an unknown-id error', ok: status === '', detail: status || 'ok' },
    { name: 'endgame run renders a battle result', ok: /ПОБЕДА|ПОРАЖЕНИЕ/.test(results), detail: results.slice(0, 60) },
    { name: 'endgame run renders the combat log', ok: /Боевой журнал/.test(results), detail: results.includes('Боевой журнал') ? 'yes' : 'no' },
  ]
}
