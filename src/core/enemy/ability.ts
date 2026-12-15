import type { DmgType, Elem, Unit } from '../entities/Unit'
import type { Mod, DoT } from '../effects/Buff'
import type { SimApi } from '../kit'
import { counterFiredSeq, enterEnemyCounter, enemyCounterOf, markCounterFired, resetEnemyCounter } from './counter'
import { ENEMY_BARRIER_BUFF_ID, enemyDefenseOf } from './defense'
import { debuffResMult, effectHitRateOf, effectResOf, eff, isDebuff, type DebuffCategory } from '../combat/StatResolver'
import { applyAlienDream } from '../effects/AlienDream'
import { enemyAtLevel } from './level'
import { makeCountdown } from '../combat/Scheduled'
import { enemyBehavior } from './behaviors'

/** §53 — an enemy ability is a declared list of effects, not a bespoke action method.
 *
 *  Every effect maps onto a primitive the character side already uses (`sim.hit` /
 *  `sim.hitAoe` / `sim.delay` / `sim.advance` / `sim.heal`), so an enemy runs through the
 *  same damage pipeline, event bus and loss/interceptor layer as a kit — there is no
 *  second damage engine hiding inside enemy code (`Не создавать отдельный damage engine`). */

export type EnemyTargetRule = 'single' | 'aoe' | 'blast' | 'self' | 'random'

export type EnemyEffect =
  /** one direct hit on a resolved single target (uses the shared damage pipeline) */
  | { op: 'attack'; mult: number; hits?: number; type?: DmgType; elem?: Elem; bonusMult?: number; bonusIfDot?: string }
  /** primary + neighbouring targets (Blast shape), all through the shared pipeline */
  | { op: 'blast'; mult: number; adjMult: number; type?: DmgType; elem?: Elem }
  /** every living ally of the actor (AoE shape) */
  | { op: 'aoe'; mult: number; type?: DmgType; elem?: Elem }
  /** N individually-resolved hits, each on a RANDOM living target (canon [Bounce], e.g. Sky-Piercing
   *  Lance). Ignores the resolved `targets` and re-reads the live pool per hit; the character-side
   *  random multi-hit already carries this shape (no adjacent splash passed). */
  | { op: 'bounce'; mult: number; hits: number; hitsFromBuff?: string; type?: DmgType; elem?: Elem; dot?: { kind: 'Burn' | 'Bleed' | 'Shock' | 'WindShear'; mult?: number; fromMaxHp?: number; turns?: number; stacks?: number; chance?: number } }
  | { op: 'atrophy'; mult?: number; fromMaxHp?: number; hits?: number; to?: 'targets' | 'random' | 'all'; elem?: Elem; hpAbove?: number; fallbackMult?: number; ifBuff?: string; label?: string }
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
  | { op: 'summon'; names: string[]; count?: number; weaknesses?: Elem[]; display?: string; initialBuff?: { id: string; name: string; mods?: Mod[]; turns?: number; stacks?: number; maxStacks?: number } }
  /** heal a fraction of Max HP — the actor (`self`, default) or the actor's living allies. `of`
   *  picks the denominator: the recipient's Max HP (default) or the actor's (e.g. Automaton Hound's
   *  "25% of this unit's Max HP" team heal). */
  | { op: 'heal'; frac: number; of?: 'target' | 'actor'; to?: 'self' | 'allies' }
  /** apply an ATK- and/or target-Max-HP-scaled damage-over-time (Burn/Bleed/Shock/Wind Shear)
   *  through the shared DoT path. Per-turn base = `effAtk(actor)*mult + target.maxHp*fromMaxHp`
   *  (Bleed is typically the latter); `stacks` seeds a multi-stack DoT (Wind Shear). `chance`
   *  (default 1) is a BASE chance rolled once per target against the target's Effect RES and this
   *  category's Debuff RES (`rollsResist`), mirroring `applyDebuff`. Element defaults from the kind. */
  | { op: 'dot'; kind: 'Burn' | 'Bleed' | 'Shock' | 'WindShear'; mult?: number; fromMaxHp?: number; stacks?: number; turns?: number; chance?: number; elem?: Elem }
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
  require?: { buff?: string; noBuff?: string; /** ready only while a living ally with this exact name exists (devour the Otherling) */ allyName?: string; /** ready only while NO living ally has this name */ noAllyName?: string }
  /** §62 target mark: when a living target carries this buff id, the ability hits that unit
   *  instead of the aggro draw (Svarog "Disabling Field" only hits the Restrained target). */
  targetBuff?: string
}

