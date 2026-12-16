import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'
import { initShell, navigate, currentRoute, ROUTES, GROUP_LABELS, setUpdateAvailable } from '../../src/ui/shell'
import { PROJECT_VERSION } from '../../src/ui/updater'

/**
 * Single-tab shell: the shipped nav exposes exactly the Party Setup route. The route id stays
 * `team` (deep link `#/team` unchanged) and its group header renders under one collapsed-capable
 * section. All other UI pages were removed from the shell.
 * 
 * Additionally, there are "Симуляция" and "Энкаунтер" routes in the "Бой" group.
 */
export default () => {
  const win = new Window({ url: 'http://localhost/' })
  const doc = win.document as unknown as Document
  const g = globalThis as Record<string, unknown>
  g.window = win
  g.document = doc
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.location = (win as unknown as { location: unknown }).location
  g.ROUTES = ROUTES
  g.GROUP_LABELS = GROUP_LABELS

  const boot = (): HTMLElement => {
    doc.body.innerHTML = '<div id="navRail"></div><div id="versionBar"></div><div id="statusBar"></div>'
    initShell()
    return doc.getElementById('navRail') as HTMLElement
  }

  const rail = boot()
  const railIds = [...rail.querySelectorAll('.nav-btn')].map(b => (b as HTMLElement).dataset.route)
  const headers = [...rail.querySelectorAll<HTMLButtonElement>('.nav-group')]

  const expectedRoutes = ['team', 'simulation', 'encounter']
  const onlyTeam = JSON.stringify(railIds.sort()) === JSON.stringify(expectedRoutes.sort())
  const twoGroups = headers.length === 2
  const partyGroup = headers.some(h => h.textContent === GROUP_LABELS.PARTY)
  const battleGroup = headers.some(h => h.textContent === GROUP_LABELS.BATTLE)

  // navigation still targets the single route; unknown ids fall back to it (no crash)
  navigate('team')
  const teamOk = currentRoute() === 'team'
  navigate('simulation')
  const simOk = currentRoute() === 'simulation'
  navigate('encounter')
  const encOk = currentRoute() === 'encounter'
  navigate('dashboard')
  const fallbackOk = currentRoute() === 'team'

  const versionBar = doc.getElementById('versionBar') as HTMLElement
  const versionText = versionBar.textContent ?? ''
  const versionChip = versionBar.querySelector<HTMLElement>('.verChip')
  const updateBtn = doc.getElementById('appUpdateBtn') as HTMLButtonElement | null
  const updateHiddenInitially = !!updateBtn && updateBtn.hidden && updateBtn.textContent === 'Обновить'
  setUpdateAvailable('0.9.9')
  const updateShown = !!updateBtn && !updateBtn.hidden && updateBtn.textContent === 'Обновить'
    && updateBtn.dataset.latest === '0.9.9' && (updateBtn.title ?? '').includes('0.9.9')
  setUpdateAvailable(undefined)
  const updateHiddenAgain = !!updateBtn && updateBtn.hidden && updateBtn.dataset.latest === undefined

  return [
    raw('nav renders the team, simulation and encounter routes', onlyTeam, railIds.join(',')),
    raw('nav renders two group headers: Отряд and Бой', twoGroups && partyGroup && battleGroup, headers.map(h => h.textContent).join('|')),
    raw('#/team resolves to the team route', teamOk, currentRoute()),
    raw('#/simulation resolves to the simulation route', simOk, currentRoute()),
    raw('#/encounter resolves to the encounter route', encOk, currentRoute()),
    raw('an unknown route id falls back to team', fallbackOk, currentRoute()),
    raw('header shows the project version instead of engine/rules/data chips',
      !!versionChip && versionText.includes(PROJECT_VERSION) && PROJECT_VERSION === '0.4.2'
      && !/engine|rules|data|0\.42\.1|2026-10-08/i.test(versionText),
      `version=${versionText} chip=${!!versionChip}`),
    raw('header has an Обновить button hidden until a newer version is found',
      updateHiddenInitially && updateShown && updateHiddenAgain,
      `initial=${updateHiddenInitially} shown=${updateShown} hiddenAgain=${updateHiddenAgain}`),
  ]
}
