import { PatternAI, PrefixPatternAI, type EnemyBehavior } from './ai'
import { warArmor, safeguard, moonRage, enterMoonRage, MOON_RAGE, sanctionSummon, titanicCorpus, switchToTitanicCorpus, resetTitanicCorpus, titanicCorpusActive, moonhowlLupus } from './passive'
import { BANACADEMIC_CLASSROOM, BANACADEMIC_OFFCLASS, banacademicDisrupt, ARM_OVERLOAD } from './mob-profiles'
import { forceEnemyState, stateRuntimeOf } from './state'
import { enemyBehavior } from './behaviorRegistry'
import { spawnEnemyCountdown } from './ability'
import { enemyAtLevel } from './level'
import { applyRevel } from '../combat/BlackTide'
import { applyGlory } from '../combat/Glory'
import type { Elem, Unit, AbilityType } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { EnemyStateMachineDefinition } from './state'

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
  return {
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
  }
}

/** 140401-140405 Cocolia ability set, shared by the base boss and its Complete variant so the
 *  variant only adds data (Intensifying Cold) instead of duplicating the kit. Ids are prefixed per
 *  behavior so the inventory keeps globally unique ability rows. */
function cocoliaBossAbilities(prefix = 'cocolia'): EnemyBehavior['abilities'] {
  return [
    { id: `${prefix}_chill`, name: 'Chill of Bone-Piercing Coagulation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }] },
    { id: `${prefix}_omen`, name: 'Omen of Everlasting Freeze', targetRule: 'self', effects: [
      { op: 'summon', names: ['Ice Edge (1)', 'Ice Edge (2)'], count: 2, display: 'Ice Edge' },
    ] },
    { id: `${prefix}_hoarfrost`, name: 'Hoarfrost of Eternal Isolation', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Ice' }, { op: 'control', kind: 'Freeze', chance: 1.0, turns: 1, mult: 1.5 }] },
    { id: `${prefix}_wrath`, name: 'Wrath of Winterland Saints', targetRule: 'aoe', cast: 1, effects: [
      { op: 'buff', to: 'self', buff: { id: 'cocolia_wrath', name: 'Wrath of Winterland Saints', mods: [{ stat: 'dmgAll', value: 0.25 }], turns: 1 } },
      { op: 'aoe', mult: 3.0, elem: 'Ice' },
    ] },
    { id: `${prefix}_icywind`, name: 'Icy Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Ice' }] },
  ]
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

function guardianBan(sim: SimApi, self: Unit, id: string): boolean {
  return sim.units().some(u => u.side === 'ally' && !u.dead && u.buffs.some(b => b.id === id))
}

/** Inevitable Punishment: single Lightning 350% on the violator, then that ban is consumed. */
function guardianPunish(sim: SimApi, self: Unit, violator: Unit): void {
  const rt = sim.rt(self)
  if (rt.guardianPunish === true || violator.dead) return
  if (self.dots.some(d => d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement')) return
  rt.guardianPunish = true
  try {
    sim.hit(self, violator, { type: 'basic', elem: 'Lightning', mult: 3.5, toughDmg: 0, label: 'Inevitable Punishment' })
    sim.log(`${self.name}: Inevitable Punishment on ${violator.name}`)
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
  return {
    abilities: [
      { id: `${prefix}kiss`, name: 'Funereal Kiss', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Physical' }] },
      { id: `${prefix}rain`, name: 'Sunken Rain', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Physical' }] },
      complete
        ? { id: obitId, name: 'Harrowing Obituary', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: obituary, name: 'Harrowing Obituary', mods: [{ stat: 'dmgAll', value: 0.5 }], turns: 1 } }] }
        : { id: obitId, name: 'Biting Obituary', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: obituary, name: 'Biting Obituary', mods: [{ stat: 'dmgAll', value: 1.0 }], turns: 1 } }] },
    ],
    ai: new PatternAI([obitId, `${prefix}kiss`, `${prefix}rain`]),
    passive: {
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
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (!complete || ability?.id !== obitId) return
        const rt = sim.rt(self)
        rt.sepulcherBars = Number(rt.sepulcherBars ?? 0) + 1
        sim.addBuff(self, { id: 'harrowing_dmg_boost', name: 'Harrowing DMG Boost', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
      onTurnStart(sim, self) {
        const rt = sim.rt(self)
        const locked = (rt.morbidLocked as Set<string> | undefined) ?? new Set<string>()
        const bars = Number(rt.sepulcherBars ?? 0)
        let appliedDream = false
        for (const id of locked) {
          const target = sim.units().find(u => u.id === id)
          if (!target || target.dead || target.buffs.some(b => b.id === 'morbid_dream')) continue
          sim.addBuff(target, { id: 'morbid_dream', name: 'Morbid Dream', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
          appliedDream = true
          sim.logger.emit({ type: 'DEBUFF_APPLIED', source: self.name, sourceId: self.id, target: target.name, targetId: target.id, payload: { id: 'morbid_dream', name: 'Morbid Dream' } })
          const spec = enemyAtLevel('Sombrous Sepulcher', self.base.level)
          if (spec) {
            const hp = complete && bars > 0 ? Math.round(spec.hp * (1 + bars * 0.5)) : spec.hp
            const sep = sim.addEnemy({ ...spec, name: 'Sombrous Sepulcher', hp, wave: (self as Unit & { wave?: number }).wave ?? 1 })
            sim.rt(sep).morbidOwnerId = target.id
          }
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
      },
    },
  }
}

export const BOSS_BEHAVIORS: Record<string, EnemyBehavior> = {
  'Dark Sun Gryphon': {
    abilities: [
      { id: 'gryphon_blacklight', name: 'Blacklight Emission', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Wind' }] },
      { id: 'gryphon_icon', name: 'Icon of Evernight', targetRule: 'self', effects: [{ op: 'summon', names: ["Black Tide's Decrepit Bow"], count: 2 }] },
      { id: 'gryphon_prophecy', name: 'Prophecy of the Eclipse', targetRule: 'self', cast: 1, effects: [] },
      { id: 'gryphon_carol', name: 'Carol of Heat Death', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.5, elem: 'Wind' }] },
    ],
    // T1 Blacklight Emission -> Icon of Evernight; T2 Blacklight Emission -> Prophecy of the Eclipse
    // (charge); T3 release -> Carol of Heat Death (AoE Wind 450%).
    ai: new PatternAI(['gryphon_blacklight', 'gryphon_icon', 'gryphon_blacklight', 'gryphon_prophecy', 'gryphon_carol']),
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
    ],
    ai: new PatternAI(['envoy_adjudicate', 'envoy_subdue', 'envoy_yin_yang']),
    passive: {
      onTargetAttacked(sim, self, _attacker, target) {
        if (target.side !== 'ally' || target.dead) return
        if (!target.buffs.some(b => b.id === 'reverberation')) return
        sim.removeBuff(target, 'reverberation')
        sim.applyDot(target, { kind: 'Imprisonment', elem: 'Imaginary', turns: 1, baseDmg: 0, sourceUnit: self })
        sim.addBuff(target, { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 1, sourceId: self.id, debuff: true, actionLock: true } as never)
        sim.delay(target, 0.70)
      },
      onTurnStart(sim, self) {
        // Soul Warrant: next action uses Heaven's Fall on Strong-Reverberated targets.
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
    ],
    ai: new PatternAI([
      'savage_lightning_spear', 'savage_hewing', 'savage_unceasing_flames', 'savage_sky_piercing_lance',
      'savage_worldsplitting_spine', 'savage_survivors', 'savage_pyre', 'savage_ruination',
    ]),
    phases: [
      {
        id: 'savage_p1', name: 'Phase 1',
        availableAbilities: ['savage_lightning_spear', 'savage_hewing', 'savage_unceasing_flames', 'savage_sky_piercing_lance'],
      },
      {
        id: 'savage_p2', name: 'Phase 2', start: { hpBelow: 0.5 },
        availableAbilities: ['savage_worldsplitting_spine', 'savage_survivors', 'savage_pyre', 'savage_ruination'],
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
  "Banacademic Office's Charmony BananAdvisor": {
    abilities: [
      {
        id: 'charm_banashment', name: 'Physical Banashment! Take This!', targetRule: 'blast',
        require: { buff: BANACADEMIC_CLASSROOM },
        effects: [
          { op: 'blast', mult: 2.6, adjMult: 2.0, elem: 'Fire' },
          { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 0.8 },
          { op: 'debuff', chance: 0.5, buff: { id: 'banalesson_slow', name: 'Slow', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 2 } },
        ],
      },
      {
        id: 'charm_holiday', name: 'Monkey Yes! Holiday Activities!', targetRule: 'aoe',
        require: { buff: BANACADEMIC_OFFCLASS },
        effects: [{ op: 'buff', to: 'targets', buff: { id: 'holiday_atkup', name: 'Holiday ATK Up', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 2, stacks: 2, maxStacks: 2 } }],
      },
      { id: 'charm_change', name: 'Change Banasyllabus', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'dispelSelf', id: BANACADEMIC_OFFCLASS }, { op: 'buff', to: 'self', buff: { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['charm_holiday', 'charm_change', 'charm_banashment']),
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id }) },
      onHitTaken(sim, self) { banacademicDisrupt(sim, self) },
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
    ],
    // T1: Courtesy(+1 stack) -> Bonepiercing Odium; T2: Tide(+1) -> Bonepiercing; T3: Roar(+3) -> Bonepiercing.
    ai: new PatternAI(['shell_courtesy', 'shell_bone', 'shell_tide', 'shell_bone', 'shell_roar', 'shell_bone']),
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

  // ---- Batch 21 — elite rank, part 1 (striker / DoT / charge families) ------------------------
  // Celestial Cherub (Elite, Lightning): Thunder-Shock single 350%; Punishing Bolts blast 300%.
  'Celestial Cherub': {
    abilities: [
      { id: 'cherub_thunder', name: 'Thunder-Shock', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Lightning' }] },
      { id: 'cherub_bolts', name: 'Punishing Bolts', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['cherub_thunder', 'cherub_bolts']),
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
    ],
    ai: new PatternAI(['maiden_rite', 'maiden_vulturnus', 'maiden_thorns']),
  },
  // The Ascended (Elite, Wind): the Arbor family as Celestial Maiden (Wind Shear 70%×3t, max 5);
  // Rite of Subduing Prana charges (Japa) then releases Black Prana's Snare (AoE Wind + incoming-
  // healing down). Bounce count authored 4; the Wind-Shear rider lands on the primary target.
  'The Ascended': {
    abilities: [
      { id: 'ascended_rite', name: 'Rite of Great Arbor Metamorphosis', targetRule: 'single', effects: [{ op: 'bounce', mult: 1.0, hits: 4, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.7, turns: 3, chance: 1.0 }] },
      { id: 'ascended_vulturnus', name: 'Guiding Vulturnus', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 2.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.7, turns: 3, chance: 1.0 }] },
      { id: 'ascended_thorns', name: 'Arboreal Thorns', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.7, turns: 3, chance: 1.0 }] },
      { id: 'ascended_prana', name: "Black Prana's Snare", targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.5, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'ascended_inheal', name: 'Incoming Healing Down', mods: [{ stat: 'inHeal', value: -0.4 }], turns: 2 } }] },
      // Rite of Subduing Prana: enters Japa (charge), then casts Black Prana's Snare next action.
      { id: 'ascended_subduing', name: 'Rite of Subduing Prana', targetRule: 'self', cast: 1, effects: [{ op: 'lockon' }] },
    ],
    ai: new PatternAI(['ascended_subduing', 'ascended_rite', 'ascended_vulturnus', 'ascended_thorns', 'ascended_prana']),
  },
  // Decaying Shadow (Elite, Imaginary): Fleeting Gilded Spikes single 300%; Fleeting Punishment
  // single 500%; Binding of the Golden Age enters the 9-stack Gauge Recollection charge, then
  // Liberation of the Golden Age bounces 225% × remaining stacks and fails at 0. Every attack on
  // the Shadow removes 1 stack. Passive Fleeting Veil — 10% DMG reduction + 20% base chance to
  // Imprison (50% delay) the target it attacks.
  'Decaying Shadow': {
    abilities: [
      { id: 'decay_spikes', name: 'Fleeting Gilded Spikes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', chance: 0.5, turns: 1 }] },
      { id: 'decay_punishment', name: 'Fleeting Punishment', targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', chance: 0.5, turns: 1 }] },
      { id: 'decay_binding', name: 'Binding of the Golden Age', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'decay_gauge', name: 'Gauge Recollection', mods: [], turns: 2, stacks: 9, maxStacks: 9 } },
        { op: 'advanceSelf', pct: 1.0 },
      ] },
      { id: 'decay_liberation', name: 'Liberation of the Golden Age', targetRule: 'random', require: { buff: 'decay_gauge' }, effects: [
        { op: 'bounce', mult: 2.25, hits: 0, hitsFromBuff: 'decay_gauge', elem: 'Imaginary' },
        { op: 'dispelSelf', id: 'decay_gauge' },
      ] },
    ],
    // T1 Fleeting Gilded Spikes; T2 Fleeting Punishment; T3 Binding (9 stacks, AV -100%);
    // T4 Liberation (hit count = stacks). One action per turn.
    ai: new PatternAI(['decay_spikes', 'decay_punishment', 'decay_binding', 'decay_liberation']),
    actionsPerTurn: 1,
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: 'decay_veil', name: 'Fleeting Veil', mods: [{ stat: 'mitigation', value: 0.10 }], turns: Infinity, sourceId: self.id }) },
      onBreak(sim, self) { sim.removeBuff(self, 'decay_gauge') },
      onHitTaken(sim, self) {
        const gauge = self.buffs.find(b => b.id === 'decay_gauge')
        if (!gauge) return
        gauge.stacks = Math.max(0, (gauge.stacks ?? 1) - 1)
        if ((gauge.stacks ?? 0) <= 0) sim.removeBuff(self, 'decay_gauge')
      },
      onAfterAttack(sim, self, targets) {
        for (const t of targets) {
          if (t.dead || sim.rng() >= 0.20) continue
          sim.applyDot(t, { kind: 'Imprisonment', elem: 'Imaginary', turns: 1, baseDmg: 0, sourceUnit: self })
          sim.delay(t, 0.5)
          sim.addBuff(t, { id: 'imprisonSpd', name: 'Imprisoned SPD-10%', mods: [{ stat: 'spdDown', value: 0.1 }], sourceId: self.id, debuff: true })
        }
      },
    },
  },
  // Stormbringer (Elite, Wind): Watchful Meteor single 300% + Wind Shear (75%×2t, max 5); Wind
  // Walker blast 220% + Wind Shear; Wind-Twisting Crossbow charges, then Windfall Storm (AoE Wind).
  // Talent Storm Cyclone: attacking a Wind-Sheared target grants ATK +8%/stack (max 5, 2t).
  Stormbringer: {
    abilities: [
      { id: 'storm_meteor', name: 'Watchful Meteor', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.75, turns: 2, chance: 1.0 }] },
      { id: 'storm_walker', name: 'Wind Walker', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.2, adjMult: 2.2, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.75, turns: 2, chance: 1.0 }] },
      { id: 'storm_crossbow', name: 'Wind-Twisting Crossbow', targetRule: 'self', effects: [{ op: 'lockon' }] },
      { id: 'storm_windfall', name: 'Windfall Storm', targetRule: 'self', cast: 1, effects: [{ op: 'buff', to: 'self', buff: { id: 'storm_windfall_cast', name: 'Windfall Storm', mods: [], turns: 1 } }] },
      { id: 'storm_willing', name: 'Willing Wind', targetRule: 'self', require: { buff: 'storm_bug' }, effects: [
        { op: 'summon', names: ['Windspawn'], count: 4 },
      ] },
    ],
    // Normal: T1 Wind Walker(+Wind Shear)->Wind-Twisting Crossbow (locks Wind-Sheared targets);
    // T2 Windfall Storm; T3 Watchful Meteor(+Wind Shear)->Watchful Meteor(+Wind Shear).
    ai: new PatternAI(['storm_walker', 'storm_crossbow', 'storm_windfall', 'storm_meteor', 'storm_meteor', 'storm_willing']),
    passive: {
      onSpawn(sim, self) {
        if (/\(Bug\)/.test(self.name)) sim.addBuff(self, { id: 'storm_bug', name: 'Willing Wind', mods: [], turns: Infinity, sourceId: self.id })
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'storm_windfall') {
          const sheared = sim.allies('ally').filter(t => !t.dead && t.dots.some(d => d.kind === 'WindShear'))
          for (const t of sheared) sim.hit(self, t, { type: 'skill', mult: 4.5, elem: 'Wind', label: 'Windfall Storm' })
          if (!sheared.length) sim.log(`${self.name}: Windfall Storm fails (no Wind Shear targets)`)
        }
        if (!targets.some(t => !t.dead && t.dots.some(d => d.kind === 'WindShear'))) return
        sim.addBuff(self, {
          id: 'storm_cyclone', name: 'Storm Cyclone',
          mods: [{ stat: 'atkPct', value: 0.08 }], turns: 2, maxStacks: 5, sourceId: self.id,
        })
      },
    },
  },
  // Searing Prowler (Elite, Fire): Crimson Blade single 300% + Burn (50%×3t); Combustion Slash blast
  // 400%/250%; High-Temperature Operation self ATK +20% + SPD +100 (break-dispelled).
  // Talent Melt: attacking a Burned target grants DMG +6%/stack (max 5, 3t).
  'Searing Prowler': {
    abilities: [
      { id: 'sear_blade', name: 'Crimson Blade', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'sear_slash', name: 'Combustion Slash', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.0, adjMult: 2.5, elem: 'Fire' }] },
      { id: 'sear_hotop', name: 'High-Temperature Operation', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sear_atkup', name: 'Ardor', mods: [{ stat: 'atkPct', value: 0.20 }, { stat: 'spdFlat', value: 100 }], turns: Infinity } }] },
      { id: 'sear_cinders', name: 'Dancing Cinders', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Fire' }] },
    ],
    // T1 Crimson Blade; T2 Combustion Slash; T3 High-Temperature Operation (+ Ardor: ATK+20%, SPD+100, permanent).
    // Afterwards: odd turns Dancing Cinders (extra Fire DMG to Burned), even turns Crimson Blade.
    ai: new PrefixPatternAI(['sear_blade', 'sear_slash', 'sear_hotop'], ['sear_cinders', 'sear_blade']),
    actionsPerTurn: 1,
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'sear_cinders') {
          for (const t of sim.allies('ally')) {
            if (t.dead || !t.dots.some(d => d.kind === 'Burn')) continue
            sim.hit(self, t, { type: 'skill', mult: 2.0, elem: 'Fire', label: 'Dancing Cinders' })
          }
        }
        if (!targets.some(t => !t.dead && t.dots.some(d => d.kind === 'Burn'))) return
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
      { id: 'ice_lament', name: 'Chilling Lament', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, bonusMult: 1.0, bonusIfDot: 'Freeze', elem: 'Ice' }] },
      { id: 'ice_frosty', name: 'Frosty Absorption', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'ice_freezing', name: 'Frost', mods: [{ stat: 'resRed:Ice', value: 0.20 }, { stat: 'spdDown', value: 0.12 }], turns: Infinity, maxStacks: 3 } },
      ] },
      { id: 'ice_rain', name: 'Everwinter Rain', targetRule: 'aoe', require: { buff: 'ice_freezing' }, effects: [
        { op: 'aoe', mult: 2.0, elem: 'Ice' },
        { op: 'control', kind: 'Freeze', chance: 0.6, turns: 1 },
      ] },
    ],
    // Turn 1: Chilling Lament -> Frosty Absorption (Frost). Turn 2+: Everwinter Rain(Freeze) -> Chilling Lament.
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
      { id: 'blaze_inferno', name: 'Bellowing Inferno', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0 }] },
      { id: 'blaze_absorption', name: 'Blazing Absorption', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'blaze_combustion', name: 'Spontaneous Combustion', mods: [], turns: Infinity } }] },
      { id: 'blaze_rain', name: 'Rain of Purifying Flames', targetRule: 'random', require: { buff: 'blaze_combustion' }, effects: [
        { op: 'bounce', mult: 1.0, hits: 5, elem: 'Fire', dot: { kind: 'Burn', mult: 0.5, turns: 2, chance: 1.0 } },
      ] },
      { id: 'blaze_molten', name: 'Molten Fusion', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'blaze_atkup', name: 'ATK Up', mods: [{ stat: 'atkPct', value: 0.30 }], turns: Infinity, maxStacks: 3 } }] },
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
        { op: 'control', kind: 'Entanglement', chance: 1.0, turns: 1 },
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
        { op: 'summon', names: ['Silvermane Soldier'], count: 2 },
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
  // Shadewalkers; Frozen Storm AoE 100% + Deep Freeze (Freeze); Frost Crush single 300% + 50% delay;
  // Devour Otherling consumes 1 Shadewalker for +50% ATK (1 turn) + Lock On, or falls back to
  // -50% DEF (1 turn) when none is on the field.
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
        { op: 'debuff', chance: 1.0, buff: { id: 'frigid_chill', name: 'Chill', mods: [{ stat: 'resRed:Ice', value: 0.20 }, { stat: 'spdDown', value: 0.12 }], turns: 99, maxStacks: 3 } },
      ] },
      { id: 'frigid_crush', name: 'Frost Crush', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Ice' }, { op: 'delay', pct: 0.5 }] },
      { id: 'frigid_devour', name: 'Devour Otherling', targetRule: 'single', require: { allyName: 'Everwinter Shadewalker' }, effects: [
        { op: 'consumeAlly', name: 'Everwinter Shadewalker' },
        { op: 'buff', to: 'self', buff: { id: 'frigid_devour_atk', name: 'Devoured Otherling', mods: [{ stat: 'atkPct', value: 0.50 }], turns: 1 } },
        { op: 'lockon' },
      ] },
      { id: 'frigid_devour_empty', name: 'Devour Otherling', targetRule: 'single', require: { noAllyName: 'Everwinter Shadewalker' }, effects: [
        { op: 'buff', to: 'self', buff: { id: 'frigid_devour_def', name: 'No Otherling', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1 } },
      ] },
    ],
    // T1 Summon (Shadewalkers) -> Frozen Storm; T2 Ice Wheel Fist -> Devour Otherling;
    // T3 Ice Wheel Fist/Frost Crush -> Summon (Phantoms).
    ai: new PatternAI(['frigid_summon', 'frigid_storm', 'frigid_fist', 'frigid_devour', 'frigid_fist', 'frigid_summon_phantom', 'frigid_crush', 'frigid_devour_empty']),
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
      { id: 'gatekeeper_restraint', name: 'Restraint', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'gatekeeper_summon', name: 'Summon Entranced Ingenium: Illumination Dragonfish', targetRule: 'self', effects: [
        { op: 'summon', names: ['Entranced Ingenium: Illumination Dragonfish'], count: 2 },
      ] },
      { id: 'gatekeeper_sanction', name: 'Sanction', targetRule: 'self', cast: 1, effects: [
        { op: 'buff', to: 'self', buff: { id: 'gatekeeper_sanction', name: 'Sanction', mods: [], turns: 1 } },
      ] },
      { id: 'gatekeeper_release', name: 'Sanction: Release', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.0, elem: 'Imaginary' },
        { op: 'aoe', mult: 1.0, elem: 'Imaginary' },
        { op: 'aoe', mult: 1.0, elem: 'Imaginary' },
      ] },
      { id: 'gatekeeper_dread', name: 'Dread', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.5, elem: 'Imaginary' }, { op: 'debuff', chance: 1.0, buff: { id: 'gatekeeper_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } }] },
    ],
    // T1 Restraint -> Summon 2 Dragonfish. T2 Restraint -> Sanction (charge). T3 Release (AoE 3 hits). Dread woven in.
    ai: new PatternAI(['gatekeeper_restraint', 'gatekeeper_summon', 'gatekeeper_dread', 'gatekeeper_restraint', 'gatekeeper_sanction', 'gatekeeper_release']),
    passive: sanctionSummon({ threshold: 3, summonName: 'Entranced Ingenium: Illumination Dragonfish', count: 2 }),
  },
  // Automaton Direwolf (Elite, Physical): Lock On Target pins a random character; the next action
  // casts Felling Order (10 × 50% ATK + Bleed). Disintegration Order / Dismantle — single 250% +
  // high chance 1 Bleed stack (authored 20% Max-HP×2t). Aether Spirit mode (raw variant) is real:
  // battle start / re-lock grants 3 Pressure stacks (+5% ATK/SPD each, uncapped), and after Felling
  // Order a chance (30% + 70% of the target's lost-HP ratio) delivers a Dismantle follow-up and
  // +1 Pressure. Remaining deviation: the unshielded-target Dismantle rider.
  'Automaton Direwolf': {
    abilities: [
      { id: 'direwolf_lock', name: 'Lock On Target', targetRule: 'random', effects: [{ op: 'lockon' }, { op: 'advance', pct: 0.25 }] },
      { id: 'direwolf_felling', name: 'Felling Order', targetRule: 'single', effects: [
        { op: 'attack', mult: 0.5, hits: 10, elem: 'Physical' },
        { op: 'dot', kind: 'Bleed', fromMaxHp: 0.05, turns: 2, chance: 1.0 },
      ] },
      { id: 'direwolf_disintegration', name: 'Disintegration Order', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }, { op: 'dot', kind: 'Bleed', fromMaxHp: 0.20, turns: 2, chance: 0.75 }] },
      { id: 'direwolf_dismantle', name: 'Dismantle', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }, { op: 'dot', kind: 'Bleed', fromMaxHp: 0.20, turns: 2, chance: 0.75 }] },
      { id: 'direwolf_speedup', name: 'Combat Speed-Up', targetRule: 'self', require: { buff: 'direwolf_aether' }, effects: [
        { op: 'buff', to: 'self', buff: { id: 'direwolf_pressure', name: 'Pressure', mods: [{ stat: 'atkPct', value: 0.05 }, { stat: 'spdPct', value: 0.05 }], turns: Infinity, stacks: 3, maxStacks: 99 } },
      ] },
    ],
    ai: new PatternAI(['direwolf_disintegration', 'direwolf_lock', 'direwolf_felling', 'direwolf_dismantle', 'direwolf_speedup']),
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
            if (extra) sim.hit(self, extra, { type: 'fua', mult: 2.5, elem: 'Physical', label: 'Dismantle' })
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
  // Automaton Grizzly (Elite, Physical): Destruction Order single 300%; Ram single 200%; Detonation
  // Order summons Automaton Spider ×2; Enrage Order taunts all targets (50% base chance, 2 turns);
  // Overcombust Order charges then releases Purge Order on all targets (360% ATK).
  // Deviation: Firepower Refactor revive/stacks; summoned Spiders keep Ram.
  'Automaton Grizzly': {
    abilities: [
      { id: 'grizzly_destruction', name: 'Destruction Order', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'grizzly_ram', name: 'Ram', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
      { id: 'grizzly_detonation', name: 'Detonation Order', targetRule: 'self', effects: [
        { op: 'summon', names: ['Automaton Spider'], count: 2, initialBuff: { id: 'spider_timed', name: 'Timed Module', turns: 2 } },
      ] },
      { id: 'grizzly_enrage', name: 'Enrage Order', targetRule: 'self', effects: [{ op: 'taunt', chance: 0.5, turns: 2 }] },
      { id: 'grizzly_overcombust', name: 'Overcombust Order', targetRule: 'self', cast: 1, effects: [{ op: 'buff', to: 'self', buff: { id: 'grizzly_overcombust', name: 'Overcombust', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1 } }] },
      { id: 'grizzly_purge', name: 'Purge Order', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Physical' }] },
    ],
    // T1 Destruction -> Detonation (2 Spiders). T2 Enrage (taunt) -> Overcombust (charge). T3 Purge.
    ai: new PatternAI(['grizzly_destruction', 'grizzly_detonation', 'grizzly_enrage', 'grizzly_overcombust', 'grizzly_purge', 'grizzly_ram']),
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
  // Canvas Peacock (Elite, Physical): The Stroke single 200%; Sweeping Hues single 200% + Paint
  // Additional DMG (100% ATK, modelled as a second hit); Dancing Splendor AoE 250% + Paint add
  // (modelled as a second AoE). Deviation: the Colorless→Color Paint state, gained Weaknesses/RES
  // down and Chromatic Threshold boosting are not modelled.
  'Canvas Peacock': {
    abilities: [
      { id: 'peacock_stroke', name: 'The Stroke', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
      { id: 'peacock_sweep', name: 'Sweeping Hues', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
      { id: 'peacock_splendor', name: 'Dancing Splendor', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Physical' }] },
      { id: 'peacock_meltdown', name: 'Palette Meltdown', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Physical' }] },
    ],
    // Colorless: The Stroke only. Colorful: T1 Stroke -> Dancing Splendor; T2 Stroke -> Palette Meltdown.
    ai: {
      choose(sim, actor, rt, behavior) {
        const color = sim.hasBuff(actor, 'peacock_colorful')
        const seq = color ? ['peacock_stroke', 'peacock_splendor', 'peacock_stroke', 'peacock_meltdown'] : ['peacock_stroke']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self)
        rt.peacockPaint = {}
        rt.peacockBaseWeak = [...self.weaknesses]
      },
      onHitTaken(sim, self, attacker) {
        if (attacker.side !== 'ally' || attacker.kind !== 'char') return
        const rt = sim.rt(self)
        if (sim.hasBuff(self, 'peacock_colorful')) return
        const paint = (rt.peacockPaint as Record<string, number>) ?? {}
        const el = attacker.elem ?? 'Physical'
        paint[el] = (paint[el] ?? 0) + 1
        rt.peacockPaint = paint
        const total = Object.values(paint).reduce((a, b) => a + b, 0)
        if (total >= 6) {
          const cols = Object.keys(paint) as Elem[]
          sim.addBuff(self, { id: 'peacock_colorful', name: 'Colorful', mods: [], turns: 3, sourceId: self.id })
          self.weaknesses = [...new Set([...(self.weaknesses ?? []), ...cols])]
          sim.log(`${self.name}: Colorful — weaknesses ${cols.join(', ')}`, { type: 'STAT_APPLIED' } as never)
        }
      },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'peacock_sweep' && ability?.id !== 'peacock_splendor' && ability?.id !== 'peacock_meltdown') return
        const rt = sim.rt(self)
        if (!sim.hasBuff(self, 'peacock_colorful')) return
        const paint = (rt.peacockPaint as Record<string, number>) ?? {}
        const available = Object.entries(paint).filter(([, n]) => n > 0)
        if (!available.length) return
        const [el, n] = available[Math.floor(sim.rng() * available.length)]!
        paint[el] = n - 1
        for (const t of targets) {
          if (!t.dead) sim.hit(self, t, { type: 'skill', mult: 1.0, elem: el as Elem, label: 'Paint' })
        }
        const left = Object.values(paint).reduce((a, b) => a + b, 0)
        if (left <= 0) {
          sim.removeBuff(self, 'peacock_colorful')
          self.weaknesses = [...((rt.peacockBaseWeak as Elem[]) ?? [])]
          rt.peacockPaint = {}
          rt.patternIndex = 0
        }
      },
      onBreak(sim, self) {
        const rt = sim.rt(self)
        sim.removeBuff(self, 'peacock_colorful')
        self.weaknesses = [...((rt.peacockBaseWeak as Elem[]) ?? [])]
        rt.peacockPaint = {}
        rt.patternIndex = 0
      },
    },
  },
  // Herta ErrorModel (Elite, Imaginary): data carries only the Talent "Converted Duplication"
  // (transforms into up to 5 other friendly units). Transformation → deviation; an authored basic
  // single Imaginary 150% is provided so the unit resolves a non-empty behavior.
  'Herta ErrorModel': {
    abilities: [
      { id: 'error_strike', name: 'Error Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['error_strike']),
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
    ],
    // T1 Righteous Frontline -> Unyielding Justice (charge); T2 release (12 All Wishes) -> Smite All Evil
    // (AoE 360% + 50% delay); T3 Radiant Sweep.
    ai: new PatternAI(['lighthouse_frontline', 'lighthouse_justice', 'lighthouse_smite', 'lighthouse_sweep']),
    passive: {
      onHitTaken(sim, self) {
        const b = self.buffs.find(x => x.id === 'lighthouse_all_wishes')
        if (!b) return
        b.stacks = Math.max(0, (b.stacks ?? 1) - 1)
        if ((b.stacks ?? 0) <= 0) sim.removeBuff(self, 'lighthouse_all_wishes')
      },
      onBreak(sim, self) { sim.removeBuff(self, 'lighthouse_all_wishes') },
    },
  },
  // Senior Staff: Team Leader (Elite, Physical): Disciplined single 320%; Cost Reduction single 380%;
  // In Training… charges then releases Work Culture Shock on all targets (released ability absent →
  // authored AoE 300%). Deviation: Performance Points (seize/grant/Talent) and Team Building (summon).
  'Senior Staff: Team Leader': {
    abilities: [
      { id: 'leader_disciplined', name: 'Disciplined', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Physical' }] },
      { id: 'leader_cost', name: 'Cost Reduction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Physical' }] },
      { id: 'leader_training', name: 'In Training…', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'leader_teambuild', name: 'Team Building', targetRule: 'self', effects: [
        { op: 'summon', names: ['Grunt: Field Personnel', 'Grunt: Security Personnel'], count: 1 },
        { op: 'buff', to: 'self', buff: { id: 'leader_points', name: 'Performance Boost', mods: [], turns: Infinity, stacks: 1, maxStacks: 99 } },
      ] },
      { id: 'leader_review', name: '720-Degree Review', targetRule: 'self', require: { allyName: 'Grunt: Field Personnel' }, effects: [
        { op: 'buff', to: 'self', buff: { id: 'leader_points', name: 'Performance Boost', mods: [], turns: Infinity, stacks: 2, maxStacks: 99 } },
      ] },
    ],
    ai: new PatternAI(['leader_teambuild', 'leader_training', 'leader_cost', 'leader_disciplined', 'leader_review']),
    // Performance Boost: gains 1 Performance Point after unleashing an attack.
    passive: {
      onAfterAttack(sim, self) {
        sim.addBuff(self, { id: 'leader_points', name: 'Performance Boost', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
    },
  },
  // "Past Confined and Caged" (Elite, Physical): T1 Flagellation + Admonishment; T2 Admonishment +
  // Shackle-Bearing Messenger (lock-on + Envoy's Chains); T3 Desmios Evangelion (1500% total split
  // among locked targets) + Flagellation. Any attacker becomes locked while Chains active. Break removes Chains.
  '"Past Confined and Caged"': {
    abilities: [
      { id: 'past_flagellation', name: 'Cleansing Flagellation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.6, elem: 'Physical' }] },
      { id: 'past_admonishment', name: 'Admonishment of the Masses', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Physical' }] },
      { id: 'past_messenger', name: 'Shackle-Bearing Messenger', targetRule: 'random', effects: [
        { op: 'lockon' },
         { op: 'buff', to: 'self', buff: { id: 'past_chains', name: "Envoy's Chains", mods: [], turns: Infinity } },
      ] },
      { id: 'past_evangelion', name: 'Desmios Evangelion', targetRule: 'self', effects: [] },
    ],
    ai: new PatternAI(['past_flagellation', 'past_admonishment', 'past_admonishment', 'past_messenger', 'past_evangelion', 'past_flagellation']),
    passive: {
      onHitTaken(sim, self, attacker) {
        if (!attacker || attacker.dead || attacker.side !== 'ally') return
        if (!sim.hasBuff(self, 'past_chains')) return
        if (attacker.buffs.some(b => b.id === 'lock_on')) return
        sim.addBuff(attacker, { id: 'lock_on', name: 'Lock On', mods: [], turns: 2, sourceId: self.id, debuff: true })
      },
      onBreak(sim, self) {
        sim.removeBuff(self, 'past_chains')
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'lock_on')
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'past_evangelion') return
        const locked = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'lock_on'))
        const targets = locked.length ? locked : sim.allies('ally').filter(u => !u.dead).slice(0, 1)
        if (!targets.length) return
        const per = 15.0 / targets.length
        for (const t of targets) sim.hit(self, t, { type: 'skill', mult: per, elem: 'Physical', label: 'Desmios Evangelion' })
      },
    },
  },
  // Guardian Shadow (Elite, Lightning): Lightning Recollection single 300%; Lightning Condemnation
  // blast 200%/150%; three Ban states on the player team, each violated by a different action and
  // punished by Inevitable Punishment (single Lightning 350%): Tranquil Ban = attacking the Shadow,
  // Disarm Ban = Basic ATK, Silent Ban = Skill. Bans last 2 turns and are consumed by a violation.
  'Guardian Shadow': {
    abilities: [
      { id: 'guardian_recollection', name: 'Lightning Recollection', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }] },
      { id: 'guardian_condemnation', name: 'Lightning Condemnation', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 2.0, elem: 'Lightning' }] },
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
        { op: 'bounce', mult: 1.0, hits: 8, elem: 'Lightning' },
        { op: 'dot', kind: 'Shock', mult: 1.0, turns: 2, chance: 0.5 },
      ] },
    ],
    // T1 single -> random Ban; T2 random Ban -> single; T3 Blast -> 8-hit bounce + Shock.
    ai: {
      choose(sim, _actor, rt, behavior) {
        const bans = ['guardian_tranquil', 'guardian_disarm', 'guardian_silent']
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
  // Cyclonic Swarm Mother (Elite, Quantum): Spurn the Abyssal Umbra single 350%; Weeping Upon the
  // Shore blast 300%/300%; Rain Is Born to Fall AoE 420%; Gestation of Tempest enters Breeding Frenzy
  // (marker). Deviation: the Incubation countdown entity, premature Mirage Fizzle Kid summons and the
  // Respite-by-the-Waters attack-count advance are not modelled.
  'Cyclonic Swarm Mother': {
    abilities: [
      { id: 'swarm_spurn', name: 'Spurn the Abyssal Umbra', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'swarm_weeping', name: 'Weeping Upon the Shore', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Quantum' }] },
      { id: 'swarm_rain', name: 'Rain Is Born to Fall', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.2, elem: 'Quantum' }] },
      { id: 'swarm_gestation', name: 'Gestation of Tempest', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'swarm_frenzy', name: 'Breeding Frenzy', mods: [], turns: Infinity } }] },
    ],
    // T1 Spurn the Abyssal Umbra -> Weeping Upon the Shore; T2 Spurn -> Gestation of Tempest
    // (+ Hatch); once Oceanic Quickening is active: Rain Is Born to Fall.
    ai: new PrefixPatternAI(['swarm_spurn', 'swarm_weeping', 'swarm_spurn', 'swarm_gestation'], ['swarm_rain']),
  },
  // Black Tide's Champion (Elite, Physical): Dreadtide blast 350%/300%; Cast Marble single 400%;
  // Fatal Clash enters the "Duel" state (marker). Deviation: the Duel progress bar / Morale / Honor
  // and the Fated End Corrosion cycle (with Spirit Breaker) are not modelled.
  "Black Tide's Champion": {
    abilities: [
      { id: 'champion_dreadtide', name: 'Dreadtide', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.5, adjMult: 3.0, elem: 'Physical' }] },
      { id: 'champion_marble', name: 'Cast Marble', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Physical' }] },
      { id: 'champion_clash', name: 'Fatal Clash', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'champion_duel', name: 'Duel', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['champion_clash', 'champion_dreadtide', 'champion_marble']),
  },

  // ---- Batch 23 — elite rank, part 3 (DoT casters / charge / War-Armor / composite) -----------
  // "Present Inebriated in Revelry" (Elite, Wind): each skill inflicts ONE of two stackable DoTs —
  // Carousal of Wantonness (Wind) or Carousal of Revelry (Lightning) — modelled as `oneOf` between
  // Wind Shear and Shock. Precious Blood Shed For You single; Feast That Is Set For You all targets;
  // A Cup Runneth Over For You charges then releases. Deviation: the released "Wash Away All Sins For
  // You" and the lock-on of DoT-afflicted characters are not modelled (only the DoT infliction).
  '"Present Inebriated in Revelry"': {
    abilities: [
      { id: 'present_blood', name: 'Precious Blood Shed For You', targetRule: 'single', effects: [{ op: 'oneOf', effects: [
        { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 2, chance: 1.0 },
        { op: 'dot', kind: 'Shock', mult: 1.0, turns: 2, chance: 1.0 },
      ] }] },
      { id: 'present_feast', name: 'Feast That Is Set For You', targetRule: 'aoe', effects: [{ op: 'oneOf', effects: [
        { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 2, chance: 1.0 },
        { op: 'dot', kind: 'Shock', mult: 1.0, turns: 2, chance: 1.0 },
      ] }] },
      { id: 'present_cup', name: 'A Cup Runneth Over For You', targetRule: 'aoe', effects: [
        { op: 'oneOf', effects: [
          { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 2, chance: 1.0 },
          { op: 'dot', kind: 'Shock', mult: 1.0, turns: 2, chance: 1.0 },
        ] },
        { op: 'oneOf', effects: [
          { op: 'dot', kind: 'WindShear', mult: 1.0, turns: 2, chance: 1.0 },
          { op: 'dot', kind: 'Shock', mult: 1.0, turns: 2, chance: 1.0 },
        ] },
        { op: 'buff', to: 'self', buff: { id: 'present_overflow', name: 'Overflowing Bliss', mods: [], turns: Infinity } },
      ] },
      { id: 'present_wash', name: 'Wash Away All Sins For You', targetRule: 'self', effects: [] },
    ],
    // Odd: feast (1 stack all) + cup (2 stacks all, Overflowing Bliss). Even: wash (trigger 100% + dispel) + blood (1 stack single).
    ai: new PatternAI(['present_feast', 'present_cup', 'present_wash', 'present_blood']),
    passive: {
      onBreak(sim, self) { sim.removeBuff(self, 'present_overflow') },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'present_wash') return
        for (const target of sim.allies('ally')) {
          if (target.kind !== 'char' || target.dead || !target.dots.length) continue
          for (const dot of [...target.dots]) sim.triggerDot(target, dot, { activator: self, frac: 1.0, label: 'Wash Away All Sins For You' })
          target.dots.length = 0
          sim.log(`${target.name}: DoTs dispelled by Wash Away All Sins For You`)
        }
      },
    },
  },
  // "Tomorrow in Harmonious Chords" (Elite, Imaginary): All Is Bright single 300%; All Is Calm
  // inflicts Alien Dream; Redeeming Grace single 420%; Holy Night charges then releases Sleep In
  // Heavenly Peace (absent → authored AoE Imaginary 300%).
  '"Tomorrow in Harmonious Chords"': {
    abilities: [
      { id: 'chords_bright', name: 'All Is Bright', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'chords_calm', name: 'All Is Calm', targetRule: 'single', effects: [{ op: 'alienDream', chance: 1.2, healPct: 0.35, vuln: 0.5 }] },
      { id: 'chords_grace', name: 'Redeeming Grace', targetRule: 'single', effects: [{ op: 'attack', mult: 4.2, elem: 'Imaginary' }] },
      { id: 'chords_holynight', name: 'Holy Night', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', buff: { id: 'chords_holy_night', name: 'Holy Night', mods: [], turns: Infinity } },
      ] },
      { id: 'chords_sleep', name: 'Sleep In Heavenly Peace', targetRule: 'aoe', effects: [{ op: 'alienDream', chance: 0.5, healPct: 0.35, vuln: 0.5 }] },
    ],
    // T1: Bright -> Calm (Alien Dream 1). T2: Grace -> Holy Night. T3: Sleep (Alien Dream all) -> Bright.
    ai: new PatternAI(['chords_bright', 'chords_calm', 'chords_grace', 'chords_holynight', 'chords_sleep', 'chords_bright']),
    passive: {
      onBreak(sim, self) {
        sim.removeBuff(self, 'chords_holy_night')
        sim.removeBuff(self, 'chords_alien_atk')
        sim.rt(self).patternIndex = 0
      },
      onAfterAttack(sim, self) {
        const dreamers = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'alien_dream')).length
        sim.removeBuff(self, 'chords_alien_atk')
        if (dreamers > 0) sim.addBuff(self, { id: 'chords_alien_atk', name: 'Silent Night', mods: [{ stat: 'atkPct', value: 0.30 * dreamers }], turns: Infinity, sourceId: self.id })
      },
    },
  },
  // Black Tide's Corroded Daemon (Elite, Physical): Shredding Landslide single 300%; Filth Eater
  // absorbs Corrosion (modelled as a Filth marker buff); Depravation charges then releases Torrential
  // Surge (absent → authored AoE Physical 300%). Deviation: the Corrosion HP-conversion economy and
  // the Filth→Depravation (3-stack) trigger are not modelled.
  "Black Tide's Corroded Daemon": {
    abilities: [
      { id: 'daemon_landslide', name: 'Shredding Landslide', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'daemon_filtheater', name: 'Filth Eater', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'daemon_filth', name: 'Filth', mods: [], turns: Infinity, maxStacks: 3 } }] },
      { id: 'daemon_depravation', name: 'Depravation', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['daemon_depravation', 'daemon_landslide', 'daemon_filtheater']),
  },
  // Corrupting Shadowfiend: Torrential Rotbringer (Elite, Physical): Shredding Landslide single
  // (authored 300% — the "higher target HP, higher DMG" scaling is not modelled); Heartmarrow
  // Corrosion applies "Overloadable" (modelled as a self marker). Deviation: the HP-Overload /
  // Overload Settlement sub-battle, Absorb Impurity and the Black Tide Creature summon are omitted.
  'Corrupting Shadowfiend: Torrential Rotbringer': {
    abilities: [
      { id: 'rot_landslide', name: 'Shredding Landslide', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'rot_corrosion', name: 'Heartmarrow Corrosion', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'rot_overload', name: 'Overloadable', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['rot_corrosion', 'rot_landslide']),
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
        { op: 'summon', names: ['Mara-Struck Soldier'], count: 2 },
      ] },
    ],
    // T1 Thunder-Shock -> Mara-Summon (10% Max HP, 2 Mara-Struck Soldiers). T2 Thunder-Shock -> Thudding Calamity.
    ai: new PatternAI(['shifter_thunder', 'shifter_marasummon', 'shifter_thunder', 'shifter_calamity', 'shifter_bolts']),
    // Mara-Summon's HP cost + Vigor Draining: hits restore 2.5% Max HP while Mara allies are alive.
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'shifter_marasummon') {
          sim.hpChange(self, -Math.round(self.maxHp * 0.10), 'cost')
          return
        }
        const mara = sim.units().some(u => u.side === self.side && !u.dead && u.id !== self.id && /Mara/i.test(u.name))
        if (mara) sim.heal(self, self.maxHp * 0.025, self)
      },
    },
  },
  // Dreamjolt Troupe's Beyond Overcooked (Elite, Fire): Ladle Swirl single 320%; Tornado Toss blast
  // 280%/220%; Ignite Stove charges then releases Flaming Stir-Fry (absent → authored AoE Fire 300%).
  // Deviation: the Stove Heating stack economy and Kitchen Mishap / Flame-Forged Feast / Inferno
  // Stove talents are not modelled.
  "Dreamjolt Troupe's Beyond Overcooked": {
    abilities: [
      { id: 'cooked_ladle', name: 'Ladle Swirl', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Fire' }] },
      { id: 'cooked_tornado', name: 'Tornado Toss', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.2, elem: 'Fire' }] },
      { id: 'cooked_flame', name: 'Flaming Stir-Fry', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 6.2, elem: 'Fire' }] },
    ],
    // Low Heat: T1 Ladle->Tornado, T2 Tornado->Ladle. High Heat (6 hits taken): Flaming Stir-Fry then return to Low Heat.
    ai: {
      choose(sim, actor, rt, behavior) {
        const high = sim.hasBuff(actor, 'cooked_high_heat')
        const seq = high ? ['cooked_flame'] : ['cooked_ladle', 'cooked_tornado', 'cooked_tornado', 'cooked_ladle']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onHitTaken(sim, self) {
        const heat = self.buffs.find(b => b.id === 'cooked_heat')
        const stacks = ((heat?.stacks as number) ?? 0) + 1
        if (heat) heat.stacks = Math.min(6, stacks)
        else sim.addBuff(self, { id: 'cooked_heat', name: 'Stove Heating', mods: [], turns: Infinity, stacks: 1, maxStacks: 6, sourceId: self.id })
        if (stacks < 6) return
        sim.removeBuff(self, 'cooked_heat')
        if (sim.hasBuff(self, 'cooked_high_heat')) {
          // 6 more hits in High Heat -> Kitchen Mishap, return to Low Heat.
          sim.hit(self, self, { type: 'basic', elem: 'Fire', flat: Math.round(self.maxHp * 0.30), canCrit: false, toughDmg: 0, label: 'Kitchen Mishap' })
          for (const a of sim.allies(self.side)) {
            if (a.dead || a.id === self.id) continue
            sim.hit(self, a, { type: 'basic', elem: 'Fire', flat: Math.round(a.maxHp * 0.05), canCrit: false, toughDmg: 0, label: 'Kitchen Mishap' })
          }
          sim.addBuff(self, { id: 'cooked_kitchen_def', name: 'Kitchen Mishap', mods: [{ stat: 'defPct', value: -0.50 }], turns: 1, sourceId: self.id })
          sim.removeBuff(self, 'cooked_high_heat')
          sim.log(`${self.name}: Kitchen Mishap -> exits High Heat`)
          return
        }
        // 6 hits in Low Heat -> enter High Heat, reset AV to initial value.
        sim.addBuff(self, { id: 'cooked_high_heat', name: 'High Heat', mods: [], turns: Infinity, sourceId: self.id })
        sim.rt(self).patternIndex = 0
        self.av = sim.baseAv(self)
        sim.log(`${self.name}: enters High Heat (AV reset)`)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'cooked_flame') sim.removeBuff(self, 'cooked_high_heat')
        for (const t of _targets) {
          if (t.dead || t.side !== 'ally') continue
          sim.applyDebuff(self, t, 0.5, () => sim.addBuff(t, {
            id: 'cooked_slow', name: 'Slow', mods: [{ stat: 'spdDown', value: 0.20 }], turns: 2, debuff: true, sourceId: self.id,
          } as never), 'Slow', 'Control')
        }
      },
      onBreak(sim, self) { sim.removeBuff(self, 'cooked_high_heat'); sim.removeBuff(self, 'cooked_heat') },
    },
  },
  // Dreamjolt Troupe's Sweet Gorilla (Elite, Ice): Limited Free Drinks single 380%; Celebration
  // Fountain charges then releases Unlimited Free Drinks (absent → authored single Ice 400%).
  // Deviation: SoulGlad Party (summon Bubble Hounds ×2), the Toughness Protection guard, and the
  // shield-conditional self-DMG / self-DEF-down rider are not modelled.
  "Dreamjolt Troupe's Sweet Gorilla": {
    abilities: [
      { id: 'gorilla_drinks', name: 'Limited Free Drinks', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Ice' }] },
      { id: 'gorilla_party', name: 'SoulGlad Party', targetRule: 'self', effects: [
        { op: 'summon', names: ["Dreamjolt Troupe's Bubble Hound"], count: 2 },
      ] },
      { id: 'gorilla_fountain', name: 'Celebration Fountain', targetRule: 'self', effects: [
        { op: 'buff', to: 'self', toughnessImmune: true, buff: { id: 'gorilla_toughness_guard', name: 'Toughness Protection', mods: [], turns: 2 } },
      ] },
      { id: 'gorilla_unlimited', name: 'Unlimited Free Drinks', targetRule: 'random', effects: [
        { op: 'bounce', mult: 3.8, hits: 4, elem: 'Ice' },
      ] },
    ],
    // T1 Limited Free Drinks -> SoulGlad Party; T2 Limited Free Drinks -> Celebration Fountain;
    // T3 Unlimited Free Drinks (4-hit random Ice).
    ai: new PatternAI(['gorilla_drinks', 'gorilla_party', 'gorilla_drinks', 'gorilla_fountain', 'gorilla_unlimited']),
  },
  // Bug mode: "Limitless Free Drinks" freezes targets WITHOUT a Shield (50% base chance, 100% ATK
  // delayed DMG, 1 turn); Celebration Fountain also carries Toughness Protection; SoulGlad Party
  // summons 2 Bubble Hounds. The shield-conditional self-DMG / DEF-down rider is not modelled.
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
      { id: 'gorillaB_frenzied', name: 'Frenzied Free Drinks', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Ice' }] },
    ],
    ai: new PatternAI(['gorillaB_drinks', 'gorillaB_party', 'gorillaB_drinks', 'gorillaB_fountain', 'gorillaB_unlimited', 'gorillaB_fountain', 'gorillaB_frenzied']),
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
    ],
    // T1 Through the Darkness -> Heralding the Dawn; T2 Light the Future (Charge ends the turn);
    // T3 release Light the Future (lock-on) -> Praise Aquila.
    ai: new PatternAI(['leo_darkness', 'leo_dawn', 'leo_future', 'leo_praise']),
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
  // Elegy Siren: Insatiable Leviathan (Elite, Ice): Intoxicating Corruption blast; Honeyed Brew
  // Sprinkled Like Stars AoE + DEF/RES down (modelled as `defRed`; all-type RES down has no generic
  // key → deviation); Psychedelic Elegy single (authored 250%); Heed The Ocean's Gift self marker.
  // Deviation: Phantom Illusion (Departed character + substitute Hallucinogenic Mermaid summon),
  // Revel in Destruction (Glacial Erosion DoT on hit) and Respite By The Waters auto-cast are omitted.
  'Elegy Siren: Insatiable Leviathan': {
    abilities: [
      { id: 'leviathan_corruption', name: 'Intoxicating Corruption', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.5, elem: 'Ice' }] },
      { id: 'leviathan_brew', name: 'Honeyed Brew Sprinkled Like Stars', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }, { op: 'debuff', chance: 1.0, buff: { id: 'leviathan_defdown', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.20 }], turns: 2 } }] },
      { id: 'leviathan_elegy', name: 'Psychedelic Elegy', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Ice' }] },
      { id: 'leviathan_gift', name: "Heed The Ocean's Gift", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'leviathan_dance', name: 'Yearning for a Shared Dance', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['leviathan_brew', 'leviathan_corruption', 'leviathan_elegy', 'leviathan_gift']),
  },
  // Furiae Praetor (Elite, Imaginary): From Skyveil to Dawn / From Dawn to Skyveil sweep 3
  // consecutive targets (authored as blast) 280%; Resembling Furious Lion charges then releases
  // Drowned in the Crimson Sea (absent → authored AoE Imaginary 300%). War Armor (Polis Protector)
  // → §57 passive, 6 stacks. Deviation: Rise from the Grave (summon Furiae Warrior ×2) and the
  // sweep left/right direction are not modelled.
  'Furiae Praetor': {
    abilities: [
      { id: 'praetor_skyveil', name: 'From Skyveil to Dawn', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.8, elem: 'Imaginary' }] },
      { id: 'praetor_dawn', name: 'From Dawn to Skyveil', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.8, elem: 'Imaginary' }] },
      { id: 'praetor_lion', name: 'Resembling Furious Lion', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'praetor_grave', name: 'Rise from the Grave', targetRule: 'self', cooldown: 3, effects: [
        { op: 'summon', names: ['Furiae Warrior'], count: 2 },
      ] },
    ],
    ai: new PatternAI(['praetor_grave', 'praetor_lion', 'praetor_skyveil', 'praetor_dawn']),
    passive: warArmor({ stacks: 6, shatterPct: 0.15, delayPct: 0.20, brokenPct: 0.03 }),
  },
  // God-Devourer Offspring (Elite, Fire): Rite of Gorging single 200% + DEF down (authored 20%×1t);
  // Feast of the Living Offering inflicts Devour (modelled as `inHeal` −50% + `atkPct` −30% — the ATK
  // "steal" and Max-Restorable-HP reduction are authored approximations); Banquet of Beasts AoE 240%.
  // Deviation: Rite of Expiation and Sacred Regurgitation (returning the stolen ATK / dispel cycle)
  // are not modelled.
  'God-Devourer Offspring': {
    abilities: [
      { id: 'god_gorging', name: 'Rite of Gorging', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Fire' }, { op: 'debuff', chance: 0.8, buff: { id: 'god_defdown', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.20 }], turns: 1 } }] },
      { id: 'god_feast', name: 'Feast of the Living Offering', targetRule: 'single', effects: [{ op: 'debuff', chance: 1.0, buff: { id: 'god_devour', name: 'Devour', mods: [{ stat: 'inHeal', value: -0.50 }, { stat: 'atkPct', value: -0.30 }], turns: 3 } }] },
      { id: 'god_banquet', name: 'Banquet of Beasts', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.4, elem: 'Fire' }] },
    ],
    // Non-full: Rite of Gorging -> Feast of the Living Offering (Devour + enter Full).
    // Full: Rite of Gorging -> Banquet of Beasts. Full ends after 6 hits taken or Weakness Break;
    // last attacker gains ATK buff (50% of Devoured target's base ATK, cap 500, 3 turns).
    ai: {
      choose(sim, actor, rt, behavior) {
        const full = sim.hasBuff(actor, 'god_full')
        const seq = full ? ['god_gorging', 'god_banquet'] : ['god_gorging', 'god_feast']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'god_feast') return
        sim.addBuff(self, { id: 'god_full', name: 'Full', mods: [], turns: Infinity, sourceId: self.id })
        sim.rt(self).godHits = 0
      },
      onHitTaken(sim, self, attacker) {
        if (!sim.hasBuff(self, 'god_full')) return
        const n = ((sim.rt(self).godHits as number) ?? 0) + 1
        sim.rt(self).godHits = n
        if (n >= 6) {
          sim.removeBuff(self, 'god_full')
          sim.rt(self).godHits = 0
          for (const a of sim.allies('ally')) sim.removeBuff(a, 'god_devour')
          if (attacker && attacker.side === 'ally' && !attacker.dead) {
            const val = Math.min(500, Math.round(attacker.base.atk * 0.5))
            sim.addBuff(attacker, { id: 'god_full_reward', name: 'Devour Released', mods: [{ stat: 'atkFlat', value: val }], turns: 3, sourceId: self.id })
          }
        }
      },
      onBreak(sim, self) {
        if (!sim.hasBuff(self, 'god_full')) return
        sim.removeBuff(self, 'god_full')
        sim.rt(self).godHits = 0
        for (const a of sim.allies('ally')) sim.removeBuff(a, 'god_devour')
      },
    },
  },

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
    ],
    ai: new PatternAI(['gguard_might', 'gguard_lion', 'gguard_skyveil', 'gguard_dawn']),
  },
  // Howling Casket (Elite, Physical): Bionic Claws single 320%; Thunderous Roar blast 260%/180%;
  // Moon Rage Mimicry enters Moon Rage (the §57 `moonRage` passive, threshold lowered to 4 — canon
  // "decreases Bloodlust needed by 2"); Lupitoxin Synthesis AoE + Terror Grip, gated behind Moon
  // Rage. Terror Grip is a delayed control (Terrified on the second turn, dispelled by attacking
  // the caster); mimicry enters the shared state with its 60-SPD countdown (raw notes).
  'Howling Casket': {
    abilities: [
      { id: 'casket_claws', name: 'Bionic Claws', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Physical' }] },
      { id: 'casket_roar', name: 'Thunderous Roar', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.6, adjMult: 1.8, elem: 'Physical' }] },
      { id: 'casket_mimicry', name: 'Moon Rage Mimicry', targetRule: 'self', require: { noBuff: MOON_RAGE }, effects: [] },
      { id: 'casket_lupitoxin', name: 'Lupitoxin Synthesis', targetRule: 'aoe', require: { buff: MOON_RAGE }, effects: [{ op: 'aoe', mult: 1.2, elem: 'Physical' }, { op: 'debuff', chance: 1.0, buff: { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2 } }] },
    ],
    // Normal: Bionic Claws -> Thunderous Roar. Moon Rage: Lupitoxin Synthesis -> Thunderous Roar.
    ai: {
      choose(sim, actor, rt, behavior) {
        const rage = sim.hasBuff(actor, MOON_RAGE)
        const seq = rage ? ['casket_lupitoxin', 'casket_roar'] : ['casket_claws', 'casket_roar']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      ...moonRage({ threshold: 6, countdownSpd: 60 }),
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'casket_mimicry') enterMoonRage(sim, self, { countdownSpd: 60 })
      },
    },
  },
  // Ichor Memosprite: Winged Serpent (Elite, Imaginary): Hemotort Whip single 350%; Hemotort Spew
  // blast 300%/250%; Menacing Warning charges then releases Hemotort Vortex (absent → authored AoE
  // Imaginary 200%). Deviation: the Whirl stack economy and the Corkscrew Charge reaction (Torque
  // Counter while Whirl > 0) plus the 50% post-charge delay are not modelled.
  'Ichor Memosprite: Winged Serpent': {
    abilities: [
      { id: 'serpent_whip', name: 'Hemotort Whip', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'serpent_spew', name: 'Hemotort Spew', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.5, elem: 'Imaginary' }] },
      { id: 'serpent_warning', name: 'Menacing Warning', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['serpent_warning', 'serpent_whip', 'serpent_spew']),
  },
  // Joy Ascendant (Elite, Wind): Rapturous Exhalation single Wind 350% (authored); Jubilation bounce
  // Wind ×4 (authored 200% per bounce); Blossoming Smile charges then releases Euphoric Spiral
  // (absent → authored AoE Wind 300%). Deviation: the split/clone fan-out, the simultaneous Jubilation
  // and Paramount Bliss (marker) are not modelled.
  'Joy Ascendant': {
    abilities: [
      { id: 'joy_exhalation', name: 'Rapturous Exhalation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Wind' }] },
      { id: 'joy_jubilation', name: 'Jubilation', targetRule: 'random', effects: [{ op: 'bounce', mult: 2.0, hits: 4, elem: 'Wind' }] },
      { id: 'joy_smile', name: 'Blossoming Smile', targetRule: 'self', cast: 1, effects: [] },
      { id: 'joy_euphoric', name: 'Euphoric Spiral', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Wind' }] },
    ],
    // T1 Rapturous Exhalation -> Jubilation; T2 Jubilation -> Blossoming Smile (charge);
    // T3 release -> Euphoric Spiral -> Rapturous Exhalation.
    ai: new PatternAI(['joy_exhalation', 'joy_jubilation', 'joy_jubilation', 'joy_smile', 'joy_euphoric', 'joy_exhalation']),
  },
  // Lady of Crashing Waves (Elite, Ice): Intoxicating Corruption blast 250%/150%; Honeyed Brew
  // Sprinkled Like Stars AoE 200% + DEF/RES down (modelled as `defRed`; all-type RES down has no
  // generic key → deviation); Heed The Ocean's Gift enters "Yearning for a Shared Dance" and
  // starts "Revel in Destruction" for the pack (80-SPD countdown). Deviation: Melody of Invitation
  // (summon Servant of Tides ×2) and Respite By The Waters (attack-count action-advance) are omitted.
  'Lady of Crashing Waves': {
    abilities: [
      { id: 'lady_corruption', name: 'Intoxicating Corruption', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.5, elem: 'Ice' }] },
      { id: 'lady_brew', name: 'Honeyed Brew Sprinkled Like Stars', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Ice' }, { op: 'debuff', chance: 1.0, buff: { id: 'lady_inebriated', name: 'Inebriated Daze', mods: [{ stat: 'defRed', value: 0.20 }], turns: 2 } }] },
      { id: 'lady_gift', name: "Heed The Ocean's Gift", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'lady_dance', name: 'Yearning for a Shared Dance', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['lady_brew', 'lady_corruption', 'lady_gift']),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'lady_gift') applyRevel(sim, self)
      },
    },
  },
  // Moonlit Pegasus (Elite, Quantum): Creating Moonlight single 300%; Triple Waning Moon sweeps 3
  // consecutive targets (authored as blast) 260% + Oronyx's Mark (marker); Double Waxing Moon charges
  // and locks on then releases Sixfold Plenilune (absent → authored AoE Quantum 300%). Deviation: the
  // Oronyx/Aquila mark combo (True DMG + Entanglement), the lock-on-2 and the sweep direction.
  'Moonlit Pegasus': {
    abilities: [
      { id: 'pegasus_moonlight', name: 'Creating Moonlight', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
      { id: 'pegasus_waning', name: 'Triple Waning Moon', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.6, adjMult: 2.6, elem: 'Quantum' }, { op: 'debuff', chance: 1.0, buff: { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2 } }] },
      { id: 'pegasus_waxing', name: 'Double Waxing Moon', targetRule: 'self', cast: 1, effects: [{ op: 'lockon' }] },
      { id: 'pegasus_plenilune', name: 'Sixfold Plenilune', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Quantum' }, { op: 'debuff', chance: 1.0, buff: { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2 } }] },
    ],
    // T1 Creating Moonlight -> Double Waxing Moon (charge, locks 2); T2 release -> Sixfold Plenilune;
    // T3 Creating Moonlight -> Triple Waning Moon.
    ai: new PatternAI(['pegasus_moonlight', 'pegasus_waxing', 'pegasus_plenilune', 'pegasus_moonlight', 'pegasus_waning']),
    passive: {
      // Oronyx's Mark: second application triggers Quantum DMG + Entanglement.
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'pegasus_waning' && ability?.id !== 'pegasus_plenilune') return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally') continue
          const mark = t.buffs.find(b => b.id === 'pegasus_oronyx_mark')
          const stacks = (mark?.stacks ?? 1) + (mark ? 1 : 0)
          if (stacks >= 2) {
            sim.removeBuff(t, 'pegasus_oronyx_mark')
            sim.hit(self, t, { type: 'skill', mult: 1.0, elem: 'Quantum', label: "Oronyx's Mark" })
            if (!t.dead) { sim.applyOrRefreshDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: 0, sourceUnit: self, stackAdd: 1, stackCap: 5, turnsMode: 'replace' }); sim.delay(t, 0.2) }
          } else if (!mark) {
            sim.addBuff(t, { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: self.id })
          }
        }
      },
    },
  },
  // Noontide Gryphon (Elite, Fire): Through the Darkness single 300%; Heralding the Dawn sweeps 3
  // consecutive targets (authored as blast) 260% + Aquila's Mark (marker); Light the Future charges +
  // locks on then releases Praise Aquila (absent → authored AoE Fire 300%). On spawn its action is
  // advanced 50% (canon). Deviation: the mark combo, the Meteoric Eagle summon and sweep direction.
  'Noontide Gryphon': {
    abilities: [
      { id: 'gryphon_darkness', name: 'Through the Darkness', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }] },
      { id: 'gryphon_dawn', name: 'Heralding the Dawn', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.6, adjMult: 2.6, elem: 'Fire' }, { op: 'debuff', chance: 1.0, buff: { id: 'gryphon_aquila', name: "Aquila's Mark", mods: [], turns: 2 } }] },
      { id: 'gryphon_future', name: 'Light the Future', targetRule: 'aoe', cast: 1, effects: [{ op: 'lockon' }] },
      { id: 'gryphon_praise', name: 'Praise Aquila', targetRule: 'blast', effects: [
        { op: 'blast', mult: 4.0, adjMult: 3.0, elem: 'Fire' },
        { op: 'debuff', chance: 1.0, buff: { id: 'gryphon_aquila', name: "Aquila's Mark", mods: [], turns: 2 } },
      ] },
    ],
    // T1 Through the Darkness -> Heralding the Dawn; T2 Light the Future (Charge ends the turn);
    // T3 release Light the Future (lock-on) -> Praise Aquila (400% / 300% + Aquila's Mark).
    ai: new PatternAI(['gryphon_darkness', 'gryphon_dawn', 'gryphon_future', 'gryphon_praise']),
    passive: { onSpawn(sim, self) { sim.advance(self, 0.5) } },
  },
  // Rocking Rebel (Elite, Imaginary): Sweep the Left! / Sweep the Right! sweep 3 consecutive targets
  // (authored as blast) 280%; Performance Rehearsal charges then releases Time to Rock! (absent →
  // authored AoE Imaginary 300%); Get Hyped! raises the SPD of its allies (except itself). Deviation:
  // the Charging exclusivity, Aha Instant / Punchline / Frenzied Rendition / Revelry are not modelled.
  'Rocking Rebel': {
    abilities: [
      { id: 'rebel_left', name: 'Sweep the Left!', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.8, elem: 'Imaginary' }] },
      { id: 'rebel_right', name: 'Sweep the Right!', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.8, adjMult: 2.8, elem: 'Imaginary' }] },
      { id: 'rebel_rehearsal', name: 'Performance Rehearsal', targetRule: 'self', cast: 1, effects: [] },
      { id: 'rebel_rock', name: 'Time to Rock!', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }] },
      { id: 'rebel_hype', name: 'Get Hyped!', targetRule: 'self', effects: [{ op: 'buff', to: 'alliesOther', buff: { id: 'rebel_hype', name: 'Get Hyped!', mods: [{ stat: 'spdPct', value: 0.50 }], turns: 2 } }] },
    ],
    // T1 Sweep the Right! -> Performance Rehearsal (charge); T2 release -> Time to Rock!;
    // T3 Sweep the Left! -> Get Hyped!.
    ai: new PatternAI(['rebel_right', 'rebel_rehearsal', 'rebel_rock', 'rebel_left', 'rebel_hype']),
  },
  // Sanerot Hearteater (Elite, composite): hsr-data carries only the Talents "Seance" (Nebula
  // Devourer / Planeshred Claws / Worldpurge Tail / Hellcharred Shadow General share HP) and
  // "Synchronization" (their Weakness Break reduces Sanerot's Toughness). No attack skills. The
  // shared-HP composite is not modelled → a self marker keeps the unit resolvable. Deviation: the
  // entire shared-HP / Toughness-sync multi-body encounter.
  'Sanerot Hearteater': {
    abilities: [
      { id: 'sanerot_seance', name: 'Seance', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'sanerot_seance', name: 'Seance', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['sanerot_seance']),
  },
  // Synergy Duo: Bloodbound Dark Duelist (Elite, Physical): Dreadtide AoE 350%; Cast Marble single
  // 400%; Desperate Deathmatch enters the "split battlefield" state (marker). Deviation: the split
  // battlefields, Blood-Sworn Alliance (summon Black Tide Creature), Fated End Corrosion and
  // Indomitable Battle (knockdown → Repose → revive) are not modelled.
  'Synergy Duo: Bloodbound Dark Duelist': {
    abilities: [
      { id: 'duelist_dreadtide', name: 'Dreadtide', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Physical' }] },
      { id: 'duelist_marble', name: 'Cast Marble', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Physical' }] },
      { id: 'duelist_deathmatch', name: 'Desperate Deathmatch', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'duelist_split', name: 'Desperate Deathmatch', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['duelist_deathmatch', 'duelist_dreadtide', 'duelist_marble']),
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
    ],
    ai: new PatternAI(['guard_lion', 'guard_skyveil']),
    passive: warArmor(),
  },

  // ── Batch 25 — bosses ───────────────────────────────────────────────────────────────────────
  // "Harmonious Choir" The Great Septimus (Boss, Imaginary): Grazioso single 300%; Maestoso AoE
  // 400%; Vaneggiando applies Alien Dream (impair); Accelerando charges then releases Volteggiando
  // (absent → authored AoE Imaginary 400%). Deviation: the 4 Echoes of Faded Dreams summons and
  // their DMG redistribution + break-delay, the phase machine (Accrescendo/Tempestoso, Allargando
  // shield, "Im Anfang war das Wort", the Embryo of Philosophy Sunday body) are not modelled.
  '"Harmonious Choir" The Great Septimus': {
    abilities: [
      { id: 'septimus_grazioso', name: 'Grazioso', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'septimus_maestoso', name: 'Maestoso', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'septimus_vaneggiando', name: 'Vaneggiando', targetRule: 'single', effects: [{ op: 'alienDream', chance: 2.0, healPct: 0.05, vuln: 0.5 }] },
      { id: 'septimus_accelerando', name: 'Accelerando', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['septimus_accelerando', 'septimus_maestoso', 'septimus_grazioso', 'septimus_vaneggiando']),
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
    ],
    ai: new PatternAI(['sparxi_beat', 'sparxi_net', 'sparxi_promo', 'sparxi_mic']),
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
    ai: new PatternAI(['deer_pedicel_wintry', 'deer_bleat', 'deer_pedicel_marple', 'deer_caress', 'deer_outrage', 'deer_pedicel_blooms', 'deer_sheath', 'deer_engender', 'deer_retaliation', 'deer_pedicel_fruits', 'deer_lastspring', 'deer_crude', 'deer_mellow', 'deer_flamboyant', 'deer_rebirth']),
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
      { id: 'pompom_sterilize', name: 'High-Temp Sterilization Mode', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'steam_wash', name: 'Steam Wash', mods: [{ stat: 'dmgAll', value: 0.30 }, { stat: 'mitigation', value: 0.30 }], turns: Infinity } }] },
      { id: 'pompom_foam', name: 'Potent Foam Soap', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 1.5, elem: 'Quantum' },
        { op: 'debuff', chance: 1.0, buff: { id: 'work_is_bliss', name: 'Work Is Bliss!', mods: [], turns: 2 } },
      ] },
      { id: 'pompom_duty', name: 'Duty Prep in Progress...', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['pompom_duty', 'pompom_sterilize', 'pompom_cleanse', 'pompom_shears', 'pompom_foam']),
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
    ],
    ai: new PatternAI(['mistral_wrath', 'mistral_chill', 'mistral_reverb', 'mistral_titfortat']),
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
    ],
    ai: new PatternAI(['mother_resolve', 'mother_harbinger', 'mother_prelude']),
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
      { id: 'anticreator_resist', name: 'Resist and Destroy', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.5, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['anticreator_cast', 'anticreator_weave', 'anticreator_yield', 'anticreator_mire', 'anticreator_resist']),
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
      { id: 'arbiter_saw', name: 'Hemotort Saw', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Imaginary' }] },
      { id: 'arbiter_clamps', name: 'Hemotort Clamps', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'arbiter_glower', name: 'Hemotort Glower', targetRule: 'self', effects: [
        { op: 'lockon' },
        { op: 'buff', to: 'self', buff: { id: 'arbiter_glower', name: 'Hemotort Glower', mods: [{ stat: 'spdPct', value: 0.50 }], turns: 3 } },
      ] },
      { id: 'arbiter_culprit', name: 'Name the Culprit', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['arbiter_culprit', 'arbiter_glower', 'arbiter_teethgrind', 'arbiter_saw', 'arbiter_clamps']),
    passive: { onSpawn(sim, self) { sim.addBuff(self, { id: 'arbiter_enhanced_defense', name: 'Enhance Defense', mods: [{ stat: 'defPct', value: 1.5 }], turns: Infinity, sourceId: self.id }) } },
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
      { id: 'argenti_beauty', name: "So Cometh Beauty's Knight", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.4, elem: 'Physical' }] },
      { id: 'argenti_soulfreed', name: 'Imbue Soulfreed', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'argenti_soulfreed_cast', name: 'Soulfreed Rite', mods: [], turns: 1 } }] },
      // Spear & Shield: summons 2 random statues.
      { id: 'argenti_spear_shield', name: 'Spear & Shield', targetRule: 'self', cooldown: 2, effects: [
        { op: 'summon', names: ['"Speartip"', '"The Shield"', '"The Honored"'], count: 2 },
      ] },
    ],
    // T1 Spear&Shield(2) -> Piety. T2 Soulfreed -> Beauty(AoE). T3 Piety -> Devotion.
    ai: new PatternAI(['argenti_spear_shield', 'argenti_piety', 'argenti_soulfreed', 'argenti_beauty', 'argenti_piety', 'argenti_devotion']),
    passive: {
      onSpawn(sim, self) { sim.rt(self).argentiStatues = new Set<string>() },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'argenti_soulfreed') return
        const candidates = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id)
        const pick = candidates[Math.floor(sim.rng() * Math.max(1, candidates.length))]
        if (pick) sim.addBuff(pick, { id: 'soulfreed', name: 'Soulfreed', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: 3, sourceId: self.id })
        sim.log(`${self.name} imbues Soulfreed`)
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
  // Argenti (Complete): Complete-mode coefficients (Piety 500%, Imbue Devotion 440%/220%,
  // So Cometh Beauty's Knight 220% / 330% Soulfreed), Martyrdom of Grandiosity (+12% DMG per
  // Hymn use, authored on every attack), Knights summons 4 Speartips and heals statues to full.
  'Argenti (Complete)': {
    abilities: [
      { id: 'argenti_c_piety', name: 'Piety', targetRule: 'single', aiPriority: 0, effects: [{ op: 'attack', mult: 5.0, elem: 'Physical' }] },
      { id: 'argenti_c_devotion', name: 'Imbue Devotion', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.4, adjMult: 2.2, elem: 'Physical' }] },
      { id: 'argenti_c_beauty_soul', name: "So Cometh Beauty's Knight", targetRule: 'aoe', require: { buff: 'soulfreed' }, aiPriority: 2, effects: [{ op: 'aoe', mult: 3.3, elem: 'Physical' }] },
      { id: 'argenti_c_beauty', name: "So Cometh Beauty's Knight", targetRule: 'aoe', aiPriority: 0, effects: [{ op: 'aoe', mult: 2.2, elem: 'Physical' }] },
      { id: 'argenti_c_spear_shield', name: 'Spear & Shield', targetRule: 'self', cooldown: 2, effects: [
        { op: 'summon', names: ['"Speartip"', '"The Shield"', '"The Honored"'], count: 1 },
      ] },
      { id: 'argenti_c_knights', name: 'Knights', targetRule: 'self', cooldown: 3, effects: [
        { op: 'summon', names: ['"Speartip"'], count: 4 },
        { op: 'heal', to: 'allies', frac: 1.0 },
      ] },
    ],
    ai: new PatternAI(['argenti_c_spear_shield', 'argenti_c_knights', 'argenti_c_beauty_soul', 'argenti_c_beauty', 'argenti_c_devotion', 'argenti_c_piety']),
    passive: {
      onSpawn(sim, self) { sim.rt(self).argentiStatues = new Set<string>() },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'argenti_c_knights') return
        sim.addBuff(self, { id: 'martyrdom', name: 'Martyrdom of Grandiosity', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
      onAllyDeath(sim, self, dead) {
        if (!/^"(Speartip|The Shield|The Honored)"$/.test(dead.name)) return
        const rt = sim.rt(self)
        const killed = (rt.argentiStatues as Set<string> | undefined) ?? new Set<string>()
        killed.add(dead.name.replace(/^"|"$/g, ''))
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
    ],
    ai: new PatternAI(['blaz_banash', 'blaz_rollcall', 'blaz_question', 'blaz_banascary', 'blaz_change']),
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
    // "Pride of the Monkey Pack": the boss shares HP with all Banacademic Office members. The
    // battle spawn path applies the group id to every matching enemy (see EnemyBehavior
    // `sharedHpGroup`), so late additions are re-synced here as a fallback.
    sharedHpGroup: 'blaznana_pack',
    sharedHpMembers: /Blaznana|Banacademic/,
    passive: {
      onSpawn(sim, self) {
        sim.log(`${self.name}: Pride of the Monkey Pack — HP is shared with Banacademic Office members`)
      },
      onTurnStart(sim, self) {
        for (const u of sim.allies('enemy')) {
          if (u.dead || u.sharedHp === 'blaznana_pack') continue
          if (/Blaznana|Banacademic/.test(u.name)) u.sharedHp = 'blaznana_pack'
        }
        // Banacademic Curriculum: "End-of-Semester Dinner" joins the Action Order (once), at the
        // boss's SPD and advanced 25% on first add — done on the first turn so the battle-start AV
        // init cannot overwrite the advance.
        const brt = sim.rt(self)
        if (!brt.dinnerAdded) {
          brt.dinnerAdded = true
          spawnEnemyCountdown(sim, self, 'End-of-Semester Dinner', self.base.spd, 0.25)
        }
        // Switch Tally loss (stage 3+): a Classroom unit loses 1 tally at its turn start.
        const machine = enemyBehavior(self.name)?.states
        if (machine && stateRuntimeOf(sim, self, machine).state === 'classroom') {
          const rt = stateRuntimeOf(sim, self, machine)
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
    },
    /** "End-of-Semester Dinner" resolution: dispel CC + Weakness Break on every Banacademic
     *  Office member, switch them back to the Classroom channel, then "To the Doctor: Banacademic
     *  Report" (authored: no extra damage in the data). */
    onCountdownEnd(sim, owner) {
      const machine = enemyBehavior(owner.name)?.states
      for (const u of sim.allies('enemy')) {
        if (u.dead || !/Blaznana|Banacademic/.test(u.name)) continue
        for (const b of [...u.buffs]) if (b.debuff) sim.dispel(u, owner)
        u.dots = u.dots.filter(d => d.kind !== 'Freeze' && d.kind !== 'Imprisonment' && d.kind !== 'Entanglement')
        if (u.broken) { sim.restoreToughness(u) }
        if (machine && /Blaznana/.test(u.name)) forceEnemyState(sim, sim.logger, u, machine, 'classroom')
      }
      sim.log('To the Doctor: Banacademic Report — Banacademic Office cleaned and back in the Classroom')
      void machine
    },
  },
  // Borisin Warhead: Hoolay (Boss, Lightning): Broken Blades as Fang single 200%; Severed Iron as
  // Claws blast 180%/150%; Decimation of Roaring Storms AoE 200%. Warhead Moon Rage (Bloodlust
  // stacks → Moon Rage) is modelled with the shared `moonRage` passive. Deviation: To My Howls the
  // Pack Obeys (Summon the Pack + Wolftrooper summons), Moonhowl Lupus (Irate → Lupine Chase),
  // Crimson Moon's Might and the phase machine are not modelled.
  'Borisin Warhead: Hoolay': {
    abilities: [
      { id: 'hoolay_fang', name: 'Broken Blades as Fang', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Lightning' }] },
      { id: 'hoolay_claws', name: 'Severed Iron as Claws', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.8, adjMult: 1.5, elem: 'Lightning' }] },
      { id: 'hoolay_decimation', name: 'Decimation of Roaring Storms', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['hoolay_decimation', 'hoolay_claws', 'hoolay_fang']),
    passive: { ...moonRage(), ...moonhowlLupus({ threshold: 8 }) },
  },
  // Hoolay (Complete) is the same boss with the Complete-mode kit: Decimation also applies Terror
  // Grip to the whole team, and every Decimation stacks Crimson Moon's Might (+5% DMG dealt).
  'Borisin Warhead: Hoolay (Complete)': {
    abilities: [
      { id: 'hoolay_c_fang', name: 'Broken Blades as Fang', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Lightning' }] },
      { id: 'hoolay_c_claws', name: 'Severed Iron as Claws', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.5, adjMult: 1.2, elem: 'Lightning' }] },
      { id: 'hoolay_c_decimation', name: 'Decimation of Roaring Storms', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.0, elem: 'Lightning' },
        { op: 'debuff', chance: 1.0, buff: { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2 } },
      ] },
    ],
    ai: new PatternAI(['hoolay_c_decimation', 'hoolay_c_claws', 'hoolay_c_fang']),
    passive: (() => {
      const howl = moonhowlLupus({ threshold: 10, summonCount: 2 })
      return {
        ...moonRage(),
        ...howl,
        onAfterAttack(sim: SimApi, self: Unit, targets: Unit[], ability?: { id: string; name: string }) {
          howl.onAfterAttack!(sim, self, targets, ability)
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
  // Cacophonic Conductor (Boss, Imaginary): Grazioso single 300%; Maestoso AoE 400%; Vaneggiando
  // applies Alien Dream; Variation charges then releases Dancing in Dreams (absent →
  // authored AoE Imaginary 300%); Afflitto single 250% + 5% Action Delay; Phonation Unbound grants
  // a 9% Max-HP Shield and +20% DMG. Deviation: the 4 Echoes of Faded Dreams summons + DMG
  // redistribution, the phase machine (Resonant Projection / Im Anfang war das Wort / the body),
  // Melisma's Toughness restore and Come In Incubo are not modelled.
  'Cacophonic Conductor': {
    abilities: [
      { id: 'caco_grazioso', name: 'Grazioso', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'caco_maestoso', name: 'Maestoso', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'caco_vaneggiando', name: 'Vaneggiando', targetRule: 'single', effects: [{ op: 'alienDream', chance: 2.0, healPct: 0.05, vuln: 0.5 }] },
      { id: 'caco_variation', name: 'Variation', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'caco_afflitto', name: 'Afflitto', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Imaginary' }, { op: 'delay', pct: 0.05 }] },
      { id: 'caco_phonation', name: 'Phonation Unbound', targetRule: 'self', effects: [{ op: 'shield', frac: 0.09 }, { op: 'buff', to: 'self', buff: { id: 'caco_one_with_light', name: 'One With the Light', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: Infinity } }] },
    ],
    ai: new PatternAI(['caco_variation', 'caco_maestoso', 'caco_grazioso', 'caco_vaneggiando', 'caco_afflitto', 'caco_phonation']),
  },
  // Cirrus (Boss, Wind): Soulsplit makes it untargetable until its allies die; Rapid Gambit makes
  // every friendly unit act immediately (real Extra Actions); Hesitation is a stalled action
  // (marker). Soulsplit is modelled through the generic `onAllyDeath` + `untargetable` flag; the
  // 5% Max-HP loss per ally killed and the Complete-mode Rapid Gambit variants stay open.
  'Cirrus': {
    abilities: [
      { id: 'cirrus_gambit', name: 'Rapid Gambit', targetRule: 'self', effects: [{ op: 'extraAction', to: 'allies' }] },
      { id: 'cirrus_hesitation', name: 'Hesitation', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'cirrus_hesitation', name: 'Hesitation', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['cirrus_gambit', 'cirrus_hesitation']),
    passive: {
      onSpawn(sim, self) {
        if (sim.units().some(u => u.side === 'enemy' && !u.dead && u !== self)) {
          self.untargetable = true
          sim.log(`${self.name}: Soulsplit — untargetable until its allies are defeated`)
        }
      },
      onAllyDeath(sim, self) {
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
    },
  },
  // Cloud Knight Lieutenant: Yanqing (Boss, Ice): Rapturous Wind single 350%; Ironthorn single 400%
  // + Freeze; Ballad of Formation Breaker blast 400%/250%; Verging Edge charges then releases
  // Cascading Laceration (absent → authored AoE Ice 400%); Jadecarve Strike single 240%. Deviation:
  // the 4 Flying Swords summon + Sword Formation, Chilling Light, Qi Converge lock-on + Aethereal
  // Dreamflux, Frostthorn and the phase machine are not modelled.
  'Cloud Knight Lieutenant: Yanqing': {
    abilities: [
      { id: 'yanqing_wind', name: 'Rapturous Wind', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Ice' }] },
      { id: 'yanqing_ironthorn', name: 'Ironthorn', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Ice' }, { op: 'control', kind: 'Freeze', chance: 1.0, turns: 1, mult: 1.2 }] },
      { id: 'yanqing_ballad', name: 'Ballad of Formation Breaker', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.0, adjMult: 2.5, elem: 'Ice' }] },
      { id: 'yanqing_verging', name: 'Verging Edge', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Ice' }] },
      { id: 'yanqing_jadecarve', name: 'Jadecarve Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 2.4, elem: 'Ice' }] },
      // Swallow Return: summons 4 Flying Swords and gains Sword Formation (+50 SPD, Formation Core
      // on the swords -> modeled as a self SPD buff on the summoner).
      { id: 'yanqing_swallow', name: 'Swallow Return', targetRule: 'self', cooldown: 3, effects: [
        { op: 'summon', names: ['Flying Sword'], count: 4 },
        { op: 'buff', to: 'self', buff: { id: 'yanqing_sword_formation', name: 'Sword Formation', mods: [{ stat: 'spdFlat', value: 50 }], turns: 3 } },
      ] },
    ],
    ai: new PatternAI(['yanqing_swallow', 'yanqing_verging', 'yanqing_ballad', 'yanqing_ironthorn', 'yanqing_wind', 'yanqing_jadecarve']),
  },
  // Cocolia (Boss, Ice): Chill of Bone-Piercing Coagulation single 300%; Omen of Everlasting Freeze
  // summons Ice Edges; Hoarfrost of Eternal Isolation single 150% + Freeze (150% ATK delayed DMG);
  // Wrath of Winterland Saints charges (+25% DMG, 1 turn) then releases Punishment of Endless Winter
  // (absent → authored AoE Ice 300%); Icy Wind AoE 200%.
  // Cocolia (Complete) adds "Intensifying Cold" (+10% DMG per Frozen target on the opposing team),
  // expressed as the §56c `dynamicModifiers` hook instead of a private passive.
  // Deviation: the Complete-mode extra bodies and Intensifying Cold on the Illusion mode (no raw
  // value there) are not modelled.
  'Cocolia': {
    abilities: cocoliaBossAbilities(),
    ai: new PatternAI(['cocolia_chill', 'cocolia_omen', 'cocolia_icywind', 'cocolia_chill', 'cocolia_hoarfrost', 'cocolia_wrath']),
  },
  'Cocolia (Complete)': {
    abilities: cocoliaBossAbilities('cocoliaC'),
    ai: new PatternAI(['cocoliaC_chill', 'cocoliaC_omen', 'cocoliaC_icywind', 'cocoliaC_chill', 'cocoliaC_hoarfrost', 'cocoliaC_wrath']),
    states: {
      initial: 'default',
      states: [{ id: 'default', name: 'Intensifying Cold' }],
      transitions: [],
      // 140403 "Intensifying Cold": +10% DMG per Frozen target on the opposing team.
      dynamicModifiers: (sim) =>
        [{ stat: 'dmgAll', value: 0.10 * sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.dots.some(d => d.kind === 'Freeze')).length }],
    },
  },
  // Cocolia, Mother of Deception (Boss, Ice/Imaginary): Bone-Shattering Cold single 350%; Harbinger
  // of Annihilation locks on then uses Soulrend Coldstream (authored single Ice 350%); Genesis Chord
  // single Imaginary 300% + Imprisonment; The Creation's Prelude charges then releases Last Choir of
  // Genesis (absent → authored AoE Imaginary 300%); Everwinter Reverberance AoE Ice 250%; Creator's
  // Resolve +40% SPD +20% DMG. Deviation: the Lance of the Eternal Freeze summon, Creator's Resolve's
  // element conversion + Toughness-Protection removal and Blizzardous Crisis are not modelled.
  'Cocolia, Mother of Deception': {
    abilities: [
      { id: 'cocoliaM_bone', name: 'Bone-Shattering Cold', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Ice' }] },
      { id: 'cocoliaM_harbinger', name: 'Harbinger of Annihilation', targetRule: 'single', cast: 1, effects: [{ op: 'lockon' }, { op: 'attack', mult: 3.5, elem: 'Ice' }] },
      { id: 'cocoliaM_genesis', name: 'Genesis Chord', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', chance: 1.0, turns: 1 }] },
      { id: 'cocoliaM_prelude', name: "The Creation's Prelude", targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'cocoliaM_reverb', name: 'Everwinter Reverberance', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] },
      { id: 'cocoliaM_resolve', name: "Creator's Resolve", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'creator_resolve', name: "Creator's Resolve", mods: [{ stat: 'spdPct', value: 0.40 }, { stat: 'dmgAll', value: 0.20 }], turns: Infinity } }] },
    ],
    ai: new PatternAI(['cocoliaM_resolve', 'cocoliaM_prelude', 'cocoliaM_harbinger', 'cocoliaM_genesis', 'cocoliaM_bone', 'cocoliaM_reverb']),
  },
  // Daring Diceroller (Boss, Imaginary): Heavy Stakes single 350%; Distributed Investment bounce
  // 110%×5; Profit Cut AoE 250% + drains 10 Energy per target; Betting the Flop charges then locks on
  // (Daring Wager absent → authored AoE Imaginary 300%); Go All In charges (Doomed to Lose absent →
  // authored AoE Imaginary 300%). Deviation: the Points economy + Bet/Double Bet, the All or Nothing
  // summons, Temporary Good Fortune and the phase machine are not modelled.
  'Daring Diceroller': {
    abilities: [
      { id: 'dicer_heavy', name: 'Heavy Stakes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'dicer_invest', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 5, elem: 'Imaginary' }] },
      { id: 'dicer_profit', name: 'Profit Cut', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'drainEnergyFlat', amount: 10 }] },
      { id: 'dicer_betting', name: 'Betting the Flop', targetRule: 'aoe', cast: 1, effects: [{ op: 'lockon' }, { op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'dicer_goallin', name: 'Go All In', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['dicer_betting', 'dicer_goallin', 'dicer_heavy', 'dicer_invest', 'dicer_profit']),
  },
  // Decimator, Karma of Daythunder, Eye of Twilight (Boss, Lightning): Eye of Terror charges then
  // uses Unmaking Ashes: Godsfall (absent → authored AoE Lightning 300%); Extinguishment of the
  // Savaged Star reinstates (dispels CC / advances) its allies; Black Tide inflicts Rot. Modelled as
  // an ally Action Advance and a Rot marker debuff. Deviation: Remnants (shared HP with Languid
  // Ethmoid Bone / Dried Lacrimal Bone), the Black Tide Action-Order entity and Tides Below's sync
  // rate are not modelled.
  'Decimator, Karma of Daythunder, Eye of Twilight': {
    abilities: [
      { id: 'decimator_eye', name: 'Eye of Terror', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Lightning' }] },
      { id: 'decimator_reinstate', name: 'Extinguishment of the Savaged Star', targetRule: 'self', effects: [{ op: 'advance', pct: 0.20, to: 'allies' }] },
      { id: 'decimator_blacktide', name: 'Black Tide', targetRule: 'aoe', effects: [{ op: 'debuff', chance: 1.0, buff: { id: 'rot', name: 'Rot', mods: [], turns: 2 } }] },
    ],
    ai: new PatternAI(['decimator_eye', 'decimator_blacktide', 'decimator_reinstate']),
  },
  // Doomsday Beast (Boss, Imaginary/Quantum): Total Annihilation single 480%; Engine Boost grants
  // +60% ATK to its allies (except itself) for 2 turns; Cataclysm Precursor charges then releases
  // Impending Doom (absent → authored AoE Imaginary 400%); Calamity Tear AoE 135%; Tough Cuts AoE
  // 150% + Imprisonment. Deviation: Leviathan's Vestige Valor (untargetable until Antimatter Engine /
  // Disaster's Right Hand / Dawn's Left Hand are destroyed), the targeted Void Fission / Calamity
  // Strike supports and the Toughness restores are not modelled.
  'Doomsday Beast': {
    abilities: [
      { id: 'doomsday_annihilation', name: 'Total Annihilation', targetRule: 'single', effects: [{ op: 'attack', mult: 4.8, elem: 'Imaginary' }] },
      { id: 'doomsday_boost', name: 'Engine Boost', targetRule: 'self', effects: [{ op: 'buff', to: 'alliesOther', buff: { id: 'doomsday_enhanced', name: 'Enhanced', mods: [{ stat: 'atkPct', value: 0.60 }], turns: 2 } }] },
      { id: 'doomsday_cataclysm', name: 'Cataclysm Precursor', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'doomsday_tear', name: 'Calamity Tear', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.35, elem: 'Imaginary' }] },
      { id: 'doomsday_toughcuts', name: 'Tough Cuts', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.5, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', chance: 0.2, turns: 1 }] },
    ],
    ai: new PatternAI(['doomsday_boost', 'doomsday_cataclysm', 'doomsday_annihilation', 'doomsday_tear', 'doomsday_toughcuts']),
    // "Leviathan's Vestige Valor": untargetable while its Antimatter Engine / Disaster's Right Hand /
    // Dawn's Left Hand bodies are on the field. If none are present the boss is targetable.
    passive: {
      onSpawn(sim, self) {
        if (doomsdayBodies(sim, self).length) {
          self.untargetable = true
          sim.log(`${self.name}: Leviathan's Vestige Valor — untargetable until its bodies are destroyed`)
        }
      },
      onAllyDeath(sim, self) {
        if (!self.untargetable || doomsdayBodies(sim, self).length) return
        self.untargetable = false
        sim.log(`${self.name}: Leviathan's Vestige Valor removed — targetable again`)
      },
      onTurnStart(sim, self) {
        const bodies = doomsdayBodies(sim, self)
        if (bodies.length && !self.untargetable) {
          self.untargetable = true
          sim.log(`${self.name}: Leviathan's Vestige Valor — untargetable until its bodies are destroyed`)
          return
        }
        if (!self.untargetable || bodies.length) return
        self.untargetable = false
        sim.log(`${self.name}: Leviathan's Vestige Valor removed — targetable again`)
      },
    },
  },
  // First Genius, Entelechy, Zandar (Boss, Quantum): Celestial Displacement Theory blast 200%; DEL
  // Invasion_Variable blast 250%/200%; Origination && Destruction AoE 300% (2 targets); Antinomy of
  // Erudition single 200% + Antinomy mark; Imaginary Geometric Inference Method bounce 48%×10.
  // Deviation: the Evolution/Disputation mode machine (Mythos Axiom / Logos ALG), the Mythical Life
  // Evolution System / Titankin / Black Tide Creature summons, Stormride, Corporeal Formula and the
  // advance + control-dispel riders are not modelled.
  'First Genius, Entelechy, Zandar': {
    abilities: [
      { id: 'zandar_celestial', name: 'Celestial Displacement Theory', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.0, adjMult: 1.5, elem: 'Quantum' }] },
      { id: 'zandar_antinomy', name: 'Antinomy of Erudition', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Quantum' }, { op: 'debuff', chance: 1.0, buff: { id: 'antinomy', name: 'Antinomy', mods: [], turns: 2 } }] },
      { id: 'zandar_inference', name: 'Imaginary Geometric Inference Method', targetRule: 'random', effects: [{ op: 'bounce', mult: 0.48, hits: 10, elem: 'Quantum' }] },
      { id: 'zandar_del', name: 'DEL Invasion_Variable', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.0, elem: 'Quantum' }] },
      { id: 'zandar_origination', name: 'Origination && Destruction', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['zandar_del', 'zandar_origination', 'zandar_celestial', 'zandar_inference', 'zandar_antinomy']),
  },
  // Flame Reaver of Doomsday Led Astray (Boss, Physical): Demise's Storm blast 300%/100%; Fading Fate
  // AoE 200%; Dying Sobs charges then uses But Suffering is Essential (absent → authored AoE Physical
  // 300%); Silent Sorrow charges then uses Cry Not (absent → authored AoE Physical 300%); Plummeting
  // Strike single 300%. Deviation: the Long-Shattered Vessel summons + Mutual Sacrifice / absorb,
  // Calamity Power, the Corrosion economy, Shackle Shatter, Heed My Chants and Share In My Ritual are
  // not modelled.
  'Flame Reaver of Doomsday Led Astray': {
    abilities: [
      { id: 'reaverA_storm', name: "Demise's Storm", targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 1.0, elem: 'Physical' }] },
      { id: 'reaverA_fading', name: 'Fading Fate', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Physical' }] },
      { id: 'reaverA_dying', name: 'Dying Sobs', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverA_silent', name: 'Silent Sorrow', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverA_plummet', name: 'Plummeting Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['reaverA_dying', 'reaverA_silent', 'reaverA_storm', 'reaverA_fading', 'reaverA_plummet']),
  },
  // Flame Reaver of the Deepest Dark (Boss, Physical): Demise's Storm blast 400%/200%; Fading Fate AoE
  // 300%; Silent Sorrow charges then uses Cry Not (absent → authored AoE Physical 300%); Underworld's
  // Grief AoE 300%. Deviation: the Long-Shattered Vessel summons + absorb, Resolute Farewell DR-stacks,
  // Pain of Parting's HP-cost, Calamity Power, Prayers For Me / Libations For Me and the phases are not
  // modelled.
  'Flame Reaver of the Deepest Dark': {
    abilities: [
      { id: 'reaverB_storm', name: "Demise's Storm", targetRule: 'blast', effects: [{ op: 'blast', mult: 4.0, adjMult: 2.0, elem: 'Physical' }] },
      { id: 'reaverB_fading', name: 'Fading Fate', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverB_silent', name: 'Silent Sorrow', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
      { id: 'reaverB_grief', name: "Underworld's Grief", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['reaverB_silent', 'reaverB_grief', 'reaverB_storm', 'reaverB_fading']),
  },
  // Fulminating Wolflord (Boss, Lightning): Broken Blades as Fang single 320%; Severed Iron as Claws
  // blast 240%/160%; Decimation of Roaring Storms AoE 260%; Going Solo single Lightning (300% DMG-up
  // stance). Sanguine Hunger Howls (Bloodlust → Moon Rage) is modelled with the shared `moonRage`
  // passive. Deviation: the Lunar Devourer state + Going Solo arena mechanic, Surrounded by Lupine
  // Shrieks, Pack's Edict Followed by Lightning and the Toughness-lock before Lunar Devourer are not
  // modelled.
  'Fulminating Wolflord': {
    abilities: [
      { id: 'wolflord_fang', name: 'Broken Blades as Fang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Lightning' }] },
      { id: 'wolflord_claws', name: 'Severed Iron as Claws', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.4, adjMult: 1.6, elem: 'Lightning' }] },
      { id: 'wolflord_decimation', name: 'Decimation of Roaring Storms', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.6, elem: 'Lightning' }] },
      { id: 'wolflord_going_solo', name: 'Going Solo', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['wolflord_decimation', 'wolflord_claws', 'wolflord_fang', 'wolflord_going_solo']),
    passive: moonRage(),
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
        { op: 'summon', names: ['Silvermane Sniper'], count: 2 },
        { op: 'lockon' },
      ] },
      { id: 'gepard_garrison', name: 'Garrison Aura Field', targetRule: 'self', effects: [{ op: 'barrier', to: 'alliesOther' }] },
      { id: 'gepard_waterfall', name: 'Frigid Waterfall', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Ice' }] },
    ],
    // T1 Fist of Conviction -> Smite of Frost; T2 Siege Support (2 Snipers + lock-on) ->
    // Garrison Aura Field (Barrier to all allies except self); T3 Frigid Waterfall (AoE 350%).
    ai: new PatternAI(['gepard_fist', 'gepard_smite', 'gepard_siege', 'gepard_garrison', 'gepard_waterfall']),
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
      { id: 'guide_bitterness', name: 'Bitterness Delivers Belated Evil News', targetRule: 'self', effects: [{ op: 'advance', pct: 0.50, to: 'allies' }] },
    ],
    ai: new PatternAI(['guide_bury', 'guide_stay', 'guide_mourn', 'guide_bitterness']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'inky_fog', name: 'Inky Fog of a Near-Death Dream', mods: [{ stat: 'mitigation', value: 0.90 }], turns: Infinity, sourceId: self.id })
        for (const u of sim.units()) {
          if (u.dead || u.kind === 'timer') continue
          u.overload = u.overload ?? 0
          sim.addBuff(u, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: self.id })
        }
        sim.log(`${self.name}: Dying Struggle — every unit becomes Overloadable`)
      },
    },
  },
  // Harbinger of Death: Swarm Nightmare (Boss, Fire): Malignform Elytra single 240%; Rapacious
  // Appendages blast 240%/180%; Encroach, Mangle, Sate single 300%; Primal Hunger buffs its
  // Juvenile Sting summons (+20% SPD). Deviation: the Juvenile Sting summons + Gene Duplication
  // field (Combustion), the Corrosion economy (15% of reduced HP, converted back on Primordial
  // Tide, Swarm of Death), Mortal Instinct auto-action at 5 stacks and the per-phase SPD values are
  // not modelled.
  'Harbinger of Death: Swarm Nightmare': {
    abilities: [
      { id: 'swarm_elytra', name: 'Malignform Elytra', targetRule: 'single', effects: [{ op: 'attack', mult: 2.4, elem: 'Fire' }] },
      { id: 'swarm_appendages', name: 'Rapacious Appendages', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.4, adjMult: 1.8, elem: 'Fire' }] },
      { id: 'swarm_encroach', name: 'Encroach, Mangle, Sate', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }] },
      { id: 'swarm_primal', name: 'Primal Hunger', targetRule: 'self', effects: [{ op: 'buff', to: 'alliesOther', buff: { id: 'primal_hunger', name: 'Primal Hunger', mods: [{ stat: 'spdPct', value: 0.20 }], turns: 2 } }] },
    ],
    ai: new PatternAI(['swarm_encroach', 'swarm_appendages', 'swarm_elytra', 'swarm_primal']),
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
      { id: 'shadow_wreathed', name: 'Wreathed in Storm', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Wind' }] },
      { id: 'shadow_malediction', name: 'Soul-Shattering Malediction', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'malediction', name: 'Malediction', mods: [], turns: 2 } }] },
    ],
    ai: new PatternAI(['shadow_wreathed', 'shadow_irontalon', 'shadow_swordfang', 'shadow_malediction', 'shadow_binds']),
  },
  // Ichor Memosprite: Judge of Oblivion (Boss, Imaginary): Hemotort Teethgrind single 450%; Hemotort
  // Glower Locks On + +50% SPD + extra action; Hemotort Saw single 600%; Hemotort Clamps AoE 400%;
  // Name the Culprit charges then uses Hemotort Decapitation (authored AoE 400%); Expedite Verdict
  // reduces DMG by 50% while intact (spawn mitigation). Deviation: the Ichor Memosprite: Pheasant
  // summons + Toughness-on-shield reduction, the Corrosion / Renewal economy, Hemotort Corruption DoT
  // and the broken-state delay/penalty are not modelled.
  'Ichor Memosprite: Judge of Oblivion': {
    abilities: [
      { id: 'judge_teethgrind', name: 'Hemotort Teethgrind', targetRule: 'single', effects: [{ op: 'attack', mult: 4.5, elem: 'Imaginary' }] },
      { id: 'judge_glower', name: 'Hemotort Glower', targetRule: 'single', effects: [{ op: 'lockon' }, { op: 'buff', to: 'self', buff: { id: 'judge_glower', name: 'Hemotort Glower', mods: [{ stat: 'spdPct', value: 0.50 }], turns: 3 } }, { op: 'advanceSelf', pct: 0.50 }] },
      { id: 'judge_saw', name: 'Hemotort Saw', targetRule: 'single', effects: [{ op: 'attack', mult: 6.0, elem: 'Imaginary' }] },
      { id: 'judge_clamps', name: 'Hemotort Clamps', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'judge_culprit', name: 'Name the Culprit', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Imaginary' }, { op: 'debuff', chance: 1.0, buff: { id: 'hemotort_corruption', name: 'Hemotort Corruption', mods: [], turns: 2 } }] },
    ],
    ai: new PatternAI(['judge_glower', 'judge_culprit', 'judge_saw', 'judge_teethgrind', 'judge_clamps']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'expedite_verdict', name: 'Expedite Verdict', mods: [{ stat: 'mitigation', value: 0.50 }], turns: Infinity, sourceId: self.id })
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
    ],
    ai: new PatternAI(['irontomb_strike']),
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
  // Lord of Saṃvartasthāyi, Asat Pramad (Boss, Imaginary): Existential Farce AoE; Mocked Gaze
  // single; Meme Setup charges then strikes (Meme'd); Nihility's Joy / Triple Contempt AoE; Board-
  // Clearing Ball Game AoE + Strong Reverberation mark. The dataset gives no coefficients → authored
  // values. Deviation: the Three-Faced Incarnation (three faces sharing HP, Formation/Existence
  // untargetable), the Take the Stage / The Game Is On Action-Order actors, Comediologist summons,
  // the Meme'd / Prana-Siphon marks, Strong Reverberation and the dice Gambit of Converging Fates
  // are not modelled.
  'Lord of Saṃvartasthāyi, Asat Pramad': {
    abilities: [
      { id: 'asat_farce', name: 'Existential Farce', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'asat_gaze', name: 'Mocked Gaze', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'asat_meme', name: 'Meme Setup', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'debuff', chance: 1.0, buff: { id: 'memed', name: "Meme'd", mods: [], turns: 3 } }] },
      { id: 'asat_nihility', name: "Nihility's Joy", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'asat_triple', name: 'Triple Contempt', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'asat_ballgame', name: 'Board-Clearing Ball Game', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }, { op: 'debuff', chance: 0.6, buff: { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 2 } }] },
    ],
    ai: new PatternAI(['asat_meme', 'asat_ballgame', 'asat_triple', 'asat_farce', 'asat_gaze', 'asat_nihility']),
  },
  // Lord of Saṃvartasthāyi, Asat Pramad: "Decay" (Boss, Imaginary): the Decay face — Existential
  // Farce / Mocked Gaze / Meme Setup / Nihility's Joy / Triple Contempt / Board-Clearing Ball Game.
  // Dataset gives no coefficients → authored values. Same face-machine deviation as the base Lord.
  'Lord of Saṃvartasthāyi, Asat Pramad: "Decay"': {
    abilities: [
      { id: 'decay_farce', name: 'Existential Farce', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'decay_gaze', name: 'Mocked Gaze', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'decay_meme', name: 'Meme Setup', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'debuff', chance: 1.0, buff: { id: 'memed', name: "Meme'd", mods: [], turns: 3 } }] },
      { id: 'decay_ballgame', name: 'Board-Clearing Ball Game', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }, { op: 'debuff', chance: 0.6, buff: { id: 'strong_reverberation', name: 'Strong Reverberation', mods: [], turns: 2 } }] },
      { id: 'decay_nihility', name: "Nihility's Joy", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'decay_triple', name: 'Triple Contempt', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['decay_meme', 'decay_ballgame', 'decay_triple', 'decay_farce', 'decay_gaze', 'decay_nihility']),
  },
  // Lord of Saṃvartasthāyi, Asat Pramad: "Existence" (Boss, Imaginary): the Existence face —
  // Existential Farce / Mocked Gaze / Meme Setup / Nihility's Joy / Triple Contempt. Dataset gives no
  // coefficients → authored values. Same face-machine deviation as the base Lord.
  'Lord of Saṃvartasthāyi, Asat Pramad: "Existence"': {
    abilities: [
      { id: 'exist_farce', name: 'Existential Farce', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'exist_gaze', name: 'Mocked Gaze', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'exist_meme', name: 'Meme Setup', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'debuff', chance: 1.0, buff: { id: 'memed', name: "Meme'd", mods: [], turns: 3 } }] },
      { id: 'exist_nihility', name: "Nihility's Joy", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'exist_triple', name: 'Triple Contempt', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.5, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['exist_meme', 'exist_triple', 'exist_farce', 'exist_gaze', 'exist_nihility']),
  },
  // Maddened Feixiao (Boss, Wind): Gunblade: Swordfang single 350%; Great Ax: Irontalon single 400%
  // + Weaken; Heaven's Binds enhances self (modelled as a +30% SPD state). Safeguard talent is
  // modelled with the shared `safeguard` passive (DMG reduction while intact, delay + vulnerability
  // when broken). Deviation: the true extra action from Heaven's Binds is not modelled.
  'Maddened Feixiao': {
    abilities: [
      { id: 'feixiao_swordfang', name: 'Gunblade: Swordfang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Wind' }] },
      { id: 'feixiao_irontalon', name: 'Great Ax: Irontalon', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'feixiao_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } }] },
      { id: 'feixiao_binds', name: "Heaven's Binds", targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'feixiao_binds', name: "Heaven's Binds", mods: [{ stat: 'spdPct', value: 0.30 }], turns: 1 } }] },
    ],
    ai: new PatternAI(['feixiao_irontalon', 'feixiao_swordfang', 'feixiao_binds']),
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
    ],
    ai: new PatternAI(['monitor_overload', 'monitor_beam', 'monitor_punch', 'monitor_field']),
  },
  // Murata Graphia, Founding Artist (Boss, Fire): Cinder Crimson Blockprint single 300%; Infernal
  // Gory Blockprint single 400% + Grudge Ablaze (modelled as Burn DoT); Phantasmal Fiend-Sketch
  // charge -> authored AoE 300%. Deviation: God-Devourer Offspring summons (cap 2, one advanced
  // 100%, one 50%), Beyond-Human Realm, Grudge Ablaze's Endure/Extinguish choice, Grand Vista:
  // Devourer, and the third Ceiling-phase variant are not modelled.
  'Murata Graphia, Founding Artist': {
    abilities: [
      { id: 'murata_cinder', name: 'Cinder Crimson Blockprint', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }] },
      { id: 'murata_gory', name: 'Infernal Gory Blockprint', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Fire' }, { op: 'dot', kind: 'Burn', mult: 0.5, turns: 1 }] },
      { id: 'murata_sketch', name: 'Phantasmal Fiend-Sketch', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Fire' }] },
    ],
    ai: new PatternAI(['murata_sketch', 'murata_gory', 'murata_cinder']),
  },
  // Opportunistic Provocateur (Boss, Wind/Imaginary): Acchata: Forming Winds single Wind 300%;
  // Cleansing Sweep AoE Wind 150%; Furor blast Imaginary 250%/150%; Arbor Apotheosis AoE Imaginary
  // 250%; Entwining Roots: Paramount Writhe AoE Imaginary 250% + Action Delay; Null lock-on;
  // Black Prana's Snare Prana-Siphon marker; Non-Living drains 5 Energy. Safeguard talent uses the
  // shared passive. Deviation: Abundance/Destruction Lotus summons, Non-Destructing / Black Prana's
  // Return talents, Form switching, Toughness Protection, and the Abundance/Destruction buffs are
  // not modelled.
  'Opportunistic Provocateur': {
    abilities: [
      { id: 'prov_acchata', name: 'Acchata: Forming Winds', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'prov_sweep', name: 'Cleansing Sweep', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.5, elem: 'Wind' }] },
      { id: 'prov_furor', name: 'Furor', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.5, elem: 'Imaginary' }] },
      { id: 'prov_arbor', name: 'Arbor Apotheosis', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'prov_writhe', name: 'Entwining Roots: Paramount Writhe', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'delay', pct: 0.30 }] },
      { id: 'prov_null', name: 'Null', targetRule: 'random', effects: [{ op: 'lockon' }] },
      { id: 'prov_snare', name: "Black Prana's Snare", targetRule: 'single', effects: [{ op: 'debuff', chance: 1.5, buff: { id: 'prana_siphon', name: 'Prana-Siphon', mods: [], turns: 2 } }] },
      { id: 'prov_nonliving', name: 'Non-Living', targetRule: 'single', effects: [{ op: 'drainEnergyFlat', amount: 5 }] },
    ],
    ai: new PatternAI(['prov_writhe', 'prov_furor', 'prov_arbor', 'prov_acchata', 'prov_sweep', 'prov_null', 'prov_nonliving', 'prov_snare']),
    passive: safeguard(),
  },
  // Paramount Bliss Inverted: Illwish Archlotus (Boss, Lightning): Rift Pistil single 400%; Siphon
  // Woe AoE (authored 200% Lightning); Incipient Bloom charge -> Euphoric Embrace (authored AoE
  // 300%); First Bloom stacks Wicked Grin (+10% DMG, max 10). Deviation: Happiness / Happiness
  // Puppet, Illwish Lotus summons, Punchline, Laughter's End, the Wicked Grin economy, All Wishes,
  // and Inverted Severance are not modelled.
  'Paramount Bliss Inverted: Illwish Archlotus': {
    abilities: [
      { id: 'illwish_rift', name: 'Rift Pistil', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Lightning' }] },
      { id: 'illwish_siphon', name: 'Siphon Woe', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Lightning' }] },
      { id: 'illwish_bloom', name: 'Incipient Bloom', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Lightning' }] },
      { id: 'illwish_wicked', name: 'First Bloom', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'wicked_grin', name: 'Wicked Grin', mods: [{ stat: 'dmgAll', value: 0.10 }], stacks: 1, maxStacks: 10 } }] },
    ],
    ai: new PatternAI(['illwish_bloom', 'illwish_siphon', 'illwish_rift', 'illwish_wicked']),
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
    ],
    ai: new PatternAI(['phantylia_furor', 'phantylia_thunder', 'phantylia_sweep', 'phantylia_roots', 'phantylia_kalpa', 'phantylia_winds', 'phantylia_snare', 'phantylia_samsara', 'phantylia_mend']),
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
      { id: 'pollux_stay', name: 'To Stay the Fallen', targetRule: 'single', effects: [{ op: 'atrophy', mult: 3.0, to: 'targets', elem: 'Quantum', hpAbove: 0.5, fallbackMult: 3.0 }] },
      { id: 'pollux_bury', name: 'To Bury the Slumbered', targetRule: 'aoe', effects: [{ op: 'atrophy', mult: 8.0, to: 'all', elem: 'Quantum', hpAbove: 0.5, fallbackMult: 8.0 }] },
      { id: 'pollux_mourn', name: 'To Mourn the Departing', targetRule: 'random', effects: [{ op: 'atrophy', fromMaxHp: 0.30, hits: 3, to: 'random', elem: 'Quantum' }] },
      { id: 'pollux_bitterness', name: 'Bitterness Delivers Belated Evil News', targetRule: 'self', effects: [{ op: 'advance', pct: 0.50, to: 'allies' }] },
    ],
    ai: new PatternAI(['pollux_bury', 'pollux_stay', 'pollux_mourn', 'pollux_bitterness']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'inky_fog', name: 'Inky Fog of a Near-Death Dream', mods: [{ stat: 'mitigation', value: 0.90 }], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name} shrouds itself in Inky Fog (DMG taken -90%)`)
      },
    },
  },
  // Shadow of "Feixiao" (Boss, Wind): Gunblade: Swordfang single 350%; Great Ax: Irontalon single
  // 400% + Weaken; Passing Tempest AoE 360%; Wreathed in Storm charge -> Sweep the Heavens,
  // Swallow the Earth (authored AoE 360%). Safeguard talent uses the shared passive. Deviation:
  // the shared-HP parts (Nebula Devourer / Planeshred Claws / Worldpurge Tail), Seance, Heaven's
  // Binds' true extra action, and Wreathed in Storm's untargetable + Ecliptic resonance are not
  // modelled.
  'Shadow of "Feixiao"': {
    abilities: [
      { id: 'feixiaoS_swordfang', name: 'Gunblade: Swordfang', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Wind' }] },
      { id: 'feixiaoS_irontalon', name: 'Great Ax: Irontalon', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Wind' }, { op: 'debuff', chance: 1.0, buff: { id: 'feixiaoS_weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } }] },
      { id: 'feixiaoS_tempest', name: 'Passing Tempest', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Wind' }] },
      { id: 'feixiaoS_wreathed', name: 'Wreathed in Storm', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.6, elem: 'Wind' }] },
    ],
    ai: new PatternAI(['feixiaoS_wreathed', 'feixiaoS_tempest', 'feixiaoS_irontalon', 'feixiaoS_swordfang']),
    passive: safeguard(),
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
      { id: 'knight_beauty', name: "So Cometh Beauty's Knight", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.2, elem: 'Physical' }] },
      { id: 'knight_diadem', name: 'Diadem of the Stale', targetRule: 'self', effects: [{ op: 'shield', frac: 0.15 }] },
    ],
    ai: new PatternAI(['knight_beauty', 'knight_imbue', 'knight_piety', 'knight_diadem']),
  },
  // Sky-Shrouding Stardevourer Swarm (Boss, Quantum): Swarm King Cannon single 350%; Radiating
  // Venom single 300% + Entanglement; Pyrolysis Death Beam blast 450%/350%; Nesting Incubation
  // charge -> Ovum of Collapsed Star (authored AoE 400%). Deviation: Gnaw Sting / Lesser Sting
  // summons, the Insect Egg economy, Growth Hormones, Devoured by the Swarm, and the toughness
  // reduction triggers are not modelled.
  'Sky-Shrouding Stardevourer Swarm': {
    abilities: [
      { id: 'swarmK_cannon', name: 'Swarm King Cannon', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'swarmK_venom', name: 'Radiating Venom', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }, { op: 'control', kind: 'Entanglement', chance: 1.0, mult: 0.6, delayPct: 0.50 }] },
      { id: 'swarmK_beam', name: 'Pyrolysis Death Beam', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.5, adjMult: 3.5, elem: 'Quantum' }] },
      { id: 'swarmK_nesting', name: 'Nesting Incubation', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['swarmK_nesting', 'swarmK_beam', 'swarmK_venom', 'swarmK_cannon']),
  },
  // Soulhook Sovereign (Boss, Lightning): Midnight Tumult single 250% + Shock; Caressing Moonlight
  // blast 250%/175%; Seething Whisper of the Fallen AoE 250% + Shock. Deviation: the Soulcaller
  // elite summons (Blaze/Ice Out of Space, Beyond Overcooked, Shell of Faded Rage), weakness
  // transfer + Sanguine Gaze, Soulcaller HP-share, and Tremble / Cruelty extra attacks are not
  // modelled.
  'Soulhook Sovereign': {
    abilities: [
      { id: 'soulhook_whisper', name: 'Seething Whisper of the Fallen', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }, { op: 'dot', kind: 'Shock', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'soulhook_moonlight', name: 'Caressing Moonlight', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 1.75, elem: 'Lightning' }] },
      { id: 'soulhook_tumult', name: 'Midnight Tumult', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }, { op: 'dot', kind: 'Shock', mult: 0.5, turns: 3, chance: 1.0 }] },
    ],
    ai: new PatternAI(['soulhook_whisper', 'soulhook_moonlight', 'soulhook_tumult']),
  },
  // Starbane Doombringer (Boss, Quantum/Imaginary): Total Annihilation single Quantum 220% +
  // Imaginary 220%; Mass Infection AoE Quantum 180% + Imaginary 180%; Calamity Tear AoE Imaginary
  // 260%; The Breakdown of Tyranny AoE Imaginary 300%; Cataclysm Precursor charge -> Impending Doom
  // (authored AoE 300%). Safeguard uses the shared passive when broken apart. Deviation: the parts
  // (Antimatter Engine / Disaster's Right Hand / Dawn's Left Hand), Leviathan's Vestige Valor
  // untargetable, Quantum/Imaginary Infusion, Snarelock, Feigned Death, and Engine Boost are not
  // modelled.
  'Starbane Doombringer': {
    abilities: [
      { id: 'doombringer_total', name: 'Total Annihilation', targetRule: 'single', effects: [{ op: 'attack', mult: 2.2, elem: 'Quantum' }, { op: 'attack', mult: 2.2, elem: 'Imaginary' }] },
      { id: 'doombringer_infection', name: 'Mass Infection', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.8, elem: 'Quantum' }, { op: 'aoe', mult: 1.8, elem: 'Imaginary' }] },
      { id: 'doombringer_tear', name: 'Calamity Tear', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.6, elem: 'Imaginary' }] },
      { id: 'doombringer_breakdown', name: 'The Breakdown of Tyranny', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
      { id: 'doombringer_cataclysm', name: 'Cataclysm Precursor', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['doombringer_cataclysm', 'doombringer_breakdown', 'doombringer_infection', 'doombringer_total', 'doombringer_tear']),
    passive: safeguard(),
  },
  // Starcrusher Swarm King: Skaracabaz (Boss, Quantum): Swarm King Cannon single 350%; Radiating
  // Venom single 300% + Entanglement; Pyrolysis Death Beam blast 480%/400%; Horn Clash single 320%
  // + Entanglement; Carapace of Nurtured Disaster charge -> Ovum of Collapsed Star (authored AoE
  // 400%). Deviation: Gnaw Sting / Lesser Sting summons, the Multiply state, Decay/Entomon Eulogy
  // talents, toughness reduction, and the per-phase Max HP +40% are not modelled.
  'Starcrusher Swarm King: Skaracabaz': {
    abilities: [
      { id: 'skara_cannon', name: 'Swarm King Cannon', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Quantum' }] },
      { id: 'skara_venom', name: 'Radiating Venom', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }, { op: 'control', kind: 'Entanglement', chance: 1.2 }] },
      { id: 'skara_beam', name: 'Pyrolysis Death Beam', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.8, adjMult: 4.0, elem: 'Quantum' }] },
      { id: 'skara_horn', name: 'Horn Clash', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Quantum' }, { op: 'control', kind: 'Entanglement', chance: 1.0 }] },
      { id: 'skara_carapace', name: 'Carapace of Nurtured Disaster', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 4.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['skara_carapace', 'skara_beam', 'skara_horn', 'skara_venom', 'skara_cannon']),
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
      ] },
    ],
    // T1 Midnight Tumult -> Spirit Whisper; T2 Caressing Moonlight -> Midnight Tumult;
    // T3 Caressing Moonlight -> Silent and Sharp Mockery.
    ai: new PatternAI(['kafka_tumult', 'kafka_whisper', 'kafka_moonlight', 'kafka_tumult', 'kafka_moonlight', 'kafka_mockery']),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'kafka_moonlight') {
          // Caressing Moonlight: if the primary target is Shocked, spread Shock to the other targets.
          const shocked = targets.find(t => t.side === 'ally' && t.dots.some(d => d.kind === 'Shock'))
          if (shocked) {
            for (const a of sim.allies('ally')) {
              if (a.kind !== 'char' || a.dead || a.id === shocked.id) continue
              if (a.dots.some(d => d.kind === 'Shock')) continue
              sim.applyOrRefreshDot(a, { kind: 'Shock', elem: 'Lightning', turns: 3, baseDmg: Math.round(sim.effAtk(self) * 0.75), sourceUnit: self })
            }
          }
        }
        if (ability?.id === 'kafka_whisper') {
          // Domination: the dominated character immediately attacks a random ally, then it is removed.
          for (const t of targets) {
            if (t.dead || !t.buffs.some(b => b.id === 'kafka_domination')) continue
            const pool = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead && a.id !== t.id)
            const victim = pool[Math.floor(sim.rng() * pool.length)]
            if (victim) sim.hit(t, victim, { type: 'basic', mult: 1.0, elem: t.elem ?? 'Physical', label: 'Domination' })
            sim.removeBuff(t, 'kafka_domination')
          }
        }
        for (const target of targets) {
          if (target.dead || !target.dots.some(d => d.kind === 'Shock')) continue
          sim.hit(self, target, { type: 'dot', mult: 0.75, elem: 'Lightning', canCrit: false, label: 'Tremble' })
        }
      },
      onTargetAttacked(sim, self, attacker, target) {
        if (attacker === self || attacker.side !== 'enemy' || target.side !== 'ally') return
        if (target.dead || !target.dots.some(d => d.kind === 'Shock')) return
        const rt = sim.rt(self)
        const actionId = sim.logger.getActionContext()?.actionId ?? 0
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
      { id: 'sam_supernova', name: 'DHGDR: Supernova Overload', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.7, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.8, turns: 3, chance: 1.2 },
      ] },
    ],
    ai: new PatternAI(['sam_fiery', 'sam_heavenly', 'sam_scorched', 'sam_supernova', 'sam_heavenly']),
    passive: (() => {
      const SECONDARY = 'sam_secondary'
      const MOLTEN = 'sam_molten_energy'
      const COMBUST = 'sam_combusted_sp'
      const exit = (sim: SimApi, self: Unit, reason: string): void => {
        if (!self.buffs.some(b => b.id === SECONDARY)) return
        sim.removeBuff(self, SECONDARY)
        sim.removeBuff(self, MOLTEN)
        for (const a of sim.allies('ally')) if (a.kind === 'char') sim.removeBuff(a, COMBUST)
        sim.addBuff(self, { id: 'sam_vulnerable', name: 'Secondary Combustion dispelled', mods: [{ stat: 'vulnAll', value: 0.5 }], turns: 1, sourceId: self.id, debuff: true })
        sim.gainSp(sim.maxSp)
        sim.log(`${self.name} exits Secondary Combustion (${reason})`)
      }
      return {
        onSpawn(sim, self) {
          sim.addBuff(self, { id: SECONDARY, name: 'Secondary Combustion', mods: [], turns: Infinity, sourceId: self.id })
          sim.addBuff(self, { id: MOLTEN, name: 'Molten Energy', mods: [], stacks: 5, maxStacks: 5, turns: Infinity, sourceId: self.id })
          for (const a of sim.allies('ally')) {
            if (a.kind !== 'char') continue
            sim.addBuff(a, { id: COMBUST, name: 'Combusted Skill Points', mods: [{ stat: 'inHeal', value: -0.9 }], turns: Infinity, sourceId: self.id, debuff: true })
          }
        },
        onPlayerAbility(sim, self, actor, kind) {
          if (kind !== 'skill' || !self.buffs.some(b => b.id === SECONDARY)) return
          if (!sim.spentSpThisAction()) return
          const hpLoss = Math.round(self.base.atk * 1.6)
          if (hpLoss > 0) sim.hpChange(actor, -hpLoss, 'true')
          const lastHit = [...sim.logger.events].reverse()
            .find(e => e.type === 'DAMAGE_DEALT' && e.sourceId === actor.id && Number(e.payload?.amount) > 0)
          const echo = Math.round(Number(lastHit?.payload?.amount ?? 0) * 0.30)
          if (echo > 0) sim.hit(self, actor, { type: 'dot', elem: 'Fire', flat: echo, canCrit: false, label: 'SGE: Molten Core' })
          const energy = self.buffs.find(b => b.id === MOLTEN)
          if (energy) {
            const before = energy.stacks ?? 5
            energy.stacks = Math.max(0, before - 1)
            sim.log(`${self.name} Molten Energy ${before} -> ${energy.stacks}`, { type: 'STAT_CHANGED', target: self.name, targetId: self.id, payload: { stat: 'moltenEnergy', before, after: energy.stacks } })
            if (energy.stacks <= 0) exit(sim, self, 'Molten Energy depleted')
          }
        },
        onBreak(sim, self) { exit(sim, self, 'Weakness Break') },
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
      { id: 'sublime_splendor', name: 'Splendor, Like Clouds Cresting the Sky', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 3.0, elem: 'Fire' }] },
      { id: 'sublime_thunder', name: 'Thunder From the Distance', targetRule: 'random', effects: [{ op: 'bounce', mult: 2.0, hits: 6, elem: 'Lightning' }] },
      { id: 'sublime_surge', name: 'Surge Across the Leagues', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'sublime_illumination', name: 'Illumination of the Month of Fortune', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'sublime_thunderclap', name: 'Thunderclap, Quake of Mount and Seas', targetRule: 'aoe', cast: 1, effects: [{ op: 'aoe', mult: 2.5, elem: 'Lightning' }] },
      { id: 'sublime_discharge', name: 'Discharge', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['sublime_three', 'sublime_flame', 'sublime_exhalation', 'sublime_splendor', 'sublime_thunder', 'sublime_surge', 'sublime_illumination', 'sublime_thunderclap', 'sublime_discharge']),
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
    ],
    ai: new PatternAI(['idol_beat', 'idol_net', 'idol_mic']),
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
      { id: 'svarog_embrace', name: 'Oppressive Embrace', targetRule: 'single', effects: [
        { op: 'atrophy', fromMaxHp: 0.5, to: 'targets', elem: 'Physical', label: 'Oppressive Embrace' },
        { op: 'debuff', buff: { id: 'svarog_restrain', name: 'Restrained', mods: [], turns: 2 } },
      ] },
      { id: 'svarog_field', name: 'Disabling Field', targetRule: 'single', targetBuff: 'svarog_restrain', effects: [
        { op: 'atrophy', fromMaxHp: 0.5, to: 'targets', elem: 'Physical', label: 'Disabling Field' },
      ] },
      { id: 'svarog_overload', name: 'Overload Warning', targetRule: 'aoe', cast: 1, effects: [
        // Raw: "Auxiliary Robot Arm Unit enters Overload mode ... will cast Controlled Blasting in
        // its next action": the boss deploys/commands its Arm Unit instead of dealing AoE itself.
        { op: 'summon', names: ['Auxiliary Robot Arm Unit'], count: 1 },
        { op: 'buff', to: 'allies', onlyName: 'Auxiliary Robot Arm Unit', buff: { id: ARM_OVERLOAD, name: 'Overload Mode', mods: [], turns: 2 } },
        { op: 'dispelAllies', id: 'svarog_restrain' },
      ] },
    ],
    ai: new PatternAI(['svarog_boost', 'svarog_overload', 'svarog_embrace', 'svarog_field', 'svarog_beam', 'svarog_punch']),
    // "When this unit has their Weakness Broken, dispels the Restrain status from the target."
    passive: {
      onBreak(sim, self) {
        for (const a of sim.allies('ally')) {
          if (a.dead) continue
          if (!a.buffs.some(b => b.id === 'svarog_restrain')) continue
          sim.dispel(a, self) // Restrain has no removable flag: dispel() finds it and emits DISPELLED
          sim.log(`${self.name} Weakness Broken — Restrain dispelled from ${a.name}`)
        }
      },
    },
  },
  // Swarm: True Sting (Boss, Wind): Time to Battle single 250% + 2 Wind Shear stacks; War Gear single
  // 300% (immediate Wind Shear tick is not modelled); Cyclonic Swarm AoE 200% + Wind Shear; Ready
  // Order charge -> authored AoE 200%. Deviation: Propagation / Meiotic Division summons (Lesser
  // Sting / True Sting spawns) and Entomon Eulogy are not modelled.
  'Swarm: True Sting': {
    abilities: [
      { id: 'sting_battle', name: 'Time to Battle', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.5, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, stacks: 2, turns: 3, chance: 1.0 },
      ] },
      { id: 'sting_wargear', name: 'War Gear', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Wind' }] },
      { id: 'sting_cyclonic', name: 'Cyclonic Swarm', targetRule: 'aoe', effects: [
        { op: 'aoe', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, turns: 3, chance: 1.0 },
      ] },
      { id: 'sting_ready', name: 'Ready Order', targetRule: 'self', cast: 1, effects: [] },
      { id: 'sting_onslaught', name: 'Swarm Onslaught', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Wind' }, { op: 'dot', kind: 'WindShear', mult: 0.5, turns: 3, chance: 1.0 }] },
      { id: 'sting_wingflap', name: 'Wingflap', targetRule: 'single', effects: [
        { op: 'attack', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, turns: 3, chance: 1.0 },
      ] },
      // Propagation: spawns True Stings; Meiotic Division produces one spawn of itself (2-turn cadence).
      { id: 'sting_propagation', name: 'Propagation', targetRule: 'self', cooldown: 2, require: { noAllyName: 'Swarm: True Sting' }, effects: [
        { op: 'summon', names: ['Swarm: True Sting'], count: 1 },
      ] },
      { id: 'sting_meiotic', name: 'Meiotic Division', targetRule: 'self', cooldown: 2, effects: [
        { op: 'summon', names: ['Swarm: True Sting'], count: 1 },
      ] },
    ],
    ai: new PatternAI(['sting_battle', 'sting_wargear', 'sting_cyclonic', 'sting_ready', 'sting_onslaught', 'sting_wingflap', 'sting_propagation', 'sting_meiotic']),
    // Entomon Eulogy: on the killing blow, deals 40% of this unit's Max HP as Wind DMG to every
    // living player character and raises their DMG taken by 10% per stack (1 turn).
    passive: {
      onKilled(sim, self) {
        for (const a of sim.allies('ally')) {
          if (a.kind !== 'char' || a.dead) continue
          sim.hit(self, a, { type: 'basic', elem: 'Wind', flat: Math.round(self.maxHp * 0.40), toughDmg: 10, canCrit: false, label: 'Entomon Eulogy' })
          sim.addBuff(a, { id: 'sting_eulogy_vuln', name: 'Entomon Eulogy', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 1, debuff: true, sourceId: self.id } as never)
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
  'Ten Stonehearts: Aventurine of Stratagems': {
    abilities: [
      { id: 'avent_heavy', name: 'Heavy Stakes', targetRule: 'single', effects: [{ op: 'attack', mult: 3.5, elem: 'Imaginary' }] },
      { id: 'avent_invest', name: 'Distributed Investment', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.1, hits: 5, elem: 'Imaginary' }] },
      { id: 'avent_fountain', name: 'Points Fountain', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Imaginary' }, { op: 'drainEnergyFlat', amount: 10 }] },
      { id: 'avent_loser', name: "The Loser's Time Is Over", targetRule: 'single', effects: [{ op: 'attack', mult: 5.7, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.0 }] },
      { id: 'avent_winner', name: 'The Winner Takes It All', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.7, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.0 }] },
    ],
    ai: new PatternAI(['avent_winner', 'avent_loser', 'avent_fountain', 'avent_heavy', 'avent_invest']),
    // Stratagems' Wagering: each Aventurine turn resolves one Gamble per living character —
    // winners gain Favored by Fortune (+50% DMG), losers get Down on Your Luck (+20% DMG taken).
    passive: {
      onTurnStart(sim, self) {
        for (const target of sim.allies('ally')) {
          if (target.kind !== 'char' || target.dead) continue
          if (sim.rng() < 0.5) {
            sim.addBuff(target, { id: 'favored_by_fortune', name: 'Favored by Fortune', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: 1, sourceId: self.id })
            sim.log(`${target.name} wins the Gamble: Favored by Fortune`)
          } else {
            sim.addBuff(target, { id: 'down_on_your_luck', name: 'Down on Your Luck', mods: [{ stat: 'vulnAll', value: 0.20 }], turns: 1, sourceId: self.id, debuff: true })
            sim.log(`${target.name} loses the Gamble: Down on Your Luck`)
          }
        }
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
      { id: 'avent_c_fountain', name: 'Points Fountain', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Imaginary' }, { op: 'drainEnergyFlat', amount: 20 }] },
      { id: 'avent_c_loser', name: "The Loser's Time Is Over", targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.0 }, { op: 'delay', pct: 0.20 }] },
      { id: 'avent_c_winner', name: 'The Winner Takes It All', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 5.0, elem: 'Imaginary' }, { op: 'control', kind: 'Imprisonment', turns: 1, chance: 1.0 }, { op: 'delay', pct: 0.20 }] },
      { id: 'avent_c_mad_party', name: "Big Spenders' Mad Party", targetRule: 'self', cooldown: 3, effects: [{ op: 'buff', to: 'self', buff: { id: 'avent_mad_party', name: "Big Spenders' Mad Party", mods: [], turns: 1 } }] },
    ],
    ai: new PatternAI(['avent_c_winner', 'avent_c_heavy', 'avent_c_invest', 'avent_c_fountain', 'avent_c_loser', 'avent_c_mad_party']),
    passive: {
      onSpawn(sim, self) { sim.rt(self).aventOdds = 1 },
      onTurnStart(sim, self) {
        const rt = sim.rt(self)
        const odds = Number(rt.aventOdds ?? 1)
        rt.aventOdds = Math.min(16, odds * 2)
        sim.addBuff(self, { id: 'deep_in_debt', name: 'Deep in Debt', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
        for (const target of sim.allies('ally')) {
          if (target.kind !== 'char' || target.dead) continue
          if (sim.rng() < 0.5) {
            sim.addBuff(target, { id: 'fenges_gift', name: "Fenge's Gift", mods: [{ stat: 'dmgAll', value: 0.15 }], turns: Infinity, stacks: odds, maxStacks: 99, sourceId: self.id })
            sim.log(`${target.name} wins the Gamble (odds ${odds}): Fenge's Gift +${odds} stacks`)
          } else {
            sim.addBuff(target, { id: 'fenges_curse', name: "Fenge's Curse", mods: [{ stat: 'vulnAll', value: 0.02 }], turns: Infinity, stacks: odds, maxStacks: 99, sourceId: self.id, debuff: true })
            sim.log(`${target.name} loses the Gamble (odds ${odds}): Fenge's Curse +${odds} stacks`)
          }
        }
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'avent_c_mad_party') return
        sim.rt(self).pendingAdvancePct = 0.60
        sim.log(`${self.name}: Big Spenders' Mad Party advances the next action by 60%`)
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
      { id: 'giver_spine', name: 'Worldsplitting Spine', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.6, adjMult: 1.4, elem: 'Imaginary' }] },
      { id: 'giver_survivors', name: 'Survivors Unto Dead Waters', targetRule: 'single', effects: [{ op: 'attack', mult: 2.8, elem: 'Imaginary' }] },
      { id: 'giver_pyre', name: 'Pyre of High Graves', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.8, elem: 'Imaginary' }] },
      { id: 'giver_ruination', name: 'Ruination of Night and Light', targetRule: 'random', effects: [{ op: 'bounce', mult: 0.9, hits: 4, elem: 'Imaginary' }] },
      { id: 'giver_woe', name: 'The Vanquished Behold Woe', targetRule: 'single', effects: [{ op: 'debuff', chance: 0.5, buff: { id: 'giver_woe', name: 'Woe', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 2 } }] },
    ],
    ai: new PatternAI(['giver_pyre', 'giver_spine', 'giver_survivors', 'giver_ruination', 'giver_woe']),
    passive: (() => {
      const armor = warArmor({ stacks: 7, shatterPct: 0.10, delayPct: 0.10, brokenPct: 0.01 })
      return {
        onSpawn(sim: SimApi, self: Unit) {
          armor.onSpawn!(sim, self)
          const chars = sim.units().filter(u => u.side === 'ally' && u.kind === 'char' && !u.dead)
          for (const u of chars) {
            applyGlory(sim, [u], { dmgAll: 0.30, err: 0.10 })
            sim.addBuff(u, { id: 'conquered', name: 'Conquered', mods: [{ stat: 'maxRestorablePct', value: -0.5 }], turns: Infinity, sourceId: self.id, debuff: true })
            sim.addBuff(u, { id: 'strife_fear', name: 'Strife-Granted Fear', mods: [], turns: Infinity, sourceId: self.id, debuff: true })
            const spec = enemyAtLevel('Conquer or Be Conquered', self.base.level)
            if (spec) {
              const add = sim.addEnemy({ ...spec, name: 'Conquer or Be Conquered', wave: (self as Unit & { wave?: number }).wave ?? 1 })
              sim.rt(add).giverOwnerId = u.id
            }
          }
          sim.log(`${self.name}: Glory applied (+30% DMG / +10% ERR per stack)`)
        },
        damageTakenMult(_sim: SimApi, _self: Unit, attacker: Unit) {
          return attacker.buffs.some(b => b.id === 'conquered') ? 2.0 : 1.0
        },
        onHitTaken(sim: SimApi, self: Unit, attacker: Unit, ability?: AbilityType) {
          armor.onHitTaken!(sim, self, attacker, ability)
        },
        onTurnStart(sim: SimApi, self: Unit) {
          // Glory to All Honorable Dead: Strife-Granted Fear is tied to Conquered; if the debuff was
          // cleansed, the Fear is dispelled on the next boss tick too.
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
    ],
    ai: new PatternAI(['show_holy', 'show_grace', 'show_admonishment', 'show_bright', 'show_flagellation', 'show_cup', 'show_calm']),
    sharedHpGroup: 'order_show',
    sharedHpMembers: /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/,
    onCountdownEnd(sim, self) {
      for (const puppet of sim.allies(self.side)) {
        if (puppet.dead || !/^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(puppet.name)) continue
        if (puppet.broken) sim.restoreToughness(puppet)
        while (sim.dispel(puppet)) { /* dispel every removable control debuff */ }
        sim.queueEnemyExtra(puppet)
      }
      // Dance for Synchrony: authored 200% ATK Physical to every living character (raw prints no
      // coefficient for this talent), followed by the puppet extra actions.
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
        const commandment = spawnEnemyCountdown(sim, self, 'Commandment', 70)
        sim.rt(self).showCommandmentId = commandment.id
        const link = () => {
          self.sharedHp = 'order_show'
          for (const u of sim.allies(self.side)) {
            if (!u.dead && /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name)) u.sharedHp = 'order_show'
          }
        }
        link()
        const rt = sim.rt(self)
        const puppets = sim.allies(self.side).filter(u => !u.dead && /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name))
        const pick = puppets.length ? puppets[sim.rngInt(puppets.length)] : undefined
        if (pick) sim.addBuff(pick, { id: 'impresario', name: 'Impresario', mods: [{ stat: 'spdPct', value: 0.10 }], turns: Infinity, sourceId: self.id })
        rt.showLink = link
      },
      onTurnStart(sim, self) {
        const isPuppet = (u: Unit): boolean => /^(?:"Past Confined and Caged"|"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords")/.test(u.name)
        const rt = sim.rt(self)
        if (typeof rt.showLink === 'function') (rt.showLink as () => void)()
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
          sim.hpChange(self, -Math.round(self.maxHp * 0.15), 'true')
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
      { id: 'ravaged_lance', name: 'Sky-Piercing Lance', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.2, hits: 4, elem: 'Imaginary' }] },
      { id: 'ravaged_spine', name: 'Worldsplitting Spine', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.2, adjMult: 1.8, elem: 'Imaginary' }] },
      { id: 'ravaged_survivors', name: 'Survivors Unto Dead Waters', targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Imaginary' }] },
      { id: 'ravaged_pyre', name: 'Pyre of High Graves', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.2, elem: 'Imaginary' }] },
      { id: 'ravaged_ruination', name: 'Ruination of Night and Light', targetRule: 'random', effects: [{ op: 'bounce', mult: 1.2, hits: 4, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['ravaged_flames', 'ravaged_survivors', 'ravaged_pyre', 'ravaged_hewing', 'ravaged_spine', 'ravaged_spear', 'ravaged_lance', 'ravaged_ruination']),
    passive: {
      onSpawn(sim, self) {
        for (const u of sim.units()) {
          if (u.side !== 'ally' || u.kind !== 'char' || u.dead) continue
          applyGlory(sim, [u], { critDmg: 0.02, perSp: true })
        }
        sim.log(`${self.name}: Glory applied (+2% CRIT DMG per stack, +1 per Skill Point)`)
      },
    },
  },
  // Unwaning Ageless Immortal (Boss, Lightning/Wind): the Abundant Ebon Deer kit re-skinned plus the
  // Celestial Arbor family. Wavering Bleat / Thunder-Shock single Lightning 350%; Caress of Wind AoE
  // Wind 280%; Punishing Bolts blast Lightning 300%/300%; Rite of Great Arbor Metamorphosis bounce
  // Wind 100%×3 + WindShear 100%; Guiding Vulturnus blast 150%/100% + WindShear 100%; Arboreal
  // Thorns single 100% + WindShear 100%; Hardy Leaf Sheath self DEF +200% + Toughness Protection. Deviation: the Pedicel
  // summons (Wintry Wind / Marple Leaf / Glorious Blooms / Lavish Fruits), Back to Life, Power of
  // Ascension/Sustenance/Leak and Heavenbound One And All are not modelled.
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
    ],
    ai: new PatternAI(['immortal_caress', 'immortal_punishing', 'immortal_bleat', 'immortal_thunder', 'immortal_vulturnus', 'immortal_rite', 'immortal_thorns', 'immortal_sheath']),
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
  // Wonder Forest's Banacademic Office Staff (Boss, Quantum/Fire): the boss of the Banacademic Office
  // advisor family — reuses the shared Classroom/Off-Class channel state machine and its constants.
  // Banascary Semester AoE Quantum 150% + Energy drain; Physical Banashment! Take This! blast Fire
  // 260%/200%; Banappiness Holiday / Break Time! Chaaarge! / Class Time! Sit Down! / Good Monkeys Get
  // Grades / Bad Monkeys Get Demerits / Change Banasyllabus mirror the advisor channels. Deviation:
  // Pride of the Monkey Pack, Banacademic Curriculum, Disrupt Banasyllabus' sub-field control and
  // Teach Monkeys a Banalesson are not modelled.
  "Wonder Forest's Banacademic Office Staff": {
    abilities: [
      { id: 'staff_banashment', name: 'Physical Banashment! Take This!', targetRule: 'blast', require: { buff: BANACADEMIC_CLASSROOM }, effects: [
        { op: 'blast', mult: 2.6, adjMult: 2.0, elem: 'Fire' },
        { op: 'dot', kind: 'Burn', mult: 0.5, stacks: 3, turns: 3, chance: 0.8 },
      ] },
      { id: 'staff_banascary', name: 'Banascary Semester', targetRule: 'aoe', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'aoe', mult: 1.5, elem: 'Quantum' }, { op: 'drainEnergyFlat', amount: 15 }] },
      { id: 'staff_banappiness', name: 'Banappiness Holiday', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'allyEnergyPct', pct: 0.5 }] },
      { id: 'staff_demerits', name: 'Bad Monkeys Get Demerits', targetRule: 'self', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'sp', delta: -1 }] },
      { id: 'staff_grades', name: 'Good Monkeys Get Grades', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'sp', delta: 2 }] },
      { id: 'staff_sitdown', name: 'Class Time! Sit Down!', targetRule: 'self', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'advance', pct: 0.5, to: 'allies' }] },
      { id: 'staff_charge', name: 'Break Time! Chaaarge!', targetRule: 'aoe', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'advance', pct: 0.5, to: 'targets' }] },
      { id: 'staff_change', name: 'Change Banasyllabus', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'dispelSelf', id: BANACADEMIC_OFFCLASS }, { op: 'buff', to: 'self', buff: { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity } }] },
      { id: 'staff_holiday', name: 'Monkey Yes! Holiday Activities!', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [
        { op: 'buff', to: 'allies', buff: { id: 'staff_holiday_atk', name: 'Monkey Yes! Holiday Activities!', mods: [{ stat: 'atkPct', value: 0.10 }], turns: 2, maxStacks: 2 } },
      ] },
    ],
    ai: new PatternAI(['staff_banashment', 'staff_banascary', 'staff_banappiness', 'staff_demerits', 'staff_grades', 'staff_sitdown', 'staff_charge', 'staff_change', 'staff_holiday']),
    sharedHpGroup: 'blaznana_pack',
    sharedHpMembers: /Blaznana|Banacademic/,
    onCountdownEnd(sim, self) {
      for (const u of sim.allies(self.side)) {
        if (u.dead || !/Blaznana|Banacademic/.test(u.name)) continue
        if (u.buffs.some(b => b.id === BANACADEMIC_OFFCLASS)) {
          sim.removeBuff(u, BANACADEMIC_OFFCLASS)
          sim.addBuff(u, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id })
        }
        while (sim.dispel(u)) { /* clear CC debuffs */ }
        if (u.broken) sim.restoreToughness(u)
      }
      sim.log(`${self.name}: End-of-Semester Dinner resolves`)
    },
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id })
        self.sharedHp = 'blaznana_pack'
      },
      onTurnStart(sim, self) {
        for (const u of sim.allies(self.side)) {
          if (!u.dead && /Blaznana|Banacademic/.test(u.name)) u.sharedHp = 'blaznana_pack'
        }
        const rt = sim.rt(self)
        if (!rt.staffDinnerAdded) {
          rt.staffDinnerAdded = true
          spawnEnemyCountdown(sim, self, 'End-of-Semester Dinner', self.base.spd, 0.25)
        }
      },
      onHitTaken(sim, self) { banacademicDisrupt(sim, self) },
      onAfterAttack(sim, self, targets, ability) {
        if (!ability?.id.startsWith('staff_') || ability.id === 'staff_change' || ability.id === 'staff_holiday') return
        for (const t of targets) {
          if (t.dead || sim.rng() >= 0.50) continue
          sim.addBuff(t, { id: 'staff_slow', name: 'Slow', mods: [{ stat: 'spdPct', value: -0.20 }], turns: 2, sourceId: self.id, debuff: true })
        }
      },
    },
  },
}
