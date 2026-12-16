/**
 * §84.3 — app shell: grouped left nav rail, hash routing, loading/error surface.
 *
 * UI-only orchestration (rule 84.1): navigation, route activation, and the status/busy
 * surface. It owns no domain logic — panels render themselves. Routes whose backing
 * capability is not fully available show the capability's STATUS + REASON instead of a
 * stub (rule 84.1), sourced from `capabilities.ts`.
 */
import { capability, unavailableReason } from './capabilities'
import { BUILD_COMMIT, PROJECT_VERSION, UPDATE_CHECK_INTERVAL_MS, checkForUpdate, pullLatestVersion, type UpdateStatus } from './updater'

export interface Route {
  id: string
  label: string
  group: 'PARTY' | 'BATTLE'
  /** capability id this route is backed by; when its status !== 'available' the panel shows why */
  capability?: string
  /** refreshed every time the route becomes active (pages render their own empty/loading states) */
  enter?: () => void
}

/** every route owns exactly one `<div class="route-panel" id="panel-<id>">` */
export function panelOf(r: Route): string { return `panel-${r.id}` }

export const ROUTES: Route[] = [
  { id: 'team', label: 'Отряд', group: 'PARTY' },
  { id: 'simulation', label: 'Симуляция', group: 'BATTLE', capability: 'battle.run' },
  { id: 'encounter', label: 'Энкаунтер', group: 'BATTLE', capability: 'battle.run' },
]

/** nav section titles */
export const GROUP_LABELS: Record<Route['group'], string> = {
  PARTY: 'Отряд',
  BATTLE: 'Бой',
}
/** rarely-used technical section starts collapsed; activating one of its routes expands it */
const DEFAULT_COLLAPSED: Record<string, boolean> = {}

const DEFAULT_ROUTE = ROUTES[0].id

/** pages register their refresh hook here — avoids shell → page → shell import cycles */
const ENTER_HOOKS: Record<string, () => void> = {}
export function setRouteEnter(id: string, fn: () => void): void { ENTER_HOOKS[id] = fn }

function routeOf(id: string): Route | undefined {
  return ROUTES.find(r => r.id === id)
}

