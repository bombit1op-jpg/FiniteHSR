import styles from './Page.module.css'
import type { PartyStore } from '@/entities/party'
import { initRelicsPanel, type RelicsPanelHandle } from '@/widgets/relics'

export type RelicsPageHandle = RelicsPanelHandle

export function mountRelicsPage(host: HTMLElement, store: PartyStore): RelicsPanelHandle {
  host.classList.add(styles.page)
  return initRelicsPanel(host, store)
}
