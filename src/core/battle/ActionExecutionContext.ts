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

export interface ActionLifecycleEvent {
  type: 'ACTION_START' | 'ABILITY_USED' | 'ACTION_END'
  source?: string
  sourceId?: string
  payload?: Record<string, unknown>
  trace?: 'ACT'
  actionId?: number
  provenance?: ActionProvenance
}

export interface FollowUpMeta {
  source: string
  sourceId: string
  abilityName: string
  provenance?: ActionProvenance
  deathRattle?: boolean
  counter?: boolean
  category?: 'followUpAttack' | 'coupDeMain' | 'extraTurn' | 'effect' | 'counterAttack' | 'assistSkill'
  assist?: { abilityId?: string; userId?: string; userName?: string }
}

export interface ActionContextHost {
  flushEnemyPhaseTransitions?(): void
  /** Called for ACTION_START / ABILITY_USED / ACTION_END; logger only writes the event. */
  emitActionEvent?(e: ActionLifecycleEvent): void
  /** Called when a queued/current action's display title is finalized after its START was logged. */
  renameActionEvents?(combatActionId: string, name: string): void
}

/** Gameplay-owned action lifecycle, identity, nesting stack and trace counters. `BattleLogger`
 *  only formats events from this state; it never starts/ends actions or mutates the stack. */
export class ActionExecutionContext {
  private stack: ActionContextFrame[] = []
  private combatActionSeq = 0
  private attackIdSeq = 0
  private turnNo = 0
  private actionNo = 0
  private atkNo = 0
  private hitNo = 0
  private dmgNo = 0
  private trgNo = 0

  constructor(private host: ActionContextHost = {}) {}

  get depth(): number { return this.stack.length }
  get turn(): number { return this.turnNo }
  get actionId(): number { return this.actionNo }
  get actNo(): number { return this.actionNo }
  get actNoValue(): number { return this.actionNo }
  get atkNoValue(): number { return this.atkNo }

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

  beginAction(): number { return ++this.actionNo }

  private emitAction(e: ActionLifecycleEvent): void { this.host.emitActionEvent?.(e) }

  /** A unit's action begins: new turn number, new combat action context with independent IDs. */
  turnStart(source: string, action: string, payload?: Record<string, unknown>, sourceId?: string): void {
    this.turnNo++
    const actionId = this.beginAction()
    this.atkNo = 0; this.hitNo = 0; this.dmgNo = 0; this.trgNo = 0

    const isExtra = payload?.extra === true
    const actionKind = payload?.actionKind ?? action
    const isUlt = actionKind === 'ult' || actionKind === 'ultimate'
    const category: ActionCategory = isUlt ? 'ultimate' : isExtra ? 'extraTurn' : 'attack'
    const ids = this.nextActionIds(category, payload?.parentActionId as string | undefined)
    this.push({
      combatActionId: ids.combatActionId,
      attackId: ids.attackId,
      actionId,
      actionCategory: ids.actionCategory as ActionCategory,
      parentActionId: ids.parentActionId,
      provenance: payload?.provenance as ActionProvenance | undefined,
      source,
      sourceId,
      abilityName: typeof payload?.abilityName === 'string' ? payload.abilityName : (typeof payload?.ability === 'string' ? payload.ability : action),
      abilityId: typeof payload?.abilityId === 'string' ? payload.abilityId : undefined,
      abilityType: String(actionKind),
    })

    this.emitAction({ type: 'ACTION_START', source, sourceId, trace: 'ACT', payload: { action, actionKind, extra: isExtra, ...payload } })
    this.emitAction({ type: 'ABILITY_USED', source, sourceId, trace: 'ACT', payload: { action, actionKind, extra: isExtra, abilityId: payload?.abilityId, abilityName: payload?.abilityName } })
  }

  /** A unit's action ends (all effects resolved). */
  turnEnd(source: string, action: string, sourceId?: string): void {
    const ctx = this.current()
    if (this.depth === 1) this.host.flushEnemyPhaseTransitions?.()
    try {
      this.emitAction({ type: 'ACTION_END', source, sourceId, payload: { action }, actionId: ctx?.actionId })
    } finally {
      if (ctx) this.pop()
    }
  }

