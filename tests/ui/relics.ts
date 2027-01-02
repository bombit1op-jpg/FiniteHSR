import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'
import {
  convertEnkaPayload, fetchEnkaRelics, generateRelic, usefulSubstats, recommendedSets,
  recommendedMains, countUsefulRolls, relicToPiece, RELIC_SLOTS, RELIC_TOTAL_ROLLS, distributeUsefulRolls,
} from '../../src/core/relics'
import { RELIC_WEIGHTS } from '../../src/core/relicWeights'
import { RelicStore, loadRelics, RELICS_KEY, relicStore } from '@/entities/relic'
import { PartyStore, validateCollection } from '@/entities/party'
import { initPartyPanel } from '@/widgets/party'
import { initRelicsPanel } from '@/widgets/relics'
import { KITS } from '../../src/core/kits'
import { store } from '@/entities/party'
import type { TeamRowState } from '@/entities/party'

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
    const pickFilters = overlay?.querySelectorAll('.relicPickFilterBtn').length ?? 0
    const charRail = overlay?.querySelector('.relicPickCharRail')
    cases.push(raw('picker puts unequipped relics first, shows filters/clear and relic rating',
      rows[0]?.dataset.relicId === otherHead.id && pickFilters === 3
      && !!overlay?.querySelector('[data-relic-clear]')
      && !!charRail?.querySelector('.relicCharBtn')
      && rows.some(r => !!r.querySelector('.relicPickRating')),
      `first=${rows[0]?.dataset.relicId} filters=${pickFilters} clear=${!!overlay?.querySelector('[data-relic-clear]')} rail=${!!charRail?.querySelector('.relicCharBtn')}`))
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
    {
      const importRow = host2.querySelector<HTMLElement>('.relicImportRow')!
      const controls = importRow.querySelector<HTMLElement>('.relicImportControls')!
      const status = importRow.querySelector<HTMLElement>('.relicImportStatus')!
      cases.push(raw('import status sits below the UID input row with reserved space',
        controls.querySelector('.relicUidInput') !== null
        && controls.querySelector('.relicImportBtn') !== null
        && status !== null && status.parentElement === importRow
        && controls.nextElementSibling === status
        && status.textContent === '',
        `controls=${!!controls} status=${!!status}`))
    }
    const itemCards = [...host2.querySelectorAll<HTMLElement>('.relicItemCard')]
    cases.push(raw('relics panel lists inventory relic cards with editable editors', itemCards.length >= 2
      && itemCards.some(c => !c.classList.contains('locked') && c.querySelector('.subEditInp') !== null),
    `cards=${itemCards.length}`))
    const bodyItem = relicStore.all.find(i => i.slot === 'body')!
    const bodyCard = itemCards.find(c => c.querySelector<HTMLElement>('.pieceBadge')?.dataset.slot === 'body')!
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
    const chooseSet = async (kind: 'relic' | 'planar', setId: string): Promise<void> => {
      const btn = genSetHost.querySelector<HTMLButtonElement>(
        kind === 'planar' ? '.relicPlanarSetPickBtn' : '.relicSetPickBtn',
      )!
      const p = btn.onclick?.call(btn, new Event('click') as never) as Promise<void> | undefined
      const overlay = doc.querySelector<HTMLElement>('.setPickerOverlay')!
      const card = [...overlay.querySelectorAll<HTMLElement>('.pickSetCard')].find(c => c.dataset.setId === setId)
      card?.click()
      await p
    }
    const choosePieceSet = async (kind: 'relic' | 'planar', setId: string): Promise<void> => {
      const btn = host2.querySelector<HTMLButtonElement>('.relicPieceSetPickBtn')!
      const p = btn.onclick?.call(btn, new Event('click') as never) as Promise<void> | undefined
      const overlay = doc.querySelector<HTMLElement>('.setPickerOverlay')!
      overlay.querySelector<HTMLButtonElement>(`.setPickerTab[data-kind="${kind}"]`)?.click()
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
    cases.push(raw('main stats are 3 vertical rows (head/hands, body/feet, sphere/rope)', JSON.stringify(mainBtnOrder) === JSON.stringify(['head', 'hands', 'body', 'feet', 'sphere', 'rope']),
      mainBtnOrder.join(',')))
    cases.push(raw('generator has left set pane and right item pane, without character/set/useful labels',
      !!host2.querySelector('.relicGenColumns .relicGenSetPane')
      && !!host2.querySelector('.relicGenColumns .relicGenPiecePane')
      && host2.querySelector('.relicGenTop .relicFieldLabel') === null
      && host2.querySelector('.relicGenSetPicker')?.closest('.relicField') === null
      && !host2.querySelector('.relicGenSection')?.textContent?.includes('Полезные субстаты')
      && !!host2.querySelector('.relicGenSetPane .relicMainsGrid')
      && !!host2.querySelector('.relicGenSetTop > .relicGenTop + .relicMainsGrid')
      && !!host2.querySelector('.relicGenSetPane .relgenSetBtn')
      && !!host2.querySelector('.relicGenPiecePane .relgenPieceBtn')
      && !!host2.querySelector('.relicGenPiecePane .relicGenPieceTop')
      && !!host2.querySelector('.relicGenPiecePane .relicGenActionRow .relicRollsInput'),
      `panes=${!!host2.querySelector('.relicGenSetPane')}/${!!host2.querySelector('.relicGenPiecePane')}`))
    {
      const pieceTop = host2.querySelector<HTMLElement>('.relicGenPiecePane .relicGenPieceTop')!
      const pieceBtn = pieceTop.querySelector<HTMLElement>('.relicPieceMainBtn')!
      const pieceRollsRow = host2.querySelector<HTMLElement>('.relicGenPiecePane .relicGenActionRow')!
      cases.push(raw('item pane has no part label, main stat chip matches set-pane mains, and generate button sits next to rolls input',
        pieceTop.querySelector('.relicFieldLabel') === null
        && !pieceTop.textContent?.includes('Часть')
        && pieceTop.firstElementChild?.classList.contains('relicGenSlot') === true
        && pieceBtn.classList.contains('relicMainBtn')
        && pieceRollsRow.children.length === 2
        && pieceRollsRow.firstElementChild?.classList.contains('relicRollsInput') === true
        && pieceRollsRow.children[1]?.classList.contains('relgenPieceBtn') === true,
        `top=${[...pieceTop.children].map(c => c.className).join('|')} row=${[...pieceRollsRow.children].map(c => c.className).join('|')}`))
    }
    {
      const pieceSetHost = host2.querySelector<HTMLElement>('.relicPieceSetPicker')!
      const pieceTop = host2.querySelector<HTMLElement>('.relicGenPiecePane .relicGenPieceTop')!
      const slotSelEarly = host2.querySelector<HTMLSelectElement>('.relicGenSlot')!
      const slotValues = (): string[] => [...slotSelEarly.querySelectorAll('option')].map(o => (o as HTMLOptionElement).value)
      cases.push(raw('item set picker sits below the part selector', pieceTop.nextElementSibling === pieceSetHost
        && pieceSetHost.querySelector('.relicPieceSetPickBtn') !== null,
      `next=${pieceTop.nextElementSibling?.className ?? ''}`))
      await choosePieceSet('planar', 'vonwacq')
      const planarSlots = slotValues()
      const planarAuto = slotSelEarly.value === 'sphere'
        && host2.querySelector<HTMLElement>('.relicPieceMainBtn')?.dataset.slot === 'sphere'
      await choosePieceSet('relic', 'passerby')
      const relicSlots = slotValues()
      const relicAuto = slotSelEarly.value === 'head'
        && host2.querySelector<HTMLElement>('.relicPieceMainBtn')?.dataset.slot === 'head'
      cases.push(raw('item set kind restricts part options: planars sphere/rope, relics head/hands/body/feet',
        JSON.stringify(planarSlots) === JSON.stringify(['sphere', 'rope']) && planarAuto
        && JSON.stringify(relicSlots) === JSON.stringify(['head', 'hands', 'body', 'feet']) && relicAuto,
      `planar=${planarSlots.join(',')} relic=${relicSlots.join(',')}`))
    }
    cases.push(raw('both generator panes have useful substat toggles and the item pane has its own main stat button',
      !!host2.querySelector('.relicGenSetPane .relicSetUsefulStats')
      && !!host2.querySelector('.relicGenPiecePane .relicPieceUsefulStats')
      && !!host2.querySelector('.relicGenPiecePane .relicPieceMainBtn')
      && host2.querySelector<HTMLElement>('.relicPieceMainBtn')?.dataset.slot === 'head',
      `setUseful=${!!host2.querySelector('.relicSetUsefulStats')} pieceUseful=${!!host2.querySelector('.relicPieceUsefulStats')} pieceMain=${!!host2.querySelector('.relicPieceMainBtn')}`))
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
    const activeToggles = [...host2.querySelectorAll<HTMLElement>('.relicSetUsefulStats .relicStatToggle.active')].map(b => (b as HTMLElement).dataset.stat ?? '')
    const usefulPref = usefulSubstats(genKit)
    const genRolls = host2.querySelector<HTMLInputElement>('.relicRollsInput')!
    const genSetRolls = host2.querySelector<HTMLInputElement>('.relicSetRollsInput')!
    const bodyMainBtn = host2.querySelector<HTMLButtonElement>('.relicMainBtn[data-slot="body"]')!
    const prefSets = recommendedSets(genKit)
    cases.push(raw('generator prefills recommended sets, mains and useful stats with icon pickers', charBtn.dataset.kitId === genKit
      && genSetHost.dataset.relicSet === prefSets.relic
      && genSetHost.dataset.planarSet === prefSets.planar
      && bodyMainBtn.dataset.main === recommendedMains(genKit).body
      && bodyMainBtn.querySelector('.relicMainBtnIcon') !== null
      && usefulPref.every(s => activeToggles.includes(s)),
    `relicSet=${genSetHost.dataset.relicSet} planar=${genSetHost.dataset.planarSet} body=${bodyMainBtn.dataset.main} active=${activeToggles.length}`))

    // separate relic and planar set pickers (no visible set-kind toggle)
    {
      const relicBtn = genSetHost.querySelector<HTMLButtonElement>('.relicSetPickBtn')!
      const planarBtn = genSetHost.querySelector<HTMLButtonElement>('.relicPlanarSetPickBtn')!
      const inspectPicker = async (btn: HTMLButtonElement): Promise<{ count: number; noNone: boolean; clean: boolean; grouped: boolean }> => {
        const p = btn.onclick?.call(btn, new Event('click') as never) as Promise<void> | undefined
        const ov = doc.querySelector<HTMLElement>('.setPickerOverlay')!
        const cards = [...ov.querySelectorAll<HTMLElement>('.pickSetCard')]
        const noNone = cards.length > 0 && cards.every(c => c.dataset.setId !== '') && !ov.textContent?.includes('None')
        const effects = cards.flatMap(c => [...c.querySelectorAll<HTMLElement>('.pickSetEffect')])
        const clean = effects.length > 0 && effects.every(e => {
          const t = e.textContent ?? ''
          return t.length > 0 && t === t.trim() && !/\s{2,}/.test(t) && !/[\r\n]/.test(t)
        })
        const grouped = cards.every(c => c.querySelector('.pickSetEffects') !== null)
        const close = ov.querySelector<HTMLButtonElement>('.pickerClose')!
        if (close?.onclick) close.onclick.call(close, new Event('click') as never)
        await p
        return { count: cards.length, noNone, clean, grouped }
      }
      const relic = await inspectPicker(relicBtn)
      const planar = await inspectPicker(planarBtn)
      cases.push(raw('generator has two separate relic and planar set pickers with no visible toggle',
        !!relicBtn && !!planarBtn
        && genSetHost.querySelectorAll('.setKindBtn').length === 0
        && host2.querySelector('.relicGenSetPicker .relicGenRelicPicker') !== null
        && host2.querySelector('.relicGenSetPicker .relicGenPlanarPicker') !== null
        && relicBtn.dataset.kind === 'relic' && planarBtn.dataset.kind === 'planar',
      `relic=${!!relicBtn} planar=${!!planarBtn} kindToggles=${genSetHost.querySelectorAll('.setKindBtn').length}`))
      cases.push(raw('both set pickers have no None option and clean single-line effect descriptions',
        relic.noNone && planar.noNone && relic.clean && planar.clean && relic.grouped && planar.grouped
        && relic.count > 1 && planar.count > 1,
        `relic=${relic.count}/${relic.noNone}/${relic.clean} planar=${planar.count}/${planar.noNone}/${planar.clean}`))
    }
    cases.push(raw('generator splits set/piece roll inputs with per-piece cap 5',
      genSetRolls.max === '50' && genRolls.max === '5' && genSetRolls.value === '2' && genRolls.value === '2',
      `setMax=${genSetRolls.max} pieceMax=${genRolls.max}`))
    genRolls.value = '9'
    genRolls.onchange?.(new Event('change') as never)
    cases.push(raw('piece roll input clamps values above 5', genRolls.value === '5', genRolls.value))

    // user edits set/main/useful list before generating through menus
    await chooseSet('planar', 'vonwacq')
    await chooseMain('body', 'critDmg')
    const toggleAtk = host2.querySelector<HTMLButtonElement>('.relicStatToggle[data-stat="atkPct"]')!
    if (toggleAtk.classList.contains('active')) toggleAtk.click()
    genRolls.value = '4'
    genRolls.oninput?.(new Event('input') as never)
    genSetRolls.value = '35'
    genSetRolls.oninput?.(new Event('input') as never)

    // single piece generation equips an empty slot
    const slotSel = host2.querySelector<HTMLSelectElement>('.relicGenSlot')!
    slotSel.value = 'body'
    slotSel.onchange?.call(slotSel, new Event('change') as never)
    const pieceMainBtn = host2.querySelector<HTMLButtonElement>('.relicPieceMainBtn')!
    const pieceMainShowsBody = pieceMainBtn.dataset.slot === 'body' && pieceMainBtn.dataset.main === 'critDmg'
    const setToggleAtkState = host2.querySelector<HTMLElement>('.relicSetUsefulStats .relicStatToggle[data-stat="atkPct"]')?.classList.contains('active')
    const pieceToggleAtkState = host2.querySelector<HTMLElement>('.relicPieceUsefulStats .relicStatToggle[data-stat="atkPct"]')?.classList.contains('active')
    cases.push(raw('item pane main stat follows selected slot and its substat toggles mirror the set pane',
      pieceMainShowsBody && setToggleAtkState === pieceToggleAtkState,
      `slot=${pieceMainBtn.dataset.slot} main=${pieceMainBtn.dataset.main} atk=${setToggleAtkState}/${pieceToggleAtkState}`))
    // pick the item main stat through the right-pane button itself
    const pieceMainPromise = pieceMainBtn.onclick?.call(pieceMainBtn, new Event('click') as never) as Promise<void> | undefined
    const pieceOverlay = doc.querySelector<HTMLElement>('.relicStatPickerOverlay')!
    pieceOverlay.querySelector<HTMLButtonElement>('.relicMainOpt[data-main="atkPct"]')?.click()
    await pieceMainPromise
    const bodyMainNow = host2.querySelector<HTMLButtonElement>('.relicMainsGrid .relicMainBtn[data-slot="body"]')?.dataset.main
    cases.push(raw('choosing a main stat in the item pane updates the shared set-pane main stat',
      bodyMainNow === 'atkPct' && pieceMainBtn.dataset.main === 'atkPct', `left=${bodyMainNow} right=${pieceMainBtn.dataset.main}`))
    // keep the intended body main stat for the generation checks below
    const bodyMainBack = host2.querySelector<HTMLButtonElement>('.relicMainsGrid .relicMainBtn[data-slot="body"]')!
    await (async () => {
      const p = bodyMainBack.onclick?.call(bodyMainBack, new Event('click') as never) as Promise<void> | undefined
      doc.querySelector<HTMLElement>('.relicStatPickerOverlay')?.querySelector<HTMLButtonElement>('.relicMainOpt[data-main="critDmg"]')?.click()
      await p
    })()
    const genPieceBtn = host2.querySelector<HTMLButtonElement>('.relgenPieceBtn')!
    genPieceBtn.click()
    const generatedBody = relicStore.all.find(i => i.slot === 'body' && i.source === 'generated')!
    const seeleRow = pStore.findRowForKit(genKit)!
    const usefulAfterEdit = usefulPref.filter(s => s !== 'atkPct')
    cases.push(raw('single-piece generation stores and equips an empty slot with user edits', !!generatedBody
      && generatedBody.main === 'critDmg' && generatedBody.setId === 'passerby' && generatedBody.ownerKitId === genKit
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
    cases.push(raw('full-set useful rolls match the set budget above 30 with physical per-piece cap', newFull.reduce((n, i) => n + countUsefulRolls(i, usefulAfterEdit), 0) === 35
      && newFull.some(i => countUsefulRolls(i, usefulAfterEdit) > 5)
      && newFull.every(i => countUsefulRolls(i, usefulAfterEdit) <= RELIC_TOTAL_ROLLS),
      newFull.map(i => countUsefulRolls(i, usefulAfterEdit)).join(',')))

    // set-generator settings are remembered per character; piece rolls keep the last global value
    await chooseGenChar('bronya')
    const bronyaDefaultsOk = charBtn.dataset.kitId === 'bronya'
      && genSetHost.dataset.planarSet === recommendedSets('bronya').planar
      && host2.querySelector<HTMLElement>('.relicPieceSetPicker')?.dataset.value === 'passerby'
      && bodyMainBtn.dataset.main === recommendedMains('bronya').body
      && genRolls.value === '4' && genSetRolls.value === '2'
    await chooseGenChar('seele')
    const seeleToggles = [...host2.querySelectorAll<HTMLElement>('.relicSetUsefulStats .relicStatToggle.active')].map(b => (b as HTMLElement).dataset.stat ?? '').sort()
    const seeleRemembers = charBtn.dataset.kitId === 'seele'
      && genSetHost.dataset.planarSet === 'vonwacq'
      && bodyMainBtn.dataset.main === 'critDmg'
      && genRolls.value === '4' && genSetRolls.value === '35'
      && JSON.stringify(seeleToggles) === JSON.stringify([...usefulAfterEdit].sort())
    cases.push(raw('set generator remembers settings per character while piece rolls keep last global value', bronyaDefaultsOk && seeleRemembers,
      `bronyaDefaults=${bronyaDefaultsOk} seele=${genSetHost.dataset.planarSet}/${bodyMainBtn.dataset.main}/${genRolls.value}/${genSetRolls.value}/${seeleToggles.join(',')}`))

    // second generation for a character already bound in that slot must not rebind/replace
    await chooseGenChar('bronya')
    await chooseSet('planar', 'vonwacq')
    await chooseMain('body', 'critDmg')
    const toggleAtk2 = host2.querySelector<HTMLButtonElement>('.relicStatToggle[data-stat="atkPct"]')!
    if (toggleAtk2.classList.contains('active')) toggleAtk2.click()
    slotSel.value = 'head'
    slotSel.onchange?.(new Event('change') as never)
    genSetRolls.value = '11'
    genSetRolls.oninput?.(new Event('input') as never)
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
    const genSet3 = host3.querySelector<HTMLElement>('.relicGenSetPicker')!
    const pieceSet3 = host3.querySelector<HTMLElement>('.relicPieceSetPicker')!
    const rolls3 = host3.querySelector<HTMLInputElement>('.relicRollsInput')!
    const setRolls3 = host3.querySelector<HTMLInputElement>('.relicSetRollsInput')!
    const slot3 = host3.querySelector<HTMLSelectElement>('.relicGenSlot')!
    const useful3 = [...host3.querySelectorAll<HTMLElement>('.relicSetUsefulStats .relicStatToggle.active')].map(b => (b as HTMLElement).dataset.stat ?? '')
    const bodyMain3 = host3.querySelector<HTMLButtonElement>('.relicMainBtn[data-slot="body"]')!
    cases.push(raw('generator settings persist across tab switch/re-entry', genChar3.dataset.kitId === 'bronya'
      && genSet3.dataset.planarSet === 'vonwacq' && pieceSet3.dataset.value === 'passerby'
      && rolls3.value === '5' && setRolls3.value === '11' && slot3.value === 'head'
      && bodyMain3.dataset.main === 'critDmg'
      && !useful3.includes('atkPct') && useful3.length > 0,
    `char=${genChar3.dataset.kitId} planar=${genSet3.dataset.planarSet} rolls=${rolls3.value}/${setRolls3.value} slot=${slot3.value}`))
    {
      const p = genChar3.onclick?.call(genChar3, new Event('click') as never) as Promise<void> | undefined
      const ov = doc.querySelector<HTMLElement>('.pickerOverlay')!
      ;[...ov.querySelectorAll<HTMLElement>('.pickerCharIcon')].find(b => b.dataset.kitId === 'seele')?.click()
      await p
      cases.push(raw('persisted settings restore per character with global piece roll count after reopening the panel', genChar3.dataset.kitId === 'seele'
        && genSet3.dataset.planarSet === 'vonwacq' && pieceSet3.dataset.value === 'passerby'
        && rolls3.value === '5' && setRolls3.value === '35'
        && bodyMain3.dataset.main === 'critDmg',
      `char=${genChar3.dataset.kitId} planar=${genSet3.dataset.planarSet} rolls=${rolls3.value}/${setRolls3.value} body=${bodyMain3.dataset.main}`))
      // restore bronya as active saved kit for subsequent checks
      const p2 = genChar3.onclick?.call(genChar3, new Event('click') as never) as Promise<void> | undefined
      const ov2 = doc.querySelector<HTMLElement>('.pickerOverlay')!
      ;[...ov2.querySelectorAll<HTMLElement>('.pickerCharIcon')].find(b => b.dataset.kitId === 'bronya')?.click()
      await p2
    }

    // inventory: set filter, newest-first order, character rail outside the inventory container
    rHandle.render()
    {
      const invRoot = host2.querySelector<HTMLElement>('.relicInventorySection')!
      const invLayout = host2.querySelector<HTMLElement>('.relicInventoryLayout')!
      const cards0 = [...invRoot.querySelectorAll<HTMLElement>('.relicItemCard')]
      const newestItem = relicStore.all[relicStore.all.length - 1]
      cases.push(raw('new inventory items are listed at the top', cards0[0]?.dataset.relicId === newestItem?.id,
        `first=${cards0[0]?.dataset.relicId} newest=${newestItem?.id}`))
      cases.push(raw('character list is moved left outside the inventory container',
        host2.querySelector('.relicInventorySection .relicCharSidebar') === null
        && invLayout.firstElementChild?.classList.contains('relicCharSidebar') === true,
        `first=${invLayout.firstElementChild?.className ?? ''}`))

      const filterBtn = invRoot.querySelector<HTMLButtonElement>('.relicSetFilterToggle')!
      cases.push(raw('inventory set filter is one button initially not applied',
        !!filterBtn && filterBtn.classList.contains('active') === false && filterBtn.textContent === 'Все сеты',
        filterBtn?.textContent ?? 'missing'))
      filterBtn.click()
      const overlay = doc.querySelector<HTMLElement>('.relicSetFilterOverlay')!
      const checkboxes = [...overlay.querySelectorAll<HTMLInputElement>('.relicSetFilterCheckbox')]
      cases.push(raw('set filter button opens a checkbox list of present sets (newest first)',
        checkboxes.length >= 1 && checkboxes[0]?.dataset.setId === newestItem?.setId
        && checkboxes.every(c => c.type === 'checkbox'),
        `sets=${checkboxes.map(c => c.dataset.setId).join(',')}`))
      const firstSetId = checkboxes[0]?.dataset.setId ?? ''
      const expectedSetCount = relicStore.all.filter(i => i.setId === firstSetId).length
      checkboxes[0]!.checked = true
      checkboxes[0]!.onchange?.call(checkboxes[0]!, new Event('change') as never)
      const filtered = [...invRoot.querySelectorAll<HTMLElement>('.relicItemCard')]
      const btnAfter = invRoot.querySelector<HTMLButtonElement>('.relicSetFilterToggle')!
      cases.push(raw('inventory set filter shows only equipment from checked sets and marks the button applied',
        filtered.length === expectedSetCount && filtered.every(c => c.dataset.setId === firstSetId)
        && btnAfter.classList.contains('active') && (btnAfter.textContent ?? '').includes('1'),
        `set=${firstSetId} cards=${filtered.length}/${expectedSetCount} btn=${btnAfter.textContent}`))
      if (checkboxes.length >= 2) {
        const secondSetId = checkboxes[1]?.dataset.setId ?? ''
        const expectedBoth = relicStore.all.filter(i => i.setId === firstSetId || i.setId === secondSetId).length
        checkboxes[1]!.checked = true
        checkboxes[1]!.onchange?.call(checkboxes[1]!, new Event('change') as never)
        const bothFiltered = [...invRoot.querySelectorAll<HTMLElement>('.relicItemCard')]
        cases.push(raw('inventory set filter unions multiple checked sets', bothFiltered.length === expectedBoth
          && bothFiltered.every(c => c.dataset.setId === firstSetId || c.dataset.setId === secondSetId),
        `sets=${firstSetId},${secondSetId} cards=${bothFiltered.length}/${expectedBoth}`))
        // uncheck both to clear the filter
        checkboxes[0]!.checked = false
        checkboxes[0]!.onchange?.call(checkboxes[0]!, new Event('change') as never)
        checkboxes[1]!.checked = false
        checkboxes[1]!.onchange?.call(checkboxes[1]!, new Event('change') as never)
      } else {
        checkboxes[0]!.checked = false
        checkboxes[0]!.onchange?.call(checkboxes[0]!, new Event('change') as never)
      }
      overlay.querySelector<HTMLButtonElement>('.pickerClose')?.click()

      const charBtns = [...host2.querySelectorAll<HTMLButtonElement>('.relicInventoryLayout .relicCharBtn')]
      const enabledCount = charBtns.filter(b => !b.disabled).length
      cases.push(raw('inventory character rail lists all icons with gear-bound clickable first',
        charBtns.length === KITS.length && enabledCount > 0 && enabledCount < charBtns.length
        && charBtns.slice(0, enabledCount).every(b => !b.disabled && b.classList.contains('hasGear'))
        && charBtns.slice(enabledCount).every(b => b.disabled && b.classList.contains('empty')),
      `total=${charBtns.length} enabled=${enabledCount}`))
      const kitId = charBtns[0]?.dataset.kitId ?? ''
      const eqMap = pStore.equippedByRelic()
      const expectedKitCount = relicStore.all.filter(i => (eqMap.get(i.id)?.kitId || i.ownerKitId || '') === kitId).length
      charBtns[0]?.click()
      const kitCards = [...invRoot.querySelectorAll<HTMLElement>('.relicItemCard')]
      cases.push(raw('clicking a character icon filters inventory to their equipped gear',
        expectedKitCount > 0 && kitCards.length === expectedKitCount
        && kitCards.every(c => c.dataset.ownerKitId === kitId),
      `kit=${kitId} cards=${kitCards.length}/${expectedKitCount}`))
      host2.querySelector<HTMLButtonElement>('.relicCharBtn.active')?.click()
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
