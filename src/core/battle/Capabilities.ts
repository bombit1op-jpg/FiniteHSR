import type { AbilityType, Unit } from '../entities/Unit'
import type { Action, KitDef, KitRuntime, LossInterceptor, SimApi } from '../kit'
import type { EventBus } from './EventBus'
import type { TriggerQueue } from './TriggerQueue'
import type { GearAggregate } from '../gear'
import type { CorrosionSystem } from '../effects/Corrosion'
import type { BuffSystem } from '../effects/BuffSystem'
import type { BattleState, BuffLogEntry, DamageAccount } from './BattleState'
import type { SeasonDef, SeasonRuntime } from '../endgameSeason'
import type { BreakResolver } from '../combat/BreakResolver'
import type { ActionQueue } from '../timeline/ActionQueue'
import type { PreCombatPlan } from './PreCombat'
import type { RulesSnapshot } from './BattleRules'
import type { BattleIO, BattleView } from '../battle'

/** Narrow host contracts consumed by extracted runtime systems. They expose only the capabilities
 *  each system needs, so leaf systems stop importing the concrete Simulator class. */
/** Official compatibility boundary for kit/gear/enemy callback islands that still take `SimApi`.
 *  It is the single transitional adapter: runtime hosts expose it instead of inheriting the whole
 *  SimApi surface, and callback contracts should be narrowed here over time. */
export interface KitApiBridge {
  readonly kitApi: SimApi
}

export interface ActionDispatchHost extends Pick<SimApi, 'allies' | 'currentActor' | 'mechanics' | 'rt'>, KitApiBridge {
  state: BattleState
  roster: Unit[]
  kits: Map<string, KitDef>
  gearMap: Map<string, GearAggregate>
  triggers: TriggerQueue
  corrosion: CorrosionSystem
  fireSeasonAllyAttack(attacker: Unit, abilityType?: string, dmgType?: string): void
}

export interface ResourceHost extends Pick<SimApi, 'currentActor' | 'immediateTurn' | 'logger' | 'maxSp' | 'rt'>, KitApiBridge {
  roster: Unit[]
  kits: Map<string, KitDef>
  gearMap: Map<string, GearAggregate>
  events: EventBus
  turns: { departedUlt(u: Unit): boolean }
  markSpSpentThisAction(): void
}

export interface BuffHost extends Pick<SimApi, 'find' | 'log' | 'logger' | 'mechanics'>, KitApiBridge {
  state: BattleState
  avElapsed: number
  buffLog: readonly BuffLogEntry[]
  events: EventBus
  gearMap: Map<string, GearAggregate>
  roster: Unit[]
  inBattleStart: boolean
}

export interface EffectHost extends Pick<SimApi, 'addBuff' | 'attackNo' | 'currentActor' | 'find' | 'heal' | 'log' | 'logger' | 'mechanics' | 'rt'> {
  roster: Unit[]
  notifyEnemyCrowdControl(source: Unit, target: Unit): void
}

export interface IncomingDamageHost extends Pick<SimApi, 'facts' | 'find' | 'interceptLoss' | 'interceptPreShieldLoss' | 'log' | 'logger' | 'mechanics' | 'removeBuff'> {}

export interface ShieldHost extends Pick<SimApi, 'find' | 'logger' | 'removeBuff'> {}

export interface ToughnessHost extends Pick<SimApi, 'log' | 'logger'> {}

export interface HealingHost extends Pick<SimApi, 'currentActor' | 'find' | 'hasBuff' | 'logger' | 'mechanics' | 'removeBuff' | 'rt'>, KitApiBridge {
  pressedAbility(id: string): AbilityType | undefined
  events: EventBus
  corrosion: CorrosionSystem
  gearMap: Map<string, GearAggregate>
}

export interface ControlHost extends Pick<SimApi, 'addBuff' | 'find' | 'log' | 'logger' | 'removeBuff' | 'rt'> {}

export interface BreakHost extends Pick<SimApi,
  | 'addBuff' | 'allies' | 'applyDebuff' | 'applyDot' | 'applyOrRefreshDot'
  | 'claimElationDebt' | 'delay' | 'fireBreak' | 'gainEnergy' | 'kill'
  | 'log' | 'logger' | 'mechanics' | 'removeBuff' | 'rt'>, KitApiBridge {
  state: BattleState
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void
  gearMap: Map<string, GearAggregate>
  recordAttackTough(targetId: string, red: number): void
  noteAttackBrokenBefore(targetId: string, broken: boolean): void
}

