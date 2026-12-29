import type { DmgType, Elem, Unit } from '../entities/Unit'
import { ENEMY_EFFECT_HANDLERS, type EnemyEffectContext } from './effects'
import type { Mod } from '../effects/Buff'
import type { SimApi } from '../kit'
import { resetBlackTideDamage } from '../combat/BlackTide'
import { enemySkillEnergy } from './parse'
export { ENEMY_LOCK } from './abilityShared'

/** §53 — an enemy ability is a declared list of effects, not a bespoke action method.
 *
 *  Every effect maps onto a primitive the character side already uses (`sim.hit` /
 *  `sim.hitAoe` / `sim.delay` / `sim.advance` / `sim.heal`), so an enemy runs through the
 *  same damage pipeline, event bus and loss/interceptor layer as a kit — there is no
 *  second damage engine hiding inside enemy code (`Не создавать отдельный damage engine`). */

export type EnemyTargetRule = 'single' | 'aoe' | 'blast' | 'self' | 'random' | 'sweepLeft' | 'sweepRight'

export type EnemyEffect =
  /** one direct hit on a resolved single target (uses the shared damage pipeline) */
  | { op: 'attack'; mult: number; hits?: number; type?: DmgType; elem?: Elem; bonusMult?: number; bonusIfDot?: string; bonusIfSelfBuff?: string; defIgnore?: number }
  /** primary + neighbouring targets (Blast shape), all through the shared pipeline */
  | { op: 'blast'; mult: number; adjMult: number; type?: DmgType; elem?: Elem }
  /** every living ally of the actor (AoE shape) */
  | { op: 'aoe'; mult: number; type?: DmgType; elem?: Elem; defIgnore?: number }
  /** one hit per RESOLVED target (sweep shape: 3 consecutive targets, each taking `mult`) */
  | { op: 'sweep'; mult: number; type?: DmgType; elem?: Elem }
  /** total `mult` split evenly among every living ally target (Distribute shape) */
  | { op: 'distribute'; mult: number | ((sim: SimApi, actor: Unit) => number); type?: DmgType; elem?: Elem }
  /** N individually-resolved hits, each on a RANDOM living target (canon [Bounce], e.g. Sky-Piercing
   *  Lance). Ignores the resolved `targets` and re-reads the live pool per hit; the character-side
   *  random multi-hit already carries this shape (no adjacent splash passed). */
  | { op: 'bounce'; mult: number; hits: number; hitsFromBuff?: string; type?: DmgType; elem?: Elem; dot?: { kind: 'Burn' | 'Bleed' | 'Shock' | 'WindShear'; mult?: number; fromMaxHp?: number; turns?: number; stacks?: number; stackAdd?: number; stackCap?: number; chance?: number }; priorityEachTarget?: boolean; repeatBonusMult?: number; hitsWhenNoBuff?: { id: string; hits: number }; /** pick one random target and hit it for every bounce (no spread) */ lockTarget?: boolean; /** apply dot once after all hits (default: per hit when dot present) */ dotOnce?: boolean }
  | { op: 'atrophy'; mult?: number; fromMaxHp?: number; hits?: number; to?: 'targets' | 'random' | 'all'; elem?: Elem; hpAbove?: number; fallbackMult?: number; fallbackShareAll?: boolean; ifBuff?: string; label?: string; nonFatal?: boolean }
  | { op: 'corrosion'; hpRatio: number; to?: 'targets' | 'all'; chance?: number }
  /** Action Delay on the resolved targets */
  | { op: 'delay'; pct: number }
  /** Action Advance on the actor itself (charge wind-up, enrage) */
  | { op: 'advanceSelf'; pct: number }
  /** Action Advance on a set: the actor's living allies (`allies`, default; includes the actor),
   *  the actor's living allies EXCEPT the actor (`alliesOther`), or the resolved targets
   *  (`targets`) — canon: Dreamweaver BananAdvisor "Class Time! Sit Down!" advances its own side,
   *  "Break Time! Chaaarge!" advances the player team, Winder Goon "Wake-Up Alarm" makes every
   *  friendly unit *apart from itself* act immediately. */
  | { op: 'advance'; pct: number; to?: 'allies' | 'alliesOther' | 'targets' }
  /** Real Extra Action (canon: Bronya "Combat Redeployment" — causes a friendly unit to act
   *  immediately; Frigid Prowler "Cryo-Extraction" — immediately take another action). Unlike
   *  `advance 100%`, this does NOT rewrite AV: the unit acts again between its normal turns and
   *  keeps its existing timeline slot. `buff` is applied to the same chosen recipient(s) once. */
  | { op: 'extraAction'; to?: 'self' | 'allies' | 'alliesOther' | 'allyRandom' | 'allyRandomOther' | 'targets'; buff?: { id: string; name: string; mods: Mod[]; turns?: number }; /** dispel ALL debuffs from each recipient first (Bronya Combat Redeployment) */ dispel?: boolean }
  /** Force every living player character to target the actor (canon: Automaton Grizzly "Enrage
   *  Order" — Taunt all targets). Uses the shared forced-target mark; auto AI honours it. */
  | { op: 'taunt'; chance?: number; turns?: number }
  /** Mark one friendly ally (except the actor) as the supported unit; the actor's
   *  `onAllyAttack` passive reacts when that ally attacks. Canon: Silvermane Cannoneer
   *  "Covering Support". */
  | { op: 'support'; to?: 'allyRandomOther' }
  /** The actor kills itself after the ability resolves (Automaton Spider Self-Exploding Module). */
  | { op: 'selfDestruct' }
  /** Summon enemy units through the shared battle roster. The stat/weakness template comes from the
   *  raw enemy catalog; the field cap is 5 enemy units. Canon: Gepard Siege Support, Cocolia Omen of
   *  Everlasting Freeze, Svarog Boost Deployment, Bronya Coordinated Reinforcement, Automaton
   *  Grizzly Detonation Order. A random name is chosen per summon when `names` has >1 entry. */
  | { op: 'summon'; names: string[]; count?: number; countIfLowHp?: { pct: number; count: number }; weaknesses?: Elem[]; display?: string; initialBuff?: { id: string; name: string; mods?: Mod[]; turns?: number; stacks?: number; maxStacks?: number }; hpFromOwnerCurrent?: boolean }
  /** heal a fraction of Max HP — the actor (`self`, default) or the actor's living allies. `of`
   *  picks the denominator: the recipient's Max HP (default) or the actor's (e.g. Automaton Hound's
   *  "25% of this unit's Max HP" team heal). */
  | { op: 'heal'; frac: number; of?: 'target' | 'actor'; to?: 'self' | 'allies' }
  /** apply an ATK- and/or target-Max-HP-scaled damage-over-time (Burn/Bleed/Shock/Wind Shear)
   *  through the shared DoT path. Per-turn base = `effAtk(actor)*mult + target.maxHp*fromMaxHp`
   *  (Bleed is typically the latter); `stacks` seeds a multi-stack DoT (Wind Shear). `chance`
   *  (default 1) is a BASE chance rolled once per target against the target's Effect RES and this
   *  category's Debuff RES (`rollsResist`), mirroring `applyDebuff`. Element defaults from the kind. */
  | { op: 'dot'; kind: 'Burn' | 'Bleed' | 'Shock' | 'WindShear'; mult?: number; fromMaxHp?: number; stacks?: number; stackAdd?: number; stackCap?: number; turns?: number; chance?: number; elem?: Elem }
  /** grant a stat buff (ATK/SPD/DEF up, DMG reduction, ...) to the actor (`self`, default), the
   *  actor's living allies, or the resolved targets (`targets`, e.g. an enemy that GRANTS the player
   *  team a stat — Banacademic Charmony BananAdvisor "Monkey Yes! Holiday Activities!") — the
   *  enemy-side counterpart of `debuff`, applied without an EHR roll */
  | { op: 'buff'; buff: { id: string; name: string; mods: Mod[]; turns?: number; stacks?: number; maxStacks?: number; debuff?: boolean }; to?: 'self' | 'allies' | 'alliesOther' | 'targets' | 'allyRandom'; /** restrict recipients to units with this display name (Svarog commands its Arm Unit) */ onlyName?: string; /** mark the granted buff as Toughness Protection (read by enemyToughnessImmune) */ toughnessImmune?: boolean }
  /** grant a damage-absorbing HP shield (fraction of the recipient's Max HP) to the actor
   *  (`self`, default) or the actor's living allies (§57 `routeEnemyDamage` absorbs it) */
  | { op: 'shield'; frac?: number; /** absolute shield value, or a computed one (Gepard Collective Shield) */ flat?: number | ((sim: SimApi, actor: Unit, target: Unit) => number); to?: 'self' | 'allies' }
  | { op: 'barrier'; to?: 'self' | 'allies' | 'alliesOther' | 'targets' | 'allyRandom' | 'allyRandomOther' }
  /** §61 enter a Counter state: the next single-target ally attack on the actor makes it act
   *  immediately on the attacker (canon: Silvermane Lieutenant "Shield Reflect"). */
  | { op: 'counter'; ability: EnemyAbilityDefinition; exit?: 'once' | 'manual' }
  /** inflict a DoT-kind control on the target through the shared DoT path (CONTROL_APPLIED +
   *  control-immune gate stay intact). Freeze skips the target's next turn via TurnManager;
   *  Imprisonment and Entanglement mirror their Weakness-Break application (apply-time delay).
   *  `chance` (default 1) is a BASE chance rolled once per target against the target's Effect RES and
   *  this category's Debuff RES (`rollsResist`), mirroring `applyDebuff`. */
  | { op: 'control'; kind: 'Freeze' | 'Imprisonment' | 'Entanglement' | 'Outrage'; turns?: number; chance?: number; elem?: Elem; /** only targets that currently carry NO Shield (Sweet Gorilla "hitting targets without a Shield") */ noShield?: boolean; /** "Delayed DMG" as a fraction of the applier's ATK: Freeze on thaw, Entanglement per stack (Cocolia 150%, Dawn's Left Hand 50%) */ mult?: number; /** Action Delay fraction (raw Entanglement 30% / 50%, default mirrors the break value) */ delayPct?: number }
  /** inflict a stat debuff through the shared applyDebuff path: one Effect-RES roll per target,
   *  success adds the buff (`isDebuff` grouping ⇒ DEBUFF_APPLIED). Enemy sources never feed the
   *  ally `onDebuffInflict` kit hooks. */
  | { op: 'debuff'; buff: { id: string; name: string; mods: Mod[]; turns?: number; stacks?: number; maxStacks?: number; unremovable?: boolean }; chance?: number; /** `targets` (the resolved unit) or the whole opposing player team (bans) */ to?: 'targets' | 'playerTeam' }
  | { op: 'alienDream'; healPct: number; vuln: number; turns?: number; chance?: number }
  /** change the shared Skill Point pool by `delta` (clamped to 0..max) — enemy SP drain/restore
   *  (canon: Abundance Lotus "Samsara" −1). Targets are ignored; the pool is team-wide. */
  | { op: 'sp'; delta: number }
  /** §62 Lock-On (Voidranger: Distorter "Nihility's Command"): pin one random living character as
   *  the FORCED single-target of every living attacker-side enemy (`addTargetOverride`, §25 — ticks
   *  per forced pick) and apply a vulnerability debuff to that unit. `vuln` (default 10%) is the
   *  DMG-taken-increase amount; `turns` (default 4) is the mark window in forced picks. */
  | { op: 'lockon'; vuln?: number; turns?: number; chance?: number; selfOnly?: boolean }
  /** strip one of the actor's OWN buffs (Voidranger: Eliminator "Thermal Barrier" clears its
   *  Overloaded state). `id` removes exactly that buff, nothing else. */
  | { op: 'dispelSelf'; id: string }
  /** remove a debuff id (or every debuff when `id` is omitted) from the actor's living allies —
   *  raw "immediately removes Restrain status from friendly units" (Svarog Overload Warning). */
  | { op: 'dispelAllies'; id?: string }
  /** remove one living ally with this exact display name from the field (Frigid Prowler devours
   *  its own Everwinter Shadewalker). Emits SUMMON_DESPAWNED-style log; no kill credit. */
  | { op: 'consumeAlly'; name: string }
  /** put a countdown entity on the Action Order (Banacademic "End-of-Semester Dinner"); its
   *  resolution calls the behavior's `onCountdownEnd`. `firstAdvancePct` applies on spawn. */
  | { op: 'countdown'; name: string; spd: number; firstAdvancePct?: number }
  /** §54 enemy support: grant `pct` × Max Energy to ONE random living player character through the
   *  ERR-scaled regen path (canon: Mr. Domescreen "Surprise Variety Show" +50%). No-op when the
   *  player side has no living character. */
  | { op: 'allyEnergyPct'; pct: number }
  /** "HP Count" (Greatsword Guardian "Military Might Unstoppable"): units stop losing HP and lose
   *  one count per attack instead; 0 counts = knocked down. `to: 'all'` reaches both sides (canon
   *  "all friendly and non-friendly targets"). */
  | { op: 'hpCount'; stacks: number; to?: 'all' | 'targets' | 'self' }
  /** "Overloadable" (Guide of Withering and Decay "Dying Struggle"): affected units cannot drop
   *  below 1 HP; excess damage accumulates in "HP Overload", which healing restores first. */
  | { op: 'overloadable'; to?: 'all' | 'targets' | 'self' }
  /** §54 enemy drain: remove `pct` × Max Energy from each resolved target (clamped at 0) through the
   *  shared `loseEnergy` path (canon: Mr. Domescreen "Startling Broadcast" −20%). */
  | { op: 'drainEnergyPct'; pct: number }
  /** §54 enemy drain (flat): remove a fixed `amount` of Energy from each resolved target through the
   *  shared `loseEnergy` path (canon: Banacademic Assistanana "Banascary Semester" −15 per target). */
  | { op: 'drainEnergyFlat'; amount: number }
  /** §57 per-unit defensive state toggle: set this actor's own `controlImmune` and/or
   *  `toughnessImmune` flags (canon: Daybreak Squadron "Daybreak Forcefield" — CC-immune and
   *  Toughness cannot be reduced while the field is up). Reads/writes the unit's resolved defense
   *  runtime through `enemyDefenseOf`, never the shared authored profile, so state stays per-unit. */
  | { op: 'guard'; controlImmune?: boolean; toughnessImmune?: boolean }
  /** §57 random-outcome ability (canon: Autonomous Wand "Happiness Charm"): pick ONE of `effects` at
   *  random (seeded `rngInt`) and execute it against the already-resolved targets. */
  | { op: 'oneOf'; effects: EnemyEffect[] }

