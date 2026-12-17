import '@/shared/styles'
import '@/app/styles'
import { initShell, startUpdateChecker, setRouteEnter } from './router'
import { PartyStore } from '@/entities/party'

/**
 * App entry: route registration. Every route is a lazy page chunk that composes its widget.
 * All pages share a single PartyStore instance.
 */
const sharedStore = new PartyStore()

const mount = (id: string, rootId: string, load: () => Promise<(root: HTMLElement, store: PartyStore) => unknown>): void => {
  setRouteEnter(id, () => {
    void load().then(mountPage => {
      const root = document.getElementById(rootId)
      if (root) mountPage(root, sharedStore)
    })
  })
}

mount('team', 'partyRoot', () => import('@/pages/team').then(m => m.mountTeamPage))
mount('relics', 'relicsRoot', () => import('@/pages/relics').then(m => m.mountRelicsPage))
mount('simulation', 'simulationRoot', () => import('@/pages/simulation').then(m => m.mountSimulationPage))
mount('encounter', 'simulationRoot', () => import('@/pages/encounter').then(m => m.mountEncounterPage))

initShell()
startUpdateChecker()
