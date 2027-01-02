import { el } from './dom'

/** Single fixed hover tooltip shared by party/relic screens (same look as the enemy tooltip). */
let tipEl: HTMLElement | null = null
let activeTarget: HTMLElement | null = null
let pinnedTarget: HTMLElement | null = null
let pinnedOpts: HoverTipOptions = {}
let showTimer: number | undefined
let hoverToken = 0

export type TipBuilder = () => HTMLElement | null | Promise<HTMLElement | null>

function ensureTip(): HTMLElement {
  if (tipEl) return tipEl
  tipEl = el('div', 'enemy-tooltip game-tooltip')
  tipEl.setAttribute('aria-hidden', 'true')
  document.body.append(tipEl)
  const onScroll = (e: Event): void => {
    const t = e.target as Node | null
    if (tipEl && t && tipEl.contains(t)) return // scrolling inside the expanded tooltip itself
    if (pinnedTarget) closePinned()
    else hideTip()
  }
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', () => {
    const target = pinnedTarget ?? activeTarget
    if (target && tipEl?.classList.contains('visible')) positionTip(tipEl, target)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pinnedTarget) closePinned()
  })
  document.addEventListener('pointerdown', (e) => {
    if (!pinnedTarget || !tipEl) return
    const t = e.target as Node | null
    if (t && (tipEl.contains(t) || pinnedTarget.contains(t) || pinnedOpts.expandOn?.contains(t))) return
    closePinned()
  })
  return tipEl
}

function positionTip(tip: HTMLElement, target: HTMLElement): void {
  const rect = target.getBoundingClientRect()
  const tr = tip.getBoundingClientRect()
  let left = rect.left + rect.width / 2 - tr.width / 2
  left = Math.max(8, Math.min(left, window.innerWidth - tr.width - 8))
  let top = rect.top - tr.height - 10
  let below = false
  if (top < 8) {
    top = rect.bottom + 10
    below = true
  }
  if (top + tr.height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - tr.height - 8)
  tip.classList.toggle('below', below)
  tip.style.left = `${Math.round(left)}px`
  tip.style.top = `${Math.round(top)}px`
  const arrowX = Math.max(14, Math.min(tr.width - 14, rect.left + rect.width / 2 - left))
  tip.style.setProperty('--arrow-x', `${Math.round(arrowX)}px`)
}

function presentTip(target: HTMLElement, content: HTMLElement, opts: HoverTipOptions, expanded: boolean): void {
  const tip = ensureTip()
  const long = content.classList.contains('game-tooltipLong') || content.dataset.long === '1'
  tip.className = `enemy-tooltip game-tooltip visible${long ? ' long' : ''}${expanded ? ' expanded' : ''}${opts.className ? ` ${opts.className}` : ''}`
  tip.innerHTML = ''
  tip.append(content)
  if (long) {
    const hint = el('div', 'game-tooltipHint')
    hint.textContent = expanded ? 'Нажмите вне окна или Esc, чтобы закрыть' : 'Нажмите на иконку, чтобы раскрыть полностью'
    tip.append(hint)
  }
  tip.setAttribute('aria-hidden', 'false')
  tip.style.left = ''
  tip.style.top = ''
  positionTip(tip, target)
}

async function resolveContent(build: TipBuilder): Promise<HTMLElement | null> {
  try {
    return await build()
  } catch {
    return null
  }
}

function hideTip(): void {
  hoverToken++
  if (showTimer !== undefined) { window.clearTimeout(showTimer); showTimer = undefined }
  if (!tipEl) return
  tipEl.classList.remove('visible')
  tipEl.setAttribute('aria-hidden', 'true')
  activeTarget = null
}

function closePinned(): void {
  pinnedTarget = null
  pinnedOpts = {}
  hideTip()
}

export interface HoverTipOptions {
  delay?: number
  className?: string
  /** element whose click opens a pinned, wider copy of the tooltip (e.g. the skill/eidolon icon) */
  expandOn?: HTMLElement
  /** sync check whether the content is long enough to expand on click (keeps normal click actions for short tips) */
  isLong?: () => boolean
}

/**
 * Attach a hover/focus tooltip whose content is built lazily on each show (so live values such as
 * the current skill level or equipped set count are always fresh). Long content gets a compact
 * capped hover preview; clicking `expandOn` opens a pinned wide version with full text.
 */
