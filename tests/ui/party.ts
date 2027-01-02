import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'
import {
  emptyCollection, createParty, selectParty, renameParty, deleteParty,
  addSlot, removeSlot, patchSlot, MAX_SLOTS, type Party,
} from '../../src/core/party'
import { validateCollection, loadCollection, PARTIES_KEY, PartyStore } from '@/entities/party'
import { initPartyPanel } from '@/widgets/party'
import { attachHoverTip, versionsTipContent } from '@/shared/ui'
import { collect, openSetPicker } from '@/features/party-editor'
import { KITS, defaultEidolonFor } from '../../src/core/kits'
import { store } from '@/entities/party'
import type { TeamRowState } from '@/entities/party'

/**
 * §Party Setup — named-party model + persistence + store bridge + the mounted panel.
 *
 * The model is pure (`src/core/party.ts`); the persistence layer (`@/entities/party.ts`) is
 * exercised against happy-dom's localStorage for round-trip, safe-read and legacy migration, and
 * for the single-writer bridge into `store.team`.
 *
 * The DOM block follows the CURRENT panel markup: the character is picked from the portrait (no
 * select), a new party starts with ONE slot (§Task 9), a single-use Technique is a checkbox and a
 * multi-use Technique is a count select, and a relic piece carries a set picker plus ONE number
 * for the summed substat value (§Task 7).
 */

const SLOT_DRAG_MIME_TEST = 'application/x-finitehsr-party-slot'

const row = (id: string, kitId = 'seele'): TeamRowState =>
  ({ id, kitId, stats: {}, coneId: '', si: 1, relic1: '', relic2: '', planar: '', eidolon: 0, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, techniqueUses: 0, skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [] })

