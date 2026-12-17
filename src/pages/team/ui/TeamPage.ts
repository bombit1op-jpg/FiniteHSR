import styles from './Page.module.css'
import type { PartyStore } from '@/entities/party'
import { initPartyPanel, type PartyPanelHandle } from '@/widgets/party'

export type TeamPageHandle = PartyPanelHandle

export function mountTeamPage(host: HTMLElement, store: PartyStore): PartyPanelHandle {
  host.classList.add(styles.page)
  return initPartyPanel(host, store)
}