export interface DamageHost extends Pick<SimApi,
  | 'actionContext' | 'addBuff' | 'applyOrRefreshDot'
  | 'claimElationDebt' | 'facts' | 'find' | 'fireAdditionalDamage' | 'fireAfterAttack'
  | 'fireAllyHpLoss' | 'gainEnergy' | 'heal' | 'kill' | 'livingEnemiesOf' | 'log' | 'logger'
  | 'mechanics' | 'oncePerAttackTarget' | 'removeBuff' | 'rng' | 'rngPick' | 'rt'>, KitApiBridge {
  state: BattleState
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void
  breaks: BreakResolver
  actSeq: number
  atkAct: string
  atkKey: string
  attackSeq: number
  corrosion: CorrosionSystem
  fireAllyHit(src: Unit, target: Unit, dmg: number): void
  fireAttackEnd(attacker: Unit, totalDmg: number): void
  gearMap: Map<string, GearAggregate>
  gearOfAttacker(u: Unit): GearAggregate | undefined
  kits: Map<string, KitDef>
  lastHitTarget?: Unit
  pressedAbility(id: string): AbilityType | undefined
  resetAttackTough(): void
  season?: SeasonDef
  seasonState: SeasonRuntime
  totalAv: number
  toughKey: string
  triggers: TriggerQueue
}

export interface LifecycleHost extends Pick<SimApi,
  | 'actionContext' | 'allies' | 'gainEnergy' | 'log' | 'logger' | 'mechanics' | 'rt' | 'unregisterUnit'>, KitApiBridge {
  state: BattleState
  accounts: ReadonlyMap<string, DamageAccount>
  ownerDamage: ReadonlyMap<string, number>
  ownerSkill: ReadonlyMap<string, ReadonlyMap<string, number>>
  ownerAxis: ReadonlyMap<string, ReadonlyMap<string, number>>
  ownerElem: ReadonlyMap<string, ReadonlyMap<string, number>>
  runtimes: Map<string, KitRuntime>
  gearMap: Map<string, GearAggregate>
  kits: Map<string, KitDef>
  roster: Unit[]
  hpLossInterceptors: LossInterceptor[]
  hpLossRedirectors: WeakSet<LossInterceptor>
  preShieldLossInterceptors: LossInterceptor[]
  preShieldLossRedirectors: WeakSet<LossInterceptor>
  events: EventBus
  flushEnemyPhaseTransitions(): void
}

export interface BattleFlowHost extends Pick<SimApi,
  | 'actionContext' | 'activeTerritory' | 'addCb' | 'ahaSync' | 'baseAv' | 'kill' | 'log'
  | 'logger' | 'mechanics' | 'punchline' | 'rt' | 'sp' | 'takeTurn'>, KitApiBridge {
  state: BattleState
  wave: number
  waveCount: number
  aha?: Unit
  ahaExtraQueue: Array<{ fixedP: number; parentActionId?: string }>
  avElapsed: number
  cfg: { seed: number; cycles: number; techniques?: string[]; aha?: boolean }
  cycle: number
  endReason?: string
  enemyExtraQueue: Unit[]
  enemyImmediateQueue: Unit[]
  events: EventBus
  fireCycle(kind: 'start' | 'end', cycle: number): void
  fireSeasonBattleStart(): void
  fireSeasonCycle(cycle: number): void
  fireSeasonWave(): void
  fireWaveEnd(): void
  fireWaveStart(): void
  forcedDefeat?: string
  gearMap: Map<string, GearAggregate>
  inBattleStart: boolean
  io?: BattleIO
  kits: Map<string, KitDef>
  loop(): void
  outOfTurnUlts(alive: Unit[], next?: Unit, ignoreHold?: boolean): Promise<void>
  ownerDamage: ReadonlyMap<string, number>
  preCombat: PreCombatPlan
  queue: ActionQueue
  refillToughness(u: Unit): void
  roster: Unit[]
  rollCount: number
  rules?: RulesSnapshot
  takeTurnI(u: Unit): Promise<void>
  techniqueCaster?: Unit
  totalAv: number
  currentWaveEnemies(): Unit[]
  units(): Unit[]
  turns: {
    autoOutOfTurnUlts(alive: Unit[], ignoreHold?: boolean): void
    drainEnemyImmediateTurns(): void
    drainEnemyExtraTurns(): void
    drainAhaExtras(): void
  }
}

