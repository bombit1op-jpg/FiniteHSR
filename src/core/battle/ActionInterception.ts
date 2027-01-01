import type { Unit } from '../entities/Unit'
import type { Action } from '../kit'
import type { RosterQueries } from './RosterQueries'
import type { ActionDispatchHost } from './Capabilities'

/** Cross-kit action interception and Assist Skill resolution. Extracted from EventBus: this is a
 *  decision layer (who may hijack the action / offer an Assist), not event fan-out. */
export class ActionInterception {
  constructor(private s: ActionDispatchHost, private q: RosterQueries) {}

  /** §P5 cross-kit action interception. Forward slot order (the first kit to claim the action wins);
   *  a hijack short-circuits so later kits never see it. */
  resolveBeforeAction(actor: Unit, action: Action): boolean {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      if (this.s.kits.get(u.kitId!)?.onBeforeAction?.(this.s.kitApi, actor, action, this.s.rt(u))) return true
    }
    return false
  }

  /** §P4 first living ally kit (including actor itself, e.g. Nova's own Assist) offering a use. */
  assistProviderFor(actor: Unit): Unit | undefined {
    for (const u of this.q.allyKitChars()) {
      if (u.dead) continue
      if (this.s.kits.get(u.kitId!)?.assistReady?.(this.s.kitApi, u, actor, this.s.rt(u))) return u
    }
    return undefined
  }

  /** §P4 resolved Assist action metadata for the actor, or undefined when not offered. */
  assistAction(actor: Unit): { action: Action; provider: Unit } | undefined {
    const provider = this.assistProviderFor(actor)
    if (!provider?.kitId) return undefined
    const kit = this.s.kits.get(provider.kitId)!
    return {
      provider,
      action: {
        kind: 'assist',
        abilityName: kit.assistAbilityName ?? 'Assist Skill',
        abilityId: kit.assistAbilityId,
      },
    }
  }

  /** §P4 does any living ally kit offer `actor` an Assist Skill right now? */
  assistOffered(actor: Unit): boolean {
    return this.assistProviderFor(actor) !== undefined
  }

  /** §P4 run `actor`'s Assist Skill through the first provider kit offering it. Returns true if one ran. */
  runAssist(actor: Unit): boolean {
    const u = this.assistProviderFor(actor)
    if (!u?.kitId) return false
    const kit = this.s.kits.get(u.kitId)
    if (!kit?.runAssist) return false
    kit.runAssist(this.s.kitApi, u, actor, this.s.rt(u))
    return true
  }
}
