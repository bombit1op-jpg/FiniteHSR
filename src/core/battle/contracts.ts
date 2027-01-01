import type { AbilityLevels, Elem, StatKey, Unit } from '../entities/Unit'
import type { Action } from '../kit'
import type { BuildSpec } from '../build'
import type { EncounterSpec } from '../encounter'
import type { LogConfig } from '../battlelog'
import type { SeasonDef } from '../endgameSeason'
import type { RulesSnapshot } from './BattleRules'

export type SkillPattern = 'auto' | 'basic->skill' | 'skill->basic' | 'normal->skill->normal' | 'rotation'
export type SkillRotation = string // e.g. "B S B S U" (B=basic, S=skill, U=ult)

export interface TeamSpec {
  kitId: string
  name?: string
  /** path for the cone's passive to work (off-path cones give stats only). Defaults to KIT_PATH[kitId]. */
  path?: string
  stats?: Partial<{ hp: number; atk: number; def: number; spd: number; critRate: number; critDmg: number; be: number; ehr: number }>
  energyStartFrac?: number
  /** start-HP fraction (Arlan A6 Repel triggers at battle start with HP ≤ 50%). Default 1 = full. */
  hpFrac?: number
  mainDpsId?: string
  gear?: import('../entities/Unit').GearConfig
  /** declarative build (guide Phase B #11): compiled to `gear`/`stats`/`eidolon` unless set explicitly */
  build?: BuildSpec
  eidolon?: number
  ex?: boolean
  levels?: AbilityLevels
  /** character level (1…80). Default 80. Scales the kit's base HP/ATK/DEF. */
  level?: number
  /** minor traces: `true` = all, `false` = none, array = per-trace flags (3 slots, raw order) */
  traces?: boolean | boolean[]
  /** higher = used first when SP available (default 0) */
  skillPriority?: number
  /** AI pattern for skill usage */
  skillPattern?: SkillPattern
  /** custom rotation string when pattern='rotation' */
  skillRotation?: SkillRotation
  /** character-specific strategy flags */
  strategy?: Record<string, boolean>
}

export interface EnemySpec {
  name: string
  count: number
  hp: number
  spd: number
  level: number
  toughness: number
  /** multi-layer intrinsic toughness: full ordered bar maxes (e.g. Cacophonic Conductor 80 ×10).
   *  When present, `toughness` must equal bars[0] (primary). Omitted = single-bar enemy. */
  toughnessBars?: number[]
  weaknesses: Elem[]
  res?: Partial<Record<Elem, number>>
  atk?: number
  /** base DEF; if omitted, engine falls back to 200 + 10 * level */
  def?: number
  effectRes?: number
  effectHitRate?: number
  /** Debuff RES profile (raw 8-col order); usually engine-filled from raw enemy data */
  debuffRes?: number[]
  /** difficulty tier (Himeko elite+ charge); derived from `name` if omitted */
  rank?: 'mob' | 'elite' | 'boss'
  /** opening debuff this enemy applies to an ally at battle start (Arlan E2 / Sunday A6 dispel
   *  fixtures). Modelled as a Buff tagged `debuff: true` with the enemy as source. */
  debuff?: { id: string; name: string; mods: Array<{ stat: StatKey; value: number }>; turns?: number; targetName?: string; targetId?: string }
  /** opening positive buff this enemy holds itself at battle start (Pela Frostbite dispel / E2 / A6
   *  fixtures). Each spawned enemy of the group carries its own copy. */
  buff?: { id: string; name: string; mods: Array<{ stat: StatKey; value: number }>; turns?: number }
  /** "Shared HP" (tutorial): every unit in the group shares one HP pool. */
  sharedHp?: boolean
  /** Optional encounter stage (MoC/etc) for stage-gated enemy mechanics. */
  stage?: number
  /** archive per-phase Max HP values: one entry per boss HP bar (PhaseList ratios × base HP) */
  hpPhases?: number[]
}

/** manual pre-battle modifiers (UI "buffs/debuffs" panel) */
export interface ManualMod {
  stat: string
  value: number
  side: 'ally' | 'enemy'
}

