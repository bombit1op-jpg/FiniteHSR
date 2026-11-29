import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'
import { coneOptions, relicOptions, planarOptions, signatureCone, starterGear } from '../../src/core/gearOrder'
import { GEAR_PREFS } from '../../src/core/gearPrefs'
import { LIGHT_CONES } from '../../src/core/gear'
import { KITS, KIT_PATH } from '../../src/core/kits'
import { Dropdown } from '../../src/ui/dropdown'
import { openCharacterPicker, SetPicker } from '../../src/ui/pickers'

/**
 * Gear select ordering + the signature-cone highlight contract:
 *  - cones: signature -> same-path 5* -> same-path 4* -> other 5* -> other 4* -> rest
 *  - relics/planar: recommended (Fribbels priority order) first, then the rest alphabetically
 *  - Dropdown exposes value/onchange and marks the signature row (ddSig)
 */
export default () => {
  // signature cone comes first; own-path (Hunt) cones precede all other-path cones
  const pathOf = new Map(LIGHT_CONES.map(c => [c.id, c.path]))
  const sig = signatureCone('seele')!
  const seelePath = KIT_PATH['seele'] ?? ''
  const coneList = coneOptions('seele', seelePath).slice(1)
  const cones = coneList.map(([id]) => id)
  const sigFirst = cones[0] === sig
  const paths = cones.map(id => pathOf.get(id) ?? '')
  const firstOtherIdx = paths.findIndex(p => p !== seelePath)
  const ownPathBlockFirst = firstOtherIdx > 0 &&
    paths.slice(0, firstOtherIdx).every(p => p === seelePath) &&
    paths.slice(firstOtherIdx).every(p => p !== seelePath)

  // recommended relics listed first, in the exact Fribbels order
  const rec = GEAR_PREFS['acheron']?.relics ?? []
  const relicOpts = relicOptions('acheron').slice(1)
  const relics = relicOpts.map(([id]) => id)
  const recFirst = rec.length > 0 && rec.every((id, i) => relics[i] === id)

  // remaining (non-recommended) relic sets are alphabetical (by name) after the recommended block
  const tailNames = relicOpts.slice(rec.length).map(([, name]) => name)
  const tailSorted = tailNames.every((n, i) => i === 0 || tailNames[i - 1].localeCompare(n, 'en') <= 0)

  // recommended ornaments first, same shape
  const orec = GEAR_PREFS['acheron']?.ornaments ?? []
  const orns = planarOptions('acheron').slice(1).map(([id]) => id)
  const orecFirst = orec.length > 0 && orec.every((id, i) => orns[i] === id)

  // no kit: blank + everything alphabetical, no recommendation, no throw
  let threw = false
  let plainNames: string[] = []
  try { plainNames = relicOptions('no_such_kit').slice(1).map(([, name]) => name) } catch { threw = true }
  const plainSorted = plainNames.length === 0 || plainNames.every((n, i) => i === 0 || plainNames[i - 1].localeCompare(n, 'en') <= 0)

  // Dropdown contract: value + onchange + signature row carries ddSig
  const win = new Window({ url: 'http://localhost/' })
  const doc = win.document as unknown as Document
  const g = globalThis as Record<string, unknown>
  g.window = win
  g.document = doc
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.innerWidth = 1280
  g.innerHeight = 900

  const pickerPromise = openCharacterPicker()
  const pickerTitles = [...doc.querySelectorAll<HTMLElement>('.pickerCharIcon')].map(b => b.title)
  const sortedTitles = [...KITS].sort((a, b) => a.name.localeCompare(b.name, 'en')).map(k => k.name)
  const alphabeticalPicker = pickerTitles.length === sortedTitles.length
    && pickerTitles.every((title, i) => title === sortedTitles[i])
  doc.querySelector<HTMLButtonElement>('.pickerClose')?.click()
  void pickerPromise

  const blankSet = new SetPicker('relic')
  blankSet.setEntries([['', '-None-'], ['musketeer', 'Musketeer of Wild Wheat']])
  const blankBtn = blankSet.root.querySelector<HTMLElement>('.setPickerBtn')!
  const centeredNone = blankBtn.classList.contains('ddNone')
    && blankBtn.querySelector('.ddOptIcon') === null
    && blankBtn.querySelector('.ddOptLabel')?.textContent === '-None-'

  const kStarter = starterGear('kafka')
  const noStarter = starterGear('no_such_kit')
  const starterOk = kStarter.coneId === 'patience' && kStarter.si === 1
    && kStarter.relic1 === 'prisoner' && kStarter.relic2 === 'prisoner'
    && kStarter.planar === 'revelry'
    && noStarter.coneId === '' && noStarter.si === 1
    && noStarter.relic1 === '' && noStarter.relic2 === '' && noStarter.planar === ''

  const b1First: Record<string, [string, string]> = {
    blackswan: ['prisoner', 'revelry'], blade: ['longevous', 'bone'],
    firefly: ['iron_cavalry', 'kalpagni'], huohuo: ['warrior_goddess', 'giant_tree'],
    jingliu: ['scholar', 'bone'], kafka: ['prisoner', 'revelry'],
    seele: ['scholar', 'rutilant'], sparkle: ['sacerdos', 'broken_keel'],
    welt: ['pioneer', 'rutilant'],
  }
  const b1Fallback = Object.entries(b1First).every(([slug, [relic, planar]]) =>
    GEAR_PREFS[slug]?.relics[0] === relic && GEAR_PREFS[slug]?.ornaments[0] === planar)

  const dd = new Dropdown()
  dd.setEntries(coneOptions('seele', KIT_PATH['seele'] ?? ''), { sig })
  const sigOpt = dd.root.querySelector('.ddOpt.ddSig') as HTMLElement | null
  const sigRowMarked = sigOpt?.dataset.value === sig
  dd.value = sig
  const btnSig = dd.root.querySelector('.ddBtn')?.classList.contains('ddSig') === true
  let fired = 0
  dd.onchange = () => { fired++ }
  dd.value = ''
  const valueRoundtrip = dd.value === ''

  return [
    raw('signature cone is listed first', sigFirst, `${sig} vs ${cones[0]}`),
    raw('own-path cones form one block ahead of other-path cones', ownPathBlockFirst, `firstOther@${firstOtherIdx}`),
    raw('recommended relics listed first in Fribbels order', recFirst, `${rec.join(',')} vs ${relics.slice(0, rec.length).join(',')}`),
    raw('remaining relic sets are alphabetical after the recommended block', tailSorted, tailNames.slice(0, 4).join(',')),
    raw('recommended ornaments listed first', orecFirst, `${orec.join(',')} vs ${orns.slice(0, orec.length).join(',')}`),
    raw('a kit without a preference list degrades to plain alphabetical', !threw && plainSorted, `${plainNames.slice(0, 3).join(',')}`),
    raw('dropdown marks the signature row', sigRowMarked, String(sigOpt?.dataset.value)),
    raw('selected signature value paints the button highlight', btnSig, String(btnSig)),
    raw('dropdown value round-trips and onchange is assignable', valueRoundtrip && fired === 0, `fired=${fired}`),
    raw('cone options keep the blank placeholder first', coneOptions('seele', seelePath)[0][0] === '', coneOptions('seele', seelePath)[0][1]),
    raw('character picker lists kits alphabetically', alphabeticalPicker, `${pickerTitles.slice(0, 4).join(',')}`),
    raw('blank set picker uses a centered None state without an icon', centeredNone, blankBtn.textContent ?? ''),
    raw('starter gear uses signature cone S1 plus recommended sets only', starterOk, `${kStarter.coneId} S${kStarter.si} ${kStarter.relic1}/${kStarter.relic2}/${kStarter.planar}`),
    raw('legacy B1 fallbacks fill empty set preferences', b1Fallback, Object.entries(b1First).map(([slug, [r]]) => `${slug}:${r}`).join(',')),
  ]
}
