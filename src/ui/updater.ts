import PACKAGE from '../../package.json'

export const PROJECT_VERSION = String(PACKAGE.version)
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000
const REMOTE_PACKAGE_URL = 'https://raw.githubusercontent.com/bombit1op-jpg/FiniteHSR/main/package.json'

function versionParts(v: string): number[] {
  return v.trim().replace(/^v/i, '').split('-')[0].split('.').map(part => {
    const n = Number.parseInt(part, 10)
    return Number.isFinite(n) ? n : 0
  })
}

export function compareVersions(a: string, b: string): number {
  const pa = versionParts(a)
  const pb = versionParts(b)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0 ? 1 : -1
  }
  return 0
}

export function isNewerVersion(latest: string, current: string): boolean {
  return compareVersions(latest, current) > 0
}

export async function checkForUpdate(
  fetchImpl: typeof fetch | undefined = globalThis.fetch,
  current = PROJECT_VERSION,
): Promise<string | undefined> {
  if (typeof fetchImpl !== 'function') return undefined
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
  const timer = controller ? setTimeout(() => controller.abort(), 10_000) : undefined
  try {
    const res = await fetchImpl(`${REMOTE_PACKAGE_URL}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    })
    if (!res.ok) return undefined
    const data = await res.json() as { version?: unknown }
    const latest = typeof data?.version === 'string' ? data.version.trim() : ''
    return latest && isNewerVersion(latest, current) ? latest : undefined
  } catch {
    return undefined
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export interface PullResult {
  ok: boolean
  reload?: boolean
  detail?: string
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
  let data: { ok?: unknown; detail?: unknown } | null = null
  try { data = JSON.parse(text) as { ok?: unknown; detail?: unknown } } catch { /* non-JSON static host */ }
  if (!data) return { ok: true, reload: true }
  if (res.ok && data.ok === true) return { ok: true, reload: true }
  return {
    ok: false,
    detail: typeof data.detail === 'string' && data.detail ? data.detail : 'Не удалось обновить репозиторий',
  }
}
