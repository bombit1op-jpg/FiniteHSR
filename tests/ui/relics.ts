import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'
import {
  convertEnkaPayload, fetchEnkaRelics, generateRelic, usefulSubstats, recommendedSets,
  recommendedMains, countUsefulRolls, relicToPiece, RELIC_SLOTS, RELIC_TOTAL_ROLLS, distributeUsefulRolls,
} from '../../src/core/relics'
import { RELIC_WEIGHTS } from '../../src/core/relicWeights'
import { RelicStore, loadRelics, RELICS_KEY, relicStore } from '../../src/ui/relicStore'
import { PartyStore, validateCollection } from '../../src/ui/partyStore'
import { initPartyPanel } from '../../src/ui/partyPanel'
import { initRelicsPanel } from '../../src/ui/relicPanel'
import { store } from '../../src/ui/store'
import type { TeamRowState } from '../../src/ui/store'

const row = (id: string, kitId = ''): TeamRowState =>
  ({ id, kitId, stats: {}, coneId: '', si: 1, relic1: '', relic2: '', planar: '', eidolon: 0, levels: { basic: 6, skill: 10, ult: 10, talent: 10 }, traces: true, techniqueUses: 0, skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [] })

const payload = {
  detailInfo: {
    avatarDetailList: [
      {
        avatarId: 1005,
        relicList: [
          { tid: 61011, level: 15, mainAffixId: 1, subAffixList: [
            { affixId: 8, cnt: 2, step: 1 },
            { affixId: 5, cnt: 1, step: 0 },
          ] },
          { tid: 61013, level: 15, mainAffixId: 4, subAffixList: [
            { affixId: 5, cnt: 3, step: 2 },
            { affixId: 7, cnt: 1, step: 0 },
          ] },
        ],
      },
    ],
  },
}

