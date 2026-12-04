# Auto-Battle

**Type:** Combat

**Auto-Battle** is a feature in *Honkai: Star Rail* that automatically controls the player's team during combat.

While Auto-Battle is active, usage and targeting of abilities are determined by a variety of factors, including Skill Points, enemy weaknesses, enemy HP, team HP, Status Effects, etc.

Auto-Battle is unlocked during Simulated Universe: First Closed Beta, but may become unavailable during certain story battles. It is also unavailable during battles in Aptitude Showcases.

## AI Logic

### Common Logic

- Skills are more likely to be used the more Skill Points the team has.
  - The exceptions are healing Skills, and Skills which do not consume Skill Points.
- Healing Skills favor characters with lower current HP percentage, and avoid characters with more than 80% current HP.
- Damaging abilities favor enemies with matching weakness or are Weakness Broken.
  - This usually influences Single Target abilities to a greater extent than Blast abilities.
- Single Target and Bounce Basic ATKs and Skills favor enemies with lower current HP percentage.
  - This usually influences Basic ATKs to a greater extent than Skills.
- Blast abilities favor enemies with adjacent targets on both sides.
- Ultimates are used immediately when available (except healing Ultimates).
  - At battle start, a character entering the fight at full Energy casts their Ultimate before the first scheduled action.
  - The same pre-turn window applies before every later scheduled action.
- Single Target Ultimates favor enemies whose current HP percentage is between 20% and 80%.
- Healing Ultimates are not used until an ally reaches 50% current HP.
- Skills and Ultimates which summon Memosprites are used immediately when available.

### Ultimate Priority

When multiple Ultimates are ready to be used at the same time, higher priority Ultimates are used first. If there are multiple Ultimates with the same priority level, they will be used from left to right based on team slot.

| Priority Level | Ultimates |
| --- | --- |
| 7 | Aeon ★ Aha: Aha! Let There Be Laughter; Cyrene: Reunion at First Sight; Tribbie: Guess Who Lives Here |
| 6 | Asta: Astral Blessing; Bronya: The Belobog March; Castorice: Doomshriek, Dawn's Chime; Clara: Promise, Not Command; Evernight: O Wakeful World, Goodnight; Firefly: Fyrefly Type-IV: Complete Combustion; Gepard: Enduring Bulwark; Hanya: Ten-Lords' Decree, All Shall Obey; Mortenax Blade: Fornax Ex Corpore; Pearl: Appraise Soul's Ground; Robin: Vox Harmonique, Opus Cosmique; Ruan Mei: Petals to Stream, Repose in Dream; Silver Wolf LV.999: God Mode: ON!; Sparkle: The Hero with a Thousand Faces; Topaz and Numby: Turn a Profit!; Trailblazer (Harmony): All-Out Footlight Parade; Trailblazer (Remembrance): Together, Mem!; Yao Guang: Hexagram of Feathered Fortune; Yunli: Earthbind, Etherbreak |
| 5 | Anaxa: Sprouting Life Sculpts Earth; Aventurine: Roulette Shark; Aventurine • Waveflair: Grand Slam, Crest That High Tide; Black Swan: Bliss of Otherworld's Embrace; Boothill: Dust Devil's Sunset Rodeo; Cerydra: Scholar's Mate; Dan Heng • Permansor Terrae: A Dragon's Zenith Knows No Rue; Gallagher: Champagne Etiquette; Jiaoqiu: Pyrograph Arcanum; Lingsha: Dripping Mistscape; Luka: Coup de Grâce; Luocha: Death Wish; March 7th (Preservation): Glacial Cascade; Pela: Zone Suppression; Rin Tohsaka: An Gal Ta Ki Gal Šè; Sampo: Surprise Present; Silver Wolf: User Banned; Trailblazer (Elation): May the Trailblaze Fly You Starward; Welt: Synthetic Black Hole; Yukong: Diving Kestrel |
| 4 | Argenti: For In This Garden, Supreme Beauty Bestows and Merit Bestowed in "My" Garden; Arlan: Frenzied Punishment; Ashveil: Banquet: Insatiable Appetite; Blade: Death Sentence; Cipher: Yours Truly, Kitty Phantom Thief!; Dan Heng • Imbibitor Lunae: Azure's Aqua Ablutes All; Evanescia: Swordsong: Absolution Denied; Gilgamesh: Enuma Elish; Herta: It's Magic, I Added Some Magic; Himeko: Heavenly Flare; Hysilens: Maelstrom Rhapsody; Jingliu: Florephemeral Dreamflux; Jing Yuan: Lightbringer; Kafka: Twilight Trill; March 7th (The Hunt): March 7th, the Apex Heroine; Mydei: Throne of Bones; The Dahlia: Wallow... Entombed Ash; The Herta: Told Ya! Magic Happens; Trailblazer (Destruction): Stardust Ace; Trailblazer (Preservation): War-Flaming Lance; Qingque: A Quartet? Woo-hoo!; Sparxie: Party's Wildin' and Camera's Rollin'; Xueyi: Divine Castigation |
| 3 | Bailu: Felicitous Thunderleap; Hyacine: We Who Fly Into Twilight; Lynx: Snowfield First Aid; Natasha: Gift of Rebirth; Serval: Here Comes the Mechanical Fever |
| 2 | Acheron: Slashed Dream Cries in Red; Aglaea: Dance, Destined Weaveress; Archer: Unlimited Blade Works; Dan Heng: Ethereal Dream; Dr. Ratio: Syllogistic Paradox; Feixiao: Terrasplit; Fugue: Solar Splendor Shines Upon All; Fu Xuan: Woes of Many Morphed to One; Guinaifen: Watch This Showstopper; Himeko • Nova: We, Too, Stride the Stars; Hook: Boom! Here Comes the Fire!; Misha: G—Gonna Be Late!; Moze: Dash In, Gash Out; Rappa: Nindō Supreme: Aishiteru; Saber: Excalibur; Seele: Butterfly Flurry; Sushang: Shape of Taixu: Dawn Herald; Yanqing: Amidst the Raining Bliss |
| 1 | Cyrene: Verse ◦ Vow ∞; Huohuo: Tail: Spiritual Domination; Phainon: He Who Bears the World Must Burn; Robin • Summeretto: Ascend That Rhapsody in Blue; Sunday: Ode to Caress and Cicatrix; Tingyun: Amidst the Rejoicing Clouds |

