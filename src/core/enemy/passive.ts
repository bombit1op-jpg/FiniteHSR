import type { AbilityType, Elem, Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { HitFact } from '../combat/CombatFacts'
import { enemyAtLevel } from './level'
import { gloryStacks } from '../combat/Glory'
import { enemyDefenseOf } from './defense'

/** §57 — optional per-enemy reaction hooks, attached to an `EnemyBehavior`.
 *
 *  The enemy engine had no seam for "this enemy reacts when attacked / at its turn boundary":
 *  `EnemyEffect` ops are active on the enemy's own turn only, and `EnemyDefenseState` is a static
 *  profile. War Armor (a Titankin status shared by many bosses) needs both, so this is the minimal
 *  declarative hook set — a status is authored data, never an `if (name === ...)`.
 *
 *  All hooks fire through the one shared pipeline (never a private damage formula):
 *    - `onSpawn`   once per unit, after the wave is built (arming / opening state).
 *    - `onHitTaken` once per (attack, target), from `DamagePipeline.hitPost` — the same window the
 *      enemy Counter reacts in. Attacker is the other side's unit.
 *    - `onTurnStart` once at the start of this unit's own turn, from `TurnManager.enemyTurn`
 *      (before the behavior runs) — the recurring self-maintenance window (Abundance Lotus "Mend").
 *    - `onTurnEnd` once at the end of this unit's own turn, from `TurnManager.enemyTurn`.
 *    - `onKilled`  once when the unit is knocked down, from `Lifecycle.kill` — the "on receiving a
 *      killing blow" window (death-rattle effects: Automaton Spider's Chains of Destruction, Mara
 *      Rejuvenate, Golden Hound's Rebound Roar). Killer is the unit whose hit emptied HP.
 *    - `onBreak`   once when the unit's Weakness breaks, from `BreakResolver.fullBreak` — the
 *      "on receiving Weakness Break" window (Safeguard's intact→broken transition).
 *    - `onRecover` once when the unit recovers from Weakness Break, from `BreakResolver.refillToughness`
 *      (Safeguard's broken→intact restoration).
 */
export interface EnemyPassive {
  onSpawn?(sim: SimApi, self: Unit): void
  /** after BATTLE_START AV seeding (action advances that must act before the first normal turn) */
  onBattleStart?(sim: SimApi, self: Unit): void
  onHitTaken?(sim: SimApi, self: Unit, attacker: Unit, ability?: AbilityType, hit?: HitFact): void
  /** a friendly (same-side) unit took a hit (after DamagePipeline applies HP loss). */
  onAllyHitTaken?(sim: SimApi, self: Unit, ally: Unit, attacker: Unit, ability?: AbilityType, hit?: HitFact): void
  /** a DoT just ticked on this unit (Beyond Overcooked's Stove Heating "attacked or takes DoT"). */
  onDotTaken?(sim: SimApi, self: Unit, attacker: Unit): void
  /** Aha Instant began (not Let There Be Laughter): Rocking Rebel reacts (Frenzy / interrupt Charge). */
  onAhaInstant?(sim: SimApi, self: Unit): void
  /** a living ALLY CHARACTER just resolved an ability of this pressed kind (Guardian Shadow's
   *  Disarm/Silent Ban: using Basic/Skill while banned is punished). */
  onPlayerAbility?(sim: SimApi, self: Unit, actor: Unit, kind: string): void
  /** a target just received an attack hit (any side, any source). Kafka "Cruelty" and Spectral
   *  Envoy's Reverberation follow-up both key off this window. */
  onTargetAttacked?(sim: SimApi, self: Unit, attacker: Unit, target: Unit, kind?: AbilityType, hit?: HitFact): void
  /** final multiplier on incoming damage from a specific attacker (The Giver "Bearing All Wounds"). */
  damageTakenMult?(sim: SimApi, self: Unit, attacker: Unit, kind?: string): number
  /** before this unit's authored ability resolves: may install a temporary self modifier for the
   *  imminent hit (Bomb en Masse "DMG +75% per absorbed stack"). */
  onBeforeAttack?(sim: SimApi, self: Unit, ability?: { id: string; name: string }): void
  /** after this unit's authored ability resolves (once per turn, with the resolved targets). */
  onAfterAttack?(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }): void
  /** after ANOTHER friendly enemy resolves an authored ability (Covering Support reactions). */
  onAllyAttack?(sim: SimApi, self: Unit, attacker: Unit, targets: Unit[], ability?: { id: string; name: string }): void
  onTurnStart?(sim: SimApi, self: Unit): void
  onTurnEnd?(sim: SimApi, self: Unit): void
  /** after ANY unit finished acting (ally/enemy/summon/timer). Use for "after a target's turn/action ends". */
  onAnyActionEnd?(sim: SimApi, self: Unit, actor: Unit): void
  onKilled?(sim: SimApi, self: Unit, killer: Unit): void
  /** another enemy went down while `self` is alive (escort-based targetability, Cirrus). */
  onAllyDeath?(sim: SimApi, self: Unit, dead: Unit, killer?: Unit): void
  /** a player character was knocked down (Black Tide Tide-Corrosion etc.). */
  onPlayerDeath?(sim: SimApi, self: Unit, dead: Unit): void
  /** once when this unit's Weakness is (first) Broken, from `BreakResolver.fullBreak` — the
   *  "on receiving Weakness Break" window (Safeguard's intact→broken transition). `elem` is the
   *  breaking element. Not fired for damage-only intermediate bars. */
  onBreak?(sim: SimApi, self: Unit, elem: Elem): void
  /** a non-final toughness bar/stack was depleted (not full Weakness Break). */
  onToughnessBarDepleted?(sim: SimApi, self: Unit, elem: Elem, barIndex: number, bars: number): void
  /** another enemy on the same side was Weakness Broken (The Past/Present/Show Impresario). */
  onAllyBreak?(sim: SimApi, self: Unit, ally: Unit, elem: Elem): void
  /** another enemy on the same side recovered from Weakness Break. */
  onAllyRecover?(sim: SimApi, self: Unit, ally: Unit): void
  /** once when this unit leaves Weakness Break, from `BreakResolver.refillToughness` — the
   *  "on recovering" window (Safeguard's broken→intact restoration). */
  onRecover?(sim: SimApi, self: Unit): void
}

