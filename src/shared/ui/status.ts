/** Status/busy surface shared by the app shell and feature panels. */

export type StatusKind = 'info' | 'loading' | 'error'

export function showStatus(msg: string, kind: StatusKind = 'info'): void {
  const bar = document.getElementById('statusBar')
  if (!bar) return
  bar.textContent = msg
  bar.dataset.kind = kind
  bar.style.display = msg ? '' : 'none'
}

export function clearStatus(): void {
  showStatus('')
}

export function withBusy<T>(label: string, fn: () => Promise<T> | T): Promise<T | undefined> {
  document.body.classList.add('busy')
  showStatus(label, 'loading')
  return (async () => {
    try {
      const out = await fn()
      clearStatus()
      return out
    } catch (e) {
      console.error(e)
      showStatus('?? ??????? ????????? ????????. ????????? ???????; ???? ?????? ??????????, ????????????? ????????.', 'error')
      return undefined
    } finally {
      document.body.classList.remove('busy')
    }
  })()
}