export function currentRoute(): string {
  const id = location.hash.replace(/^#\/?/, '')
  return routeOf(id) ? id : DEFAULT_ROUTE
}

export function navigate(id: string): void {
  if (location.hash === `#/${id}`) activate(id)
  else location.hash = `#/${id}`
}

/** activate a route's nav button + panel; render the capability notice when not available */
function activate(id: string): void {
  const route = routeOf(id) ?? routeOf(DEFAULT_ROUTE)!
  expandGroup(route.group)
  for (const b of document.querySelectorAll<HTMLButtonElement>('#navRail .nav-btn'))
    b.classList.toggle('active', b.dataset.route === route.id)
  for (const p of document.querySelectorAll('.route-panel'))
    p.classList.toggle('active', p.id === panelOf(route))
  renderCapabilityNotice(route)
  const enter = ENTER_HOOKS[route.id] ?? route.enter
  if (enter) enter()
}

/** rule 84.1: a route backed by an unavailable/partial capability states its status + reason. */
function renderCapabilityNotice(route: Route): void {
  const panel = document.getElementById(panelOf(route))
  if (!panel) return
  let notice = panel.querySelector<HTMLElement>(':scope > .cap-notice')
  if (!route.capability) { notice?.remove(); return }
  const cap = capability(route.capability)
  const reason = unavailableReason(route.capability)
  if (!cap || cap.status === 'available') { notice?.remove(); return }
  if (!notice) {
    notice = document.createElement('div')
    notice.className = 'cap-notice'
    panel.prepend(notice)
  }
  notice.dataset.status = cap.status
  notice.innerHTML =
    `<strong>${cap.status === 'partial' ? 'Частичная поддержка' : 'Недоступно'}</strong> — ` +
    `${route.label}: ${reason ?? 'backend не подключён'}`
}

// ---------------------------------------------------------------- status / busy surface

export type StatusKind = 'info' | 'loading' | 'error'

export function showStatus(msg: string, kind: StatusKind = 'info'): void {
  const bar = document.getElementById('statusBar')
  if (!bar) return
  bar.textContent = msg
  bar.dataset.kind = kind
  bar.style.display = msg ? '' : 'none'
}

export function clearStatus(): void {
  showStatus('')
}

/** run work behind the status surface; loading → result/error, always restores the busy class */
export async function withBusy<T>(label: string, fn: () => Promise<T> | T): Promise<T | undefined> {
  document.body.classList.add('busy')
  showStatus(label, 'loading')
  try {
    const out = await fn()
    clearStatus()
    return out
  } catch (e) {
    console.error(e)
    showStatus('Не удалось выполнить действие. Повторите попытку; если ошибка повторится, перезагрузите страницу.', 'error')
    return undefined
  } finally {
    document.body.classList.remove('busy')
  }
}

// ---------------------------------------------------------------- collapsible nav groups

const COLLAPSED_KEY = 'nav.collapsed'
let collapsed: Record<string, boolean> = { ...DEFAULT_COLLAPSED }

function loadCollapsed(): void {
  try {
    const raw = globalThis.localStorage?.getItem(COLLAPSED_KEY)
    if (raw) collapsed = { ...DEFAULT_COLLAPSED, ...JSON.parse(raw) as Record<string, boolean> }
  } catch { /* node harness без storage — остаются дефолты */ }
}
function saveCollapsed(): void {
  try { globalThis.localStorage?.setItem(COLLAPSED_KEY, JSON.stringify(collapsed)) } catch { /* no-op */ }
}
function syncGroupStates(): void {
  for (const g of document.querySelectorAll<HTMLElement>('.nav-group-body')) {
    const isCollapsed = !!collapsed[g.dataset.group ?? '']
    g.classList.toggle('collapsed', isCollapsed)
    g.setAttribute('aria-hidden', String(isCollapsed))
  }
  for (const h of document.querySelectorAll<HTMLButtonElement>('.nav-group')) {
    const isCollapsed = !!collapsed[h.dataset.group ?? '']
    h.classList.toggle('collapsed', isCollapsed)
    h.setAttribute('aria-expanded', String(!isCollapsed))
  }
}
function toggleGroup(group: string): void {
  collapsed[group] = !collapsed[group]
  saveCollapsed()
  syncGroupStates()
}
function expandGroup(group: string): void {
  if (!collapsed[group]) return
  collapsed[group] = false
  saveCollapsed()
  syncGroupStates()
}

// ---------------------------------------------------------------- init

/** Project version + GitHub update button (disabled until a newer commit is available). */
function renderVersionBar(): void {
  const bar = document.getElementById('versionBar')
  if (!bar) return
  bar.title = 'Версия проекта'
  bar.innerHTML = ''
  const chip = document.createElement('span')
  chip.className = 'verChip'
  chip.title = 'Текущая версия проекта'
  const label = document.createElement('i')
  label.textContent = 'версия'
  const value = document.createElement('b')
  value.textContent = PROJECT_VERSION
  chip.append(label, value)
  const wrap = document.createElement('span')
  wrap.className = 'updateBtnWrap'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'appUpdateBtn'
  btn.className = 'updateBtn'
  btn.textContent = 'Обновить'
  btn.disabled = true
  btn.dataset.currentCommit = BUILD_COMMIT
  btn.onclick = async () => {
    if (btn.disabled) return
    const previous = btn.textContent
    btn.disabled = true
    btn.textContent = 'Обновляю…'
    const result = await pullLatestVersion()
    if (result.ok) {
      if (result.reload) location.reload()
      return
    }
    showStatus(result.detail ?? 'Не удалось обновить репозиторий', 'error')
    btn.disabled = false
    btn.textContent = previous || 'Обновить'
  }
  wrap.append(btn)
  bar.append(chip, wrap)
  setUpdateButtonTitle(BUILD_COMMIT, undefined)
}

const shortCommit = (sha?: string): string => (sha ? sha.slice(0, 7) : '—')

function setUpdateButtonTitle(currentCommit: string, latestCommit?: string): void {
  const btn = document.getElementById('appUpdateBtn') as HTMLButtonElement | null
  const title = `Текущий коммит: ${shortCommit(currentCommit)}\nНовый коммит: ${latestCommit ? shortCommit(latestCommit) : '—'}`
  if (btn) btn.title = title
  if (btn?.parentElement) btn.parentElement.title = title
}

/** Update the always-visible Обновить button from the latest GitHub commit check. */
export function setUpdateStatus(status: UpdateStatus): void {
  const btn = document.getElementById('appUpdateBtn') as HTMLButtonElement | null
  if (!btn) return
  btn.disabled = !status.available
  btn.dataset.currentCommit = status.currentCommit
  if (status.latestCommit) btn.dataset.latestCommit = status.latestCommit
  else delete btn.dataset.latestCommit
  setUpdateButtonTitle(status.currentCommit, status.latestCommit)
}

let updateTimer: ReturnType<typeof setInterval> | undefined

/** Check GitHub for a newer commit on startup and every 30 minutes. */
export function startUpdateChecker(): void {
  if (updateTimer !== undefined) return
  let last: UpdateStatus | undefined
  const check = async (): Promise<void> => {
    const status = await checkForUpdate()
    if (!status.latestCommit && last?.latestCommit) return
    last = status
    setUpdateStatus(status)
  }
  void check()
  updateTimer = setInterval(() => { void check() }, UPDATE_CHECK_INTERVAL_MS)
}

export function initShell(): void {
  const rail = document.getElementById('navRail')
  if (!rail) return
  rail.innerHTML = ''
  loadCollapsed()
  let lastGroup = ''
  let body: HTMLElement | null = null
  for (const r of ROUTES) {
    if (r.group !== lastGroup) {
      lastGroup = r.group
      const h = document.createElement('button')
      h.className = 'nav-group'
      h.dataset.group = r.group
      h.type = 'button'
      h.setAttribute('aria-controls', `nav-group-${r.group.toLowerCase()}`)
      h.textContent = GROUP_LABELS[r.group]
      h.title = 'Свернуть / развернуть раздел'
      h.onclick = () => toggleGroup(r.group)
      rail.append(h)
      body = document.createElement('div')
      body.className = 'nav-group-body'
      body.dataset.group = r.group
      body.id = `nav-group-${r.group.toLowerCase()}`
      rail.append(body)
    }
    const b = document.createElement('button')
    b.className = 'nav-btn'
    b.dataset.route = r.id
    b.textContent = r.label
    const cap = r.capability ? capability(r.capability) : undefined
    if (cap && cap.status !== 'available') {
      const badge = document.createElement('span')
      badge.className = 'nav-badge'
      badge.dataset.status = cap.status
      badge.textContent = cap.status === 'partial' ? '~' : '!'
      b.append(badge)
    }
    b.onclick = () => navigate(r.id)
    ;(body ?? rail).append(b)
  }
  const partyBody = document.getElementById('nav-group-party')
  if (partyBody) {
    const placeholder = document.createElement('button')
    placeholder.type = 'button'
    placeholder.className = 'nav-btn'
    placeholder.dataset.placeholder = 'relics'
    placeholder.textContent = 'Реликвии'
    placeholder.title = 'В разработке'
    partyBody.append(placeholder)
  }
  syncGroupStates()
  renderVersionBar()
  document.querySelectorAll<HTMLElement>('[data-go]').forEach(b => { b.onclick = () => navigate(b.dataset.go as string) })
  window.addEventListener('hashchange', () => activate(currentRoute()))
  if (!location.hash) location.hash = `#/${DEFAULT_ROUTE}`
  else activate(currentRoute())
}