/** The living units immediately next to `self` on its own side — the death-rattle "adjacent units"
 *  target (Automaton Spider "Chains of Destruction" hits its neighbours, not the whole team).
 *
 *  Authored decision (no coordinates exist in the enemy data): adjacency = order in the side's
 *  roster (spawn/formation order), matching the index±1 the existing random-splash already uses.
 *  `sim.units()` is the full roster, so the anchor keeps its slot even after it has died. */
export function adjacentFriendlyUnits(sim: SimApi, self: Unit): Unit[] {
  const side = sim.units().filter(u => u.side === self.side)
  const i = side.indexOf(self)
  if (i < 0) return []
  const out: Unit[] = []
  for (const j of [i - 1, i + 1]) {
    const u = side[j]
    if (u && !u.dead) out.push(u)
  }
  return out
}

/** §57 countdown-entity timer (Treasure Trotter family). The unit leaves the battle after `turns`
 *  of its OWN turns elapse (`sim.flee`, no kill rewards). The decrement lives in `onTurnStart`, so
 *  a Frozen trotter (turn skipped before `enemyTurn` runs) does not tick — freezing genuinely stops
 *  the escape, exactly the in-game counter. The final tick enters the "Run... Run!" panic (the unit
 *  still acts that turn — canon: it panics instead of attacking, so the authored ability must be a
 *  no-op) and the next one flees. */
