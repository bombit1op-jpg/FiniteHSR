import type { Unit } from '../entities/Unit'

/** Typed resource-change fact emitted by ResourceSystem. Gameplay listeners (kits/gear) react to
 *  this instead of ResourceSystem importing specific character kits. */
export interface ResourceChangedEvent {
  resource: 'sp' | 'energy'
  action: 'gain' | 'spend' | 'drain' | 'loss'
  amount: number
  before: number
  after: number
  source?: Unit
  target?: Unit
  /** set when SP was spent as an alternative resource (Sparxie Thrill / DHIL Squama) */
  equivalent?: string
}
