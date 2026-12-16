import { defineConfig, type Plugin } from 'vite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const execFileAsync = promisify(execFile)
const ROOT = fileURLToPath(new URL('.', import.meta.url))

/** Local dev/preview update endpoint: pull the latest main revision from GitHub. */
function appUpdatePlugin(): Plugin {
  const middleware = (req: { url?: string; method?: string }, res: any, next: () => void): void => {
    if (!req.url || !req.url.split('?')[0].endsWith('/__app-update')) { next(); return }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end(JSON.stringify({ ok: false, detail: 'Method Not Allowed' }))
      return
    }
    void execFileAsync('git', ['pull', '--ff-only', 'origin', 'main'], { cwd: ROOT, windowsHide: true })
      .then(({ stdout, stderr }) => {
        res.statusCode = 200
        res.end(JSON.stringify({ ok: true, detail: String(stdout || stderr || '').trim() }))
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

export default defineConfig({
  plugins: [appUpdatePlugin()],
  server: {
    host: '127.0.0.1',
  },
})