export function attachHoverTip(
  target: HTMLElement,
  build: TipBuilder,
  opts: HoverTipOptions = {},
): () => void {
  const delay = opts.delay ?? 120
  const open = (): void => {
    if (showTimer !== undefined) { window.clearTimeout(showTimer); showTimer = undefined }
    if (pinnedTarget) {
      if (pinnedTarget === target) return
      closePinned()
    }
    if (activeTarget === target && tipEl?.classList.contains('visible')) return
    if (tipEl?.classList.contains('visible')) hideTip()
    const token = ++hoverToken
    activeTarget = target
    showTimer = window.setTimeout(() => {
      showTimer = undefined
      void resolveContent(build).then(content => {
        if (token !== hoverToken || activeTarget !== target) return
        if (!content) return
        presentTip(target, content, opts, false)
      })
    }, delay)
  }
  const leave = (): void => {
    if (showTimer !== undefined) { window.clearTimeout(showTimer); showTimer = undefined }
    if (pinnedTarget === target) return
    if (activeTarget === target || tipEl?.classList.contains('visible')) hideTip()
  }
  const toggleExpanded = async (e: Event): Promise<void> => {
    if (showTimer !== undefined) { window.clearTimeout(showTimer); showTimer = undefined }
    if (pinnedTarget === target) { e.stopPropagation(); closePinned(); return }
    if (opts.isLong && !opts.isLong()) return // keep the element's own click action for short tooltips
    e.stopPropagation()
    const token = ++hoverToken
    const content = await resolveContent(build)
    if (token !== hoverToken) return
    if (!content) return
    const long = content.classList.contains('game-tooltipLong') || content.dataset.long === '1'
    if (!long) {
      // Short (non-expandable) tooltip: clicking its icon must not dismiss the hover hint.
      if (tipEl?.classList.contains('visible')) return
      activeTarget = target
      presentTip(target, content, opts, false)
      return
    }
    if (tipEl?.classList.contains('visible')) hideTip()
    presentTip(target, content, opts, true)
    pinnedTarget = target
    pinnedOpts = opts
    activeTarget = target
  }
  target.addEventListener('mouseenter', open)
  target.addEventListener('mouseleave', leave)
  target.addEventListener('focusin', open)
  target.addEventListener('focusout', leave)
  opts.expandOn?.addEventListener('click', toggleExpanded)
  return () => {
    if (activeTarget === target || pinnedTarget === target) hideTip()
    if (pinnedTarget === target) closePinned()
    target.removeEventListener('mouseenter', open)
    target.removeEventListener('mouseleave', leave)
    target.removeEventListener('focusin', open)
    target.removeEventListener('focusout', leave)
    opts.expandOn?.removeEventListener('click', toggleExpanded)
  }
}

/** Append text with every numeric value highlighted orange (same accent as set percentages). */
export function appendHighlightedNumbers(parent: HTMLElement, text: string): void {
  const parts = text.split(/(\d+(?:[.,]\d+)?%?)/g)
  for (const part of parts) {
    if (!part) continue
    if (/^\d+(?:[.,]\d+)?%?$/.test(part)) {
      const num = el('span', 'tipNum')
      num.textContent = part
      parent.append(num)
    } else {
      parent.append(document.createTextNode(part))
    }
  }
}

/** Standard description tooltip body: title/sub header + highlighted paragraphs. */
export function descTipContent(title: string, sub: string | undefined, text: string): HTMLElement {
  const wrap = el('div', 'game-tooltipContent')
  const header = el('div', 'enemy-tooltip__header')
  const titleEl = el('span', 'game-tooltipTitle')
  titleEl.textContent = title
  header.append(titleEl)
  if (sub) {
    const sep = el('span', 'enemy-tooltip__sep')
    sep.textContent = '·'
    const subEl = el('span', 'enemy-tooltip__lv')
    subEl.textContent = sub
    header.append(sep, subEl)
  }
  const body = el('div', 'game-tooltipBody')
  appendHighlightedNumbers(body, text)
  wrap.append(header, body)
  return wrap
}

export interface VersionTipEntry { name: string; type?: string; text: string; kitId?: string }

function addVersionIcon(content: HTMLElement, entry: VersionTipEntry, renderIcon?: (kitId: string, name: string) => HTMLElement | null): void {
  if (!entry.kitId || !renderIcon) return
  const header = content.querySelector<HTMLElement>('.enemy-tooltip__header')
  if (!header) return
  const icon = renderIcon(entry.kitId, entry.name)
  if (!icon) return
  icon.classList.add('versionTipIcon')
  header.prepend(icon)
}

/** Tooltip body listing several versions of one ability (name + type + description each). */
export function versionsTipContent(
  versions: VersionTipEntry[],
  opts: { renderIcon?: (kitId: string, name: string) => HTMLElement | null } = {},
): HTMLElement {
  if (versions.length === 1) {
    const content = descTipContent(versions[0].name, versions[0].type, versions[0].text)
    addVersionIcon(content, versions[0], opts.renderIcon)
    return content
  }
  const wrap = el('div', 'game-tooltipContent')
  const total = versions.reduce((n, v) => n + v.text.length, 0)
  if (versions.length > 2 || total > 380) wrap.classList.add('game-tooltipLong')
  versions.forEach((v, i) => {
    if (i > 0) wrap.append(el('div', 'game-tooltipDivider'))
    const content = descTipContent(v.name, v.type, v.text)
    addVersionIcon(content, v, opts.renderIcon)
    wrap.append(content)
  })
  return wrap
}
