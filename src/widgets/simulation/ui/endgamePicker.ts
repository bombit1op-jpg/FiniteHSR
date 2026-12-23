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
const fmtNum = (n: number): string => {
  if (!Number.isFinite(n)) return '0'
  const r = Math.round(n * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}

const fmtDate = (raw?: string): string => {
  const s = String(raw ?? '').trim()
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : ''
}

function seasonMetaLines(effect: { rotationId?: string; liveBegin?: string; liveEnd?: string; begin?: string; end?: string }): string[] {
  const lines: string[] = []
  if (effect.rotationId) lines.push(`Season ID ${effect.rotationId}`)
  const begin = fmtDate(effect.liveBegin) || fmtDate(effect.begin)
  const end = fmtDate(effect.liveEnd) || fmtDate(effect.end)
  if (begin || end) lines.push(`Live Period ${begin} ~ ${end}`.trim())
  return lines
}

/** Orange numbers, same treatment as relic/planar set descriptions. */
export function paintNumbers(parent: HTMLElement, text: string): void {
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
  return String(description ?? '')
    .replace(/^Start:.*?(?:AM|PM)\s*/i, '')
    .replace(/\\n/g, '\n')
    .trim()
}

type EnemyTipData = {
  id?: string | number
  lv: number
  stats: Array<{ icon: string; label: string; value: string }>
  resists: Array<{ elem: string; value: number }>
}
let enemyTipEl: HTMLElement | null = null
let enemyTipTimer: number | undefined
function ensureEnemyTip(): HTMLElement {
  if (enemyTipEl) return enemyTipEl
  enemyTipEl = document.createElement('div')
  enemyTipEl.className = 'enemy-tooltip'
  enemyTipEl.setAttribute('role', 'tooltip')
  enemyTipEl.setAttribute('aria-hidden', 'true')
  document.body.appendChild(enemyTipEl)
  window.addEventListener('scroll', hideEnemyTip, { passive: true })
  return enemyTipEl
}
function hideEnemyTip(): void {
  window.clearTimeout(enemyTipTimer)
  if (!enemyTipEl) return
  enemyTipEl.classList.remove('visible')
  enemyTipEl.setAttribute('aria-hidden', 'true')
}
function showEnemyTip(target: HTMLElement, data: EnemyTipData): void {
  const tip = ensureEnemyTip()
  const hasId = data.id !== undefined && data.id !== null && data.id !== '' && data.id !== '—'
  const header = hasId
    ? '<div class="enemy-tooltip__header"><span class="enemy-tooltip__id">#' + data.id + '</span><span class="enemy-tooltip__sep">·</span><span class="enemy-tooltip__lv">Lv.' + data.lv + '</span></div>'
    : '<div class="enemy-tooltip__header"><span class="enemy-tooltip__lv">Lv.' + data.lv + '</span></div>'
  const stats = data.stats.map(s => '<div class="stat-row"><span class="stat-row__left"><img class="stat-row__icon" src="' + s.icon + '" alt="">' + s.label + '</span><b>' + s.value + '</b></div>').join('')
  const res = data.resists.length
    ? '<div class="enemy-tooltip__divider"></div><div class="enemy-tooltip__section"><div class="section-label">Resists</div><div class="resists-row">' + data.resists.map(r => '<span class="resist-chip"><img src="' + elemIconUrl(r.elem as any) + '" alt="' + r.elem + '">' + Math.round(r.value * 100) + '%</span>').join('') + '</div></div>'
    : ''
  tip.innerHTML = header + '<div class="enemy-tooltip__stats">' + stats + '</div>' + res
  tip.classList.add('visible')
  tip.setAttribute('aria-hidden', 'false')
  const rect = target.getBoundingClientRect()
  const cardWidth = Math.round(rect.width)
  const tipWidth = cardWidth
  tip.style.width = tipWidth + 'px'
  tip.style.minWidth = '0px'
  tip.style.maxWidth = tipWidth + 'px'
  const tr = tip.getBoundingClientRect()
  let left = rect.left
  let top = rect.top - tr.height - 10
  let below = false
  left = Math.max(8, Math.min(left, window.innerWidth - tr.width - 8))
  if (top < 8) { top = rect.bottom + 10; below = true }
  tip.classList.toggle('below', below)
  tip.style.left = left + 'px'
  tip.style.top = top + 'px'
  tip.style.setProperty('--arrow-x', Math.max(14, Math.min(Math.round(rect.width / 2), tr.width - 14)) + 'px')
}
function bindEnemyTip(card: HTMLElement, data: EnemyTipData): void {
  card.addEventListener('mouseenter', () => { enemyTipTimer = window.setTimeout(() => showEnemyTip(card, data), 140) })
  card.addEventListener('mouseleave', hideEnemyTip)
  card.addEventListener('focus', () => showEnemyTip(card, data))
  card.addEventListener('blur', hideEnemyTip)
}

/** One enemy card: compact card + hover/tap tooltip for details. */
function enemyCard(group: EnemySpec): HTMLElement {
  const g: any = group as any
  const card = el('div', 'egEnemyCard' + (g.invasionLevel ? ' egEnemyCorroded' : ''))
  const artWrap = el('div', 'egEnemyArtWrap')
  const art = iconNode(enemyIconUrl(group.name), group.name, {
    cls: 'egEnemyArt', size: 96, fit: 'contain',
    fallbackText: safeInitial(group.name), tint: '#f5d76e', title: group.name,
  })
  artWrap.append(art)
  if (g.invasionLevel) {
    const badge = el('div', 'egCorrosionBadgeCard')
    badge.textContent = `⚠ Corr. Lv. ${g.invasionLevel}`
    artWrap.append(badge)
  }
  card.append(artWrap)
  const name = el('div', 'egEnemyName')
  name.textContent = group.name
  card.append(name)
  const weak = el('div', 'egWeakRow')
  for (const elem of group.weaknesses as Elem[]) {
    weak.append(iconNode(elemIconUrl(elem), elem, {
      cls: 'egWeakIcon', size: 18, fit: 'contain', fallbackText: safeInitial(elem), tint: '#cfe3ff', title: `Weakness: ${elem}`,
    }))
  }
  card.append(weak)
  const phases: number[] = Array.isArray(g.hpPhases) && g.hpPhases.length > 1 ? g.hpPhases : [group.hp]
  const samePhases = phases.length > 1 && phases.every(p => p === phases[0])

  const mkStatIcon = (src: string, label: string) => iconNode(src, label, { cls: 'egStatIconImg', size: 16, fit: 'contain', fallbackText: '', title: label })

  const hpRow = el('div', 'egStatRow egStatRowHp')
  hpRow.title = 'HP'
  hpRow.append(mkStatIcon('/icons/stats/HP.png', 'HP'))
  const hpVal = el('span', 'egStatVal')
  if (phases.length === 1) {
    hpVal.textContent = fmt(phases[0])
  } else if (samePhases) {
    hpVal.textContent = fmt(phases[0]) + ' × ' + phases.length + ' phases'
  } else {
    hpVal.innerHTML = phases.map((p, i) => '<span class="egHpPhase">P' + (i + 1) + ' ' + fmt(p) + '</span>').join('<span class="egHpSep"> / </span>')
  }
  hpRow.append(hpVal)
  card.append(hpRow)

  const pair = el('div', 'egStatPair')
  const spd = el('span', 'egStatPill')
  spd.title = 'SPD'
  spd.append(mkStatIcon('/icons/buffs/SPD%20Boost.png', 'SPD'))
  const spdVal = el('span', 'egStatVal'); spdVal.textContent = fmtNum(group.spd); spd.append(spdVal)
  const tough = el('span', 'egStatPill')
  tough.title = 'Toughness'
  tough.append(mkStatIcon('/icons/stats/Break Effect.png', 'Toughness'))
  const toughVal = el('span', 'egStatVal')
  const bars = (group as any).toughnessBars
  toughVal.textContent = Array.isArray(bars) && bars.length > 1 ? `${fmtNum(group.toughness)} ×${bars.length}` : fmtNum(group.toughness)
  tough.append(toughVal)
  pair.append(spd, tough)
  card.append(pair)

  if (g.voracityHp || (g.voracityHpRatio && group.hp)) {
    const vh = g.voracityHp ?? Math.round(group.hp * g.voracityHpRatio)
    const pct = g.voracityHpRatio ? ' (' + Math.round(g.voracityHpRatio * 100) + '%)' : ''
    const corr = el('div', 'egStatRow egStatLineCorrosion')
    corr.title = 'Voracity HP'
    corr.append(mkStatIcon('/icons/stats/Corrosion.png', 'Voracity HP'))
    const corrVal = el('span', 'egStatVal'); corrVal.textContent = '+' + fmt(vh) + pct; corr.append(corrVal)
    card.append(corr)
  }

  const resEntries = Object.entries((group as any).res ?? {}).filter(([, v]) => typeof v === 'number' && (v as number) > 0)
  const tipData: EnemyTipData = {
    id: g.monsterId,
    lv: group.level,
    stats: [
      { icon: '/icons/stats/ATK.png', label: 'ATK', value: fmt(group.atk ?? 0) },
      { icon: '/icons/stats/DEF.png', label: 'DEF', value: fmt(group.def ?? 0) },
      { icon: '/icons/stats/Effect RES.png', label: 'Effect RES', value: Math.round((group.effectRes ?? 0) * 100) + '%' },
    ],
    resists: resEntries.map(([elem, value]) => ({ elem, value: value as number })),
  }
  bindEnemyTip(card, tipData)

  return card
}

/** Full enemy cards for each room/wave, shared by the version picker and the encounter tab. */
export function nodesPreview(nodes: Array<{ id: string; waves: EnemySpec[][]; invasionLevel?: number; voracityHpRatio?: number; invasionDesc?: string }>, selectedNode?: number): HTMLElement {
  const maxEnemies = Math.max(0, ...nodes.flatMap(n => n.waves.map(w => w.length)))
  const dense = maxEnemies >= 4
  const nodesRow = el('div', 'egNodesRow' + (dense ? ' egNodesRowDense' : ''))
  nodesRow.style.setProperty('--nodes', String(Math.max(1, nodes.length)))
  nodesRow.style.setProperty('--max-enemies', String(maxEnemies))
  nodes.forEach((node, idx) => {
    const nodeEl = el('div', 'egWave' + (selectedNode === idx ? ' is-selected' : ''))
    ;(nodeEl as HTMLElement).dataset.nodeIndex = String(idx)
    nodeEl.style.transition = 'border-color 220ms ease, box-shadow 220ms ease, background-color 220ms ease'
    nodeEl.style.borderColor = ''
    nodeEl.style.boxShadow = 'none'
    if (selectedNode === idx) {
      requestAnimationFrame(() => {
        nodeEl.style.borderColor = '#f0c040'
        nodeEl.style.boxShadow = '0 0 0 1px rgba(240,192,64,.25), 0 0 18px rgba(240,192,64,.08)'
      })
    }
    const tag = el('span', 'egWaveTag')
    tag.textContent = node.id ? node.id.toUpperCase() : ''
    nodeEl.append(tag)
    if (node.invasionLevel || node.voracityHpRatio) {
      const box = el('div', 'egCorrosionBox')
      const head = el('button', 'egCorrosionHead') as HTMLButtonElement
      head.type = 'button'
      const icon = el('span', 'egCorrosionIcon')
      icon.textContent = '!'
      const title = el('span', 'egCorrosionTitle')
      title.textContent = 'Voracity Corrosion'
      const badge = el('span', 'egCorrosionBadge')
      const bits: string[] = []
      if (node.invasionLevel) bits.push(`Lv. ${node.invasionLevel}`)
      if (node.voracityHpRatio) bits.push(`${Math.round(node.voracityHpRatio * 100)}% HP`)
      badge.textContent = bits.join(' · ')
      const toggle = el('span', 'egCorrosionToggle')
      toggle.textContent = '▸'
      head.append(icon, title, badge, toggle)
      box.append(head)
      const body = el('div', 'egCorrosionBody') as HTMLElement
      body.style.display = 'none'
      if (node.invasionLevel) {
        const lv = el('div', 'egCorrosionLine')
        lv.innerHTML = `<span class="egCorrosionKey">Corrosion Lv.</span> <span class="egCorrosionVal">${node.invasionLevel}</span>`
        body.append(lv)
      }
      if (node.invasionDesc) {
        const desc = el('div', 'egCorrosionDesc')
        desc.textContent = node.invasionDesc
        body.append(desc)
      }
      if (node.voracityHpRatio) {
        const hp = el('div', 'egCorrosionLine')
        hp.innerHTML = `<span class="egCorrosionKey">Voracity HP:</span> <span class="egCorrosionVal">${Math.round(node.voracityHpRatio * 100)}% of Max HP</span>`
        body.append(hp)
      }
      box.append(body)
      head.onclick = () => {
        const open = body.style.display !== 'none'
        body.style.display = open ? 'none' : ''
        toggle.textContent = open ? '▸' : '▾'
        box.classList.toggle('open', !open)
      }
      nodeEl.append(box)
    }
    node.waves.forEach((wave, wi) => {
      const rowEl = el('div', 'egWaveRow')
      const label = el('span', 'egWaveLabel')
      label.textContent = `Wave ${wi + 1}`
      const field = el('div', 'egWaveField')
      field.style.setProperty('--cards', String(Math.max(1, wave.length)))
      field.style.setProperty('--enemies', String(Math.max(1, wave.length)))
      if (dense) field.classList.add('egWaveFieldDense')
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
  nodes: Array<{ id: string; waves: EnemySpec[][]; invasionLevel?: number; voracityHpRatio?: number; invasionDesc?: string }>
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
    nodes: (stage?.rooms ?? []).map(r => ({ id: r.id, waves: r.waves ?? [r.enemies], invasionLevel: r.invasionLevel, voracityHpRatio: r.voracityHpRatio, invasionDesc: r.invasionDesc })),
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

    const effect = endgameEffects(mode, version)[0]
    const rotationName = effect?.label || MODE_TITLES[mode]

    const head = el('div', 'egVersionHead')
    const title = el('span', 'egVersionTitle')
    title.textContent = rotationName
    const period = el('span', 'egVersionPeriod')
    const live = effect ? seasonMetaLines(effect).find(l => l.startsWith('Live Period')) : undefined
    period.textContent = live?.replace('Live Period ', '') || versionPeriod(version, versions[i + 1])
    const ver = el('span', 'egVersionBadge')
    ver.textContent = `v${version}`
    head.append(title, period, ver)
    const idLine = effect ? seasonMetaLines(effect).find(l => l.startsWith('Season ID')) : undefined
    if (idLine) {
      const sid = el('span', 'egVersionPeriod')
      sid.textContent = idLine
      head.append(sid)
    }
    card.append(head)

    // Header buff: the Memory Turbulence of this MoC version, numbers highlighted like gear text.
    if (effect) {
      const buff = el('div', 'egBuff')
      const buffName = el('div', 'egBuffName')
      buffName.textContent = 'Stage buff'
      buff.append(buffName)
      const buffDesc = el('div', 'egBuffDesc')
      paintNumbers(buffDesc, buffText(effect.description))
      buff.append(buffDesc)
      card.append(buff)
    }

    const stage = lastStage(mode, version)
    if (stage.title) {
      const cap = el('div', 'egWaveCaption')
      cap.textContent = `${stage.title} · Lv. ${stage.level}`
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