export default async () => {
  const cases: Case[] = []

  // ---------------------------------------------------------------- Enka conversion + dedupe
  const converted = convertEnkaPayload(payload, '100000001')
  cases.push(raw('Enka payload maps avatar 1005 to kafka and imports both relics', converted.items.length === 2
    && converted.characters.some(c => c.avatarId === '1005' && c.kitId === 'kafka'), `items=${converted.items.length}`))
  const head = converted.items.find(i => i.slot === 'head')!
  const body = converted.items.find(i => i.slot === 'body')!
  cases.push(raw('Enka relic maps set/part/main stats', head.setId === 'passerby' && head.main === 'hpFlat' && head.ownerKitId === 'kafka'
    && body.setId === 'passerby' && body.slot === 'body' && body.main === 'critRate'))
  const crit = head.subs.find(s => s.stat === 'critRate')
  const atkPct = head.subs.find(s => s.stat === 'atkPct')
  cases.push(raw('Enka sub affixes map to engine stats and roll spreads', !!crit && crit.rolls === 2 && crit.tier === 1
    && crit.spread?.join(',') === '1,0' && !!atkPct && atkPct.rolls === 1 && atkPct.tier === 0,
  `crit=${crit?.stat}/${crit?.rolls}/${crit?.spread?.join('.')} atk=${atkPct?.stat}`))

  const win = new Window({ url: 'http://localhost/' })
  const g = globalThis as Record<string, unknown>
  g.window = win
  g.localStorage = (win as unknown as { localStorage: unknown }).localStorage
  g.document = win.document
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.innerWidth = 1280
  g.innerHeight = 900
  const doc = win.document as unknown as Document
  const ls = win.localStorage
  ls.clear()

  // fetch wrapper + error path
  const fetched = await fetchEnkaRelics('100000001', (async () => ({
    ok: true, status: 200, json: async () => payload,
  })) as unknown as typeof fetch)
  cases.push(raw('fetchEnkaRelics parses a mocked Enka response', fetched.items.length === 2))
  let proxyCalls = 0
  const proxied = await fetchEnkaRelics('100000001', (async (url: string) => {
    proxyCalls++
    if (String(url).startsWith('/__enka-hsr')) {
      return { ok: true, status: 200, json: async () => ({ proxy: true, ok: true, status: 200, data: payload }) }
    }
    throw new Error('direct Enka request should not run when proxy works')
  }) as unknown as typeof fetch)
  cases.push(raw('fetchEnkaRelics uses the local Vite Enka proxy when available', proxied.items.length === 2 && proxyCalls === 1,
    `items=${proxied.items.length} calls=${proxyCalls}`))
  let fetchError = ''
  try {
    await fetchEnkaRelics('100000001', (async () => ({
      ok: false, status: 404, json: async () => ({ detail: 'Player not found' }),
    })) as unknown as typeof fetch)
  } catch (e) { fetchError = e instanceof Error ? e.message : String(e) }
  cases.push(raw('fetchEnkaRelics reports Enka HTTP errors', fetchError.includes('404') && fetchError.includes('Player not found'), fetchError))

  // store dedupe + persistence
  const rs = new RelicStore([])
  const added1 = rs.addImported(converted.items)
  const added2 = rs.addImported(convertEnkaPayload(payload, '100000001').items)
  cases.push(raw('repeated import of matching relics adds nothing', added1.length === 2 && added2.length === 0 && rs.all.length === 2,
    `${added1.length}/${rs.all.length}`))
  rs.replaceAll([])
  ls.removeItem(RELICS_KEY)
  cases.push(raw('relic persistence degrades to empty on missing/garbage payload', loadRelics().length === 0
    && (() => { ls.setItem(RELICS_KEY, '{bad json'); const x = loadRelics().length; ls.removeItem(RELICS_KEY); return x === 0 })()))

  // ---------------------------------------------------------------- generator
  const kafkaUseful = usefulSubstats('kafka')
  const rawPositive = Object.entries(RELIC_WEIGHTS.kafka.stats).filter(([, v]) => v > 0).length
  cases.push(raw('useful substats come from positive RELIC_WEIGHTS entries', kafkaUseful.includes('atkPct') && kafkaUseful.includes('spd')
    && kafkaUseful.includes('atkFlat') && !kafkaUseful.includes('critRate') && kafkaUseful.length >= rawPositive - 1,
  kafkaUseful.join(',')))
  cases.push(raw('recommended sets/mains prefill from kit metadata', !!recommendedSets('kafka').relic && !!recommendedSets('kafka').planar
    && recommendedMains('kafka').body === 'atkPct' && recommendedMains('kafka').hands === 'atkFlat'))
  const gen3 = generateRelic({ kitId: 'kafka', slot: 'hands', setId: 'passerby', main: 'atkFlat', usefulStats: ['critRate', 'critDmg'], usefulRolls: 3, rng: () => 0.4 })
  const genSubs = gen3.subs.map(s => (`${s.stat}:${s.rolls}:${(s.spread ?? []).join('.')}`)).join('|')
  cases.push(raw('generated relic has exactly 4 substats, 9 rolls and the requested useful rolls', gen3.slot === 'hands'
    && gen3.setId === 'passerby' && gen3.source === 'generated' && gen3.ownerKitId === 'kafka'
    && countUsefulRolls(gen3, ['critRate', 'critDmg']) === 3 && gen3.subs.length === 4
    && gen3.subs.every(s => s.stat !== gen3.main && s.rolls === (s.spread?.length ?? s.rolls) && s.rolls > 0)
    && gen3.subs.reduce((n, s) => n + s.rolls, 0) === RELIC_TOTAL_ROLLS,
  `subs=${genSubs}`))
  const genBody = generateRelic({ kitId: 'seele', slot: 'body', setId: 'musketeer', main: 'critRate', usefulStats: ['critRate', 'critDmg', 'atkPct'], usefulRolls: 2, rng: () => 0.2 })
  cases.push(raw('generator never rolls the main stat as a substat', genBody.main === 'critRate' && genBody.subs.length === 4
    && genBody.subs.every(s => s.stat !== 'critRate')
    && countUsefulRolls(genBody, ['critRate', 'critDmg', 'atkPct']) === 2, genBody.subs.map(s => s.stat).join(',')))
  const gen0 = generateRelic({ kitId: 'seele', slot: 'head', setId: 'musketeer', main: 'hpFlat', usefulStats: ['critRate', 'critDmg'], usefulRolls: 0 })
  cases.push(raw('zero useful rolls still makes 4 fully rolled substats', countUsefulRolls(gen0, ['critRate', 'critDmg']) === 0
    && gen0.subs.length === 4 && gen0.subs.every(s => s.rolls > 0)
    && gen0.subs.reduce((n, s) => n + s.rolls, 0) === RELIC_TOTAL_ROLLS,
  gen0.subs.map(s => `${s.stat}:${s.rolls}`).join(',')))
  const alloc = distributeUsefulRolls(5, RELIC_SLOTS.map(() => ({ usefulStats: ['critRate', 'critDmg', 'atkPct'], main: 'hpFlat' })), RELIC_TOTAL_ROLLS, () => 0.3)
  cases.push(raw('total useful rolls distribute across the generated set', alloc.length === 6
    && alloc.reduce((a, b) => a + b, 0) === 5 && alloc.every(n => n >= 0),
  alloc.join(',')))
  const distItem = generateRelic({ kitId: 'seele', slot: 'sphere', setId: 'sss', main: 'dmg:Quantum', usefulStats: ['critRate', 'critDmg'], usefulRolls: 5, rng: () => 0.1 })
  cases.push(raw('high useful roll count still yields 4 substats (1 filler line minimum)', distItem.subs.length === 4
    && countUsefulRolls(distItem, ['critRate', 'critDmg']) === 5
    && distItem.subs.some(s => s.stat !== 'critRate' && s.stat !== 'critDmg'), distItem.subs.map(s => s.stat).join(',')))

  // ---------------------------------------------------------------- mounted party + relic panel
  relicStore.replaceAll([])
  for (const r of [...store.getState().team]) store.dispatch({ type: 'team/remove', id: r.id })
  const host = doc.createElement('div')
  doc.body.append(host)
  const pStore = new PartyStore(validateCollection({
    parties: [{ id: 'p1', name: 'Тест', slots: [row('r1'), row('r2')] }],
    activeId: 'p1',
  }))
  const pHandle = initPartyPanel(host, pStore)

  // auto-equip imported relics when a character is added
  relicStore.addImported(convertEnkaPayload(payload, '100000001').items)
  pHandle.render()
  {
    const card = host.querySelectorAll<HTMLElement>('.partyCard')[0]!
    const portrait = card.querySelector<HTMLElement>('.charPortrait')!
    const pick = portrait.onclick?.call(portrait, new Event('click') as never) as Promise<void> | undefined
    const overlay = doc.querySelector<HTMLElement>('.pickerOverlay')!
    const kafkaBtn = [...overlay.querySelectorAll<HTMLElement>('.pickerCharIcon')].find(b => (b as HTMLElement).dataset.kitId === 'kafka')!
    kafkaBtn.click()
    await pick
    const picked = pStore.active!.slots.find(s => s.id === 'r1')!
    const headPiece = picked.pieces.find(p => p.slot === 'head')
    const headItem = relicStore.all.find(i => i.slot === 'head')!
    cases.push(raw('adding a character auto-equips imported relics for that character',
      picked.kitId === 'kafka' && headPiece?.relicId === headItem.id && picked.pieces.some(p => p.slot === 'body' && !!p.relicId)
      && picked.relic1 === 'passerby' && picked.planar === '' && picked.pieces.length === 2,
    `pieces=${picked.pieces.map(p => `${p.slot}:${p.relicId ? 'imported' : 'other'}`).join(',')}`))
    const pieceCard = [...host.querySelectorAll<HTMLElement>('.partyCard')[0]!.querySelectorAll<HTMLElement>('.pieceCard')][0]!
    const lockedInputs = [...pieceCard.querySelectorAll<HTMLInputElement>('input')].every(i => i.disabled)
    const lockedMain = [...pieceCard.querySelectorAll<HTMLSelectElement>('select')].every(s => s.disabled)
    const lockedSet = [...pieceCard.querySelectorAll<HTMLButtonElement>('.setPickerBtn')].every(b => b.disabled)
    cases.push(raw('imported relic piece is locked/read-only in the party card', pieceCard.classList.contains('locked')
      && lockedInputs && lockedMain && lockedSet, `locked=${pieceCard.classList.contains('locked')} inputs=${lockedInputs}`))
  }

  // picker from party card badge: lists slot relics and equips another one; uniqueness moves relic
  {
    const otherHead = relicStore.add({ ...relicStore.all.find(i => i.slot === 'head')!, id: 'manual-head-2', source: 'manual', subs: [] })
    const card = host.querySelectorAll<HTMLElement>('.partyCard')[0]!
    const headBadge = card.querySelectorAll<HTMLElement>('.pieceCard')[0]!.querySelector<HTMLElement>('.pieceBadge')!
    const click = headBadge.onclick?.call(headBadge, new Event('click') as never) as Promise<void> | undefined
    const overlay = doc.querySelector<HTMLElement>('.relicPickerOverlay')!
    const rows = [...overlay.querySelectorAll<HTMLElement>('.relicPickRow')]
    cases.push(raw('piece icon opens a picker with relics for that slot', !!overlay && rows.length >= 2
      && rows.every(r => r.dataset.relicId), `rows=${rows.length}`))
    const targetBtn = rows.find(r => r.dataset.relicId === otherHead.id)!
    targetBtn.click()
    await click
    const picked = pStore.active!.slots.find(s => s.id === 'r1')!
    cases.push(raw('picker selection equips the chosen relic on the party row', picked.pieces.some(p => p.slot === 'head' && p.relicId === otherHead.id),
      picked.pieces.find(p => p.slot === 'head')?.relicId ?? 'none'))

    // same relic cannot be equipped to two rows: equipping to r2 removes it from r1
    pStore.patchSlot('r2', { kitId: 'seele' })
    pStore.equipRelic('r2', otherHead)
    const r1Head = pStore.active!.slots.find(s => s.id === 'r1')!.pieces.find(p => p.slot === 'head')
    const r2Head = pStore.active!.slots.find(s => s.id === 'r2')!.pieces.find(p => p.slot === 'head')
    cases.push(raw('one relic item can be equipped to only one character', r1Head?.relicId !== otherHead.id && r2Head?.relicId === otherHead.id,
      `r1=${r1Head?.relicId} r2=${r2Head?.relicId}`))
    // clean r2 back
    pStore.clearSlotPiece('r2', 'head')
  }

  // Relics panel edits equipped relic and syncs party row
  {
    const host2 = doc.createElement('div')
    doc.body.append(host2)
    const rHandle = initRelicsPanel(host2, pStore)
    const itemCards = [...host2.querySelectorAll<HTMLElement>('.relicItemCard')]
    cases.push(raw('relics panel lists inventory relic cards with editable editors', itemCards.length >= 2
      && itemCards.some(c => !c.classList.contains('locked') && c.querySelector('.subEditInp') !== null),
    `cards=${itemCards.length}`))
    const bodyItem = relicStore.all.find(i => i.slot === 'body')!
    const bodyCard = itemCards.find(c => c.querySelector<HTMLElement>('.pieceBadge')?.title?.includes('— body'))!
    const bodySelects = [...bodyCard.querySelectorAll<HTMLSelectElement>('select')]
    const mainSel = bodySelects[0]!
    cases.push(raw('relic editor is unlocked for editing in the Relics menu', !bodyCard.classList.contains('locked')
      && !!mainSel && !mainSel.disabled))
    cases.push(raw('relic card header shows level instead of slot name and hides redundant text',
      bodyCard.querySelector('.pieceHead h4')?.textContent === 'Ур. 15'
      && bodyCard.querySelector('.relicItemMeta') === null
      && bodyCard.querySelector('.relicEquipStatus') === null
      && bodyCard.querySelector('.pieceHead')?.lastElementChild?.classList.contains('relicDelBtn') === true,
      bodyCard.querySelector('.pieceHead h4')?.textContent ?? ''))
    cases.push(raw('relic card piece icon carries rarity background class and owner icon',
      bodyCard.querySelector('.pieceBadge')?.classList.contains('rarity-5') === true
      && bodyCard.querySelector('.relicOwnerBadge') !== null))
    mainSel.value = 'critDmg'
    mainSel.onchange?.(new Event('change') as never)
    const edited = relicStore.get(bodyItem.id)!
    const rowPiece = pStore.active!.slots.find(s => s.id === 'r1')!.pieces.find(p => p.slot === 'body')
    cases.push(raw('editing an equipped relic updates the inventory and the equipped party piece', edited.main === 'critDmg'
      && rowPiece?.main === 'critDmg', `item=${edited.main} row=${rowPiece?.main}`))

    // character icon shown beside equipped/pinned relic
    const ownerBadges = host2.querySelectorAll<HTMLElement>('.relicOwnerBadge')
    cases.push(raw('relic cards show the character icon when equipped or pinned', ownerBadges.length >= 1,
      `badges=${ownerBadges.length}`))

    // generator UI prefill + custom main + full/single generation rules
    relicStore.replaceAll([])
    rHandle.render()
    const charBtn = host2.querySelector<HTMLButtonElement>('.relicGenCharBtn')!
    const genSetHost = host2.querySelector<HTMLElement>('.relicGenSetPicker')!
    const genPlanarHost = host2.querySelector<HTMLElement>('.relicGenPlanarSetPicker')!
    const genKit = 'seele'
    const chooseGenChar = async (kitId: string): Promise<HTMLElement | null> => {
      const p = charBtn.onclick?.call(charBtn, new Event('click') as never) as Promise<void> | undefined
      const overlay = doc.querySelector<HTMLElement>('.pickerOverlay')
      if (!overlay) { await p; return null }
      const btn = [...overlay.querySelectorAll<HTMLElement>('.pickerCharIcon')].find(b => b.dataset.kitId === kitId)
      if (btn) btn.click()
      await p
      return overlay
    }
    const chooseSet = async (root: HTMLElement, setId: string): Promise<void> => {
      const btn = root.querySelector<HTMLButtonElement>('.setPickerBtn')!
      const p = btn.onclick?.call(btn, new Event('click') as never) as Promise<void> | undefined
      const overlay = doc.querySelector<HTMLElement>('.setPickerOverlay')!
      const card = [...overlay.querySelectorAll<HTMLElement>('.pickSetCard')].find(c => c.dataset.setId === setId)
      card?.click()
      await p
    }
    const chooseMain = async (slot: string, main: string): Promise<void> => {
      const btn = host2.querySelector<HTMLButtonElement>(`.relicMainBtn[data-slot="${slot}"]`)!
      const p = btn.onclick?.call(btn, new Event('click') as never) as Promise<void> | undefined
      const overlay = doc.querySelector<HTMLElement>('.relicStatPickerOverlay')!
      const opt = overlay.querySelector<HTMLButtonElement>(`.relicMainOpt[data-main="${main}"]`)
      opt?.click()
      await p
    }
    const charOverlay = await chooseGenChar(genKit)
    cases.push(raw('generator character picker opens with character icons', !!charOverlay
      && charOverlay.querySelector('.pickerCharIcon .pickIcon') !== null
      && charOverlay.querySelector('.pickerCharIcon[data-kit-id="seele"]') !== null))
    const mainBtnOrder = [...host2.querySelectorAll<HTMLElement>('.relicMainsGrid .relicMainBtn')].map(b => b.dataset.slot)
    cases.push(raw('main stats are 2 rows of buttons in requested order', JSON.stringify(mainBtnOrder) === JSON.stringify(['head', 'body', 'sphere', 'hands', 'feet', 'rope']),
      mainBtnOrder.join(',')))
    const sphereMainBtn = host2.querySelector<HTMLButtonElement>('.relicMainBtn[data-slot="sphere"]')!
    const iceMainIconSrc = await (async () => {
      const p = sphereMainBtn.onclick?.call(sphereMainBtn, new Event('click') as never) as Promise<void> | undefined
      const ov = doc.querySelector<HTMLElement>('.relicStatPickerOverlay')!
      const src = ov.querySelector<HTMLImageElement>('.relicMainOpt[data-main="dmg:Ice"] img')?.getAttribute('src') ?? ''
      const close = ov.querySelector<HTMLButtonElement>('.pickerClose')
      if (close?.onclick) close.onclick.call(close, new Event('click') as never)
      await p
      return src
    })()
    cases.push(raw('elemental main stat option uses its element DMG Boost icon', iceMainIconSrc.startsWith('/icons/buffs/')
      && iceMainIconSrc.includes('Ice') && iceMainIconSrc.includes('DMG'), iceMainIconSrc))
    const activeToggles = [...host2.querySelectorAll<HTMLElement>('.relicStatToggle.active')].map(b => (b as HTMLElement).dataset.stat ?? '')
    const usefulPref = usefulSubstats(genKit)
    const genRolls = host2.querySelector<HTMLInputElement>('.relicRollsInput')!
    const bodyMainBtn = host2.querySelector<HTMLButtonElement>('.relicMainBtn[data-slot="body"]')!
    const prefSets = recommendedSets(genKit)
    cases.push(raw('generator prefills recommended sets, mains and useful stats with icon pickers', charBtn.dataset.kitId === genKit
      && genSetHost.dataset.value === prefSets.relic
      && genPlanarHost.dataset.value === prefSets.planar
      && bodyMainBtn.dataset.main === recommendedMains(genKit).body
      && bodyMainBtn.querySelector('.relicMainBtnIcon') !== null
      && usefulPref.every(s => activeToggles.includes(s)),
    `set=${genSetHost.dataset.value} body=${bodyMainBtn.dataset.main} active=${activeToggles.length}`))

    // user edits set/main/useful list before generating through menus
    await chooseSet(genPlanarHost, 'vonwacq')
    await chooseMain('body', 'critDmg')
    const toggleAtk = host2.querySelector<HTMLButtonElement>('.relicStatToggle[data-stat="atkPct"]')!
    if (toggleAtk.classList.contains('active')) toggleAtk.click()
    genRolls.value = '4'
    genRolls.oninput?.(new Event('input') as never)

    // single piece generation equips an empty slot
    const slotSel = host2.querySelector<HTMLSelectElement>('.relicGenSlot')!
    slotSel.value = 'body'
    const genPieceBtn = host2.querySelector<HTMLButtonElement>('.relgenPieceBtn')!
    genPieceBtn.click()
    const generatedBody = relicStore.all.find(i => i.slot === 'body' && i.source === 'generated')!
    const seeleRow = pStore.findRowForKit(genKit)!
    const usefulAfterEdit = usefulPref.filter(s => s !== 'atkPct')
    cases.push(raw('single-piece generation stores and equips an empty slot with user edits', !!generatedBody
      && generatedBody.main === 'critDmg' && generatedBody.ownerKitId === genKit
      && countUsefulRolls(generatedBody, usefulAfterEdit) === 4
      && generatedBody.subs.length === 4 && generatedBody.subs.every(s => s.rolls > 0)
      && generatedBody.subs.reduce((n, s) => n + s.rolls, 0) === RELIC_TOTAL_ROLLS
      && seeleRow.pieces.some(p => p.slot === 'body' && p.relicId === generatedBody.id),
    `main=${generatedBody?.main} rowPiece=${seeleRow.pieces.find(p => p.slot === 'body')?.relicId}`))

    // full set generation must not replace the occupied body slot
    const beforeCount = relicStore.all.length
    const bodyBefore = seeleRow.pieces.find(p => p.slot === 'body')?.relicId
    const genSetBtn = host2.querySelector<HTMLButtonElement>('.relgenSetBtn')!
    genSetBtn.click()
    const afterItems = relicStore.all
    const seeleAfter = pStore.findRowForKit(genKit)!
    const sphereNew = afterItems.find(i => i.slot === 'sphere' && i.source === 'generated' && i.setId === 'vonwacq')
    const newFull = afterItems.slice(beforeCount)
    const newBody = newFull.find(i => i.slot === 'body')
    const oldBody = afterItems.find(i => i.id === bodyBefore)
    cases.push(raw('full-set generation keeps an occupied slot/old binding and equips empty ones', afterItems.length === beforeCount + 6
      && seeleAfter.pieces.find(p => p.slot === 'body')?.relicId === bodyBefore
      && !!newBody && newBody.ownerKitId === undefined
      && oldBody?.ownerKitId === genKit
      && !!sphereNew && seeleAfter.pieces.some(p => p.slot === 'sphere' && p.relicId === sphereNew.id)
      && afterItems.filter(i => i.slot === 'body' && i.source === 'generated').every(i => i.main === 'critDmg'),
    `count=${beforeCount}->${afterItems.length} body=${bodyBefore}`))
    cases.push(raw('generated pieces use the edited planar set', sphereNew?.setId === 'vonwacq'))
    cases.push(raw('full-set total useful rolls match the single total input', newFull.reduce((n, i) => n + countUsefulRolls(i, usefulAfterEdit), 0) === 4,
      newFull.map(i => countUsefulRolls(i, usefulAfterEdit)).join(',')))

    // per-character generator settings are remembered independently
    await chooseGenChar('bronya')
    const bronyaDefaultsOk = charBtn.dataset.kitId === 'bronya'
      && genPlanarHost.dataset.value === recommendedSets('bronya').planar
      && bodyMainBtn.dataset.main === recommendedMains('bronya').body
      && genRolls.value === '2'
    await chooseGenChar('seele')
    const seeleToggles = [...host2.querySelectorAll<HTMLElement>('.relicStatToggle.active')].map(b => (b as HTMLElement).dataset.stat ?? '').sort()
    const seeleRemembers = charBtn.dataset.kitId === 'seele'
      && genPlanarHost.dataset.value === 'vonwacq'
      && bodyMainBtn.dataset.main === 'critDmg'
      && genRolls.value === '4'
      && JSON.stringify(seeleToggles) === JSON.stringify([...usefulAfterEdit].sort())
    cases.push(raw('generator remembers last settings separately for each character', bronyaDefaultsOk && seeleRemembers,
      `bronyaDefaults=${bronyaDefaultsOk} seele=${genPlanarHost.dataset.value}/${bodyMainBtn.dataset.main}/${genRolls.value}/${seeleToggles.join(',')}`))

    // second generation for a character already bound in that slot must not rebind/replace
    await chooseGenChar('bronya')
    await chooseSet(genPlanarHost, 'vonwacq')
    await chooseMain('body', 'critDmg')
    const toggleAtk2 = host2.querySelector<HTMLButtonElement>('.relicStatToggle[data-stat="atkPct"]')!
    if (toggleAtk2.classList.contains('active')) toggleAtk2.click()
    slotSel.value = 'head'
    slotSel.onchange?.(new Event('change') as never)
    genRolls.value = '9'
    genRolls.oninput?.(new Event('input') as never)
    const bronyaBefore = relicStore.all.filter(i => i.ownerKitId === 'bronya').length
    genPieceBtn.click()
    const firstBronya = relicStore.all.filter(i => i.ownerKitId === 'bronya' && i.slot === 'head')
    const countAfterFirst = relicStore.all.length
    genPieceBtn.click()
    const secondBronya = relicStore.all.slice(countAfterFirst).find(i => i.slot === 'head' && i.source === 'generated')
    const firstStillBound = firstBronya.length === 1 && relicStore.get(firstBronya[0].id)?.ownerKitId === 'bronya'
    cases.push(raw('regenerating a bound slot leaves the old relic bound and new one unbound', bronyaBefore === 0
      && firstBronya.length === 1 && firstBronya[0].ownerKitId === 'bronya'
      && !!secondBronya && secondBronya.ownerKitId === undefined && firstStillBound,
    `first=${firstBronya[0]?.id ?? 'none'} secondOwner=${secondBronya?.ownerKitId ?? 'none'}`))
    pStore.patchSlot('r2', { kitId: 'bronya', pieces: [], relic1: '', relic2: '', planar: '' })
    pStore.autoEquipBound('r2', 'bronya', relicStore.all)
    const bronyaRow = pStore.active!.slots.find(s => s.id === 'r2')!
    cases.push(raw('character added to party equips relic pinned to them in Relics', bronyaRow.pieces.some(p => p.slot === 'head' && p.relicId === firstBronya[0].id),
      bronyaRow.pieces.map(p => `${p.slot}:${p.relicId ?? '-'}`).join(',')))

    // settings survive leaving/re-entering the Relics tab (new panel instance reads saved config)
    const host3 = doc.createElement('div')
    doc.body.append(host3)
    initRelicsPanel(host3, pStore)
    const genChar3 = host3.querySelector<HTMLButtonElement>('.relicGenCharBtn')!
    const genPlanar3 = host3.querySelector<HTMLElement>('.relicGenPlanarSetPicker')!
    const rolls3 = host3.querySelector<HTMLInputElement>('.relicRollsInput')!
    const slot3 = host3.querySelector<HTMLSelectElement>('.relicGenSlot')!
    const useful3 = [...host3.querySelectorAll<HTMLElement>('.relicStatToggle.active')].map(b => (b as HTMLElement).dataset.stat ?? '')
    const bodyMain3 = host3.querySelector<HTMLButtonElement>('.relicMainBtn[data-slot="body"]')!
    cases.push(raw('generator settings persist across tab switch/re-entry', genChar3.dataset.kitId === 'bronya'
      && genPlanar3.dataset.value === 'vonwacq' && rolls3.value === '9' && slot3.value === 'head'
      && bodyMain3.dataset.main === 'critDmg'
      && !useful3.includes('atkPct') && useful3.length > 0,
    `char=${genChar3.dataset.kitId} planar=${genPlanar3.dataset.value} rolls=${rolls3.value} slot=${slot3.value}`))
    {
      const p = genChar3.onclick?.call(genChar3, new Event('click') as never) as Promise<void> | undefined
      const ov = doc.querySelector<HTMLElement>('.pickerOverlay')!
      ;[...ov.querySelectorAll<HTMLElement>('.pickerCharIcon')].find(b => b.dataset.kitId === 'seele')?.click()
      await p
      cases.push(raw('persisted per-character settings restore after reopening the panel', genChar3.dataset.kitId === 'seele'
        && genPlanar3.dataset.value === 'vonwacq' && rolls3.value === '4'
        && bodyMain3.dataset.main === 'critDmg',
      `char=${genChar3.dataset.kitId} planar=${genPlanar3.dataset.value} rolls=${rolls3.value} body=${bodyMain3.dataset.main}`))
      // restore bronya as active saved kit for subsequent checks
      const p2 = genChar3.onclick?.call(genChar3, new Event('click') as never) as Promise<void> | undefined
      const ov2 = doc.querySelector<HTMLElement>('.pickerOverlay')!
      ;[...ov2.querySelectorAll<HTMLElement>('.pickerCharIcon')].find(b => b.dataset.kitId === 'bronya')?.click()
      await p2
    }

    // team tab splits elemental DMG into only present element rows
    const host4 = doc.createElement('div')
    doc.body.append(host4)
    const pStore4 = new PartyStore(validateCollection({
      parties: [{
        id: 'p4', name: 'Элементы',
        slots: [{
          ...row('r4', 'seele'),
          pieces: [{ slot: 'sphere', setId: 'sss', main: 'dmg:Ice', subs: [] }],
        }],
      }],
      activeId: 'p4',
    }))
    initPartyPanel(host4, pStore4)
    const statNames4 = [...host4.querySelectorAll<HTMLElement>('.statCell .statName')].map(n => n.textContent ?? '')
    const elemental4 = statNames4.filter(n => /^(Physical|Fire|Ice|Wind|Lightning|Quantum|Imaginary) DMG$/.test(n))
    cases.push(raw('team stats split elemental DMG and hide zero-bonus elements', statNames4.includes('Ice DMG')
      && !statNames4.includes('Elemental DMG Boost')
      && elemental4.length === 1,
    elemental4.join('|')))

    // persistence: saved relics reload through loadRelics
    const saved = loadRelics()
    cases.push(raw('relic inventory persists to localStorage', saved.length === relicStore.all.length && saved.length >= 7,
      `${saved.length}`))
    // repeated import on the mounted panel is idempotent at store level
    const firstAfter = relicStore.addImported(convertEnkaPayload(payload, '100000001').items)
    const beforeImport = relicStore.all.length
    const again = relicStore.addImported(convertEnkaPayload(payload, '100000001').items)
    cases.push(raw('repeat import after other relics adds once and then skips existing matches',
      firstAfter.length === 2 && again.length === 0 && relicStore.all.length === beforeImport,
      `first=${firstAfter.length} again=${again.length}`))
    void rHandle
    void doc
    void pHandle
  }

  // cleanup
  relicStore.replaceAll([])
  ls.clear()
  for (const r of [...store.getState().team]) store.dispatch({ type: 'team/remove', id: r.id })
  void RELIC_SLOTS
  void relicToPiece
  return cases
}
