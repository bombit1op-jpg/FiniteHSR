/** Endgame version picker: a Fribbels-style list of MoC versions with their active window and the
 *  enemy waves of the LAST stage of that version (12 in current MoC, 10 in the older catalogues),
 *  laid out like the in-game enemy preview: positions preserved, art above the name, then
 *  weaknesses, Toughness / HP / SPD and Effect RES.
 *
 *  `endgame.json` carries no dates (only the fandom URL), so the active window comes from the
 *  patch calendar below: each version starts on its patch day and ends the day before the next
 *  version. Keep this map in sync when a new version is added to the catalog. */
import { endgameEffects, endgameSections, endgameStage, type EndgameMode } from '@/core/endgame'
import type { EnemySpec } from '@/core/battle'
import type { Elem } from '@/core/entities/Unit'
import { el } from '@/shared/ui'
import { enemyIconUrl, elemIconUrl, iconNode } from '@/entities/icon'
import { openOverlay } from '@/features/party-editor'

const MODE_TITLES: Record<EndgameMode, string> = {
  MoC: 'Memory of Chaos',
  PF: 'Pure Fiction',
  AS: 'Apocalyptic Shadow',
  AA: 'Anomaly Arbitration',
}

/** HSR patch start days (version -> ISO date). */
const PATCH_START: Record<string, string> = {
  '1.0': '2023-04-26', '1.1': '2023-06-07', '1.2': '2023-07-19', '1.3': '2023-08-30',
  '1.4': '2023-10-11', '1.5': '2023-11-15', '1.6': '2023-12-27',
  '2.0': '2024-02-06', '2.1': '2024-03-27', '2.2': '2024-05-08', '2.3': '2024-06-19',
  '2.4': '2024-07-31', '2.5': '2024-09-10', '2.6': '2024-10-23', '2.7': '2024-12-04',
  '3.0': '2025-01-15', '3.1': '2025-02-26', '3.2': '2025-04-09', '3.3': '2025-05-21',
  '3.4': '2025-07-02', '3.5': '2025-08-13', '3.6': '2025-09-24', '3.7': '2025-11-05',
  '3.8': '2025-12-17',
  '4.0': '2026-01-28', '4.1': '2026-03-11', '4.2': '2026-04-22', '4.3': '2026-06-03',
  '4.4': '2026-07-15',
}

function safeInitial(value: string | null | undefined, fallback = '?'): string {
  const s = String(value ?? '').trim()
  return s ? s[0]!.toUpperCase() : fallback
}