export function fleeCountdown(turns: number, trotterPanic = false): EnemyPassive {
  const applyPanicGuard = (sim: SimApi, self: Unit): void => {
    if (!sim.hasBuff(self, 'trotter_panic_guard')) {
      sim.addBuff(self, { id: 'trotter_panic_guard', name: 'Run... Run!', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as any)
    }
    enemyDefenseOf(self).defense.controlImmune = true
  }
  return {
    onSpawn(sim, self) {
      sim.rt(self).fleeTurns = turns
      if (trotterPanic && turns <= 1) applyPanicGuard(sim, self)
      sim.log(`${self.name} is startled — will flee in ${Math.max(0, turns - 1)} turn${turns - 1 === 1 ? '' : 's'}`)
    },
    onTurnStart(sim, self) {
      const left = (sim.rt(self).fleeTurns as number | undefined) ?? turns
      if (left <= 1) {
        sim.flee(self)
        return
      }
      const next = left - 1
      sim.rt(self).fleeTurns = next
      if (trotterPanic && next === 1) applyPanicGuard(sim, self)
      if (trotterPanic) {
        sim.log(`${self.name} is panicking - will flee in ${next} turn${next === 1 ? '' : 's'} (${next > 1 ? 'S-S-S-Scared' : 'Run... Run!'} state)`)
      } else {
        sim.log(`${self.name} will flee in ${next} turn${next === 1 ? '' : 's'}`)
      }
    },
  }
}

/** War Armor (Polis Protector / Titankin): data from `docs/combat_mechanics/War Armor.md`.
 *  The unit starts with N stacks and takes −R DMG. Every time it is attacked it loses one stack;
 *  at 0 the armor SHATTERS — the unit takes S% of its Max HP as Imaginary damage, is delayed by D,
 *  and the attacker regenerates E% of its Max Energy. After shattering, each further attack deals
 *  B% of Max HP; the armor is restored to maximum at the end of the unit's own turn.
 *
 *  State is carried by buffs (no new runtime field): a stack-counter buff (`warArmor`, no mods) plus
 *  a one-stack mitigation buff (`warArmorMit`) — they are separate because `buffSum` multiplies a
 *  mod by its stack count, so a single 7-stack buff with a `mitigation` mod would give −70%.
 *
 *  Authored decisions (no canonical value, see TODO.md):
 *    - "per attack" = once per attack-target (`hitPost`), matching the Counter window; multi-digit
 *      hits drain one stack, not one per digit.
 *    - the N%/B% self-damage is applied as flat `true`-kind HP change (it is a %Max-HP figure, not
 *      an attack that should roll DEF/RES/crit), with its own NOTE for observability. */
export interface WarArmorOpts {
  stacks?: number
  dmgReduction?: number
  shatterPct?: number
  brokenPct?: number
  delayPct?: number
  energyPct?: number
}

const ARMOR = 'warArmor'
const MIT = 'warArmorMit'
const BROKEN = 'warArmorBroken'

export function warArmor(opt: WarArmorOpts = {}): EnemyPassive {
  const stacks = opt.stacks ?? 7
  const dmgReduction = opt.dmgReduction ?? 0.10
  const shatterPct = opt.shatterPct ?? 0.10
  const brokenPct = opt.brokenPct ?? 0.01
  const delayPct = opt.delayPct ?? 0.10
  const energyPct = opt.energyPct ?? 0.15

  const counter = (self: Unit) => self.buffs.find(b => b.id === ARMOR)

  const arm = (sim: SimApi, self: Unit): boolean => {
    if (counter(self)) return false
    sim.addBuff(self, { id: ARMOR, name: 'War Armor', mods: [], stacks, maxStacks: stacks, turns: Infinity, sourceId: self.id })
    if (!self.buffs.some(b => b.id === MIT)) {
      sim.addBuff(self, { id: MIT, name: `War Armor (DMG taken -${Math.round(dmgReduction * 100)}%)`, mods: [{ stat: 'mitigation', value: dmgReduction }], turns: Infinity, sourceId: self.id })
    }
    return true
  }

  const selfDamage = (sim: SimApi, self: Unit, pct: number, why: string): void => {
    const amt = Math.max(0, Math.floor(self.maxHp * pct))
    if (amt <= 0) return
    sim.hpDamage(self, amt, 'true', { floor: 0 })
    sim.log(`${self.name} takes ${amt} Imaginary DMG (${why})`)
    if (self.hp <= 0) sim.kill(self, self)
  }

  const shatter = (sim: SimApi, self: Unit, attacker: Unit): void => {
    sim.removeBuff(self, ARMOR)
    sim.removeBuff(self, MIT)
    if (!self.buffs.some(b => b.id === BROKEN)) sim.addBuff(self, { id: BROKEN, name: 'War Armor destroyed', mods: [], turns: Infinity, sourceId: self.id })
    sim.log(`${self.name} War Armor destroyed`)
    selfDamage(sim, self, shatterPct, 'War Armor destroyed')
    sim.delay(self, delayPct)
    if (attacker.kind === 'char' && attacker.maxEnergy > 0) sim.gainEnergy(attacker, attacker.maxEnergy * energyPct)
  }

  return {
    onSpawn(sim, self) { arm(sim, self) },
    onHitTaken(sim, self, attacker) {
      const c = counter(self)
      if (c) {
        const before = c.stacks ?? stacks
        c.stacks = before - 1
        sim.log(`${self.name} War Armor ${before} -> ${c.stacks}`, { type: 'STAT_CHANGED', target: self.name, targetId: self.id, payload: { stat: 'warArmor', before, after: c.stacks } })
        if (c.stacks <= 0) shatter(sim, self, attacker)
        return
      }
      if (self.buffs.some(b => b.id === BROKEN)) selfDamage(sim, self, brokenPct, 'War Armor destroyed')
    },
    onTurnEnd(sim, self) {
      if (self.buffs.some(b => b.id === BROKEN)) sim.removeBuff(self, BROKEN)
      if (arm(sim, self)) sim.log(`${self.name} War Armor restored`)
    },
  }
}

/** Safeguard (Planeshred Claws / Nebula Devourer / Worldpurge Tail / Memory Zone Meme "Heartbreaker" /
 *  "Shell of Faded Rage" talent): while NOT Weakness-Broken the unit takes −R DMG; the moment its
 *  Weakness breaks it is action-delayed and thereafter takes +V DMG. Modelled with the shared stat
 *  machinery only — a `mitigation` buff for the intact reduction, removed on break and replaced by a
 *  `vulnAll` buff (`routeEnemyDamage`/`mitigationMult` do the rest, no private damage path).
 *
 *  Authored decisions (see TODO.md): the raw text of the Wind trio omits the numbers, and Memory
 *  Zone Meme "Heartbreaker" states 60%/75%/50% — those are the defaults. The transition is
 *  once-per-Broken-state (guarded by the runtime flag) so a re-Break on an exo bar does not re-apply
 *  it; recovery clears the flag and restores the intact state for the next Break. */
export interface SafeguardOpts {
  reduction?: number
  delayPct?: number
  vuln?: number
}

const SAFEGUARD_MIT = 'safeguardMit'
const SAFEGUARD_BROKEN = 'safeguardBroken'

export function safeguard(opt: SafeguardOpts = {}): EnemyPassive {
  const reduction = opt.reduction ?? 0.60
  const delayPct = opt.delayPct ?? 0.75
  const vuln = opt.vuln ?? 0.50
  return {
    onSpawn(sim, self) {
      sim.addBuff(self, { id: SAFEGUARD_MIT, name: `Safeguard (DMG taken -${Math.round(reduction * 100)}%)`, mods: [{ stat: 'mitigation', value: reduction }], turns: Infinity, sourceId: self.id })
      sim.log(`${self.name} enters the Safeguard state`)
    },
    onBreak(sim, self) {
      if (sim.rt(self).safeguardBroken) return
      sim.rt(self).safeguardBroken = true
      sim.removeBuff(self, SAFEGUARD_MIT)
      sim.addBuff(self, { id: SAFEGUARD_BROKEN, name: `Safeguard broken (DMG taken +${Math.round(vuln * 100)}%)`, mods: [{ stat: 'vulnAll', value: vuln }], turns: Infinity, sourceId: self.id })
      sim.delay(self, delayPct)
      sim.log(`${self.name} Safeguard shatters — delayed ${Math.round(delayPct * 100)}%, now takes +${Math.round(vuln * 100)}% DMG`)
    },
    onRecover(sim, self) {
      if (!sim.rt(self).safeguardBroken) return
      sim.rt(self).safeguardBroken = false
      sim.removeBuff(self, SAFEGUARD_BROKEN)
      sim.addBuff(self, { id: SAFEGUARD_MIT, name: `Safeguard (DMG taken -${Math.round(reduction * 100)}%)`, mods: [{ stat: 'mitigation', value: reduction }], turns: Infinity, sourceId: self.id })
      sim.log(`${self.name} recovers from Weakness Break — Safeguard restored`)
    },
  }
}

/** Moon Rage (Wolftrooper pack / Howling Casket / Borisin Warhead: Hoolay talent "Lupine Maw").
 *  All "Moon Rage-capable" allies share one Bloodlust counter: after a capable ally acts, every
 *  capable ally gains +1 Bloodlust. At the threshold (canon 6) the whole pack enters Moon Rage
 *  (SPD up); a countdown then dispels it pack-wide, as does an individual unit's Weakness Break.
 *  Modelled with the shared stat/buff machinery only — no private damage path.
 *
 *  Authored decisions (see TODO.md): the data omits the Moon Rage SPD value and the countdown's
 *  length → SPD +20% and a countdown at ~half the pack's SPD. The countdown is a real Action-Order
 *  timer: when its turn begins, Moon Rage is cleared across the pack. Bloodlust is fed only by
 *  capable allies' turns (a non-capable ally's attack does not count) and resets to 0 on rage. */
export interface MoonRageOpts {
  threshold?: number
  spdPct?: number
  /** SPD of the shared "Moon Rage" countdown entity. Canon: 105, lowered to 60 while a
   *  Howling Casket is on the field. The lowest value across the capable pack wins. */
  countdownSpd?: number
}

export const MOON_RAGE = 'moonRage'
const BLOODLUST = 'bloodlust'
const MOON_RAGE_CAPABLE = 'moonRageCapable'

/** Living units on `self`'s side that can enter Moon Rage (seeded by `onSpawn`). */
export function moonRageCapablePack(sim: SimApi, self: Unit): Unit[] {
  return sim.units().filter(u => u.side === self.side && !u.dead && sim.rt(u)[MOON_RAGE_CAPABLE] === true)
}

/** Enter Moon Rage for the whole capable pack and add the shared Action-Order countdown.
 *  Shared by the Bloodlust threshold and by Howling Casket "Moon Rage Mimicry" (an authored
 *  ability that enters the state directly, not through Bloodlust). Returns false when the pack
 *  is already raging (no duplicate countdown). */
export function enterMoonRage(sim: SimApi, self: Unit, opt: MoonRageOpts = {}): boolean {
  const spdPct = opt.spdPct ?? 0.20
  const pack = moonRageCapablePack(sim, self)
  if (!pack.length) return false
  if (pack.some(u => u.buffs.some(b => b.id === MOON_RAGE))) return false
  for (const u of pack) {
    sim.rt(u)[BLOODLUST] = 0
    sim.addBuff(u, { id: MOON_RAGE, name: 'Moon Rage', mods: [{ stat: 'spdPct', value: spdPct }], turns: Infinity, sourceId: u.id })
  }
  let countdownSpd = opt.countdownSpd ?? 105
  for (const u of pack) {
    const own = sim.rt(u).moonRageCountdownSpd as number | undefined
    if (own !== undefined) countdownSpd = Math.min(countdownSpd, own)
  }
  const seq = ((sim.rt(self).moonRageCountdowns as number) ?? 0) + 1
  sim.rt(self).moonRageCountdowns = seq
  const timer = sim.scheduleCountdown(self, {
    id: `moon_rage_${self.id}_${seq}`,
    name: 'Moon Rage',
    side: self.side,
    elem: self.elem,
    spd: countdownSpd,
    onEnd(s) {
      for (const u of s.units()) {
        if (u.dead || u.side !== self.side || s.rt(u)[MOON_RAGE_CAPABLE] !== true) continue
        if (u.buffs.some(b => b.id === MOON_RAGE)) s.removeBuff(u, MOON_RAGE)
        s.rt(u)[BLOODLUST] = 0
      }
      s.log('Moon Rage subsides across the pack (countdown)')
    },
  })
  timer.av = sim.baseAv(timer)
  // Raw (Hoolay): when Moon Rage state entered, Hoolay immediately takes action; Summon the Pack AV reset to base value.
  for (const u of pack) {
    if (u.name.startsWith('Borisin Warhead: Hoolay') && !u.dead) {
      sim.immediateAction(u)
    }
  }
  for (const t of sim.units()) {
    if (t.dead || t.side !== self.side || t.kind !== 'timer') continue
    if (t.name === 'Summon the Pack') {
      t.av = sim.baseAv(t)
    }
  }
  sim.log(`The pack enters Moon Rage (+${Math.round(spdPct * 100)}% SPD, countdown at ${countdownSpd} SPD)`)
  return true
}

export function moonRage(opt: MoonRageOpts = {}): EnemyPassive {
  const threshold = opt.threshold ?? 6

  return {
    onSpawn(sim, self) {
      // Joining a fight copies the pack's current Bloodlust (canon: the same number of stacks is
      // applied to a Moon-Rage-capable unit that enters the battle).
      const packMax = Math.max(0, ...sim.units()
        .filter(u => u !== self && u.side === self.side)
        .map(u => (sim.rt(u)[BLOODLUST] as number) ?? 0))
      sim.rt(self)[MOON_RAGE_CAPABLE] = true
      sim.rt(self)[BLOODLUST] = packMax
      if (opt.countdownSpd !== undefined) sim.rt(self).moonRageCountdownSpd = opt.countdownSpd
    },
    onAllyAttack(sim, self, _attacker) {
      // Raw: "After a friendly unit launches an attack, apply 1 stack of Bloodlust..."
      const pack = moonRageCapablePack(sim, self)
      if (!pack.length) return
      for (const u of pack) sim.rt(u)[BLOODLUST] = ((sim.rt(u)[BLOODLUST] as number) ?? 0) + 1
      const count = Math.max(0, ...pack.map(u => (sim.rt(u)[BLOODLUST] as number) ?? 0))
      if (count < threshold) return
      sim.log(`Bloodlust reaches ${threshold} — the pack enters Moon Rage`)
      enterMoonRage(sim, self, opt)
    },
    onBreak(sim, self) {
      if (!self.buffs.some(b => b.id === MOON_RAGE)) return
      sim.removeBuff(self, MOON_RAGE)
      sim.log(`${self.name}'s Moon Rage is dispelled by Weakness Break`)
    },
  }
}

/** Titanic Corpus (Savage God / The Giver family): the boss-side stack shield applied by
 *  "Calamity Eternal". It overrides War Armor while active and loses a number of stacks equal to
 *  the attacker's current "Glory" stacks on every attack. At 0 it shatters for 10% Max HP.
 *  The raw table publishes no stack count; 9 is authored from the War Armor 9-stack tier. */
const CORPUS = 'titanicCorpus'
export const TITANIC_CORPUS = CORPUS
const CORPUS_MIT = 'titanicCorpusMit'
const CORPUS_BROKEN = 'titanicCorpusBroken'

export function titanicCorpusActive(u: Unit): boolean {
  return u.buffs.some(b => b.id === CORPUS)
}

export function titanicCorpus(stacks = 9): EnemyPassive {
  const corpus = (self: Unit) => self.buffs.find(b => b.id === CORPUS)
  return {
    onHitTaken(sim, self, attacker) {
      const c = corpus(self)
      if (!c) return
      const g = gloryStacks(attacker)
      if (g <= 0) return
      const before = c.stacks ?? stacks
      c.stacks = Math.max(0, before - g)
      sim.logger.emit({ type: 'STAT_CHANGED', target: self.name, targetId: self.id, payload: { stat: 'titanicCorpus', before, after: c.stacks, glory: g } })
      sim.log(`${self.name}: Titanic Corpus ${before} → ${c.stacks} (Glory ${g})`)
      if (c.stacks > 0) return
      sim.removeBuff(self, CORPUS)
      sim.removeBuff(self, CORPUS_MIT)
      if (!self.buffs.some(b => b.id === CORPUS_BROKEN)) sim.addBuff(self, { id: CORPUS_BROKEN, name: 'Titanic Corpus destroyed', mods: [], turns: Infinity, sourceId: self.id })
      const amt = Math.max(0, Math.floor(self.maxHp * 0.10))
      if (amt > 0) {
        sim.hpDamage(self, amt, 'true', { floor: 0 })
        sim.log(`${self.name} takes ${amt} Imaginary DMG (Titanic Corpus destroyed)`)
        if (self.hp <= 0) sim.kill(self, self)
      }
    },
  }
}

/** Replace War Armor with Titanic Corpus (the raw note: Corpus overrides War Armor). */
export function switchToTitanicCorpus(sim: SimApi, self: Unit, stacks = 9): void {
  sim.removeBuff(self, ARMOR)
  sim.removeBuff(self, MIT)
  sim.removeBuff(self, CORPUS_BROKEN)
  if (!self.buffs.some(b => b.id === CORPUS)) {
    sim.addBuff(self, { id: CORPUS, name: 'Titanic Corpus', mods: [], stacks, maxStacks: stacks, turns: Infinity, sourceId: self.id })
    sim.addBuff(self, { id: CORPUS_MIT, name: 'Titanic Corpus (DMG taken -10%)', mods: [{ stat: 'mitigation', value: 0.10 }], turns: Infinity, sourceId: self.id })
  }
  sim.log(`${self.name}: Titanic Corpus active (${stacks} stacks) — War Armor overridden`)
}

export function resetTitanicCorpus(sim: SimApi, self: Unit, stacks = 9): void {
  sim.removeBuff(self, CORPUS_BROKEN)
  if (!self.buffs.some(b => b.id === CORPUS)) {
    sim.addBuff(self, { id: CORPUS, name: 'Titanic Corpus', mods: [], stacks, maxStacks: stacks, turns: Infinity, sourceId: self.id })
    sim.addBuff(self, { id: CORPUS_MIT, name: 'Titanic Corpus (DMG taken -10%)', mods: [{ stat: 'mitigation', value: 0.10 }], turns: Infinity, sourceId: self.id })
  }
}

export interface MoonhowlOpts {
  /** Irate stacks needed for Lupine Chase (raw: 8 base, 10 Complete) */
  threshold?: number
  /** Toughness reduced when Irate hits 0 from player attacks (raw: 60 base, 40 Complete) */
  toughnessOnZero?: number
  /** Wolftroopers summoned per Summon the Pack action (fallback when phaseCounts is absent) */
  summonCount?: number
  /** Phase-dependent Wolftrooper counts by HP threshold (raw 1/2 base, 1/2/4 Complete) */
  phaseCounts?: number[]
  /** HP cutoffs for phaseCounts; defaults [0.5] for 2 counts, [2/3, 1/3] for 3 */
  phaseCuts?: number[]
}

/** Hoolay "To My Howls the Pack Obeys" + "Moonhowl Lupus".
 *
 *  Summon the Pack is a real Action-Order countdown (raw fixed 105 SPD) that summons
 *  Sableclaw/Eclipse Wolftroopers and re-arms itself. While Hoolay is in Moon Rage, friendly
 *  attacks build "Irate" (his own attack adds 2, an ally's attack 1, incoming attacks remove 1);
 *  at the threshold he takes an immediate Extra Action for "Lupine Chase Calls Bloody Gleam"
 *  and Irate resets. The chase has no published damage value, so the Extra Action reuses his
 *  authored rotation.
 *
 *  Authored decisions: phase-dependent summon counts and the pack-countdown delay on Moon Rage
 *  entry are not modelled (single count per action, no delay). */
export function moonhowlLupus(opt: MoonhowlOpts = {}): EnemyPassive {
  const threshold = opt.threshold ?? 8
  const toughnessOnZero = opt.toughnessOnZero ?? 60
  const summonCount = opt.summonCount ?? 1
  const IRATE = 'irate'

  const rearm = (sim: SimApi, self: Unit): void => {
    const seq = (((sim.rt(self).packSeq as number) ?? 0) + 1)
    sim.rt(self).packSeq = seq
    sim.scheduleCountdown(self, {
      id: `pack_${self.id}_${seq}`,
      name: 'Summon the Pack',
      side: self.side,
      elem: self.elem,
      spd: 105,
      onEnd(s, owner) {
        if (owner.dead) return
        const wave = (owner as Unit & { wave?: number }).wave ?? 1
        const base = (sim.rt(owner).packSpawn as number) ?? 0
        let spawned = 0
        let count = summonCount
        if (opt.phaseCounts?.length) {
          const ratio = owner.hp / Math.max(1, owner.maxHp)
          const cuts = opt.phaseCuts ?? (opt.phaseCounts.length === 2 ? [0.5] : [2 / 3, 1 / 3])
          let phase = 0
          for (const c of cuts) if (ratio <= c) phase++
          count = opt.phaseCounts[Math.min(phase, opt.phaseCounts.length - 1)]!
        }
        for (let i = 0; i < count; i++) {
          const name = s.rng() < 0.5 ? 'Sableclaw Wolftrooper' : 'Eclipse Wolftrooper'
          const spec = enemyAtLevel(name, owner.base.level, 1)
          const troop = spec
            ? s.mechanics.spawnSummon(owner, { ...spec, name: `${name} #${base + i + 1}`, wave })
            : s.mechanics.spawnSummon(owner, { name: `${name} #${base + i + 1}`, hp: Math.round(owner.maxHp * 0.15), spd: 100, level: owner.base.level, toughness: 60, weaknesses: ['Physical'], atk: owner.base.atk, wave })
          if (i === 0) s.advance(troop, 0.85)
          else if (i === 1) s.advance(troop, 0.77)
          spawned++
        }
        sim.rt(owner).packSpawn = ((sim.rt(owner).packSpawn as number) ?? 0) + spawned
        rearm(s, owner)
      },
    })
  }

  const chase = (sim: SimApi, self: Unit): void => {
    const cur = (sim.rt(self)[IRATE] as number) ?? 0
    if (cur < threshold) return
    sim.rt(self)[IRATE] = 0
    sim.log(`${self.name}: Irate reaches ${threshold} — Lupine Chase Calls Bloody Gleam`)
    sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { stat: 'irate', value: 0, action: 'lupine_chase', name: 'Lupine Chase Calls Bloody Gleam', irate: cur } })
    sim.queueEnemyExtra(self)
  }

  return {
    onSpawn(sim, self) {
      sim.rt(self)[IRATE] = 3
      sim.rt(self).packSpawn = 0
      rearm(sim, self)
      sim.log(`${self.name}: Summon the Pack added to the Action Order (105 SPD); Irate 3/${threshold}`)
    },
    onAfterAttack(sim, self) {
      if (!self.buffs.some(b => b.id === MOON_RAGE)) return
      sim.rt(self)[IRATE] = ((sim.rt(self)[IRATE] as number) ?? 0) + 2
      chase(sim, self)
    },
    onAllyAttack(sim, self) {
      if (!self.buffs.some(b => b.id === MOON_RAGE)) return
      sim.rt(self)[IRATE] = ((sim.rt(self)[IRATE] as number) ?? 0) + 1
      chase(sim, self)
    },
    onHitTaken(sim, self, attacker) {
      if (!self.buffs.some(b => b.id === MOON_RAGE)) return
      if (attacker.side !== 'ally' || attacker.kind !== 'char') return
      const cur = (sim.rt(self)[IRATE] as number) ?? 0
      if (cur <= 0) return
      const next = cur - 1
      sim.rt(self)[IRATE] = next
      sim.log(`${self.name}: Irate ${cur} -> ${next}`)
      if (next <= 0) {
        // Raw: when Irate reduced to 0 by player attacks, reduce Hoolay Toughness by 60/40 (base/Complete) and reset Irate to 4.
        // JP raw also states slight action delay on Irate depletion; 10% is a small heuristic.
        sim.rt(self)[IRATE] = 4
        if ((self.maxToughness ?? 0) > 0 && !self.broken) {
          sim.applyToughness(attacker, self, (attacker.elem ?? 'Physical') as any, toughnessOnZero, 0, 1)
        }
        sim.delay(self, 0.10)
        sim.log(`${self.name}: Irate depleted by player attack — Toughness -${toughnessOnZero}, action delay, Irate reset to 4`)
      }
    },
  }
}

