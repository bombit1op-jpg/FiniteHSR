import { raw } from '../_helpers/battle'
import {
  UPDATE_CHECK_INTERVAL_MS, checkForUpdate,
  getCurrentCommit, pullLatestVersion,
} from '@/shared/api'

const response = (status: number, body: string): Response => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => JSON.parse(body),
  text: async () => body,
}) as unknown as Response

const fakeFetch = (local: string, remote: string, remoteStatus = 200): typeof fetch => (async (url: string | URL | Request) => {
  const href = String(url)
  if (href.includes('/__app-update')) return response(200, JSON.stringify({ ok: true, currentCommit: local }))
  return response(remoteStatus, JSON.stringify({ sha: remote }))
}) as unknown as typeof fetch

export default async () => {
  const localSha = 'aaaaaaa1111111111111111111111111111111111'
  const remoteSha = 'bbbbbbb2222222222222222222222222222222222'
  const sameFetch = fakeFetch(localSha, localSha)
  const newerFetch = fakeFetch(localSha, remoteSha)
  const remoteFailFetch = fakeFetch(localSha, '', 503)
  const noLocalFetch = (async (url: string | URL | Request) => {
    if (String(url).includes('/__app-update')) return response(200, '<html>index</html>')
    return response(200, JSON.stringify({ sha: remoteSha }))
  }) as unknown as typeof fetch
  const pullOkFetch = (async () => response(200, '{"ok":true}')) as unknown as typeof fetch
  const pullErrorFetch = (async () => response(500, '{"ok":false,"detail":"merge conflict"}')) as unknown as typeof fetch
  const staticHostFetch = (async () => response(200, '<html>index</html>')) as unknown as typeof fetch
  const pullThrowFetch = (async () => { throw new Error('offline') }) as unknown as typeof fetch
  let restartPolls = 0
  const restartFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url)
    if (!href.includes('/__app-update')) return response(404, '')
    if (init?.method === 'POST') {
      return response(200, JSON.stringify({
        ok: true, currentCommit: localSha, targetCommit: remoteSha, serverId: 'old', restartRequired: true,
      }))
    }
    restartPolls++
    if (restartPolls === 1) return response(504, '')
    if (restartPolls === 2) return response(200, JSON.stringify({ ok: true, currentCommit: remoteSha, serverId: 'old' }))
    return response(200, JSON.stringify({ ok: true, currentCommit: remoteSha, serverId: 'new' }))
  }) as unknown as typeof fetch

  let buildPolls = 0
  const buildFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url)
    if (!href.includes('/__app-update')) return response(404, '')
    if (init?.method === 'POST') {
      return response(200, JSON.stringify({
        ok: true, currentCommit: localSha, targetCommit: remoteSha, serverId: 'same', restartRequired: false, needsBuild: true,
      }))
    }
    buildPolls++
    if (buildPolls <= 2) return response(200, JSON.stringify({ ok: true, currentCommit: remoteSha, serverId: 'same', updating: true }))
    return response(200, JSON.stringify({ ok: true, currentCommit: remoteSha, serverId: 'same' }))
  }) as unknown as typeof fetch

  const same = await checkForUpdate(sameFetch, localSha)
  const newer = await checkForUpdate(newerFetch, localSha)
  const remoteFail = await checkForUpdate(remoteFailFetch, localSha)
  const currentFromBuild = await getCurrentCommit(noLocalFetch, localSha)
  const currentFromEndpoint = await getCurrentCommit(newerFetch, 'fallback0000')
  const pullOk = await pullLatestVersion(pullOkFetch)
  const pullRestart = await pullLatestVersion(restartFetch)
  const pullBuild = await pullLatestVersion(buildFetch)
  const pullError = await pullLatestVersion(pullErrorFetch)
  const staticHost = await pullLatestVersion(staticHostFetch)
  const pullThrow = await pullLatestVersion(pullThrowFetch)

  return [
    raw('update checks run every 30 minutes',
      UPDATE_CHECK_INTERVAL_MS === 30 * 60 * 1000,
      String(UPDATE_CHECK_INTERVAL_MS)),
    raw('current commit resolves from the local endpoint or the build-time fallback',
      currentFromEndpoint === localSha && currentFromBuild === localSha,
      `${currentFromEndpoint} / ${currentFromBuild}`),
    raw('GitHub commit check enables update only when remote HEAD differs',
      same.available === false && same.latestCommit === localSha
      && newer.available === true && newer.latestCommit === remoteSha
      && newer.currentCommit === localSha,
      `${JSON.stringify(same)} / ${JSON.stringify(newer)}`),
    raw('GitHub check failure keeps the button unavailable without a latest commit',
      remoteFail.available === false && remoteFail.latestCommit === undefined,
      JSON.stringify(remoteFail)),
    raw('pull calls the local updater and reloads on success',
      pullOk.ok === true && pullOk.reload === true && staticHost.ok === true && staticHost.reload === true,
      `${JSON.stringify(pullOk)} / ${JSON.stringify(staticHost)}`),
    raw('pull waits for the restarted Vite server before allowing reload',
      pullRestart.ok === true && pullRestart.reload === true && restartPolls === 3,
      `${JSON.stringify(pullRestart)} polls=${restartPolls}`),
    raw('pull waits while npm install/build is still running before reload',
      pullBuild.ok === true && pullBuild.reload === true && buildPolls === 3,
      `${JSON.stringify(pullBuild)} polls=${buildPolls}`),
    raw('pull surfaces server errors and connection failures',
      pullError.ok === false && pullError.detail === 'merge conflict' && pullThrow.ok === false,
      `${JSON.stringify(pullError)} / ${JSON.stringify(pullThrow)}`),
  ]
}
