import { PatternAI, PrefixPatternAI, sequenceAI, type EnemyBehavior } from './ai'
import { warArmor, safeguard, moonRage, enterMoonRage, MOON_RAGE, titanicCorpus, switchToTitanicCorpus, resetTitanicCorpus, titanicCorpusActive, moonhowlLupus } from './passive'
import { BANACADEMIC_CLASSROOM, BANACADEMIC_OFFCLASS, banacademicDisrupt } from './mob-profiles'
import type { EnemyEffect } from './ability'
import type { EnemyPassive } from './passive'
import { enemyAtLevel } from './level'
import { enemyDefenseOf } from './defense'
import { applyRevel, applyBlackTideFever, REVEL_IN_DESTRUCTION } from '../combat/BlackTide'
import { applyGlory } from '../combat/Glory'
import { applyAlienDream, ALIEN_DREAM_NO_WAKE } from '../effects/AlienDream'
import { CORROSION_ID, corrosionAmount } from '../effects/Corrosion'
import { eff } from '../combat/StatResolver'
import { isCrowdControlled } from '../combat/Control'
import { hitFactAmount } from '../combat/CombatFacts'
import type { Elem, Unit, AbilityType } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { EnemyStateMachineDefinition } from './state'

/** Summon up to four Echoes of Faded Dreams and route all damage taken by them to `owner`. */
function spawnDreamEchoes(sim: SimApi, owner: Unit): Unit[] {
  const have = sim.allies(owner.side).filter(u => !u.dead && u.name.startsWith('Echo of Faded Dreams')).length
  const out: Unit[] = []
  for (let i = have; i < 4; i++) {
    const spec = enemyAtLevel('Echo of Faded Dreams', owner.base.level, 1)
    if (!spec) break
    // Authored: Echoes act after the boss (their raw speed is not published; cap at 90 SPD so
    // they do not pre-empt the boss's opening action in short verification probes).
    out.push(sim.mechanics.spawnSummon(owner, { ...spec, name: 'Echo of Faded Dreams', spd: Math.min(spec.spd, 90), wave: (owner as Unit & { wave?: number }).wave ?? 1 }))
  }
  for (const e of sim.allies(owner.side)) {
    if (e.dead || !e.name.startsWith('Echo of Faded Dreams')) continue
    const rt = enemyDefenseOf(e)
    if (!rt.links.some(l => l.target === owner.id && l.damageRouting === 'redirect_to')) {
      rt.links.push({ relationship: 'DAMAGE_REDIRECT', target: owner.id, damageRouting: 'redirect_to' })
    }
  }
  return out
}

/** Asat Pramad faces (Formation / Decay / Existence): shared dice, Meme'd, countdown and ally economy. */
function asatPramadBehavior(prefix: string, face: 'formation' | 'decay' | 'existence'): EnemyBehavior {
  const p = prefix
  const isFormation = face === 'formation'
  const isExistence = face === 'existence'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${p}_farce`, name: 'Existential Farce', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
    { id: `${p}_gaze`, name: 'Mocked Gaze', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
    { id: `${p}_meme`, name: 'Meme Setup', targetRule: 'self', effects: [] },
    { id: `${p}_carnival`, name: 'Meme Carnival', targetRule: 'aoe', effects: [] },
    { id: `${p}_gambit`, name: 'Gambit of Converging Fates', targetRule: 'self', effects: [] },
    { id: `${p}_may`, name: 'May This Journey Lead You to Destruction', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.6, elem: 'Quantum' }] },
    { id: `${p}_let`, name: 'Let Elation Hang in Silence', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.6, elem: 'Quantum' }] },
    { id: `${p}_nihility`, name: "Nihility's Joy", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
    { id: `${p}_triple`, name: 'Triple Contempt', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }] },
    { id: `${p}_warmup`, name: 'Warm-Up Act', targetRule: 'self', effects: [] },
    { id: `${p}_threeface`, name: 'Three-Faced Incarnation', targetRule: 'self', effects: [] },
    { id: `${p}_jokes`, name: 'Jokes From Hell', targetRule: 'self', effects: [] },
    { id: `${p}_threeasone`, name: 'Three Faces as One', targetRule: 'self', effects: [] },
  ]
  if (!isExistence) {
    abilities.splice(9, 0, { id: `${p}_ballgame`, name: 'Board-Clearing Ball Game', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] })
  }
  const liveChars = (sim: SimApi, self: Unit): Unit[] =>
    sim.allies(self.side === 'enemy' ? 'ally' : 'enemy').filter(u => !u.dead && u.kind === 'char')
  const syncFaceTargetable = (sim: SimApi, self: Unit): void => {
    const others = sim.allies(self.side).filter(u => u.id !== self.id && u.name.startsWith('Lord of Saṃvartasthāyi, Asat Pramad'))
    const hidden = others.length > 0 && face !== 'decay'
    if (hidden && !self.untargetable) {
      self.untargetable = true
      sim.log(`${self.name}: Three Faces as One — Formation/Existence face cannot be targeted`)
    } else if (!hidden && self.untargetable) {
      self.untargetable = false
      sim.log(`${self.name}: Three Faces as One — face becomes targetable`)
    }
  }
  const compList = (sim: SimApi, self: Unit): Unit[] => sim.allies(self.side).filter(u => !u.dead)
  const detonateMeme = (sim: SimApi, self: Unit): void => {
    for (const t of liveChars(sim, self)) {
      const b = t.buffs.find(x => x.id === 'memed')
      const stacks = b?.stacks ?? 0
      if (!b || stacks <= 0) continue
      sim.hit(self, t, { type: 'skill', mult: 5.6 * stacks, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Meme Carnival' })
      sim.removeBuff(t, 'memed')
    }
    sim.log(`${self.name}: Meme Carnival detonates all Meme'd stacks`)
  }
  const gambitEffects = ['immediate', 'aha', 'restore', 'barrier', 'shield', 'delay', 'damage', 'taunt', 'dispel', 'dot', 'detonate'] as const
  type GambitEffect = typeof gambitEffects[number]
  const gambit = (sim: SimApi, self: Unit): void => {
    const pool = [...gambitEffects]
    const rolled: GambitEffect[] = []
    for (let i = 0; i < 3 && pool.length; i++) rolled.push(pool.splice(sim.rngInt(pool.length), 1)[0]!)
    const chosen = rolled[sim.rngInt(rolled.length)]!
    const rest = rolled.filter(e => e !== chosen)
    const apply = (units: Unit[], eff: GambitEffect): void => {
      for (const u of units) {
        if (u.dead) continue
        if (eff === 'immediate' || eff === 'aha') sim.advance(u, 1.0)
        else if (eff === 'restore') sim.heal(u, Math.max(1, Math.floor(u.maxHp * 0.10)), self)
        else if (eff === 'barrier') sim.addBuff(u, { id: 'asat_barrier', name: 'Barrier', mods: [], turns: 2, shield: Math.max(1, Math.floor(u.maxHp * 0.20)), sourceId: self.id } as never)
        else if (eff === 'shield') sim.addBuff(u, { id: 'asat_shield', name: 'Shield', mods: [], turns: 2, shield: Math.max(1, Math.floor(u.maxHp * 0.10)), sourceId: self.id } as never)
        else if (eff === 'delay') sim.delay(u, 0.50)
        else if (eff === 'damage') {
          sim.hit(self, u, { type: 'skill', mult: 1.0, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Gambit of Converging Fates' })
          if (!u.dead && sim.rng() < 0.50) sim.addBuff(u, { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 2, sourceId: self.id, debuff: true } as never)
        } else if (eff === 'taunt') sim.addBuff(u, { id: 'asat_taunt', name: 'Taunt', mods: [], turns: 1, sourceId: self.id } as never)
        else if (eff === 'dispel') { sim.dispel(u) }
        else if (eff === 'dot') sim.applyOrRefreshDot(u, { kind: 'Bleed', elem: 'Physical', turns: 2, baseDmg: Math.round(sim.effAtk(self) * 0.3), sourceUnit: self })
        else if (eff === 'detonate') {
          const dot = u.dots[0]
          if (dot) sim.triggerDot(u, dot, { frac: 1, label: 'Gambit of Converging Fates', activator: self })
        }
      }
    }
    apply(liveChars(sim, self), chosen)
    for (const eff of rest) apply(compList(sim, self), eff)
    sim.log(`${self.name}: Gambit of Converging Fates — rolled ${rolled.join('/')}; targets: ${chosen}; friendly: ${rest.join(', ')}`)
  }
  const seq = isFormation
    ? ['meme', 'farce', 'nihility', 'ballgame', 'triple', 'may', 'let', 'warmup']
    : isExistence
      ? ['gambit', 'farce', 'gaze', 'nihility', 'triple', 'may', 'let', 'warmup']
      : ['meme', 'gambit', 'farce', 'gaze', 'ballgame', 'nihility', 'triple', 'may', 'let', 'warmup']
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.asatForce as string | undefined
        if (forced) {
          r.asatForce = undefined
          const id = forced === 'carnival' ? `${p}_carnival` : forced
          return behavior.abilities.find(a => a.id === id)
        }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const choice = seq[idx % seq.length]!
        if (choice === 'gambit' && isFormation) return behavior.abilities.find(a => a.id === `${p}_farce`)
        return behavior.abilities.find(a => a.id === `${p}_${choice}`)
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.asatForce = undefined
        syncFaceTargetable(sim, self)
        // Jokes From Hell: The Game Is On countdown. On action it cleans CC/Break and uses May This
        // Journey Lead You to Destruction; Three Faces as One is the formation's shared-HP face.
        const armGame = (): void => {
          if (self.dead) return
          const seqNo = Number(rt.asatGameSeq ?? 0) + 1
          rt.asatGameSeq = seqNo
          sim.scheduleCountdown(self, {
            id: `at_game_${self.id}_${seqNo}`, name: 'The Game Is On', side: self.side, elem: self.elem, spd: 80,
            onEnd(sim2, owner) {
              if (owner.dead) return
              for (const b of [...owner.buffs]) if (b.debuff) sim2.dispel(owner, owner)
              if (owner.broken) sim2.restoreToughness(owner)
              sim2.hitAoe(owner, { type: 'skill', mult: 5.6, elem: 'Quantum', canCrit: false, toughDmg: 0, label: 'May This Journey Lead You to Destruction' })
              armGame()
            },
          })
        }
        armGame()
        // Warm-Up Act: Take the Stage countdown summons Comediologist.
        const armStage = (): void => {
          if (self.dead) return
          const seqNo = Number(rt.asatStageSeq ?? 0) + 1
          rt.asatStageSeq = seqNo
          sim.scheduleCountdown(self, {
            id: `at_stage_${self.id}_${seqNo}`, name: 'Take the Stage', side: self.side, elem: self.elem, spd: 100,
            onEnd(sim2, owner) {
              if (owner.dead) return
              const count = sim2.allies(owner.side).filter(u => !u.dead && u.name.startsWith('Comediologist')).length
              if (count < 2) {
                const spec = enemyAtLevel('Comediologist', owner.base.level, 1)
                if (spec) sim2.mechanics.spawnSummon(owner, { ...spec, name: 'Comediologist', wave: (owner as Unit & { wave?: number }).wave ?? 1 })
              }
              armStage()
            },
          })
        }
        armStage()
        sim.log(`${self.name}: Three-Faced Incarnation (${face}) — The Game Is On and Take the Stage added to the Action Order`)
      },
      onBattleStart(sim, self) {
        syncFaceTargetable(sim, self)
      },
      onTurnStart(sim, self) {
        syncFaceTargetable(sim, self)
      },
      onAllyDeath(sim, self, _dead) {
        syncFaceTargetable(sim, self)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        const pfx = `${p}_`
        if (ability.id === `${pfx}meme`) {
          const chars = liveChars(sim, self)
          for (let i = 0; i < 4 && chars.length; i++) {
            const t = chars[sim.rngInt(chars.length)]!
            sim.addBuff(t, { id: 'memed', name: "Meme'd", mods: [], turns: 3, stacks: 1, maxStacks: 4, sourceId: self.id, debuff: true } as never)
          }
          rt.asatForce = 'carnival'
          sim.log(`${self.name}: Meme Setup — 4 Meme'd stacks distributed; Meme Carnival next`)
          return
        }
        if (ability.id === `${pfx}carnival`) { detonateMeme(sim, self); return }
        if (ability.id === `${pfx}gambit`) { gambit(sim, self); return }
        if (ability.id === `${pfx}ballgame`) {
          const chars = liveChars(sim, self)
          if (chars.length) {
            const pick = chars[sim.rngInt(chars.length)]!
            sim.applyDebuff(self, pick, 0.6, () => sim.addBuff(pick, { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 2, debuff: true, sourceId: self.id } as never), 'Strong Reverberation')
          }
        }
      },
    },
  }
}

/** §54 — production enemy behaviors (authored data), keyed by the enemy's exact display name.
 *
 *  A behavior binds an ability set to an AI (§54) and, optionally, a phase machine (§56). The
 *  registry in `behaviors.ts` seeds from this map, so a real enemy behaves through the declarative
 *  pipeline with no test-side wiring. Values come from `hsr-data/enemies.json` (skills + notes):
 *  only mechanics the engine can express are modelled — anything left out is a known deviation
 *  recorded in `TODO.md`.
 *
 *  Dark Sun Gryphon (Elite, Wind, 160 Toughness):
 *    - Blacklight Emission — AoE, 300% ATK Wind (its sole immediate attack).
 *    - Carol of Heat Death — AoE, 450% ATK Wind, telegraphed by "Prophecy of the Eclipse"
 *      (modelled as the engine `cast` charge on this ability — the telegraph is a separate
 *      canon ability but the engine charges the released ability itself).
 *
 *  Known deviations (see TODO.md):
 *    - The "Corrosion" sub-effect (post-attack self HP-restore, 20% per target hit — mechanics doc
 *      `Corrosion.md`) is not modelled; only each ability's damage portion.
 *    - The opener is not fixed by the data; the rotation leads with Blacklight Emission (its only
 *      non-charged ability).
 *
 *  Aurumaton Spectral Envoy (Elite, Physical, 100 Toughness):
 *    - Adjudicate — Single Target, 300% ATK Physical.
 *    - Subdue — Single Target, 360% ATK Physical + 70% Base Chance Reverberation (2 Turns).
 *    - Revert Yin and Yang — AoE, 300% ATK Physical + 35% Base Chance Reverberation (2 Turns).
 *
 *  Known deviations (see TODO.md):
 *    - Reverberation is applied as a debuff marker only. Its canon follow-up — a Reverberated target
 *      that *receives an attack* enters Strong Reverberation (70% Action Delay, 1 Turn, cannot act)
 *      and loses Reverberation — is not modelled: the enemy op-set has no "on-target-attacked"
 *      reaction trigger.
 *    - Soul Warrant (Talent): lock-on to a Strong-Reverberated target and use "Heaven's Fall" next
 *      action — not modelled; "Heaven's Fall" is absent from the skill list (no damage value), and
 *      the lock-on trigger does not exist.
 *    - gameplayNotes subset targeting (attempt Reverberation on only 2, or 1, non-Reverberated
 *      targets) is not modelled — the debuff hits the ability's resolved target(s).
 *    - The rotation is not fixed by the data; the PatternAI order follows the skill declaration
 *      order.
 *
 *  Savage God, Mad King, Incarnation of Strife (Boss, Imaginary, 240 Toughness):
 *    - Two in-game phases, each with its own attack set (enemies.json lists the skills twice,
 *      once per phase). Phase 1: Lightning Spear 240% single, Hewing of the River of Souls 360%
 *      single, Unceasing Flames of War 280% AoE, Sky-Piercing Lance 120% Bounce ×5. Phase 2:
 *      Worldsplitting Spine 220%/180% Blast, Survivors Unto Dead Waters 400% single, Pyre of
 *      High Graves 320% AoE, Ruination of Night and Light 120% Bounce ×10 — all Imaginary.
 *    - The phase transition swaps the usable ability set through §56 `availableAbilities`.
 *
 *  Known deviations (see TODO.md):
 *    - The phase trigger is not published by any canonical source (local data has no phase field;
 *      the DBs list Phase 1/2 with identical stats). It is encoded as the universal HSR rule —
 *      the single HP pool falling below 50% — recorded as an authored decision.
 *    - The War Armor talent (Polis Protector) is modelled via the §57 `passive` (see `passive.ts`):
 *      7 stacks, −10% DMG taken, one stack lost per attack, shatter at 0 (10% Max HP Imaginary
 *      self-damage + 10% delay + 15% Max Energy to the attacker), +1% Max HP per further attack,
 *      restored to full at the end of the unit's own turn. "per attack" and the self-damage kind
 *      are authored decisions (see `passive.ts` / TODO.md).
 *    - Calamity Eternal / "Glory" / "Titanic Corpus" are not modelled — the enemy op-set has no
 *      glory-accumulation state and Valorous Death publishes no trigger or damage value.
 *    - "Calamity Eternal" — Valorous Death's trigger — has no skill entry or damage value anywhere
 *      in hsr-data/enemies.json; modelling it would require inventing numbers.
 *
 *  Daybreak Squadron (Elite quartet — Azurewing / Blazeweaver / Cinderborne / Dawnlance;
 *  Quantum / Fire / Physical / Imaginary, 120 Toughness): one template, four elements. Daybreak
 *  Blade 400% single, Daybreak Flywheel 600%+300% Blast, Daybreak Will raises "Daybreak Forcefield"
 *  (CC-immune + Toughness-unreducible, via the `guard` op) and gates the rotation to "Shadow Dance
 *  of the Daybreak Blade" 800% single, then Daybreak Dispersal tears the field down and
 *  self-inflicts "Disheartened" (DMG taken +30% via `vulnAll`, element RES −40% via `resRed:<elem>`,
 *  2 Turns).
 *
 *  Known deviations (see TODO.md):
 *    - The number of Shadow Dances before Daybreak Dispersal and the rotation order are not
 *      published by the data → authored (two dances, then Dispersal). "Daybreak Dispersal" is
 *      modelled as a self-debuff because the data assigns the Disheartened penalty to this unit
 *      itself.
 *
 *  Banacademic Office's Charmony BananAdvisor (Elite, Fire, 120 Toughness):
 *    - Runs the shared §54 Banacademic Classroom / Off-Class channel state machine (see the advisor
 *      mobs in `mob-profiles.ts`): in the Classroom state it uses "Physical Banashment! Take This!"
 *      (Blast Fire 260%/200% + 80% Burn 50% ATK ×3 Turns, Max 3 Stacks), in the Off-Class state
 *      "Monkey Yes! Holiday Activities!" (grants the player team ATK +10% ×2 Stacks, 2 Turns), and
 *      "Change Banasyllabus" returns Off → Classroom. "Disrupt Banasyllabus" (its `onHitTaken`) flips
 *      Classroom → Off-Class when attacked.
 *
 *  Known deviations (see TODO.md):
 *    - The "Teach Monkeys a Banalesson" Slow is applied as a 50% Base Chance −20% SPD (2 Turns)
 *      rider on the Classroom attack (a per-target `debuff` op), not a separate talent resolution.
 *    - "Tutoring" (which prevents the Classroom → Off-Class swap) and the state-change Energy gift
 *      are not modelled; the Burn rider lands only on the primary Blast target, not its neighbours.
 */
export const DAYBREAK_FORCEFIELD = 'daybreak_forcefield'
export const DAYBREAK_DISHEARTENED = 'daybreak_disheartened'

/** §54 — Daybreak Squadron template (see the header note). Shared by all four members; only the
 *  damage element differs. `Daybreak Will` raises the Forcefield marker buff and toggles this
 *  unit's `controlImmune`/`toughnessImmune` defense flags; while the field is up the rotation is
 *  gated (`require`) to Shadow Dance, then Dispersal clears the field and self-inflicts
 *  Disheartened. */
function daybreakSquadron(elem: Elem): EnemyBehavior {
  const behavior: EnemyBehavior = {
    abilities: [
      { id: 'daybreak_blade', name: 'Daybreak Blade', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem }] },
      { id: 'daybreak_flywheel', name: 'Daybreak Flywheel', targetRule: 'blast', effects: [{ op: 'blast', mult: 6.0, adjMult: 3.0, elem }] },
      {
        id: 'daybreak_will', name: 'Daybreak Will', targetRule: 'self', charges: 1,
        require: { noBuff: DAYBREAK_FORCEFIELD },
        effects: [
          { op: 'buff', buff: { id: DAYBREAK_FORCEFIELD, name: 'Daybreak Forcefield', mods: [] } },
          { op: 'guard', controlImmune: true, toughnessImmune: true },
        ],
      },
      {
        id: 'daybreak_shadow_dance', name: 'Shadow Dance of the Daybreak Blade', targetRule: 'single',
        require: { buff: DAYBREAK_FORCEFIELD },
        effects: [{ op: 'attack', mult: 8.0, elem }],
      },
      {
        id: 'daybreak_dispersal', name: 'Daybreak Dispersal', targetRule: 'self', charges: 1,
        require: { buff: DAYBREAK_FORCEFIELD },
        effects: [
          { op: 'dispelSelf', id: DAYBREAK_FORCEFIELD },
          { op: 'guard', controlImmune: false, toughnessImmune: false },
          {
            op: 'buff', to: 'self',
            buff: {
              id: DAYBREAK_DISHEARTENED, name: 'Disheartened', debuff: true, turns: 2,
              mods: [{ stat: 'vulnAll', value: 0.30 }, { stat: `resRed:${elem}`, value: 0.40 }],
            },
          },
        ],
      },
    ],
    ai: new PatternAI([
      'daybreak_will', 'daybreak_shadow_dance', 'daybreak_shadow_dance', 'daybreak_dispersal',
      'daybreak_blade', 'daybreak_flywheel',
    ]),
    passive: {
      onSpawn(sim, self) { sim.rt(self).daybreakHits = 0 },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'daybreak_will') sim.rt(self).daybreakHits = 0
      },
      onHitTaken(sim, self, attacker, _ability) {
        if (!self.buffs.some(b => b.id === DAYBREAK_FORCEFIELD)) return
        const rt = sim.rt(self) as Record<string, unknown>
        const hits = ((rt.daybreakHits as number) ?? 0) + 1
        rt.daybreakHits = hits
        if (hits >= 7) {
          rt.daybreakHits = 0
          const disp = sim.mechanics.behaviorOf(self)?.abilities.find(a => a.id === 'daybreak_dispersal')
          if (disp) sim.mechanics.executeAbility(self, disp, [])
          sim.log(`${self.name}: 7 attacks — Daybreak Dispersal`)
          return
        }
        if (attacker && attacker.elem === elem) {
          sim.advance(self, 1.0)
          sim.log(`${self.name}: hit by ${elem} — immediately acts`)
        }
        void _ability
      },
    },
  }
  return behavior
}

/** 140401-140405 Cocolia ability set, shared by the base boss and its Complete variant so the
 *  variant only adds data (Intensifying Cold) instead of duplicating the kit. Ids are prefixed per
 *  behavior so the inventory keeps globally unique ability rows. */
function cocoliaBossAbilities(prefix = 'cocolia', variant: 'base' | 'complete' | 'illusion' = 'base'): EnemyBehavior['abilities'] {
  const complete = variant === 'complete'
  const illusion = variant === 'illusion'
  const p = prefix
  const edgeNames = illusion ? ['Ice Edge (Illusion) (1)', 'Ice Edge (Illusion) (2)'] : ['Ice Edge (1)', 'Ice Edge (2)']
  const edgeDisplay = illusion ? 'Ice Edge (Illusion)' : 'Ice Edge'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${p}_chill`, name: 'Chill of Bone-Piercing Coagulation', targetRule: 'single', effects: [{ op: 'attack', mult: complete ? 2.25 : 3.0, elem: 'Ice' }] },
    { id: `${p}_omen`, name: 'Omen of Everlasting Freeze', targetRule: 'self', effects: [
      { op: 'summon', names: edgeNames, count: 2, display: edgeDisplay },
    ] },
    { id: `${p}_hoarfrost`, name: 'Hoarfrost of Eternal Isolation', targetRule: 'single', effects: [
      { op: 'attack', mult: 1.5, elem: 'Ice' },
      { op: 'control', kind: 'Freeze', chance: 1.0, turns: 1, mult: complete ? 1.125 : 1.5 },
    ] },
    { id: `${p}_wrath`, name: 'Wrath of Winterland Saints', targetRule: 'self', cast: 1, effects: [
      { op: 'buff', to: 'self', buff: { id: `${p}_wrath_buff`, name: 'Wrath of Winterland Saints', mods: [{ stat: 'dmgAll', value: complete ? 0.30 : 0.25 }], turns: 1 } },
    ] },
    { id: `${p}_punishment`, name: 'Punishment of Endless Winter', targetRule: 'aoe', effects: [{ op: 'aoe', mult: complete ? 3.75 : 5.0, elem: 'Ice' }] },
  ]
  if (complete || illusion) {
    abilities.push({
      id: `${p}_reverb`, name: 'Reverberating Ice', targetRule: 'single', effects: [
        { op: 'blast', mult: complete ? 3.75 : 2.0, adjMult: complete ? 1.5 : 1.0, elem: 'Ice' },
      ],
    })
  }
  return abilities
}

function cocoliaBossBehavior(variant: 'base' | 'complete' | 'illusion'): EnemyBehavior {
  const complete = variant === 'complete'
  const illusion = variant === 'illusion'
  const prefix = variant === 'base' ? 'cocolia' : complete ? 'cocoliaC' : 'cocoliaI'
  const seq = variant === 'base'
    ? ['cocolia_chill', 'cocolia_omen', 'cocolia_chill', 'cocolia_hoarfrost', 'cocolia_wrath', 'cocolia_punishment']
    : complete
      ? [`${prefix}_chill`, `${prefix}_omen`, `${prefix}_chill`, `${prefix}_omen`, `${prefix}_hoarfrost`, `${prefix}_reverb`, `${prefix}_wrath`, `${prefix}_punishment`]
      : [`${prefix}_chill`, `${prefix}_omen`, `${prefix}_hoarfrost`, `${prefix}_reverb`, `${prefix}_wrath`, `${prefix}_punishment`]
  const behavior: EnemyBehavior = {
    abilities: cocoliaBossAbilities(prefix, variant),
    ai: new PatternAI(seq),
  }
  if (complete || illusion) {
    const syncIntensifyingCold = (sim: SimApi, self: Unit) => {
      const frozen = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.dots.some(d => d.kind === 'Freeze')).length
      const value = 0.10 * frozen
      const id = `${prefix}_intensifying_cold`
      for (const u of sim.allies(self.side)) {
        if (u.dead) continue
        // Raw: "The unit and all summoned objects gain slightly increased DMG..."
        if (u.id === self.id) continue // self handled by dynamicModifiers
        if (u.side !== self.side) continue
        if (value <= 0) {
          if (u.buffs.some(b => b.id === id)) sim.removeBuff(u, id)
          continue
        }
        sim.addBuff(u, {
          id,
          name: 'Intensifying Cold',
          mods: [{ stat: 'dmgAll', value }],
          turns: Infinity,
          sourceId: self.id,
        })
      }
    }
    behavior.states = {
      initial: 'default',
      states: [{ id: 'default', name: 'Intensifying Cold' }],
      transitions: [],
      // Self buff kept dynamic; summoned objects synced via passive.
      dynamicModifiers: (sim) =>
        [{ stat: 'dmgAll', value: 0.10 * sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.dots.some(d => d.kind === 'Freeze')).length }],
    }
    behavior.passive = {
      onSpawn(sim, self) { syncIntensifyingCold(sim, self) },
      onTurnStart(sim, self) { syncIntensifyingCold(sim, self) },
      onAfterAttack(sim, self, targets, ability) {
        syncIntensifyingCold(sim, self)
        if (ability?.id !== `${prefix}_reverb`) return
        const primary = targets[0]
        if (!primary || primary.dead) return
        const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
        const idx = chars.findIndex(u => u.id === primary.id)
        const adjFrozen = [chars[idx - 1], chars[idx + 1]].filter((a): a is Unit => !!a && a.dots.some(d => d.kind === 'Freeze'))
        const wasFrozen = primary.dots.some(d => d.kind === 'Freeze')
        if (wasFrozen) {
          sim.removeDots(primary, d => d.kind === 'Freeze')
          sim.log(`${primary.name}: Reverberating Ice removes Freeze`)
        }
        const mult = complete ? 3.75 : 2.0
        const adj = complete ? 1.5 : 1.0
        for (const _a of adjFrozen) {
          if (primary.dead) break
          sim.hitBlast(self, primary,
            { type: 'skill', mult, elem: 'Ice', label: 'Reverberating Ice' },
            { type: 'skill', mult: adj, elem: 'Ice', label: 'Reverberating Ice' })
        }
      },
    }
  }
  return behavior
}

/** Gepard + Bronya (Illusion) "Tacit Teamwork"/"Balanced Warfare": the pair alternates the Main
 *  Attacker role. One shared §56c machine (`sharedKey`): the Support unit gets reduced SPD and can
 *  only use its support skills; the Main Attacker keeps the full set. Toughness Protection is
 *  authored as a marker buff only (no toughness immunity primitive on summons/enemies here). */
const TACIT_TEAMWORK: EnemyStateMachineDefinition = {
  sharedKey: 'tacit_teamwork',
  initial: 'main_gepard',
  states: [
    {
      id: 'main_gepard', name: 'Gepard: Main Attacker',
      members: {
        'Gepard (Illusion)': { buff: 'tacit_main' },
        'Bronya (Illusion)': {
          buff: 'tacit_support', statModifiers: [{ stat: 'spdPct', value: -0.5 }], toughnessImmune: true,
          availableAbilities: ['bronyaC_reinforce', 'bronyaC_redeploy'],
        },
      },
    },
    {
      id: 'main_bronya', name: 'Bronya: Main Attacker',
      members: {
        'Bronya (Illusion)': { buff: 'tacit_main' },
        'Gepard (Illusion)': {
          buff: 'tacit_support', statModifiers: [{ stat: 'spdPct', value: -0.5 }], toughnessImmune: true,
          availableAbilities: ['gepC_siege', 'gepC_garrison'],
        },
      },
    },
  ],
  transitions: [
    { from: ['main_gepard'], to: 'main_bronya', when: { afterAction: true } },
    { from: ['main_bronya'], to: 'main_gepard', when: { afterAction: true } },
  ],
}

/** 1405 Doomsday Beast escort bodies: while any is alive the Beast cannot be targeted. */
function doomsdayBodies(sim: SimApi, self: Unit): Unit[] {
  return sim.units().filter(u => u.side === 'enemy' && !u.dead && u !== self &&
    /Antimatter Engine|Disaster's Right Hand|Dawn's Left Hand/.test(u.name))
}

/** Guardian Shadow Ban states ("Tranquil/Disarm/Silent Ban") + their punishment. */
const GUARDIAN_BAN_ATTACK = 'guardian_ban_attack'
const GUARDIAN_BAN_BASIC = 'guardian_ban_basic'
const GUARDIAN_BAN_SKILL = 'guardian_ban_skill'

/** Shape Shifter's summoned Mara-Struck Soldiers die with their summoner (raw note); strip
 *  Rebirth first so their own once-per-battle Rejuvenate cannot keep them alive. */
function killMaraSummons(sim: SimApi, self: Unit, killer: Unit): void {
  for (const u of [...sim.units()]) {
    if (u.side !== self.side || u.id === self.id || u.dead) continue
    if (!/^Mara-Struck\b/i.test(u.name) || sim.rt(u).ownerId !== self.id) continue
    sim.removeBuff(u, 'rebirth')
    sim.rt(u).rejuvenated = true
    sim.kill(killer, u)
  }
}

function guardianBan(sim: SimApi, self: Unit, id: string): boolean {
  return sim.units().some(u => u.side === 'ally' && !u.dead && u.buffs.some(b => b.id === id))
}

/** Inevitable Punishment: single Lightning 350% on the violator (400% AoE on the Bug variant),
 *  then the bans are consumed. */
function guardianPunish(sim: SimApi, self: Unit, violator: Unit): void {
  const rt = sim.rt(self)
  if (rt.guardianPunish === true || violator.dead) return
  if (isCrowdControlled(self)) return
  rt.guardianPunish = true
  try {
    if (/\(Bug\)/.test(self.name)) {
      for (const t of sim.allies('ally')) {
        if (t.dead || t.kind !== 'char') continue
        sim.hit(self, t, { type: 'basic', elem: 'Lightning', mult: 4.0, toughDmg: 0, label: 'Inevitable Punishment' })
      }
      sim.log(`${self.name}: Inevitable Punishment (Bug AoE)`)
    } else {
      sim.hit(self, violator, { type: 'basic', elem: 'Lightning', mult: 3.5, toughDmg: 0, label: 'Inevitable Punishment' })
      sim.log(`${self.name}: Inevitable Punishment on ${violator.name}`)
    }
    for (const u of sim.units()) {
      if (u.side !== 'ally' || u.dead) continue
      for (const id of [GUARDIAN_BAN_ATTACK, GUARDIAN_BAN_BASIC, GUARDIAN_BAN_SKILL]) {
        if (u.buffs.some(b => b.id === id)) sim.removeBuff(u, id)
      }
    }
  } finally {
    rt.guardianPunish = false
  }
}

function somethingUntoDeathBehavior(complete: boolean): EnemyBehavior {
  const obituary = complete ? 'harrowing_obituary' : 'biting_obituary'
  const prefix = complete ? 'meme_c_' : 'meme_'
  const obitId = complete ? 'meme_c_harrowing' : 'meme_obituary'
  const towardName = complete ? 'Go Into That Good Night' : 'Toward Moonrise'
  return {
    abilities: [
      { id: `${prefix}kiss`, name: 'Funereal Kiss', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Physical' }] },
      { id: `${prefix}rain`, name: 'Sunken Rain', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Physical' }] },
      complete
        ? { id: obitId, name: 'Harrowing Obituary', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: obituary, name: 'Harrowing Obituary', mods: [{ stat: 'dmgAll', value: 0.5 }], turns: 1 } }] }
        : { id: obitId, name: 'Biting Obituary', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: obituary, name: 'Biting Obituary', mods: [{ stat: 'dmgAll', value: 1.0 }], turns: 1 } }] },
      { id: `${prefix}fading`, name: 'Fading Radiance', targetRule: 'self', effects: [] },
      { id: `${prefix}losing`, name: 'Losing Eventide Light', targetRule: 'single', effects: [] },
      { id: `${prefix}toward`, name: towardName, targetRule: 'self', effects: [] },
      { id: `${prefix}watery`, name: 'Watery Dissolution', targetRule: 'aoe', effects: [] },
      { id: `${prefix}desolation`, name: 'Desolation Without Lamentation', targetRule: 'self', effects: [] },
    ],
    ai: (() => {
      const base = new PatternAI([obitId, `${prefix}fading`, `${prefix}kiss`, `${prefix}toward`, `${prefix}rain`])
      return {
        choose(sim, actor, rt, behavior) {
          if (sim.hasBuff(actor, 'meme_nightfall')) return behavior.abilities.find(a => a.id === `${prefix}watery`)
          return base.choose(sim, actor, rt, behavior)
        },
      }
    })(),
    passive: (() => {
      const inflictDream = (sim: SimApi, self: Unit, target: Unit): boolean => {
        if (!target || target.dead || target.buffs.some(b => b.id === 'morbid_dream')) return false
        sim.addBuff(target, { id: 'morbid_dream', name: 'Morbid Dream', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
        sim.logger.emit({ type: 'DEBUFF_APPLIED', source: self.name, sourceId: self.id, target: target.name, targetId: target.id, payload: { id: 'morbid_dream', name: 'Morbid Dream' } })
        const rt = sim.rt(self)
        const bars = Number(rt.sepulcherBars ?? 0)
        const spec = enemyAtLevel('Sombrous Sepulcher', self.base.level)
        if (spec) {
          const hp = complete && bars > 0 ? Math.round(spec.hp * (1 + bars * 0.5)) : spec.hp
          const sep = sim.mechanics.spawnSummon(self, { ...spec, name: 'Sombrous Sepulcher', hp, wave: (self as Unit & { wave?: number }).wave ?? 1 })
          sim.rt(sep).morbidOwnerId = target.id
        }
        const chars = sim.allies('ally').filter(u => u.kind === 'char')
        if (chars.length > 0 && chars.every(u => u.dead || u.buffs.some(b => b.id === 'morbid_dream'))) sim.forceDefeat('All characters trapped in Morbid Dream')
        return true
      }
      return {
        onPlayerAbility(sim, self, actor, kind) {
          if (kind !== 'basic' && kind !== 'skill' && kind !== 'ult') return
          if (actor.dead) return
          const rt = sim.rt(self)
          const locked = (rt.morbidLocked as Set<string> | undefined) ?? new Set<string>()
          if (!locked.has(actor.id)) {
            locked.add(actor.id)
            sim.log(`${actor.name} is locked on (${kind})`, { type: 'NOTE', target: actor.name, targetId: actor.id })
          }
          rt.morbidLocked = locked
          if (sim.hasBuff(self, 'meme_sunset')) {
            const next = Number(rt.sunsetStacks ?? 0) + 1
            rt.sunsetStacks = next
            if (next >= 3) {
              sim.removeBuff(self, 'meme_sunset')
              rt.sunsetStacks = 0
              inflictDream(sim, self, actor)
              sim.log(`${self.name}: Fading Radiance reaches 3 — Losing Eventide Light on ${actor.name}`)
            }
          }
        },
        onAfterAttack(sim, self, _targets, ability) {
          const rt = sim.rt(self)
          if (ability?.id === `${prefix}fading`) {
            sim.addBuff(self, { id: 'meme_sunset', name: 'Sunset', mods: [], turns: Infinity, sourceId: self.id })
            rt.sunsetStacks = 0
            return
          }
          if (ability?.id === `${prefix}toward`) {
            const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).sort((a, b) => a.av - b.av)
            const locked: string[] = []
            for (const t of chars.slice(0, 2)) {
              locked.push(t.id)
              sim.addBuff(t, { id: 'moonrise_locked', name: 'Nightfall Lock', mods: [], turns: 2, debuff: true, sourceId: self.id } as never)
            }
            rt.moonriseLocked = locked
            sim.addBuff(self, { id: 'meme_nightfall', name: 'Nightfall', mods: [], turns: Infinity, sourceId: self.id })
            if (complete) sim.addBuff(self, { id: 'meme_weakness_protected', name: 'Weakness Protected', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
            for (const c of chars) if (c.maxEnergy > 0) sim.gainEnergy(c, c.maxEnergy)
            sim.log(`${self.name}: ${towardName} — locks ${locked.length} next characters, regenerates 100% Max Energy`)
            return
          }
          if (ability?.id === `${prefix}watery`) {
            sim.removeBuff(self, 'meme_nightfall')
            sim.removeBuff(self, 'meme_weakness_protected')
            let targets = ((rt.moonriseLocked as string[] | undefined) ?? [])
              .map(id => sim.units().find(u => u.id === id))
              .filter((u): u is Unit => !!u && !u.dead)
            if (!targets.length) {
              const pool = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
              const copy = [...pool]
              targets = []
              for (let i = 0; i < 2 && copy.length; i++) targets.push(copy.splice(sim.rngInt(copy.length), 1)[0]!)
            }
            for (const t of targets) inflictDream(sim, self, t)
            for (const t of sim.allies('ally')) sim.removeBuff(t, 'moonrise_locked')
            rt.moonriseLocked = []
            sim.log(`${self.name}: Watery Dissolution — killing blow and Morbid Dream on ${targets.map(t => t.name).join(', ')}`)
            return
          }
          if (!complete || ability?.id !== obitId) return
          rt.sepulcherBars = Number(rt.sepulcherBars ?? 0) + 1
          sim.addBuff(self, { id: 'harrowing_dmg_boost', name: 'Harrowing DMG Boost', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        },
        onTurnStart(sim, self) {
          const rt = sim.rt(self)
          const locked = (rt.morbidLocked as Set<string> | undefined) ?? new Set<string>()
          let appliedDream = false
          for (const id of locked) {
            const target = sim.units().find(u => u.id === id)
            if (target && !target.dead) appliedDream = inflictDream(sim, self, target) || appliedDream
          }
          rt.morbidLocked = new Set<string>()
          const chars = sim.allies('ally').filter(u => u.kind === 'char')
          if (appliedDream) {
            // Toward Moonrise: each newly trapped target triggers 100% Max Energy for the team.
            for (const c of chars) if (!c.dead && c.maxEnergy > 0) sim.gainEnergy(c, c.maxEnergy)
            sim.log(`${self.name}: Toward Moonrise regenerates 100% Max Energy for all characters`)
          }
          const trapped = chars.length > 0 && chars.every(u => u.dead || u.buffs.some(b => b.id === 'morbid_dream'))
          if (trapped) sim.forceDefeat('All characters trapped in Morbid Dream')
        },
        onBreak(sim, self) {
          sim.removeBuff(self, obituary)
          sim.removeBuff(self, 'biting_obituary')
          sim.removeBuff(self, 'meme_sunset')
          sim.removeBuff(self, 'meme_nightfall')
          sim.removeBuff(self, 'meme_weakness_protected')
          for (const t of sim.allies('ally')) sim.removeBuff(t, 'moonrise_locked')
          sim.rt(self).sunsetStacks = 0
          sim.rt(self).moonriseLocked = []
        },
      }
    })(),
  }
}

/** Sweet Gorilla shield-conditioned rider: 8% Max HP Ice DMG to self + own DEF -20%/2 Turns (150% base). */
function gorillaShieldRider(sim: SimApi, self: Unit): void {
  sim.hpDamage(self, Math.round(self.maxHp * 0.08), 'true', { floor: 0 })
  sim.applyDebuff(self, self, 1.5, () => sim.addBuff(self, { id: 'gorilla_defdown', name: 'DEF Down', mods: [{ stat: 'defPct', value: -0.20 }], turns: 2, debuff: true, sourceId: self.id }), 'DEF Down')
  sim.log(`${self.name}: shield hit rider - 8% Max HP self-damage`)
}

/** Beyond Overcooked shared Stove Heating accumulation (attacked or takes DoT -> +1 stack). */
function cookedAddHeat(sim: SimApi, self: Unit, cap: number): number {
  const heat = self.buffs.find(b => b.id === 'cooked_heat')
  const stacks = Math.min(cap, ((heat?.stacks as number) ?? 0) + 1)
  if (heat) heat.stacks = stacks
  else sim.addBuff(self, { id: 'cooked_heat', name: 'Stove Heating', mods: [], turns: Infinity, stacks: 1, maxStacks: cap, sourceId: self.id })
  return stacks
}

/** Beyond Overcooked (base): 6 stacks in Low Heat enter Ignite Stove (High Heat, AV reset);
 *  reaching 6 again while charging triggers Kitchen Mishap (30% self / 5% allies, DEF −50%). */
function cookedBaseHeat(sim: SimApi, self: Unit): void {
  const stacks = cookedAddHeat(sim, self, 6)
  if (stacks < 6) return
  sim.removeBuff(self, 'cooked_heat')
  if (sim.hasBuff(self, 'cooked_high_heat')) {
    sim.hit(self, self, { type: 'basic', elem: 'Fire', flat: Math.round(self.maxHp * 0.30), canCrit: false, toughDmg: 0, label: 'Kitchen Mishap' })
    for (const a of sim.allies(self.side)) {
      if (a.dead || a.id === self.id) continue
      sim.hit(self, a, { type: 'basic', elem: 'Fire', flat: Math.round(a.maxHp * 0.05), canCrit: false, toughDmg: 0, label: 'Kitchen Mishap' })
    }
    sim.addBuff(self, { id: 'cooked_kitchen_def', name: 'Kitchen Mishap', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1, sourceId: self.id })
    sim.removeBuff(self, 'cooked_high_heat')
    sim.removeBuff(self, 'cooked_charging')
    sim.log(`${self.name}: Kitchen Mishap -> exits High Heat`)
    return
  }
  sim.addBuff(self, { id: 'cooked_high_heat', name: 'High Heat', mods: [], turns: Infinity, sourceId: self.id })
  sim.rt(self).patternIndex = 0
  self.av = sim.baseAv(self)
  sim.log(`${self.name}: enters High Heat (AV reset)`)
}

/** Beyond Overcooked (Bug): 4 stacks outside charging trigger Stove Detonation immediately
 *  (+50% SPD, charging); 12 stacks while charging trigger Kitchen Mishap (20% self / 5% allies,
 *  DEF −50%, clears stacks). */
function cookedBugHeat(sim: SimApi, self: Unit): void {
  const stacks = cookedAddHeat(sim, self, 12)
  if (!sim.hasBuff(self, 'cooked_bug_charge') && !sim.hasBuff(self, 'cooked_bug_detonate_pending') && stacks >= 4) {
    sim.addBuff(self, { id: 'cooked_bug_detonate_pending', name: 'Ignite Stove', mods: [], turns: Infinity, sourceId: self.id })
    sim.advance(self, 1.0)
    sim.log(`${self.name}: Stove Heating reached 4 — immediately uses Stove Detonation`)
    return
  }
  if (sim.hasBuff(self, 'cooked_bug_charge') && stacks >= 12) {
    sim.hit(self, self, { type: 'basic', elem: 'Fire', flat: Math.round(self.maxHp * 0.20), canCrit: false, toughDmg: 0, label: 'Kitchen Mishap' })
    for (const a of sim.allies(self.side)) {
      if (a.dead || a.id === self.id) continue
      sim.hit(self, a, { type: 'basic', elem: 'Fire', flat: Math.round(a.maxHp * 0.05), canCrit: false, toughDmg: 0, label: 'Kitchen Mishap' })
    }
    sim.addBuff(self, { id: 'cooked_kitchen_def', name: 'Kitchen Mishap', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1, sourceId: self.id })
    sim.removeBuff(self, 'cooked_bug_charge')
    sim.removeBuff(self, 'cooked_bug_spd')
    sim.removeBuff(self, 'cooked_heat')
    sim.rt(self).patternIndex = 0
    sim.log(`${self.name}: Kitchen Mishap -> exits Stove Detonation`)
  }
}

/** Furiae Praetor ability set shared by base and Bug modes (only the summon count differs). */
function praetorAbilities(count: number, prefix = 'praetor'): EnemyBehavior['abilities'] {
  return [
    { id: `${prefix}_skyveil`, name: 'From Skyveil to Dawn', targetRule: 'sweepLeft', effects: [{ op: 'sweep', mult: 2.8, elem: 'Imaginary' }] },
    { id: `${prefix}_dawn`, name: 'From Dawn to Skyveil', targetRule: 'sweepRight', effects: [{ op: 'sweep', mult: 2.8, elem: 'Imaginary' }] },
    { id: `${prefix}_lion`, name: 'Resembling Furious Lion', targetRule: 'self', effects: [] },
    {
      id: `${prefix}_drowned`, name: 'Drowned in the Crimson Sea', targetRule: 'aoe', effects: [
        {
          op: 'distribute', elem: 'Imaginary',
          mult: (sim, actor) => 12 + (((sim.rt(actor) as Record<string, unknown>).praetorAbsorbed as number) ?? 0) * 4,
        },
      ],
    },
    { id: `${prefix}_grave`, name: 'Rise from the Grave', targetRule: 'self', cooldown: 3, effects: [
      { op: 'summon', names: ['Furiae Warrior'], count },
    ] },
    { id: `${prefix}_polis`, name: 'Polis Protector', targetRule: 'self', effects: [] },
  ]
}

function praetorAI(prefix = 'praetor'): EnemyBehavior['ai'] {
  return {
    choose(sim, actor, rt, behavior) {
      if (sim.hasBuff(actor, 'praetor_lion_charge')) return behavior.abilities.find(a => a.id === `${prefix}_drowned`)
      const seq = [`${prefix}_grave`, `${prefix}_lion`, `${prefix}_skyveil`, `${prefix}_dawn`]
      const id = seq[rt.patternIndex % seq.length]!
      rt.patternIndex++
      return behavior.abilities.find(a => a.id === id)
    },
  }
}

/** Drowned in the Crimson Sea absorbs every living Furiae Warrior before the distributed hit. */
function praetorAbsorb(sim: SimApi, self: Unit, ability?: { id: string; name: string }): void {
  if (ability?.name !== 'Drowned in the Crimson Sea') return
  const rt = sim.rt(self) as Record<string, unknown>
  let absorbed = 0
  for (const a of [...sim.allies(self.side)]) {
    if (a.dead || a.id === self.id) continue
    if (!/^Furiae Warrior(?: #\d+)?$/.test(a.name)) continue
    absorbed++
    sim.unregisterUnit(a.id, { absorbed: true })
    sim.log(`${self.name}: absorbs ${a.name}`)
  }
  rt.praetorAbsorbed = absorbed
  sim.log(`${self.name}: Drowned in the Crimson Sea absorbs ${absorbed} Furiae Warrior(s)`)
}

function praetorAfter(sim: SimApi, self: Unit, ability?: { id: string; name: string }): void {
  if (ability?.name === 'Resembling Furious Lion') {
    sim.addBuff(self, { id: 'praetor_lion_charge', name: 'Resembling Furious Lion', mods: [], turns: Infinity, sourceId: self.id })
    return
  }
  if (ability?.name !== 'Drowned in the Crimson Sea') return
  sim.removeBuff(self, 'praetor_lion_charge')
  const pool = sim.livingEnemiesOf(self).filter(u => !u.dead)
  const each = 4.0 / Math.max(1, pool.length)
  const chance = /\(Bug\)/.test(self.name) ? 1.2 : 1.0
  for (const t of pool) {
    sim.applyDebuff(self, t, chance, () => sim.addBuff(t, {
      id: 'praetor_vuln', name: 'Vulnerability', mods: [{ stat: 'vulnAll', value: each }], turns: 2, debuff: true, sourceId: self.id,
    } as never), 'Vulnerability')
  }
}

/** "Present Inebriated in Revelry" — Carousal of Wantonness (Wind) and Carousal of Revelry
 *  (Lightning) are separate DoTs. Base: 100% chance, 120% ATK 2T max 3 stacks, Wash triggers
 *  125% and dispels DoTs; Bug: 120% chance, 120% ATK 2T max 3, no dispel; Complete: 100% chance,
 *  150% ATK 2T max 1 stack, Wash 100% DoT trigger. Cup inflicts Wantonness or Revelry (one of). */
function presentRevelry(variant: 'base' | 'bug' | 'complete'): EnemyBehavior {
  const prefix = variant === 'base' ? 'present' : variant === 'bug' ? 'presentB' : 'presentC'
  const chance = variant === 'bug' ? 1.2 : 1.0
  const dotMult = variant === 'complete' ? 1.5 : 1.2
  const stackCap = variant === 'complete' ? 1 : 3
  const defDown = variant !== 'base'
  const washFrac = variant === 'complete' ? 1.0 : 1.25
  const washDispel = variant === 'base'
  const dotFx = (kind: 'WindShear' | 'Shock'): EnemyEffect => ({ op: 'dot', kind, mult: dotMult, turns: 2, chance, stackAdd: 1, stackCap })
  const blood: EnemyEffect[] = []
  if (defDown) blood.push({ op: 'debuff', chance, buff: { id: 'present_defdown', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.30 }], turns: 1 } })
  blood.push({ op: 'oneOf', effects: [dotFx('WindShear'), dotFx('Shock')] })
  return {
    abilities: [
      { id: `${prefix}_blood`, name: 'Precious Blood Shed For You', targetRule: 'single', effects: blood },
      { id: `${prefix}_feast`, name: 'Feast That Is Set For You', targetRule: 'aoe', effects: [
        { op: 'oneOf', effects: [dotFx('WindShear'), dotFx('Shock')] },
      ] },
      { id: `${prefix}_cup`, name: 'A Cup Runneth Over For You', targetRule: 'aoe', cast: 1, effects: [
        { op: 'oneOf', effects: [dotFx('WindShear'), dotFx('Shock')] },
        { op: 'buff', to: 'self', buff: { id: 'present_overflow', name: 'My Cup Runneth Over', mods: [], turns: Infinity } },
      ] },
      { id: `${prefix}_wash`, name: 'Wash Away All Sins For You', targetRule: 'self', effects: [] },
    ],
    // Feast (1 DoT all) -> Cup (both DoTs all + My Cup Runneth Over) -> Wash -> Blood.
    ai: new PatternAI([`${prefix}_feast`, `${prefix}_cup`, `${prefix}_wash`, `${prefix}_blood`]),
    passive: {
      onBreak(sim, self) {
        sim.removeBuff(self, 'present_overflow')
        sim.removeBuff(self, 'present_charging')
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === `${prefix}_cup`) {
          sim.addBuff(self, { id: 'present_charging', name: 'My Cup Runneth Over', mods: [], turns: Infinity, sourceId: self.id })
          for (const t of sim.livingEnemiesOf(self)) {
            if (t.dead || !t.dots.length) continue
            if (!t.buffs.some(b => b.id === 'lock_on')) sim.addBuff(t, { id: 'lock_on', name: 'Target Locked On', mods: [], turns: 2, debuff: true, sourceId: self.id })
            sim.addTargetOverride(self, t, 2)
          }
          return
        }
        if (ability?.id !== `${prefix}_wash`) return
        sim.removeBuff(self, 'present_charging')
        for (const target of sim.allies('ally')) {
          if (target.kind !== 'char' || target.dead || !target.dots.length) continue
          for (const dot of [...target.dots]) sim.triggerDot(target, dot, { activator: self, frac: washFrac, label: 'Wash Away All Sins For You' })
          if (washDispel) {
            sim.removeDots(target, () => true)
            sim.log(`${target.name}: DoTs dispelled by Wash Away All Sins For You`)
          }
        }
        for (const t of sim.allies('ally')) sim.removeBuff(t, 'lock_on')
      },
    },
  }
}

/** "Past Confined and Caged" — Flagellation/Admonishment, Shackle-Bearing Messenger (lock-on +
 *  charging + Envoy's Chains; any new attacker joins the lock; Bug/Complete get 7 ATK Boost
 *  stacks lost on new attackers), then Desmios Evangelion distributes 1500% (Bug 1100%,
 *  Complete 1000%) across all targets. Bug also summons 2 Bubble Hounds. */
function pastCaged(variant: 'base' | 'bug' | 'complete'): EnemyBehavior {
  const prefix = variant === 'base' ? 'past' : variant === 'bug' ? 'pastB' : 'pastC'
  const flag = variant === 'complete' ? 3.0 : 3.6
  const adm = variant === 'complete' ? 2.0 : 3.0
  const env = variant === 'complete' ? 10.0 : variant === 'bug' ? 11.0 : 15.0
  const boost = variant === 'bug' ? 0.30 : variant === 'complete' ? 0.15 : 0
  const boostStacks = variant === 'base' ? 0 : 7
  const messengerEffects: EnemyEffect[] = [
    { op: 'lockon' },
    { op: 'buff', to: 'self', buff: { id: 'past_chains', name: "Envoy's Chains", mods: [], turns: Infinity } },
    { op: 'buff', to: 'self', buff: { id: 'past_charging', name: 'Charging', mods: [], turns: Infinity } },
  ]
  if (boostStacks) messengerEffects.push({
    op: 'buff', to: 'self',
    buff: { id: 'past_atk_boost', name: 'ATK Boost', mods: [{ stat: 'atkPct', value: boost }], turns: Infinity, stacks: boostStacks, maxStacks: boostStacks },
  })
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_flagellation`, name: 'Cleansing Flagellation', targetRule: 'single', effects: [{ op: 'attack', mult: flag, elem: 'Physical' }] },
    { id: `${prefix}_admonishment`, name: 'Admonishment of the Masses', targetRule: 'blast', effects: [{ op: 'blast', mult: adm, adjMult: adm, elem: 'Physical' }] },
    { id: `${prefix}_messenger`, name: 'Shackle-Bearing Messenger', targetRule: 'random', cast: 1, effects: messengerEffects },
    { id: `${prefix}_evangelion`, name: 'Desmios Evangelion', targetRule: 'self', effects: [{ op: 'distribute', mult: env, elem: 'Physical' }] },
  ]
  if (variant === 'bug') {
    abilities.push({
      id: `${prefix}_lamentation`, name: 'Lamentation Like the Jackals', targetRule: 'self',
      effects: [{ op: 'summon', names: ["Dreamjolt Troupe's Bubble Hound"], count: 2 }],
    })
  }
  const seq = variant === 'bug'
    ? [`${prefix}_flagellation`, `${prefix}_admonishment`, `${prefix}_admonishment`, `${prefix}_messenger`, `${prefix}_lamentation`]
    : [`${prefix}_flagellation`, `${prefix}_admonishment`, `${prefix}_admonishment`, `${prefix}_messenger`]
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'past_charging')) return behavior.abilities.find(a => a.id === `${prefix}_evangelion`)
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onHitTaken(sim, self, attacker) {
        if (!attacker || attacker.dead || attacker.side !== 'ally') return
        if (!sim.hasBuff(self, 'past_charging')) return
        if (attacker.buffs.some(b => b.id === 'lock_on')) return
        if (boostStacks) {
          const b = self.buffs.find(x => x.id === 'past_atk_boost')
          if (b) {
            const next = (b.stacks ?? 1) - 1
            if (next <= 0) sim.removeBuff(self, 'past_atk_boost')
            else {
              b.stacks = next
              sim.logger.emit({ type: 'STAT_CHANGED', target: self.name, targetId: self.id, payload: { stat: 'past_atk_boost', before: next + 1, after: next } })
            }
          }
          // Bug/Complete: lock onto the attacking single target (replace previous lock).
          for (const a of sim.allies('ally')) sim.removeBuff(a, 'lock_on')
        }
        sim.addBuff(attacker, { id: 'lock_on', name: 'Lock On', mods: [], turns: 2, sourceId: self.id, debuff: true })
      },
      onBreak(sim, self) {
        const wasCharging = sim.hasBuff(self, 'past_charging')
        sim.removeBuff(self, 'past_chains')
        sim.removeBuff(self, 'past_charging')
        sim.removeBuff(self, 'past_atk_boost')
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'lock_on')
        if (wasCharging) sim.delay(self, 0.5)
        sim.rt(self).patternIndex = 0
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== `${prefix}_evangelion`) return
        sim.removeBuff(self, 'past_charging')
        sim.removeBuff(self, 'past_atk_boost')
      },
    },
  }
}

/** Silent Night ATK scaling for "Tomorrow in Harmonious Chords" Bug/Complete. */
function updateChordsAtk(sim: SimApi, self: Unit, per: number): void {
  const dreamers = sim.livingEnemiesOf(self).filter(u => !u.dead && u.buffs.some(b => b.id === 'alien_dream')).length
  sim.removeBuff(self, 'chords_alien_atk')
  if (dreamers > 0) sim.addBuff(self, { id: 'chords_alien_atk', name: 'Silent Night', mods: [{ stat: 'atkPct', value: per * dreamers }], turns: Infinity, sourceId: self.id })
}

/** "Tomorrow in Harmonious Chords" — All Is Bright / All Is Calm / Redeeming Grace; Holy Night
 *  charges then releases Sleep In Heavenly Peace (50% Alien Dream all). Base has no Silent Night;
 *  Bug: +30% ATK per dreaming target and attacks never wake them; Complete: +15% ATK per dreamer. */
function tomorrowChords(variant: 'base' | 'bug' | 'complete'): EnemyBehavior {
  const prefix = variant === 'base' ? 'chords' : variant === 'bug' ? 'chordsB' : 'chordsC'
  const bright = variant === 'complete' ? 2.0 : 3.0
  const grace = variant === 'complete' ? 3.0 : variant === 'bug' ? 4.5 : 4.2
  const calmChance = variant === 'complete' ? 1.5 : 1.2
  const dreamHeal = variant === 'complete' ? 0.05 : 0.35
  const dreamVuln = variant === 'complete' ? 0.20 : 0.5
  const silentAtk = variant === 'bug' ? 0.30 : variant === 'complete' ? 0.15 : 0
  const noWake = variant === 'bug'
  const seq = [`${prefix}_bright`, `${prefix}_calm`, `${prefix}_grace`, `${prefix}_holynight`]
  return {
    abilities: [
      { id: `${prefix}_bright`, name: 'All Is Bright', targetRule: 'single', effects: [{ op: 'attack', mult: bright, elem: 'Imaginary' }] },
      { id: `${prefix}_calm`, name: 'All Is Calm', targetRule: 'single', effects: [{ op: 'alienDream', chance: calmChance, healPct: dreamHeal, vuln: dreamVuln }] },
      { id: `${prefix}_grace`, name: 'Redeeming Grace', targetRule: 'single', effects: [{ op: 'attack', mult: grace, elem: 'Imaginary' }] },
      { id: `${prefix}_holynight`, name: 'Holy Night', targetRule: 'self', cast: 1, effects: [
        { op: 'buff', to: 'self', buff: { id: 'chords_holy_night', name: 'Holy Night', mods: [], turns: Infinity } },
      ] },
      { id: `${prefix}_sleep`, name: 'Sleep In Heavenly Peace', targetRule: 'aoe', effects: [{ op: 'alienDream', chance: 0.5, healPct: dreamHeal, vuln: dreamVuln }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'chords_holy_night')) return behavior.abilities.find(a => a.id === `${prefix}_sleep`)
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        if (noWake) sim.addBuff(self, { id: ALIEN_DREAM_NO_WAKE, name: 'Silent Night', mods: [], turns: Infinity, sourceId: self.id })
      },
      onBeforeAttack(sim, self) {
        if (silentAtk) updateChordsAtk(sim, self, silentAtk)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === `${prefix}_sleep`) sim.removeBuff(self, 'chords_holy_night')
        if (silentAtk) updateChordsAtk(sim, self, silentAtk)
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'chords_holy_night')
        sim.removeBuff(self, 'chords_alien_atk')
        sim.rt(self).patternIndex = 0
      },
    },
  }
}

/** Aurumaton Gatekeeper (Bug) penalty mode: 100% Sanction Rate -> Punisher for 3 turns,
 *  SPD +75%, summons 2 Dragonfish and locks 3 targets. Returns true on mode entry. */
/** Farewell Etiquette / Penal Code: add 1/3 Sanction Rate once per player action while not
 *  Weakness Broken or Crowd Controlled. `advance` is true for player-attack triggers, false for
 *  Dread (raw: Dread-triggered Sanction does not advance). */
function gatekeeperAddSanctionRate(sim: SimApi, self: Unit, advance: boolean): void {
  if (sim.hasBuff(self, 'gatekeeper_sanction_mode')) return
  if (self.broken || isCrowdControlled(self)) return
  const rt = sim.rt(self)
  const actionKey = sim.actionContext.current()?.combatActionId
  if (actionKey) {
    if (rt.gatekeeperRateAction === actionKey) return
    rt.gatekeeperRateAction = actionKey
  }
  rt.gatekeeperRate = Math.min(100, ((rt.gatekeeperRate as number) ?? 0) + 34)
  if (((rt.gatekeeperRate as number) ?? 0) < 100 || (rt.gatekeeperSanctionQueued as boolean)) return
  rt.gatekeeperSanctionQueued = true
  sim.addBuff(self, { id: 'gatekeeper_sanction_mode', name: 'Sanction Mode', mods: [], turns: Infinity, sourceId: self.id })
  sim.addBuff(self, { id: 'gatekeeper_sanction_spd', name: 'Sanction SPD', mods: [{ stat: 'spdFlat', value: 30 }], turns: Infinity, sourceId: self.id })
  sim.addBuff(self, { id: 'gatekeeper_sanction_guard', name: 'Sanction Toughness Protection', mods: [], toughnessImmune: true, turns: Infinity, sourceId: self.id } as never)
  rt.gatekeeperSanctionTurns = 2
  rt.gatekeeperSanctionIdx = 0
  for (let i = 0; i < 2; i++) {
    const spec = enemyAtLevel('Entranced Ingenium: Illumination Dragonfish', self.base.level, 1)
    if (!spec) continue
    sim.mechanics.spawnSummon(self, { ...spec, name: `Entranced Ingenium: Illumination Dragonfish #${i + 1}`, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
  }
  if (advance) sim.advance(self, 1.0)
  sim.log(`${self.name}: Sanction Mode activated (${advance ? 'attack' : 'Dread, no advance'})`)
}

function enterGatekeeperBugPunisher(sim: SimApi, self: Unit): boolean {
  const rt = sim.rt(self) as Record<string, unknown>
  if (((rt.gatekeeperBugRate as number) ?? 0) < 100 || sim.hasBuff(self, 'gatekeeper_bug_punisher')) return false
  sim.addBuff(self, { id: 'gatekeeper_bug_punisher', name: 'Sanction Mode: Punisher', mods: [], turns: Infinity, sourceId: self.id } as never)
  sim.addBuff(self, { id: 'gatekeeper_bug_spd', name: 'Sanction SPD +75%', mods: [{ stat: 'spdPct', value: 0.75 }], turns: Infinity, sourceId: self.id })
  rt.gatekeeperBugTurns = 3
  for (let i = 0; i < 2; i++) {
    const spec = enemyAtLevel('Entranced Ingenium: Illumination Dragonfish', self.base.level, 1)
    if (!spec) continue
    sim.mechanics.spawnSummon(self, { ...spec, name: `Entranced Ingenium: Illumination Dragonfish #${i + 1}`, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
  }
  const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
  const copy = [...pool]
  const locked: Unit[] = []
  for (let i = 0; i < 3 && copy.length; i++) locked.push(copy.splice(sim.rngInt(copy.length), 1)[0]!)
  for (const t of locked) {
    sim.addBuff(t, { id: 'gatekeeper_bug_locked', name: 'Locked On', mods: [], turns: 3, debuff: true, sourceId: self.id })
    if (locked[0]) sim.addTargetOverride(self, locked[0], 3)
  }
  sim.log(`${self.name}: Sanction Mode: Punisher — locks ${locked.map(t => t.name).join(', ')} and summons 2 Dragonfish`)
  return true
}

/** Oronyx's Mark (Moonlit Pegasus): second application -> Quantum DMG + Entanglement (plus the
 *  Aquila combo: 25% Max HP True DMG, Energy loss, Entanglement). Removed by the marked ally's Ult. */
function applyOronyxMark(sim: SimApi, self: Unit, targets: Unit[]): void {
  for (const t of targets) {
    if (t.dead || t.side !== 'ally') continue
    const has = t.buffs.some(b => b.id === 'pegasus_oronyx_mark')
    if (has) {
      sim.removeBuff(t, 'pegasus_oronyx_mark')
      sim.hit(self, t, { type: 'skill', mult: 1.5, elem: 'Quantum', label: "Oronyx's Mark" })
      if (t.dead) continue
      sim.applyOrRefreshDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: Math.round(eff(self).atk * 1.0), sourceUnit: self, stackAdd: 1, stackCap: 5, turnsMode: 'replace' } as never)
      sim.delay(t, 0.4)
      if (t.buffs.some(b => b.id === 'gryphon_aquila')) {
        sim.removeBuff(t, 'gryphon_aquila')
        sim.hpDamage(t, Math.floor(t.maxHp * 0.25), 'true', { floor: 0 })
        sim.loseEnergy(t, 40)
        sim.log(`${t.name}: Oronyx + Aquila combo — 25% Max HP True DMG, Energy -40, Entanglement`)
      }
    } else {
      sim.addBuff(t, { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: self.id })
    }
  }
}

/** Aquila's Mark (Noontide/Sunlight Gryphon): second application -> 25% Max HP True DMG + Energy -40 + Entanglement;
 *  combo with Oronyx -> same (marks already dispelled). */
function applyAquilaMark(sim: SimApi, self: Unit, targets: Unit[]): void {
  for (const t of targets) {
    if (t.dead || t.side !== 'ally') continue
    const has = t.buffs.some(b => b.id === 'gryphon_aquila')
    if (has) {
      const hadOronyx = t.buffs.some(b => b.id === 'pegasus_oronyx_mark')
      sim.removeBuff(t, 'gryphon_aquila')
      sim.removeBuff(t, 'pegasus_oronyx_mark')
      sim.hpDamage(t, Math.floor(t.maxHp * 0.25), 'true', { floor: 0 })
      sim.loseEnergy(t, 40)
      sim.applyOrRefreshDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: Math.round(eff(self).atk * 1.0), sourceUnit: self, stackAdd: 1, stackCap: 5, turnsMode: 'replace' } as never)
      sim.delay(t, 0.4)
      sim.log(`${t.name}: ${hadOronyx ? 'Aquila + Oronyx combo' : "Aquila's Mark"} — 25% Max HP True DMG, Energy -40, Entanglement`)
    } else {
      sim.addBuff(t, { id: 'gryphon_aquila', name: "Aquila's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: self.id })
    }
  }
}

/** Noontide (Sunlight) Gryphon: base applies Aquila's Mark; Bug applies Enkindle (stacking Burn)
 *  and Praise Aquila deals +200% Fire to Enkindled targets. */
function noontideGryphon(variant: 'base' | 'bug'): EnemyBehavior {
  const prefix = variant === 'base' ? 'gryphon' : 'gryphonB'
  const dawnMult = variant === 'base' ? 2.6 : 3.0
  const burn = (): EnemyEffect => ({ op: 'dot', kind: 'Burn', mult: 1.0, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 })
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_darkness`, name: 'Through the Darkness', targetRule: 'single', effects: [
      { op: 'attack', mult: 3.0, elem: 'Fire' },
      ...(variant === 'bug' ? [burn()] : []),
    ] },
    { id: `${prefix}_dawn`, name: 'Heralding the Dawn', targetRule: 'sweepLeft', effects: [
      { op: 'sweep', mult: dawnMult, elem: 'Fire' },
      ...(variant === 'bug' ? [burn()] : []),
      { op: 'summon', names: ['Meteoric Eagle'], count: 3 },
    ] },
    { id: `${prefix}_future`, name: 'Light the Future', targetRule: 'self', effects: [{ op: 'lockon' }] },
    { id: `${prefix}_praise`, name: 'Praise Aquila', targetRule: 'blast', effects: [
      { op: 'blast', mult: 4.0, adjMult: 3.0, elem: 'Fire' },
    ] },
  ]
  const seq = variant === 'base'
    ? [`${prefix}_darkness`, `${prefix}_dawn`, `${prefix}_darkness`, `${prefix}_future`, `${prefix}_praise`]
    : [`${prefix}_dawn`, `${prefix}_darkness`, `${prefix}_dawn`, `${prefix}_future`, `${prefix}_praise`]
  return {
    abilities,
    ai: new PatternAI(seq),
    passive: {
      onBattleStart(sim, self) { if (variant === 'base') sim.advance(self, 0.5) },
      onAfterAttack(sim, self, targets, ability) {
        if (variant === 'base' && (ability?.id === `${prefix}_dawn` || ability?.id === `${prefix}_praise`)) {
          applyAquilaMark(sim, self, targets)
          return
        }
        if (variant === 'bug' && ability?.id === `${prefix}_praise`) {
          for (const t of targets) {
            if (t.dead) continue
            if (t.dots.some(d => d.kind === 'Burn')) {
              sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Praise Aquila (Enkindle bonus)' })
            }
          }
        }
      },
    },
  }
}

/** Howling Casket: base threshold 4 (Borisin Instinct reduced by 2), Bug threshold 6 and
 *  Lingering Fear (Terror Grip) on most attacks + cleared by Weakness Break. Slaughter Algorithm
 *  hits the target/adjacent and adds 180% (Bug 280%) vs targets in Terror Grip/Terrified. */
function howlingCasket(variant: 'base' | 'bug'): EnemyBehavior {
  const prefix = variant === 'base' ? 'casket' : 'casketB'
  const bug = variant === 'bug'
  const grip = (chance: number): EnemyEffect => ({ op: 'debuff', chance, buff: { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2, unremovable: true } })
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_claws`, name: 'Bionic Claws', targetRule: 'single', effects: [
      { op: 'attack', mult: 3.2, elem: 'Physical' },
      ...(bug ? [grip(1.0)] : []),
    ] },
    { id: `${prefix}_roar`, name: 'Thunderous Roar', targetRule: 'blast', effects: [
      { op: 'blast', mult: 2.6, adjMult: 1.8, elem: 'Physical' },
      ...(bug ? [grip(1.0)] : []),
    ] },
    { id: `${prefix}_mimicry`, name: 'Moon Rage Mimicry', targetRule: 'self', require: { noBuff: MOON_RAGE }, effects: [] },
    { id: `${prefix}_lupitoxin`, name: 'Lupitoxin Synthesis', targetRule: 'aoe', require: { buff: MOON_RAGE }, effects: [
      { op: 'aoe', mult: bug ? 1.0 : 1.2, elem: 'Physical' },
      grip(1.0),
    ] },
    { id: `${prefix}_slaughter`, name: 'Slaughter Algorithm', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.2, adjMult: 1.8, elem: 'Physical' }] },
    { id: `${prefix}_instinct`, name: 'Borisin Instinct', targetRule: 'self', effects: [] },
  ]
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        const rage = sim.hasBuff(actor, MOON_RAGE)
        const seq = rage ? [`${prefix}_lupitoxin`, `${prefix}_slaughter`] : [`${prefix}_claws`, `${prefix}_roar`]
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      ...moonRage({ threshold: bug ? 6 : 4, countdownSpd: 60 }),
      onTurnStart(sim, self) {
        // Terror Grip -> Terrified at start of second turn (raw: "Enters the "Terrified" state at the start of the second turn").
        for (const a of sim.allies('ally')) {
          if (a.dead) continue
          const grip = a.buffs.find(b => b.id === 'terror_grip')
          if (!grip) continue
          if ((grip.turns ?? 0) > 1) continue
          sim.removeBuff(a, 'terror_grip')
          sim.addBuff(a, { id: 'terrified', name: 'Terrified', mods: [], turns: 1, unremovable: true, debuff: true, sourceId: self.id })
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === `${prefix}_mimicry`) enterMoonRage(sim, self, { countdownSpd: 60 })
        if (ability?.id !== `${prefix}_slaughter`) return
        const bonus = bug ? 2.8 : 1.8
        for (const t of targets) {
          if (t.dead || !t.buffs.some(b => b.id === 'terror_grip' || b.id === 'terrified')) continue
          sim.hit(self, t, { type: 'skill', mult: bonus, elem: 'Physical', label: 'Slaughter Algorithm (Fear bonus)' })
        }
      },
      onHitTaken(sim, self, attacker) {
        if (!attacker || attacker.dead) return
        if (attacker.buffs.some(b => b.id === 'terror_grip')) sim.removeBuff(attacker, 'terror_grip')
      },
      onBreak(sim, self) {
        if (!bug) return
        for (const a of sim.allies('ally')) {
          sim.removeBuff(a, 'terror_grip')
          sim.removeBuff(a, 'terrified')
        }
      },
    },
  }
}

/** Canvas Peacock: Colorless (All-Type RES +40%) accumulates Paint of attacker elements on hit;
 *  at 6 total enters Colorful (paint elements become Weaknesses; corresponding RES −60%, Bug
 *  count×10%), then attacks consume 1 Paint (Palette Meltdown consumes all) for +100% ATK bonus of
 *  that element, ×1.5 when it differs from the target's own element (Chromatic Threshold).
 *  Returns to Colorless when Paint is empty; Weakness Break clears Paint/Colorful. */
function canvasPeacock(variant: 'base' | 'bug'): EnemyBehavior {
  const prefix = variant === 'base' ? 'peacock' : 'peacockB'
  const bug = variant === 'bug'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_stroke`, name: 'The Stroke', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
    { id: `${prefix}_sweep`, name: 'Sweeping Hues', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
    { id: `${prefix}_splendor`, name: 'Dancing Splendor', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Physical' }] },
    { id: `${prefix}_meltdown`, name: 'Palette Meltdown', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Physical' }] },
    { id: `${prefix}_hue`, name: 'Hue Overflow', targetRule: 'self', effects: [] },
    { id: `${prefix}_threshold`, name: 'Chromatic Threshold', targetRule: 'self', effects: [] },
    { id: `${prefix}_art`, name: 'The Art of Color', targetRule: 'self', effects: [] },
  ]
  const rainbowAi = (): EnemyBehavior['ai'] => ({
    choose(sim, actor, rt, behavior) {
      const color = sim.hasBuff(actor, 'peacock_colorful')
      const seq = color
        ? (bug
          ? [`${prefix}_splendor`, `${prefix}_stroke`, `${prefix}_splendor`, `${prefix}_meltdown`]
          : [`${prefix}_stroke`, `${prefix}_splendor`, `${prefix}_stroke`, `${prefix}_meltdown`])
        : [`${prefix}_stroke`]
      const id = seq[rt.patternIndex % seq.length]!
      rt.patternIndex++
      return behavior.abilities.find(a => a.id === id)
    },
  })
  const exitColorful = (sim: SimApi, self: Unit): void => {
    const rt = sim.rt(self)
    sim.removeBuff(self, 'peacock_colorful')
    sim.removeBuff(self, 'peacock_res')
    self.weaknesses = [...((rt.peacockBaseWeak as Elem[]) ?? [])]
    rt.peacockPaint = {}
    rt.patternIndex = 0
  }
  return {
    abilities,
    ai: rainbowAi(),
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self)
        rt.peacockPaint = {}
        rt.peacockBaseWeak = [...self.weaknesses]
        sim.addBuff(self, { id: 'peacock_colorless', name: 'Colorless', mods: [{ stat: 'resAll', value: 0.40 }], turns: Infinity, sourceId: self.id })
      },
      onHitTaken(sim, self, attacker, ability) {
        if (attacker.side !== 'ally' || attacker.kind !== 'char') return
        const rt = sim.rt(self)
        if (sim.hasBuff(self, 'peacock_colorful') || self.broken) return
        if (!sim.hasBuff(self, 'peacock_colorless')) sim.addBuff(self, { id: 'peacock_colorless', name: 'Colorless', mods: [{ stat: 'resAll', value: 0.40 }], turns: Infinity, sourceId: self.id })
        const paint = (rt.peacockPaint as Record<string, number>) ?? {}
        const el = attacker.elem ?? 'Physical'
        let gain = 1
        if (String(ability ?? '').includes('elation')) gain += 2
        paint[el] = (paint[el] ?? 0) + gain
        rt.peacockPaint = paint
        const total = Object.values(paint).reduce((a, b) => a + b, 0)
        if (total >= 6) {
          const cols = (Object.keys(paint) as Elem[]).filter(c => (paint[c] ?? 0) > 0)
          sim.removeBuff(self, 'peacock_colorless')
          sim.addBuff(self, { id: 'peacock_colorful', name: 'Colorful', mods: [], turns: Infinity, sourceId: self.id })
          self.weaknesses = [...new Set([...(self.weaknesses ?? []), ...cols])]
          const mods = cols.map(c => ({
            stat: `resRed:${c}` as never,
            value: bug ? (paint[c] ?? 0) * 0.10 : 0.60,
          }))
          sim.addBuff(self, { id: 'peacock_res', name: 'Colorful RES Down', mods, turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Colorful — weaknesses ${cols.join(', ')}, RES reduced`)
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== `${prefix}_stroke` && ability?.id !== `${prefix}_sweep` && ability?.id !== `${prefix}_splendor` && ability?.id !== `${prefix}_meltdown`) return
        if (!sim.hasBuff(self, 'peacock_colorful')) return
        const rt = sim.rt(self)
        const paint = (rt.peacockPaint as Record<string, number>) ?? {}
        const available = Object.entries(paint).filter(([, n]) => n > 0)
        if (!available.length) { exitColorful(sim, self); return }
        const consumed: Array<[string, number]> = []
        if (ability?.id === `${prefix}_meltdown`) {
          for (const [el, n] of available) { consumed.push([el, n]); paint[el] = 0 }
        } else {
          const [el, n] = available[sim.rngInt(available.length)]!
          consumed.push([el, 1]); paint[el] = n - 1
        }
        for (const [el, n] of consumed) {
          for (let i = 0; i < n; i++) {
            for (const t of targets) {
              if (t.dead) continue
              const different = (t.elem ?? 'Physical') !== el
              sim.hit(self, t, { type: 'skill', mult: different ? 1.5 : 1.0, elem: el as Elem, label: 'Paint' })
            }
          }
        }
        rt.peacockPaint = paint
        const left = Object.values(paint).reduce((a, b) => a + b, 0)
        if (left <= 0) exitColorful(sim, self)
      },
      onBreak(sim, self) {
        const rt = sim.rt(self)
        exitColorful(sim, self)
        sim.removeBuff(self, 'peacock_colorless')
        self.weaknesses = [...((rt.peacockBaseWeak as Elem[]) ?? [])]
      },
      onRecover(sim, self) {
        if (sim.hasBuff(self, 'peacock_colorful')) return
        sim.addBuff(self, { id: 'peacock_colorless', name: 'Colorless', mods: [{ stat: 'resAll', value: 0.40 }], turns: Infinity, sourceId: self.id })
      },
    },
  }
}

/** Lady of Crashing Waves: Blast then AoE+DEF/RES Down, summons 2 Servants, Heed the Ocean's
 *  Gift starts Revel in Destruction + Yearning; Yearning forces Embrace From the Waves (applies
 *  Black Tide Fever under Revel); Respite By The Waters advances 100% after 5 attacks (4 in Revel,
 *  Bug 4/3). Bug: Brew 250%, Embrace 300%, starts in Revel+Yearning. */
function ladyCrashingWaves(variant: 'base' | 'bug'): EnemyBehavior {
  const prefix = variant === 'base' ? 'lady' : 'ladyB'
  const bug = variant === 'bug'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_corruption`, name: 'Intoxicating Corruption', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.5, elem: 'Ice' }] },
    { id: `${prefix}_brew`, name: 'Honeyed Brew Sprinkled Like Stars', targetRule: 'aoe', effects: [
      { op: 'aoe', mult: bug ? 2.5 : 2.0, elem: 'Ice' },
      { op: 'debuff', chance: 1.0, buff: { id: 'lady_inebriated', name: 'Inebriated Daze', mods: [{ stat: 'defRed', value: 0.15 }, { stat: 'resAll', value: -0.15 }], turns: 2 } },
    ] },
    { id: `${prefix}_melody`, name: 'Melody of Invitation', targetRule: 'self', effects: [{ op: 'summon', names: ['Servant of Tides'], count: 2 }] },
    { id: `${prefix}_gift`, name: "Heed The Ocean's Gift", targetRule: 'self', effects: [
      { op: 'buff', to: 'self', buff: { id: 'lady_dance', name: 'Yearning for a Shared Dance', mods: [], turns: Infinity } },
    ] },
    { id: `${prefix}_embrace`, name: 'Embrace From the Waves', targetRule: 'aoe', effects: [{ op: 'aoe', mult: bug ? 3.0 : 2.5, elem: 'Ice' }] },
    { id: `${prefix}_respite`, name: 'Respite By The Waters', targetRule: 'self', effects: [] },
  ]
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'lady_dance')) return behavior.abilities.find(a => a.id === `${prefix}_embrace`)
        const seq = [`${prefix}_corruption`, `${prefix}_brew`, `${prefix}_melody`, `${prefix}_gift`]
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        sim.rt(self).respiteHits = 0
        if (bug) {
          applyRevel(sim, self)
          sim.addBuff(self, { id: 'lady_dance', name: 'Yearning for a Shared Dance', mods: [], turns: Infinity, sourceId: self.id })
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === `${prefix}_gift`) {
          applyRevel(sim, self)
          return
        }
        if (ability?.id === `${prefix}_embrace` && self.buffs.some(b => b.id === REVEL_IN_DESTRUCTION)) {
          applyBlackTideFever(sim, self, targets.filter(t => t.side === 'ally' && !t.dead), 0.5)
        }
      },
      onHitTaken(sim, self, attacker, ability) {
        if (!attacker || attacker.side !== 'ally') return
        const isCharAttack = attacker.kind === 'char' && (ability === 'basic' || ability === 'skill' || ability === 'ult')
        const isMemoSkill = attacker.kind === 'summon' && ability === 'skill'
        if (!isCharAttack && !isMemoSkill) return
        const rt = sim.rt(self) as Record<string, unknown>
        const need = (bug ? 4 : 5) - (self.buffs.some(b => b.id === REVEL_IN_DESTRUCTION) ? 1 : 0)
        const n = ((rt.respiteHits as number) ?? 0) + 1
        if (n >= need) {
          rt.respiteHits = 0
          sim.advance(self, 1.0)
          sim.log(`${self.name}: Respite By The Waters — action advanced 100%`)
        } else {
          rt.respiteHits = n
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'lady_dance')
      },
    },
  }
}

/** God-Devourer Offspring: Gorging + Feast (Devoured 50% Max HP / 1000 ATK cap; Bug 80% / 2000),
 *  Full turn Gorging + Banquet; each hit restores 1/6 and heals the Devoured ally by the restored
 *  max-HP share; at 6 hits or Weakness Break Full ends, healing the remainder and applying Rite of
 *  Expiation (+50% of stolen ATK, 3 turns) to the Devoured ally (attacker reward capped 500). */
function godDevourer(variant: 'base' | 'bug'): EnemyBehavior {
  const prefix = variant === 'base' ? 'god' : 'godB'
  const bug = variant === 'bug'
  const maxRestore = bug ? 0.8 : 0.5
  const atkCap = bug ? 2000 : 1000
  return {
    abilities: [
      { id: `${prefix}_gorging`, name: 'Rite of Gorging', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.0, elem: 'Fire' },
        { op: 'debuff', chance: 0.8, buff: { id: 'god_defdown', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.20 }], turns: 1 } },
      ] },
      { id: `${prefix}_feast`, name: 'Feast of the Living Offering', targetRule: 'single', effects: [] },
      { id: `${prefix}_banquet`, name: 'Banquet of Beasts', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.4, elem: 'Fire' }] },
      { id: `${prefix}_expiation`, name: 'Rite of Expiation', targetRule: 'self', effects: [] },
      { id: `${prefix}_regurgitation`, name: 'Sacred Regurgitation', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const full = sim.hasBuff(actor, 'god_full')
        const seq = full ? [`${prefix}_gorging`, `${prefix}_banquet`] : [`${prefix}_gorging`, `${prefix}_feast`]
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== `${prefix}_feast`) return
        const target = targets.find(t => t.side === 'ally' && !t.dead)
        if (!target) return
        const stolen = Math.min(atkCap, Math.round(target.base.atk))
        sim.addBuff(target, { id: 'god_devour', name: 'Devoured', mods: [
          { stat: 'maxRestorablePct', value: -maxRestore }, { stat: 'atkFlat', value: -stolen },
        ], turns: Infinity, sourceId: self.id, debuff: true } as never)
        sim.addBuff(self, { id: 'god_full', name: 'Full', mods: [{ stat: 'atkFlat', value: stolen }], turns: Infinity, sourceId: self.id })
        const rt = sim.rt(self) as Record<string, unknown>
        rt.godHits = 0
        rt.godDevourId = target.id
        rt.godDevourBase = Math.round(target.base.atk)
        rt.godDevourVal = stolen
      },
      onHitTaken(sim, self, attacker) {
        if (!sim.hasBuff(self, 'god_full')) return
        const rt = sim.rt(self) as Record<string, unknown>
        const n = ((rt.godHits as number) ?? 0) + 1
        rt.godHits = n
        const val = (rt.godDevourVal as number) ?? 0
        const stage = Math.max(0, Math.floor(val * (1 - n / 6)))
        const fullB = self.buffs.find(b => b.id === 'god_full')
        if (fullB) fullB.mods = [{ stat: 'atkFlat', value: stage }]
        const dev = sim.allies('ally').find(u => u.id === rt.godDevourId)
        if (dev) {
          const db = dev.buffs.find(b => b.id === 'god_devour')
          if (db) db.mods = [{ stat: 'maxRestorablePct', value: -maxRestore * (1 - n / 6) }, { stat: 'atkFlat', value: -stage }]
          if (!dev.dead) sim.heal(dev, Math.floor(dev.maxHp * maxRestore / 6), dev)
        }
        if (n >= 6) {
          sim.removeBuff(self, 'god_full')
          rt.godHits = 0
          for (const a of sim.allies('ally')) sim.removeBuff(a, 'god_devour')
          if (attacker && attacker.side === 'ally' && !attacker.dead) {
            const baseAtk = (rt.godDevourBase as number) ?? Math.round(attacker.base.atk)
            const reward = Math.min(500, Math.round(baseAtk * 0.5))
            if (reward > 0) sim.addBuff(attacker, { id: 'god_full_reward', name: 'Devour Released', mods: [{ stat: 'atkFlat', value: reward }], turns: 3, sourceId: self.id })
          }
        }
      },
      onBreak(sim, self) {
        if (!sim.hasBuff(self, 'god_full')) return
        const rt = sim.rt(self) as Record<string, unknown>
        const dev = sim.allies('ally').find(u => u.id === rt.godDevourId)
        sim.removeBuff(self, 'god_full')
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'god_devour')
        rt.godHits = 0
        if (dev && !dev.dead) {
          sim.heal(dev, Math.floor(dev.maxHp * maxRestore), dev)
          const baseAtk = (rt.godDevourBase as number) ?? Math.round(dev.base.atk)
          const exp = Math.min(500, Math.round(baseAtk * 0.5))
          if (exp > 0) sim.addBuff(dev, { id: 'god_expiation', name: 'Rite of Expiation', mods: [{ stat: 'atkFlat', value: exp }], turns: 3, sourceId: self.id })
          sim.log(`${dev.name}: Devour released — healed and gained Rite of Expiation (+${exp} ATK)`)
        }
      },
    },
  }
}

/** Rocking Rebel / (Bug) shared authored behavior. */
function rockingRebel(variant: 'base' | 'bug'): EnemyBehavior {
  const prefix = variant === 'base' ? 'rebel' : 'rebelB'
  const bug = variant === 'bug'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_left`, name: 'Sweep the Left!', targetRule: 'sweepLeft', effects: [{ op: 'sweep', mult: 2.8, elem: 'Imaginary' }] },
    { id: `${prefix}_right`, name: 'Sweep the Right!', targetRule: 'sweepRight', effects: [{ op: 'sweep', mult: 2.8, elem: 'Imaginary' }] },
    { id: `${prefix}_rehearsal`, name: 'Performance Rehearsal', targetRule: 'self', effects: [] },
    { id: `${prefix}_rock`, name: 'Time to Rock!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }] },
    { id: `${prefix}_hype`, name: 'Get Hyped!', targetRule: 'self', effects: [] },
    { id: `${prefix}_madness`, name: 'Music Madness', targetRule: 'self', effects: [] },
  ]
  const seq = [`${prefix}_right`, `${prefix}_rehearsal`, `${prefix}_left`, `${prefix}_hype`]
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        const rrt = rt as unknown as Record<string, unknown>
        if (sim.hasBuff(actor, 'rebel_charging')) return behavior.abilities.find(a => a.id === `${prefix}_rock`)
        let id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        const otherCharging = sim.allies(actor.side).some(u => !u.dead && u.id !== actor.id
          && u.name.startsWith('Rocking Rebel') && sim.hasBuff(u, 'rebel_charging'))
        if (id === `${prefix}_rehearsal` && otherCharging) id = `${prefix}_left`
        void rrt
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onBattleStart(sim, self) { sim.advance(self, 0.75) },
      onAhaInstant(sim, self) {
        sim.addBuff(self, { id: 'rebel_frenzy', name: 'Frenzied Rendition', mods: [], turns: Infinity, sourceId: self.id })
        if (sim.hasBuff(self, 'rebel_charging')) {
          sim.removeBuff(self, 'rebel_charging')
          sim.addBuff(self, { id: 'rebel_aha_break', name: 'Charging Interrupted', mods: [{ stat: 'vulnAll', value: 0.40 }], turns: 2, debuff: true, sourceId: self.id })
          sim.gainPunchline(10, self)
          sim.log(`${self.name}: Aha Instant interrupts Charging (+40% DMG taken, +10 Punchline, Frenzy)`)
        }
      },
      onBreak(sim, self) {
        if (sim.hasBuff(self, 'rebel_charging')) {
          sim.removeBuff(self, 'rebel_charging')
          sim.log(`${self.name}: Weakness Break dispels Charging (no Punchline/DMG taken bonus)`)
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === `${prefix}_rehearsal`) {
          sim.addBuff(self, { id: 'rebel_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Performance Rehearsal — Charging (next action Time to Rock!)`)
          return
        }
        if (ability?.id === `${prefix}_rock`) {
          sim.removeBuff(self, 'rebel_charging')
          return
        }
        if (ability?.id !== `${prefix}_hype`) return
        if (sim.hasBuff(self, 'rebel_frenzy')) {
          for (const a of sim.allies(self.side)) {
            if (a.dead || a.id === self.id) continue
            sim.hit(self, a, {
              type: 'skill', elem: 'Imaginary', flat: Math.round(self.maxHp * 0.10), canCrit: false,
              toughDmg: 40, label: 'Get Hyped! (Frenzy)',
            })
            if (a.dead) continue
            sim.applyDebuff(self, a, 0.5, () => sim.addBuff(a, {
              id: 'rebel_revelry', name: 'Revelry', mods: [], turns: 2, debuff: true, sourceId: self.id,
            } as never), 'Revelry', 'Control')
          }
          sim.gainPunchline(10, self)
          sim.log(`${self.name}: Get Hyped! (Frenzy) hits other enemies; +10 Punchline`)
        } else {
          for (const a of sim.allies(self.side)) {
            if (a.dead || a.id === self.id) continue
            const mods: Array<{ stat: 'spdPct' | 'dmgAll'; value: number }> = [{ stat: 'spdPct', value: 0.50 }]
            if (bug) mods.push({ stat: 'dmgAll', value: 0.50 })
            sim.addBuff(a, { id: 'rebel_hype', name: 'Get Hyped!', mods: mods as never, turns: 1, sourceId: self.id })
            if (bug) sim.queueEnemyExtraAction(a)
          }
          sim.log(`${self.name}: Get Hyped! — other enemies SPD +50%${bug ? ', DMG +50%, Extra Action' : ''}`)
        }
        void targets
      },
    },
  }
}

/** Cloud Knight Lieutenant: Yanqing shared base/Complete profile. */
function yanqingBoss(variant: 'base' | 'complete'): EnemyBehavior {
  const prefix = variant === 'base' ? 'yanqing' : 'yanqingC'
  const complete = variant === 'complete'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${prefix}_wind`, name: 'Rapturous Wind', targetRule: 'single', effects: [{ op: 'attack', mult: complete ? 2.0 : 3.5, elem: 'Ice' }] },
    { id: `${prefix}_ironthorn`, name: 'Ironthorn', targetRule: 'single', effects: [
      { op: 'attack', mult: complete ? 3.5 : 4.0, elem: 'Ice' },
      { op: 'control', kind: 'Freeze', chance: 1.0, turns: 1, mult: 1.2 },
    ] },
    { id: `${prefix}_ballad`, name: 'Ballad of Formation Breaker', targetRule: 'blast', effects: [
      { op: 'blast', mult: complete ? 3.0 : 4.0, adjMult: complete ? 2.0 : 2.5, elem: 'Ice' },
    ] },
    { id: `${prefix}_swallow`, name: 'Swallow Return', targetRule: 'self', cooldown: 3, effects: [
      { op: 'summon', names: ['Flying Sword'], count: 4, initialBuff: { id: 'yanqing_formation_core', name: 'Formation Core', mods: [], turns: Infinity } },
    ] },
    { id: `${prefix}_advance`, name: complete ? 'Qi Advance' : 'Verging Edge', targetRule: 'self', effects: [] },
    { id: `${prefix}_cascading`, name: 'Cascading Laceration', targetRule: 'aoe', effects: [{ op: 'aoe', mult: complete ? 4.0 : 6.25, elem: 'Ice' }] },
  ]
  if (complete) {
    abilities.push(
      { id: 'yanqingC_converge', name: 'Qi Converge', targetRule: 'self', effects: [{ op: 'lockon' }] },
      { id: 'yanqingC_aethereal', name: 'Aethereal Dreamflux', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
    )
  }
  const seq = complete
    ? ['yanqingC_wind', 'yanqingC_swallow', 'yanqingC_ballad', 'yanqingC_wind', 'yanqingC_ironthorn', 'yanqingC_advance', 'yanqingC_converge']
    : ['yanqing_wind', 'yanqing_swallow', 'yanqing_ballad', 'yanqing_wind', 'yanqing_ironthorn', 'yanqing_advance']
  const syncSwords = (sim: SimApi, self: Unit): number => {
    const swords = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Flying Sword'))
    if (swords.length) {
      if (!sim.hasBuff(self, 'yanqing_protect')) sim.addBuff(self, { id: 'yanqing_protect', name: 'Weakness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
      const spd = complete ? 60 : 50
      const sfb = self.buffs.find(b => b.id === 'yanqing_sword_formation')
      if (sfb) sfb.mods = [{ stat: 'spdFlat', value: spd }]
      else sim.addBuff(self, { id: 'yanqing_sword_formation', name: 'Sword Formation', mods: [{ stat: 'spdFlat', value: spd }], turns: Infinity, sourceId: self.id })
    } else {
      sim.removeBuff(self, 'yanqing_protect')
      sim.removeBuff(self, 'yanqing_sword_formation')
    }
    return swords.length
  }
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        const rrt = rt as unknown as Record<string, unknown>
        if (sim.hasBuff(actor, 'yanqing_charging') || sim.hasBuff(actor, 'yanqingC_charging')) {
          return behavior.abilities.find(a => a.id === `${prefix}_cascading`)
        }
        if (complete && sim.hasBuff(actor, 'yanqingC_converge')) {
          const turns = (rrt.yanqingCConverge as number) ?? 0
          if (turns <= 0) return behavior.abilities.find(a => a.id === 'yanqingC_aethereal')
          rrt.yanqingCConverge = turns - 1
        }
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onTurnStart(sim, self) { syncSwords(sim, self) },
      onAfterAttack(sim, self, targets, ability) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability?.id === `${prefix}_swallow`) { syncSwords(sim, self); return }
        if (ability?.id === `${prefix}_advance`) {
          sim.addBuff(self, { id: `${prefix}_charging`, name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          return
        }
        if (ability?.id === `${prefix}_cascading`) {
          sim.removeBuff(self, `${prefix}_charging`)
          return
        }
        if (complete && ability?.id === 'yanqingC_wind') {
          const gain = (u: Unit): void => {
            const b = u.buffs.find(x => x.id === 'yanqing_chilling_light')
            if (b) b.stacks = (b.stacks ?? 1) + 1
            else sim.addBuff(u, { id: 'yanqing_chilling_light', name: 'Chilling Light', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          }
          gain(self)
          for (const sw of sim.allies(self.side)) if (!sw.dead && sw.name.startsWith('Flying Sword')) gain(sw)
          return
        }
        if (complete && ability?.id === 'yanqingC_converge') {
          rt.yanqingCConverge = 2
          sim.addBuff(self, { id: 'yanqingC_converge', name: 'Qi Converge', mods: [], turns: Infinity, sourceId: self.id })
          return
        }
        if (complete && ability?.id === 'yanqingC_aethereal') {
          sim.removeBuff(self, 'yanqingC_converge')
          const target = targets.find(t => t.side === 'ally' && !t.dead)
          const swords = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Flying Sword'))
          if (target) {
            for (const _sw of swords) {
              if (target.dead) break
              sim.hit(self, target, { type: 'skill', mult: 3.0, elem: 'Ice', label: 'Aethereal Dreamflux' })
            }
          }
          for (const sw of swords) sim.unregisterUnit(sw.id, { removedBy: 'Aethereal Dreamflux' })
          syncSwords(sim, self)
        }
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith('Flying Sword')) return
        const left = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Flying Sword')).length
        if (left > 0) { syncSwords(sim, self); return }
        syncSwords(sim, self)
        const next = Math.max(1, self.hp - Math.floor(self.maxHp * 0.10))
        if (next < self.hp) {
          sim.hpDamage(self, self.hp - next, 'true', { floor: 0 })
          sim.log(`${self.name}: all Flying Swords destroyed — loses 10% Max HP (cannot be defeated)`)
        }
      },
    },
  }
}

function blackTideChampion(variant: 'base' | 'bug'): EnemyBehavior {
  const p = variant === 'base' ? 'champion' : 'championB'
  const bug = variant === 'bug'
  const abilities: EnemyBehavior['abilities'] = [
    { id: `${p}_dreadtide`, name: 'Dreadtide', targetRule: 'blast', effects: [
      { op: 'blast', mult: bug ? 4.0 : 3.5, adjMult: 3.0, elem: 'Physical' },
      { op: 'corrosion', to: 'all', hpRatio: 0.5 },
    ] },
    { id: `${p}_marble`, name: 'Cast Marble', targetRule: 'single', effects: [
      { op: 'attack', mult: bug ? 4.5 : 4.0, elem: 'Physical' },
      { op: 'corrosion', to: 'targets', hpRatio: 0.5 },
    ] },
    { id: `${p}_clash`, name: 'Fatal Clash', targetRule: 'single', effects: [] },
    { id: `${p}_breaker`, name: 'Spirit Breaker', targetRule: 'aoe', effects: [
      { op: 'aoe', mult: bug ? 6.0 : 5.0, elem: 'Physical' },
      { op: 'corrosion', to: 'all', hpRatio: 0.5 },
    ] },
    { id: `${p}_fated`, name: 'Fated End', targetRule: 'self', effects: [] },
  ]
  const seq = [`${p}_dreadtide`, `${p}_clash`, `${p}_marble`]
  return {
    abilities,
    ai: {
      choose(sim, actor, rt, behavior) {
        const rrt = rt as unknown as Record<string, unknown>
        if (actor.buffs.some(b => b.id === 'champion_duel')) {
          const turns = (rrt.duelTurns as number) ?? 0
          if (turns <= 0) return behavior.abilities.find(a => a.id === `${p}_breaker`)
          rrt.duelTurns = turns - 1
        }
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        const alreadyDuel = actor.buffs.some(b => b.id === 'champion_duel')
        return behavior.abilities.find(a => a.id === (id === `${p}_clash` && alreadyDuel ? `${p}_marble` : id))
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.duelTurns = 0
        rt.duelTarget = undefined
        rt.duelDamage = 0
      },
      onAfterAttack(sim, self, targets, ability) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability?.id === `${p}_clash`) {
          const target = targets.find(t => t.side === 'ally' && !t.dead)
          if (!target) return
          rt.duelTurns = bug ? 2 : 3
          rt.duelTarget = target.id
          rt.duelDamage = 0
          sim.addBuff(self, { id: 'champion_duel', name: 'Duel', mods: [], turns: Infinity, sourceId: self.id })
          sim.addBuff(target, { id: 'champion_duel', name: 'Duel', mods: [], turns: Infinity, debuff: true, sourceId: self.id })
          for (const u of sim.allies('ally')) {
            if (u.dead || u.id === target.id || sim.rt(u).ownerId !== target.id) continue
            sim.addBuff(u, { id: 'champion_duel', name: 'Duel', mods: [], turns: Infinity, debuff: true, sourceId: self.id })
          }
          sim.log(`${self.name}: Fatal Clash — Duel with ${target.name} (${rt.duelTurns} turns)`)
          return
        }
        if (ability?.id === `${p}_breaker`) {
          sim.removeBuff(self, 'champion_duel')
          for (const t of sim.allies('ally')) {
            sim.removeBuff(t, 'champion_duel')
            if (t.buffs.some(b => b.id === 'champion_duel') && !t.dead) continue
          }
          rt.duelTurns = 0
          rt.duelTarget = undefined
          sim.log(`${self.name}: Spirit Breaker ends the Duel`)
        }
      },
      onHitTaken(sim, self, attacker, _ability, hit) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (!self.buffs.some(b => b.id === 'champion_duel') || !attacker || attacker.dead) return
        if (rt.duelTarget !== attacker.id) return
        const dmg = hitFactAmount(sim.facts, hit, self.id, attacker.id)
        const total = ((rt.duelDamage as number) ?? 0) + dmg
        rt.duelDamage = total
        if (total < self.maxHp * 0.30) return
        rt.duelTurns = 0
        rt.duelTarget = undefined
        sim.removeBuff(self, 'champion_duel')
        for (const t of sim.allies('ally')) {
          sim.removeBuff(t, 'champion_duel')
          if (!t.dead && t.kind === 'char') {
            sim.addBuff(t, { id: 'champion_honor', name: 'Honor', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: 2, sourceId: self.id })
          }
        }
        sim.log(`${self.name}: Duel lost — Honor granted to the team (+20% DMG 2t)`)
      },
      onAllyDeath(sim, self, dead) {
        if (dead.id === self.id) return
        sim.addBuff(self, { id: 'champion_morale', name: 'Morale', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        sim.log(`${self.name}: Morale +1 stack (+20% DMG)`)
      },
    },
  }
}

function corrodedDaemon(): EnemyBehavior {
  return {
    abilities: [
      { id: 'daemon_landslide', name: 'Shredding Landslide', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.0, elem: 'Physical' },
        { op: 'corrosion', to: 'targets', hpRatio: 0.5 },
      ] },
      { id: 'daemon_descending', name: 'Descending Decay', targetRule: 'random', effects: [
        { op: 'bounce', mult: 2.4, hits: 4, elem: 'Physical' },
        { op: 'corrosion', to: 'all', hpRatio: 0.5 },
      ] },
      { id: 'daemon_filtheater', name: 'Filth Eater', targetRule: 'self', effects: [] },
      { id: 'daemon_depravation', name: 'Depravation', targetRule: 'self', effects: [] },
      { id: 'daemon_surge', name: 'Torrential Surge', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Physical' }] },
      { id: 'daemon_impurify', name: 'Impurify', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (actor.buffs.some(b => b.id === 'daemon_ominous')) return behavior.abilities.find(a => a.id === 'daemon_surge')
        const filth = actor.buffs.find(b => b.id === 'daemon_filth')?.stacks ?? 0
        if (actor.buffs.some(b => b.id === 'daemon_depravation_ready') || filth >= 3) {
          return behavior.abilities.find(a => a.id === 'daemon_depravation')
        }
        const seq = ['daemon_landslide', 'daemon_descending', 'daemon_filtheater']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'daemon_filtheater') {
          const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
          const target = chars.filter(u => corrosionAmount(u) > 0).sort((a, b) => corrosionAmount(b) - corrosionAmount(a))[0]
          if (target) {
            const amt = corrosionAmount(target)
            sim.removeBuff(target, CORROSION_ID)
            const b = self.buffs.find(x => x.id === 'daemon_filth')
            const next = Math.min(3, (b?.stacks ?? 0) + 1)
            if (b) b.stacks = next
            else sim.addBuff(self, { id: 'daemon_filth', name: 'Filth', mods: [], turns: Infinity, stacks: 1, maxStacks: 3, sourceId: self.id })
            sim.log(`${self.name}: Filth Eater absorbs ${amt} Corrosion from ${target.name} — Filth ${next}/3`)
            if (next >= 3) {
              sim.addBuff(self, { id: 'daemon_depravation_ready', name: 'Depravation Ready', mods: [], turns: Infinity, sourceId: self.id })
              sim.log(`${self.name}: Filth reaches 3 — Depravation ready`)
            }
          } else {
            sim.addBuff(self, { id: 'daemon_filth_fail', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.30 }], turns: 1, debuff: true, sourceId: self.id })
            sim.log(`${self.name}: Filth Eater finds no Corrosion — DEF −30% for 1 turn`)
          }
          return
        }
        if (ability?.id === 'daemon_depravation') {
          sim.removeBuff(self, 'daemon_depravation_ready')
          sim.removeBuff(self, 'daemon_filth')
          sim.addBuff(self, { id: 'daemon_ominous', name: 'Ominous Degeneration', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Depravation — Torrential Surge next action`)
          return
        }
        if (ability?.id === 'daemon_surge') {
          sim.removeBuff(self, 'daemon_ominous')
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            sim.applyCorrosion(self, t, Math.floor(t.maxHp * 0.20), 'daemon_surge', 'Torrential Surge')
          }
          sim.log(`${self.name}: Torrential Surge converts 20% Max HP to Corrosion on all targets`)
        }
      },
      onBreak(sim, self) {
        if (!self.buffs.some(b => b.id === 'daemon_ominous')) return
        sim.removeBuff(self, 'daemon_ominous')
        sim.addBuff(self, { id: 'daemon_depravation_ready', name: 'Depravation Ready', mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name}: Weakness Break after Depravation — recharges Depravation`)
      },
    },
  }
}

function banacademicStaff(complete: boolean): EnemyBehavior {
  const p = complete ? 'staffC' : 'staff'
  const reportId = `${p}_report`
  const isPack = (n: string): boolean => /Blaznana|Banacademic/.test(n)
  return {
    abilities: [
      { id: reportId, name: 'To the Doctor: Banacademic Report', targetRule: 'aoe', effects: [
        { op: 'buff', to: 'allies', buff: { id: `${p}_report_atk`, name: 'Report ATK Up', mods: [{ stat: 'atkPct', value: 0.20 }], turns: 1 } },
        { op: 'drainEnergyPct', pct: 0.20 },
        { op: 'sp', delta: -1 },
        { op: 'aoe', mult: 2.0, elem: 'Quantum' },
        { op: 'aoe', mult: 2.0, elem: 'Fire' },
        { op: 'debuff', chance: 0.50, buff: { id: `${p}_slow`, name: 'Slow', mods: [{ stat: 'spdPct', value: -0.20 }], turns: 2 } },
        { op: 'dot', kind: 'Burn', mult: 0.5, stacks: 3, turns: 3, chance: 1.0 },
      ] },
      { id: `${p}_pride`, name: 'Pride of the Monkey Pack', targetRule: 'self', effects: [] },
      { id: `${p}_curriculum`, name: 'Banacademic Curriculum', targetRule: 'self', effects: [] },
    ],
    ai: sequenceAI([reportId]),
    onCountdownEnd(sim, self) {
      for (const u of sim.allies(self.side)) {
        if (u.dead || !isPack(u.name)) continue
        if (u.buffs.some(b => b.id === BANACADEMIC_OFFCLASS)) {
          sim.removeBuff(u, BANACADEMIC_OFFCLASS)
          sim.addBuff(u, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id })
        }
        while (sim.dispel(u)) { /* clear CC debuffs */ }
        if (u.broken) sim.restoreToughness(u)
      }
      const report = (sim.mechanics.behaviorOf(self)?.abilities ?? []).find(a => a.id === reportId)
      if (report) {
        const targets = sim.allies('ally').filter(u => !u.dead)
        sim.mechanics.executeAbility(self, report, targets)
      }
      sim.log(`${self.name}: End-of-Semester Dinner resolves`)
    },
    passive: {
      onBattleStart(sim, self) {
        const pack = sim.allies(self.side).filter(u => !u.dead && isPack(u.name))
        let assistants = 0
        for (const u of pack) {
          if (u.id === self.id) continue
          if (u.name.includes('Charmony BananAdvisor')) sim.advance(u, 0.60)
          else if (u.name.includes('Assistanana')) {
            if (assistants === 0) sim.advance(u, 0.20)
            else sim.delay(u, 0.50)
            assistants++
          } else if (u.name.includes('Fortune BananAdvisor')) sim.delay(u, 0.10)
          else if (u.name.includes('Dreamweaver BananAdvisor')) sim.delay(u, 0.80)
        }
      },
      onTurnStart(sim, self) {
        for (const u of sim.allies(self.side)) {
          if (!u.dead && isPack(u.name)) {
            if (complete && u.buffs.some(b => b.id === BANACADEMIC_CLASSROOM)) {
              const tally = u.buffs.find(b => b.id === 'switch_tally')
              if (!tally) sim.addBuff(u, { id: 'switch_tally', name: 'Switch Tally', mods: [], turns: Infinity, stacks: 5, maxStacks: 5, sourceId: self.id })
              else tally.stacks = Math.max(0, (tally.stacks ?? 1) - 1)
            }
          }
        }
        const rt = sim.rt(self) as Record<string, unknown>
        if (!rt.staffDinnerAdded && self.hp / Math.max(1, self.maxHp) <= 0.5) {
          rt.staffDinnerAdded = true
          const timer = sim.mechanics.scheduleCountdown(self, 'End-of-Semester Dinner', self.base.spd, 0.25)
          rt.staffDinnerId = timer.id
        }
      },
      onAllyBreak(sim, self, ally) {
        if (!isPack(ally.name)) return
        const rt = sim.rt(self) as Record<string, unknown>
        const timer = sim.units().find(u => u.id === rt.staffDinnerId)
        if (timer) sim.delay(timer, 0.15)
      },
      ...(complete ? {
        onBreak(sim, self) {
          sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.10)), 'true', { floor: 0 })
          for (const u of sim.allies(self.side)) {
            if (u.dead || u.id === self.id || !isPack(u.name)) continue
            sim.delay(u, 0.50)
          }
          sim.log(`${self.name}: Regular Examination — self-damage and Banacademic action delay`)
        },
      } : {}),
    },
  }
}

function applyDeerVigorOverflow(sim: SimApi, self: Unit, pct: number): void {
  const rt = sim.rt(self) as Record<string, unknown>
  let stacks = (rt._vigorStacks as number) ?? 0
  let gained = 0
  for (const b of self.buffs ?? []) {
    const bb = b as unknown as { _vigorCounted?: boolean; debuff?: boolean; sourceId?: string }
    if (bb._vigorCounted) continue
    if (bb.debuff) continue
    if (!bb.sourceId || bb.sourceId === self.id) continue
    const src = sim.units().find(u => u.id === bb.sourceId)
    if (!src || src.side === self.side) continue
    bb._vigorCounted = true
    gained++
  }
  const applyTo = (u: Unit): void => {
    if (!u || u.dead) return
    sim.removeBuff(u, 'deer_vigor_overflow')
    sim.addBuff(u, { id: 'deer_vigor_overflow', name: 'Vigor Overflow', mods: [{ stat: 'dmgAll', value: pct * stacks }], turns: Infinity, stacks, maxStacks: 999, sourceId: self.id } as never)
  }
  if (gained > 0) {
    stacks += gained
    rt._vigorStacks = stacks
    applyTo(self)
    for (const u of sim.allies(self.side)) {
      if (!u.dead && /^Twig of /.test(u.name)) applyTo(u)
    }
    return
  }
  if (stacks > 0) {
    for (const u of sim.allies(self.side)) {
      if (!u.dead && /^Twig of /.test(u.name) && !sim.hasBuff(u, 'deer_vigor_overflow')) applyTo(u)
    }
  }
}

// ---- Aventurine (base/Complete) gamble helpers ----
// Raw: dice hits give 1-6 points (gem cap 10). Base Bet resolves after gambler's turn end;
// Base Mad Party / Complete gambles resolve on Aventurine's next turn (Complete also keeps
// points/odds model). Winner: full Energy + Ultimate activated + Favored by Fortune / Fenge Gift.
// Loser: Down on Your Luck / Fenge Curse and attacked by Loser's Time Is Over / Winner Takes It All.
function resolveAventurineGamble(sim: any, self: Unit): void {
  const rt = sim.rt(self) as Record<string, unknown>
  const g = rt.aventGamble as {
    kind: 'bet' | 'mad_party' | 'mad_abyss'
    mode: 'base' | 'complete'
    gamblerIds: string[]
    dieIds: string[]
    points: Record<string, number>
    ownerRoll: number
    odds: number
    oddsCap: number
    resolved?: boolean
  } | undefined
  if (!g || g.resolved) return
  g.resolved = true

  const chars = sim.allies('ally').filter((t: Unit) => t.kind === 'char' && !t.dead)
  const gamblerSet = new Set(g.gamblerIds)
  const gamblers = chars.filter((t: Unit) => gamblerSet.has(t.id))
  const losers: Unit[] = []
  const winners: Unit[] = []

  if (g.kind === 'mad_abyss') {
    // Complete Bar 3: compare sum of all targets' numbers vs Aventurine's number.
    const sum = gamblers.reduce((n: number, t: Unit) => n + (g.points[t.id] ?? 0), 0)
    const owner = g.ownerRoll
    sim.log(`${self.name}: Mad Abyss resolve (sum ${sum} vs ${owner}, odds ${g.odds})`)
    if (sum > owner) winners.push(...gamblers)
    else if (sum < owner) losers.push(...gamblers)
    // tie -> no effect
  } else {
    for (const t of gamblers) {
      const p = g.points[t.id] ?? 0
      if (p > g.ownerRoll) winners.push(t)
      else if (p < g.ownerRoll) losers.push(t)
      // tie: no effect
    }
    sim.log(`${self.name}: Gamble resolve (${g.kind}, owner ${g.ownerRoll}, odds ${g.odds})`)
  }

  // Apply outcome buffs and actions.
  const allTargets = chars
  const applyWin = (t: Unit) => {
    if (g.mode === 'complete') {
      // Eyes Thrice (phase 3): all targets receive stacks per winner.
      const recipients = g.kind === 'mad_abyss' ? allTargets : [t]
      for (const r of recipients) {
        const prev = r.buffs.find((b: any) => b.id === 'fenges_gift')
        const stacks = Math.min(99, (prev?.stacks ?? 0) + g.odds)
        if (prev) prev.stacks = stacks
        else sim.addBuff(r, { id: 'fenges_gift', name: "Fenge's Gift", mods: [{ stat: 'dmgAll', value: 0.15 }], turns: Infinity, stacks, maxStacks: 99, sourceId: self.id })
        sim.logger.emit({ type: 'BUFF_APPLIED', source: self.name, target: r.name, sourceId: self.id, targetId: r.id, payload: { id: 'fenges_gift', name: "Fenge's Gift", stacks, reason: 'gamble_win' } })
      }
    } else {
      sim.addBuff(t, { id: 'favored_by_fortune', name: 'Favored by Fortune', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1, sourceId: self.id })
    }
    // Full Energy + Ultimate activated (raw: "Ultimate activated").
    const maxE = (t.maxEnergy ?? 0)
    if (maxE > 0 && (t.energy ?? 0) < maxE) {
      // gainEnergyRaw avoids ERR scaling ambiguity for forced-full reward.
      (sim as any).gainEnergyRaw?.(t, maxE - (t.energy ?? 0))
      if ((t.energy ?? 0) < maxE) (sim as any).gainEnergyFlat?.(t, maxE - (t.energy ?? 0))
      if ((t.energy ?? 0) < maxE) (t as any).energy = maxE
    }
    sim.activateAllyUlt(t)
    sim.log(`${t.name} wins the Gamble: Ultimate activated${g.mode === 'base' ? ' + Favored by Fortune' : ` + Fenge's Gift (+${g.odds})`}`)
  }
  const applyLose = (t: Unit) => {
    if (g.mode === 'complete') {
      const recipients = g.kind === 'mad_abyss' ? allTargets : [t]
      for (const r of recipients) {
        const prev = r.buffs.find((b: any) => b.id === 'fenges_curse')
        const stacks = Math.min(99, (prev?.stacks ?? 0) + g.odds)
        if (prev) prev.stacks = stacks
        else sim.addBuff(r, { id: 'fenges_curse', name: "Fenge's Curse", mods: [{ stat: 'vulnAll', value: 0.02 }], turns: Infinity, stacks, maxStacks: 99, sourceId: self.id, debuff: true })
        sim.logger.emit({ type: 'DEBUFF_APPLIED', source: self.name, target: r.name, sourceId: self.id, targetId: r.id, payload: { id: 'fenges_curse', name: "Fenge's Curse", stacks, reason: 'gamble_lose' } })
      }
    } else {
      sim.addBuff(t, { id: 'down_on_your_luck', name: 'Down on Your Luck', mods: [{ stat: 'vulnAll', value: 0.20 }], turns: 1, sourceId: self.id, debuff: true })
    }
    sim.log(`${t.name} loses the Gamble${g.mode === 'base' ? ': Down on Your Luck' : `: Fenge's Curse (+${g.odds})`}`)
  }

  for (const t of winners) applyWin(t)
  for (const t of losers) applyLose(t)

  // Base bar2: lock on to previous Gamble Banquet loser for T3 high-power single.
  if (g.mode === 'base' && g.kind === 'mad_party') {
    rt.aventLockLoserId = losers[0]?.id
  }

  // Attack losers.
  if (losers.length > 0) {
    if (g.mode === 'base' && g.kind === 'bet') {
      for (const t of losers) {
        sim.hit(self, t, { type: 'skill', elem: 'Imaginary', mult: 5.7, toughnessReduction: 30, label: "The Loser's Time Is Over" })
        sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'imprisonment', name: 'Imprisonment', mods: [], turns: 1, sourceId: self.id, debuff: true }), 'Imprisonment')
        sim.delay(t, 0.30)
      }
    } else if (g.mode === 'base' && g.kind === 'mad_party') {
      for (const t of losers) {
        sim.hit(self, t, { type: 'skill', elem: 'Imaginary', mult: 5.7, toughnessReduction: 30, label: 'The Winner Takes It All' })
        sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'imprisonment', name: 'Imprisonment', mods: [], turns: 1, sourceId: self.id, debuff: true }), 'Imprisonment')
        sim.delay(t, 0.30)
      }
    } else {
      // Complete: Loser's Time Is Over (single, bet) or Winner Takes It All (losers only, mad party/abyss).
      const mult = 5.0
      for (const t of losers) {
        sim.hit(self, t, { type: 'skill', elem: 'Imaginary', mult, toughnessReduction: 30, label: g.kind === 'bet' ? "The Loser's Time Is Over" : 'The Winner Takes It All' })
        sim.applyDebuff(self, t, 1.5, () => sim.addBuff(t, { id: 'imprisonment', name: 'Imprisonment', mods: [], turns: 1, sourceId: self.id, debuff: true }), 'Imprisonment')
        sim.delay(t, 0.50)
      }
    }
  }

  // Exploded dice damage to Aventurine after Gamble (Complete raw). Exact % unknown locally; use 3% Max HP per exploded die (authored, documented).
  if (g.mode === 'complete') {
    const exploded = ((rt.aventExplodedDice as string[] | undefined) ?? []).length
    if (exploded > 0 && !self.dead) {
      const dmg = Math.max(1, Math.round(self.maxHp * 0.03 * exploded))
      sim.hpDamage(self, dmg, 'normal', { floor: 0 })
      sim.log(`${self.name} takes ${dmg} self-damage from ${exploded} exploded die/dice (Influx of Fortuity)`)
      sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { stat: 'hp', reason: 'influx_exploded_dice', dice: exploded, amount: dmg, hp: self.hp } })
    }
    rt.aventExplodedDice = []
  }

  // Cleanup.
  self.untargetable = false
  sim.removeBuff(self, 'avent_gamble_host')
  for (const t of chars) {
    sim.removeBuff(t, 'look_dont_speak')
    sim.removeBuff(t, 'gamble_in')
    sim.removeBuff(t, 'aon_points')
  }
  // Remove spawned dice.
  for (const id of g.dieIds) {
    const d = sim.find(id)
    if (!d || d.dead) continue
    d.dead = true
    d.hp = 0
    d.untargetable = true
    sim.logger.emit({ type: 'SUMMON_DESPAWNED', source: self.name, target: d.name, sourceId: self.id, targetId: d.id, payload: { reason: 'gamble_end' } })
  }
  // Reset action order after gamble to keep deterministic next pick? no.
  rt.aventGamble = undefined
}


function applyTransmissionPheromone(sim: any, source: Unit): void {
  for (const a of sim.allies(source.side)) {
    if (a.dead || !a.name.startsWith('Swarm: True Sting')) continue
    const b = a.buffs.find((x: any) => x.id === 'transmission_pheromone')
    if (b) b.stacks = Math.min(99, (b.stacks ?? 1) + 1)
    else sim.addBuff(a, { id: 'transmission_pheromone', name: 'Transmission Pheromone', mods: [{ stat: 'dmgAll', value: 0.08 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: source.id })
  }
}

export const BOSS_BEHAVIORS: Record<string, EnemyBehavior> = {
  'Dark Sun Gryphon': {
    abilities: [
      { id: 'gryphon_blacklight', name: 'Blacklight Emission', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.0, elem: 'Wind' },
        { op: 'corrosion', to: 'all', hpRatio: 0.5 },
      ] },
      { id: 'gryphon_icon', name: 'Icon of Evernight', targetRule: 'self', effects: [
        { op: 'summon', names: ["Black Tide's Decrepit Bow"], display: 'Eclipse Archer', count: 2 },
      ] },
      { id: 'gryphon_prophecy', name: 'Prophecy of the Eclipse', targetRule: 'self', cast: 1, effects: [] },
      { id: 'gryphon_carol', name: 'Carol of Heat Death', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Wind' }] },
    ],
    // T1 Blacklight Emission(+Corrosion) -> Icon of Evernight(2 Archers); T2 Blacklight -> Prophecy;
    // T3 Carol of Heat Death then Archers follow every Gryphon attack with Arrow of the Foul Tide.
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'gryphon_charging')) return behavior.abilities.find(a => a.id === 'gryphon_carol')
        const seq = ['gryphon_blacklight', 'gryphon_icon', 'gryphon_blacklight', 'gryphon_prophecy']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'gryphon_prophecy') {
          sim.addBuff(self, { id: 'gryphon_charging', name: 'The Dead Winds Cometh', mods: [], turns: Infinity, sourceId: self.id })
          return
        }
        if (ability?.id === 'gryphon_carol') {
          sim.removeBuff(self, 'gryphon_charging')
          for (const t of sim.livingEnemiesOf(self)) {
            if (t.dead) continue
            const amt = corrosionAmount(t)
            if (amt > 0) {
              sim.hpDamage(t, amt, 'true', { floor: 0 })
              sim.removeBuff(t, CORROSION_ID)
              sim.log(`${t.name}: Carol of Heat Death corroses ${amt} HP`)
            }
          }
        }
        if (ability?.id === 'gryphon_blacklight' || ability?.id === 'gryphon_carol') {
          const archers = sim.allies(self.side).filter(u => !u.dead && u.name.includes('Eclipse Archer'))
          for (const ar of archers) {
            if (ar.broken || ar.dots.some(d => d.kind === 'Freeze' || d.kind === 'Imprisonment')) continue
            const bow = sim.mechanics.behaviorOf("Black Tide's Decrepit Bow")?.abilities[0]
            if (bow) sim.mechanics.executeAbility(ar, bow, [])
          }
        }
      },
      onAllyDeath(sim, self, dead) {
        if (dead.name.includes('Eclipse Archer')) sim.hpDamage(self, Math.floor(self.maxHp * 0.12), 'true', { floor: 0 })
      },
    },
  },
  'Aurumaton Spectral Envoy': {
    abilities: [
      { id: 'envoy_adjudicate', name: 'Adjudicate', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      {
        id: 'envoy_subdue', name: 'Subdue', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.6, elem: 'Physical' },
          { op: 'debuff', chance: 0.70, buff: { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2 } },
        ],
      },
      {
        id: 'envoy_yin_yang', name: 'Revert Yin and Yang', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 3.0, elem: 'Physical' },
          { op: 'debuff', chance: 0.35, buff: { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2 } },
        ],
      },
      { id: 'envoy_soul', name: 'Soul Warrant', targetRule: 'self', effects: [] },
      { id: 'envoy_heaven', name: "Heaven's Fall", targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, _actor, rt, behavior) {
        const strong = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'strong_reverberation'))
        if (strong.length) return behavior.abilities.find(a => a.id === 'envoy_heaven')
        const seq = ['envoy_adjudicate', 'envoy_subdue', 'envoy_yin_yang']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onTargetAttacked(sim, self, _attacker, target) {
        if (target.side !== 'ally' || target.dead) return
        if (!target.buffs.some(b => b.id === 'reverberation')) return
        sim.removeBuff(target, 'reverberation')
        sim.addBuff(target, { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 1, actionLock: true, sourceId: self.id, debuff: true } as never)
        sim.delay(target, 0.70)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'envoy_heaven') return
        const targets = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'strong_reverberation'))
        for (const target of targets) {
          sim.hit(self, target, { type: 'skill', mult: 4.0, elem: 'Physical', label: "Heaven's Fall" })
          if (!target.dead) sim.hit(self, target, { type: 'skill', mult: 2.0, elem: 'Physical', label: "Heaven's Fall (Strong Reverberation)" })
          if (!target.dead) sim.removeBuff(target, 'strong_reverberation')
        }
        if (targets.length) sim.log(`${self.name}: Soul Warrant resolves Heaven's Fall`)
      },
    },
  },
  // Aurumaton Spectral Envoy (Bug): weaker Yin&Yang/Heaven's Fall than base + Summons Prison Guard (2 Wraith Wardens).
  'Aurumaton Spectral Envoy (Bug)': {
    abilities: [
      { id: 'envoy_bug_adjudicate', name: 'Adjudicate', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      {
        id: 'envoy_bug_subdue', name: 'Subdue', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.6, elem: 'Physical' },
          { op: 'debuff', chance: 0.70, buff: { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2 } },
        ],
      },
      {
        id: 'envoy_bug_yin_yang', name: 'Revert Yin and Yang', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 2.4, elem: 'Physical' },
          { op: 'debuff', chance: 0.35, buff: { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2 } },
        ],
      },
      { id: 'envoy_bug_soul', name: 'Soul Warrant', targetRule: 'self', effects: [] },
      { id: 'envoy_bug_heaven', name: "Heaven's Fall", targetRule: 'self', effects: [] },
      { id: 'envoy_bug_summon', name: 'Summons Prison Guard', targetRule: 'self', effects: [{ op: 'summon', names: ['Wraith Warden'], count: 2 }] },
    ],
    ai: {
      choose(sim, _actor, rt, behavior) {
        const strong = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'strong_reverberation'))
        if (strong.length) return behavior.abilities.find(a => a.id === 'envoy_bug_heaven')
        const seq = ['envoy_bug_adjudicate', 'envoy_bug_subdue', 'envoy_bug_yin_yang', 'envoy_bug_summon']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onTargetAttacked(sim, self, _attacker, target) {
        if (target.side !== 'ally' || target.dead) return
        if (!target.buffs.some(b => b.id === 'reverberation')) return
        sim.removeBuff(target, 'reverberation')
        sim.addBuff(target, { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 1, actionLock: true, sourceId: self.id, debuff: true } as never)
        sim.delay(target, 0.70)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'envoy_bug_heaven') return
        const targets = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'strong_reverberation'))
        for (const target of targets) {
          sim.hit(self, target, { type: 'skill', mult: 2.8, elem: 'Physical', label: "Heaven's Fall" })
          if (!target.dead) sim.hit(self, target, { type: 'skill', mult: 2.8, elem: 'Physical', label: "Heaven's Fall (Strong Reverberation)" })
          if (!target.dead) sim.removeBuff(target, 'strong_reverberation')
        }
        if (targets.length) sim.log(`${self.name}: Soul Warrant resolves Heaven's Fall`)
      },
    },
  },
  'Savage God, Mad King, Incarnation of Strife': {
    abilities: [
      { id: 'savage_lightning_spear', name: 'Lightning Spear of the Firmament', targetRule: 'single', effects: [{ op: 'attack', mult: 2.4, elem: 'Imaginary' }] },
      { id: 'savage_hewing', name: 'Hewing of the River of Souls', targetRule: 'single', effects: [{ op: 'attack', mult: 3.6, elem: 'Imaginary' }] },
      { id: 'savage_unceasing_flames', name: 'Unceasing Flames of War', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Imaginary' }] },
      { id: 'savage_sky_piercing_lance', name: 'Sky-Piercing Lance', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.2, hits: 5, elem: 'Imaginary' }] },
      { id: 'savage_worldsplitting_spine', name: 'Worldsplitting Spine', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.2, adjMult: 1.8, elem: 'Imaginary' }] },
      { id: 'savage_survivors', name: 'Survivors Unto Dead Waters', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'savage_pyre', name: 'Pyre of High Graves', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.2, elem: 'Imaginary' }] },
      { id: 'savage_ruination', name: 'Ruination of Night and Light', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.2, hits: 10, elem: 'Imaginary' }] },
      { id: 'savage_calamity', name: 'Calamity Eternal', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 0.8, elem: 'Imaginary' }] },
      { id: 'savage_realms', name: 'All Realms Leveled, All Legions to Dust', targetRule: 'aoe', effects: [{ op: 'distribute', mult: 22.0, elem: 'Imaginary' }] },
      { id: 'savage_polis', name: 'Polis Protector', targetRule: 'self', effects: [] },
      { id: 'savage_valorous', name: 'Valorous Death Before Glorious Return', targetRule: 'self', effects: [] },
    ],
    // md/data: Bar 1 odd turns single -> AoE; even turns bounce -> AoE. Bar 2 T1 single -> AoE,
    // T2 bounce -> AoE, T3 high-power AoE -> Blast.
    ai: {
      choose(sim, actor, rt, behavior) {
        const idx = rt.patternIndex ?? 0
        const bar = sim.mechanics.hpBar(actor)
        const step = idx % 2
        let id: string
        if (bar === 1) {
          const odd = Math.floor(idx / 2) % 2 === 0
          id = odd
            ? (step === 0 ? 'savage_lightning_spear' : 'savage_unceasing_flames')
            : (step === 0 ? 'savage_sky_piercing_lance' : 'savage_unceasing_flames')
        } else {
          const t = Math.floor(idx / 2) % 3
          if (t === 0) id = step === 0 ? 'savage_survivors' : 'savage_pyre'
          else if (t === 1) id = step === 0 ? 'savage_ruination' : 'savage_pyre'
          else id = step === 0 ? 'savage_pyre' : 'savage_worldsplitting_spine'
        }
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    phases: [
      {
        id: 'savage_p1', name: 'Phase 1',
        availableAbilities: ['savage_lightning_spear', 'savage_hewing', 'savage_unceasing_flames', 'savage_sky_piercing_lance', 'savage_calamity'],
      },
      {
        id: 'savage_p2', name: 'Phase 2', start: { hpBelow: 0.5 },
        availableAbilities: ['savage_worldsplitting_spine', 'savage_survivors', 'savage_pyre', 'savage_ruination', 'savage_realms'],
      },
    ],
    passive: (() => {
      const armor = warArmor()
      const corpus = titanicCorpus()
      return {
        onSpawn(sim: SimApi, self: Unit) {
          armor.onSpawn!(sim, self)
          for (const u of sim.units()) {
            if (u.side !== 'ally' || u.kind !== 'char' || u.dead) continue
            applyGlory(sim, [u], { dmgAll: 0.30, err: 0.10 })
          }
          switchToTitanicCorpus(sim, self)
        },
        onHitTaken(sim: SimApi, self: Unit, attacker: Unit, ability?: AbilityType) {
          if (titanicCorpusActive(self)) corpus.onHitTaken!(sim, self, attacker, ability)
          else armor.onHitTaken!(sim, self, attacker, ability)
        },
        onAfterAttack(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          if (ability?.id === 'savage_calamity') {
            for (const t of sim.allies('ally')) {
              if (!t.dead && t.kind === 'char') applyGlory(sim, [t], { dmgAll: 0.30, err: 0.10 })
            }
            switchToTitanicCorpus(sim, self)
            sim.addBuff(self, { id: 'savage_calamity_emp', name: 'Calamity Empowerment', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: 1, sourceId: self.id })
            sim.delay(self, 0.25)
            sim.log(`${self.name}: Calamity Eternal — Glory applied, Titanic Corpus acquired, next action delayed 25%`)
            return
          }
          if (!sim.hasBuff(self, 'savage_calamity_emp')) return
          sim.removeBuff(self, 'savage_calamity_emp')
          for (const t of targets) {
            if (!t || t.dead || t.side !== 'ally' || t.kind !== 'char') continue
            if (sim.rng() < 0.8) sim.applyOrRefreshDot(t, { kind: 'Imprisonment', elem: 'Imaginary', turns: 1, baseDmg: 0, sourceUnit: self })
          }
        },
        onTurnEnd(sim: SimApi, self: Unit) {
          if (titanicCorpusActive(self)) resetTitanicCorpus(sim, self)
          else armor.onTurnEnd!(sim, self)
        },
      }
    })(),
  },
  'Daybreak Squadron: Azurewing': daybreakSquadron('Quantum'),
  'Daybreak Squadron: Blazeweaver': daybreakSquadron('Fire'),
  'Daybreak Squadron: Cinderborne': daybreakSquadron('Physical'),
  'Daybreak Squadron: Dawnlance': daybreakSquadron('Imaginary'),
  // Banacademic Office's Charmony BananAdvisor: Classroom Channel attacks (Physical Banashment
  // blast 260%/200% + 80% Burn; Collective Banashment AoE 250% + 100% Burn; 50% Slow talent);
  // Off-Class Channel support (Monkey Yes! Holiday Activities! = +10% ATK x2 stacks/2 turns to
  // allies + Extra Action -> Monkey No! Emergency Tutoring! switches self + one random ally to
  // Classroom with Tutoring 1 turn; Tutoring blocks Disrupt Banasyllabus on hit).
  "Banacademic Office's Charmony BananAdvisor": {
    abilities: [
      {
        id: 'charm_banashment', name: 'Physical Banashment! Take This!', targetRule: 'blast',
        require: { buff: BANACADEMIC_CLASSROOM },
        effects: [
          { op: 'blast', mult: 2.6, adjMult: 2.0, elem: 'Fire' },
          { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 0.8, stackAdd: 1, stackCap: 3 },
        ],
      },
      {
        id: 'charm_collective', name: 'Collective Banashment! Take This!', targetRule: 'aoe',
        require: { buff: BANACADEMIC_CLASSROOM },
        effects: [
          { op: 'aoe', mult: 2.5, elem: 'Fire' },
          { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0, stackAdd: 1, stackCap: 3 },
        ],
      },
      {
        id: 'charm_tutoring', name: 'Monkey No! Emergency Tutoring!', targetRule: 'self',
        require: { buff: BANACADEMIC_OFFCLASS },
        effects: [],
      },
      {
        id: 'charm_holiday', name: 'Monkey Yes! Holiday Activities!', targetRule: 'self',
        require: { buff: BANACADEMIC_OFFCLASS },
        effects: [
          { op: 'buff', to: 'allies', buff: { id: 'holiday_atkup', name: 'Holiday ATK Up', mods: [{ stat: 'atkPct', value: 0.10 }], turns: 2, stacks: 2, maxStacks: 2 } },
          { op: 'extraAction', to: 'self' },
        ],
      },
      { id: 'charm_disrupt', name: 'Disrupt Banasyllabus', targetRule: 'self', effects: [] },
      { id: 'charm_banalesson', name: 'Teach Monkeys a Banalesson', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, BANACADEMIC_OFFCLASS)) {
          const id = sim.hasBuff(actor, 'banacademic_extra_action') ? 'charm_tutoring' : 'charm_holiday'
          return behavior.abilities.find(a => a.id === id)
        }
        const seq = ['charm_banashment', 'charm_collective']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id }) },
      onHitTaken(sim, self) {
        if (!sim.hasBuff(self, 'banacademic_tutoring')) banacademicDisrupt(sim, self)
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'charm_holiday') {
          sim.addBuff(self, { id: 'banacademic_extra_action', name: 'Holiday Extra Action', mods: [], turns: 1, sourceId: self.id })
          return
        }
        if (ability?.id === 'charm_tutoring') {
          sim.removeBuff(self, 'banacademic_extra_action')
          const allies = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id)
          const picked = allies.length ? allies[sim.rngInt(allies.length)] : undefined
          for (const u of [self, ...(picked ? [picked] : [])]) {
            sim.removeBuff(u, BANACADEMIC_OFFCLASS)
            sim.addBuff(u, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id })
            sim.addBuff(u, { id: 'banacademic_tutoring', name: 'Tutoring', mods: [], turns: 1, sourceId: self.id })
          }
          sim.log(`${self.name}: Emergency Tutoring switches ${picked ? picked.name : 'self'} to Classroom Channel`)
          return
        }
        if (ability?.id === 'charm_banashment' || ability?.id === 'charm_collective') {
          for (const t of targets) {
            if (t.dead || t.side !== 'ally') continue
            sim.applyDebuff(self, t, 0.5, () => sim.addBuff(t, {
              id: 'banalesson_slow', name: 'Slow', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 2, debuff: true, sourceId: self.id,
            } as never), 'Slow', 'Control')
          }
        }
      },
    },
  },
  // Memory Zone Meme "Shell of Faded Rage" (Elite, Quantum, 120 Toughness). Faction "Memory Zone
  // Meme" shares the §57/§54 "Disembodied Shell" Safeguard with Heartbreaker and the wind trio (the
  // canonical 60% / 75% delay / +50% taken). Rotation: Grudging Courtesy (single 300% Quantum + 1
  // Obscure Blaze stack), Roar of Furious Thunder (self +3 stacks), Tide of Enduring Grudges (AoE 180%
  // Quantum + 1 stack). Deviation: "Obscure Blaze" fuels the un-modelled Exo-Toughness mechanic → it
  // is a stackable marker buff (max stack count authored 5; the data gives none).
  'Memory Zone Meme "Shell of Faded Rage"': {
    abilities: [
      {
        id: 'shell_courtesy', name: 'Grudging Courtesy', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Quantum' },
          { op: 'buff', to: 'self', buff: { id: 'shell_obscure', name: 'Flame of Wrath', mods: [], turns: Infinity, maxStacks: 5 } },
        ],
      },
      {
        id: 'shell_roar', name: 'Roar of Furious Thunder', targetRule: 'self',
        effects: [
          { op: 'buff', to: 'self', buff: { id: 'shell_obscure', name: 'Flame of Wrath', mods: [], turns: Infinity, maxStacks: 5 } },
          { op: 'buff', to: 'self', buff: { id: 'shell_obscure', name: 'Flame of Wrath', mods: [], turns: Infinity, maxStacks: 5 } },
          { op: 'buff', to: 'self', buff: { id: 'shell_obscure', name: 'Flame of Wrath', mods: [], turns: Infinity, maxStacks: 5 } },
        ],
      },
      {
        id: 'shell_tide', name: 'Tide of Enduring Grudges', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 1.8, elem: 'Quantum' },
          { op: 'buff', to: 'self', buff: { id: 'shell_obscure', name: 'Flame of Wrath', mods: [], turns: Infinity, maxStacks: 5 } },
        ],
      },
      {
        id: 'shell_bone', name: 'Bonepiercing Odium', targetRule: 'self',
        effects: [],
      },
      { id: 'shell_disembodied', name: 'Disembodied Shell', targetRule: 'self', effects: [] },
    ],
    // T1: Courtesy(+1 stack) -> Bonepiercing Odium; T2: Tide(+1) -> Bonepiercing; T3: Roar(+3) -> Bonepiercing.
    ai: sequenceAI(['shell_courtesy', 'shell_bone', 'shell_tide', 'shell_bone', 'shell_roar', 'shell_bone']),
    passive: (() => {
      const base = safeguard()
      return {
        onSpawn: base.onSpawn,
        onBreak(sim, self, elem) {
          base.onBreak?.(sim, self, elem)
          sim.removeBuff(self, 'shell_obscure')
          sim.rt(self).patternIndex = 0
        },
        onRecover: base.onRecover,
        onAfterAttack(sim, self, _targets, ability) {
          if (ability?.id !== 'shell_bone') return
          const stacks = self.buffs.find(b => b.id === 'shell_obscure')?.stacks ?? 0
          const hits = 3 + Math.min(5, stacks)
          const pool = sim.allies('ally').filter(u => !u.dead)
          for (let i = 0; i < hits; i++) {
            const t = pool[Math.floor(sim.rng() * Math.max(1, pool.length))]
            if (!t) break
            sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Quantum', label: 'Bonepiercing Odium' })
          }
        },
      }
    })(),
  },

  // Memory Zone Meme "Shell of Faded Rage" (Bug): Bone-Burning Flame (Scorchbone Inferno)
  // max 10 stacks; Tide 200% AoE; Bonepiercing Odium 100% to a random target + adjacent, hit
  // count 3 + stacks (max 13). Disembodied Shell = shared Safeguard; break clears stacks/T1.
  'Memory Zone Meme "Shell of Faded Rage" (Bug)': {
    abilities: [
      {
        id: 'shellB_courtesy', name: 'Grudging Courtesy', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Quantum' },
          { op: 'buff', to: 'self', buff: { id: 'shellB_inferno', name: 'Bone-Burning Flame', mods: [], turns: Infinity, maxStacks: 10 } },
        ],
      },
      {
        id: 'shellB_roar', name: 'Roar of Furious Thunder', targetRule: 'self',
        effects: [
          { op: 'buff', to: 'self', buff: { id: 'shellB_inferno', name: 'Bone-Burning Flame', mods: [], turns: Infinity, maxStacks: 10 } },
          { op: 'buff', to: 'self', buff: { id: 'shellB_inferno', name: 'Bone-Burning Flame', mods: [], turns: Infinity, maxStacks: 10 } },
          { op: 'buff', to: 'self', buff: { id: 'shellB_inferno', name: 'Bone-Burning Flame', mods: [], turns: Infinity, maxStacks: 10 } },
        ],
      },
      {
        id: 'shellB_tide', name: 'Tide of Enduring Grudges', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 2.0, elem: 'Quantum' },
          { op: 'buff', to: 'self', buff: { id: 'shellB_inferno', name: 'Bone-Burning Flame', mods: [], turns: Infinity, maxStacks: 10 } },
        ],
      },
      { id: 'shellB_bone', name: 'Bonepiercing Odium', targetRule: 'self', effects: [] },
    ],
    ai: new PatternAI(['shellB_courtesy', 'shellB_bone', 'shellB_tide', 'shellB_bone', 'shellB_roar', 'shellB_bone']),
    passive: (() => {
      const base = safeguard()
      return {
        onSpawn: base.onSpawn,
        onBreak(sim, self, elem) {
          base.onBreak?.(sim, self, elem)
          sim.removeBuff(self, 'shellB_inferno')
          sim.rt(self).patternIndex = 0
        },
        onRecover: base.onRecover,
        onAfterAttack(sim, self, _targets, ability) {
          if (ability?.id !== 'shellB_bone') return
          const stacks = self.buffs.find(b => b.id === 'shellB_inferno')?.stacks ?? 0
          const hits = 3 + Math.min(10, stacks)
          const pool = sim.allies('ally').filter(u => !u.dead)
          for (let i = 0; i < hits; i++) {
            if (!pool.length) break
            const t = pool[sim.rngInt(pool.length)]
            if (!t) break
            sim.hitBlast(self, t,
              { type: 'skill', mult: 1.0, elem: 'Quantum', label: 'Bonepiercing Odium' },
              { type: 'skill', mult: 1.0, elem: 'Quantum', label: 'Bonepiercing Odium' })
          }
        },
      }
    })(),
  },

  // ---- Batch 21 — elite rank, part 1 (striker / DoT / charge families) ------------------------
  // Celestial Cherub (Elite, Lightning): Thunder-Shock single 350%; Punishing Bolts blast 300%.
  'Celestial Cherub': {
    abilities: [
      { id: 'cherub_thunder', name: 'Thunder-Shock', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'cherub_bolts', name: 'Punishing Bolts', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Lightning' }] },
      { id: 'cherub_calamity', name: 'Thudding Calamity', targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['cherub_thunder', 'cherub_bolts', 'cherub_calamity']),
  },
  // Celestial Maiden (Elite, Wind): Rite of Great Arbor Metamorphosis — bouncing Wind 100% + Wind
  // Shear (100%×3t, max 5); Guiding Vulturnus — blast Wind 150% + Wind Shear; Arboreal Thorns —
  // single Wind + Wind Shear (damage value absent in data → authored 200%). The bounce count is not
  // fixed by the data → authored 4. The Wind-Shear rider lands on the resolved primary target.
  'Celestial Maiden': {
    abilities: [
      { id: 'maiden_rite', name: 'Rite of Great Arbor Metamorphosis', targetRule: 'single', effects: [{ op: 'bounce', mult: 1.0, hits: 4, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 3, chance: 1.0 }] },
      { id: 'maiden_vulturnus', name: 'Guiding Vulturnus', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.5, adjMult: 1.5, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 3, chance: 1.0 }] },
      { id: 'maiden_thorns', name: 'Arboreal Thorns', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 3, chance: 1.0 }] },
      { id: 'maiden_prana', name: "Black Prana's Snare", targetRule: 'aoe', effects: [
        { op: 'debuff', chance: 1.0, buff: { id: 'prana_siphon', name: 'Prana-Siphon', mods: [{ stat: 'maxRestorablePct', value: -0.20 }], turns: 2, stacks: 1, maxStacks: 5 } },
      ] },
      { id: 'maiden_vitals', name: 'Vitals Drained', targetRule: 'self', effects: [] },
    ],
    ai: sequenceAI(['maiden_rite', 'maiden_vulturnus', 'maiden_thorns', 'maiden_prana']),
    passive: {
      // Vitals Drained: enemy attacks on a Prana-Siphon target refresh the snare's 2-turn window.
      onAllyAttack(sim, _self, _attacker, targets) {
        for (const t of targets) {
          const b = t.buffs.find(x => x.id === 'prana_siphon')
          if (b) b.turns = Math.max(b.turns ?? 1, 2)
        }
      },
    },
  },
  // The Ascended (Elite, Wind): the Arbor family as Celestial Maiden (Wind Shear 70%×3t, max 5);
  // Rite of Subduing Prana charges (Japa) then releases Black Prana's Snare (AoE Wind + incoming-
  // healing down). Bounce count authored 4; the Wind-Shear rider lands on the primary target.
  'The Ascended': {
    abilities: [
      { id: 'ascended_rite', name: 'Rite of Great Arbor Metamorphosis', targetRule: 'single', effects: [{ op: 'bounce', mult: 1.0, hits: 4, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.7, turns: 3, chance: 1.0 }] },
      { id: 'ascended_vulturnus', name: 'Guiding Vulturnus', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 2.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.7, turns: 3, chance: 1.0 }] },
      { id: 'ascended_thorns', name: 'Arboreal Thorns', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.7, turns: 3, chance: 1.0 }] },
      { id: 'ascended_prana', name: "Black Prana's Snare", targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.5, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'prana_siphon', name: 'Prana-Siphon', mods: [{ stat: 'maxRestorablePct', value: -0.30 }], turns: 2 } }] },
      // Rite of Subduing Prana: enters Japa (charge), then casts Black Prana's Snare next action.
      { id: 'ascended_subduing', name: 'Rite of Subduing Prana', targetRule: 'self', cast: 1, effects: [{ op: 'lockon' }] },
    ],
    ai: new PatternAI(['ascended_subduing', 'ascended_rite', 'ascended_vulturnus', 'ascended_thorns', 'ascended_prana']),
  },
  // Decaying Shadow (Elite, Imaginary): Fleeting Gilded Spikes single 300%; Fleeting Punishment
  // single 500%; Binding of the Golden Age enters the Charging state and gains 9 Gauge Recollection
  // stacks, next action casts Liberation of the Golden Age (225% x remaining stacks, fails at 0).
  // Every attack on the Shadow removes 1 stack. Fleeting Veil: 10% DMG reduction + 20% base chance
  // to Imprison (50% delay) the target it attacks.
  'Decaying Shadow': {
    abilities: [
      { id: 'decay_spikes', name: 'Fleeting Gilded Spikes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'decay_punishment', name: 'Fleeting Punishment', targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Imaginary' }] },
      { id: 'decay_binding', name: 'Binding of the Golden Age', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'decay_charging', name: 'Charging', mods: [], turns: Infinity } },
        { op: 'buff', to: 'self', buff: { id: 'decay_gauge', name: 'Gauge Recollection', mods: [], turns: Infinity, stacks: 9, maxStacks: 9 } },
      ] },
      { id: 'decay_liberation', name: 'Liberation of the Golden Age', targetRule: 'random', require: { buff: 'decay_charging' }, effects: [
        { op: 'bounce', mult: 2.25, hits: 0, hitsFromBuff: 'decay_gauge', elem: 'Imaginary' },
        { op: 'dispelSelf', id: 'decay_gauge' },
        { op: 'dispelSelf', id: 'decay_charging' },
      ] },
    ],
    // T1 Fleeting Gilded Spikes; T2 Fleeting Punishment; T3 Binding (Charging + 9 stacks);
    // T4 Liberation (next action; hit count = stacks, fails at 0). One action per turn.
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'decay_charging')) return behavior.abilities.find(a => a.id === 'decay_liberation')
        const seq = ['decay_spikes', 'decay_punishment', 'decay_binding']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    actionsPerTurn: 1,
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, {
          id: 'decay_veil', name: 'Fleeting Veil', turns: Infinity, sourceId: self.id,
          mods: [
            { stat: 'mitigationType:basic', value: 0.10 },
            { stat: 'mitigationType:skill', value: 0.10 },
            { stat: 'mitigationType:ult', value: 0.10 },
            { stat: 'mitigationType:fua', value: 0.10 },
          ],
        })
      },
      onBreak(sim, self) { sim.removeBuff(self, 'decay_gauge'); sim.removeBuff(self, 'decay_charging') },
      onHitTaken(sim, self) {
        const gauge = self.buffs.find(b => b.id === 'decay_gauge')
        if (!gauge) return
        gauge.stacks = Math.max(0, (gauge.stacks ?? 1) - 1)
        if ((gauge.stacks ?? 0) <= 0) sim.removeBuff(self, 'decay_gauge')
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'decay_binding') {
          sim.delay(self, 1.0)
          sim.log(`${self.name}: Binding of the Golden Age — Charging (Gauge Recollection 9, next action delayed 100%, Liberation of the Golden Age)`)
        }
        if (ability?.id === 'decay_liberation') {
          const g = self.buffs.find(b => b.id === 'decay_gauge')
          const stacks = g?.stacks ?? 0
          if (stacks <= 0) sim.log(`${self.name}: Liberation of the Golden Age fails (no Gauge Recollection)`)
          // cleanup safety (effects already dispel)
          sim.removeBuff(self, 'decay_charging')
          sim.removeBuff(self, 'decay_gauge')
        }
        for (const t of targets) {
          if (t.dead || sim.rng() >= 0.20) continue
          sim.applyDot(t, { kind: 'Imprisonment', elem: 'Imaginary', turns: 1, baseDmg: 0, sourceUnit: self })
          sim.delay(t, 0.5)
        }
      },
    },
  },
  // Stormbringer (Elite, Wind): Watchful Meteor single 300% + Wind Shear (75%×2t, max 5); Wind
  // Walker blast 220% + Wind Shear; Wind-Twisting Crossbow enters Charging and locks Wind-Sheared
  // targets, next action casts Windfall Storm (AoE Wind to Wind-Sheared targets, fails if none).
  // Talent Storm Cyclone: attacking a Wind-Sheared target grants ATK +8%/stack (max 5, 2t).
  Stormbringer: {
    abilities: [
      { id: 'storm_meteor', name: 'Watchful Meteor', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.75, turns: 2, chance: 1.0 }] },
      { id: 'storm_walker', name: 'Wind Walker', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.2, adjMult: 2.2, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.75, turns: 2, chance: 1.0 }] },
      { id: 'storm_crossbow', name: 'Wind-Twisting Crossbow', targetRule: 'self', effects: [] },
      { id: 'storm_windfall', name: 'Windfall Storm', targetRule: 'self', require: { buff: 'storm_charging' }, effects: [] },
      { id: 'storm_willing', name: 'Willing Wind', targetRule: 'self', require: { buff: 'storm_bug' }, effects: [
        { op: 'summon', names: ['Windspawn'], count: 4 },
      ] },
      { id: 'storm_cyclone_ability', name: 'Storm Cyclone', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'storm_cyclone_marker', name: 'Storm Cyclone', mods: [], turns: 1 } }] },
    ],
    // Normal: T1 Wind Walker(+Wind Shear)->Wind-Twisting Crossbow (Charging, locks Wind-Sheared);
    // T2 Windfall Storm (next action); T3 Watchful Meteor(+Wind Shear)->Watchful Meteor(+Wind Shear).
    ai: {
      choose(sim, actor, _rt, behavior) {
        if (sim.hasBuff(actor, 'storm_charging')) return behavior.abilities.find(a => a.id === 'storm_windfall')
        const seq = ['storm_walker', 'storm_crossbow', 'storm_meteor', 'storm_meteor', 'storm_willing']
        const id = seq[_rt.patternIndex % seq.length]!
        _rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        if (/\(Bug\)/.test(self.name)) sim.addBuff(self, { id: 'storm_bug', name: 'Willing Wind', mods: [], turns: Infinity, sourceId: self.id })
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'storm_crossbow') {
          const sheared = sim.allies('ally').filter(t => !t.dead && t.dots.some(d => d.kind === 'WindShear'))
          for (const t of sheared) sim.addBuff(t, { id: 'storm_windfall_lock', name: 'Wind-Twisting Crossbow', mods: [], turns: 1, debuff: true, sourceId: self.id })
          sim.addBuff(self, { id: 'storm_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Wind-Twisting Crossbow — Charging (locks ${sheared.length} Wind-Sheared target(s), next action Windfall Storm)`)
          return
        }
        if (ability?.id === 'storm_windfall') {
          sim.removeBuff(self, 'storm_charging')
          const sheared = sim.allies('ally').filter(t => !t.dead && t.dots.some(d => d.kind === 'WindShear'))
          for (const t of sim.allies('ally')) sim.removeBuff(t, 'storm_windfall_lock')
          for (const t of sheared) sim.hit(self, t, { type: 'skill', mult: 4.5, elem: 'Wind', label: 'Windfall Storm' })
          if (!sheared.length) sim.log(`${self.name}: Windfall Storm fails (no Wind Shear targets)`)
          return
        }
        if (!targets.some(t => !t.dead && t.dots.some(d => d.kind === 'WindShear'))) return
        sim.addBuff(self, {
          id: 'storm_cyclone', name: 'Storm Cyclone',
          mods: [{ stat: 'atkPct', value: 0.08 }], turns: 2, maxStacks: 5, sourceId: self.id,
        })
      },
      onBreak(sim, self) { sim.removeBuff(self, 'storm_cyclone'); sim.removeBuff(self, 'storm_charging'); for (const t of sim.allies('ally')) sim.removeBuff(t, 'storm_windfall_lock') },
    },
  },
  // Searing Prowler (Elite, Fire): Crimson Blade single 300% + Burn (50%×3t); Combustion Slash blast
  // 400%/250%; High-Temperature Operation self ATK +20% + SPD +100 (break-dispelled).
  // Talent Melt: attacking a Burned target grants DMG +6%/stack (max 5, 3t).
  'Searing Prowler': {
    abilities: [
      { id: 'sear_blade', name: 'Crimson Blade', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'sear_slash', name: 'Combustion Slash', targetRule: 'blast', preferDot: 'Burn', effects: [{ op: 'blast', mult: 4.0, adjMult: 2.5, elem: 'Fire' }] },
      { id: 'sear_hotop', name: 'High-Temperature Operation', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sear_atkup', name: 'Ardor', mods: [{ stat: 'atkPct', value: 0.20 }, { stat: 'spdFlat', value: 100 }], turns: Infinity } }] },
      { id: 'sear_cinders', name: 'Dancing Cinders', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Fire' }] },
      { id: 'sear_melt', name: 'Melt', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sear_melt_marker', name: 'Melt', mods: [], turns: 1 } }] },
    ],
    // T1 Crimson Blade; T2 Combustion Slash; T3 High-Temperature Operation (+ Ardor: ATK+20%, SPD+100, permanent).
    // Afterwards: even turns Crimson Blade, odd turns Dancing Cinders (extra Fire DMG, then Burn removed).
    ai: new PrefixPatternAI(['sear_blade', 'sear_slash', 'sear_hotop'], ['sear_blade', 'sear_cinders']),
    actionsPerTurn: 1,
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        let hitBurned = targets.some(t => !t.dead && t.dots.some(d => d.kind === 'Burn'))
        if (ability?.id === 'sear_cinders') {
          for (const t of sim.allies('ally')) {
            if (t.dead || !t.dots.some(d => d.kind === 'Burn')) continue
            hitBurned = true
            sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Dancing Cinders' })
            sim.removeDots(t, d => d.kind === 'Burn')
          }
        }
        if (!hitBurned) return
        sim.addBuff(self, {
          id: 'sear_melt', name: 'Melt',
          mods: [{ stat: 'dmgAll', value: 0.06 }], turns: 3, maxStacks: 5, sourceId: self.id,
        })
      },
      onBreak(sim, self) { sim.removeBuff(self, 'sear_atkup'); sim.removeBuff(self, 'sear_melt') },
    },
  },
  // Ice Out of Space (Elite, Ice): Chilling Lament single 250% (+100% ATK when the target is
  // Frozen and this unit is in the Freezing Point state); Frosty Absorption enters Freezing Point;
  // Everwinter Rain AoE 200% + 60% base chance to Freeze while in that state.
  'Ice Out of Space': {
    abilities: [
      { id: 'ice_lament', name: 'Chilling Lament', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, bonusMult: 1.0, bonusIfDot: 'Freeze', bonusIfSelfBuff: 'ice_freezing', elem: 'Ice' }] },
      { id: 'ice_frosty', name: 'Frosty Absorption', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'ice_freezing', name: 'Freezing Point', mods: [], turns: Infinity } },
      ] },
      { id: 'ice_rain', name: 'Everwinter Rain', targetRule: 'aoe', require: { buff: 'ice_freezing' }, effects: [
        { op: 'aoe', mult: 2.0, elem: 'Ice' },
        { op: 'control', kind: 'Freeze', chance: 0.6, turns: 1, mult: 1.0 },
      ] },
    ],
    // Turn 1: Chilling Lament -> Frosty Absorption (Freezing Point). Turn 2+: Everwinter Rain(Freeze) -> Chilling Lament.
    ai: new PrefixPatternAI(['ice_lament', 'ice_frosty'], ['ice_rain', 'ice_lament']),
    passive: {
      onBreak(sim, self) { sim.removeBuff(self, 'ice_freezing') },
    },
  },
  // Blaze Out of Space (Elite, Fire): Bellowing Inferno single 250% + Enkindle (Fire DoT 50%×2t,
  // modelled as Burn); Blazing Absorption enters Spontaneous Combustion, enabling Rain of Purifying
  // Flames (5×100% Fire bounce + Enkindle); Molten Fusion self ATK +30%/stack (max 3, 2t).
  'Blaze Out of Space': {
    abilities: [
      { id: 'blaze_inferno', name: 'Bellowing Inferno', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 }] },
      { id: 'blaze_absorption', name: 'Blazing Absorption', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'blaze_combustion', name: 'Spontaneous Combustion', mods: [], turns: Infinity } }] },
      { id: 'blaze_rain', name: 'Rain of Purifying Flames', targetRule: 'random', require: { buff: 'blaze_combustion' }, effects: [
        { op: 'bounce', mult: 1.0, hits: 5, elem: 'Fire', dot: { kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 } },
      ] },
      { id: 'blaze_molten', name: 'Molten Fusion', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'blaze_atkup', name: 'ATK Up', mods: [{ stat: 'atkPct', value: 0.30 }], turns: 2, maxStacks: 3 } }] },
    ],
    // Turn 1: Bellowing Inferno -> Blazing Absorption; from Turn 2: Rain of Purifying Flames -> Molten Fusion.
    ai: new PrefixPatternAI(['blaze_inferno', 'blaze_absorption'], ['blaze_rain', 'blaze_molten']),
    passive: {
      onBreak(sim, self) { sim.removeBuff(self, 'blaze_combustion'); sim.removeBuff(self, 'blaze_atkup') },
    },
  },
  // Voidranger: Trampler (Elite, Quantum): Unreal Projection single 300%; Rule of Force single 400%;
  // War Trample blast 250%; Spiral Arrow locks the Trampler onto one target, then End of Bow
  // (single 600% + 100% base Entanglement with 50% delay).
  'Voidranger: Trampler': {
    abilities: [
      { id: 'trampler_arrow', name: 'Spiral Arrow', targetRule: 'random', effects: [{ op: 'lockon', selfOnly: true }] },
      { id: 'trampler_endbow', name: 'End of Bow', targetRule: 'single', effects: [
        { op: 'attack', mult: 6.0, elem: 'Quantum' },
        { op: 'control', kind: 'Entanglement', chance: 1.0, turns: 1, mult: 0.8, delayPct: 0.5 },
      ] },
      { id: 'trampler_rule', name: 'Rule of Force', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Quantum' }] },
      { id: 'trampler_war', name: 'War Trample', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.5, elem: 'Quantum' }] },
      { id: 'trampler_projection', name: 'Unreal Projection', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
    ],
    // Pattern per turn (2 actions each): T1 Rule of Force -> Spiral Arrow; T2 End of Bow -> War Trample;
    // T3 Unreal Projection -> War Trample. Weakness Break resets the chain to Turn 1.
    ai: new PatternAI(['trampler_rule', 'trampler_arrow', 'trampler_endbow', 'trampler_war', 'trampler_projection', 'trampler_war']),
  },
  // Silvermane Lieutenant (Elite, Physical): Assault single 300%; Shield Reflect enters a Counter
  // (retaliates with Pierce on a single-target attack); Reinforcement summons a Soldier or Gunner.
  'Silvermane Lieutenant': {
    abilities: [
      { id: 'lt_assault', name: 'Assault', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'lt_pierce', name: 'Pierce', targetRule: 'single', effects: [{ op: 'attack', mult: 6.5, elem: 'Physical' }] },
      { id: 'lt_reflect', name: 'Shield Reflect', targetRule: 'self', effects: [{ op: 'counter', ability: { id: 'lt_pierce', name: 'Pierce', targetRule: 'single', effects: [{ op: 'attack', mult: 6.5, elem: 'Physical' }] } }] },
      { id: 'lt_reinforcement', name: 'Reinforcement', targetRule: 'self', effects: [
        { op: 'summon', names: ['Silvermane Soldier', 'Silvermane Gunner'], count: 2 },
      ] },
    ],
    ai: new PatternAI(['lt_assault', 'lt_reinforcement', 'lt_reflect', 'lt_pierce']),
  },
  // Abundance Sprite: Malefic Ape (Elite, Quantum): Wrathful Roar gives 3 Gusto and marks a random
  // target for Monitoring; Fiery Majesty +20% DMG (max 3, 2t); Simian Strike consumes 1 Gusto and
  // hits the monitored target for 475% Quantum. Skill-use monitor retarget is approximated.
  'Abundance Sprite: Malefic Ape': {
    abilities: [
      { id: 'ape_roar', name: 'Wrathful Roar', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'ape_gusto', name: 'Gusto', mods: [], turns: Infinity, stacks: 3, maxStacks: 3 } },
      ] },
      { id: 'ape_fiery', name: 'Fiery Majesty', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'ape_dmgup', name: 'DMG Boost', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: 2, maxStacks: 3 } }] },
      { id: 'ape_strike', name: 'Simian Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 4.75, elem: 'Quantum' }] },
    ],
    ai: {
      choose(sim, actor, _rt, behavior) {
        const gusto = actor.buffs.find(b => b.id === 'ape_gusto')?.stacks ?? 0
        if (gusto <= 0) return behavior.abilities.find(a => a.id === 'ape_roar')
        if (!actor.buffs.some(b => b.id === 'ape_dmgup')) return behavior.abilities.find(a => a.id === 'ape_fiery')
        return behavior.abilities.find(a => a.id === 'ape_strike')
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'ape_roar') {
          const pool = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
          const t = pool[Math.floor(sim.rng() * pool.length)]
          if (t) {
            for (const a of sim.allies('ally')) sim.removeBuff(a, 'ape_monitor')
            sim.addBuff(t, { id: 'ape_monitor', name: 'Monitor', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
            sim.rt(self).apeMonitorId = t.id
          }
        }
        if (ability?.id === 'ape_strike') {
          const b = self.buffs.find(x => x.id === 'ape_gusto')
          if (b) {
            b.stacks = Math.max(0, (b.stacks ?? 1) - 1)
            if ((b.stacks ?? 0) <= 0) sim.removeBuff(self, 'ape_gusto')
          }
        }
      },
      onPlayerAbility(sim, self, actor, kind) {
        if (kind !== 'skill') return
        const gusto = self.buffs.find(b => b.id === 'ape_gusto')?.stacks ?? 0
        if (gusto <= 0 || actor.side !== 'ally' || actor.kind !== 'char' || actor.dead) return
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'ape_monitor')
        sim.addBuff(actor, { id: 'ape_monitor', name: 'Monitor', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
        sim.rt(self).apeMonitorId = actor.id
      },
    },
  },
  // Frigid Prowler (Elite, Ice): Ice Wheel Fist single 300%; Summon Otherling summons Everwinter
  // Shadewalkers; Frozen Storm AoE 100% + Deep Freeze; Ice Wheel Crusher single 500% + Deep Freeze
  // (used only after successful Devour+Lock On); Devour Otherling consumes 1 Shadewalker for
  // +50% ATK (1 turn) + Lock On; if no Everwinter Shadewalkers to devour, use Summon Otherling instead.
  'Frigid Prowler': {
    abilities: [
      { id: 'frigid_fist', name: 'Ice Wheel Fist', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
      { id: 'frigid_summon', name: 'Summon Otherling', targetRule: 'self', effects: [
        { op: 'summon', names: ['Everwinter Shadewalker'], count: 2 },
      ] },
      { id: 'frigid_summon_phantom', name: 'Summon Otherling', targetRule: 'self', effects: [
        { op: 'summon', names: ['Everwinter Shadewalker'], count: 2 },
      ] },
      { id: 'frigid_storm', name: 'Frozen Storm', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.0, elem: 'Ice' },
        { op: 'debuff', chance: 1.0, buff: { id: 'deep_freeze', name: 'Deep Freeze', mods: [{ stat: 'resRed:Ice', value: 0.20 }, { stat: 'spdDown', value: 0.12 }], turns: 99, maxStacks: 3 } },
      ] },
      { id: 'frigid_crusher', name: 'Ice Wheel Crusher', targetRule: 'single', require: { buff: 'frigid_devour_atk' }, effects: [
        { op: 'attack', mult: 5.0, elem: 'Ice' },
        { op: 'debuff', chance: 1.0, buff: { id: 'deep_freeze', name: 'Deep Freeze', mods: [{ stat: 'resRed:Ice', value: 0.20 }, { stat: 'spdDown', value: 0.12 }], turns: 99, maxStacks: 3 } },
      ] },
      { id: 'frigid_devour', name: 'Devour Otherling', targetRule: 'single', require: { allyName: 'Everwinter Shadewalker' }, effects: [
        { op: 'consumeAlly', name: 'Everwinter Shadewalker' },
        { op: 'buff', to: 'self', buff: { id: 'frigid_devour_atk', name: 'Devoured Otherling', mods: [{ stat: 'atkPct', value: 0.50 }], turns: 1 } },
        { op: 'lockon' },
      ] },
      { id: 'frigid_devour_empty', name: 'Devour Otherling', targetRule: 'self', require: { noAllyName: 'Everwinter Shadewalker' }, effects: [
        { op: 'buff', to: 'self', buff: { id: 'frigid_no_otherling_def', name: 'Otherling Lost', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1, debuff: true } },
      ] },
      { id: 'frigid_summon_fallback', name: 'Summon Otherling', targetRule: 'self', require: { noAllyName: 'Everwinter Shadewalker' }, effects: [
        { op: 'summon', names: ['Everwinter Shadewalker'], count: 2 },
      ] },
    ],
    // T1 Summon (Shadewalkers) -> Frozen Storm; T2 Ice Wheel Fist -> Devour Otherling (or Summon
    // Otherling if no shadewalkers); T3 Ice Wheel Crusher only after successful Devour+Lock On,
    // else Ice Wheel Fist -> Summon (Phantoms).
    ai: {
      choose(sim, actor, rt, behavior) {
        const byId = new Map(behavior.abilities.map(a => [a.id, a]))
        const step = ((rt as unknown as Record<string, unknown>).fpStep as number | undefined) ?? 0
        const hasShadewalker = sim.allies(actor.side).some(u => !u.dead && u.id !== actor.id && (u.name === 'Everwinter Shadewalker' || u.name.startsWith('Everwinter Shadewalker #')))
        const devoured = sim.hasBuff(actor, 'frigid_devour_atk')
        let id: string
        switch (step % 6) {
          case 0: id = 'frigid_summon'; break
          case 1: id = 'frigid_storm'; break
          case 2: id = 'frigid_fist'; break
          case 3: id = hasShadewalker ? 'frigid_devour' : ((sim.rt(actor) as Record<string, unknown>).frigidBrokenOnce ? 'frigid_summon_fallback' : 'frigid_devour_empty'); break
          case 4: id = devoured ? 'frigid_crusher' : 'frigid_fist'; break
          case 5: id = 'frigid_summon_phantom'; break
          default: id = 'frigid_fist'; break
        }
        ;(rt as unknown as Record<string, unknown>).fpStep = (step + 1) % 6
        return byId.get(id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'frigid_devour') return
        const hasShadewalker = sim.allies(self.side).some(u => !u.dead && u.id !== self.id && (u.name === 'Everwinter Shadewalker' || u.name.startsWith('Everwinter Shadewalker #')))
        if (!hasShadewalker && !sim.hasBuff(self, 'frigid_devour_atk')) {
          sim.addBuff(self, { id: 'frigid_no_otherling_def', name: 'Otherling Lost', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1, sourceId: self.id, debuff: true } as never)
          sim.log(`${self.name}: no Otherling to devour — DEF down`)
        }
      },
      onBreak(sim, self) { sim.rt(self).frigidBrokenOnce = true },
    },
  },

  // ---- Batch 22 — elite rank, part 2 (summoners / charge / support / duellists) ----------------
  // Antimatter Engine (Elite, Imaginary): Total Annihilation single 480%; Engine Boost — allies
  // (except self) ATK +60%×2t (Toughness restore → deviation); Cataclysm Precursor charges then
  // releases Impending Doom on all targets (released ability absent → authored AoE Imaginary 300%).
  // Phase-2 SPD +40% → deviation.
  'Antimatter Engine': {
    abilities: [
      { id: 'ae_void_fission', name: 'Void Fission', targetRule: 'self', effects: [{ op: 'buff', to: 'alliesOther', onlyName: "Disaster's Right Hand", buff: { id: 'ae_enhanced', name: 'Enhanced', mods: [{ stat: 'atkPct', value: 0.60 }], turns: 2 } }] },
      { id: 'ae_calamity_strike', name: 'Calamity Strike', targetRule: 'self', effects: [{ op: 'buff', to: 'alliesOther', onlyName: "Dawn's Left Hand", buff: { id: 'ae_enhanced', name: 'Enhanced', mods: [{ stat: 'atkPct', value: 0.60 }], turns: 2 } }] },
      { id: 'ae_annihilation', name: 'Total Annihilation', targetRule: 'single', effects: [{ op: 'attack', mult: 4.8, elem: 'Imaginary' }] },
      { id: 'ae_boost', name: 'Engine Boost', targetRule: 'self', effects: [{ op: 'buff', to: 'alliesOther', buff: { id: 'ae_enhanced', name: 'Enhanced', mods: [{ stat: 'atkPct', value: 0.60 }], turns: 2 } }] },
      { id: 'ae_precursor', name: 'Cataclysm Precursor', targetRule: 'self', cast: 1, effects: [{ op: 'buff', to: 'self', buff: { id: 'ae_charge', name: 'Cataclysm Precursor', mods: [{ stat: 'atkPct', value: 0.40 }], turns: 1 } }] },
      { id: 'ae_impending_doom', name: 'Impending Doom', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['ae_void_fission', 'ae_calamity_strike', 'ae_annihilation', 'ae_boost', 'ae_precursor', 'ae_impending_doom']),
    passive: {
      onSpawn(sim, self) { sim.rt(self).amePhase = 1 },
      onTurnStart(sim, self) {
        const rt = sim.rt(self)
        if (rt.amePhase === 1 && self.hp / Math.max(1, self.maxHp) <= 0.5) {
          rt.amePhase = 2
          sim.addBuff(self, { id: 'ae_phase2_spd', name: 'Phase 2 Overdrive', mods: [{ stat: 'spdPct', value: 0.40 }], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Phase 2 — SPD +40%`)
        }
      },
    },
  },
  // Aurumaton Gatekeeper (Elite, Imaginary): Restraint single 300%; Dread — AoE 150% + high-chance
  // Weaken (authored 10%×2t). Talent Sanction Rate / summoning Entranced Ingenium: Illumination
  // Dragonfish ×2 → sanctionSummon passive.

  'Aurumaton Gatekeeper': {
    abilities: [
      { id: 'gatekeeper_dread', name: 'Dread', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.5, elem: 'Imaginary' },
        { op: 'debuff', chance: 1.0, buff: { id: 'gatekeeper_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } },
      ] },
      { id: 'gatekeeper_summon', name: 'Summon Entranced Ingenium: Illumination Dragonfish', targetRule: 'self', effects: [
        { op: 'summon', names: ['Entranced Ingenium: Illumination Dragonfish'], count: 2 },
      ] },
      { id: 'gatekeeper_restraint', name: 'Restraint', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'gatekeeper_enchainment', name: 'Enchainment', targetRule: 'single', require: { buff: 'gatekeeper_sanction_mode' }, effects: [
        { op: 'attack', mult: 5.0, elem: 'Imaginary' },
        { op: 'control', kind: 'Imprisonment', chance: 1.0, turns: 1 },
      ] },
      { id: 'gatekeeper_etiquette', name: 'Farewell Etiquette', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, _rt, behavior) {
        if (sim.hasBuff(actor, 'gatekeeper_sanction_mode')) {
          const seq = ['gatekeeper_restraint', 'gatekeeper_enchainment']
          const n = ((sim.rt(actor).gatekeeperSanctionIdx as number) ?? 0)
          sim.rt(actor).gatekeeperSanctionIdx = n + 1
          return behavior.abilities.find(a => a.id === seq[n % seq.length])
        }
        return behavior.abilities.find(a => a.id === 'gatekeeper_dread')
      },
    },
    passive: {
      onSpawn(sim, self) { sim.rt(self).gatekeeperRate = 0 },
      onTurnStart(_sim, _self) {
        // Raw: Sanction Rate increases from attack/Dread triggers, not passively every turn.
      },
      onPlayerAbility(sim, self, _actor, kind) {
        if (kind !== 'skill' && kind !== 'ult') return
        gatekeeperAddSanctionRate(sim, self, true)
      },
      onHitTaken(sim, self, _attacker, kind) {
        if (kind !== 'skill' && kind !== 'ult') return
        gatekeeperAddSanctionRate(sim, self, true)
      },
      onAfterAttack(sim, self, _targets, ability) {
        const rt = sim.rt(self)
        if (ability?.id === 'gatekeeper_dread') gatekeeperAddSanctionRate(sim, self, false)
        if (!sim.hasBuff(self, 'gatekeeper_sanction_mode')) return
        const left = ((rt.gatekeeperSanctionTurns as number) ?? 0) - 1
        rt.gatekeeperSanctionTurns = left
        if (left <= 0) {
          sim.removeBuff(self, 'gatekeeper_sanction_mode')
          sim.removeBuff(self, 'gatekeeper_sanction_spd')
          sim.removeBuff(self, 'gatekeeper_sanction_guard')
          sim.removeBuff(self, 'gatekeeper_sanction_queued')
          rt.gatekeeperRate = 0
          rt.gatekeeperSanctionQueued = false
        }
      },
    },
  },
  // Automaton Direwolf (Elite, Physical): Lock On Target pins a random character; the next action
  // casts Felling Order (10 × 50% ATK + Bleed). Disintegration Order / Dismantle — single 250% +
  // high chance 1 Bleed stack (20% Max-HP×2t). Aether Spirit variant keeps Pressure/Dismantle
  // follow-up hooks (name-guarded) but base rotation uses only raw base skills.
  'Automaton Direwolf': {
    abilities: [
      { id: 'direwolf_lock', name: 'Lock On Target', targetRule: 'random', effects: [{ op: 'lockon' }] },
      { id: 'direwolf_felling', name: 'Felling Order', targetRule: 'single', require: { lockedTargetNoShield: true }, effects: [
        { op: 'attack', mult: 0.5, hits: 10, elem: 'Physical' },
        { op: 'dot', kind: 'Bleed', fromMaxHp: 0.05, turns: 2, chance: 0.5 },
      ] },
      { id: 'direwolf_disintegration', name: 'Disintegration Order', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }, { op: 'dot', kind: 'Bleed', fromMaxHp: 0.20, turns: 2, chance: 0.75 }] },
      { id: 'direwolf_dismantle', name: 'Dismantle', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }, { op: 'dot', kind: 'Bleed', fromMaxHp: 0.20, turns: 2, chance: 0.75 }] },
    ],
    ai: new PatternAI(['direwolf_disintegration', 'direwolf_lock', 'direwolf_felling', 'direwolf_dismantle']),
    passive: {
      onSpawn(sim, self) {
        if (!/\(Aether Spirit Enemy\)/.test(self.name)) return
        sim.addBuff(self, { id: 'direwolf_aether', name: 'Aether Spirit', mods: [], turns: Infinity, sourceId: self.id })
        sim.addBuff(self, { id: 'direwolf_pressure', name: 'Pressure', mods: [{ stat: 'atkPct', value: 0.05 }, { stat: 'spdPct', value: 0.05 }], turns: Infinity, stacks: 3, maxStacks: 99, sourceId: self.id })
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'direwolf_felling') {
          const target = targets.find(t => !t.dead)
          if (target && !target.buffs.some(b => (b.shield ?? 0) > 0)) {
            const pool = sim.allies('ally').filter(a => !a.dead && a.id !== target.id)
            const extra = pool[Math.floor(sim.rng() * Math.max(1, pool.length))]
            if (extra) {
              sim.hit(self, extra, { type: 'fua', mult: 2.5, elem: 'Physical', label: 'Dismantle' })
              if (!extra.dead && sim.rng() < 0.75) sim.applyOrRefreshDot(extra, { kind: 'Bleed', elem: 'Physical', turns: 2, baseDmg: Math.floor(extra.maxHp * 0.20), sourceUnit: self })
            }
          }
        }
        if (!sim.hasBuff(self, 'direwolf_aether') || ability?.id !== 'direwolf_felling') return
        const target = targets.find(t => !t.dead)
        if (!target) return
        const lost = 1 - target.hp / Math.max(1, target.maxHp)
        if (sim.rng() >= 0.30 + lost * 0.70) return
        sim.hit(self, target, { type: 'fua', mult: 1.0, elem: 'Physical', label: 'Dismantle' })
        sim.addBuff(self, { id: 'direwolf_pressure', name: 'Pressure', mods: [{ stat: 'atkPct', value: 0.05 }, { stat: 'spdPct', value: 0.05 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
    },
  },
  // Automaton Grizzly (Elite, Physical): Destruction Order single 300%; Detonation Order summons
  // Automaton Spider ×2; Enrage Order taunts all targets (50% base chance, 2 turns); Overcombust
  // Order charges then releases Purge Order on all targets (400% ATK). Raw has no Ram.
  'Automaton Grizzly': {
    abilities: [
      { id: 'grizzly_destruction', name: 'Destruction Order', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'grizzly_detonation', name: 'Detonation Order', targetRule: 'self', effects: [
        { op: 'summon', names: ['Automaton Spider'], count: 2, initialBuff: { id: 'spider_timed', name: 'Timed Module', turns: 2 } },
      ] },
      { id: 'grizzly_enrage', name: 'Enrage Order', targetRule: 'self', effects: [{ op: 'taunt', chance: 0.5, turns: 2 }] },
      { id: 'grizzly_overcombust', name: 'Overcombust Order', targetRule: 'self', cast: 1, effects: [{ op: 'buff', to: 'self', buff: { id: 'grizzly_overcombust', name: 'Overcombust', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1 } }] },
      { id: 'grizzly_purge', name: 'Purge Order', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Physical' }] },
    ],
    // T1 Destruction -> Detonation (2 Spiders). T2 Enrage (taunt) -> Overcombust (charge). T3 Purge.
    ai: new PatternAI(['grizzly_destruction', 'grizzly_detonation', 'grizzly_enrage', 'grizzly_overcombust', 'grizzly_purge', 'grizzly_destruction']),
    // Firepower Refactor (Complete variant): on lethal, leave a Firepower Recovery countdown; when
    // it resolves the Grizzly returns at 50% HP with a stacking DMG buff. Raw exposes no turn/%
    // values, so the engine uses one countdown turn and +30% per revive (authored approximation).
    passive: {
      onKilled(sim, self) {
        if (!/\(Complete\)/.test(self.name)) return
        if (sim.rt(self).firepowerRecovering) return
        sim.rt(self).firepowerRecovering = true
        const seq = ((sim.rt(self).firepowerRecoveries as number) ?? 0) + 1
        sim.rt(self).firepowerRecoveries = seq
        sim.scheduleCountdown(self, {
          id: `grizzly_firepower_${self.id}_${seq}`,
          name: 'Firepower Recovery',
          side: 'enemy', elem: 'Physical', spd: 100,
          onEnd(s, owner) {
            delete s.rt(owner).firepowerRecovering
            s.revive(owner, Math.floor(owner.maxHp * 0.5), owner)
            s.addBuff(owner, {
              id: 'grizzly_firepower', name: 'Firepower Refactor',
              mods: [{ stat: 'dmgAll', value: 0.30 }], turns: Infinity, maxStacks: 3, sourceId: owner.id,
            })
            s.log(`${owner.name} returns from Firepower Recovery (Firepower Refactor +30% DMG)`)
          },
        })
      },
    },
  },
  // Automaton Grizzly (Bug): summons 2 Spiders + 2 Beetles; Enrage taunts at 100% base chance.
  'Automaton Grizzly (Bug)': {
    abilities: [
      { id: 'grizzly_b_destruction', name: 'Destruction Order', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'grizzly_b_detonation', name: 'Detonation Order', targetRule: 'self', effects: [
        { op: 'summon', names: ['Automaton Spider'], count: 2 },
        { op: 'summon', names: ['Automaton Beetle'], count: 2 },
      ] },
      { id: 'grizzly_b_enrage', name: 'Enrage Order', targetRule: 'self', effects: [{ op: 'taunt', chance: 1.0, turns: 2 }] },
      { id: 'grizzly_b_overcombust', name: 'Overcombust Order', targetRule: 'self', cast: 1, effects: [{ op: 'buff', to: 'self', buff: { id: 'grizzly_overcombust', name: 'Overcombust', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1 } }] },
      { id: 'grizzly_b_purge', name: 'Purge Order', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['grizzly_b_destruction', 'grizzly_b_detonation', 'grizzly_b_enrage', 'grizzly_b_overcombust', 'grizzly_b_purge', 'grizzly_b_destruction']),
  },
  // Canvas Peacock (base / Bug): Colorless ↔ Colorful Paint state machine with weakness/RES
  // shifts, Chromatic Threshold 150% bonus and Palette Meltdown consuming all remaining Paint.
  'Canvas Peacock': canvasPeacock('base'),
  'Canvas Peacock (Bug)': canvasPeacock('bug'),
  // Herta ErrorModel (Elite, Imaginary): data carries only the Talent "Converted Duplication"
  // (transforms into up to 5 other friendly units). Transformation → deviation; an authored basic
  // single Imaginary 150% is provided so the unit resolves a non-empty behavior.
  'Herta ErrorModel': {
    abilities: [
      { id: 'error_strike', name: 'Error Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Imaginary' }] },
      { id: 'error_duplication', name: 'Converted Duplication', targetRule: 'self', effects: [] },
    ],
    ai: sequenceAI(['error_strike']),
  },
  // Lighthouse (Elite, Physical): Radiant Sweep blast 200%/100%; Unyielding Justice charges into the
  // "Smite Evil" state (12 All Wishes stacks, Weakness Protected) then releases Smite All Evil on all
  // targets (released ability absent → authored AoE 300%). Deviation: Righteous Frontline (summon
  // Astropolis Sentinel ×4), the Navigation Guide stack/Inspire cycle and the entry action-advance.
  Lighthouse: {
    abilities: [
      { id: 'lighthouse_sweep', name: 'Radiant Sweep', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 1.0, elem: 'Physical' }] },
      { id: 'lighthouse_frontline', name: 'Righteous Frontline', targetRule: 'self', effects: [{ op: 'summon', names: ['Astropolis Sentinel'], count: 4 }] },
      { id: 'lighthouse_justice', name: 'Unyielding Justice', targetRule: 'self', cast: 1, effects: [
        { op: 'buff', to: 'self', buff: { id: 'lighthouse_all_wishes', name: 'All Wishes', mods: [], turns: 3, stacks: 12, maxStacks: 12 } },
      ] },
      { id: 'lighthouse_smite', name: 'Smite All Evil', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.6, elem: 'Physical' },
        { op: 'delay', pct: 0.50 },
      ] },
      { id: 'lighthouse_navigation', name: 'Navigation Guide', targetRule: 'self', effects: [] },
    ],
    // T1 Righteous Frontline -> Unyielding Justice (charge); T2 release (12 All Wishes) -> Smite All Evil
    // (AoE 360% + 50% delay); T3 Radiant Sweep.
    ai: sequenceAI(['lighthouse_frontline', 'lighthouse_justice', 'lighthouse_smite', 'lighthouse_sweep']),
    // data Navigation Guide: Unyielding Justice grants All Wishes (12) + Weakness Protection to all
    // boss-side units and Inspire (5% DMG taken reduction per stack, equal to All Wishes). Each hit
    // on Lighthouse lowers All Wishes by 1; each player attack raises it by 1. At 0: dispel CC from
    // Lighthouse, exit Smite Evil, delay self 50%, remove Inspire/Protection, apply Ruined
    // (+100% DMG taken, 2 turns) to all boss-side units.
    passive: {
      onBattleStart(sim, self) { sim.advance(self, 1.0) },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'lighthouse_justice') {
          const b = self.buffs.find(x => x.id === 'lighthouse_all_wishes')
          const stacks = b?.stacks ?? 12
          for (const a of sim.allies(self.side)) {
            if (a.dead) continue
            if (!a.buffs.some(x => x.id === 'lighthouse_protect')) sim.addBuff(a, { id: 'lighthouse_protect', name: 'Weakness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
            sim.addBuff(a, { id: 'lighthouse_inspire', name: 'Inspire', mods: [{ stat: 'mitigation', value: Math.min(0.9, 0.05 * stacks) }], turns: Infinity, sourceId: self.id })
          }
          sim.delay(self, 1.0)
          return
        }
        if (ability?.id === 'lighthouse_smite') {
          const b = self.buffs.find(x => x.id === 'lighthouse_all_wishes')
          const stacks = b?.stacks ?? 0
          if (stacks > 0) {
            sim.hitAoe(self, { type: 'skill', mult: 0.2 * stacks, elem: 'Physical', label: 'Smite All Evil (All Wishes)' })
            sim.log(`${self.name}: Smite All Evil +${Math.round(0.2 * stacks * 100)}% from ${stacks} All Wishes`)
          }
          sim.removeBuff(self, 'lighthouse_all_wishes')
          for (const a of sim.allies(self.side)) {
            sim.removeBuff(a, 'lighthouse_inspire')
            sim.removeBuff(a, 'lighthouse_protect')
          }
        }
      },
      onHitTaken(sim, self) {
        const b = self.buffs.find(x => x.id === 'lighthouse_all_wishes')
        if (!b) return
        b.stacks = Math.max(0, (b.stacks ?? 1) - 1)
        const stacks = b.stacks ?? 0
        // Keep Inspire mitigation synced with current All Wishes.
        for (const a of sim.allies(self.side)) {
          const insp = a.buffs.find(x => x.id === 'lighthouse_inspire')
          if (insp) insp.mods = [{ stat: 'mitigation', value: Math.min(0.9, 0.05 * stacks) }]
        }
        if (stacks <= 0) {
          sim.removeBuff(self, 'lighthouse_all_wishes')
          // exit Smite Evil: dispel CC on self and delay 50%
          sim.removeDots(self, d => d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement')
          sim.delay(self, 0.50)
          for (const a of sim.allies(self.side)) {
            if (a.dead) continue
            sim.removeBuff(a, 'lighthouse_inspire')
            sim.removeBuff(a, 'lighthouse_protect')
            sim.addBuff(a, { id: 'ruined', name: 'Ruined', mods: [{ stat: 'vulnAll', value: 1.0 }], turns: 2, debuff: true, sourceId: self.id } as never)
          }
          sim.log(`${self.name}: All Wishes depleted — Smite Evil ends (Fallen/Ruined applied)`)
        }
      },
      onPlayerAbility(sim, self) {
        const b = self.buffs.find(x => x.id === 'lighthouse_all_wishes')
        if (!b) return
        b.stacks = Math.min(12, (b.stacks ?? 0) + 1)
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'lighthouse_all_wishes')
        for (const a of sim.allies(self.side)) {
          sim.removeBuff(a, 'lighthouse_inspire')
          sim.removeBuff(a, 'lighthouse_protect')
        }
      },
    },
  },
  // Senior Staff: Team Leader (Elite, Physical): Disciplined single 320%; Cost Reduction single 380%;
  // In Training… charges then releases Work Culture Shock on all targets (released ability absent →
  // authored AoE 300%). Deviation: Performance Points (seize/grant/Talent) and Team Building (summon).
  'Senior Staff: Team Leader': {
    abilities: [
      { id: 'leader_disciplined', name: 'Disciplined', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Physical' }] },
      { id: 'leader_cost', name: 'Cost Reduction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Physical' }] },
      { id: 'leader_training', name: 'In Training…', targetRule: 'self', effects: [] },
      { id: 'leader_shock', name: 'Work Culture Shock', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.2, elem: 'Physical' }] },
      { id: 'leader_teambuild', name: 'Team Building', targetRule: 'self', effects: [
        { op: 'summon', names: ['Grunt: Field Personnel', 'Grunt: Security Personnel'], count: 1 },
      ] },
      { id: 'leader_review', name: '720-Degree Review', targetRule: 'self', effects: [] },
      { id: 'leader_performance', name: 'Performance Boost', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'leader_charging')) return behavior.abilities.find(a => a.id === 'leader_shock')
        const seq = ['leader_teambuild', 'leader_training', 'leader_cost', 'leader_disciplined', 'leader_review']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    // Performance Boost: gains 1 Performance Point after unleashing an attack; Team Building
    // grants every Grunt 1 point; 720-Degree Review seizes all Grunt points.
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'leader_training') {
          sim.addBuff(self, { id: 'leader_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: In Training… — Charging (next action Work Culture Shock)`)
          return
        }
        if (ability?.id === 'leader_shock') {
          sim.removeBuff(self, 'leader_charging')
          return
        }
        if (ability?.id === 'leader_teambuild') {
          for (const u of sim.allies(self.side)) {
            if (u.dead || !(u.name.startsWith('Grunt: Field Personnel') || u.name.startsWith('Grunt: Security Personnel'))) continue
            sim.addBuff(u, { id: 'grunt_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: u.id })
          }
          sim.log(`${self.name}: Team Building — all Grunts gain 1 Performance Point`)
          return
        }
        if (ability?.id === 'leader_review') {
          let seized = 0
          for (const u of sim.allies(self.side)) {
            if (u.dead || !(u.name.startsWith('Grunt: Field Personnel') || u.name.startsWith('Grunt: Security Personnel'))) continue
            const b = u.buffs.find(x => x.id === 'grunt_points')
            if (!b) continue
            seized += b.stacks ?? 1
            sim.removeBuff(u, 'grunt_points')
          }
          if (seized > 0) {
            sim.addBuff(self, { id: 'leader_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: seized, maxStacks: 99, sourceId: self.id })
            sim.log(`${self.name}: 720-Degree Review seizes ${seized} Performance Point(s)`)
          }
          return
        }
        if (ability?.id === 'leader_disciplined' || ability?.id === 'leader_cost') {
          sim.addBuff(self, { id: 'leader_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        }
      },
      onKilled(sim, self, killer) {
        const b = self.buffs.find(x => x.id === 'leader_points')
        if (!b || killer.dead || killer.side !== 'ally' || killer.kind !== 'char') return
        sim.addBuff(killer, { id: 'performance_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: b.stacks ?? 1, maxStacks: 99, sourceId: self.id })
      },
    },
  },
  // "Past Confined and Caged" variants (Elite, Physical): base / Bug (Lamentation Like the
  // Jackals summons 2 Bubble Hounds; ATK Boost 7×30%, Evangelion 1100%) / Complete (lower
  // multipliers 300/200/1000%, ATK Boost 7×15%).
  '"Past Confined and Caged"': pastCaged('base'),
  '"Past Confined and Caged" (Bug)': pastCaged('bug'),
  '"Past Confined and Caged" (Complete)': pastCaged('complete'),
  // Guardian Shadow (Elite, Lightning): Lightning Recollection single 300%; Lightning Condemnation
  // blast 200%/150%; three Ban states on the player team, each violated by a different action and
  // punished by Inevitable Punishment (single Lightning 350%): Tranquil Ban = attacking the Shadow,
  // Disarm Ban = Basic ATK, Silent Ban = Skill. Bans last 2 turns and are consumed by a violation.
  'Guardian Shadow': {
    abilities: [
      { id: 'guardian_recollection', name: 'Lightning Recollection', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }] },
      { id: 'guardian_condemnation', name: 'Lightning Condemnation', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 1.5, elem: 'Lightning' }] },
      { id: 'guardian_tranquil', name: 'Tranquil Ban', targetRule: 'self', effects: [
        { op: 'debuff', to: 'playerTeam', chance: 2, buff: { id: GUARDIAN_BAN_ATTACK, name: 'Tranquil Ban', mods: [], turns: 1 } },
      ] },
      { id: 'guardian_disarm', name: 'Disarm Ban', targetRule: 'self', effects: [
        { op: 'debuff', to: 'playerTeam', chance: 2, buff: { id: GUARDIAN_BAN_BASIC, name: 'Disarm Ban', mods: [], turns: 1 } },
      ] },
      { id: 'guardian_silent', name: 'Silent Ban', targetRule: 'self', effects: [
        { op: 'debuff', to: 'playerTeam', chance: 2, buff: { id: GUARDIAN_BAN_SKILL, name: 'Silent Ban', mods: [], turns: 1 } },
      ] },
      { id: 'guardian_thunderstorm', name: 'Thunderstorm Condemnation', targetRule: 'random', effects: [
        { op: 'bounce', mult: 1.0, hits: 8, elem: 'Lightning', lockTarget: true, dotOnce: true, dot: { kind: 'Shock', mult: 1.0, turns: 2, chance: 0.5 } },
      ] },
      { id: 'guardian_inevitable', name: 'Inevitable Punishment', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
    ],
    // T1 single -> random Ban; T2 random Ban -> single; T3 Blast -> 8-hit bounce + Shock.
    ai: {
      choose(sim, actor, rt, behavior) {
        const hasOtherEnemy = sim.allies(actor.side).some(u => !u.dead && u.id !== actor.id)
        const bans = hasOtherEnemy ? ['guardian_tranquil', 'guardian_disarm', 'guardian_silent'] : ['guardian_disarm', 'guardian_silent']
        const seq = ['guardian_recollection', '__ban', '__ban', 'guardian_recollection', 'guardian_condemnation', 'guardian_thunderstorm']
        const token = seq[rt.patternIndex % seq.length]!
        const id = token === '__ban' ? bans[Math.floor(sim.rng() * bans.length)]! : token
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onBreak(sim) {
        for (const a of sim.allies('ally')) {
          if (a.dead) continue
          for (const id of [GUARDIAN_BAN_ATTACK, GUARDIAN_BAN_BASIC, GUARDIAN_BAN_SKILL]) sim.removeBuff(a, id)
        }
      },
      // Tranquil Ban: punished when the Shadow itself is attacked.
      onHitTaken(sim, self, attacker) {
        if (guardianBan(sim, self, GUARDIAN_BAN_ATTACK)) guardianPunish(sim, self, attacker)
      },
      // Disarm / Silent Ban: punished right after the player resolves the banned ability.
      onPlayerAbility(sim, self, actor, kind) {
        if (kind === 'basic' && guardianBan(sim, self, GUARDIAN_BAN_BASIC)) guardianPunish(sim, self, actor)
        if (kind === 'skill' && guardianBan(sim, self, GUARDIAN_BAN_SKILL)) guardianPunish(sim, self, actor)
      },
    },
  },
  // Guardian Shadow (Bug): same ban kit as base, but Thunderstorm 120% and Inevitable Punishment is AoE 400% (handled by guardianPunish).
  'Guardian Shadow (Bug)': {
    abilities: [
      { id: 'guardian_bug_recollection', name: 'Lightning Recollection', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }] },
      { id: 'guardian_bug_condemnation', name: 'Lightning Condemnation', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 1.5, elem: 'Lightning' }] },
      { id: 'guardian_bug_tranquil', name: 'Tranquil Ban', targetRule: 'self', effects: [
        { op: 'debuff', to: 'playerTeam', chance: 2, buff: { id: GUARDIAN_BAN_ATTACK, name: 'Tranquil Ban', mods: [], turns: 1 } },
      ] },
      { id: 'guardian_bug_disarm', name: 'Disarm Ban', targetRule: 'self', effects: [
        { op: 'debuff', to: 'playerTeam', chance: 2, buff: { id: GUARDIAN_BAN_BASIC, name: 'Disarm Ban', mods: [], turns: 1 } },
      ] },
      { id: 'guardian_bug_silent', name: 'Silent Ban', targetRule: 'self', effects: [
        { op: 'debuff', to: 'playerTeam', chance: 2, buff: { id: GUARDIAN_BAN_SKILL, name: 'Silent Ban', mods: [], turns: 1 } },
      ] },
      { id: 'guardian_bug_thunderstorm', name: 'Thunderstorm Condemnation', targetRule: 'random', effects: [
        { op: 'bounce', mult: 1.2, hits: 8, elem: 'Lightning', lockTarget: true, dotOnce: true, dot: { kind: 'Shock', mult: 1.0, turns: 2, chance: 0.5 } },
      ] },
      { id: 'guardian_bug_inevitable', name: 'Inevitable Punishment', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Lightning' }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const hasOtherEnemy = sim.allies(actor.side).some(u => !u.dead && u.id !== actor.id)
        const bans = hasOtherEnemy
          ? ['guardian_bug_tranquil', 'guardian_bug_disarm', 'guardian_bug_silent']
          : ['guardian_bug_disarm', 'guardian_bug_silent']
        const seq = ['guardian_bug_recollection', '__ban', '__ban', 'guardian_bug_recollection', 'guardian_bug_condemnation', 'guardian_bug_thunderstorm']
        const token = seq[rt.patternIndex % seq.length]!
        const id = token === '__ban' ? bans[Math.floor(sim.rng() * bans.length)]! : token
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onBreak(sim) {
        for (const a of sim.allies('ally')) {
          if (a.dead) continue
          for (const id of [GUARDIAN_BAN_ATTACK, GUARDIAN_BAN_BASIC, GUARDIAN_BAN_SKILL]) sim.removeBuff(a, id)
        }
      },
      onHitTaken(sim, self, attacker) {
        if (guardianBan(sim, self, GUARDIAN_BAN_ATTACK)) guardianPunish(sim, self, attacker)
      },
      onPlayerAbility(sim, self, actor, kind) {
        if (kind === 'basic' && guardianBan(sim, self, GUARDIAN_BAN_BASIC)) guardianPunish(sim, self, actor)
        if (kind === 'skill' && guardianBan(sim, self, GUARDIAN_BAN_SKILL)) guardianPunish(sim, self, actor)
      },
    },
  },
  // Cyclonic Swarm Mother (Elite, Quantum): Spurn the Abyssal Umbra single 350%; Weeping Upon the
  // Shore blast 300%/300%; Rain Is Born to Fall AoE 420%; Gestation of Tempest enters Breeding Frenzy
  // (marker). Deviation: the Incubation countdown entity, premature Mirage Fizzle Kid summons and the
  // Respite-by-the-Waters attack-count advance are not modelled.
  // Cyclonic Swarm Mother (data/md): Spurn the Abyssal Umbra single 350%; Weeping Upon the Shore
  // blast 300%; Gestation of Tempest adds Incubation to the Action Order + Breeding Frenzy; when
  // Incubation resolves -> Parturition of Tides summons up to 4 Mirage Fizzle Kid with Maelstrom's
  // Eye; while any kid is alive (Oceanic Quickening) the Mother continuously uses Rain Is Born to
  // Fall (420% Quantum) and has Toughness Protection; Respite By The Waters advances her 100% after
  // 4 player attacks.
  'Cyclonic Swarm Mother': {
    abilities: [
      { id: 'swarm_spurn', name: 'Spurn the Abyssal Umbra', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'swarm_weeping', name: 'Weeping Upon the Shore', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Quantum' }] },
      { id: 'swarm_rain', name: 'Rain Is Born to Fall', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.2, elem: 'Quantum' }] },
      { id: 'swarm_gestation', name: 'Gestation of Tempest', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'swarm_frenzy', name: 'Breeding Frenzy', mods: [], turns: Infinity } }] },
      { id: 'swarm_parturition', name: 'Parturition of Tides', targetRule: 'self', effects: [
        { op: 'summon', names: ['Mirage Fizzle Kid'], count: 4 },
      ] },
      { id: 'swarm_respite', name: 'Respite By The Waters', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const quick = sim.allies(actor.side).some(u => !u.dead && u.name.startsWith('Mirage Fizzle Kid')) || sim.hasBuff(actor, 'swarm_quickening')
        if (quick) return behavior.abilities.find(a => a.id === 'swarm_rain')
        const prefix = ['swarm_spurn', 'swarm_weeping', 'swarm_spurn', 'swarm_gestation']
        const idx = rt.patternIndex ?? 0
        const id = prefix[idx % prefix.length]!
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) { sim.rt(self).respiteHits = 0 },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'swarm_gestation') return
        const seq = (((sim.rt(self).incubationSeq as number) ?? 0) + 1)
        sim.rt(self).incubationSeq = seq
        const timer = sim.scheduleCountdown(self, {
          id: `incubation_${self.id}_${seq}`,
          name: 'Incubation',
          side: self.side,
          elem: self.elem,
          spd: 100,
          onEnd(s, owner) {
            if (owner.dead) return
            const beh = s.mechanics.behaviorOf(owner)
            const part = beh?.abilities.find(a => a.id === 'swarm_parturition')
            if (part) s.mechanics.executeAbility(owner, part, s.allies('ally').filter(u => !u.dead))
            for (const k of s.allies(owner.side)) {
              if (k.dead || !k.name.startsWith('Mirage Fizzle Kid')) continue
              s.addBuff(k, { id: 'maelstroms_eye', name: "Maelstrom's Eye", mods: [{ stat: 'mitigation', value: 0.20 }], turns: Infinity, sourceId: owner.id })
            }
            s.addBuff(owner, { id: 'swarm_quickening', name: 'Oceanic Quickening', mods: [], turns: Infinity, sourceId: owner.id })
            s.addBuff(owner, { id: 'swarm_quickening_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: owner.id } as never)
            s.log(`${owner.name}: Incubation resolves — Parturition of Tides`)
          },
        })
        timer.av = sim.baseAv(timer) * 1.5
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith('Mirage Fizzle Kid')) return
        const kids = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Mirage Fizzle Kid'))
        if (kids.length) return
        sim.removeBuff(self, 'swarm_quickening')
        sim.removeBuff(self, 'swarm_quickening_guard')
      },
      onHitTaken(sim, self, attacker, ability) {
        if (!attacker || attacker.side !== 'ally') return
        if (ability !== 'skill' && ability !== 'ult' && ability !== 'basic') return
        const rt = sim.rt(self) as Record<string, unknown>
        const n = ((rt.respiteHits as number) ?? 0) + 1
        const need = self.buffs.some(b => b.id === REVEL_IN_DESTRUCTION) ? 3 : 4
        if (n >= need) {
          rt.respiteHits = 0
          sim.advance(self, 1.0)
          sim.log(`${self.name}: Respite By The Waters — action advanced 100%`)
        } else {
          rt.respiteHits = n
        }
      },
    },
  },
  // Black Tide's Champion (base / Bug): Dreadtide blast 350/300 (Bug 400), Cast Marble
  // 400 (450), Fatal Clash locks target (+summon) into a Duel for 3 (2) turns; winning by
  // dealing 30% Max HP to the Champion grants the team Honor (+20% DMG 2t); Fatal Clash's
  // Spirit Breaker 500% (600%) AoE; Fated End converts 50% reduced HP to Corrosion; Morale
  // stacks (+20% DMG) on ally deaths.
  "Black Tide's Champion": blackTideChampion('base'),
  "Black Tide's Champion (Bug)": blackTideChampion('bug'),

  // "Present Inebriated in Revelry" variants (Elite, Wind): separate stackable Carousal DoTs.
  '"Present Inebriated in Revelry"': presentRevelry('base'),
  '"Present Inebriated in Revelry" (Bug)': presentRevelry('bug'),
  '"Present Inebriated in Revelry" (Complete)': presentRevelry('complete'),
  // "Tomorrow in Harmonious Chords" variants (Elite, Imaginary): Holy Night charge telegraph +
  // Bug Silent Night / Complete scaling.
  '"Tomorrow in Harmonious Chords"': tomorrowChords('base'),
  '"Tomorrow in Harmonious Chords" (Bug)': tomorrowChords('bug'),
  '"Tomorrow in Harmonious Chords" (Complete)': tomorrowChords('complete'),

  // Black Tide's Corroded Daemon: Shredding Landslide 300% + 50% Corrosion; Descending Decay
  // 4×240% random + 50% Corrosion; Filth Eater absorbs target Corrosion (else self DEF −30%/1t)
  // and gains Filth (3 stacks → Depravation next); Depravation → Torrential Surge 450% AoE +
  // 20% Max HP Corrosion to all; weakness break after Depravation recharges it.
  "Black Tide's Corroded Daemon": corrodedDaemon(),

  // Corrupting Shadowfiend: Torrential Rotbringer (Elite, Physical): Shredding Landslide single
  // (authored 300% — the "higher target HP, higher DMG" scaling is not modelled); Heartmarrow
  // Corrosion applies "Overloadable" (modelled as a self marker). Deviation: the HP-Overload /
  // Overload Settlement sub-battle, Absorb Impurity and the Black Tide Creature summon are omitted.
  'Corrupting Shadowfiend: Torrential Rotbringer': {
    abilities: [
      { id: 'rot_landslide', name: 'Shredding Landslide', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'rot_corrosion', name: 'Heartmarrow Corrosion', targetRule: 'self', effects: [] },
      { id: 'rot_descending', name: 'Descending Decay', targetRule: 'random', effects: [{ op: 'bounce', mult: 2.4, hits: 4, elem: 'Physical' }] },
      { id: 'rot_surge', name: 'Torrential Surge', targetRule: 'aoe', effects: [{ op: 'atrophy', fromMaxHp: 0.20, to: 'all', elem: 'Physical', label: 'Torrential Surge' }] },
      { id: 'rot_inrush', name: 'Black Tide Inrush', targetRule: 'self', effects: [{ op: 'summon', names: ['Black Tide Creature'], count: 2 }] },
      { id: 'rot_absorb', name: 'Absorb Impurity', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['rot_corrosion', 'rot_landslide', 'rot_descending', 'rot_inrush', 'rot_surge']
        const id = seq[(rt.patternIndex ?? 0) % seq.length]!
        rt.patternIndex = (rt.patternIndex ?? 0) + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'rot_corrosion') {
          self.overload = self.overload ?? 0
          for (const u of sim.allies(self.side)) {
            if (u.dead || u.id === self.id || u.kind === 'timer') continue
            u.overload = u.overload ?? 0
            sim.addBuff(u, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: self.id })
          }
          for (const u of sim.allies('ally')) {
            if (u.dead || u.kind !== 'char') continue
            u.overload = u.overload ?? 0
            sim.addBuff(u, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: self.id })
          }
          sim.log(`${self.name}: Heartmarrow Corrosion — all other units become Overloadable`)
          return
        }
        if (ability?.id === 'rot_landslide' || ability?.id === 'rot_descending') {
          const over = sim.units().filter(u => !u.dead && u.buffs.some(b => b.id === 'overloadable')).length
          if (over > 0) sim.addBuff(self, { id: 'rot_impurity', name: 'Absorb Impurity', mods: [{ stat: 'dmgAll', value: 0.10 * over }], turns: 2, sourceId: self.id })
        }
      },
    },
  },
  // Disciples of Sanctus Medicus: Shape Shifter (Elite, Lightning): Thunder-Shock single 350%;
  // Punishing Bolts blast 300%. Deviation: Mara-Summon (10% Max-HP cost + summon Mara-Struck
  // Soldiers) is not modelled (no summon / self-HP-cost op), nor Vigor Draining (Draining Hit heal).
  'Disciples of Sanctus Medicus: Shape Shifter': {
    abilities: [
      { id: 'shifter_thunder', name: 'Thunder-Shock', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'shifter_bolts', name: 'Punishing Bolts', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Lightning' }] },
      { id: 'shifter_calamity', name: 'Thudding Calamity', targetRule: 'single', effects: [{ op: 'attack', mult: 0.625, hits: 8, elem: 'Lightning' }] },
      // Mara-Summon: consumes 10% Max HP to summon 2 Mara-Struck Soldiers.
      { id: 'shifter_marasummon', name: 'Mara-Summon', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'shifter_hpcost', name: 'Mara-Summon', mods: [], turns: 1 } },
        { op: 'buff', to: 'self', buff: { id: 'shifter_vigor', name: 'Vigor Draining', mods: [], turns: Infinity } },
        { op: 'summon', names: ['Mara-Struck Soldier'], count: 2 },
      ] },
      { id: 'shifter_vigor_drain', name: 'Vigor Draining', targetRule: 'self', effects: [] },
    ],
    // T1 Thunder-Shock -> Mara-Summon (10% Max HP, 2 Mara-Struck Soldiers). T2 Thunder-Shock -> Thudding Calamity.
    ai: sequenceAI(['shifter_thunder', 'shifter_marasummon', 'shifter_thunder', 'shifter_calamity', 'shifter_bolts']),
    // Mara-Summon's HP cost + Vigor Draining: hits restore 2.5% Max HP while Rebirth-friendly allies are alive.
    passive: {
      onBeforeAttack(sim, self) {
        sim.facts.beginWindow(self.id)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'shifter_marasummon') {
          sim.hpChange(self, -Math.round(self.maxHp * 0.10), 'cost')
          return
        }
        // count hits dealt by this actor during the current attack window
        const dealt = sim.facts.windowHitCount(self.id)
        const hasRebirthAlly = sim.units().some(u =>
          u.side === self.side && !u.dead && u.id !== self.id
          && (u.buffs.some(b => b.id === 'rebirth' || /rebirth/i.test(b.name)) || /^Mara-Struck\b/i.test(u.name)))
        if (hasRebirthAlly) {
          for (let i = 0; i < dealt; i++) sim.heal(self, self.maxHp * 0.025, self)
        } else {
          sim.removeBuff(self, 'shifter_vigor')
        }
      },
      onKilled(sim, self, killer) { killMaraSummons(sim, self, killer) },
    },
  },
  // Dreamjolt Troupe's Beyond Overcooked (Elite, Fire): Ladle Swirl single 320%; Tornado Toss blast
  // 280%/220%; Ignite Stove (High Heat) charges then releases Flaming Stir-Fry AoE 620%.
  // Stove Heating (+1 when attacked or taking a DoT, 50% Slow) — Flame-Forged Feast at 6 stacks
  // enters High Heat (AV reset); 6 more during charge -> Kitchen Mishap, then clears stacks.
  "Dreamjolt Troupe's Beyond Overcooked": {
    abilities: [
      { id: 'cooked_ladle', name: 'Ladle Swirl', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Fire' }] },
      { id: 'cooked_tornado', name: 'Tornado Toss', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.2, elem: 'Fire' }] },
      { id: 'cooked_ignite', name: 'Ignite Stove', targetRule: 'self', require: { noBuff: 'cooked_charging' }, effects: [] },
      { id: 'cooked_flame', name: 'Flaming Stir-Fry', targetRule: 'aoe', require: { buff: 'cooked_charging' }, effects: [{ op: 'aoe', mult: 6.2, elem: 'Fire' }] },
      { id: 'cooked_mishap', name: 'Kitchen Mishap', targetRule: 'self', effects: [] },
      { id: 'cooked_feast', name: 'Flame-Forged Feast', targetRule: 'self', effects: [] },
      { id: 'cooked_inferno', name: 'Inferno Stove', targetRule: 'self', effects: [] },
    ],
    // Low Heat: T1 Ladle->Tornado, T2 Tornado->Ladle. At 6 Stove Heating (Flame-Forged
    // Feast) immediately enters High Heat (AV reset) and uses Ignite Stove; next action uses
    // Flaming Stir-Fry if heating stayed below 6, then clears stacks; reaching 6 while
    // charging triggers Kitchen Mishap (30% self / 5% allies, DEF -50%).
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'cooked_high_heat')) {
          if (!sim.hasBuff(actor, 'cooked_charging')) return behavior.abilities.find(a => a.id === 'cooked_ignite')
          return behavior.abilities.find(a => a.id === 'cooked_flame')
        }
        const seq = ['cooked_ladle', 'cooked_tornado', 'cooked_tornado', 'cooked_ladle']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onHitTaken(sim, self) { cookedBaseHeat(sim, self) },
      onDotTaken(sim, self) { cookedBaseHeat(sim, self) },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'cooked_ignite') {
          sim.addBuff(self, { id: 'cooked_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Ignite Stove — Charging, next action Flaming Stir-Fry`)
          return
        }
        if (ability?.id === 'cooked_flame') {
          sim.removeBuff(self, 'cooked_charging')
          sim.removeBuff(self, 'cooked_high_heat')
          sim.removeBuff(self, 'cooked_heat')
        }
        if (ability?.id !== 'cooked_ladle' && ability?.id !== 'cooked_tornado' && ability?.id !== 'cooked_flame') return
        for (const t of _targets) {
          if (t.dead || t.side !== 'ally') continue
          sim.applyDebuff(self, t, 0.5, () => sim.addBuff(t, {
            id: 'cooked_slow', name: 'Slow', mods: [{ stat: 'spdDown', value: 0.20 }], turns: 2, debuff: true, sourceId: self.id,
          } as never), 'Slow', 'Control')
        }
      },
      onBreak(sim, self) { sim.removeBuff(self, 'cooked_high_heat'); sim.removeBuff(self, 'cooked_charging'); sim.removeBuff(self, 'cooked_heat') },
    },
  },
  // Beyond Overcooked (Bug): 4 Stove Heating stacks while not charging trigger Stove Detonation
  // immediately (+50% SPD, charging); while charging uses Flaming Stir-Fry 580% every turn;
  // at 12 stacks Kitchen Mishap: self 20% Max HP, 5% Max HP to allies, DEF −50%, clears stacks.
  "Dreamjolt Troupe's Beyond Overcooked (Bug)": {
    abilities: [
      { id: 'cooked_bug_ladle', name: 'Ladle Swirl', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Fire' }] },
      { id: 'cooked_bug_tornado', name: 'Tornado Toss', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.5, elem: 'Fire' }] },
      { id: 'cooked_bug_detonate', name: 'Stove Detonation', targetRule: 'self', require: { noBuff: 'cooked_bug_charge' }, effects: [
        { op: 'buff', to: 'self', buff: { id: 'cooked_bug_charge', name: 'Charging', mods: [], turns: Infinity } },
        { op: 'buff', to: 'self', buff: { id: 'cooked_bug_spd', name: 'SPD Up', mods: [{ stat: 'spdPct', value: 0.50 }], turns: Infinity } },
      ] },
      { id: 'cooked_bug_flame', name: 'Flaming Stir-Fry', targetRule: 'aoe', require: { buff: 'cooked_bug_charge' }, effects: [{ op: 'aoe', mult: 5.8, elem: 'Fire' }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'cooked_bug_detonate_pending')) return behavior.abilities.find(a => a.id === 'cooked_bug_detonate')
        if (sim.hasBuff(actor, 'cooked_bug_charge')) return behavior.abilities.find(a => a.id === 'cooked_bug_flame')
        const seq = ['cooked_bug_ladle', 'cooked_bug_tornado', 'cooked_bug_tornado', 'cooked_bug_ladle']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onHitTaken(sim, self) { cookedBugHeat(sim, self) },
      onDotTaken(sim, self) { cookedBugHeat(sim, self) },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'cooked_bug_detonate') {
          sim.removeBuff(self, 'cooked_bug_detonate_pending')
          sim.log(`${self.name}: Stove Detonation — Charging (next actions Flaming Stir-Fry)`)
        }
        for (const t of targets) {
          if (t.dead || t.side !== 'ally') continue
          sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, {
            id: 'cooked_slow', name: 'Slow', mods: [{ stat: 'spdDown', value: 0.20 }], turns: 2, debuff: true, sourceId: self.id,
          } as never), 'Slow', 'Control')
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'cooked_heat')
        sim.removeBuff(self, 'cooked_bug_charge')
        sim.removeBuff(self, 'cooked_bug_spd')
        sim.removeBuff(self, 'cooked_bug_detonate_pending')
        sim.removeBuff(self, 'cooked_kitchen_def')
      },
    },
  },

  // Dreamjolt Troupe's Sweet Gorilla (Elite, Ice): Limited Free Drinks single 380%; SoulGlad Party
  // summons 2 Bubble Hounds; Celebration Fountain enters Charging + gains Toughness Protection,
  // then next action uses Unlimited Free Drinks (4 hits, one random target, Ice 380% each).
  // Hitting a Shielded target triggers 8% Max HP self Ice DMG + high chance (150% base) DEF -20%/2T.
  "Dreamjolt Troupe's Sweet Gorilla": {
    abilities: [
      { id: 'gorilla_drinks', name: 'Limited Free Drinks', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Ice' }] },
      { id: 'gorilla_party', name: 'SoulGlad Party', targetRule: 'self', effects: [
        { op: 'summon', names: ["Dreamjolt Troupe's Bubble Hound"], count: 2 },
      ] },
      { id: 'gorilla_fountain', name: 'Celebration Fountain', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', toughnessImmune: true, buff: { id: 'gorilla_toughness_guard', name: 'Toughness Protection', mods: [], turns: 2 } },
      ] },
      { id: 'gorilla_unlimited', name: 'Unlimited Free Drinks', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'gorilla_charging')) return behavior.abilities.find(a => a.id === 'gorilla_unlimited')
        const seq = ['gorilla_drinks', 'gorilla_party', 'gorilla_drinks', 'gorilla_fountain']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'gorilla_fountain') {
          sim.addBuff(self, { id: 'gorilla_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Celebration Fountain - Charging (next action Unlimited Free Drinks)`)
          return
        }
        if (ability?.id === 'gorilla_drinks') {
          if (targets.some(t => t && t.buffs.some(b => (b.shield ?? 0) > 0))) gorillaShieldRider(sim, self)
          return
        }
        if (ability?.id !== 'gorilla_unlimited') return
        sim.removeBuff(self, 'gorilla_charging')
        // Raw: 4 hits to one random target.
        const pool = sim.livingEnemiesOf(self).filter(u => !u.dead && u.kind === 'char')
        if (!pool.length) return
        const t = pool[sim.rngInt(pool.length)]!
        for (let i = 0; i < 4; i++) {
          if (t.dead) break
          sim.hit(self, t, { type: 'skill', mult: 3.8, elem: 'Ice', label: 'Unlimited Free Drinks' })
        }
        if (t.buffs.some(b => (b.shield ?? 0) > 0)) gorillaShieldRider(sim, self)
      },
    },
  },
  // Bug mode: "Limitless Free Drinks" freezes targets WITHOUT a Shield (50% base chance, 100% ATK
  // delayed DMG, 1 turn); Frenzied Free Drinks is 4 hits of 300% with Freeze on unshielded targets
  // and the 8% Max HP self rider on shielded targets.
  "Dreamjolt Troupe's Sweet Gorilla (Bug)": {
    abilities: [
      { id: 'gorillaB_drinks', name: 'Limitless Free Drinks', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.8, elem: 'Ice' },
        { op: 'control', kind: 'Freeze', chance: 0.5, turns: 1, mult: 1.0, noShield: true },
      ] },
      { id: 'gorillaB_party', name: 'SoulGlad Party', targetRule: 'self', effects: [
        { op: 'summon', names: ["Dreamjolt Troupe's Bubble Hound"], count: 2 },
      ] },
      { id: 'gorillaB_unlimited', name: 'Unlimited Free Drinks', targetRule: 'random', effects: [
        { op: 'bounce', mult: 3.8, hits: 4, elem: 'Ice' },
        { op: 'control', kind: 'Freeze', chance: 0.5, turns: 1, mult: 1.0, noShield: true },
      ] },
      { id: 'gorillaB_fountain', name: 'Celebration Fountain', targetRule: 'self', cast: 1, effects: [
        { op: 'buff', to: 'self', toughnessImmune: true, buff: { id: 'gorilla_toughness_guard', name: 'Toughness Protection', mods: [], turns: 2 } },
      ] },
      { id: 'gorillaB_frenzied', name: 'Frenzied Free Drinks', targetRule: 'self', effects: [] },
    ],
    ai: new PatternAI(['gorillaB_drinks', 'gorillaB_party', 'gorillaB_drinks', 'gorillaB_fountain', 'gorillaB_unlimited', 'gorillaB_fountain', 'gorillaB_frenzied']),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'gorillaB_drinks' || ability?.id === 'gorillaB_unlimited') {
          if (targets.some(t => t && t.buffs.some(b => (b.shield ?? 0) > 0))) gorillaShieldRider(sim, self)
          return
        }
        if (ability?.id !== 'gorillaB_frenzied') return
        for (let i = 0; i < 4; i++) {
          const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          if (!pool.length) break
          const t = pool[sim.rngInt(pool.length)]!
          const shielded = t.buffs.some(b => (b.shield ?? 0) > 0)
          sim.hit(self, t, { type: 'skill', mult: 3.0, elem: 'Ice', label: 'Frenzied Free Drinks' })
          if (shielded) gorillaShieldRider(sim, self)
          else if (!t.dead && sim.rng() < 0.99) {
            sim.applyDot(t, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: Math.floor(sim.effAtk(self) * 1.0), sourceUnit: self })
          }
        }
      },
    },
  },
  // Earthshaker Leo: Solblaze Winged Beast (Elite, Fire): Through the Darkness single 250%;
  // Heralding the Dawn sweeps 3 consecutive targets (authored as blast) + Burn; Light the Future
  // locks on then releases Praise Aquila (absent → authored AoE Fire 300%). Deviation: the sweep
  // left-to-right shape, the lock-on-ALL and the Radiant Macrocosm back-row talent are not modelled.
  'Earthshaker Leo: Solblaze Winged Beast': {
    abilities: [
      { id: 'leo_darkness', name: 'Through the Darkness', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Fire' }] },
      { id: 'leo_dawn', name: 'Heralding the Dawn', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.5, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.8, turns: 2, chance: 1.0 }] },
      { id: 'leo_future', name: 'Light the Future', targetRule: 'aoe', cast: 1, effects: [{ op: 'lockon' }] },
      { id: 'leo_praise', name: 'Praise Aquila', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Fire' }] },
      { id: 'leo_macrocosm', name: 'Radiant Macrocosm', targetRule: 'self', effects: [] },
    ],
    // T1 Through the Darkness -> Heralding the Dawn; T2 Light the Future (Charge ends the turn);
    // T3 release Light the Future (lock-on) -> Praise Aquila.
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['leo_darkness', 'leo_dawn', 'leo_future', 'leo_praise']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
  },
  // Ecliptic Inner Beast & Shadow of "Feixiao" (Elite, composite): hsr-data carries no stats and only
  // the Talent "Seance" (Nebula Devourer / Planeshred Claws / Worldpurge Tail share HP with the
  // Shadow). The shared-HP composite is not modelled → a self marker ability keeps the unit
  // resolvable. Deviation: the entire shared-HP multi-body encounter.
  'Ecliptic Inner Beast & Shadow of "Feixiao"': {
    abilities: [
      { id: 'ecliptic_seance', name: 'Seance', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'ecliptic_seance', name: 'Seance', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['ecliptic_seance']),
  },
  // Elegy Siren: Insatiable Leviathan (Elite, Ice): Embrace From the Waves AoE 250% (spammed
  // while Yearning for a Shared Dance from Heed The Ocean's Gift); Intoxicating Corruption blast
  // 250/150; Honeyed Brew AoE + DEF/RES −15%/2t; Psychedelic Elegy single 250% → Phantom Illusion:
  // target + its summons become Departed and a Hallucinogenic Mermaid is summoned (returns when the
  // Mermaid dies); Revel in Destruction applies Glacial Erosion (Ice RES −20%/2t); Respite By The
  // Waters queues Psychedelic Elegy after 5 received Basic/Skill/Ult attacks.
  'Elegy Siren: Insatiable Leviathan': {
    abilities: [
      { id: 'leviathan_embrace', name: 'Embrace From the Waves', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] },
      { id: 'leviathan_corruption', name: 'Intoxicating Corruption', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.5, elem: 'Ice' }] },
      { id: 'leviathan_brew', name: 'Honeyed Brew Sprinkled Like Stars', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.5, elem: 'Ice' },
        { op: 'debuff', chance: 1.0, buff: { id: 'leviathan_defdown', name: 'Inebriated Daze', mods: [{ stat: 'defRed', value: 0.15 }, { stat: 'resAll', value: -0.15 }], turns: 2 } },
      ] },
      { id: 'leviathan_elegy', name: 'Psychedelic Elegy', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Ice' }] },
      { id: 'leviathan_gift', name: "Heed The Ocean's Gift", targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'leviathan_dance', name: 'Yearning for a Shared Dance', mods: [], turns: Infinity } },
      ] },
      { id: 'leviathan_revel', name: 'Revel in Destruction', targetRule: 'self', effects: [] },
      { id: 'leviathan_respite', name: 'Respite By The Waters', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.leviathanRespite === true) {
          r.leviathanRespite = false
          return behavior.abilities.find(a => a.id === 'leviathan_elegy')
        }
        if (actor.buffs.some(b => b.id === 'leviathan_dance')) return behavior.abilities.find(a => a.id === 'leviathan_embrace')
        const seq = ['leviathan_brew', 'leviathan_corruption', 'leviathan_elegy', 'leviathan_gift']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) { sim.rt(self).respiteHits = 0 },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'leviathan_elegy') {
          const target = targets.find(t => t.side === 'ally' && t.kind === 'char' && !t.dead && !t.departedFlag)
          if (target) {
            target.departedFlag = true
            sim.addBuff(target, { id: 'phantom_illusion', name: 'Phantom Illusion', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
            const summons: string[] = []
            for (const u of sim.allies('ally')) {
              if (u.dead || u.id === target.id) continue
              if (u.kind === 'summon' && sim.rt(u).ownerId === target.id) {
                u.departedFlag = true
                summons.push(u.id)
              }
            }
            const rt = sim.rt(self) as Record<string, unknown>
            rt.leviathanPhantomTarget = target.id
            rt.leviathanPhantomSummons = summons
            const spec = enemyAtLevel('Hallucinogenic Mermaid', self.base.level, 1)
            if (spec) {
              sim.mechanics.spawnSummon(self, { ...spec, name: 'Hallucinogenic Mermaid', wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
              sim.log(`${self.name}: Psychedelic Elegy — ${target.name} Departed; Hallucinogenic Mermaid summoned`)
            }
            return
          }
        }
        if (ability?.id === 'leviathan_embrace' || ability?.id === 'leviathan_corruption' || ability?.id === 'leviathan_brew' || ability?.id === 'leviathan_elegy') {
          for (const t of targets) {
            if (t.dead || t.side !== 'ally' || t.kind !== 'char') continue
            sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, {
              id: 'leviathan_glacial_erosion', name: 'Glacial Erosion', mods: [{ stat: 'resRed:Ice', value: 0.20 }], turns: 2, debuff: true, sourceId: self.id,
            } as never), 'Glacial Erosion')
          }
        }
      },
      onHitTaken(sim, self, attacker, ability) {
        if (!attacker || attacker.side !== 'ally' || attacker.kind !== 'char') return
        if (ability !== 'basic' && ability !== 'skill' && ability !== 'ult') return
        const rt = sim.rt(self) as Record<string, unknown>
        const n = ((rt.respiteHits as number) ?? 0) + 1
        rt.respiteHits = n
        if (n < 5) return
        rt.respiteHits = 0
        rt.leviathanRespite = true
        sim.queueEnemyExtraAction(self)
        sim.log(`${self.name}: Respite By The Waters — Psychedelic Elegy queued`)
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith('Hallucinogenic Mermaid')) return
        const rt = sim.rt(self) as Record<string, unknown>
        const target = sim.units().find(u => u.id === rt.leviathanPhantomTarget)
        if (target && !target.dead) {
          target.departedFlag = false
          sim.removeBuff(target, 'phantom_illusion')
        }
        for (const id of ((rt.leviathanPhantomSummons as string[] | undefined) ?? [])) {
          const u = sim.units().find(x => x.id === id)
          if (u) u.departedFlag = false
        }
        rt.leviathanPhantomTarget = undefined
        rt.leviathanPhantomSummons = []
        sim.log(`${self.name}: Mermaid defeated — Phantom Illusion ends`)
      },
      onBreak(sim, self) { sim.removeBuff(self, 'leviathan_dance') },
    },
  },
  // Furiae Praetor (Elite, Imaginary): From Skyveil to Dawn sweeps 3 consecutive targets from the
  // leftmost (280% each); From Dawn to Skyveil from the rightmost; Resembling Furious Lion charges
  // then releases Drowned in the Crimson Sea next turn — absorbs every Furiae Warrior (authored
  // +400% ATK per absorbed), distributes 1200% ATK evenly among all ally targets and distributes
  // Vulnerability (400% total, 2 turns) evenly among them. Rise from the Grave summons 2 Warriors.
  // Polis Protector = War Armor 6 stacks (−10% DMG taken, 15% Max HP shatter, 20% delay, 3% per hit).
  'Furiae Praetor': {
    abilities: praetorAbilities(2),
    ai: praetorAI(),
    passive: {
      ...warArmor({ stacks: 6, shatterPct: 0.15, delayPct: 0.20, brokenPct: 0.03 }),
      onBeforeAttack(sim, self, ability) { praetorAbsorb(sim, self, ability) },
      onAfterAttack(sim, self, _targets, ability) { praetorAfter(sim, self, ability) },
    },
  },
  // Furiae Praetor (Bug): same rotation; Rise from the Grave summons 4 Warriors and Polis Protector
  // is 8 stacks at −20% DMG taken. Drowned in the Crimson Sea uses 120% base chance Vulnerability.
  'Furiae Praetor (Bug)': {
    abilities: praetorAbilities(4, 'praetorB'),
    ai: praetorAI('praetorB'),
    passive: {
      ...warArmor({ stacks: 8, dmgReduction: 0.20, shatterPct: 0.15, delayPct: 0.20, brokenPct: 0.03 }),
      onBeforeAttack(sim, self, ability) { praetorAbsorb(sim, self, ability) },
      onAfterAttack(sim, self, _targets, ability) { praetorAfter(sim, self, ability) },
    },
  },
  // God-Devourer Offspring (base / Bug): Devour 50%/80% Max HP + 1000/2000 ATK steal, stage
  // restore + heal, 6-hit / Weakness Break release with Rite of Expiation.
  'God-Devourer Offspring': godDevourer('base'),
  'God-Devourer Offspring (Bug)': godDevourer('bug'),

  // ---- Batch 24 — elite rank, part 4 (sweep / Moon-Rage / charge / War-Armor / composite) ------
  // Greatsword Guardian: Vanguard Wallbreaker (Elite, Imaginary): From Skyveil to Dawn / From Dawn
  // to Skyveil sweep 3 consecutive targets (authored as blast) 280%; Resembling Furious Lion charges
  // then releases Drowned in the Crimson Sea (absent → authored AoE Imaginary 300%); Military Might
  // Unstoppable gives every unit "HP Count" (raw has no stack value; the tutorial screenshot shows
  // 15/19, authored default 15). Deviation: Rise from the Grave (summon Titankin) is not modelled.
  'Greatsword Guardian: Vanguard Wallbreaker': {
    abilities: [
      { id: 'gguard_skyveil', name: 'From Skyveil to Dawn', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.8, elem: 'Imaginary' }] },
      { id: 'gguard_dawn', name: 'From Dawn to Skyveil', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.8, elem: 'Imaginary' }] },
      { id: 'gguard_lion', name: 'Resembling Furious Lion', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'gguard_might', name: 'Military Might Unstoppable', targetRule: 'self', effects: [{ op: 'hpCount', stacks: 15, to: 'all' }] },
      { id: 'gguard_grave', name: 'Rise from the Grave', targetRule: 'self', cooldown: 3, effects: [
        { op: 'summon', names: ['Furiae Warrior'], count: 2 },
      ] },
      { id: 'gguard_drowned', name: 'Drowned in the Crimson Sea', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['gguard_might', 'gguard_grave', 'gguard_lion', 'gguard_drowned', 'gguard_skyveil', 'gguard_dawn']),
  },
  // Howling Casket (base threshold 4 / Bug 6 with Lingering Fear; Slaughter Algorithm bonus).
  'Howling Casket': howlingCasket('base'),
  'Howling Casket (Bug)': howlingCasket('bug'),
  // Ichor Memosprite: Winged Serpent (Elite, Imaginary): Hemotort Whip single 350%; Hemotort Spew
  // blast 300%/250%; Menacing Warning charges, gains Whirl (5; Bug 7 + 10% DMG per stack equal to
  // Whirl) and delays its next action 50%; Hemotort Vortex AoE 350% + 200% per Whirl stack,
  // converts 50% of reduced HP to Corrosion, clears Whirl; Torque Counter (AoE 150% + Corrosion)
  // triggers when hit while Whirl > 0 once per attacker per turn, consumes 1 Whirl, and dispels
  // Charging at 0; Weakness Break dispels Charging/Whirl.
  'Ichor Memosprite: Winged Serpent': {
    abilities: [
      { id: 'serpent_whip', name: 'Hemotort Whip', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'serpent_spew', name: 'Hemotort Spew', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.5, elem: 'Imaginary' }] },
      { id: 'serpent_warning', name: 'Menacing Warning', targetRule: 'self', effects: [] },
      { id: 'serpent_vortex', name: 'Hemotort Vortex', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'serpent_counter', name: 'Torque Counter', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.5, elem: 'Imaginary' }] },
      { id: 'serpent_corkscrew', name: 'Corkscrew Charge', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'serpent_charge')) return behavior.abilities.find(a => a.id === 'serpent_vortex')
        const seq = ['serpent_whip', 'serpent_spew', 'serpent_warning']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onBeforeAttack(sim, self, ability) {
        if (ability?.id !== 'serpent_vortex') return
        const rt = sim.rt(self) as Record<string, unknown>
        const before: Record<string, number> = {}
        for (const t of sim.livingEnemiesOf(self)) if (!t.dead) before[t.id] = t.hp
        rt.serpentVortexHp = before
      },
      onAfterAttack(sim, self, _targets, ability) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability?.id === 'serpent_warning') {
          const bug = /\(Bug\)/.test(self.name)
          const stacks = bug ? 7 : 5
          sim.addBuff(self, { id: 'whirl', name: 'Whirl', mods: [], turns: Infinity, stacks, maxStacks: stacks, sourceId: self.id })
          if (bug) sim.addBuff(self, { id: 'whirl_dmg', name: 'DMG Boost', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: Infinity, stacks, maxStacks: stacks, sourceId: self.id })
          sim.addBuff(self, { id: 'serpent_charge', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          rt.serpentWhirl = stacks
          sim.delay(self, 0.5)
          sim.log(`${self.name}: Menacing Warning gains ${stacks} Whirl; next action delayed 50%`)
          return
        }
        if (ability?.id === 'serpent_vortex') {
          const stacks = ((rt.serpentWhirl as number) ?? 0)
          const targets = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          for (let i = 0; i < stacks; i++) {
            for (const t of targets) {
              if (t.dead) continue
              sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Imaginary', label: 'Hemotort Vortex (Whirl)' })
            }
          }
          const before = ((rt.serpentVortexHp as Record<string, number> | undefined) ?? {})
          for (const t of targets) {
            if (t.dead) continue
            const dmg = Math.max(0, (before[t.id] ?? t.hp) - t.hp)
            if (dmg > 0) sim.applyCorrosion(self, t, Math.floor(dmg * 0.5), 'serpent_vortex', 'Hemotort Vortex')
          }
          rt.serpentWhirl = 0
          delete rt.serpentVortexHp
          sim.removeBuff(self, 'whirl')
          sim.removeBuff(self, 'whirl_dmg')
          sim.removeBuff(self, 'serpent_charge')
        }
      },
      onHitTaken(sim, self, attacker) {
        const rt = sim.rt(self) as Record<string, unknown>
        const stacks = (rt.serpentWhirl as number) ?? 0
        if (stacks <= 0 || !attacker || attacker.dead) return
        const key = `${attacker.id}:${sim.actionContext.current()?.actionId ?? 0}`
        if (rt.serpentCounterKey === key) return
        rt.serpentCounterKey = key
        // Torque Counter: AoE 150% + Corrosion (50% of reduced HP), then lose 1 Whirl.
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          const before = t.hp
          sim.hit(self, t, { type: 'fua', mult: 1.5, elem: 'Imaginary', label: 'Torque Counter' })
          const dmg = Math.max(0, before - t.hp)
          if (!t.dead && dmg > 0) sim.applyCorrosion(self, t, Math.floor(dmg * 0.5), 'serpent_counter', 'Torque Counter')
        }
        const next = stacks - 1
        rt.serpentWhirl = next
        const wb = self.buffs.find(b => b.id === 'whirl')
        if (wb) wb.stacks = next
        const db = self.buffs.find(b => b.id === 'whirl_dmg')
        if (db) db.stacks = next
        if (next <= 0) {
          sim.removeBuff(self, 'whirl')
          sim.removeBuff(self, 'whirl_dmg')
          sim.removeBuff(self, 'serpent_charge')
          sim.log(`${self.name}: Whirl depleted — Charging dispelled`)
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'whirl')
        sim.removeBuff(self, 'whirl_dmg')
        sim.removeBuff(self, 'serpent_charge')
        sim.rt(self).serpentWhirl = 0
      },
    },
  },
  // Joy Ascendant (Elite, Wind): Rapturous Exhalation single 350%; Jubilation bounce 300%x4
  // (50% fixed Paramount Bliss per hit; other Joy Ascendants also Jubilation for 35% of the
  // initiator damage); Blossoming Smile -> Budding then Euphoric Spiral AoE 500% (removes Bliss
  // -> 30% delay + SP -1 per Bliss target). Bliss is removed when its holder uses a Basic ATK
  // (50% chance refund 1 SP); Illwish Fission splits on death into 2 Prelude (20% HP, -20 Tough),
  // then each Prelude into 2 Finale (40% HP, -60 Tough), grants 5 Punchline, advances one child
  // 60% / delays the other 20%, capped by the 5-enemy field limit.
  'Joy Ascendant': {
    abilities: [
      { id: 'joy_exhalation', name: 'Rapturous Exhalation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Wind' }] },
      { id: 'joy_jubilation', name: 'Jubilation', targetRule: 'random', effects: [
        { op: 'bounce', mult: 3.0, hits: 4, elem: 'Wind' },
      ] },
      { id: 'joy_smile', name: 'Blossoming Smile', targetRule: 'self', effects: [] },
      { id: 'joy_euphoric', name: 'Euphoric Spiral', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Wind' }] },
      { id: 'joy_fission', name: 'Illwish Fission', targetRule: 'self', effects: [] },
    ],
    // T1 (first only): Exhalation -> Jubilation. Then loop T2/T3: Jubilation -> Smile;
    // Euphoric Spiral -> Exhalation.
    ai: (() => {
      const base = new PrefixPatternAI(['joy_exhalation', 'joy_jubilation'], ['joy_jubilation', 'joy_smile', 'joy_euphoric', 'joy_exhalation'])
      return {
        choose(sim, actor, rt, behavior) {
          if (sim.hasBuff(actor, 'joy_budding')) return behavior.abilities.find(a => a.id === 'joy_euphoric')
          return base.choose(sim, actor, rt, behavior)
        },
      }
    })(),
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.joyRootMaxHp === undefined) {
          rt.joyRootMaxHp = self.maxHp
          rt.joyRootTough = self.maxToughness
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'joy_jubilation') {
          const pool = sim.livingEnemiesOf(self).filter(u => !u.dead && u.kind === 'char')
          for (let i = 0; i < 4; i++) {
            if (!pool.length) break
            const t = pool[sim.rngInt(pool.length)]!
            if (sim.rng() < 0.5) {
              sim.addBuff(t, { id: 'joy_bliss', name: 'Paramount Bliss', mods: [], turns: 2, debuff: true, unremovable: true, sourceId: self.id } as never)
            }
          }
          const others = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && u.name.startsWith('Joy Ascendant'))
          for (const other of others) {
            sim.hitRandom(other, 4, { type: 'skill', mult: 3.0 * 0.35, elem: 'Wind', label: 'Jubilation' })
          }
          return
        }
        if (ability?.id === 'joy_smile') {
          sim.addBuff(self, { id: 'joy_budding', name: 'Budding', mods: [], turns: Infinity, sourceId: self.id })
          return
        }
        if (ability?.id === 'joy_euphoric') {
          sim.removeBuff(self, 'joy_budding')
          const pool = sim.livingEnemiesOf(self).filter(u => !u.dead)
          for (const t of pool) {
            if (!t.buffs.some(b => b.id === 'joy_bliss')) continue
            sim.removeBuff(t, 'joy_bliss')
            sim.delay(t, 0.30)
            sim.drainSp(1)
            sim.log(`${t.name}: Paramount Bliss removed by Euphoric Spiral (delay 30%, SP -1)`)
          }
        }
      },
      onPlayerAbility(sim, _self, actor, kind) {
        if (kind !== 'basic') return
        if (!actor.buffs.some(b => b.id === 'joy_bliss')) return
        sim.removeBuff(actor, 'joy_bliss')
        if (sim.rng() < 0.5) sim.gainSp(1)
        sim.log(`${actor.name}: Paramount Bliss removed by Basic ATK`)
      },
      onKilled(sim, self) {
        const phase = /Prelude/.test(self.name) ? 'finale' : /Finale/.test(self.name) ? 'none' : 'prelude'
        if (phase === 'none') return
        const rt = sim.rt(self) as Record<string, unknown>
        const rootHp = (rt.joyRootMaxHp as number) ?? self.maxHp
        const rootTough = (rt.joyRootTough as number) ?? self.maxToughness
        const room = Math.max(0, 5 - sim.allies(self.side).filter(u => !u.dead && u.kind !== 'timer').length)
        const count = Math.min(2, room)
        const spec = enemyAtLevel('Joy Ascendant', self.base.level, 1)
        if (!spec) return
        const phaseName = phase === 'prelude' ? 'Joy Ascendant: Prelude' : 'Joy Ascendant: Finale'
        const hp = Math.max(1, Math.floor(rootHp * (phase === 'prelude' ? 0.20 : 0.40)))
        const tough = Math.max(1, rootTough - (phase === 'prelude' ? 20 : 60))
        const spawned: Unit[] = []
        for (let i = 0; i < count; i++) {
          const name = count > 1 ? `${phaseName} #${i + 1}` : phaseName
          const child = sim.mechanics.spawnSummon(self, { ...spec, name, hp, toughness: tough, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
          const crt = sim.rt(child) as Record<string, unknown>
          crt.joyRootMaxHp = rootHp
          crt.joyRootTough = rootTough
          spawned.push(child)
        }
        if (spawned[0]) sim.advance(spawned[0], 0.60)
        if (spawned[1]) sim.delay(spawned[1], 0.20)
        sim.gainPunchline(5, self)
        sim.log(`${self.name}: Illwish Fission splits into ${spawned.length} ${phase === 'prelude' ? 'Prelude' : 'Finale'} (+5 Punchline)`)
      },
    },
  },
  // Lady of Crashing Waves (base / Bug): Revel/Yearning + Embrace/Fever, Respite advance, Bug 250/300%.
  'Lady of Crashing Waves': ladyCrashingWaves('base'),
  'Lady of Crashing Waves (Bug)': ladyCrashingWaves('bug'),
  // Moonlit Pegasus (Elite, Quantum): Creating Moonlight 300% single; Triple Waning Moon sweeps
  // 3 consecutive targets from the right (260%) and applies Oronyx's Mark; Double Waxing Moon locks
  // 2 targets then Sixfold Plenilune hits both for 450% and applies Oronyx's Mark. Second mark ->
  // Quantum DMG + Entanglement (Oronyx/Aquila combo -> 25% Max HP True DMG + Energy loss);
  // Ult on the marked ally removes the mark.
  'Moonlit Pegasus': {
    abilities: [
      { id: 'pegasus_moonlight', name: 'Creating Moonlight', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
      { id: 'pegasus_waning', name: 'Triple Waning Moon', targetRule: 'sweepRight', effects: [{ op: 'sweep', mult: 2.6, elem: 'Quantum' }] },
      { id: 'pegasus_waxing', name: 'Double Waxing Moon', targetRule: 'self', effects: [] },
      { id: 'pegasus_plenilune', name: 'Sixfold Plenilune', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'pegasus_waxing_charge')) return behavior.abilities.find(a => a.id === 'pegasus_plenilune')
        const seq = ['pegasus_moonlight', 'pegasus_waxing', 'pegasus_moonlight', 'pegasus_waning']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'pegasus_waning') {
          applyOronyxMark(sim, self, targets)
          return
        }
        if (ability?.id === 'pegasus_waxing') {
          const pool = sim.livingEnemiesOf(self).filter(u => !u.dead && u.kind === 'char')
          const copy = [...pool]
          const locked: Unit[] = []
          for (let i = 0; i < 2 && copy.length; i++) locked.push(copy.splice(sim.rngInt(copy.length), 1)[0]!)
          for (const t of locked) sim.addBuff(t, { id: 'pegasus_locked', name: 'Double Waxing Moon', mods: [], turns: 2, debuff: true, sourceId: self.id })
          sim.addBuff(self, { id: 'pegasus_waxing_charge', name: 'Double Waxing Moon', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Double Waxing Moon locks ${locked.map(t => t.name).join(', ')}`)
          return
        }
        if (ability?.id === 'pegasus_plenilune') {
          sim.removeBuff(self, 'pegasus_waxing_charge')
          const locked = sim.livingEnemiesOf(self).filter(u => !u.dead && u.buffs.some(b => b.id === 'pegasus_locked'))
          const hit: Unit[] = []
          for (const t of locked) {
            sim.removeBuff(t, 'pegasus_locked')
            sim.hit(self, t, { type: 'skill', mult: 4.5, elem: 'Quantum', label: 'Sixfold Plenilune' })
            if (!t.dead) hit.push(t)
          }
          applyOronyxMark(sim, self, hit)
        }
      },
      onPlayerAbility(sim, _self, actor, kind) {
        if (kind !== 'ult') return
        sim.removeBuff(actor, 'pegasus_oronyx_mark')
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'pegasus_waxing_charge')
        for (const t of sim.allies('ally')) sim.removeBuff(t, 'pegasus_locked')
      },
    },
  },
  // Noontide (Sunlight) Gryphon: base applies Aquila's Mark (second application -> Fire DMG +
  // Energy -40; Oronyx combo -> 25% Max HP True DMG + Entanglement); Bug applies Enkindle
  // (stacking 100% ATK Burn, 2t) and Praise Aquila +200% Fire on Enkindled targets.
  'Noontide Gryphon': noontideGryphon('base'),
  'Noontide Gryphon (Bug)': noontideGryphon('bug'),
  // Rocking Rebel (base / Bug): Sweep the Left!/Right! 280% on 3 consecutive targets (left/right);
  // Performance Rehearsal enters Charging (next action Time to Rock! 500% AoE; only one Rebel may
  // Charge; break dispels silently). Aha Instant: gains Frenzied Rendition, interrupts Charging
  // (+40% DMG taken 2t + 10 Punchline). Get Hyped!: non-Frenzy gives other enemies SPD +50% 1t
  // (Bug also +50% DMG 1t + immediate Extra Action); Frenzy hits other enemies for 10% Rebel
  // Max HP + 40 Toughness, 50% Revelry, and grants 10 Punchline. Entry advances 75%.
  'Rocking Rebel': rockingRebel('base'),
  'Rocking Rebel (Bug)': rockingRebel('bug'),
  // Sanerot Hearteater (Elite, composite): hsr-data carries only the Talents "Seance" (Nebula
  // Devourer / Planeshred Claws / Worldpurge Tail / Hellcharred Shadow General share HP) and
  // "Synchronization" (their Weakness Break reduces Sanerot's Toughness). No attack skills. The
  // shared-HP composite is not modelled → a self marker keeps the unit resolvable. Deviation: the
  // entire shared-HP / Toughness-sync multi-body encounter.
  'Sanerot Hearteater': {
    abilities: [
      { id: 'sanerot_seance', name: 'Seance', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sanerot_seance', name: 'Seance', mods: [], turns: Infinity } }] },
      { id: 'sanerot_sync', name: 'Synchronization', targetRule: 'self', effects: [] },
    ],
    ai: sequenceAI(['sanerot_seance']),
  },
  // Synergy Duo: Bloodbound Dark Duelist (Elite, Physical): Dreadtide AoE 350%; Cast Marble single
  // 400%; Desperate Deathmatch enters the "split battlefield" state (marker). Deviation: the split
  // battlefields, Blood-Sworn Alliance (summon Black Tide Creature), Fated End Corrosion and
  // Indomitable Battle (knockdown → Repose → revive) are not modelled.
  'Synergy Duo: Bloodbound Dark Duelist': {
    abilities: [
      { id: 'duelist_dreadtide', name: 'Dreadtide', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.5, elem: 'Physical' },
        { op: 'corrosion', to: 'all', hpRatio: 0.5 },
      ] },
      { id: 'duelist_marble', name: 'Cast Marble', targetRule: 'single', effects: [
        { op: 'attack', mult: 4.0, elem: 'Physical' },
        { op: 'corrosion', to: 'targets', hpRatio: 0.5 },
      ] },
      { id: 'duelist_breaker', name: 'Spirit Breaker', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 5.0, elem: 'Physical' },
        { op: 'corrosion', to: 'all', hpRatio: 0.5 },
      ] },
      { id: 'duelist_deathmatch', name: 'Desperate Deathmatch', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'duelist_split', name: 'Desperate Deathmatch', mods: [], turns: Infinity } }] },
      { id: 'duelist_alliance', name: 'Blood-Sworn Alliance', targetRule: 'self', effects: [
        { op: 'summon', names: ["Black Tide's Corroded Axe", "Black Tide's Decrepit Bow"], count: 2 },
      ] },
      { id: 'duelist_fated', name: 'Fated End', targetRule: 'self', effects: [] },
      { id: 'duelist_indomitable', name: 'Indomitable Battle', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['duelist_deathmatch', 'duelist_alliance', 'duelist_dreadtide', 'duelist_marble', 'duelist_breaker']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        (sim.rt(self) as Record<string, unknown>).duelistReposeUsed = false
      },
      onKilled(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.duelistReposeUsed === true) return
        rt.duelistReposeUsed = true
        sim.addBuff(self, { id: 'duelist_repose', name: 'Repose', mods: [], turns: 2, sourceId: self.id })
        sim.revive(self, Math.max(1, Math.floor(self.maxHp * 0.50)), self)
        sim.delay(self, 1.0)
        sim.log(`${self.name}: Indomitable Battle — knocked down into Repose, revives at 50% HP`)
      },
    },
  },
  // Synergy Duo: Ironclad White Guard (Elite, Imaginary): From Skyveil to Dawn sweep 3 consecutive
  // targets (authored as blast) 300%; Resembling Furious Lion charges then releases Drowned in the
  // Crimson Sea (absent → authored AoE Imaginary 300%). War Armor (Polis Protector) → §57 passive.
  // Deviation: Rise from the Grave (summon Titankin), Indomitable Battle (knockdown/revive) and the
  // sweep direction are not modelled.
  'Synergy Duo: Ironclad White Guard': {
    abilities: [
      { id: 'guard_skyveil', name: 'From Skyveil to Dawn', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Imaginary' }] },
      { id: 'guard_lion', name: 'Resembling Furious Lion', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'guard_grave', name: 'Rise from the Grave', targetRule: 'self', cooldown: 3, effects: [
        { op: 'summon', names: ['Furiae Warrior'], count: 2 },
      ] },
      { id: 'guard_drowned', name: 'Drowned in the Crimson Sea', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }] },
      { id: 'guard_polis', name: 'Polis Protector', targetRule: 'self', effects: [] },
      { id: 'guard_indomitable', name: 'Indomitable Battle', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['guard_grave', 'guard_lion', 'guard_drowned', 'guard_skyveil']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: warArmor(),
  },

  // ── Batch 25 — bosses ───────────────────────────────────────────────────────────────────────
  // "Harmonious Choir" The Great Septimus (Boss, Imaginary): Grazioso 300%; Maestoso 400%;
  // Vaneggiando Alien Dream; Accelerando -> Volteggiando (all acting Echoes 240% single, restores
  // their Toughness); Accrescendo -> Tempestoso (500% AoE + Echoes 75% each); Allargando (+30%
  // DMG, -75% DMG taken, 12.5% Shield, Toughness immunity); Im Anfang war das Wort (7 turns) ->
  // Im Anfang war die Tat 975% AoE; Come Un Sogno / Work of Creation summon 4 Echoes whose damage
  // redirects to the boss; Echo/Boss Weakness Break delays action and applies Walk in the Light.
  // Phase 2 opening Tempestoso restores broken Echoes' Toughness.
  '"Harmonious Choir" The Great Septimus': {
    abilities: [
      { id: 'septimus_grazioso', name: 'Grazioso', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'septimus_maestoso', name: 'Maestoso', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'septimus_vaneggiando', name: 'Vaneggiando', targetRule: 'single', effects: [{ op: 'alienDream', chance: 2.0, healPct: 0.05, vuln: 0.5 }] },
      { id: 'septimus_accelerando', name: 'Accelerando', targetRule: 'self', cast: 1, effects: [] },
      { id: 'septimus_accrescendo', name: 'Accrescendo', targetRule: 'self', cast: 1, effects: [] },
      { id: 'septimus_volteggiando', name: 'Volteggiando', targetRule: 'single', effects: [] },
      { id: 'septimus_tempestoso', name: 'Tempestoso', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }] },
      { id: 'septimus_allargando', name: 'Allargando', targetRule: 'self', effects: [
        { op: 'shield', frac: 0.125 },
        { op: 'buff', to: 'self', buff: { id: 'septimus_light_state', name: 'If We Live In the Light', mods: [{ stat: 'dmgAll', value: 0.30 }, { stat: 'mitigation', value: 0.75 }], turns: Infinity } },
        { op: 'guard', toughnessImmune: true },
      ] },
      { id: 'septimus_word', name: 'Im Anfang war das Wort', targetRule: 'self', cast: 1, effects: [] },
      { id: 'septimus_tat', name: 'Im Anfang war die Tat', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 9.75, elem: 'Imaginary' }] },
      { id: 'septimus_sogno', name: 'Come Un Sogno', targetRule: 'self', effects: [{ op: 'summon', names: ['Echo of Faded Dreams'], count: 4 }] },
      { id: 'septimus_work', name: 'Work of Creation', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.septimusForce as string | undefined
        if (forced) { r.septimusForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const cycle = ['septimus_accelerando', 'septimus_maestoso', 'septimus_accrescendo', 'septimus_grazioso', 'septimus_vaneggiando', 'septimus_allargando', 'septimus_word']
        return behavior.abilities.find(a => a.id === cycle[idx % cycle.length])
      },
    },
    passive: (() => {
      const echoList = (sim: SimApi, self: Unit): Unit[] =>
        sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Echo of Faded Dreams'))
      const echoHitAoe = (sim: SimApi, echoes: Unit[], mult: number, label: string): void => {
        for (const e of echoes) sim.hitAoe(e, { type: 'skill', mult, elem: 'Imaginary', canCrit: false, toughDmg: 0, label })
      }
      const walkInLight = (sim: SimApi, self: Unit): void => {
        const shield = Math.max(1, Math.floor(self.maxHp * 0.05))
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          sim.addBuff(t, { id: 'walk_in_light', name: 'Walk in the Light', mods: [], turns: 2, shield, sourceId: self.id } as never)
        }
        sim.log(`${self.name}: applies Walk in the Light to all targets`)
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.septimusForce = undefined
          rt.septimusWordLeft = 0
          rt.septimusP2 = false
          spawnDreamEchoes(sim, self)
          sim.log(`${self.name}: Come Un Sogno — summons 4 Echoes of Faded Dreams (damage redirected to boss)`)
        },
        onAfterAttack(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          if (ability.id === 'septimus_sogno') { spawnDreamEchoes(sim, self); return }
          if (ability.id === 'septimus_accelerando') { rt.septimusForce = 'septimus_volteggiando'; sim.log(`${self.name}: Accelerando — next action Volteggiando`); return }
          if (ability.id === 'septimus_accrescendo') { rt.septimusForce = 'septimus_tempestoso'; sim.log(`${self.name}: Accrescendo — next action Tempestoso`); return }
          if (ability.id === 'septimus_word') { rt.septimusForce = 'septimus_tat'; sim.log(`${self.name}: Im Anfang war das Wort - next action Im Anfang war die Tat`); return }
          if (ability.id === 'septimus_volteggiando') {
            const echoes = echoList(sim, self)
            if (!echoes.length) { sim.log(`${self.name}: Volteggiando failed — no Echo can act`); return }
            const t = targets.find(x => x.side === 'ally' && !x.dead) ?? sim.allies('ally').find(x => x.kind === 'char' && !x.dead)
            if (t) for (const e of echoes) sim.hit(e, t, { type: 'skill', mult: 2.4, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Volteggiando' })
            for (const e of echoes) if (e.broken) sim.restoreToughness(e)
            sim.log(`${self.name}: Volteggiando — ${echoes.length} Echo(es) attack`)
            return
          }
          if (ability.id === 'septimus_tempestoso') {
            const echoes = echoList(sim, self)
            echoHitAoe(sim, echoes, 0.75, 'Tempestoso')
            for (const e of echoes) if (e.broken) sim.restoreToughness(e)
            sim.log(`${self.name}: Tempestoso — Echoes deal 75% AoE`)
          }
        },
        onAllyBreak(sim: SimApi, self: Unit, ally: Unit) {
          if (!ally.name.startsWith('Echo of Faded Dreams') || self.dead) return
          sim.delay(self, 0.25)
          sim.log(`${self.name}: Echo ${ally.name} Weakness Broken — action delayed`)
        },
        onBreak(sim: SimApi, self: Unit) {
          sim.delay(self, 0.25)
          walkInLight(sim, self)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (rt.septimusP2 === true || sim.mechanics.hpBar(self) < 2) return
          rt.septimusP2 = true
          rt.septimusForce = 'septimus_tempestoso'
          for (const e of echoList(sim, self)) if (e.broken) sim.restoreToughness(e)
          sim.log(`${self.name}: Phase 2 — tempestoso immediately, Echoes recover Toughness`)
        },
      }
    })(),
  },
  // @SparxiConOfficial (Boss, Quantum): Net Battle! single 350%; Bring the Beat In! AoE 350%; Get On
  // the Mic! enters Live Showdown (marker); Stream Promo advances its allies' actions 25% and gives
  // them +25% CRIT Rate. Deviation: the prime-field/sub-field battlefields, popularity stacks, the
  // Follower Growth / Bleeding Followers RES-PEN and DMG-Boost economies, Fan Frenzy, Aha Instant
  // and Elation skills are not modelled.
  '@SparxiConOfficial': {
    abilities: [
      { id: 'sparxi_net', name: 'Net Battle!', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'sparxi_beat', name: 'Bring the Beat In!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Quantum' }] },
      { id: 'sparxi_mic', name: 'Get On the Mic!', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sparxi_showdown', name: 'Live Showdown', mods: [], turns: Infinity } }] },
      { id: 'sparxi_promo', name: 'Stream Promo', targetRule: 'self', effects: [
        { op: 'advance', pct: 0.25, to: 'alliesOther' },
        { op: 'buff', to: 'alliesOther', buff: { id: 'sparxi_viewers', name: 'Flooding Viewers', mods: [{ stat: 'critRate', value: 0.25 }], turns: 1 } },
      ] },
      { id: 'sparxi_friendship', name: 'Friendship Level Adjustment', targetRule: 'self', effects: [] },
      { id: 'sparxi_fan', name: 'Fan Frenzy', targetRule: 'self', effects: [] },
      { id: 'sparxi_commence', name: 'Commence Chat Bombing!', targetRule: 'self', effects: [] },
      { id: 'sparxi_bullet', name: 'Bullet Comments Ready!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 12.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['sparxi_beat', 'sparxi_net', 'sparxi_mic', 'sparxi_promo', 'sparxi_friendship', 'sparxi_commence', 'sparxi_bullet', 'sparxi_fan']),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability?.id === 'sparxi_friendship') {
          sim.addBuff(self, { id: 'sparxi_popularity', name: 'Ally Popularity', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          sim.log(`${self.name}: Friendship Level Adjustment — popularity advanced`)
          return
        }
        if (ability?.id === 'sparxi_fan') {
          for (const a of sim.allies(self.side)) {
            if (a.dead || a.kind === 'timer') continue
            sim.addBuff(a, { id: 'sparxi_fan_frenzy', name: 'Fan Frenzy', mods: [{ stat: 'mitigation', value: 0.50 }], turns: Infinity, sourceId: self.id })
          }
          sim.log(`${self.name}: Fan Frenzy — prime-field DMG taken reduced and CC immune window`)
          return
        }
        if (ability?.id === 'sparxi_commence') {
          sim.removeBuff(self, 'sparxi_showdown')
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'sparxi_chat_bombing', name: 'Chat Bombing', mods: [{ stat: 'vulnAll', value: 1.0 }], turns: 2, debuff: true, sourceId: self.id } as never), 'Commence Chat Bombing!')
            sim.delay(t, 0.50)
          }
          sim.gainSp(6)
          const aha = (sim as unknown as { aha?: Unit }).aha
          if (aha && !aha.dead) sim.queueEnemyExtraAction(aha)
          sim.log(`${self.name}: Commence Chat Bombing! — +100% DMG taken, delay 50%, +6 SP, Aha extra turn`)
          return
        }
        if (ability?.id === 'sparxi_bullet') {
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            sim.applyDebuff(self, t, 0.5, () => sim.addBuff(t, { id: 'sparxi_bullet_penalty', name: 'Bullet Comment Penalty', mods: [{ stat: 'spdPct', value: -0.20 }], turns: 2, debuff: true, sourceId: self.id } as never), 'Bullet Comments Ready!')
          }
          void rt
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'sparxi_showdown')
        for (const a of sim.allies(self.side)) sim.removeBuff(a, 'sparxi_fan_frenzy')
      },
    },
  },

  // Abundant Ebon Deer (Boss, Lightning/Wind): Wavering Bleat single 350%; Caress of Wind AoE 280%;
  // Outrage single 200% Wind + Wind Shear (50%/stack, max 5) + Outrage mark; Hardy Leaf Sheath
  // +200% DEF 1t (Toughness immune); Engender +30% ATK 2t; Retaliation counters with Leaf Hinging
  // (150% Lightning + Shock); Last Spring heals allies 25% Max HP. Deviation: the Pedicel summons
  // (Twigs), Rebirth/Everlife full restore, Vigor Overflow, Synwood Renewal, Flamboyant Gore charge,
  // Surrounded Protection, the Illusion mode and Pure Fiction are not modelled.
  'Abundant Ebon Deer': {
    abilities: [
      { id: 'deer_bleat', name: 'Wavering Bleat', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'deer_caress', name: 'Caress of Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Wind' }] },
      { id: 'deer_outrage', name: 'Outrage', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stacks: 5, turns: 2, chance: 1.0 },
        { op: 'control', kind: 'Outrage', chance: 1.0, turns: 2 },
      ] },
      { id: 'deer_sheath', name: 'Hardy Leaf Sheath', targetRule: 'self', effects: [
        { op: 'guard', toughnessImmune: true },
        { op: 'buff', to: 'self', buff: { id: 'deer_sheath', name: 'Hardy Leaf Sheath', mods: [{ stat: 'defPct', value: 2.0 }], turns: 1 } },
      ] },
      { id: 'deer_engender', name: 'Engender', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'deer_engender', name: 'Engender', mods: [{ stat: 'atkPct', value: 0.30 }], turns: 2 } }] },
      { id: 'deer_retaliation', name: 'Retaliation', targetRule: 'self', effects: [{ op: 'counter', ability: { id: 'deer_leaf', name: 'Leaf Hinging', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }] } }] },
      { id: 'deer_lastspring', name: 'Last Spring', targetRule: 'self', effects: [{ op: 'heal', frac: 0.25, to: 'allies' }] },
      { id: 'deer_rebirth', name: 'Rebirth', targetRule: 'self', effects: [{ op: 'heal', frac: 1.0, to: 'self' }] },
      // Ambrosial Arbor branches: each Pedicel summons its own Twig (raw templates exist); the
      // noAllyName gate keeps one branch per pedicel and respects the 5-unit field cap.
      { id: 'deer_pedicel_wintry', name: 'Pedicel: Wintry Wind', targetRule: 'self', require: { noAllyName: 'Twig of Wintry Wind' }, effects: [
        { op: 'summon', names: ['Twig of Wintry Wind'], count: 1 },
      ] },
      { id: 'deer_pedicel_marple', name: 'Pedicel: Marple Leaf', targetRule: 'self', require: { noAllyName: 'Twig of Marple Leaf' }, effects: [
        { op: 'summon', names: ['Twig of Marple Leaf'], count: 1 },
      ] },
      { id: 'deer_pedicel_blooms', name: 'Pedicel: Glorious Blooms', targetRule: 'self', require: { noAllyName: 'Twig of Glorious Blooms' }, effects: [
        { op: 'summon', names: ['Twig of Glorious Blooms'], count: 1 },
      ] },
      { id: 'deer_pedicel_fruits', name: 'Pedicel: Lavish Fruits', targetRule: 'self', require: { noAllyName: 'Twig of Lavish Fruits' }, effects: [
        { op: 'summon', names: ['Twig of Lavish Fruits'], count: 1 },
      ] },
      // Crude / Mellow Fruits accumulate Energy for Flamboyant Gore (authored as a self DMG ramp).
      { id: 'deer_crude', name: 'Crude Fruits', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'deer_fruits', name: 'Crude Fruits', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: 2 } },
      ] },
      { id: 'deer_mellow', name: 'Mellow Fruits', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'deer_fruits', name: 'Mellow Fruits', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: 2 } },
      ] },
      { id: 'deer_flamboyant', name: 'Flamboyant Gore', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Lightning' }] },
    ],
    // Boss script per md (Enemies.md): Bar 1 T1 Wintry Wind -> Bleat; T2 Marple Leaf -> Bleat;
    // T3 Bleat -> Caress. If the branch already exists, AoE (Caress) replaces the summon.
    // Bar 2 (HP below 50%): T1 Glorious Blooms + Lavish Fruits; T2 Wintry Wind + Marple Leaf;
    // T3 Caress -> Hardy Leaf Sheath. Existing branch -> Bleat instead of summon.
    ai: {
      choose(sim, actor, rt, behavior) {
        const idx = rt.patternIndex ?? 0
        const bar = sim.mechanics.hpBar(actor)
        const has = (n: string): boolean => sim.allies(actor.side).some(u => !u.dead && u.name.startsWith(n))
        let id: string
        if (bar === 1) {
          const t = Math.floor(idx / 2) % 3
          const step = idx % 2
          if (t === 0) id = step === 0 ? (has('Twig of Wintry Wind') ? 'deer_caress' : 'deer_pedicel_wintry') : 'deer_bleat'
          else if (t === 1) id = step === 0 ? (has('Twig of Marple Leaf') ? 'deer_caress' : 'deer_pedicel_marple') : 'deer_bleat'
          else id = step === 0 ? 'deer_bleat' : 'deer_caress'
        } else {
          const t = Math.floor(idx / 2) % 3
          const step = idx % 2
          if (t === 0) {
            if (step === 0) id = has('Twig of Glorious Blooms') ? 'deer_bleat' : 'deer_pedicel_blooms'
            else id = has('Twig of Lavish Fruits') ? 'deer_bleat' : 'deer_pedicel_fruits'
          } else if (t === 1) {
            if (step === 0) id = has('Twig of Wintry Wind') ? 'deer_bleat' : 'deer_pedicel_wintry'
            else id = has('Twig of Marple Leaf') ? 'deer_bleat' : 'deer_pedicel_marple'
          } else {
            id = step === 0 ? 'deer_caress' : 'deer_sheath'
          }
        }
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const bar = sim.mechanics.hpBar(self)
        if (rt.deerBar !== bar) {
          rt.deerBar = bar
          rt.patternIndex = 0
          if (bar === 2) {
            for (const u of sim.allies(self.side)) {
              if (u.dead || !/^Twig of /.test(u.name)) continue
              sim.hpDamage(u, u.hp, 'true', { floor: 0 })
            }
          }
        }
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches >= 4) {
          if (!sim.hasBuff(self, 'deer_surrounded')) sim.addBuff(self, { id: 'deer_surrounded', name: 'Surrounded Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        } else sim.removeBuff(self, 'deer_surrounded')
      },
      onAllyDeath(sim, self, dead) {
        if (!/^Twig of /.test(dead.name)) return
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches < 4) sim.removeBuff(self, 'deer_surrounded')
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'deer_flamboyant') return
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches > 0) {
          sim.hitAoe(self, { type: 'skill', mult: 0.875 * branches, elem: 'Lightning', label: 'Flamboyant Gore (Branches)' })
          for (const u of sim.allies(self.side)) {
            if (!u.dead && /^Twig of /.test(u.name)) sim.hpDamage(u, u.hp, 'true', { floor: 0 })
          }
        }
      },
    },
  },
  // Abundant Ebon Deer (Complete): 350%/280% attacks, Hardy Leaf Sheath, Everlife heal 10% +
  // Synwood Renewal, Pedicel Ivy/Willow/Hazel/Entwined summons, Flamboyant Gore 270% +50% DMG
  // per Ambrosial Arbor Branch on field (removes only Twigs of Lavish Fruits), Vigor Overflow +15% DMG
  // when deer gains a buff from enemy targets. Flamboyant Gore triggers immediately at 2 Lavish Fruits.
  'Abundant Ebon Deer (Complete)': {
    abilities: [
      { id: 'deerC_bleat', name: 'Wavering Bleat', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'deerC_caress', name: 'Caress of Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Wind' }] },
      { id: 'deerC_sheath', name: 'Hardy Leaf Sheath', targetRule: 'self', effects: [
        { op: 'guard', toughnessImmune: true },
        { op: 'buff', to: 'self', buff: { id: 'deerC_sheath_buff', name: 'Hardy Leaf Sheath', mods: [{ stat: 'defPct', value: 2.0 }], turns: 1 } },
      ] },
      { id: 'deerC_gore', name: 'Flamboyant Gore', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.7, elem: 'Lightning' }] },
      { id: 'deerC_everlife', name: 'Everlife', targetRule: 'self', effects: [
        { op: 'heal', frac: 0.10, to: 'self' },
        { op: 'buff', to: 'self', buff: { id: 'synwood_renewal', name: 'Synwood Renewal', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99 } },
      ] },
      { id: 'deerC_ivy', name: 'Pedicel: Ivy Allure', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Wintry Wind'], count: 2 },
      ] },
      { id: 'deerC_willow', name: 'Pedicel: Willow Sprig', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Marple Leaf'], count: 2 },
      ] },
      { id: 'deerC_hazel', name: 'Pedicel: Hazel Lush', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Marple Leaf'], count: 2 },
        { op: 'summon', names: ['Twig of Wintry Wind'], count: 1 },
        { op: 'summon', names: ['Twig of Glorious Blooms'], count: 1 },
      ] },
      { id: 'deerC_entwined', name: 'Pedicel: Entwined Vines', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Lavish Fruits'], count: 2 },
        { op: 'summon', names: ['Twig of Marple Leaf'], count: 1 },
        { op: 'summon', names: ['Twig of Wintry Wind'], count: 1 },
      ] },
    ],
    ai: {
      choose(sim, actor, _rt, behavior) {
        const rt = sim.rt(actor) as Record<string, unknown>
        const fruits = sim.allies(actor.side).filter(u => !u.dead && /^Twig of Lavish Fruits/.test(u.name)).length
        if (fruits >= 2 || rt.deerCForceGore) {
          rt.deerCForceGore = false
          rt.deerCForceGoreQueued = false
          return behavior.abilities.find(a => a.id === 'deerC_gore')
        }
        const pat = ['deerC_ivy', 'deerC_bleat', 'deerC_willow', 'deerC_caress', 'deerC_hazel', 'deerC_everlife', 'deerC_entwined', 'deerC_gore', 'deerC_sheath']
        const idx = ((rt.patternIndex as number) ?? 0) % pat.length
        rt.patternIndex = ((rt.patternIndex as number) ?? 0) + 1
        return behavior.abilities.find(a => a.id === pat[idx])
      },
    },
    passive: {
      onBeforeAttack(sim, self, ability) {
        if (ability?.id !== 'deerC_gore') return
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches > 0) sim.addBuff(self, { id: 'deerC_gore_amp', name: 'Flamboyant Gore', mods: [{ stat: 'dmgAll', value: 0.5 * branches }], turns: 1, sourceId: self.id } as never)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'deerC_gore') {
          sim.removeBuff(self, 'deerC_gore_amp')
          const rt = sim.rt(self) as Record<string, unknown>
          rt.deerCForceGore = false
          rt.deerCForceGoreQueued = false
          // Raw: remove all Twigs of Lavish Fruits on the field (not all branches).
          for (const u of sim.allies(self.side)) {
            if (!u.dead && /^Twig of Lavish Fruits/.test(u.name)) sim.hpDamage(u, u.hp, 'true', { floor: 0 })
          }
        }
        const fruits = sim.allies(self.side).filter(u => !u.dead && /^Twig of Lavish Fruits/.test(u.name)).length
        if (ability?.id !== 'deerC_gore' && fruits >= 2) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (!rt.deerCForceGoreQueued) {
            rt.deerCForceGore = true
            rt.deerCForceGoreQueued = true
            sim.queueEnemyExtraAction(self)
          }
        }
        applyDeerVigorOverflow(sim, self, 0.15)
      },
      onPlayerAbility(sim, self) {
        applyDeerVigorOverflow(sim, self, 0.15)
      },
      onAllyDeath(sim, self, dead) {
        if (!/^Twig of /.test(dead.name)) return
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches < 4) sim.removeBuff(self, 'deer_surrounded')
      },
      onTurnStart(sim, self) {
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches >= 4) {
          if (!sim.hasBuff(self, 'deer_surrounded')) sim.addBuff(self, { id: 'deer_surrounded', name: 'Surrounded Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        } else sim.removeBuff(self, 'deer_surrounded')
        applyDeerVigorOverflow(sim, self, 0.15)
      },
    },
  },
  // Abundant Ebon Deer (Illusion): Pedicel Fragrant Verdure / Exuberant Shade summon Illusion
  // Twigs; Glorious Blooms; Flamboyant Gore removes Lavish Fruits (Illusion); Seeking Immortality
  // buffs Marple Leaf (Illusion) on both Fragrant Verdure and Exuberant Shade summons; Surrounded Protection
  // blocks Toughness damage at 4 branches; Vigor Overflow +8% DMG when deer gains a buff from enemy targets;
  // Weakness Break eliminates all branches.
  'Abundant Ebon Deer (Illusion)': {
    abilities: [
      { id: 'deerI_bleat', name: 'Wavering Bleat', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'deerI_caress', name: 'Caress of Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Wind' }] },
      { id: 'deerI_gore', name: 'Flamboyant Gore', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Lightning' }] },
      { id: 'deerI_fragrant', name: 'Pedicel: Fragrant Verdure', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Marple Leaf (Illusion)'], count: 2 },
        { op: 'summon', names: ['Twig of Glorious Blooms (Illusion)'], count: 1 },
        { op: 'summon', names: ['Twig of Wintry Wind (Illusion)'], count: 1 },
      ] },
      { id: 'deerI_shade', name: 'Pedicel: Exuberant Shade', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Marple Leaf (Illusion)'], count: 2 },
        { op: 'summon', names: ['Twig of Lavish Fruits (Illusion)'], count: 1 },
        { op: 'summon', names: ['Twig of Wintry Wind (Illusion)'], count: 1 },
      ] },
      { id: 'deerI_blooms', name: 'Glorious Blooms', targetRule: 'self', effects: [
        { op: 'summon', names: ['Twig of Glorious Blooms (Illusion)'], count: 1 },
      ] },
    ],
    ai: new PatternAI(['deerI_fragrant', 'deerI_bleat', 'deerI_shade', 'deerI_caress', 'deerI_blooms', 'deerI_gore']),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'deerI_fragrant' || ability?.id === 'deerI_shade') {
          for (const u of sim.allies(self.side)) {
            if (!u.dead && u.name.startsWith('Twig of Marple Leaf (Illusion)')) {
              sim.addBuff(u, { id: 'deerI_cultivation', name: 'Cultivation', mods: [{ stat: 'dmgAll', value: 1.5 }], turns: Infinity, sourceId: self.id })
            }
          }
        }
        if (ability?.id === 'deerI_gore') {
          const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
          if (branches > 0) sim.hitAoe(self, { type: 'skill', mult: 0.875 * branches, elem: 'Lightning', label: 'Flamboyant Gore (Branches)' })
          for (const u of sim.allies(self.side)) {
            if (!u.dead && /^Twig of Lavish Fruits/.test(u.name)) sim.hpDamage(u, u.hp, 'true', { floor: 0 })
          }
        }
        applyDeerVigorOverflow(sim, self, 0.08)
      },
      onPlayerAbility(sim, self) {
        applyDeerVigorOverflow(sim, self, 0.08)
      },
      onTurnStart(sim, self) {
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches >= 4) {
          if (!sim.hasBuff(self, 'deer_surrounded')) sim.addBuff(self, { id: 'deer_surrounded', name: 'Surrounded Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        } else sim.removeBuff(self, 'deer_surrounded')
        applyDeerVigorOverflow(sim, self, 0.08)
      },
      onAllyDeath(sim, self, dead) {
        if (!/^Twig of /.test(dead.name)) return
        const branches = sim.allies(self.side).filter(u => !u.dead && /^Twig of /.test(u.name)).length
        if (branches < 4) sim.removeBuff(self, 'deer_surrounded')
      },
      onBreak(sim, self) {
        for (const u of sim.allies(self.side)) {
          if (!u.dead && /^Twig of /.test(u.name)) sim.hpDamage(u, u.hp, 'true', { floor: 0 })
        }
        sim.removeBuff(self, 'deer_surrounded')
      },
    },
  },
  // Alloy Mechatron: King Pom-Pom (Boss, Quantum): Soulmend Shears single 300%; Zero-Blind-Spot
  // Cleanse AoE 300%; High-Temp Sterilization Mode enters Steam Wash (+30% DMG, +30% DMG reduction);
  // Potent Foam Soap AoE 150% + Work Is Bliss mark; Duty Prep charges then releases Saturation
  // Cleaning (absent → authored AoE Quantum 300%). Deviation: Scrubber's Mutiny (Venue Protocol
  // Enforcer + Alloy Pommy summons), Punchline, Lasting Antibac removal/exit, Weakness Protected
  // and the battle-start 50% advance are not modelled.
  'Alloy Mechatron: King Pom-Pom': {
    abilities: [
      { id: 'pompom_shears', name: 'Soulmend Shears', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
      { id: 'pompom_cleanse', name: 'Zero-Blind-Spot Cleanse', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Quantum' }] },
      { id: 'pompom_sterilize', name: 'High-Temp Sterilization Mode', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'steam_wash', name: 'Steam Wash', mods: [{ stat: 'dmgAll', value: 0.30 }, { stat: 'mitigation', value: 0.30 }], turns: Infinity } },
        { op: 'buff', to: 'self', buff: { id: 'lasting_antibac', name: 'Lasting Antibac', mods: [{ stat: 'mitigation', value: 0.30 }], turns: Infinity, stacks: 2, maxStacks: 2 } },
      ] },
      { id: 'pompom_foam', name: 'Potent Foam Soap', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.5, elem: 'Quantum' },
        { op: 'debuff', chance: 1.0, buff: { id: 'work_is_bliss', name: 'Work Is Bliss!', mods: [], turns: 1 } },
      ] },
      { id: 'pompom_duty', name: 'Duty Prep in Progress...', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'pompom_ready', name: 'Raring to Go', mods: [], turns: 1 } },
        { op: 'guard', toughnessImmune: true },
      ] },
      { id: 'pompom_saturation', name: 'Saturation Cleaning!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Quantum' }] },
      { id: 'pompom_mutiny', name: "Scrubber's Mutiny", targetRule: 'self', effects: [] },
    ],
    ai: new PatternAI(['pompom_duty', 'pompom_saturation', 'pompom_sterilize', 'pompom_cleanse', 'pompom_shears', 'pompom_foam', 'pompom_mutiny']),
    passive: (() => {
      const armVenue = (sim: SimApi, self: Unit): void => {
        const seq = (((sim.rt(self).venueSeq as number) ?? 0) + 1)
        sim.rt(self).venueSeq = seq
        const timer = sim.scheduleCountdown(self, {
          id: `venue_enforcer_${self.id}_${seq}`,
          name: 'Venue Protocol Enforcer',
          side: self.side, elem: self.elem, spd: 64,
          onEnd(s, owner) {
            if (owner.dead) return
            const spec = enemyAtLevel('"Alloy Pommy"', owner.base.level, 1)
            if (spec) {
              const room = Math.max(0, 5 - s.allies(owner.side).filter(u => !u.dead).length)
              if (room > 0) {
                s.mechanics.spawnSummon(owner, { ...spec, name: '"Alloy Pommy"', wave: (owner as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
                s.log(`${owner.name}: Venue Protocol Enforcer summons "Alloy Pommy"`)
              }
            }
            armVenue(s, owner)
          },
        })
        timer.av = seq === 1 ? 35 : 10000 / 64
      }
      return {
        onBattleStart(sim: SimApi, self: Unit) { sim.advance(self, 0.50) },
        onSpawn(sim, self) { sim.rt(self).venueSeq = 0; sim.rt(self).venueArmed = false },
        onTurnStart(sim, self) {
          if (self.hp / Math.max(1, self.maxHp) <= 0.5 && !(sim.rt(self) as Record<string, unknown>).steamPhase2) {
            ;(sim.rt(self) as Record<string, unknown>).steamPhase2 = true
            sim.addBuff(self, { id: 'steam_wash', name: 'Steam Wash', mods: [{ stat: 'dmgAll', value: 0.30 }, { stat: 'mitigation', value: 0.30 }], turns: Infinity, sourceId: self.id })
            sim.addBuff(self, { id: 'lasting_antibac', name: 'Lasting Antibac', mods: [{ stat: 'mitigation', value: 0.30 }], turns: Infinity, stacks: 2, maxStacks: 2, sourceId: self.id })
            sim.log(`${self.name}: phase 2 — immediate High-Temp Sterilization Mode / Steam Wash`)
          }
        },
        onAfterAttack(sim, self, _targets, ability) {
          if (ability?.id === 'pompom_cleanse') sim.gainPunchline(3, self)
          else if (ability?.id === 'pompom_foam') sim.gainPunchline(2, self)
          else if (ability?.id === 'pompom_saturation') sim.gainPunchline(8, self)
          else if (ability?.id === 'pompom_mutiny') {
            const rt = sim.rt(self) as Record<string, unknown>
            if (!rt.venueArmed) {
              rt.venueArmed = true
              armVenue(sim, self)
              sim.log(`${self.name}: Scrubber's Mutiny adds Venue Protocol Enforcer (64 SPD, first AV 35)`)
            }
          }
        },
        onBreak(sim, self) {
          sim.removeBuff(self, 'lasting_antibac')
          sim.removeBuff(self, 'steam_wash')
          sim.removeBuff(self, 'pompom_ready')
        },
      }
    })(),
  },
  // Annihilator of Desolation Mistral (Boss, Ice): Chill of Bone-Piercing Coagulation single 300%;
  // Wrath of Winterland Saints charges then releases Punishment of Endless Winter (absent → authored
  // AoE Ice 300%); Reverberating Ice blast 200%/100%; Tit for Tat counters with Smite of Frost (single
  // Ice). Deviation: the Ice Edges summon, Shield of the Winterlands (Gepard), Garrison Aura Field,
  // Reverberating Ice's Frozen removal, the phase-2 body (Mother of Deception) and the battle-start
  // 80% advance are not modelled.
  'Annihilator of Desolation Mistral': {
    abilities: [
      { id: 'mistral_chill', name: 'Chill of Bone-Piercing Coagulation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
      { id: 'mistral_wrath', name: 'Wrath of Winterland Saints', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Ice' }] },
      { id: 'mistral_reverb', name: 'Reverberating Ice', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 1.0, elem: 'Ice' }] },
      { id: 'mistral_titfortat', name: 'Tit for Tat', targetRule: 'self', effects: [{ op: 'counter', ability: { id: 'mistral_frost', name: 'Smite of Frost', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Ice' }] } }] },
      { id: 'mistral_omen', name: 'Omen of Everlasting Freeze', targetRule: 'self', effects: [{ op: 'summon', names: ['Ice Edge (1)'], count: 1 }, { op: 'summon', names: ['Ice Edge (2)'], count: 1 }] },
      { id: 'mistral_shield', name: 'Shield of the Winterlands', targetRule: 'self', effects: [{ op: 'summon', names: ['Gepard'], count: 1 }] },
      { id: 'mistral_punishment', name: 'Punishment of Endless Winter', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.8, elem: 'Ice' }] },
      { id: 'mistral_hoarfrost', name: 'Hoarfrost of Eternal Isolation', targetRule: 'single', effects: [{ op: 'attack', mult: 1.8, elem: 'Ice' }, { op: 'control', kind: 'Freeze', chance: 0.5, turns: 1 }] },
    ],
    ai: new PatternAI(['mistral_wrath', 'mistral_chill', 'mistral_reverb', 'mistral_titfortat', 'mistral_omen', 'mistral_shield', 'mistral_punishment', 'mistral_hoarfrost']),
  },
  // Annihilator of Desolation Mistral: Mother of Deception (Boss, Ice→Imaginary): Harbinger of
  // Annihilation locks on then uses Soulrend Coldstream (authored single Ice 350%); Creator's Resolve
  // +25% SPD +20% DMG (marker); The Creation's Prelude charges then releases Last Choir of Genesis
  // (absent → authored AoE Imaginary 300%). Deviation: Creator's Resolve's element CONVERSION to
  // Imaginary is not modelled (only the stat buff), nor is the Lance of the Eternal Freeze summon or
  // the battlefield transfer.
  'Annihilator of Desolation Mistral: Mother of Deception': {
    abilities: [
      { id: 'mother_harbinger', name: 'Harbinger of Annihilation', targetRule: 'single', cast: 1, effects: [{ op: 'lockon' }, { op: 'attack', mult: 3.5, elem: 'Ice' }] },
      { id: 'mother_prelude', name: "The Creation's Prelude", targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'mother_resolve', name: "Creator's Resolve", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'creator_resolve', name: "Creator's Resolve", mods: [{ stat: 'spdPct', value: 0.25 }, { stat: 'dmgAll', value: 0.20 }], turns: Infinity } }] },
      { id: 'mother_lance', name: 'Heartless Annihilator Call', targetRule: 'self', effects: [{ op: 'summon', names: ['Lance of the Eternal Freeze (1)'], count: 1 }, { op: 'summon', names: ['Lance of the Eternal Freeze (2)'], count: 1 }] },
      { id: 'mother_soulrend', name: 'Soulrend Coldstream', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Ice' }, { op: 'control', kind: 'Freeze', chance: 1.0, turns: 1 }] },
      { id: 'mother_genesis', name: 'Genesis Chord', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', chance: 1.0, turns: 1 }] },
      { id: 'mother_choir', name: 'Last Choir of Genesis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['mother_resolve', 'mother_harbinger', 'mother_soulrend', 'mother_genesis', 'mother_prelude', 'mother_choir', 'mother_lance']),
  },
  // Anti-Creator, Hatred Inundate (Boss, Physical/Quantum/Imaginary): Cast Down Blood and Scar single
  // Physical 450%; Weave Suffering and Death AoE Physical 450%; Yield Not to Tyranny single Quantum
  // 450% + drains 50% Max Energy; Mire Not Within Caves single Imaginary 500% + Action Lock mark;
  // Resist and Destroy charges then releases Immolate the Heavens (absent → authored AoE Physical
  // 450%). Deviation: Amphorean Hatred / Irontomb composite, Thirty Million Cycles of Sin (shared
  // DMG + Mythos/Logos/Grave Wound), Resist and Destroy full-heal, The Fall of Erudition.
  'Anti-Creator, Hatred Inundate': {
    abilities: [
      { id: 'anticreator_cast', name: 'Cast Down Blood and Scar', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Physical' }] },
      { id: 'anticreator_weave', name: 'Weave Suffering and Death', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Physical' }] },
      { id: 'anticreator_yield', name: 'Yield Not to Tyranny', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Quantum' }, { op: 'drainEnergyPct', pct: 0.5 }] },
      { id: 'anticreator_mire', name: 'Mire Not Within Caves', targetRule: 'single', effects: [
        { op: 'attack', mult: 5.0, elem: 'Imaginary' },
        { op: 'debuff', chance: 1.0, buff: { id: 'action_lock', name: 'Action Lock', mods: [], turns: 2 } },
      ] },
      { id: 'anticreator_crown', name: 'The Crown of Divinity Shall Shatter', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 5.0, elem: 'Quantum' },
        { op: 'drainEnergyPct', pct: 0.5 },
      ] },
      { id: 'anticreator_prison', name: "The Spirit's Prison Shall Burn", targetRule: 'single', effects: [
        { op: 'attack', mult: 5.0, elem: 'Imaginary' },
        { op: 'debuff', chance: 1.0, buff: { id: 'action_lock', name: 'Action Lock', mods: [], turns: 2, debuff: true } as any },
      ] },
      { id: 'anticreator_resist', name: 'Resist and Destroy', targetRule: 'self', effects: [] },
      { id: 'anticreator_immolate', name: 'Immolate the Heavens, Abandon the World', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 9.0, elem: 'Physical' }] },
      { id: 'anticreator_hatred', name: 'Amphorean Hatred', targetRule: 'self', effects: [] },
      { id: 'anticreator_cycles', name: 'Thirty Million Cycles of Sin', targetRule: 'self', effects: [] },
      { id: 'anticreator_ashes', name: 'Ashes of All Begets Genesis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 9.99, elem: 'Physical' }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.anticreatorForce as string | undefined
        const mythos = sim.allies(actor.side).find(u => !u.dead && u.name.startsWith('Imprisoned Mythos'))
        const logos = sim.allies(actor.side).find(u => !u.dead && u.name.startsWith('Manipulated Logos'))
        const bothGrave = !!mythos && !!logos && sim.hasBuff(mythos, 'grave_wound') && sim.hasBuff(logos, 'grave_wound')
        if (forced) {
          if (forced === 'anticreator_immolate' && bothGrave) {
            // Resist and Destroy state dispelled when both Mythos and Logos enter Grave Wound.
            actor.untargetable = false
            r.anticreatorForce = undefined
            sim.log(`${actor.name}: Resist and Destroy dispelled — Mythos and Logos in Grave Wound`)
          } else {
            r.anticreatorForce = undefined
            return behavior.abilities.find(a => a.id === forced)
          }
        }
        if (bothGrave && (actor.untargetable === true || (rt.patternIndex ?? 0) % 4 === 0)) {
          rt.patternIndex = (rt.patternIndex ?? 0) + 1
          return behavior.abilities.find(a => a.id === 'anticreator_resist')
        }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['anticreator_cast', 'anticreator_weave', 'anticreator_yield', 'anticreator_mire', 'anticreator_resist']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.anticreatorHatred = 0
        rt.anticreatorForce = undefined
        rt.anticreatorDescent = 0
        for (const u of [self, ...sim.allies(self.side).filter(a => !a.dead && /^(?:Imprisoned Mythos|Manipulated Logos)/.test(a.name))]) {
          sim.addBuff(u, { id: 'anticreator_cycles', name: 'Thirty Million Cycles of Sin', mods: [{ stat: 'mitigation', value: 0.50 }], turns: Infinity, sourceId: self.id })
        }
        sim.log(`${self.name}: Thirty Million Cycles of Sin — Anti-Creator/Mythos/Logos take -50% DMG; Amphorean Hatred 0%`)
      },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability.id === 'anticreator_resist') {
          for (const u of sim.allies(self.side)) {
            if (u.dead || !/^(?:Imprisoned Mythos|Manipulated Logos)/.test(u.name)) continue
            sim.heal(u, u.maxHp - u.hp, self)
          }
          self.untargetable = true
          rt.anticreatorForce = 'anticreator_immolate'
          sim.log(`${self.name}: Resist and Destroy — Mythos/Logos fully restored, untargetable; Immolate the Heavens next`)
          return
        }
        if (ability.id === 'anticreator_immolate') {
          self.untargetable = false
          const chars = targets.filter(t => t.side === 'ally' && t.kind === 'char' && !t.dead)
          const mythos = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Imprisoned Mythos'))
          const logos = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Manipulated Logos'))
          const mythosGrave = !mythos || sim.hasBuff(mythos, 'grave_wound')
          const logosGrave = !logos || sim.hasBuff(logos, 'grave_wound')
          if (!mythosGrave && chars.length) {
            const pick = chars[sim.rngInt(chars.length)]!
            sim.addBuff(pick, { id: 'action_lock', name: 'Action Lock', mods: [], turns: 2, debuff: true, sourceId: self.id } as never)
          }
          if (!logosGrave) {
            for (const c of chars) sim.loseEnergy(c, c.maxEnergy * 0.5)
          }
          sim.log(`${self.name}: Immolate the Heavens — ${!mythosGrave ? 'Action Lock, ' : ''}${!logosGrave ? 'Energy -50%' : ''}`)
          // Immolate still contributes Hatred.
        }
        if (ability.id === 'anticreator_hatred' || ability.id === 'anticreator_ashes' || ability.id === 'anticreator_resist') return
        // Amphorean Hatred gain (raw): Immolate 20%; Cast Down 5%; other Anti-Creator attacks 8%.
        // Ally-count multiplier: 4:100%, 3:90%, 2:80%, 1:30%.
        // Note: Mythos/Logos "Amphorean Hatred" contributions are modeled in mob-profiles.ts.
        const allyChars = Math.max(1, Math.min(4, sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).length))
        const allyMult = allyChars >= 4 ? 1.0 : allyChars === 3 ? 0.9 : allyChars === 2 ? 0.8 : 0.3
        const baseGain = ability.id === 'anticreator_immolate' ? 20 : ability.id === 'anticreator_cast' ? 5 : 8
        const gain = Math.max(1, Math.round(baseGain * allyMult))
        const next = Math.min(100, Number(rt.anticreatorHatred ?? 0) + gain)
        rt.anticreatorHatred = next
        const thresholds = [35, 60, 85] as const
        let descent = Number(rt.anticreatorDescent ?? 0)
        while (descent < thresholds.length && next >= thresholds[descent]!) {
          descent++
          rt.anticreatorDescent = descent
          const hpCut = descent === 3 ? 0.20 : 0.10
          const spCut = descent === 3 ? 2 : 1
          sim.maxSp = Math.max(0, sim.maxSp - spCut)
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            sim.addBuff(t, {
              id: `descent_into_chaos_${descent}`, name: 'Descent into Chaos',
              mods: [{ stat: 'maxRestorablePct', value: -hpCut }],
              turns: Infinity, sourceId: self.id, debuff: true,
            } as never)
          }
          sim.log(`${self.name}: The Fall of Erudition at ${thresholds[descent - 1]}% Hatred — targets -${hpCut * 100}% Max HP, max SP -${spCut}`)
        }
        if (next >= 100) {
          rt.anticreatorHatred = 0
          rt.anticreatorForce = 'anticreator_ashes'
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: Amphorean Hatred reaches 100% — Ashes of All Begets Genesis: combat ends in defeat`)
          sim.forceDefeat('Amphorean Hatred — Ashes of All Begets Genesis')
        }
      },
    },
  },
  // Arbiter of the Lost Abyss (Boss, Imaginary): Hemotort Teethgrind single 400%; Hemotort Saw single
  // 600%; Hemotort Clamps AoE 350%; Hemotort Glower locks on +50% SPD; Name the Culprit charges then
  // releases Hemotort Decapitation (absent → authored AoE Imaginary 400%). Thick-Skinned DEF +150% is
  // modelled as an onSpawn self-buff. Deviation: Singularity Split (Ichor Memosprite Pheasant/Canine/
  // Winged Serpent), Monoform Merger, Execution in Place summon, Barrier Recoil, the Corrosion economy,
  // Degraded Vessel, the extra action after Glower and Hemotort Corruption DoT are not modelled.
  'Arbiter of the Lost Abyss': {
    abilities: [
      { id: 'arbiter_teethgrind', name: 'Hemotort Teethgrind', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'arbiter_saw', name: 'Hemotort Saw', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Imaginary' }, { op: 'corrosion', to: 'targets', hpRatio: 0.5 }] },
      { id: 'arbiter_clamps', name: 'Hemotort Clamps', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }, { op: 'corrosion', to: 'all', hpRatio: 0.5 }] },
      { id: 'arbiter_glower', name: 'Hemotort Glower', targetRule: 'self', effects: [
        { op: 'lockon', turns: 3, selfOnly: true },
        { op: 'buff', to: 'self', buff: { id: 'arbiter_glower', name: 'Hemotort Glower', mods: [{ stat: 'spdPct', value: 0.50 }], turns: 3 } },
        { op: 'extraAction', to: 'self' },
      ] },
      { id: 'arbiter_culprit', name: 'Name the Culprit', targetRule: 'self', effects: [] },
      { id: 'arbiter_decapitation', name: 'Hemotort Decapitation', targetRule: 'aoe', effects: [] },
      { id: 'arbiter_execution', name: 'Execution in Place', targetRule: 'self', effects: [{ op: 'summon', names: ['Ichor Memosprite: Pheasant'], count: 4 }] },
      { id: 'arbiter_thick', name: 'Thick-Skinned', targetRule: 'self', effects: [] },
      { id: 'arbiter_recoil', name: 'Barrier Recoil', targetRule: 'self', effects: [] },
      { id: 'arbiter_degraded', name: 'Degraded Vessel', targetRule: 'self', effects: [] },
      { id: 'arbiter_split', name: 'Singularity Split', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.arbiterForce as string | undefined
        if (forced) { r.arbiterForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        if (sim.hasBuff(actor, 'arbiter_glower')) {
          const g = (r.arbiterGlowerStep as number | undefined) ?? 0
          r.arbiterGlowerStep = g + 1
          const id = g % 2 === 0 ? 'arbiter_teethgrind' : 'arbiter_saw'
          return behavior.abilities.find(a => a.id === id)
        }
        r.arbiterGlowerStep = 0
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['arbiter_culprit', 'arbiter_glower', 'arbiter_teethgrind', 'arbiter_saw', 'arbiter_clamps', 'arbiter_execution']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const SPLIT = [
        { name: 'Ichor Memosprite: Pheasant', adv: 0, spd: 20, tough: 50 },
        { name: 'Ichor Memosprite: Canine', adv: 0.75, spd: 0, tough: 70 },
        { name: 'Ichor Memosprite: Winged Serpent', adv: 1.0, spd: 24, tough: 40 },
        { name: 'Ichor Memosprite: Canine', adv: 0.25, spd: 0, tough: 70 },
        { name: 'Ichor Memosprite: Pheasant', adv: 0.50, spd: 20, tough: 50 },
      ] as const
      const syncEconomiesOfScale = (sim: SimApi, self: Unit): void => {
        // Raw: Economies of Scale (Stage 4). Prefer explicit stage; fallback level proxy.
        const stage = self.stage ?? (self.base.level >= 95 ? 4 : 1)
        if (stage < 4) return
        const rt = sim.rt(self) as Record<string, unknown>
        const feigned = ((rt.arbiterFeigned as string[] | undefined) ?? [])
        const enemies = sim.allies(self.side).filter(u => !u.dead)
        const qualifying = enemies.filter(u => {
          if (u.id === self.id || u.name.startsWith('Arbiter of the Lost Abyss')) return false
          return !feigned.includes(u.id)
        }).length
        const value = Math.min(0.60, qualifying * 0.04)
        for (const u of enemies) {
          const old = u.buffs.find(b => b.id === 'economies_of_scale')
          if (qualifying <= 0) { if (old) sim.removeBuff(u, 'economies_of_scale'); continue }
          const mods = [{ stat: 'mitigation' as const, value }, { stat: 'dmgAll' as const, value }]
          if (old) { old.mods = mods; old.stacks = qualifying }
          else sim.addBuff(u, { id: 'economies_of_scale', name: 'Economies of Scale', mods, turns: Infinity, stacks: qualifying, maxStacks: 99, sourceId: self.id })
        }
      }
      const startSplit = (sim: SimApi, self: Unit): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.arbiterSplitActive === true) return
        const ids: string[] = []
        for (const m of SPLIT) {
          const spec = enemyAtLevel(m.name, self.base.level, 1)
          if (!spec) continue
          const u = sim.mechanics.spawnSummon(self, {
            ...spec, name: m.name,
            spd: spec.spd + m.spd, toughness: spec.toughness + m.tough,
            wave: (self as Unit & { wave?: number }).wave ?? 1,
          })
          sim.addBuff(u, { id: 'monoform_merger', name: 'Monoform Merger', mods: [], turns: Infinity, sourceId: self.id })
          if (m.adv > 0) sim.advance(u, m.adv)
          ids.push(u.id)
        }
        rt.arbiterSplitIds = ids
        rt.arbiterSplitTotal = ids.length
        rt.arbiterFeigned = []
        rt.arbiterSplitActive = true
        rt.arbiterSavedAv = self.av
        self.untargetable = true
        self.av = 1e9
        const fb = self.buffs.find(b => b.id === 'bloodline_frailty')
        if (fb) fb.stacks = 48
        else sim.addBuff(self, { id: 'bloodline_frailty', name: 'Bloodline Frailty', mods: [], turns: Infinity, stacks: 48, maxStacks: 48, sourceId: self.id })
        // Raw: Mutual Complement (Stage 3+) gives Shared HP in Phase 2 for split memosprites.
        // Stage/Max-HP increase magnitude not explicit in raw; prefer explicit stage, fallback level proxy.
        const stage = self.stage ?? (self.base.level >= 90 ? 3 : 1)
        if (sim.mechanics.hpBar(self) >= 2 && stage >= 3) {
          const members = ids.map(id => sim.find(id)).filter((u): u is Unit => !!u && !u.dead)
          if (members.length > 1) sim.mechanics.bindSharedGroup(`arbiter_split_${self.id}`, members, { mode: 'linked', label: 'Mutual Complement' })
        }
        sim.log(`${self.name}: Singularity Split - ${ids.length} Ichor Memosprites, Bloodline Frailty 48`)
        syncEconomiesOfScale(sim, self)
      }
      const mergeSplit = (sim: SimApi, self: Unit): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.arbiterSplitActive = false
        self.untargetable = false
        self.av = Number(rt.arbiterSavedAv ?? self.av)
        rt.arbiterSplitIds = []
        const fb = self.buffs.find(b => b.id === 'bloodline_frailty')
        const frailty = fb?.stacks ?? 0
        sim.removeBuff(self, 'bloodline_frailty')
        sim.applyFixedToughness(self, self, 'Imaginary', Math.max(0, frailty * 10))
        rt.arbiterPhase = sim.mechanics.hpBar(self)
        if (!sim.hasBuff(self, 'arbiter_enhanced_defense')) sim.addBuff(self, { id: 'arbiter_enhanced_defense', name: 'Enhance Defense', mods: [{ stat: 'defPct', value: 1.5 }], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name}: Monoform Merger - Arbiter returns; Bloodline Frailty ${frailty} reduces Toughness by ${frailty * 10}`)
        syncEconomiesOfScale(sim, self)
      }
      return {
        onSpawn(sim, self) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.arbiterForce = undefined
          rt.arbiterPhase = 1
          sim.addBuff(self, { id: 'arbiter_enhanced_defense', name: 'Enhance Defense', mods: [{ stat: 'defPct', value: 1.5 }], turns: Infinity, sourceId: self.id })
          sim.addBuff(self, { id: 'degraded_vessel', name: 'Degraded Vessel', mods: [], turns: Infinity, sourceId: self.id })
          sim.addBuff(self, { id: 'bloodline_frailty', name: 'Bloodline Frailty', mods: [], turns: Infinity, stacks: 48, maxStacks: 48, sourceId: self.id })
          startSplit(sim, self)
        },
        onTurnStart(sim, self) {
          const rt = sim.rt(self) as Record<string, unknown>
          const phase = sim.mechanics.hpBar(self)
          if (Number(rt.arbiterPhase ?? 1) !== phase) {
            rt.arbiterPhase = phase
            if (!sim.hasBuff(self, 'arbiter_enhanced_defense')) sim.addBuff(self, { id: 'arbiter_enhanced_defense', name: 'Enhance Defense', mods: [{ stat: 'defPct', value: 1.5 }], turns: Infinity, sourceId: self.id })
            if (rt.arbiterSplitActive !== true) startSplit(sim, self)
          }
          syncEconomiesOfScale(sim, self)
        },
        onAllyAttack(sim, self, attacker) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (rt.arbiterSplitActive !== true) return
          if (!((rt.arbiterSplitIds as string[] | undefined) ?? []).includes(attacker.id)) return
          const fb = self.buffs.find(b => b.id === 'bloodline_frailty')
          if (!fb) return
          const before = fb.stacks ?? 0
          fb.stacks = Math.max(0, before - 1)
          sim.log(`${self.name}: Bloodline Frailty ${before} -> ${fb.stacks}`)
        },
        onBeforeAttack(sim, self, ability) {
          if (ability?.id !== 'arbiter_decapitation') return
          const rt = sim.rt(self) as Record<string, unknown>
          const before: Record<string, number> = {}
          for (const t of sim.allies('ally')) if (t.kind === 'char' && !t.dead) before[t.id] = t.hp
          rt.arbiterDecapBefore = before
        },
        onAfterAttack(sim, self, targets, ability) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          const recoil = (tough: number): void => {
            sim.applyFixedToughness(self, self, 'Imaginary', tough)
            sim.addBuff(self, { id: 'arbiter_barrier_recoil_def', name: 'Barrier Recoil DEF Down', mods: [{ stat: 'defRed', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
            sim.log(`${self.name}: Barrier Recoil — -${tough} Toughness, DEF -10% stack`)
          }
          if (ability.id === 'arbiter_teethgrind' || ability.id === 'arbiter_saw') {
            const shielded = targets.some(t => t.buffs.some(b => (b.shield ?? 0) > 0) || t.buffs.some(b => b.id.includes('shield')))
            if (shielded) recoil(60)
          }
          if (ability.id === 'arbiter_execution') {
            // Raw: Execution in Place Pheasants gain +10/+20/+30 Toughness by stage (1-2/3/4).
            const stage = self.stage ?? (self.base.level >= 95 ? 4 : self.base.level >= 86 ? 3 : 2)
            const bonus = stage >= 4 ? 30 : stage >= 3 ? 20 : 10
            for (const u of sim.allies(self.side)) {
              if (u.dead || !u.name.startsWith('Ichor Memosprite: Pheasant')) continue
              if (u.buffs.some(b => b.id === 'monoform_merger')) continue
              if (u.buffs.some(b => b.id === 'arbiter_execution_tough')) continue
              u.toughness += bonus
              u.maxToughness += bonus
              sim.addBuff(u, { id: 'arbiter_execution_tough', name: 'Execution in Place Toughness', mods: [], turns: Infinity, sourceId: self.id })
            }
            sim.log(`${self.name}: Execution in Place - Pheasant Toughness +${bonus} (stage ${stage}${self.stage == null ? ' proxy' : ''})`)
          }
          if (ability.id === 'arbiter_culprit') {
            sim.addBuff(self, { id: 'arbiter_penance_prep', name: 'Penance Prep', mods: [], turns: Infinity, sourceId: self.id })
            const pool = sim.allies('ally').filter(t => t.kind === 'char' && !t.dead)
            if (pool.length) {
              const pick = pool[sim.rngInt(pool.length)]!
              for (const t of pool) sim.removeBuff(t, 'arbiter_culprit_target')
              sim.addBuff(pick, { id: 'arbiter_culprit_target', name: 'Name the Culprit', mods: [], turns: 2, debuff: true, sourceId: self.id } as never)
            }
            rt.arbiterForce = 'arbiter_decapitation'
            sim.log(`${self.name}: Name the Culprit — Penance Prep, Hemotort Decapitation next`)
            return
          }
          if (ability.id === 'arbiter_decapitation') {
            sim.removeBuff(self, 'arbiter_penance_prep')
            const pool = sim.allies('ally').filter(t => t.kind === 'char' && !t.dead)
            const marked = pool.find(t => t.buffs.some(b => b.id === 'arbiter_culprit_target'))
            let markedDmg = 0
            for (const t of pool) {
              const isMarked = marked?.id === t.id
              const dealt = sim.hit(self, t, { type: 'skill', mult: isMarked ? 12.0 : 4.0, elem: 'Imaginary', label: 'Hemotort Decapitation' })
              if (isMarked) markedDmg += Math.max(0, dealt)
            }
            if (marked) {
              if (markedDmg > 0) {
                sim.applyCorrosion(self, marked, markedDmg, 'arbiter_corruption', 'Hemotort Corruption')
              }
              sim.removeBuff(marked, 'arbiter_culprit_target')
              sim.log(`${self.name}: Hemotort Decapitation — ${marked.name} takes 1200% and Hemotort Corruption`)
            } else {
              sim.log(`${self.name}: Hemotort Decapitation resolves with no marked culprit`)
            }
            rt.arbiterForce = undefined
          }
        },
        onAllyDeath(sim, self, dead) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (rt.arbiterSplitActive === true && ((rt.arbiterSplitIds as string[] | undefined) ?? []).includes(dead.id)) {
            const feigned = (rt.arbiterFeigned as string[] | undefined) ?? []
            if (!feigned.includes(dead.id)) feigned.push(dead.id)
            rt.arbiterFeigned = feigned
            rt.arbiterSplitIds = ((rt.arbiterSplitIds as string[] | undefined) ?? []).filter(id => id !== dead.id)
            sim.log(`${self.name}: ${dead.name} enters Feigned Death (${feigned.length}/${Number(rt.arbiterSplitTotal ?? 5)})`)
            if (feigned.length >= Number(rt.arbiterSplitTotal ?? 5)) mergeSplit(sim, self)
            else syncEconomiesOfScale(sim, self)
            return
          }
          if (!dead.name.startsWith('Ichor Memosprite')) return
          sim.applyFixedToughness(dead, self, 'Imaginary', 40)
          sim.addBuff(self, { id: 'arbiter_barrier_recoil_def', name: 'Barrier Recoil DEF Down', mods: [{ stat: 'defRed', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          sim.log(`${self.name}: Barrier Recoil — ${dead.name} defeated, -40 Toughness, DEF -10% stack`)
          syncEconomiesOfScale(sim, self)
        },
        onBreak(sim, self) {
          sim.removeBuff(self, 'arbiter_enhanced_defense')
          sim.removeBuff(self, 'arbiter_glower')
          sim.removeBuff(self, 'arbiter_penance_prep')
          const rt = sim.rt(self) as Record<string, unknown>
          rt.arbiterGlowerStep = 0
          rt.arbiterForce = undefined
          for (const t of sim.allies('ally')) {
            for (const b of [...t.buffs]) if (b.id === 'enemy_lockon' && b.sourceId === self.id) sim.removeBuff(t, b.id)
            sim.removeBuff(t, 'arbiter_culprit_target')
          }
          sim.log(`${self.name}: Thick-Skinned - Enhanced Defense dispelled by Weakness Break`)
        },
      }
    })(),
  },
  // Argenti (Boss, Physical): Piety single 400%; Imbue Devotion blast 360%/180%; So Cometh Beauty's
  // Knight AoE 240%. Deviation: Spear & Shield / Knights summons (Speartip/The Shield/The Honored),
  // the killing-blow talents (Amor of Destined Death, Imitation of Alacritous Desire, Stone of
  // Plummeting Foundation), Diadem Barrier, Honors of the Red Queen, the Soulfreed state and the
  // phase machine are not modelled.
  'Argenti': {
    abilities: [
      { id: 'argenti_piety', name: 'Piety', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Physical' }] },
      { id: 'argenti_devotion', name: 'Imbue Devotion', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.6, adjMult: 1.8, elem: 'Physical' }] },
      { id: 'argenti_hymn', name: 'Hymn of Gorgeous Courage', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Physical' }] },
      { id: 'argenti_soulfreed', name: 'Soul of Tenacity', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'argenti_soulfreed_cast', name: 'Soul of Tenacity', mods: [], turns: 1 } }] },
      // Spear & Shield: summons 2 random statues; bar 2 summons 4.
      { id: 'argenti_spear_shield', name: 'Spear & Shield', targetRule: 'self', cooldown: 2, effects: [] },
      { id: 'argenti_spear_shield_4', name: 'Spear & Shield', targetRule: 'self', cooldown: 2, effects: [] },
    ],
    // md/data: T1 Spear & Shield (2 statues) -> Piety. T2 Soul of Tenacity -> Hymn of Gorgeous
    // Courage (AoE). T3 Piety -> Imbue Devotion. Bar 2: T1 Spear & Shield (4) -> Soul of Tenacity.
    ai: {
      choose(sim, actor, rt, behavior) {
        const idx = rt.patternIndex ?? 0
        const bar = sim.mechanics.hpBar(actor)
        const step = idx % 2
        let id: string
        if (bar === 1) {
          const t = Math.floor(idx / 2) % 3
          if (t === 0) id = step === 0 ? 'argenti_spear_shield' : 'argenti_piety'
          else if (t === 1) id = step === 0 ? 'argenti_soulfreed' : 'argenti_hymn'
          else id = step === 0 ? 'argenti_piety' : 'argenti_devotion'
        } else {
          const t = Math.floor(idx / 2) % 3
          if (t === 0) id = step === 0 ? 'argenti_spear_shield_4' : 'argenti_soulfreed'
          else if (t === 1) id = step === 0 ? 'argenti_devotion' : 'argenti_hymn'
          else id = step === 0 ? 'argenti_soulfreed' : 'argenti_hymn'
        }
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) { sim.rt(self).argentiStatues = new Set<string>() },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const bar = sim.mechanics.hpBar(self)
        if (rt.argentiBar !== bar) {
          rt.argentiBar = bar
          rt.patternIndex = 0
        }
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'argenti_spear_shield' || ability?.id === 'argenti_spear_shield_4') {
          const wave = (self as Unit & { wave?: number }).wave ?? 1
          const spawn = (name: string, display: string) => {
            const alive = sim.allies(self.side).filter(u => !u.dead)
            if (alive.length >= 5) return
            const spec = enemyAtLevel(name, self.base.level, 1)
            if (!spec) return
            sim.mechanics.spawnSummon(self, { ...spec, name: display, wave, rank: spec.rank })
          }
          if (ability.id === 'argenti_spear_shield') {
            const names = ['"Speartip"', '"The Shield"', '"The Honored"']
            const first = names[sim.rngInt(names.length)]!
            const rest = names.filter(n => n !== first)
            const second = rest[sim.rngInt(rest.length)]!
            const picks = [first, second]
            for (let i = 0; i < picks.length; i++) spawn(picks[i]!, `${picks[i]} #${i + 1}`)
          } else {
            const picks = ['"Speartip"', '"The Honored"', '"The Shield"', '"Speartip"']
            for (let i = 0; i < picks.length; i++) spawn(picks[i]!, `${picks[i]} #${i + 1}`)
          }
          return
        }
        if (ability?.id !== 'argenti_soulfreed') return
        const candidates = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && /^"(Speartip|The Shield|The Honored)"( #\d+)?$/.test(u.name))
        const pick = candidates[Math.floor(sim.rng() * Math.max(1, candidates.length))]
        if (pick) {
          sim.addBuff(pick, { id: 'soulfreed', name: 'Soulfreed', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: 3, sourceId: self.id })
          sim.log(`${self.name} casts Soul of Tenacity on ${pick.name}`)
        } else {
          sim.log(`${self.name}: Soul of Tenacity has no statue to empower`)
        }
      },
      onAllyDeath(sim, self, dead) {
        if (!/^"(Speartip|The Shield|The Honored)"( #\d+)?$/.test(dead.name)) return
        const rt = sim.rt(self)
        const killed = (rt.argentiStatues as Set<string> | undefined) ?? new Set<string>()
        killed.add(dead.name.replace(/^"|"$/g, '').replace(/ #\d+$/, ''))
        rt.argentiStatues = killed
        if (killed.size >= 3 && !self.buffs.some(b => b.id === 'soulfreed')) {
          sim.addBuff(self, { id: 'soulfreed', name: 'Soulfreed', mods: [{ stat: 'dmgAll', value: 0.6667 }], turns: Infinity, sourceId: self.id })
          for (const u of sim.allies(self.side)) {
            if (!u.dead && /^"(Speartip|The Shield|The Honored)"( #\d+)?$/.test(u.name)) {
              sim.addBuff(u, { id: 'soulfreed', name: 'Soulfreed', mods: [], turns: Infinity, sourceId: self.id })
            }
          }
          sim.log(`${self.name} enters the Soulfreed state`)
        }
      },
      onBreak(sim, self) { sim.removeBuff(self, 'soulfreed') },
    },
  },
  // Argenti (Complete): Piety 500%, Imbue Devotion 440/220%, Spear & Shield, Thus Spoke
  // The Spirit of Love (Soulfreed + immediate action one statue), Hymn of Gorgeous Courage 540%
  // (+12% Martyrdom per use), Sin and Absolution (Soulfreed all statues), Knights (4 Speartips
  // + heal statues), So Cometh Beauty's Knight 220%/330% Soulfreed.
  'Argenti (Complete)': {
    abilities: [
      { id: 'argenti_c_piety', name: 'Piety', targetRule: 'single', aiPriority: 0, effects: [{ op: 'attack', mult: 5.0, elem: 'Physical' }] },
      { id: 'argenti_c_devotion', name: 'Imbue Devotion', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.4, adjMult: 2.2, elem: 'Physical' }] },
      { id: 'argenti_c_spear_shield', name: 'Spear & Shield', targetRule: 'self', cooldown: 2, effects: [
        { op: 'summon', names: ['"Speartip"', '"The Shield"', '"The Honored"'], count: 1 },
      ] },
      { id: 'argenti_c_thus', name: 'Thus Spoke The Spirit of Love', targetRule: 'self', effects: [] },
      { id: 'argenti_c_hymn', name: 'Hymn of Gorgeous Courage', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.4, elem: 'Physical' }] },
      { id: 'argenti_c_sin', name: 'Sin and Absolution', targetRule: 'self', effects: [] },
      { id: 'argenti_c_knights', name: 'Knights', targetRule: 'self', cooldown: 3, effects: [
        { op: 'summon', names: ['"Speartip"'], count: 4 },
      ] },
      { id: 'argenti_c_beauty_soul', name: "So Cometh Beauty's Knight", targetRule: 'aoe', require: { buff: 'soulfreed' }, aiPriority: 2, effects: [{ op: 'aoe', mult: 3.3, elem: 'Physical' }] },
      { id: 'argenti_c_beauty', name: "So Cometh Beauty's Knight", targetRule: 'aoe', aiPriority: 0, effects: [{ op: 'aoe', mult: 2.2, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['argenti_c_spear_shield', 'argenti_c_knights', 'argenti_c_thus', 'argenti_c_hymn', 'argenti_c_sin', 'argenti_c_beauty_soul', 'argenti_c_beauty', 'argenti_c_devotion', 'argenti_c_piety']),
    passive: {
      onSpawn(sim, self) { sim.rt(self).argentiStatues = new Set<string>() },
      onAfterAttack(sim, self, _targets, ability) {
        const statues = (): Unit[] => sim.allies(self.side).filter(u => !u.dead && /^"(Speartip|The Shield|The Honored)"( #\d+)?$/.test(u.name))
        if (ability?.id === 'argenti_c_knights') {
          const present = statues()
          if (present.length > 0) {
            for (const st of present) sim.heal(st, st.maxHp, self)
            sim.log(`${self.name}: Knights restores statues to full HP`)
          }
          return
        }
        if (ability?.id === 'argenti_c_thus') {
          const pool = statues()
          const pick = pool.length ? pool[sim.rngInt(pool.length)] : undefined
          if (pick) {
            if (!pick.buffs.some(b => b.id === 'soulfreed')) sim.addBuff(pick, { id: 'soulfreed', name: 'Soulfreed', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: 3, sourceId: self.id })
            sim.queueEnemyExtraAction(pick)
            sim.log(`${self.name}: Thus Spoke The Spirit of Love — ${pick.name} Soulfreed and acts immediately`)
          }
          return
        }
        if (ability?.id === 'argenti_c_sin') {
          for (const st of statues()) {
            if (!st.buffs.some(b => b.id === 'soulfreed')) sim.addBuff(st, { id: 'soulfreed', name: 'Soulfreed', mods: [], turns: Infinity, sourceId: self.id })
          }
          sim.log(`${self.name}: Sin and Absolution — all statues Soulfreed`)
          return
        }
        if (ability?.id === 'argenti_c_hymn') {
          sim.addBuff(self, { id: 'martyrdom', name: 'Martyrdom of Grandiosity', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        }
      },
      onAllyDeath(sim, self, dead) {
        if (!/^"(Speartip|The Shield|The Honored)"( #\d+)?$/.test(dead.name)) return
        const rt = sim.rt(self)
        const killed = (rt.argentiStatues as Set<string> | undefined) ?? new Set<string>()
        killed.add(dead.name.replace(/^"|"$/g, '').replace(/ #\d+$/, ''))
        rt.argentiStatues = killed
        if (killed.size >= 3 && !self.buffs.some(b => b.id === 'soulfreed')) {
          sim.addBuff(self, { id: 'soulfreed', name: 'Soulfreed', mods: [{ stat: 'dmgAll', value: 0.6667 }], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name} enters the Soulfreed state`)
        }
      },
      onBreak(sim, self) { sim.removeBuff(self, 'soulfreed') },
    },
  },
  // Blaznana Monkey Trick (Boss, Physical/Quantum/Fire): Roll Call single Physical 200%; Question
  // Segment single Physical 300%; Physical Banashment! Take This! blast Fire 150%/100% + Burn
  // (50%/stack, max 3); Banascary Semester AoE Quantum 100% + drains 5 Energy per target.
  // Classroom/Off-Class runs on the §56c generalized state machine: the attack set is classroom-only
  // (`require` gate), "Banacademic Incident" flips to Off-Class after 5 hits taken (raw lists
  // 3/4/5/8 per curriculum stage; the base boss uses 5), and "Change Banasyllabus" returns.
  // On the Classroom -> Off-Class switch the raw talents fire: all targets advance 20% (Flee With
  // the Bell), allies +2 SP (Good Monkeys), +10% ATK 3t max 3 (Monkeys Take a Break), one random
  // ally +20% Max Energy (Appropriate Teachingnana). Deviation: Pride of the Monkey Pack (shared HP),
  // Banacademic Curriculum (End-of-Semester Dinner), Regular Examination, the Switch Tally, the
  // scripted Weakness Break of the boss, the SP economy and the Slow rider are not modelled.
  'Blaznana Monkey Trick': {
    abilities: [
      { id: 'blaz_rollcall', name: 'Roll Call', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
      { id: 'blaz_question', name: 'Question Segment', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'blaz_banash', name: 'Physical Banashment! Take This!', targetRule: 'blast', require: { buff: BANACADEMIC_CLASSROOM }, effects: [
        { op: 'blast', mult: 1.5, adjMult: 1.0, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.5, stacks: 3, turns: 3, chance: 0.8 },
      ] },
      { id: 'blaz_banascary', name: 'Banascary Semester', targetRule: 'aoe', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'aoe', mult: 1.0, elem: 'Quantum' }, { op: 'drainEnergyFlat', amount: 5 }] },
      { id: 'blaz_change', name: 'Change Banasyllabus', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [] },
      { id: 'blaz_report', name: 'To the Doctor: Banacademic Report', targetRule: 'aoe', effects: [
        { op: 'buff', to: 'allies', buff: { id: 'blaz_report_atk', name: 'Report ATK Up', mods: [{ stat: 'atkPct', value: 0.20 }], turns: 1 } },
        { op: 'drainEnergyPct', pct: 0.20 },
        { op: 'sp', delta: -1 },
        { op: 'aoe', mult: 2.0, elem: 'Quantum' },
        { op: 'aoe', mult: 2.0, elem: 'Fire' },
        { op: 'debuff', chance: 0.50, buff: { id: 'blaz_report_slow', name: 'Slow', mods: [{ stat: 'spdPct', value: -0.20 }], turns: 2 } },
        { op: 'dot', kind: 'Burn', mult: 0.5, stacks: 3, turns: 3, chance: 1.0 },
      ] },
      { id: 'blaz_pride', name: 'Pride of the Monkey Pack', targetRule: 'self', effects: [] },
      { id: 'blaz_curriculum', name: 'Banacademic Curriculum', targetRule: 'self', effects: [] },
      { id: 'blaz_exam', name: 'Regular Examination', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.blazForceReport === true) {
          r.blazForceReport = false
          return behavior.abilities.find(a => a.id === 'blaz_report')
        }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['blaz_banash', 'blaz_rollcall', 'blaz_question', 'blaz_banascary', 'blaz_change']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    states: {
      initial: 'classroom',
      states: [
        {
          id: 'classroom', name: 'Classroom Channel', buff: BANACADEMIC_CLASSROOM,
          onExit(sim, self) {
            // Flee With the Bell: all targets advance 20%.
            for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) sim.advance(a, 0.20)
            // Good Monkeys Come for Points: allies recover 2 SP.
            sim.gainSp(2)
            // Monkeys, Take a Break!: all targets +10% ATK, 3 turns, max 3 stacks.
            for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) {
              sim.addBuff(a, { id: 'blaz_take_break', name: 'Monkeys, Take a Break!', mods: [{ stat: 'atkPct', value: 0.10 }], turns: 3, maxStacks: 3 } as never)
            }
            // Appropriate Teachingnana: one random target regenerates 20% Max Energy.
            const pool = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.maxEnergy > 0)
            if (pool.length) {
              const lucky = sim.rngPick(pool)
              sim.gainEnergy(lucky, lucky.maxEnergy * 0.20)
            }
            // Banacademic Incident: "switches ... and enters the Weakness Broken state" (no break DMG).
            sim.scriptedBreak(self)
            sim.log(`${self.name}: Classroom → Off-Class — targets advance 20%, +2 SP, +10% ATK, one ally +20% Energy`)
          },
        },
        { id: 'offclass', name: 'Off-Class Channel', buff: BANACADEMIC_OFFCLASS },
      ],
      transitions: [
        // Banacademic Incident: after being attacked 5 times the boss leaves the classroom.
        { from: ['classroom'], to: 'offclass', when: { hitCountAtLeast: 5 } },
        { from: ['offclass'], to: 'classroom', when: { abilityUsed: 'blaz_change' } },
      ],
    },
    passive: {
      onSpawn(sim, self) {
        sim.log(`${self.name}: Pride of the Monkey Pack — HP is shared with Banacademic Office members`)
      },
      onTurnStart(sim, self) {
        // Banacademic Curriculum: "End-of-Semester Dinner" joins the Action Order (once), at the
        // boss's SPD and advanced 25% on first add — done on the first turn so the battle-start AV
        // init cannot overwrite the advance.
        const brt = sim.rt(self)
        if (!brt.dinnerAdded) {
          brt.dinnerAdded = true
          sim.mechanics.scheduleCountdown(self, 'End-of-Semester Dinner', self.base.spd, 0.25)
        }
        // Switch Tally loss (stage 3+): a Classroom unit loses 1 tally at its turn start.
        const machine = sim.mechanics.behaviorOf(self)?.states
        if (machine && sim.mechanics.stateRuntimeOf(self, machine).state === 'classroom') {
          const rt = sim.mechanics.stateRuntimeOf(self, machine)
          if (rt.hits > 0) rt.hits -= 1
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        // "Teach Monkeys a Banalesson": attacks have a chance to Slow the target. Raw prints no
        // value; authored 50% / -20% SPD for 2 turns (same authored rider as the advisor mobs).
        if (!ability?.id.startsWith('blaz_')) return
        if (ability.id === 'blaz_change') return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally') continue
          sim.applyDebuff(self, t, 0.5, () => sim.addBuff(t, {
            id: 'blaz_slow', name: 'Slow', mods: [{ stat: 'spdDown', value: 0.20 }], turns: 2, debuff: true, sourceId: self.id,
          } as never), 'Slow', 'Control')
        }
      },
      onAllyBreak(sim, self, ally) {
        if (ally.id === self.id) return
        if (!/^(?:Blaznana|Banacademic)/.test(ally.name)) return
        sim.applyFixedToughness(ally, self, 'Imaginary', 19)
        sim.log(`${self.name}: Regular Examination — ${ally.name} switched Off-Class, loses 19 Toughness`)
      },
      onBreak(sim, self) {
        for (const a of sim.allies(self.side)) {
          if (a.id === self.id || a.dead) continue
          if (!/^(?:Blaznana|Banacademic)/.test(a.name)) continue
          if (!a.broken) sim.scriptedBreak(a, 'Quantum')
        }
        sim.addBuff(self, { id: 'blaz_safeguard_breach', name: 'Safeguard Breach', mods: [], turns: 2, sourceId: self.id })
        sim.log(`${self.name}: Regular Examination — all Banacademic targets Broken, Safeguard Breach`)
      },
    },
    /** "End-of-Semester Dinner" resolution: dispel CC + Weakness Break on every Banacademic
     *  Office member, switch them back to the Classroom channel, then "To the Doctor: Banacademic
     *  Report". */
    onCountdownEnd(sim, owner) {
      const machine = sim.mechanics.behaviorOf(owner)?.states
      for (const u of sim.allies('enemy')) {
        if (u.dead || !/Blaznana|Banacademic/.test(u.name)) continue
        for (const b of [...u.buffs]) if (b.debuff) sim.dispel(u, owner)
        u.dots = u.dots.filter(d => d.kind !== 'Freeze' && d.kind !== 'Imprisonment' && d.kind !== 'Entanglement')
        if (u.broken) { sim.restoreToughness(u) }
        if (machine && /Blaznana/.test(u.name)) sim.mechanics.forceState(u, machine, 'classroom')
      }
      const report = (sim.mechanics.behaviorOf(owner)?.abilities ?? []).find(a => a.id === 'blaz_report')
      if (report && !owner.dead) {
        const targets = sim.allies('ally').filter(u => !u.dead)
        sim.mechanics.executeAbility(owner, report, targets)
      }
      sim.log('To the Doctor: Banacademic Report — Banacademic Office cleaned and back in the Classroom')
      void machine
    },
  },
  // Borisin Warhead: Hoolay (Boss, Lightning, data): Broken Blades as Fang single 200%; Severed
  // Iron as Claws blast 180%/150%; Barrenness of Earth Gouged delays every target (20%) + minor
  // Lightning 50%; Decimation of Roaring Storms AoE 200%; Lupine Chase Calls Bloody Gleam single
  // 500% + Terror Grip. Pattern (md): odd turns single->Blast, even turns single->AoE; bar 2 during
  // Moon Rage: T1 delay/barrenness -> Blast, T2 single -> Blast, T3 single -> AoE. Moon Rage and
  // Moonhowl Lupus (Irate 8 -> Lupine Chase) use the shared passives.
  'Borisin Warhead: Hoolay': {
    abilities: [
      { id: 'hoolay_fang', name: 'Broken Blades as Fang', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Lightning' }] },
      { id: 'hoolay_claws', name: 'Severed Iron as Claws', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.8, adjMult: 1.5, elem: 'Lightning' }] },
      { id: 'hoolay_decimation', name: 'Decimation of Roaring Storms', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Lightning' }] },
      { id: 'hoolay_barrenness', name: 'Barrenness of Earth Gouged', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 0.5, elem: 'Lightning' },
        { op: 'delay', pct: 0.20 },
      ] },
      { id: 'hoolay_lupine', name: 'Lupine Chase Calls Bloody Gleam', targetRule: 'single', effects: [
        { op: 'attack', mult: 5.0, elem: 'Lightning' },
        { op: 'debuff', chance: 1.0, buff: { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2 } },
      ] },
      { id: 'hoolay_rage', name: 'Warhead Moon Rage', targetRule: 'self', effects: [] },
      { id: 'hoolay_moonhowl', name: 'Moonhowl Lupus', targetRule: 'self', effects: [] },
      { id: 'hoolay_howls', name: 'To My Howls the Pack Obeys', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const rrt = rt as unknown as Record<string, unknown>
        if (rrt.hoolayLupine) {
          rrt.hoolayLupine = false
          return behavior.abilities.find(a => a.id === 'hoolay_lupine')
        }
        const idx = rt.patternIndex ?? 0
        const step = idx % 2
        const bar = sim.mechanics.hpBar(actor)
        const raging = actor.buffs.some(b => b.id === MOON_RAGE)
        let id: string
        if (bar === 2 && raging) {
          const t = Math.floor(idx / 2) % 3
          if (t === 0) id = step === 0 ? 'hoolay_barrenness' : 'hoolay_claws'
          else if (t === 1) id = step === 0 ? 'hoolay_fang' : 'hoolay_claws'
          else id = step === 0 ? 'hoolay_fang' : 'hoolay_decimation'
        } else {
          const odd = Math.floor(idx / 2) % 2 === 0
          id = odd
            ? (step === 0 ? 'hoolay_fang' : 'hoolay_claws')
            : (step === 0 ? 'hoolay_fang' : 'hoolay_decimation')
        }
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: (() => {
      const base = moonhowlLupus({ threshold: 8, phaseCounts: [1, 2] })
      const lunar = moonRage({ threshold: 6, spdPct: 0.40 })
      return {
        ...lunar,
        onSpawn(sim: SimApi, self: Unit) {
          lunar.onSpawn?.(sim, self)
          base.onSpawn!(sim, self)
          sim.rt(self).hoolayLupine = false
        },
        onHitTaken: base.onHitTaken,
        onAllyAttack(sim: SimApi, self: Unit, attacker: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          // Raw: Bloodlust stacks on friendly attacks (Moon Rage trigger).
          lunar.onAllyAttack?.(sim, self, attacker, targets, ability)
          if (!self.buffs.some(b => b.id === MOON_RAGE)) return
          const rt = sim.rt(self) as Record<string, unknown>
          const next = ((rt.irate as number) ?? 0) + 1
          if (next >= 8) {
            rt.irate = 0
            rt.hoolayLupine = true
            sim.log(`${self.name}: Irate reaches 8 — Lupine Chase Calls Bloody Gleam`)
            sim.queueEnemyExtra(self)
          } else {
            rt.irate = next
          }
        },
        onAfterAttack(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          const before = (sim.rt(self).irate as number) ?? 0
          base.onAfterAttack?.(sim, self, targets, ability)
          const after = (sim.rt(self).irate as number) ?? 0
          if (before >= 8 && after === 0) sim.rt(self).hoolayLupine = true
          if (ability?.id === 'hoolay_barrenness') {
            // Raw: delay 20% to characters (handled by effect) and 30% to other enemies; DMG 50% ATK to chars handled, 100000% ATK to other enemies.
            for (const e of sim.allies(self.side)) {
              if (e.dead || e.id === self.id) continue
              sim.delay(e, 0.30)
              sim.hit(self, e, { type: 'skill', elem: 'Lightning', mult: 1000, toughnessReduction: 0, label: 'Barrenness of Earth Gouged', canCrit: false } as any)
            }
          }
        },
        onTurnStart(sim: SimApi, self: Unit) {
          lunar.onTurnStart?.(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          const bar = sim.mechanics.hpBar(self)
          if (rt.hoolayBar !== bar) {
            rt.hoolayBar = bar
            rt.patternIndex = 0
          }
          // Raw: Moon Rage SPD +40%/80% in Bar 1/2.
          if (self.buffs.some(b => b.id === MOON_RAGE)) {
            const want = bar >= 2 ? 0.80 : 0.40
            for (const b of self.buffs) {
              if (b.id !== MOON_RAGE) continue
              const mod = b.mods.find(m => m.stat === 'spdPct')
              if (mod) mod.value = want
            }
          }
        },
      }
    })(),
  },
  // Hoolay (Complete) is the same boss with the Complete-mode kit: Decimation also applies Terror
  // Grip to the whole team, and every Decimation stacks Crimson Moon's Might (+5% DMG dealt).
  'Borisin Warhead: Hoolay (Complete)': {
    abilities: [
      { id: 'hoolay_c_fang', name: 'Broken Blades as Fang', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Lightning' }] },
      { id: 'hoolay_c_claws', name: 'Severed Iron as Claws', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.5, adjMult: 1.2, elem: 'Lightning' }] },
      { id: 'hoolay_c_barrenness', name: 'Barrenness of Earth Gouged', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 0.5, elem: 'Lightning' },
        { op: 'delay', pct: 0.50 },
      ] },
      { id: 'hoolay_c_lupine', name: 'Lupine Chase Calls Bloody Gleam', targetRule: 'single', effects: [
        { op: 'attack', mult: 4.5, elem: 'Lightning' },
        { op: 'debuff', chance: 1.0, buff: { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2 } },
      ] },
      { id: 'hoolay_c_decimation', name: 'Decimation of Roaring Storms', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.0, elem: 'Lightning' },
        { op: 'debuff', chance: 1.0, buff: { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2 } },
      ] },
    ],
    ai: new PatternAI(['hoolay_c_decimation', 'hoolay_c_claws', 'hoolay_c_barrenness', 'hoolay_c_fang', 'hoolay_c_lupine']),
    passive: (() => {
      const howl = moonhowlLupus({ threshold: 10, toughnessOnZero: 40, phaseCounts: [1, 2, 4] })
      const lunar = moonRage({ threshold: 8, spdPct: 0.30 })
      return {
        ...lunar,
        ...howl,
        onSpawn(sim: SimApi, self: Unit) {
          lunar.onSpawn?.(sim, self)
          howl.onSpawn?.(sim, self)
        },
        onAllyAttack(sim: SimApi, self: Unit, attacker: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          // Raw: Bloodlust stacks on friendly attacks (Moon Rage trigger); keep Irate gain too.
          lunar.onAllyAttack?.(sim, self, attacker, targets, ability)
          howl.onAllyAttack?.(sim, self, attacker, targets, ability)
        },
        onAfterAttack(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          howl.onAfterAttack!(sim, self, targets, ability)
          const r = sim.rt(self) as Record<string, unknown>
          if ((r.irate as number) > 10) r.irate = 10
          if (ability?.id !== 'hoolay_c_decimation') return
          sim.addBuff(self, {
            id: 'hoolay_crimson_moon',
            name: "Crimson Moon's Might",
            mods: [{ stat: 'dmgAll', value: 0.05 }],
            turns: Infinity,
            maxStacks: 99,
            sourceId: self.id,
          })
        },
        onTurnStart(sim: SimApi, self: Unit) {
          lunar.onTurnStart?.(sim, self)
          // Raw (spec): on entering Bar 3 immediately enters Moon Rage.
          const bar = sim.mechanics.hpBar(self)
          const r = sim.rt(self) as Record<string, unknown>
          if (bar >= 3 && !r.hoolayBar3Rage) {
            r.hoolayBar3Rage = true
            if (!self.buffs.some(b => b.id === MOON_RAGE)) enterMoonRage(sim, self, { threshold: 8, spdPct: 0.30 })
          }
        },
      }
    })(),
  },
  // Bronya (Boss, Wind): Windrider Bullet single 300%; Combat Redeployment dispels ALL debuffs on a
  // friendly unit (except Bronya) and makes them act immediately (real Extra Action). Deviation: the
  // Coordinated Reinforcement summon, Toughness Protection, Tacit Teamwork (Gepard/Bronya swap),
  // Carried By Inertia and the Illusion mode are not modelled.
  'Bronya': {
    abilities: [
      { id: 'bronya_bullet', name: 'Windrider Bullet', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'bronya_redeploy', name: 'Combat Redeployment', targetRule: 'self', effects: [
        { op: 'extraAction', to: 'allyRandomOther', dispel: true },
      ] },
      { id: 'bronya_reinforce', name: 'Coordinated Reinforcement', targetRule: 'self', effects: [
        { op: 'summon', names: ['Silvermane Soldier', 'Silvermane Gunner'], count: 1 },
      ] },
      { id: 'bronya_suppressive', name: 'Suppressive Fire', targetRule: 'single', effects: [
        { op: 'attack', mult: 5.0, elem: 'Wind' },
        { op: 'delay', pct: 0.5 },
      ] },
    ],
    // T1 Reinforcement -> Windrider Bullet; T2 Combat Redeployment (dispel+extra action ally) -> Suppressive Fire (500%+50% delay).
    ai: new PatternAI(['bronya_reinforce', 'bronya_bullet', 'bronya_redeploy', 'bronya_suppressive']),
    passive: {
      onTurnStart(sim, self) {
        const ally = sim.allies(self.side).some(u => !u.dead && u.id !== self.id && u.kind !== 'timer')
        if (ally) {
          if (!sim.hasBuff(self, 'bronya_protect')) sim.addBuff(self, { id: 'bronya_protect', name: 'Weakness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        } else sim.removeBuff(self, 'bronya_protect')
      },
    },
  },
  // Bronya (Complete): Windrider Bullet 225%, Combat Redeployment dispel + Extra Action +
  // +20% DMG 1 turn, Suppressive Fire 375% + 50% delay; Weakness Protection while an ally lives.
  'Bronya (Complete)': {
    abilities: [
      { id: 'bronyaCmp_bullet', name: 'Windrider Bullet', targetRule: 'single', effects: [{ op: 'attack', mult: 2.25, elem: 'Wind' }] },
      { id: 'bronyaCmp_redeploy', name: 'Combat Redeployment', targetRule: 'self', effects: [
        { op: 'extraAction', to: 'allyRandomOther', dispel: true, buff: { id: 'bronyaCmp_redeploy_buff', name: 'Combat Redeployment', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: 1 } },
      ] },
      { id: 'bronyaCmp_suppressive', name: 'Suppressive Fire', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.75, elem: 'Wind' },
        { op: 'delay', pct: 0.50 },
      ] },
    ],
    ai: new PatternAI(['bronyaCmp_redeploy', 'bronyaCmp_suppressive', 'bronyaCmp_bullet']),
    passive: {
      onTurnStart(sim, self) {
        const ally = sim.allies(self.side).some(u => !u.dead && u.id !== self.id && u.kind !== 'timer')
        if (ally) {
          if (!sim.hasBuff(self, 'bronya_protect')) sim.addBuff(self, { id: 'bronya_protect', name: 'Weakness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        } else sim.removeBuff(self, 'bronya_protect')
      },
    },
  },
  // Bronya (Illusion) — Tacit Teamwork pair with Gepard (Illusion). Raw lists no multiplier for the
  // Illusion Windrider Bullet; authored 300%. Coordinated Reinforcement summons Cannoneers.
  'Bronya (Illusion)': {
    abilities: [
      { id: 'bronyaC_bullet', name: 'Windrider Bullet', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'bronyaC_redeploy', name: 'Combat Redeployment', targetRule: 'self', effects: [
        { op: 'extraAction', to: 'allyRandomOther', dispel: true },
      ] },
      { id: 'bronyaC_reinforce', name: 'Coordinated Reinforcement', targetRule: 'self', effects: [
        { op: 'summon', names: ['Silvermane Cannoneer'], count: 1 },
      ] },
    ],
    ai: new PatternAI(['bronyaC_reinforce', 'bronyaC_bullet', 'bronyaC_redeploy']),
    states: TACIT_TEAMWORK,
  },
  // Gepard (Illusion) — same pair; raw Illusion values are absent for the attacks, so the base
  // 300%/450% are authored. Support set = Siege Support + Garrison Aura Field.
  'Gepard (Illusion)': {
    abilities: [
      { id: 'gepC_fist', name: 'Fist of Conviction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
      { id: 'gepC_smite', name: 'Smite of Frost', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Ice' }] },
      { id: 'gepC_siege', name: 'Siege Support', targetRule: 'self', effects: [
        { op: 'summon', names: ['Silvermane Cannoneer'], count: 1 },
        { op: 'lockon' },
      ] },
      { id: 'gepC_garrison', name: 'Garrison Aura Field', targetRule: 'self', effects: [
        // "Unleashes the Collective Shield (40% Gepard Max HP × number of friendly units) and
        // absorbs DMG taken by all friendly units, as well as preventing all friendly units from
        // receiving damage to their Toughness."
        { op: 'shield', to: 'allies', flat: (sim, actor) => 0.4 * actor.maxHp * sim.allies(actor.side).length },
        { op: 'buff', to: 'allies', toughnessImmune: true, buff: { id: 'collective_shield_guard', name: 'Collective Shield', mods: [], turns: 2 } },
      ] },
    ],
    ai: new PatternAI(['gepC_smite', 'gepC_fist', 'gepC_garrison', 'gepC_siege']),
    states: TACIT_TEAMWORK,
  },

  // ── Batch 26 — bosses, part 2 ────────────────────────────────────────────────────────────────
  // Cacophonic Conductor (Boss, Imaginary): Grazioso 300%; Maestoso 400%; Vaneggiando Alien Dream;
  // Variation -> Dancing in Dreams (Echoes 200% single; no acting Echo -> fails and -80 Toughness);
  // Melisma restores Echo Toughness -> Singing in Rain (350% AoE + Echoes 50% each; no Echo ->
  // fails and -80 Toughness); Afflitto 250% + 5% delay; Phonation Unbound (9% Shield, +20% DMG);
  // Im Anfang war das Wort (7 turns) -> Im Anfang war die Tat 400% AoE; Grand Dream's Awakening
  // summons 4 Echoes redirecting their damage to the boss, restores broken Echoes' Toughness after
  // its turn, and each Echo Weakness Break drains 40 boss Toughness; boss Weakness Break also
  // breaks Echoes and applies Walk in the Light. Resonant Projection is a named marker/hook.
  'Cacophonic Conductor': {
    abilities: [
      { id: 'caco_grazioso', name: 'Grazioso', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'caco_maestoso', name: 'Maestoso', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'caco_vaneggiando', name: 'Vaneggiando', targetRule: 'single', effects: [{ op: 'alienDream', chance: 2.0, healPct: 0.05, vuln: 0.5 }] },
      { id: 'caco_variation', name: 'Variation', targetRule: 'self', effects: [] },
      { id: 'caco_melisma', name: 'Melisma', targetRule: 'self', effects: [] },
      { id: 'caco_dancing', name: 'Dancing in Dreams', targetRule: 'single', effects: [] },
      { id: 'caco_singing', name: 'Singing in Rain', targetRule: 'aoe', effects: [] },
      { id: 'caco_phonation', name: 'Phonation Unbound', targetRule: 'self', effects: [{ op: 'shield', frac: 0.09 }, { op: 'buff', to: 'self', buff: { id: 'caco_one_with_light', name: 'One With the Light', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: Infinity } }] },
      { id: 'caco_word', name: 'Im Anfang war das Wort', targetRule: 'self', effects: [] },
      { id: 'caco_tat', name: 'Im Anfang war die Tat', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary', defIgnore: 1.0 }] },
      { id: 'caco_resonant', name: 'Resonant Projection', targetRule: 'self', effects: [] },
      { id: 'caco_awakening', name: "Grand Dream's Awakening", targetRule: 'self', effects: [{ op: 'summon', names: ['Echo of Faded Dreams'], count: 4 }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.cacoForce as string | undefined
        if (forced) { r.cacoForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const wordLeft = Number(r.cacoWordLeft ?? 0)
        if (wordLeft > 0) {
          r.cacoWordLeft = wordLeft - 1
          if (wordLeft - 1 <= 0) return behavior.abilities.find(a => a.id === 'caco_tat')
        }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const cycle = ['caco_variation', 'caco_maestoso', 'caco_melisma', 'caco_grazioso', 'caco_vaneggiando', 'caco_phonation', 'caco_word', 'caco_awakening']
        return behavior.abilities.find(a => a.id === cycle[idx % cycle.length])
      },
    },
    passive: (() => {
      const echoList = (sim: SimApi, self: Unit): Unit[] =>
        sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Echo of Faded Dreams'))
      const actionableEchoList = (sim: SimApi, self: Unit): Unit[] =>
        echoList(sim, self).filter(u => !u.broken)
      const walkInLight = (sim: SimApi, self: Unit): void => {
        const shield = Math.max(1, Math.floor(self.maxHp * 0.05))
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          sim.addBuff(t, { id: 'walk_in_light', name: 'Walk in the Light', mods: [], turns: 2, shield, sourceId: self.id } as never)
        }
        sim.log(`${self.name}: applies Walk in the Light to all targets`)
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.cacoForce = undefined
          rt.cacoWordLeft = 0
          spawnDreamEchoes(sim, self)
          sim.log(`${self.name}: Grand Dream's Awakening — summons 4 Echoes of Faded Dreams`)
        },
        onAfterAttack(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          if (ability.id === 'caco_awakening') { spawnDreamEchoes(sim, self); return }
          if (ability.id === 'caco_variation') { rt.cacoForce = 'caco_dancing'; sim.log(`${self.name}: Variation - next action Dancing in Dreams`); return }
          if (ability.id === 'caco_melisma') {
            rt.cacoForce = 'caco_singing'
            for (const e of echoList(sim, self)) if (e.broken) sim.restoreToughness(e)
            sim.log(`${self.name}: Melisma - Echoes restore Toughness, next action Singing in Rain`)
            return
          }
          if (ability.id === 'caco_word') {
            rt.cacoWordLeft = 7
            rt.cacoKraft = true
            enemyDefenseOf(self).defense.delayImmune = true
            sim.log(`${self.name}: Im Anfang war das Wort - Im Anfang war die Tat in 7 turns (Im Anfang war die Kraft)`)
            return
          }
          if (ability.id === 'caco_tat') {
            rt.cacoKraft = false
            enemyDefenseOf(self).defense.delayImmune = false
            sim.log(`${self.name}: Im Anfang war die Tat resolved - Kraft ends`)
            return
          }
          if (ability.id === 'caco_dancing') {
            const echoes = actionableEchoList(sim, self)
            if (!echoes.length) {
              sim.applyFixedToughness(self, self, 'Imaginary', 80)
              sim.log(`${self.name}: Dancing in Dreams failed — no Echo can act, -80 Toughness`)
              return
            }
            const t = targets.find(x => x.side === 'ally' && !x.dead) ?? sim.allies('ally').find(x => x.kind === 'char' && !x.dead)
            if (t) for (const e of echoes) sim.hit(e, t, { type: 'skill', mult: 2.0, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Dancing in Dreams' })
            sim.log(`${self.name}: Dancing in Dreams — ${echoes.length} Echo(es) attack`)
            return
          }
          if (ability.id === 'caco_singing') {
            const echoes = actionableEchoList(sim, self)
            if (!echoes.length) {
              sim.applyFixedToughness(self, self, 'Imaginary', 80)
              sim.log(`${self.name}: Singing in Rain failed — no Echo can act, -80 Toughness`)
              return
            }
            sim.hitAoe(self, { type: 'skill', mult: 3.5, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Singing in Rain' })
            for (const e of echoes) sim.hitAoe(e, { type: 'skill', mult: 0.5, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Singing in Rain' })
            sim.log(`${self.name}: Singing in Rain — ${echoes.length} Echo(es) deal 50% AoE`)
          }
        },
        onTurnEnd(sim: SimApi, self: Unit) {
          for (const e of echoList(sim, self)) if (e.broken) sim.restoreToughness(e)
        },
        onPlayerAbility(sim: SimApi, self: Unit, actor: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (!rt.cacoKraft || self.dead || actor.side !== 'ally') return
          sim.queueEnemyExtra(self)
        },
        onAllyBreak(sim: SimApi, self: Unit, ally: Unit) {
          if (!ally.name.startsWith('Echo of Faded Dreams') || self.dead) return
          sim.applyFixedToughness(ally, self, 'Imaginary', 40)
          sim.log(`${self.name}: Echo ${ally.name} Weakness Broken — loses 40 Toughness`)
        },
        onBreak(sim: SimApi, self: Unit) {
          for (const e of echoList(sim, self)) if (!e.broken) sim.scriptedBreak(e, 'Imaginary')
          walkInLight(sim, self)
        },
        onToughnessBarDepleted(sim: SimApi, self: Unit) {
          if (self.dead) return
          walkInLight(sim, self)
        },
      }
    })(),
  },
  // Cirrus (Boss, Wind): Soulsplit makes it untargetable until its allies die; Rapid Gambit makes
  // every friendly unit act immediately (real Extra Actions); Hesitation is a stalled action
  // (marker). Complete mode uses phase gambits (Urge/Adapt/Slay) with different buffs.
  'Cirrus': {
    abilities: [
      { id: 'cirrus_gambit', name: 'Rapid Gambit', targetRule: 'self', effects: [] },
      { id: 'cirrus_hesitation', name: 'Hesitation', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'cirrus_hesitation', name: 'Hesitation', mods: [], turns: Infinity } }] },
      { id: 'cirrus_soulsplit', name: 'Soulsplit', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['cirrus_gambit', 'cirrus_hesitation']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        if (sim.units().some(u => u.side === 'enemy' && !u.dead && u !== self)) {
          self.untargetable = true
          sim.log(`${self.name}: Soulsplit — untargetable until its allies are defeated`)
        }
      },
      onAllyDeath(sim, self, dead) {
        if (dead && dead.id !== self.id && !self.dead) {
          const loss = Math.max(1, Math.floor(self.maxHp * 0.05))
          sim.hpDamage(self, loss, 'true', { floor: 0 })
          sim.log(`${self.name}: Soulsplit — ally ${dead.name} defeated, loses ${loss} HP (5% Max HP)`)
        }
        if (sim.units().some(u => u.side === 'enemy' && !u.dead && u !== self)) return
        if (!self.untargetable) return
        self.untargetable = false
        sim.log(`${self.name}: Soulsplit ends — targetable again`)
      },
      onTurnStart(sim, self) {
        const escorts = sim.units().filter(u => u.side === 'enemy' && !u.dead && u !== self)
        if (escorts.length && !self.untargetable) {
          self.untargetable = true
          sim.log(`${self.name}: Soulsplit — untargetable until its allies are defeated`)
          return
        }
        if (!self.untargetable || escorts.length) return
        self.untargetable = false
        sim.log(`${self.name}: Soulsplit ends — targetable again`)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'cirrus_gambit') return
        const phase = sim.mechanics.hpBar(self)
        const complete = /Complete/i.test(self.name)
        const isSlay = complete && phase >= 3
        const isAdapt = complete && phase === 2
        const isUrge = !complete || phase <= 1
        const name = isSlay ? 'Rapid Gambit: Slay' : isAdapt ? 'Rapid Gambit: Adapt' : isUrge && complete ? 'Rapid Gambit: Urge' : 'Rapid Gambit'
        for (const ally of sim.allies(self.side).filter(u => !u.dead)) {
          sim.queueEnemyExtra(ally)
          if (complete) {
            if (isSlay || isUrge) sim.addBuff(ally, { id: 'cirrus_gambit_dmg', name, mods: [{ stat: 'dmgAll', value: 0.30 }], turns: 1, sourceId: self.id })
            if (isSlay || isAdapt) sim.addBuff(ally, { id: 'cirrus_gambit_spd', name, mods: [{ stat: 'spdPct', value: 0.30 }], turns: 1, sourceId: self.id })
          }
        }
        sim.log(`${self.name}: ${name} — all allies take immediate action${complete ? ' (phase gambit)' : ''}`)
      },
    },
  },
  'Cirrus (Complete)': {
    abilities: [
      { id: 'cirrus_gambit', name: 'Rapid Gambit', targetRule: 'self', effects: [] },
      { id: 'cirrus_hesitation', name: 'Hesitation', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'cirrus_hesitation', name: 'Hesitation', mods: [], turns: Infinity } }] },
      { id: 'cirrus_soulsplit', name: 'Soulsplit', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['cirrus_gambit', 'cirrus_hesitation']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        if (sim.units().some(u => u.side === 'enemy' && !u.dead && u !== self)) {
          self.untargetable = true
          sim.log(`${self.name}: Soulsplit — untargetable until its allies are defeated`)
        }
      },
      onAllyDeath(sim, self, dead) {
        if (dead && dead.id !== self.id && !self.dead) {
          // Raw (Complete): loses 10% Max HP per summoned enemy eliminated.
          const loss = Math.max(1, Math.floor(self.maxHp * 0.10))
          sim.hpDamage(self, loss, 'true', { floor: 0 })
          sim.log(`${self.name}: Soulsplit — ally ${dead.name} defeated, loses ${loss} HP (10% Max HP)`)
        }
        if (sim.units().some(u => u.side === 'enemy' && !u.dead && u !== self)) return
        if (!self.untargetable) return
        self.untargetable = false
        sim.log(`${self.name}: Soulsplit ends — targetable again`)
      },
      onTurnStart(sim, self) {
        const escorts = sim.units().filter(u => u.side === 'enemy' && !u.dead && u !== self)
        if (escorts.length && !self.untargetable) {
          self.untargetable = true
          sim.log(`${self.name}: Soulsplit — untargetable until its allies are defeated`)
          return
        }
        if (!self.untargetable || escorts.length) return
        self.untargetable = false
        sim.log(`${self.name}: Soulsplit ends — targetable again`)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'cirrus_gambit') return
        const phase = sim.mechanics.hpBar(self)
        const complete = /Complete/i.test(self.name)
        const isSlay = complete && phase >= 3
        const isAdapt = complete && phase === 2
        const isUrge = !complete || phase <= 1
        const name = isSlay ? 'Rapid Gambit: Slay' : isAdapt ? 'Rapid Gambit: Adapt' : isUrge && complete ? 'Rapid Gambit: Urge' : 'Rapid Gambit'
        for (const ally of sim.allies(self.side).filter(u => !u.dead)) {
          sim.queueEnemyExtra(ally)
          if (complete) {
            if (isSlay || isUrge) sim.addBuff(ally, { id: 'cirrus_gambit_dmg', name, mods: [{ stat: 'dmgAll', value: 0.30 }], turns: 1, sourceId: self.id })
            if (isSlay || isAdapt) sim.addBuff(ally, { id: 'cirrus_gambit_spd', name, mods: [{ stat: 'spdPct', value: 0.30 }], turns: 1, sourceId: self.id })
          }
        }
        sim.log(`${self.name}: ${name} — all allies take immediate action${complete ? ' (phase gambit)' : ''}`)
      },
    },
  },
  // Cloud Knight Lieutenant: Yanqing (base / Complete): Rapturous Wind, Swallow Return (4 Flying
  // Swords + Sword Formation SPD +50/+60 and Weakness Protection while swords live), Ironthorn +
  // Freeze, Ballad of Formation Breaker blast, Verging Edge/Qi Advance charge -> Cascading
  // Laceration (625% base / 400% Complete); all swords destroyed -> lose 10% Max HP (cannot kill,
  // min 1). Complete: Rapturous Wind grants Chilling Light (+10% DMG per stack to Yanqing and
  // swords), Qi Converge locks on and after 2 turns Aethereal Dreamflux (300% + 300% per Flying
  // Sword, then removes all Flying Swords).
  'Cloud Knight Lieutenant: Yanqing': yanqingBoss('base'),
  'Cloud Knight Lieutenant: Yanqing (Complete)': yanqingBoss('complete'),
  // Cocolia (base / Complete / Illusion): Chill, Omen Ice Edges, Hoarfrost Freeze, Wrath +DMG
  // then Punishment AoE; Complete/Illusion add Reverberating Ice (removes primary Freeze and
  // repeats on primary per Frozen adjacent target) and Intensifying Cold +10% DMG per Frozen;
  // Complete uses 225%/3.75/112.5% values, Illusion summons Ice Edge (Illusion).
  'Cocolia': cocoliaBossBehavior('base'),
  'Cocolia (Complete)': cocoliaBossBehavior('complete'),
  'Cocolia (Illusion)': cocoliaBossBehavior('illusion'),
  // Cocolia, Mother of Deception (Boss, Ice/Imaginary): Bone-Shattering Cold single 350%; Harbinger
  // of Annihilation locks on one target and the next action uses Soulrend Coldstream (650% + Freeze);
  // Genesis Chord single Imaginary 300% + Imprisonment; The Creation's Prelude enters Charging and the
  // next action uses Last Choir of Genesis (AoE Imaginary 650%); Everwinter Reverberance AoE Ice 250%.
  // Creator's Resolve: after changing phases, SPD +40 (flat) and deals Imaginary DMG when attacking.
  // Deviation: Lance of the Eternal Freeze summon/Toughness-Protection and Blizzardous Crisis not modelled;
  // Creator's Resolve extra Imaginary hit uses an authored 100% ATK coefficient (raw gives no number).
  'Cocolia, Mother of Deception': {
    abilities: [
      { id: 'cocoliaM_bone', name: 'Bone-Shattering Cold', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Ice' }] },
      { id: 'cocoliaM_harbinger', name: 'Harbinger of Annihilation', targetRule: 'single', effects: [] },
      { id: 'cocoliaM_genesis', name: 'Genesis Chord', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', chance: 1.0, turns: 1 }] },
      { id: 'cocoliaM_prelude', name: "The Creation's Prelude", targetRule: 'self', effects: [] },
      { id: 'cocoliaM_reverb', name: 'Everwinter Reverberance', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] },
      { id: 'cocoliaM_lance', name: 'Heartless Annihilator Call', targetRule: 'self', effects: [{ op: 'summon', names: ['Lance of the Eternal Freeze (1)'], count: 1 }, { op: 'summon', names: ['Lance of the Eternal Freeze (2)'], count: 1 }] },
      { id: 'cocoliaM_soulrend', name: 'Soulrend Coldstream', targetRule: 'single', effects: [{ op: 'attack', mult: 6.5, elem: 'Ice' }, { op: 'control', kind: 'Freeze', chance: 1.0, turns: 1, mult: 1.0 }] },
      { id: 'cocoliaM_choir', name: 'Last Choir of Genesis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 6.5, elem: 'Imaginary' }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.cocoliaMForce as string | undefined
        if (forced) { r.cocoliaMForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const seq = ['cocoliaM_prelude', 'cocoliaM_harbinger', 'cocoliaM_genesis', 'cocoliaM_bone', 'cocoliaM_reverb', 'cocoliaM_lance']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onTurnStart(sim, self) {
        const r = sim.rt(self) as Record<string, unknown>
        if (sim.mechanics.hpBar(self) >= 2 && !r.cocoliaMResolve) {
          r.cocoliaMResolve = true
          sim.addBuff(self, { id: 'creator_resolve', name: "Creator's Resolve", mods: [{ stat: 'spdFlat', value: 40 }], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Creator's Resolve — SPD +40, deals Imaginary DMG when attacking`)
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability) return
        const r = sim.rt(self) as Record<string, unknown>
        if (ability.id === 'cocoliaM_harbinger') {
          const t = targets[0]
          if (t && !t.dead) {
            sim.addBuff(t, { id: 'harbinger_lockon', name: 'Harbinger of Annihilation', mods: [], turns: 2, sourceId: self.id, debuff: true } as never)
            sim.addTargetOverride(self, t, 2)
            sim.log(`${self.name}: Harbinger of Annihilation — locked onto ${t.name}`)
          }
          r.cocoliaMForce = 'cocoliaM_soulrend'
          sim.log(`${self.name}: Harbinger of Annihilation — next action Soulrend Coldstream`)
        } else if (ability.id === 'cocoliaM_prelude') {
          sim.addBuff(self, { id: 'creation_prelude', name: "The Creation's Prelude", mods: [], turns: 1, sourceId: self.id } as never)
          r.cocoliaMForce = 'cocoliaM_choir'
          sim.log(`${self.name}: The Creation's Prelude — next action Last Choir of Genesis`)
        }
        if (!sim.hasBuff(self, 'creator_resolve')) return
        // "Deals Imaginary DMG when attacking" (phase talent). No raw coefficient; authored 100% ATK.
        for (const t of targets) {
          if (t.dead) continue
          sim.hit(self, t, { type: 'skill', mult: 1.0, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: "Creator's Resolve" })
        }
      },
    },
  },
  // Daring Diceroller (Boss, Imaginary): Heavy Stakes 350%; Distributed Investment 110%×5 (Phase 1) / ×8 (Phase 2);
  // Profit Cut 250% AoE + 10 Energy drain; Betting the Flop locks on, summons 2 All or Nothing and
  // queues Daring Wager (300% single + 50% Imprisonment 20% delay) or, if all All or Nothing are
  // defeated, activates one target's Ultimate; Go All In summons 2 All or Nothing and queues
  // Doomed to Lose (150% AoE + 25% Imprisonment) or activates all targets' Ultimates when all are
  // defeated; Call/Blind Bet summon All or Nothing at phase start and on summon deaths (field cap
  // 2 in Phase 1 / 4 in Phase 2); Points buff (allies 8/9, boss 49/99) with friendly damage
  // reduction + Toughness Protection while targets have fewer Points (authored 50%/floors).
  'Daring Diceroller': {
    abilities: [
      { id: 'dicer_heavy', name: 'Heavy Stakes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'dicer_invest', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 5, elem: 'Imaginary' }] },
      { id: 'dicer_invest_p2', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 8, elem: 'Imaginary' }] },
      { id: 'dicer_profit', name: 'Profit Cut', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'drainEnergyFlat', amount: 10 }] },
      { id: 'dicer_betting', name: 'Betting the Flop', targetRule: 'self', effects: [{ op: 'lockon' }, { op: 'summon', names: ['"All or Nothing"'], count: 2 }] },
      { id: 'dicer_goallin', name: 'Go All In', targetRule: 'self', effects: [{ op: 'summon', names: ['"All or Nothing"'], count: 2 }] },
      { id: 'dicer_call', name: 'Call', targetRule: 'self', effects: [{ op: 'summon', names: ['"All or Nothing"'], count: 2 }] },
      { id: 'dicer_daring', name: 'Daring Wager', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.0, elem: 'Imaginary' },
        { op: 'control', kind: 'Imprisonment', chance: 0.50, turns: 1, delayPct: 0.20 },
      ] },
      { id: 'dicer_doomed', name: 'Doomed to Lose', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.5, elem: 'Imaginary' },
        { op: 'control', kind: 'Imprisonment', chance: 0.25, turns: 1, delayPct: 0.20 },
      ] },
      { id: 'dicer_points', name: 'Points', targetRule: 'self', effects: [] },
      { id: 'dicer_blind', name: 'Blind Bet', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const pending = r.dicerPending as 'daring' | 'doomed' | undefined
        const aon = sim.allies(actor.side).filter(u => !u.dead && /^"All or Nothing/.test(u.name)).length
        if (pending) {
          r.dicerPending = undefined
          sim.removeBuff(actor, 'dicer_charging')
          if (aon > 0) {
            return behavior.abilities.find(a => a.id === (pending === 'daring' ? 'dicer_daring' : 'dicer_doomed'))
          }
          // All activated All or Nothing defeated: prevent the follow-up and activate Ultimates.
          const pool = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead && u.maxEnergy > 0)
          if (pending === 'daring') {
            const one = pool.length ? pool[sim.rngInt(pool.length)] : undefined
            if (one) {
              ;(sim as any).gainEnergyRaw?.(one, Math.max(0, one.maxEnergy - (one.energy ?? 0)))
              if ((one.energy ?? 0) < one.maxEnergy) (one as any).energy = one.maxEnergy
              sim.activateAllyUlt(one)
            }
            sim.log(`${actor.name}: Daring Wager prevented - one target's Ultimate activated`)
          } else {
            for (const u of pool) {
              ;(sim as any).gainEnergyRaw?.(u, Math.max(0, u.maxEnergy - (u.energy ?? 0)))
              if ((u.energy ?? 0) < u.maxEnergy) (u as any).energy = u.maxEnergy
              sim.activateAllyUlt(u)
            }
            sim.log(`${actor.name}: Doomed to Lose prevented - all targets' Ultimates activated`)
          }
        }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['dicer_betting', 'dicer_goallin', 'dicer_heavy', 'dicer_invest', 'dicer_profit', 'dicer_call']
        let nextId = seq[idx % seq.length]!
        if (nextId === 'dicer_invest' && sim.mechanics.hpBar(actor) >= 2) nextId = 'dicer_invest_p2'
        return behavior.abilities.find(a => a.id === nextId)
      },
    },
    passive: (() => {
      const AON = '"All or Nothing"'
      const phaseOf = (sim: SimApi, self: Unit): number => sim.mechanics.hpBar(self) >= 2 ? 2 : 1
      const capOf = (phase: number): number => phase === 2 ? 4 : 2
      const aonCount = (sim: SimApi, self: Unit): number =>
        sim.allies(self.side).filter(u => !u.dead && /^"All or Nothing/.test(u.name)).length
      const spawnAon = (sim: SimApi, self: Unit, n: number): void => {
        const phase = phaseOf(sim, self)
        const rt = sim.rt(self) as Record<string, unknown>
        const total = (rt.dicerSpawnTotal as number) ?? 0
        const totalCap = phase === 2 ? 11 : 6
        const remainingTotal = Math.max(0, totalCap - total)
        let room = Math.max(0, capOf(phase) - aonCount(sim, self))
        const count = Math.min(n, room, remainingTotal)
        for (let i = 0; i < count; i++) {
          const name = (phase === 2 && sim.rng() < 0.5) ? '"All or Nothing: Double Fortune"' : AON
          const spec = enemyAtLevel(name, self.base.level, 1)
          if (!spec) break
          const u = sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
          sim.addBuff(u, { id: 'dicer_summon_points', name: 'Points', mods: [], turns: Infinity, stacks: phase === 2 ? 9 : 8, maxStacks: 999, sourceId: self.id })
        }
        rt.dicerSpawnTotal = total + count
        room = 0
        void room
      }
      const pointsOf = (u: Unit): number => (u.buffs.find(b => b.id === 'dicer_points_buff')?.stacks ?? 0)
      const syncGuard = (sim: SimApi, self: Unit): void => {
        const allyPoints = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).reduce((m, u) => Math.max(m, pointsOf(u)), 0)
        const bossPoints = pointsOf(self)
        sim.removeBuff(self, 'dicer_points_guard')
        sim.removeBuff(self, 'dicer_points_vuln')
        if (bossPoints > allyPoints) {
          sim.addBuff(self, { id: 'dicer_points_guard', name: 'House Advantage', mods: [{ stat: 'mitigation', value: 0.95 }], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        } else {
          sim.addBuff(self, { id: 'dicer_points_vuln', name: 'House Advantage Lost', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: Infinity, sourceId: self.id, debuff: true } as never)
        }
      }
      const setPoints = (sim: SimApi, self: Unit, phase: number): void => {
        const bossStacks = phase === 2 ? 99 : 49
        const allyStacks = phase === 2 ? 9 : 8
        const set = (u: Unit, stacks: number, ownerId: string): void => {
          for (let i = 0; i < 200; i++) sim.removeBuff(u, 'dicer_points_buff')
          sim.addBuff(u, { id: 'dicer_points_buff', name: 'Points', mods: [], turns: Infinity, stacks, maxStacks: 999, sourceId: ownerId } as never)
        }
        set(self, bossStacks, self.id)
        for (const u of sim.allies('ally')) if (u.kind === 'char' && !u.dead) set(u, allyStacks, self.id)
        syncGuard(sim, self)
        sim.log(`${self.name}: Points - boss ${bossStacks}, targets ${allyStacks}`)
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.dicerPending = undefined
          rt.dicerPhase = 1
          setPoints(sim, self, 1)
          spawnAon(sim, self, 2)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          const phase = phaseOf(sim, self)
          if (Number(rt.dicerPhase ?? 1) !== phase) {
            rt.dicerPhase = phase
            if (phase === 2 && !rt.dicerHpBoosted) {
              rt.dicerHpBoosted = true
              const add = Math.floor(self.maxHp * 0.10)
              self.maxHp += add
              self.base.hp += add
              self.hp += add
              sim.log(`${self.name}: Phase 2 Max HP +10% (${self.maxHp})`)
            }
            setPoints(sim, self, phase)
            spawnAon(sim, self, capOf(phase))
          }
          syncGuard(sim, self)
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          if (ability.id === 'dicer_profit' && phaseOf(sim, self) >= 2) {
            for (const u of sim.allies('ally')) {
              if (u.kind !== 'char' || u.dead) continue
              const b = u.buffs.find(x => x.id === 'dicer_points_buff')
              if (b) b.stacks = Math.max(0, (b.stacks ?? 0) - 1)
            }
            sim.log(`${self.name}: Profit Cut reduces Gambler Points`)
          }
          if (ability.id === 'dicer_betting') {
            rt.dicerPending = 'daring'
            sim.addBuff(self, { id: 'dicer_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
            sim.log(`${self.name}: Betting the Flop - Charging (next turn Daring Wager; defeat All or Nothing to prevent)`)
          } else if (ability.id === 'dicer_goallin') {
            rt.dicerPending = 'doomed'
            sim.addBuff(self, { id: 'dicer_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
            sim.log(`${self.name}: Go All In - Charging (next action Doomed to Lose; defeat All or Nothing to prevent)`)
          } else if (ability.id === 'dicer_daring' || ability.id === 'dicer_doomed') {
            sim.removeBuff(self, 'dicer_charging')
          }
          syncGuard(sim, self)
        },
        onAllyDeath(sim: SimApi, self: Unit, dead: Unit) {
          if (!/^"All or Nothing/.test(dead.name)) return
          const deadPoints = (dead.buffs.find(b => b.id === 'dicer_summon_points')?.stacks ?? 0)
          const double = dead.name.includes('Double Fortune')
          for (const u of sim.allies('ally')) {
            if (u.kind !== 'char' || u.dead) continue
            const b = u.buffs.find(x => x.id === 'dicer_points_buff')
            if (!b) continue
            b.stacks = double ? (b.stacks ?? 0) * 2 : (b.stacks ?? 0) + deadPoints
          }
          spawnAon(sim, self, 1)
          syncGuard(sim, self)
          sim.log(`${self.name}: Blind Bet — defeated ${dead.name}, summons replacement`)
        },
      }
    })(),
  },
  // Decimator, Karma of Daythunder, Eye of Twilight (Boss, Lightning): Eye of Terror charges then
  // uses Unmaking Ashes: Godsfall (absent → authored AoE Lightning 300%); Extinguishment of the
  // Savaged Star reinstates (dispels CC / advances) its allies; Black Tide inflicts Rot. Modelled as
  // an ally Action Advance and a Rot marker debuff. Deviation: Remnants (shared HP with Languid
  // Ethmoid Bone / Dried Lacrimal Bone), the Black Tide Action-Order entity and Tides Below's sync
  // rate are not modelled.
  // Decimator, Karma of Daythunder, Eye of Twilight (data/md): Ashes to the Distant Shore single
  // + Rot + reinstates Languid Ethmoid Bone; Extinguishment of the Savaged Star AoE (distributed)
  // + reinstates Dried Lacrimal Bone; Eye of Terror charges then Unmaking Ashes: Godsfall AoE and
  // reinstates both bones; Black Tide inflicts Rot on all targets. Remnants: damage to either
  // Bone is mirrored to Decimator (handled by their hooks where modelled).
  'Decimator, Karma of Daythunder, Eye of Twilight': {
    abilities: [
      { id: 'decimator_ashes', name: 'Ashes to the Distant Shore', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.8, elem: 'Imaginary' },
        { op: 'debuff', chance: 1.0, buff: { id: 'rot', name: 'Rot', mods: [], turns: 2 } },
      ] },
      { id: 'decimator_extinguish', name: 'Extinguishment of the Savaged Star', targetRule: 'aoe', effects: [
        { op: 'distribute', mult: 2.4, elem: 'Imaginary' },
      ] },
      { id: 'decimator_eye', name: 'Eye of Terror', targetRule: 'self', cast: 1, effects: [] },
      { id: 'decimator_godsfall', name: 'Unmaking Ashes: Godsfall', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.0, elem: 'Imaginary' },
      ] },
      { id: 'decimator_blacktide', name: 'Black Tide', targetRule: 'aoe', effects: [
        { op: 'debuff', chance: 1.0, buff: { id: 'rot', name: 'Rot', mods: [], turns: 2 } },
      ] },
      { id: 'decimator_remnants', name: 'Remnants', targetRule: 'self', effects: [] },
      { id: 'decimator_tides', name: 'Tides Below', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['decimator_ashes', 'decimator_extinguish', 'decimator_eye', 'decimator_godsfall', 'decimator_blacktide']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        const id = ability?.id
        const reinstate = (names: string[]) => {
          for (const name of names) {
            const bone = sim.allies(self.side).find(u => !u.dead && u.name.startsWith(name))
            if (bone) {
              if (bone.hp < bone.maxHp) sim.heal(bone, bone.maxHp - bone.hp, self)
              sim.log(`${self.name}: reinforces ${bone.name}`)
              continue
            }
            const spec = enemyAtLevel(name, self.base.level, 1)
            if (!spec) continue
            sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
          }
        }
        if (id === 'decimator_ashes') { reinstate(['Languid Ethmoid Bone']); return }
        if (id === 'decimator_extinguish') { reinstate(['Dried Lacrimal Bone']); return }
        if (id === 'decimator_eye' || id === 'decimator_godsfall') reinstate(['Languid Ethmoid Bone', 'Dried Lacrimal Bone'])
      },
    },
  },
  // Doomsday Beast (Boss, Imaginary/Quantum): Total Annihilation single 480%; Engine Boost grants
  // +60% ATK to its allies (except itself) for 2 turns; Cataclysm Precursor charges then releases
  // Impending Doom (absent → authored AoE Imaginary 400%); Calamity Tear AoE 135%; Tough Cuts AoE
  // 150% + Imprisonment. Deviation: Leviathan's Vestige Valor (untargetable until Antimatter Engine /
  // Disaster's Right Hand / Dawn's Left Hand are destroyed), the targeted Void Fission / Calamity
  // Strike supports and the Toughness restores are not modelled.
  'Doomsday Beast': {
    abilities: [
      { id: 'doomsday_leviathan', name: "Leviathan's Vestige Valor", targetRule: 'self', effects: [] },
    ],
    ai: new PatternAI(['doomsday_leviathan']),
    // "Leviathan's Vestige Valor": untargetable while its Antimatter Engine / Disaster's Right Hand /
    // Dawn's Left Hand bodies are on the field. If none are present the boss is targetable.
    passive: {
      onSpawn(sim, self) {
        // Spawn core bodies when encounter starts without them.
        if (!doomsdayBodies(sim, self).length) {
          for (const name of ['Antimatter Engine', "Dawn's Left Hand", "Disaster's Right Hand"]) {
            const spec = enemyAtLevel(name, self.base.level, 1)
            if (!spec) continue
            sim.mechanics.spawnSummon(self, { ...spec, name: spec.name, wave: (self as any).wave ?? 1, rank: spec.rank })
          }
        }
        if (doomsdayBodies(sim, self).length) {
          self.untargetable = true
          sim.log(`${self.name}: Leviathan's Vestige Valor — untargetable until its bodies are destroyed`)
        }
      },
      onBattleStart(sim, self) {
        if (doomsdayBodies(sim, self).length) self.untargetable = true
      },
      onAllyDeath(sim, self) {
        if (doomsdayBodies(sim, self).length) return
        if (!self.untargetable && sim.hasBuff(self, 'doomsday_exposed')) return
        self.untargetable = false
        // Raw: after bodies destroyed, targetable, 900% vulnerability, no toughness (not Weakness Broken).
        self.toughness = 0
        self.maxToughness = 0
        self.broken = false
        if (!sim.hasBuff(self, 'doomsday_exposed')) {
          sim.addBuff(self, { id: 'doomsday_exposed', name: 'Core Exposed', mods: [{ stat: 'vulnAll', value: 9.0 }], turns: Infinity, debuff: true, sourceId: self.id })
        }
        sim.log(`${self.name}: Leviathan's Vestige Valor removed — targetable and vulnerable (900% Vulnerability)`)
      },
      onTurnStart(sim, self) {
        const bodies = doomsdayBodies(sim, self)
        if (bodies.length) {
          if (!self.untargetable) {
            self.untargetable = true
            sim.log(`${self.name}: Leviathan's Vestige Valor — untargetable until its bodies are destroyed`)
          }
          return
        }
        if (!self.untargetable && sim.hasBuff(self, 'doomsday_exposed')) return
        self.untargetable = false
        // Raw: after bodies destroyed, targetable, 900% vulnerability, no toughness (not Weakness Broken).
        self.toughness = 0
        self.maxToughness = 0
        self.broken = false
        if (!sim.hasBuff(self, 'doomsday_exposed')) {
          sim.addBuff(self, { id: 'doomsday_exposed', name: 'Core Exposed', mods: [{ stat: 'vulnAll', value: 9.0 }], turns: Infinity, debuff: true, sourceId: self.id })
        }
        sim.log(`${self.name}: Leviathan's Vestige Valor removed — targetable and vulnerable (900% Vulnerability)`)
      },
    },
  },
  // First Genius, Entelechy, Zandar (Boss, Quantum): Celestial Displacement Theory blast 200%; DEL
  // Invasion_Variable blast 250%/200%; Origination && Destruction AoE 300% (2 targets); Antinomy of
  // Erudition single 200% + Antinomy mark; Imaginary Geometric Inference Method bounce 48%×10.
  // Deviation: the Evolution/Disputation mode machine (Mythos Axiom / Logos ALG), the Mythical Life
  // Evolution System / Titankin / Black Tide Creature summons, Stormride, Corporeal Formula and the
  // advance/control-dispel riders beyond Antinomy of Erudition and Origination && Destruction are not modelled.
  // First Genius, Entelechy, Zandar (data/md): Evolution Mode: odd turns Celestial Displacement
  // (blast) -> Potential Realization Conjecture (buff + immediate action); even turns Imaginary
  // Geometric Inference (bounce x10) -> Antinomy of Erudition (single + Antinomy + advance).
  // Disputation/Demonstration Mode (HP <= 50%): T1 Potential Realization -> FORMAT bounce x10;
  // T2 Celestial Displacement -> Inference; T3 Celestial Displacement -> Potential Realization.
  // Query: Prime Mover's Outcome distributes 1800% ATK over all targets + Entanglement.
  'First Genius, Entelechy, Zandar': {
    abilities: [
      { id: 'zandar_celestial', name: 'Celestial Displacement Theory', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 2.0, elem: 'Quantum' }] },
      { id: 'zandar_antinomy', name: 'Antinomy of Erudition', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.0, elem: 'Quantum' },
        { op: 'debuff', chance: 1.0, buff: { id: 'antinomy', name: 'Antinomy', mods: [], turns: 2 } },
        { op: 'advance', to: 'targets', pct: 1.0 },
      ] },
      { id: 'zandar_realization', name: 'Potential Realization Conjecture', targetRule: 'single', effects: [
        { op: 'buff', to: 'targets', buff: { id: 'potential_realization', name: 'Potential Realization', mods: [{ stat: 'dmgAll', value: 0.30 }], turns: 2 } },
        { op: 'advance', to: 'targets', pct: 1.0 },
      ] },
      { id: 'zandar_inference', name: 'Imaginary Geometric Inference Method', targetRule: 'random', effects: [{ op: 'bounce', mult: 0.48, hits: 10, elem: 'Quantum' }] },
      { id: 'zandar_proof', name: 'SET Proof_Method=Black_Tide', targetRule: 'self', effects: [] },
      { id: 'zandar_del', name: 'DEL Invasion_Variable', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.0, elem: 'Quantum' }] },
      { id: 'zandar_defrag', name: 'DEFRAG Life_Optimization', targetRule: 'self', effects: [] },
      { id: 'zandar_origination', name: 'Origination && Destruction', targetRule: 'random', effects: [] },
      { id: 'zandar_format', name: 'FORMAT Malfunction_Zone', targetRule: 'random', effects: [{ op: 'bounce', mult: 0.60, hits: 10, elem: 'Quantum' }] },
      { id: 'zandar_query', name: "Query: Prime Mover's Outcome", targetRule: 'self', effects: [] },
      { id: 'zandar_mythos', name: 'Mythos Axiom', targetRule: 'self', effects: [] },
      { id: 'zandar_logos', name: 'Logos ALG', targetRule: 'self', effects: [] },
      { id: 'zandar_corporeal', name: 'Corporeal Formula', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const force = r.zandarForce as string | undefined
        if (force) { r.zandarForce = undefined; return behavior.abilities.find(a => a.id === force) }
        const mode = (r.zandarMode as string | undefined) ?? 'evolution'
        const seq = mode === 'disputation'
          ? ['zandar_defrag', 'zandar_del', 'zandar_origination', 'zandar_format']
          : ['zandar_celestial', 'zandar_realization', 'zandar_inference', 'zandar_antinomy']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.zandarMode = 'evolution'
        rt.zandarActions = 0
        rt.zandarDefragDone = false
        rt.zandarEnhancements = 0
        rt.zandarAntinomyEnergy = {}
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const map = (rt.zandarAntinomyEnergy as Record<string, number> | undefined) ?? {}
        for (const id of Object.keys(map)) {
          const u = sim.units().find(x => x.id === id)
          if (!u || u.dead || !u.buffs.some(b => b.id === 'antinomy')) {
            if (u && !u.dead && u.maxEnergy > 0) {
              u.energy = Math.min(u.maxEnergy, Math.max(u.energy, map[id] ?? u.energy))
              sim.log(`${u.name}: Antinomy ended without Ultimate — Energy restored`)
            }
            delete map[id]
          }
        }
        rt.zandarAntinomyEnergy = map
      },
      onPlayerAbility(sim, _self, actor, kind) {
        if (kind !== 'ult' || actor.side !== 'ally' || !actor.buffs.some(b => b.id === 'antinomy')) return
        sim.removeBuff(actor, 'antinomy')
        let loss = Math.min(Math.floor(actor.maxHp * 0.5), Math.max(0, actor.hp - 1))
        for (const b of actor.buffs) {
          if (loss <= 0) break
          if ((b.shield ?? 0) > 0) {
            const abs = Math.min(b.shield!, loss)
            b.shield = b.shield! - abs
            loss -= abs
          }
        }
        if (loss > 0) sim.hpDamage(actor, loss, 'true', { floor: 0 })
        sim.log(`${actor.name}: Antinomy — Ultimate consumes ${Math.floor(actor.maxHp * 0.5)} HP (non-fatal)`)
      },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        const dispelControl = (t: Unit): void => {
          sim.removeDots(t, d => d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement')
          for (const b of [...t.buffs]) {
            if (!b.debuff) continue
            const n = `${b.id} ${b.name}`.toLowerCase()
            if (/freeze|imprison|entangle|outrage|domin|control|fear|sleep|stun|confine|crowd/.test(n)) sim.removeBuff(t, b.id)
          }
        }
        if (ability.id === 'zandar_antinomy') {
          const map = (rt.zandarAntinomyEnergy as Record<string, number> | undefined) ?? {}
          for (const t of targets) {
            if (t.side !== 'ally' || t.dead) continue
            dispelControl(t)
            if (!t.buffs.some(b => b.id === 'antinomy')) continue
            if (t.maxEnergy > 0 && map[t.id] === undefined) {
              map[t.id] = t.energy
              t.energy = t.maxEnergy
            }
          }
          rt.zandarAntinomyEnergy = map
        }
        if (ability.id === 'zandar_origination') {
          const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          const remaining = [...pool]
          const picked: Unit[] = []
          for (let i = 0; i < 2 && remaining.length; i++) picked.push(remaining.splice(sim.rngInt(remaining.length), 1)[0]!)
          const map = (rt.zandarAntinomyEnergy as Record<string, number> | undefined) ?? {}
          for (const t of picked) {
            sim.hit(self, t, { type: 'skill', mult: 3.0, elem: 'Quantum', label: 'Origination && Destruction' })
            if (t.dead) continue
            dispelControl(t)
            sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'antinomy', name: 'Antinomy', mods: [], turns: 2, sourceId: self.id, debuff: true }), 'Antinomy')
            sim.advance(t, 1.0)
            if (t.maxEnergy > 0 && map[t.id] === undefined && t.buffs.some(b => b.id === 'antinomy')) {
              map[t.id] = t.energy
              t.energy = t.maxEnergy
            }
          }
          rt.zandarAntinomyEnergy = map
        }
        const switchMode = (to: 'evolution' | 'disputation'): void => {
          if (rt.zandarMode === to) return
          rt.zandarMode = to
          rt.patternIndex = 0
          rt.zandarActions = 0
          rt.zandarDefragDone = false
          sim.addBuff(self, { id: 'corporeal_formula', name: 'Corporeal Formula', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          if (to === 'disputation') {
            for (const u of sim.allies(self.side)) {
              if (!u.dead && u.name.startsWith('Furiae Warrior')) sim.unregisterUnit(u.id)
            }
            const spawn = (name: string): void => {
              const spec = enemyAtLevel(name, self.base.level, 1)
              if (!spec) return
              const u = sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
              u.hp = Math.max(1, Math.floor(u.maxHp * 0.60))
            }
            for (let i = 0; i < 3; i++) spawn('Tide-Eroded Blade')
            spawn("Black Tide's Corroded Axe")
            sim.log(`${self.name}: SET Proof_Method=Black_Tide — Disputation Mode`)
          } else {
            for (const u of sim.allies(self.side)) {
              if (u.dead) continue
              if (u.name.startsWith('Tide-Eroded Blade') || u.name.startsWith("Black Tide's Corroded Axe")) sim.unregisterUnit(u.id)
            }
            sim.log(`${self.name}: Query — returns to Evolution Mode`)
          }
        }
        if (ability.id === 'zandar_proof') { switchMode('disputation'); return }
        if (ability.id === 'zandar_defrag') {
          if (rt.zandarMode === 'disputation' && rt.zandarDefragDone !== true) {
            rt.zandarDefragDone = true
            for (const a of sim.allies(self.side)) {
              if (a.dead || a.id === self.id) continue
              sim.addBuff(a, { id: 'stormride', name: 'Stormride', mods: [], turns: Infinity, sourceId: self.id })
              sim.addBuff(a, { id: 'retribution_law', name: "Retribution of 'Law'", mods: [], turns: Infinity, sourceId: self.id })
            }
            sim.log(`${self.name}: DEFRAG Life_Optimization — allies gain Stormride and Retribution of Law`)
          }
          return
        }
        if (ability.id === 'zandar_query') {
          const targets = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          if (targets.length) {
            const per = 18.0 / targets.length
            const entangleChance = Math.min(1, 0.5 + 0.1 * ((rt.zandarEnhancements as number) ?? 0))
            for (const t of targets) {
              sim.hit(self, t, { type: 'skill', mult: per, elem: 'Quantum', label: "Query: Prime Mover's Outcome" })
              if (!t.dead && sim.rng() < entangleChance) {
                sim.applyOrRefreshDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: 0, sourceUnit: self })
              }
            }
          }
          switchMode('evolution')
          return
        }
        const actions = (((rt.zandarActions as number) ?? 0) + 1)
        rt.zandarActions = actions
        if (rt.zandarMode === 'evolution' && actions >= 4 && rt.zandarForce === undefined) {
          rt.zandarForce = 'zandar_proof'
          rt.zandarActions = 0
        } else if (rt.zandarMode === 'disputation' && actions >= 4) {
          rt.zandarForce = 'zandar_query'
          rt.zandarActions = 0
        }
      },
    },
  },
  // Flame Reaver of Doomsday Led Astray (Boss, Physical): Demise's Storm blast 300%/100%; Fading
  // Fate 200% AoE + 60% reduced-HP Corrosion; Roads Mingled marks Long-Shattered Vessels for Mutual
  // Sacrifice and queues Underworld's Grief (300% AoE, absorbs vessels: +5% heal and +1 Calamity
  // Power each); Dying Sobs/Silent Sorrow charge (+6/+8 Calamity Power, summon vessels, 80% next
  // action delay, every third vessel is a 30%-HP Complete Vessel), then But Suffering is Essential
  // (200% + 2 instances of 20% per Calamity Power) or Cry Not For The Discarded (250% + 1 instance
  // of 40% per stack), both clear stacks and delay 50%. Shackle Shatter enters on first Weakness
  // Break: dispels CC, summons 4 Shackled vessels, immediate action; vessel deaths cost 0.3% Max HP
  // + 75 Toughness (and in Shackle Shatter resummon + 32 Toughness); talents are named handles.
  'Flame Reaver of Doomsday Led Astray': {
    abilities: [
      { id: 'reaverA_storm', name: "Demise's Storm", targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 1.0, elem: 'Physical' }, { op: 'summon', names: ['Long-Shattered Vessel'], count: 2 }] },
      { id: 'reaverA_fading', name: 'Fading Fate', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Physical' }, { op: 'corrosion', to: 'all', hpRatio: 0.6 }, { op: 'summon', names: ['Long-Shattered Vessel'], count: 2 }] },
      { id: 'reaverA_roads', name: 'Roads Mingled', targetRule: 'self', effects: [] },
      { id: 'reaverA_grief', name: "Underworld's Grief", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverA_dying', name: 'Dying Sobs', targetRule: 'self', effects: [] },
      { id: 'reaverA_silent', name: 'Silent Sorrow', targetRule: 'self', effects: [] },
      { id: 'reaverA_essential', name: 'But Suffering is Essential', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Physical' }] },
      { id: 'reaverA_cry', name: 'Cry Not For The Discarded', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Physical' }] },
      { id: 'reaverA_plummet', name: 'Plummeting Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverA_shackle', name: 'Shackle Shatter', targetRule: 'self', effects: [] },
      { id: 'reaverA_pain', name: 'Pain of Parting', targetRule: 'self', effects: [] },
      { id: 'reaverA_lost', name: 'Lost Sacrifice', targetRule: 'self', effects: [] },
      { id: 'reaverA_resurrection', name: "Calamity's Resurrection", targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.reaverForce as string | undefined
        if (forced) { r.reaverForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['reaverA_storm', 'reaverA_fading', 'reaverA_roads', 'reaverA_plummet', 'reaverA_shackle']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const vesselList = (sim: SimApi, self: Unit): Unit[] =>
        sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Long-Shattered Vessel'))
      const spawnVessel = (sim: SimApi, self: Unit, shackled = false): Unit | undefined => {
        const rt = sim.rt(self) as Record<string, unknown>
        const seq = Number(rt.reaverVesselSeq ?? 0) + 1
        rt.reaverVesselSeq = seq
        const spec = enemyAtLevel('Long-Shattered Vessel', self.base.level, 1)
        if (!spec) return undefined
        const complete = seq % 3 === 0
        const hp = complete ? Math.max(1, Math.floor(spec.hp * 0.30)) : spec.hp
        const u = sim.mechanics.spawnSummon(self, {
          ...spec, name: `Long-Shattered Vessel${seq}`, hp,
          weaknesses: spec.weaknesses?.length ? spec.weaknesses : [...self.weaknesses],
          wave: (self as Unit & { wave?: number }).wave ?? 1,
        })
        if (complete) {
          sim.addBuff(u, { id: 'complete_vessel', name: 'Complete Vessel', mods: [], turns: Infinity, sourceId: self.id })
          const list = (rt.reaverCompleteIds as string[] | undefined) ?? []
          list.push(u.id)
          rt.reaverCompleteIds = list
        }
        if (shackled) sim.addBuff(u, { id: 'shackled', name: 'Shackled', mods: [], turns: Infinity, sourceId: self.id })
        return u
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.reaverCalamity = 0
          rt.reaverVesselSeq = 0
          rt.reaverShackle = false
          rt.reaverForce = undefined
          rt.reaverCompleteIds = []
          sim.log(`${self.name}: Pain of Parting / Lost Sacrifice / Calamity's Resurrection armed`)
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          const power = (): number => Number(rt.reaverCalamity ?? 0)
          if (ability.id === 'reaverA_dying' || ability.id === 'reaverA_silent') {
            const gain = ability.id === 'reaverA_dying' ? 6 : 8
            rt.reaverCalamity = power() + gain
            for (let i = 0; i < 2; i++) spawnVessel(sim, self)
            sim.delay(self, 0.80)
            rt.reaverForce = ability.id === 'reaverA_dying' ? 'reaverA_essential' : 'reaverA_cry'
            sim.log(`${self.name}: ${ability.name} — Calamity Power ${rt.reaverCalamity}, 2 Long-Shattered Vessels, next action delayed 80%`)
            return
          }
          if (ability.id === 'reaverA_shackle') {
            for (let i = 0; i < 4; i++) spawnVessel(sim, self, true)
            sim.addBuff(self, { id: 'shackle_shatter_state', name: 'Shackle Shatter', mods: [], turns: Infinity, sourceId: self.id })
            sim.log(`${self.name}: Shackle Shatter — summons 4 Shackled Long-Shattered Vessels`)
            return
          }
          if (ability.id === 'reaverA_roads') {
            for (const v of vesselList(sim, self)) sim.addBuff(v, { id: 'mutual_sacrifice', name: 'Mutual Sacrifice', mods: [], turns: Infinity, sourceId: self.id })
            for (let i = 0; i < 2; i++) spawnVessel(sim, self)
            rt.reaverForce = 'reaverA_grief'
            sim.log(`${self.name}: Roads Mingled — vessels enter Mutual Sacrifice; Underworld's Grief next`)
            return
          }
          if (ability.id === 'reaverA_grief') {
            const vs = vesselList(sim, self)
            for (const v of vs) {
              sim.unregisterUnit(v.id, { absorbed: true })
              sim.heal(self, Math.max(1, Math.floor(self.maxHp * 0.05)), self)
            }
            rt.reaverCalamity = power() + vs.length
            sim.log(`${self.name}: Underworld's Grief — absorbs ${vs.length} vessel(s), +${vs.length} Calamity Power`)
            return
          }
          if (ability.id === 'reaverA_essential' || ability.id === 'reaverA_cry') {
            const stacks = power()
            const essential = ability.id === 'reaverA_essential'
            const hits = essential ? stacks * 2 : stacks
            for (let i = 0; i < hits; i++) {
              sim.hitAoe(self, { type: 'skill', mult: essential ? 0.20 : 0.40, elem: 'Physical', canCrit: false, toughDmg: 0, label: ability.name })
            }
            rt.reaverCalamity = 0
            sim.delay(self, 0.50)
            sim.log(`${self.name}: ${ability.name} consumes ${stacks} Calamity Power; ${hits} extra hits, next action delayed 50%`)
          }
        },
        onAllyDeath(sim: SimApi, self: Unit, dead: Unit) {
          if (!dead.name.startsWith('Long-Shattered Vessel')) return
          const rt = sim.rt(self) as Record<string, unknown>
          const complete = ((rt.reaverCompleteIds as string[] | undefined) ?? []).includes(dead.id)
          sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.003)), 'true', { floor: 0 })
          sim.applyFixedToughness(dead, self, 'Physical', 75)
          if (rt.reaverShackle === true && !complete) {
            spawnVessel(sim, self, true)
            sim.applyFixedToughness(dead, self, 'Physical', 32)
            sim.log(`${self.name}: Lost Sacrifice — vessel resummoned, -32 Toughness`)
          }
          sim.log(`${self.name}: Pain of Parting — vessel defeated, 0.3% Max HP and -75 Toughness`)
        },
        onBreak(sim: SimApi, self: Unit, elem: Elem) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (rt.reaverShackle === true) return
          rt.reaverShackle = true
          while (sim.dispel(self)) { /* dispel all control debuffs */ }
          sim.removeBuff(self, 'reaverA_control')
          if (!sim.hasBuff(self, 'shackle_shatter_state')) sim.addBuff(self, { id: 'shackle_shatter_state', name: 'Shackle Shatter', mods: [], turns: Infinity, sourceId: self.id })
          for (let i = 0; i < 4; i++) spawnVessel(sim, self, true)
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: Calamity's Resurrection — dispelled CC, Shackle Shatter, 4 Shackled vessels, immediate action`)
          void elem
        },
      }
    })(),
  },
  // Flame Reaver of the Deepest Dark (data/md): Demise's Storm blast 400%/200%; Fading Fate AoE
  // 300% (+Corrosion); Roads Mingled -> Underworld's Grief (absorbs Long-Shattered Vessel to heal
  // and gain Calamity Power); Silent Sorrow charge -> Cry Not For The Discarded (AoE 300% +
  // 160% hits per Calamity Power stack); But Suffering is Essential (100% hits, 2 per stack);
  // Resolute Farewell: 8 stacks DMG reduction (5% each), -1 per Vessel defeated; Pain of Parting:
  // Demise's Storm / Fading Fate summon 2 Long-Shattered Vessels.
  'Flame Reaver of the Deepest Dark': {
    abilities: [
      { id: 'reaverB_storm', name: "Demise's Storm", targetRule: 'blast', effects: [{ op: 'blast', mult: 4.0, adjMult: 2.0, elem: 'Physical' }] },
      { id: 'reaverB_fading', name: 'Fading Fate', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverB_roads', name: 'Roads Mingled', targetRule: 'self', effects: [] },
      { id: 'reaverB_grief', name: "Underworld's Grief", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverB_silent', name: 'Silent Sorrow', targetRule: 'self', cast: 1, effects: [] },
      { id: 'reaverB_cry', name: 'Cry Not For The Discarded', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverB_essential', name: 'But Suffering is Essential', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.0, elem: 'Physical' }] },
      { id: 'reaverB_pain', name: 'Pain of Parting', targetRule: 'self', effects: [] },
      { id: 'reaverB_lost', name: 'Lost Sacrifice', targetRule: 'self', effects: [] },
      { id: 'reaverB_farewell', name: 'Resolute Farewell', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['reaverB_roads', 'reaverB_storm', 'reaverB_grief', 'reaverB_fading', 'reaverB_silent', 'reaverB_cry', 'reaverB_essential']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'resolute_farewell', name: 'Resolute Farewell', mods: [{ stat: 'mitigation', value: 0.05 }], turns: Infinity, stacks: 8, maxStacks: 8, sourceId: self.id })
        sim.rt(self).calamityPower = 0
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith('Long-Shattered Vessel')) return
        const b = self.buffs.find(x => x.id === 'resolute_farewell')
        if (b) {
          b.stacks = Math.max(0, (b.stacks ?? 1) - 1)
          if ((b.stacks ?? 0) <= 0) sim.removeBuff(self, 'resolute_farewell')
        }
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        const vessels = () => sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Long-Shattered Vessel'))
        if (ability.id === 'reaverB_storm' || ability.id === 'reaverB_fading') {
          // Pain of Parting: consumes HP and summons 2 Long-Shattered Vessels.
          const count = Math.min(2, Math.max(0, 5 - sim.allies(self.side).filter(u => !u.dead).length))
          if (count > 0) {
            sim.hpChange(self, -Math.max(1, Math.floor(self.hp * 0.02 * count)), 'cost')
            for (let i = 0; i < count; i++) {
              const spec = enemyAtLevel('Long-Shattered Vessel', self.base.level, 1)
              if (!spec) continue
              const nm = `Long-Shattered Vessel${i + 1}`
              sim.mechanics.spawnSummon(self, { ...spec, name: nm, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
            }
          }
        }
        if (ability.id === 'reaverB_grief') {
          const vs = vessels()
          if (vs.length) {
            for (const v of vs) sim.hpDamage(v, v.hp, 'true', { floor: 0 })
            sim.heal(self, Math.round(self.maxHp * 0.05 * vs.length), self)
            rt.calamityPower = ((rt.calamityPower as number) ?? 0) + vs.length
          }
        }
        if (ability.id === 'reaverB_silent') {
          rt.calamityPower = Math.max(((rt.calamityPower as number) ?? 0), 8)
          // Lost Sacrifice: consumes 5% current HP per vessel and summons up to 4 Long-Shattered Vessels.
          const room = Math.max(0, 5 - sim.allies(self.side).filter(u => !u.dead).length)
          const count = Math.min(4, room)
          if (count > 0) {
            sim.hpChange(self, -Math.max(1, Math.floor(self.hp * 0.05 * count)), 'cost')
            for (let i = 0; i < count; i++) {
              const spec = enemyAtLevel('Long-Shattered Vessel', self.base.level, 1)
              if (!spec) continue
              const nm = `Long-Shattered Vessel${((rt.reaverVesselSeq as number) ?? 0) + 1}`
              rt.reaverVesselSeq = ((rt.reaverVesselSeq as number) ?? 0) + 1
              sim.mechanics.spawnSummon(self, { ...spec, name: nm, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
            }
          }
          sim.log(`${self.name}: Silent Sorrow — Calamity Power ${rt.calamityPower}, Lost Sacrifice summons ${count}`)
        }
        if (ability.id === 'reaverB_cry' || ability.id === 'reaverB_essential') {
          const cp = (rt.calamityPower as number) ?? 0
          rt.calamityPower = 0
          if (cp > 0) {
            const base = ability.id === 'reaverB_cry' ? 1.6 : 1.0
            const hits = cp * 2
            const targets = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
            for (let i = 0; i < hits; i++) {
              const t = targets[i % Math.max(1, targets.length)]
              if (!t) break
              sim.hit(self, t, { type: 'skill', mult: base, elem: 'Physical', label: ability.name })
            }
          }
        }
      },
    },
  },
  // Fulminating Wolflord (Boss, Lightning): Broken Blades as Fang 320%; Severed Iron as Claws
  // 240%/160%; Barrenness of Earth Gouged 220% to characters / 3000% to other enemies;
  // Decimation of Roaring Storms 260%; Lupine Chase Calls Bloody Gleam 600%; Going Solo 300% +
  // +300% DMG, +2 SP to targets, Blood Surge stacks. Sanguine Hunger Howls builds Bloodlust per
  // capable ally action (threshold 5) but Toughness is locked until Lunar Devourer; entering
  // Lunar Devourer (Surrounded by Lupine Shrieks) removes the lock, grants -60% DMG taken and
  // Irate 4 decreasing each of the boss's turns, exits at 0 and forces Lupine Chase. Pack's Edict
  // reacts to friendly deaths: 3% Max HP damage to characters, -30 Toughness, Blood Surge stack,
  // Bloodlust +1 and a Wolftrooper summon (max 2). Author deviation: Irate is decremented on the
  // boss's own turn-end rather than every target's turn-end.
  'Fulminating Wolflord': {
    abilities: [
      { id: 'wolflord_fang', name: 'Broken Blades as Fang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Lightning' }] },
      { id: 'wolflord_claws', name: 'Severed Iron as Claws', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.4, adjMult: 1.6, elem: 'Lightning' }] },
      { id: 'wolflord_barrenness', name: 'Barrenness of Earth Gouged', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.2, elem: 'Lightning' }] },
      { id: 'wolflord_decimation', name: 'Decimation of Roaring Storms', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.6, elem: 'Lightning' }] },
      { id: 'wolflord_going_solo', name: 'Going Solo', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }] },
      { id: 'wolflord_chase', name: 'Lupine Chase Calls Bloody Gleam', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Lightning' }] },
      { id: 'wolflord_hunger', name: 'Sanguine Hunger Howls', targetRule: 'self', effects: [] },
      { id: 'wolflord_shrieks', name: 'Surrounded by Lupine Shrieks', targetRule: 'self', effects: [] },
      { id: 'wolflord_edict', name: "Pack's Edict, Followed by Lightning", targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.wolflordForce as string | undefined
        if (forced) { r.wolflordForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['wolflord_decimation', 'wolflord_claws', 'wolflord_fang', 'wolflord_barrenness']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const mr = moonRage({ threshold: 5 })
      const lock = (sim: SimApi, self: Unit): void => {
        if (!sim.hasBuff(self, 'wolflord_toughness_lock')) {
          sim.addBuff(self, { id: 'wolflord_toughness_lock', name: 'Toughness Lock', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        }
      }
      const lunar = (sim: SimApi, self: Unit): boolean => sim.hasBuff(self, 'wolflord_lunar')
      const enterLunar = (sim: SimApi, self: Unit): void => {
        if (lunar(sim, self)) return
        const rt = sim.rt(self) as Record<string, unknown>
        sim.removeBuff(self, 'wolflord_toughness_lock')
        sim.addBuff(self, { id: 'wolflord_lunar', name: 'Lunar Devourer', mods: [], turns: Infinity, sourceId: self.id })
        sim.addBuff(self, { id: 'wolflord_lunar_mit', name: 'Lunar Devourer (DMG taken -60%)', mods: [{ stat: 'mitigation', value: 0.60 }], turns: Infinity, sourceId: self.id })
        rt.wolflordIrate = 4
        rt.wolflordForce = 'wolflord_going_solo'
        sim.queueEnemyExtra(self)
        sim.log(`${self.name}: enters Lunar Devourer — Toughness unlock, -60% DMG taken, Irate 4; Going Solo`)
      }
      const exitLunar = (sim: SimApi, self: Unit): void => {
        if (!lunar(sim, self)) return
        const rt = sim.rt(self) as Record<string, unknown>
        sim.removeBuff(self, 'wolflord_lunar')
        sim.removeBuff(self, 'wolflord_lunar_mit')
        lock(sim, self)
        for (const t of sim.allies('ally')) if (t.kind === 'char') sim.removeBuff(t, 'wolflord_blood_surge')
        rt.wolflordForce = 'wolflord_chase'
        sim.log(`${self.name}: Lunar Devourer ends — Irate 0, Lupine Chase Calls Bloody Gleam`)
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          mr.onSpawn?.(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          rt.wolflordForce = undefined
          rt.wolflordIrate = 0
          lock(sim, self)
          sim.log(`${self.name}: Sanguine Hunger Howls — Toughness locked until Lunar Devourer`)
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          if (ability.id === 'wolflord_barrenness') {
            for (const a of sim.allies(self.side)) {
              if (a.dead || a.id === self.id) continue
              sim.hit(self, a, { type: 'skill', mult: 30.0, elem: 'Lightning', canCrit: false, toughDmg: 0, label: 'Barrenness of Earth Gouged' })
            }
          }
          if (ability.id === 'wolflord_going_solo') {
            const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
            const totalAtk = chars.reduce((s, u) => s + sim.effAtk(u), 0)
            const totalHp = chars.reduce((s, u) => s + u.maxHp, 0)
            const atkBase = Math.max(1, sim.effAtk(self))
            sim.addBuff(self, { id: 'wolflord_going_solo_buff', name: 'Going Solo', mods: [{ stat: 'dmgAll', value: 3.0 }, { stat: 'atkPct', value: totalAtk / atkBase }, { stat: 'hpPct', value: totalHp / Math.max(1, self.maxHp) }], turns: Infinity, sourceId: self.id })
            sim.gainSp(2)
            for (const t of chars) sim.addBuff(t, { id: 'wolflord_blood_surge', name: 'Blood Surge', mods: [], turns: Infinity, stacks: 1, maxStacks: 5, sourceId: self.id, debuff: true })
            sim.log(`${self.name}: Going Solo — +300% DMG, stats from targets, targets +2 SP, Blood Surge applied`)
            void rt
          }
        },
        onTurnEnd(sim: SimApi, self: Unit) {
          mr.onTurnEnd?.(sim, self)
          if (lunar(sim, self)) {
            const rt = sim.rt(self) as Record<string, unknown>
            const n = Math.max(0, Number(rt.wolflordIrate ?? 4) - 1)
            rt.wolflordIrate = n
            if (n <= 0) exitLunar(sim, self)
            else sim.log(`${self.name}: Irate ${n}`)
          } else {
            if (sim.hasBuff(self, 'moonRage')) { enterLunar(sim, self); return }
            // Sanguine Hunger Howls: Bloodlust builds per capable ally action; threshold 5 unlocks Lunar Devourer.
            // Turn-end fallback keeps the counter advancing in isolation tests that tick the boss only.
            const rt = sim.rt(self) as Record<string, unknown>
            const n = Math.min(5, Number(rt.bloodlust ?? 0) + 1)
            rt.bloodlust = n
            if (n >= 5) enterLunar(sim, self)
          }
        },
        onBreak(sim: SimApi, self: Unit, elem: Elem) {
          mr.onBreak?.(sim, self, elem)
          if (lunar(sim, self)) {
            sim.removeBuff(self, 'wolflord_lunar')
            sim.removeBuff(self, 'wolflord_lunar_mit')
            for (const t of sim.allies('ally')) if (t.kind === 'char') sim.removeBuff(t, 'wolflord_blood_surge')
            lock(sim, self)
            sim.log(`${self.name}: Weakness Break ends Lunar Devourer`)
          }
        },
        onAllyDeath(sim: SimApi, self: Unit, dead: Unit) {
          if (dead.id === self.id) return
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            sim.hpDamage(t, Math.max(1, Math.floor(t.maxHp * 0.03)), 'true', { floor: 0 })
            sim.addBuff(t, { id: 'wolflord_blood_surge', name: 'Blood Surge', mods: [], turns: Infinity, stacks: 1, maxStacks: 5, sourceId: self.id, debuff: true })
          }
          sim.applyFixedToughness(dead, self, 'Lightning', 30)
          const rt = sim.rt(self) as Record<string, unknown>
          rt.bloodlust = Math.min(5, Number(rt.bloodlust ?? 0) + 1)
          const troops = sim.allies(self.side).filter(u => !u.dead && /^(?:Sableclaw|Eclipse) Wolftrooper/.test(u.name)).length
          if (troops < 2) {
            const name = sim.rng() < 0.5 ? 'Sableclaw Wolftrooper' : 'Eclipse Wolftrooper'
            const spec = enemyAtLevel(name, self.base.level, 1)
            if (spec) sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
          }
          sim.log(`${self.name}: Pack's Edict — friendly death deals 3% Max HP DMG, -30 Toughness, Blood Surge, Bloodlust +1, summons Wolftrooper`)
        },
      }
    })(),
  },

  // ── Batch 27 — bosses, part 3 ────────────────────────────────────────────────────────────────
  // Gepard (Boss, Ice): Fist of Conviction single 300%; Smite of Frost single 450%; Garrison Aura
  // Field grants a Barrier to another friendly unit; Siege Support Locks On. Deviation: the
  // Silvermane Gunner/Cannoneer summon, the Collective Shield (40% Max HP × allies) + Toughness
  // protection, Will of Steel, Tit for Tat (Complete/Illusion only) and the Balanced Warfare phase
  // machine are not modelled.
  'Gepard': {
    abilities: [
      { id: 'gepard_fist', name: 'Fist of Conviction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
      { id: 'gepard_smite', name: 'Smite of Frost', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Ice' }] },
      { id: 'gepard_siege', name: 'Siege Support', targetRule: 'self', effects: [
        { op: 'summon', names: ['Silvermane Gunner', 'Silvermane Cannoneer'], count: 2 },
        { op: 'lockon' },
      ] },
      { id: 'gepard_garrison', name: 'Garrison Aura Field', targetRule: 'self', effects: [{ op: 'barrier', to: 'allyRandomOther' }] },
      { id: 'gepard_waterfall', name: 'Frigid Waterfall', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Ice' }] },
    ],
    // T1 Fist of Conviction -> Smite of Frost; T2 Siege Support (2 Snipers + lock-on) ->
    // Garrison Aura Field (Barrier to all allies except self); T3 Frigid Waterfall (AoE 350%).
    ai: new PatternAI(['gepard_fist', 'gepard_smite', 'gepard_siege', 'gepard_garrison', 'gepard_waterfall']),
  },
  // Gepard (Complete): Fist 300%, Smite 350%, Garrison Aura Field Collective Shield (40% Max
  // HP × allies) + Toughness Protection, Frigid Waterfall 380% + stackable +12% DMG, Besiege
  // lock-on + coordinated attacks by every other ally, Tit for Tat Counter -> Smite of Frost, and
  // Support: summons 1 Silvermane Soldier or Cannoneer at battle start.
  'Gepard (Complete)': {
    abilities: [
      { id: 'gepCmp_fist', name: 'Fist of Conviction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
      { id: 'gepCmp_smite', name: 'Smite of Frost', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Ice' }] },
      { id: 'gepCmp_garrison', name: 'Garrison Aura Field', targetRule: 'self', effects: [
        // Raw: Collective Shield = 40% Gepard Max HP x number of friendly units; absorbs DMG for all friendly units; toughness protected.
        { op: 'buff', to: 'allies', toughnessImmune: true, buff: { id: 'gepCmp_collective_guard', name: 'Collective Shield', mods: [], turns: 2 } },
      ] },
      { id: 'gepCmp_waterfall', name: 'Frigid Waterfall', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.8, elem: 'Ice' },
        { op: 'buff', to: 'self', buff: { id: 'gepCmp_martyr', name: 'Martyrdom of Grandiosity', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: Infinity, stacks: 1, maxStacks: 99 } },
      ] },
      { id: 'gepCmp_besiege', name: 'Besiege', targetRule: 'self', effects: [{ op: 'lockon' }] },
      { id: 'gepCmp_titfortat', name: 'Tit for Tat', targetRule: 'self', cooldown: 2, effects: [
        { op: 'counter', ability: { id: 'gepCmp_smite_counter', name: 'Smite of Frost', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Ice' }] }, exit: 'once' },
      ] },
    ],
    ai: new PatternAI(['gepCmp_besiege', 'gepCmp_garrison', 'gepCmp_waterfall', 'gepCmp_titfortat', 'gepCmp_fist', 'gepCmp_smite']),
    passive: {
      onBattleStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.gepCmpSummonP1) return
        rt.gepCmpSummonP1 = true
        rt.gepCmpPhaseSeen = Math.max(1, ((self.hpPhaseIndex ?? 0) + 1))
        const spec = enemyAtLevel(sim.rng() < 0.5 ? 'Silvermane Soldier' : 'Silvermane Cannoneer', self.base.level, 1)
        if (!spec) return
        const spawned = sim.mechanics.spawnSummon(self, { ...spec, name: spec.name, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
        sim.log(`${self.name}: Support (P1) summons ${spawned.name}`)
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const phase = (self.hpPhaseIndex ?? 0) + 1
        const seen = (rt.gepCmpPhaseSeen as number | undefined) ?? (rt.gepCmpSummonP1 ? 1 : 0)
        if (phase <= seen) return
        const wave = (self as Unit & { wave?: number }).wave ?? 1
        const summonMany = (name: string, count: number, tag: string) => {
          for (let i = 0; i < count; i++) {
            const spec = enemyAtLevel(name, self.base.level, 1)
            if (!spec) {
              sim.log(`${self.name}: Support (${tag}) deviation — ${name} roster entry missing; no summon`)
              return false
            }
            const spawned = sim.mechanics.spawnSummon(self, { ...spec, name: spec.name, wave, rank: spec.rank })
            sim.log(`${self.name}: Support (${tag}) summons ${spawned.name}`)
          }
          return true
        }
        if (phase >= 2 && seen < 2 && !rt.gepCmpSummonP2) {
          rt.gepCmpSummonP2 = true
          summonMany('Silvermane Cannoneer', 2, 'P2')
        }
        if (phase >= 3 && seen < 3 && !rt.gepCmpSummonP3) {
          rt.gepCmpSummonP3 = true
          summonMany('Silvermane Lieutenant (Complete)', 2, 'P3')
        }
        rt.gepCmpPhaseSeen = Math.max(seen, phase)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'gepCmp_garrison') {
          const rt = sim.rt(self) as Record<string, unknown>
          // Clear previous guard.
          const prev = (rt.gepCmpGuardIds as string[] | undefined) ?? []
          for (const id of prev) {
            const u = sim.find(id)
            if (!u) continue
            const d = enemyDefenseOf(u)
            d.links = d.links.filter(l => !(l.relationship === 'SHIELD_SOURCE' && l.target === self.id && l.damageRouting === 'redirect_to'))
          }
          const allies = sim.allies(self.side).filter(u => !u.dead)
          const pool = Math.round(0.4 * self.maxHp * allies.length)
          const selfDef = enemyDefenseOf(self)
          selfDef.shield = pool
          rt.gepCmpGuardIds = allies.map(a => a.id)
          rt.gepCmpGuardPoolMax = pool
          rt.gepCmpGuardActive = true
          for (const a of allies) {
            if (a.id === self.id) continue
            const d = enemyDefenseOf(a)
            if (!d.links.some(l => l.relationship === 'SHIELD_SOURCE' && l.target === self.id && l.damageRouting === 'redirect_to')) {
              d.links.push({ relationship: 'SHIELD_SOURCE', target: self.id, damageRouting: 'redirect_to', lifecycleRule: 'garrison_collective_shield' })
            }
          }
          sim.log(`${self.name}: Garrison Aura Field — Collective Shield ${pool} (${allies.length} allies)`)
          sim.logger.emit({ type: 'SHIELD_APPLIED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { amount: pool, id: 'gepCmp_collective_shield', name: 'Collective Shield', remaining: pool, shared: true, allies: allies.map(a => a.id) } })
          return
        }
        if (ability?.id !== 'gepCmp_besiege') return
        const target = sim.allies('ally').find(u => u.kind === 'char' && !u.dead && u.buffs.some(b => b.id === 'enemy_lockon'))
          ?? sim.allies('ally').find(u => u.kind === 'char' && !u.dead)
        if (!target) return
        // Besiege: lock on + coordinated attacks by all other friendly units.
        sim.addTargetOverride?.(self, target, 1)
        for (const ally of sim.allies(self.side)) {
          if (ally.dead || ally.id === self.id || ally.kind === 'timer') continue
          // Coordinated attack: use a basic hit (real attack) on locked target.
          sim.hit(ally, target, { type: 'basic', mult: 1.0, elem: ally.elem ?? 'Physical', canCrit: false, label: `Coordinated Attack (${ability?.name ?? 'Besiege'})` })
        }
        sim.log(`${self.name}: Besiege — all allies attack ${target.name}`)
      },
      onHitTaken(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (!rt.gepCmpGuardActive) return
        const def = enemyDefenseOf(self)
        if (def.shield > 0) return
        // Collective Shield fully depleted (raw): all enemies Weakness Broken; Normal/Elite lose 50% Max HP, Gepard loses 30%.
        rt.gepCmpGuardActive = false
        const ids = (rt.gepCmpGuardIds as string[] | undefined) ?? []
        for (const id of ids) {
          const u = sim.find(id)
          if (!u) continue
          const d = enemyDefenseOf(u)
          d.links = d.links.filter(l => !(l.relationship === 'SHIELD_SOURCE' && l.target === self.id && l.damageRouting === 'redirect_to'))
          sim.removeBuff(u, 'gepCmp_collective_guard')
        }
        rt.gepCmpGuardIds = []
        for (const u of sim.allies(self.side)) {
          if (u.dead) continue
          if (!u.broken && (u.maxToughness ?? 0) > 0) {
            sim.applyToughness(self, u, (u.weaknesses?.[0] ?? 'Physical') as any, 9999, 10, 1)
            if (!u.broken) {
              ;(u as any).toughness = 0
              ;(sim as any).breaks?.fullBreak?.(self, u, (u.weaknesses?.[0] ?? 'Physical') as any, 'Weakness Break')
            }
          }
          if (u.dead) continue
          const isGepard = u.id === self.id
          const pct = isGepard ? 0.30 : (u.rank === 'mob' || u.rank === 'elite' ? 0.50 : 0)
          if (pct > 0) sim.hpDamage(u, Math.max(1, Math.round(u.maxHp * pct)), 'normal', { floor: 0 })
        }
        sim.log(`${self.name}: Collective Shield depleted — all friendly units Weakness Broken`)
        sim.logger.emit({ type: 'SHIELD_BROKEN', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { id: 'gepCmp_collective_shield', name: 'Collective Shield', shared: true, reason: 'depleted' } })
      },
    },
  },
  // Guide of Withering and Decay (Boss, Quantum): To Stay the Fallen single 400% + 15% Max HP
  // Atrophy in Fragrance of Death; To Bury the Slumbered distributes 1200% (authored AoE 600%) +
  // 15% Max HP Atrophy each in Fragrance; To Mourn the Departing 30% Max HP Atrophy to 3 random
  // targets; Bitterness Delivers Belated Evil News advances its allies. Inky Fog grants 90% DMG
  // reduction on spawn (Fragrance of Death removes it). "Dying Struggle" makes every unit in the
  // battle Overloadable at spawn: HP cannot drop below 1, excess damage accumulates as HP Overload,
  // and healing restores that pool first. Deviation: the Desperate Bubble / Fragrance of Death state
  // machine, the Pollux + The Long Arms of Sorrow partner entities, the unremovable Hastened Death
  // DoT, the Death Rattle fatal timer, Corrosive Retaliation and Brilliance-Devouring Abyss
  // weakness-sharing are not modelled.
  'Guide of Withering and Decay': {
    abilities: [
      { id: 'guide_stay', name: 'To Stay the Fallen', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Quantum' }, { op: 'atrophy', fromMaxHp: 0.15, to: 'targets', elem: 'Quantum', ifBuff: 'fragrance_of_death' }] },
      { id: 'guide_bury', name: 'To Bury the Slumbered', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 6.0, elem: 'Quantum' }, { op: 'atrophy', fromMaxHp: 0.15, to: 'all', elem: 'Quantum', ifBuff: 'fragrance_of_death' }] },
      { id: 'guide_mourn', name: 'To Mourn the Departing', targetRule: 'random', effects: [{ op: 'atrophy', fromMaxHp: 0.30, hits: 3, to: 'random', elem: 'Quantum' }] },
      { id: 'guide_bitterness', name: 'Bitterness Delivers Belated Evil News', targetRule: 'self', effects: [] },
      { id: 'guide_aromatic', name: 'To Die in Aromatic Pain', targetRule: 'aoe', effects: [{ op: 'atrophy', fromMaxHp: 1.20, to: 'all', elem: 'Quantum', label: 'To Die in Aromatic Pain' }] },
      { id: 'guide_deathwishes', name: 'Death Wishes For More Death', targetRule: 'aoe', effects: [{ op: 'atrophy', fromMaxHp: 0.80, to: 'all', elem: 'Quantum', label: 'Death Wishes For More Death' }] },
      { id: 'guide_inky', name: 'Inky Fog of a Near-Death Dream', targetRule: 'self', effects: [] },
      { id: 'guide_because', name: 'Because I Could Not Stop For Death', targetRule: 'self', effects: [] },
      { id: 'guide_struggle', name: 'Dying Struggle', targetRule: 'self', effects: [] },
      { id: 'guide_retaliation', name: 'Flesh-Corroding Retaliation', targetRule: 'self', effects: [] },
      { id: 'guide_abyss', name: 'Brilliance-Devouring Abyss', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.guideNextFragrance === true) { r.guideNextFragrance = false; return behavior.abilities.find(a => a.id === 'guide_aromatic') }
        if (sim.hasBuff(actor, 'fragrance_of_death')) return behavior.abilities.find(a => a.id === 'guide_deathwishes')
        const seq = ['guide_bury', 'guide_stay', 'guide_mourn', 'guide_bitterness']
        const id = seq[(rt.patternIndex ?? 0) % seq.length]!
        rt.patternIndex = (rt.patternIndex ?? 0) + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.guideBubble = 0
        rt.guideAllyHp = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).reduce((a, u) => a + u.hp, 0)
        rt.guideNextFragrance = false
        rt.guideFragranceActive = false
        rt.guideFragranceTurns = 0
        rt.guideDeathTurns = {}
        self.weaknesses = []
        sim.addBuff(self, { id: 'inky_fog', name: 'Inky Fog of a Near-Death Dream', mods: [{ stat: 'mitigation', value: 0.90 }], turns: Infinity, sourceId: self.id })
        sim.addBuff(self, { id: 'guide_toughness_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        for (const u of sim.units()) {
          if (u.dead || u.kind === 'timer') continue
          u.overload = u.overload ?? 0
          sim.addBuff(u, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: self.id })
        }
        const armSpec = enemyAtLevel('The Long Arms of Sorrow', self.base.level, 1)
        if (armSpec) {
          const arm = sim.mechanics.spawnSummon(self, { ...armSpec, name: 'The Long Arms of Sorrow', wave: (self as Unit & { wave?: number }).wave ?? 1 })
          rt.guidePartnerId = arm.id
          sim.delay(arm, 0.30)
          arm.overload = arm.overload ?? 0
          sim.addBuff(arm, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: self.id })
        }
        sim.log(`${self.name}: Dying Struggle — every unit becomes Overloadable`)
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.guideFragranceActive === true && !sim.hasBuff(self, 'fragrance_of_death')) {
          rt.guideFragranceActive = false
          rt.guideFragranceTurns = 0
          sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.15)), 'true', { floor: 0 })
          if (!self.dead && !self.broken) sim.scriptedBreak(self, 'Quantum')
          sim.log(`${self.name}: Fragrance of Death dispelled — 15% Max HP DMG and Weakness Break`)
        }
        if (sim.hasBuff(self, 'fragrance_of_death')) {
          rt.guideFragranceTurns = Number(rt.guideFragranceTurns ?? 0) + 1
          const pid = rt.guidePartnerId as string | undefined
          const arm = pid ? sim.allies('enemy').find(u => u.id === pid && !u.dead) : undefined
          if (arm && Number(rt.guideFragranceTurns) >= 2) {
            sim.addBuff(arm, { id: 'fragrance_pollux_spd', name: 'Fragrance of Death SPD', mods: [{ stat: 'spdPct', value: 0.05 }], turns: Infinity, stacks: 1, maxStacks: 20, sourceId: self.id })
          }
        }
        const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
        // Dying Struggle Death Rattle: Overloadable characters at 1 HP enter a fatal countdown
        // (authored 3 turns; raw says "a certain number of turns"); reduced DMG dealt and WBE.
        const deathTurns = (rt.guideDeathTurns as Record<string, number> | undefined) ?? {}
        for (const t of chars) {
          if (sim.hasBuff(t, 'death_rattle')) {
            const left = Math.max(0, (deathTurns[t.id] ?? 3) - 1)
            deathTurns[t.id] = left
            if (left <= 0) {
              sim.removeBuff(t, 'death_rattle')
              sim.hpDamage(t, t.hp, 'true', { floor: 0, notifyAllyLoss: false })
              if (t.hp <= 0) sim.kill(self, t)
              sim.log(`${self.name}: Death Rattle expires — ${t.name} receives fatal damage`)
            }
          } else if (t.hp <= 1) {
            deathTurns[t.id] = 3
            sim.addBuff(t, {
              id: 'death_rattle', name: 'Death Rattle',
              mods: [{ stat: 'dmgAll', value: -0.50 }, { stat: 'wbe', value: -0.50 }],
              turns: 99, unremovable: true, debuff: true, sourceId: self.id,
            } as never)
            sim.log(`${t.name}: Death Rattle — DMG dealt and Weakness Break Efficiency greatly reduced; fatal in 3 turns`)
          }
        }
        rt.guideDeathTurns = deathTurns
        const cur = chars.reduce((s, u) => s + u.hp, 0)
        const prev = (rt.guideAllyHp as number) ?? cur
        const maxTotal = chars.reduce((s, u) => s + u.maxHp, 0) || 1
        if (prev > cur) {
          let charge = ((rt.guideBubble as number) ?? 0) + ((prev - cur) / maxTotal) * 100 * 0.2
          if (charge >= 100 && !sim.hasBuff(self, 'fragrance_of_death')) {
            charge = 0
            rt.guideNextFragrance = true
            sim.log(`${self.name}: Desperate Bubble full — enters Fragrance of Death next turn`)
          }
          rt.guideBubble = charge
        }
        rt.guideAllyHp = cur
      },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        const applyHastened = (t: Unit) => {
          if (t.dead || t.side !== 'ally' || t.kind !== 'char') return
          sim.applyOrRefreshDot(t, { kind: 'HastenedDeath', elem: 'Quantum', turns: 999, baseDmg: 0, sourceUnit: self })
        }
        if (ability.id === 'guide_aromatic') {
          rt.guideNextFragrance = false
          rt.guideFragranceActive = true
          sim.removeBuff(self, 'inky_fog')
          sim.removeBuff(self, 'guide_toughness_guard')
          sim.addBuff(self, { id: 'fragrance_of_death', name: 'Fragrance of Death', mods: [], turns: 3, sourceId: self.id })
          const pid = rt.guidePartnerId as string | undefined
          const arm = pid ? sim.allies('enemy').find(u => u.id === pid) : undefined
          if (arm && !arm.dead) sim.addBuff(arm, { id: 'corrosive_retaliation', name: 'Corrosive Retaliation', mods: [], turns: 3, sourceId: self.id })
          for (const t of sim.allies('ally')) if (t.kind === 'char') applyHastened(t)
          return
        }
        if (ability.id === 'guide_deathwishes') {
          for (const t of sim.allies('ally')) {
            if (t.kind !== 'char' || t.dead) continue
            if (sim.hasBuff(t, 'death_rattle')) {
              sim.removeBuff(t, 'death_rattle')
              sim.hpDamage(t, t.hp, 'true', { floor: 0, notifyAllyLoss: false })
              if (t.hp <= 0) sim.kill(self, t)
              continue
            }
            applyHastened(t)
          }
          return
        }
        if (ability.id === 'guide_bitterness') {
          for (const a of sim.allies(self.side)) {
            if (a.dead || !a.name.startsWith('The Long Arms of Sorrow') || !a.broken) continue
            sim.restoreToughness(a)
            sim.queueEnemyExtra(a)
            sim.log(`${self.name}: Bitterness — ${a.name} recovers from Weakness Break and acts immediately`)
          }
          return
        }
        if (ability.id === 'guide_stay' || ability.id === 'guide_bury' || ability.id === 'guide_mourn') {
          for (const t of targets) applyHastened(t)
        }
      },
      onAllyBreak(_sim, _self, ally) {
        if (!ally.name.startsWith('The Long Arms of Sorrow')) return
        for (const u of _sim.allies('enemy')) {
          if (u.id === ally.id || u.dead) continue
          for (const el of ally.weaknesses) if (!u.weaknesses.includes(el)) u.weaknesses.push(el)
        }
        _sim.log(`${_self.name}: Brilliance-Devouring Abyss — ${ally.name}'s Weaknesses spread to all enemies`)
      },
    },
  },
  // Harbinger of Death: Swarm Nightmare (Boss, Fire): Malignform Elytra single 240%; Rapacious
  // Appendages blast 240%/180%; Encroach, Mangle, Sate single 300%; Primal Hunger buffs its
  // Juvenile Sting summons (+20% SPD). Deviation: the Juvenile Sting summons + Gene Duplication
  // field (Combustion), the Corrosion economy (15% of reduced HP, converted back on Primordial
  // Tide, Swarm of Death), Mortal Instinct auto-action at 5 stacks and the per-phase SPD values are
  // not modelled.
  // Harbinger of Death: Swarm Nightmare (data/md): Malignform Elytra single 240%;
  // Rapacious Appendages blast 240%/180%; Encroach, Mangle, Sate single 300%;
  // Rend, Putrefy, Engorge enters Gene Duplication (+50% SPD, summons 4 Juvenile Sting);
  // Primordial Tide, Swarm of Death AoE 300%; Primal Hunger gives Juvenile Stings +20 SPD (2t);
  // Whirling Carapace converts 15% of HP lost into Corrosion; Symbiosis, Swarm, Gnaw removes
  // Gene Duplication once all Juvenile Stings are dead; Universal Blight adds Fire DMG per live
  // Juvenile Sting while in Gene Duplication.
  'Harbinger of Death: Swarm Nightmare': {
    abilities: [
      { id: 'swarm_elytra', name: 'Malignform Elytra', targetRule: 'single', effects: [{ op: 'attack', mult: 2.4, elem: 'Fire' }] },
      { id: 'swarm_appendages', name: 'Rapacious Appendages', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.4, adjMult: 1.8, elem: 'Fire' }] },
      { id: 'swarm_encroach', name: 'Encroach, Mangle, Sate', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }] },
      { id: 'swarm_rend', name: 'Rend, Putrefy, Engorge', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'gene_duplication', name: 'Gene Duplication', mods: [{ stat: 'spdPct', value: 0.50 }], turns: Infinity } },
        { op: 'summon', names: ['Juvenile Sting'], count: 4 },
      ] },
      { id: 'swarm_tide', name: 'Primordial Tide, Swarm of Death', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Fire' }] },
      { id: 'swarm_primal', name: 'Primal Hunger', targetRule: 'self', effects: [
        { op: 'buff', to: 'alliesOther', onlyName: 'Juvenile Sting', buff: { id: 'primal_hunger', name: 'Primal Hunger', mods: [{ stat: 'spdFlat', value: 20 }], turns: 2 } },
      ] },
      { id: 'swarm_whirl', name: 'Whirling Carapace', targetRule: 'self', effects: [] },
      { id: 'swarm_symbiosis', name: 'Symbiosis, Swarm, Gnaw', targetRule: 'self', effects: [] },
      { id: 'swarm_blight', name: 'Universal Blight, Howl of the Life Eater', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['swarm_rend', 'swarm_encroach', 'swarm_tide', 'swarm_appendages', 'swarm_elytra', 'swarm_primal']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onHitTaken(sim, self, _attacker, _ability, hit) {
        // Whirling Carapace: 15% of HP lost is converted to Corrosion (stored on the boss runtime).
        // Raw: if reduced HP <= 1% Max HP, convert 100% instead.
        const rt = sim.rt(self)
        const prev = (rt.swarmCorrosion as number) ?? 0
        const lost = hitFactAmount(sim.facts, hit, self.id)
        if (lost > 0) {
          const ratio = lost <= Math.max(1, Math.floor(self.maxHp * 0.01)) ? 1 : 0.15
          rt.swarmCorrosion = prev + Math.floor(lost * ratio)
        }
      },
      onTurnStart(sim, self) {
        if (!self.buffs.some(b => b.id === 'gene_duplication')) return
        if (sim.allies(self.side).some(u => !u.dead && u.name.startsWith('Juvenile Sting'))) return
        sim.removeBuff(self, 'gene_duplication')
        sim.removeBuff(self, 'swarm_rapid_evolution')
        sim.removeBuff(self, 'combustion_field')
        for (const u of sim.allies(self.side)) sim.removeBuff(u, 'swarm_rapid_evolution')
        for (const u of sim.allies('ally')) { sim.removeBuff(u, 'natural_enemy'); sim.removeBuff(u, 'nemesis') }
        const rt = sim.rt(self) as Record<string, unknown>
        rt.swarmCorrosion = 0
        // Raw: when Gene Duplication dispelled, break weakness (trigger break), delay action by 200%,
        // allies exit Nemesis, receives increased DMG 50%, dispels Corrosion.
        sim.delay(self, 2.0)
        sim.addBuff(self, { id: 'swarm_symbiosis_vuln', name: 'Symbiosis, Swarm, Gnaw', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: Infinity, debuff: true, sourceId: self.id })
        sim.log(`${self.name}: all Juvenile Stings defeated — Gene Duplication dispelled, Corrosion cleared, delayed 200%`)
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'swarm_rend') {
          // Raw: enters Gene Duplication, summons Juvenile Stings, applies Rapid Evolution to summoned stings,
          // makes one target character and their summoned target act immediately and enter Nemesis (+200% BE).
          // Field enters Combustion (Symbiosis).
          sim.addBuff(self, { id: 'combustion_field', name: 'Combustion', mods: [], turns: Infinity, sourceId: self.id })
          for (const sting of sim.allies(self.side)) {
            if (sting.dead || !sting.name.startsWith('Juvenile Sting')) continue
            sim.addBuff(sting, { id: 'swarm_rapid_evolution', name: 'Rapid Evolution', mods: [], turns: Infinity, sourceId: self.id })
          }
          const ally = sim.allies('ally').find(u => !u.dead && u.kind === 'char')
          if (ally) {
            const nemesisBuff = { id: 'nemesis', name: 'Nemesis', mods: [{ stat: 'be' as const, value: 2.0 }], turns: Infinity, sourceId: self.id }
            sim.addBuff(ally, nemesisBuff)
            sim.advance(ally, 1.0)
            const summon = sim.allies('ally').find(u => !u.dead && u.id !== ally.id && (u.kind === 'summon' || (u as Unit & { ownerId?: string }).ownerId === ally.id))
            if (summon) {
              sim.addBuff(summon, nemesisBuff)
              sim.advance(summon, 1.0)
              sim.log(`${self.name}: Rapid Evolution active; ${ally.name} and ${summon.name} become Nemesis and act immediately`)
            } else {
              sim.log(`${self.name}: Rapid Evolution active; ${ally.name} becomes Nemesis and acts immediately`)
            }
          }
          return
        }
        if (ability?.id === 'swarm_tide') {
          // Raw: heals HP equal to Corrosion received (cap 10% Max HP), then Corrosion disappears.
          const rt = sim.rt(self) as Record<string, unknown>
          const corrosion = Number(rt.swarmCorrosion ?? 0)
          if (corrosion > 0) {
            const heal = Math.min(corrosion, Math.floor(self.maxHp * 0.10))
            rt.swarmCorrosion = 0
            if (heal > 0) sim.heal(self, heal, self)
            sim.log(`${self.name}: Primordial Tide consumes Corrosion and heals ${heal}`)
          }
          return
        }
        if (!self.buffs.some(b => b.id === 'gene_duplication')) return
        if (!ability?.id.startsWith('swarm_') || ability.id === 'swarm_primal') return
        const count = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Juvenile Sting')).length
        if (count <= 0) return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally') continue
          sim.hit(self, t, { type: 'skill', mult: 0.15 * count, elem: 'Fire', label: 'Universal Blight, Howl of the Life Eater' })
        }
      },
    },
  },
  // Hellcharred Shadow General (Boss, Wind): Gunblade: Swordfang single 300%; Great Ax: Irontalon
  // single 400% + Weaken; Heaven's Binds enhances self (modelled as a +30% SPD state); Wreathed in
  // Storm charges then uses Sweep the Heavens, Swallow the Earth (authored AoE 300%); Soul-Shattering
  // Malediction single 300% + Malediction mark. Deviation: the Bloodstained Lupine replacement of a
  // Departed character, Wreathed in Storm's untargetable window + Ecliptic Inner Beast resonance and
  // the true extra action are not modelled.
  'Hellcharred Shadow General': {
    abilities: [
      { id: 'shadow_swordfang', name: 'Gunblade: Swordfang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'shadow_irontalon', name: 'Great Ax: Irontalon', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'shadow_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 1 } }] },
      { id: 'shadow_binds', name: "Heaven's Binds", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'shadow_binds', name: "Heaven's Binds", mods: [{ stat: 'spdPct', value: 0.30 }], turns: 1 } }] },
      { id: 'shadow_wreathed', name: 'Wreathed in Storm', targetRule: 'self', effects: [] },
      { id: 'shadow_malediction', name: 'Soul-Shattering Malediction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'malediction', name: 'Malediction', mods: [], turns: 2 } }] },
      { id: 'shadow_sweep', name: 'Sweep the Heavens, Swallow the Earth', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Wind' }] },
      { id: 'shadow_union', name: 'Union of Minds', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const forced = (sim.rt(actor) as Record<string, unknown>).shadowForce as string | undefined
        if (forced) { (sim.rt(actor) as Record<string, unknown>).shadowForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const seq = ['shadow_wreathed', 'shadow_sweep', 'shadow_irontalon', 'shadow_swordfang', 'shadow_malediction', 'shadow_binds']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'shadow_wreathed') {
          self.untargetable = true
          ;(sim.rt(self) as Record<string, unknown>).shadowForce = 'shadow_sweep'
          sim.log(`${self.name}: Wreathed in Storm - untargetable, next action Sweep the Heavens, Swallow the Earth`)
        }
        if (ability?.id === 'shadow_sweep') self.untargetable = false
      },
      onBreak(sim, self) {
        self.untargetable = false
        ;(sim.rt(self) as Record<string, unknown>).shadowForce = undefined
      },
    },
  },
  // Ichor Memosprite: Judge of Oblivion (Boss, Imaginary): Hemotort Teethgrind single 450%; Hemotort
  // Glower Locks On + +50% SPD + extra action; Hemotort Saw single 600%; Hemotort Clamps AoE 400%;
  // Name the Culprit charges then uses Hemotort Decapitation (authored AoE 400%); Expedite Verdict
  // reduces DMG by 50% while intact (spawn mitigation). Deviation: the Ichor Memosprite: Pheasant
  // summons + Toughness-on-shield reduction, the Corrosion / Renewal economy, Hemotort Corruption DoT
  // and the broken-state delay/penalty are not modelled.
  // Ichor Memosprite: Judge of Oblivion (data/md): Hemotort Teethgrind 450% single; Execution in
  // Place summons 2 Ichor Memosprite: Pheasant (each dead Pheasant cuts own Toughness 60);
  // Hemotort Glower locks on, +50% SPD, extra action; Hemotort Saw 600% single + Corrosion;
  // Hemotort Clamps AoE 400% + Corrosion; Name the Culprit charges, then Hemotort Decapitation:
  // AoE 450% to everyone and 1400% to the marked culprit + Hemotort Corruption. Expedite Verdict:
  // -50% DMG taken while intact; on Weakness Break: +200% action delay, 20% Max HP self-damage.
  'Ichor Memosprite: Judge of Oblivion': {
    abilities: [
      { id: 'judge_teethgrind', name: 'Hemotort Teethgrind', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Imaginary' }] },
      { id: 'judge_execution', name: 'Execution in Place', targetRule: 'self', effects: [{ op: 'summon', names: ['Ichor Memosprite: Pheasant'], count: 2 }] },
      { id: 'judge_glower', name: 'Hemotort Glower', targetRule: 'single', effects: [{ op: 'lockon' }, { op: 'buff', to: 'self', buff: { id: 'judge_glower', name: 'Hemotort Glower', mods: [{ stat: 'spdPct', value: 0.50 }], turns: 3 } }] },
      { id: 'judge_saw', name: 'Hemotort Saw', targetRule: 'single', effects: [
        { op: 'attack', mult: 6.0, elem: 'Imaginary' },
        { op: 'corrosion', to: 'targets', hpRatio: 0.5 },
      ] },
      { id: 'judge_clamps', name: 'Hemotort Clamps', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 4.0, elem: 'Imaginary' },
        { op: 'corrosion', to: 'all', hpRatio: 0.5 },
      ] },
      { id: 'judge_culprit', name: 'Name the Culprit', targetRule: 'self', cast: 1, effects: [] },
      { id: 'judge_decapitation', name: 'Hemotort Decapitation', targetRule: 'aoe', effects: [] },
      { id: 'judge_expedite', name: 'Expedite Verdict', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.judgeForce as string | undefined
        if (forced && sim.hasBuff(actor, 'judge_penance_prep')) {
          r.judgeForce = undefined
          const seq = ['judge_execution', 'judge_glower', 'judge_saw', 'judge_teethgrind', 'judge_clamps', 'judge_culprit', 'judge_decapitation']
          const idx = rt.patternIndex ?? 0
          if (seq[idx % seq.length] === forced) rt.patternIndex = idx + 1
          return behavior.abilities.find(a => a.id === forced)
        }
        r.judgeForce = undefined
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['judge_execution', 'judge_glower', 'judge_saw', 'judge_teethgrind', 'judge_clamps', 'judge_culprit', 'judge_decapitation']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'expedite_verdict', name: 'Expedite Verdict', mods: [{ stat: 'mitigation', value: 0.50 }], turns: Infinity, sourceId: self.id })
      },
      onBreak(sim, self) {
        // Expedite Verdict: Weakness Break further delays 200% and deals 20% Max HP Imaginary to self.
        sim.removeBuff(self, 'expedite_verdict')
        sim.addBuff(self, { id: 'expedite_verdict_broken', name: 'Expedite Verdict (Weakness Broken)', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: Infinity, sourceId: self.id })
        const hadPenance = sim.hasBuff(self, 'judge_penance_prep')
        sim.removeBuff(self, 'judge_penance_prep')
        const rt = sim.rt(self) as Record<string, unknown>
        rt.judgeForce = undefined
        rt.judgeCulpritId = undefined
        if (hadPenance) {
          const seq = ['judge_execution', 'judge_glower', 'judge_saw', 'judge_teethgrind', 'judge_clamps', 'judge_culprit', 'judge_decapitation']
          const idx = (rt.patternIndex as number | undefined) ?? 0
          if (seq[idx % seq.length] === 'judge_decapitation') rt.patternIndex = idx + 1
        }
        for (const t of sim.allies('ally')) sim.removeBuff(t, 'named_culprit')
        sim.delay(self, 2.0)
        sim.hpDamage(self, Math.floor(self.maxHp * 0.20), 'true', { floor: 0 })
        sim.log(`${self.name}: Expedite Verdict deals ${Math.floor(self.maxHp * 0.20).toLocaleString()} Imaginary DMG (20% Max HP) to self`)
      },
      onRecover(sim, self) {
        sim.removeBuff(self, 'expedite_verdict_broken')
        if (!sim.hasBuff(self, 'expedite_verdict')) {
          sim.addBuff(self, { id: 'expedite_verdict', name: 'Expedite Verdict', mods: [{ stat: 'mitigation', value: 0.50 }], turns: Infinity, sourceId: self.id })
        }
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith('Ichor Memosprite: Pheasant')) return
        // Each eliminated Pheasant reduces this unit's Toughness by 60.
        sim.hit(self, self, { type: 'basic', elem: 'Imaginary', flat: 0, toughDmg: 60, canCrit: false, label: 'Execution in Place' })
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'judge_glower') {
          if (ability?.id === 'judge_culprit') {
            const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
            const rt = sim.rt(self) as Record<string, unknown>
            const history = (rt.judgeCulpritHistory as string[] | undefined) ?? []
            const fresh = pool.filter(u => !history.includes(u.id))
            const pickPool = fresh.length > 0 ? fresh : pool
            const pick = pickPool[Math.floor(sim.rng() * Math.max(1, pickPool.length))]
            for (const t of pool) sim.removeBuff(t, 'named_culprit')
            if (pick) {
              sim.addBuff(pick, { id: 'named_culprit', name: 'Name the Culprit', mods: [], turns: 2, debuff: true, sourceId: self.id } as never)
              rt.judgeCulpritId = pick.id
              if (!history.includes(pick.id)) history.push(pick.id)
              rt.judgeCulpritHistory = history
            }
            sim.addBuff(self, { id: 'judge_penance_prep', name: 'Penance Prep', mods: [], turns: Infinity, sourceId: self.id })
            rt.judgeForce = 'judge_decapitation'
            sim.log(`${self.name}: Name the Culprit — Penance Prep, Hemotort Decapitation next`)
          }
          if (ability?.id === 'judge_decapitation') {
            const rt = sim.rt(self) as Record<string, unknown>
            const id = rt.judgeCulpritId as string | undefined
            const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
            const pick = pool.find(u => u.id === id)
            let markedDmg = 0
            for (const t of pool) {
              const isMarked = pick?.id === t.id
              const dealt = sim.hit(self, t, { type: 'skill', mult: isMarked ? 6.5 : 1.5, elem: 'Imaginary', label: 'Hemotort Decapitation' })
              if (isMarked) markedDmg += Math.max(0, dealt)
            }
            if (pick) {
              if (!pick.dead) sim.addBuff(pick, { id: 'hemotort_corruption', name: 'Hemotort Corruption', mods: [], turns: 1, debuff: true, sourceId: self.id } as never)
              if (markedDmg > 0) sim.applyCorrosion(self, pick, markedDmg, 'arbiter_corruption', 'Hemotort Corruption')
              sim.removeBuff(pick, 'named_culprit')
              sim.log(`${self.name}: Hemotort Decapitation — ${pick.name} takes 650% and Hemotort Corruption`)
            } else {
              sim.log(`${self.name}: Hemotort Decapitation resolves with no marked culprit`)
            }
            sim.removeBuff(self, 'judge_penance_prep')
            rt.judgeCulpritId = undefined
            rt.judgeForce = undefined
          }
          return
        }
        // Hemotort Glower: take 1 extra action after using this ability.
        sim.queueEnemyExtra(self)
      },
    },
  },
  // Irontomb, Anti-Nous, Funeral of Gnosis (Boss): the dataset entry carries no skill list, so a
  // minimal authored strike stands in for the body. Deviation: Irontomb resolves through a scripted
  // multi-entity encounter (Anti-Nous / Gnosis phases) that the raw data does not expose; authored
  // element and coefficient only.
  'Irontomb, Anti-Nous, Funeral of Gnosis': {
    abilities: [
      { id: 'irontomb_strike', name: 'Funeral of Gnosis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'irontomb_erudition', name: 'The Fall of Erudition', targetRule: 'self', effects: [] },
    ],
    ai: sequenceAI(['irontomb_strike']),
  },
  // Live Stream Assistant (Boss, Quantum): Net Battle! single 250%; Bring the Beat In! AoE 350%. The
  // boss body has only these two authored attacks in the dataset.
  'Live Stream Assistant': {
    abilities: [
      { id: 'live_net', name: 'Net Battle!', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Quantum' }] },
      { id: 'live_beat', name: 'Bring the Beat In!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['live_beat', 'live_net']),
  },
  // Lord of Saṃvartasthāyi, Asat Pramad faces (Boss, Imaginary): Existential Farce 250%; Mocked
  // Gaze 350%; Meme Setup distributes 4 Meme'd stacks and forces Meme Carnival (560% per stack);
  // Gambit of Converging Fates rolls target/friendly effects; May This Journey / Let Elation Hang
  // 560% Quantum; Nihility's Joy 250%; Triple Contempt 350%; Board-Clearing Ball Game 300% +
  // random Strong Reverberation; Warm-Up Act / Three-Faced Incarnation / Jokes From Hell / Three
  // Faces as One; The Game Is On (80 SPD) dispels CC/Break and casts May This Journey; Take the
  // Stage (100 SPD, max 2) summons Comediologist.
  'Lord of Saṃvartasthāyi, Asat Pramad': asatPramadBehavior('asat', 'formation'),
  'Lord of Saṃvartasthāyi, Asat Pramad: "Decay"': asatPramadBehavior('decay', 'decay'),
  'Lord of Saṃvartasthāyi, Asat Pramad: "Existence"': asatPramadBehavior('exist', 'existence'),
  // Maddened Feixiao (Boss, Wind): Gunblade: Swordfang single 350%; Great Ax: Irontalon single 400%
  // + Weaken; Heaven's Binds enhances self (modelled as a +30% SPD state). Safeguard talent is
  // modelled with the shared `safeguard` passive (DMG reduction while intact, delay + vulnerability
  // when broken). Deviation: the true extra action from Heaven's Binds is not modelled.
  'Maddened Feixiao': {
    abilities: [
      { id: 'feixiao_swordfang', name: 'Gunblade: Swordfang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Wind' }] },
      { id: 'feixiao_irontalon', name: 'Great Ax: Irontalon', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'feixiao_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } }] },
      { id: 'feixiao_binds', name: "Heaven's Binds", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'feixiao_binds', name: "Heaven's Binds", mods: [{ stat: 'spdPct', value: 0.30 }], turns: 1 } }] },
      { id: 'feixiao_tempest', name: 'Passing Tempest', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Wind' }] },
      { id: 'feixiao_safeguard', name: 'Safeguard', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['feixiao_irontalon', 'feixiao_swordfang', 'feixiao_binds', 'feixiao_tempest']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: safeguard(),
  },
  // Memory Zone Meme "Something Unto Death" (Boss, Physical): Funereal Kiss single 400%; Sunken
  // Rain AoE 250%; Biting Obituary greatly increases its DMG (+100% for 1 turn). Deviation: the
  // Morbid Dream debuff + Sombrous Sepulcher summons (and the all-Dreamed defeat condition) and the
  // Complete-mode DMG-Boost stacks are not modelled.
  'Memory Zone Meme "Something Unto Death"': somethingUntoDeathBehavior(false),
  'Memory Zone Meme "Something Unto Death" (Complete)': somethingUntoDeathBehavior(true),
  // ============================================================================================
  // Batch 28 — Bosses (part 3). All reuse existing primitives; no new ops. Values without a
  // dataset coefficient (summon "release" abilities, target-Max-HP riders) are authorial and
  // flagged as deviations in each entry's comment.
  // ============================================================================================
  // Monitoring Automaton Prototype 2 (Boss, Physical): Banishing Punch single 300%; Burning Beam
  // single 300% + 30% Action Delay; Overload Warning charge -> Controlled Blasting (authored AoE
  // 300%). Deviation: Auxiliary Robot Arm Unit summon + Overload/Controlled Blasting, Oppressive
  // Embrace Restrain + 50% Target Max HP DMG, and Disabling Field (target-Max-HP DMG) are not
  // modelled.
  'Monitoring Automaton Prototype 2': {
    abilities: [
      { id: 'monitor_punch', name: 'Banishing Punch', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'monitor_beam', name: 'Burning Beam', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }, { op: 'delay', pct: 0.30 }] },
      { id: 'monitor_field', name: 'Disabling Field', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'monitor_overload', name: 'Overload Warning', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'monitor_boost', name: 'Boost Deployment', targetRule: 'self', effects: [{ op: 'summon', names: ['Auxiliary Robot Arm Unit'], count: 1 }] },
      { id: 'monitor_embrace', name: 'Oppressive Embrace', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.0, elem: 'Physical' },
        { op: 'debuff', chance: 1.0, buff: { id: 'svarog_restrain', name: 'Restrain', mods: [], turns: 2 } },
      ] },
    ],
    ai: new PatternAI(['monitor_overload', 'monitor_boost', 'monitor_beam', 'monitor_embrace', 'monitor_punch', 'monitor_field']),
  },
  // Murata Graphia, Founding Artist (Boss, Fire): Cinder Crimson Blockprint single 300%; Infernal
  // Gory Blockprint single 400% + Grudge Ablaze (modelled as Burn DoT); Phantasmal Fiend-Sketch
  // charge -> authored AoE 300%. Deviation: God-Devourer Offspring summons (cap 2, one advanced
  // 100%, one 50%), Beyond-Human Realm, Grudge Ablaze's Endure/Extinguish choice, Grand Vista:
  // Devourer, and the third Ceiling-phase variant are not modelled.
  // Murata Graphia, Founding Artist (data/md): Cinder Crimson Blockprint single 300%;
  // Infernal Gory Blockprint single 400% + Grudge Ablaze (200% base chance, 1t);
  // Finest Ink single 400% to 2 targets + Grudge Ablaze; Phantasmal Fiend-Sketch summons 2
  // God-Devourer Offspring and gives Beyond-Human Realm + immediate action;
  // Grand Vista: Devourer Murata AoE 400% + Grudge Ablaze.
  'Murata Graphia, Founding Artist': {
    abilities: [
      { id: 'murata_cinder', name: 'Cinder Crimson Blockprint', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }] },
      { id: 'murata_gory', name: 'Infernal Gory Blockprint', targetRule: 'single', effects: [
        { op: 'attack', mult: 4.0, elem: 'Fire' },
        { op: 'debuff', chance: 2.0, buff: { id: 'grudge_ablaze', name: 'Grudge Ablaze', mods: [], turns: 1 } },
      ] },
      { id: 'murata_ink', name: 'Infernal Gory Blockprint: Finest Ink', targetRule: 'single', effects: [
        { op: 'attack', mult: 4.0, elem: 'Fire' },
        { op: 'attack', mult: 4.0, elem: 'Fire' },
        { op: 'debuff', chance: 2.0, buff: { id: 'grudge_ablaze', name: 'Grudge Ablaze', mods: [], turns: 1 } },
      ] },
      { id: 'murata_sketch', name: 'Phantasmal Fiend-Sketch', targetRule: 'self', effects: [
        { op: 'summon', names: ['God-Devourer Offspring'], count: 2 },
      ] },
      { id: 'murata_grand', name: 'Grand Vista: Devourer Murata', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 4.0, elem: 'Fire' },
        { op: 'debuff', chance: 2.0, buff: { id: 'grudge_ablaze', name: 'Grudge Ablaze', mods: [], turns: 1 } },
      ] },
      { id: 'murata_grudge', name: 'Everburning Grudge', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['murata_sketch', 'murata_cinder', 'murata_gory', 'murata_grand', 'murata_ink']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'murata_sketch') return
        // Beyond-Human Realm: summons (2+ stacks) immediately act.
        for (const u of sim.allies(self.side)) {
          if (u.dead || !u.name.startsWith('God-Devourer Offspring')) continue
          sim.queueEnemyExtra(u)
        }
      },
    },
  },
  // Opportunistic Provocateur (Boss, Wind/Lightning/Imaginary): Forming Winds 300%; Cleansing
  // Sweep 150%; Abundance/Destruction form abilities (Entwining Roots 300% + delay + all matching
  // Lotus attack; Starfall Mooncry 350%/400% shifts form; Roaring Thunder 300%); Furor 250%/150%;
  // Arbor Apotheosis 250%; Paramount Writhe 250% + delay + all Lotuses attack; Null locks all
  // targets and queues Eternal Condemnation 550% (higher with more lock-ons); Twin Bond summons
  // Abundance/Destruction Lotus with summon delays (Phase 1 Abundance; Phase 2 both) and grants
  // Toughness Protection (Flower By Another Name) removed with 55 Toughness Reduction on any Lotus
  // death; Safeguard via shared passive. Deviation: exact Phase 2 lock-on targeting order and
  // unspecified Lotus buff values are authored.
  'Opportunistic Provocateur': {
    abilities: [
      { id: 'prov_acchata', name: 'Acchata: Forming Winds', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'prov_sweep', name: 'Cleansing Sweep', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.5, elem: 'Wind' }] },
      { id: 'prov_roots_abundance', name: "Entwining Roots: Abundance's Might", targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }, { op: 'delay', pct: 0.30 }] },
      { id: 'prov_roots_havoc', name: "Entwining Roots: Havoc's Might", targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }, { op: 'delay', pct: 0.30 }] },
      { id: 'prov_acchata_thunder', name: 'Acchata: Roaring Thunder', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }] },
      { id: 'prov_starfall_abundance', name: "Starfall, Mooncry: Abundance's Might", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Wind' }] },
      { id: 'prov_starfall_destruction', name: "Starfall, Mooncry: Destruction's Might", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Lightning' }] },
      { id: 'prov_furor', name: 'Furor', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.5, elem: 'Imaginary' }] },
      { id: 'prov_arbor', name: 'Arbor Apotheosis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'prov_writhe', name: 'Entwining Roots: Paramount Writhe', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'delay', pct: 0.30 }] },
      { id: 'prov_null', name: 'Null', targetRule: 'random', effects: [{ op: 'lockon' }] },
      { id: 'prov_condemnation', name: 'Eternal Condemnation', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.5, elem: 'Imaginary' }] },
      { id: 'prov_snare', name: "Black Prana's Snare", targetRule: 'single', effects: [{ op: 'debuff', chance: 1.5, buff: { id: 'prana_siphon', name: 'Prana-Siphon', mods: [], turns: 2 } }] },
      { id: 'prov_nonliving', name: 'Non-Living', targetRule: 'single', effects: [{ op: 'drainEnergyFlat', amount: 5 }] },
      { id: 'prov_twin', name: 'Twin Bond', targetRule: 'self', effects: [{ op: 'summon', names: ['Abundance Lotus', 'Destruction Lotus'], count: 2 }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.provForce as string | undefined
        if (forced) { r.provForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const form = String(r.provForm ?? 'abundance')
        const lotuses = sim.allies(actor.side).filter(u => !u.dead && /^(?:Abundance|Destruction) Lotus/.test(u.name))
        if (lotuses.length < 2 && (rt.patternIndex ?? 0) % 4 === 0) {
          rt.patternIndex = (rt.patternIndex ?? 0) + 1
          return behavior.abilities.find(a => a.id === 'prov_twin')
        }
        const seq = form === 'abundance'
          ? ['prov_roots_abundance', 'prov_sweep', 'prov_acchata', 'prov_starfall_destruction', 'prov_null']
          : ['prov_roots_havoc', 'prov_acchata_thunder', 'prov_furor', 'prov_starfall_abundance', 'prov_writhe', 'prov_null']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const sg = safeguard()
      return {
        ...sg,
        onSpawn(sim, self) {
          sg.onSpawn?.(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          rt.provForm = 'abundance'
          rt.provLotusIds = []
          sim.log(`${self.name}: Twin Bond — Abundance Form`)
        },
        onBeforeAttack(sim, self, ability) {
          if (ability?.id !== 'prov_condemnation') return
          const locked = sim.allies('ally').filter(u => !u.dead && u.kind === 'char' && u.buffs.some(b => b.id === 'enemy_lockon' || b.id === 'lockon')).length
          if (locked > 1) sim.addBuff(self, { id: 'prov_condemn_bonus', name: 'Eternal Condemnation (lock-ons)', mods: [{ stat: 'dmgAll', value: locked - 1 }], turns: 1, sourceId: self.id })
        },
        onAfterAttack(sim, self, targets, ability) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          const ids = (rt.provLotusIds as string[] | undefined) ?? []
          const lotuses = sim.allies(self.side).filter(u => !u.dead && /^(?:Abundance|Destruction) Lotus/.test(u.name))
          const queue = (re: RegExp) => {
            for (const u of lotuses) {
              if (re.test(u.name)) sim.queueEnemyExtra(u)
            }
          }
          if (ability.id === 'prov_twin') {
            const phase2 = sim.mechanics.hpBar(self) >= 2
            for (const u of lotuses) {
              if (ids.includes(u.id)) continue
              ids.push(u.id)
              const isAbundance = u.name.startsWith('Abundance Lotus')
              if (phase2 || isAbundance) sim.delay(u, 1.0)
              sim.log(`${self.name}: Twin Bond — ${u.name} summoned${(phase2 || isAbundance) ? ' (Action delayed 100%)' : ''}`)
            }
            rt.provLotusIds = ids
            if (!sim.hasBuff(self, 'prov_lotus_guard')) {
              sim.addBuff(self, { id: 'prov_lotus_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
              sim.log(`${self.name}: Flower By Another Name — Toughness Protection`)
            }
            return
          }
          if (ability.id === 'prov_roots_abundance') { queue(/^Abundance Lotus/); return }
          if (ability.id === 'prov_roots_havoc') { queue(/^Destruction Lotus/); return }
          if (ability.id === 'prov_writhe') { queue(/^(?:Abundance|Destruction) Lotus/); return }
          if (ability.id === 'prov_starfall_abundance') {
            rt.provForm = 'abundance'
            sim.log(`${self.name}: shifts to Abundance Form`)
            return
          }
          if (ability.id === 'prov_starfall_destruction') {
            rt.provForm = 'destruction'
            sim.log(`${self.name}: shifts to Destruction Form`)
            return
          }
          if (ability.id === 'prov_null') {
            for (const t of sim.livingEnemiesOf(self)) {
              if (t.kind !== 'char' || t.dead) continue
              sim.addBuff(t, { id: 'enemy_lockon', name: 'Lock-On', mods: [], turns: 4, sourceId: self.id, debuff: true } as never)
            }
            rt.provForce = 'prov_condemnation'
            sim.log(`${self.name}: Null — locks onto all targets; next action Eternal Condemnation`)
            return
          }
          if (ability.id === 'prov_condemnation') {
            sim.removeBuff(self, 'prov_condemn_bonus')
            for (const t of sim.allies('ally')) if (t.kind === 'char') sim.removeBuff(t, 'enemy_lockon')
            void targets
          }
        },
        onAllyDeath(sim, self, dead) {
          if (!/^(?:Abundance|Destruction) Lotus/.test(dead.name)) return
          const rt = sim.rt(self) as Record<string, unknown>
          const ids = ((rt.provLotusIds as string[] | undefined) ?? []).filter(id => id !== dead.id)
          rt.provLotusIds = ids
          sim.removeBuff(self, 'prov_lotus_guard')
          sim.applyFixedToughness(dead, self, 'Imaginary', 55)
          sim.log(`${self.name}: lotus ${dead.name} defeated — Toughness Protection dispelled, loses 55 Toughness`)
        },
      }
    })(),
  },
  // Paramount Bliss Inverted: Illwish Archlotus (Boss, Lightning): Rift Pistil single 400%; Siphon
  // Woe AoE (authored 200% Lightning); Incipient Bloom charge -> Euphoric Embrace (authored AoE
  // 300%); First Bloom stacks Wicked Grin (+10% DMG, max 10). Deviation: Happiness / Happiness
  // Puppet, Illwish Lotus summons, Punchline, Laughter's End, the Wicked Grin economy, All Wishes,
  // and Inverted Severance are not modelled.
  'Paramount Bliss Inverted: Illwish Archlotus': {
    abilities: [
      { id: 'illwish_rift', name: 'Rift Pistil', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Lightning' }] },
      { id: 'illwish_siphon', name: 'Siphon Woe', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.0, elem: 'Lightning' },
        { op: 'heal', frac: 0.005, to: 'self' },
      ] },
      { id: 'illwish_spray', name: 'Illwish Spray', targetRule: 'random', effects: [
        { op: 'bounce', mult: 2.0, hits: 2, elem: 'Lightning' },
        { op: 'debuff', to: 'targets', chance: 1.0, buff: { id: 'bliss', name: 'Bliss', mods: [], turns: 99, stacks: 2, maxStacks: 6 } },
      ] },
      { id: 'illwish_bloom', name: 'Incipient Bloom', targetRule: 'self', cast: 1, effects: [] },
      { id: 'illwish_embrace', name: 'Euphoric Embrace', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 6.0, elem: 'Lightning' },
      ] },
      { id: 'illwish_wicked', name: 'Wicked Grin', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'wicked_grin', name: 'Wicked Grin', mods: [{ stat: 'dmgAll', value: 0.10 }], stacks: 1, maxStacks: 10 } }] },
      { id: 'illwish_laughter', name: "Laughter's End", targetRule: 'self', effects: [] },
    ],
    // Rift Pistil -> Illwish Spray -> Siphon Woe -> Incipient Bloom (charge) -> Euphoric Embrace;
    // Euphoric Embrace applies Happiness Puppet to everyone while Wicked Grin is active.
    ai: sequenceAI(['illwish_rift', 'illwish_spray', 'illwish_siphon', 'illwish_bloom', 'illwish_embrace', 'illwish_wicked']),
    passive: {
      onTurnStart(sim, self) {
        // Bliss: at the start of a Bliss-afflicted character's turn, 2 Illwish Lotus spawn.
        const afflicted = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'bliss')).length
        for (let i = 0; i < afflicted * 2; i++) {
          const room = 5 - sim.allies(self.side).filter(u => !u.dead).length
          if (room <= 0) break
          const spec = enemyAtLevel('Illwish Lotus', self.base.level, 1)
          if (!spec) break
          sim.mechanics.spawnSummon(self, { ...spec, name: `Illwish Lotus${i > 0 ? ` #${i + 1}` : ''}`, wave: (self as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'illwish_spray') {
          // All Wishes: each Bliss application raises this unit's DMG (+2% stack).
          const applied = targets.filter(t => t.side === 'ally' && !t.dead).length
          for (let i = 0; i < applied; i++) {
            sim.addBuff(self, { id: 'all_wishes', name: 'All Wishes', mods: [{ stat: 'dmgAll', value: 0.02 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          }
          return
        }
        if (ability?.id !== 'illwish_embrace') return
        if (!sim.hasBuff(self, 'wicked_grin')) return
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          sim.addBuff(t, { id: 'happiness_puppet', name: 'Bliss Puppet', mods: [], turns: 99, debuff: true, sourceId: self.id } as never)
        }
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith('Illwish Lotus')) return
        const rt = sim.rt(self) as Record<string, unknown>
        const n = ((rt.laughStop as number) ?? 0) + 1
        rt.laughStop = n
        if (n < 6) return
        rt.laughStop = 0
        // Laughter's End: all allies take +20% DMG (Teasing, 2 turns); Wicked Grin is removed.
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          sim.addBuff(t, { id: 'hekates_tease', name: "Hekate's Tease", mods: [{ stat: 'vulnAll', value: 0.20 }], turns: 2, maxStacks: 5, debuff: true, sourceId: self.id } as never)
        }
        for (let i = 0; i < 10; i++) sim.removeBuff(self, 'wicked_grin')
        sim.log(`${self.name}: Laughter's End — all allies take +20% DMG (2 turns)`)
      },
    },
  },
  // Phantylia the Undying (Boss, Wind/Lightning/Imaginary): Acchata: Forming Winds single Wind
  // 300%; Cleansing Sweep AoE Wind 280%; Weaving Roots single Wind 300% + 30% Delay; Acchata:
  // Roaring Thunder single Lightning 380%; Furor blast Imaginary 300%/200%; Kalpa Descend lock-on;
  // Samsara -1 SP; Mend heals 50% Max HP; Black Prana's Snare marker. Deviation: Abundance/
  // Destruction Lotus summons, Bloom/Havoc, Repose, per-phase Max HP +35%, Starfall Mooncry, and her
  // 2 extra actions per turn are not modelled.
  'Phantylia the Undying': {
    abilities: [
      { id: 'phantylia_winds', name: 'Acchata: Forming Winds', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'phantylia_sweep', name: 'Cleansing Sweep', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Wind' }] },
      { id: 'phantylia_roots', name: 'Weaving Roots', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }, { op: 'delay', pct: 0.30 }] },
      { id: 'phantylia_thunder', name: 'Acchata: Roaring Thunder', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Lightning' }] },
      { id: 'phantylia_furor', name: 'Furor', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.0, elem: 'Imaginary' }] },
      { id: 'phantylia_kalpa', name: 'Kalpa Descend', targetRule: 'random', effects: [{ op: 'lockon' }] },
      { id: 'phantylia_samsara', name: 'Samsara', targetRule: 'single', effects: [{ op: 'sp', delta: -1 }] },
      { id: 'phantylia_snare', name: "Black Prana's Snare", targetRule: 'single', effects: [{ op: 'debuff', chance: 1.0, buff: { id: 'prana_siphon', name: 'Prana-Siphon', mods: [], turns: 2 } }] },
      { id: 'phantylia_mend', name: 'Mend', targetRule: 'self', effects: [{ op: 'heal', frac: 0.50 }] },
      { id: 'phantylia_bloom', name: 'Burgeoning Bloom', targetRule: 'self', effects: [{ op: 'summon', names: ['Abundance Lotus', 'Destruction Lotus'], count: 2 }] },
      { id: 'phantylia_starfall', name: 'Starfall, Mooncry', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Lightning' }] },
      { id: 'phantylia_arbor', name: 'Arbor Apotheosis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['phantylia_furor', 'phantylia_thunder', 'phantylia_starfall', 'phantylia_sweep', 'phantylia_roots', 'phantylia_arbor', 'phantylia_kalpa', 'phantylia_winds', 'phantylia_snare', 'phantylia_samsara', 'phantylia_mend', 'phantylia_bloom']),
  },
  // Pollux, Netherwing Husk, Ferry of Souls (Boss, Quantum): To Stay the Fallen single 300% converts
  // to Atrophy above 50% HP; To Bury the Slumbered AoE 800% converts to Atrophy above 50% HP; To
  // Mourn the Departing 30% Max HP Atrophy to 3 random targets; Bitterness Delivers Belated Evil
  // News advances allies. Inky Fog (DMG taken -90%) is modelled as an onSpawn self-buff. Deviation:
  // The Long Arms of Sorrow partner, Desperate Bubble, Fragrance of Death, Hastened Death DoT,
  // Indulging Slumber, the non-fatal Fragrance entry hit and the unquantified partner variants are
  // not modelled.
  'Pollux, Netherwing Husk, Ferry of Souls': {
    abilities: [
      { id: 'pollux_stay', name: 'To Stay the Fallen', targetRule: 'single', effects: [
        { op: 'atrophy', mult: 1.0, fromMaxHp: 0.15, to: 'targets', elem: 'Quantum', hpAbove: 0.5, fallbackMult: 3.0, label: 'To Stay the Fallen' },
      ] },
      { id: 'pollux_bury', name: 'To Bury the Slumbered', targetRule: 'aoe', effects: [
        { op: 'atrophy', mult: 2.0, fromMaxHp: 0.10, to: 'all', elem: 'Quantum', hpAbove: 0.5, fallbackMult: 8.0, fallbackShareAll: true, label: 'To Bury the Slumbered' },
      ] },
      { id: 'pollux_mourn', name: 'To Mourn the Departing', targetRule: 'random', effects: [{ op: 'atrophy', fromMaxHp: 0.30, hits: 3, to: 'random', elem: 'Quantum' }] },
      { id: 'pollux_bitterness', name: 'Bitterness Delivers Belated Evil News', targetRule: 'self', effects: [] },
      { id: 'pollux_aromatic', name: 'To Die in Aromatic Pain', targetRule: 'self', effects: [] },
      { id: 'pollux_deathwishes', name: 'Death Wishes For More Death', targetRule: 'self', effects: [] },
      { id: 'pollux_inky', name: 'Inky Fog of a Near-Death Dream', targetRule: 'self', effects: [] },
      { id: 'pollux_because', name: 'Because I Could Not Stop For Death', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const rrt = sim.rt(actor) as Record<string, unknown>
        if (rrt.polluxNextFragrance === true) return behavior.abilities.find(a => a.id === 'pollux_aromatic')
        if (sim.hasBuff(actor, 'pollux_fragrance')) return behavior.abilities.find(a => a.id === 'pollux_deathwishes')
        const seq = ['pollux_bury', 'pollux_stay', 'pollux_mourn', 'pollux_bitterness']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'inky_fog', name: 'Inky Fog of a Near-Death Dream', mods: [{ stat: 'mitigation', value: 0.90 }], turns: Infinity, sourceId: self.id })
        const rt = sim.rt(self) as Record<string, unknown>
        rt.polluxBubble = 0
        rt.polluxAllyHp = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).reduce((a, u) => a + u.hp, 0)
        rt.polluxNextFragrance = false
        rt.polluxFragranceActive = false
        rt.polluxFragranceTurns = 0
        const armSpec = enemyAtLevel('The Long Arms of Sorrow', self.base.level, 1)
        if (armSpec) {
          const arm = sim.mechanics.spawnSummon(self, { ...armSpec, name: 'The Long Arms of Sorrow', wave: (self as Unit & { wave?: number }).wave ?? 1 })
          rt.polluxPartnerId = arm.id
          sim.delay(arm, 0.30)
          sim.addBuff(arm, { id: 'inky_fog', name: 'Inky Fog of a Near-Death Dream', mods: [{ stat: 'mitigation', value: 0.90 }], turns: Infinity, sourceId: self.id })
        }
        sim.log(`${self.name} shrouds itself in Inky Fog (DMG taken -90%)`)
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.polluxFragranceActive === true && !sim.hasBuff(self, 'pollux_fragrance')) {
          rt.polluxFragranceActive = false
          rt.polluxFragranceTurns = 0
          sim.removeBuff(self, 'pollux_fragrance_spd')
          sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.12)), 'true', { floor: 0 })
          for (const a of sim.allies('ally')) if (a.kind === 'char' && !a.dead) sim.heal(a, a.maxHp, self)
          sim.log(`${self.name}: Fragrance of Death dispelled — 12% Max HP DMG, targets restored to full HP`)
        }
        const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
        const cur = chars.reduce((s, u) => s + u.hp, 0)
        const prev = (rt.polluxAllyHp as number) ?? cur
        const maxTotal = chars.reduce((s, u) => s + u.maxHp, 0) || 1
        if (prev > cur) {
          let charge = ((rt.polluxBubble as number) ?? 0) + ((prev - cur) / maxTotal) * 100 * 0.45
          if (charge >= 100 && !sim.hasBuff(self, 'pollux_fragrance')) {
            charge = 0
            rt.polluxNextFragrance = true
            sim.advance(self, 1.0)
            sim.log(`${self.name}: Desperate Bubble reaches the limit — advances 100%, enters Fragrance of Death next turn`)
          }
          rt.polluxBubble = charge
        }
        rt.polluxAllyHp = cur
      },
      onTurnEnd(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        if (!sim.hasBuff(self, 'pollux_fragrance')) return
        const turns = Number(rt.polluxFragranceTurns ?? 0) + 1
        rt.polluxFragranceTurns = turns
        if (turns < 2) return
        const extra = (turns - 1) * 0.05
        sim.addBuff(self, { id: 'pollux_fragrance_spd', name: 'Fragrance of Death', mods: [{ stat: 'spdPct', value: 0.10 + extra }], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name}: Fragrance of Death SPD rises to +${Math.round((0.10 + extra) * 100)}%`)
      },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability) return
        const id = ability.id
        const rt = sim.rt(self) as Record<string, unknown>
        const applyHastened = (t: Unit) => {
          if (t.dead || t.side !== 'ally' || t.kind !== 'char') return
          sim.applyOrRefreshDot(t, { kind: 'HastenedDeath', elem: 'Quantum', turns: 999, baseDmg: 0, sourceUnit: self })
        }
        if (id === 'pollux_stay') {
          const t = targets.find(x => x.side === 'ally' && x.kind === 'char' && !x.dead)
          if (t) applyHastened(t)
          return
        }
        if (id === 'pollux_bury') {
          for (const t of sim.allies('ally')) if (t.kind === 'char') applyHastened(t)
          return
        }
        if (id === 'pollux_bitterness') {
          const pid = rt.polluxPartnerId as string | undefined
          const arm = pid ? sim.allies('enemy').find(u => u.id === pid && !u.dead) : undefined
          if (arm) {
            sim.advance(arm, 1.0)
            sim.addBuff(arm, { id: 'pollux_enhanced', name: 'Enhanced', mods: [{ stat: 'dmgAll', value: 0.30 }], turns: 3, sourceId: self.id })
            sim.log(`${self.name}: The Long Arms of Sorrow enhanced and advanced 100%`)
          }
          return
        }
        if (id === 'pollux_aromatic') {
          rt.polluxNextFragrance = false
          sim.removeBuff(self, 'pollux_next_fragrance')
          sim.removeBuff(self, 'inky_fog')
          const pid = rt.polluxPartnerId as string | undefined
          const arm = pid ? sim.allies('enemy').find(u => u.id === pid) : undefined
          if (arm && !arm.dead) sim.removeBuff(arm, 'inky_fog')
          sim.addBuff(self, { id: 'pollux_fragrance', name: 'Fragrance of Death', mods: [], turns: 3, sourceId: self.id })
          sim.addBuff(self, { id: 'pollux_fragrance_spd', name: 'Fragrance of Death', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
          rt.polluxFragranceActive = true
          rt.polluxFragranceTurns = 0
          for (const t of sim.allies('ally')) {
            if (t.kind !== 'char' || t.dead) continue
            sim.atrophyDamage(self, t, Math.max(0, t.hp - 1), { elem: 'Quantum', label: 'To Die in Aromatic Pain' })
            if (t.dead) continue
            sim.addBuff(t, { id: 'indulging_slumber', name: 'Indulging Slumber', mods: [{ stat: 'dmgAll', value: -0.90 }], turns: Infinity, sourceId: self.id, debuff: true })
            applyHastened(t)
          }
          return
        }
        if (id === 'pollux_deathwishes') {
          for (const t of sim.allies('ally')) {
            if (t.kind !== 'char' || t.dead) continue
            sim.atrophyDamage(self, t, Math.floor(t.maxHp * 0.30), { elem: 'Quantum', label: 'Death Wishes For More Death' })
            if (t.dead) continue
            if (sim.hasBuff(t, 'indulging_slumber')) {
              sim.atrophyDamage(self, t, Math.floor(t.maxHp * 0.15), { elem: 'Quantum', label: 'Death Wishes For More Death' })
              if (t.dead) continue
              sim.applyDebuff(self, t, 1.2, () => {
                sim.applyOrRefreshDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: Math.round(sim.effAtk(self) * 1.0), stackAdd: 1, stackCap: 5, sourceUnit: self })
                sim.delay(t, 2.0)
              }, 'Entanglement', 'Control')
            }
            applyHastened(t)
          }
          return
        }
        if (id === 'pollux_mourn') {
          const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
          for (let i = 0; i < Math.min(3, chars.length); i++) {
            const idx = sim.rngInt(chars.length - i)
            const t = chars.splice(idx, 1)[0]!
            applyHastened(t)
          }
        }
      },
    },
  },
  // Shadow of "Feixiao" (Boss, Wind): Gunblade: Swordfang 350%; Great Ax: Irontalon 400% +
  // Weaken (-20% DMG dealt 2t); Heaven's Binds grants an additional action and resonates with
  // living Ecliptic parts (Nebula Devourer Outrage, Planeshred Claws +50% DMG, Worldpurge Tail
  // Weaken, restores their Toughness); Wreathed in Storm makes the boss untargetable, dispels the
  // parts' Weakness Break, and forces next action Sweep the Heavens, Swallow the Earth (450% AoE
  // +250%/350%/250% per unbroken Nebula/Planeshred/Worldpurge part, enhancing those parts; when
  // an enhanced part is Weakness Broken the whole party advances 25%; already-broken parts restore
  // Toughness); Passing Tempest 360% AoE; Safeguard shared passive. Deviation: Seance shared-HP
  // routing with the parts and exact Surging Gale identity stay as authored approximations.
  'Shadow of "Feixiao"': {
    abilities: [
      { id: 'feixiaoS_swordfang', name: 'Gunblade: Swordfang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Wind' }] },
      { id: 'feixiaoS_irontalon', name: 'Great Ax: Irontalon', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'feixiaoS_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } }] },
      { id: 'feixiaoS_tempest', name: 'Passing Tempest', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Wind' }] },
      { id: 'feixiaoS_wreathed', name: 'Wreathed in Storm', targetRule: 'self', effects: [] },
      { id: 'feixiaoS_sweep', name: 'Sweep the Heavens, Swallow the Earth', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Wind' }] },
      { id: 'feixiaoS_heavenbinds', name: "Heaven's Binds", targetRule: 'self', effects: [{ op: 'extraAction', to: 'self' }] },
      { id: 'feixiaoS_beastbond', name: 'Beastbond Strike', targetRule: 'self', effects: [] },
      { id: 'feixiaoS_safeguard', name: 'Safeguard', targetRule: 'self', effects: [] },
      { id: 'feixiaoS_seance', name: 'Seance', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.feixiaoForce as string | undefined
        if (forced) { r.feixiaoForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['feixiaoS_wreathed', 'feixiaoS_tempest', 'feixiaoS_irontalon', 'feixiaoS_swordfang', 'feixiaoS_heavenbinds']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const sg = safeguard()
      const PART_NAMES = ['Nebula Devourer', 'Planeshred Claws', 'Worldpurge Tail'] as const
      const parts = (sim: SimApi, self: Unit): Array<{ u: Unit; name: typeof PART_NAMES[number] }> => {
        const out: Array<{ u: Unit; name: typeof PART_NAMES[number] }> = []
        for (const n of PART_NAMES) {
          const u = sim.allies(self.side).find(x => !x.dead && x.name.startsWith(n))
          if (u) out.push({ u, name: n })
        }
        return out
      }
      return {
        ...sg,
        onSpawn(sim: SimApi, self: Unit) {
          sg.onSpawn?.(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          rt.feixiaoForce = undefined
          self.untargetable = false
          sim.log(`${self.name}: Safeguard; Ecliptic Inner Beast resonance standby`)
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          const live = parts(sim, self)
          if (ability.id === 'feixiaoS_wreathed') {
            self.untargetable = true
            rt.feixiaoForce = 'feixiaoS_sweep'
            for (const { u } of live) if (u.broken) sim.restoreToughness(u)
            sim.log(`${self.name}: Wreathed in Storm — untargetable until next action, parts' Weakness Break dispelled; Sweep the Heavens, Swallow the Earth next`)
            return
          }
          if (ability.id === 'feixiaoS_sweep') {
            self.untargetable = false
            let bonus = 0
            for (const { u, name } of live) {
              if (u.broken) { sim.restoreToughness(u); continue }
              const b = name === 'Nebula Devourer' ? 2.5 : name === 'Planeshred Claws' ? 3.5 : 2.5
              bonus += b
              sim.addBuff(u, { id: 'beastbond_enhanced', name: 'Enhanced', mods: [], turns: Infinity, sourceId: self.id })
            }
            for (let i = 0; i < live.filter(x => !x.u.broken).length; i++) {
              const b = live.filter(x => !x.u.broken)[i]!
              const mult = b.name === 'Planeshred Claws' ? 3.5 : 2.5
              sim.hitAoe(self, { type: 'skill', mult, elem: 'Wind', canCrit: false, toughDmg: 0, label: 'Sweep the Heavens, Swallow the Earth' })
            }
            void bonus
            sim.log(`${self.name}: Sweep the Heavens, Swallow the Earth — enhanced unbroken parts; broken parts restore Toughness`)
            return
          }
          if (ability.id === 'feixiaoS_heavenbinds') {
            const names = new Set(live.map(x => x.name))
            for (const { u } of live) {
              sim.addBuff(u, { id: 'feixiao_resonance', name: 'Resonate', mods: [], turns: 1, sourceId: self.id })
              if (u.broken) sim.restoreToughness(u)
            }
            if (names.has('Planeshred Claws')) sim.addBuff(self, { id: 'beastbond_resonance', name: 'Beastbond Resonance (Planeshred)', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1, sourceId: self.id })
            for (const t of sim.allies('ally')) {
              if (t.dead || t.kind !== 'char') continue
              if (names.has('Nebula Devourer')) sim.addBuff(t, { id: 'outrage', name: 'Outrage', mods: [], turns: 2, sourceId: self.id, debuff: true })
              if (names.has('Worldpurge Tail')) sim.addBuff(t, { id: 'feixiaoS_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2, sourceId: self.id, debuff: true })
            }
            sim.log(`${self.name}: Heaven's Binds - additional action; Beastbond Strike resonance (${[...names].join(', ') || 'no parts'})`)
          }
        },
        onAllyBreak(sim: SimApi, self: Unit, ally: Unit) {
          if (!PART_NAMES.some(n => ally.name.startsWith(n)) || !ally.buffs.some(b => b.id === 'beastbond_enhanced')) return
          sim.removeBuff(ally, 'beastbond_enhanced')
          for (const t of sim.allies('ally')) if (t.kind === 'char' && !t.dead) sim.advance(t, 0.25)
          sim.log(`${self.name}: enhanced ${ally.name} Weakness Broken — whole party advances 25%`)
        },
        onBreak(sim: SimApi, self: Unit, elem: Elem) {
          sg.onBreak?.(sim, self, elem)
          const rt = sim.rt(self) as Record<string, unknown>
          rt.feixiaoForce = undefined
          self.untargetable = false
          sim.log(`${self.name}: Weakness Break removes additional actions / untargetable window`)
        },
        onRecover(sim: SimApi, self: Unit) {
          sg.onRecover?.(sim, self)
        },
      }
    })(),
  },
  // Silver Knight of Virtuous Gallantry (Boss, Physical): Piety single 360%; Imbue Devotion blast
  // 350%/250%; So Cometh Beauty's Knight AoE 120%; Diadem of the Stale self Shield 15% Max HP.
  // Deviation: the Speartip / Shield / The Honored statue summons, Soulfreed, the three Combat
  // Stances, Toughness Protection, killing-blow talents, and Apocalyptic Shadow toughness scaling
  // are not modelled.
  'Silver Knight of Virtuous Gallantry': {
    abilities: [
      { id: 'knight_piety', name: 'Piety', targetRule: 'single', effects: [{ op: 'attack', mult: 3.6, elem: 'Physical' }] },
      { id: 'knight_imbue', name: 'Imbue Devotion', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.5, adjMult: 2.5, elem: 'Physical' }] },
      { id: 'knight_hymn', name: 'Hymn of Gorgeous Courage', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Physical' }] },
      { id: 'knight_diadem', name: 'Diadem of the Stale', targetRule: 'self', effects: [{ op: 'shield', frac: 0.15 }] },
      { id: 'knight_lance', name: "Lance's Summon", targetRule: 'self', effects: [{ op: 'summon', names: ['"Speartip"'], count: 4 }] },
      { id: 'knight_sweeping', name: 'Sweeping Lance', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 10.0, elem: 'Physical' }] },
      { id: 'knight_shield', name: "Shield's Summon", targetRule: 'self', effects: [{ op: 'summon', names: ['"The Shield"'], count: 4 }] },
      { id: 'knight_retribution', name: "Shield's Retribution", targetRule: 'self', effects: [] },
      { id: 'knight_honored', name: 'Honored Multitudes', targetRule: 'self', effects: [{ op: 'summon', names: ['"The Honored"'], count: 4 }] },
      { id: 'knight_strength', name: 'Strength of Honor', targetRule: 'self', effects: [] },
      { id: 'knight_soulregain', name: 'Soul Regained', targetRule: 'self', effects: [] },
      { id: 'knight_fate', name: 'Undeniable Fate', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.2, elem: 'Physical' }] },
      { id: 'knight_soulfreed', name: 'Soulfreed', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.knightForceFate === true) {
          r.knightForceFate = false
          return behavior.abilities.find(a => a.id === 'knight_fate')
        }
        const stance = String(r.knightStance ?? 'wrath')
        const count = (prefix: string) => sim.allies(actor.side).filter(u => !u.dead && u.name.startsWith(prefix)).length
        if (stance === 'wrath') {
          if (count('"Speartip"') < 4) return behavior.abilities.find(a => a.id === 'knight_lance')
          return behavior.abilities.find(a => a.id === 'knight_sweeping')
        }
        if (stance === 'harvest') {
          if (count('"The Shield"') < 4) return behavior.abilities.find(a => a.id === 'knight_shield')
          if (r.knightRetributionPending !== false) return behavior.abilities.find(a => a.id === 'knight_retribution')
          return behavior.abilities.find(a => a.id === (r.patternIndex as number % 2 === 0 ? 'knight_hymn' : 'knight_imbue'))
        }
        if (count('"The Honored"') < 4) return behavior.abilities.find(a => a.id === 'knight_honored')
        if (r.knightStrengthUsed !== true) return behavior.abilities.find(a => a.id === 'knight_strength')
        return behavior.abilities.find(a => a.id === 'knight_piety')
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.knightStance = 'wrath'
        rt.knightStanceTurns = 3
        rt.knightSoulIds = [] as string[]
        rt.knightSoulPower = 0
        sim.addBuff(self, { id: 'knight_wrath', name: 'Chivalric Wrath', mods: [{ stat: 'mitigation', value: 0.10 }], turns: Infinity, sourceId: self.id })
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const turns = Number(rt.knightStanceTurns ?? 0) - 1
        rt.knightStanceTurns = turns
        if (turns > 0) return
        // Soul Regained: destroy remaining statues, reclaim Soulfreed, rotate stance.
        const ids = (rt.knightSoulIds as string[] | undefined) ?? []
        let reclaimed = 0
        for (const u of [...sim.allies(self.side)]) {
          if (u.dead || u.id === self.id) continue
          if (!/^"(?:Speartip|The Shield|The Honored)"/.test(u.name)) continue
          if (ids.includes(u.id)) { reclaimed++; ids.splice(ids.indexOf(u.id), 1) }
          sim.unregisterUnit(u.id, { reclaimed: true })
        }
        rt.knightSoulIds = ids
        if (reclaimed > 0) {
          rt.knightSoulPower = Math.min(4, reclaimed)
          const mods = [{ stat: 'dmgAll' as const, value: 0.08 * Math.min(4, reclaimed) }]
          sim.addBuff(self, { id: 'knight_soul_power', name: 'Soul Enhancement', mods, turns: 1, sourceId: self.id })
          sim.log(`${self.name}: Soul Regained — reclaimed ${reclaimed} Soulfreed (+${Math.round(8 * Math.min(4, reclaimed))}% DMG next turn)`)
        }
        const phase2 = (self.hpPhaseIndex ?? 0) >= 1 || sim.mechanics.hpBar(self) >= 3
        const cur = String(rt.knightStance ?? 'wrath')
        const next = phase2
          ? (cur === 'honor' ? 'harvest' : cur === 'harvest' ? 'wrath' : 'honor')
          : (cur === 'wrath' ? 'harvest' : 'wrath')
        rt.knightStance = next
        rt.knightStanceTurns = 3
        rt.knightRetributionPending = next === 'harvest'
        rt.knightStrengthUsed = false
        sim.removeBuff(self, 'knight_wrath')
        sim.removeBuff(self, 'knight_harvest')
        sim.removeBuff(self, 'knight_honor')
        if (next === 'wrath') sim.addBuff(self, { id: 'knight_wrath', name: 'Chivalric Wrath', mods: [{ stat: 'mitigation', value: 0.10 }], turns: Infinity, sourceId: self.id })
        else if (next === 'harvest') sim.addBuff(self, { id: 'knight_harvest', name: 'Golden Harvest', mods: [{ stat: 'dmgAll', value: 0.10 }, { stat: 'spdPct', value: 0.05 }], turns: Infinity, sourceId: self.id })
        else sim.addBuff(self, { id: 'knight_honor', name: 'Medal of Honor', mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name}: switches combat stance to ${next}`)
      },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        const ids = (rt.knightSoulIds as string[] | undefined) ?? []
        if (ability.id === 'knight_lance' || ability.id === 'knight_shield' || ability.id === 'knight_honored') {
          const prefix = ability.id === 'knight_lance' ? '"Speartip"' : ability.id === 'knight_shield' ? '"The Shield"' : '"The Honored"'
          const fresh = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith(prefix) && !ids.includes(u.id))
          const phase2 = (self.hpPhaseIndex ?? 0) >= 1 || sim.mechanics.hpBar(self) >= 3
          for (const u of phase2 ? fresh : fresh.slice(0, 1)) {
            ids.push(u.id)
            sim.addBuff(u, { id: 'soulfreed', name: 'Soulfreed', mods: [], turns: Infinity, sourceId: self.id })
          }
          rt.knightSoulIds = ids
          const spears = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('"Speartip"')).length
          if (spears >= 4) {
            if (!sim.hasBuff(self, 'knight_spear_guard')) sim.addBuff(self, { id: 'knight_spear_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
          } else sim.removeBuff(self, 'knight_spear_guard')
          return
        }
        if (ability.id === 'knight_retribution') {
          rt.knightRetributionPending = false
          const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
          const shields = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('"The Shield"'))
          for (let i = 0; i < shields.length && i < chars.length; i++) {
            const sh = shields[shields.length - 1 - i]!
            const ch = chars[i]!
            sim.addTargetOverride(ch, sh, 1)
            if (!sh.weaknesses.includes(ch.elem)) sh.weaknesses.push(ch.elem)
          }
          sim.log(`${self.name}: Shield's Retribution — Shields taunt the corresponding targets`)
          return
        }
        if (ability.id === 'knight_strength') {
          rt.knightStrengthUsed = true
          rt.knightForceFate = true
          self.untargetable = true
          sim.addBuff(self, { id: 'knight_unselectable', name: 'Strength of Honor', mods: [], turns: 1, sourceId: self.id })
          sim.log(`${self.name}: Strength of Honor — Undeniable Fate next turn`)
          return
        }
        if (ability.id === 'knight_soulregain') {
          for (const u of sim.allies(self.side)) {
            if (u.dead || !ids.includes(u.id)) continue
            ids.splice(ids.indexOf(u.id), 1)
            sim.unregisterUnit(u.id, { reclaimed: true })
          }
          rt.knightSoulIds = ids
          return
        }
        if (ability.id === 'knight_fate') {
          self.untargetable = false
          sim.removeBuff(self, 'knight_unselectable')
          const wreath = self.buffs.find(b => b.id === 'knight_wreath')?.stacks ?? 0
          for (let i = 0; i < wreath; i++) sim.hitAoe(self, { type: 'skill', mult: 1.0, elem: 'Physical', toughDmg: 0, label: 'Undeniable Fate' })
          void targets
        }
      },
      onBreak(sim, self) {
        if (!self.untargetable && !sim.hasBuff(self, 'knight_unselectable')) return
        self.untargetable = false
        sim.removeBuff(self, 'knight_unselectable')
      },
      onAllyDeath(sim, self, dead) {
        const rt = sim.rt(self) as Record<string, unknown>
        const ids = (rt.knightSoulIds as string[] | undefined) ?? []
        if (!ids.includes(dead.id)) return
        ids.splice(ids.indexOf(dead.id), 1)
        rt.knightSoulIds = ids
        // Soul Enhancement to all targets (player characters): +5% DMG per Soulfreed death.
        for (const c of sim.allies('ally')) {
          if (c.kind !== 'char' || c.dead) continue
          sim.addBuff(c, { id: 'soul_enhancement', name: 'Soul Enhancement', mods: [{ stat: 'dmgAll', value: 0.05 }], turns: 3, stacks: 1, maxStacks: 20, sourceId: self.id })
        }
        sim.log(`${self.name}: Soulfreed statue defeated — Soul Enhancement (+5% DMG)`)
      },
    },
  },
  // Sky-Shrouding Stardevourer Swarm (Boss, Quantum): Swarm King Cannon 350%; Radiating Venom 300%
  // + Entanglement + Gnaw Sting; Pyrolysis Death Beam 450%/350%; Cannibalism spends Insect Eggs to
  // add Growth Hormones; Nesting Incubation charges (Toughness Protection + 7 eggs) into Ovum of
  // Collapsed Star 600%; Devoured by the Swarm spawns a Lesser Sting per attack and on Weakness
  // Break damages/vulnerates/breaks other Swarm units; Infinite Propagation gains 4 eggs at turn
  // end; Gnaw/Lesser Sting deaths reduce boss Toughness by 50 (ignores protection).
  'Sky-Shrouding Stardevourer Swarm': {
    abilities: [
      { id: 'swarmK_cannon', name: 'Swarm King Cannon', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'swarmK_venom', name: 'Radiating Venom', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }, { op: 'control', kind: 'Entanglement', chance: 1.0, mult: 0.6, delayPct: 0.50 }, { op: 'summon', names: ['Gnaw Sting'], count: 1 }] },
      { id: 'swarmK_beam', name: 'Pyrolysis Death Beam', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.5, adjMult: 3.5, elem: 'Quantum' }] },
      { id: 'swarmK_nesting', name: 'Nesting Incubation', targetRule: 'self', effects: [] },
      { id: 'swarmK_ovum', name: 'Ovum of Collapsed Star', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 6.0, elem: 'Quantum' }] },
      { id: 'swarmK_cannibalism', name: 'Cannibalism', targetRule: 'self', effects: [] },
      { id: 'swarmK_devoured', name: 'Devoured by the Swarm', targetRule: 'self', effects: [] },
      { id: 'swarmK_propagation', name: 'Infinite Propagation', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.swarmForce === 'swarmK_ovum') {
          r.swarmForce = undefined
          return behavior.abilities.find(a => a.id === 'swarmK_ovum')
        }
        const summons = sim.allies(actor.side).filter(u => !u.dead && /^(?:Gnaw|Lesser) Sting/.test(u.name))
        const eggs = Number(r.swarmEggs ?? 0)
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        if (idx % 5 === 0) return behavior.abilities.find(a => a.id === 'swarmK_nesting')
        if (idx % 5 === 3 && eggs > 0 && summons.some(u => (u.buffs.find(b => b.id === 'swarm_growth')?.stacks ?? 0) < 3)) {
          return behavior.abilities.find(a => a.id === 'swarmK_cannibalism')
        }
        const seq = ['swarmK_beam', 'swarmK_venom', 'swarmK_cannon']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        sim.rt(self).swarmEggs = 0
        sim.log(`${self.name}: Devoured by the Swarm / Infinite Propagation active`)
      },
      onHitTaken(sim, self, attacker, ability) {
        if (self.dead) return
        // Infinite Propagation: lose 1 Insect Egg when attacked by Entomon Eulogy or Decay Eulogy.
        const attackerName = attacker?.name ?? ''
        const abilityName = (ability as any)?.name ?? ''
        const eulogyHit = abilityName === 'Entomon Eulogy' || abilityName === 'Decay Eulogy'
        if (eulogyHit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.swarmEggs = Math.max(0, Number(rt.swarmEggs ?? 0) - 1)
          sim.log(`${self.name}: Infinite Propagation — Insect Egg lost to ${attackerName} (eggs ${rt.swarmEggs})`)
        }
        const stings = sim.allies(self.side).filter(u => !u.dead && /^(?:Gnaw|Lesser) Sting/.test(u.name))
        if (stings.length >= 4) return
        const spec = enemyAtLevel('Lesser Sting', self.base.level, 1)
        if (!spec) return
        const u = sim.mechanics.spawnSummon(self, { ...spec, name: 'Lesser Sting', wave: (self as Unit & { wave?: number }).wave ?? 1 })
        if (!u.weaknesses.length) u.weaknesses = [...self.weaknesses]
        sim.log(`${self.name}: Devoured by the Swarm — summons Lesser Sting`)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability.id === 'swarmK_venom') {
          const gnaw = [...sim.allies(self.side)].reverse().find(u => !u.dead && u.name.startsWith('Gnaw Sting'))
          if (gnaw) sim.immediateAction(gnaw)
          return
        }
        if (ability.id === 'swarmK_nesting') {
          rt.swarmEggs = Math.max(0, Number(rt.swarmEggs ?? 0)) + 7
          rt.swarmForce = 'swarmK_ovum'
          sim.addBuff(self, { id: 'swarm_nesting_guard', name: 'Toughness Protection', mods: [], turns: 2, toughnessImmune: true, sourceId: self.id } as never)
          sim.delay(self, 0.25)
          sim.log(`${self.name}: Nesting Incubation — Insect Eggs ${rt.swarmEggs}, Toughness Protection; next action Ovum of Collapsed Star (delayed 25%)`)
          return
        }
        if (ability.id === 'swarmK_ovum') {
          sim.removeBuff(self, 'swarm_nesting_guard')
          rt.swarmForce = undefined
          return
        }
        if (ability.id === 'swarmK_cannibalism') {
          let eggs = Number(rt.swarmEggs ?? 0)
          for (const u of sim.allies(self.side)) {
            if (u.dead || !/^(?:Gnaw|Lesser) Sting/.test(u.name)) continue
            if (eggs <= 0) break
            const cur = u.buffs.find(b => b.id === 'swarm_growth')?.stacks ?? 0
            if (cur >= 3) continue
            eggs--
            sim.addBuff(u, { id: 'swarm_growth', name: 'Growth Hormones', mods: [], turns: Infinity, stacks: 1, maxStacks: 3, sourceId: self.id })
            const after = u.buffs.find(b => b.id === 'swarm_growth')?.stacks ?? cur + 1
            if (after >= 3) {
              if (u.name.startsWith('Lesser Sting')) sim.queueEnemyExtra(u)
              else sim.addBuff(u, { id: 'swarm_growth_ready', name: 'Growth Hormones (3)', mods: [], turns: Infinity, sourceId: self.id })
              sim.log(`${u.name}: Growth Hormones 3 — ${u.name.startsWith('Lesser Sting') ? 'immediate action' : 'attacks may inflict Entanglement'}`)
            }
          }
          rt.swarmEggs = eggs
          sim.log(`${self.name}: Cannibalism — enhances Swarm summons (Insect Eggs left ${eggs})`)
        }
      },
      onAllyAttack(sim, self, attacker, targets) {
        if (!attacker.name.startsWith('Gnaw Sting') || !attacker.buffs.some(b => b.id === 'swarm_growth_ready')) return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally' || t.kind !== 'char') continue
          if (sim.rng() > 1.0) continue
          sim.applyOrRefreshDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, sourceUnit: attacker, stackAdd: 1, stackCap: 5, turnsMode: 'replace', baseDmg: Math.round(sim.effAtk(attacker) * 0.6) })
          sim.delay(t, 0.50)
        }
      },
      onTurnEnd(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.swarmEggs = Math.max(0, Number(rt.swarmEggs ?? 0)) + 4
        sim.log(`${self.name}: Infinite Propagation — Insect Eggs ${rt.swarmEggs}`)
      },
      onBreak(sim, self) {
        for (const a of [...sim.allies(self.side)]) {
          if (a.dead || a.id === self.id) continue
          const amt = Math.max(1, Math.floor(a.maxHp * 0.05))
          sim.hpDamage(a, amt, 'true', { floor: 0 })
          const prev = a.buffs.find(b => b.id === 'devoured_vuln')
          const nextStacks = Math.min(10, (prev?.stacks ?? 0) + 3)
          if (prev) prev.stacks = nextStacks
          else sim.addBuff(a, { id: 'devoured_vuln', name: 'Devoured Vulnerability', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, stacks: nextStacks, maxStacks: 10, sourceId: self.id, debuff: true })
          if (!a.broken) sim.scriptedBreak(a, 'Quantum')
        }
        sim.log(`${self.name}: Devoured by the Swarm — Weakness Break damages/vulnerates/breaks Swarm summons`)
      },
      onAllyDeath(sim, self, dead) {
        if (dead.id === self.id || !/^(?:Gnaw|Lesser) Sting/.test(dead.name)) return
        sim.applyFixedToughness(dead, self, 'Quantum', 50)
        if (dead.name.startsWith('Lesser Sting')) (sim as any).gainSp?.(1)
        sim.log(`${self.name}: ${dead.name} defeated — loses 50 Toughness (ignores Toughness Protection)${dead.name.startsWith('Lesser Sting') ? ', +1 SP' : ''}`)
      },
    },
  },
  // Soulhook Sovereign (Boss, Lightning): Midnight Tumult single 250% + Shock; Caressing Moonlight
  // blast 250%/175%; Seething Whisper of the Fallen AoE 250% + Shock. Deviation: the Soulcaller
  // elite summons (Blaze/Ice Out of Space, Beyond Overcooked, Shell of Faded Rage), weakness
  // transfer + Sanguine Gaze, Soulcaller HP-share, and Tremble / Cruelty extra attacks are not
  // modelled.
  'Soulhook Sovereign': {
    abilities: [
      { id: 'soulhook_whisper', name: 'Seething Whisper of the Fallen', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Lightning' },
        { op: 'dot', kind: 'Shock', mult: 0.5, turns: 3, chance: 1.0 },
      ] },
      { id: 'soulhook_moonlight', name: 'Caressing Moonlight', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.75, elem: 'Lightning' }] },
      { id: 'soulhook_tumult', name: 'Midnight Tumult', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }, { op: 'dot', kind: 'Shock', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'soulhook_mockery', name: 'Silent and Sharp Mockery', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Lightning' }] },
      { id: 'soulhook_spirit', name: 'Spirit Whisper', targetRule: 'single', effects: [
        { op: 'debuff', chance: 1.2, buff: { id: 'soulhook_domination', name: 'Dominated', mods: [], turns: 3 } },
        { op: 'advance', to: 'targets', pct: 1.0 },
      ] },
      { id: 'soulhook_psych', name: 'Psychological Suggestion', targetRule: 'aoe', effects: [
        { op: 'debuff', chance: 1.2, buff: { id: 'soulhook_psych_suggestion', name: 'Psychological Suggestion', mods: [], turns: 3 } },
        { op: 'countdown', name: 'Revelation', spd: 100 },
      ] },
      { id: 'soulhook_understudy', name: 'Puppet Understudy', targetRule: 'self', effects: [] },
      { id: 'soulhook_tremble', name: 'Tremble', targetRule: 'self', effects: [] },
      { id: 'soulhook_cruelty', name: 'Cruelty', targetRule: 'self', effects: [] },
      { id: 'soulhook_soulcaller', name: 'Soulcaller', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const seq = ['soulhook_whisper', 'soulhook_moonlight', 'soulhook_tumult', 'soulhook_mockery', 'soulhook_spirit', 'soulhook_psych', 'soulhook_understudy']
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.soulhookForceWhisper === true) { r.soulhookForceWhisper = false; return behavior.abilities.find(a => a.id === 'soulhook_tumult') }
        const id = seq[(rt.patternIndex ?? 0) % seq.length]!
        rt.patternIndex = (rt.patternIndex ?? 0) + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: ((): EnemyPassive => {
      const summonPair = (sim: SimApi, self: Unit, phase: number): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        const specs = phase === 1
          ? [{ name: 'Blaze Out of Space', weak: ['Physical', 'Imaginary'] as Elem[] }, { name: 'Ice Out of Space', weak: ['Fire', 'Wind'] as Elem[] }]
          : [{ name: 'Dreamjolt Troupe\'s Beyond Overcooked', weak: ['Physical', 'Imaginary'] as Elem[] }, { name: 'Memory Zone Meme "Shell of Faded Rage"', weak: ['Fire', 'Wind'] as Elem[] }]
        const ids: string[] = []
        for (let i = 0; i < specs.length; i++) {
          const sp = specs[i]!
          const spec = enemyAtLevel(sp.name, self.base.level, 1)
          if (!spec) continue
          const u = sim.mechanics.spawnSummon(self, { ...spec, name: sp.name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
          u.weaknesses = [...new Set([...u.weaknesses, ...sp.weak, ...soulWeak])]
          sim.addBuff(u, { id: 'madden', name: 'Madden', mods: [], turns: Infinity, sourceId: self.id })
          ids.push(u.id)
          if (phase === 1) {
            if (i === 0) sim.advance(u, 0.25)
            else sim.delay(u, 0.25)
          } else {
            if (i === 0) sim.advance(u, 1.0)
            else sim.advance(u, 0.25)
          }
        }
        rt.soulSummonIds = ids
        if (phase === 1) sim.delay(self, 0.50)
        sim.log(`${self.name}: Soulcaller summons ${specs.map(s => s.name).join(' and ')}`)
      }
      let soulWeak: Elem[] = []
      const forceDominatedBasic = (sim: SimApi, t: Unit): void => {
        if (t.dead || t.side !== 'ally' || t.kind !== 'char') return
        const pool = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== t.id)
        if (pool.length) {
          const victim = pool[sim.rngInt(pool.length)]!
          sim.hit(t, victim, { type: 'basic', mult: 1.0, elem: t.elem ?? 'Physical', label: 'Dominated' })
        }
      }
      return {
        onSpawn(sim, self) {
          const rt = sim.rt(self) as Record<string, unknown>
          soulWeak = [...self.weaknesses]
          rt.soulPhase = 1
          rt.soulSummonIds = []
          self.weaknesses = []
          summonPair(sim, self, 1)
        },
        onTurnStart(sim, self) {
          const rt = sim.rt(self) as Record<string, unknown>
          const phase = ((self.hpPhaseIndex ?? 0) >= 1 || sim.mechanics.hpBar(self) >= 2) ? 2 : 1
          if (phase === 2 && rt.soulPhase === 1) {
            rt.soulPhase = 2
            const old = (rt.soulSummonIds as string[] | undefined) ?? []
            for (const u of [...sim.allies(self.side)]) if (old.includes(u.id)) sim.unregisterUnit(u.id)
            summonPair(sim, self, 2)
          }
        },
        onAfterAttack(sim, self, targets, ability) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          if (ability.id === 'soulhook_understudy') {
            const ids = (rt.soulSummonIds as string[] | undefined) ?? []
            for (const u of sim.allies(self.side)) {
              if (u.dead || !ids.includes(u.id)) continue
              sim.addBuff(u, { id: 'madden', name: 'Madden', mods: [], turns: Infinity, sourceId: self.id })
            }
            return
          }
          if (ability.id === 'soulhook_spirit') {
            for (const t of targets) {
              const b = t.buffs.find(x => x.id === 'soulhook_domination')
              if (!b) continue
              const rec = b as unknown as { forced?: boolean }
              if (rec.forced) continue
              rec.forced = true
              forceDominatedBasic(sim, t)
            }
            return
          }
          if (ability.id === 'soulhook_moonlight') {
            const main = targets[0]
            if (main && main.side === 'ally' && main.dots.some(d => d.kind === 'Shock')) {
              const chars = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
              const idx = chars.findIndex(a => a.id === main.id)
              for (const off of [idx - 1, idx + 1]) {
                const a = chars[off]
                if (!a || a.dots.some(d => d.kind === 'Shock')) continue
                sim.applyOrRefreshDot(a, { kind: 'Shock', elem: 'Lightning', turns: 3, baseDmg: Math.round(sim.effAtk(self) * 0.5), sourceUnit: self })
              }
            }
          }
          if (ability.id === 'soulhook_whisper') {
            for (const t of sim.allies('ally')) {
              if (t.dead || t.kind !== 'char' || t.dots.some(d => d.kind === 'Shock')) continue
              // Seething Whisper hits only already-Shocked targets other than the primary.
            }
            const primary = targets[0]
            if (primary && primary.side === 'ally') {
              const others = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== primary.id && a.dots.some(d => d.kind === 'Shock'))
              for (const a of others) sim.hit(self, a, { type: 'skill', mult: 1.2, elem: 'Lightning', label: 'Seething Whisper of the Fallen' })
            }
          }
          for (const t of targets) {
            if (t.dead || t.side !== 'ally' || !t.dots.some(d => d.kind === 'Shock')) continue
            const shock = t.dots.find(d => d.kind === 'Shock')!
            sim.triggerDot(t, shock, { frac: 1, label: 'Tremble', activator: self })
          }
        },
        onAllyBreak(sim, _self, ally) {
          if (!ally.dead && sim.hasBuff(ally, 'madden')) sim.delay(ally, 1.0)
        },
        onAllyDeath(sim, self, dead) {
          const rt = sim.rt(self) as Record<string, unknown>
          const ids = (rt.soulSummonIds as string[] | undefined) ?? []
          if (!ids.includes(dead.id)) return
          const idx = ids.indexOf(dead.id)
          ids.splice(idx, 1)
          rt.soulSummonIds = ids
          const remaining = sim.allies(self.side).find(u => !u.dead && ids.includes(u.id))
          self.maxToughness = Math.max(1, Math.floor(self.maxToughness * 0.75))
          self.toughness = Math.min(self.toughness, self.maxToughness)
          if (remaining) {
            for (const el of dead.weaknesses) if (!remaining.weaknesses.includes(el)) remaining.weaknesses.push(el)
            sim.addBuff(remaining, { id: 'sanguine_gaze', name: 'Sanguine Gaze', mods: [], turns: Infinity, sourceId: self.id })
            sim.log(`${self.name}: Soulcaller summon defeated — weaknesses transferred to remaining summon, Sanguine Gaze`)
          } else {
            const restored = [...new Set([...soulWeak, ...dead.weaknesses])]
            self.weaknesses = restored
            sim.log(`${self.name}: all Soulcaller summons defeated — weaknesses return to Soulhook Sovereign`)
          }
        },
        onTargetAttacked(sim, self, attacker, target, _kind, hit) {
          if (!attacker || attacker.dead || !target || target.dead) return
          const rt = sim.rt(self) as Record<string, unknown>
          const dmg = hitFactAmount(sim.facts, hit, target.id, attacker.id)
          const ids = (rt.soulSummonIds as string[] | undefined) ?? []
          if (target.side === 'enemy' && ids.includes(target.id) && attacker.side === 'ally' && dmg > 0 && !self.dead) {
            const loss = Math.min(dmg, Math.max(0, self.hp - 1))
            if (loss > 0) sim.hpDamage(self, loss, 'true', { floor: 0 })
          }
          if (target.side === 'ally' && target.kind === 'char' && target.dots.some(d => d.kind === 'Shock')) {
            const friendlyEnemy = attacker.side === 'enemy' && attacker.id !== self.id
            const dominatedAlly = attacker.side === 'ally' && attacker.buffs.some(b => b.id === 'soulhook_domination')
            if (!friendlyEnemy && !dominatedAlly) return
            const actionId = sim.actionContext.current()?.actionId ?? 0
            if (rt.soulhookCrueltyAction === actionId) return
            rt.soulhookCrueltyAction = actionId
            sim.hit(self, target, { type: 'fua', mult: 1.0, elem: 'Lightning', canCrit: false, label: 'Cruelty' })
          }
        },
      }
    })(),
    onCountdownEnd(sim, self) {
      if (self.dead) return
      for (const t of [...sim.allies('ally')]) {
        if (t.dead || t.kind !== 'char' || !t.buffs.some(b => b.id === 'soulhook_psych_suggestion')) continue
        sim.removeBuff(t, 'soulhook_psych_suggestion')
        sim.addBuff(t, { id: 'soulhook_domination', name: 'Dominated', mods: [], turns: 3, sourceId: self.id, debuff: true } as never)
        const b = t.buffs.find(x => x.id === 'soulhook_domination') as unknown as { forced?: boolean } | undefined
        if (b) b.forced = true
        const pool = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== t.id)
        if (pool.length) {
          const victim = pool[sim.rngInt(pool.length)]!
          sim.hit(t, victim, { type: 'basic', mult: 1.0, elem: t.elem ?? 'Physical', label: 'Dominated' })
        }
      }
      sim.log(`${self.name}: Revelation — Psychological Suggestion becomes Dominated`)
    },
  },
  // Starbane Doombringer (Boss, Quantum/Imaginary): Total Annihilation single Quantum 220% +
  // Imaginary 220%; Mass Infection AoE Quantum 180% + Imaginary 180%; Calamity Tear AoE Imaginary
  // 260%; The Breakdown of Tyranny AoE Imaginary 300%; Cataclysm Precursor charge -> Impending Doom
  // (authored AoE 300%). Safeguard uses the shared passive when broken apart. Deviation: the parts
  // (Antimatter Engine / Disaster's Right Hand / Dawn's Left Hand) AI/support kits, Quantum/Imaginary
  // Infusion, Snarelock, Feigned Death, and Engine Boost are not modelled. Leviathan's Vestige Valor
  // is modelled minimally: untargetable while bodies live + equal HP loss when a body takes damage.
  'Starbane Doombringer': {
    abilities: [
      { id: 'doombringer_total', name: 'Total Annihilation', targetRule: 'single', effects: [{ op: 'attack', mult: 2.2, elem: 'Quantum' }, { op: 'attack', mult: 2.2, elem: 'Imaginary' }] },
      { id: 'doombringer_infection', name: 'Mass Infection', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.8, elem: 'Quantum' }, { op: 'aoe', mult: 1.8, elem: 'Imaginary' }] },
      { id: 'doombringer_tear', name: 'Calamity Tear', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.6, elem: 'Imaginary' }] },
      { id: 'doombringer_breakdown', name: 'The Breakdown of Tyranny', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'doombringer_cataclysm', name: 'Cataclysm Precursor', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'doombringer_leviathan', name: "Leviathan's Vestige Valor", targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['doombringer_cataclysm', 'doombringer_breakdown', 'doombringer_infection', 'doombringer_total', 'doombringer_tear']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const sg = safeguard()
      return {
        ...sg,
        onSpawn(sim: SimApi, self: Unit) {
          sg.onSpawn?.(sim, self)
          if (doomsdayBodies(sim, self).length) {
            self.untargetable = true
            sim.log(`${self.name}: Leviathan's Vestige Valor — untargetable until its bodies are destroyed`)
          }
          const rt = sim.rt(self) as Record<string, unknown>
          const hp: Record<string, number> = {}
          for (const b of doomsdayBodies(sim, self)) hp[b.id] = b.hp
          rt.doomsdayBodyHp = hp
        },
        onAllyDeath(sim: SimApi, self: Unit, dead: Unit) {
          sg.onAllyDeath?.(sim, self, dead)
          if (!self.untargetable || doomsdayBodies(sim, self).length) return
          self.untargetable = false
          sim.log(`${self.name}: Leviathan's Vestige Valor removed — targetable again`)
        },
        onAllyHitTaken(sim: SimApi, self: Unit, ally: Unit, attacker: Unit, ability?: AbilityType) {
          sg.onAllyHitTaken?.(sim, self, ally, attacker, ability)
          if (!/Antimatter Engine|Disaster's Right Hand|Dawn's Left Hand/.test(ally.name)) return
          const rt = sim.rt(self) as Record<string, unknown>
          const hp = (rt.doomsdayBodyHp as Record<string, number> | undefined) ?? (rt.doomsdayBodyHp = {})
          const prev = typeof hp[ally.id] === 'number' ? (hp[ally.id] as number) : ally.hp
          const lost = Math.max(0, prev - ally.hp)
          hp[ally.id] = ally.hp
          if (lost <= 0 || self.dead) return
          sim.hpDamage(self, lost, 'true', { floor: 0 })
          sim.log(`${self.name}: Leviathan's Vestige Valor — loses ${Math.round(lost)} HP as ${ally.name} takes damage`)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          sg.onTurnStart?.(sim, self)
          const bodies = doomsdayBodies(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          const hp = (rt.doomsdayBodyHp as Record<string, number> | undefined) ?? (rt.doomsdayBodyHp = {})
          for (const b of bodies) if (typeof hp[b.id] !== 'number') hp[b.id] = b.hp
          if (bodies.length && !self.untargetable) {
            self.untargetable = true
            sim.log(`${self.name}: Leviathan's Vestige Valor — untargetable until its bodies are destroyed`)
            return
          }
          if (!self.untargetable || bodies.length) return
          self.untargetable = false
          sim.log(`${self.name}: Leviathan's Vestige Valor removed — targetable again`)
        },
      }
    })(),
  },
  // Starcrusher Swarm King: Skaracabaz (Boss, Quantum): Swarm King Cannon single 350%; Radiating
  // Venom single 300% + Entanglement; Pyrolysis Death Beam blast 480%/400%; Horn Clash single 320%
  // + Entanglement; Carapace of Begotten/Nurtured Disaster enters Multiply (DMG taken -30%, attacks
  // summon Gnaw/Lesser Sting) then Nurtured charges Ovum of Collapsed Star (AoE 660%). If Weakness
  // Broken in Multiply: reduce all friendly Toughness by self Max Toughness and apply DMG Taken
  // +10%/stack (5 stacks, max 10, 3 turns, 100% base chance) to other friendly units.
  // Deviation: Decay/Entomon Eulogy talents and per-phase Max HP +40% not modelled.
  'Starcrusher Swarm King: Skaracabaz': {
    abilities: [
      { id: 'skara_cannon', name: 'Swarm King Cannon', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'skara_venom', name: 'Radiating Venom', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }, { op: 'control', kind: 'Entanglement', chance: 1.2 }, { op: 'summon', names: ['Gnaw Sting'], count: 1 }] },
      { id: 'skara_beam', name: 'Pyrolysis Death Beam', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.8, adjMult: 4.0, elem: 'Quantum' }] },
      { id: 'skara_horn', name: 'Horn Clash', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Quantum' }, { op: 'control', kind: 'Entanglement', chance: 1.0 }] },
      { id: 'skara_begotten', name: 'Carapace of Begotten Spawn', targetRule: 'self', effects: [] },
      { id: 'skara_carapace', name: 'Carapace of Nurtured Disaster', targetRule: 'self', effects: [] },
      { id: 'skara_ovum', name: 'Ovum of Collapsed Star', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 6.6, elem: 'Quantum' }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.skaraForce as string | undefined
        if (forced) { r.skaraForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const seq = ['skara_carapace', 'skara_beam', 'skara_begotten', 'skara_horn', 'skara_venom', 'skara_cannon']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        (sim.rt(self) as Record<string, unknown>).skaraForce = undefined
      },
      onHitTaken(sim, self) {
        if (!sim.hasBuff(self, 'skara_multiply')) return
        const count = sim.allies(self.side).filter(u => !u.dead && /^(?:Gnaw|Lesser) Sting/.test(u.name)).length
        if (count >= 4) return
        const rt = sim.rt(self) as Record<string, unknown>
        // Carapace of Nurtured Disaster: each attack taken may summon Gnaw Sting and/or Lesser Sting.
        // Begotten Spawn keeps Gnaw-only.
        const nurtured = rt.skaraForce === 'skara_ovum'
        const roll = nurtured
          ? ((Number(rt.skaraStingRoll ?? 0) % 2) === 0 ? 'Gnaw Sting' : 'Lesser Sting')
          : 'Gnaw Sting'
        if (nurtured) rt.skaraStingRoll = Number(rt.skaraStingRoll ?? 0) + 1
        const spec = enemyAtLevel(roll, self.base.level, 1)
        if (spec) sim.mechanics.spawnSummon(self, { ...spec, name: roll, wave: (self as Unit & { wave?: number }).wave ?? 1 })
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        if (ability.id === 'skara_begotten') {
          sim.addBuff(self, { id: 'skara_multiply', name: 'Multiply', mods: [{ stat: 'mitigation', value: 0.30 }], turns: 1, sourceId: self.id })
          sim.log(`${self.name}: Carapace of Begotten Spawn — Multiply (-30% DMG taken, attacks summon Gnaw Sting)`)
          return
        }
        if (ability.id === 'skara_carapace') {
          sim.addBuff(self, { id: 'skara_multiply', name: 'Multiply', mods: [{ stat: 'mitigation', value: 0.30 }], turns: Infinity, sourceId: self.id })
          rt.skaraForce = 'skara_ovum'
          sim.log(`${self.name}: Carapace of Nurtured Disaster — Multiply; Ovum of Collapsed Star next`)
          return
        }
        if (ability.id === 'skara_ovum') sim.removeBuff(self, 'skara_multiply')
      },
      onBreak(sim, self) {
        if (!sim.hasBuff(self, 'skara_multiply')) return
        sim.removeBuff(self, 'skara_multiply')
        const maxT = self.maxToughness
        for (const t of sim.allies(self.side)) {
          if (t.dead) continue
          sim.applyFixedToughness(self, t, 'Quantum', maxT)
          if (t.id === self.id) continue
          sim.applyDebuff(self, t, 1.0, () => {
            const ex = t.buffs.find(b => b.id === 'skara_multiply_vuln')
            if (ex) {
              ex.stacks = Math.min((ex.maxStacks ?? 10), (ex.stacks ?? 1) + 5)
              ex.turns = 3
              ex.mods = [{ stat: 'vulnAll', value: 0.10 }]
            } else {
              sim.addBuff(t, { id: 'skara_multiply_vuln', name: 'Multiply DMG Taken', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, stacks: 5, maxStacks: 10, sourceId: self.id, debuff: true } as never)
            }
            return true
          }, 'Multiply DMG Taken')
        }
        sim.log(`${self.name}: Multiply broken — friendly Toughness reduced by ${maxT}; other Swarm units gain DMG Taken stacks`)
      },
    },
  },
  // ============================================================================================
  // Batch 29 — Bosses (part 4, FINAL). Closes the boss rank. All reuse existing primitives; no
  // new ops. Values without a dataset coefficient (charge "release" abilities, summon-driven or
  // target-Max-HP riders) are authorial and flagged as deviations in each entry's comment.
  // ============================================================================================
  // Stellaron Hunter: Kafka (Boss, Lightning): Midnight Tumult single 250% + Shock 75%×3; Caressing
  // Moonlight blast 300%/200%; Silent and Sharp Mockery AoE 250%. Deviation: Tremble, Cruelty,
  // Griever and the Dominated-target mechanics are not modelled.
  'Stellaron Hunter: Kafka': {
    abilities: [
      { id: 'kafka_tumult', name: 'Midnight Tumult', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }, { op: 'dot', kind: 'Shock', mult: 0.75, turns: 3, chance: 1.0 }] },
      { id: 'kafka_moonlight', name: 'Caressing Moonlight', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.0, elem: 'Lightning' }] },
      { id: 'kafka_mockery', name: 'Silent and Sharp Mockery', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'kafka_whisper', name: 'Spirit Whisper', targetRule: 'single', effects: [
        { op: 'debuff', chance: 1.2, buff: { id: 'kafka_domination', name: 'Domination', mods: [], turns: 3 } },
        { op: 'advance', to: 'targets', pct: 1.0 },
      ] },
      { id: 'kafka_tremble', name: 'Tremble', targetRule: 'self', effects: [] },
      { id: 'kafka_cruelty', name: 'Cruelty', targetRule: 'self', effects: [] },
    ],
    // T1 Midnight Tumult -> Spirit Whisper; T2 Caressing Moonlight -> Midnight Tumult;
    // T3 Caressing Moonlight -> Silent and Sharp Mockery.
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['kafka_tumult', 'kafka_whisper', 'kafka_moonlight', 'kafka_tumult', 'kafka_moonlight', 'kafka_mockery']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'kafka_moonlight') {
          // Caressing Moonlight: if the main target is Shocked, apply Shock to adjacent allies.
          const main = targets[0]
          if (main && main.side === 'ally' && main.dots.some(d => d.kind === 'Shock')) {
            const chars = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
            const idx = chars.findIndex(a => a.id === main.id)
            for (const off of [idx - 1, idx + 1]) {
              const a = chars[off]
              if (!a || a.dots.some(d => d.kind === 'Shock')) continue
              sim.applyOrRefreshDot(a, { kind: 'Shock', elem: 'Lightning', turns: 3, baseDmg: Math.round(sim.effAtk(self) * 0.75), sourceUnit: self })
            }
          }
        }
        if (ability?.id === 'kafka_whisper') {
          // Domination: dominated target immediately attacks a random ally (Spirit Whisper advance).
          // Domination status persists for its buff duration (3 turns) unless dispelled/overridden.
          for (const t of targets) {
            if (t.dead || !t.buffs.some(b => b.id === 'kafka_domination')) continue
            const pool = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== t.id)
            const victim = pool[Math.floor(sim.rng() * pool.length)]
            if (victim) sim.hit(t, victim, { type: 'basic', mult: 1.0, elem: t.elem ?? 'Physical', label: 'Domination' })
          }
        }
        for (const target of targets) {
          if (target.dead || !target.dots.some(d => d.kind === 'Shock')) continue
          sim.hit(self, target, { type: 'dot', mult: 0.75, elem: 'Lightning', canCrit: false, label: 'Tremble' })
        }
      },
      onTargetAttacked(sim, self, attacker, target) {
        if (attacker === self || target.side !== 'ally') return
        const dominatedAlly = attacker.side === 'ally' && attacker.buffs.some(b => b.id === 'kafka_domination')
        const friendlyUnit = attacker.side === self.side && attacker.id !== self.id
        if (!friendlyUnit && !dominatedAlly) return
        if (target.dead || !target.dots.some(d => d.kind === 'Shock')) return
        const rt = sim.rt(self)
        const actionId = sim.actionContext.current()?.actionId ?? 0
        if (rt.kafkaCrueltyAction === actionId) return
        rt.kafkaCrueltyAction = actionId
        sim.hit(self, target, { type: 'fua', mult: 1.0, elem: 'Lightning', canCrit: false, label: 'Cruelty' })
      },
    },
  },
  // Stellaron Hunter: Kafka (Complete): adds Seething Whisper of the Fallen (300% + Shock, 250%
  // to all other Shocked targets), Psychological Suggestion (multi-target 120% 3t + Revelation
  // countdown -> Dominated), Griever (+2% DMG per triggered Shock, stacking), and base Cruelty
  // also accepts Dominated player characters hitting the Shocked primary target.
  'Stellaron Hunter: Kafka (Complete)': {
    abilities: [
      { id: 'kafkaC_tumult', name: 'Midnight Tumult', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Lightning' },
        { op: 'dot', kind: 'Shock', mult: 0.75, turns: 3, chance: 1.0 },
      ] },
      { id: 'kafkaC_moonlight', name: 'Caressing Moonlight', targetRule: 'blast', effects: [
        { op: 'blast', mult: 3.0, adjMult: 2.0, elem: 'Lightning' },
      ] },
      { id: 'kafkaC_mockery', name: 'Silent and Sharp Mockery', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'kafkaC_whisper', name: 'Spirit Whisper', targetRule: 'single', effects: [
        { op: 'debuff', chance: 1.2, buff: { id: 'kafka_domination', name: 'Domination', mods: [], turns: 3 } },
        { op: 'advance', to: 'targets', pct: 1.0 },
      ] },
      { id: 'kafkaC_seething', name: 'Seething Whisper of the Fallen', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.0, elem: 'Lightning' },
        { op: 'dot', kind: 'Shock', mult: 0.75, turns: 3, chance: 1.0 },
      ] },
      { id: 'kafkaC_psych', name: 'Psychological Suggestion', targetRule: 'aoe', effects: [
        { op: 'debuff', chance: 1.2, buff: { id: 'kafka_psych_suggestion', name: 'Psychological Suggestion', mods: [], turns: 3 } },
      ] },
    ],
    ai: new PatternAI(['kafkaC_tumult', 'kafkaC_whisper', 'kafkaC_moonlight', 'kafkaC_tumult', 'kafkaC_moonlight', 'kafkaC_mockery', 'kafkaC_psych', 'kafkaC_seething']),
    passive: {
      onBeforeAttack(sim, self) {
        const shocked = new Set<string>()
        for (const a of sim.allies('ally')) if (!a.dead && a.dots.some(d => d.kind === 'Shock')) shocked.add(a.id)
        sim.rt(self).kafkaShockedBefore = shocked
      },
      onAfterAttack(sim, self, targets, ability) {
        const shockedBefore = (sim.rt(self).kafkaShockedBefore as Set<string> | undefined) ?? new Set<string>()
        const stackGriever = () => sim.addBuff(self, { id: 'kafkaC_griever', name: 'Griever', mods: [{ stat: 'dmgAll', value: 0.02 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        if (ability?.id === 'kafkaC_moonlight') {
          const main = targets[0]
          if (main && main.side === 'ally' && main.dots.some(d => d.kind === 'Shock')) {
            const chars = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
            const idx = chars.findIndex(a => a.id === main.id)
            for (const off of [idx - 1, idx + 1]) {
              const a = chars[off]
              if (!a || a.dots.some(d => d.kind === 'Shock')) continue
              sim.applyOrRefreshDot(a, { kind: 'Shock', elem: 'Lightning', turns: 3, baseDmg: Math.round(sim.effAtk(self) * 0.75), sourceUnit: self })
              stackGriever() // Griever: Shock state applied
            }
          }
        }
        if (ability?.id === 'kafkaC_whisper') {
          // Domination: immediate forced attack now; Domination status persists (3 turns).
          for (const t of targets) {
            if (t.dead || !t.buffs.some(b => b.id === 'kafka_domination')) continue
            const pool = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== t.id)
            const victim = pool[Math.floor(sim.rng() * pool.length)]
            if (victim) sim.hit(t, victim, { type: 'basic', mult: 1.0, elem: t.elem ?? 'Physical', label: 'Domination' })
          }
        }
        if (ability?.id === 'kafkaC_psych') {
          const seq = (((sim.rt(self).kafkaRevelationSeq as number) ?? 0) + 1)
          sim.rt(self).kafkaRevelationSeq = seq
          sim.scheduleCountdown(self, {
            id: `kafka_revelation_${self.id}_${seq}`,
            name: 'Revelation',
            side: self.side,
            elem: self.elem,
            spd: 100,
            onEnd(s) {
              for (const t of s.allies('ally')) {
                if (t.dead || t.kind !== 'char' || !t.buffs.some(b => b.id === 'kafka_psych_suggestion')) continue
                s.removeBuff(t, 'kafka_psych_suggestion')
                s.addBuff(t, { id: 'kafka_domination', name: 'Domination', mods: [], turns: 3, debuff: true, sourceId: self.id } as never)
                s.log(`${t.name}: Psychological Suggestion resolves — Dominated`)
              }
            },
          })
          return
        }
        if (ability?.id === 'kafkaC_seething') {
          const primary = targets[0]
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char' || t.id === primary?.id) continue
            if (t.dots.some(d => d.kind === 'Shock')) sim.hit(self, t, { type: 'skill', mult: 2.5, elem: 'Lightning', label: 'Seething Whisper of the Fallen' })
          }
        }
        if (ability?.id === 'kafkaC_tumult' || ability?.id === 'kafkaC_seething') {
          for (let i = 0; i < targets.length; i++) {
            const t = targets[i]!
            // Griever: +2% DMG when a target triggers/applies Shock state (not on hitting already-Shocked).
            if (t.dots.some(d => d.kind === 'Shock') && !shockedBefore.has(t.id)) stackGriever()
          }
        }
        for (const target of targets) {
          if (target.dead || !target.dots.some(d => d.kind === 'Shock')) continue
          sim.hit(self, target, { type: 'dot', mult: 0.75, elem: 'Lightning', canCrit: false, label: 'Tremble' })
        }
      },
      onTargetAttacked(sim, self, attacker, target) {
        if (attacker === self || target.side !== 'ally') return
        const dominatedAlly = attacker.side === 'ally' && attacker.buffs.some(b => b.id === 'kafka_domination')
        const friendlyUnit = attacker.side === self.side && attacker.id !== self.id
        if (!friendlyUnit && !dominatedAlly) return
        if (target.dead || !target.dots.some(d => d.kind === 'Shock')) return
        const rt = sim.rt(self)
        const actionId = sim.actionContext.current()?.actionId ?? 0
        if (rt.kafkaCrueltyAction === actionId) return
        rt.kafkaCrueltyAction = actionId
        sim.hit(self, target, { type: 'fua', mult: 1.0, elem: 'Lightning', canCrit: false, label: 'Cruelty' })
      },
    },
  },
  // Stellaron Hunter: Sam (Boss, Fire): BHF: Fiery Advance single 200%; BHF: Heavenly Fire blast
  // 220%/160%; BBHF: Scorched Earth AoE 180%. Deviation: the Secondary Combustion state machine
  // (Molten Core / Molten Energy / SP combustion / Immolation / Thermobaric Field / blanks the
  // player's SP economy) is not modelled; only the direct-damage kit is.
  'Stellaron Hunter: Sam': {
    abilities: [
      { id: 'sam_fiery', name: 'BHF: Fiery Advance', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Fire' }] },
      { id: 'sam_heavenly', name: 'BHF: Heavenly Fire', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.2, adjMult: 1.6, elem: 'Fire' }] },
      { id: 'sam_scorched', name: 'BBHF: Scorched Earth', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.8, elem: 'Fire' }] },
      { id: 'sam_secondary', name: 'DHGDR: Secondary Combustion', targetRule: 'self', effects: [] },
      { id: 'sam_supernova', name: 'DHGDR: Supernova Overload', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.7, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.8, turns: 3, chance: 1.2 },
      ] },
      { id: 'sam_molten_core', name: 'SGE: Molten Core', targetRule: 'self', effects: [] },
      { id: 'sam_molten_engine', name: 'SGE: Molten Engine', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['sam_heavenly', 'sam_secondary', 'sam_heavenly', 'sam_scorched', 'sam_supernova', 'sam_heavenly', 'sam_fiery']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const SECONDARY = 'sam_secondary'
      const MOLTEN = 'sam_molten_energy'
      const COMBUST = 'sam_combusted_sp'
      const applySecondary = (sim: SimApi, self: Unit): void => {
        if (self.buffs.some(b => b.id === SECONDARY)) return
        sim.addBuff(self, { id: SECONDARY, name: 'Secondary Combustion', mods: [{ stat: 'spdPct', value: 0.5 }], turns: Infinity, sourceId: self.id })
        sim.addBuff(self, { id: MOLTEN, name: 'Molten Energy', mods: [], stacks: 5, maxStacks: 5, turns: Infinity, sourceId: self.id })
        for (const a of sim.allies('ally')) {
          if (a.kind !== 'char') continue
          sim.addBuff(a, { id: COMBUST, name: 'Combusted Skill Points', mods: [{ stat: 'inHeal', value: -0.9 }], turns: Infinity, sourceId: self.id, debuff: true })
        }
        sim.log(`${self.name} enters Secondary Combustion`)
      }
      const enter = (sim: SimApi, self: Unit): void => {
        if (self.buffs.some(b => b.id === SECONDARY)) return
        // Raw: "Consumes HP (3% Max HP) to enter the Secondary Combustion state..."
        sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.03)), 'true', { floor: 0 })
        sim.addBuff(self, { id: 'sam_enter_hp_paid', name: 'Secondary Combustion Entry Cost', mods: [], turns: Infinity, sourceId: self.id })
        applySecondary(sim, self)
      }
      const exit = (sim: SimApi, self: Unit, reason: string): void => {
        if (!self.buffs.some(b => b.id === SECONDARY)) return
        sim.removeBuff(self, SECONDARY)
        sim.removeBuff(self, MOLTEN)
        sim.removeBuff(self, 'sam_enter_hp_paid')
        for (const a of sim.allies('ally')) if (a.kind === 'char') sim.removeBuff(a, COMBUST)
        sim.addBuff(self, { id: 'sam_vulnerable', name: 'Secondary Combustion dispelled', mods: [{ stat: 'vulnAll', value: 0.5 }], turns: 1, sourceId: self.id, debuff: true })
        sim.gainSp(sim.maxSp)
        sim.log(`${self.name} exits Secondary Combustion (${reason})`)
      }
      return {
        onSpawn(sim, self) { applySecondary(sim, self) },
        onTurnStart(sim, self) {
          if (self.buffs.some(b => b.id === SECONDARY) && !self.buffs.some(b => b.id === 'sam_enter_hp_paid')) {
            // initBattle may reset HP after onSpawn; enforce raw 3% Max HP enter cost once.
            sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.03)), 'true', { floor: 0 })
            sim.addBuff(self, { id: 'sam_enter_hp_paid', name: 'Secondary Combustion Entry Cost', mods: [], turns: Infinity, sourceId: self.id })
          }
        },
        onAfterAttack(sim, self, _targets, ability) {
          if (ability?.id === 'sam_secondary') {
            if (!self.buffs.some(b => b.id === SECONDARY)) {
              enter(sim, self)
              sim.queueEnemyExtra(self)
            }
            return
          }
          if (ability?.id === 'sam_heavenly' && self.buffs.some(b => b.id === SECONDARY)) {
            // Raw: Heavenly Fire primary 220% w/o Secondary Combustion, 240% w/ (adjacent 160%).
            // Base ability defines 220%; add +20% primary when Secondary Combustion active.
            const primary = _targets[0]
            if (primary && !primary.dead) sim.hit(self, primary, { type: 'skill', mult: 0.2, elem: 'Fire', label: 'BHF: Heavenly Fire (Secondary Combustion)' })
          }
          if (!self.buffs.some(b => b.id === SECONDARY)) return
          // Secondary Combustion: all attacks consume 1% Max HP.
          const loss = Math.max(1, Math.floor(self.maxHp * 0.01))
          sim.hpDamage(self, loss, 'true', { floor: 0 })
        },
        onPlayerAbility(sim, self, actor, kind) {
          if (kind !== 'skill' || !self.buffs.some(b => b.id === SECONDARY)) return
          if (!sim.spentSpThisAction()) return
          const hpLoss = Math.round(self.base.atk * 1.6)
          if (hpLoss > 0) sim.hpDamage(actor, hpLoss, 'true', { floor: 0 })
          const lastHit = sim.facts.lastPositiveDamageBy(actor.id)
          const echo = Math.round((lastHit?.amount ?? 0) * 0.30)
          if (echo > 0) sim.hit(self, actor, { type: 'dot', elem: 'Fire', flat: echo, canCrit: false, label: 'SGE: Molten Core' })
        },
        onHitTaken(sim, self, attacker) {
          if (!self.buffs.some(b => b.id === SECONDARY)) return
          if (attacker.side !== 'ally') return
          if (!sim.spentSpThisAction()) return
          const actionId = sim.actionContext.current()?.actionId ?? 0
          const rt = sim.rt(self) as Record<string, unknown>
          if (rt.samSpHitActionId === actionId) return
          rt.samSpHitActionId = actionId
          const energy = self.buffs.find(b => b.id === MOLTEN)
          if (energy) {
            const before = energy.stacks ?? 5
            energy.stacks = Math.max(0, before - 1)
            sim.log(`${self.name} Molten Energy ${before} -> ${energy.stacks}`, { type: 'STAT_CHANGED', target: self.name, targetId: self.id, payload: { stat: 'moltenEnergy', before, after: energy.stacks } })
            if (energy.stacks <= 0) exit(sim, self, 'Molten Energy depleted')
          }
        },
        onBreak(sim, self) { sim.removeBuff(self, 'sam_toughness_protect'); exit(sim, self, 'Weakness Break') },
      }
    })(),
  },
  // Sublime, Radiant, Avatar of the Sky (Boss, Fire/Lightning/Imaginary): barrage abilities modelled
  // as bounce (6 hits); Flame Beyond the Horizon / Exhalation AoE Fire 200%; Surge Across the
  // Leagues / Illumination AoE Lightning 250%; charge releases authored; Discharge single Lightning
  // 250%. Deviation: the Temperature / Helium Flash / Thundercloud weather economy, Daythunder Raven
  // and Hundred-Eyes summon parts (shared-HP + toughness-transfer), the phase-3 split, and
  // Extinguishment of the Savaged Star's even-distributed Black-Tide DMG are not modelled.
  'Sublime, Radiant, Avatar of the Sky': {
    abilities: [
      { id: 'sublime_three', name: 'Three Thousand Leagues Ablaze', targetRule: 'random', effects: [{ op: 'bounce', mult: 2.0, hits: 6, elem: 'Fire' }] },
      { id: 'sublime_flame', name: 'Flame Beyond the Horizon', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Fire' }] },
      { id: 'sublime_exhalation', name: 'Exhalation of the Month of Everday', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Fire' }, { op: 'delay', pct: 0.30 }] },
      { id: 'sublime_splendor', name: 'Splendor, Like Clouds Cresting the Sky', targetRule: 'self', effects: [] },
      { id: 'sublime_fury', name: 'Fury, Incineration of Dawn and Dusk', targetRule: 'self', effects: [
        { op: 'distribute', elem: 'Fire', mult: (sim, actor) => 0.24 * Number((sim.rt(actor) as Record<string, unknown>).sublimeHelium ?? 40) },
      ] },
      { id: 'sublime_thunder', name: 'Thunder From the Distance', targetRule: 'random', effects: [{ op: 'bounce', mult: 2.0, hits: 6, elem: 'Lightning' }] },
      { id: 'sublime_surge', name: 'Surge Across the Leagues', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'sublime_illumination', name: 'Illumination of the Month of Fortune', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'sublime_thunderclap', name: 'Thunderclap, Quake of Mount and Seas', targetRule: 'self', effects: [] },
      { id: 'sublime_wrath', name: 'Wrath, Rend of Eternal Sky', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Lightning' }] },
      { id: 'sublime_discharge', name: 'Discharge', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }] },
      { id: 'sublime_ashes', name: 'Ashes to the Distant Shore', targetRule: 'single', effects: [
        { op: 'attack', mult: 13.57, elem: 'Imaginary' },
        { op: 'debuff', chance: 1.0, buff: { id: 'sublime_rot', name: 'Rot', mods: [], turns: 3, stacks: 1, maxStacks: 10 } },
      ] },
      { id: 'sublime_extinguish', name: 'Extinguishment of the Savaged Star', targetRule: 'aoe', effects: [
        { op: 'distribute', elem: 'Imaginary', mult: (sim, actor) => 27.14 * Number((sim.rt(actor) as Record<string, unknown>).sublimeSyncRate ?? 1) },
      ] },
      { id: 'sublime_eye', name: 'Eye of Terror', targetRule: 'self', effects: [] },
      { id: 'sublime_godsfall', name: 'Unmaking Ashes: Godsfall', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 13.57, elem: 'Imaginary' }] },
      { id: 'sublime_hundred', name: 'Hundred Eyes', targetRule: 'self', effects: [] },
      { id: 'sublime_stormfall', name: 'Stormfall', targetRule: 'self', effects: [] },
      { id: 'sublime_sun', name: 'The Sun Unyielding', targetRule: 'self', effects: [] },
      { id: 'sublime_remnants', name: 'Remnants', targetRule: 'self', effects: [] },
      { id: 'sublime_blacktide', name: 'Black Tide', targetRule: 'self', effects: [] },
      { id: 'sublime_tides', name: 'Tides Below', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.sublimeForce as string | undefined
        if (forced) { r.sublimeForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['sublime_three', 'sublime_flame', 'sublime_exhalation', 'sublime_thunder', 'sublime_surge', 'sublime_illumination', 'sublime_splendor', 'sublime_thunderclap', 'sublime_ashes', 'sublime_extinguish', 'sublime_eye', 'sublime_discharge']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const SUMMONS = ['Daythunder Raven', 'Shoot of Hundred Eyes', 'Twig of Hundred Eyes'] as const
      const golds = ['Languid Ethmoid Bone', 'Dried Lacrimal Bone'] as const
      const reinstate = (sim: SimApi, self: Unit, name: string): void => {
        const live = sim.allies(self.side).find(u => !u.dead && u.name.startsWith(name))
        if (live) {
          while (sim.dispel(live)) { /* dispel control debuffs */ }
          if (live.broken) sim.restoreToughness(live)
          live.untargetable = false
          sim.removeBuff(live, 'sublime_healing')
          sim.rt(live).sublimeHealTurns = 0
          return
        }
        const spec = enemyAtLevel(name, self.base.level, 1)
        if (!spec) return
        sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
      }
      const spawnExtra = (sim: SimApi, self: Unit, name: string): void => {
        const spec = enemyAtLevel(name, self.base.level, 1)
        if (spec) sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
      }
      // Weather (tutorial + raw notes): while sunny, target-team DMG boost starts at 10% and
      // gains +1% per Temperature above 40; it disappears when the storm phase starts.
      const syncWeather = (sim: SimApi, self: Unit): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        if (sim.mechanics.hpBar(self) >= 2) {
          for (const t of sim.allies('ally')) if (t.kind === 'char') sim.removeBuff(t, 'solar_weather_boost')
          return
        }
        const boost = 0.10 + Math.max(0, Number(rt.sublimeTemp ?? 40) - 40) * 0.01
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char') continue
          const b = t.buffs.find(x => x.id === 'solar_weather_boost')
          if (b) b.mods = [{ stat: 'dmgAll', value: boost }]
          else sim.addBuff(t, { id: 'solar_weather_boost', name: 'Temperature DMG Boost', mods: [{ stat: 'dmgAll', value: boost }], turns: Infinity, sourceId: self.id })
        }
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.sublimeTemp = 40
          rt.sublimeThunder = 0
          rt.sublimeHelium = 0
          rt.sublimeIonization = false
          rt.sublimeForce = undefined
          rt.sublimeSyncRate = 1
          rt.sublimeSyncBonus = false
          rt.sublimeTargetIds = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).map(u => u.id)
          rt.sublimeTideCorroded = []
          rt.sublimeRainbow = 0
          sim.advance(self, 0.50)
          sim.addBuff(self, { id: 'sublime_temperature', name: 'Temperature', mods: [], turns: Infinity, stacks: 40, maxStacks: 999, sourceId: self.id })
          for (const t of sim.allies('ally')) {
            if (t.kind === 'char' && !t.dead) sim.addBuff(t, { id: 'solar_storm', name: 'Solar Storm', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
          }
          syncWeather(sim, self)
          const armTide = (): void => {
            if (self.dead) return
            const seqNo = Number(rt.sublimeTideSeq ?? 0) + 1
            rt.sublimeTideSeq = seqNo
            sim.scheduleCountdown(self, {
              id: `sublime_tide_${self.id}_${seqNo}`, name: 'Black Tide', side: self.side, elem: self.elem, spd: 100,
              onEnd(sim2, owner) {
                if (owner.dead) return
                const r2 = sim2.rt(owner) as Record<string, unknown>
                r2.sublimeSyncRate = Math.min(5, Number(r2.sublimeSyncRate ?? 1) + 0.5)
                for (const t of sim2.allies('ally')) {
                  if (t.dead || t.kind !== 'char') continue
                  sim2.addBuff(t, { id: 'sublime_rot', name: 'Rot', mods: [], turns: 3, stacks: 1, maxStacks: 10, sourceId: owner.id, debuff: true } as never)
                }
                armTide()
              },
            })
          }
          armTide()
          sim.log(`${self.name}: The Sun Unyielding — Temperature 40, Solar Storm; Black Tide added to Action Order`)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          const mode = sim.mechanics.hpBar(self)
          if (mode >= 2 && rt.sublimeMode !== 2) { rt.sublimeMode = 2; sim.log(`${self.name}: Stormfall phase — Thunderclouds active`) }
          if (mode >= 3 && rt.sublimeMode !== 3) { rt.sublimeMode = 3; sim.log(`${self.name}: The Dark Tides Cometh phase — Black Tide active`) }
          const temp = Number(rt.sublimeTemp ?? 40) + 1
          rt.sublimeTemp = temp
          const tb = self.buffs.find(b => b.id === 'sublime_temperature')
          if (tb) tb.stacks = temp
          // Solar Storm: non-fatal Fire DMG based on Temperature (+10% per point above 40).
          if (mode < 2) {
            for (const t of sim.allies('ally')) {
              if (t.dead || t.kind !== 'char') continue
              const amt = Math.floor(sim.effAtk(self) * 0.40 * (1 + Math.max(0, temp - 40) * 0.10))
              const loss = Math.min(amt, Math.max(0, t.hp - 1))
              if (loss > 0) sim.hpDamage(t, loss, 'true', { floor: 0 })
            }
          }
          syncWeather(sim, self)
        },
        onHitTaken(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (Number(rt.sublimeHelium ?? 0) > 0) {
            rt.sublimeHelium = Math.max(12, Number(rt.sublimeHelium) - 1)
            sim.log(`${self.name}: Helium Flash reduces to ${rt.sublimeHelium}`)
          }
        },
        onBeforeAttack(sim: SimApi, self: Unit, ability?: { id: string; name: string }) {
          if (ability?.id !== 'sublime_ashes' && ability?.id !== 'sublime_godsfall') return
          const rt = sim.rt(self) as Record<string, unknown>
          const sync = Math.max(0, Number(rt.sublimeSyncRate ?? 1) - 1)
          if (sync > 0) {
            rt.sublimeSyncBonus = true
            sim.addBuff(self, { id: 'sublime_sync_bonus', name: 'Black Tide Sync Rate', mods: [{ stat: 'dmgAll', value: sync }], turns: 1, sourceId: self.id })
          }
        },
        onAllyAttack(sim: SimApi, self: Unit, attacker: Unit) {
          if (!attacker.name.startsWith('Decimator, Karma')) return
          const rt = sim.rt(self) as Record<string, unknown>
          rt.sublimeSyncRate = Math.min(5, Number(rt.sublimeSyncRate ?? 1) + 0.5)
          sim.log(`${self.name}: Black Tide Sync Rate ${rt.sublimeSyncRate}`)
        },
        onPlayerAbility(sim: SimApi, self: Unit, actor: Unit, kind: string) {
          if (!actor || actor.dead || actor.side !== 'ally' || actor.kind !== 'char') return
          if (kind !== 'basic' && kind !== 'skill' && kind !== 'ult') return
          const rt = sim.rt(self) as Record<string, unknown>
          const sync = Number(rt.sublimeSyncRate ?? 1)
          // Tides Below: after a target attacks, non-fatal True DMG based on Sync Rate.
          const amt = Math.max(1, Math.floor(sim.effAtk(self) * 0.20 * sync))
          const loss = Math.min(amt, Math.max(0, actor.hp - 1))
          if (loss > 0) {
            sim.hpDamage(actor, loss, 'true', { floor: 0 })
            sim.log(`${self.name}: Tides Below — ${actor.name} takes ${loss} non-fatal True DMG (Sync ${sync})`)
          }
        },
        onPlayerDeath(sim: SimApi, self: Unit, dead: Unit) {
          if (!dead || dead.side !== 'ally' || dead.kind !== 'char') return
          const rt = sim.rt(self) as Record<string, unknown>
          const corr = (rt.sublimeTideCorroded as string[] | undefined) ?? []
          if (!corr.includes(dead.id)) corr.push(dead.id)
          rt.sublimeTideCorroded = corr
          rt.sublimeRainbow = Number(rt.sublimeRainbow ?? 0) + 1
          sim.log(`${self.name}: Tide-Corrosion on ${dead.name}; Healing Rainbow ${rt.sublimeRainbow}`)
          const targets = (rt.sublimeTargetIds as string[] | undefined) ?? []
          const allDown = targets.length > 0 && targets.every(id => {
            const u = sim.units().find(x => x.id === id)
            return !u || u.dead || corr.includes(id)
          })
          if (allDown) sim.forceDefeat('Black Tide — Tide-Corrosion')
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          const addTemp = (n: number): void => {
            const next = Math.min(999, Number(rt.sublimeTemp ?? 40) + n)
            rt.sublimeTemp = next
            const tb = self.buffs.find(b => b.id === 'sublime_temperature')
            if (tb) tb.stacks = next
            syncWeather(sim, self)
          }
          const addThunder = (n: number): void => {
            rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) + n)
            sim.log(`${self.name}: Thunderclouds ${rt.sublimeThunder}`)
          }
          if (ability.id === 'sublime_three' || ability.id === 'sublime_flame') {
            addTemp(2)
            reinstate(sim, self, 'Shoot of Hundred Eyes')
            if (ability.id === 'sublime_flame') reinstate(sim, self, 'Twig of Hundred Eyes')
            return
          }
          if (ability.id === 'sublime_exhalation') {
            addTemp(2)
            return
          }
          if (ability.id === 'sublime_splendor') {
            rt.sublimeHelium = 40
            spawnExtra(sim, self, 'Daythunder Raven')
            spawnExtra(sim, self, 'Daythunder Raven')
            rt.sublimeForce = 'sublime_fury'
            sim.log(`${self.name}: Splendor — Helium Flash 40, Daythunder Ravens summoned; Fury next`)
            return
          }
          if (ability.id === 'sublime_fury') {
            const helium = Number(rt.sublimeHelium ?? 40)
            addTemp(Math.max(1, Math.floor(helium / 10)))
            reinstate(sim, self, 'Shoot of Hundred Eyes')
            reinstate(sim, self, 'Twig of Hundred Eyes')
            rt.sublimeHelium = 0
            return
          }
          if (ability.id === 'sublime_thunder') {
            addThunder(5)
            reinstate(sim, self, 'Shoot of Hundred Eyes')
            return
          }
          if (ability.id === 'sublime_surge') {
            addThunder(5)
            reinstate(sim, self, 'Twig of Hundred Eyes')
            return
          }
          if (ability.id === 'sublime_illumination') {
            addThunder(5)
            reinstate(sim, self, 'Shoot of Hundred Eyes')
            reinstate(sim, self, 'Twig of Hundred Eyes')
            return
          }
          if (ability.id === 'sublime_thunderclap') {
            addThunder(20)
            rt.sublimeIonization = true
            spawnExtra(sim, self, 'Daythunder Raven')
            spawnExtra(sim, self, 'Daythunder Raven')
            rt.sublimeForce = 'sublime_wrath'
            sim.log(`${self.name}: Thunderclap — Ionization, Thunderclouds +20; Wrath next`)
            return
          }
          if (ability.id === 'sublime_wrath') {
            const stacks = Math.min(20, Number(rt.sublimeThunder ?? 0))
            const allies = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
            for (let i = 0; i < stacks && allies.length; i++) {
              const t = allies[sim.rngInt(allies.length)]!
              sim.hit(self, t, { type: 'skill', mult: 0.20, elem: 'Lightning', canCrit: false, toughDmg: 0, label: 'Wrath, Rend of Eternal Sky' })
            }
            rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) - stacks)
            // Raw notes: Thundercloud DMG to Sublime reduces its HP by 0.5% Max HP per stack consumed.
            const selfLoss = Math.min(Math.floor(self.maxHp * 0.005 * stacks), Math.max(0, self.hp - 1))
            if (selfLoss > 0) {
              sim.hpDamage(self, selfLoss, 'true', { floor: 0 })
              sim.log(`${self.name}: Thundercloud feedback — ${selfLoss} HP lost (${stacks} stacks × 0.5% Max HP)`)
            }
            rt.sublimeIonization = false
            reinstate(sim, self, 'Shoot of Hundred Eyes')
            reinstate(sim, self, 'Twig of Hundred Eyes')
            sim.log(`${self.name}: Wrath consumes ${stacks} Thunderclouds`)
            return
          }
          if (ability.id === 'sublime_ashes') {
            if (rt.sublimeSyncBonus === true) { rt.sublimeSyncBonus = false; sim.removeBuff(self, 'sublime_sync_bonus') }
            reinstate(sim, self, 'Languid Ethmoid Bone')
            for (const t of _targets) if (t.side === 'ally' && t.kind === 'char' && !t.dead) sim.addBuff(t, { id: 'sublime_rot', name: 'Rot', mods: [], turns: 3, stacks: 1, maxStacks: 10, sourceId: self.id, debuff: true } as never)
            return
          }
          if (ability.id === 'sublime_extinguish') {
            reinstate(sim, self, 'Dried Lacrimal Bone')
            return
          }
          if (ability.id === 'sublime_eye') {
            reinstate(sim, self, 'Languid Ethmoid Bone')
            reinstate(sim, self, 'Dried Lacrimal Bone')
            rt.sublimeForce = 'sublime_godsfall'
            sim.log(`${self.name}: Eye of Terror — The Dark Tides Cometh; Godsfall next`)
            return
          }
          if (ability.id === 'sublime_godsfall') {
            if (rt.sublimeSyncBonus === true) { rt.sublimeSyncBonus = false; sim.removeBuff(self, 'sublime_sync_bonus') }
            reinstate(sim, self, 'Languid Ethmoid Bone')
            reinstate(sim, self, 'Dried Lacrimal Bone')
            return
          }
          void golds
        },
        onAllyDeath(sim: SimApi, self: Unit, dead: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (dead.name.startsWith('Languid Ethmoid Bone') || dead.name.startsWith('Dried Lacrimal Bone')) {
            rt.sublimeSyncRate = Math.max(0.5, Number(rt.sublimeSyncRate ?? 1) - 0.5)
            sim.log(`${self.name}: Bone defeated — Black Tide Sync Rate ${rt.sublimeSyncRate}`)
            return
          }
          if (!SUMMONS.some(n => dead.name.startsWith(n))) return
          sim.applyFixedToughness(dead, self, 'Imaginary', 40)
          if (rt.sublimeIonization === true) {
            rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) - 5)
            if (Number(rt.sublimeThunder) <= 0) {
              rt.sublimeIonization = false
              if (!self.broken) sim.scriptedBreak(self, 'Lightning')
              sim.hit(self, self, { type: 'skill', mult: 1.0, elem: 'Lightning', canCrit: false, toughDmg: 0, label: 'Thundercloud Discharge' })
              sim.log(`${self.name}: Thunderclouds seized — Weakness Break`)
            } else {
              addThunderLog()
            }
          } else {
            rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) - 5)
            sim.hit(self, self, { type: 'skill', mult: 0.5, elem: 'Lightning', canCrit: false, toughDmg: 0, label: 'Stormfall' })
            if (Number(rt.sublimeTemp ?? 40) > 0) {
              const temp = Math.max(1, Math.floor(Number(rt.sublimeTemp) * 0.8))
              rt.sublimeTemp = temp
              const tb = self.buffs.find(b => b.id === 'sublime_temperature')
              if (tb) tb.stacks = temp
              syncWeather(sim, self)
            }
          }
          sim.log(`${self.name}: ${dead.name} defeated — -40 Toughness, Stormfall/Hundred Eyes reaction`)
          function addThunderLog(): void { sim.log(`${self.name}: Thunderclouds ${rt.sublimeThunder} seized by targets`) }
        },
        onBreak(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          const stacks = Number(rt.sublimeThunder ?? 0)
          if (stacks > 0) {
            sim.hit(self, self, { type: 'skill', mult: 0.2 * stacks, elem: 'Lightning', canCrit: false, toughDmg: 0, label: 'Thundercloud Weakness Break' })
            rt.sublimeThunder = 0
          }
          rt.sublimeIonization = false
          reinstate(sim, self, 'Shoot of Hundred Eyes')
          reinstate(sim, self, 'Twig of Hundred Eyes')
        },
      }
    })(),
  },
  // Super Idol: Center of Attention (Boss, Quantum): Net Battle! single 350%; Bring the Beat In!
  // AoE 350%; Get On the Mic! lock-on. Deviation: the Live Showdown sub-field split (prime/sub-field
  // targeting, Elation Skills, countdown) has no generic primitive and is not modelled; Stream Promo,
  // Fan Frenzy, Follower Growth and the SP/support talents are omitted.
  'Super Idol: Center of Attention': {
    abilities: [
      { id: 'idol_net', name: 'Net Battle!', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'idol_beat', name: 'Bring the Beat In!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Quantum' }] },
      { id: 'idol_mic', name: 'Get On the Mic!', targetRule: 'random', effects: [{ op: 'lockon' }] },
      { id: 'idol_promo', name: 'Stream Promo', targetRule: 'self', effects: [
        { op: 'buff', to: 'alliesOther', buff: { id: 'flooding_viewers', name: 'Flooding Viewers', mods: [{ stat: 'critRate', value: 0.25 }], turns: 1 } },
        { op: 'advance', pct: 0.25, to: 'alliesOther' },
      ] },
      { id: 'idol_frenzy', name: 'Fan Frenzy', targetRule: 'self', effects: [
        { op: 'buff', to: 'allies', buff: { id: 'fan_frenzy', name: 'Fan Frenzy', mods: [{ stat: 'mitigation', value: 0.20 }], turns: 1 } },
      ] },
      { id: 'idol_commence', name: 'Commence Chat Bombing!', targetRule: 'self', effects: [] },
      { id: 'idol_bullet', name: 'Bullet Comments Ready!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Quantum' }] },
      { id: 'idol_friendship', name: 'Friendship Level Adjustment', targetRule: 'self', effects: [] },
      { id: 'idol_super', name: 'Super Idol', targetRule: 'self', effects: [] },
      { id: 'idol_streamer', name: 'Dedicated Streamer', targetRule: 'self', effects: [] },
    ],
    // Live Showdown: Get On the Mic! locks a target and opens the Live Showdown countdown;
    // Stream Promo advances allies and raises CRIT; Fan Frenzy shields prime-field units;
    // Dedicated Streamer locks Toughness at combat start and dispels it when Live Showdown ends.
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['idol_mic', 'idol_net', 'idol_beat', 'idol_promo', 'idol_frenzy']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const endShowdown = (
        sim: SimApi, self: Unit, reason: string, outcome: 'cleared' | 'bullet' | 'none',
        removeTimer = true,
      ): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.idolShowdownActive !== true) return
        rt.idolShowdownActive = false
        if (removeTimer) {
          const tid = rt.idolShowdownTimerId as string | undefined
          const timer = tid ? sim.units().find(u => u.id === tid) : undefined
          if (timer) sim.unregisterUnit(timer.id, { liveShowdownEnd: true })
        }
        rt.idolShowdownTimerId = undefined
        const subs = ((rt.idolSubfield as string[] | undefined) ?? []).filter(id => sim.find(id))
        for (const id of subs) {
          const u = sim.find(id)
          if (u) sim.unregisterUnit(u.id, { liveShowdownEnd: true })
        }
        rt.idolSubfield = []
        const subCharId = rt.idolShowdownCharId as string | undefined
        rt.idolShowdownCharId = undefined
        sim.battlefieldOf?.clear()
        for (const u of sim.allies('ally')) {
          if (u.kind === 'char') {
            sim.removeBuff(u, 'live_subfield')
            sim.removeBuff(u, 'ally_gratuity')
          }
        }
        sim.removeBuff(self, 'toughness_lock')
        if (outcome === 'cleared') {
          sim.gainSp(2)
          sim.log(`${self.name}: Live Showdown dispelled (${reason}) — all sub-field units defeated, SP +2`)
        } else if (outcome === 'bullet') {
          sim.hitAoe(self, { type: 'skill', mult: 5.0, elem: 'Quantum', label: 'Bullet Comments Ready!' })
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            sim.addBuff(t, { id: 'idol_bullet_comment', name: 'Bullet Comment', mods: [], turns: 2, debuff: true, sourceId: self.id } as never)
          }
          sim.log(`${self.name}: Live Showdown dispelled (${reason}) — Bullet Comments Ready!`)
        } else {
          sim.log(`${self.name}: Live Showdown dispelled (${reason})${subCharId ? '' : ', sub-field target unavailable'}`)
        }
      }
      const startShowdown = (sim: SimApi, self: Unit): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.idolShowdownActive === true) endShowdown(sim, self, 'restarted', 'none')
        if (!sim.hasBuff(self, 'toughness_lock')) sim.addBuff(self, { id: 'toughness_lock', name: 'Toughness Lock', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        const seqNo = Number(rt.idolShowdownSeq ?? 0) + 1
        rt.idolShowdownSeq = seqNo
        const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
        if (!chars.length) return
        const pinned = chars.find(c => c.buffs.some(b => b.id === 'enemy_lockon'))
        const subChar = pinned ?? chars[sim.rngInt(chars.length)]!
        if (!sim.battlefieldOf) (sim as unknown as { battlefieldOf: Map<string, number> }).battlefieldOf = new Map()
        const fields = sim.battlefieldOf!
        for (const u of sim.units()) {
          if (u.dead) continue
          let field = 1
          if (u.id === subChar.id) field = 2
          else if (u.side === 'ally' && u.kind === 'summon' && sim.rt(u).ownerId === subChar.id) field = 2
          fields.set(u.id, field)
        }
        sim.addBuff(subChar, { id: 'live_subfield', name: 'Sub-field', mods: [], turns: Infinity, sourceId: self.id })
        rt.idolShowdownCharId = subChar.id
        const phase = sim.mechanics.hpBar(self) >= 2 ? 2 : 1
        const maxPop = phase === 1 ? 3 : 4
        rt.idolMaxPopularity = maxPop
        rt.idolAllyPopularity = 0
        rt.idolEnemyPopularity = maxPop
        rt.idolDurability = 1
        const subIds: string[] = []
        const addSub = (name: string, advancePct: number): void => {
          const spec = enemyAtLevel(name, self.base.level, 1)
          if (!spec) return
          const u = sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
          sim.addBuff(u, { id: 'idol_subfield', name: 'Sub-field Unit', mods: [], turns: Infinity, sourceId: self.id })
          sim.addBuff(u, {
            id: 'enemy_gratuity', name: 'Enemy Gratuity',
            mods: [{ stat: 'dmgAll', value: 0.60 / maxPop }], turns: Infinity,
            stacks: maxPop, maxStacks: maxPop, sourceId: self.id,
          } as never)
          fields.set(u.id, 2)
          if (advancePct > 0) sim.advance(u, advancePct)
          subIds.push(u.id)
        }
        if (phase === 1) {
          addSub('Aggressive Reading Material', 0.70)
          addSub('Aggressive Reading Material', 0.30)
          addSub('Aggressive Reading Material', 0.30)
        } else {
          addSub('Live Stream Assistant', 0.70)
          addSub('Rocking Rebel', 0.30)
          addSub('Rocking Rebel', 0.30)
        }
        rt.idolSubfield = subIds
        rt.idolShowdownActive = true
        const timer = sim.scheduleCountdown(self, {
          id: `idol_showdown_${self.id}_${seqNo}`, name: 'Live Showdown', side: self.side, elem: self.elem, spd: 100,
          onEnd(sim2, owner) {
            if (owner.dead) return
            const r2 = sim2.rt(owner) as Record<string, unknown>
            r2.idolShowdownTimerId = undefined
            const aliveSubs = ((r2.idolSubfield as string[] | undefined) ?? []).filter(id => sim2.find(id))
            endShowdown(sim2, owner, 'countdown', aliveSubs.length > 0 ? 'bullet' : 'cleared', false)
          },
        })
        rt.idolShowdownTimerId = timer.id
        sim.log(`${self.name}: Get On the Mic! — Live Showdown initiated (Phase ${phase}; sub-field ${subChar.name}; popularity 0/${maxPop})`)
      }
      return {
        onSpawn(sim, self) {
          sim.addBuff(self, { id: 'toughness_lock', name: 'Toughness Lock', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
          sim.addBuff(self, { id: 'idol_ally_popularity', name: 'Ally Popularity', mods: [], turns: Infinity, stacks: 0, maxStacks: 100, sourceId: self.id })
          sim.addBuff(self, { id: 'idol_enemy_popularity', name: 'Enemy Popularity', mods: [], turns: Infinity, stacks: 0, maxStacks: 100, sourceId: self.id })
          sim.advance(self, 0.50)
          const rt = sim.rt(self) as Record<string, unknown>
          rt.idolShowdownActive = false
          rt.idolSubfield = []
          rt.idolMaxPopularity = 3
          rt.idolAllyPopularity = 0
          rt.idolEnemyPopularity = 3
          rt.idolDurability = 1
        },
        onAfterAttack(sim, self, targets, ability) {
          if (!ability) return
          if (ability.id === 'idol_mic') {
            startShowdown(sim, self)
            return
          }
          if (ability.id === 'idol_friendship') {
            for (const t of targets) {
              if (t.name === 'Output Port 1') {
                sim.advance(t, 0.25)
                sim.addBuff(self, { id: 'idol_ally_popularity', name: 'Ally Popularity', mods: [], turns: Infinity, stacks: 1, maxStacks: 100, sourceId: self.id })
              } else if (t.name === 'Output Port 2') {
                sim.advance(t, 0.25)
                sim.log(`${self.name}: Enemy Popularity decreased — Output Port 2 advances 25%`)
              }
            }
          }
          if (ability.id === 'idol_bullet') {
            for (const t of sim.allies('ally')) {
              if (t.dead || t.kind !== 'char') continue
              sim.addBuff(t, { id: 'idol_bullet_comment', name: 'Bullet Comment', mods: [], turns: 2, debuff: true, sourceId: self.id } as never)
            }
          }
        },
        onAllyDeath(sim, self, dead) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (!((rt.idolSubfield as string[] | undefined) ?? []).includes(dead.id)) return
          const ids = ((rt.idolSubfield as string[] | undefined) ?? []).filter(id => id !== dead.id && sim.find(id))
          rt.idolSubfield = ids
          if (ids.length > 0) return
          const loss = Math.max(1, Math.floor(self.maxHp * 0.10))
          sim.hpDamage(self, loss, 'true', { floor: 0 })
          sim.applyFixedToughness(dead, self, 'Quantum', 200)
          sim.log(`${self.name}: all sub-field units eliminated — loses 10% Max HP and 200 Toughness`)
          endShowdown(sim, self, 'subfield_cleared', 'cleared')
        },
        onTurnStart(sim, self) {
          const rt = sim.rt(self) as Record<string, unknown>
          if (rt.idolShowdownActive === true) {
            const cid = rt.idolShowdownCharId as string | undefined
            if (!cid || !sim.find(cid)) endShowdown(sim, self, 'subfield_target_down', 'none')
          }
          for (const id of ['idol_ally_popularity', 'idol_enemy_popularity']) {
            const b = self.buffs.find(x => x.id === id)
            if (b) b.stacks = 0
          }
          rt.idolAllyPopularity = 0
          rt.idolEnemyPopularity = Number(rt.idolMaxPopularity ?? 3)
          sim.log(`${self.name}: Super Idol — popularity reset; Dedicated Streamer toughness lock ${sim.hasBuff(self, 'toughness_lock') ? 'active' : 'dispelled'}`)
        },
      }
    })(),
  },
  // Svarog (Boss, Physical): Banishing Punch single 300%; Burning Beam single 300% + 30% Delay;
  // Boost Deployment summons the Auxiliary Robot Arm Unit; Oppressive Embrace restrains and deals
  // 50% of the target's Max HP; its Restrain is dispelled when Svarog is Weakness Broken; Disabling
  // Field deals 50% Max HP and only targets the Restrained unit; Overload Warning charge -> authored
  // AoE 300%. Deviation: the Arm Unit's Overload mode / Controlled Blasting and the phase machine
  // are not modelled.
  'Svarog': {
    abilities: [
      { id: 'svarog_punch', name: 'Banishing Punch', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'svarog_beam', name: 'Burning Beam', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }, { op: 'delay', pct: 0.30 }] },
      { id: 'svarog_boost', name: 'Boost Deployment', targetRule: 'self', effects: [
        { op: 'summon', names: ['Auxiliary Robot Arm Unit'], count: 1 },
      ] },
      { id: 'svarog_bombing', name: 'Shrewd Bombing', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },
        { op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },
        { op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },
        { op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },{ op: 'aoe', mult: 0.2, elem: 'Physical' },
        { op: 'debuff', to: 'targets', chance: 1.0, buff: { id: 'svarog_defdown', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.30 }], turns: 2 } },
      ] },
    ],
    // Odd turns: Banishing Punch -> Burning Beam (+30% delay).
    // Even turns: Boost Deployment -> Shrewd Bombing; if Manipulator/Aux Arm already on field, use Banishing Punch -> Burning Beam instead.
    ai: {
      choose(sim, actor, rt, behavior) {
        const rrt = rt as unknown as Record<string, unknown>
        const turn = ((rrt.svarogTurn as number) ?? 0) + 1
        rrt.svarogTurn = turn
        const even = turn % 2 === 0
        const hasArm = sim.allies(actor.side).some(u => !u.dead && u.name.includes('Auxiliary Robot Arm Unit'))
        const seq = (even && !hasArm) ? ['svarog_boost', 'svarog_bombing'] : ['svarog_punch', 'svarog_beam']
        const id = seq[(rt.patternIndex ?? 0) % seq.length]!
        rt.patternIndex = ((rt.patternIndex ?? 0) + 1) % seq.length
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onBreak(sim, _self) {
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'svarog_restrain')
      },
    },
  },
  // Svarog (Complete): adds Power Amplification (+15% DMG all allies, stackable), Oversaturated
  // Bombardment (12×15% AoE + stackable DEF -20%/3t), Emergency Support (4 random Automaton
  // Beetle/Hound), Tactical Support (2 Automaton Direwolf), Burning Beam delay 50% and Boost
  // Deployment.
  'Svarog (Complete)': {
    abilities: [
      { id: 'svarogC_punch', name: 'Banishing Punch', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'svarogC_beam', name: 'Burning Beam', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }, { op: 'delay', pct: 0.50 }] },
      { id: 'svarogC_amp', name: 'Power Amplification', targetRule: 'self', effects: [
        { op: 'buff', to: 'allies', buff: { id: 'svarog_power_amp', name: 'Power Amplification', mods: [{ stat: 'dmgAll', value: 0.15 }], turns: Infinity, stacks: 1, maxStacks: 99 } },
      ] },
      { id: 'svarogC_bombard', name: 'Oversaturated Bombardment', targetRule: 'aoe', effects: [
        ...Array.from({ length: 12 }, () => ({ op: 'aoe' as const, mult: 0.15, elem: 'Physical' as const })),
        { op: 'debuff', to: 'targets', chance: 1.0, buff: { id: 'svarog_over_defdown', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.20 }], turns: 3, stacks: 1, maxStacks: 5 } },
      ] },
      { id: 'svarogC_emergency', name: 'Emergency Support', targetRule: 'self', effects: [
        { op: 'summon', names: ['Automaton Beetle', 'Automaton Hound'], count: 4 },
      ] },
      { id: 'svarogC_tactical', name: 'Tactical Support', targetRule: 'self', effects: [
        { op: 'summon', names: ['Automaton Direwolf'], count: 2 },
      ] },
      { id: 'svarogC_boost', name: 'Boost Deployment', targetRule: 'self', effects: [
        { op: 'summon', names: ['Auxiliary Robot Arm Unit'], count: 1 },
      ] },
    ],
    ai: new PatternAI(['svarogC_amp', 'svarogC_bombard', 'svarogC_emergency', 'svarogC_tactical', 'svarogC_boost', 'svarogC_beam', 'svarogC_punch']),
    passive: {
      onBreak(sim, _self) {
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'svarog_restrain')
      },
    },
  },
  // Swarm: True Sting (Boss, Wind): Time to Battle 250% + 2 Wind Shear (max 5); War Gear 300%
  // and triggers Wind Shear immediately on the target; Cyclonic Swarm 200% AoE + Wind Shear;
  // Ready Order charge -> Swarm Onslaught 200% AoE + Wind Shear (restores 5 Energy to all
  // characters, dispels CC on True Stings, and deals 4/5/6/7 × 180% extra hits before AoE when
  // 1/2/3/4 other True Stings live); Propagation summons 2 Juvenile Stings (phase 2 also
  // 1 Lesser Sting); Meiotic Division summons Juvenile Stings; Entomon Eulogy 40% Max HP +
  // 10 Toughness + 2 stacks of +10% DMG taken (3 turns, max 10 stacks).
  'Swarm: True Sting': {
    abilities: [
      { id: 'sting_battle', name: 'Time to Battle', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stacks: 2, stackAdd: 2, stackCap: 5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sting_wargear', name: 'War Gear', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'sting_cyclonic', name: 'Cyclonic Swarm', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stackAdd: 1, stackCap: 5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sting_ready', name: 'Ready Order', targetRule: 'self', effects: [] },
      { id: 'sting_onslaught', name: 'Swarm Onslaught', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stackAdd: 1, stackCap: 5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sting_wingflap', name: 'Wingflap', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stackAdd: 1, stackCap: 5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sting_propagation', name: 'Propagation', targetRule: 'self', cooldown: 2, effects: [] },
      { id: 'sting_meiotic', name: 'Meiotic Division', targetRule: 'self', cooldown: 2, effects: [
        { op: 'summon', names: ['Juvenile Sting'], count: 2 },
      ] },
      { id: 'sting_eulogy', name: 'Entomon Eulogy', targetRule: 'self', effects: [] },
    ],
    ai: (() => {
      const seq = ['sting_propagation', 'sting_battle', 'sting_wargear', 'sting_cyclonic', 'sting_ready', 'sting_meiotic', 'sting_wingflap']
      return {
        choose(sim, actor, rt, behavior) {
          if (sim.hasBuff(actor, 'sting_ready_charge')) return behavior.abilities.find(a => a.id === 'sting_onslaught')
          const id = seq[rt.patternIndex % seq.length]!
          rt.patternIndex++
          return behavior.abilities.find(a => a.id === id)
        },
      }
    })(),
    passive: {
      onSpawn(sim, self) { sim.rt(self).stingIndex = 0 },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'sting_ready') {
          sim.addBuff(self, { id: 'sting_ready_charge', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          return
        }
        if (ability?.id === 'sting_onslaught') {
          sim.removeBuff(self, 'sting_ready_charge')
          for (const a of sim.allies(self.side)) {
            if (a.dead || !a.name.startsWith('Swarm: True Sting')) continue
            // Dispels all Crowd Control debuffs and Weakness Breaks affecting True Stings.
            sim.removeDots(a, d => d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement')
            for (const b of [...a.buffs]) {
              if (!b.debuff) continue
              const n = `${b.id} ${b.name}`.toLowerCase()
              if (/freeze|imprison|entangle|outrage|domin|control|fear|sleep|stun|confine|crowd/.test(n)) sim.removeBuff(a, b.id)
            }
            if (a.broken) sim.restoreToughness(a)
          }
          for (const c of sim.allies('ally')) {
            if (c.dead || c.kind !== 'char' || c.maxEnergy <= 0) continue
            sim.gainEnergy(c, 5)
          }
          const others = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && u.name.startsWith('Swarm: True Sting')).length
          const extra = others > 0 ? Math.min(7, others + 3) : 0
          if (extra > 0) {
            sim.hitRandom(self, extra, { type: 'skill', mult: 1.8, elem: 'Wind', label: 'Swarm Onslaught (other True Stings)' })
            sim.log(`${self.name}: Swarm Onslaught +${extra}×180% hits from ${others} other True Sting(s)`)
          }
          return
        }
        if (ability?.id === 'sting_wargear') {
          const primary = targets[0]
          if (primary && !primary.dead) {
            const ws = primary.dots.find(d => d.kind === 'WindShear')
            if (ws) sim.triggerDot(primary, ws, { activator: self, frac: 1.0, label: 'War Gear' })
          }
          return
        }
        if (ability?.id === 'sting_propagation') {
          const phase2 = self.hp <= self.maxHp * 0.5
          const summon = (names: string[], count: number): void => sim.mechanics.executeAbility(self, {
            id: `sting_propagation_summon_${names.join('_')}`,
            name: 'Propagation',
            targetRule: 'self',
            effects: [{ op: 'summon', names, count }],
          }, [])
          summon(['Juvenile Sting'], 2)
          if (phase2) summon(['Lesser Sting'], 1)
          sim.log(`${self.name}: Propagation summons 2 Juvenile Stings${phase2 ? ' + 1 Lesser Sting' : ''} (phase ${phase2 ? 2 : 1})`)
        }
      },
      onKilled(sim, self) {
        for (const a of sim.allies('ally')) {
          if (a.kind !== 'char' || a.dead) continue
          sim.hit(self, a, { type: 'basic', elem: 'Wind', flat: Math.round(self.maxHp * 0.40), toughDmg: 10, canCrit: false, label: 'Entomon Eulogy' })
          if (a.dead) continue
          const b = a.buffs.find(x => x.id === 'sting_eulogy_vuln')
          if (b) b.stacks = Math.min(10, (b.stacks ?? 1) + 2)
          else sim.addBuff(a, { id: 'sting_eulogy_vuln', name: 'Entomon Eulogy', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, stacks: 2, maxStacks: 10, debuff: true, sourceId: self.id } as never)
        }
        sim.log(`${self.name}: Entomon Eulogy`)
      },
    },
  },
  // Ten Stonehearts: Aventurine of Stratagems (Boss, Imaginary): Heavy Stakes single 350%;
  // Distributed Investment bounce 110%×5; Points Fountain AoE 250%; The Loser's Time Is Over single
  // 570%; The Winner Takes It All AoE 570%. Deviation: Stratagems' Wagering (blinded dice / debt /
  // coin-flip economy) and the Eyes Once/Twice/Thrice Closed for Lies/Trickery/Schemes talents are
  // not modelled.
  'Swarm: True Sting (Complete)': {
    abilities: [
      { id: 'stingc_battle', name: 'Time to Battle', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stacks: 2, stackAdd: 2, stackCap: 5, turns: 3, chance: 1.0 },
      ] },
      { id: 'stingc_wargear', name: 'War Gear', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Wind' }] },
      { id: 'stingc_cyclonic', name: 'Cyclonic Swarm', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.5, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stackAdd: 1, stackCap: 5, turns: 3, chance: 1.0 },
      ] },
      { id: 'stingc_ready', name: 'Ready Order', targetRule: 'self', effects: [] },
      { id: 'stingc_onslaught', name: 'Swarm Onslaught', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.0, elem: 'Wind' },
      ] },
      { id: 'stingc_propagation', name: 'Propagation', targetRule: 'self', cooldown: 2, effects: [] },
      { id: 'stingc_eulogy', name: 'Entomon Eulogy', targetRule: 'self', effects: [] },
    ],
    ai: (() => {
      const seq = ['stingc_propagation', 'stingc_battle', 'stingc_wargear', 'stingc_cyclonic', 'stingc_ready']
      return {
        choose(sim, actor, rt, behavior) {
          if (sim.hasBuff(actor, 'sting_ready_charge')) return behavior.abilities.find(a => a.id === 'stingc_onslaught')
          const id = seq[(rt.patternIndex ?? 0) % seq.length]!
          rt.patternIndex = (rt.patternIndex ?? 0) + 1
          return behavior.abilities.find(a => a.id === id)
        },
      }
    })(),
    passive: {
      onSpawn(sim, self) { (sim.rt(self) as Record<string, unknown>).stingIndex = 0 },
      onTargetAttacked(sim, self, _attacker, target) {
        if (self.dead || target.dead || target.side !== 'ally' || target.kind !== 'char') return
        if (!target.buffs.some(b => b.id === 'stingc_onslaught_mark')) return
        const baseDmg = Math.max(0, Math.floor((sim.effAtk(self) as number) * 0.5))
        sim.applyOrRefreshDot(target, { kind: 'WindShear', elem: 'Wind', turns: 3, baseDmg, stacks: 1, stackAdd: 1, stackCap: 5, sourceUnit: self } as any)
      },
      onAfterAttack(sim, self, targets, ability) {
        const id = ability?.id
        if (id === 'stingc_ready') {
          sim.addBuff(self, { id: 'sting_ready_charge', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          return
        }
        if (id === 'stingc_wargear') {
          const primary = targets[0]
          if (primary && !primary.dead) {
            const ws = primary.dots.find((d: any) => d.kind === 'WindShear')
            if (ws) sim.triggerDot(primary, ws, { activator: self, frac: 1.0, label: 'War Gear' })
          }
          return
        }
        if (id === 'stingc_onslaught') {
          sim.removeBuff(self, 'sting_ready_charge')
          // Dispel CC debuffs and Weakness Break affecting True Stings.
          for (const a of sim.allies(self.side)) {
            if (a.dead || !a.name.startsWith('Swarm: True Sting')) continue
            sim.removeDots(a, (d: any) => d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement')
            for (const b of [...a.buffs]) {
              if (!b.debuff) continue
              const n = `${b.id} ${b.name}`.toLowerCase()
              if (/freeze|imprison|entangle|outrage|domin|control|fear|sleep|stun|confine|crowd/.test(n)) sim.removeBuff(a, b.id)
            }
            if (a.broken) sim.restoreToughness(a)
          }
          // Extra hits before main attack: 4/5/6/7 for 1/2/3/4 other True Stings.
          const others = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && u.name.startsWith('Swarm: True Sting')).length
          const extra = others > 0 ? Math.min(7, others + 3) : 0
          if (extra > 0) {
            sim.hitRandom(self, extra, { type: 'skill', mult: 1.0, elem: 'Wind', label: 'Swarm Onslaught (other True Stings)' })
            sim.log(`${self.name}: Swarm Onslaught +${extra}x100% hits from ${others} other True Sting(s)`)
          }
          // Main target gets Wind Shear stack (100% base chance). Full "every time they take DMG" marker is a known limitation.
          const primary = targets[0]
          if (primary && !primary.dead) {
            const baseDmg = Math.max(0, Math.floor((sim.effAtk(self) as number) * 0.5))
            sim.applyOrRefreshDot(primary, { kind: 'WindShear', elem: 'Wind', turns: 3, baseDmg, stacks: 1, stackAdd: 1, stackCap: 5, sourceUnit: self } as any)
            sim.addBuff(primary, { id: 'stingc_onslaught_mark', name: 'Swarm Onslaught', mods: [], turns: 2, debuff: true, sourceId: self.id } as any)
          }
          // Restore 5 extra Energy for all characters.
          for (const c of sim.allies('ally')) {
            if (c.dead || c.kind !== 'char' || (c.maxEnergy ?? 0) <= 0) continue
            sim.gainEnergyRaw(c, 5)
          }
          return
        }
        if (id === 'stingc_propagation') {
          const rt = sim.rt(self) as Record<string, unknown>
          const bar = Math.max(1, (self.hpPhaseIndex ?? 0) + 1)
          rt.stingBar = bar
          const spawn = (names: string[], count: number) => {
            for (let i = 0; i < count; i++) {
              const name = names[Math.floor(sim.rng() * names.length)]!
              const spec = enemyAtLevel(name, self.base.level, 1)
              if (!spec) continue
              const spawned = sim.mechanics.spawnSummon(self, { ...spec, name: spec.name, wave: (self as any).wave ?? 1, rank: spec.rank })
              applyTransmissionPheromone(sim as any, self)
              sim.log(`${self.name}: Propagation summons ${spawned.name}`)
            }
          }
          spawn(['Juvenile Sting'], 2)
          if (bar >= 2) spawn(['Lesser Sting'], 1)
          if (bar >= 3) {
            const clones = sim.allies(self.side).filter(u => !u.dead && u.name.startsWith('Swarm: True Sting (Complete)'))
            if (clones.length < 3) { // up to 2 spawns + original
              const others = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && !u.name.startsWith('Swarm: True Sting (Complete)'))
              if (sim.allies(self.side).filter(u => !u.dead).length >= 5 && others.length > 0) {
                const victim = others[0]!
                victim.dead = true; victim.hp = 0; (victim as any).untargetable = true
                sim.logger.emit({ type: 'SUMMON_DESPAWNED', source: self.name, target: victim.name, sourceId: self.id, targetId: victim.id, payload: { reason: 'propagation_clone_replace' } })
              }
              const spec = enemyAtLevel('Swarm: True Sting (Complete)', self.base.level, 1)
              if (spec) {
                const spawned = sim.mechanics.spawnSummon(self, { ...spec, name: spec.name, wave: (self as any).wave ?? 1, rank: spec.rank, hp: spec.hp })
                applyTransmissionPheromone(sim as any, self)
                sim.log(`${self.name}: Propagation creates clone ${spawned.name}`)
              }
            }
          }
          return
        }
      },
      onKilled(sim, self) {
        for (const a of sim.allies(self.side)) {
          if (a.dead || a.id === self.id) continue
          sim.hit(self, a, { type: 'basic', elem: 'Wind', flat: Math.round(self.maxHp * 0.20), toughDmg: 10, canCrit: false, label: 'Entomon Eulogy' })
          if (a.dead) continue
          const b = a.buffs.find((x: any) => x.id === 'sting_eulogy_vuln')
          if (b) b.stacks = Math.min(10, (b.stacks ?? 1) + 2)
          else sim.addBuff(a, { id: 'sting_eulogy_vuln', name: 'Entomon Eulogy', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, stacks: 2, maxStacks: 10, debuff: true, sourceId: self.id } as any)
        }
        sim.log(`${self.name}: Entomon Eulogy`)
      },
    },
  },

  'Ten Stonehearts: Aventurine of Stratagems': {
    abilities: [
      { id: 'avent_heavy', name: 'Heavy Stakes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'avent_invest', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 5, elem: 'Imaginary' }] },
      { id: 'avent_invest_bar2', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 8, elem: 'Imaginary' }] },
      { id: 'avent_fountain', name: 'Points Fountain', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'drainEnergyFlat', amount: 10 }] },
      { id: 'avent_bet', name: 'Time For A Bet', targetRule: 'single', effects: [
        { op: 'summon', names: ['"All or Nothing"'], count: 2 },
      ] },
      { id: 'avent_mad_party', name: "Big Spenders' Mad Party", targetRule: 'self', effects: [
        { op: 'summon', names: ['"All or Nothing"'], count: 4 },
      ] },
      { id: 'avent_loser', name: "The Loser's Time Is Over", targetRule: 'single', effects: [{ op: 'attack', mult: 5.7, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.0 }] },
      { id: 'avent_winner', name: 'The Winner Takes It All', targetRule: 'aoe', effects: [{ op: 'sweep', mult: 5.7, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.0 }] },
      { id: 'avent_wagering', name: "Stratagems' Wagering", targetRule: 'self', effects: [] },
    ],
    // Bar 1: odd Heavy Stakes -> Points Fountain; even Distributed Investment (5) -> Time For A Bet.
    // Bar 2: T1 8-hit investment -> Heavy Stakes; T2 Points Fountain -> Big Spenders' Mad Party;
    // T3 Heavy Stakes -> 8-hit investment (loops to T2). If a target lost the previous Gamble Banquet,
    // lock on to that target and use The Loser's Time Is Over instead of Heavy Stakes (raw).
    ai: {
      choose(sim, actor, rt, behavior) {
        const idx = rt.patternIndex ?? 0
        const bar = sim.mechanics.hpBar(actor)
        let id: string
        if (bar === 1) {
          const step = idx % 2
          const odd = Math.floor(idx / 2) % 2 === 0
          id = odd
            ? (step === 0 ? 'avent_heavy' : 'avent_fountain')
            : (step === 0 ? 'avent_invest' : 'avent_bet')
        } else {
          const t = Math.floor(idx / 2) % 3
          const step = idx % 2
          if (t === 0) id = step === 0 ? 'avent_invest_bar2' : 'avent_heavy'
          else if (t === 1) id = step === 0 ? 'avent_fountain' : 'avent_mad_party'
          else {
            const lockLoser = typeof (rt as any).aventLockLoserId === 'string' ? sim.find((rt as any).aventLockLoserId) : undefined
            if (step === 0 && lockLoser && !lockLoser.dead && lockLoser.side === 'ally') {
              sim.addTargetOverride(actor, lockLoser, 1)
              id = 'avent_loser'
            } else {
              id = step === 0 ? 'avent_heavy' : 'avent_invest_bar2'
            }
          }
        }
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    // Base Gamble (raw): Bet (1 gambler, immediately takes action, resolve on gambler turn end),
    // Mad Party (all gamblers, immediately take action, resolve on Aventurine next turn, +60% advance).
    // Dice give 1-6 points per hit; gem at 10+. Winner: full Energy + Ultimate activated + Favored by Fortune (+50% DMG).
    // Loser: Down on Your Luck (+20% taken) and attacked (Loser's Time Is Over / Winner Takes It All).
    passive: {
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const bar = sim.mechanics.hpBar(self)
        if (rt.aventBar !== bar) {
          rt.aventBar = bar
          rt.patternIndex = 0
        }
        const g = rt.aventGamble as { kind: string; mode: string; resolved?: boolean } | undefined
        if (g && g.mode === 'base' && g.kind === 'mad_party' && !g.resolved) {
          resolveAventurineGamble(sim as any, self)
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'avent_bet' && ability?.id !== 'avent_mad_party') return
        const rt = sim.rt(self) as Record<string, unknown>
        // Prevent stale unresolved gamble from leaking.
        if (rt.aventGamble && !(rt.aventGamble as { resolved?: boolean }).resolved) {
          resolveAventurineGamble(sim as any, self)
        }
        const chars = sim.allies('ally').filter((t) => t.kind === 'char' && !t.dead)
        if (chars.length === 0) return
        const gamblers = ability.id === 'avent_mad_party'
          ? chars
          : [targets.find((t) => t.kind === 'char' && !t.dead) ?? chars[Math.floor(sim.rng() * chars.length)]!]
        const gamblerIds = gamblers.map((t) => t.id)
        // Mark spawned dice (latest All or Nothing units owned by no one yet / newly spawned).
        const dice = sim.allies('enemy').filter((u) => !u.dead && (u.name === '"All or Nothing"' || u.name.startsWith('"All or Nothing" #')))
        const dieIds: string[] = []
        for (const d of dice) {
          const drt = sim.rt(d) as Record<string, unknown>
          if (drt.aventGambleOwnerId) continue
          drt.aventGambleOwnerId = self.id
          drt.aventGambleMode = 'base'
          dieIds.push(d.id)
        }
        // Ensure base dice are immune (spawn hook may have run before mark in some cases).
        for (const id of dieIds) {
          const d = sim.find(id)
          if (!d) continue
          if (!d.buffs.some((b) => b.id === 'aon_immune')) {
            sim.addBuff(d, { id: 'aon_immune', name: 'Fickle Fortune (immune to DMG)', mods: [{ stat: 'mitigation', value: 1.0 }], turns: Infinity, sourceId: d.id })
          }
        }
        const ownerRoll = ability.id === 'avent_mad_party'
          ? 4 + Math.floor(sim.rng() * 6) // 4..9
          : 2 + Math.floor(sim.rng() * 5) // 2..6
        rt.aventGamble = {
          kind: ability.id === 'avent_mad_party' ? 'mad_party' : 'bet',
          mode: 'base',
          gamblerIds,
          dieIds,
          points: {},
          ownerRoll,
          odds: 1,
          oddsCap: 1,
          resolved: false,
        }
        self.untargetable = true
        sim.addBuff(self, { id: 'avent_gamble_host', name: 'Gamble Host', mods: [], turns: Infinity, sourceId: self.id, unremovable: true })
        for (const t of chars) {
          const inGamble = gamblerIds.includes(t.id)
          sim.removeBuff(t, 'aon_points')
          if (inGamble) {
            sim.addBuff(t, { id: 'gamble_in', name: 'Gamble', mods: [], turns: Infinity, sourceId: self.id, unremovable: true })
            // Immediately Takes Action.
            sim.immediateAction(t)
          } else {
            sim.addBuff(t, { id: 'look_dont_speak', name: "Look, Don't Speak", mods: [], turns: Infinity, sourceId: self.id, debuff: true, unremovable: true, actionLock: true })
          }
        }
        if (ability.id === 'avent_mad_party') {
          (sim.rt(self) as Record<string, unknown>).pendingAdvancePct = 0.60
          sim.log(`${self.name}: Big Spenders' Mad Party advances the next action by 60%`)
        }
        sim.log(`${self.name}: ${ability.name} — Gamble started (${gamblerIds.length} gambler(s), owner roll ${ownerRoll})`)
      },
      onAnyActionEnd(sim, self, actor) {
        const rt = sim.rt(self) as Record<string, unknown>
        const g = rt.aventGamble as { kind: string; mode: string; gamblerIds: string[]; resolved?: boolean } | undefined
        if (!g || g.resolved || g.mode !== 'base' || g.kind !== 'bet') return
        if (actor.side !== 'ally' || actor.kind !== 'char') return
        if (!g.gamblerIds.includes(actor.id)) return
        resolveAventurineGamble(sim as any, self)
      },
    },
  },
  // Aventurine (Complete): exact Complete kit + Eyes Once/Twice/Thrice Closed for Lies/Trickery/
  // Schemes and Deep in Debt. Gamble odds start at 1 and double up to 16; winners gain Fenge's
  // Gift (15% DMG/stack), losers Fenge's Curse (2% taken/stack), both with stacks equal to the
  // current odds; Aventurine gains +20% DMG per Gamble. Big Spenders' Mad Party advances the next
  // action by 60%.
  'Ten Stonehearts: Aventurine of Stratagems (Complete)': {
    abilities: [
      { id: 'avent_c_heavy', name: 'Heavy Stakes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'avent_c_invest', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 8, elem: 'Imaginary' }] },
      { id: 'avent_c_invest5', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 5, elem: 'Imaginary' }] },
      { id: 'avent_c_fountain', name: 'Points Fountain', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Imaginary' }, { op: 'drainEnergyFlat', amount: 20 }] },
      { id: 'avent_c_loser', name: "The Loser's Time Is Over", targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.5, delayPct: 0.50 }] },
      { id: 'avent_c_winner', name: 'The Winner Takes It All', targetRule: 'aoe', effects: [{ op: 'sweep', mult: 5.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.5, delayPct: 0.50 }] },
      { id: 'avent_c_bet', name: 'Time For A Bet', targetRule: 'single', effects: [
        { op: 'summon', names: ['"All or Nothing"'], count: 2 },
      ] },
      { id: 'avent_c_mad_party', name: "Big Spenders' Mad Party", targetRule: 'self', effects: [
        { op: 'summon', names: ['"All or Nothing"'], count: 4 },
      ] },
      { id: 'avent_c_mad_abyss', name: 'The Mad Abyss', targetRule: 'self', effects: [
        { op: 'summon', names: ['"All or Nothing"'], count: 4 },
      ] },
    ],
    // Complete (Enemies.md): Bar 1 odd single -> AoE -20; even bounce -> Gamble Time.
    // Bar 2 odd bounce -> single; even AoE -20 -> Gamble Banquet.
    // Bar 3 odd bounce -> single; even AoE -20 -> Mad Abyss. Weakness Break returns to Turn 1.
    ai: {
      choose(sim, actor, rt, behavior) {
        const idx = rt.patternIndex ?? 0
        const bar = Math.max(1, Math.min(3, sim.mechanics.hpBar(actor) || 1))
        const step = idx % 2
        const odd = Math.floor(idx / 2) % 2 === 0
        let id: string
        if (bar === 1) {
          id = odd ? (step === 0 ? 'avent_c_heavy' : 'avent_c_fountain') : (step === 0 ? 'avent_c_invest5' : 'avent_c_bet')
        } else if (bar === 2) {
          id = odd ? (step === 0 ? 'avent_c_invest' : 'avent_c_heavy') : (step === 0 ? 'avent_c_fountain' : 'avent_c_mad_party')
        } else {
          id = odd ? (step === 0 ? 'avent_c_invest' : 'avent_c_heavy') : (step === 0 ? 'avent_c_fountain' : 'avent_c_mad_abyss')
        }
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.aventOdds = 1
        rt.aventBar = 1
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const bar = Math.max(1, Math.min(3, sim.mechanics.hpBar(self) || 1))
        if (rt.aventBar !== bar) {
          rt.aventBar = bar
          rt.patternIndex = 0
        }
        const g = rt.aventGamble as { kind: string; mode: string; resolved?: boolean } | undefined
        if (g && g.mode === 'complete' && !g.resolved && (g.kind === 'mad_party' || g.kind === 'mad_abyss')) {
          resolveAventurineGamble(sim as any, self)
        }
      },
      onBreak(sim, self) {
        // Weakness Break returns to Turn 1 (raw).
        const rt = sim.rt(self) as Record<string, unknown>
        rt.patternIndex = 0
      },
      onAfterAttack(sim, self, targets, ability) {
        const id = ability?.id
        if (id !== 'avent_c_bet' && id !== 'avent_c_mad_party' && id !== 'avent_c_mad_abyss') return
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.aventGamble && !(rt.aventGamble as { resolved?: boolean }).resolved) {
          resolveAventurineGamble(sim as any, self)
        }
        const chars = sim.allies('ally').filter((t) => t.kind === 'char' && !t.dead)
        if (chars.length === 0) return
        const gamblers = id === 'avent_c_bet'
          ? [targets.find((t) => t.kind === 'char' && !t.dead) ?? chars[Math.floor(sim.rng() * chars.length)]!]
          : chars
        const gamblerIds = gamblers.map((t) => t.id)
        const bar = Math.max(1, Math.min(3, sim.mechanics.hpBar(self) || 1))
        const oddsCap = bar <= 1 ? 4 : bar === 2 ? 8 : 16
        const odds = 1 // initial odds for the gamble is 1
        rt.aventOdds = odds
        rt.aventBar = bar
        // Deep in Debt: +20% DMG per gamble initiation.
        sim.addBuff(self, { id: 'deep_in_debt', name: 'Deep in Debt', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id, unremovable: true })

        // Mark spawned dice.
        const dice = sim.allies('enemy').filter((u) => !u.dead && (u.name === '"All or Nothing"' || u.name.startsWith('"All or Nothing" #')))
        const dieIds: string[] = []
        for (const d of dice) {
          const drt = sim.rt(d) as Record<string, unknown>
          if (drt.aventGambleOwnerId) continue
          drt.aventGambleOwnerId = self.id
          drt.aventGambleMode = 'complete'
          drt.aventCompleteDie = true
          drt.influxOfFortuity = false
          // Complete dice can be reduced to 1 HP (Overloadable) then explode.
          if (d.maxHp <= 0) { d.maxHp = 1000; d.base.hp = 1000; d.hp = 1000 }
          ;(d as any).overload = (d as any).overload ?? 0
          sim.removeBuff(d, 'aon_immune')
          dieIds.push(d.id)
        }

        // Aventurine's number: base ranges for bet/banquet; Abyss uses 3 dice * 2 (Enemies.md, authored mapping).
        let ownerRoll = 0
        if (id === 'avent_c_mad_abyss') {
          const d1 = 1 + Math.floor(sim.rng() * 6)
          const d2 = 1 + Math.floor(sim.rng() * 6)
          const d3 = 1 + Math.floor(sim.rng() * 6)
          ownerRoll = (d1 + d2 + d3) * 2
          sim.log(`${self.name}: Mad Abyss owner roll (${d1}+${d2}+${d3})*2=${ownerRoll}`)
        } else if (id === 'avent_c_mad_party') {
          ownerRoll = 4 + Math.floor(sim.rng() * 6) // 4..9
        } else {
          ownerRoll = 2 + Math.floor(sim.rng() * 5) // 2..6
        }

        rt.aventGamble = {
          kind: id === 'avent_c_bet' ? 'bet' : id === 'avent_c_mad_party' ? 'mad_party' : 'mad_abyss',
          mode: 'complete',
          gamblerIds,
          dieIds,
          points: {},
          ownerRoll,
          odds,
          oddsCap,
          resolved: false,
        }
        rt.aventExplodedDice = []
        for (const t of chars) {
          sim.removeBuff(t, 'aon_points')
          if (gamblerIds.includes(t.id)) {
            sim.addBuff(t, { id: 'gamble_in', name: 'Gamble', mods: [], turns: Infinity, sourceId: self.id, unremovable: true })
          } else {
            // Complete: targets not in Gamble are afflicted with Look, Don't Speak until Gamble ends.
            sim.addBuff(t, { id: 'look_dont_speak', name: "Look, Don't Speak", mods: [], turns: Infinity, sourceId: self.id, debuff: true, unremovable: true, actionLock: true })
          }
        }
        if (id === 'avent_c_mad_party') {
          (sim.rt(self) as Record<string, unknown>).pendingAdvancePct = 0.60
          sim.log(`${self.name}: Big Spenders' Mad Party advances the next action by 60%`)
        }
        sim.log(`${self.name}: ${ability?.name ?? 'Gamble'} - Gamble started (${gamblerIds.length} gambler(s), odds ${odds}/${oddsCap}, owner ${ownerRoll})`)
      },
      onAnyActionEnd(sim, self, actor) {
        const rt = sim.rt(self) as Record<string, unknown>
        const g = rt.aventGamble as { kind: string; mode: string; gamblerIds: string[]; resolved?: boolean } | undefined
        if (!g || g.resolved || g.mode !== 'complete' || g.kind !== 'bet') return
        if (actor.side !== 'ally' || actor.kind !== 'char') return
        if (!g.gamblerIds.includes(actor.id)) return
        resolveAventurineGamble(sim as any, self)
      },
    },
  },
  // The Giver, Master of Legions, Lance of Fury (Boss, Imaginary, all res 20%): Worldsplitting Spine
  // blast 160%/140%; Survivors Unto Dead Waters single 280%; Pyre of High Graves AoE 180%;
  // Ruination of Night and Light bounce 90%×4; The Vanquished Behold Woe vuln marker. Deviation:
  // Glory to All Honorable Dead, The Fallen Feeds My Might, Polis Protector, Tyrant of the Vanquished
  // and Bearing All Wounds' revive/phase mechanics are not modelled.
  'The Giver, Master of Legions, Lance of Fury': {
    abilities: [
      { id: 'giver_woe', name: 'The Vanquished Behold Woe', targetRule: 'self', effects: [] },
      { id: 'giver_fear', name: 'Glory to All Honorable Dead', targetRule: 'self', effects: [] },
      { id: 'giver_fury', name: 'Fury Falls, and All Bows to Strife', targetRule: 'self', effects: [] },
      { id: 'giver_might', name: 'The Fallen Feeds My Might', targetRule: 'self', effects: [] },
    ],
    // data/md order: Woe (Conquered + adds), Glory to All Honorable Dead (Strife-Granted Fear),
    // Fury Falls (shared Max-HP % AoE through Savage God), The Fallen Feeds My Might (absorb adds).
    ai: new PatternAI(['giver_woe', 'giver_fear', 'giver_fury', 'giver_might']),
    passive: (() => {
      const armor = warArmor({ stacks: 7, shatterPct: 0.10, delayPct: 0.10, brokenPct: 0.01 })
      return {
        onSpawn(sim: SimApi, self: Unit) {
          armor.onSpawn!(sim, self)
          const chars = sim.units().filter(u => u.side === 'ally' && u.kind === 'char' && !u.dead)
          for (const u of chars) {
            sim.addBuff(u, { id: 'conquered', name: 'Conquered', mods: [{ stat: 'maxRestorablePct', value: -0.5 }], turns: Infinity, sourceId: self.id, debuff: true })
            sim.addBuff(u, { id: 'strife_fear', name: 'Strife-Granted Fear', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: Infinity, sourceId: self.id, debuff: true })
            const spec = enemyAtLevel('Conquer or Be Conquered', self.base.level)
            if (spec) {
              const add = sim.mechanics.spawnSummon(self, { ...spec, name: 'Conquer or Be Conquered', wave: (self as Unit & { wave?: number }).wave ?? 1 })
              sim.rt(add).giverOwnerId = u.id
            }
          }
          sim.log(`${self.name}: The Vanquished Behold Woe seeds Conquered and Conquer or Be Conquered`)
        },
        onAfterAttack(sim, self, _targets, ability) {
          if (ability?.id === 'giver_woe') {
            // Woe: (re)apply Conquered to any character missing it and spawn its linked add.
            for (const u of sim.allies('ally')) {
              if (u.kind !== 'char' || u.dead) continue
              if (!u.buffs.some(b => b.id === 'conquered')) {
                sim.addBuff(u, { id: 'conquered', name: 'Conquered', mods: [{ stat: 'maxRestorablePct', value: -0.5 }], turns: Infinity, sourceId: self.id, debuff: true })
              }
              const hasAdd = sim.allies(self.side).some(a => !a.dead && a.name === 'Conquer or Be Conquered' && sim.rt(a).giverOwnerId === u.id)
              if (!hasAdd) {
                const spec = enemyAtLevel('Conquer or Be Conquered', self.base.level)
                if (spec) {
                  const add = sim.mechanics.spawnSummon(self, { ...spec, name: 'Conquer or Be Conquered', wave: (self as Unit & { wave?: number }).wave ?? 1 })
                  sim.rt(add).giverOwnerId = u.id
                }
              }
            }
          }
          if (ability?.id === 'giver_fear') {
            // Glory to All Honorable Dead: Strife-Granted Fear (+10% DMG taken, no duration).
            for (const u of sim.allies('ally')) {
              if (u.kind !== 'char' || u.dead) continue
              sim.addBuff(u, { id: 'strife_fear', name: 'Strife-Granted Fear', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: Infinity, sourceId: self.id, debuff: true })
            }
          }
          if (ability?.id === 'giver_fury') {
            // Fury Falls, and All Bows to Strife: 20% × (1 + adds absorbed) Max HP damage to all allies.
            // Raw: high chance (150% Base Chance) of applying Imprisonment to targets in the "Conquered" state.
            const absorbed = Number((sim.rt(self).giverAbsorbedCount as number) ?? 0)
            const mult = 0.20 * (1 + absorbed)
            for (const u of sim.allies('ally')) {
              if (u.kind !== 'char' || u.dead) continue
              sim.hit(self, u, { type: 'skill', scaleStat: 'hp', mult, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Fury Falls, and All Bows to Strife' })
              if (u.buffs.some(b => b.id === 'conquered')) {
                sim.applyOrRefreshDot(u, { kind: 'Imprisonment', elem: 'Imaginary', turns: 1, sourceUnit: self, baseDmg: 0, turnsMode: 'max' })
                sim.delay(u, 0.30)
                sim.addBuff(u, { id: 'imprisonSpd', name: 'Imprisoned SPD-10%', mods: [{ stat: 'spdDown', value: 0.1 }], sourceId: self.id })
              }
            }
          }
        },
        damageTakenMult(_sim: SimApi, _self: Unit, attacker: Unit) {
          return attacker.buffs.some(b => b.id === 'conquered') ? 2.0 : 1.0
        },
        onHitTaken(sim: SimApi, self: Unit, attacker: Unit, ability?: AbilityType) {
          armor.onHitTaken!(sim, self, attacker, ability)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          // Strife-Granted Fear is tied to Conquered; if the debuff was cleansed, Fear is dispelled too.
          for (const u of sim.allies('ally')) {
            if (u.kind !== 'char' || u.dead) continue
            if (u.buffs.some(b => b.id === 'strife_fear') && !u.buffs.some(b => b.id === 'conquered')) {
              sim.removeBuff(u, 'strife_fear')
            }
          }
        },
        onTurnEnd(sim: SimApi, self: Unit) {
          armor.onTurnEnd?.(sim, self)
        },
        onKilled(sim: SimApi, self: Unit) {
          // The Fallen Feeds My Might: absorb remaining Conquer or Be Conquered, shatter their
          // owners' Conquered link, cleanse/de-break Savage God and add Toughness Protection.
          const adds = sim.allies(self.side).filter(u => !u.dead && u.name === 'Conquer or Be Conquered')
          sim.rt(self).giverAbsorbedCount = adds.length
          for (const add of adds) {
            sim.rt(add).giverAbsorbed = true
            sim.removeBuff(add, 'cobc_vuln')
            sim.kill(self, add)
          }
          const savage = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Savage God, Mad King'))
          if (savage) {
            while (sim.dispel(savage)) { /* dispel CC */ }
            if (savage.broken) sim.restoreToughness(savage)
            sim.addBuff(savage, {
              id: 'fallen_might', name: 'The Fallen Feeds My Might',
              mods: [{ stat: 'dmgAll', value: 0.20 * Math.max(1, adds.length) }],
              turns: Infinity, sourceId: self.id, toughnessImmune: true,
            } as never)
            sim.log(`${savage.name}: The Fallen Feeds My Might (${adds.length} absorbed, Toughness Protection)`)
          }
        },
      }
    })(),
  },
  // The Past, Present, and Eternal Show (Boss, Physical/Imaginary): composite of the Harmonious
  // Choir trio — Cleansing Flagellation single Physical 320%; Admonishment of the Masses blast
  // Physical 280%/200%; All Is Bright single Imaginary 280%; All Is Calm applies Alien Dream;
  // Redeeming Grace single Imaginary 360%; A Cup Runneth Over For You charge (DoT); Holy Night charge
  // -> authored AoE Imaginary 300%. Deviation: Hearing Together As One, Appeal/Decree (element
  // switching + shared-state talents), and Shackle-Bearing Messenger are not modelled.
  'The Past, Present, and Eternal Show': {
    abilities: [
      { id: 'show_flagellation', name: 'Cleansing Flagellation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Physical' }] },
      { id: 'show_admonishment', name: 'Admonishment of the Masses', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.0, elem: 'Physical' }] },
      { id: 'show_bright', name: 'All Is Bright', targetRule: 'single', effects: [{ op: 'attack', mult: 2.8, elem: 'Imaginary' }] },
      { id: 'show_calm', name: 'All Is Calm', targetRule: 'aoe', effects: [{ op: 'alienDream', chance: 1.2, healPct: 0.35, vuln: 0.5 }] },
      { id: 'show_grace', name: 'Redeeming Grace', targetRule: 'single', effects: [{ op: 'attack', mult: 3.6, elem: 'Imaginary' }] },
      { id: 'show_cup', name: 'A Cup Runneth Over For You', targetRule: 'aoe', cast: 1, effects: [{ op: 'dot', kind: 'WindShear', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'show_holy', name: 'Holy Night', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'show_dance', name: 'Dance for Synchrony', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Physical' }] },
      { id: 'show_hearing', name: 'Hearing, Together As One', targetRule: 'self', effects: [] },
      { id: 'show_appeal', name: 'Appeal, Singular Grace', targetRule: 'self', effects: [] },
      { id: 'show_decree', name: 'Decree, Unified with Divine', targetRule: 'self', effects: [] },
      { id: 'show_enact', name: 'Enact, Heed Thy Command', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['show_holy', 'show_grace', 'show_admonishment', 'show_bright', 'show_flagellation', 'show_cup', 'show_calm']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    onCountdownEnd(sim, self) {
      for (const puppet of sim.allies(self.side)) {
        if (puppet.dead || !/^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(puppet.name)) continue
        if (puppet.broken) sim.restoreToughness(puppet)
        while (sim.dispel(puppet)) { /* dispel every removable control debuff */ }
        sim.queueEnemyExtra(puppet)
      }
      // Dance for Synchrony (md): AoE Wind Shear/Shock -> AoE Alien Dream -> AoE physical attack.
      const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
      for (const target of chars) {
        const elem = sim.rng() < 0.5 ? 'Wind' : 'Lightning'
        sim.applyOrRefreshDot(target, {
          kind: elem === 'Wind' ? 'WindShear' : 'Shock', elem, turns: 2,
          baseDmg: Math.round(sim.effAtk(self) * 0.5), sourceUnit: self,
        })
      }
      for (const target of chars) {
        if (!target.dead) applyAlienDream(sim, self, target, { healPct: 0.35, vuln: 0.5, turns: 2, chance: 1.0, abilityId: 'show_dance', abilityName: 'Dance for Synchrony' })
      }
      for (const target of sim.allies('ally')) {
        if (target.kind !== 'char' || target.dead) continue
        sim.hit(self, target, { type: 'skill', mult: 2.0, elem: 'Physical', label: 'Dance for Synchrony' })
      }
      sim.log(`${self.name}: Commandment resolves Dance for Synchrony`)
    },
    phases: [
      { id: 'show_p1', name: 'Phase 1' },
      {
        id: 'show_p2', name: 'Phase 2', start: { hpBelow: 0.5 },
        onEnter(sim, self) {
          const puppets = sim.allies(self.side).filter(u => !u.dead && /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name))
          const timer = sim.units().find(u => u.id === sim.rt(self).showCommandmentId)
          if (timer) sim.advance(timer, 1.0)
          // Bar 2 start (md): clear Weakness Break + debuffs on all puppets and give Director to all.
          for (const p of puppets) {
            if (p.broken) sim.restoreToughness(p)
            while (sim.dispel(p)) { /* clear debuffs */ }
            sim.addBuff(p, { id: 'impresario', name: 'Impresario', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
          }
          const tomorrow = puppets.find(u => u.name.startsWith('"Tomorrow in Harmonious Chords"'))
          if (tomorrow) sim.queueEnemyExtra(tomorrow)
          const present = puppets.find(u => u.name.startsWith('"Present Inebriated in Revelry"'))
          if (present) sim.advance(present, 0.35)
          const past = puppets.find(u => u.name.startsWith('"Past Confined and Caged"'))
          if (past) sim.delay(past, 0.35)
          sim.log(`${self.name}: Phase 2 begins - Commandment immediate, Tomorrow extra action`)
        },
      },
    ],
    passive: {
      onSpawn(sim, self) {
        const commandment = sim.mechanics.scheduleCountdown(self, 'Commandment', 70)
        sim.rt(self).showCommandmentId = commandment.id
        const puppets = sim.allies(self.side).filter(u => !u.dead && /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name))
        const pick = puppets.length ? puppets[sim.rngInt(puppets.length)] : undefined
        if (pick) sim.addBuff(pick, { id: 'impresario', name: 'Impresario', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
      },
      onTurnStart(sim, self) {
        const isPuppet = (u: Unit): boolean => /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name)
        const puppets = sim.allies(self.side).filter(u => !u.dead && isPuppet(u))
        if (!puppets.some(u => u.buffs.some(b => b.id === 'impresario'))) {
          const pool = puppets.filter(u => !u.broken)
          const pick = (pool.length ? pool : puppets)[sim.rngInt(Math.max(1, (pool.length ? pool : puppets).length))]
          if (pick) sim.addBuff(pick, { id: 'impresario', name: 'Impresario', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
        }
        const imp = puppets.find(u => u.buffs.some(b => b.id === 'impresario'))
        if (imp) sim.queueEnemyExtra(imp)
      },
      onAllyBreak(sim, self, ally) {
        const isPuppet = /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(ally.name)
        if (!isPuppet) return
        const timer = sim.units().find(u => u.id === sim.rt(self).showCommandmentId)
        if (timer) sim.delay(timer, 0.25)
        if (!ally.buffs.some(b => b.id === 'impresario')) return
        sim.removeBuff(ally, 'impresario')
        sim.delay(ally, 1.75)
        const puppets = sim.allies(self.side).filter(u => !u.dead && /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name))
        if (puppets.length && puppets.every(u => u.broken)) {
          sim.hpDamage(self, Math.round(self.maxHp * 0.15), 'true', { floor: 0 })
          for (const u of puppets) {
            sim.delay(u, 1.0)
            sim.addBuff(u, { id: 'show_dissonance', name: 'DMG taken up', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: 1, sourceId: self.id, debuff: true })
          }
        } else {
          const pool = puppets.filter(u => !u.broken)
          const pick = pool[sim.rngInt(pool.length)]
          if (pick) sim.addBuff(pick, { id: 'impresario', name: 'Impresario', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
        }
      },
      onAllyRecover(sim, self, ally) {
        if (!/^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(ally.name)) return
        for (const u of sim.allies(self.side)) sim.removeBuff(u, 'impresario')
        sim.addBuff(ally, { id: 'impresario', name: 'Impresario', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
      },
    },
  },
  // The Ravaged Unconquerable (Boss, Imaginary; res 40% Physical/Wind/Imaginary): stronger sibling of
  // The Giver. Lightning Spear of the Firmament single 240%; Hewing of the River of Souls single
  // 360%; Unceasing Flames of War AoE 280%; Sky-Piercing Lance bounce 120%×4; Worldsplitting Spine
  // blast 220%/180%; Survivors Unto Dead Waters single 400%; Pyre of High Graves AoE 320%;
  // Ruination of Night and Light bounce 120%×4. Deviation: The Solitary Throne / The Last Monarch,
  // Submit or Die, Will of Strife and the phase mechanics are not modelled.
  'The Ravaged Unconquerable': {
    abilities: [
      { id: 'ravaged_spear', name: 'Lightning Spear of the Firmament', targetRule: 'single', effects: [{ op: 'attack', mult: 2.4, elem: 'Imaginary' }] },
      { id: 'ravaged_hewing', name: 'Hewing of the River of Souls', targetRule: 'single', effects: [{ op: 'attack', mult: 3.6, elem: 'Imaginary' }] },
      { id: 'ravaged_flames', name: 'Unceasing Flames of War', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Imaginary' }] },
      { id: 'ravaged_lance', name: 'Sky-Piercing Lance', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.2, hits: 5, elem: 'Imaginary' }] },
      { id: 'ravaged_spine', name: 'Worldsplitting Spine', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.2, adjMult: 1.8, elem: 'Imaginary' }, { op: 'delay', pct: 0.10 }] },
      { id: 'ravaged_survivors', name: 'Survivors Unto Dead Waters', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Imaginary' }, { op: 'delay', pct: 0.15 }] },
      { id: 'ravaged_pyre', name: 'Pyre of High Graves', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.2, elem: 'Imaginary' }, { op: 'delay', pct: 0.10 }] },
      { id: 'ravaged_ruination', name: 'Ruination of Night and Light', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.2, hits: 10, elem: 'Imaginary' }] },
      { id: 'ravaged_calamity', name: 'Calamity Eternal', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 0.8, elem: 'Imaginary' }] },
      { id: 'ravaged_realms', name: 'All Realms Leveled, All Legions to Dust', targetRule: 'self', effects: [{ op: 'distribute', mult: 22.0, elem: 'Imaginary' }] },
      { id: 'ravaged_fury', name: 'Fury Falls, and All Bows to Strife', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 6.0, elem: 'Imaginary' }] },
      { id: 'ravaged_solitary', name: 'The Solitary Throne', targetRule: 'self', effects: [] },
      { id: 'ravaged_lastmonarch', name: 'The Last Monarch', targetRule: 'self', effects: [] },
      { id: 'ravaged_sever', name: 'Sever the Path Homeward', targetRule: 'self', effects: [] },
      { id: 'ravaged_deathglory', name: 'Death Brings Glory', targetRule: 'self', effects: [] },
      { id: 'ravaged_will', name: 'Will of Strife', targetRule: 'self', effects: [] },
    ],
    actionsPerTurn: 4,
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.ravagedForce) {
          const id = r.ravagedForce as string
          r.ravagedForce = undefined
          return behavior.abilities.find(a => a.id === id)
        }
        const phase2 = (actor.hpPhaseIndex ?? 0) >= 1 || sim.mechanics.hpBar(actor) >= 2
        const seq = phase2
          ? ['ravaged_flames', 'ravaged_ruination', 'ravaged_fury', 'ravaged_calamity']
          : ['ravaged_spine', 'ravaged_flames', 'ravaged_survivors', 'ravaged_pyre', 'ravaged_hewing', 'ravaged_spear', 'ravaged_lance', 'ravaged_calamity']
        const id = seq[(rt.patternIndex ?? 0) % seq.length]!
        rt.patternIndex = (rt.patternIndex ?? 0) + 1
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: (() => {
      const isP2 = (sim: SimApi, self: Unit): boolean =>
        (self.hpPhaseIndex ?? 0) >= 1 || sim.mechanics.hpBar(self) >= 2
      const gloryOf = (u: Unit): number => { const g = u.buffs.find(b => b.id === 'glory' || b.id === 'glory_sp'); return g ? (g.stacks ?? 1) : 0 }
      const reduceGlory = (sim: SimApi, self: Unit, reason: string): void => {
        for (const u of sim.allies('ally')) {
          if (u.kind !== 'char' || u.dead) continue
          const g = u.buffs.find(b => b.id === 'glory' || b.id === 'glory_sp')
          if (!g || (g.stacks ?? 1) <= 1) continue
          const before = g.stacks ?? 1
          g.stacks = 1
          sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: u.name, sourceId: self.id, targetId: u.id, payload: { stat: 'glory', before, after: 1, reason } })
        }
      }
      const restoreSp = (sim: SimApi, n: number): void => {
        // Sever the Path Homeward / Death Brings Glory: targets' SP may exceed the normal limit.
        if (sim.sp() + n > sim.maxSp) sim.maxSp = sim.sp() + n
        sim.gainSp(n)
      }
      const grantGlory = (sim: SimApi, attacker: Unit): void => {
        if (attacker.side !== 'ally' || attacker.kind !== 'char' || attacker.dead) return
        const g = attacker.buffs.find(b => b.id === 'glory' || b.id === 'glory_sp')
        if (!g) return
        const before = g.stacks ?? 1
        sim.addBuff(attacker, { id: g.id, name: 'Glory', mods: g.mods.map(m => ({ ...m })), turns: Infinity, maxStacks: 99, sourceId: attacker.id })
        const after = attacker.buffs.find(b => b.id === g.id)?.stacks ?? before
        sim.logger.emit({ type: 'STAT_CHANGED', source: attacker.name, target: attacker.name, sourceId: attacker.id, targetId: attacker.id, payload: { stat: 'glory', before, after, gained: after - before } })
      }
      const selfDmg = (sim: SimApi, self: Unit, pct: number, why: string): void => {
        const amt = Math.max(0, Math.floor(self.maxHp * pct))
        if (amt <= 0 || self.dead) return
        sim.hpDamage(self, amt, 'true', { floor: 0 })
        sim.log(`${self.name} takes ${amt} Imaginary DMG (${why})`)
        if (self.hp <= 0) sim.kill(self, self)
      }
      const enterP2 = (sim: SimApi, self: Unit): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.ravagedP2 === true || !isP2(sim, self)) return
        rt.ravagedP2 = true
        sim.removeBuff(self, 'ravaged_armor')
        sim.removeBuff(self, 'ravaged_armor_mit')
        sim.removeBuff(self, 'ravaged_armor_broken')
        sim.addBuff(self, { id: 'ravaged_centi', name: 'Centirefined War Armor', mods: [], turns: Infinity, stacks: 49, maxStacks: 99, sourceId: self.id })
        sim.addBuff(self, { id: 'ravaged_centi_mit', name: 'Centirefined War Armor (DMG taken -25%)', mods: [{ stat: 'mitigation', value: 0.25 }], turns: Infinity, sourceId: self.id })
        sim.addBuff(self, { id: 'ravaged_centi_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
        reduceGlory(sim, self, 'Death Brings Glory')
        sim.log(`${self.name}: The Last Monarch — Centirefined War Armor 49, Toughness Protection; all targets' Glory reduced to 1`)
      }
      const shatter = (sim: SimApi, self: Unit, attacker: Unit, centi: boolean): void => {
        if (centi) {
          sim.removeBuff(self, 'ravaged_centi')
          sim.removeBuff(self, 'ravaged_centi_mit')
          sim.removeBuff(self, 'ravaged_centi_guard')
          sim.addBuff(self, { id: 'ravaged_centi_broken', name: 'Centirefined War Armor destroyed', mods: [], turns: Infinity, sourceId: self.id })
          selfDmg(sim, self, 0.03, 'Centirefined War Armor destroyed')
          sim.applyFixedToughness(attacker, self, 'Imaginary', 320)
          sim.delay(self, 0.50)
          restoreSp(sim, 4)
          grantGlory(sim, attacker)
          sim.log(`${self.name}: Centirefined War Armor destroyed — 3% Max HP DMG, -320 Toughness, delay 50%, SP +4, attacker Glory +1`)
          return
        }
        sim.removeBuff(self, 'ravaged_armor')
        sim.removeBuff(self, 'ravaged_armor_mit')
        sim.addBuff(self, { id: 'ravaged_armor_broken', name: 'War Armor destroyed', mods: [], turns: Infinity, sourceId: self.id })
        selfDmg(sim, self, 0.03, 'War Armor destroyed')
        sim.applyFixedToughness(attacker, self, 'Imaginary', 80)
        sim.delay(self, 0.10)
        restoreSp(sim, 4)
        sim.log(`${self.name}: War Armor destroyed — 3% Max HP DMG, -80 Toughness, delay 10%, SP +4`)
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          sim.rt(self).ravagedP2 = false
          sim.rt(self).ravagedArmorMax = 12
          for (const u of sim.units()) {
            if (u.side !== 'ally' || u.kind !== 'char' || u.dead) continue
            applyGlory(sim, [u], { critDmg: 0.02, perSp: true })
          }
          sim.addBuff(self, { id: 'ravaged_armor', name: 'War Armor', mods: [], turns: Infinity, stacks: 12, maxStacks: 12, sourceId: self.id })
          sim.addBuff(self, { id: 'ravaged_armor_mit', name: 'War Armor (DMG taken -25%)', mods: [{ stat: 'mitigation', value: 0.25 }], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Glory applied (+2% CRIT DMG per stack, +1 per SP); War Armor 12 (-25% DMG taken)`)
        },
        onHitTaken(sim: SimApi, self: Unit, attacker: Unit) {
          const loss = Math.max(1, gloryOf(attacker))
          const armor = self.buffs.find(b => b.id === 'ravaged_armor')
          const centi = self.buffs.find(b => b.id === 'ravaged_centi')
          if (armor) {
            const before = armor.stacks ?? 1
            armor.stacks = Math.max(0, before - loss)
            sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { stat: 'warArmor', before, after: armor.stacks } })
            if ((armor.stacks ?? 0) <= 0) shatter(sim, self, attacker, false)
          } else if (centi) {
            const before = centi.stacks ?? 1
            centi.stacks = Math.max(0, before - loss)
            sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { stat: 'centirefinedWarArmor', before, after: centi.stacks } })
            if ((centi.stacks ?? 0) <= 0) shatter(sim, self, attacker, true)
          } else if (self.buffs.some(b => b.id === 'ravaged_armor_broken' || b.id === 'ravaged_centi_broken')) {
            selfDmg(sim, self, 0.003, 'Armor destroyed — extra DMG on attack')
          }
          enterP2(sim, self)
        },
        onBeforeAttack(sim: SimApi, self: Unit, ability?: { id: string; name: string }) {
          if (ability?.id !== 'ravaged_fury') return
          const count = sim.allies(self.side).filter(u => !u.dead && u.name === 'The Conquered' && u.buffs.some(b => b.id === 'ravaged_centi' || b.id === 'centi_armor')).length
          if (count > 0) sim.addBuff(self, { id: 'ravaged_fury_bonus', name: 'Fury Falls (Centirefined War Armor)', mods: [{ stat: 'dmgAll', value: count }], turns: 1, sourceId: self.id })
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          const rt = sim.rt(self) as Record<string, unknown>
          enterP2(sim, self)
          if (ability.id === 'ravaged_fury') sim.removeBuff(self, 'ravaged_fury_bonus')
          if (ability.id === 'ravaged_calamity') {
            if (isP2(sim, self)) {
              rt.ravagedForce = 'ravaged_fury'
              sim.log(`${self.name}: Calamity Eternal — next action uses Fury Falls together with The Giver, Master of Legions, Lance of Fury`)
            } else {
              rt.ravagedArmorMax = 25
              const a = self.buffs.find(b => b.id === 'ravaged_armor')
              if (a) { a.maxStacks = 25; a.stacks = 25 }
              rt.ravagedForce = 'ravaged_realms'
              sim.log(`${self.name}: Calamity Eternal — War Armor stack limit 25; next action uses All Realms Leveled, All Legions to Dust`)
            }
            sim.delay(self, 0.25)
            return
          }
          if (ability.id === 'ravaged_realms') {
            reduceGlory(sim, self, 'All Realms Leveled, All Legions to Dust')
          }
        },
        onRecover(sim: SimApi, self: Unit) {
          reduceGlory(sim, self, 'recovered from Weakness Break')
        },
        onTurnStart(sim: SimApi, self: Unit) {
          enterP2(sim, self)
        },
        onTurnEnd(sim: SimApi, self: Unit) {
          if (isP2(sim, self)) return
          sim.removeBuff(self, 'ravaged_armor_broken')
          const max = Number((sim.rt(self).ravagedArmorMax as number | undefined) ?? 12)
          const a = self.buffs.find(b => b.id === 'ravaged_armor')
          if (a) { a.maxStacks = max; a.stacks = max }
          else sim.addBuff(self, { id: 'ravaged_armor', name: 'War Armor', mods: [], turns: Infinity, stacks: max, maxStacks: max, sourceId: self.id })
          if (!sim.hasBuff(self, 'ravaged_armor_mit')) sim.addBuff(self, { id: 'ravaged_armor_mit', name: 'War Armor (DMG taken -25%)', mods: [{ stat: 'mitigation', value: 0.25 }], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: War Armor restored to ${max}`)
        },
      }
    })(),
  },
  // Unwaning Ageless Immortal (Boss, Lightning/Wind): Wavering Bleat 350%; Caress of Wind 280%;
  // Punishing Bolts 300%/300%; Rite of Great Arbor Metamorphosis bounce 100%×3 + WindShear 100%;
  // Guiding Vulturnus 150%/100% + WindShear; Arboreal Thorns 100% + WindShear; Hardy Leaf Sheath
  // DEF +200% + 1-turn Toughness immunity; Flamboyant Gore 400% (+20% per Ambrosial Arbor branch)
  // at 3 charges from Twig of Lavish Fruits actions; Back to Life heals summons 1.5% boss Max HP.
  // Heavenbound One And All spawns Abominations of Abundance + Ambrosial Arbor branch; summon
  // deaths deal 0.8% Max HP true DMG, -20 Toughness and respawn. Enhanced phase spawns Celestial
  // Cherub, Celestial Maiden, Arbor branch with Right-Hand Man (-45% DMG taken each), RHM deaths
  // deal 8% Max HP, -160 Toughness, respawn an Arbor branch; Power Leak transfers weaknesses to
  // RHMs and back; Power of Sustenance gives the killer +10% DMG per Arbor branch defeated.
  // Authored: synthetic Abomination/Arbor-branch stats (not present in enemies.json), Twig Halo
  // values from raw (Wintry/Marple halos are not fully enforceable from this hook set).
  'Unwaning Ageless Immortal': {
    abilities: [
      { id: 'immortal_bleat', name: 'Wavering Bleat', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'immortal_caress', name: 'Caress of Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.8, elem: 'Wind' }] },
      { id: 'immortal_thunder', name: 'Thunder-Shock', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'immortal_punishing', name: 'Punishing Bolts', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Lightning' }] },
      { id: 'immortal_rite', name: 'Rite of Great Arbor Metamorphosis', targetRule: 'single', effects: [{ op: 'bounce', mult: 1.0, hits: 3, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 3, chance: 1.0 }] },
      { id: 'immortal_vulturnus', name: 'Guiding Vulturnus', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.5, adjMult: 1.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 3, chance: 1.0 }] },
      { id: 'immortal_thorns', name: 'Arboreal Thorns', targetRule: 'single', effects: [{ op: 'attack', mult: 1.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 3, chance: 1.0 }] },
      { id: 'immortal_sheath', name: 'Hardy Leaf Sheath', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'immortal_sheath_buff', name: 'Hardy Leaf Sheath', mods: [{ stat: 'defPct', value: 2.0 }], turns: 1 } }, { op: 'guard', toughnessImmune: true }] },
      { id: 'immortal_flamboyant', name: 'Flamboyant Gore', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Lightning' }] },
      { id: 'immortal_back', name: 'Back to Life', targetRule: 'self', effects: [] },
      { id: 'immortal_heavenbound', name: 'Heavenbound One And All', targetRule: 'self', effects: [] },
      { id: 'immortal_heavenbound_enh', name: 'Heavenbound One And All: Enhanced', targetRule: 'self', effects: [] },
      { id: 'immortal_ascension', name: 'Power of Ascension', targetRule: 'self', effects: [] },
      { id: 'immortal_sustenance', name: 'Power of Sustenance', targetRule: 'self', effects: [] },
      { id: 'immortal_leak', name: 'Power Leak', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        const forced = r.immortalForce as string | undefined
        if (forced) { r.immortalForce = undefined; return behavior.abilities.find(a => a.id === forced) }
        const summons = sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id)
        if (summons.some(u => u.hp < u.maxHp * 0.7) && !r.immortalBackThisTurn) {
          r.immortalBackThisTurn = true
          return behavior.abilities.find(a => a.id === 'immortal_back')
        }
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        const seq = ['immortal_caress', 'immortal_punishing', 'immortal_bleat', 'immortal_thunder', 'immortal_vulturnus', 'immortal_rite', 'immortal_thorns', 'immortal_sheath']
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: (() => {
      const PART = 'Ambrosial Arbor branch'
      const spawnPart = (sim: SimApi, self: Unit, name: string): Unit => {
        const hp = Math.max(1, Math.floor(self.maxHp * (name.startsWith('Abominations') ? 0.10 : name === PART ? 0.06 : 0.12)))
        const spd = name === PART ? 90 : 100
        const rank: 'elite' | 'mob' = name === PART ? 'mob' : 'elite'
        const spec = { name, hp, spd, level: self.base.level, toughness: 60, weaknesses: [...self.weaknesses], atk: Math.round(sim.effAtk(self) * 0.5), rank, wave: (self as Unit & { wave?: number }).wave ?? 1 }
        const u = sim.mechanics.spawnSummon(self, spec)
        return u
      }
      const countPart = (sim: SimApi, self: Unit, name: string): number =>
        sim.allies(self.side).filter(u => !u.dead && u.name.startsWith(name)).length
      const rhmCount = (sim: SimApi, self: Unit): number =>
        sim.allies(self.side).filter(u => !u.dead && u.buffs.some(b => b.id === 'right_hand_man')).length
      const enhanced = (sim: SimApi, self: Unit): void => {
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.immortalEnhanced === true || sim.mechanics.hpBar(self) < 2) return
        rt.immortalEnhanced = true
        const weak = [...self.weaknesses]
        const rhmIds = ((rt.immortalRhmIds as string[] | undefined) ?? [])
        const spawnRhm = (name: string): void => {
          const spec = enemyAtLevel(name, self.base.level, 1)
          if (!spec) return
          const u = sim.mechanics.spawnSummon(self, { ...spec, name, wave: (self as Unit & { wave?: number }).wave ?? 1 })
          sim.addBuff(u, { id: 'right_hand_man', name: 'Right-Hand Man', mods: [], turns: Infinity, sourceId: self.id })
          u.weaknesses = [...new Set([...u.weaknesses, ...weak])]
          rhmIds.push(u.id)
          rt.immortalRhmIds = rhmIds
        }
        spawnRhm('Celestial Cherub')
        spawnRhm('Celestial Maiden')
        const arbor = spawnPart(sim, self, PART)
        self.weaknesses = []
        sim.addBuff(self, { id: 'immortal_enhanced', name: 'Heavenbound One And All: Enhanced', mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name}: Heavenbound One And All: Enhanced — Cherub/Maiden (Right-Hand Man) + Arbor branch${arbor ? '' : ''}; weaknesses transferred`)
      }
      return {
        onSpawn(sim: SimApi, self: Unit) {
          for (const n of ['immortalForce', 'immortalCharge', 'immortalEnhanced']) (sim.rt(self) as Record<string, unknown>)[n] = n === 'immortalCharge' ? 0 : n === 'immortalEnhanced' ? false : undefined
          spawnPart(sim, self, 'Abominations of Abundance')
          spawnPart(sim, self, PART)
          sim.log(`${self.name}: Heavenbound One And All — summons Abominations of Abundance and Ambrosial Arbor branch`)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.immortalBackThisTurn = false
          enhanced(sim, self)
        },
        onBeforeAttack(sim: SimApi, self: Unit, ability?: { id: string; name: string }) {
          if (ability?.id !== 'immortal_flamboyant') return
          const branches = countPart(sim, self, PART)
          if (branches > 0) sim.addBuff(self, { id: 'immortal_gore_bonus', name: 'Flamboyant Gore (Arbor branches)', mods: [{ stat: 'dmgAll', value: 0.20 * branches }], turns: 1, sourceId: self.id })
        },
        onAfterAttack(sim: SimApi, self: Unit, _targets: Unit[], ability?: { id: string; name: string }) {
          if (!ability) return
          if (ability.id === 'immortal_flamboyant') sim.removeBuff(self, 'immortal_gore_bonus')
          if (ability.id === 'immortal_back') {
            const heal = Math.max(1, Math.floor(self.maxHp * 0.015))
            for (const u of sim.allies(self.side)) {
              if (u.dead || u.id === self.id) continue
              sim.heal(u, heal, self)
            }
            sim.log(`${self.name}: Back to Life — all summons restore ${heal} HP (1.5% Max HP)`)
          }
        },
        onAllyAttack(sim: SimApi, self: Unit, attacker: Unit) {
          if (!attacker.name.startsWith('Twig of Lavish Fruits') || attacker.side !== self.side) return
          const rt = sim.rt(self) as Record<string, unknown>
          const n = Number(rt.immortalCharge ?? 0) + 1
          if (n >= 3) {
            rt.immortalCharge = 0
            rt.immortalForce = 'immortal_flamboyant'
            sim.queueEnemyExtra(self)
            sim.log(`${self.name}: Flamboyant Gore — 3 charges, immediately uses Flamboyant Gore`)
          } else {
            rt.immortalCharge = n
            sim.log(`${self.name}: Flamboyant Gore charge ${n}/3`)
          }
        },
        damageTakenMult(sim: SimApi, self: Unit) {
          const n = rhmCount(sim, self)
          return n > 0 ? Math.max(0.1, 1 - 0.45 * n) : 1
        },
        onAllyDeath(sim: SimApi, self: Unit, dead: Unit, killer?: Unit) {
          if (dead.id === self.id) return
          const rt = sim.rt(self) as Record<string, unknown>
          const rhmIds = (rt.immortalRhmIds as string[] | undefined) ?? []
          const isRhm = rhmIds.includes(dead.id)
          if (isRhm) {
            rt.immortalRhmIds = rhmIds.filter(id => id !== dead.id)
            sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.08)), 'true', { floor: 0 })
            sim.applyFixedToughness(dead, self, 'Imaginary', 160)
            for (const u of [self, ...sim.allies(self.side).filter(u => !u.dead && u.buffs.some(b => b.id === 'right_hand_man'))]) {
              for (const el of dead.weaknesses) if (!u.weaknesses.includes(el)) u.weaknesses.push(el)
            }
            spawnPart(sim, self, PART)
            sim.log(`${self.name}: Right-Hand Man ${dead.name} defeated — 8% Max HP true DMG, -160 Toughness, weaknesses returned, new ${PART}`)
            void rt
            return
          }
          if (!dead.name.startsWith(PART) && !dead.name.startsWith('Abominations of Abundance')) return
          sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.008)), 'true', { floor: 0 })
          sim.applyFixedToughness(dead, self, 'Imaginary', 20)
          if (dead.name.startsWith(PART)) {
            if (killer && killer.side === 'ally' && killer.kind === 'char' && !killer.dead) {
              sim.addBuff(killer, { id: 'power_of_sustenance', name: 'Power of Sustenance', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
              sim.log(`${killer.name}: Power of Sustenance (+10% DMG)`)
            }
          }
          const rep = dead.name.startsWith('Abominations') ? 'Abominations of Abundance' : PART
          spawnPart(sim, self, rep)
          sim.log(`${self.name}: ${dead.name} defeated — 0.8% Max HP true DMG, -20 Toughness, summons ${rep}`)
        },
      }
    })(),
  },
  // Vessel of the Destruction, Khaslana (Boss, Physical): the dataset carries only the Talent
  // "Destined Casket" with no stats or coefficients. Covered by a single authored AoE strike for the
  // coverage gate. Deviation: entire kit authored; no canon coefficients available.
  'Vessel of the Destruction, Khaslana': {
    abilities: [
      { id: 'khaslana_strike', name: 'Destined Casket', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['khaslana_strike']),
  },
  // Wonder Forest's Banacademic Office Staff (data, phase 2): Pride of the Monkey Pack shares HP with
  // the Banacademic Office pack; Banacademic Curriculum adds "End-of-Semester Dinner": on resolve
  // it dispels CC / Weakness Break states, switches Off-Class -> Classroom Channel and casts
  // "To the Doctor: Banacademic Report" (allies ATK +20% 1t; targets lose 20% Energy and 1 SP;
  // AoE Quantum 200% + Fire 200%; 50% Slow -20% SPD 2t; Burn 50% x3 3t). Each Banacademic member
  // Weakness Break delays the Dinner by 15%.
  "Wonder Forest's Banacademic Office Staff": banacademicStaff(false),
  "Wonder Forest's Banacademic Office Staff (Complete)": banacademicStaff(true),

  // Blood of the Fallen God: Yabuli (Boss, Quantum; EN data name for JP 堕神の血・アポリ).
  // Mark of Predation single 500% + Fallen God's Decay; Howl of Hunger AoE 180%;
  // Macroecosystem devours a Frenzied Beast's Seed Germ (+10% DMG 2t max 5, heal 4% Max HP);
  // All Are Within Me AoE 500% + Essence Devour. Linked Cluster Stress Response: when attacked,
  // advances every Seed Germ action by 8%. Dream of Embryos: Lysisgenesis countdown summons 2
  // Seed Germs each action; Seed Germ death costs Yabuli 2% Max HP. Myriad Aspects of the Beast
  // Eye: +1 Eye of Voracity per action; at 6 -> extra turn + All Are Within Me (6 at Phase 2 entry).
  // Blood-Brain Barrier at HP <= 70%: 75% mitigation, +50% SPD, Toughness Protection and
  // Homeostatic Imbalance (66 SPD phase 1 / 40 SPD phase 2); charges per dead Seed Germ dispel
  // it, break Yabuli and deal 35% Max HP damage.
  'Blood of the Fallen God: Yabuli': {
    abilities: [
      { id: 'yabuli_mark', name: 'Mark of Predation', targetRule: 'single', effects: [
        { op: 'attack', mult: 5.0, elem: 'Quantum' },
        { op: 'debuff', chance: 1.0, buff: { id: 'fallen_gods_decay', name: "Fallen God's Decay", mods: [], turns: 3, stacks: 1, maxStacks: 3 } },
      ] },
      { id: 'yabuli_hunger', name: 'Howl of Hunger', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.8, elem: 'Quantum' }] },
      { id: 'yabuli_macro', name: 'Macroecosystem', targetRule: 'self', effects: [
        { op: 'consumeAlly', name: "Frenzied Beast's Seed Germ" },
        { op: 'buff', to: 'self', buff: { id: 'endocytosis', name: 'Endocytosis', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: 2, maxStacks: 5 } },
        { op: 'heal', to: 'self', frac: 0.04 },
      ] },
      { id: 'yabuli_all', name: 'All Are Within Me', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 5.0, elem: 'Quantum' },
        { op: 'debuff', chance: 1.0, buff: { id: 'essence_devour', name: 'Essence Devour', mods: [{ stat: 'maxRestorablePct', value: -0.10 }], turns: 99, stacks: 1, maxStacks: 5 } },
      ] },
      { id: 'yabuli_linked', name: 'Linked Cluster Stress Response', targetRule: 'self', effects: [] },
      { id: 'yabuli_myriad', name: 'Myriad Aspects of the Beast Eye', targetRule: 'self', effects: [] },
      { id: 'yabuli_dream', name: 'Dream of Embryos', targetRule: 'self', effects: [] },
      { id: 'yabuli_barrier', name: 'Blood-Brain Barrier', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = sim.rt(actor) as Record<string, unknown>
        if (r.yabuliForceAll) {
          r.yabuliForceAll = false
          return behavior.abilities.find(a => a.id === 'yabuli_all')
        }
        const seq = ['yabuli_mark', 'yabuli_hunger', 'yabuli_macro', 'yabuli_mark', 'yabuli_macro', 'yabuli_mark']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        rt.yabuliEyes = 0
        rt.yabuliPhase = 1
        rt.yabuliBarrierUsed = false
        const arm = (): void => {
          if (self.dead) return
          sim.scheduleCountdown(self, {
            id: `lysis_${self.id}_${String(((sim.rt(self).lysisSeq as number) ?? 0) + 1)}`,
            name: 'Lysisgenesis', side: self.side, elem: self.elem, spd: self.base.spd * (5 / 9),
            onEnd(sim2, owner) {
              if (owner.dead) return
              sim2.rt(owner).lysisSeq = ((sim2.rt(owner).lysisSeq as number) ?? 0) + 1
              const spec = enemyAtLevel("Frenzied Beast's Seed Germ", owner.base.level, 1)
              const room = 5 - sim2.allies(owner.side).filter(u => !u.dead).length
              for (let i = 0; i < Math.min(2, room); i++) {
                if (!spec) break
                const nm = `Frenzied Beast's Seed Germ${i > 0 ? ` #${i + 1}` : ''}`
                sim2.mechanics.spawnSummon(owner, { ...spec, name: nm, wave: (owner as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
              }
              arm()
            },
          })
        }
        arm()
      },
      onHitTaken(sim, self, attacker, ability) {
        if (!attacker || attacker.side !== 'ally') return
        // Linked Cluster Stress Response: being attacked advances each Seed Germ by 8%.
        for (const g of sim.allies(self.side)) {
          if (g.dead || !g.name.startsWith("Frenzied Beast's Seed Germ")) continue
          sim.advance(g, 0.08)
        }
        // Blood-Brain Barrier trigger at 70% HP (once per phase).
        const rt = sim.rt(self) as Record<string, unknown>
        if (!rt.yabuliBarrierUsed && self.hp / Math.max(1, self.maxHp) <= 0.70 && self.hp > 0) {
          rt.yabuliBarrierUsed = true
          sim.addBuff(self, { id: 'blood_brain_barrier', name: 'Blood-Brain Barrier', mods: [{ stat: 'mitigation', value: 0.75 }], turns: Infinity, sourceId: self.id })
          sim.addBuff(self, { id: 'blood_brain_spd', name: 'Blood-Brain Barrier SPD', mods: [{ stat: 'spdPct', value: 0.50 }], turns: Infinity, sourceId: self.id })
          sim.addBuff(self, { id: 'blood_brain_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: self.id } as never)
          rt.homeostaticCharges = 0
          const phase = (rt.yabuliPhase as number) ?? 1
          sim.scheduleCountdown(self, {
            id: `homeostatic_${self.id}`, name: 'Homeostatic Imbalance', side: self.side, elem: self.elem, spd: phase === 1 ? 66 : 40,
            onEnd(sim2, owner) {
              if (owner.dead || !sim2.hasBuff(owner, 'blood_brain_barrier')) return
              const r2 = sim2.rt(owner) as Record<string, unknown>
              const charges = (r2.homeostaticCharges as number) ?? 0
              if (charges <= 0) { sim2.log(`${owner.name}: Homeostatic Imbalance has no charges`); return }
              sim2.removeBuff(owner, 'blood_brain_barrier')
              sim2.removeBuff(owner, 'blood_brain_spd')
              sim2.removeBuff(owner, 'blood_brain_guard')
              r2.homeostaticCharges = 0
              sim2.hit(owner, owner, { type: 'skill', scaleStat: 'hp', mult: 0.35, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Blood-Brain Barrier Shatter' })
              sim2.hit(owner, owner, { type: 'basic', mult: 0, elem: 'Quantum', canCrit: false, toughDmg: owner.toughness + 1, label: 'Blood-Brain Barrier Break' })
              sim2.log(`${owner.name}: Blood-Brain Barrier dispelled — Weakness Break`)
            },
          })
          sim.log(`${self.name}: Blood-Brain Barrier active (75% mitigation, +50% SPD)`)
        }
        // Yabuli cannot be reduced below 30% Max HP until Blood-Brain Barrier is dispelled.
        if (sim.hasBuff(self, 'blood_brain_barrier')) {
          const floor = Math.max(1, Math.floor(self.maxHp * 0.30))
          if (self.hp > 0 && self.hp < floor) {
            sim.heal(self, floor - self.hp, self)
            sim.log(`${self.name}: Blood-Brain Barrier clamps HP at 30% Max HP (${floor})`)
          }
        }
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        const rt = sim.rt(self) as Record<string, unknown>
        // Myriad Aspects of the Beast Eye: +1 Eye of Voracity per action.
        rt.yabuliEyes = ((rt.yabuliEyes as number) ?? 0) + 1
        if (((rt.yabuliEyes as number) ?? 0) >= 6) {
          rt.yabuliEyes = 0
          rt.yabuliForceAll = true
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: Eye of Voracity reaches 6 — All Are Within Me`)
        }
      },
      onAllyDeath(sim, self, dead) {
        if (!dead.name.startsWith("Frenzied Beast's Seed Germ")) return
        // Dream of Embryos: each dead Seed Germ costs Yabuli 2% Max HP; feeds Homeostatic Imbalance.
        sim.hpDamage(self, Math.max(1, Math.floor(self.maxHp * 0.02)), 'true', { floor: 0 })
        if (sim.hasBuff(self, 'blood_brain_barrier')) {
          const rt = sim.rt(self) as Record<string, unknown>
          rt.homeostaticCharges = ((rt.homeostaticCharges as number) ?? 0) + 1
        }
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        const phase = sim.mechanics.hpBar(self)
        if (phase === 2 && rt.yabuliPhase === 1) {
          rt.yabuliPhase = 2
          rt.yabuliEyes = 6
          rt.yabuliForceAll = true
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: Phase 2 — Eye of Voracity 6, All Are Within Me`)
        }
      },
    },
  },
  // Frenzied Beast's Seed Germ (Normal, Quantum): Nip It in the Bud single 220% + Decay
  // (-10% SPD, 3t, max 5); Feedforward Control Operation heals one ally 2% Max HP and grants
  // +10% DMG (2t, max 5 stacks). While Yabuli is on the field, attacks also apply Fallen God's
  // Decay and Essence Devour.
  "Frenzied Beast's Seed Germ": {
    abilities: [
      { id: 'seed_nip', name: 'Nip It in the Bud', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.2, elem: 'Quantum' },
        { op: 'debuff', chance: 1.0, buff: { id: 'decay', name: 'Decay', mods: [{ stat: 'spdPct', value: -0.10 }], turns: 3, stacks: 1, maxStacks: 5 } },
      ] },
      { id: 'seed_feed', name: 'Feedforward Control Operation', targetRule: 'self', effects: [
        { op: 'heal', to: 'allies', frac: 0.02 },
        { op: 'buff', to: 'allies', buff: { id: 'depredate_evolution', name: 'Depredate Evolution', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: 2, maxStacks: 5 } },
      ] },
    ],
    ai: new PatternAI(['seed_feed', 'seed_nip']),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'seed_nip') return
        const boss = sim.allies(self.side).some(u => !u.dead && u.name.startsWith('Blood of the Fallen God'))
        if (!boss) return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally') continue
          sim.addBuff(t, { id: 'fallen_gods_decay', name: "Fallen God's Decay", mods: [], turns: 3, stacks: 1, maxStacks: 3, debuff: true, sourceId: self.id } as never)
          sim.addBuff(t, { id: 'essence_devour', name: 'Essence Devour', mods: [{ stat: 'maxRestorablePct', value: -0.10 }], turns: 99, stacks: 1, maxStacks: 5, debuff: true, sourceId: self.id } as never)
        }
      },
    },
  },

  // ── Explicit Bug/Spec variant profiles with distinct JP rotations ────────────────────────
  // Voidranger: Trampler (Bug): T1 Rule -> Spiral Arrow; T2-T4 End of Bow on the locked target
  // interleaved with further lock-ons/single hits; T5 single -> War Trample. End of Bow 800%,
  // Entanglement 100% Action Delay / 80% ATK delayed DMG.
  'Voidranger: Trampler (Bug)': {
    abilities: [
      { id: 'trampler_bug_rule', name: 'Rule of Force', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Quantum' }] },
      { id: 'trampler_bug_arrow', name: 'Spiral Arrow', targetRule: 'random', effects: [{ op: 'lockon', selfOnly: true }] },
      { id: 'trampler_bug_endbow', name: 'End of Bow', targetRule: 'single', effects: [
        { op: 'attack', mult: 8.0, elem: 'Quantum' },
        { op: 'control', kind: 'Entanglement', chance: 1.0, turns: 1, mult: 0.8, delayPct: 1.0 },
      ] },
      { id: 'trampler_bug_war', name: 'War Trample', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Quantum' }] },
      { id: 'trampler_bug_projection', name: 'Unreal Projection', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI([
      'trampler_bug_rule', 'trampler_bug_arrow',
      'trampler_bug_endbow', 'trampler_bug_arrow',
      'trampler_bug_endbow', 'trampler_bug_arrow',
      'trampler_bug_endbow', 'trampler_bug_projection',
      'trampler_bug_rule', 'trampler_bug_war',
    ]),
  },

  // Ice Out of Space (Bug): T1 Frosty Absorption -> Everwinter Rain (250% AoE, 80% Freeze with
  // delayed 100% ATK and 100% Action Delay); afterwards if a frozen ally exists Freeze Burst
  // (400% to frozen target, removes Freeze, 200% adjacent), otherwise Chilling Lament, then Rain.
  'Ice Out of Space (Bug)': {
    abilities: [
      { id: 'ice_bug_lament', name: 'Chilling Lament', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, bonusMult: 1.0, bonusIfDot: 'Freeze', bonusIfSelfBuff: 'ice_freezing', elem: 'Ice' }] },
      { id: 'ice_bug_frosty', name: 'Frosty Absorption', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'ice_freezing', name: 'Freezing Point', mods: [], turns: Infinity } },
      ] },
      { id: 'ice_bug_rain', name: 'Everwinter Rain', targetRule: 'aoe', require: { buff: 'ice_freezing' }, effects: [
        { op: 'aoe', mult: 2.5, elem: 'Ice' },
        { op: 'control', kind: 'Freeze', chance: 0.8, turns: 1, mult: 1.0, delayPct: 1.0 },
      ] },
      { id: 'ice_bug_burst', name: 'Freeze Burst', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = rt as unknown as Record<string, unknown>
        if (!sim.hasBuff(actor, 'ice_freezing')) return behavior.abilities.find(a => a.id === 'ice_bug_frosty')
        if (r.iceBugPendingRain === true) {
          r.iceBugPendingRain = false
          return behavior.abilities.find(a => a.id === 'ice_bug_rain')
        }
        const frozen = sim.allies('ally').some(u => !u.dead && u.dots.some(d => d.kind === 'Freeze'))
        r.iceBugPendingRain = true
        return behavior.abilities.find(a => a.id === (frozen ? 'ice_bug_burst' : 'ice_bug_lament'))
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        const rt = sim.rt(self)
        if (ability?.id === 'ice_bug_frosty') { rt.iceBugPendingRain = true; return }
        if (ability?.id !== 'ice_bug_burst') return
        const list = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
        for (const t of list) {
          if (!t.dots.some(d => d.kind === 'Freeze')) continue
          const idx = list.indexOf(t)
          sim.hit(self, t, { type: 'skill', mult: 4.0, elem: 'Ice', toughDmg: 10, label: 'Freeze Burst' })
          sim.removeDots(t, d => d.kind === 'Freeze')
          for (const j of [idx - 1, idx + 1]) {
            const adj = list[j]
            if (adj && !adj.dead) sim.hit(self, adj, { type: 'skill', mult: 2.0, elem: 'Ice', toughDmg: 5, label: 'Freeze Burst (adj)' })
          }
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'ice_freezing')
        sim.rt(self).iceBugPendingRain = false
      },
    },
  },

  // Blaze Out of Space (Bug): T1 self Spontaneous Combustion -> single+Burn; T2 5x bounce+Burn ->
  // Molten Fusion (+30% ATK, 2t, max 3); T3 Bomb Warning (absorbs all Burn stacks, removing them)
  // -> Bomb en Masse (350% AoE + Burn, +75% DMG per absorbed stack). Alternates T2/T3.
  'Blaze Out of Space (Bug)': {
    abilities: [
      { id: 'blaze_bug_inferno', name: 'Bellowing Inferno', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 },
      ] },
      { id: 'blaze_bug_absorption', name: 'Blazing Absorption', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'blaze_combustion', name: 'Spontaneous Combustion', mods: [], turns: Infinity } },
      ] },
      { id: 'blaze_bug_rain', name: 'Rain of Purifying Flames', targetRule: 'random', require: { buff: 'blaze_combustion' }, effects: [
        { op: 'bounce', mult: 1.0, hits: 5, elem: 'Fire', dot: { kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 } },
      ] },
      { id: 'blaze_bug_molten', name: 'Molten Fusion', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'blaze_atkup', name: 'ATK Up', mods: [{ stat: 'atkPct', value: 0.30 }], turns: 2, maxStacks: 3 } },
      ] },
      { id: 'blaze_bug_warning', name: 'Bomb Warning', targetRule: 'self', effects: [] },
      { id: 'blaze_bug_masse', name: 'Bomb en Masse', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.5, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 },
      ] },
    ],
    ai: new PrefixPatternAI(
      ['blaze_bug_absorption', 'blaze_bug_inferno'],
      ['blaze_bug_rain', 'blaze_bug_molten', 'blaze_bug_warning', 'blaze_bug_masse'],
    ),
    passive: {
      onBeforeAttack(sim, self, ability) {
        if (ability?.id !== 'blaze_bug_masse') return
        const n = Number(sim.rt(self).blazeBugAbsorbed ?? 0)
        if (n > 0) sim.addBuff(self, { id: 'blaze_bomb_boost', name: 'Bomb en Masse', mods: [{ stat: 'dmgAll', value: 0.75 * n }], turns: Infinity, sourceId: self.id } as never)
      },
      onAfterAttack(sim, self, _targets, ability) {
        const rt = sim.rt(self)
        if (ability?.id === 'blaze_bug_warning') {
          let absorbed = 0
          for (const t of sim.allies('ally')) {
            if (t.dead || t.kind !== 'char') continue
            for (const d of t.dots) if (d.kind === 'Burn') absorbed += d.stacks ?? 1
            sim.removeDots(t, d => d.kind === 'Burn')
          }
          rt.blazeBugAbsorbed = absorbed
          sim.log(`${self.name} Bomb Warning absorbs ${absorbed} Enkindle stack(s)`)
        }
        if (ability?.id === 'blaze_bug_masse') {
          sim.removeBuff(self, 'blaze_bomb_boost')
          rt.blazeBugAbsorbed = 0
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'blaze_combustion')
        sim.removeBuff(self, 'blaze_atkup')
        sim.removeBuff(self, 'blaze_bomb_boost')
        sim.rt(self).blazeBugAbsorbed = 0
      },
    },
  },

  // Decaying Shadow (Bug/Spec): Binding enters Charging + 9 Gauge Recollection stacks; next action
  // casts Liberation (300% x remaining stacks, fails at 0). Higher Imprisonment chance (40%).
  'Decaying Shadow (Bug)': {
    abilities: [
      { id: 'decay_bug_spikes', name: 'Fleeting Gilded Spikes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'decay_bug_punishment', name: 'Fleeting Punishment', targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Imaginary' }] },
      { id: 'decay_bug_binding', name: 'Binding of the Golden Age', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'decay_charging', name: 'Charging', mods: [], turns: Infinity } },
        { op: 'buff', to: 'self', buff: { id: 'decay_gauge', name: 'Gauge Recollection', mods: [], turns: Infinity, stacks: 9, maxStacks: 9 } },
      ] },
      { id: 'decay_bug_liberation', name: 'Liberation of the Golden Age', targetRule: 'random', require: { buff: 'decay_charging' }, effects: [
        { op: 'bounce', mult: 3.0, hits: 0, hitsFromBuff: 'decay_gauge', elem: 'Imaginary' },
        { op: 'dispelSelf', id: 'decay_gauge' },
        { op: 'dispelSelf', id: 'decay_charging' },
      ] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'decay_charging')) return behavior.abilities.find(a => a.id === 'decay_bug_liberation')
        const seq = ['decay_bug_punishment', 'decay_bug_binding', 'decay_bug_spikes']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    actionsPerTurn: 1,
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, {
          id: 'decay_veil', name: 'Fleeting Veil', turns: Infinity, sourceId: self.id,
          mods: [
            { stat: 'mitigationType:basic', value: 0.10 },
            { stat: 'mitigationType:skill', value: 0.10 },
            { stat: 'mitigationType:ult', value: 0.10 },
            { stat: 'mitigationType:fua', value: 0.10 },
          ],
        })
      },
      onBreak(sim, self) { sim.removeBuff(self, 'decay_gauge'); sim.removeBuff(self, 'decay_charging') },
      onHitTaken(sim, self) {
        const gauge = self.buffs.find(b => b.id === 'decay_gauge')
        if (!gauge) return
        gauge.stacks = Math.max(0, (gauge.stacks ?? 1) - 1)
        if ((gauge.stacks ?? 0) <= 0) sim.removeBuff(self, 'decay_gauge')
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'decay_bug_binding') {
          sim.log(`${self.name}: Binding of the Golden Age — Charging (Gauge Recollection 9, next action Liberation of the Golden Age)`)
        }
        if (ability?.id === 'decay_bug_liberation') {
          const g = self.buffs.find(b => b.id === 'decay_gauge')
          const stacks = g?.stacks ?? 0
          if (stacks <= 0) sim.log(`${self.name}: Liberation of the Golden Age fails (no Gauge Recollection)`)
          sim.removeBuff(self, 'decay_charging')
          sim.removeBuff(self, 'decay_gauge')
        }
        for (const t of targets) {
          if (t.dead || sim.rng() >= 0.40) continue
          // Raw: 40% base chance to inflict Imprisonment (50% Action Delay, 1 Turn).
          sim.applyDot(t, { kind: 'Imprisonment', elem: 'Imaginary', turns: 1, baseDmg: 0, sourceUnit: self })
          sim.delay(t, 0.5)
        }
      },
    },
  },

  // Frigid Prowler (Bug): T1 summons 4 Everwinter Shadewalkers -> Frozen Storm; T2 Ice Wheel Fist
  // -> Devour Otherling (consumes ALL Shadewalkers, +50% ATK, one Blazing Freeze use per devoured);
  // T3 Blazing Freeze (repeated high-power AoE + Chill) -> summon 4; loops T2/T3.
  'Frigid Prowler (Bug)': {
    abilities: [
      { id: 'frigid_bug_fist', name: 'Ice Wheel Fist', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
      { id: 'frigid_bug_summon', name: 'Summon Otherling', targetRule: 'self', effects: [
        { op: 'summon', names: ['Everwinter Shadewalker'], count: 4 },
      ] },
      { id: 'frigid_bug_storm', name: 'Frozen Storm', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.0, elem: 'Ice' },
        { op: 'debuff', chance: 1.0, buff: { id: 'deep_freeze', name: 'Deep Freeze', mods: [{ stat: 'resRed:Ice', value: 0.20 }, { stat: 'spdDown', value: 0.12 }], turns: 99, maxStacks: 3 } },
      ] },
      { id: 'frigid_bug_devour', name: 'Devour Otherling', targetRule: 'self', effects: [] },
      { id: 'frigid_bug_blaze', name: 'Blazing Freeze', targetRule: 'self', effects: [] },
    ],
    ai: new PrefixPatternAI(
      ['frigid_bug_summon', 'frigid_bug_storm'],
      ['frigid_bug_fist', 'frigid_bug_devour', 'frigid_bug_blaze', 'frigid_bug_summon'],
    ),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        const rt = sim.rt(self)
        if (ability?.id === 'frigid_bug_devour') {
          const wave = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && u.name.startsWith('Everwinter Shadewalker'))
          if (wave.length) {
            for (const u of wave) sim.unregisterUnit(u.id, { consumed: true, consumedBy: self.id })
            sim.addBuff(self, { id: 'frigid_bug_atk', name: 'Devoured Otherlings', mods: [{ stat: 'atkPct', value: 0.50 }], turns: 1 } as never)
            rt.frigidBugHits = wave.length
            sim.log(`${self.name} devours ${wave.length} Everwinter Shadewalker(s)`)
          } else {
            sim.addBuff(self, { id: 'frigid_bug_def', name: 'No Otherling', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1, sourceId: self.id, debuff: true } as never)
            rt.frigidBugHits = 0
          }
        }
        if (ability?.id === 'frigid_bug_blaze') {
          const devoured = Number(rt.frigidBugHits ?? 0)
          if (devoured > 0) {
            // Raw: 1/3/4 devoured -> 1/2/3 instances of 100% ATK; 2+ devoured adds one final 200% ATK instance.
            const instances = devoured >= 4 ? 3 : devoured === 3 ? 2 : 1
            for (let i = 0; i < instances; i++) {
              sim.hitAoe(self, { type: 'skill', mult: 1.0, elem: 'Ice', toughDmg: 10, label: 'Blazing Freeze' })
            }
            if (devoured >= 2) sim.hitAoe(self, { type: 'skill', mult: 2.0, elem: 'Ice', toughDmg: 10, label: 'Blazing Freeze' })
            for (const t of sim.allies('ally')) {
              if (t.dead || t.kind !== 'char') continue
              sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'deep_freeze', name: 'Deep Freeze', mods: [{ stat: 'resRed:Ice', value: 0.20 }, { stat: 'spdDown', value: 0.12 }], turns: 99, maxStacks: 3, sourceId: self.id, debuff: true } as never), 'Deep Freeze')
            }
          } else {
            sim.log(`${self.name} Blazing Freeze has no devoured Otherlings`)
          }
          rt.frigidBugHits = 0
        }
      },
    },
  },

  // Searing Prowler (Bug): T1 Ardor; T2 Dancing Cinders (AoE 300% + extra 200% to already-Burned,
  // then applies Burn); T3 Augury of Fireburst; T4 Scorching Burst (100% AoE, Burned explode for
  // 200% + 100% adjacent and lose Burn); T5 Crimson Blade (+Burn) -> loops to T2.
  'Searing Prowler (Bug)': {
    abilities: [
      { id: 'sear_bug_blade', name: 'Crimson Blade', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.0, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sear_bug_hotop', name: 'High-Temperature Operation', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'sear_atkup', name: 'Ardor', mods: [{ stat: 'atkPct', value: 0.20 }, { stat: 'spdFlat', value: 100 }], turns: Infinity } },
      ] },
      { id: 'sear_bug_cinders', name: 'Dancing Cinders', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.0, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sear_bug_augury', name: 'Augury of Fireburst', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'sear_augury', name: 'Augury of Fireburst', mods: [], turns: 1 } },
      ] },
      { id: 'sear_bug_burst', name: 'Scorching Burst', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.0, elem: 'Fire' },
      ] },
    ],
    ai: new PrefixPatternAI(
      ['sear_bug_hotop'],
      ['sear_bug_cinders', 'sear_bug_augury', 'sear_bug_burst', 'sear_bug_blade'],
    ),
    actionsPerTurn: 1,
    passive: {
      onBeforeAttack(sim, self, ability) {
        if (ability?.id === 'sear_bug_cinders') {
          sim.rt(self).searBugBurned = sim.allies('ally').filter(t => !t.dead && t.dots.some(d => d.kind === 'Burn')).map(t => t.id)
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        const rt = sim.rt(self)
        if (ability?.id === 'sear_bug_cinders') {
          const ids = new Set((rt.searBugBurned as string[] | undefined) ?? [])
          for (const t of sim.allies('ally')) {
            if (t.dead || !ids.has(t.id)) continue
            sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Dancing Cinders' })
          }
          rt.searBugBurned = []
        }
        if (ability?.id === 'sear_bug_burst') {
          for (const t of [...sim.allies('ally')]) {
            if (t.dead || t.kind !== 'char' || !t.dots.some(d => d.kind === 'Burn')) continue
            sim.hitBlast(self, t,
              { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Scorching Burst (Burn)' },
              { type: 'skill', mult: 1.0, elem: 'Fire', label: 'Scorching Burst (adj)' },
            )
            sim.removeDots(t, d => d.kind === 'Burn')
          }
          sim.removeBuff(self, 'sear_augury')
        }
        if (targets.some(t => !t.dead && t.dots.some(d => d.kind === 'Burn')) || ability?.id === 'sear_bug_cinders') {
          sim.addBuff(self, { id: 'sear_melt', name: 'Melt', mods: [{ stat: 'dmgAll', value: 0.06 }], turns: 3, maxStacks: 5, sourceId: self.id })
        }
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'sear_atkup')
        sim.removeBuff(self, 'sear_melt')
        sim.removeBuff(self, 'sear_augury')
      },
    },
  },
  // Searing Prowler (Aether Spirit Enemy): base kit plus Augury of Fireburst -> Scorching Burst (consumes charges in raw; modeled as burst window).
  'Searing Prowler (Aether Spirit Enemy)': {
    abilities: [
      { id: 'sear_aether_blade', name: 'Crimson Blade', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'sear_aether_slash', name: 'Combustion Slash', targetRule: 'blast', preferDot: 'Burn', effects: [{ op: 'blast', mult: 4.0, adjMult: 2.5, elem: 'Fire' }] },
      { id: 'sear_aether_hotop', name: 'High-Temperature Operation', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sear_atkup', name: 'Ardor', mods: [{ stat: 'atkPct', value: 0.20 }, { stat: 'spdFlat', value: 100 }], turns: Infinity } }] },
      { id: 'sear_aether_cinders', name: 'Dancing Cinders', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Fire' }] },
      { id: 'sear_aether_augury', name: 'Augury of Fireburst', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sear_augury', name: 'Augury of Fireburst', mods: [], turns: 1 } }] },
      { id: 'sear_aether_burst', name: 'Scorching Burst', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.0, elem: 'Fire' }] },
    ],
    ai: new PrefixPatternAI(
      ['sear_aether_blade', 'sear_aether_slash', 'sear_aether_hotop'],
      ['sear_aether_blade', 'sear_aether_cinders', 'sear_aether_augury', 'sear_aether_burst'],
    ),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        let hitBurned = targets.some(t => !t.dead && t.dots.some(d => d.kind === 'Burn'))
        if (ability?.id === 'sear_aether_cinders') {
          for (const t of sim.allies('ally')) {
            if (t.dead || !t.dots.some(d => d.kind === 'Burn')) continue
            hitBurned = true
            sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Dancing Cinders' })
            sim.removeDots(t, d => d.kind === 'Burn')
          }
        }
        if (ability?.id === 'sear_aether_burst') {
          for (const t of [...sim.allies('ally')]) {
            if (t.dead || t.kind !== 'char' || !t.dots.some(d => d.kind === 'Burn')) continue
            hitBurned = true
            sim.hitBlast(self, t,
              { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Scorching Burst (Burn)' },
              { type: 'skill', mult: 1.0, elem: 'Fire', label: 'Scorching Burst (adj)' },
            )
            sim.removeDots(t, d => d.kind === 'Burn')
          }
          sim.removeBuff(self, 'sear_augury')
        }
        if (!hitBurned) return
        sim.addBuff(self, { id: 'sear_melt', name: 'Melt', mods: [{ stat: 'dmgAll', value: 0.06 }], turns: 3, maxStacks: 5, sourceId: self.id })
      },
      onBreak(sim, self) { sim.removeBuff(self, 'sear_atkup'); sim.removeBuff(self, 'sear_melt'); sim.removeBuff(self, 'sear_augury') },
    },
  },

  // Stormbringer (Bug): Wind Walker (+Wind Shear) -> Crossbow (Charging, locks Wind-Sheared); next
  // action Windfall Storm (450% to Wind-Sheared, re-applies Wind Shear) -> Willing Wind (4 Windspawn).
  // Storm Cyclone: +8% ATK/stack, 2t, max 10, dispelled on Weakness Break.
  'Stormbringer (Bug)': {
    abilities: [
      { id: 'storm_bug_meteor', name: 'Watchful Meteor', targetRule: 'single', effects: [
        { op: 'attack', mult: 3.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.75, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 },
      ] },
      { id: 'storm_bug_walker', name: 'Wind Walker', targetRule: 'blast', effects: [
        { op: 'blast', mult: 2.2, adjMult: 2.2, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.75, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 5 },
      ] },
      { id: 'storm_bug_crossbow', name: 'Wind-Twisting Crossbow', targetRule: 'self', effects: [] },
      { id: 'storm_bug_windfall', name: 'Windfall Storm', targetRule: 'self', require: { buff: 'storm_charging' }, effects: [] },
      { id: 'storm_bug_willing', name: 'Willing Wind', targetRule: 'self', effects: [
        { op: 'summon', names: ['Windspawn'], count: 4 },
      ] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'storm_charging')) return behavior.abilities.find(a => a.id === 'storm_bug_windfall')
        const seq = ['storm_bug_walker', 'storm_bug_crossbow', 'storm_bug_willing']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: 'storm_bug', name: 'Willing Wind', mods: [], turns: Infinity, sourceId: self.id }) },
      onAfterAttack(sim, self, targets, ability) {
        const rt = sim.rt(self)
        if (ability?.id === 'storm_bug_crossbow') {
          const sheared = sim.allies('ally').filter(t => !t.dead && t.kind === 'char' && t.dots.some(d => d.kind === 'WindShear'))
          for (const t of sheared) sim.addTargetOverride(self, t, 2)
          sim.addBuff(self, { id: 'storm_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Wind-Twisting Crossbow — Charging (locks ${sheared.length} Wind-Sheared target(s), next action Windfall Storm)`)
          return
        }
        if (ability?.id === 'storm_bug_windfall') {
          sim.removeBuff(self, 'storm_charging')
          const sheared = sim.allies('ally').filter(t => !t.dead && t.kind === 'char' && t.dots.some(d => d.kind === 'WindShear'))
          if (!sheared.length) {
            sim.log(`${self.name}: Windfall Storm fails (no Wind Shear targets)`)
            return
          }
          for (const t of sheared) {
            sim.hit(self, t, { type: 'skill', mult: 4.5, elem: 'Wind', label: 'Windfall Storm' })
            if (t.dead) continue
            sim.applyOrRefreshDot(t, { kind: 'WindShear', elem: 'Wind', turns: 2, baseDmg: Math.floor(sim.effAtk(self) * 0.75), stacks: 1, stackAdd: 1, stackCap: 5, sourceUnit: self })
          }
          sim.addBuff(self, { id: 'storm_cyclone', name: 'Storm Cyclone', mods: [{ stat: 'atkPct', value: 0.08 }], turns: 2, maxStacks: 10, sourceId: self.id })
          return
        }
        if (!targets.some(t => !t.dead && t.dots.some(d => d.kind === 'WindShear'))) return
        rt.stormCyclone = (Number(rt.stormCyclone ?? 0) + 1)
        sim.addBuff(self, { id: 'storm_cyclone', name: 'Storm Cyclone', mods: [{ stat: 'atkPct', value: 0.08 }], turns: 2, maxStacks: 10, sourceId: self.id })
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'storm_cyclone')
        sim.removeBuff(self, 'storm_charging')
      },
    },
  },

  // Disciples of Sanctus Medicus: Shape Shifter (Bug): T1 Thunder-Shock -> Sympathicus (15% HP
  // cost, summons 2 Mara-Struck Soldiers + 2 Internal Alchemists, focuses the lowest-HP ally);
  // T2 Thudding Calamity (450%) -> Punishing Bolts; T3 Thunder-Shock -> Thudding Calamity;
  // Vigor Draining heals 3% Max HP per attack while Mara allies remain.
  'Disciples of Sanctus Medicus: Shape Shifter (Bug)': {
    abilities: [
      { id: 'shifter_bug_thunder', name: 'Thunder-Shock', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'shifter_bug_bolts', name: 'Punishing Bolts', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Lightning' }] },
      { id: 'shifter_bug_calamity', name: 'Thudding Calamity', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Lightning' }] },
      { id: 'shifter_bug_sympathicus', name: 'Sympathicus', targetRule: 'self', effects: [
        { op: 'summon', names: ['Mara-Struck Soldier'], count: 2 },
        { op: 'summon', names: ['Disciples of Sanctus Medicus: Internal Alchemist'], count: 2 },
      ] },
    ],
    ai: new PatternAI(['shifter_bug_thunder', 'shifter_bug_sympathicus', 'shifter_bug_calamity', 'shifter_bug_bolts', 'shifter_bug_thunder', 'shifter_bug_calamity']),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'shifter_bug_sympathicus') {
          sim.hpChange(self, -Math.round(self.maxHp * 0.15), 'cost')
          const chars = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          let low: Unit | undefined
          for (const c of chars) if (!low || c.hp / c.maxHp < low.hp / low.maxHp) low = c
          if (low) {
            for (const a of sim.allies(self.side)) if (!a.dead) sim.addTargetOverride(a, low, 3)
            sim.log(`${self.name} Sympathicus focuses attacks on ${low.name}`)
          }
          return
        }
        const hasMara = sim.allies(self.side).some(u => !u.dead && u.id !== self.id && u.name.startsWith('Mara-Struck Soldier'))
        if (hasMara) sim.heal(self, self.maxHp * 0.03, self)
      },
      onKilled(sim, self, killer) { killMaraSummons(sim, self, killer) },
    },
  },

  // Abundance Sprite: Malefic Ape (Bug): 3-action loop Simian Howl (AoE 250%) -> Wrathful Roar
  // (locks random ally; any ally using Skill becomes the new lock-on and grants 1 Gusto, max 3) ->
  // Simian Strike (300% + 200% ATK extra DMG per Gusto, consuming all Gusto).
  'Abundance Sprite: Malefic Ape (Bug)': {
    abilities: [
      { id: 'ape_bug_howl', name: 'Simian Howl', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Quantum' }] },
      { id: 'ape_bug_roar', name: 'Wrathful Roar', targetRule: 'self', effects: [] },
      { id: 'ape_bug_strike', name: 'Simian Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['ape_bug_howl', 'ape_bug_roar', 'ape_bug_strike']),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'ape_bug_roar') {
          const chars = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          if (!chars.length) return
          const t = chars[sim.rngInt(chars.length)]!
          sim.addTargetOverride(self, t, 4)
          sim.rt(self).apeBugLockId = t.id
          sim.log(`${self.name} locks on to ${t.name}`)
          return
        }
        if (ability?.id === 'ape_bug_strike') {
          const b = self.buffs.find(x => x.id === 'ape_bug_gusto')
          const stacks = b?.stacks ?? 0
          if (b) sim.removeBuff(self, 'ape_bug_gusto')
          const t = targets[0]
          if (stacks > 0 && t && !t.dead) {
            sim.hit(self, t, { type: 'skill', mult: 2.0 * stacks, elem: 'Quantum', label: 'Simian Strike (Gusto)' })
          }
        }
      },
      onPlayerAbility(sim, self, actor, kind) {
        if (kind !== 'skill' || actor.side !== 'ally' || actor.dead) return
        sim.addTargetOverride(self, actor, 4)
        sim.rt(self).apeBugLockId = actor.id
        sim.addBuff(self, { id: 'ape_bug_gusto', name: 'Gusto', mods: [], turns: Infinity, stacks: 1, maxStacks: 3, sourceId: self.id })
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'ape_bug_gusto')
        sim.removeTargetOverride(self)
        sim.rt(self).apeBugLockId = undefined
      },
    },
  },

  // Silvermane Lieutenant (Bug): odd turn Assault -> Pierce; even turn Reinforcement
  // (2 Silvermane Soldier/Gunner) -> Shield Reflect (counter, manual while summons live);
  // with living Silvermanes present, even turn becomes Pierce -> Rallying (+50% ATK to
  // other Silvermanes, their AV -> 0, self enters Counter).
  'Silvermane Lieutenant (Bug)': {
    abilities: [
      { id: 'lt_bug_assault', name: 'Assault', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'lt_bug_pierce', name: 'Pierce', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Physical' }] },
      { id: 'lt_bug_reflect', name: 'Shield Reflect', targetRule: 'self', effects: [
        { op: 'counter', ability: { id: 'lt_bug_counter_pierce', name: 'Pierce', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Physical' }] }, exit: 'manual' },
      ] },
      { id: 'lt_bug_reinforcement', name: 'Reinforcement', targetRule: 'self', effects: [
        { op: 'summon', names: ['Silvermane Soldier', 'Silvermane Gunner'], count: 2 },
      ] },
      { id: 'lt_bug_rallying', name: 'Rallying', targetRule: 'self', effects: [
        { op: 'buff', to: 'alliesOther', buff: { id: 'lt_bug_rally', name: 'Rallying', mods: [{ stat: 'atkPct', value: 0.50 }], turns: 1 } },
        { op: 'advance', pct: 1.0, to: 'alliesOther' },
        { op: 'counter', ability: { id: 'lt_bug_counter_pierce2', name: 'Pierce', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Physical' }] }, exit: 'manual' },
      ] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const r = rt as unknown as Record<string, unknown>
        const step = Number(r.ltBugStep ?? 0)
        r.ltBugStep = step + 1
        const hasAdds = sim.allies(actor.side).some(u => !u.dead && u.id !== actor.id && (u.name.startsWith('Silvermane Soldier') || u.name.startsWith('Silvermane Gunner')))
        if (step % 4 === 0) return behavior.abilities.find(a => a.id === 'lt_bug_assault')
        if (step % 4 === 1) return behavior.abilities.find(a => a.id === 'lt_bug_pierce')
        if (step % 4 === 2) return behavior.abilities.find(a => a.id === (hasAdds ? 'lt_bug_pierce' : 'lt_bug_reinforcement'))
        return behavior.abilities.find(a => a.id === (hasAdds ? 'lt_bug_rallying' : 'lt_bug_reflect'))
      },
    },
  },

  // Aurumaton Gatekeeper (Bug): Dread (300% AoE + Weaken -30%/2t, +33% Sanction Rate) and
  // Track Down (600% + Imprisonment 60% delay on locked target); entering Sanction Mode:
  // Punisher at 100% rate summons 2 Dragonfish, SPD +75%, locks 3 targets, lasts 3 turns.
  'Aurumaton Gatekeeper (Bug)': {
    abilities: [
      { id: 'gatekeeper_bug_dread', name: 'Dread', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 3.0, elem: 'Imaginary' },
        { op: 'debuff', chance: 1.0, buff: { id: 'gatekeeper_bug_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.30 }], turns: 2 } },
      ] },
      { id: 'gatekeeper_bug_trackdown', name: 'Track Down', targetRule: 'single', effects: [
        { op: 'attack', mult: 6.0, elem: 'Imaginary' },
        { op: 'control', kind: 'Imprisonment', chance: 1.0, turns: 1, delayPct: 0.60 },
      ] },
    ],
    ai: {
      choose(_sim, actor, _rt, behavior) {
        if (_sim.hasBuff(actor, 'gatekeeper_bug_punisher')) return behavior.abilities.find(a => a.id === 'gatekeeper_bug_trackdown')
        return behavior.abilities.find(a => a.id === 'gatekeeper_bug_dread')
      },
    },
    passive: {
      onSpawn(sim, self) { sim.rt(self).gatekeeperBugRate = 0 },
      onPlayerAbility(sim, self, _actor, kind) {
        if (kind !== 'skill' && kind !== 'ult') return
        const rt = sim.rt(self)
        rt.gatekeeperBugRate = Math.min(100, ((rt.gatekeeperBugRate as number) ?? 0) + 33)
        enterGatekeeperBugPunisher(sim, self)
      },
      onAfterAttack(sim, self, _targets, ability) {
        let justEntered = false
        if (ability?.id === 'gatekeeper_bug_dread') {
          const rt = sim.rt(self)
          rt.gatekeeperBugRate = Math.min(100, ((rt.gatekeeperBugRate as number) ?? 0) + 33)
          justEntered = enterGatekeeperBugPunisher(sim, self)
        }
        if (!justEntered && sim.hasBuff(self, 'gatekeeper_bug_punisher')) {
          const rt = sim.rt(self)
          const left = ((rt.gatekeeperBugTurns as number) ?? 0) - 1
          rt.gatekeeperBugTurns = left
          if (left <= 0) {
            sim.removeBuff(self, 'gatekeeper_bug_punisher')
            sim.removeBuff(self, 'gatekeeper_bug_spd')
          }
        }
      },
    },
  },

  // Automaton Direwolf (Bug): T1 Disintegration (250% + Bleed) -> Targeting Order (lock 2 targets,
  // own AV -25%); T2/T3 Felling Order (10 x 80% + Bleed per hit on locked targets without a
  // shield) -> Dismantle (250% + Bleed); loops T1 after T3.
  'Automaton Direwolf (Bug)': {
    abilities: [
      { id: 'direwolf_bug_disintegration', name: 'Disintegration Order', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Physical' },
        { op: 'dot', kind: 'Bleed', turns: 2, chance: 0.75, stackAdd: 1, stackCap: 5 },
      ] },
      { id: 'direwolf_bug_dismantle', name: 'Dismantle', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Physical' },
        { op: 'dot', kind: 'Bleed', turns: 2, chance: 0.75, stackAdd: 1, stackCap: 5 },
      ] },
      { id: 'direwolf_bug_targeting', name: 'Targeting Order', targetRule: 'self', effects: [
        { op: 'advanceSelf', pct: 0.25 },
      ] },
      { id: 'direwolf_bug_felling', name: 'Felling Order', targetRule: 'self', effects: [] },
    ],
    ai: new PatternAI([
      'direwolf_bug_disintegration', 'direwolf_bug_targeting',
      'direwolf_bug_felling', 'direwolf_bug_dismantle',
      'direwolf_bug_felling', 'direwolf_bug_dismantle',
    ]),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'direwolf_bug_targeting') {
          const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          const picked: Unit[] = []
          const copy = [...pool]
          for (let i = 0; i < 2 && copy.length; i++) picked.push(copy.splice(sim.rngInt(copy.length), 1)[0]!)
          for (const t of picked) {
            sim.addBuff(t, { id: 'direwolf_bug_mark', name: 'Lock On', mods: [], turns: 2, debuff: true, sourceId: self.id })
            sim.addTargetOverride(self, t, 2)
          }
          sim.log(`${self.name} Targeting Order locks ${picked.map(t => t.name).join(', ')}`)
          return
        }
        if (ability?.id === 'direwolf_bug_felling') {
          const marked = sim.allies('ally').filter(u => !u.dead && u.kind === 'char' && sim.hasBuff(u, 'direwolf_bug_mark'))
          for (const t of marked) {
            const shielded = t.buffs.some(b => (b.shield ?? 0) > 0)
            if (shielded) continue
            for (let i = 0; i < 10; i++) {
              if (t.dead) break
              sim.hit(self, t, { type: 'skill', mult: 0.8, elem: 'Physical', label: 'Felling Order' })
              if (t.dead) break
              sim.applyDebuff(self, t, 0.75, () => {
                sim.applyOrRefreshDot(t, { kind: 'Bleed', elem: 'Physical', turns: 2, baseDmg: Math.floor(t.maxHp * 0.05), stacks: 1, stackAdd: 1, stackCap: 5, sourceUnit: self })
              }, 'Bleed')
            }
          }
          for (const t of sim.allies('ally')) if (sim.hasBuff(t, 'direwolf_bug_mark')) sim.removeBuff(t, 'direwolf_bug_mark')
          sim.removeTargetOverride(self)
        }
        // Standard Bug bleed riders on the plain single-target actions.
        if (ability?.id === 'direwolf_bug_disintegration' || ability?.id === 'direwolf_bug_dismantle') {
          const t = targets[0]
          if (t && !t.dead) {
            sim.applyDebuff(self, t, 0.75, () => {
              sim.applyOrRefreshDot(t, { kind: 'Bleed', elem: 'Physical', turns: 2, baseDmg: Math.floor(t.maxHp * 0.05), stacks: 1, stackAdd: 1, stackCap: 5, sourceUnit: self })
            }, 'Bleed')
          }
        }
      },
      onBreak(sim, self) {
        for (const t of sim.allies('ally')) if (sim.hasBuff(t, 'direwolf_bug_mark')) sim.removeBuff(t, 'direwolf_bug_mark')
        sim.removeTargetOverride(self)
      },
    },
  },
  // Automaton Direwolf (Complete): raw adds Targeting Order (2 targets), Teamwork Order (2 targets + Grizzly enters Charging/Purge next action),
  // and Combat Speed-Up (+60% SPD, +10% per Targeting Order). Felling 60%x10; Bleed 5% Max HP per stack max 10 (2t).
  'Automaton Direwolf (Complete)': {
    abilities: [
      { id: 'direwolf_c_disintegration', name: 'Disintegration Order', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Physical' },
        { op: 'dot', kind: 'Bleed', fromMaxHp: 0.05, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 10 },
      ] },
      { id: 'direwolf_c_dismantle', name: 'Dismantle', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Physical' },
        { op: 'dot', kind: 'Bleed', fromMaxHp: 0.05, turns: 2, chance: 1.0, stackAdd: 1, stackCap: 10 },
      ] },
      { id: 'direwolf_c_lock', name: 'Lock On Target', targetRule: 'random', effects: [{ op: 'lockon' }] },
      { id: 'direwolf_c_targeting', name: 'Targeting Order', targetRule: 'self', effects: [] },
      { id: 'direwolf_c_teamwork', name: 'Teamwork Order', targetRule: 'self', effects: [] },
      { id: 'direwolf_c_felling', name: 'Felling Order', targetRule: 'self', effects: [] },
      { id: 'direwolf_c_speedup', name: 'Combat Speed-Up', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'direwolf_c_speed', name: 'Combat Speed-Up', mods: [{ stat: 'spdPct', value: 0.60 }], turns: Infinity } },
      ] },
    ],
    ai: new PatternAI(['direwolf_c_disintegration', 'direwolf_c_lock', 'direwolf_c_targeting', 'direwolf_c_felling', 'direwolf_c_speedup', 'direwolf_c_dismantle', 'direwolf_c_teamwork', 'direwolf_c_felling']),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'direwolf_c_targeting' || ability?.id === 'direwolf_c_teamwork') {
          const pool = sim.allies('ally').filter(u => !u.dead && u.kind === 'char')
          const picked: Unit[] = []
          const copy = [...pool]
          for (let i = 0; i < 2 && copy.length; i++) picked.push(copy.splice(sim.rngInt(copy.length), 1)[0]!)
          for (const t of picked) {
            sim.addBuff(t, { id: 'direwolf_c_mark', name: 'Lock On', mods: [], turns: 2, debuff: true, sourceId: self.id })
            sim.addTargetOverride(self, t, 2)
          }
          sim.addBuff(self, { id: 'direwolf_c_speed_stack', name: 'Combat Speed-Up', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          if (ability?.id === 'direwolf_c_teamwork') {
            const grizzly = sim.allies(self.side).find(u => !u.dead && u.name.includes('Automaton Grizzly'))
            if (grizzly) {
              sim.addBuff(grizzly, { id: 'grizzly_overcombust', name: 'Overcombust', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1, sourceId: grizzly.id })
              ;(sim.rt(grizzly) as Record<string, unknown>).grizzlyForce = 'grizzly_c_overcombust'
              sim.log(`${self.name} Teamwork Order: ${grizzly.name} enters Charging state (Purge Order next action)`)
            }
          }
          sim.log(`${self.name} ${ability.name} locks ${picked.map(t => t.name).join(', ') || 'no targets'}`)
          return
        }
        if (ability?.id === 'direwolf_c_felling') {
          const marked = sim.allies('ally').filter(u => !u.dead && u.kind === 'char' && sim.hasBuff(u, 'direwolf_c_mark'))
          for (const t of marked) {
            const shielded = t.buffs.some(b => (b.shield ?? 0) > 0)
            if (shielded) continue
            for (let i = 0; i < 10; i++) {
              if (t.dead) break
              sim.hit(self, t, { type: 'skill', mult: 0.6, elem: 'Physical', label: 'Felling Order' })
              if (t.dead) break
              sim.applyDebuff(self, t, 0.8, () => {
                sim.applyOrRefreshDot(t, { kind: 'Bleed', elem: 'Physical', turns: 2, baseDmg: Math.floor(t.maxHp * 0.05), stacks: 1, stackAdd: 1, stackCap: 10, sourceUnit: self })
              }, 'Bleed')
            }
          }
          for (const t of sim.allies('ally')) if (sim.hasBuff(t, 'direwolf_c_mark')) sim.removeBuff(t, 'direwolf_c_mark')
          sim.removeTargetOverride(self)
        }
      },
      onBreak(sim, self) {
        for (const t of sim.allies('ally')) if (sim.hasBuff(t, 'direwolf_c_mark')) sim.removeBuff(t, 'direwolf_c_mark')
        sim.removeTargetOverride(self)
      },
    },
  },

  // Senior Staff: Team Leader (Bug): Disciplined 320% -> Worst Performer Is Fired (removes one
  // grunt without Performance Points, summons up to 4 Field/Security grunts, gives all grunts
  // 1 Performance Point); Cost Reduction 380% -> 720-Degree Review (seizes all grunt points);
  // In Training... (charge) -> Work Culture Shock 420% AoE. Performance Boost: +1 point after
  // every attack; grunt sums are seized on break/kill.
  'Senior Staff: Team Leader (Bug)': {
    abilities: [
      { id: 'leader_bug_disciplined', name: 'Disciplined', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Physical' }] },
      { id: 'leader_bug_cost', name: 'Cost Reduction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Physical' }] },
      { id: 'leader_bug_fire', name: 'Worst Performer Is Fired', targetRule: 'self', effects: [
        { op: 'summon', names: ['Grunt: Field Personnel', 'Grunt: Security Personnel'], count: 4 },
      ] },
      { id: 'leader_bug_review', name: '720-Degree Review', targetRule: 'self', effects: [] },
      { id: 'leader_bug_training', name: 'In Training…', targetRule: 'self', cast: 1, effects: [] },
      { id: 'leader_bug_shock', name: 'Work Culture Shock', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.2, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['leader_bug_disciplined', 'leader_bug_fire', 'leader_bug_cost', 'leader_bug_review', 'leader_bug_training', 'leader_bug_shock']),
    passive: {
      onBeforeAttack(sim, self, ability) {
        if (ability?.id !== 'leader_bug_fire') return
        const grunts = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id
          && (u.name.startsWith('Grunt: Field Personnel') || u.name.startsWith('Grunt: Security Personnel')))
        const noPoint = grunts.find(g => !sim.hasBuff(g, 'leader_points'))
        if (noPoint) {
          sim.unregisterUnit(noPoint.id, { fired: true })
          sim.log(`${self.name}: Worst Performer Is Fired — ${noPoint.name} eliminated`)
        }
      },
      onAfterAttack(sim, self, _targets, ability) {
        const grunts = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id
          && (u.name.startsWith('Grunt: Field Personnel') || u.name.startsWith('Grunt: Security Personnel')))
        if (ability?.id === 'leader_bug_fire') {
          for (const g of grunts) {
            sim.addBuff(g, { id: 'leader_points', name: 'Performance Point', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          }
          sim.log(`${self.name}: all ${grunts.length} grunts gain 1 Performance Point`)
        }
        if (ability?.id === 'leader_bug_review') {
          let seized = 0
          for (const g of grunts) {
            const p = g.buffs.find(b => b.id === 'leader_points')
            if (!p) continue
            seized += p.stacks ?? 1
            sim.removeBuff(g, 'leader_points')
          }
          for (let i = 0; i < seized; i++) {
            sim.addBuff(self, { id: 'leader_points', name: 'Performance Point', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
          }
          sim.log(`${self.name}: 720-Degree Review seizes ${seized} Performance Point(s)`)
        }
        if (ability?.id !== 'leader_bug_fire' && ability?.id !== 'leader_bug_review') {
          sim.addBuff(self, { id: 'leader_points', name: 'Performance Point', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        }
      },
      onBreak(sim, self) { sim.removeBuff(self, 'leader_points') },
      onKilled(sim, self) { sim.removeBuff(self, 'leader_points') },
    },
  },

  // Automaton Grizzly (Complete): Detonation summons 2 Automaton Spider (Paw) + 2 Automaton
  // Beetle (Juke), or Destruction Order when 4 adds are already present; Overcombust Order charges
  // then grants +50% next-hit DMG and permanently stacks Obliteration Order +50%; Purge Order
  // 400% AoE; Enrage Order taunts all targets 100%. Firepower Refactor revives at 50% HP.
  'Automaton Grizzly (Complete)': {
    abilities: [
      { id: 'grizzly_c_destruction', name: 'Destruction Order', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'grizzly_c_detonation', name: 'Detonation Order', targetRule: 'self', effects: [
        { op: 'summon', names: ['Automaton Spider'], count: 2 },
        { op: 'summon', names: ['Automaton Beetle'], count: 2 },
      ] },
      { id: 'grizzly_c_overcombust', name: 'Overcombust Order', targetRule: 'self', cast: 1, effects: [] },
      { id: 'grizzly_c_purge', name: 'Purge Order', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Physical' }] },
      { id: 'grizzly_c_enrage', name: 'Enrage Order', targetRule: 'self', effects: [{ op: 'taunt', chance: 1.0, turns: 2 }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const forced = (sim.rt(actor) as Record<string, unknown>).grizzlyForce as string | undefined
        if (forced) {
          delete (sim.rt(actor) as Record<string, unknown>).grizzlyForce
          const f = behavior.abilities.find(a => a.id === forced)
          if (f) return f
        }
        const seq = ['grizzly_c_detonation', 'grizzly_c_overcombust', 'grizzly_c_purge', 'grizzly_c_overcombust', 'grizzly_c_purge', 'grizzly_c_enrage']
        let id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        if (id === 'grizzly_c_detonation') {
          const adds = sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id
            && (u.name.startsWith('Automaton Spider') || u.name.startsWith('Automaton Beetle'))).length
          if (adds >= 4) id = 'grizzly_c_destruction'
        }
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'grizzly_c_overcombust') return
        sim.addBuff(self, { id: 'grizzly_obliteration', name: 'Obliteration Order', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
      onKilled(sim, self) {
        if (sim.rt(self).firepowerRecovering) return
        sim.rt(self).firepowerRecovering = true
        const seq = ((sim.rt(self).firepowerRecoveries as number) ?? 0) + 1
        sim.rt(self).firepowerRecoveries = seq
        sim.scheduleCountdown(self, {
          id: `grizzly_firepower_${self.id}_${seq}`,
          name: 'Firepower Recovery',
          side: 'enemy', elem: 'Physical', spd: 100,
          onEnd(s, owner) {
            delete s.rt(owner).firepowerRecovering
            s.revive(owner, Math.floor(owner.maxHp * 0.5), owner)
            s.addBuff(owner, {
              id: 'grizzly_firepower', name: 'Firepower Refactor',
              mods: [{ stat: 'dmgAll', value: 0.30 }], turns: Infinity, maxStacks: 3, sourceId: owner.id,
            })
            s.log(`${owner.name} returns from Firepower Recovery (Firepower Refactor +30% DMG)`)
          },
        })
      },
    },
  },

  // Depth Crawler Protoplasm (Elite, Wind, 200 Toughness, Dusk Leviathan; 4.7.55):
  // Intercept Predatory Behavior AoE 250% Wind; Breath of Hunger blast 350% + 200% Base Chance
  // Beast Toxin (2 turns); Luminous Mimicry Lure charges then Primordial Communion AoE 400%
  // inflicts Paralysis (1 turn, Energy −30) on targets carrying Beast Toxin; then Intercept.
  // Modelled with Primordial Communion as the cast:1 telegraph (same convention as Stormbringer).
  'Depth Crawler Protoplasm': {
    abilities: [
      { id: 'crawl_intercept', name: 'Intercept Predatory Behavior', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.5, elem: 'Wind' },
      ] },
      { id: 'crawl_breath', name: 'Breath of Hunger', targetRule: 'blast', effects: [
        { op: 'blast', mult: 3.5, adjMult: 3.5, elem: 'Wind' },
        { op: 'debuff', to: 'targets', chance: 2.0, buff: { id: 'beast_toxin', name: 'Beast Toxin', mods: [{ stat: 'dmgAll', value: -0.75 }], turns: 2 } },
      ] },
      { id: 'crawl_communion', name: 'Primordial Communion', targetRule: 'aoe', cast: 1, effects: [
        { op: 'aoe', mult: 4.0, elem: 'Wind' },
      ] },
      { id: 'crawl_lure', name: 'Luminous Mimicry Lure', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['crawl_lure', 'crawl_communion', 'crawl_breath', 'crawl_intercept']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'crawl_communion') return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally' || !sim.hasBuff(t, 'beast_toxin')) continue
          sim.removeBuff(t, 'beast_toxin')
          sim.loseEnergy(t, 30)
          sim.addBuff(t, { id: 'paralysis', name: 'Paralysis', mods: [], turns: 1, actionLock: true, debuff: true, sourceId: self.id } as never)
        }
      },
      onBreak(sim, self) {
        for (const t of sim.allies('ally')) {
          if (t.dead || !sim.hasBuff(t, 'beast_toxin')) continue
          sim.removeBuff(t, 'beast_toxin')
          sim.advance(t, 1.0)
        }
      },
    },
  },

}