export interface TurnHost extends Pick<SimApi,
  | 'actionContext' | 'addCb' | 'advance' | 'ahaSync' | 'allies'
  | 'availableAbilities' | 'baseAv' | 'battleTurn' | 'cbOf' | 'claimElationDebt' | 'currentActor'
  | 'dotSource' | 'energyOverflow' | 'expireBuffs' | 'find' | 'fireAhaInstant'
  | 'fireAllyHpLoss' | 'fireAllyTurnStart' | 'fireAllyUlt'
  | 'fireMemospriteTurnStart' | 'gainEnergy' | 'gainPunchline' | 'hasBuff' | 'hit'
  | 'interceptLoss' | 'interceptPreShieldLoss' | 'kill' | 'lastAbilityTarget' | 'log'
  | 'logger' | 'mechanics' | 'mintEnemyAttack' | 'punchline' | 'removeBuff' | 'removeDots'
  | 'rng' | 'rngPick' | 'rt' | 'sp' | 'turnCount' | 'ultDuringActor'
  | 'unregisterUnit' | 'wave' | 'waveCount'>, KitApiBridge {
  state: BattleState
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void
  res: { spThisTurn: number; spHigh: boolean }
  readonly activeTurnActor?: Unit
  advanceWaveDuringAha(): void
  aha?: Unit
  ahaExtraQueue: Array<{ fixedP: number; parentActionId?: string }>
  ahaFixedP?: number
  buffs: BuffSystem
  clearAhaSpdBonus(u: Unit): void
  currentWaveEnemies(): Unit[]
  drainExtraTurns(): void
  enemyExtraQueue: Unit[]
  enemyImmediateQueue: Unit[]
  events: EventBus
  expireWeaknesses(u: Unit, by?: number): void
  fireAllyActionEnd(actor: Unit): void
  fireAllyHit(src: Unit, target: Unit, dmg: number): void
  fireAllyMemospriteAct(summon: Unit): void
  fireAllyMemospriteTurnStart(summon: Unit): void
  fireFrozenTurn(u: Unit): void
  fireGear(kind: 'onAfterSkill' | 'onAfterUlt' | 'onKill', u: Unit, extra?: Unit, outOfTurn?: boolean): void
  flushEnemyPhaseTransitions(): void
  gearMap: Map<string, GearAggregate>
  inAhaInstant: boolean
  io?: BattleIO
  kitListeners(): Unit[]
  kits: Map<string, KitDef>
  readonly lastHitTarget?: Unit
  readonly lastUltOutOfTurn: boolean
  notifyDoTDamage(attacker: Unit, target: Unit, dot: import('../effects/Buff').DoT, dmg: number, via: 'tick' | 'trigger'): void
  performAbility(kit: KitDef, u: Unit, action: Action, ctx: KitRuntime): void
  refillToughness(u: Unit): void
  roster: Unit[]
  sameBattlefield(a: Unit, b: Unit): boolean
  targetOverrides: ReadonlyMap<string, import('../combat/TargetOverride').TargetOverride>
  totalAv: number
  view(nextId?: string): BattleView
}

export type EnemySpawnSpec = Parameters<SimApi['addEnemy']>[0] & { effectHitRate?: number; stage?: number }

export interface EnemyMechanicsHost extends Pick<SimApi,
  | 'addEnemy' | 'advance' | 'allies' | 'baseAv' | 'claimElationDebt' | 'delay'
  | 'facts' | 'find' | 'kill' | 'log' | 'logger' | 'mechanics' | 'registerUnit'
  | 'removeBuff' | 'rt'>, KitApiBridge {
  state: BattleState
  avElapsed: number
  logLines: readonly string[]
  roster: Unit[]
  gearMap: Map<string, GearAggregate>
}

export interface EnemyDefenseHost extends Pick<SimApi, 'claimElationDebt' | 'delay' | 'find' | 'log' | 'logger' | 'mechanics' | 'removeBuff'> {
  roster: Unit[]
}

export interface LogHost {
  readonly avElapsed: number
  readonly totalAv: number
  sp(): number
  readonly maxSp: number
  readonly cfg: { seed: number; cycles: number; techniques?: string[] }
  readonly roster: Unit[]
  units(): Unit[]
  rt(u: Unit): import('../kit').KitRuntime
  cbOf(u: Unit): number
  ultResourceOf(u: Unit): { label: string; value: number; max: number } | undefined
  exoToughnessBars(u: Unit): Array<{ id: string; current: number; max: number; label: string; name?: string }>
  readonly punchline: number
  readonly endReason?: string
  readonly ownerDamage: ReadonlyMap<string, number>
  readonly ownerAxis: ReadonlyMap<string, ReadonlyMap<string, number>>
}
