import { PatternAI, sequenceAI, type EnemyBehavior } from './ai'
import { warArmor, adjacentFriendlyUnits, fleeCountdown, safeguard, moonRage, MOON_RAGE } from './passive'
import { applyBlackTideFever, REVEL_IN_DESTRUCTION } from '../combat/BlackTide'
import { ENEMY_BARRIER_BUFF_ID } from './defense'
import type { EnemyAbilityDefinition } from './ability'
import type { HitOpts, SimApi } from '../kit'
import type { Unit } from '../entities/Unit'

/** Thirty Million Cycles of Sin: damage to Mythos/Logos is also dealt to Anti-Creator. */
function mirrorToAntiCreator(sim: SimApi, self: Unit, attacker: Unit): void {
  if (!attacker || self.dead) return
  const last = [...sim.logger.events].reverse().find(e =>
    e.type === 'DAMAGE_DEALT' && e.targetId === self.id && e.sourceId === attacker.id)
  const dmg = Number((last?.payload as { amount?: number } | undefined)?.amount ?? 0)
  if (dmg <= 0) return
  const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Anti-Creator, Hatred Inundate'))
  if (!boss) return
  sim.hpChange(boss, -dmg, 'true')
  sim.log(`${boss.name}: Thirty Million Cycles of Sin - takes ${dmg} mirror DMG from ${self.name}`)
}

/** Mythos/Logos Grave Wound weakens (and jointly removes) their 50% damage reduction. */
function antiCreatorGraveWound(sim: SimApi, self: Unit): void {
  const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Anti-Creator, Hatred Inundate'))
  if (!boss) return
  const rt = sim.rt(boss) as Record<string, unknown>
  const names = new Set((rt.anticreatorGraveNames as string[] | undefined) ?? [])
  if (self.name.startsWith('Imprisoned Mythos')) names.add('mythos')
  if (self.name.startsWith('Manipulated Logos')) names.add('logos')
  rt.anticreatorGraveNames = [...names]
  const buff = boss.buffs.find(b => b.id === 'anticreator_cycles')
  if (names.size >= 2) {
    sim.removeBuff(boss, 'anticreator_cycles')
    sim.log(`${boss.name}: Thirty Million Cycles of Sin removed (both Mythos and Logos in Grave Wound)`)
  } else if (buff) {
    buff.mods = [{ stat: 'mitigation', value: 0.35 }]
    sim.log(`${boss.name}: Thirty Million Cycles of Sin weakened to 35% mitigation`)
  }
}

/** Mythos/Logos attacks contribute to Anti-Creator Amphorean Hatred (raw base gains). */
function antiCreatorHatredGain(sim: SimApi, self: Unit, ability: { id: string; name: string } | undefined, baseGain: number): void {
  if (!ability || baseGain <= 0) return
  const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Anti-Creator, Hatred Inundate'))
  if (!boss) return
  const allyChars = Math.max(1, Math.min(4, sim.allies('ally').filter(u => u.kind === 'char' && !u.dead).length))
  const allyMult = allyChars >= 4 ? 1.0 : allyChars === 3 ? 0.9 : allyChars === 2 ? 0.8 : 0.3
  const gain = Math.max(1, Math.round(baseGain * allyMult))
  const rt = sim.rt(boss) as Record<string, unknown>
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
        turns: Infinity, sourceId: boss.id, debuff: true,
      } as never)
    }
    sim.log(`${boss.name}: The Fall of Erudition at ${thresholds[descent - 1]}% Hatred — targets -${hpCut * 100}% Max HP, max SP -${spCut}`)
  }
  if (next >= 100) {
    rt.anticreatorHatred = 0
    rt.anticreatorForce = 'anticreator_ashes'
    sim.queueEnemyExtra(boss)
    sim.log(`${boss.name}: Amphorean Hatred reaches 100% — Ashes of All Begets Genesis: combat ends in defeat`)
    sim.forceDefeat('Amphorean Hatred — Ashes of All Begets Genesis')
  }
}

/** Decimator bones: killing blow is cancelled into healing/unselectable; Decimator loses 40 Toughness. */
function boneKilled(sim: SimApi, self: Unit, killer: Unit): void {
  const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Decimator, Karma'))
  if (!boss) return
  sim.applyFixedToughness(killer, boss, 'Imaginary', 40)
  sim.revive(self, Math.max(1, Math.floor(self.maxHp * 0.5)), boss)
  self.untargetable = true
  sim.addBuff(self, { id: 'sublime_healing', name: 'Healing', mods: [], turns: 2, sourceId: boss.id })
  sim.rt(self).sublimeHealTurns = 2
  sim.log(`${self.name}: killing blow - heals, becomes unselectable; ${boss.name} loses 40 Toughness`)
}

/** Hundred Eyes (Sublime): a killing blow on Shoot/Twig is cancelled into healing/unselectable;
 *  the boss still takes 40 Toughness DMG and the weather penalty. */
function eyeBoughKilled(sim: SimApi, self: Unit, killer: Unit): void {
  const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Sublime, Radiant'))
  if (!boss) return
  sim.applyFixedToughness(killer, boss, 'Imaginary', 40)
  const rt = sim.rt(boss) as Record<string, unknown>
  if (rt.sublimeIonization === true) {
    rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) - 5)
  } else if (Number(rt.sublimeTemp ?? 40) > 0) {
    const temp = Math.max(1, Math.floor(Number(rt.sublimeTemp) * 0.8))
    rt.sublimeTemp = temp
    const tb = boss.buffs.find(b => b.id === 'sublime_temperature')
    if (tb) tb.stacks = temp
  }
  sim.revive(self, Math.max(1, Math.floor(self.maxHp * 0.5)), boss)
  self.untargetable = true
  sim.addBuff(self, { id: 'sublime_healing', name: 'Healing', mods: [], turns: 2, sourceId: boss.id })
  sim.rt(self).sublimeHealTurns = 2
  sim.log(`${self.name}: Hundred Eyes killing blow - heals, becomes unselectable; ${boss.name} loses 40 Toughness`)
}
function eyeBoughTurnStart(sim: SimApi, self: Unit): void {
  if (!self.untargetable || !sim.hasBuff(self, 'sublime_healing')) return
  const rt = sim.rt(self) as Record<string, unknown>
  const left = Math.max(0, Number(rt.sublimeHealTurns ?? 1) - 1)
  rt.sublimeHealTurns = left
  if (left > 0) return
  sim.removeBuff(self, 'sublime_healing')
  self.untargetable = false
  if (self.hp < self.maxHp) sim.heal(self, self.maxHp - self.hp, self)
  sim.log(`${self.name}: healing complete - selectable again`)
}

/** Hundred Eyes / Remnants: damage dealt to this linked summon is mirrored to its boss. */
function mirrorLinkedDamage(sim: SimApi, self: Unit, attacker: Unit, bossPrefix: string): void {
  if (!attacker || self.dead) return
  const last = [...sim.logger.events].reverse().find(e =>
    e.type === 'DAMAGE_DEALT' && e.targetId === self.id && e.sourceId === attacker.id)
  const dmg = Number((last?.payload as { amount?: number } | undefined)?.amount ?? 0)
  if (dmg <= 0) return
  const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith(bossPrefix))
  if (!boss) return
  sim.hpChange(boss, -dmg, 'true')
  sim.log(`${boss.name}: loses ${dmg} HP from damage to ${self.name}`)
}

/** В§54 вЂ” production behaviors for ORDINARY enemies (rank `mob`), keyed by base name.
 *
 *  Values are read from `hsr-data/enemies.json` skills (name + tag + description); only mechanics
 *  the engine can express are modelled and every omission is a recorded deviation (`TODO.md` /
 *  the implementation matrix). A single authored behavior covers each enemy's base + mode variants
 *  (e.g. "Aether Spirit Enemy" / "Illusion"), which differ only in stats/mode вЂ” never behavior.
 *
 *  Batch 1 deliberately spans the shared op-set: plain single attack, Blast, AoE, ATK/%MaxHP DoT
 *  (Bleed/Shock/Wind Shear), stat debuffs (DEF down / DMG taken up), team heal, control
 *  (Imprisonment/Entanglement) and a War Armor carrier вЂ” proving the ops, not one enemy.
 *
 *  Known deviations (see TODO.md):
 *    - Debuff RES (parser/model вЂ” `parse.ts` / `types.ts` / `resolve.ts`, every rank): the raw
 *      per-enemy `debuffRes` table is parsed into `effectResistanceProfile` and now flows into combat
 *      (`Unit.debuffRes` via `endgame.ts` в†’ `EnemySpec` в†’ `Simulator.addEnemy`), where `debuffResMult`
 *      (StatResolver) multiplies the landing chance of a rolled DoT/CC by (1в€’category RES) Г-
 *      (1в€’Control RES) before the cap: `Base Г- (1+EHR) Г- (1в€’Effect RES) Г- (1в€’Debuff RES)`. Raw columns
 *      (headers empty in the dataset) are the wiki order Bleed / Burn / Frozen / Shock / Wind Shear /
 *      Entanglement / Imprisonment / Control Effects RES (Control multiplies on top for
 *      action-preventing debuffs); 157 / 379 records carry non-zero values. Residual deviation: (a)
 *      DoTs applied UNCONDITIONALLY (no `applyDebuff` roll вЂ” e.g. Jiaoqiu Ashen-Roast Burn, Hysilens
 *      zone-DoT) and (b) a rolled DoT whose kind is chosen at runtime (`applyTalentDot`, Hysilens
 *      Talent/Technique вЂ” 1вЂ“2 of WindShear/Bleed/Burn/Shock per roll) bypass Debuff RES, since the
 *      kind is unknown at the `rngf()` roll and gating it would resequence the seeded RNG; (c)
 *      break-inflicted debuffs bypass Debuff RES (guaranteed in canon too); (d) enemyв†’ally `control`
 *      ops target allies, who carry no profile. The per-level `effRes` stat remains the separate
 *      Effect RES term. Covered by
 *      `tests/regression/debuff-res.ts` + `tests/scenarios/interactions/debuff-res.ts`. Wiki source:
 *      `honkai-star-rail.fandom.com/wiki/Debuff_RES`.
 *    - Silvermane Cannoneer "Covering Support" (friendly follow-up on this unit's attack) is not
 *      modelled. Automaton Beetle "Barrier" uses the shared non-DoT attack-nullifying buff.
 *    - Grunt "Performance Boost", Voidranger: Eliminator "Detonated"/Overloaded, Voidranger:
 *      Distorter "Lock On", Imaginary Weaver "Defensive Position" charge and the War Armor buffs'
 *      conditional branches are not modelled.
 *    - Mara-Struck Soldier "Rejuvenate" (on-killing-blow 50% Max HP self-restore, once/battle) is
 *      modelled via the В§57 `onKilled` hook (revive cancels the death).
 *    - Entanglement / Imprisonment use the shared В§18 break-application shapes (delay + DoT), not
 *      their full per-stack delayed-damage formulas.
 *    - Batch 2: Astropolis Sentinel "Execute Justice" state is folded into a plain 2-step rotation;
 *      Grunt: Field Personnel "Performance Boost/Points" and Aggressive Reading Material
 *      "Book-Smart"/"Curse of Knowledge" talents (stateful DMG-taken/received modifiers keyed on
 *      team Punchline) are not modelled. Outrage/Safeguard/flee/summon mobs (Twig of Wintry
 *      Wind, Planeshred Claws, Worldpurge Tail, Nebula Devourer, Warp Trotter family, Twig of
 *      Marple Leaf / Lavish Fruits) are deferred to a later batch вЂ” they need Outrage control, a
 *      not-broken DMG-reduction state or flee/summon mechanics. (Twig of Glorious Blooms is now
 *      modelled in batch 3.)
 *    - Batch 3: Abundance Sprite: Golden Hound "Rebound Roar" (advance adjacent friendly units on a
 *      killing blow) вЂ” the advance magnitude is not in the raw data, so only Horn Gore is modelled.
 *      Lordly Trashcan "The Can's Tribulations" (stackable ATK buff, value hidden in a wiki Note)
 *      and "The Can's Creed" (weakness-implant / leave-on-break) are not modelled. Vagrant
 *      "Inspire" (friendly ATK +30% and act immediately) is not modelled (buff duration + the
 *      immediate-action primitive are treated as a later support batch). Automaton Spider "Timed
 *      Module" в†’ "Self-Exploding Module" charge is not modelled (the release skill is absent from
 *      the data); its "Chains of Destruction" killing-blow Fire burst IS modelled.
 *    - Batch 4: Elation "Punchline" talents ("Alloy Pommy" Circuit Malfunction, Mask-like drove) are
 *      a later Elation-support batch вЂ” not modelled. Entranced Ingenium: Obedient Dracolion
 *      "Lion's Roar" Weaken magnitude is absent from the data в†’ 10% (the shared Weakness-Break
 *      value) is used. Echo of Faded Dreams "Come In Incubo" (all DMG re-routed to Harmonious
 *      Choir) is a damage-redirect link в†’ not modelled. Twig of Marple Leaf's two variant "Leaf
 *      Hinging" ladders (250% vs 150% + Shock) collapse to the 250% strike. "The Honored" "Honors of
 *      the Red Queen" canon-buffs one named ally; the shared buff op can only reach the whole
 *      friendly side, so it buffs all allies. Ice Edge (Illusion) / Lance of
 *      the Eternal Freeze (Illusion) carry no multiplier in the data в†’ authored (see Batch 17).
 *    - Batch 5: the death-rattle family's non-burst halves are deferred вЂ” Dreamjolt Troupe's Bubble
 *      Hound "Hearty Revelry" DoT-taken stacks are not counted (only attacks drive `onHitTaken`), so
 *      the Libation Bleed stack count is capped at an authored 10; Furiae Philosopher "Just War"
 *      duration is absent from the data в†’ 2 turns; Gnaw Sting "Horn Clash" Entanglement-stack
 *      preference, Juvenile Sting "Meiotic Division" summon, Servant of Tides "Black Tide Fever" /
 *      "Respite By The Waters", Mirage Fizzle Kid "Mirage Rush" lock-on, "Speartip" "Soulfreed"
 *      state, Gnaw/Juvenile Sting stacking DMG-taken values are not modelled. Lesser Sting (Charge в†’
 *      absent "Bursting Detonation"), Hallucinogenic Mermaid (value-less Ice burst + "Glacial
 *      Erosion"), Abundance/Destruction Lotus and Disciples of Sanctus Medicus: Internal Alchemist
 *      (SP/Energy ops + external-entity targets + conditional marks) are deferred.
 *    - Batch 6 (lotus family + SP primitive): adds the shared `sp {delta}` op (drains/restores the
 *      team Skill Point pool, clamped 0..max) and the `onTurnStart` passive hook. Abundance Lotus
 *      "Non-Living" (target Energy в€’5) and Destruction Lotus "Bloom"/"Repose"/"Black Prana's
 *      Return"/"Safeguard" are not modelled; "Prana-Siphon" is modelled as an incoming-heal
 *      reduction (`inHeal`). Dreamjolt Troupe's Spring Loader's Effect-RES reduction is now modelled
 *      as an `effRes` debuff (closed 17-10-2026): `applyDebuff`/`effectResOf` (StatResolver) resolve
 *      Effect RES from the static field PLUS `effRes` buff mods. Black Tide's Corroded Axe "Fire of
 *      Vengeance" (even split) / "Bitter Fracture" (on-ally-defeat), and Daythunder Raven "Heat It
 *      Up"/"Polarization" (temperature / Thunderclouds) are not modelled.
 *    - Batch 7 (Trotter family + flee primitive): the shared `fleeCountdown` passive (one count per
 *      OWN turn в†’ `sim.flee`, a leave-battle that is NOT a kill) models the whole "Scared в†’ Run в†’
 *      Escaped" ladder. The flavor talents are not modelled (they need team-reaction infra):
 *      Trotter of Abundance "CвЂ”Cure You" (own-HP-share heal of an attacked friendly), Trotter of
 *      Destruction "TвЂ”Taking Revenge" (AoE counter at 55% ATK per friendly unit attacked, max 5),
 *      Trotter of Preservation "PвЂ”Protect You" (team-wide damage-nullifying stacks at battle start),
 *      and the panic-turn "Toughness cannot be reduced + CC immune" hardening (the trotter flees on
 *      the Run state's turn anyway).
 *    - Batch 8 (Lock-On + self-cleanse + ally-target family): adds the shared `lockon` op (pin one
 *      random living character as the forced target of every living attacker + vulnerability mark,
 *      via `addTargetOverride`) and the `dispelSelf` op ("Thermal Barrier"). Voidranger:
 *      Distorter "Detonated" (75% debuff marker) and Voidranger: Eliminator "Detonated (3 uses)" are
 *      modelled as inert marker debuffs (no described effect). Commerce Trotter SPD boost magnitude
 *      is absent from the raw data в†’ authored 10% Г-1 turn; Automaton Beetle "Barrier to ANOTHER
 *      friendly" is approximated as a shield on the whole friendly side (the shared `shield` op has
 *      no single-friendly recipient); Furiae Archer has no multiplier in the data в†’ 100%/round stand-in
*      (Weeping Arrow now uses bounce priority/repeat-bonus/hitsWhenNoBuff; "armor 0 в†’ 1 round" modeled).
*    - Batch 9 (state/telegraph + death-shield family): Mara-Struck Warden "Maddening" starts the
*      battle Maddened (infinite marker buff gating the Sever-only rotation); the Chop (200%) mode
*      that returns after a dispel is not modelled (the revert needs a buff-removal hook). The
*      Corrosion conversions ("Fated End" on Black Tide's Decrepit Bow and Tide-Eroded Blade) are
*      modelled as on-attack passives (50% of reduced HP; raw omits %). SD Civilian Mechatron "Boosting Strength" в†’ "Windmill Defacer" is modelled as
*      the В§55 cast telegraph; "IFF Systems Malfunction" (act immediately after being attacked) and
*      the Punchline granted to the target team are not modelled. Comediologist "Tragic Core"
*      (death-rattle shield for all allies) has no magnitude in the data в†’ authored 50% Max HP;
 *      "Comedian Ensemble" (shared action order) is not modelled.
 *    - Batch 10 (Dreamjolt Troupe channel/kill-reward family): Fortune Seller "Dreamjolt Prizepool"
 *      is modelled via the В§54 killing-blow type (Basic/DoT в†’ +2 SP; Skill/FUA в†’ +20 team Energy;
 *      Ultimate в†’ +20 Energy and +2 SP); the reward numbers are authored (the data gives the type
 *      table, not the magnitudes). Mr. Domescreen and Ternary Assimilation Unit run an explicit
 *      2-channel state machine (Surprise/Fright marker buffs) keyed by the new В§54 `require` AI gate;
 *      "Channel Crossover" (counter-switch when attacked) is approximated as a plain flip on any
 *      incoming hit вЂ” the "switch to the opposite of the attacker's expectation" branch is not
 *      modelled. Ternary spawns in the Fright channel (its kit has no Surprise ability; the extra
 *      Channel Switch step is a recorded deviation). Abundance Sprite: Wooden Lupus "Wolf Predation"
 *      = Lightning strike + Shock; "Rallying Howl" (summon a Shadow Jackhyache) is not modelled
 *      (enemy-side summon unsupported) and the Aether Spirit "Wolf Consumption" DoT-accelerate
 *      variant is deferred.
 *    - Batch 12 (Safeguard family вЂ” mob): adds the В§57 `onBreak` enemy passive hook (fired from
 *      `BreakResolver.fullBreak` after the Weakness-Break transition) and the shared `safeguard(...)`
 *      helper вЂ” while NOT Weakness-Broken the unit takes в€’R DMG (a `mitigation` buff), and on the
 *      break it is action-delayed and thereafter takes +V DMG (a `vulnAll` buff). Carriers:
 *      Planeshred Claws (Blast Wind 300%), Nebula Devourer (AoE Wind 240%), Worldpurge Tail (AoE Wind
 *      240%) and Memory Zone Meme "Heartbreaker" (single Physical 300%). Deviation: the Wind trio's
 *      raw text omits the R/D/V numbers в†’ the authored defaults 60%/75%/50% (the values Memory Zone
 *      Meme "Heartbreaker" states) are used. Memory Zone Meme "Shell of Faded Rage" (same Safeguard,
 *      plus an "Obscure Blaze" stack accumulator and an AoE) is deferred to a later batch.
 *    - Batch 14 (Wolftrooper pack вЂ” Moon Rage / Bloodlust): adds the shared `moonRage(...)` passive.
 *      "Lupine Maw" is one shared Bloodlust counter across every "Moon Rage-capable" ally (each
 *      capable ally's turn adds a stack to the whole pack); at 6 the pack enters Moon Rage (SPD up),
 *      a countdown later dispels it pack-wide, and a unit's own Weakness Break also clears its Rage.
 *      Carriers: Eclipse Wolftrooper (Gnaw 280% Physical; +self-heal 40% Max HP while raging) and
 *      Sableclaw Wolftrooper (Massacre Blast 180%; guaranteed Bleed while raging). Deviation: the
 *      Moon Rage SPD value and the countdown length are absent from the data в†’ +20% / 2 own turns;
 *      the Action-Order countdown entity is approximated by a per-unit timer, and Bloodlust is fed
 *      only by capable allies' turns (non-capable allies' attacks do not count).
 *    - Batch 15 (diverse reuse): Dreamjolt Troupe's Winder Goon (Charge в†’ advance every OTHER ally
 *      100% + single 250%), Wraith Warden (single 250% + 35% Reverberation marker), Hallucinogenic
 *      Mermaid (AoE Ice 100% + Ice death-rattle that also inflicts Glacial Erosion), and Furiae
 *      Troupe (Blast Imaginary 300%/200% + War Song marker + the shared `warArmor` Polis Protector).
 *      New primitive: `advance {to:'alliesOther'}` (allies except the actor).
 *    - Batch 16: The Long Arms of Sorrow (single/Blast Quantum rotation), Lesser Sting (charge в†’
 *      Wind strike + all-allies death-rattle), Ichor Memosprite: Canine (Imaginary 260% + spawn /
 *      adjacency "Hemotort Stain" marker). The elite Memory Zone Meme "Shell of Faded Rage"
 *      (Safeguard + Obscure Blaze rotation) lives in `profiles.ts`.
 *    - Batch 17 (Illusion variants + support/redirect/death-state markers): adds the shared
 *      `buff { to:'allyRandom' }` recipient (one random living ally). Carriers: Ice Edge (Illusion)
 *      1/2 and Lance of the Eternal Freeze (Illusion) 1/2 (AoE Ice, multiplier authored to match their
 *      non-Illusion counterparts), Meteoric Eagle (single Wind 200% + a Stormride marker on one ally вЂ”
 *      the end-of-turn extra action is not modelled), Ichor Memosprite: Pheasant (single Imaginary 280%
 *      + a side-wide "Hemotort Resonance" marker вЂ” the reactive follow-up attack is not modelled),
 *      Security Doggo (single Physical 250% + a Fealty marker on one ally вЂ” the DMG-redirect is not
 *      modelled), and Magical Girl Troupe (single Lightning 280% + the Rainy/Sunny death-states; the
 *      Elation switch is not modelled so it always dies Rainy and runs the 5-bounce + Shock death-rattle,
 *      Shock chance authored 100% from "high chance").
 *    - Batch 18 (arena/Khaslana adds + elemental status + support markers): adds the `oneOf` effect
 *      (seeded random pick of one sub-effect) and the `alliesOther` recipient. Carriers: Shadow of
 *      "Hatred" (AoE Physical, "minor" в†’ 150%; the Khaslana HP-loss-on-create is not modelled), Twig of
 *      Wintry Wind (single Wind 200% + Wind Shear 50%/2t + an "Outrage" marker вЂ” the Outrage control is
 *      not modelled, duration authored 2t), Furbo Journalist (single Imaginary 200%; "Ugly Close-Up"
 *      Punchline is not modelled), Illwish Lotus (Wicked Grin `dmgAll` +10%/stack max 10 to one ally,
 *      magnitude authored; recipient approximated as a random ally; "Fatal Mockery" not modelled),
 *      Autonomous Wand (single Quantum 200% + a `oneOf` Happiness Charm: self ATK +50% / advance all
 *      allies 50% / Strong Reverberation on the other allies; "Magic of Smiles" is not modelled),
 *      Memory Zone Meme "Insatiable Vanity" (Deception's Crown marker on one ally, dispelled on the
 *      unit's death; the possession effects are not modelled), and the skill-less Dried Lacrimal Bone /
 *      Languid Ethmoid Bone (authored default single Physical 150%).
 *    - Batch 19 (state/resource supports, sub-field ports, summon adds): no new primitives вЂ” reuse of
 *      `require`, `cast`, `control`, `guard`-style `controlImmune`, `dispelSelf`, `buff.to`. Carriers:
 *      Black Tide Council (Lurking self-marker + Physical 250% + a `require`-gated Physical 450% that
 *      dispels Lurking; the "cannot be primary target" stealth and "Flawed" are not modelled),
 *      Auxiliary Robot Arm Unit (Restrain в‰€ `control` Imprisonment + Physical 50% + a 50% hit + a
 *      charge telegraph; the %Target-Max-HP DMG is authored as ATK 50%, and the Overloadв†’Controlled
 *      Blasting and Restrain-cleanse are not modelled), "The Shield" (self Shield 15% Max HP + a Barrier
 *      on one ally; the killing-blow Barrier and Soulfreed branch are not modelled),
 *      Long-Shattered Vessel (Blast 50%/25% + AoE 50%, CC-resist via onSpawn `controlImmune`; the
 *      Corrosion / Flame-Reaver summon interactions are not modelled), Twig of Lavish Fruits (Crude /
 *      Mellow Fruits charge в†’ a stackable marker; the Energy feed to the Ebon Deer is not modelled),
 *      Shoot of Hundred Eyes / Twig of Hundred Eyes (skill-less в†’ authored single Physical 150%),
 *      Output Port 1 (Ally Gratuity `resPenAll` +5%/stack max 4 to its own allies; the "Ally
 *      Popularity" sub-field trigger is not modelled), Output Port 2 (Bleeding Followers modelled as a
 *      в€’10% DMG-dealt debuff on one target; the Enemy Gratuity removal is not modelled).
 *    - Batch 20 (final ordinary mobs вЂ” Talent-only / special-state residuals): "All or Nothing"
 *      (self `mitigation` 1.0 immune-to-DMG; the Gamble / random roll and "Bet" are not modelled),
 *      "All or Nothing: Double Fortune" (`fleeCountdown(1)`; "Double Bet" not modelled), "Spirithief"
 *      Bartholos (self `mitigation` 0.90 + brainteaser marker + onKilled +20% DMG to the player team;
 *      the ATK-type response, delay-on-solve and 35%-Max-HP self-damage are not modelled), Conquer or
 *      Be Conquered (no-op turn + self `vulnAll` 1.0; the conditional gate and the killing-blow HP
 *      drain of "The Giver..." are not modelled), Imprisoned Mythos / Manipulated Logos (real attack
 *      rotations + an "Immortal" onKilled that revives full HP and advances all targets 20% / grants
 *      15% Max Energy; the "Anti-Creator" charge resolution and Action-Lock dispel are not modelled),
 *      Memory Zone Meme "Something In The Mirror" (self-transform marker; the ability/stat copy is not
 *      modelled), Sombrous Sepulcher (no-op turn; the 5-HP-bar lifecycle and Morbid-Dream restoration
 *      are not modelled), and The Conquered (no-op turn + shared `warArmor`; the Glory-stack depletion
 *      and killing-blow branch are not modelled). */

