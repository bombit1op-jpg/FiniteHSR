import type { AbilityType, Elem, StatKey, Unit } from '../entities/Unit'

export interface Mod {
  stat: StatKey
  value: number
  /** count this mod only while the owner is performing one of these abilities (Cornucopia: heal
   *  from a Skill/Ultimate). Undefined = always counts. Read at heal time via `pressedAbility`. */
  whenAbility?: AbilityType[]
  noScalingFeed?: boolean
}

export interface BuffProvenance {
  sourceKind: 'ability' | 'technique' | 'talent' | 'passive' | 'trace' | 'lightCone' | 'relic' | 'enemyAbility' | 'manual' | 'preCombat' | 'environment' | 'unknown'
  abilityId?: string
  abilityName?: string
  abilitySlot?: 'basic' | 'skill' | 'ult' | 'talent' | 'technique' | 'memo'
  /** Light-cone superimposition rank for gear-sourced effects */
  si?: number
  triggeredByUnitId?: string
  triggeredByUnitName?: string
}

export interface Buff {
  id: string
  name: string
  mods: Mod[]
  /** turns left; decremented at end of owner's turn; Infinity = permanent */
  turns?: number
  stacks?: number
  maxStacks?: number
  /** when true, removed when source's turn ends instead of owner's (exempt from expireBuffs) */
  tickOnSource?: boolean
  unremovable?: boolean
  /** E2-style one-shot debuff block: while > 0, the next debuff application on the owner is resisted
   *  and this is decremented (Lynx E2 "Survival Response" resists debuff application 1 time). */
  debuffResist?: number
  sourceId?: string
  appliedById?: string
  /** true for enemy-side debuffs (Slow, Imprison, Weaken...) — dispel targets */
  debuff?: boolean
  /** field/aura effect: exists while its source field condition holds (e.g. Zone marks); kept on
   *  enemy phase transitions while action/attack-applied debuffs are cleared. */
  field?: boolean
  /** while present, the owner's turn is skipped (action lock; e.g. Anaxa Sublimation for targets
   *  without Control RES). Consumed/expired at the start of the skipped turn. */
  actionLock?: boolean
  /** free-form payload (e.g. Besotted heal amount / custom numeric marker) */
  payload?: number
  /** When an ally character hits the holder, heal that attacker for this flat amount (Besotted). */
  healAttackerOnHit?: number
  /** §58 marker: while carried, the unit's Toughness cannot be reduced (Tacit Teamwork Support
   *  "Toughness Protection"). Read by `enemyToughnessImmune`. */
  toughnessImmune?: boolean
  /** remaining damage absorbed by this shield buff (March 7th Skill) */
  shield?: number
  barrier?: boolean
  /** shared barrier: stack consumption syncs across same-side units carrying same barrier id */
  sharedBarrier?: boolean
  /** barrier does not nullify/consume on DoT hits */
  barrierIgnoreDot?: boolean
  /** provenance information for effect tracking */
  provenance?: BuffProvenance
}

/** Spec for `sim.applyOrRefreshDot`: one existing DoT of the same kind is refreshed/merged instead
 *  of stacking a duplicate. `baseMode` defaults to `'max'`, `turnsMode` to `'max'`. */
export interface DotApplySpec {
  kind: DoT['kind']
  elem: Elem
  turns: number
  baseDmg: number
  sourceUnit?: Unit
  sourceId?: string
  stacks?: number
  /** display/status stack count when it is not the damage multiplier (Arcana). */
  stackCount?: number
  /** display cap for stackCount (Arcana 50 / E6 80). */
  maxStacks?: number
  sourceBe?: number
  noDmgBoost?: boolean
  defIgnore?: number
  /** optional internal marker for a special application (e.g. Jingliu technique Freeze). */
  tag?: string
  baseMode?: 'max' | 'replace' | 'keep'
  turnsMode?: 'max' | 'replace' | 'keep'
  stackAdd?: number
  stackCap?: number
  /** keep the current applier/source metadata on refresh (break reapplications). */
  preserveSource?: boolean
  provenance?: BuffProvenance
}

export interface DoT {
  kind: 'Bleed' | 'Burn' | 'Freeze' | 'Shock' | 'WindShear' | 'Entanglement' | 'Imprisonment' | 'Arcana' | 'HastenedDeath'
  elem: Elem
  /** pre-multiplier "Base DMG" per stack */
  baseDmg: number
  turns: number
  stacks?: number
  /** actual status stack count for UI/events when `stacks` is not the damage multiplier (Arcana) */
  stackCount?: number
  maxStacks?: number
  sourceBe?: number
  sourceId?: string
  /** the unit that applied this DoT (kits read it back to own their own ticks) */
  sourceUnit?: Unit
  /** the DoT's own defense ignore (Black Swan Arcana 20%) — applies only to this DoT */
  defIgnore?: number
  /** optional internal marker for a special application (e.g. Jingliu technique Freeze) */
  tag?: string
  noDmgBoost?: boolean
  provenance?: BuffProvenance
}

/** Game-facing names for DoT statuses (UI/icons/events). Canonical `kind` stays the engine key. */
export const DOT_DISPLAY_NAMES: Record<DoT['kind'], string> = {
  Bleed: 'Bleed',
  Burn: 'Burn',
  Freeze: 'Freeze',
  Shock: 'Shock',
  WindShear: 'Wind Shear',
  Entanglement: 'Entanglement',
  Imprisonment: 'Imprisonment',
  Arcana: 'Arcana',
  HastenedDeath: 'Hastened Death',
}

export function dotDisplayName(kind: DoT['kind']): string {
  return DOT_DISPLAY_NAMES[kind] ?? kind
}

/** visible stack count on a DoT status (Arcana keeps stackCount separate from baseDmg scaling). */
export function dotStacks(dot: Pick<DoT, 'stacks' | 'stackCount'>): number {
  return Math.max(1, dot.stackCount ?? dot.stacks ?? 1)
}