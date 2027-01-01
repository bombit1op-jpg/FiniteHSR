import type { AbilityType, Unit } from '../entities/Unit'
import type { Action, ActiveTerritory, KitDef, KitRuntime, LossInterceptor, SimApi } from '../kit'
import type { EventBus } from './EventBus'
import type { TriggerQueue } from './TriggerQueue'
import type { GearAggregate } from '../gear'
import type { CorrosionSystem } from '../effects/Corrosion'
import type { BuffSystem } from '../effects/BuffSystem'
import type { BuffLogEntry, DamageAccount } from './BattleState'
import type { SeasonDef, SeasonRuntime } from '../endgameSeason'
import type { BreakResolver } from '../combat/BreakResolver'
import type { ActionQueue } from '../timeline/ActionQueue'
import type { PreCombatPlan } from './PreCombat'
import type { RulesSnapshot } from './BattleRules'
import type { BattleIO, BattleView } from '../battle'

/** Narrow host contracts consumed by extracted runtime systems. They expose only the capabilities
 *  each system needs, so leaf systems stop importing the concrete Simulator class. Modules that
 *  invoke kit/gear callbacks keep `SimApi` in the contract because those callbacks are kit-typed. */

export interface ActionDispatchHost extends SimApi {
  roster: Unit[]
  kits: Map<string, import('../kit').KitDef>
  gearMap: Map<string, GearAggregate>
  triggers: TriggerQueue
  corrosion: CorrosionSystem
  fireSeasonAllyAttack(attacker: Unit, abilityType?: string, dmgType?: string): void
}

export interface ResourceHost extends SimApi {
  roster: Unit[]
  kits: Map<string, import('../kit').KitDef>
  gearMap: Map<string, GearAggregate>
  events: EventBus
  turns: { departedUlt(u: Unit): boolean }
  markSpSpentThisAction(): void
}