export interface SanctionSummonOpts {
  threshold?: number
  summonName?: string
  count?: number
  weaknesses?: Elem[]
}

export function sanctionSummon(opt: SanctionSummonOpts = {}): EnemyPassive {
  const threshold = opt.threshold ?? 3
  const summonName = opt.summonName ?? 'Entranced Ingenium: Illumination Dragonfish'
  const count = opt.count ?? 2
  const control = new Set(['Freeze', 'Imprisonment', 'Entanglement'])
  return {
    onSpawn(sim, self) {
      sim.rt(self).sanctionStacks = 0
      sim.rt(self).sanctionSummoned = 0
    },
    onHitTaken(sim, self, attacker, ability) {
      if (attacker.side !== 'ally' || (ability !== 'skill' && ability !== 'ult')) return
      if (self.dead || self.broken || self.dots.some(d => control.has(d.kind))) return
      const before = (sim.rt(self).sanctionStacks as number) ?? 0
      if (before >= threshold) return
      const after = before + 1
      sim.rt(self).sanctionStacks = after
      sim.log(`${self.name} Sanction Rate +${Math.round(100 / threshold)}% (${after}/${threshold})`, {
        type: 'STAT_CHANGED', target: self.name, targetId: self.id,
        payload: { stat: 'sanctionRate', before, after },
      })
      if (after < threshold) return
      sim.rt(self).sanctionStacks = 0
      sim.addBuff(self, { id: 'gatekeeper_sanction', name: 'Sanction Mode', mods: [], turns: Infinity, sourceId: self.id })
      sim.advance(self, 1)
      const wave = (self as Unit & { wave?: number }).wave ?? 1
      // HSR caps the enemy field at 5: never exceed it and never duplicate the two
      // Illumination Dragonfish that are already alive. Summon names keep a stable
      // sequence so repeated procs do not create three "#1/#2" pairs.
      // `livingEnemiesOf(self)` flips to the caster's opposite side; for an enemy self we
      // need the enemy roster directly.
      const alive = sim.allies('enemy').filter(u => !u.dead)
      const room = Math.max(0, 5 - alive.length)
      const rtSelf = sim.rt(self)
      // The Talent summons its two Dragonfish once; later procs must not re-add them
      // (and the 5-unit field cap still applies if the encounter already has 4+ units).
      const summoned = (rtSelf.sanctionSummoned as number) ?? 0
      const toSpawn = Math.max(0, Math.min(count - summoned, room))
      let seq = (rtSelf.sanctionSummonSeq as number) ?? 0
      for (let i = 0; i < toSpawn; i++) {
        seq++
        const spec = enemyAtLevel(summonName, self.base.level, 1, opt.weaknesses)
        if (spec) sim.mechanics.spawnSummon(self, { ...spec, name: `${summonName} #${seq}`, wave })
        else sim.mechanics.spawnSummon(self, {
          name: `${summonName} #${seq}`, hp: Math.round(self.maxHp * 0.25), spd: self.base.spd,
          level: self.base.level, toughness: 30, weaknesses: opt.weaknesses ?? ['Physical'],
          atk: self.base.atk, wave,
        })
      }
      rtSelf.sanctionSummonSeq = seq
      rtSelf.sanctionSummoned = summoned + toSpawn
    },
  }
}
