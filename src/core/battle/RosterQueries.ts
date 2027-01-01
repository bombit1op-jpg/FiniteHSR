import type { Unit } from '../entities/Unit'
import type { ActionDispatchHost } from './Capabilities'

/** Audience selection for battle-event dispatch. Keeps the per-event listener filters in one
 *  explicit place; EventBus/KitHookDispatcher decide what to call, this decides who listens. */
export class RosterQueries {
  constructor(private s: Pick<ActionDispatchHost, 'roster' | 'allies'>) {}

  /** living ally characters in roster order (gear-only listeners included) */
  allyChars(): Unit[] {
    return this.s.roster.filter(u => !u.dead && u.side === 'ally' && u.kind === 'char')
  }

  /** living ally characters that carry a kit, roster order */
  allyKitChars(): Unit[] {
    return this.s.roster.filter(u => !u.dead && u.side === 'ally' && u.kind === 'char' && !!u.kitId)
  }

  /** every roster unit whose kind is char (battle-start hooks keep their historical dead/side filter) */
  kindChars(): Unit[] {
    return this.s.roster.filter(u => u.kind === 'char')
  }

  /** living ally characters except one id, roster order (ally-death listener audience) */
  otherAllyChars(id: string): Unit[] {
    return this.s.roster.filter(u => u.side === 'ally' && u.kind === 'char' && !u.dead && u.id !== id)
  }

  /** living ally characters with a kit, reverse slot order (follow-up/after-attack fan-out) */
  reverseAllyKitChars(): Unit[] {
    return [...this.s.roster].reverse().filter(u => !u.dead && u.side === 'ally' && u.kind === 'char' && !!u.kitId)
  }

  /** living ally characters with a kit, excluding one unit (self-exclusion audiences) */
  allyKitCharsExcept(id: string): Unit[] {
    return this.s.roster.filter(u => !u.dead && u.side === 'ally' && u.kind === 'char' && !!u.kitId && u.id !== id)
  }

  /** living enemy units */
  livingEnemies(): Unit[] {
    return this.s.allies('enemy').filter(u => !u.dead)
  }

  /** all living units that carry a kit (any side) — rare cross-side listeners */
  livingKitUnits(): Unit[] {
    return this.s.roster.filter(u => !u.dead && !!u.kitId)
  }
}
