export * from './types'
export { buildCatalog, ELEMS, parseNum, parsePct, parseToughness, rankOf } from './parse'
export { getEnemyStat, getEnemyStatRow, resolveInstance } from './resolve'
export { executeEnemyAbility, fireEnemyCounter, type EnemyAbilityDefinition, type EnemyEffect, type EnemyTargetRule } from './ability'
export { enemyCounterOf, enterEnemyCounter, resetEnemyCounter, counterFiredSeq, markCounterFired, type EnemyCounterDef } from './counter'
export { chooseEnemyAction, enemyRuntimeOf, resetEnemyRuntime, SimpleAI, PatternAI, type EnemyAction, type EnemyActionPhase, type EnemyAI, type EnemyAIRuntime, type EnemyBehavior } from './ai'
export { evaluateEnemyPhase, filterPhaseAbilities, enemyPhaseRuntimeOf, resetEnemyPhase, enemyHpBar, enemyHpBarCount, requestEnemyHpPhase, flushEnemyHpPhases, advanceEnemyHpPhase, type EnemyPhaseCondition, type EnemyPhaseDefinition, type EnemyPhaseRuntime } from './phase'
export {
  evaluateEnemyStates, stateAbilityFilter, forceEnemyState, enemyStateRuntimeOf, resetEnemyState, noteEnemyHitTaken, stateRuntimeOf,
  type EnemyStateTrigger, type EnemyStateDefinition, type EnemyStateTransition,
  type EnemyStateMachineDefinition, type EnemyStateRuntime,
} from './state'
export { registerEnemyBehavior, enemyBehavior, unregisterEnemyBehavior } from './behaviors'
export {
  EnemyMechanics, ENEMY_SHARED_HP_GROUPS, ENEMY_FORMATIONS,
  type SharedHpMode, type SharedHpGroupDefinition, type SharedHpPoolState,
  type EnemyMechanicProfile, type EnemyActionOrderInfo,
  type EnemyFormationDefinition, type EnemyFormationMember,
} from './mechanics'
export { ENEMY_MECHANIC_REGISTRY, type EnemyMechanicRegistry } from './mechanicRegistry'
export { EnemyRuntimeTable, bindEnemyRuntime, enemyRuntimeTableOfSim, enemyRuntimeTableOfUnit, type EnemyCounterRuntimeEntry } from './runtime'
export { registerEnemyDefense, unregisterEnemyDefense, enemyDefenseOf, resetEnemyDefense, consumeEnemyBarrier, enemyInvulnerable, enemyToughnessImmune, enemyDelayImmune, enemyControlImmune, routeEnemyDamage, ENEMY_BARRIER_BUFF_ID, type EnemyDefenseState, type EnemyLinkDef, type EnemyDefenseRuntime, type EnemyRelationship } from './defense'
export { DEFINITIONS, getDefinition, getVariant, allDefinitions } from './registry'