const dmy = (iso: string): string => {
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

/** "26.04.2023 – 06.06.2023" (the day before the next patch). */
export function versionPeriod(version: string, nextVersion?: string): string {
  const start = PATCH_START[version]
  if (!start) return ''
  const next = nextVersion ? PATCH_START[nextVersion] : undefined
  if (!next) return `с ${dmy(start)}`
  const end = new Date(`${next}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() - 1)
  return `${dmy(start)} – ${dmy(end.toISOString().slice(0, 10))}`
}

const fmt = (n: number): string => Math.round(n).toLocaleString('ru-RU')

/** Orange numbers, same treatment as relic/planar set descriptions. */
function paintNumbers(parent: HTMLElement, text: string): void {
  for (const part of text.split(/(\d+(?:\.\d+)?%?)/g)) {
    if (!part) continue
    if (/^\d/.test(part)) {
      const num = el('span', 'pickSetPct')
      num.textContent = part
      parent.append(num)
    } else {
      parent.append(document.createTextNode(part))
    }
  }
}

/** The buff text from the archive, without the Start/End boilerplate. */
function buffText(description: string): string {
  return description.replace(/^Start:.*?(?:AM|PM)\s*/i, '').trim()
}

/** One enemy card: art, name, weaknesses, then Toughness / HP / SPD and Effect RES at the bottom. */
function enemyCard(group: EnemySpec): HTMLElement {
  const card = el('div', 'egEnemyCard')
  const art = iconNode(enemyIconUrl(group.name), group.name, {
    cls: 'egEnemyArt', size: 88, fit: 'contain',
    fallbackText: safeInitial(group.name), tint: '#f5d76e', title: group.name,
  })
  card.append(art)
  const name = el('div', 'egEnemyName')
  name.textContent = group.name
  card.append(name)
  const weak = el('div', 'egWeakRow')
  for (const elem of group.weaknesses as Elem[]) {
    weak.append(iconNode(elemIconUrl(elem), elem, {
      cls: 'egWeakIcon', size: 15, fit: 'contain', fallbackText: safeInitial(elem), tint: '#cfe3ff', title: elem,
    }))
  }
  card.append(weak)
  const lines: Array<[string, string]> = [
    ['Toughness', String(Math.round(group.toughness))],
    ['HP', fmt(group.hp)],
    ['SPD', String(Math.round(group.spd))],
    ['EFF RES', `${Math.round((group.effectRes ?? 0) * 100)}%`],
  ]
  for (const [k, v] of lines) {
    const line = el('div', 'egStatLine')
    line.dataset.stat = k
    const label = el('span', 'egStatKey')
    label.textContent = k
    const val = el('span', 'egStatVal')
    val.textContent = v
    line.append(label, val)
    card.append(line)
  }
  return card
}

/** Full enemy cards for each room/wave, shared by the version picker and the encounter tab. */
export function nodesPreview(nodes: Array<{ id: string; waves: EnemySpec[][] }>): HTMLElement {
  const nodesRow = el('div', 'egNodesRow')
  nodes.forEach(node => {
    const nodeEl = el('div', 'egWave')
    const tag = el('span', 'egWaveTag')
    tag.textContent = node.id ? node.id.toUpperCase() : ''
    nodeEl.append(tag)
    node.waves.forEach((wave, wi) => {
      const rowEl = el('div', 'egWaveRow')
      const label = el('span', 'egWaveLabel')
      label.textContent = `Волна ${wi + 1}`
      const field = el('div', 'egWaveField')
      field.style.setProperty('--cards', String(Math.max(1, wave.length)))
      // Positions are fixed by the wave order; a group with count > 1 occupies that many slots.
      for (const group of wave) {
        for (let n = 0; n < Math.max(1, group.count); n++) field.append(enemyCard(group))
      }
      rowEl.append(label, field)
      nodeEl.append(rowEl)
    })
    nodesRow.append(nodeEl)
  })
  return nodesRow
}

/** The LAST stage of the version (12 in current MoC, 10 in the older catalogues). */
function lastStage(mode: EndgameMode, version: string): {
  title: string
  level: number
  nodes: Array<{ id: string; waves: EnemySpec[][] }>
} {
  const sections = endgameSections(mode, version)
  let best: { id: string; title: string; n: number } | undefined
  const seen = new Set<number>()
  for (const s of sections) {
    const m = /stage\s*(\d+)/i.exec(s.title)
    if (!m) continue
    const n = Number(m[1])
    // First occurrence per stage number is the current rotation's layout.
    if (seen.has(n)) continue
    seen.add(n)
    if (!best || n > best.n) best = { ...s, n }
  }
  const pick = best ?? sections[sections.length - 1]
  if (!pick) return { title: '', level: 0, nodes: [] }
  const stage = endgameStage(mode, version, pick.id)
  return {
    title: pick.title,
    level: stage?.battles[0]?.level ?? stage?.enemyLevels?.[0] ?? 0,
    nodes: (stage?.rooms ?? []).map(r => ({ id: r.id, waves: r.waves ?? [r.enemies] })),
  }
}

export function openEndgameVersionPicker(
  mode: EndgameMode,
  versions: string[],
  current?: string,
): Promise<string | null> {
  let resolve!: (v: string | null) => void
  const promise = new Promise<string | null>(r => { resolve = r })
  const ov = openOverlay(`ВЫБОР ВЕРСИИ ${MODE_TITLES[mode].toUpperCase()}`, () => resolve(null))
  ov.root.classList.add('endgamePickerOverlay')
  // Bigger stage preview: wide panel, near-full height.
  const panel = ov.root.querySelector<HTMLElement>('.pickerPanel')
  if (panel) {
    panel.style.width = '96vw'
    panel.style.height = '92vh'
  }
  const list = el('div', 'egVersionList')
  ov.body.append(list)

  versions.forEach((version, i) => {
    const card = el('button', 'egVersionCard' + (version === current ? ' current' : '')) as HTMLButtonElement
    card.type = 'button'
    card.dataset.version = version
    const head = el('div', 'egVersionHead')
    const title = el('span', 'egVersionTitle')
    title.textContent = MODE_TITLES[mode]
    const ver = el('span', 'egVersionBadge')
    ver.textContent = `v${version}`
    const period = el('span', 'egVersionPeriod')
    period.textContent = versionPeriod(version, versions[i + 1])
    head.append(title, ver, period)
    card.append(head)

    // Header buff: the Memory Turbulence of this MoC version, numbers highlighted like gear text.
    const effect = endgameEffects(mode, version)[0]
    if (effect) {
      const buff = el('div', 'egBuff')
      const buffName = el('div', 'egBuffName')
      buffName.textContent = `${effect.label}`
      const buffDesc = el('div', 'egBuffDesc')
      paintNumbers(buffDesc, buffText(effect.description))
      buff.append(buffName, buffDesc)
      card.append(buff)
    }

    const stage = lastStage(mode, version)
    if (stage.title) {
      const cap = el('div', 'egWaveCaption')
      cap.textContent = `${stage.title} · ур. ${stage.level}`
      card.append(cap)
    }
    const nodesRow = nodesPreview(stage.nodes)
    card.append(nodesRow)
    if (!stage.nodes.length) {
      const none = el('div', 'dim')
      none.textContent = 'Нет данных по комнатам'
      card.append(none)
    }
    card.onclick = () => { ov.close(); resolve(version) }
    list.append(card)
  })

  return promise
}
