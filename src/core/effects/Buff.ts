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
  stacks?: number
  sourceBe?: number
  noDmgBoost?: boolean
  defIgnore?: number
  baseMode?: 'max' | 'replace' | 'keep'
  turnsMode?: 'max' | 'replace' | 'keep'
  stackAdd?: number
  stackCap?: number
}

export interface DoT {
  kind: 'Bleed' | 'Burn' | 'Freeze' | 'Shock' | 'WindShear' | 'Entanglement' | 'Imprisonment' | 'Arcana'
  elem: Elem
  /** pre-multiplier "Base DMG" per wiki formula */
  baseDmg: number
  turns: number
  stacks?: number
  sourceBe?: number
  sourceId?: string
  /** the unit that applied this DoT (kits read it back to own their own ticks) */
  sourceUnit?: Unit
  /** the DoT's own defense ignore (Black Swan Arcana 20%) — applies only to this DoT */
  defIgnore?: number
  noDmgBoost?: boolean
  provenance?: BuffProvenance
}