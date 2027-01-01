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
  /** Set only for documented direct single-unit/self hook calls that intentionally bypass the
   *  dispatcher (never roster fan-out). Explains why the exception is safe. */
  exception?: string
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
  { key: 'fireStartHooks', source: 'BattleEngine.initBattle', audience: 'every roster char kit + own gear (cone/planar/relic sets)', order: 'roster', timing: 'sync', notes: 'battle-start onStart hooks' },
  { key: 'fireEnemyBreakRecover', source: 'TurnManager.turnPrologue', audience: 'living ally kit chars', order: 'roster', timing: 'sync', notes: 'onEnemyBreakRecover; all listeners run, any true delays recovery' },
  { key: 'fireCbEnd', source: 'TurnManager.endTick', audience: 'living ally kit chars', order: 'roster', timing: 'sync', notes: 'onCbEnd after a holder Certified Banger stack expires' },
  { key: 'fireEnemyTurnStart', source: 'TurnManager enemy turn start', audience: 'living ally chars: cone onEnemyTurnStart then own kit onEnemyTurnStart', order: 'roster', timing: 'sync' },
  { key: 'fireEnemyTurnEnd', source: 'TurnManager enemy turn end', audience: 'living ally kit chars', order: 'roster', timing: 'sync' },
  { key: 'fireAhaInstantKit', source: 'TurnManager.ahaTurn / Simulator.elationSkillOf', audience: 'that participant kit only', order: 'single', timing: 'sync', notes: 'participant list is ordered by elationParticipantId in TurnManager' },
  { key: 'fireAhaEndKit', source: 'TurnManager.ahaTurn', audience: 'Aha Instant participant kits', order: 'roster', timing: 'sync' },
  { key: 'fireOdeApplied', source: 'Simulator.notifyOdeApplied', audience: 'target unit own kit', order: 'single', timing: 'sync' },
  { key: 'fireDebuffResisted', source: 'Simulator.applyDebuff blocker path', audience: 'target unit own kit', order: 'single', timing: 'sync' },
  { key: 'fireWeaknessApplied', source: 'Simulator.applyWeakness', audience: 'living ally chars: cone onWeaknessApply then kit onWeaknessApplied', order: 'roster', timing: 'sync' },
  { key: 'fireKill', source: 'Lifecycle.kill', audience: 'killer own kit onKill then other ally kit chars onAllyKill + planar onAllyKill', order: 'roster', timing: 'sync' },
  { key: 'fireUnitDeath', source: 'Lifecycle.kill', audience: 'victim own kit onUnitDeath + victim cone', order: 'single', timing: 'sync' },
  { key: 'fireAllyDeath', source: 'Lifecycle.kill', audience: 'other living ally chars onAllyDeath kit + cone', order: 'roster', timing: 'sync' },
  { key: 'fireKillGear', source: 'Lifecycle.kill', audience: 'killer own gear onKill + planar onKill', order: 'single', timing: 'sync' },
  { key: 'fireResourceSp', source: 'ResourceSystem.gain/spend/spendEquivalentSp', audience: 'living ally kit chars sorted by resourceHookOrder then roster index', order: 'special', timing: 'sync', notes: 'onSpChanged then onSpGained/onSpSpent; after swing actor gear hooks' },
  { key: 'fireTurnSpHigh', source: 'ResourceSystem.onSpSpent', audience: 'living ally chars gear cone onTurnSpHigh', order: 'roster', timing: 'sync', notes: 'once per turn when SP spent reaches 4' },
  { key: 'direct:selfTurnStart', source: 'TurnManager.turnPrologue', audience: 'acting unit own kit onTurnStart + own gear', order: 'single', timing: 'sync', exception: 'own-unit hook; no roster fan-out or foreign listener' },
  { key: 'direct:selfTurnEnd', source: 'TurnManager.endTick', audience: 'acting unit own kit onTurnEnd + own gear', order: 'single', timing: 'sync', exception: 'own-unit hook; no roster fan-out or foreign listener' },
  { key: 'direct:selfUlt', source: 'TurnManager.castUlt', audience: 'caster own kit onSelfUlt', order: 'single', timing: 'sync', exception: 'own-unit hook after the caster Ultimate resolves' },
  { key: 'direct:summonTurn', source: 'TurnManager.summonTurn', audience: 'owner kit onSummonTurn', order: 'single', timing: 'sync', exception: 'owner kit drives its own summon action' },
  { key: 'direct:ccEnd', source: 'TurnManager.timerTurn', audience: 'owner kit onCcEnd + countdown callback', order: 'single', timing: 'sync', exception: 'owner timer/CC resolution callback' },
  { key: 'direct:lethal', source: 'Lifecycle.kill', audience: 'victim own kit onLethal', order: 'single', timing: 'sync', exception: 'pre-death interception must run before DEATH/kill fan-out' },
  { key: 'direct:ownGear', source: 'ResourceSystem/BuffSystem/HealingPipeline/BreakResolver/DamagePipeline/Simulator', audience: 'single unit own gear/kit callbacks (onSpSpend, onShieldProvide, onAllyHeal gear, onAfterBreak gear, onCrit/onNonCrit/hitMods, onAllyAbility, debuff-landed gear)', order: 'single', timing: 'sync', exception: 'own-unit gear/ability callback; not a roster fan-out; preserving callback order inside the hit/resource path' },
  { key: 'direct:energyRegen', source: 'ResourceSystem.gainEnergy/gainEnergyFlat/overflowCap', audience: 'target unit own kit onEnergyRegenReceived and overflow cap function', order: 'single', timing: 'sync', exception: 'target-unit kit callback / provider function; not a roster fan-out' },
  { key: 'resolveBeforeAction', source: 'TurnManager/Simulator action preview + perform', audience: 'living ally kit chars, roster order; first true claims the action', order: 'special', timing: 'sync', exception: 'decision layer ActionInterception short-circuit hook, not a dispatched battle fact' },
  { key: 'assistProviderFor', source: 'Simulator action resolution', audience: 'living ally kit chars, roster order; first assistReady wins', order: 'special', timing: 'sync', exception: 'decision layer ActionInterception short-circuit hook, not a dispatched battle fact' },
  { key: 'assistAction', source: 'TurnManager target resolution', audience: 'same provider as assistProviderFor', order: 'special', timing: 'sync' },
  { key: 'assistOffered', source: 'Simulator preview', audience: 'same provider as assistProviderFor', order: 'special', timing: 'sync' },
  { key: 'runAssist', source: 'Simulator action perform', audience: 'the single provider kit runAssist hook', order: 'single', timing: 'sync', exception: 'decision layer ActionInterception single-provider dispatch after assist selection' },
]

export const EVENT_CATALOG_BY_KEY: ReadonlyMap<string, EventCatalogEntry> = new Map(EVENT_CATALOG.map(e => [e.key, e]))