export interface BattleSetup {
  team: TeamSpec[]
  /** wave 1 enemies (single wave if `enemyWaves` omitted) */
  enemy: EnemySpec
  /** optional additional waves: array of waves, each a list of enemy groups (MoC two-wave+) */
  enemyWaves?: EnemySpec[][]
  /** declarative encounter (guide §21.3): supplies wave(s)/cycles/stage effects so a fixture need
   *  not inline `enemy`/`enemyWaves`/`cycles`. Also accepts a name from `ENCOUNTER_PRESETS`.
   *  When present it DEFINES the encounter — inline `enemy`/`enemyWaves`/`cycles` are superseded;
   *  `manualMods` merge (encounter effects first), `seed`/`techniques`/`aha` stay from the setup. */
  encounter?: EncounterSpec | string
  cycles: number
  seed: number
  manualMods?: ManualMod[]
  /** MoC "Memory Turbulence" season rules (endgame setup attaches them; sweeps/plain encoders omit) */
  season?: SeasonDef
  /** include the Aha battle-event unit (default: true when the team has an Elation-path
   *  character; the event also appears in some endgame modes without one — pass true to force) */
  aha?: boolean
  /** pre-fight Techniques to activate (kitIds). Order = activation order; a repeated kitId is
   *  an additional use (capped by the Technique's maxUses, default 1). Buff techniques stack;
   *  at most ONE attack technique starts the fight and at most one zone survives (§84.6.1).
   *  Default: none. */
  techniques?: string[]
  /** battle-log settings (§32). Omitted = OFF: a plain sweep records nothing. */
  log?: LogConfig
  /** "Dual Battlefield" (tutorial): split each side across two battlefields (alternating roster
   *  order) so only units on the same battlefield can attack each other. Default off. */
  battlefieldSplit?: boolean
  /** Enemy "Exo-Toughness" (MoC 2.5 Memory Turbulence): fraction of Max Toughness in the temporary
   *  bar granted on the first Weakness Break. Default off. */
  enemyExoToughnessPct?: number
}

/** Team member after `applyBuild` folded its declarative BuildSpec away. */
export type ResolvedTeamSpec = Omit<TeamSpec, 'build'>

/** Normalized battle input resolved before any Simulator is created. BuildSpec/TeamSpec are
 *  folded, EncounterSpec is resolved once, waves/cycles/mods are final, and the rules digest is
 *  frozen. The factory only creates runtime entities from this contract. */
export interface ResolvedBattleSetup {
  team: ResolvedTeamSpec[]
  encounter?: EncounterSpec
  enemy: EnemySpec
  enemyWaves: EnemySpec[][]
  cycles: number
  seed: number
  manualMods: ManualMod[]
  season?: SeasonDef
  techniques?: string[]
  log?: LogConfig
  /** original setup near flag (Simulator cfg compatibility) */
  aha?: boolean
  /** whether the battle-start Aha unit must be attached from the team/encounter config */
  addAha: boolean
  battlefieldSplit?: boolean
  enemyExoToughnessPct?: number
  rules: RulesSnapshot
}

// ---------------------------------------------------------------- manual step-by-step mode

export interface BattleUnitView {
  id: string
  name: string
  side: Unit['side']
  kind: Unit['kind']
  hp: number
  maxHp: number
  energy: number
  maxEnergy: number
  av: number
  dead: boolean
  broken: boolean
}

/** live battle state handed to the UI at every decision point */
export interface BattleView {
  units: BattleUnitView[]
  avElapsed: number
  sp: number
  maxSp: number
  nextActorId?: string
}

export interface BattleIO {
  /**
   * Out-of-turn Ultimate window: fires before ANY unit's turn (enemy or ally).
   * Return ready units in cast order — advance-forward effects (relic sets, traces) apply here.
   */
  pickUlts(ready: Unit[], view: BattleView): Promise<Unit[]>
  /**
   * A character's own turn: return the ordered action sequence.
   * Ults inside the sequence count as in-turn casts (no advance-forward from gear/traces).
   */
  planTurn(u: Unit, view: BattleView): Promise<Action[]>
}
