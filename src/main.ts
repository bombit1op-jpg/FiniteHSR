import { initShell, startUpdateChecker, setRouteEnter } from './ui/shell'
import { PartyStore } from './ui/partyStore'

/**
 * App entry: Party Setup and Simulation tabs are wired. Both share a single PartyStore instance.
 *
 * The panels are route chunks: the Simulation bundle carries the endgame archive, and the Party
 * bundle carries the kit/gear tables. Keeping them out of the entry chunk makes the first paint
 * independent of whichever tab is not open.
 */
const sharedStore = new PartyStore()

setRouteEnter('team', () => {
  void import('./ui/partyPanel').then(({ initPartyPanel }) => {
    const root = document.getElementById('partyRoot')
    if (root) initPartyPanel(root, sharedStore)
  })
})

setRouteEnter('relics', () => {
  void import('./ui/relicPanel').then(({ initRelicsPanel }) => {
    const root = document.getElementById('relicsRoot')
    if (root) initRelicsPanel(root, sharedStore)
  })
})

setRouteEnter('simulation', () => {
  void import('./ui/simulationPanel').then(({ initSimulationPanel }) => {
    const root = document.getElementById('simulationRoot')
    if (root) initSimulationPanel(root, sharedStore)
  })
})

// Encounter selection is owned by the same panel (shared selection state) but renders into its tab.
setRouteEnter('encounter', () => {
  void import('./ui/simulationPanel').then(({ initSimulationPanel }) => {
    const root = document.getElementById('simulationRoot')
    if (root) initSimulationPanel(root, sharedStore)
  })
})

initShell()
startUpdateChecker()