  /** Start a Follow-Up Attack with its own combatActionId. */
  startFollowUpAttack(parentActionId: string | undefined, meta: FollowUpMeta): void {
    const category = meta.category ?? 'followUpAttack'
    const ids = this.nextActionIds(category, parentActionId)
    const parentAtkNo = this.atkNo
    const parentHitNo = this.hitNo
    const parentDmgNo = this.dmgNo
    const parentTrgNo = this.trgNo
    const actionId = this.beginAction()
    this.push({
      combatActionId: ids.combatActionId,
      attackId: ids.attackId,
      actionId,
      actionCategory: category,
      parentActionId: ids.parentActionId,
      provenance: meta.provenance,
      source: meta.source,
      sourceId: meta.sourceId,
      abilityName: meta.abilityName,
      abilityType: category,
      parentAtkNo,
      parentHitNo,
      parentDmgNo,
      parentTrgNo,
    })

    const counterTag = meta.counter === true ? { counter: true } : {}
    const assistTag = meta.assist
      ? { assist: true, abilitySlot: 'skill', ...(meta.assist.abilityId ? { abilityId: meta.assist.abilityId } : {}), ...(meta.assist.userId ? { assistUserId: meta.assist.userId } : {}), ...(meta.assist.userName ? { assistUserName: meta.assist.userName } : {}) }
      : {}
    this.emitAction({ type: 'ACTION_START', source: meta.source, sourceId: meta.sourceId, trace: 'ACT', actionId, payload: { action: meta.abilityName, actionKind: category, extra: true, provenance: meta.provenance, ...(meta.deathRattle ? { deathRattle: true } : {}), ...counterTag, ...assistTag } })
    this.emitAction({ type: 'ABILITY_USED', source: meta.source, sourceId: meta.sourceId, trace: 'ACT', actionId, payload: { action: meta.abilityName, actionKind: category, extra: true, ...counterTag, ...assistTag } })
  }

  /** End a Follow-Up Attack. */
  endFollowUpAttack(): void {
    const ctx = this.current()
    if (!ctx || (ctx.actionCategory !== 'followUpAttack' && ctx.actionCategory !== 'coupDeMain' && ctx.actionCategory !== 'extraTurn' && ctx.actionCategory !== 'effect' && ctx.actionCategory !== 'counterAttack' && ctx.actionCategory !== 'assistSkill')) return
    if (this.depth === 1) this.host.flushEnemyPhaseTransitions?.()
    try {
      this.emitAction({ type: 'ACTION_END', source: ctx.source, sourceId: ctx.sourceId, actionId: ctx.actionId, payload: { action: ctx.abilityName } })
    } finally {
      this.pop()
      if (ctx.parentAtkNo !== undefined) this.atkNo = ctx.parentAtkNo
      if (ctx.parentHitNo !== undefined) this.hitNo = ctx.parentHitNo
      if (ctx.parentDmgNo !== undefined) this.dmgNo = ctx.parentDmgNo
      if (ctx.parentTrgNo !== undefined) this.trgNo = ctx.parentTrgNo
    }
  }

  /** Rename the action currently on top of the stack (and its already-emitted START/BILITY cards). */
  renameCurrent(name: string): void {
    const ctx = this.current()
    if (!ctx) return
    ctx.abilityName = name
    this.host.renameActionEvents?.(ctx.combatActionId, name)
  }

  /** Mark/reserve the attackId for the current attack segment and advance trace counters. */
  beginAttack(): number {
    this.atkNo++
    this.hitNo = 0
    const ctx = this.current()
    if (ctx) {
      if (!ctx.attackUsed) {
        ctx.attackUsed = true
      } else {
        this.attackIdSeq++
        ctx.attackId = `${this.attackIdSeq}`
      }
    }
    return this.atkNo
  }

  beginHit(): number { return ++this.hitNo }
  beginDamage(): number { return ++this.dmgNo }
  beginTrigger(): number { return ++this.trgNo }

  id(kind: 'ACT' | 'ATK' | 'HIT' | 'DMG' | 'TRG'): string {
    const act = this.current()?.actionId ?? this.actionNo
    const pad = (n: number, w = 3): string => String(n).padStart(w, '0')
    switch (kind) {
      case 'ACT': return `${act}`
      case 'ATK': return `${act}.${this.atkNo}`
      case 'HIT': return `${act}.${this.atkNo}.${this.hitNo}`
      case 'DMG': return `${act}.${this.atkNo}.${this.hitNo}.${this.dmgNo}`
      case 'TRG': return `${act}.${this.atkNo}.${this.hitNo}.T${pad(this.trgNo, 2)}`
    }
  }
}