### Character-Specific Logic

#### Acheron

- Basic ATK favors enemies with more debuffs, up to 5.
- Skill favors enemies with more debuffs, up to 5.
- Ultimate favors enemies with Crimson Knot.

#### Argenti

- 90 Energy Ultimate is given higher priority the more Normal enemies are present.
- 180 Energy Ultimate is given higher priority the more enemies of Elite tier or higher are present.

#### Arlan

- Skill is more likely to be used at higher current HP percentages.

#### Asta

- Skill is more likely to be used with more enemies on the field.

#### Blade

- Skill:
  - Is avoided if current HP percentage is 30% or less.
  - Is more likely to be used if current HP percentage is 30%–50%.
  - Is even more likely to be used the more HP Blade has above 50%, capping at 80%.
- Ultimate favors enemies with lower current HP percentage.

#### Boothill

- Skill:
  - While Energy is not full, favors enemies with lower current Toughness.
  - While Energy is full, favors stronger enemies.
- Ultimate:
  - While in the Standoff state, favors the Standoff target if they are not Weakness Broken.
  - Favors enemies without Physical weakness.

#### Bronya

- Skill:
  - Favors characters with higher damage potential.
  - Favors characters of damage-oriented Paths.
  - Favors characters with higher current Action Value.

#### Castorice

- Memosprite Skill is greatly favored while the Territory "Lost Netherland" is active.

#### Clara

- Skill is more likely to be used the more enemies are marked with Mark of Counter.

#### Cyrene

- Memosprite Skill:
  - Greatly favors Chrysos Heirs.
    - Favors special effects that are effective for the entire battle, followed by special effects that have a one-time effect.
  - Favors characters with higher damage potential.
  - Favors characters of damage-oriented Paths.

#### Dan Heng

