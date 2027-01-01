/** Canonical catalogue of gameplay event dispatch. For every event: where the fact is created,
 *  who receives it, traversal order and execution window. The catalogue is documentation + a
 *  contract checked by tests; dispatch remains typed methods (no string pub/sub). */

export type EventTiming = 'sync' | 'trigger-queue'
export type EventOrder = 'roster' | 'reverse-roster' | 'single' | 'special'

export interface EventCatalogEntry {
  key: string
  /** module/call site that emits the fact */
  source: string
  /** precise listener audience (who gets the hook call) */
  audience: string
  /** listener traversal order */
  order: EventOrder
  /** sync in the emitting call, or pushed to TriggerQueue and drained by window */
  timing: EventTiming
  /** TriggerQueue window when timing is trigger-queue (hit/attack/action) */
  window?: 'hit' | 'attack' | 'action'
  notes?: string
}

export const EVENT_CATALOG: readonly EventCatalogEntry[] = [
  { key: 'fireGear', source: 'TurnManager/Simulator action end', audience: 'unit own gear (cone/relic sets)', order: 'single', timing: 'sync', notes: 'onAfterSkill/onAfterUlt/onKill cone or set hooks' },
  { key: 'fireAfterAttack', source: 'DamagePipeline.hitPost', audience: 'living ally kits + their gear (reverse slot order), then season, then living enemy mechanics', order: 'reverse-roster', timing: 'sync', window: 'hit', notes: 'depth-first per-hit; kits with afterAttackWindow !== hit defer via TriggerQueue' },
  { key: 'fireAdditionalDamage', source: 'DamagePipeline.hitPost (add hit)', audience: 'living ally kits, reverse slot order', order: 'reverse-roster', timing: 'sync', notes: 'onAdditionalDamage' },
  { key: 'fireElationSkill', source: 'Elation skill use', audience: 'caster gear then living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireAhaInstant', source: 'Aha event turn', audience: 'living ally chars gear (cone onAhaInstant)', order: 'roster', timing: 'sync' },
  { key: 'fireAfterAbility', source: 'TurnManager ability resolution', audience: 'living ally kits when actor is ally char/transformed', order: 'roster', timing: 'sync' },
  { key: 'fireAllyTurnStart', source: 'TurnManager turn start', audience: 'living ally kits except acting ally', order: 'roster', timing: 'sync' },
  { key: 'fireAllyUlt', source: 'Ultimate resolution', audience: 'living ally kits except caster', order: 'roster', timing: 'sync' },
  { key: 'fireAllyTargeted', source: 'Target selection', audience: 'living ally kits except caster', order: 'roster', timing: 'sync' },
  { key: 'fireBreak', source: 'DamagePipeline/BreakResolver break path', audience: 'living ally kits', order: 'roster', timing: 'trigger-queue', window: 'hit', notes: 'pushed then drained; onBreak' },
  { key: 'fireAllyHit', source: 'DamagePipeline/IncomingDamage enemy hit on ally', audience: 'living ally kits + gear, then target own gear', order: 'roster', timing: 'trigger-queue', window: 'hit', notes: 'pushed then drained' },
  { key: 'fireAllyHpLoss', source: 'loss/damage paths (hooks after HP mutation)', audience: 'living ally kits + their cone', order: 'roster', timing: 'sync' },
  { key: 'fireMemospriteSummon', source: 'summon creation', audience: 'owner gear cone, then living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireMemospriteTurnStart', source: 'summon turn start', audience: 'owner gear cone', order: 'single', timing: 'sync' },
  { key: 'fireMemospriteDisappear', source: 'summon disappear', audience: 'owner gear cone', order: 'single', timing: 'sync' },
  { key: 'fireWaveStart', source: 'BattleEngine/Lifecycle wave transition', audience: 'living ally chars gear + kits', order: 'roster', timing: 'sync' },
  { key: 'fireWaveEnd', source: 'BattleEngine/Lifecycle wave transition', audience: 'living ally chars gear + kits', order: 'roster', timing: 'sync' },
  { key: 'fireCycle', source: 'BattleEngine cycle boundary', audience: 'living ally chars gear + kits', order: 'roster', timing: 'sync' },
  { key: 'fireAllyHeal', source: 'HealingPipeline after heal', audience: 'living ally kits + cone', order: 'roster', timing: 'sync' },
  { key: 'fireAllyShield', source: 'Damage/Shield path after shield gain', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireFrozenTurn', source: 'TurnManager frozen turn skip', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireAllyActionEnd', source: 'TurnManager endTick', audience: 'living ally kits except actor; corrosion endAction first', order: 'roster', timing: 'sync' },
  { key: 'fireAllyMemospriteTurnStart', source: 'summonTurn memosprite start', audience: 'living ally kits', order: 'roster', timing: 'sync', notes: 'currentActor temporarily set to summon' },
  { key: 'fireAllyMemospriteAct', source: 'summon action resolution', audience: 'living ally kits', order: 'roster', timing: 'sync', notes: 'currentActor temporarily set to summon' },
  { key: 'fireBuffExpire', source: 'BuffSystem expiry', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireBuffApplied', source: 'BuffSystem add/refresh/stack', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireAttackEnd', source: 'DamagePipeline attackFrame finally', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireEnemyPhaseChange', source: 'EnemyMechanics phase transition', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireEnemyCrowdControl', source: 'Control/debuff application', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireDebuffInflict', source: 'Simulator.addBuff/applyDot/applyOrRefreshDot', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireAnyBuffRemoved', source: 'Simulator.removeBuff/expiry paths', audience: 'living kit units (any side)', order: 'roster', timing: 'sync' },
  { key: 'fireBuffRemoved', source: 'Simulator.removeBuff', audience: 'owner kit, then living kit units (any side)', order: 'roster', timing: 'sync' },
  { key: 'fireDoTDamage', source: 'Simulator.notifyDoTDamage', audience: 'living ally kits (kit onDoTDamage/onDoTTick), then attacker cone', order: 'roster', timing: 'sync' },
  { key: 'fireDemiurgeSkill', source: 'Demiurge skill resolution', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'firePunchlineChange', source: 'Simulator.gainPunchline', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireElationAscension', source: 'Simulator.refreshElationAscension', audience: 'living ally kits', order: 'roster', timing: 'sync' },
  { key: 'fireCbGain', source: 'Simulator.addCb', audience: 'living ally kits when gainer is ally char', order: 'roster', timing: 'sync' },
  { key: 'fireAllyEnergy', source: 'ResourceSystem.gainEnergy/gainEnergyFlat', audience: 'living ally kits when target is ally char', order: 'roster', timing: 'sync' },
  { key: 'tryDebuffIncoming', source: 'Simulator.applyDebuff', audience: 'living ally kits, roster order; first true blocks the debuff', order: 'roster', timing: 'sync' },
  { key: 'resource:spGain', source: 'ResourceSystem.gain', audience: 'living ally kits with resourceHookOrder', order: 'special', timing: 'sync', notes: 'onSpChanged then onSpGained' },
  { key: 'resource:spSpend', source: 'ResourceSystem.spend/spendEquivalentSp', audience: 'living ally kits with resourceHookOrder', order: 'special', timing: 'sync', notes: 'onSpChanged then onSpSpent; after gear SP hooks' },
  { key: 'resolveBeforeAction', source: 'TurnManager/Simulator action preview + perform', audience: 'living ally kit chars, roster order; first true claims the action', order: 'special', timing: 'sync' },
  { key: 'assistProviderFor', source: 'Simulator action resolution', audience: 'living ally kit chars, roster order; first assistReady wins', order: 'special', timing: 'sync' },
  { key: 'assistAction', source: 'TurnManager target resolution', audience: 'same provider as assistProviderFor', order: 'special', timing: 'sync' },
  { key: 'assistOffered', source: 'Simulator preview', audience: 'same provider as assistProviderFor', order: 'special', timing: 'sync' },
  { key: 'runAssist', source: 'Simulator action perform', audience: 'the single provider kit runAssist hook', order: 'single', timing: 'sync' },
]

export const EVENT_CATALOG_BY_KEY: ReadonlyMap<string, EventCatalogEntry> = new Map(EVENT_CATALOG.map(e => [e.key, e]))
