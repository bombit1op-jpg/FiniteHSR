/**
 * Slot-filtered relic picker opened from a party card piece icon.
 *
 * Lists scanned/generated inventory relics for the requested slot (plus a clear option), marks the
 * currently equipped one, and shows the character icon for equipped/pinned relics.
 */
import { el } from '@/shared/ui'
import { openOverlay } from '@/features/party-editor'
import { pieceBadge, charBadge, statIconUrlForKey } from '@/entities/icon'
import { substatValue, RELIC_MAIN_VALUES, SPHERE_DMG_MAIN } from '@/core/gear'
import { RELIC_SETS, PLANAR_SETS } from '@/core/gear'
import { SLOT_TITLES, type RelicSlot } from '@/core/relics'
import { relicStore as defaultRelicStore, type RelicStore } from '@/entities/relic'
import type { PartyStore } from '@/entities/party'
import { STAT_LABELS } from '@/shared/ui'
import { fmtStatVal } from '@/shared/lib'

export interface RelicPickerOptions {
  slot: RelicSlot
  currentId?: string
  store: PartyStore
  relicStore?: RelicStore
}

export function openRelicPicker(opts: RelicPickerOptions): Promise<string | null> {
  const rstore = opts.relicStore ?? defaultRelicStore
  let resolve!: (v: string | null) => void
  const promise = new Promise<string | null>(r => { resolve = r })
  const title = `ВЫБОР РЕЛИКВИИ — ${SLOT_TITLES[opts.slot].toUpperCase()}`
  const ov = openOverlay(title, () => resolve(null))
  ov.root.classList.add('relicPickerOverlay')

  const clear = el('button', 'relicPickClear') as HTMLButtonElement
  clear.type = 'button'
  clear.dataset.relicClear = ''
  clear.textContent = '— Снять реликвию —'
  clear.onclick = () => { ov.close(); resolve('') }
  ov.body.append(clear)

  const list = el('div', 'pickerList relicPickList')
  ov.body.append(list)
  const items = rstore.bySlot(opts.slot)
  const equipped = opts.store.equippedByRelic()
  if (!items.length) {
    const empty = el('div', 'relicPickEmpty')
    empty.textContent = 'Нет реликвий для этого слота. Импортируйте по UID или сгенерируйте в разделе «Реликвии».'
    list.append(empty)
  }
  const setPool = opts.slot === 'sphere' || opts.slot === 'rope' ? PLANAR_SETS : RELIC_SETS
  for (const item of items) {
    const btn = el('button', 'relicPickRow' + (item.id === opts.currentId ? ' current' : '')) as HTMLButtonElement
    btn.type = 'button'
    btn.dataset.relicId = item.id
    const badge = pieceBadge(item.setId, item.slot)
    badge.classList.add(`rarity-${item.rarity ?? 5}`)
    btn.append(badge)

    const info = el('div', 'relicPickInfo')
    const name = el('div', 'relicPickName')
    const set = setPool.find(s => s.id === item.setId)
    const mainVal = item.main.startsWith('dmg:') ? SPHERE_DMG_MAIN : (RELIC_MAIN_VALUES[item.main] ?? 0)
    name.textContent = `${set?.name ?? item.setId} · ${STAT_LABELS[item.main] ?? item.main} ${fmtStatVal(item.main, mainVal)}`
    info.append(name)

    const owner = equipped.get(item.id)
    const ownerKit = owner?.kitId || item.ownerKitId || ''
    const meta = el('div', 'relicPickMeta')
    if (ownerKit) meta.append(charBadge(ownerKit))
    const status = el('span', 'relicPickOwner')
    status.textContent = owner ? `Экипировано: ${owner.kitId}` : item.ownerKitId ? 'Закреплено' : 'Инвентарь'
    if (owner && ownerKit) status.title = `Экипировано на ${owner.kitId}`
    else if (item.ownerKitId) status.title = `Закреплено за ${item.ownerKitId}`
    meta.append(status)
    info.append(meta)

    const subs = el('div', 'relicPickSubs')
    for (const s of item.subs) {
      const line = el('span', 'relicPickSub')
      const ic = statIconUrlForKey(s.stat)
      if (ic) {
        const img = el('img', 'relicPickSubIcon') as HTMLImageElement
        img.src = ic
        img.alt = ''
        img.width = 14
        img.height = 14
        line.append(img)
      }
      line.append(document.createTextNode(`${STAT_LABELS[s.stat] ?? s.stat} +${fmtStatVal(s.stat, substatValue(s))}`))
      subs.append(line)
    }
    if (!item.subs.length) {
      const none = el('span', 'relicPickSub dim')
      none.textContent = 'без субстатов'
      subs.append(none)
    }
    info.append(subs)
    btn.append(info)
    btn.onclick = () => { ov.close(); resolve(item.id) }
    list.append(btn)
  }
  return promise
}