- Skill favors enemies with higher damage potential.
- Ultimate favors slowed enemies.

#### Dan Heng • Imbibitor Lunae

- Ultimate:
  - Favors enemies whose current HP percentage is between 20% and 80%.

#### Dr. Ratio

- Skill:
  - Favors enemies with more debuffs (up to 5).
  - Favors enemies affected by Wiseman's Folly from Ultimate.
- Ultimate:
  - Favors enemies with more debuffs (up to 5).
  - Favors stronger enemies.

#### Feixiao

- Basic ATK favors stronger enemies.
- Skill favors stronger enemies.
- Ultimate:
  - Favors stronger enemies.
  - Favors Weakness Broken enemies.
- Boltsunder Blitz is used when the target is Weakness Broken.
- Waraxe Skyward is used when the target is not Weakness Broken.

#### Gallagher

- Skill prioritizes characters under Crowd Control debuffs.
- Ultimate:
  - Is normally treated as a healing Ultimate and will only be used when an ally's HP is low.
  - If a buff that enables Super Break DMG is active on the team, Gallagher's Ultimate will instead be treated as a damaging Ultimate and be used as soon as it is available.

#### Gepard

- Skill favors enemies that are not already Frozen.

#### Hanya

- Skill:
  - Favors stronger enemies.
  - Avoided if Burden is already active.
- Ultimate favors characters of damage-oriented Paths.

#### Himeko • Nova

- Skill is avoided if "Navigator's Semaphore" is already active.
- Ultimate:
  - If there are less than 3 points of "Source Energy", uses Ultimate.
  - If there are 3 points of "Source Energy," uses Ultimate.
- Assist Skill:
  - Favors Trailblaze Companions.
  - If a Trailblaze Companion triggers Companion Protocol: Verdict, all Trailblaze Companions that instead trigger Companion Protocol: Decimation will not use Assist Skill, and vice-versa.

#### Hook

- Skill:
  - Favors enemies with matching weakness and Weakness Broken enemies to a greater extent than most abilities.
  - Favors enemies with Burn.

#### Huohuo

- Skill:
  - Favors allies with adjacent allies.
  - Favors allies under Crowd Control debuffs.

#### Hyacine

- Ultimate is treated as a damaging Ultimate and used as soon as it is available.

#### Jiaoqiu

- Skill:
  - Only used with 3 or more Skill Points.
  - Favors stronger enemies.

#### Jing Yuan

- Skill is more likely to be used with multiple enemies on the field.

#### Lingsha

- Ultimate is treated as a damaging Ultimate and used as soon as it is available.

#### March 7th (Preservation)

- Skill:
  - Favors characters with lower current HP percentage.
  - Favors characters that do not have full Energy.
  - Favors locked-on characters.

#### March 7th (The Hunt)

- Skill:
  - Favors characters with higher SPD, up to 100.
  - Greatly favors Destruction, The Hunt, and Erudition characters.
- Ultimate favors stronger enemies.

#### Moze

- Skill:
  - Favors stronger enemies.
  - Favors enemies with lower current HP percentage.
- Ultimate:
  - Favors stronger enemies.
  - Favors the enemy that has been marked as "Prey."

#### Pela

- Skill is more likely to be used when Ascension 6 Bonus Ability is not active.

#### Phainon

- Ultimate:
  - Creation: Bloodthorn Ferry is more likely to be used if there is only one enemy on the field, and "Scourge" is less than 4.
  - Calamity: Soulscorch Edict is more likely to be used if there are multiple enemies on the field, and "Scourge" is less than 4.
  - Foundation: Stardeath Verdict is used when "Scourge" is greater than or equal to 4.

#### Trailblazer (Preservation)

- Skill is more likely to be used when Skill's DMG Mitigation effect is not active.
- Basic ATK is more likely to be used the more stacks Magma Will has, starting at 4 stacks.
- Basic ATK is more likely to be used when the free enhanced Basic ATK from Ultimate is active.

#### Qingque

- Skill is very likely to be used with 3 or 4 identical tiles, less likely to be used 2 identical tiles, and avoided if there are no identical tiles.

#### Robin • Summeretto