/** §53 ability definition. `cast > 0` marks a §55 telegraphed ability: the enemy spends
 *  `cast` turns charging before the listed effects resolve (`phase: 'release'`). */
export interface EnemyAbilityDefinition {
  id: string
  name: string
  targetRule?: EnemyTargetRule
  effects: EnemyEffect[]
  /** Energy gained by a character hit by this skill (raw fandom). */
  energy?: number
  /** SimpleAI picks the highest ready priority (ties → declaration order). */
  aiPriority?: number
  /** turns after use before the ability is ready again */
  cooldown?: number
  /** total uses for the whole battle (omit = unlimited) */
  charges?: number
  /** §55 charge-up: number of telegraph turns before this ability's effects land */
  cast?: number
  /** §54 state gate: the ability is only ready while the actor has (`buff`) / lacks (`noBuff`) the
   *  given buff id. A gated-but-unmet ability is skipped by the AI (PatternAI advances to the next
   *  ready step), so a channel state machine self-corrects through the rotation. */
  require?: { buff?: string; noBuff?: string; /** ready only while a living ally with this exact name exists (devour the Otherling) */ allyName?: string; /** ready only while NO living ally has this name */ noAllyName?: string; lockedTargetNoShield?: boolean }
  /** §62 target mark: when a living target carries this buff id, the ability hits that unit
   *  instead of the aggro draw (Svarog "Disabling Field" only hits the Restrained target). */
  targetBuff?: string
  /** Soft target preference: when any living candidate has this DoT, prefer one of those
   *  candidates as primary (aggro-weighted inside the preferred subset). Falls back to all
   *  candidates when none match. Used by e.g. Searing Prowler "Combustion Slash". */
  preferDot?: 'Burn' | 'Bleed' | 'Shock' | 'WindShear' | 'Frozen'
}

