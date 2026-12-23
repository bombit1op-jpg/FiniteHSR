/**
 * Battle params window: encounter-mode buttons, endgame mode buttons, and the MoC version picker.
 *
 * Pins the UI contract only:
 *  - encounter selection mounts in its own tab (#encounterRoot), simulation keeps the run controls,
 *  - "Готовый энкаунтер" / "Эндгейм" are buttons (not radios); "Свой энкаунтер" is a disabled stub,
 *  - endgame exposes four mode buttons, only MoC is live,
 *  - "+ Выбрать версию" opens a picker with one card per MoC version: name, version, MoC buff,
 *    then both rooms of the last stage with icons, Toughness/HP/SPD/Effect RES and weaknesses,
 *  - stage defaults to the max stage; First Half / Second Half pick the room,
 *  - simulation battle params preview only the enemy icons per wave,
 *  - choosing a version updates the panel label.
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
  doc.body.innerHTML = '<div id="simulationRoot"></div><div id="encounterRoot"></div>'

  const { PartyStore } = await import('@/entities/party')
  const { initSimulationPanel } = await import('@/widgets/simulation')
  const { endgameVersions } = await import('../../src/core/endgame')
  const host = doc.getElementById('simulationRoot') as HTMLElement
  const encHost = doc.getElementById('encounterRoot') as HTMLElement
  initSimulationPanel(host, new PartyStore())

  const presetWaves = [...host.querySelectorAll('.simEncounterWave')].length
  const modeBtns = [...encHost.querySelectorAll<HTMLButtonElement>('.encounterModeBtn')]
  const customBtn = modeBtns.find(b => b.dataset.mode === 'custom')!
  const endgameBtn = modeBtns.find(b => b.dataset.mode === 'endgame')!
  const customDefault = customBtn.classList.contains('active') && !customBtn.disabled
  const builderDefault = (encHost.querySelector<HTMLElement>('.encounterBuilder')?.parentElement?.style.display ?? 'none') !== 'none'

  endgameBtn.click()
  const settingsEl = encHost.querySelector<HTMLElement>('.encounter-settings')
  const endgameVisible = settingsEl?.dataset.mode === 'endgame' && encHost.querySelectorAll('.toolbar-group[data-when="endgame"]').length >= 4
  const egModeBtns = [...encHost.querySelectorAll<HTMLButtonElement>('.endgameModeBtn')]
  const stubs = egModeBtns.filter(b => b.disabled).map(b => b.dataset.mode)
  const mocBtn = egModeBtns.find(b => b.dataset.mode === 'MoC')!
  const versionBtn = encHost.querySelector<HTMLButtonElement>('.endgameVersionBtn')!
  versionBtn.click()

  const overlay = doc.querySelector<HTMLElement>('.endgamePickerOverlay')!
  const cards = [...(overlay?.querySelectorAll<HTMLButtonElement>('.egVersionCard') ?? [])]
  const first = cards.find(c => c.dataset.version === '1.0') ?? cards[0]
  const firstText = first?.textContent ?? ''
  const enemyCards = [...(first?.querySelectorAll<HTMLElement>('.egEnemyCard') ?? [])]
  const enemyIcons = first?.querySelectorAll('.egEnemyArt img').length ?? 0
  const weakIcons = first?.querySelectorAll('.egWeakIcon img').length ?? 0
  const waves = first?.querySelectorAll('.egWave').length ?? 0
  const caption = first?.querySelector('.egWaveCaption')?.textContent ?? ''
  const caption20 = cards.find(c => c.dataset.version === '2.0')?.querySelector('.egWaveCaption')?.textContent ?? ''
  const nodesInRow = first?.querySelector('.egNodesRow')?.children.length ?? 0
  const panel = overlay?.querySelector<HTMLElement>('.pickerPanel')
  const buffName = first?.querySelector('.egBuffName')?.textContent ?? ''
  const buffNums = first?.querySelectorAll('.egBuffDesc .pickSetPct').length ?? 0

  // Expected last stage + both rooms, each in the exact unit order of the first version.
  const { endgameSections, endgameStage } = await import('../../src/core/endgame')
  const sections = endgameSections('MoC', '1.0')
  const lastId = sections.reduce((best, s) => {
    const n = Number(/stage\s*(\d+)/i.exec(s.title)?.[1] ?? 0)
    const bn = Number(/stage\s*(\d+)/i.exec(best.title)?.[1] ?? 0)
    return n > bn ? s : best
  }, sections[0]!)
  const stage = endgameStage('MoC', '1.0', lastId.id)!
  const expectedNames: string[] = []
  for (const room of stage.rooms) for (const group of room.enemies) for (let i = 0; i < group.count; i++) expectedNames.push(group.name)
  const cardNames = enemyCards.map(c => c.querySelector('.egEnemyName')?.textContent ?? '')
  const nodeTags = [...(first?.querySelectorAll<HTMLElement>('.egWaveTag') ?? [])].map(n => (n.textContent ?? '').toLowerCase())

  const pickSecond = cards.find(c => c.dataset.version === '2.0') ?? cards.find(c => c !== first) ?? cards[1]
  const secondVersion = pickSecond?.dataset.version ?? ''
  pickSecond?.click()
  await new Promise(r => setTimeout(r, 0))
  const label = encHost.querySelector<HTMLElement>('.endgameVersionLabel')?.textContent ?? ''
  const roomBtns = [...encHost.querySelectorAll<HTMLButtonElement>('.endgameRoomBtn')]
  const roomLabels = roomBtns.map(b => b.textContent ?? '')
  roomBtns[1]?.click()
  const roomSel = encHost.querySelector<HTMLSelectElement>('.endgameRoomRow')?.parentElement?.querySelector('select')
  const roomChoice = roomSel?.value ?? ''
  const stageSel = encHost.querySelector<HTMLSelectElement>('.encounter-toolbar select.select-compact')
  const stageOptions = stageSel ? [...stageSel.options].map(o => o.textContent ?? '') : []
  const stageText = stageSel?.options[stageSel.selectedIndex]?.textContent ?? ''
  const stageOptionsCompact = stageOptions.length > 0 && stageOptions.every(t => !/комнат|циклов/.test(t))
  const secondSections = endgameSections('MoC', secondVersion)
  const maxStage = Math.max(...secondSections.map(s => Number(/stage\s*(\d+)/i.exec(s.title)?.[1] ?? 0)))
  const toolbar = encHost.querySelector<HTMLElement>('.encounter-toolbar')
  const noDuplicateLabels = !!toolbar
    && encHost.querySelectorAll('.encounter-toolbar .inline-label').length === 0
    && !/Стадия|Половина/.test(toolbar.textContent ?? '')
  const encounterCards = encHost.querySelectorAll('.encounterSummaryPreview .egEnemyCard').length
  const summaryLabel = host.querySelector('.simEncounterWaveLabel')?.textContent ?? ''
  const secondStage = endgameStage('MoC', secondVersion, stageSel?.value ?? '')!
  const chosenRoom = secondStage.rooms[1]!
  const chosenRoomCount = chosenRoom.enemies
    .reduce((n, group) => n + Math.max(1, group.count), 0)
  const summaryRows = host.querySelectorAll('.simEncounterWave').length
  const summaryIcons = host.querySelectorAll('.simEncounterWave .encounterEnemyIcon').length

  const expectedVersions = endgameVersions('MoC').length
  return [
    { name: 'encounter selection lives in its own tab', ok: encHost.querySelectorAll('.encounterModeBtn').length === 2 && !host.querySelector('.encounterModeBtn'), detail: `tab=${encHost.querySelectorAll('.encounterModeBtn').length} sim=${host.querySelectorAll('.encounterModeBtn').length}` },
    { name: 'two encounter-mode buttons, radios hidden', ok: modeBtns.length === 2 && !!encHost.querySelector('.encounterModeHidden'), detail: `${modeBtns.length} buttons` },
    { name: 'custom encounter is the default active mode with its builder', ok: customDefault && builderDefault, detail: `custom=${customDefault} builder=${builderDefault}` },
    { name: 'endgame panel opens and exposes four mode buttons', ok: endgameVisible && egModeBtns.length === 4, detail: `${egModeBtns.length} modes` },
    { name: 'PF / AS / AA are stubs, MoC is live', ok: stubs.join(',') === 'PF,AS,AA' && mocBtn.disabled === false && mocBtn.classList.contains('active'), detail: `stubs=${stubs.join(',')} moc=${mocBtn.disabled}` },
    { name: 'version picker lists every MoC version', ok: cards.length === expectedVersions, detail: `${cards.length}/${expectedVersions}` },
    { name: 'version card shows MoC name, version and active window', ok: /Favor of Amber|Memory of Chaos/.test(firstText) && /v1\.0/.test(firstText) && /2023-04-17\s*~\s*2023-05-15/.test(firstText), detail: firstText.slice(0, 90) },
    { name: 'header carries the MoC buff with orange numbers', ok: buffName.length > 0 && buffNums > 0, detail: `${buffName} nums=${buffNums}` },
    { name: 'the card previews the LAST stage of the version', ok: /stage\s*10/i.test(caption), detail: `${caption} vs ${lastId.title}` },
    { name: 'each version keeps its own maximum stage', ok: /stage\s*12/i.test(caption20), detail: `v2.0: ${caption20}` },
    { name: 'both rooms sit side by side', ok: nodesInRow >= 2, detail: `${nodesInRow} nodes in row` },
    { name: 'window is enlarged for the stage preview', ok: (panel?.style.width ?? '') === '96vw' && (panel?.style.height ?? '') === '92vh', detail: `${panel?.style.width ?? 'none'} x ${panel?.style.height ?? 'none'}` },
    { name: 'both rooms are shown in order', ok: nodeTags.join('|') === stage.rooms.map(r => r.id.toLowerCase()).join('|'), detail: `${nodeTags.join(' / ')}` },
    { name: 'enemy positions match the room order and count expansion', ok: cardNames.join('|') === expectedNames.join('|'), detail: `${cardNames.length} cards` },
    { name: 'each enemy card shows art, weaknesses, Toughness, HP, SPD, Effect RES', ok: waves > 0 && enemyCards.length > 0 && enemyIcons === enemyCards.length && weakIcons >= enemyCards.length && enemyCards.every(c => !!c.querySelector('.egStatRowHp') && c.querySelectorAll('.egStatPill').length >= 2), detail: `icons=${enemyIcons} weak=${weakIcons} cards=${enemyCards.length}` },
    { name: 'choosing a version updates the panel label', ok: !!secondVersion && label.includes(`v${secondVersion}`), detail: `${secondVersion} -> ${label}` },
    { name: 'stage defaults to the maximum stage', ok: stageText.includes(String(maxStage)), detail: `${stageText} (max ${maxStage})` },
    { name: 'party can be sent into either half', ok: roomBtns.length >= 2 && roomLabels.every((l, i) => l === `Node ${i + 1}`) && roomChoice === '1', detail: `${roomLabels.join(' / ')}, choice=${roomChoice}` },
    { name: 'stage dropdown keeps concise stage + rotation names', ok: stageOptionsCompact && stageOptions.length > 12, detail: `${stageOptions.length} options, selected=${stageText}` },
    { name: 'toolbar omits duplicate Stage and Half labels', ok: noDuplicateLabels, detail: toolbar?.textContent?.slice(0, 60) ?? 'none' },
    { name: 'battle params preview preset waves as icons only', ok: presetWaves > 0, detail: `${presetWaves} waves` },
    { name: 'MoC preview lists the chosen half wave by wave', ok: summaryRows === (chosenRoom.waves?.length ?? 1) && summaryIcons === chosenRoomCount, detail: `rows=${summaryRows}/${chosenRoom.waves?.length ?? 1} icons=${summaryIcons}/${chosenRoomCount}` },
    { name: 'simulation params name the wave', ok: summaryLabel === 'Волна 1', detail: summaryLabel || 'none' },
    { name: 'encounter tab previews full enemy cards, not icons', ok: encounterCards === secondStage.rooms.reduce((n, room) => n + room.enemies.reduce((m, g) => m + Math.max(1, g.count), 0), 0), detail: `cards=${encounterCards}/${secondStage.rooms.reduce((n, room) => n + room.enemies.reduce((m, g) => m + Math.max(1, g.count), 0), 0)}` },
  ]
}
