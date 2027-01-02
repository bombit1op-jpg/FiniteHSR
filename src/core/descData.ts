/** Lazy loader for the generated compact game description dataset (skills, eidolons, cones). */
import type * as DescModule from './descriptions'

let data: typeof DescModule | null = null
let loadPromise: Promise<void> | null = null

export function descriptionsData(): typeof DescModule | null {
  return data
}

export function ensureDescriptions(): Promise<void> {
  if (data) return Promise.resolve()
  if (!loadPromise) {
    loadPromise = import('./descriptions')
      .then(map => { data = map })
      .finally(() => { loadPromise = null })
  }
  return loadPromise
}