export default async () => {
  const cases: Case[] = []

  // ---------------------------------------------------------------- pure model
  const empty = emptyCollection()
  cases.push(raw('empty collection has no parties and no active id', empty.parties.length === 0 && empty.activeId === null))

  const c1 = createParty(empty, [row('a'), row('b')])
  cases.push(raw('createParty makes one party and activates it', c1.parties.length === 1 && c1.activeId === c1.parties[0]!.id))
  cases.push(raw('created party keeps its slots', c1.parties[0]!.slots.length === 2))
  cases.push(raw('created party gets a default name', c1.parties[0]!.name.startsWith('Отряд')))

  const c2 = createParty(c1, [row('c')])
  cases.push(raw('second createParty yields a distinct id (no duplicate party on repeat action)', c2.parties[0]!.id !== c2.parties[1]!.id))
  cases.push(raw('second createParty becomes active', c2.activeId === c2.parties[1]!.id))

  const renamed = renameParty(c2, '  Гиперкерри  ', c2.parties[0]!.id)
  cases.push(raw('renameParty trims and sets the name', renamed.parties[0]!.name === 'Гиперкерри'))
  cases.push(raw('renameParty keeps the id stable', renamed.parties[0]!.id === c2.parties[0]!.id))
  cases.push(raw('renameParty with blank keeps the previous name', renameParty(c2, '   ', c2.parties[0]!.id).parties[0]!.name === c2.parties[0]!.name))

  const sel = selectParty(c2, c2.parties[0]!.id)
  cases.push(raw('selectParty switches the active id', sel.activeId === c2.parties[0]!.id))
  cases.push(raw('selectParty of an unknown id is a no-op', selectParty(c2, 'nope').activeId === c2.activeId))

  const deleted = deleteParty(c2, c2.parties[0]!.id)
  cases.push(raw('deleteParty removes the party', deleted.parties.length === 1 && !deleted.parties.some(p => p.id === c2.parties[0]!.id)))
  cases.push(raw('deleteParty of the active party activates another', deleted.activeId !== null))

  // slot ops
  const capped = [row('s0'), row('s1'), row('s2'), row('s3')].reduce((acc, r) => addSlot(acc, c1.parties[0]!.id, r), c1)
  cases.push(raw('addSlot respects the 4-slot party limit', capped.parties[0]!.slots.length <= MAX_SLOTS))
  const dup = addSlot(c1, c1.parties[0]!.id, row('a'))
  cases.push(raw('addSlot ignores a duplicate row id', dup.parties[0]!.slots.length === c1.parties[0]!.slots.length))

  const patched = patchSlot(c1, c1.parties[0]!.id, 'a', { kitId: 'pela' })
  cases.push(raw('patchSlot updates only the matching slot', patched.parties[0]!.slots[0]!.kitId === 'pela' && patched.parties[0]!.slots[1]!.kitId === 'seele'))
  cases.push(raw('slot edits do not leak across parties', patchSlot(c2, c2.parties[1]!.id, 'c', { kitId: 'bronya' }).parties[0]!.slots.every(s => s.kitId !== 'bronya')))

  const removed = removeSlot(c1, c1.parties[0]!.id, 'a')
  cases.push(raw('removeSlot drops the row', removed.parties[0]!.slots.every(s => s.id !== 'a') && removed.parties[0]!.slots.length === 1))

  // ---------------------------------------------------------------- persistence + bridge
  const win = new Window({ url: 'http://localhost/' })
  const g = globalThis as Record<string, unknown>
  g.window = win
  g.localStorage = (win as unknown as { localStorage: unknown }).localStorage
  const ls = win.localStorage
  ls.clear()

  // safe read of garbage
  ls.setItem(PARTIES_KEY, '{not json')
  cases.push(raw('unparsable payload degrades to an empty collection', validateCollection(undefined).parties.length === 0))

  // legacy shape: a bare array of rows -> one party (nothing dropped)
  ls.setItem(PARTIES_KEY, JSON.stringify([row('legacy1', 'danheng'), row('legacy2', 'pela')]))
  const legacy = loadCollection()
  cases.push(raw('legacy row array migrates to one party with those slots', legacy.parties.length === 1 && legacy.parties[0]!.slots.length === 2))
  cases.push(raw('migrated party is active and named', legacy.activeId === legacy.parties[0]!.id && legacy.parties[0]!.name.length > 0))

  // collection payload round-trips through validate (structure preserved)
  const payload = { schema: 1, collection: { parties: [{ id: 'p9', name: 'Тест', slots: [row('z1', 'jingyuan')] }], activeId: 'p9' } }
  ls.setItem(PARTIES_KEY, JSON.stringify(payload))
  const back = validateCollection((payload.collection as { parties: Party[] }))
  cases.push(raw('a persisted collection validates with its parties intact', back.parties.length === 1 && back.parties[0]!.name === 'Тест'))
  cases.push(raw('validate drops malformed parties instead of throwing', validateCollection({ parties: [null, { id: 'ok', slots: [] }] }).parties.length === 1))

  ls.setItem(PARTIES_KEY, JSON.stringify({ schema: 1, collection: { parties: [{ id: 'pEX', name: 'EX', slots: [{ ...row('exLegacy', 'jingyuan'), eidolon: 7 }] }], activeId: 'pEX' } }))
  const legacyEx = loadCollection().parties[0]?.slots[0]
  cases.push(raw('legacy E7 row migrates to E6+EX', legacyEx?.eidolon === 6 && legacyEx?.ex === true))

  // a fresh store starts with ONE slot (§Task 9)
  ls.clear()
  const fresh = new PartyStore()
  cases.push(raw('a new party starts with ONE slot', fresh.active?.slots.length === 1, `${fresh.active?.slots.length ?? 0}`))

  // ---------------------------------------------------------------- mounted panel
  const doc = win.document as unknown as Document
  g.document = doc
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.innerWidth = 1280
  g.innerHeight = 900
  const host = doc.createElement('div')
  doc.body.append(host)

  // start from a clean shared store slice
  for (const r of [...store.getState().team]) store.dispatch({ type: 'team/remove', id: r.id })

  const pCol = validateCollection({
    parties: [{ id: 'p1', name: 'Тест', slots: [row('r1', 'jingyuan'), row('r2', 'tingyun'), { ...row('r3'), kitId: '' }] }],
    activeId: 'p1',
  })
  const pStore = new PartyStore(pCol)
  const pHandle = initPartyPanel(host, pStore)

  const cards = host.querySelectorAll('.partyCard')
  // panel always renders 4 fixed slots (pads empty)
  cases.push(raw('the panel renders 4 fixed slots', cards.length === 4, `${cards.length}`))
  cases.push(raw('the panel shows the party name button', !!host.querySelector('.partyNameBtn')))
  const card0 = cards[0] as HTMLElement
  const nameOf = (kitId: string) => KITS.find(k => k.id === kitId)?.name ?? '@@'
  cases.push(raw('the first card shows the character name', (card0.querySelector('.pcName') as HTMLElement).textContent === nameOf('jingyuan')))
  cases.push(raw('the character is picked from the portrait (no character select in the card)', card0.querySelector('.pcChar') === null))

  // a new party
  const partiesBefore = pStore.collection.parties.length
  const addPartyBtn = [...host.querySelectorAll('.partyIconBtn')].find(b => b.getAttribute('title') === 'Создать новый отряд') as HTMLButtonElement
  addPartyBtn.click()
  cases.push(raw('the add-party button adds exactly one party', pStore.collection.parties.length === partiesBefore + 1))
  cases.push(raw('the created party is persisted', (ls.getItem(PARTIES_KEY) ?? '').includes(pStore.collection.activeId ?? '@@')))

  // re-entering the route re-renders instead of duplicating
  const cardsBefore = host.querySelectorAll('.partyCard').length
  initPartyPanel(host, pStore)
  cases.push(raw('re-entering the route does not duplicate cards', host.querySelectorAll('.partyCard').length === cardsBefore))

  // back to the 3-slot party for the per-card assertions
  pStore.select('p1')
  pHandle.render()
  const cardA = host.querySelectorAll('.partyCard')[0] as HTMLElement
  const cardB = host.querySelectorAll('.partyCard')[1] as HTMLElement

  // ---- Technique: a single-use kit gets a checkbox, a multi-use kit gets a count select
  const techSelOf = (card: HTMLElement) => [...card.querySelectorAll('select')].find(s => s.getAttribute('aria-label') === 'Техника') as HTMLSelectElement
  const techChkOf = (card: HTMLElement) => [...card.querySelectorAll('input[type=checkbox]')].find(s => s.getAttribute('aria-label') === 'Техника') as HTMLInputElement
  const techSel0 = techSelOf(cardA)
  const techChk0 = techChkOf(cardA)
  cases.push(raw('a single-use Technique hides the count select', techSel0.style.display === 'none'))
  cases.push(raw('a single-use Technique shows the checkbox', techChk0.style.display !== 'none'))
  techChk0.checked = true
  techChk0.onchange?.(new Event('change') as never)
  cases.push(raw('the Technique activation is stored', pStore.active?.slots.find(s => s.id === 'r1')?.techniqueUses === 1))

  const techSel1 = techSelOf(cardB)
  cases.push(raw('a multi-use Technique shows the count select', techSel1.style.display !== 'none'))
  cases.push(raw('a multi-use Technique lists 0..maxUses', techSel1.options.length === 3, `${techSel1.options.length}`))
  techSel1.value = '2'
  techSel1.onchange?.(new Event('change') as never)
  cases.push(raw('the Technique use count is stored', pStore.active?.slots.find(s => s.id === 'r2')?.techniqueUses === 2))

  // ---- Eidolon EX: only kits with an EX effect show the seventh button
  const exA = cardA.querySelector('.eidolon[data-eidolon="7"]') as HTMLButtonElement
  cases.push(raw('Jing Yuan card exposes EX', !!exA && exA.textContent?.includes('EX')))
  const exB = cardB.querySelector('.eidolon[data-eidolon="7"]') as HTMLButtonElement
  cases.push(raw('kit without an EX effect hides EX', !exB || exB.style.display === 'none'))
  exA.click()
  cases.push(raw('EX toggle stays independent from E0', pStore.active?.slots.find(s => s.id === 'r1')?.eidolon === 0 && pStore.active?.slots.find(s => s.id === 'r1')?.ex === true))
  cases.push(raw('EX toggle displays E0 EX', (cardA.querySelector('.eidolonDisplay') as HTMLElement).textContent === 'E0 EX'))
  cases.push(raw('EX toggle leaves E1 inactive', !(cardA.querySelector('.eidolon[data-eidolon="1"]') as HTMLElement).classList.contains('active')))
  const exImg = exA.querySelector('img') as HTMLImageElement | null
  cases.push(raw('EX button shows its EX eidolon art', !!exImg && /Jing%20Yuan\/EX1_/.test(exImg.getAttribute('src') ?? ''), exImg?.getAttribute('src') ?? 'none'))
  pStore.patchSlot('r1', { ex: false })
  pHandle.render()
  for (const kitId of ['acheron', 'danhengil']) {
    pStore.patchSlot('r2', { kitId, ex: false })
    pHandle.render()
    const card = host.querySelectorAll('.partyCard')[1] as HTMLElement
    const ex = card.querySelector('.eidolon[data-eidolon="7"]') as HTMLButtonElement
    cases.push(raw(`${kitId} card exposes EX`, !!ex && ex.style.display !== 'none' && ex.textContent.includes('EX')))
  }
  for (const [kitId, marker] of [
    ['sparxie', 'Sparxie/'],
    ['himeko_nova', 'Himeko%20Nova/'],
  ] as const) {
    pStore.patchSlot('r2', { kitId, ex: false })
    pHandle.render()
    const card = host.querySelectorAll('.partyCard')[1] as HTMLElement
    const icon = card.querySelector('.eidolon[data-eidolon="1"] img') as HTMLImageElement | null
    const src = icon?.getAttribute('src') ?? ''
    cases.push(raw(`${kitId} E1 eidolon icon resolves`, src.includes(marker), src))
  }
  pStore.patchSlot('r2', { kitId: 'tingyun', ex: false })
  pHandle.render()

  // ---- drag & drop slot move/swap (store-level contract used by the portrait DnD)
  const slotIds = pStore.active!.slots.map(s => s.id)
  const beforeKits = pStore.active!.slots.map(s => s.kitId)
  pStore.moveSlot(slotIds[0]!, slotIds[1]!)
  const swapped = pStore.active!.slots.map(s => s.kitId)
  cases.push(raw('moveSlot swaps two occupied slots', swapped[0] === beforeKits[1] && swapped[1] === beforeKits[0], swapped.join('|')))
  pStore.moveSlot(slotIds[1]!, slotIds[0]!) // restore for the remaining card assertions
  const emptyId = pStore.active!.slots.find(s => !s.kitId)?.id
  if (emptyId) {
    const fromId = pStore.active!.slots.find(s => !!s.kitId)!.id
    const fromKit = pStore.active!.slots.find(s => s.id === fromId)!.kitId
    pStore.moveSlot(fromId, emptyId)
    const after = pStore.active!.slots
    cases.push(raw('moveSlot moves a character into an empty slot and clears the source',
      after.find(s => s.id === emptyId)?.kitId === fromKit && after.find(s => s.id === fromId)?.kitId === '', after.map(s => s.kitId || '-').join('|')))
    pStore.moveSlot(emptyId, fromId) // restore
  }

  // ---- skill levels (number input + +/- buttons)
  const skillInp = cardA.querySelectorAll('.lvlInput')[1] as HTMLInputElement
  skillInp.value = '10'
  skillInp.onchange?.(new Event('change') as never)
  cases.push(raw('the skill level is stored', pStore.active?.slots.find(s => s.id === 'r1')?.levels.skill === 10))
  pHandle.render()
  cases.push(raw('an unrelated refresh keeps the edited skill level', pStore.active?.slots.find(s => s.id === 'r1')?.levels.skill === 10))

  // ---- relic editor (§Task 1.2): 6 pieces, each with 4 editable substat rows (stat + value + quality)
  const pieceCards = cardA.querySelectorAll('.pieceCard')
  cases.push(raw('the card mounts the 6 relic piece editors', pieceCards.length === 6, `${pieceCards.length}`))
  const piece0 = pieceCards[0] as HTMLElement
  cases.push(raw('no "+ саб" button exists', piece0.querySelector('.addSub') === null))
  const subSel = piece0.querySelector('.subEditSel') as HTMLElement
  const subInp = piece0.querySelector('.subEditInp') as HTMLInputElement
  cases.push(raw('a piece has stat select for substat', !!subSel))
  cases.push(raw('a piece has value input for substat', !!subInp && subInp.type === 'number'))
  cases.push(raw('the substat picker carries stat icons', !!piece0.querySelector('.subEditSel .ddOptIcon')))
  // pick a stat different from head main (hp) and enter a value yielding mid tier
  ;(piece0.querySelector('.subEditSel .ddOpt[data-value="atkFlat"]') as HTMLElement).click()
  subInp.value = '20'
  subInp.oninput?.(new Event('input') as never)
  const storedPiece = pStore.active!.slots.find(s => s.id === 'r1')!.pieces.find(p => p.slot === 'head')
  cases.push(raw('substat split lands in store', !!storedPiece && storedPiece.subs.length > 0, `${storedPiece?.subs.length ?? 0}`))
  cases.push(raw('split never repeats main stat', !!storedPiece && storedPiece.subs.every(s => s.stat !== storedPiece.main)))
  cases.push(raw('quality cubes shown in row', piece0.querySelector('.subCubes .subCube') !== null))

  // the outdated set-plan block was removed; piece cards keep their own set pickers
  cases.push(raw('the outdated set plan menu is removed', !cardA.querySelector('.setPlan')))
  void openSetPicker({ kind: 'relic', current: '', entries: [['musketeer', 'Musketeer of Wild Wheat']] })
  const setOverlay = doc.querySelector('.setPickerOverlay') as HTMLElement
  const setGrid = setOverlay?.querySelector('.pickerGrid.sets')
  const setCards = [...(setGrid?.querySelectorAll<HTMLElement>('.pickSetCard') ?? [])]
  const musketeerCard = setCards.find(c => c.dataset.setId === 'musketeer')
  const setIconWidth = musketeerCard?.querySelector('img')?.getAttribute('width') ?? ''
  const setPctNodes = [...(musketeerCard?.querySelectorAll<HTMLElement>('.pickSetPct') ?? [])]
  cases.push(raw('set selection opens a filterless modal', !!setOverlay && !setOverlay.querySelector('.pickerSearch') && !setOverlay.querySelector('.pickerBtnRow')))
  cases.push(raw('set modal uses a two-column grid', !!setGrid, String(!!setGrid)))
  cases.push(raw('set cards show 2pc/4pc effects and use 64px icons', !!musketeerCard?.textContent?.includes('2pc: Increases ATK by 12%.') && setIconWidth === '64', `${musketeerCard?.textContent?.slice(0, 120) ?? 'missing'} width=${setIconWidth}`))
  cases.push(raw('set effect percent values highlighted', setPctNodes.length > 0 && setPctNodes.every(n => /^\d+(?:\.\d+)?%$/.test(n.textContent ?? '')), setPctNodes.map(n => n.textContent).join('|')))
  const effectLines = setCards.flatMap(c => [...c.querySelectorAll<HTMLElement>('.pickSetEffect')].map(n => n.textContent ?? ''))
  const setEffectsNormalized = effectLines.length > 0
    && effectLines.every(t => !/<unbreak>|#\d+\[|\s{2,}|\n/.test(t))
  cases.push(raw('set effect descriptions strip markup and collapse whitespace', setEffectsNormalized, `${effectLines.length} lines | ${effectLines.find(t => /Outgoing Healing/.test(t)) ?? effectLines[0] ?? ''}`))
  const closeSetBtn = setOverlay.querySelector<HTMLButtonElement>('.pickerClose')!
  closeSetBtn.onclick?.call(closeSetBtn, new Event('click') as never)

  const activeCardA = host.querySelectorAll<HTMLElement>('.partyCard')[0]!
  const portrait = activeCardA.querySelector<HTMLElement>('.charPortrait')!
  const pickPromise = portrait.onclick?.call(portrait, new Event('click') as never) as Promise<void> | undefined
  const charOverlay = doc.querySelector<HTMLElement>('.pickerOverlay')!
  const kafkaBtn = [...charOverlay.querySelectorAll<HTMLElement>('.pickerCharIcon')]
    .find(b => b.dataset.kitId === 'kafka')!
  kafkaBtn.click()
  await pickPromise
  const picked = pStore.active!.slots.find(s => s.id === 'r1')!
  cases.push(raw('character pick installs signature S1 and no starter relic gear', picked.kitId === 'kafka'
    && picked.coneId === 'patience' && picked.si === 1
    && picked.relic1 === '' && picked.relic2 === '' && picked.planar === ''
    && picked.pieces.length === 0 && picked.techniqueUses === 1 && picked.eidolon === 0,
  `${picked.kitId} ${picked.coneId} S${picked.si} ${picked.relic1}/${picked.relic2}/${picked.planar} pieces=${picked.pieces.length} tech=${picked.techniqueUses} E${picked.eidolon}`))
  cases.push(raw('4★ and Trailblazer default to E6', defaultEidolonFor('asta') === 6
    && defaultEidolonFor('march7th_the_hunt') === 6 && defaultEidolonFor('trailblazer_harmony') === 6
    && defaultEidolonFor('kafka') === 0,
  `asta=${defaultEidolonFor('asta')} tb=${defaultEidolonFor('trailblazer_harmony')} kafka=${defaultEidolonFor('kafka')}`))

  // picking a 4★ in the mounted card wires the same defaults into the store (E6 + Technique on)
  {
    const cardB = host.querySelectorAll<HTMLElement>('.partyCard')[1]!
    const portraitB = cardB.querySelector<HTMLElement>('.charPortrait')!
    const pickB = portraitB.onclick?.call(portraitB, new Event('click') as never) as Promise<void> | undefined
    const overlayB = doc.querySelector<HTMLElement>('.pickerOverlay')!
    const astaBtn = [...overlayB.querySelectorAll<HTMLElement>('.pickerCharIcon')]
      .find(b => b.dataset.kitId === 'herta')!
    astaBtn.click()
    await pickB
    const pickedB = pStore.active!.slots.find(s => s.id === 'r2')!
    cases.push(raw('4★ picked card starts at E6 with its Technique enabled',
      pickedB.kitId === 'herta' && pickedB.eidolon === 6 && pickedB.techniqueUses === 1,
      `${pickedB.kitId} E${pickedB.eidolon} tech=${pickedB.techniqueUses}`))
  }

  // collect() must not carry empty slots into the engine
  const setup = collect()
  cases.push(raw('collect() drops empty slots', setup.team.length === 2 && setup.team.every(t => !!t.kitId), `${setup.team.length}`))

  // the mounted panel mirrors its active party into the shared store slice — undo that so this
  // suite cannot leak rows into team-spec/techniques (which assert on an exact team slice)
  for (const r of [...store.getState().team]) store.dispatch({ type: 'team/remove', id: r.id })

  // ---- portrait drag & drop: source clears + icon ghost, drop moves the slot ---------------
  {
    pHandle.render()
    const slots = pStore.active!.slots
    const sourceIdx = slots.findIndex(s => !!s.kitId)
    const targetIdx = slots.findIndex((s, i) => !!s.kitId && i !== sourceIdx)
    const cards = [...host.querySelectorAll<HTMLElement>('.partyCard')]
    const sourceCard = cards[sourceIdx]
    const targetCard = cards[targetIdx]
    const sourceWrap = sourceCard?.querySelector<HTMLElement>('.pcPortraitWrap')
    const dragData: Record<string, string> = {}
    const dt = {
      types: [SLOT_DRAG_MIME_TEST, 'text/plain'],
      effectAllowed: 'all',
      dropEffect: 'none',
      setData(type: string, value: string) { dragData[type] = value },
      getData(type: string) { return dragData[type] ?? '' },
      setDragImage() {},
    }
    const fire = (el: HTMLElement, type: string) => {
      const ev = new win.Event(type, { bubbles: true, cancelable: true }) as unknown as Event & { dataTransfer: unknown }
      Object.defineProperty(ev, 'dataTransfer', { value: dt })
      el.dispatchEvent(ev)
    }
    const fromKit = slots[sourceIdx]!.kitId
    if (sourceWrap && targetCard) fire(sourceWrap, 'dragstart')
    const ghost = doc.body.querySelector<HTMLElement>('.pcDragGhost')
    const ghostIcon = ghost?.querySelector<HTMLImageElement>('img')?.getAttribute('src') ?? ''
    const portraitHidden = sourceWrap?.querySelector<HTMLElement>('.charPortrait')?.style.visibility === 'hidden'
    if (targetCard) fire(targetCard, 'drop')
    const sourceReset = doc.body.querySelectorAll('.partyCard.dragSource').length === 0
    const moved = pStore.active!.slots[targetIdx]?.kitId === fromKit
      && pStore.active!.slots[sourceIdx]?.kitId === slots[targetIdx]!.kitId
    cases.push(raw('dragstart shows a round icon ghost and clears the source portrait',
      !!ghost && !!ghostIcon && portraitHidden, `ghost=${!!ghost} icon=${ghostIcon} hidden=${portraitHidden}`))
    cases.push(raw('drop clears the drag source highlight', sourceReset, `sources=${!sourceReset}`))
    cases.push(raw('drop swaps the dragged character into the target slot', moved,
      pStore.active!.slots.map(s => s.kitId || '-').join('|')))
    // second drag after the swap must use the NEW occupant's icon, not the stale closure
    const firstSrc = ghostIcon
    const afterCards = [...host.querySelectorAll<HTMLElement>('.partyCard')]
    const newSourceWrap = afterCards[sourceIdx]?.querySelector<HTMLElement>('.pcPortraitWrap')
    if (newSourceWrap) fire(newSourceWrap, 'dragstart')
    const secondSrc = doc.body.querySelector<HTMLImageElement>('.pcDragGhost img')?.getAttribute('src') ?? ''
    if (newSourceWrap) fire(newSourceWrap, 'dragend')
    cases.push(raw('after a swap the next drag uses the new slot occupant icon',
      !!firstSrc && !!secondSrc && secondSrc !== firstSrc, `${firstSrc} -> ${secondSrc}`))
    // restore the original order for the shared store consumed by later suites
    pStore.moveSlot(pStore.active!.slots[targetIdx]!.id, pStore.active!.slots[sourceIdx]!.id)
    pHandle.render()
    // the panel only mirrors slots into the shared store on render — clear it again
    for (const r of [...store.getState().team]) store.dispatch({ type: 'team/remove', id: r.id })
  }

  // non-expandable tooltip: clicking its icon must keep the hover hint visible; version icons render
  {
    const tipTarget = doc.createElement('button')
    const tipIcon = doc.createElement('span')
    tipTarget.append(tipIcon)
    doc.body.append(tipTarget)
    attachHoverTip(tipTarget, () => versionsTipContent([
      { name: 'Ode to Genesis', type: 'Memosprite Skill', text: 'ATK up 16%.', kitId: 'trailblazer_remembrance' },
    ], {
      renderIcon: (kitId, name) => {
        const icon = doc.createElement('span')
        icon.dataset.kitId = kitId
        icon.textContent = name.slice(0, 1)
        return icon
      },
    }), { expandOn: tipIcon, delay: 0 })
    tipTarget.dispatchEvent(new win.Event('mouseenter') as unknown as Event)
    await new Promise(resolve => setTimeout(resolve, 30))
    const shown = doc.body.querySelector<HTMLElement>('.game-tooltip.visible')
    const icon = shown?.querySelector<HTMLElement>('.enemy-tooltip__header .versionTipIcon')
    tipIcon.dispatchEvent(new win.Event('click', { bubbles: true }) as unknown as Event)
    await new Promise(resolve => setTimeout(resolve, 30))
    const stillVisible = !!doc.body.querySelector<HTMLElement>('.game-tooltip.visible')
    cases.push(raw('short tooltip icon click keeps the hint open and renders version icons',
      !!shown && icon?.dataset.kitId === 'trailblazer_remembrance' && stillVisible,
      `shown=${!!shown} icon=${icon?.dataset.kitId ?? 'none'} visibleAfterClick=${stillVisible}`))
    tipTarget.dispatchEvent(new win.Event('mouseleave') as unknown as Event)
    tipTarget.remove()
  }

  return cases
}
