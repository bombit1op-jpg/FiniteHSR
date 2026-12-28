import styles from './Page.module.css'
import type { PartyStore } from '@/entities/party'
import { initSimulationPanel, type SimPanelHandle } from '@/widgets/simulation'
import { ensureEndgameData } from '@/core/endgame'

export type SimulationPageHandle = SimPanelHandle

export async function mountSimulationPage(host: HTMLElement, store: PartyStore): Promise<SimPanelHandle> {
  host.classList.add(styles.page)
  await ensureEndgameData()
  return initSimulationPanel(host, store)
}