/** a panic turn that deals nothing вЂ” the trotter "acts" by spooking instead of attacking */
const trotterPanic = (id: string, name: string): EnemyAbilityDefinition => ({ id, name, targetRule: 'self', effects: [] })

/** the two Mr. Domescreen / Ternary channel marker-buff ids */
const CH_SURPRISE = 'domescreen_surprise_channel'
const CH_FRIGHT = 'domescreen_fright_channel'

/** В§54 Banacademic Office channel marker-buff ids вЂ” shared by the three advisor mobs (`mob-profiles`)
 *  AND the Charmony BananAdvisor elite (`profiles.ts`), which is why they are exported. */
export const BANACADEMIC_CLASSROOM = 'banacademic_classroom'
export const BANACADEMIC_OFFCLASS = 'banacademic_offclass'

/** В§54 "Disrupt Banasyllabus": a Banacademic Office unit switches Classroom в†’ Off-Class when it is
 *  attacked (the Classroom в†’ Off reaction; the Off в†’ Classroom return is the explicit "Change
 *  Banasyllabus" ability). Shared by all four advisor profiles. */
export function banacademicDisrupt(sim: SimApi, self: Unit): void {
  if (self.buffs.some(b => b.id === 'banacademic_tutoring')) return
  if (!self.buffs.some(b => b.id === BANACADEMIC_CLASSROOM)) return
  sim.removeBuff(self, BANACADEMIC_CLASSROOM)
  sim.addBuff(self, { id: BANACADEMIC_OFFCLASS, name: 'Off-Class Channel', mods: [], turns: Infinity, sourceId: self.id })
  sim.log(`${self.name}'s Disrupt Banasyllabus - switches to the Off-Class Channel`)
}

/** В§57 War Song marker (Furiae Troupe "Praise Nikador"), shared by the profile's onSpawn and skill. */
const FURIAE_WARSONG = 'furiae_warsong'

export const ARM_OVERLOAD = 'arm_overload'

function clearCrown(sim: SimApi, self: Unit): void {
  for (const t of sim.allies(self.side)) {
    sim.removeBuff(t, 'deception_crown')
    sim.removeBuff(t, 'deception_crown_break')
  }
}