/** Effect-RES/Debuff-RES-aware resist roll for `dot` / `control` / `corrosion`. Mirrors
 *  `applyDebuff`: baseChance × (1+EHR_actor) × (1−Effect RES) × (1−Debuff RES), capped at 1.
 *  A resolved chance ≥ 1 never rolls, preserving the prior RNG stream at certainty. */
function rollsResist(sim: SimApi, actor: Unit, target: Unit, baseChance: number, kind?: DebuffCategory): boolean {
  const p = baseChance * (1 + effectHitRateOf(actor)) * (1 - effectResOf(target)) * debuffResMult(target, kind)
  return p < 1 && sim.rng() >= p
}

/** put an enemy-owned countdown on the Action Order (Banacademic "End-of-Semester Dinner").
 *  Resolution runs the owner behavior's `onCountdownEnd` through TurnManager.timerTurn. */
export function spawnEnemyCountdown(
  sim: SimApi, actor: Unit, name: string, spd: number, firstAdvancePct = 0,
): Unit {
  const rt = sim.rt(actor)
  const seq = ((rt.countdownSeq as number) ?? 0) + 1
  rt.countdownSeq = seq
  const timer = makeCountdown({ id: `cd_${actor.id}_${seq}`, name, side: actor.side, elem: actor.elem, spd })
  const trt = sim.rt(timer)
  trt.ownerId = actor.id
  trt.countdownOnEnd = (s: SimApi, owner: Unit) => enemyBehavior(owner.name)?.onCountdownEnd?.(s, owner)
  sim.registerUnit(timer)
  sim.log(`${actor.name} adds "${name}" to the Action Order`, {
    type: 'SUMMON_CREATED', source: actor.name, sourceId: actor.id, target: name, targetId: timer.id,
    payload: { name, ownerId: actor.id, kind: 'timer', spd },
  })
  // A fresh countdown starts at AV 0; give it its base action value before a percentage advance,
  // otherwise `advance` has nothing to cut (raw: the Dinner is advanced 25% when first added).
  if (firstAdvancePct > 0) {
    if (!(timer.av > 0)) timer.av = sim.baseAv(timer)
    sim.advance(timer, firstAdvancePct)
  }
  return timer
}

/** run one ability's effects against `targets` (resolved by the caller per `targetRule`).
 *  AoE ignores `targets` and re-reads the live ally list, so it never hits a stale snapshot. */
