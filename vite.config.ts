import { defineConfig, type Plugin } from 'vite'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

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
function appUpdatePlugin(): Plugin {
  const middleware = (req: { url?: string; method?: string }, res: any, next: () => void): void => {
    if (!req.url || !req.url.split('?')[0].endsWith('/__app-update')) { next(); return }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    if (req.method === 'GET') {
      res.statusCode = 200
      res.end(JSON.stringify({ ok: true, currentCommit: gitHead() }))
      return
    }
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end(JSON.stringify({ ok: false, detail: 'Method Not Allowed' }))
      return
    }
    void execFileAsync('git', ['pull', '--ff-only', 'origin', 'main'], { cwd: ROOT, windowsHide: true })
      .then(({ stdout, stderr }) => {
        res.statusCode = 200
        res.end(JSON.stringify({ ok: true, detail: String(stdout || stderr || '').trim(), currentCommit: gitHead() }))
      })
      .catch((err: unknown) => {
        res.statusCode = 500
        const detail = err instanceof Error ? err.message : String(err)
        res.end(JSON.stringify({ ok: false, detail }))
      })
  }
  return {
    name: 'finitehsr-app-update',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
  }
}

const BUILD_COMMIT = gitHead()

export default defineConfig({
  define: {
    __APP_COMMIT__: JSON.stringify(BUILD_COMMIT),
  },
  plugins: [appUpdatePlugin()],
  server: {
    host: '127.0.0.1',
  },
})