export interface BuffHost extends SimApi {
  avElapsed: number
  buffLog: BuffLogEntry[]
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

export interface ToughnessHost extends Pick<SimApi, 'logger' | 'log'> {}

export interface HealingHost extends SimApi {
  pressedAbility(id: string): import('../entities/Unit').AbilityType | undefined
  events: EventBus
  corrosion: CorrosionSystem
  gearMap: Map<string, GearAggregate>
}

export interface ControlHost extends Pick<SimApi, 'rt' | 'find' | 'logger' | 'log' | 'removeBuff' | 'addBuff'> {}

export interface BreakHost extends SimApi {
  gearMap: Map<string, GearAggregate>
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void
  recordAttackTough(targetId: string, red: number): void
  noteAttackBrokenBefore(targetId: string, broken: boolean): void
}

export interface DamageHost extends SimApi {
  breaks: BreakResolver
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void
  fireAllyHit(src: Unit, target: Unit, dmg: number): void
  corrosion: CorrosionSystem
  gearMap: Map<string, GearAggregate>
  kits: Map<string, import('../kit').KitDef>
  triggers: TriggerQueue
  season?: SeasonDef
  seasonState: SeasonRuntime
  atkKey: string
  atkAct: string
  toughKey: string
  attackSeq: number
  actSeq: number
  totalAv: number
  lastHitTarget?: Unit
  gearOfAttacker(u: Unit): GearAggregate | undefined
  pressedAbility(id: string): AbilityType | undefined
  resetAttackTough(): void
  fireAttackEnd(attacker: Unit, totalDmg: number): void
}

export interface LifecycleHost extends SimApi {
  accounts: Map<string, DamageAccount>
  ownerDamage: Map<string, number>
  ownerSkill: Map<string, Map<string, number>>
  ownerAxis: Map<string, Map<string, number>>
  ownerElem: Map<string, Map<string, number>>
  runtimes: Map<string, import('../kit').KitRuntime>
  gearMap: Map<string, GearAggregate>
  kits: Map<string, import('../kit').KitDef>
  roster: Unit[]
  hpLossInterceptors: LossInterceptor[]
  hpLossRedirectors: WeakSet<LossInterceptor>
  preShieldLossInterceptors: LossInterceptor[]
  preShieldLossRedirectors: WeakSet<LossInterceptor>
  fireGear(kind: 'onAfterSkill' | 'onAfterUlt' | 'onKill', u: Unit, extra?: Unit, outOfTurn?: boolean): void
  flushEnemyPhaseTransitions(): void
}

export interface BattleFlowHost extends SimApi {
  activeTerritory?: ActiveTerritory
  aha?: Unit
  ahaExtraQueue: Array<{ fixedP: number; parentActionId?: string }>
  ahaSync(u: Unit): void
  avElapsed: number
  cfg: { seed: number; cycles: number; techniques?: string[]; aha?: boolean }
  cycle: number
  endReason?: string
  enemyExtraQueue: Unit[]
  enemyImmediateQueue: Unit[]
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
  outOfTurnUlts(alive: Unit[], next: Unit): Promise<void>
  ownerDamage: Map<string, number>
  pendingImmediate: Set<string>
  preCombat: PreCombatPlan
  queue: ActionQueue
  refillToughness(u: Unit): void
  roster: Unit[]
  rollCount: number
  rt(u: Unit): KitRuntime
  rules?: RulesSnapshot
  takeTurn(u: Unit): void
  takeTurnI(u: Unit): Promise<void>
  techniqueCaster?: Unit
  totalAv: number
  currentWaveEnemies(): Unit[]
  turns: {
    autoOutOfTurnUlts(alive: Unit[], ignoreHold?: boolean): void
    drainEnemyImmediateTurns(): void
    drainEnemyExtraTurns(): void
    drainAhaExtras(): void
  }
  wave: number
  waveCount: number
}

export interface TurnHost extends SimApi {
  account(who: Unit | string, skill: string, dmg: number, bucket?: string, elem?: string): void
  activeTurnActor?: Unit
  advanceWaveDuringAha(): void
  aha?: Unit
  ahaExtraQueue: Array<{ fixedP: number; parentActionId?: string }>
  ahaFixedP?: number
  ahaSync(u: Unit): void
  buffs: BuffSystem
  clearAhaSpdBonus(u: Unit): void
  currentWaveEnemies(): Unit[]
  drainExtraTurns(): void
  enemyExtraQueue: Unit[]
  enemyImmediateQueue: Unit[]
  events: EventBus
  expireWeaknesses(u: Unit, by?: number): void
  fireAhaInstant(): void
  fireAllyActionEnd(actor: Unit): void
  fireAllyHit(src: Unit, target: Unit, dmg: number): void
  fireAllyHpLoss(target: Unit, amt: number): void
  fireAllyMemospriteAct(summon: Unit): void
  fireAllyMemospriteTurnStart(summon: Unit): void
  fireAllyTurnStart(ally: Unit): void
  fireAllyUlt(ally: Unit): void
  fireFrozenTurn(u: Unit): void
  fireGear(kind: 'onAfterSkill' | 'onAfterUlt' | 'onKill', u: Unit, extra?: Unit, outOfTurn?: boolean): void
  fireMemospriteTurnStart(owner: Unit): void
  flushEnemyPhaseTransitions(): void
  gainPunchline(n: number, source?: Unit | string): void
  gearMap: Map<string, GearAggregate>
  inAhaInstant: boolean
  io?: BattleIO
  kitListeners(): Unit[]
  kits: Map<string, KitDef>
  lastAbilityTarget?: Unit | 'team'
  lastHitTarget?: Unit
  lastUltOutOfTurn: boolean
  mintEnemyAttack(e: Unit): void
  notifyDoTDamage(attacker: Unit, target: Unit, dot: import('../effects/Buff').DoT, dmg: number, via: 'tick' | 'trigger'): void
  performAbility(kit: KitDef, u: Unit, action: Action, ctx: KitRuntime): void
  refillToughness(u: Unit): void
  res: { spThisTurn: number; spHigh: boolean }
  roster: Unit[]
  rt(u: Unit): KitRuntime
  sameBattlefield(a: Unit, b: Unit): boolean
  targetOverrides: Map<string, import('../combat/TargetOverride').TargetOverride>
  totalAv: number
  ultDuringActor?: Unit
  view(nextId?: string): BattleView
  wave: number
  waveCount: number
}

export type EnemySpawnSpec = Parameters<SimApi['addEnemy']>[0] & { effectHitRate?: number; stage?: number }

export interface EnemyMechanicsHost extends SimApi {
  addEnemy(o: EnemySpawnSpec): Unit
  avElapsed: number
  logLines: string[]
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
  readonly ownerDamage: Map<string, number>
  readonly ownerAxis: Map<string, Map<string, number>>
}