export function executeEnemyAbility(sim: SimApi, actor: Unit, ability: EnemyAbilityDefinition, targets: Unit[]): void {
  const hpBefore = new Map<string, number>()
  const snapshotHp = (): void => {
    for (const t of sim.livingEnemiesOf(actor)) if (!hpBefore.has(t.id)) hpBefore.set(t.id, t.hp)
  }
  for (const e of ability.effects) {
    if (e.op === 'attack' || e.op === 'blast' || e.op === 'aoe' || e.op === 'bounce' || e.op === 'atrophy') snapshotHp()
    switch (e.op) {
      case 'attack': {
        const t = targets[0]
        if (!t) break
        const bonus = e.bonusIfDot && t.dots.some(d => d.kind === e.bonusIfDot) ? (e.bonusMult ?? 0) : 0
        for (let i = 0; i < (e.hits ?? 1); i++) sim.hit(actor, t, hitOpts(e.mult + bonus, ability, e.type, e.elem))
        break
      }
      case 'blast': {
        const t = targets[0]
        if (!t) break
        sim.hitBlast(actor, t, hitOpts(e.mult, ability, e.type, e.elem), hitOpts(e.adjMult, ability, e.type, e.elem))
        break
      }
      case 'aoe':
        sim.hitAoe(actor, hitOpts(e.mult, ability, e.type, e.elem))
        break
      case 'bounce': {
        const hits = e.hitsFromBuff
          ? (actor.buffs.find(b => b.id === e.hitsFromBuff)?.stacks ?? 0)
          : e.hits
        if (e.dot) {
          for (let i = 0; i < hits; i++) {
            const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
            if (!pool.length) break
            const t = pool[sim.rngInt(pool.length)]!
            sim.hit(actor, t, hitOpts(e.mult, ability, e.type, e.elem))
            if (t.dead) continue
            const dot = e.dot
            if (rollsResist(sim, actor, t, dot.chance ?? 1, dot.kind)) continue
            const baseDmg = Math.max(0, Math.floor(sim.effAtk(actor) * (dot.mult ?? 0) + t.maxHp * (dot.fromMaxHp ?? 0)))
            sim.applyDot(t, { kind: dot.kind, elem: DOT_ELEM[dot.kind], turns: dot.turns ?? 2, baseDmg, stacks: dot.stacks ?? 1, sourceUnit: actor })
          }
        } else if (hits > 0) {
          sim.hitRandom(actor, hits, hitOpts(e.mult, ability, e.type, e.elem))
        }
        break
      }
      case 'atrophy': {
        if (e.ifBuff && !sim.hasBuff(actor, e.ifBuff)) break
        const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
        let victims: Unit[]
        if (e.to === 'all') victims = pool
        else if (e.to === 'random') {
          const remaining = [...pool]
          victims = []
          const picks = Math.min(e.hits ?? 1, remaining.length)
          for (let i = 0; i < picks; i++) {
            const picked = remaining.splice(sim.rngInt(remaining.length), 1)[0]
            if (picked) victims.push(picked)
          }
        } else victims = targets.filter(t => !t.dead)
        for (const t of victims) {
          if (t.dead) continue
          if (e.hpAbove !== undefined && t.hp <= t.maxHp * e.hpAbove) {
            if (e.fallbackMult !== undefined) sim.hit(actor, t, hitOpts(e.fallbackMult, ability, 'basic', e.elem))
            continue
          }
          const amount = Math.max(0, Math.floor(sim.effAtk(actor) * (e.mult ?? 0) + t.maxHp * (e.fromMaxHp ?? 0)))
          sim.atrophyDamage(actor, t, amount, { elem: e.elem, label: e.label ?? ability.name })
        }
        break
      }
      case 'corrosion': {
        const pool = e.to === 'all' ? sim.livingEnemiesOf(actor) : targets
        for (const t of pool) {
          if (t.dead) continue
          const before = hpBefore.get(t.id) ?? t.hp
          const loss = Math.max(0, before - t.hp)
          if (loss <= 0) continue
          if (rollsResist(sim, actor, t, e.chance ?? 1)) continue
          sim.applyCorrosion(actor, t, Math.floor(loss * e.hpRatio), ability.id, ability.name)
          hpBefore.delete(t.id)
        }
        break
      }
      case 'delay':
        for (const t of targets) sim.delay(t, e.pct)
        break
      case 'advanceSelf':
        sim.advance(actor, e.pct)
        break
      case 'advance':
        for (const t of e.to === 'targets' ? targets : sim.allies(actor.side).filter(u => !u.dead && (e.to !== 'alliesOther' || u.id !== actor.id))) sim.advance(t, e.pct)
        break
      case 'extraAction': {
        for (const t of recipients(sim, actor, e.to, targets)) {
          if (t.dead) continue
          if (e.buff) sim.addBuff(t, { ...e.buff, sourceId: actor.id })
          // 140401 "Dispels all debuffs on a friendly unit except Bronya" — the dispel and the
          // Extra Action must land on the SAME ally, so it rides this effect, not a second one.
          if (e.dispel) {
            const n = t.buffs.filter(b => isDebuff(b) && !b.unremovable).length
            for (let i = 0; i < n; i++) sim.dispel(t, actor)
          }
          sim.queueEnemyExtraAction(t)
        }
        break
      }
      case 'summon': {
        const alive = sim.allies(actor.side).filter(u => !u.dead)
        const room = Math.max(0, 5 - alive.length)
        const count = Math.min(e.count ?? 1, room)
        const wave = (actor as Unit & { wave?: number }).wave ?? 1
        for (let i = 0; i < count; i++) {
          const name = e.names.length === 1 ? e.names[0]! : e.names[sim.rngInt(e.names.length)]!
          const spec = enemyAtLevel(name, actor.base.level, 1, e.weaknesses)
          if (!spec) {
            sim.log(`${actor.name} fails to summon ${name} (no raw template)`, { type: 'NOTE' })
            continue
          }
          const display = e.display
            ? (count > 1 ? `${e.display} #${i + 1}` : e.display)
            : (count > 1 ? `${name} #${i + 1}` : name)
          const spawned = sim.addEnemy({ ...spec, name: display, wave, rank: spec.rank })
          sim.rt(spawned).ownerId = actor.id
          if (e.initialBuff) sim.addBuff(spawned, { ...e.initialBuff, mods: e.initialBuff.mods ?? [], sourceId: actor.id })
          sim.log(`${actor.name} summons ${display}`, {
            type: 'SUMMON_CREATED', source: actor.name, sourceId: actor.id,
            target: display, targetId: spawned.id,
            payload: { name: display, ownerId: actor.id, rank: spec.rank },
          })
        }
        break
      }
      case 'heal': {
        for (const t of recipients(sim, actor, e.to, targets)) {
          const basis = (e.of === 'actor' ? actor.maxHp : t.maxHp) * e.frac
          sim.heal(t, basis, actor)
        }
        break
      }
      case 'dot': {
        const elem = e.elem ?? DOT_ELEM[e.kind]
        for (const t of targets) {
          if (t.dead) continue
          if (rollsResist(sim, actor, t, e.chance ?? 1, e.kind)) { sim.log(`${t.name} resists ${e.kind}`); continue }
          const baseDmg = Math.max(0, Math.floor(sim.effAtk(actor) * (e.mult ?? 0) + t.maxHp * (e.fromMaxHp ?? 0)))
          sim.applyDot(t, { kind: e.kind, elem, turns: e.turns ?? 2, baseDmg, stacks: e.stacks ?? 1, sourceUnit: actor })
        }
        break
      }
      case 'buff':
        for (let i = 0; i < (e.buff.stacks ?? 1); i++) {
          for (const t of recipients(sim, actor, e.to, targets)) {
            if (t.dead) continue
            if (e.onlyName && t.name !== e.onlyName) continue
            sim.addBuff(t, { ...e.buff, stacks: 1, sourceId: actor.id, ...(e.toughnessImmune ? { toughnessImmune: true } : {}) })
          }
        }
        break
      case 'shield':
        for (const t of recipients(sim, actor, e.to, targets)) {
          if (t.dead) continue
          const amount = Math.round(typeof e.flat === 'function' ? e.flat(sim, actor, t) : (e.flat ?? t.maxHp * (e.frac ?? 0)))
          if (amount <= 0) continue
          const rt = enemyDefenseOf(t)
          rt.shield += amount
          sim.log(`${t.name} gains ${amount} Shield`, { type: 'SHIELD_APPLIED', source: t.name, target: t.name, sourceId: t.id, targetId: t.id, payload: { amount, id: 'enemy_shield', name: 'Defense Shield', remaining: rt.shield } })
        }
        break
      case 'barrier':
        for (const t of recipients(sim, actor, e.to, targets)) {
          if (t.dead || t.side !== 'enemy') continue
          sim.addBuff(t, { id: ENEMY_BARRIER_BUFF_ID, name: 'Barrier', mods: [], turns: Infinity, sourceId: actor.id, barrier: true })
        }
        break
      case 'control': {
        const kind = e.kind
        const elem = e.elem ?? (kind === 'Freeze' ? 'Ice' : kind === 'Imprisonment' ? 'Imaginary' : 'Quantum')
        for (const t of targets) {
          if (t.dead) continue
          if (e.noShield && t.buffs.some(b => (b.shield ?? 0) > 0)) continue
          if (rollsResist(sim, actor, t, e.chance ?? 1, kind === 'Outrage' ? undefined : kind)) { sim.log(`${t.name} resists ${kind}`); continue }
          // "Outrage": the unit keeps acting but attacks a random ally of its own side
          // (TurnManager charTurn). Not a DoT — a marker debuff with a turn count.
          if (kind === 'Outrage') {
            sim.addBuff(t, {
              id: 'outrage', name: 'Outrage', mods: [], turns: e.turns ?? 2, debuff: true, sourceId: actor.id,
            })
            sim.logger.emit({ type: 'CONTROL_APPLIED', source: actor.name, target: t.name, sourceId: actor.id, targetId: t.id, payload: { kind, turns: e.turns ?? 2 } })
            sim.log(`${t.name}: Outrage — will attack its own allies`)
            continue
          }
          const dot: DoT & { sourceUnit?: Unit } = {
            kind, elem, turns: e.turns ?? 1, sourceUnit: actor,
            // "Freeze the target (150% ATK Delayed DMG)": the frozen turn deals that damage once,
            // the same channel player freezes use (Gepard's technique).
            baseDmg: e.mult ? Math.round(eff(actor).atk * e.mult) : 0,
          }
          // Stack merge for Entanglement: raw caps at 5 stacks on ONE status; a second
          // application refreshes the turn and adds a stack instead of pushing a twin DoT.
          const ex = kind === 'Entanglement' ? t.dots.find(d => d.kind === 'Entanglement') : undefined
          if (ex) {
            ex.stacks = Math.min(5, (ex.stacks ?? 1) + 1)
            ex.turns = dot.turns
            if (dot.baseDmg > 0) ex.baseDmg = dot.baseDmg
          } else sim.applyDot(t, dot)
          // mirror the Weakness-Break application of the same DoT-kinds (BreakResolver §18)
          if (kind === 'Imprisonment') {
            sim.delay(t, 0.30)
            sim.addBuff(t, { id: 'imprisonSpd', name: 'Imprisoned SPD-10%', mods: [{ stat: 'spdDown', value: 0.1 }], sourceId: actor.id })
          } else if (kind === 'Entanglement') {
            sim.delay(t, e.delayPct ?? 0.20)
          }
        }
        break
      }
      case 'debuff':
        for (const t of (e.to === 'playerTeam'
          ? sim.allies(actor.side === 'ally' ? 'enemy' : 'ally').filter(u => u.kind === 'char')
          : targets)) {
          if (t.dead) continue
          sim.applyDebuff(actor, t, e.chance ?? 1, () => sim.addBuff(t, { ...e.buff, sourceId: actor.id, debuff: true }), e.buff.name)
        }
        break
      case 'alienDream':
        for (const t of targets) {
          if (t.dead) continue
          applyAlienDream(sim, actor, t, { ...e, abilityId: ability.id, abilityName: ability.name })
        }
        break
      case 'counter':
        enterEnemyCounter(actor, { ability: e.ability, exit: e.exit ?? 'once' })
        sim.log(`${actor.name} enters a Counter state — the next single-target attack is countered (${e.ability.name})`)
        break
      case 'sp':
        if (e.delta < 0) sim.drainSp(-e.delta)
        else sim.gainSp(e.delta)
        break
      case 'dispelSelf':
        sim.removeBuff(actor, e.id)
        sim.log(`${actor.name} sheds its Overloaded state (${e.id})`, { type: 'NOTE' })
        break
      case 'countdown': {
        spawnEnemyCountdown(sim, actor, e.name, e.spd, e.firstAdvancePct ?? 0)
        break
      }
      case 'consumeAlly': {
        const victim = sim.allies(actor.side).find(u => !u.dead && u.id !== actor.id &&
          (u.name === e.name || u.name.startsWith(`${e.name} #`)))
        if (!victim) break
        sim.unregisterUnit(victim.id)
        sim.log(`${actor.name} devours ${victim.name}`, {
          type: 'SUMMON_DESPAWNED', source: actor.name, sourceId: actor.id,
          target: victim.name, targetId: victim.id, payload: { kind: 'summon', consumed: true, consumedBy: actor.id },
        })
        break
      }
      case 'dispelAllies': {
        for (const a of sim.allies(actor.side)) {
          if (a.dead || a.id === actor.id) continue
          const ids = e.id ? [e.id] : a.buffs.filter(isDebuff).map(b => b.id)
          for (const id of ids) if (a.buffs.some(b => b.id === id)) sim.dispel(a, actor)
        }
        break
      }
      case 'hpCount': {
        const recipients = e.to === 'all'
          ? sim.units().filter(u => !u.dead && u.kind !== 'timer')
          : e.to === 'self' ? [actor] : targets.filter(t => !t.dead)
        for (const t of recipients) {
          t.hpCount = e.stacks
          sim.logger.emit({ type: 'STAT_CHANGED', source: actor.name, target: t.name, sourceId: actor.id, targetId: t.id, payload: { stat: 'hpCount', value: t.hpCount, action: 'applied' } })
          sim.log(`${actor.name}: ${t.name} gains HP Count (${t.hpCount})`)
        }
        break
      }
      case 'overloadable': {
        const recipients = e.to === 'all'
          ? sim.units().filter(u => !u.dead && u.kind !== 'timer')
          : e.to === 'self' ? [actor] : targets.filter(t => !t.dead)
        for (const t of recipients) {
          if (t.dead) continue
          t.overload = t.overload ?? 0
          sim.addBuff(t, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: actor.id })
          sim.logger.emit({ type: 'STAT_CHANGED', source: actor.name, target: t.name, sourceId: actor.id, targetId: t.id, payload: { stat: 'overloadable', value: t.overload, action: 'applied' } })
          sim.log(`${actor.name}: ${t.name} becomes Overloadable (HP cannot drop below 1)`)
        }
        break
      }
      case 'allyEnergyPct': {
        const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
        if (!chars.length) break
        const t = sim.rngPick(chars)
        sim.gainEnergy(t, t.maxEnergy * e.pct)
        sim.log(`${actor.name} regenerates ${Math.round(e.pct * 100)}% Energy for ${t.name}`)
        break
      }
      case 'drainEnergyPct':
        for (const t of targets) {
          if (t.dead) continue
          sim.loseEnergy(t, t.maxEnergy * e.pct)
          sim.log(`${actor.name} drains ${Math.round(e.pct * 100)}% Energy from ${t.name}`)
        }
        break
      case 'drainEnergyFlat':
        for (const t of targets) {
          if (t.dead) continue
          sim.loseEnergy(t, e.amount)
          sim.log(`${actor.name} drains ${e.amount} Energy from ${t.name}`)
        }
        break
      case 'guard': {
        const rt = enemyDefenseOf(actor)
        rt.defense = { ...rt.defense, controlImmune: e.controlImmune ?? false, toughnessImmune: e.toughnessImmune ?? false }
        sim.log(`${actor.name} ${e.toughnessImmune ? 'raises' : 'lowers'} a protective field`)
        break
      }
      case 'lockon': {
        const foes = sim.livingEnemiesOf(actor).filter(u => u.kind === 'char' && !u.dead)
        if (!foes.length) break
        const pinned = sim.rngPick(foes)
        const turns = e.turns ?? 4
        const vuln = e.vuln ?? 0.1
        sim.applyDebuff(actor, pinned, e.chance ?? 1, () => {
          sim.addBuff(pinned, { id: ENEMY_LOCK, name: 'Nihility Lock-On (DMG taken up)', mods: [{ stat: 'vulnAll', value: vuln }], turns, sourceId: actor.id, debuff: true })
          for (const atk of sim.units()) {
            if (atk.dead || atk.side !== actor.side) continue
            if (e.selfOnly && atk.id !== actor.id) continue
            sim.addTargetOverride(atk, pinned, turns)
          }
          sim.log(`${actor.name} locks onto ${pinned.name} — all enemy attacks target them (Vuln +${Math.round(vuln * 100)}%)`)
        }, 'Nihility\'s Command')
        break
      }
      case 'taunt': {
        const turns = e.turns ?? 2
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          if (rollsResist(sim, actor, t, e.chance ?? 1, 'Control')) continue
          sim.addTargetOverride(t, actor, turns)
        }
        sim.log(`${actor.name} taunts all targets (${turns} turn(s))`)
        break
      }
      case 'support': {
        const target = recipients(sim, actor, e.to ?? 'allyRandomOther', targets)[0]
        if (!target) break
        sim.rt(actor).supportTargetId = target.id
        sim.log(`${actor.name} provides Covering Support to ${target.name}`)
        break
      }
      case 'selfDestruct':
        if (!actor.dead) sim.kill(actor, actor)
        break
      case 'oneOf':
        if (e.effects.length) executeEnemyAbility(sim, actor, { ...ability, effects: [e.effects[sim.rngInt(e.effects.length)]] }, targets)
        break
    }
  }
}

