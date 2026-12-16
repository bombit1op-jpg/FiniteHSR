import { raw } from '../_helpers/battle'
import {
  PROJECT_VERSION, UPDATE_CHECK_INTERVAL_MS, checkForUpdate, compareVersions,
  isNewerVersion, pullLatestVersion,
} from '../../src/ui/updater'

const response = (status: number, body: string): Response => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => JSON.parse(body),
  text: async () => body,
}) as unknown as Response

export default async () => {
  const newerFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    void init
    const body = String(url).includes('/main/package.json') ? '{"version":"0.9.0"}' : '{"ok":true}'
    return response(200, body)
  }) as unknown as typeof fetch
  const sameFetch = (async () => response(200, '{"version":"0.4.2"}')) as unknown as typeof fetch
  const failedFetch = (async () => response(503, '{}')) as unknown as typeof fetch
  const thrownFetch = (async () => { throw new Error('offline') }) as unknown as typeof fetch
  const pullOkFetch = (async () => response(200, '{"ok":true}')) as unknown as typeof fetch
  const pullErrorFetch = (async () => response(500, '{"ok":false,"detail":"merge conflict"}')) as unknown as typeof fetch
  const staticHostFetch = (async () => response(200, '<html>index</html>')) as unknown as typeof fetch
  const pullThrowFetch = (async () => { throw new Error('offline') }) as unknown as typeof fetch

  const newer = await checkForUpdate(newerFetch, '0.4.2')
  const same = await checkForUpdate(sameFetch, '0.4.2')
  const failed = await checkForUpdate(failedFetch, '0.4.2')
  const thrown = await checkForUpdate(thrownFetch, '0.4.2')
  const pullOk = await pullLatestVersion(pullOkFetch)
  const pullError = await pullLatestVersion(pullErrorFetch)
  const staticHost = await pullLatestVersion(staticHostFetch)
  const pullThrow = await pullLatestVersion(pullThrowFetch)

  return [
    raw('project version is 0.4.2 and update checks run every 30 minutes',
      PROJECT_VERSION === '0.4.2' && UPDATE_CHECK_INTERVAL_MS === 30 * 60 * 1000,
      `${PROJECT_VERSION} / ${UPDATE_CHECK_INTERVAL_MS}`),
    raw('semver comparison detects newer project versions',
      compareVersions('0.4.2', '0.4.2') === 0
      && !isNewerVersion('0.4.2', '0.4.2') && !isNewerVersion('0.4.2', '0.4.10')
      && isNewerVersion('0.4.10', '0.4.2') && isNewerVersion('0.5.0', '0.4.2'),
      `${compareVersions('0.4.2', '0.4.2')} / ${isNewerVersion('0.4.2', '0.4.10')} / ${isNewerVersion('0.5.0', '0.4.2')}`),
    raw('GitHub check returns the remote version only when newer',
      newer === '0.9.0' && same === undefined && failed === undefined && thrown === undefined,
      `${newer} / ${same} / ${failed} / ${thrown}`),
    raw('pull calls the local updater and reloads on success',
      pullOk.ok === true && pullOk.reload === true && staticHost.ok === true && staticHost.reload === true,
      `${JSON.stringify(pullOk)} / ${JSON.stringify(staticHost)}`),
    raw('pull surfaces server errors and connection failures',
      pullError.ok === false && pullError.detail === 'merge conflict' && pullThrow.ok === false,
      `${JSON.stringify(pullError)} / ${JSON.stringify(pullThrow)}`),
  ]
}
