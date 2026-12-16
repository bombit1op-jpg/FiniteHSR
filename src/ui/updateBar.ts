/** Project release identity + repository update button (top bar). */
export const PROJECT_VERSION = '0.43.0'
export const PROJECT_STAGE = 'beta'
export const PROJECT_LABEL = `v${PROJECT_VERSION} · ${PROJECT_STAGE}`

const REPO = 'bombit1op-jpg/FiniteHSR'
const BRANCH = 'main'
export const COMMITS_API = `https://api.github.com/repos/${REPO}/commits/${BRANCH}`
export const AUTO_UPDATE_MS = 30 * 60 * 1000
const ATTEMPT_KEY = 'FiniteHSR.updateAttempt'

declare const __APP_COMMIT__: string | undefined
declare const __APP_BUILD_TIME__: number | undefined

const CURRENT_COMMIT = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : ''
const BUILD_TIME = typeof __APP_BUILD_TIME__ === 'number' ? __APP_BUILD_TIME__ : Date.now()

export interface RemoteHead {
  sha: string
  committedAt: number
}

/** True when the repository's main branch has a commit newer than this build. */
export function hasNewCommits(remote: RemoteHead, commit = CURRENT_COMMIT, builtAt = BUILD_TIME): boolean {
  if (commit && remote.sha === commit) return false
  return remote.committedAt > builtAt
}

export async function fetchRemoteHead(fetchImpl: typeof fetch): Promise<RemoteHead | undefined> {
  try {
    const res = await fetchImpl(`${COMMITS_API}?t=${Date.now()}`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    })
    if (!res.ok) return undefined
    const data = await res.json() as { sha?: unknown; commit?: { committer?: { date?: unknown } } }
    if (typeof data?.sha !== 'string') return undefined
    const raw = data.commit?.committer?.date
    const committedAt = typeof raw === 'string' ? Date.parse(raw) : 0
    return { sha: data.sha, committedAt: Number.isFinite(committedAt) ? committedAt : 0 }
  } catch {
    return undefined
  }
}

function readAttempt(): { sha: string; at: number } | undefined {
  try {
    const raw = localStorage.getItem(ATTEMPT_KEY)
    if (!raw) return undefined
    const p = JSON.parse(raw) as { sha?: unknown; at?: unknown }
    return typeof p.sha === 'string' && typeof p.at === 'number' ? { sha: p.sha, at: p.at } : undefined
  } catch {
    return undefined
  }
}

function markAttempt(sha: string, now = Date.now()): void {
  try { localStorage.setItem(ATTEMPT_KEY, JSON.stringify({ sha, at: now })) } catch { /* ignore */ }
}

/** Avoid a reload loop while a fresh deployment is not served yet: retry the same sha after the interval. */
export function shouldAutoApply(remote: RemoteHead, now = Date.now()): boolean {
  const prev = readAttempt()
  return !(prev && prev.sha === remote.sha && now - prev.at < AUTO_UPDATE_MS)
}

export function reloadWithVersion(sha: string): void {
  const url = new URL(window.location.href)
  url.searchParams.set('v', sha.slice(0, 12))
  window.location.href = url.toString()
}

export function initVersionBar(bar: HTMLElement): void {
  bar.innerHTML = ''
  const chip = document.createElement('span')
  chip.className = 'verChip'
  chip.title = `Версия проекта ${PROJECT_LABEL}`
  const tag = document.createElement('i')
  tag.textContent = 'проект'
  const val = document.createElement('b')
  val.textContent = PROJECT_LABEL
  chip.append(tag, val)
  bar.append(chip)

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'updateBtn'
  btn.textContent = 'Обновить'
  btn.disabled = true
  btn.title = 'Проверка обновлений…'
  bar.append(btn)

  let latest: RemoteHead | undefined
  let checking = false

  const apply = (remote: RemoteHead): void => {
    markAttempt(remote.sha)
    btn.disabled = true
    btn.textContent = 'Обновление…'
    reloadWithVersion(remote.sha)
  }
  btn.onclick = () => { if (latest) apply(latest) }

  const check = async (autoApply: boolean): Promise<void> => {
    if (checking) return
    checking = true
    try {
      const win = window as unknown as { fetch?: typeof fetch }
      if (!win.fetch) {
        btn.title = 'Проверка обновлений недоступна'
        return
      }
      const remote = await fetchRemoteHead(win.fetch.bind(window))
      if (!remote) {
        btn.disabled = true
        btn.title = 'Не удалось проверить обновления'
        return
      }
      const available = hasNewCommits(remote)
      latest = available ? remote : undefined
      btn.disabled = !available
      if (available) {
        const when = remote.committedAt ? new Date(remote.committedAt).toLocaleString() : ''
        btn.title = `Доступно обновление ${remote.sha.slice(0, 7)}${when ? ` (${when})` : ''}`
        if (autoApply && shouldAutoApply(remote)) apply(remote)
      } else {
        btn.title = `Обновлений нет${CURRENT_COMMIT ? ` · ${CURRENT_COMMIT.slice(0, 7)}` : ''}`
      }
    } finally {
      checking = false
    }
  }

  // Check on page load/restart and periodically (30 min) in a real browser.
  const isBrowser = typeof window !== 'undefined' && window === (globalThis as unknown)
  if (!isBrowser) return
  void check(true)
  if (typeof window.setInterval === 'function') {
    window.setInterval(() => { void check(true) }, AUTO_UPDATE_MS)
  }
}