- Ultimate favors characters of damage-oriented Paths (Destruction, The Hunt, Erudition, Nihility, Elation); it falls back to other allies only when no damage-oriented character is present.

#### Seele

- Skill is more likely to be used if the SPD buff from Skill is not active.

#### Silver Wolf

- Basic ATK and Skill favor enemies with more debuffs (up to 5).

#### Sushang

- Skill favors Weakness Broken enemies.
- Ultimate:
  - Unlike most Single Target Ultimates, *does not* favor enemies whose current HP percentage is between 20% and 80%.
  - Instead favors enemies with lower current HP percentage.

#### Tingyun

- Basic ATK does not consider target weakness or Weakness Break status, unlike most Basic ATKs.
- Skill:
  - Favors characters with higher damage potential.
  - Favors characters of damage-oriented Paths.
  - Avoided when buff from Skill is already active.
- Ultimate:
  - Avoids Tingyun herself.
  - Avoids characters with full Energy.
  - Favors characters of damage-oriented Paths.

#### Welt

- Skill favors enemies with higher damage potential.

#### Xueyi

- Basic ATK and Skill favor enemies that are weak to Quantum but are not Weakness Broken.
- Ultimate:
  - Favors enemies that are not Weakness Broken.
  - Favors stronger enemies.

#### Yanqing

- Skill favors enemies with higher damage potential.

#### Yukong

- Skill is more likely to be used when Roaring Bowstrings is not active.

## Consumables

There is **1** consumables:

| Name | Effect | Type | Source | Recipe |
| --- | --- | --- | --- | --- |
| Automatic Wooden Dummy | Upon use, in the next battle, automatically enters auto-battle that cannot be turned off. If allies successfully enter auto-battle, the DMG dealt by all allies increases by 45%. | Attack Consumables | Omni-Synthesizer | Sold by The Insides of Mr. Huo's Coat |

## Other Languages

| Language | Official Name |
| --- | --- |
| **English** | Auto-Battle |
| **Chinese (Simplified)** | 自动战斗 |
| **Chinese (Traditional)** | 自動戰鬥 |
| **Japanese** | オート戦闘 |
| **Korean** | 자동 전투 |
| **Spanish** | Combate automático |
| **French** | Combat automatique |
| **Russian** | Автобитва |
| **Thai** | ต่อสู้อัตโนมัติ |
| **Vietnamese** | Tự Động Chiến Đấu |
| **German** | Auto-Kampf |
| **Indonesian** | Auto-Battle |
| **Portuguese** | Batalha Automática |

## Change History

Released in **Version 1.0**

**Version 2.4**

- Modified logic for Gallagher's Ultimate:
  - The following buffs will also cause Gallagher's Ultimate to be treated as a damaging Ultimate:
    - Firefly's Ultimate
    - Divergent Universe Blessing: Tide of Devastation
    - Divergent Universe Equation: Wastelander

---

**Version 2.3**

- Added logic to Gallagher's Ultimate:
  - When the Harmony Trailblazer's Ultimate is in effect, Gallagher's Ultimate will instead be treated as a damaging Ultimate and be used as soon as it is available.

---

**Version 1.4**

- If enabled at the start of a battle or wave, Auto-Battle will now immediately use available Ultimates instead of waiting for the first action to be finished.
- Auto-Battle is now able to use Ultimates between enemy extra actions.
- Some damage-dealing Ultimates are no longer use immediately upon becoming available. Auto-Battle will wait for available buffs to be applied before using them.

---

**Version 1.3**

- Removed logic from Tingyun's Skill: Favors characters with higher current Action Value.
- Added logics to Blade's Ultimate, which was previously missing any targeting logic:
  - Favors enemies with lower current HP percentage.
  - Favors enemies with matching weakness or are weakness broken.
  - Favors enemies with adjacent targets on both sides.

---

**Version 1.2**

- Added logic to Tingyun's Skill: Usage is avoided when buff from Skill is already active.
- Adjusted the influence of Paths and damage potential on Bronya's Skill and Tingyun's Skill.

---

**Version 1.0**

- Auto-Battle was released.
