import { defineConfig, type Plugin } from 'vite'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const execFileAsync = promisify(execFile)
const ROOT = fileURLToPath(new URL('.', import.meta.url))

function gitHead(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).trim()
  } catch {
    return ''
  }
}

/** Local dev/preview update endpoint: current commit + pull the latest main revision from GitHub. */
/** Local dev/preview proxy for Enka HSR API (Enka responses omit CORS headers for browsers). */
function enkaProxyPlugin(): Plugin {
  const middleware = async (req: any, res: any, next: () => void): Promise<void> => {
    if (!req.url) { next(); return }
    const parsed = new URL(req.url, 'http://127.0.0.1')
    if (parsed.pathname !== '/__enka-hsr') { next(); return }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    const uid = (parsed.searchParams.get('uid') ?? '').trim()
    if (!/^\d+$/.test(uid)) {
      res.statusCode = 200
      res.end(JSON.stringify({ proxy: true, ok: false, status: 400, detail: 'UID должен содержать только цифры' }))
      return
    }
    try {
      const upstream = await fetch(`https://enka.network/api/hsr/uid/${encodeURIComponent(uid)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(20_000) : undefined,
      })
      const text = await upstream.text()
      if (upstream.ok) {
        let data: unknown = null
        try { data = JSON.parse(text) } catch { /* forward raw detail below */ }
        res.statusCode = 200
        if (data !== null) res.end(JSON.stringify({ proxy: true, ok: true, status: upstream.status, data }))
        else res.end(JSON.stringify({ proxy: true, ok: false, status: upstream.status, detail: 'Enka вернул некорректный JSON' }))
        return
      }
      let detail = ''
      try {
        const body = JSON.parse(text) as { detail?: unknown; message?: unknown }
        detail = typeof body.detail === 'string' ? body.detail : typeof body.message === 'string' ? body.message : ''
      } catch { detail = text.slice(0, 300) }
      res.statusCode = 200
      res.end(JSON.stringify({ proxy: true, ok: false, status: upstream.status, detail }))
    } catch (e) {
      res.statusCode = 200
      res.end(JSON.stringify({ proxy: true, ok: false, status: 502, detail: e instanceof Error ? e.message : String(e) }))
    }
  }
  return {
    name: 'finitehsr-enka-proxy',
    configureServer(server) { server.middlewares.use((req, res, next) => { void middleware(req, res, next) }) },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => { void middleware(req, res, next) }) },
  }
}

function appUpdatePlugin(): Plugin {
  const createMiddleware = (
    serverId: string,
    restartFiles: string[],
    watchRestart: boolean,
  ) => {
    let updateError = ''
    const middleware = (req: { url?: string; method?: string }, res: any, next: () => void): void => {
      if (!req.url || !req.url.split('?')[0].endsWith('/__app-update')) { next(); return }
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      if (req.method === 'GET') {
        res.statusCode = 200
        res.end(JSON.stringify({
          ok: true,
          currentCommit: gitHead(),
          serverId,
          ...(updateError ? { updateError } : {}),
        }))
        return
      }
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.end(JSON.stringify({ ok: false, detail: 'Method Not Allowed' }))
        return
      }
      updateError = ''
      void (async () => {
        try {
          await execFileAsync('git', ['fetch', 'origin', 'main'], { cwd: ROOT, windowsHide: true })
          const { stdout: targetOut } = await execFileAsync('git', ['rev-parse', 'FETCH_HEAD'], { cwd: ROOT, windowsHide: true })
          const targetCommit = targetOut.trim() || gitHead()
          let restartRequired = false
          if (watchRestart) {
            try {
              const { stdout: diffOut } = await execFileAsync('git', ['diff', '--name-only', 'HEAD', targetCommit], { cwd: ROOT, windowsHide: true })
              const changed = diffOut.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
              restartRequired = changed.some(name => {
                const base = name.split(/[\\/]/).pop() ?? ''
                if (/^\.env(\.|$)/.test(base)) return true
                if (/^vite\.config\./.test(base)) return true
                return restartFiles.includes(resolve(ROOT, name))
              })
            } catch {
              restartRequired = true
            }
          }
          res.statusCode = 200
          // Apply after the response is flushed so a Vite config-triggered restart cannot abort it.
          res.once('finish', () => {
            setTimeout(() => {
              void execFileAsync('git', ['reset', '--hard', targetCommit], { cwd: ROOT, windowsHide: true })
                .catch((err: unknown) => {
                  updateError = err instanceof Error ? err.message : String(err)
                })
            }, 50)
          })
          res.end(JSON.stringify({
            ok: true,
            currentCommit: gitHead(),
            targetCommit,
            serverId,
            restartRequired,
          }))
        } catch (err: unknown) {
          res.statusCode = 500
          const detail = err instanceof Error ? err.message : String(err)
          res.end(JSON.stringify({ ok: false, detail }))
        }
      })()
    }
    return middleware
  }
  return {
    name: 'finitehsr-app-update',
    configureServer(server) {
      const cfg = server.config as { configFile?: string; configFileDependencies?: string[] }
      const restartFiles = [cfg.configFile, ...(cfg.configFileDependencies ?? [])]
        .filter((f): f is string => typeof f === 'string' && f.length > 0)
        .map(f => resolve(f))
      const serverId = `${process.pid.toString(36)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      server.middlewares.use(createMiddleware(serverId, restartFiles, true))
    },
    configurePreviewServer(server) {
      const serverId = `${process.pid.toString(36)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      server.middlewares.use(createMiddleware(serverId, [], false))
    },
  }
}

const BUILD_COMMIT = gitHead()

export default defineConfig({
  define: {
    __APP_COMMIT__: JSON.stringify(BUILD_COMMIT),
  },
  plugins: [appUpdatePlugin(), enkaProxyPlugin()],
  resolve: {
    alias: {
      '@': resolve(ROOT, 'src'),
      '@root': resolve(ROOT),
    },
  },
  css: {
    modules: {
      generateScopedName: '[name]__[local]__[hash:base64:5]',
    },
  },
  server: {
    host: '127.0.0.1',
  },
})