/** §61 — the single engine-level counter trigger, wired once in DamagePipeline after a hit. The
 *  gate mirrors canon: only a *single-target* ally attack on the countering enemy fires, once per
 *  attack (`attackSeq`, §5 — a multi-digit split is one attack), and the counter casts its ability
 *  at the attacker immediately. Exit rule: 'once' clears after firing; 'manual' persists. */
export function fireEnemyCounter(sim: SimApi, actor: Unit, attacker: Unit): void {
  const def = enemyCounterOf(actor)
  if (!def || attacker.dead || actor.dead) return
  const seq = sim.attackNo()
  if (counterFiredSeq(actor) === seq) return
  markCounterFired(actor, seq)
  sim.log(`◆ ${actor.name} Counter state triggers — casts ${def.ability.name} on ${attacker.name}`)
  executeEnemyAbility(sim, actor, def.ability, [attacker])
  if (def.exit === 'once') resetEnemyCounter(actor)
}

function hitOpts(mult: number, ability: EnemyAbilityDefinition, type?: DmgType, elem?: Elem) {
  return { type: type ?? 'basic', mult, scaleStat: 'atk' as const, elem, canCrit: false, label: ability.name }
}

/** effects that act on the actor's own side rather than the resolved enemy targets */
const DOT_ELEM: Record<'Burn' | 'Bleed' | 'Shock' | 'WindShear', Elem> = {
  Burn: 'Fire', Bleed: 'Physical', Shock: 'Lightning', WindShear: 'Wind',
}

/** §62 Lock-On debuff id (Voidranger: Distorter + the `lockon` op) — vuln mark that also pins every
 *  attacker's forced target. Shared so kits/tests can reference it without magic strings. */
export const ENEMY_LOCK = 'enemy_lockon'

function recipients(sim: SimApi, actor: Unit, to: 'self' | 'allies' | 'alliesOther' | 'targets' | 'allyRandom' | 'allyRandomOther' = 'self', targets: Unit[] = []): Unit[] {
  if (to === 'allies') return sim.allies(actor.side).filter(u => !u.dead)
  if (to === 'alliesOther') return sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id)
  if (to === 'allyRandom') {
    const alive = sim.allies(actor.side).filter(u => !u.dead)
    return alive.length ? [sim.rngPick(alive)] : []
  }
  if (to === 'allyRandomOther') {
    const alive = sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id)
    return alive.length ? [sim.rngPick(alive)] : []
  }
  if (to === 'targets') return targets.filter(u => !u.dead)
  return [actor]
}