export const MOB_BEHAVIORS: Record<string, EnemyBehavior> = {
  // ---- Physical single-attack family (Solwarn/Jarilo-VI) -----------------------------------
  'Silvermane Soldier': {
    abilities: [
      {
        id: 'soldier_charge', name: 'Tireless Charge', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Physical' },
          { op: 'debuff', chance: 1.0, buff: { id: 'soldier_defdown', name: 'DEF Reduced', mods: [{ stat: 'defRed', value: 0.5 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['soldier_charge']),
  },
  'Silvermane Gunner': {
    abilities: [
      {
        id: 'gunner_grenade', name: 'Piercing Grenade', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Physical' },
          { op: 'dot', kind: 'Bleed', fromMaxHp: 0.15, turns: 2, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['gunner_grenade']),
  },
  'Silvermane Cannoneer': {
    abilities: [
      { id: 'cannoneer_support', name: 'Covering Support', targetRule: 'self', effects: [{ op: 'support', to: 'allyRandomOther' }] },
      { id: 'cannoneer_barrage', name: 'Barrage', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.3, adjMult: 1.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['cannoneer_support', 'cannoneer_barrage']),
    passive: {
      onAllyAttack(sim, self, attacker, targets) {
        if (sim.rt(self).supportTargetId !== attacker.id) return
        const primary = targets.find(t => !t.dead)
        if (!primary) return
        sim.hitBlast(self, primary, { type: 'fua', mult: 2.2, elem: 'Physical', label: 'Covering Support' }, { type: 'fua', mult: 1.5, elem: 'Physical', label: 'Covering Support' })
      },
    },
  },

  // ---- Imaginary Voidrangers ---------------------------------------------------------------
  'Voidranger: Reaver': {
    abilities: [
      { id: 'reaver_blade', name: 'Hunting Blade', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'reaver_vortex', name: 'Vortex Leap', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.5, adjMult: 1.5, elem: 'Imaginary' }] },
    ],
    ai: new PatternAI(['reaver_blade', 'reaver_vortex']),
  },

  // ---- Wind / DoT family -------------------------------------------------------------------
  'Mara-Struck Soldier': {
    abilities: [
      {
        id: 'mara_tailwind', name: 'Callous Tailwind', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Wind' },
          { op: 'dot', kind: 'WindShear', mult: 0.5, stacks: 2, turns: 3, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['mara_tailwind']),
    // Rejuvenate: on a killing blow, restore 50% Max HP instead of dying вЂ” once per battle. The
    // В§57 onKilled hook revives the unit, so Lifecycle.kill sees it survive and grants no kill
    // credit (the flag lives in the per-battle runtime bag, which survives the death/revive).
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'rebirth', name: 'Rebirth', mods: [], turns: Infinity, sourceId: self.id })
      },
      onKilled(sim, self) {
        const bag = sim.rt(self)
        if (bag.rejuvenated) return
        bag.rejuvenated = true
        const hp = Math.floor(self.maxHp * 0.5)
        sim.revive(self, hp, self)
        sim.log(`${self.name} Rejuvenate restores ${hp} HP (once per battle)`)
      },
    },
  },
  'Cloud Knights Patroller': {
    abilities: [
      {
        id: 'ckp_cloudedge', name: 'Cloud Edge', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.5, elem: 'Wind' },
          { op: 'debuff', chance: 1.0, buff: { id: 'ckp_vuln', name: 'DMG taken up', mods: [{ stat: 'vulnAll', value: 0.25 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['ckp_cloudedge']),
  },

  // ---- Elemental spawns --------------------------------------------------------------------
  Flamespawn: {
    abilities: [{ id: 'flamespawn_distract', name: 'Distract', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Fire' }] }],
    ai: new PatternAI(['flamespawn_distract']),
  },
  Frostspawn: {
    abilities: [{ id: 'frostspawn_distract', name: 'Distract', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Ice' }] }],
    ai: new PatternAI(['frostspawn_distract']),
  },
  Windspawn: {
    abilities: [
      {
        id: 'windspawn_windpath', name: 'Windpath', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.5, elem: 'Wind' },
          { op: 'dot', kind: 'WindShear', mult: 0.8, turns: 2, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['windspawn_windpath']),
  },
  Thunderspawn: {
    abilities: [
      {
        id: 'thunderspawn_flash', name: 'Thunderflash', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.5, elem: 'Lightning' },
          { op: 'dot', kind: 'Shock', mult: 0.8, turns: 2, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['thunderspawn_flash']),
  },

  // ---- Quantum / Imaginary control family --------------------------------------------------
  "Dawn's Left Hand": {
    abilities: [
      { id: 'dawn_hammer', name: 'Fallen Forge Hammer', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
      {
        id: 'dawn_visit', name: "Fallen Star's Visit", targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.15, elem: 'Quantum' },
          { op: 'control', kind: 'Entanglement', chance: 0.30, turns: 1, mult: 0.5, delayPct: 0.30 },
        ],
      },
      {
        id: 'dawn_dark', name: 'When the Dawn Is Dark', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 1.6, hits: 2, elem: 'Quantum' },
          { op: 'control', kind: 'Entanglement', chance: 0.50, turns: 1, mult: 0.5, delayPct: 0.30 },
        ],
      },
    ],
    ai: new PatternAI(['dawn_hammer', 'dawn_visit', 'dawn_dark']),
  },
  "Disaster's Right Hand": {
    abilities: [
      { id: 'disaster_tear', name: 'Calamity Tear', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.35, elem: 'Imaginary' }] },
      {
        id: 'disaster_cuts', name: 'Tough Cuts', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 1.5, elem: 'Imaginary' },
          { op: 'control', kind: 'Imprisonment', chance: 0.20, turns: 1 },
        ],
      },
      {
        id: 'disaster_tyranny', name: 'The Breakdown of Tyranny', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 1.0, elem: 'Imaginary' },
          { op: 'aoe', mult: 1.0, elem: 'Imaginary' },
          { op: 'control', kind: 'Imprisonment', chance: 0.25, turns: 1 },
        ],
      },
    ],
    ai: new PatternAI(['disaster_tear', 'disaster_cuts', 'disaster_tyranny']),
  },
  'Imaginary Weaver': {
    abilities: [
      { id: 'weaver_carolbeam', name: 'Carolbeam', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'weaver_carolburst', name: 'Carolburst', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'weaver_reverberating', name: 'Reverberating Carol', targetRule: 'blast', effects: [
        { op: 'blast', mult: 1.8, adjMult: 1.8, elem: 'Imaginary' },
        { op: 'buff', to: 'self', buff: { id: 'weaver_defensive', name: 'Defensive Position', mods: [], turns: 2 } },
      ] },
      { id: 'weaver_carolburst_charged', name: 'Carolburst', targetRule: 'single', require: { buff: 'weaver_defensive' }, effects: [
        { op: 'attack', mult: 4.5, elem: 'Imaginary' },
        { op: 'dispelSelf', id: 'weaver_defensive' },
      ] },
    ],
    ai: new PatternAI(['weaver_reverberating', 'weaver_carolburst_charged', 'weaver_carolbeam', 'weaver_carolburst']),
    // Imaginary Armor: reduced DMG from attacks whose element is not a Weakness Type.
    passive: {
      damageTakenMult(_sim, self, attacker) {
        if (!attacker || attacker.side !== 'ally') return 1
        return self.weaknesses.includes(attacker.elem) ? 1 : 0.5
      },
    },
  },

  // ---- Support / healer --------------------------------------------------------------------
  'Automaton Hound': {
    abilities: [
      { id: 'hound_strike', name: 'Vertical Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] },
      { id: 'hound_heal', name: 'Self-Healing Module', targetRule: 'self', effects: [{ op: 'heal', frac: 0.25, of: 'actor', to: 'allies' }] },
    ],
    ai: new PatternAI(['hound_strike', 'hound_strike', 'hound_heal']),
  },
  'Grunt: Security Personnel': {
    abilities: [
      { id: 'grunt_security', name: 'Appeal', targetRule: 'blast', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['grunt_security']),
    // Performance Boost: gains 1 Performance Point after unleashing an attack; seized when defeated.
    passive: {
      onAfterAttack(sim, self) {
        sim.addBuff(self, { id: 'grunt_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
      onKilled(sim, self, killer) {
        const b = self.buffs.find(x => x.id === 'grunt_points')
        if (!b || killer.dead || killer.side !== 'ally' || killer.kind !== 'char') return
        sim.addBuff(killer, { id: 'performance_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: b.stacks ?? 1, maxStacks: 99, sourceId: self.id })
      },
    },
  },

  // ---- War Armor carrier (Polis Protector) -------------------------------------------------
  'Furiae Warrior': {
    abilities: [
      {
        id: 'furiae_collision', name: 'Collision of the Third Orbit', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Physical' },
        ],
      },
    ],
    ai: new PatternAI(['furiae_collision']),
    passive: {
      ...warArmor({ stacks: 3, dmgReduction: 0.10, shatterPct: 0.30, brokenPct: 0.10, delayPct: 0.30, energyPct: 0.06 }),
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'furiae_collision') return
        const armor = self.buffs.find(b => b.id === 'warArmor')
        const armorStacks = armor?.stacks ?? 0
        if (armorStacks > 0) {
          for (const t of targets) {
            if (t.dead) continue
            sim.applyDebuff(self, t, 0.40, () => sim.addBuff(t, { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2, sourceId: self.id, debuff: true }), 'Reverberation')
          }
        } else {
          sim.addBuff(self, { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2, sourceId: self.id, debuff: true })
        }
      },
    },
  },

  // ---- Batch 2 вЂ” element-specific strikers (plain single attack / delay / single DoT) --------
  Antibaryon: {
    abilities: [{ id: 'antibaryon_obliterate', name: 'Obliterate', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Imaginary' }] }],
    ai: new PatternAI(['antibaryon_obliterate']),
  },
  Baryon: {
    abilities: [{ id: 'baryon_obliterate', name: 'Obliterate', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Quantum' }] }],
    ai: new PatternAI(['baryon_obliterate']),
  },
  'Flying Sword': {
    abilities: [{ id: 'flyingsword_jadecarve', name: 'Jadecarve Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 2.4, elem: 'Ice' }] }],
    ai: new PatternAI(['flyingsword_jadecarve']),
  },
  'Everwinter Shadewalker': {
    abilities: [
      {
        id: 'everwinter_frostcrush', name: 'Frost Crush', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Ice' },
          { op: 'delay', pct: 0.50 },
        ],
      },
    ],
    ai: new PatternAI(['everwinter_frostcrush']),
  },
  'Incineration Shadewalker': {
    abilities: [
      {
        id: 'incineration_scorching', name: 'Scorching Crush', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Fire' },
          { op: 'dot', kind: 'Burn', mult: 0.5, turns: 3, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['incineration_scorching']),
  },
  'Shadow Jackhyena': {
    abilities: [
      {
        id: 'jackhyena_wolfpredation', name: 'Wolf Predation', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Lightning' },
          { op: 'dot', kind: 'Shock', mult: 1.5, turns: 3, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['jackhyena_wolfpredation']),
  },

  // ---- Batch 2 вЂ” Assistant Graffiti trio (single attack + element-tied debuff/DoT) ----------
  'Assistant Graffiti: Slacker': {
    abilities: [
      {
        id: 'graffiti_slacker_delay', name: 'Go On, Delay More!', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Ice' },
          { op: 'debuff', chance: 1.0, buff: { id: 'graffiti_vuln', name: 'DMG taken up', mods: [{ stat: 'vulnAll', value: 0.30 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['graffiti_slacker_delay']),
  },
  'Assistant Graffiti: Rusher': {
    abilities: [
      {
        id: 'graffiti_rusher_doubletime', name: 'Quick, Double Time!', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Wind' },
          { op: 'dot', kind: 'WindShear', mult: 0.5, turns: 2, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['graffiti_rusher_doubletime']),
  },
  'Assistant Graffiti: Demander': {
    abilities: [
      {
        id: 'graffiti_demander_work', name: 'Move It, Get to Work!', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Lightning' },
          { op: 'dot', kind: 'Shock', mult: 0.7, turns: 2, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['graffiti_demander_work']),
  },

  // ---- Batch 2 вЂ” AoE debuffer --------------------------------------------------------------
  'Entranced Ingenium: Illumination Dragonfish': {
    abilities: [
      {
        id: 'dragonfish_luminosity', name: 'Nightly Luminosity', targetRule: 'aoe',
        effects: [
          { op: 'aoe', mult: 1.5, elem: 'Fire' },
          { op: 'debuff', chance: 0.80, buff: { id: 'dragonfish_defdown', name: 'DEF Reduced', mods: [{ stat: 'defRed', value: 0.30 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['dragonfish_luminosity']),
    // Candle Flame: on a killing blow, deal Fire DMG (40% of this unit's Max HP, 10 Toughness) and
    // a 30% DEF-down (2 turns) to ALL friendly units вЂ” the enemy side's own team (В§57 onKilled).
    passive: {
      onKilled(sim, self) {
        sim.runFollowUp({
          source: self.name,
          sourceId: self.id,
          abilityName: 'Candle Flame',
          deathRattle: true,
          provenance: {
            sourceKind: 'passive',
            abilityName: 'Candle Flame',
            triggeredByUnitId: self.id,
            triggeredByUnitName: self.name,
          },
        }, () => {
          const opts: HitOpts = { type: 'basic', scaleStat: 'hp', mult: 0.4, elem: 'Fire', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: 'Candle Flame' }
          for (const t of sim.allies(self.side)) {
            sim.hit(self, t, opts)
            if (!t.dead) sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'dragonfish_candle_defdown', name: 'DEF Reduced', mods: [{ stat: 'defRed', value: 0.30 }], turns: 2, sourceId: self.id, debuff: true }), 'Candle Flame')
          }
        })
      },
    },
  },

  // ---- Batch 2 вЂ” state-rotation striker ----------------------------------------------------
  // Canon "Unyielding, Relentless" alternates "What Descends From On High?" (150%) with
  // "Justice! Justice! Justice!" (200%) once in the "Execute Justice" state; modelled as the
  // observable 2-step damage rotation (the state flag itself is a recorded deviation).
  'Astropolis Sentinel': {
    abilities: [
      { id: 'astropolis_descends', name: 'What Descends From On High?', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Physical' }] },
      { id: 'astropolis_justice', name: 'Justice! Justice! Justice!', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['astropolis_descends', 'astropolis_justice']),
  },

  // ---- Batch 2 вЂ” plain Physical strikers ---------------------------------------------------
  'Grunt: Field Personnel': {
    abilities: [{ id: 'grunt_field_clockin', name: 'Clock In', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] }],
    ai: new PatternAI(['grunt_field_clockin']),
    // Performance Boost: gains 1 Performance Point after unleashing an attack; seized when defeated.
    passive: {
      onAfterAttack(sim, self) {
        sim.addBuff(self, { id: 'grunt_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: 1, maxStacks: 99, sourceId: self.id })
      },
      onKilled(sim, self, killer) {
        const b = self.buffs.find(x => x.id === 'grunt_points')
        if (!b || killer.dead || killer.side !== 'ally' || killer.kind !== 'char') return
        sim.addBuff(killer, { id: 'performance_points', name: 'Performance Points', mods: [], turns: Infinity, stacks: b.stacks ?? 1, maxStacks: 99, sourceId: self.id })
      },
    },
  },
  'Aggressive Reading Material': {
    abilities: [{ id: 'reading_readordie', name: 'Read Or Die!', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] }],
    ai: new PatternAI(['reading_readordie']),
    // Curse of Knowledge: starts Book-Smart (+50% DMG dealt, -50% DMG taken); dispelled by
    // Elation DMG or when the target team's Punchline reaches 20.
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'book_smart', name: 'Book-Smart', mods: [{ stat: 'dmgAll', value: 0.50 }, { stat: 'mitigation', value: 0.50 }], turns: Infinity, sourceId: self.id })
      },
      onTargetAttacked(sim, _self, attacker, target, _kind) {
        if (attacker.side !== 'ally') return
        const last = [...sim.logger.events].reverse().find(e => e.type === 'DAMAGE_DEALT' && e.targetId === target.id && e.sourceId === attacker.id)
        const atkType = String(last?.attackType ?? '')
        if (atkType === 'elation' && sim.hasBuff(target, 'book_smart')) {
          sim.removeBuff(target, 'book_smart')
          sim.log(`${target.name}: Curse of Knowledge dispelled (Elation DMG)`)
        }
      },
      onTurnStart(sim, self) {
        if (sim.hasBuff(self, 'book_smart') && sim.punchlinePool() >= 20) {
          sim.removeBuff(self, 'book_smart')
          sim.log(`${self.name}: Curse of Knowledge dispelled (Punchline 20)`)
        }
      },
    },
  },

  // ---- Batch 3 вЂ” on-killing-blow (death-rattle) family --------------------------------------
  'Automaton Spider': {
    abilities: [
      { id: 'spider_ram', name: 'Ram', targetRule: 'single', require: { noBuff: 'spider_timed' }, effects: [{ op: 'attack', mult: 2.0, elem: 'Physical' }] },
      { id: 'spider_timed', name: 'Timed Module', targetRule: 'self', require: { noBuff: 'spider_timed' }, effects: [
        { op: 'buff', to: 'self', buff: { id: 'spider_timed', name: 'Timed Module', mods: [], turns: 2 } },
      ] },
      { id: 'spider_explode', name: 'Self-Exploding Module', targetRule: 'blast', require: { buff: 'spider_timed' }, effects: [
        { op: 'blast', mult: 5.0, adjMult: 5.0, elem: 'Fire' },
        { op: 'selfDestruct' },
      ] },
    ],
    ai: new PatternAI(['spider_ram', 'spider_timed', 'spider_explode']),
    // Chains of Destruction: on a killing blow, deal Fire DMG (120% of this unit's Max HP, 20
    // Toughness) to the ADJACENT friendly units (its own neighbours).
    passive: {
      onKilled(sim, self) {
        const opts: HitOpts = { type: 'basic', scaleStat: 'hp', mult: 1.2, elem: 'Fire', toughDmg: 20, canCrit: false, fromDeadAttacker: true, label: 'Chains of Destruction' }
        for (const t of adjacentFriendlyUnits(sim, self)) sim.hit(self, t, opts)
      },
    },
  },
  'Abundance Sprite: Golden Hound': {
    abilities: [{ id: 'goldenhound_horngore', name: 'Horn Gore', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Wind' }] }],
    ai: new PatternAI(['goldenhound_horngore']),
    // Rebound Roar: on a killing blow, advances the friendly units adjacent to itself.
    passive: {
      onKilled(sim, self) {
        for (const u of adjacentFriendlyUnits(sim, self)) if (!u.dead) sim.advance(u, 0.20)
      },
    },
  },

  // ---- Batch 3 вЂ” support healer -------------------------------------------------------------
  'Twig of Glorious Blooms': {
    abilities: [{ id: 'twigblooms_lastspring', name: 'Last Spring', targetRule: 'self', effects: [{ op: 'heal', frac: 0.25, of: 'actor', to: 'allies' }] }],
    ai: new PatternAI(['twigblooms_lastspring']),
  },

  // ---- Batch 3 вЂ” plain Physical strikers ----------------------------------------------------
  // Lordly Trashcan "The Can's Tribulations" (stackable self-ATK buff, value in a wiki Note) and
  // "The Can's Creed" (weakness-implant / leave-on-break) are deviations; the single-target hit is
  // the observable attack.
  'Lordly Trashcan': {
    abilities: [{ id: 'trashcan_trials', name: "The Can's Trials", targetRule: 'single', effects: [{ op: 'attack', mult: 4.0, elem: 'Physical' }] }],
    ai: new PatternAI(['trashcan_trials']),
  },
  // Vagrant (mob, Physical): Shovel Attack single 250%; Inspire raises a friendly unit's ATK by
  // 30% and makes it act immediately (real Extra Action).
  Vagrant: {
    abilities: [
      { id: 'vagrant_shovel', name: 'Shovel Attack', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] },
      { id: 'vagrant_inspire', name: 'Inspire', targetRule: 'self', effects: [
        { op: 'buff', to: 'alliesOther', buff: { id: 'vagrant_inspire', name: 'Inspire', mods: [{ stat: 'atkPct', value: 0.30 }], turns: 2 } },
        { op: 'extraAction', to: 'allyRandomOther' },
      ] },
    ],
    ai: new PatternAI(['vagrant_inspire', 'vagrant_shovel']),
  },

  // ---- Batch 4 вЂ” single strike + elemental stat debuff / DoT --------------------------------
  'Entranced Ingenium: Golden Cloud Toad': {
    abilities: [
      {
        id: 'goldentoad_densefog', name: 'Dense Fog', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Imaginary' },
          { op: 'debuff', chance: 1.0, buff: { id: 'goldentoad_spddown', name: 'SPD Reduced', mods: [{ stat: 'spdDown', value: 0.30 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['goldentoad_densefog']),
  },
  // "Lion's Roar" (200%) applies Weaken (2 Turns); the raw data omits the magnitude в†’ 10%.
  'Entranced Ingenium: Obedient Dracolion': {
    abilities: [
      {
        id: 'dracolion_lionroar', name: "Lion's Roar", targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Fire' },
          { op: 'debuff', chance: 1.0, buff: { id: 'dracolion_weaken', name: 'Weakened', mods: [{ stat: 'weaken', value: 0.10 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['dracolion_lionroar']),
  },
  // "Dance Invite" (250%) + 50% chance to inflict Bleed (20% Target Max HP, 2 Turns).
  "Dreamjolt Troupe's Birdskull": {
    abilities: [
      {
        id: 'birdskull_dance', name: 'Dance Invite', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.5, elem: 'Physical' },
          { op: 'dot', kind: 'Bleed', fromMaxHp: 0.20, turns: 2, chance: 0.5 },
        ],
      },
    ],
    ai: new PatternAI(['birdskull_dance']),
  },
  // "Dirt Water Slinging" (Impair, 200%) + DEF в€’50% (2 Turns); "Housecleaning" is the plain strike.
  '"Alloy Pommy"': {
    abilities: [
      { id: 'pommy_housecleaning', name: 'Housecleaning', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Quantum' }] },
      {
        id: 'pommy_dirtwater', name: 'Dirt Water Slinging', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.0, elem: 'Quantum' },
          { op: 'debuff', chance: 1.0, buff: { id: 'pommy_defdown', name: 'DEF Reduced', mods: [{ stat: 'defRed', value: 0.50 }], turns: 2 } },
        ],
      },
    ],
    ai: new PatternAI(['pommy_housecleaning', 'pommy_dirtwater']),
    passive: {
      onAfterAttack(sim, self, targets) {
        if (!targets.some(t => t.dead)) return
        sim.gainPunchline?.(5, self)
        sim.log(`${self.name}: Circuit Malfunction grants 5 Punchline`)
      },
    },
  },

  // ---- Batch 4 вЂ” single strike + action delay -----------------------------------------------
  'Echo of Faded Dreams': {
    abilities: [
      {
        id: 'echofaded_afflitto', name: 'Afflitto', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.0, elem: 'Imaginary' },
          { op: 'delay', pct: 0.05 },
        ],
      },
    ],
    ai: new PatternAI(['echofaded_afflitto']),
  },
  'Memory Zone Meme "Allseer"': {
    abilities: [
      {
        id: 'allseer_glare', name: 'Glare of the Other', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 2.5, elem: 'Quantum' },
          { op: 'delay', pct: 0.20 },
        ],
      },
    ],
    ai: new PatternAI(['allseer_glare']),
  },

  // ---- Batch 4 вЂ” bounce ----------------------------------------------------------------------
  'Disciples of Sanctus Medicus: Ballistarius': {
    abilities: [
      { id: 'ballistarius_crossbow', name: 'Mounted Crossbow', targetRule: 'single', effects: [{ op: 'bounce', mult: 1.0, hits: 6, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['ballistarius_crossbow']),
  },

  // ---- Batch 4 вЂ” elemental AoE strikers ------------------------------------------------------
  'Ice Edge (1)': {
    abilities: [{ id: 'iceedge1_icywind', name: 'Icy Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Ice' }] }],
    ai: new PatternAI(['iceedge1_icywind']),
  },
  'Ice Edge (2)': {
    abilities: [{ id: 'iceedge2_icywind', name: 'Icy Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Ice' }] }],
    ai: new PatternAI(['iceedge2_icywind']),
  },
  'Lance of the Eternal Freeze (1)': {
    abilities: [{ id: 'lance1_eternalfreeze', name: 'Eternal Freeze', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] }],
    ai: new PatternAI(['lance1_eternalfreeze']),
  },
  'Lance of the Eternal Freeze (2)': {
    abilities: [{ id: 'lance2_eternalfreeze', name: 'Eternal Freeze', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] }],
    ai: new PatternAI(['lance2_eternalfreeze']),
  },

  // ---- Batch 4 вЂ” buffer + killing-blow support -----------------------------------------------
  // "Iridescent Beam" (250%) + "Focused Charge" (friendly ATK +30%, 2 Turns). On a killing blow the
  // enemy team's Energy is regenerated (15) for the targets (the player team) вЂ” В§57 onKilled.
  'Mask of No Thought': {
    abilities: [
      { id: 'mask_beam', name: 'Iridescent Beam', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Imaginary' }] },
      { id: 'mask_charge', name: 'Focused Charge', targetRule: 'self', effects: [{ op: 'buff', to: 'allies', buff: { id: 'mask_atkup', name: 'ATK Up', mods: [{ stat: 'atkPct', value: 0.30 }], turns: 2 } }] },
    ],
    ai: new PatternAI(['mask_beam', 'mask_charge']),
    passive: {
      onKilled(sim) {
        for (const a of sim.allies('ally')) sim.gainEnergyFlat(a, 15)
      },
    },
  },
  // "Honors of the Red Queen" (friendly DMG +12%, 3 Turns). On a killing blow the attacker is
  // granted DMG +20% (3 Turns) вЂ” В§57 onKilled. Canon names a single ally; the shared buff op covers
  // the whole friendly side.
  '"The Honored"': {
    abilities: [
      { id: 'honored_redqueen', name: 'Honors of the Red Queen', targetRule: 'self', effects: [{ op: 'buff', to: 'allies', buff: { id: 'honored_dmgup', name: 'DMG Boost', mods: [{ stat: 'dmgAll', value: 0.12 }], turns: 3 } }] },
    ],
    ai: new PatternAI(['honored_redqueen']),
    passive: {
      onKilled(sim, self, killer) {
        if (killer.dead === true) return
        sim.addBuff(killer, { id: 'honored_stone', name: 'DMG Boost', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: 3, sourceId: self.id })
      },
    },
  },

  // ---- Batch 4 вЂ” buffer + counter ------------------------------------------------------------
  // "Engender" (friendly ATK +20%, 2 Turns) + "Retaliation" (enters Counter: a Lightning "Leaf
  // Hinging" strike, 250%). The two variant Leaf Hinging ladders collapse to the 250% strike.
  'Twig of Marple Leaf': {
    abilities: [
      { id: 'marple_engender', name: 'Engender', targetRule: 'self', effects: [{ op: 'buff', to: 'allies', buff: { id: 'marple_atkup', name: 'ATK Up', mods: [{ stat: 'atkPct', value: 0.20 }], turns: 2 } }] },
      {
        id: 'marple_retaliation', name: 'Retaliation', targetRule: 'self',
        effects: [{ op: 'counter', ability: { id: 'marple_leafhinging', name: 'Leaf Hinging', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }] }, exit: 'once' }],
      },
    ],
    ai: new PatternAI(['marple_engender', 'marple_retaliation']),
  },

  // ---- Batch 5 вЂ” death-rattle family (onKilled) ----------------------------------------------
  // "Drink Invite" single Physical 250%. "Hearty Revelry" grants a SoulGlad Revel stack (+50% DMG
  // dealt) on every attack taken or DoT received; "Libation of Sweetness" on a killing blow hits
  // adjacent friendly units (Physical 1% Max HP + 10 Toughness), grants +30% SPD (2 Turns) and a
  // Bleed (2.5% Target Max HP per stack, stacks = SoulGlad Revel count, 2 Turns).
  "Dreamjolt Troupe's Bubble Hound": (() => {
    const gainRevel = (sim: SimApi, self: Unit): void => {
      const bag = sim.rt(self)
      bag.revel = Math.min(10, ((bag.revel as number) ?? 0) + 1)
      sim.addBuff(self, { id: 'bubblehound_revel', name: 'SoulGlad Revel', mods: [{ stat: 'dmgAll', value: 0.50 }], turns: Infinity, stacks: 1, maxStacks: 10, sourceId: self.id })
    }
    return {
    abilities: [{ id: 'bubblehound_invite', name: 'Drink Invite', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] }],

    ai: new PatternAI(['bubblehound_invite']),
    passive: {
      onHitTaken(sim, self) { gainRevel(sim, self) },
      onDotTaken(sim, self) { gainRevel(sim, self) },
      onKilled(sim, self) {
        const stacks = Math.min(4, Math.max(1, (sim.rt(self).revel as number) ?? 1))
        for (const t of adjacentFriendlyUnits(sim, self)) {
          sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.01, elem: 'Physical', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: 'Libation of Sweetness' })
          if (t.dead) continue
          sim.addBuff(t, { id: 'bubblehound_spdup', name: 'SPD Up', mods: [{ stat: 'spdPct', value: 0.30 }], turns: 2, sourceId: self.id })
          sim.applyDot(t, { kind: 'Bleed', elem: 'Physical', turns: 2, baseDmg: Math.floor(t.maxHp * 0.025), stacks, sourceUnit: self })
        }
      },
    },
    }
  })(),
  // "War, Father of All" single Physical 300%; "Just War" buffs one friendly unit (SPD +30%, DMG
  // +30% вЂ” duration absent from the data в†’ 2 Turns; canon names one ally, the buff op covers the
  // side). War Armor as Furiae Warrior; "Proselytize" on a killing blow grants the attacker SPD
  // +30% and DMG +30% (2 Turns).
  'Furiae Philosopher': {
    abilities: [
      { id: 'philosopher_father', name: 'War, Father of All', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] },
      { id: 'philosopher_justwar', name: 'Just War', targetRule: 'self', effects: [{ op: 'buff', to: 'allies', buff: { id: 'philosopher_justwar_buff', name: 'Proselytize', mods: [{ stat: 'spdPct', value: 0.30 }, { stat: 'dmgAll', value: 0.30 }], turns: 2 } }] },
    ],
    ai: new PatternAI(['philosopher_justwar', 'philosopher_father']),
    passive: {
      ...warArmor({ stacks: 3, dmgReduction: 0.10, shatterPct: 0.30, brokenPct: 0.10, delayPct: 0.30, energyPct: 0.06 }),
      onKilled(sim, self, killer) {
        if (killer.dead === true) return
        sim.addBuff(killer, { id: 'philosopher_spdup', name: 'SPD Up', mods: [{ stat: 'spdPct', value: 0.30 }], turns: 2, sourceId: self.id })
        sim.addBuff(killer, { id: 'philosopher_dmgup', name: 'DMG Boost', mods: [{ stat: 'dmgAll', value: 0.30 }], turns: 2, sourceId: self.id })
      },
    },
  },
  // "Horn Clash" single Quantum 320% (Entanglement-stack preference not modelled). "Decay Eulogy"
  // on a killing blow hits all friendly units (Quantum 60% Max HP + 10 Toughness) and, at 100% base
  // chance, increases their DMG taken (+10%, 3 Turns).
  'Gnaw Sting': {
    abilities: [{ id: 'gnawsting_hornclash', name: 'Horn Clash', targetRule: 'single', effects: [{ op: 'attack', mult: 3.2, elem: 'Quantum' }] }],
    ai: new PatternAI(['gnawsting_hornclash']),
    passive: {
      onKilled(sim, self) {
        for (const t of sim.allies(self.side)) {
          sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.6, elem: 'Quantum', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: 'Decay Eulogy' })
          if (t.dead) continue
          sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'gnawsting_vuln', name: 'DMG taken up', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, sourceId: self.id, debuff: true }), 'Decay Eulogy')
        }
      },
    },
  },
  // "Wingflap" single Wind 200% + Wind Shear; "Entomon Eulogy" on a killing blow hits all friendly
  // units (Wind 50% Max HP + 10 Toughness) and increases their DMG taken (+10%, 3 Turns). "Meiotic
  // Division" spawns one copy of itself with a 2-turn cooldown.
  'Juvenile Sting': {
    abilities: [{
      id: 'juvenile_wingflap', name: 'Wingflap', targetRule: 'single',
      effects: [
        { op: 'attack', mult: 2.0, elem: 'Wind' },
        { op: 'dot', kind: 'WindShear', mult: 0.5, turns: 3, chance: 1.0 },
      ],
    }, {
      id: 'juvenile_meiotic', name: 'Meiotic Division', targetRule: 'self', cooldown: 2,
      effects: [{ op: 'summon', names: ['Juvenile Sting'], count: 1 }],
    }],
    ai: new PatternAI(['juvenile_wingflap', 'juvenile_meiotic']),
    passive: {
      onKilled(sim, self) {
        for (const t of sim.allies(self.side)) {
          sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.5, elem: 'Wind', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: 'Entomon Eulogy' })
          if (t.dead) continue
          sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'juvenile_vuln', name: 'DMG taken up', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, sourceId: self.id, debuff: true }), 'Entomon Eulogy')
        }
      },
    },
  },
  // "Undine's Fluttering Hem" AoE Ice 180%; "River of Souls' Intolerable Solitude" on a killing
  // blow hits all friendly units (Ice 15% Max HP + 10 Toughness). "Black Tide Fever" is applied by
  // "Undine's Fluttering Hem" while the pack is in "Revel in Destruction".
  'Servant of Tides': {
    abilities: [{ id: 'servant_undine', name: "Undine's Fluttering Hem", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.8, elem: 'Ice' }] }],
    ai: new PatternAI(['servant_undine']),
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'servant_undine' && sim.hasBuff(self, REVEL_IN_DESTRUCTION)) applyBlackTideFever(sim, self, targets, 0.7)
      },
      onKilled(sim, self) {
        for (const t of sim.allies(self.side)) sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.15, elem: 'Ice', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: "River of Souls' Intolerable Solitude" })
      },
    },
  },
  // "Rumination of Putrid Dream" single Quantum 200%; "Such Is the Fate of Bubbles" on a killing
  // blow hits adjacent friendly units (Quantum 20% Max HP + 10 Toughness). "Mirage Rush" is not
  // modelled.
  'Mirage Fizzle Kid': {
    abilities: [{ id: 'miragekid_rumination', name: 'Rumination of Putrid Dream', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Quantum' }] }],
    ai: new PatternAI(['miragekid_rumination']),
    passive: {
      onKilled(sim, self) {
        for (const t of adjacentFriendlyUnits(sim, self)) sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.20, elem: 'Quantum', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: 'Such Is the Fate of Bubbles' })
      },
    },
  },
  // "So Cometh Beauty's Knight" AoE Physical 240%; "Amor of Destined Death" on a killing blow hits
  // all friendly units (Physical 60% Max HP + 10 Toughness). The "Soulfreed" state (boosted values,
  // variant ladders 60/40/20% Max HP) is not modelled вЂ” the base 60% variant is used.
  '"Speartip"': {
    abilities: [
      { id: 'speartip_knight', name: "So Cometh Beauty's Knight", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.4, elem: 'Physical' }] },
      { id: 'speartip_knight_sf', name: "So Cometh Beauty's Knight", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Physical' }] },
    ],
    ai: { choose(sim, actor, _rt, behavior) {
      const freed = actor.buffs.some(b => b.id === 'soulfreed') || sim.allies(actor.side).some(u => !u.dead && u.buffs.some(b => b.id === 'soulfreed'))
      return behavior.abilities.find(a => a.id === (freed ? 'speartip_knight_sf' : 'speartip_knight'))
    } },
    passive: {
      onKilled(sim, self) {
        const freed = self.buffs.some(b => b.id === 'soulfreed') || sim.allies(self.side).some(u => !u.dead && u.buffs.some(b => b.id === 'soulfreed'))
        const mult = freed ? 0.8 : 0.6
        const tough = freed ? 20 : 10
        for (const t of sim.allies(self.side)) sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult, elem: 'Physical', toughDmg: tough, canCrit: false, fromDeadAttacker: true, label: 'Amor of Destined Death' })
      },
    },
  },

  // ---- Batch 6 вЂ” lotus family + shared `sp` op ------------------------------------------------
  // "Samsara" reduces the team Skill Point pool by 1 (shared `sp` op). "Mend" heals 50% Max HP at
  // the start of each turn (`onTurnStart`). "Moksha" on a killing blow restores 3 Skill Points;
  // "Non-Destructing" regenerates 10 Energy for the player team. "Non-Living" (target Energy в€’5) is
  // not modelled.
  'Abundance Lotus': {
    abilities: [{ id: 'lotus_samsara', name: 'Samsara', targetRule: 'self', effects: [{ op: 'sp', delta: -1 }] }],
    ai: new PatternAI(['lotus_samsara']),
    passive: {
      onTurnStart(sim, self) { if (self.hp < self.maxHp) sim.heal(self, Math.floor(self.maxHp * 0.5), self) },
      onKilled(sim) {
        sim.gainSp(3)
        for (const a of sim.allies('ally')) sim.gainEnergyFlat(a, 10)
      },
    },
  },
  // "Black Prana's Snare": 100% base chance to inflict Prana-Siphon (Recoverable HP Reduction 40%,
  // 2 Turns) вЂ” modelled as an incoming-heal reduction. "Bloom"/"Repose"/"Black Prana's Return"/
  // "Safeguard" are not modelled.
  'Destruction Lotus': {
    abilities: [{
      id: 'lotus_snare', name: "Black Prana's Snare", targetRule: 'single',
      effects: [{ op: 'debuff', chance: 1.0, buff: { id: 'lotus_pranasiphon', name: 'Prana-Siphon', mods: [{ stat: 'inHeal', value: -0.40 }], turns: 2 } }],
    }],
    ai: new PatternAI(['lotus_snare']),
  },
  // "Throw Die" single Physical 250% with 100% Base Chance to reduce the target's Effect RES 20%.
  // The reduction is a `debuff` op on `effRes` (2 turns, the shared duration default), now that
  // `applyDebuff`/`effectResOf` resolve Effect RES from the static field PLUS `effRes` buff mods.
  // duration not stated in raw
  "Dreamjolt Troupe's Spring Loader": {
    abilities: [{
      id: 'springloader_throwdie', name: 'Throw Die', targetRule: 'single',
      effects: [
        { op: 'attack', mult: 2.5, elem: 'Physical' },
        { op: 'debuff', chance: 1.0, buff: { id: 'springloader_effres', name: 'Effect RES Reduced', mods: [{ stat: 'effRes', value: -0.20 }], turns: 2 } },
      ],
    }],
    ai: new PatternAI(['springloader_throwdie']),
  },
  // "Seeding Core" marks a target with Spur of Thunderwoe (inert debuff); "Thundering Reign" single
  // Lightning 250%; "Core Rupture" on a killing blow deals Lightning 450% to every target carrying
  // the mark, then removes it.
  'Disciples of Sanctus Medicus: Internal Alchemist': {
    abilities: [
      // mark is a special enemy mechanic (gates Core Rupture) вЂ” unremovable so a cleanse cannot disable it
      { id: 'alchemist_seed', name: 'Seeding Core', targetRule: 'single', effects: [{ op: 'debuff', chance: 1.0, buff: { id: 'spur_thunderwoe', name: 'Spur of Thunderwoe', mods: [], turns: Infinity, unremovable: true } }] },
      { id: 'alchemist_reign', name: 'Thundering Reign', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }] },
    ],
    ai: new PatternAI(['alchemist_seed', 'alchemist_reign']),
    passive: {
      onKilled(sim, self) {
        for (const t of sim.allies('ally')) {
          if (!t.buffs.some(b => b.id === 'spur_thunderwoe')) continue
          sim.hit(self, t, { type: 'basic', mult: 4.5, elem: 'Lightning', canCrit: false, fromDeadAttacker: true, label: 'Core Rupture' })
          sim.removeBuff(t, 'spur_thunderwoe')
        }
      },
    },
  },
  // "Wrathful Blazing Axe" single Fire 300%. "Fire of Vengeance" even-split 1400% Fire.
  // Bitter Fracture: when another friendly unit is defeated, immediately takes an action and
  // uses Fire of Vengeance; only one Corroded Axe's talent may trigger at a time.
  "Black Tide's Corroded Axe": {
    abilities: [
      { id: 'corrodedaxe_wrathful', name: 'Wrathful Blazing Axe', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Fire' }] },
      { id: 'corrodedaxe_vengeance', name: 'Fire of Vengeance', targetRule: 'self', effects: [{ op: 'distribute', mult: 14.0, elem: 'Fire' }] },
    ],
    ai: {
      choose(sim, actor, _rt, behavior) {
        if (sim.hasBuff(actor, 'corrodedaxe_vengeance')) return behavior.abilities.find(a => a.id === 'corrodedaxe_vengeance')
        return behavior.abilities.find(a => a.id === 'corrodedaxe_wrathful')
      },
    },
    passive: {
      onAllyDeath(sim, self) {
        if (self.dead) return
        const others = sim.allies(self.side).filter(u => !u.dead && u.id !== self.id && u.name.startsWith("Black Tide's Corroded Axe"))
        if (others.some(u => sim.hasBuff(u, 'corrodedaxe_vengeance'))) return
        sim.addBuff(self, { id: 'corrodedaxe_vengeance', name: 'Bitter Fracture', mods: [], turns: 1, sourceId: self.id })
        sim.queueEnemyExtra(self)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'corrodedaxe_vengeance') sim.removeBuff(self, 'corrodedaxe_vengeance')
      },
    },
  },
  // "Discharge" single Lightning 250%. "Heat It Up" / "Polarization" (battlefield Temperature /
  // Thundercloud stacks) are not modelled.
  'Daythunder Raven': {
    abilities: [
      { id: 'raven_discharge', name: 'Discharge', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Lightning' }] },
      { id: 'raven_heat', name: 'Heat It Up', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'raven_heat_marker', name: 'Heat It Up', mods: [], turns: 1 } }] },
      { id: 'raven_polarization', name: 'Polarization', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'raven_polarization_marker', name: 'Polarization', mods: [], turns: 1 } }] },
    ],
    ai: sequenceAI(['raven_heat', 'raven_discharge', 'raven_polarization']),
    passive: {
      onHitTaken(sim, self, attacker) { mirrorLinkedDamage(sim, self, attacker, 'Sublime, Radiant') },
      onAfterAttack(sim, self, _targets, ability) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Sublime, Radiant'))
        if (!boss) return
        const rt = sim.rt(boss) as Record<string, unknown>
        if (ability?.id === 'raven_heat') {
          rt.sublimeTemp = Math.min(999, Number(rt.sublimeTemp ?? 40) + 10)
          const tb = boss.buffs.find(b => b.id === 'sublime_temperature')
          if (tb) tb.stacks = Number(rt.sublimeTemp)
          if (!sim.hasBuff(boss, 'sublime_raven_guard')) sim.addBuff(boss, { id: 'sublime_raven_guard', name: 'Toughness Protection', mods: [], turns: Infinity, toughnessImmune: true, sourceId: boss.id } as never)
          sim.log(`${self.name}: Heat It Up - Temperature ${rt.sublimeTemp}, Sublime gains Toughness Protection`)
        } else if (ability?.id === 'raven_polarization') {
          rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) + 10)
          sim.log(`${self.name}: Polarization - Thunderclouds ${rt.sublimeThunder}`)
        }
      },
      onBreak(sim, self) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Sublime, Radiant'))
        if (!boss) return
        const rt = sim.rt(boss) as Record<string, unknown>
        rt.sublimeTemp = Math.max(1, Number(rt.sublimeTemp ?? 40) - 10)
        rt.sublimeThunder = Math.max(0, Number(rt.sublimeThunder ?? 0) - 10)
        sim.removeBuff(boss, 'sublime_raven_guard')
        sim.log(`${self.name}: Weakness Break - Temperature ${rt.sublimeTemp}, Thunderclouds ${rt.sublimeThunder}`)
      },
      onKilled(sim, self) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Sublime, Radiant'))
        if (boss) sim.removeBuff(boss, 'sublime_raven_guard')
      },
    },
  },

  // ---- Batch 7: flee countdown-entity family (Treasure Trotters) ---------------------------
  // Trotter identity is the panic timer, not combat: "SвЂ”SвЂ”SвЂ”Scared" (flee in 2 turns) в†’
  // "Run... Run!" (panic, flee in 1) в†’ "Phew... Escaped" (flees). Shared `fleeCountdown` passive
  // decrements one count per OWN turn and calls the new `sim.flee` (a leave-battle that is NOT a
  // kill вЂ” no DEATH, no killer energy, no death-rattle). A Frozen trotter skips its turn before
  // `onTurnStart` runs, so its timer stalls вЂ” freezing genuinely stops the escape.
  // Flavor talents: Trotter of Abundance "CвЂ”Cure You" and Trotter of Destruction "TвЂ”Taking Revenge"
  // are modelled below. Trotter of Preservation "PвЂ”Protect You" (team-wide damage-nullifying stacks
  // on battle start) is NOT modelled. Deviation: the panic-turn "Toughness cannot be reduced + CC
  // immune" hardening is dropped вЂ” the trotter flees on that very turn.
  'Sequence Trotter': {
    abilities: [trotterPanic('trotter_scared', 'SвЂ”SвЂ”SвЂ”Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: fleeCountdown(2),
  },
  'Trot Tri': {
    abilities: [trotterPanic('trotter_scared', 'SвЂ”SвЂ”SвЂ”Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: fleeCountdown(2),
  },
  'Warp Trotter': {
    abilities: [trotterPanic('trotter_scared', 'SвЂ”SвЂ”SвЂ”Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: fleeCountdown(2),
  },
  'Trotter of Abundance': {
    abilities: [trotterPanic('trotter_scared', 'SвЂ”SвЂ”SвЂ”Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: (() => {
      const flee = fleeCountdown(2)
      return {
        ...flee,
        onAllyHitTaken(sim, self, ally, attacker) {
          if (self.dead || ally.dead || ally.id === self.id || self.hp <= 1) return
          const last = [...sim.logger.events].reverse().find(e => e.type === 'DAMAGE_DEALT' && e.targetId === ally.id && e.sourceId === attacker?.id)
          const lost = Number((last?.payload as { amount?: number } | undefined)?.amount ?? 0)
          if (lost <= 0) return
          const consume = Math.min(Math.floor(lost * 0.7), Math.max(0, self.hp - 1))
          if (consume <= 0) return
          sim.loseHp(self, consume, 'cost')
          sim.heal(ally, consume, self)
          sim.log(`${self.name}: C—Cure You consumes ${consume} HP to heal ${ally.name}`)
        },
      }
    })(),
  },
  'Trotter of Destruction': {
    abilities: [trotterPanic('trotter_scared', 'SвЂ”SвЂ”SвЂ”Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: (() => {
      const flee = fleeCountdown(2)
      const trigger = (sim: any, self: any, _attacker: any, ability?: string) => {
        if (self.dead || ability === 'fua') return
        const seq = sim.attackNo()
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.destructionSeq !== seq) {
          rt.destructionSeq = seq
          rt.destructionCount = 0
        }
        const n = Number(rt.destructionCount ?? 0)
        if (n >= 5) return
        rt.destructionCount = n + 1
        for (const t of sim.livingEnemiesOf(self)) {
          if (t.dead) continue
          sim.hit(self, t, { type: 'talent', scaleStat: 'atk', mult: 0.55, elem: self.elem ?? 'Physical', label: 'T—Taking Revenge' })
        }
      }
      return {
        ...flee,
        onHitTaken(sim, self, attacker, ability) { trigger(sim, self, attacker, ability) },
        onAllyHitTaken(sim, self, _ally, attacker, ability) { trigger(sim, self, attacker, ability) },
      }
    })(),
  },
  'Trotter of Preservation': {
    abilities: [trotterPanic('trotter_scared', 'S—S—S—Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: (() => {
      const flee = fleeCountdown(2)
      const apply = (sim: SimApi, self: Unit) => {
        const ref = sim.units().find(u => u.side === self.side && u.buffs.some(b => b.id === ENEMY_BARRIER_BUFF_ID && b.sharedBarrier))
        const stacks = ref?.buffs.find(b => b.id === ENEMY_BARRIER_BUFF_ID && b.sharedBarrier)?.stacks ?? 30
        for (const u of sim.units()) {
          if (u.side !== self.side || u.dead) continue
          if (u.buffs.some(b => b.id === ENEMY_BARRIER_BUFF_ID && b.sharedBarrier)) continue
          sim.addBuff(u, { id: ENEMY_BARRIER_BUFF_ID, name: 'P-Protect You', mods: [], stacks, maxStacks: 30, barrier: true, sharedBarrier: true, barrierIgnoreDot: true, sourceId: self.id, appliedById: self.id })
        }
      }
      return {
        ...flee,
        onSpawn(sim: SimApi, self: Unit) { flee.onSpawn?.(sim, self); apply(sim, self) },
        onTurnStart(sim: SimApi, self: Unit) { flee.onTurnStart?.(sim, self); apply(sim, self) },
      }
    })(),
  },
  'Trotter of Preservation (Giant)': {
    abilities: [trotterPanic('trotter_scared', 'S—S—S—Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: (() => {
      const flee = fleeCountdown(2)
      return {
        ...flee,
        onSpawn(sim: SimApi, self: Unit) {
          flee.onSpawn?.(sim, self)
          for (const u of sim.units()) {
            if (u.side !== self.side || u.dead) continue
            sim.addBuff(u, {
              id: ENEMY_BARRIER_BUFF_ID,
              name: 'P-Protect You',
              mods: [],
              stacks: 40,
              maxStacks: 40,
              barrier: true,
              sharedBarrier: true,
              barrierIgnoreDot: true,
              sourceId: self.id,
              appliedById: self.id,
            })
          }
        },
      }
    })(),
  },
  'Trotter of Abundance (Giant)': {
    abilities: [trotterPanic('trotter_scared', 'S—S—S—Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: (() => {
      const flee = fleeCountdown(2)
      return {
        ...flee,
        onAllyHitTaken(sim, self, ally, attacker) {
          if (self.dead || ally.dead || ally.id === self.id || self.hp <= 1) return
          const last = [...sim.logger.events].reverse().find(e => e.type === 'DAMAGE_DEALT' && e.targetId === ally.id && e.sourceId === attacker?.id)
          const lost = Number((last?.payload as { amount?: number } | undefined)?.amount ?? 0)
          if (lost <= 0) return
          const consume = Math.min(Math.floor(lost * 0.7), Math.max(0, self.hp - 1))
          if (consume <= 0) return
          sim.loseHp(self, consume, 'cost')
          sim.heal(ally, consume, self)
          sim.log(`${self.name}: C—Cure You consumes ${consume} HP to heal ${ally.name}`)
        },
      }
    })(),
  },
  'Trotter of Destruction (Giant)': {
    abilities: [trotterPanic('trotter_scared', 'S—S—S—Scared')],
    ai: new PatternAI(['trotter_scared']),
    passive: (() => {
      const flee = fleeCountdown(2)
      const trigger = (sim: any, self: any, _attacker: any, ability?: string) => {
        if (self.dead || ability === 'fua') return
        const seq = sim.attackNo()
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.destructionSeq !== seq) {
          rt.destructionSeq = seq
          rt.destructionCount = 0
        }
        const n = Number(rt.destructionCount ?? 0)
        if (n >= 5) return
        rt.destructionCount = n + 1
        for (const t of sim.livingEnemiesOf(self)) {
          if (t.dead) continue
          sim.hit(self, t, { type: 'talent', scaleStat: 'atk', mult: 0.5, elem: self.elem ?? 'Physical', label: 'T—Taking Revenge' })
        }
      }
      return {
        ...flee,
        onHitTaken(sim, self, attacker, ability) { trigger(sim, self, attacker, ability) },
        onAllyHitTaken(sim, self, _ally, attacker, ability) { trigger(sim, self, attacker, ability) },
      }
    })(),
  },
  // enters battle already panicking (Run... Run! state) вЂ” flees on its first own turn
  'Trot Deuce': {
    abilities: [trotterPanic('trotter_run', 'Run... Run!')],
    ai: new PatternAI(['trotter_run']),
    passive: fleeCountdown(1),
  },
  'Trot Prime': {
    abilities: [trotterPanic('trotter_escaped', 'Phew... Escaped')],
    ai: new PatternAI(['trotter_escaped']),
    passive: fleeCountdown(1),
  },

  // ---- Batch 8: Lock-On + self-cleanse + ally-target family -----------------------------------
  // "Nihility's Command" (Lock On) pins a random character as the forced single-target of every
  // living enemy via `addTargetOverride` and marks it with a vulnerability debuff (`enemy_lockon`).
  // "Shadowless Void Strike" is a plain Quantum single вЂ” on a locked battle field the resolver sends
  // it straight at the pinned unit (В§62 forced level beats weighted-aggro).
  'Voidranger: Distorter': {
    abilities: [
      { id: 'distorter_lock', name: "Nihility's Command", targetRule: 'random', effects: [{ op: 'lockon', vuln: 0.1, turns: 4 }] },
      { id: 'distorter_strike', name: 'Shadowless Void Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 5.0, elem: 'Quantum' }] },
    ],
    ai: new PatternAI(['distorter_lock', 'distorter_strike']),
  },
  // "Void Cannon" imag 400% + 75% Detonated (3 uses, inert marker вЂ” no described effect) and then
  // the unit becomes Overloaded (self buff until cleansed). "Thermal Barrier" strips it via the
  // shared `dispelSelf` op. Rotation: cannon twice, then the cleanse.
  'Voidranger: Eliminator': {
    abilities: [
      {
        id: 'eliminator_cannon', name: 'Void Cannon', targetRule: 'single', effects: [
          { op: 'attack', mult: 4.0, elem: 'Imaginary' },
          { op: 'debuff', chance: 0.75, buff: { id: 'eliminator_detonated', name: 'Detonated (3 uses)', mods: [], stacks: 3, maxStacks: 3, turns: Infinity } },
          { op: 'buff', to: 'self', buff: { id: 'eliminator_overloaded', name: 'Overloaded', mods: [], turns: Infinity } },
        ],
      },
      { id: 'eliminator_barrier', name: 'Thermal Barrier', targetRule: 'self', effects: [{ op: 'dispelSelf', id: 'eliminator_overloaded' }] },
    ],
    ai: new PatternAI(['eliminator_cannon', 'eliminator_cannon', 'eliminator_barrier']),
  },
  // "Unstable Forcefield": single Phys 300% and a Barrier to ONE other friendly unit.
  'Automaton Beetle': {
    abilities: [
      {
        id: 'beetle_forcefield', name: 'Unstable Forcefield', targetRule: 'single', effects: [
          { op: 'attack', mult: 3.0, elem: 'Physical' },
          // Raw note: wording says "another friendly unit" but barrier is always applied to the Automaton Beetle itself.
          { op: 'barrier', to: 'self' },
        ],
      },
    ],
    ai: new PatternAI(['beetle_forcefield']),
  },
  // Commerce Trotter: talent-only (no attack skill in raw data в†’ authored basic strike stands in for
  // the enemy default). "Entrepreneurial Spirit": every time the unit is attacked, a random OTHER
  // friendly unit's SPD rises (magnitude not in data в†’ authored +10% Г- 1 turn, deviation).
  'Commerce Trotter': {
    abilities: [{ id: 'commerce_basic', name: 'Jostle', targetRule: 'single', effects: [{ op: 'attack', mult: 1.0, elem: 'Physical' }] }],
    ai: new PatternAI(['commerce_basic']),
    passive: {
      onHitTaken(sim, self) {
        const friends = sim.units().filter(u => u.side === self.side && !u.dead && u.id !== self.id)
        if (!friends.length) return
        sim.addBuff(sim.rngPick(friends), { id: 'commerce_spd', name: 'Entrepreneurial Spirit', mods: [{ stat: 'spdPct', value: 0.1 }], turns: 1, sourceId: self.id })
        sim.log(`в-† ${self.name} boosts a friendly unit's SPD (Entrepreneurial Spirit)`)
      },
    },
  },
  // Furiae Archer: "Weeping Arrow" Barrage (5 rounds, Lightning 100% ATK each). Canon splits into a
  // 1-per-target priority phase + random repeats and stacks +200% on repeat hits; no numbers are in
  // the data, so multiplier is a 100%/round stand-in. "Polis Protector" = War Armor 3 exactly:
  // 10% DR, 30% MaxHP shatter, 30% delay, 6% attacker energy, 10%/hit after broken.
  // Armor 0 -> next Weeping Arrow uses 1 round (modeled via hitsWhenNoBuff on warArmor counter).
  'Furiae Archer': {
    abilities: [{
      id: 'archer_weeping',
      name: 'Weeping Arrow',
      targetRule: 'random',
      effects: [{
        op: 'bounce', mult: 1.0, hits: 5, elem: 'Lightning',
        priorityEachTarget: true,
        repeatBonusMult: 2.0,
        hitsWhenNoBuff: { id: 'warArmor', hits: 1 },
      }],
    }],
    ai: new PatternAI(['archer_weeping']),
    passive: warArmor({ stacks: 3, shatterPct: 0.30, delayPct: 0.30, energyPct: 0.06, brokenPct: 0.10 }),
  },

  // ---- Batch 9: state-gated rotation + telegraph charge + death-shield family ------------------
  // "Maddening" starts the battle Maddened (infinite, dispellable marker buff) and, while Maddened,
  // the warden uses only "Sawing Evil: Sever". The Chop (200%) mode that returns after a dispel is
  // not modelled (buff-removal hook missing) вЂ” the Maddened state is permanent here.
  'Mara-Struck Warden': {
    abilities: [
      { id: 'warden_chop', name: 'Sawing Evil: Chop', targetRule: 'single', require: { noBuff: 'mara_maddening' }, effects: [{ op: 'attack', mult: 2.0, elem: 'Wind' }] },
      { id: 'warden_sever', name: 'Sawing Evil: Sever', targetRule: 'single', effects: [{ op: 'attack', mult: 4.4, elem: 'Wind' }] },
    ],
    ai: new PatternAI(['warden_chop', 'warden_sever']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'mara_maddening', name: 'Maddening', mods: [], turns: Infinity, sourceId: self.id })
        sim.addBuff(self, { id: 'rebirth', name: 'Rebirth', mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name} enters the Maddened state вЂ” will use Sawing Evil: Sever`)
      },
    },
  },
  // "Arrow of the Foul Tide" AoE. "Fated End" (talent): when this unit's attack deals DMG to any
  // target, converts a portion of the hit target's reduced HP to Corrosion. Raw omits %; use 50%
  // of reduced HP, consistent with Black Tide's Tide-Eroded Blade / similar entries.
  "Black Tide's Decrepit Bow": {
    abilities: [{ id: 'bow_foultide', name: 'Arrow of the Foul Tide', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Physical' }] }],
    ai: new PatternAI(['bow_foultide']),
    // Fated End: convert 50% of HP reduced by each hit target into Corrosion (raw omits %).
    passive: {
      onBeforeAttack(sim, self) { sim.rt(self).fatedMark = sim.logger.events.length },
      onAfterAttack(sim, self, targets, ability) {
        const from = Number(sim.rt(self).fatedMark ?? 0)
        for (const t of targets) {
          if (t.dead || t.side !== 'ally' || t.kind !== 'char') continue
          const evs = sim.logger.events.slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === self.id && e.targetId === t.id)
          const dmg = evs.reduce((a, e) => a + Number((e.payload as { amount?: number } | undefined)?.amount ?? 0), 0)
          if (dmg > 0) sim.applyCorrosion(self, t, Math.floor(dmg * 0.5), ability?.id ?? 'fated_end', ability?.name ?? 'Fated End')
        }
      },
    },
  },
  // "Tip of Destruction" Blast; "Fated End" (Corrosion conversion) is not modelled.
  'Tide-Eroded Blade': {
    abilities: [{ id: 'blade_destruction', name: 'Tip of Destruction', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.5, adjMult: 2.4, elem: 'Physical' }] }],
    ai: new PatternAI(['blade_destruction']),
    // Fated End: converts 50% of the HP reduced by an attack into Corrosion.
    passive: {
      onBeforeAttack(sim, self) { sim.rt(self).fatedMark = sim.logger.events.length },
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id !== 'blade_destruction') return
        const from = Number(sim.rt(self).fatedMark ?? 0)
        for (const t of targets) {
          if (t.dead || t.side !== 'ally' || t.kind !== 'char') continue
          const evs = sim.logger.events.slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === self.id && e.targetId === t.id)
          const dmg = evs.reduce((a, e) => a + Number((e.payload as { amount?: number } | undefined)?.amount ?? 0), 0)
          if (dmg > 0) sim.applyCorrosion(self, t, Math.floor(dmg * 0.5), ability.id, ability.name)
        }
      },
    },
  },
  // "Boosting Strength" enters Strength Boost! (uses Windmill Defacer next turn).
  // IFF Systems Malfunction: while Strength Boost! persists, on being attacked (max 1 time)
  // immediately act: if taken hit was Elation DMG OR 50% Fixed Chance -> deal Physical DMG
  // (25% Max HP, 10 Toughness) to a random adjacent friendly unit + grant team Punchline (5);
  // else queue immediate Windmill Defacer on a random target. Windmill Defacer grants team
  // Punchline (2) and has 50% Base Chance Strong Reverberation on the attacked target.
  'SD Civilian Mechatron': {
    abilities: [
      { id: 'mechatron_boost', name: 'Boosting Strength', targetRule: 'self', effects: [] },
      {
        id: 'mechatron_windmill', name: 'Windmill Defacer', targetRule: 'single',
        effects: [
          { op: 'attack', mult: 3.5, elem: 'Physical' },
          { op: 'debuff', chance: 0.5, buff: { id: 'reverberation', name: 'Strong Reverberation', mods: [], turns: 2 } },
        ],
      },
      {
        id: 'mechatron_windmill_random', name: 'Windmill Defacer', targetRule: 'random',
        effects: [
          { op: 'attack', mult: 3.5, elem: 'Physical' },
          { op: 'debuff', chance: 0.5, buff: { id: 'reverberation', name: 'Strong Reverberation', mods: [], turns: 2 } },
        ],
      },
    ],
    ai: {
      choose(sim, actor, _rt, behavior) {
        const rt = sim.rt(actor)
        if (rt.mechatronWindmillRandom === true) return behavior.abilities.find(a => a.id === 'mechatron_windmill_random')
        if (sim.hasBuff(actor, 'mechatron_strength_boost')) return behavior.abilities.find(a => a.id === 'mechatron_windmill')
        return behavior.abilities.find(a => a.id === 'mechatron_boost')
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'mechatron_boost') {
          sim.addBuff(self, { id: 'mechatron_strength_boost', name: 'Strength Boost!', mods: [], turns: Infinity, sourceId: self.id })
          const rt = sim.rt(self) as Record<string, unknown>
          rt.mechatronMalfunctionUsed = false
          rt.mechatronWindmillRandom = false
        } else if (ability?.id === 'mechatron_windmill' || ability?.id === 'mechatron_windmill_random') {
          sim.gainPunchline?.(2, self)
          if (sim.hasBuff(self, 'mechatron_strength_boost')) sim.removeBuff(self, 'mechatron_strength_boost')
          const rt = sim.rt(self) as Record<string, unknown>
          rt.mechatronMalfunctionUsed = false
          rt.mechatronWindmillRandom = false
        }
      },
      onHitTaken(sim, self, attacker) {
        if (self.dead || !sim.hasBuff(self, 'mechatron_strength_boost')) return
        const rt = sim.rt(self) as Record<string, unknown>
        if (rt.mechatronMalfunctionUsed === true) return
        rt.mechatronMalfunctionUsed = true
        const last = [...sim.logger.events].reverse().find(e => e.type === 'DAMAGE_DEALT' && e.targetId === self.id && e.sourceId === attacker?.id)
        const elation = (last as { attackType?: string } | undefined)?.attackType === 'elation'
        const friendlyFire = elation || sim.rng() < 0.5
        if (friendlyFire) {
          const adj = adjacentFriendlyUnits(sim, self).filter(u => !u.dead)
          const victim = adj.length ? sim.rngPick(adj) : undefined
          if (victim) {
            sim.hit(self, victim, { type: 'basic', scaleStat: 'hp', mult: 0.25, elem: 'Physical', toughDmg: 10, canCrit: false, label: 'IFF Systems Malfunction' })
          }
          sim.gainPunchline?.(5, self)
          sim.log(`${self.name}: IFF Systems Malfunction${elation ? ' (Elation DMG forced)' : ''} -> ${victim?.name ?? 'no adjacent friendly'}`)
        } else {
          rt.mechatronWindmillRandom = true
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: IFF Systems Malfunction -> immediate Windmill Defacer (random target)`)
        }
      },
    },
  },
  // "Punchline Analysis" single Quantum; "Curtain Call" on a killing blow shields ALL friendly
  // units ("Tragic Core"). The shield magnitude is absent from the data в†’ authored 50% Max HP
  // (deviation). "Comedian Ensemble" (shared action order) is not modelled.
  Comediologist: {
    abilities: [{ id: 'comedio_punchline', name: 'Punchline Analysis', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Quantum' }] }],
    ai: new PatternAI(['comedio_punchline']),
    passive: {
      onKilled(sim, self) {
        for (const t of sim.allies(self.side)) {
          if (t.dead || t.id === self.id) continue
          const amount = Math.round(t.maxHp * 0.5)
          if (amount <= 0) continue
          const rt = sim.mechanics.defenseOf(t)
          rt.shield += amount
          sim.log(`${t.name} gains ${amount} Shield`, { type: 'SHIELD_APPLIED', source: t.name, target: t.name, sourceId: t.id, targetId: t.id, payload: { amount, id: 'enemy_shield', name: 'Defense Shield', remaining: rt.shield } })
        }
      },
    },
  },
  // ---- Batch 10: channel state machine + killing-blow reward + DoT striker ----------------------
  // "Lottery Warmup" single Physical; "Dreamjolt Prizepool" rewards the player TEAM on this unit's
  // death according to the В§54 killing-blow type: Basic/DoT в†’ +2 SP; Skill/FUA в†’ +20 Energy;
  // Ultimate в†’ +20 Energy and +2 SP. The magnitudes are authored (data gives the type table only).
  "Dreamjolt Troupe's Fortune Seller": {
    abilities: [{ id: 'fortune_lottery', name: 'Lottery Warmup', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] }],
    ai: new PatternAI(['fortune_lottery']),
    passive: {
      onKilled(sim, self) {
        const blow = (sim.rt(self) as { killingBlow?: string }).killingBlow
        const team = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
        if (blow === 'basic' || blow === 'dot') {
          sim.gainSp(2)
          sim.log("в-† Fortune Seller's Dreamjolt Prizepool: the team gains 2 Skill Points")
        } else if (blow === 'ult') {
          sim.gainSp(2)
          for (const c of team) sim.gainEnergyFlat(c, 20)
          sim.log("в-† Fortune Seller's Dreamjolt Prizepool: Jackpot - 2 Skill Points and 20 Energy for the team")
        } else if (blow === 'skill' || blow === 'fua') {
          for (const c of team) sim.gainEnergyFlat(c, 20)
          sim.log("в-† Fortune Seller's Dreamjolt Prizepool: the team regenerates 20 Energy")
        }
      },
    },
  },
  // Base raw: Limited 380% single Ice; Unlimited 4 hits 380% Ice to one random target (same target);
  // shield rider (either): 8% Max HP Ice self-damage + 150% base DEF -20% (2T). Celebration Fountain
  // enters Charging + Toughness Protection, next action Unlimited; Toughness Protection removed after.
  "Dreamjolt Troupe's Sweet Gorilla": {
    abilities: [
      { id: 'gorilla_drinks', name: 'Limited Free Drinks', targetRule: 'single', effects: [{ op: 'attack', mult: 3.8, elem: 'Ice' }] },
      { id: 'gorilla_party', name: 'SoulGlad Party', targetRule: 'self', effects: [{ op: 'summon', names: ["Dreamjolt Troupe's Bubble Hound"], count: 2 }] },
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
        const rider = () => {
          if (self.dead) return
          sim.hpChange(self, -Math.round(self.maxHp * 0.08), 'true')
          sim.applyDebuff(self, self, 1.5, () => sim.addBuff(self, { id: 'gorilla_def_down', name: 'DEF Down', mods: [{ stat: 'defRed', value: 0.2 }], turns: 2, sourceId: self.id, debuff: true }), 'DEF Down')
        }
        if (ability?.id === 'gorilla_fountain') {
          sim.addBuff(self, { id: 'gorilla_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Celebration Fountain - Charging (next action Unlimited Free Drinks)`)
          return
        }
        if (ability?.id === 'gorilla_drinks') {
          if (targets.some(t => t && t.buffs.some(b => (b.shield ?? 0) > 0))) rider()
          return
        }
        if (ability?.id !== 'gorilla_unlimited') return
        sim.removeBuff(self, 'gorilla_charging')
        sim.removeBuff(self, 'gorilla_toughness_guard')
        const pool = sim.livingEnemiesOf(self).filter(u => !u.dead && u.kind === 'char')
        if (!pool.length) return
        const t = pool[sim.rngInt(pool.length)]!
        for (let i = 0; i < 4; i++) {
          if (t.dead) break
          sim.hit(self, t, { type: 'skill', mult: 3.8, elem: 'Ice', label: 'Unlimited Free Drinks' })
        }
        if (t.buffs.some(b => (b.shield ?? 0) > 0)) rider()
      },
    },
  },
  // Mr. Domescreen alternates two broadcast channels. Each channel is a marker buff and the switch
  // pair is `require`-gated, so the rotation self-corrects: Switch-to-Fright needs Surprise, its
  // broadcast then needs Fright (and vice-versa). "Channel Crossover" flips the channel whenever the
  // unit is hit (В§57 onHitTaken). Spawns in the Surprise channel.
  "Dreamjolt Troupe's Mr. Domescreen": {
    abilities: [
      { id: 'domescreen_to_fright', name: 'Channel Switch (Fright)', targetRule: 'self', require: { buff: CH_SURPRISE }, effects: [{ op: 'dispelSelf', id: CH_SURPRISE }, { op: 'buff', to: 'self', buff: { id: CH_FRIGHT, name: 'Fright Channel', mods: [], turns: Infinity } }] },
      { id: 'domescreen_fright', name: 'Startling Broadcast', targetRule: 'aoe', require: { buff: CH_FRIGHT }, effects: [{ op: 'aoe', mult: 1.6, elem: 'Quantum' }, { op: 'drainEnergyPct', pct: 0.2 }] },
      { id: 'domescreen_to_surprise', name: 'Channel Switch (Surprise)', targetRule: 'self', require: { buff: CH_FRIGHT }, effects: [{ op: 'dispelSelf', id: CH_FRIGHT }, { op: 'buff', to: 'self', buff: { id: CH_SURPRISE, name: 'Surprise Channel', mods: [], turns: Infinity } }] },
      { id: 'domescreen_surprise', name: 'Surprise Variety Show', targetRule: 'self', require: { buff: CH_SURPRISE }, effects: [{ op: 'allyEnergyPct', pct: 0.5 }] },
    ],
    ai: new PatternAI(['domescreen_to_fright', 'domescreen_fright', 'domescreen_to_surprise', 'domescreen_surprise']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: CH_SURPRISE, name: 'Surprise Channel', mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name} enters the Surprise Channel`)
      },
      onHitTaken(sim, self) { flipChannel(sim, self) },
    },
  },
  // Ternary Assimilation Unit = Mr. Domescreen without Surprise Variety Show: it still switches
  // channels and broadcasts. Spawns in the Fright channel (deviation: no Surprise ability in kit).
  'Ternary Assimilation Unit': {
    abilities: [
      { id: 'ternary_to_fright', name: 'Channel Switch (Fright)', targetRule: 'self', require: { buff: CH_SURPRISE }, effects: [{ op: 'dispelSelf', id: CH_SURPRISE }, { op: 'buff', to: 'self', buff: { id: CH_FRIGHT, name: 'Fright Channel', mods: [], turns: Infinity } }] },
      { id: 'ternary_fright', name: 'Startling Broadcast', targetRule: 'aoe', require: { buff: CH_FRIGHT }, effects: [{ op: 'aoe', mult: 1.6, elem: 'Quantum' }, { op: 'drainEnergyPct', pct: 0.2 }] },
      { id: 'ternary_to_surprise', name: 'Channel Switch (Surprise)', targetRule: 'self', require: { buff: CH_FRIGHT }, effects: [{ op: 'dispelSelf', id: CH_FRIGHT }, { op: 'buff', to: 'self', buff: { id: CH_SURPRISE, name: 'Surprise Channel', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['ternary_to_fright', 'ternary_fright', 'ternary_to_surprise']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: CH_FRIGHT, name: 'Fright Channel', mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name} enters the Fright Channel`)
      },
      onHitTaken(sim, self) { flipChannel(sim, self) },
    },
  },
  // "Wolf Predation" single Lightning + Shock. "Rallying Howl" summons 1 Shadow Jackhyena (the raw
  // summon exists, so the enemy summon op covers it; the shared-HP nuance stays out).
  'Abundance Sprite: Wooden Lupus': {
    abilities: [{
      id: 'lupus_predation', name: 'Wolf Predation', targetRule: 'single',
      effects: [
        { op: 'attack', mult: 2.0, elem: 'Lightning' },
        { op: 'dot', kind: 'Shock', mult: 1.5, turns: 3, chance: 1.0 },
      ],
    }, {
      id: 'lupus_howl', name: 'Rallying Howl', targetRule: 'self', cooldown: 3,
      effects: [{ op: 'summon', names: ['Shadow Jackhyena'], count: 1, hpFromOwnerCurrent: true }],
    }],
    ai: new PatternAI(['lupus_howl', 'lupus_predation']),
  },
  // ---- Batch 12: Safeguard family (intact DMG reduction в†’ break delay + vulnerability) ----------
  // "Plane Shred" Blast Wind; talent "Safeguard": в€’60% DMG taken while intact, delayed 75% and
  // +50% DMG taken once Weakness-Broken. The attributes are the В§57 `safeguard` passive.
  'Planeshred Claws': {
    abilities: [
      { id: 'claws_plane_shred', name: 'Plane Shred', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.4, elem: 'Wind' }] },
      // Raw: 480% ATK blast to target+adjacent (adj % omitted in raw desc); adj ratio mirrors Plane Shred.
      { id: 'claws_firmament_divider', name: 'Firmament Divider', targetRule: 'blast', effects: [{ op: 'blast', mult: 4.8, adjMult: 3.84, elem: 'Wind' }] },
    ],
    ai: { choose(sim, actor, _rt, behavior) { const id = sim.hasBuff(actor, 'feixiao_resonance') ? 'claws_firmament_divider' : 'claws_plane_shred'; return behavior.abilities.find(a => a.id === id) ?? behavior.abilities[0]! } },
    passive: safeguard(),
  },
  // "Nebula Eater" AoE Wind + the same Safeguard talent.
  'Nebula Devourer': {
    abilities: [
      { id: 'devourer_nebula', name: 'Nebula Eater', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.4, elem: 'Wind' }] },
      // Raw: 360% ATK AoE, high chance to inflict Outrage (chance not quantified in raw).
      { id: 'devourer_breathing_ether', name: 'Breathing Ether', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Wind' }, { op: 'control', kind: 'Outrage', chance: 0.5, turns: 1 }] },
    ],
    ai: { choose(sim, actor, _rt, behavior) { const id = sim.hasBuff(actor, 'feixiao_resonance') ? 'devourer_breathing_ether' : 'devourer_nebula'; return behavior.abilities.find(a => a.id === id) ?? behavior.abilities[0]! } },
    passive: safeguard(),
  },
  // "Worldpurge" AoE Wind + the same Safeguard talent.
  'Worldpurge Tail': {
    abilities: [
      { id: 'tail_worldpurge', name: 'Worldpurge', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.4, elem: 'Wind' }] },
      // Raw: 360% ATK AoE, high chance to inflict Weaken (chance not quantified in raw).
      { id: 'tail_realm_exterminator', name: 'Realm Exterminator', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 3.6, elem: 'Wind' }, { op: 'debuff', chance: 0.5, buff: { id: 'weaken', name: 'Weaken', mods: [{ stat: 'weaken', value: 0.20 }], turns: 2 } }] },
    ],
    ai: { choose(sim, actor, _rt, behavior) { const id = sim.hasBuff(actor, 'feixiao_resonance') ? 'tail_realm_exterminator' : 'tail_worldpurge'; return behavior.abilities.find(a => a.id === id) ?? behavior.abilities[0]! } },
    passive: safeguard(),
  },
  // "Structural Deviation" single Physical + the same Safeguard talent (its raw text states the
  // canonical 60%/75%/50% used as the `safeguard` defaults).
  'Memory Zone Meme "Heartbreaker"': {
    abilities: [{ id: 'heartbreaker_deviation', name: 'Structural Deviation', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Physical' }] }],
    ai: new PatternAI(['heartbreaker_deviation']),
    passive: safeguard({ reduction: 0.60, delayPct: 0.75, vuln: 0.50 }),
  },
  // ---- Batch 13: Banacademic Office advisor family (channel state machine) ----------------------
  // Three advisor mobs + the Charmony BananAdvisor elite (in `profiles.ts`) run one shared В§54
  // Classroom / Off-Class state machine, reusing the Mr. Domescreen pattern: two marker buffs,
  // `require`-gated abilities so the rotation self-corrects, and "Disrupt Banasyllabus" (an
  // `onHitTaken` flip Classroom в†’ Off-Class). In the Off-Class state the unit uses its support skill
  // and returns via "Change Banasyllabus"; in the Classroom state it uses its attack/support skill.
  // Deviation: the canon "be granted an Extra Action to revert" is modelled as the switch simply
  // being the unit's next action, and the possible spawn channel is not published в†’ spawn Classroom.
  'Banacademic Office\'s Assistanana': {
    abilities: [
      { id: 'assist_banascary', name: 'Banascary Semester', targetRule: 'aoe', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'aoe', mult: 1.5, elem: 'Quantum' }, { op: 'drainEnergyFlat', amount: 15 }] },
      { id: 'assist_banappiness', name: 'Banappiness Holiday', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'allyEnergyPct', pct: 0.5 }] },
      { id: 'assist_change', name: 'Change Banasyllabus', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'dispelSelf', id: BANACADEMIC_OFFCLASS }, { op: 'buff', to: 'self', buff: { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['assist_banappiness', 'assist_change', 'assist_banascary']),
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id }) },
      onHitTaken(sim, self) { banacademicDisrupt(sim, self) },
    },
  },
  "Banacademic Office's Dreamweaver BananAdvisor": {
    abilities: [
      { id: 'dream_sitdown', name: 'Class Time! Sit Down!', targetRule: 'self', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'advance', pct: 0.5, to: 'allies' }] },
      { id: 'dream_charge', name: 'Break Time! Chaaarge!', targetRule: 'aoe', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'advance', pct: 0.5, to: 'targets' }] },
      { id: 'dream_change', name: 'Change Banasyllabus', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'dispelSelf', id: BANACADEMIC_OFFCLASS }, { op: 'buff', to: 'self', buff: { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['dream_charge', 'dream_change', 'dream_sitdown']),
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id }) },
      onHitTaken(sim, self) { banacademicDisrupt(sim, self) },
    },
  },
  "Banacademic Office's Fortune BananAdvisor": {
    abilities: [
      { id: 'fortune_demerits', name: 'Bad Monkeys Get Demerits', targetRule: 'self', require: { buff: BANACADEMIC_CLASSROOM }, effects: [{ op: 'sp', delta: -1 }] },
      { id: 'fortune_grades', name: 'Good Monkeys Get Grades', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'sp', delta: 2 }] },
      { id: 'fortune_change', name: 'Change Banasyllabus', targetRule: 'self', require: { buff: BANACADEMIC_OFFCLASS }, effects: [{ op: 'dispelSelf', id: BANACADEMIC_OFFCLASS }, { op: 'buff', to: 'self', buff: { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['fortune_grades', 'fortune_change', 'fortune_demerits']),
    passive: {
      onSpawn(sim, self) { sim.addBuff(self, { id: BANACADEMIC_CLASSROOM, name: 'Classroom Channel', mods: [], turns: Infinity, sourceId: self.id }) },
      onHitTaken(sim, self) { banacademicDisrupt(sim, self) },
    },
  },
  // ---- Batch 14: Moon Rage / Bloodlust pack (Wolftrooper family) --------------------------------
  // "Lupine Maw" is a SHARED Bloodlust counter across every "Moon Rage-capable" ally: each capable
  // ally's turn adds a stack to the whole pack, and at 6 the pack enters Moon Rage (SPD up). A
  // 2-own-turn countdown then dispels it pack-wide, as does a unit's own Weakness Break. The
  // rage-state attack variants are `require`-gated, so the PatternAI swaps them in automatically.
  // Deviation: the Moon Rage SPD value and countdown length are absent from the data в†’ +20% / 2 turns.
  'Eclipse Wolftrooper': {
    abilities: [
      { id: 'wolf_gnaw', name: 'Gnaw', targetRule: 'single', effects: [{ op: 'attack', mult: 2.8, elem: 'Physical' }] },
      {
        id: 'wolf_gnaw_rage', name: 'Gnaw (Moon Rage)', targetRule: 'single', require: { buff: MOON_RAGE },
        effects: [
          { op: 'attack', mult: 2.8, elem: 'Physical' },
          { op: 'heal', frac: 0.40, of: 'actor', to: 'self' },
        ],
      },
    ],
    ai: new PatternAI(['wolf_gnaw_rage', 'wolf_gnaw']),
    passive: (() => {
      const m = moonRage()
      return {
        ...m,
        onTurnEnd(sim, self) {
          m.onTurnEnd?.(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          if (!self.buffs.some(b => b.id === MOON_RAGE)) { rt.wolfExtraTurn = 0; return }
          if ((rt.wolfExtraTurn as number) === 1) { rt.wolfExtraTurn = 0; return }
          rt.wolfExtraTurn = 1
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: Lupine Lord's Majesty grants an extra action (Moon Rage)`)
        },
      }
    })(),
  },
  'Sableclaw Wolftrooper': {
    abilities: [
      { id: 'wolf_massacre', name: 'Massacre', targetRule: 'blast', effects: [{ op: 'blast', mult: 1.8, adjMult: 1.8, elem: 'Physical' }] },
      {
        id: 'wolf_massacre_rage', name: 'Massacre (Moon Rage)', targetRule: 'blast', require: { buff: MOON_RAGE },
        effects: [
          { op: 'blast', mult: 1.8, adjMult: 1.8, elem: 'Physical' },
          { op: 'dot', kind: 'Bleed', mult: 0.5, turns: 2, chance: 1.0 },
        ],
      },
    ],
    ai: new PatternAI(['wolf_massacre_rage', 'wolf_massacre']),
    passive: (() => {
      const m = moonRage()
      return {
        ...m,
        onTurnEnd(sim, self) {
          m.onTurnEnd?.(sim, self)
          const rt = sim.rt(self) as Record<string, unknown>
          if (!self.buffs.some(b => b.id === MOON_RAGE)) { rt.wolfExtraTurn = 0; return }
          if ((rt.wolfExtraTurn as number) === 1) { rt.wolfExtraTurn = 0; return }
          rt.wolfExtraTurn = 1
          sim.queueEnemyExtra(self)
          sim.log(`${self.name}: Lupine Lord's Majesty grants an extra action (Moon Rage)`)
        },
      }
    })(),
  },
  // ---- Batch 15: charge/support, Reverberation, Ice death-rattle, War-Armor buffer --------------
  // "Set Alarm" (Charge) is a telegraphed cast whose release, "Wake-Up Alarm", makes every OTHER
  // friendly unit act immediately вЂ” a real Extra Action for each ally except the actor
  // (`extraAction {to:'alliesOther'}`). "Wake-Up Punch" is the plain single physical attack.
  // Raw: "If Wake-Up Alarm was used, the Winder Goon is granted an Extra Action following its alarm with the ability Wake-Up Punch."
  // Deviation: the charge/release pair shares one ability (shown as Wake-Up Alarm).
  "Dreamjolt Troupe's Winder Goon": {
    abilities: [
      { id: 'winder_setalarm', name: 'Set Alarm', targetRule: 'self', effects: [] },
      { id: 'winder_alarm', name: 'Wake-Up Alarm', targetRule: 'self', effects: [{ op: 'extraAction', to: 'alliesOther' }] },
      { id: 'winder_punch', name: 'Wake-Up Punch', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.hasBuff(actor, 'winder_punch_next')) return behavior.abilities.find(a => a.id === 'winder_punch')
        if (sim.hasBuff(actor, 'winder_charging')) return behavior.abilities.find(a => a.id === 'winder_alarm')
        const seq = ['winder_setalarm', 'winder_punch']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'winder_setalarm') {
          sim.addBuff(self, { id: 'winder_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Set Alarm - Charging (next action Wake-Up Alarm)`)
        } else if (ability?.id === 'winder_alarm') {
          sim.removeBuff(self, 'winder_charging')
          // Raw: after alarm, Winder Goon gets an Extra Action to use Wake-Up Punch.
          sim.addBuff(self, { id: 'winder_punch_next', name: 'Wake-Up Punch Ready', mods: [], turns: 1, sourceId: self.id })
          sim.queueEnemyExtra(self)
        } else if (ability?.id === 'winder_punch') {
          sim.removeBuff(self, 'winder_punch_next')
        }
      },
    },
  },
  // "Sawing Evil" single Physical 250% + 35% base chance Reverberation (2 Turns). Reuses the
  // `reverberation` marker debuff (same id as Aurumaton Spectral Envoy); the canon follow-up вЂ” a
  // Reverberated target that receives an attack entering Strong Reverberation (70% Action Delay,
  // 1 Turn, cannot act) and losing Reverberation вЂ” is not modelled (no "on-target-attacked" hook).
  'Wraith Warden': {
    abilities: [{
      id: 'warden_sawing', name: 'Sawing Evil', targetRule: 'single',
      effects: [
        { op: 'attack', mult: 2.5, elem: 'Physical' },
        { op: 'debuff', chance: 0.35, buff: { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2 } },
      ],
    }],
    ai: new PatternAI(['warden_sawing']),
  },
  // "Undine's Fluttering Hem" AoE Ice 100%. "River of Souls' Intolerable Solitude" on a killing blow
  // hits all friendly units (Ice, +10 Toughness) and inflicts Glacial Erosion. Deviation: "massive
  // Ice DMG" is authored as 50% of the caster's Max HP, and Glacial Erosion as an Ice-RES в€’20% debuff
  // (2 Turns) вЂ” the data gives neither value.
  'Hallucinogenic Mermaid': {
    abilities: [{ id: 'mermaid_undine', name: "Undine's Fluttering Hem", targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.0, elem: 'Ice' }] }],
    ai: new PatternAI(['mermaid_undine']),
    passive: {
      onKilled(sim, self) {
        for (const t of sim.allies(self.side)) {
          sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.5, elem: 'Ice', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: "River of Souls' Intolerable Solitude" })
          if (t.dead) continue
          sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'mermaid_glacial', name: 'Glacial Erosion', mods: [{ stat: 'resRed:Ice', value: 0.20 }], turns: 2, sourceId: self.id, debuff: true }), 'Glacial Erosion')
        }
      },
    },
  },
  // "Praise Nikador" enters the "War Song" state (a battle-start team marker buff; the canon "+2 max
  // War Armor stacks for allies" is not modelled вЂ” no API mutates another unit's War Armor cap).
  // "Into the Supple Fire" Blast Imaginary 300%/200%. Polis Protector = the shared `warArmor` passive
  // (2 stacks, в€’10% DMG taken, 1 stack lost per attack taken). Deviation: only the в€’10%/2-stack
  // values are authored; the shatter leak uses `warArmor` defaults (the data states none).
  'Furiae Troupe': {
    abilities: [
      { id: 'troupe_supplefire', name: 'Into the Supple Fire', targetRule: 'blast', effects: [{ op: 'blast', mult: 3.0, adjMult: 2.0, elem: 'Imaginary' }] },
      { id: 'troupe_praise', name: 'Praise Nikador', targetRule: 'self', effects: [{ op: 'buff', to: 'allies', buff: { id: FURIAE_WARSONG, name: 'War Song', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['troupe_supplefire', 'troupe_praise']),
    passive: (() => {
      const wa = warArmor({ stacks: 2, dmgReduction: 0.10 })
      return {
        ...wa,
        onSpawn(sim, self) {
          wa.onSpawn?.(sim, self)
          sim.addBuff(self, { id: FURIAE_WARSONG, name: 'War Song', mods: [], turns: Infinity, sourceId: self.id })
        },
      }
    })(),
  },
  // ---- Batch 16: two-ability rotation, charge death-rattle, spawn/adjacent marker, elite Safeguard
  // "The Living Shan't Flee" single Quantum 150%. "The Dead Shan't Avoid" (under Overdue Obituary)
  // is Blast Quantum 100% to primary + adjacent; targets above 50% HP instead take Quantum Atrophy DMG
  // of 50% ATK + 5% target Max HP. `sorrowOverdue` switches Living -> Dead (see ai/passive below).
  'The Long Arms of Sorrow': {
    abilities: [
      { id: 'sorrow_living', name: "The Living Shan't Flee", targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Quantum' }] },
      { id: 'sorrow_dead', name: "The Dead Shan't Avoid", targetRule: 'blast', effects: [
        { op: 'atrophy', to: 'targets', elem: 'Quantum', mult: 0.5, fromMaxHp: 0.05, hpAbove: 0.5, fallbackMult: 1.0 },
      ] },
      { id: 'sorrow_overdue', name: 'Between Life and Death', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        const overdue = (sim.rt(actor) as Record<string, unknown>).sorrowOverdue === true
        rt.patternIndex = (rt.patternIndex ?? 0) + 1
        return behavior.abilities.find(a => a.id === (overdue ? 'sorrow_dead' : 'sorrow_living'))
      },
    },
    passive: {
      onSpawn(sim, self) {
        sim.rt(self).sorrowOverdue = false
      },
      onHitTaken(sim, self) {
        if (sim.rt(self).sorrowOverdue === true) return
        if (self.hp > 0 && self.hp <= self.maxHp * 0.5) {
          sim.rt(self).sorrowOverdue = true
          sim.addBuff(self, { id: 'overdue_obituary', name: 'Overdue Obituary', mods: [], turns: Infinity, unremovable: true, sourceId: self.id } as never)
          sim.log(`${self.name}: enters Overdue Obituary - The Living Shan't Flee enhances to The Dead Shan't Avoid`)
        }
      },
      onAfterAttack(sim, self, targets) {
        const guide = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Guide of Withering'))
        if (!guide) return
        for (const t of targets) {
          if (t.dead || t.side !== 'ally' || t.kind !== 'char') continue
          sim.applyOrRefreshDot(t, { kind: 'HastenedDeath', elem: 'Quantum', turns: 999, baseDmg: 0, sourceUnit: self })
        }
      },
    },
  },
  // "Prepare to Fight" (Charge) -> "Bursting Detonation" (Impair): enters Charging, next action
  // detonates self and deals Wind DMG 300% to target + adjacents, 100% base chance Outrage (2 Turns)
  // on primary target. Death-rattle "Entomon Eulogy": on killing blow, Wind 60% caster Max HP + 10
  // Toughness to all friendly units, 100% base chance 2 stacks DMG Taken +10% (3 Turns, max 10).
  'Lesser Sting': {
    abilities: [
      { id: 'lesser_prepare', name: 'Prepare to Fight', targetRule: 'self', effects: [] },
      { id: 'lesser_detonation', name: 'Bursting Detonation', targetRule: 'blast', effects: [
        { op: 'blast', mult: 3.0, adjMult: 3.0, elem: 'Wind' },
        { op: 'selfDestruct' },
      ] },
    ],
    ai: {
      choose(sim, actor, _rt, behavior) {
        if (sim.hasBuff(actor, 'lesser_charging')) return behavior.abilities.find(a => a.id === 'lesser_detonation')
        return behavior.abilities.find(a => a.id === 'lesser_prepare')
      },
    },
    passive: {
      onAfterAttack(sim, self, targets, ability) {
        if (ability?.id === 'lesser_prepare') {
          sim.addBuff(self, { id: 'lesser_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: self.id })
          sim.log(`${self.name}: Prepare to Fight - Charging (next action Bursting Detonation)`)
        } else if (ability?.id === 'lesser_detonation') {
          sim.removeBuff(self, 'lesser_charging')
          const primary = targets[0]
          if (primary && !primary.dead) {
            sim.applyDebuff(self, primary, 1.0, () => {
              sim.addBuff(primary, { id: 'outrage', name: 'Outrage', mods: [], turns: 2, debuff: true, sourceId: self.id })
              sim.logger.emit({ type: 'CONTROL_APPLIED', source: self.name, target: primary.name, sourceId: self.id, targetId: primary.id, payload: { kind: 'Outrage', turns: 2 } })
              sim.log(`${primary.name}: Outrage - will attack its own allies`)
              return true
            }, 'Outrage')
          }
        }
      },
      onBreak(sim, self) {
        // Raw has no explicit break-cancel text; cancel manual charge to avoid a stuck forced-detonation state.
        if (sim.hasBuff(self, 'lesser_charging')) {
          sim.removeBuff(self, 'lesser_charging')
          sim.log(`${self.name}: Weakness Break - Charging cancelled`)
        }
      },
      onKilled(sim, self) {
        for (const t of sim.allies(self.side)) {
          sim.hit(self, t, { type: 'basic', scaleStat: 'hp', mult: 0.6, elem: 'Wind', toughDmg: 10, canCrit: false, fromDeadAttacker: true, label: 'Entomon Eulogy' })
          if (t.dead) continue
          sim.applyDebuff(self, t, 1.0, () => sim.addBuff(t, { id: 'sting_vuln', name: 'DMG Taken Up', mods: [{ stat: 'vulnAll', value: 0.10 }], turns: 3, stacks: 2, maxStacks: 10, sourceId: self.id, debuff: true }), 'Entomon Eulogy')
        }
      },
    },
  },
  // "Hemotort Gnaw" single Imaginary 260% + a spawn "Hemotort Stain" marker. Death-rattle "Hemotort
  // Entrustment": a killing blow passes the marker to adjacent friendly units. Deviation: the canon
  // "Hemotort Corruption on hit (based on DMG not offset by a Shield)" and the Stain's own on-attack
  // corruption are not modelled вЂ” the Stain is a marker only.
  'Ichor Memosprite: Canine': {
    abilities: [
      { id: 'canine_gnaw', name: 'Hemotort Gnaw', targetRule: 'single', effects: [{ op: 'attack', mult: 2.6, elem: 'Imaginary' }] },
      { id: 'canine_stain_talent', name: 'Hemotort Stain', targetRule: 'self', require: { buff: '__never__' }, effects: [] },
      { id: 'canine_entrustment', name: 'Hemotort Entrustment', targetRule: 'self', require: { buff: '__never__' }, effects: [] },
    ],
    ai: new PatternAI(['canine_gnaw', 'canine_stain_talent', 'canine_entrustment']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'canine_stain', name: 'Hemotort Stain', mods: [], turns: Infinity, sourceId: self.id })
      },
      onKilled(sim, self) {
        for (const t of adjacentFriendlyUnits(sim, self)) {
          sim.addBuff(t, { id: 'canine_stain', name: 'Hemotort Stain', mods: [], turns: Infinity, sourceId: self.id })
        }
      },
    },
  },
  // ---- Batch 17 вЂ” Illusion variants, support/redirect markers, death-state family --------------
  // Illusion elemental strikers: the raw text says only "minor Ice DMG" (no multiplier) в†’ authored to
  // match their non-Illusion counterparts (Ice Edge 200%, Lance 250%). Their weakness/mode differ from
  // the base Ice Edge / Lance entries, which is why they are separate base names.
  'Ice Edge (Illusion) (1)': {
    abilities: [{ id: 'iceedgeillus1_icywind', name: 'Icy Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Ice' }] }],
    ai: new PatternAI(['iceedgeillus1_icywind']),
  },
  'Ice Edge (Illusion) (2)': {
    abilities: [{ id: 'iceedgeillus2_icywind', name: 'Icy Wind', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.0, elem: 'Ice' }] }],
    ai: new PatternAI(['iceedgeillus2_icywind']),
  },
  'Lance of the Eternal Freeze (Illusion) (1)': {
    abilities: [{ id: 'lanceillus1_everwinter', name: 'Everwinter Reverberance', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] }],
    ai: new PatternAI(['lanceillus1_everwinter']),
  },
  'Lance of the Eternal Freeze (Illusion) (2)': {
    abilities: [{ id: 'lanceillus2_everwinter', name: 'Everwinter Reverberance', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 2.5, elem: 'Ice' }] }],
    ai: new PatternAI(['lanceillus2_everwinter']),
  },
  // "Pierce the Night Sky" single Wind 200% + "Shine Like Meteors" (1 Stormride stack on ONE friendly
  // unit). New primitive carried: `buff { to:'allyRandom' }`. Deviation: Stormride's "immediately take
  // action at the end of their turn" is a marker only.
  'Meteoric Eagle': {
    abilities: [
      { id: 'eagle_pierce', name: 'Pierce the Night Sky', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Wind' }] },
      { id: 'eagle_storm', name: 'Shine Like Meteors', targetRule: 'self', effects: [{ op: 'buff', to: 'allyRandom', buff: { id: 'stormride', name: 'Stormride', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['eagle_storm', 'eagle_pierce']),
  },
  // "Hemotort Graze" single Imaginary 280% + "Hemotort Resonance" (self + other Pheasants enter the
  // Resonance state). Deviation: the reactive "another Resonance Pheasant attacks в†’ this unit also
  // attacks" trigger is not modelled (marker), and the marker is applied to the whole friendly side
  // rather than only fellow Pheasants.
  'Ichor Memosprite: Pheasant': {
    abilities: [
      { id: 'pheasant_graze', name: 'Hemotort Graze', targetRule: 'single', effects: [{ op: 'attack', mult: 2.8, elem: 'Imaginary' }] },
      { id: 'pheasant_resonance', name: 'Hemotort Resonance', targetRule: 'self', effects: [{ op: 'buff', to: 'allies', buff: { id: 'pheasant_resonance', name: 'Hemotort Resonance', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['pheasant_resonance', 'pheasant_graze']),
  },
  // "Arrest" single Physical 250% + "Guard" (applies "Fealty" to ONE friendly unit). Deviation: Fealty's
  // DMG-redirect ("transfer the attack's DMG to the Doggo") and the granted Punchline are marker-only.
  'Security Doggo': {
    abilities: [
      { id: 'doggo_arrest', name: 'Arrest', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] },
      { id: 'doggo_guard', name: 'Guard', targetRule: 'self', effects: [{ op: 'buff', to: 'allyRandom', buff: { id: 'doggo_fealty', name: 'Fealty', mods: [], turns: Infinity } }] },
    ],
    ai: new PatternAI(['doggo_arrest', 'doggo_guard']),
  },
  // "Love Stormfall Day" single Lightning 280% + the Rainy/Sunny death-states. Spawns Rainy (marker).
  // Deviation: the "Elation DMG / Elation Skill в†’ Sunny" switch (25% action delay + Punchline) is not
  // modelled, so the unit always dies Rainy and runs the 5-bounce death-rattle (100% ATK + a guaranteed
  // Shock, authored вЂ” the data only says "high chance"); the Sunny branch (allies +25% CRIT DMG, 2 Turns)
  // is implemented but unreachable without the switch.
  'Magical Girl Troupe (Enemy)': {
    abilities: [{ id: 'mg_dayfall', name: 'Love Stormfall Day', targetRule: 'single', effects: [{ op: 'attack', mult: 2.8, elem: 'Lightning' }] }],
    ai: new PatternAI(['mg_dayfall']),
    passive: {
      onSpawn(sim, self) {
        // the state lives in `rt` because Lifecycle.kill wipes `self.buffs` before `onKilled` runs.
        sim.rt(self).mg_state = 'rainy'
        sim.addBuff(self, { id: 'mg_rainy', name: 'Rainy Day', mods: [], turns: Infinity, sourceId: self.id })
      },
      onKilled(sim, self) {
        if (sim.rt(self).mg_state === 'rainy') {
          const foes = sim.units().filter(u => u.side !== self.side && !u.dead)
          for (let i = 0; i < 5 && foes.length; i++) {
            const t = sim.rngPick(foes)
            sim.hit(self, t, { type: 'skill', mult: 1.0, elem: 'Lightning', canCrit: false, fromDeadAttacker: true, label: 'Gentle Rains' })
            if (t.dead) continue
            sim.applyDot(t, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: Math.floor(sim.effAtk(self) * 1.0), stacks: 1, sourceUnit: self })
          }
        } else {
          for (const a of sim.allies(self.side)) {
            if (a.dead) continue
            sim.addBuff(a, { id: 'mg_sunnycrit', name: 'Sunny Skies', mods: [{ stat: 'critDmg', value: 0.25 }], turns: 2, sourceId: self.id })
          }
        }
      },
    },
  },
  // ---- Batch 18 вЂ” arena/Khaslana adds, elemental status, support-marker family ------------------
  // "Let Blank Wishes Become Whole" AoE Physical ("minor" в†’ authored 150%). Deviation: "Let Not Gold
  // Flow For Naught" (Khaslana loses HP per Shadow created) is not modelled.
  'Shadow of "Hatred"': {
    abilities: [{ id: 'hatred_wishes', name: 'Let Blank Wishes Become Whole', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 1.5, elem: 'Physical' }] }],
    ai: new PatternAI(['hatred_wishes']),
  },
  // "Outrage" single Wind 200% + Wind Shear (50% ATK, 2 Turns) + an "Outrage" mark. Deviation: the
  // Outrage control ("cannot act N turns, attacks a random ally") is a marker debuff only; its
  // duration is authored 2 turns (the data says "a number of turns").
  'Twig of Wintry Wind': {
    abilities: [{ id: 'twig_outrage', name: 'Outrage', targetRule: 'single', effects: [
      { op: 'attack', mult: 2.0, elem: 'Wind' },
      { op: 'dot', kind: 'WindShear', mult: 0.5, turns: 2, chance: 1.0 },
      { op: 'control', kind: 'Outrage', chance: 1.0, turns: 2 },
    ] }],
    ai: new PatternAI(['twig_outrage']),
  },
  // "Capture" single Imaginary ("minor" в†’ authored 200%). Deviation: "Ugly Close-Up" (Elation photo
  // rating + Punchline to the target team) is not modelled (no enemy-side Punchline resource).
  'Furbo Journalist': {
    abilities: [{ id: 'furbo_capture', name: 'Capture', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Imaginary' }] }],
    ai: new PatternAI(['furbo_capture']),
  },
  // "First Bloom" (support): 1 stack of "Wicked Grin" (DMG dealt up, max 10) to ONE ally. `dmgAll`
  // per-stack is authored 10% (the data gives no magnitude). Deviation: the canon recipient is
  // specifically "Paramount Bliss Inverted: Illwish Archlotus" (approximated as a random ally) and
  // "Fatal Mockery" (Punchline on kill) is not modelled.
  'Illwish Lotus': {
    abilities: [{ id: 'illwish_bloom', name: 'First Bloom', targetRule: 'self', effects: [{ op: 'buff', to: 'allyRandom', buff: { id: 'wicked_grin', name: 'Wicked Grin', mods: [{ stat: 'dmgAll', value: 0.10 }], turns: Infinity, maxStacks: 10 } }] }],
    ai: new PatternAI(['illwish_bloom']),
  },
  // "Crackle Shot" single Quantum 200% + "Happiness Charm" (ONE random of: self ATK +50%, advance all
  // allies 50%, or Strong Reverberation on the OTHER allies). New primitives carried: `oneOf` (seeded
  // random pick) + the `alliesOther` recipient. Deviation: "Magic of Smiles" (first-hit Punchline +
  // Charm) is not modelled вЂ” the Charm just runs in the rotation.
  'Autonomous Wand': {
    abilities: [
      { id: 'wand_crackle', name: 'Crackle Shot', targetRule: 'single', effects: [{ op: 'attack', mult: 2.0, elem: 'Quantum' }] },
      { id: 'wand_charm', name: 'Happiness Charm', targetRule: 'self', effects: [{ op: 'oneOf', effects: [
        { op: 'buff', buff: { id: 'wand_atk', name: 'Happiness Charm (ATK up)', mods: [{ stat: 'atkPct', value: 0.5 }], turns: 2 } },
        { op: 'advance', to: 'allies', pct: 0.5 },
        { op: 'buff', to: 'alliesOther', buff: { id: 'reverberation', name: 'Strong Reverberation', mods: [], turns: 2, debuff: true } },
      ] }] },
    ],
    ai: {
      choose(sim, actor, rt, behavior) {
        if (sim.rt(actor).wandCharmReady === true) return behavior.abilities.find(a => a.id === 'wand_charm')
        const seq = ['wand_crackle', 'wand_charm']
        const id = seq[rt.patternIndex % seq.length]!
        rt.patternIndex++
        return behavior.abilities.find(a => a.id === id)
      },
    },
    passive: {
      onHitTaken(sim, self) {
        const rt = sim.rt(self)
        if (rt.wandFirstHit === true) return
        rt.wandFirstHit = true
        rt.wandCharmReady = true
        sim.gainPunchline(3, self)
        sim.log(`${self.name}: Magic of Smiles - team gains 3 Punchline; uses Happiness Charm`)
        sim.queueEnemyExtra(self)
      },
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id === 'wand_charm') sim.rt(self).wandCharmReady = false
      },
    },
  },
  // Crowned in Mortal Name: Deception's Crown on ONE ally; dispels control/restores Toughness on
  // application. The Authentic Plunges: crown holder heals 35% of DMG taken after being attacked,
  // gains Physical/Fire Weaknesses and +100% Break DMG taken. Defeat or Weakness Break ends both
  // the Crown and Insatiable Vanity.
  'Memory Zone Meme "Insatiable Vanity"': {
    abilities: [{ id: 'vanity_crown', name: 'Crowned in Mortal Name', targetRule: 'self', effects: [{ op: 'buff', to: 'allyRandom', buff: { id: 'deception_crown', name: "Deception's Crown", mods: [], turns: Infinity } }] }],
    ai: new PatternAI(['vanity_crown']),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'vanity_crown') return
        for (const t of sim.allies(self.side)) {
          if (t.dead || !t.buffs.some(b => b.id === 'deception_crown')) continue
          sim.removeDots(t, d => d.kind === 'Freeze' || d.kind === 'Imprisonment' || d.kind === 'Entanglement')
          for (const b of [...t.buffs]) if (b.actionLock) sim.removeBuff(t, b.id)
          if (t.maxToughness > 0) sim.restoreToughness(t)
          for (const el of ['Physical', 'Fire'] as const) if (!t.weaknesses.includes(el)) t.weaknesses.push(el)
          sim.addBuff(t, { id: 'deception_crown_break', name: 'Deception: Break Vulnerable', mods: [{ stat: 'vulnType:break', value: 1.0 }], turns: Infinity, sourceId: self.id, debuff: true })
          sim.log(`${t.name}: Deception's Crown - control dispelled, Toughness restored, Physical/Fire Weakness, +100% Break DMG taken`)
        }
      },
      onTargetAttacked(sim, self, attacker, target) {
        if (attacker.side !== 'ally' || target.side !== 'enemy' || target.dead) return
        if (!target.buffs.some(b => b.id === 'deception_crown')) return
        const last = [...sim.logger.events].reverse().find(e => e.type === 'DAMAGE_DEALT' && e.targetId === target.id && e.sourceId === attacker.id)
        const dmg = Number((last?.payload as { amount?: number } | undefined)?.amount ?? 0)
        if (dmg > 0) sim.heal(target, Math.floor(dmg * 0.35), self)
      },
      onKilled(sim, self) { clearCrown(sim, self) },
      onBreak(sim, self) {
        clearCrown(sim, self)
        if (!self.dead) sim.kill(self, self)
      },
    },
  },
  // The Lacrimal / Ethmoid "Bones" carry NO skills in the data в†’ an authored default single Physical
  // attack so the catalog entry is playable (Toughness 120 tanky add).
  'Dried Lacrimal Bone': {
    abilities: [{ id: 'bone_strike', name: 'Bone Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Physical' }] }],
    ai: new PatternAI(['bone_strike']),
    passive: {
      onHitTaken(sim, self, attacker) { mirrorLinkedDamage(sim, self, attacker, 'Decimator, Karma') },
      onKilled(sim, self, killer) { boneKilled(sim, self, killer) },
      onTurnStart(sim, self) { eyeBoughTurnStart(sim, self) },
    },
  },
  'Languid Ethmoid Bone': {
    abilities: [{ id: 'bone_strike2', name: 'Bone Strike', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Physical' }] }],
    ai: new PatternAI(['bone_strike2']),
    passive: {
      onHitTaken(sim, self, attacker) { mirrorLinkedDamage(sim, self, attacker, 'Decimator, Karma') },
      onKilled(sim, self, killer) { boneKilled(sim, self, killer) },
      onTurnStart(sim, self) { eyeBoughTurnStart(sim, self) },
    },
  },
  // ---- Batch 19 вЂ” state/resource supports, sub-field ports, summon adds ------------------------
  // Lurking [Enhance] (self "Lurking" marker), Broken Rationality [Single] Physical 250%,
  // Insidious Agitation [Single] Physical 450% (only while Lurking, then dispels Lurking).
  // Flawed [Talent]: while Lurking, DMG taken +50%; if Weakness Break dispels Lurking, delay 50%
  // and keep the +50% DMG taken until the start of its next action.
  'Black Tide Council': {
    abilities: [
      { id: 'btc_lurking', name: 'Lurking', targetRule: 'self', effects: [{ op: 'buff', buff: { id: 'btc_lurking', name: 'Lurking', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: Infinity } }] },
      { id: 'btc_broken', name: 'Broken Rationality', targetRule: 'single', effects: [{ op: 'attack', mult: 2.5, elem: 'Physical' }] },
      { id: 'btc_insidious', name: 'Insidious Agitation', targetRule: 'single', require: { buff: 'btc_lurking' }, effects: [
        { op: 'attack', mult: 4.5, elem: 'Physical' }, { op: 'dispelSelf', id: 'btc_lurking' },
      ] },
    ],
    ai: new PatternAI(['btc_lurking', 'btc_insidious', 'btc_broken']),
    passive: {
      onBreak(sim, self) {
        if (!sim.hasBuff(self, 'btc_lurking')) return
        sim.removeBuff(self, 'btc_lurking')
        sim.delay(self, 0.50)
        sim.addBuff(self, { id: 'btc_flawed_vuln', name: 'Flawed', mods: [{ stat: 'vulnAll', value: 0.50 }], turns: 1, sourceId: self.id })
        sim.log(`${self.name}: Flawed - Lurking dispelled by Weakness Break (+50% DMG taken, delayed 50%)`)
      },
      onTurnStart(sim, self) {
        if (sim.hasBuff(self, 'btc_flawed_vuln')) sim.removeBuff(self, 'btc_flawed_vuln')
      },
    },
  },
  // Oppressive Embrace: Restrains the target (marker = Svarog's `svarog_restrain`) and deals 50% of
  // Target Max HP (authored as Atrophy fromMaxHp 0.5). Disabling Field only hits the Restrained unit
  // (`targetBuff`). Overload Warning charges, enters Overload Mode and casts "Controlled Blasting"
  // (raw has no value for it -> authored AoE Physical 300%) on its next action: the В§56c state
  // machine keeps `arm_controlled` unavailable until the Overload marker exists.
  'Auxiliary Robot Arm Unit': {
    abilities: [
      { id: 'arm_embrace', name: 'Oppressive Embrace', targetRule: 'single', effects: [
        { op: 'debuff', buff: { id: 'svarog_restrain', name: 'Restrained', mods: [], turns: 2 } },
        { op: 'atrophy', fromMaxHp: 0.5, to: 'targets', elem: 'Physical', label: 'Oppressive Embrace' },
      ] },
      { id: 'arm_field', name: 'Disabling Field', targetRule: 'single', targetBuff: 'svarog_restrain', effects: [
        { op: 'atrophy', fromMaxHp: 0.5, to: 'targets', elem: 'Physical', label: 'Disabling Field' },
      ] },
      { id: 'arm_overload', name: 'Overload Warning', targetRule: 'self', cast: 1, effects: [
        { op: 'buff', buff: { id: ARM_OVERLOAD, name: 'Overload Mode', mods: [], turns: 2 } },
      ] },
      { id: 'arm_controlled', name: 'Controlled Blasting', targetRule: 'single', effects: [{ op: 'attack', mult: 15.0, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['arm_embrace', 'arm_field', 'arm_overload', 'arm_controlled']),
    states: {
      initial: 'normal',
      states: [
        { id: 'normal', name: 'Normal', disabledAbilities: ['arm_controlled'] },
        { id: 'overload', name: 'Overload Mode', buff: ARM_OVERLOAD, availableAbilities: ['arm_controlled'] },
      ],
      transitions: [
        { from: ['normal'], to: 'overload', when: { buff: ARM_OVERLOAD } },
        { from: ['overload'], to: 'normal', when: { abilityUsed: 'arm_controlled' } },
      ],
    },
  },
  // Diadem of the Stale [Defense] (self Shield 15% Max HP + a Barrier on one ally вЂ” the canon
  // Barrier target is the enemy "Argenti", approximated as a random ally). "Imitation of Alacritous
  // Desire" (killing-blow Barrier) and the Soulfreed branch are not modelled.
  '"The Shield"': {
    abilities: [{ id: 'shield_diadem', name: 'Diadem of the Stale', targetRule: 'self', effects: [
      { op: 'shield', frac: 0.15, to: 'self' },
    ] }],
    ai: new PatternAI(['shield_diadem']),
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (ability?.id !== 'shield_diadem') return
        const argenti = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Argenti'))
        if (argenti) sim.addBuff(argenti, { id: ENEMY_BARRIER_BUFF_ID, name: 'Barrier', mods: [], turns: Infinity, sourceId: self.id, barrier: true })
      },
      onKilled(sim, self, killer) {
        if (killer.dead) return
        sim.addBuff(killer, { id: 'shield_imitation_barrier', name: 'Imitation of Alacritous Desire', mods: [], turns: 2, sourceId: self.id, shield: Math.round(self.maxHp * 0.10) } as never)
      },
    },
  },
  // Mutual Sacrifice: Demise's Storm [Blast] Physical 50%/25%, Mutual Sacrifice: Fading Fate [AoE]
  // Physical 50%. "Prayers For Me" (CC resist в†’ `controlImmune`) modelled in onSpawn; the Corrosion /
  // Flame-Reaver summon interactions are not modelled.
  'Long-Shattered Vessel': {
    abilities: [
      { id: 'lsv_storm', name: "Mutual Sacrifice: Demise's Storm", targetRule: 'single', effects: [{ op: 'blast', mult: 0.5, adjMult: 0.25, elem: 'Physical' }] },
      { id: 'lsv_fate', name: 'Mutual Sacrifice: Fading Fate', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 0.5, elem: 'Physical' }] },
    ],
    ai: new PatternAI(['lsv_storm', 'lsv_fate']),
    passive: {
      onSpawn(sim, self) {
        const rt = sim.mechanics.defenseOf(self)
        rt.defense = { ...rt.defense, controlImmune: true }
      },
    },
  },
  // Crude / Mellow Fruits [Charge] вЂ” produce "Lavish Fruits" for the Abundant Ebon Deer. The Energy
  // transfer to the Deer and "Flamboyant Gore" are not modelled в†’ the charge is a stackable marker.
  'Twig of Lavish Fruits': {
    abilities: [
      { id: 'lavish_crude', name: 'Crude Fruits', targetRule: 'self', cast: 1, effects: [{ op: 'buff', buff: { id: 'lavish_fruit', name: 'Lavish Fruits', mods: [], turns: Infinity, maxStacks: 99 } }] },
      { id: 'lavish_mellow', name: 'Mellow Fruits', targetRule: 'self', cast: 1, effects: [{ op: 'buff', buff: { id: 'lavish_fruit', name: 'Lavish Fruits', mods: [], turns: Infinity, maxStacks: 99 } }] },
    ],
    ai: new PatternAI(['lavish_crude', 'lavish_mellow']),
  },
  // Skill-less beholders в†’ an authored default single Physical attack so the catalog entry is playable.
  'Shoot of Hundred Eyes': {
    abilities: [{ id: 'eyes_strike', name: 'Gaze', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Physical' }] }],
    ai: new PatternAI(['eyes_strike']),
    passive: {
      onHitTaken(sim, self, attacker) { mirrorLinkedDamage(sim, self, attacker, 'Sublime, Radiant') },
      onKilled(sim, self, killer) { eyeBoughKilled(sim, self, killer) },
      onTurnStart(sim, self) { eyeBoughTurnStart(sim, self) },
    },
  },
  'Twig of Hundred Eyes': {
    abilities: [{ id: 'eyes_strike2', name: 'Gaze', targetRule: 'single', effects: [{ op: 'attack', mult: 1.5, elem: 'Physical' }] }],
    ai: new PatternAI(['eyes_strike2']),
    passive: {
      onHitTaken(sim, self, attacker) { mirrorLinkedDamage(sim, self, attacker, 'Sublime, Radiant') },
      onKilled(sim, self, killer) { eyeBoughKilled(sim, self, killer) },
      onTurnStart(sim, self) { eyeBoughTurnStart(sim, self) },
    },
  },
  // Follower Growth [Enhance] вЂ” "Ally Gratuity" (All-Type RES PEN +5%/stack, max 4) to the unit's OWN
  // allies. The "Ally Popularity" / sub-field trigger is not modelled (grants on cast).
  'Output Port 1': {
    abilities: [{ id: 'port1_growth', name: 'Follower Growth', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'port1_growth_marker', name: 'Follower Growth', mods: [], turns: 1 } }] }],
    ai: new PatternAI(['port1_growth']),
    passive: {
      onHitTaken(sim, self, attacker) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Super Idol: Center of Attention'))
        if (!boss || !attacker || attacker.side !== 'ally') return
        const rt = sim.rt(boss) as Record<string, unknown>
        const maxPop = Number(rt.idolMaxPopularity ?? 3)
        const before = Number(rt.idolAllyPopularity ?? 0)
        const after = Math.min(maxPop, before + 1)
        rt.idolAllyPopularity = after
        const b = boss.buffs.find(x => x.id === 'idol_ally_popularity')
        if (b) b.stacks = after
        sim.advance(self, 0.25)
        sim.log(`${self.name}: Ally Popularity ${before} -> ${after}/${maxPop}`)
        if (after >= maxPop) {
          rt.idolAllyPopularity = 0
          const bb = boss.buffs.find(x => x.id === 'idol_ally_popularity')
          if (bb) bb.stacks = 0
          for (const u of sim.allies(boss.side)) {
            if (u.dead || !u.buffs.some(b => b.id === 'idol_subfield')) continue
            const loss = Math.max(1, Math.floor(u.maxHp * 0.15))
            sim.hpChange(u, -loss, 'true')
            if (u.hp <= 0) sim.kill(boss, u)
          }
          sim.gainPunchline(5, boss)
          sim.log(`${boss.name}: Popularity Burst (Ally) - sub-field units lose 15% Max HP, +5 Punchline`)
        }
      },
      onAfterAttack(sim, self) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Super Idol: Center of Attention'))
        if (!boss) return
        const rt = sim.rt(boss) as Record<string, unknown>
        const maxPop = Number(rt.idolMaxPopularity ?? 3)
        const stacks = Math.min(maxPop, Number(rt.idolAllyPopularity ?? 0))
        if (stacks <= 0) return
        for (const t of sim.allies('ally')) {
          if (t.dead || t.kind !== 'char' || !sim.hasBuff(t, 'live_subfield')) continue
          sim.addBuff(t, {
            id: 'ally_gratuity', name: 'Ally Gratuity (RES PEN up)',
            mods: [{ stat: 'resPenAll', value: 0.30 / maxPop }], turns: Infinity, stacks, maxStacks: maxPop, sourceId: boss.id,
          } as never)
          sim.log(`${t.name}: Ally Gratuity ${stacks}/${maxPop} (RES PEN +${Math.round(100 * 0.30 * stacks / maxPop)}%)`)
        }
      },
    },
  },
  // Bleeding Followers [Impair] - reduces Enemy Gratuity on sub-field enemies based on Enemy
  // Popularity loss; Enemy Gratuity grants up to +60% DMG at max stacks (max 3/4 by phase).
  'Output Port 2': {
    abilities: [{ id: 'port2_bleed', name: 'Bleeding Followers', targetRule: 'self', effects: [{ op: 'buff', to: 'self', buff: { id: 'port2_bleed_marker', name: 'Bleeding Followers', mods: [], turns: 1 } }] }],
    ai: new PatternAI(['port2_bleed']),
    passive: {
      onHitTaken(sim, self, attacker) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Super Idol: Center of Attention'))
        if (!boss || !attacker || attacker.side !== 'ally') return
        const rt = sim.rt(boss) as Record<string, unknown>
        const maxPop = Number(rt.idolMaxPopularity ?? 3)
        const before = Number(rt.idolEnemyPopularity ?? maxPop)
        const after = Math.max(0, before - 1)
        rt.idolEnemyPopularity = after
        const b = boss.buffs.find(x => x.id === 'idol_enemy_popularity')
        if (b) b.stacks = Math.max(0, maxPop - after)
        sim.advance(self, 0.25)
        sim.log(`${self.name}: Enemy Popularity ${before} -> ${after}`)
        if (after <= 0) {
          rt.idolEnemyPopularity = Number(rt.idolMaxPopularity ?? 3)
          const bb = boss.buffs.find(x => x.id === 'idol_enemy_popularity')
          if (bb) bb.stacks = 0
          for (const u of sim.allies(boss.side)) {
            if (u.dead || !u.buffs.some(b => b.id === 'idol_subfield')) continue
            const loss = Math.max(1, Math.floor(u.maxHp * 0.15))
            sim.hpChange(u, -loss, 'true')
            if (u.hp <= 0) sim.kill(boss, u)
          }
          sim.gainPunchline(5, boss)
          sim.log(`${boss.name}: Popularity Burst (Enemy) - sub-field units lose 15% Max HP, +5 Punchline`)
        }
      },
      onAfterAttack(sim, self) {
        const boss = sim.allies(self.side).find(u => !u.dead && u.name.startsWith('Super Idol: Center of Attention'))
        if (!boss) return
        const rt = sim.rt(boss) as Record<string, unknown>
        const maxPop = Number(rt.idolMaxPopularity ?? 3)
        const pop = Number(rt.idolEnemyPopularity ?? maxPop)
        const remove = Math.max(0, maxPop - pop)
        if (remove <= 0) return
        for (const u of sim.allies(boss.side)) {
          if (u.dead || !u.buffs.some(b => b.id === 'idol_subfield')) continue
          const b = u.buffs.find(x => x.id === 'enemy_gratuity')
          if (!b) continue
          const before = b.stacks ?? 1
          const after = Math.max(0, before - remove)
          if (after <= 0) sim.removeBuff(u, 'enemy_gratuity')
          else b.stacks = after
          sim.log(`${u.name}: Enemy Gratuity ${before} -> ${after}`)
        }
      },
    },
  },
  // ---- Batch 20 — Talent-only / special-state residuals (final ordinary mobs) -------------------
  // "Fickle Fortune" [Talent]: Immune to DMG. In Aventurine Gamble the dice are attackable
  // point-objects (base: immune; Complete: HP can drop to 1 -> Influx of Fortuity, guaranteed 6,
  // then explode on next hit). Gamble bookkeeping lives on the Aventurine owner runtime.
  '"All or Nothing"': {
    abilities: [{ id: 'aon_fickle', name: 'Fickle Fortune', targetRule: 'self', effects: [{ op: 'buff', buff: { id: 'aon_immune', name: 'Fickle Fortune (immune to DMG)', mods: [{ stat: 'mitigation', value: 1.0 }], turns: Infinity } }] }],
    ai: new PatternAI(['aon_fickle']),
    passive: {
      onSpawn(sim, self) {
        const rt = sim.rt(self) as Record<string, unknown>
        // Aventurine Complete gamble marks dice after spawn; default is immune (base/Diceroller-safe).
        if (rt.aventCompleteDie !== true) {
          sim.addBuff(self, { id: 'aon_immune', name: 'Fickle Fortune (immune to DMG)', mods: [{ stat: 'mitigation', value: 1.0 }], turns: Infinity, sourceId: self.id })
        }
      },
      damageTakenMult(sim, self, _attacker) {
        const rt = sim.rt(self) as Record<string, unknown>
        // Complete gamble dice can be reduced to 1 HP; before that they take normal damage.
        if (rt.aventCompleteDie === true && rt.influxOfFortuity !== true) return 1
        return 1
      },
      onHitTaken(sim, self, attacker) {
        if (attacker.side !== 'ally' || attacker.kind !== 'char') return
        const rt = sim.rt(self) as Record<string, unknown>
        const ownerId = rt.aventGambleOwnerId as string | undefined
        if (!ownerId) return
        const owner = sim.find(ownerId)
        if (!owner || owner.dead) return
        const ort = sim.rt(owner) as Record<string, unknown>
        const g = ort.aventGamble as {
          kind: 'bet' | 'mad_party' | 'mad_abyss'
          mode: 'base' | 'complete'
          gamblerIds: string[]
          dieIds: string[]
          points: Record<string, number>
          odds: number
          oddsCap: number
          firstDieDoubled?: boolean
          resolved?: boolean
        } | undefined
        if (!g || g.resolved) return
        if (!g.gamblerIds.includes(attacker.id)) return

        // Odds double each time the first (leftmost) All or Nothing is attacked (Complete raw).
        if (g.mode === 'complete') {
          const firstId = g.dieIds.find((id) => {
            const d = sim.find(id)
            return d && !d.dead && (d.name === '"All or Nothing"' || d.name.startsWith('"All or Nothing" #'))
          })
          if (firstId === self.id) {
            g.odds = Math.min(g.oddsCap, Math.max(1, g.odds * 2))
            sim.log(`${owner.name}: Gamble odds doubled to ${g.odds} (leftmost die hit)`)
          }
        }

        // Points: each hit rolls 1-6 and adds to gambler points; 10+ becomes gem (cap, no growth).
        // If Complete die already has Influx of Fortuity, guarantee 6 and explode the die.
        let roll = 1 + Math.floor(sim.rng() * 6)
        const influx = rt.influxOfFortuity === true
        if (influx) roll = 6
        const prev = g.points[attacker.id] ?? 0
        const next = prev >= 10 ? 10 : Math.min(10, prev + roll)
        g.points[attacker.id] = next
        sim.removeBuff(attacker, 'aon_points')
        sim.addBuff(attacker, { id: 'aon_points', name: `Gamble Points: ${next}${next >= 10 ? ' (Gem)' : ''}`, mods: [], turns: Infinity, stacks: next, maxStacks: 10, sourceId: owner.id })
        sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: attacker.name, sourceId: self.id, targetId: attacker.id, payload: { stat: 'gamble_points', before: prev, after: next, roll, odds: g.odds, mode: g.mode, influx } })
        sim.log(`${attacker.name} gains ${roll} Gamble point(s) (${prev} -> ${next})${influx ? ' [Influx of Fortuity]' : ''}`)

        if (g.mode === 'complete' && !influx && self.hp <= 1 && !self.dead) {
          rt.influxOfFortuity = true
          sim.addBuff(self, { id: 'influx_of_fortuity', name: 'Influx of Fortuity', mods: [], turns: Infinity, sourceId: owner.id })
          sim.log(`${self.name}: Influx of Fortuity (guaranteed 6 on next hit)`)
        } else if (g.mode === 'complete' && influx) {
          // Explode: remove die; damage Aventurine after Gamble resolution (stored).
          rt.aventExploded = true
          const exploded = (ort.aventExplodedDice as string[] | undefined) ?? []
          exploded.push(self.id)
          ort.aventExplodedDice = exploded
          sim.log(`${self.name} explodes (Influx of Fortuity consumed)`)
          // Remove from field immediately.
          self.dead = true
          self.hp = 0
          self.untargetable = true
          sim.logger.emit({ type: 'SUMMON_DESPAWNED', source: owner.name, target: self.name, sourceId: owner.id, targetId: self.id, payload: { reason: 'influx_exploded' } })
        }
      },
    },
  },
  // "Temporary Good Fortune" [Others]: on taking action this unit leaves the battle в†’ `fleeCountdown(1)`
  // (no attack). Deviation: "Double Bet" (Points double on defeat) is not modelled.
  '"All or Nothing: Double Fortune"': {
    abilities: [trotterPanic('aon_df_wait', 'Temporary Good Fortune')],
    ai: new PatternAI(['aon_df_wait']),
    passive: (() => {
      const flee = fleeCountdown(1)
      return {
        ...flee,
        onKilled(sim, self) {
          const boss = sim.units().find(u => !u.dead && u.side === 'enemy' && u.name.includes('Daring Diceroller'))
          if (boss) {
            sim.applyToughness(self, boss, self.elem ?? 'Physical', 20, 0, 1)
            const hp = Math.max(1, Math.round(boss.maxHp * 0.03))
            sim.loseHp(boss, hp, 'damage')
            sim.log(`Double Bet: Daring Diceroller loses 3% HP and 20 Toughness (Points double not modelled)`)
          } else {
            sim.log('Double Bet: Daring Diceroller not found (Points double not modelled)')
          }
        },
      }
    })(),
  },
  // "Brainteaser-Repeating Pun" [Others]: the brainteaser state is a marker (the ATK-type response is
  // not modelled). Takes 90% less DMG from characters (self `mitigation` 0.90). "Looping Explanation":
  // leaving the battle grants all targets +20% DMG. Deviation: the delay-on-solve and 35%-Max-HP
  // self-damage on a correct response are not modelled.
  '"Spirithief" Bartholos': {
    abilities: [trotterPanic('barth_pun', 'Brainteaser-Repeating Pun')],
    ai: new PatternAI(['barth_pun']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'barth_ward', name: 'Reduced DMG (90%)', mods: [{ stat: 'mitigation', value: 0.90 }], turns: Infinity, sourceId: self.id })
        const opts = ['basic', 'skill', 'ult'] as const
        const pick = opts[Math.floor(sim.rng() * opts.length)]
        sim.rt(self).barthReq = pick
        sim.addBuff(self, { id: 'barth_req', name: `Brainteaser: ${pick}`, mods: [], turns: Infinity, sourceId: self.id })
      },
      onHitTaken(sim, self, attacker, ability) {
        if (!ability || attacker.side !== 'ally') return
        const req = String(sim.rt(self).barthReq ?? 'basic')
        const got = ability
        if (got !== req) return
        const hp = Math.max(1, Math.round(self.maxHp * 0.35))
        sim.loseHp(self, hp, 'damage')
        sim.delay(self, 0.30)
        const opts = ['basic', 'skill', 'ult'] as const
        const pick = opts[Math.floor(sim.rng() * opts.length)]
        sim.rt(self).barthReq = pick
        sim.removeBuff(self, 'barth_req')
        sim.addBuff(self, { id: 'barth_req', name: `Brainteaser: ${pick}`, mods: [], turns: Infinity, sourceId: self.id })
        sim.log(`${self.name}: brainteaser solved (${got}) -> delayed, HP -35%, new: ${pick}`)
      },
      onKilled(sim, self) {
        for (const a of sim.allies('ally')) sim.addBuff(a, { id: 'barth_dmgup', name: 'DMG Boost', mods: [{ stat: 'dmgAll', value: 0.20 }], turns: Infinity, sourceId: self.id })
      },
    },
  },
  // "Tyrant of the Vanquished" [Talent]: cannot take action в†’ a no-op turn. "Bearing All Wounds":
  // DMG taken greatly increased (self `vulnAll` +100%) when attacked by a "Conquered"-state target.
  // Deviation: the conditional gate and the killing-blow HP drain of "The Giver..." are not modelled.
  'Conquer or Be Conquered': {
    abilities: [trotterPanic('cobc_idle', 'Tyrant of the Vanquished')],
    ai: new PatternAI(['cobc_idle']),
    passive: {
      onSpawn(sim, self) {
        sim.addBuff(self, { id: 'cobc_vuln', name: 'DMG taken +100%', mods: [{ stat: 'vulnAll', value: 1.0 }], turns: Infinity, sourceId: self.id })
        sim.rt(self).giverLastHp = self.hp
      },
      onHitTaken(sim, self) {
        const before = Number(sim.rt(self).giverLastHp ?? self.maxHp)
        const after = self.hp
        sim.rt(self).giverLastHp = after
        if (after >= before) return
        const ownerId = sim.rt(self).giverOwnerId as string | undefined
        const owner = ownerId ? sim.units().find(u => u.id === ownerId) : undefined
        if (!owner || owner.dead) return
        const pct = (before - after) / Math.max(1, self.maxHp)
        const restorable = owner.buffs.some(b => b.id === 'conquered') ? 0.5 : 1
        const amount = Math.round(owner.maxHp * restorable * pct)
        if (amount > 0) sim.heal(owner, amount, self)
        // Raw: when Conquer or Be Conquered HP decreases, paired character's Max HP reduction decreases.
        const conquered = owner.buffs.find(b => b.id === 'conquered')
        if (conquered) {
          const ratio = Math.max(0, Math.min(1, after / Math.max(1, self.maxHp)))
          const next = -0.5 * ratio
          const mod = conquered.mods.find(m => m.stat === 'maxRestorablePct')
          if (mod) mod.value = next
          else conquered.mods.push({ stat: 'maxRestorablePct', value: next })
          sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: owner.name, sourceId: self.id, targetId: owner.id, payload: { stat: 'maxRestorablePct', before: -0.5, after: next, from: 'Conquer or Be Conquered' } })
        }
        sim.log(`${owner.name} restores ${amount} HP from Conquer or Be Conquered (${Math.round(pct * 100)}%)`)
      },
      onKilled(sim, self) {
        const ownerId = sim.rt(self).giverOwnerId as string | undefined
        if (ownerId) {
          const owner = sim.units().find(u => u.id === ownerId)
          if (owner) {
            sim.removeBuff(owner, 'conquered')
            sim.removeBuff(owner, 'strife_fear')
          }
        }
        const giver = sim.allies('enemy').find(u => !u.dead && u.name === 'The Giver, Master of Legions, Lance of Fury')
        if (giver) {
          const pct = /\(Complete\)/.test(giver.name) ? 0.10 : 0.135
          sim.hpChange(giver, -Math.round(giver.maxHp * pct), 'true')
          sim.log(`${giver.name} loses ${Math.round(pct * 100)}% Max HP (Bearing All Wounds)`)
          if (giver.hp <= 0) sim.kill(self, giver)
        }
      },
    },
  },
  // Imaginary 300% + 25% delay; a charge telegraph; "Immortal" [Talent]: on a killing blow it enters
  // "Grave Wound" instead of dying (revives full HP) and advances all targets 20% (dispel Action Lock).
  // Deviation: the "Anti-Creator" charge resolution and the Action-Lock interaction are not modelled.
  'Imprisoned Mythos': {
    abilities: [
      { id: 'mythos_induce', name: 'Induce Frenzy', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }, { op: 'delay', pct: 0.25 }] },
      { id: 'mythos_curse', name: 'Blasphemous Curse', targetRule: 'self', cast: 1, effects: [{ op: 'buff', buff: { id: 'mythos_relief', name: 'Deliverance of Relief', mods: [], turns: Infinity } }] },
      { id: 'mythos_echoes', name: 'Echoes of Tragedy', targetRule: 'single', effects: [{ op: 'attack', mult: 3.0, elem: 'Imaginary' }, { op: 'delay', pct: 0.25 }] },
      { id: 'mythos_misfortune', name: 'Eternal Misfortune Inflamed', targetRule: 'self', effects: [] },
      { id: 'mythos_recurrence', name: 'Eternal Recurrence', targetRule: 'self', effects: [] },
      { id: 'mythos_immortal', name: 'Immortal', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['mythos_induce', 'mythos_curse', 'mythos_misfortune', 'mythos_echoes']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        if (ability.id === 'mythos_induce' || ability.id === 'mythos_echoes') {
          antiCreatorHatredGain(sim, self, ability, 5)
        }
      },
      onHitTaken(sim, self, attacker) { mirrorToAntiCreator(sim, self, attacker) },
      onKilled(sim, self) {
        antiCreatorGraveWound(sim, self)
        for (const t of sim.livingEnemiesOf(self)) sim.advance(t, 0.2)
        sim.revive(self, self.maxHp, self)
        sim.addBuff(self, { id: 'grave_wound', name: 'Grave Wound', mods: [], turns: 1, sourceId: self.id })
        sim.log(`${self.name} enters Grave Wound - advances all targets 20% and revives`)
      },
    },
  },
  // Blast Quantum 250%/200%, AoE 400% + SP в€’1, a charge telegraph; "Immortal" [Talent]: on a killing
  // blow (Grave Wound) all targets regenerate 15% Max Energy and the unit revives full HP.
  // Deviation: the Action-Lock dispel and "Rebellious" charge resolution are not modelled.
  'Manipulated Logos': {
    abilities: [
      { id: 'logos_hail', name: 'Hail Chaos', targetRule: 'single', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.0, elem: 'Quantum' }] },
      { id: 'logos_defiance', name: "A Fool's Defiance", targetRule: 'self', cast: 1, effects: [{ op: 'buff', buff: { id: 'logos_rebellious', name: 'Rebellious', mods: [], turns: Infinity } }] },
      { id: 'logos_pursuit', name: 'Foolish Pursuit', targetRule: 'self', effects: [] },
      { id: 'logos_eradicate', name: 'Eradication of Falsehood', targetRule: 'single', effects: [{ op: 'blast', mult: 2.5, adjMult: 2.0, elem: 'Quantum' }] },
      { id: 'logos_break', name: 'Break the Old, Build the New', targetRule: 'aoe', effects: [{ op: 'aoe', mult: 4.0, elem: 'Quantum' }, { op: 'sp', delta: -1 }] },
      { id: 'logos_recurrence', name: 'Eternal Recurrence', targetRule: 'self', effects: [] },
      { id: 'logos_immortal', name: 'Immortal', targetRule: 'self', effects: [] },
    ],
    ai: {
      choose(_sim, _actor, rt, behavior) {
        const seq = ['logos_hail', 'logos_defiance', 'logos_pursuit', 'logos_eradicate', 'logos_break']
        const idx = rt.patternIndex ?? 0
        rt.patternIndex = idx + 1
        return behavior.abilities.find(a => a.id === seq[idx % seq.length])
      },
    },
    passive: {
      onAfterAttack(sim, self, _targets, ability) {
        if (!ability) return
        if (ability.id === 'logos_break') antiCreatorHatredGain(sim, self, ability, 8)
        else if (ability.id === 'logos_hail' || ability.id === 'logos_eradicate') antiCreatorHatredGain(sim, self, ability, 5)
      },
      onHitTaken(sim, self, attacker) { mirrorToAntiCreator(sim, self, attacker) },
      onKilled(sim, self) {
        antiCreatorGraveWound(sim, self)
        for (const t of sim.livingEnemiesOf(self)) sim.gainEnergyFlat(t, t.maxEnergy * 0.15)
        sim.revive(self, self.maxHp, self)
        sim.addBuff(self, { id: 'grave_wound', name: 'Grave Wound', mods: [], turns: 1, sourceId: self.id })
      },
    },
  },
  // "Mirror Cognition" [Others]: transforms into another friendly unit and copies its abilities в†’ a
  // self-transform marker. Deviation: the copy (abilities + Base Stats) is not modelled.
  'Memory Zone Meme "Something In The Mirror"': {
    abilities: [{ id: 'mirror_cognition', name: 'Mirror Cognition', targetRule: 'self', effects: [{ op: 'buff', buff: { id: 'mirror_form', name: 'Mirror Cognition (transform)', mods: [], turns: Infinity } }] }],
    ai: new PatternAI(['mirror_cognition']),
  },
  // "Slumber Awakening" / "Eternal Continuation" [Talents]: a fixed 5-HP-bar entity that cannot act.
  // 1 bar depletes on attack (hpCount), Weakness Broken, or DoT DMG. Killing blow dispels Morbid
  // Dream from the corresponding target and restores 50% Max HP + 100% Max Energy.
  'Sombrous Sepulcher': {
    abilities: [trotterPanic('sepulcher_wait', 'Slumber Awakening')],
    ai: new PatternAI(['sepulcher_wait']),
    passive: {
      onSpawn(sim, self) {
        (self as any).hpCount = 5
      },
      onBreak(sim, self) {
        const c = (self as any).hpCount
        if (typeof c !== 'number' || c <= 0 || self.dead) return
        ;(self as any).hpCount = Math.max(0, c - 1)
        sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { stat: 'hpCount', value: (self as any).hpCount, action: 'weakness_break' } })
        if ((self as any).hpCount === 0) sim.kill(self, self)
      },
      onDotTaken(sim, self) {
        const c = (self as any).hpCount
        if (typeof c !== 'number' || c <= 0 || self.dead) return
        ;(self as any).hpCount = Math.max(0, c - 1)
        sim.logger.emit({ type: 'STAT_CHANGED', source: self.name, target: self.name, sourceId: self.id, targetId: self.id, payload: { stat: 'hpCount', value: (self as any).hpCount, action: 'dot' } })
        if ((self as any).hpCount === 0) sim.kill(self, self)
      },
      onKilled(sim, self) {
        const ownerId = sim.rt(self).morbidOwnerId as string | undefined
        if (!ownerId) return
        const owner = sim.units().find(u => u.id === ownerId)
        if (!owner || owner.dead) return
        sim.removeBuff(owner, 'morbid_dream')
        const hpRestore = Math.max(0, Math.floor(owner.maxHp * 0.5))
        if (hpRestore > 0) sim.heal(owner, hpRestore, self)
        if (owner.maxEnergy > 0) sim.gainEnergyRaw(owner, owner.maxEnergy - (owner.energy ?? 0))
      },
    },
  },
  // "Victor Upon Billions of Bones" [Talent]: cannot take action, spawned with War Armor (shared
  // `warArmor`). Deviation: the Glory-stack depletion, shatter Imaginary DMG, and "A Home After
  // Countless Scars" (killing-blow branch) are not modelled.
  'The Conquered': {
    abilities: [trotterPanic('conquered_wait', 'Victor Upon Billions of Bones')],
    ai: new PatternAI(['conquered_wait']),
    passive: warArmor(),
  },
}

/** В§57 "Channel Crossover": flip the broadcast channel on any incoming hit */
function flipChannel(sim: SimApi, self: Unit): void {
  const has = (id: string): boolean => self.buffs.some(b => b.id === id)
  if (has(CH_SURPRISE)) {
    sim.removeBuff(self, CH_SURPRISE)
    sim.addBuff(self, { id: CH_FRIGHT, name: 'Fright Channel', mods: [], turns: Infinity, sourceId: self.id })
    sim.log(`${self.name}'s Channel Crossover - switches to the Fright Channel`)
  } else if (has(CH_FRIGHT)) {
    sim.removeBuff(self, CH_FRIGHT)
    sim.addBuff(self, { id: CH_SURPRISE, name: 'Surprise Channel', mods: [], turns: Infinity, sourceId: self.id })
    sim.log(`${self.name}'s Channel Crossover - switches to the Surprise Channel`)
  }
}
