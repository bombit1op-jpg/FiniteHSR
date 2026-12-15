/** Custom encounter tab: the builder is live by default, picks enemies, edits stats/weaknesses,
 *  adds waves and runs the configured encounter. */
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

  const builder = enc.querySelector<HTMLElement>('.encounterBuilder')!
  const builderVisible = builder.parentElement?.style.display !== 'none'
  const customActive = enc.querySelector<HTMLButtonElement>('.encounterModeBtn[data-mode="custom"]')?.classList.contains('active') === true

  // Pick an enemy via the existing picker.
  builder.querySelector<HTMLButtonElement>('.encounterPickBtn')!.click()
  const search = doc.querySelector<HTMLInputElement>('.pickerSearch')!
  search.value = 'Ice Edge'
  search.oninput?.call(search, new Event('input') as unknown as InputEvent)
  const card = [...doc.querySelectorAll<HTMLButtonElement>('.enemyPickerCard')][0]
  card?.click()
  await new Promise(resolve => setTimeout(resolve, 0))
  const picked = builder.querySelector<HTMLButtonElement>('.encounterPickBtn')?.textContent ?? ''

  const setInput = (labelText: string, value: string): void => {
    const label = [...builder.querySelectorAll<HTMLLabelElement>('label')]
      .find(l => (l.textContent ?? '').trim() === labelText)
    const input = label?.querySelector('input') as HTMLInputElement | null
    if (!input) return
    input.value = value
    input.onchange?.call(input, new Event('change') as unknown as Event)
  }
  const getInput = (labelText: string): string => {
    const label = [...builder.querySelectorAll<HTMLLabelElement>('label')]
      .find(l => (l.textContent ?? '').trim() === labelText)
    return (label?.querySelector('input') as HTMLInputElement | null)?.value ?? ''
  }
  const hp80 = getInput('HP')
  setInput('Ур', '90')
  const hp90 = getInput('HP')
  const autoFilled = hp80 !== '' && hp90 !== '' && hp80 !== hp90
    && Number(getInput('SPD')) > 0 && Number(getInput('ATK')) > 0 && Number(getInput('DEF')) > 0
    && getInput('Effect RES') !== ''
  setInput('Ур', '80')
  setInput('HP', '123456')
  setInput('SPD', '111')
  setInput('ATK', '222')
  setInput('DEF', '333')
  setInput('Tough', '77')
  setInput('Effect RES', '0.25')
  const weakBtn = builder.querySelector<HTMLButtonElement>('.encounterWeakBtn[data-elem="Wind"]')
  weakBtn?.click()
  const weakToggled = weakBtn?.classList.contains('active') === true

  const previewText = enc.querySelector('.encounterSummaryPreview')?.textContent ?? ''
  const previewHasStats = previewText.includes('123') && previewText.includes('111')
  const persisted = JSON.parse(localStorage.getItem('FiniteHSR.simulation') || '{}')?.prefs?.custom?.waves?.[0]?.[0]
  const savedOk = persisted?.hp === 123456 && persisted?.spd === 111 && persisted?.atk === 222
    && persisted?.def === 333 && persisted?.toughness === 77 && persisted?.effectRes === 0.25
    && Array.isArray(persisted?.weaknesses) && persisted.weaknesses.includes('Wind')

  const runBtn = host.querySelector<HTMLButtonElement>('.simRunBtn')!
  await runBtn.onclick?.call(runBtn, undefined as unknown as PointerEvent)
  await new Promise(resolve => setTimeout(resolve, 300))
  const status = doc.getElementById('statusBar')?.textContent ?? ''
  const results = host.querySelector('.simResults')?.textContent ?? ''

  // Remount the panel like a page refresh: restored prefs must repopulate edited fields.
  const reloadHost = doc.createElement('div')
  doc.body.append(reloadHost)
  initSimulationPanel(reloadHost, new PartyStore())
  const reloadedBuilder = enc.querySelector<HTMLElement>('.encounterBuilder')!
  const reloadedValue = (labelText: string): string => {
    const label = [...reloadedBuilder.querySelectorAll<HTMLLabelElement>('label')]
      .find(l => (l.textContent ?? '').trim() === labelText)
    return (label?.querySelector('input') as HTMLInputElement | null)?.value ?? ''
  }
  const restoredOk = reloadedValue('HP') === '123456' && reloadedValue('SPD') === '111'
    && reloadedValue('ATK') === '222' && reloadedValue('DEF') === '333'
    && reloadedValue('Tough') === '77' && reloadedValue('Effect RES') === '0.25'
    && enc.querySelector<HTMLButtonElement>('.encounterWeakBtn[data-elem="Wind"]')?.classList.contains('active') === true

  builder.querySelector<HTMLButtonElement>('.addWaveBtn')?.click()
  const waves = builder.querySelectorAll('.encounterWave').length
  builder.querySelector<HTMLButtonElement>('.addGroupBtn')?.click()
  const groups = builder.querySelectorAll('.encounterGroup').length

  return [
    { name: 'custom encounter is active and the wave builder is visible', ok: customActive && builderVisible, detail: `active=${customActive} visible=${builderVisible}` },
    { name: 'enemy picker fills the builder group', ok: picked.length > 0 && !/Выбрать врага/.test(picked), detail: picked || 'empty' },
    { name: 'changing level auto-fills stats at that level', ok: autoFilled, detail: `hp80=${hp80} hp90=${hp90} spd=${getInput('SPD')} er=${getInput('Effect RES')}` },
    { name: 'stats and weaknesses can be edited', ok: previewHasStats && weakToggled, detail: `preview=${previewHasStats} wind=${weakToggled}` },
    { name: 'edited custom group is persisted to localStorage', ok: savedOk, detail: `saved=${JSON.stringify(persisted ?? null).slice(0, 80)}` },
    { name: 'page reload restores the modified custom encounter', ok: restoredOk, detail: `hp=${reloadedValue('HP')} spd=${reloadedValue('SPD')} tough=${reloadedValue('Tough')} er=${reloadedValue('Effect RES')}` },
    { name: 'waves and groups can be added', ok: waves === 2 && groups >= 2, detail: `waves=${waves} groups=${groups}` },
    { name: 'custom encounter runs from the simulation tab', ok: status === '' && /ПОБЕДА|ПОРАЖЕНИЕ|Боевой журнал/.test(results), detail: status || results.slice(0, 40) },
  ]
}
