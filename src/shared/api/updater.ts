import PACKAGE from '@root/package.json'

declare const __APP_COMMIT__: string | undefined

export const PROJECT_VERSION = String(PACKAGE.version)
export const BUILD_COMMIT = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : ''
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000
const REMOTE_COMMIT_URL = 'https://api.github.com/repos/bombit1op-jpg/FiniteHSR/commits/main'

export interface UpdateStatus {
  currentCommit: string
  latestCommit?: string
  available: boolean
}

async function fetchText(fetchImpl: typeof fetch, url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; text: string } | undefined> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
  const timer = controller ? setTimeout(() => controller.abort(), 10_000) : undefined
  try {
    const res = await fetchImpl(url, { ...init, ...(controller ? { signal: controller.signal } : {}) })
    const text = await res.text()
    return { ok: res.ok, status: res.status, text }
  } catch {
    return undefined
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function parseJson(text: string | undefined): Record<string, unknown> | undefined {
  if (!text) return undefined
  try {
    const data = JSON.parse(text) as unknown
    return data && typeof data === 'object' ? data as Record<string, unknown> : undefined
  } catch {
    return undefined
  }
}

/** Current commit: live from the local Vite update endpoint, falling back to the build-time commit. */
export async function getCurrentCommit(
  fetchImpl: typeof fetch | undefined = globalThis.fetch,
  fallback = BUILD_COMMIT,
): Promise<string> {
  if (typeof fetchImpl !== 'function') return fallback
  const res = await fetchText(fetchImpl, '/__app-update', { cache: 'no-store' })
  const data = parseJson(res?.text)
  const current = typeof data?.currentCommit === 'string' ? data.currentCommit.trim() : ''
  return current || fallback
}

export async function checkForUpdate(
  fetchImpl: typeof fetch | undefined = globalThis.fetch,
  fallbackCommit = BUILD_COMMIT,
): Promise<UpdateStatus> {
  const currentCommit = await getCurrentCommit(fetchImpl, fallbackCommit)
  if (typeof fetchImpl !== 'function') return { currentCommit, available: false }
  const res = await fetchText(fetchImpl, `${REMOTE_COMMIT_URL}?t=${Date.now()}`, {
    cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json' },
  })
  const data = parseJson(res?.ok ? res.text : undefined)
  const latestCommit = typeof data?.sha === 'string' ? data.sha.trim() : ''
  const available = !!latestCommit && !!currentCommit && latestCommit !== currentCommit
  return { currentCommit, latestCommit: latestCommit || undefined, available }
}

export interface PullResult {
  ok: boolean
  reload?: boolean
  detail?: string
}

const UPDATE_POLL_INTERVAL_MS = 250
const UPDATE_APPLY_TIMEOUT_MS = 300_000

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

async function waitForUpdateApplied(
  fetchImpl: typeof fetch,
  targetCommit: string,
  oldServerId: string,
  restartRequired: boolean,
): Promise<{ ok: boolean; detail?: string }> {
  const deadline = Date.now() + UPDATE_APPLY_TIMEOUT_MS
  while (Date.now() < deadline) {
    try {
      const res = await fetchImpl(`/__app-update?t=${Date.now()}`, { cache: 'no-store' })
      if (res.ok) {
        const data = parseJson(await res.text()) as { currentCommit?: unknown; serverId?: unknown; updateError?: unknown; updating?: unknown } | undefined
        if (typeof data?.updateError === 'string' && data.updateError) {
          return { ok: false, detail: data.updateError }
        }
        if (data?.updating === true) {
          await sleep(UPDATE_POLL_INTERVAL_MS)
          continue
        }
        const current = typeof data?.currentCommit === 'string' ? data.currentCommit.trim() : ''
        const serverId = typeof data?.serverId === 'string' ? data.serverId : ''
        if (current === targetCommit && (!restartRequired || (!!serverId && serverId !== oldServerId))) {
          return { ok: true }
        }
      }
    } catch { /* server restarting or temporarily unreachable */ }
    await sleep(UPDATE_POLL_INTERVAL_MS)
  }
  return { ok: false, detail: 'Сервер не ответил после обновления' }
}

/** Pull the latest revision through the Vite dev/preview middleware; static hosts fall back
 *  to a normal reload (new deployment is already served). */
export async function pullLatestVersion(
  fetchImpl: typeof fetch | undefined = globalThis.fetch,
): Promise<PullResult> {
  if (typeof fetchImpl !== 'function') return { ok: false, detail: 'Fetch недоступен' }
  let res: Response
  try {
    res = await fetchImpl('/__app-update', { method: 'POST', cache: 'no-store' })
  } catch {
    return { ok: false, detail: 'Нет соединения с сервером' }
  }
  if (res.status === 404 || res.status === 405) return { ok: true, reload: true }
  const text = await res.text().catch(() => '')
  let data: {
    ok?: unknown
    detail?: unknown
    targetCommit?: unknown
    serverId?: unknown
    restartRequired?: unknown
  } | null = null
  try { data = JSON.parse(text) } catch { /* non-JSON static host */ }
  if (!data) return { ok: true, reload: true }
  if (res.ok && data.ok === true) {
    const targetCommit = typeof data.targetCommit === 'string' ? data.targetCommit.trim() : ''
    if (targetCommit) {
      const waited = await waitForUpdateApplied(
        fetchImpl,
        targetCommit,
        typeof data.serverId === 'string' ? data.serverId : '',
        data.restartRequired === true,
      )
      if (!waited.ok) return { ok: false, detail: waited.detail }
    }
    return { ok: true, reload: true }
  }
  return {
    ok: false,
    detail: typeof data.detail === 'string' && data.detail ? data.detail : 'Не удалось обновить репозиторий',
  }
}