/** put an enemy-owned countdown on the Action Order (Banacademic "End-of-Semester Dinner").
 *  Resolution runs the owner behavior's `onCountdownEnd` through TurnManager.timerTurn. */
export function spawnEnemyCountdown(
  sim: SimApi, actor: Unit, name: string, spd: number, firstAdvancePct = 0,
): Unit {
  return sim.mechanics.scheduleCountdown(actor, name, spd, firstAdvancePct)
}

/** run one ability's effects against `targets` (resolved by the caller per `targetRule`).
 *  AoE ignores `targets` and re-reads the live ally list, so it never hits a stale snapshot. */
export function executeEnemyAbility(sim: SimApi, actor: Unit, ability: EnemyAbilityDefinition, targets: Unit[]): void {
  resetBlackTideDamage(actor)
  if (ability.energy === undefined) {
    const base = actor.name.replace(/ #\d+$/, '')
    const en = enemySkillEnergy(base, ability.name)
    if (typeof en === 'number') ability.energy = en
  }
  const hpBefore = new Map<string, number>()
  const snapshotHp = (): void => {
    for (const t of sim.livingEnemiesOf(actor)) if (!hpBefore.has(t.id)) hpBefore.set(t.id, t.hp)
  }
  const ctx: EnemyEffectContext = { sim, actor, ability, targets, hpBefore, execute: executeEnemyAbility }
  const effectOps = new Set<EnemyEffect['op']>([
    'attack', 'blast', 'aoe', 'sweep', 'distribute', 'bounce', 'atrophy',
  ])
  for (const e of ability.effects) {
    if (effectOps.has(e.op)) snapshotHp()
    const handler = ENEMY_EFFECT_HANDLERS[e.op] as (c: EnemyEffectContext, x: EnemyEffect) => void
    handler(ctx, e)
  }
}

/** §61 — the single engine-level counter trigger, wired once in DamagePipeline after a hit. The
 *  gate mirrors canon: only a *single-target* ally attack on the countering enemy fires, once per
 *  attack (`attackSeq`, §5 — a multi-digit split is one attack), and the counter casts its ability
 *  at the attacker immediately. Exit rule: 'once' clears after firing; 'manual' persists. */
export function fireEnemyCounter(sim: SimApi, actor: Unit, attacker: Unit): void {
  const def = sim.mechanics.counterOf(actor)
  if (!def || attacker.dead || actor.dead) return
  const seq = sim.attackNo()
  if (sim.mechanics.counterFiredSeq(actor) === seq) return
  sim.mechanics.markCounterFired(actor, seq)
  sim.log(`◆ ${actor.name} Counter state triggers — casts ${def.ability.name} on ${attacker.name}`)
  executeEnemyAbility(sim, actor, def.ability, [attacker])
  if (def.exit === 'once') sim.mechanics.resetCounter(actor)
}
