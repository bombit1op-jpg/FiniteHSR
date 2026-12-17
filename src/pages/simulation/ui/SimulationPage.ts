import styles from './Page.module.css'
import type { PartyStore } from '@/entities/party'
import { initSimulationPanel, type SimPanelHandle } from '@/widgets/simulation'

export type SimulationPageHandle = SimPanelHandle

export function mountSimulationPage(host: HTMLElement, store: PartyStore): SimPanelHandle {
  host.classList.add(styles.page)
  return initSimulationPanel(host, store)
}
