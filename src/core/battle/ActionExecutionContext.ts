/** Canonical combat-action categories used by the combat log and action identity. */
export type ActionCategory =
  | 'attack' | 'bonusAttack' | 'extraTurn' | 'ultimate' | 'system'
  | 'followUpAttack' | 'coupDeMain' | 'effect' | 'counterAttack' | 'assistSkill'

/** Provenance metadata carried by one combat action and its events. */
export interface ActionProvenance {
  sourceKind: 'ability' | 'technique' | 'talent' | 'passive' | 'trace' | 'lightCone' | 'relic' | 'enemyAbility' | 'manual' | 'preCombat' | 'environment' | 'unknown'
  abilityId?: string
  abilityName?: string
  abilitySlot?: 'basic' | 'skill' | 'ult' | 'talent' | 'technique' | 'memo'
  triggeredByUnitId?: string
  triggeredByUnitName?: string
}

/** One open combat action frame. `actionId` is fixed at ACTION_START; the global ACT counter keeps
 *  advancing for nested actions, so closing events must use the stored value. */
export interface ActionContextFrame {
  combatActionId: string
  attackId: string
  actionId: number
  actionCategory?: ActionCategory
  parentActionId?: string
  provenance?: ActionProvenance
  source?: string
  sourceId?: string
  abilityName?: string
  abilityId?: string
  /** ability kind of the open action: basic/skill/ult/enhance/assist, or followUpAttack/coupDeMain/extraTurn/effect */
  abilityType?: string
  /** per-action one-shot flags (`oncePerAction`) live on the frame, so nested actions stay independent */
  onceKeys?: Set<string>
  attackUsed: boolean
  parentAtkNo?: number
  parentHitNo?: number
  parentDmgNo?: number
  parentTrgNo?: number
}

export interface ActionContextHost {
  flushEnemyPhaseTransitions?(): void
}

/** Gameplay-owned action identity and nesting stack. `BattleLogger` only formats given frames;
 *  engine code reads/pushes action identity here instead of through logger state. */
export class ActionExecutionContext {
  private stack: ActionContextFrame[] = []
  private combatActionSeq = 0
  private attackIdSeq = 0

  constructor(private host: ActionContextHost = {}) {}

  get depth(): number { return this.stack.length }

  push(ctx: Omit<ActionContextFrame, 'attackUsed'>): void {
    this.stack.push({ ...ctx, attackUsed: false })
  }

  /** Pop the current frame; reaching top-level flushes deferred enemy phase transitions. */
  pop(): void {
    this.stack.pop()
    if (this.stack.length === 0) this.host.flushEnemyPhaseTransitions?.()
  }

  current(): ActionContextFrame | undefined {
    return this.stack[this.stack.length - 1]
  }

  /** One-shot gate scoped to the open ability action (true on the first call for `key`). */
  markOnce(key: string): boolean {
    const ctx = this.current()
    if (!ctx) return false
    const seen = ctx.onceKeys ?? (ctx.onceKeys = new Set<string>())
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }

  /** Allocate independent combatActionId/attackId pair for a new action. */
  nextActionIds(actionCategory: string, parentActionId?: string): {
    combatActionId: string
    attackId: string
    parentActionId?: string
    actionCategory: string
  } {
    this.combatActionSeq++
    this.attackIdSeq++
    return {
      combatActionId: `${this.combatActionSeq}`,
      attackId: `${this.attackIdSeq}`,
      parentActionId,
      actionCategory,
    }
  }

  nextCombatActionId(prefix: string): string {
    return this.nextActionIds(prefix, undefined).combatActionId
  }

  /** Mark/reserve the attackId for the current attack segment inside the open action frame. */
  beginAttack(): void {
    const ctx = this.current()
    if (!ctx) return
    if (!ctx.attackUsed) {
      ctx.attackUsed = true
      return
    }
    this.attackIdSeq++
    ctx.attackId = `${this.attackIdSeq}`
  }
}
