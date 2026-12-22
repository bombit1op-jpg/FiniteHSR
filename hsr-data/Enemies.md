# Elite & Boss Enemies — Behavior Reference

Source: Japanese wikiwiki `敵対種/精鋭・ボス一覧` (last modified 2026-11-20), translated into English game terms.
Attack names follow `hsr-data/enemies.json` (English localization). Where the wiki uses a descriptive or old name, the matching in-game ability name is used.
Weakness icons and toughness values are from `enemies.json` / the Japanese page. `(Bug)` / `(Complete)` / `(Spec)` variants are noted where the page lists a separate pattern.

## Overview

This page summarizes the action patterns of Elite and Boss enemies.

Normally an enemy loops a fixed sequence of actions. Once the listed turns are finished, it returns to turn 1. However, in many cases a Weakness Break changes the pattern.

Notes:
- Under special content rules the action order/behavior can differ. This page describes normal encounters in Conundrum/ Forgotten Hall and the `(Bug)` / `(Spec)` variants fought in Simulated Universe.
- Information on `(Bug)` / `(Spec)` variants is incomplete.

---

# Elite Enemies

## Voidranger: Trampler

Weaknesses: Physical / Wind / Imaginary — Toughness 100.

- Turn 1: single-target strong attack → locks on to a single character.
- Turn 2: strong attack with Entanglement on the locked target → Blast attack.
- Turn 3: single-target attack → Blast attack.
- After recovering from Weakness Break: returns to Turn 1.

Abilities: **Unreal Projection** (single-target strong attack), **Spiral Arrow** (lock-on), **Rule of Force** (Entanglement strong attack), **War Trample** (Blast), **End of Bow** (strong single-target follow-up on the locked target).

### (Bug)
Toughness 140.

- Turn 1: single-target strong attack → lock on a single character.
- Turn 2: Entanglement strong attack on the locked target → lock on a single character.
- Turn 3: Entanglement strong attack on the locked target → lock on a single character.
- Turn 4: Entanglement strong attack on the locked target → single-target attack.
- Turn 5: single-target attack → Blast attack.
- After recovering from Weakness Break: returns to Turn 1.

Adds many lock-ons; single-target attack count is higher, so watch for sudden deaths. Uses **Anti-Matter Oppression**.

## Ice Out of Space

Weaknesses: Fire / Wind / Quantum — Toughness 100 (Ice RES, Freeze RES).

- Turn 1: single-target attack → applies Frost to self.
- Turn 2: AoE attack + Freeze application → single-target attack.
- When Weakness Broken, Frost is removed and the next action is Turn 1's action.

Abilities: **Chilling Lament**, **Frosty Absorption**, **Everwinter Rain**, **Freeze Burst**.

Frost: per stack Ice RES −20%, SPD −12%, max 3 stacks (permanent unless dispelled).

### (Bug)
Toughness 120.

- Turn 1: applies Frost to self → AoE attack + Freeze.
- Turn 2+: single-target attack (if a frozen ally exists, Blast attack that removes Freeze) → AoE attack + Freeze.
- When Weakness Broken, Frost is removed and the next action is Turn 1's action.

Applies AoE Freeze from turn 1 and adds action delay on Freeze.

## Blaze Out of Space

Weaknesses: Physical / Ice / Quantum — Toughness 100 (Fire RES, Burn RES).

- Turn 1: single-target attack + Burn (stacking) → applies Spontaneous Combustion to self.
- Turn 2+: random multi-hit attack + Burn (stacking) per hit → applies ATK +30% to self (stacks up to 3).
- When Weakness Broken, Spontaneous Combustion is removed and it returns to Turn 1.

Abilities: **Bellowing Inferno**, **Blazing Absorption**, **Rain of Purifying Flames**, **Molten Fusion**, **Bomb Warning**, **Bomb en Masse**.

The ATK buff has no turn limit; break removes all buffs. Spontaneous Combustion is an "Other" effect and cannot be dispelled.

### (Bug)
Toughness 120.

- Turn 1: applies Spontaneous Combustion to self → single-target attack + Burn (stacking).
- Turn 2: 5-hit bounce attack + Burn (stacking) per hit → ATK +30% (max 3 stacks).
- Turn 3: removes all Burn from characters, gains DMG Boost (stacking, removed at end of this turn) based on removed Burn stacks → AoE attack + Burn (stacking).
- While Spontaneous Combustion is active, alternates Turn 2 and Turn 3 actions.
- When Weakness Broken, Spontaneous Combustion is removed and it returns to Turn 1.

Adds **Bomb Warning** / **Bomb en Masse** (Turn 3) in the Bug variant.

## Guardian Shadow

Weaknesses: Physical / Wind / Quantum — Toughness 100.

- Turn 1: single-target attack → applies a random "Ban".
- Turn 2: applies a random "Ban" → single-target attack.
- Turn 3: simultaneous attack (like Blast, targets one character and both neighbors, but side damage is not reduced) → 8-hit bounce attack + chance to inflict Shock.

Abilities: **Lightning Recollection**, **Lightning Condemnation**, **Tranquil Ban**, **Disarm Ban**, **Silent Ban**, **Thunderstorm Condemnation** (Bug), **Inevitable Punishment**.

Three Ban debuffs: **Tranquil Ban** (attacking the Shadow), **Disarm Ban** (Basic ATK), **Silent Ban** (Skill). Each lasts 1 turn and can be dispelled by cleanse Skills/Ultimates. Violating a Ban triggers **Inevitable Punishment** (counterattack). When the Shadow is Weakness Broken, all Bans it applied are dispelled. While the Shadow is under Freeze/other action-limiting debuffs, counters do not trigger. Counters have a limit (e.g. Clara Basic → Shadow counter → Clara counter).

### (Bug)
Toughness 120; the counter when a Ban is broken becomes AoE.

## Decaying Shadow

Weaknesses: Fire / Lightning / Wind — Toughness 100.

- Turn 1: single-target attack.
- Turn 2: single-target strong attack.
- Turn 3: applies 9 stacks of "Memory Scale" to self and reduces own Action Value by 100%.
- Turn 4: multi-hit attack. Hit count equals the current stacks of Memory Scale; then removes all Memory Scale stacks.
- Each attack has a chance to inflict Imprisonment on the target. Allies' Basic ATK / Skill / Ultimate / Follow-Up ATK DMG taken −10%.
- Each time it is attacked, consumes 1 Memory Scale stack if present.
- When Weakness Broken: removes all Memory Scale.

Abilities: **Fleeting Gilded Spikes**, **Fleeting Punishment**, **Binding of the Golden Age**, **Liberation of the Golden Age**, **Fleeting Veil**.

### (Spec)
Toughness 130.

- Turn 1: single-target strong attack.
- Turn 2: applies 9 Memory Scale → reduces own AV by 75%.
- Turn 3: multi-hit attack (hit count = Memory Scale stacks), removes all stacks.
- Turn 4: single-target attack.
- Otherwise same; Imprisonment chance and SPD are higher.

## Frigid Prowler

Weaknesses: Fire / Lightning / Quantum — Toughness 100 (Ice RES, Freeze RES). "5 actions per loop? Needs verification."

- Turn 1: summons 2 **Everwinter Shadewalkers** (Physical / Fire / Quantum) → AoE attack + Chill.
- Turn 2: single-target attack → **Devour Otherling** (absorbs its own summoned Shadewalkers).
- Turn 3: attacks locked target (if locked on), otherwise normal aggro single-target attack → summons 2 **Everwinter Phantoms**.
- Chill: per stack Ice RES −20%, SPD −12%, max 3 stacks (permanent unless dispelled).
- When **Devour Otherling** is used: if an Everwinter Shadewalker is present, absorbs it to gain ATK +50% and locks on to one ally; if none present, applies DEF −50% to self.
- When Weakness Broken: returns to Turn 1.

Abilities: **Ice Wheel Fist**, **Summon Otherling**, **Frozen Storm**, **Devour Otherling**, **Ice Wheel Crusher**, **Cryo-Extraction**, **Blazing Freeze**.

### (Bug)
Toughness 120. Summons 4 Shadewalkers; the next high-power AoE attack's hit count increases with the number absorbed. Everwinter Shadewalkers attack a single target and delay action each turn. Same break reset.

## Searing Prowler

Weaknesses: Ice / Lightning / Imaginary — Toughness 100 (Fire RES, Burn RES).

- Turn 1: single-target attack + Burn.
- Turn 2: Blast attack; prioritizes targets affected by Burn.
- Turn 3: applies **Ardor** to self (ATK +20%, SPD +100, permanent).
- When attacking a target with Burn: gains DMG Boost +6% (stacking, max 5).

With **Ardor** active:
- Odd turns: AoE attack + additional damage to targets affected by Burn.
- Even turns: single-target attack + Burn.

Abilities: **Crimson Blade**, **Combustion Slash**, **Melt**, **High-Temperature Operation**, **Dancing Cinders**, **Scorching Burst**, **Augury of Fireburst**.

Rare elite that does not act twice per turn. Has two self-buffs.

### (Bug)
Toughness 120.

- Turn 1: **Ardor** to self.
- Turn 2: AoE attack + Burn + additional damage to Burned targets.
- Turn 3: Charge.
- Turn 4: AoE attack that detonates and removes allies' Burn (if no Burn — Blast attack).
- Turn 5: single-target attack + Burn (returns to Turn 2).
- Each Burned target attacked grants DMG Boost +6% (max 5).

## Stormbringer

Weaknesses: Fire / Ice / Imaginary — Toughness 100 (Wind RES).

- Turn 1: Blast attack + Wind Shear → locks on to characters with Wind Shear.
- Turn 2: attacks all Wind-Sheared characters.
- Turn 3: single-target + Wind Shear → single-target + Wind Shear.
- Attacking a character with Wind Shear gives self ATK +8% (stacking up to 5).

Abilities: **Watchful Meteor**, **Wind Walker**, **Wind-Twisting Crossbow**, **Windfall Storm**, **Storm Cyclone**, **Willing Wind**.

If all locked-on characters have their Wind Shear removed, the turn 2 attack fails.

### (Bug)
Toughness 120.

- Odd turns: Blast attack + Wind Shear → lock on to Wind-Sheared characters.
- Even turns: attacks all Wind-Sheared characters → summons 4 **Windspawn** (Fire/Lightning weakness).
- Attacking Wind-Sheared characters gives ATK +8% (max 10 stacks, removed on Weakness Break).
- Windspawn each turn: single-target attack + Wind Shear.

## Silvermane Lieutenant

Weaknesses: Physical / Ice / Quantum — Toughness 80.

- Turn 1: single-target attack.
- Turn 2: summons 2 **Silvermane Guards** (Wind/Quantum) → gains 1 Counter.
- Turn 3: high-power single-target attack (if attacked while Counter is active, immediately acts and uses this attack).

Abilities: **Assault**, **Pierce**, **Shield Reflect**, **Reinforcement**, **Defense Line**, **Total Preparation**, **Silvermane Command**, **Rallying**.

Summoned units and Lieutenant only single-target attack. Counter can be consumed by a high-DEF tank. Summoned-unit follow-up attacks do not trigger the counter.

### (Spec)
Toughness 120.

- Odd turns: single-target attack → high-power single-target attack.
- Even turns: summons 2 each of **Silvermane Guard** or **Silvermane Sniper** → gains 1 Counter.
- If summoned Silvermane are present: high-power single-target attack → ATK Up to other Silvermane (1 turn) + sets all their AV to 0 → gains 1 Counter.
- Counter = high-power single-target attack; using Counter grants 1 Counter again (infinite counter loop).

## Automaton Grizzly

Weaknesses: Fire / Ice / Lightning — Toughness 140.

- Turn 1: single-target attack → summons 2 **Automaton Spiders** (Lightning/Wind).
- Turn 2: Taunt all allies (50%) → applies a Charge buff to self (cannot be dispelled, next turn DMG +50%).
- Turn 3: high-power AoE attack.

Abilities: **Detonation Order**, **Enrage Order**, **Overcombust Order**, **Purge Order**, **Destruction Order**, **Obliteration Order**.

Spiders self-destruct and damage the Grizzly (Fire DMG, also reduces its Toughness). Breaking during Charge interrupts the attack (the Charge buff reapplies on recovery turn).

### (Complete)
Toughness 160.

- Turn 1: summons 2 **Automaton Spiders** + 2 **Automaton Fowlers** (Lightning/Wind/Imaginary) → Charge buff (+50% DMG next turn, cannot be dispelled).
- Turn 2: high-power AoE → Charge buff.
- Turn 3: high-power AoE → Taunt all allies (100%).
- If 4 Automatons are already present: instead of summon, single-target attack.

## Automaton Direwolf

Weaknesses: Ice / Lightning / Imaginary — Toughness 100.

- Odd turns: single-target attack + Bleed → locks on to one character and reduces own AV by 25%.
- Even turns: high-power single-target attack (10 hits) on locked target + Bleed per hit → single-target attack + 1 Bleed stack. If the target has a Barrier, this attack is not used.

Abilities: **Felling Order**, **Lock On Target**, **Disintegration Order**, **Dismantle**, **Combat Speed-Up**, **Targeting Order**, **Teamwork Order**.

Felling Order hits 10 times with Bleed chance; it skips if the locked target has a Shield.

### (Bug)
Toughness 120. Locks on 2 characters on turn 1.

## Disciples of Sanctus Medicus: Shape Shifter

Weaknesses: Ice / Wind / Imaginary — Toughness 120 (Lightning RES).

- Turn 1: single-target attack → consumes 10% of own Max HP, summons 2 **Mara-Struck Soldiers** (Fire/Ice/Quantum), and applies **Vigor Draining** to self.
- Turn 2: single-target attack → high-power single-target attack (8 hits).
- Turn 3: single-target attack → Blast attack.
- While **Vigor Draining** is active: restores 2.5% HP per hit.
- If all **Revival** buffs on Mara-Struck Soldiers are removed, **Vigor Draining** is removed.
- Mara-Struck Soldier: can revive once at 50% HP while it has **Revival**.

Abilities: **Thunder-Shock**, **Punishing Bolts**, **Thudding Calamity**, **Mara-Summon**, **Vigor Draining**, **Sympathicus**.

### (Complete)
Toughness 120. Turn 1 consumes 15% Max HP, summons 2 Soldiers + 2 **Disciples of Sanctus Medicus: Internal Alchemists** (Physical/Imaginary) and grants **Vigor Draining** (3% HP per hit).

## Aurumaton Gatekeeper

Weaknesses: Lightning / Wind / Quantum — Toughness 100 (Imaginary RES).

- If Sanction Rate < 100%: AoE attack + Weaken + adds 33% Sanction Rate.
- If Sanction Rate reaches 100%: immediately reduces own AV to 0, enters **Sanction Mode** for 2 turns, summons 2 **Entranced Ingenium: Illumination Dragonfish**, and gains SPD +30.
- During Sanction Mode: single-target attack → high-power single-target attack + high chance of Imprisonment.

Abilities: **Farewell Etiquette** (Talent), **Dread**, **Restraint**, **Enchainment**, **Sanction Mode** (buff), **Penal Code** (Bug), **Track Down** (Bug).

Sanction Rate increases when the team uses Skills or Ultimates to attack, or when the Gatekeeper takes a turn; Basic ATKs and Follow-Up ATKs do not add rate. Sanction Mode grants Toughness Protection and cannot be interrupted by Weakness Break. Illumination Dragonfish apply DEF −30% AoE attacks; killing them also applies DMG and DEF debuffs to enemies. If Sanction Mode is triggered by a character's attack, the Gatekeeper immediately takes action; if triggered by its own **Dread**, it does not.

### (Bug)
Toughness 100. Sanction Mode (Extra mode): SPD +75%, locks on 3 characters, only uses the Imprisonment attack (3 turns).

## Abundant Ebon Deer

Weaknesses: Fire / Ice / Quantum — Toughness 140 (Lightning/Wind RES, Freeze/Imprisonment RES).

Abilities: **Pedicel: Wintry Wind**, **Pedicel: Marple Leaf**, **Pedicel: Glorious Blooms**, **Pedicel: Lavish Fruits**, **Wavering Bleat**, **Caress of Wind**, **Hardy Leaf Sheath**, **Flamboyant Gore**, **Rebirth**, **Everlife**, **Pedicel: Ivy Allure**, **Pedicel: Willow Sprig**, **Pedicel: Hazel Lush**, **Pedicel: Entwined Vines**, **Vigor Overflow**, **Pedicel: Fragrant Verdure**, **Pedicel: Exuberant Shade**, **Glorious Blooms**, **Seeking Immortality**, **Surrounded Protection**.

The Deer summons branches (Pedicels) of different effects:
- **Pedicel: Wintry Wind** — single-target attack with Rage debuff.
- **Pedicel: Marple Leaf** — counter-attack and enhances the Deer; alternates behavior.
- **Pedicel: Glorious Blooms** — restores HP to all allies.
- **Pedicel: Lavish Fruits** — used for the boss's AoE gimmick; when 2 fruits mature, boss immediately uses a high-power AoE and removes all branches.
- **Pedicel: Ivy Allure**, **Pedicel: Willow Sprig**, **Pedicel: Hazel Lush**, **Pedicel: Entwined Vines** — Complete variant branches.
- **Rebirth** / **Everlife** — revival/life mechanics.
- **Hardy Leaf Sheath** — defensive buff.

## Dreamjolt Troupe's Sweet Gorilla

Weaknesses: Physical / Fire / Imaginary — Toughness 100.

- Turn 1: single-target attack → summons 2 **Dreamjolt Troupe's Soda Dogs** on both sides.
- Turn 2: single-target attack → Charge + applies Weakness Protection to self.
- Turn 3: 4-hit bounce attack.

Abilities: **Limited Free Drinks**, **Unlimited Free Drinks**, **SoulGlad Party**, **Celebration Fountain**, **Limitless Free Drinks**, **Frenzied Free Drinks**; summons **Dreamjolt Troupe's Soda Dog**.

If Sweet Gorilla's attack hits a character with a Barrier, it reflects damage and applies DEF Down to Sweet Gorilla. Soda Dog on death grants SPD buff and Bleed debuff to adjacent enemies; its Bleed scales with Max HP. Soda Dogs summoned at the Gorilla's sides are pushed outward after 3 turns.

### (Bug)
Toughness 120.

- Turn 1: single-target attack → summons 2 Soda Dogs.
- Turn 2: single-target attack → Charge + Weakness Protection (1 turn).
- Turn 3: 4-hit bounce attack.
- Turn 4: Charge + Weakness Protection (1 turn).
- Turn 5: bounce attack.
Bounce attack can inflict Freeze on targets without a Barrier.

## Dreamjolt Troupe's Beyond Overcooked

Weaknesses: Fire / Lightning / Wind — Toughness 160.

"Low Heat" state:
- Turn 1: single-target attack → Blast attack.
- Turn 2: Blast attack → single-target attack.

"High Heat" state:
- High-power AoE attack, then returns to "Low Heat".
- All attacks have a chance to apply Slow.
- After taking 6 damage instances, resets AV to initial value and enters "High Heat".
- While in "High Heat", after taking 6 more damage instances: deals Fire DMG to all enemies including self and applies DEF Down; returns to "Low Heat".
- If Weakness Broken while in "High Heat": returns to "Low Heat".

Abilities: **Ladle Swirl**, **Tornado Toss**, **Ignite Stove**, **Flaming Stir-Fry**, **Kitchen Mishap**, **Flame-Forged Feast**, **Inferno Stove**, **Stove Detonation**.

Each damage instance (including DoT ticks) adds 1 stove stack; at 6 stacks it immediately acts and enters High Heat. High Heat turn triggers **Stove Detonation** (high-power AoE), resets stacks. If 6 stacks accumulate during High Heat, triggers **Kitchen Mishap** (massive damage to all enemies including self, loses 30% HP). Breaking in High Heat also ends it. In Low Heat it takes two actions per turn; an interrupt that fills stacks cancels the remaining action and immediately triggers High Heat.

### (Bug)
Toughness 240. High Heat triggers at 4 damage instances (SPD +50%); explodes at 12 instances. High Heat acts every turn with a high-power AoE. Weakness Break while High Heat still returns to Low Heat.

## Memory Zone Meme "Shell of Faded Rage"

Weaknesses: Lightning / Quantum / Imaginary — Toughness 120.

- Turn 1: single-target attack, gains 1 **Flame of Wrath** → multi-hit attack.
- Turn 2: AoE attack, gains 1 Flame of Wrath → multi-hit attack.
- Turn 3: gains 3 Flame of Wrath → multi-hit attack.
- On Weakness Break: clears all Flame of Wrath and returns to Turn 1.
- Multi-hit attack hit count = 3 + current Flame of Wrath stacks (max 5).
- While not Weakness Broken: DMG taken reduced. While Weakness Broken: action delay increased and DMG taken increased.

Abilities: **Grudging Courtesy**, **Roar of Furious Thunder**, **Tide of Enduring Grudges**, **Bonepiercing Odium**, **Disembodied Shell**.

### (Bug)
Toughness 120. Turn 1 gains 1 **Bone-Burning Flame** and uses Blast bounce attack; Turn 2 gains 3 stacks. Max 10 stacks (up to 13 bounce hits).

## "Past Confined and Caged"

Weaknesses: Fire / Lightning / Imaginary — Toughness 100.

- Turn 1: single-target attack → Blast attack.
- Turn 2: Blast attack → locks on to one character and gains **Envoy's Chains**.
- Turn 3: attacks all locked-on characters; this damage is shared among all locked-on characters → single-target attack.
- While **Envoy's Chains** is active: any character that attacks it becomes locked on.
- On Weakness Break: removes Envoy's Chains.

Abilities: **Cleansing Flagellation**, **Admonishment of the Masses**, **Shackle-Bearing Messenger**, **Desmios Evangelion**, **Lamentation Like the Jackals**.

**Desmios Evangelion** deals 1500% total Physical DMG distributed among locked-on targets. The more targets locked on, the more the damage is split. Use multiple targets to share the damage.

### (Bug)
Toughness 100.

- Turn 1: summons 2 **Dreamjolt Troupe's Soda Dogs** → locks on to one character and gains Envoy's Chains.
- Turn 2: damage-shared attack on all locked-on characters → single-target attack.
- Turn 3: Blast attack → single-target attack.
- When 2 Soda Dogs are present: instead of summon, Blast attack.
- While **Envoy's Chains** is active: characters attacking it become locked on. Removed on Weakness Break.
- During charge, gains ATK +30% per stack (7 stacks, reduced by attacks).

## "Present Inebriated in Revelry"

Weaknesses: Physical / Fire / Imaginary — Toughness 100.

- Odd turns: applies 1 stack of DoT to all → applies 2 stacks of DoT to all and gains **Overflowing Bliss**.
- Even turns: immediately triggers all DoTs (100%) and removes all DoT states → applies 1 stack of DoT to one target.
- On Weakness Break: removes Overflowing Bliss.

Abilities: **Precious Blood Shed For You**, **Feast That Is Set For You**, **A Cup Runneth Over For You**, **Wash Away All Sins For You**.

Two DoTs: **Carousal of Wantonness** (Wind) and **Carousal of Revelry** (Lightning); both stack up to 3 and last 2 turns. No normal attacks — only DoT application.

### (Bug)
Toughness 100.

- Turn 1: applies 1 DoT stack + DEF Down to one target → applies 2 DoT stacks to all and gains Overflowing Bliss.
- Turn 2: immediately triggers all DoTs (125%) → applies 1 DoT stack to all.
- Turn 3: applies 1 DoT stack + DEF Down (−30%) to one target → applies 1 DoT stack + DEF Down to one target.
- If no ally has a DoT: instead of Turn 2 Overflowing Bliss, applies 1 DoT stack + DEF Down to one target (this action loops).
- On Weakness Break recovery Turn 1: applies 1 DoT stack to all → applies 1 DoT stack + DEF Down to one target.
- Triggered DoTs are not removed.

## "Tomorrow in Harmonious Chords"

Weaknesses: Physical / Fire / Lightning — Toughness 100.

- Turn 1: single-target attack → applies **Alien Dream** to one target.
- Turn 2: single-target strong attack → gains **Holy Night**.
- Turn 3: applies Alien Dream to all → single-target attack.
- On Weakness Break: removes Holy Night and returns to Turn 1.

Abilities: **All Is Bright**, **All Is Calm**, **Redeeming Grace**, **Holy Night**, **Sleep In Heavenly Peace**, **Silent Night**.

Alien Dream: unable to act for 2 turns; restores 35% Max HP at start of each turn; DMG taken +50% and removed when attacked.

### (Bug)
Toughness 100.

- Turn 1: single-target strong attack → gains Holy Night.
- Turn 2: applies Alien Dream to all → single-target attack.
- Turn 3: single-target attack → applies Alien Dream to one target.
- Its attacks do not remove Alien Dream.
- For each ally with Alien Dream, gains ATK +30% (cannot be dispelled).
- **Silent Night** gives ATK based on number of Alien-Dreamed targets.

## Howling Casket

Weaknesses: Lightning / Wind / Imaginary — Toughness 120.

Normal:
- Single-target attack → Blast attack.

Moon Rage state:
- Turn 1: AoE attack + **Lingering Fear**.
- Turn 2: Blast attack + bonus damage against targets with Lingering Fear or Fear.

Abilities: **Bionic Claws**, **Thunderous Roar**, **Moon Rage Mimicry**, **Lupitoxin Synthesis**, **Slaughter Algorithm**, **Borisin Instinct**.

Moon Rage: each enemy attack grants 1 stack of Bloodthirst; at 6 stacks adds a countdown to the Action Bar and enters Moon Rage (SPD +30%; removed by Weakness Break). Lingering Fear: cannot be dispelled by allies; removed by the afflicted character attacking the Casket.

### (Bug)
Toughness 120. Moon Rage requires 6 stacks; can apply Lingering Fear with most attacks; Break removes it.

## Banacademic Office's Charmony BananAdvisor

Weaknesses: Fire / Ice / Imaginary.

Abilities: **Physical Banashment! Take This!** (Blast 260%/200% + 80% base chance DoT), **Collective Banashment! Take This!** (AoE 250% + 100% base chance DoT), **Monkey No! Emergency Tutoring!** (switch to Classroom Channel), **Monkey Yes! Holiday Activities!** (+10% ATK per stack, 2 stacks, 2 turns), **Disrupt Banasyllabus** (Talent: attacked → switches Classroom Channel to Off-Class Channel), **Teach Monkeys a Banalesson** (Talent: 50% base chance Slow −20% SPD).

In Off-Class Channel it uses beneficial abilities; in Classroom Channel it uses attacks. After acting in Off-Class Channel it switches to Classroom Channel.

## Celestial Cherub (celestial punishment vanguard type)

Weaknesses: Ice / Lightning / Quantum — Toughness 160.

- Turn 1: left sweep attack → summons 2 **Celestial Punishers**.
- Turn 2: right sweep attack → Charge.
- Turn 3: AoE attack + DMG Taken Up (+120% divided among hit allies). If Celestial Punishers remain when the attack starts, absorbs them to increase damage.
- On Weakness Break recovery: returns to Turn 1.
- Starts battle with 6 stacks of **War Armor**. While held: DMG taken −10%; reducing stacks to 0 applies action delay (−10%) and restores 15% Energy to the attacker.

Abilities: **Celestial Displacement Theory**? / **Righteous Sweep**, **Left Sweep**, **Convergence**, **Judgment** — see enemies.json entries for the Celestial line. Left/right sweeps are fixed 3-target attacks (cannot be redirected by aggro; ignores Taunt). Turn 3 damage and debuff amount are distributed among the party (shared damage). Summons or shields reduce per-character damage.

### (Bug)
Toughness 160. Starts with 8 stacks of War Armor (DMG taken −20% while held).

- Turn 1: left sweep → right sweep.
- Turn 2: summons 4 Celestial Punishers → Charge.
- Turn 3: AoE + DMG Taken Up (+120% / number of hit allies); absorbs remaining Punishers to increase damage.

## Sunlight Gryphon

Weaknesses: Physical / Quantum / Imaginary — Toughness 160.

- Turn 1: single-target attack → left sweep attack + applies **Aquila's Mark** and summons up to 4 **Meteoric Eagles** (Wind/Quantum/Imaginary).
- Turn 2: single-target attack → locks on to one ally.
- Turn 3: Blast attack centered on the locked target + applies Aquila's Mark.

Abilities: **Praise Aquila**, **Through the Darkness**, **Heralding the Dawn**, **Light the Future**; summons **Meteoric Eagle**.

When **Aquila's Mark** is applied a second time, the target takes Fire DMG and loses 40 Energy. It can be removed by any ally defeating an enemy (the defeating ally is prioritized). If **Oronicus's Mark** is also present, takes 25% Max HP True DMG, loses Energy and suffers Entanglement. The marks are applied by the left-sweep attack and the Blast attack one turn after lock-on.

### (Bug)
Toughness 160.

- Turn 1: left sweep + applies Burn + summons 4 Meteoric Eagles → single-target attack + Burn.
- Turn 2: left sweep + Burn + summons 4 Meteoric Eagles → Charge and locks on to one ally.
- Turn 3: Blast attack centered on the locked target; additional damage to Burned targets.
No Aquila's Mark; applies Burn instead.

## Moonlit Pegasus

Weaknesses: Fire / Quantum / Imaginary — Toughness 160.

Abilities: **Creating Moonlight**, **Triple Waning Moon**, **Double Waxing Moon**, **Sixfold Plenilune**.

- Turn 1: single-target attack → locks on to 2 allies.
- Turn 2: attacks locked targets + applies **Oronicus's Mark**.
- Turn 3: single-target attack → right sweep attack + applies Oronicus's Mark.

When Oronicus's Mark is applied a second time, the target takes Quantum DMG and suffers Entanglement. Removed by the marked ally using their Ultimate. If Aquila's Mark is also present, takes 25% Max HP True DMG, loses Energy and suffers Entanglement.

## Dark Sun Gryphon / Ecliptic Gryphon

Weaknesses: Physical / Fire / Quantum — Toughness 160.

Abilities: **Blacklight Emission**, **Icon of Evernight**, **Prophecy of the Eclipse**, **Carol of Heat Death**; summons **Eclipse Archer**.

- Turn 1: AoE attack + applies **Corrosion** → summons 2 **Eclipse Archers** (Physical/Ice/Quantum).
- Turn 2: AoE + Corrosion → Charge.
- Turn 3: high-power AoE + deals HP loss equal to Corrosion.

Summoned Eclipsed Archers have no own turn but follow every Gryphon attack with an AoE attack (once per attack). If an Archer dies, the Gryphon loses 12% of its Max HP. Corrosion: 50% of damage taken is converted to Corrosion; attacking enemies restores HP equal to Corrosion; ally HP consumption converts to Corrosion; removing Corrosion via healing grants **Rebirth** (+50% DMG next attack).

## Lady of Crashing Waves

Weaknesses: Physical / Fire / Lightning — Toughness 180.

Abilities: **Intoxicating Corruption**, **Honeyed Brew Sprinkled Like Stars**, **Melody of Invitation**, **Heed The Ocean's Gift**, **Embrace From the Waves**, **Respite By The Waters**; summons **Dancing Wave Maiden**.

- Turn 1: Blast attack → AoE attack + DEF & RES Down (−15%, 2 turns).
- Turn 2: summons 2 Wave Maidens → enters **Feast of Ruin** with the maidens, gains **Yearning to Dance Together**.
- While Yearning to Dance Together: AoE attack + applies **Black Tide Fever**.

After a set number of Basic/Skill/Ultimate/Memosprite attacks (5 normally, 4 during Feast of Ruin), immediately sets AV to 0 and acts. Follow-Up ATKs and enemy self-destruct do not count. Feast of Ruin adds a countdown: when the Lady or Maidens attack or are attacked, 70% of damage is recorded as Black Tide Fever DoT. Black Tide Fever triggers 50% of recorded Wind Shear/Burn/Shock/Bleed damage each turn; removed at end of Feast of Ruin or when an ally heals to full HP. Yearning to Dance Together changes the action pattern; removed on Weakness Break.

### (Bug)
Toughness 180. Immediate action counter is 4 hits normally (3 during Feast of Ruin). Enters Feast of Ruin from turn 1 and summons 2 Wave Maidens. Wave Maidens spawn at start.

## Golden-Blood Memory Spirit: Office (EN data: Ichor Memosprite: Winged Serpent)

Weaknesses: Physical / Fire / Ice — Toughness 160.

- Turn 1: Blast attack → gains 5 stacks of **Entanglement** + Charge + reduces own AV by 50%.
- Turn 2: AoE attack, 50% of HP lost becomes Corrosion; damage increases with Entanglement stacks. (If no Entanglement, skips to Turn 3.)
- Turn 3: single-target attack → gains 5 Entanglement + Charge + AV −50%.
- Turn 4: AoE attack, 50% Corrosion; damage increases with Entanglement stacks. (If no Entanglement, skips to Turn 1.)
- While Charging and attacked: if Entanglement > 0, consumes 1 stack to launch a weaker AoE counter (50% Corrosion). Once per ally per turn. If Entanglement reaches 0, Charge ends.

Abilities: **The Stroke**, **Sweeping Hues**, **Dancing Splendor**, **Palette Meltdown**, **Hue Overflow**, **Chromatic Threshold**, **The Art of Color**.

## Cyclonic Swarm Mother

Weaknesses: Fire / Ice / Lightning — Toughness 160.

- Turn 1: single-target attack → Blast attack.
- Turn 2: single-target attack → applies **Raging Gestation** to self and adds **Hatch** to the Action Bar.
- While **Oceanic Quickening**: AoE attack.

Immediate action after a set number of attacks (4 normally; Follow-Up ATKs/self-destruct do not count). When Raging Gestation is applied, gains 4 Eggs and takes reduced damage. Its next action is fixed immediately after Hatch. If attacked enough to act early or Weakness Broken during this time, takes 5% Max HP damage and hatches 2 Eggs, summoning 2 **Frothspawn** (Fire/Lightning) with **Frail Child** (DEF −30%) and 50% Max HP already lost. When Hatch resolves, hatches all remaining Eggs up to 4 Frothspawn with **Eye of the Storm Nest** (blocks one attack) and enters Oceanic Quickening regardless. While in Oceanic Quickening, gains Toughness Protection; removed when all hatched Frothspawn die.

Abilities: **Spurn the Abyssal Umbra**, **Weeping Upon the Shore**, **Gestation of Tempest**, **Rain Is Born to Fall**, **Parturition of Tides**, **Respite By The Waters**.

## Rocking Rebel

Weaknesses: Physical / Fire / Wind — Toughness 120.

- Turn 1: right sweep attack → Charge.
- Turn 2: high-power AoE attack.
- Turn 3: left sweep attack → **Pump It Up!**.

If **Aha Time** occurs during Charge, the Charge is interrupted: self gains DMG Taken +50% (2 turns) and gains 10 Punchline. Aha Time also puts it in **Frenzy**.
**Pump It Up!**: normally gives all other enemies SPD +50% (1 turn); if in Frenzy, deals Imaginary DMG instead and applies **Intoxication**, gaining 10 Punchline. Intoxicated enemies cannot act; when their turn starts and the applier is not Charging, the applier performs a sweep attack. Lasts 2 turns.
If another Rocking Rebel is already Charging when it would Charge, it uses left sweep instead.

### (Bug)
Toughness 120. Charge break DMG Taken Up is +40%. Non-Frenzy Pump It Up grants DMG +50% (1 turn, undispellable) and immediate action. Frenzy Intoxication is affected by Effect RES.

## Palette Peacock

Weaknesses: none — Toughness 120.

"Colorless":
- Own turn: single-target attack.

"Colorful":
- Turn 1: single-target attack → AoE attack.
- Turn 2: single-target attack → high-power AoE attack.

While not Weakness Broken: All-Type RES +40%. While Colorless: cannot be Weakness Broken and Toughness does not drop below 1. When attacked in Colorless: gains 1 stack of Paint of the matching element; if the attack includes Elation DMG, gains 2 extra stacks. When total Paint reaches 6: enters Colorful, applies the elements of held Paint as Weaknesses and reduces their RES by 60% (persists until Colorless), gains 5 Punchline per most common color stack. While Colorful: each attack consumes 1 random Paint stack to deal bonus damage of that element; high-power AoE consumes all remaining Paint. If the bonus element differs from the target's own element, damage increases. When Weakness Broken in Colorful: consumes all Paint and deals damage based on count and element. At end of turn in Colorful, if all Paint is consumed or it recovers from Weakness Break: returns to Colorless.

### (Bug)
Toughness 120. Colorful RES reduction changes to number of Paint of that color ×10% (e.g. 4 Fire attacks + 2 Ice = Fire RES −40%, Ice RES −20%). Colorful turn 1: AoE → single-target; turn 2: AoE → high-power AoE.

## Daybreak Squadron: Red / Blue / Yellow / Gray

Weaknesses depend on member; each has high RES to one element. Toughness 160.

Common pattern:
- Turn 1: single-target attack → Blast attack.
- Turn 2: Blast attack → deploys **Daybreak Field**.
- During Daybreak Field: single-target strong attack.

Daybreak Field grants Toughness Protection and Crowd Control RES, and changes the attack to a strong single-target. When hit by an attack of the member's "designated" element, immediately acts (bonus damage does not count). After being hit 7 times in this state, immediately acts and applies **Despair** to self (DMG Taken +30%, designated element RES −40%, 2 turns).

- Red: high Fire RES; designated element Fire. Weak to Physical / Quantum / Imaginary.
- Blue: high Quantum RES; designated element Quantum. Weak to Physical / Fire / Imaginary.
- Yellow: high Imaginary RES; designated element Imaginary. Weak to Physical / Fire / Quantum.
- Gray: high Physical RES; designated element Physical. Weak to Fire / Quantum / Imaginary.

## Joy Ascendant / Blissful Transformation

Weaknesses: Fire / Lightning / Imaginary — Toughness 140.

- Turn 1: single-target attack → bounce attack + chance to apply **Bliss**.
- Turn 2: bounce attack + chance to apply Bliss → Charge.
- Turn 3: AoE attack. Removes Bliss from allies; each removed target is delayed and loses 2 SP per removed Bliss; then single-target attack.

Abilities: **Rapturous Exhalation**, **Jubilation**, **Blossoming Smile**, **Euphoric Spiral**, **Illwish Fission**.

Turn 1's single-target attack only occurs on its very first turn; afterwards it loops Turns 2–3. On death it splits into 2 **Joy Ascendant: Beginning** (HP 20%?, Toughness −20) and grants 5 Punchline. When Beginning dies, it splits into 2 **Joy Ascendant: End** (HP 40%?, Toughness −60) and grants 5 Punchline. Each other actionable Joy Ascendant increases the bounce attack hit count. Bliss: removed when the afflicted uses a normal attack, chance to recover 1 SP; treated as "Other" effect (cannot be resisted/dispelled).

### (Bug)
Toughness 140. Turn 1 bounce + chance Bliss → Charge; Turn 2 AoE (remove Bliss → delay, SP −2 per Bliss) → single-target attack.

## God-Devourer Offspring

Weaknesses: Fire / Lightning / Imaginary — Toughness 180.

- Non-full turns: single-target attack + DEF Down (−20%, 1 turn) → inflicts **Devoured** on one ally and enters **Full**.
- Full turn: single-target attack + DEF Down → AoE attack.

Abilities: **Rite of Gorging**, **Feast of the Living Offering**, **Rite of Expiation**, **Banquet of Beasts**, **Sacred Regurgitation**.

Devoured: Recoverable HP −50%, ATK reduced by the target's base ATK (up to 1000); undispellable. Full: gains ATK equal to the ATK lost by Devoured. Each hit taken changes the Devoured ally's recoverable HP and ATK back in stages. After 6 total hits or Weakness Break, Full ends and the last attacker gains an ATK buff equal to 50% of the Devoured ally's base ATK (max 500, 3 turns). If the target has no Devoured ally, no effect.

### (Complete)
Toughness unknown. Devoured recoverable HP reduction max −80%. Full turn: AoE → AoE.

## Lighthouse

Weaknesses: Fire / Wind / Quantum — Toughness 160.

- Turn 1: summons 4 **Thousand-Star Guards** (Wind/Quantum) → Charges and gains 12 stacks of **People's Wishes**, grants all enemies Equal stacks of **Inspiration** and Toughness Protection.
- Turn 2: high-power AoE + Action Delay; damage increases with People's Wishes stacks → Blast attack.
- When People's Wishes reaches 0: cancels Charge and action-limiting debuffs, delays self, applies **Fallen** to all enemies, removes Inspiration and Toughness Protection, then returns to Turn 1.
- If the field is full when trying to summon: Blast attack instead.

People's Wishes: each stack increases Charge attack damage; decreases by 1 per hit taken, increases by 1 per enemy attack. Inspiration: per stack DMG taken −5%; always equals People's Wishes stacks; removed when the Charge attack fires or Charge is interrupted. Fallen: DMG Taken +100%, 2 turns.

## Abyssal Beast Protomer

Weaknesses: Fire / Quantum / Imaginary — Toughness 200.

- Turn 1: Blast attack + applies **Beast Venom** → Charge.
- Turn 2: AoE attack + converts allies' Beast Venom into **Paralysis** → AoE attack.

Beast Venom: reduces DMG dealt and disables Ultimates. Removed when the afflicted uses an Elation Skill or when the applier is Weakness Broken; the remover's action is advanced 100%. Lasts 2 turns, undispellable. Paralysis: cannot act; reduces Energy when applied; 1 turn.

---

# Boss Enemies

## Svarog

Weaknesses: Fire / Lightning / Wind — Toughness 140 (CC RES).

- Odd turns: single-target attack → single-target attack + Action Delay 30%.
- Even turns: summons **Manipulator Unit** (Lightning/Wind/Quantum) → AoE attack + DEF Down (−30%).
- If a Manipulator Unit is already on the field at the start of an even turn: single-target attack + delay instead.

Abilities: **Banishing Punch**, **Burning Beam**, **Boost Deployment**, **Shrewd Bombing**, **Power Amplification**, **Oversaturated Bombardment**, **Emergency Support**, **Tactical Support**.

Manipulator Unit: on its first action Imprisons one party member (no heal/buff, cannot be attacked, ignores Effect RES). Imprisonment ends when the Unit is Weakness Broken or killed, or after the Unit's 2nd action ("Overload Warning"). The Unit has 30 Toughness; if Svarog is disabled, the Unit does not act. Svarog's Weakness Break also prevents summoning/control.

### (Spec)
Toughness 120. Three HP bars; skills grant all enemies DMG +15% (stacking, undispellable). Phase transition removes previous Automatons and sets Svarog's AV to 0.
- Bar 1: Turn 1 summons up to 4 random **Automaton Fowlers** / **Automaton Sabretooths** (Physical/Lightning) → single-target attack. Turn 2: single-target + delay 50% → DMG Up. Turn 3: single-target + delay → single-target. If 4 Automatons present: loop turns 2–3.
- Bar 2: Turn 1 summons 2 **Automaton Direwolves** → DMG Up. Turn 2: single-target + delay → AoE + DEF Down. Turn 3: single-target → DMG Up (loops to Turn 2).
- Bar 3: odd turns summons Manipulator Unit → single-target. Even turns: single-target + delay → AoE + DEF Down.

## Bronya

Weaknesses: Physical / Fire / Imaginary — Toughness 80 (CC RES).

- Turn 1: single-target attack → sets another enemy's AV to 0 and dispels all debuffs on them. If no other enemies: instead summons one **Silvermane Guard** (Wind/Quantum) or **Silvermane Sniper** (Physical/Ice) each.
- Turn 2: single-target attack → high-power single-target attack + Action Delay 50%.
- While another enemy is present: gains Weakness Protection.

Abilities: **Windrider Bullet**, **Combat Redeployment**, **Coordinated Reinforcement**, **Suppressive Fire**, **Marching Orders**, **Carried By Inertia**, **Shared Hatred**, **Tacit Teamwork**.

## Gepard

Weaknesses: Physical / Lightning / Imaginary — Toughness 120 (Ice RES, CC RES).

- Turn 1: single-target attack → high-power single-target attack.
- Turn 2: summons 2 **Silvermane Snipers** (Physical/Ice) or 1 **Silvermane Cannoneer** (Physical/Ice/Imaginary) and locks on → grants Barrier to all allies except self.
- Turn 3: AoE attack.
- Summoned Silvermane attack the locked-on character.

Abilities: **Fist of Conviction**, **Smite of Frost**, **Garrison Aura Field**, **Frigid Waterfall**, **Siege Support**, **Besiege**, **Tit for Tat**, **Support**, **Will of Steel**, **Thick and Thin**, **Balanced Warfare**.

Barrier blocks one attack completely (0 DMG); DoTs/debuffs still apply.

### (Spec)
Toughness 100, 3 HP bars (Ice/Freeze/Imprisonment/Entanglement RES). Each bar starts with Silvermane; at battle start summons 1 Sniper + 1 Cannoneer. Later stages gain shared HP Barrier that blocks one hit only; breaking it causes 30% damage + all enemies Weakness Broken. Skills grant stacking DMG Up +12% (undispellable).

## Cocolia

Weaknesses: Fire / Lightning / Quantum — Toughness 140 (Physical/Ice/Wind RES, Freeze/CC RES).

- Turn 1: single-target attack → single-target attack.
- Turn 2: summons **Ice Edges** (Fire/Lightning).
- Turn 3: single-target attack + Freeze → Charge.
- Turn 4: high-power AoE attack.
Ice Edges use an AoE attack each turn.

Abilities: **Chill of Bone-Piercing Coagulation**, **Omen of Everlasting Freeze**, **Hoarfrost of Eternal Isolation**, **Wrath of Winterland Saints**, **Punishment of Endless Winter**, **Reverberating Ice**, **Intensifying Cold**.

### (Spec)
Toughness 120, 3 HP bars. Freezing a character grants Cocolia and Ice Edges DMG Up +10% (stacking). If a Frozen enemy exists: single-target replaced by Blast that removes Freeze; if adjacent frozen targets exist, repeats the same attack.
- Bar 1: odd turns single-target → summons Ice Edge (Fire/Quantum); even turns single-target + Freeze → single-target. At 0 HP summons Bronya and sets own AV to 0.
- Bar 2: Turn 1 summons Ice Edge (Fire/Quantum) + Ice Edge (Fire/Lightning) → single-target + Freeze. Turn 2: single-target → Charge + DMG +30%. Turn 3: high-power AoE → single-target. At 0 HP summons **Final Icy Waterfall** (countdown) and AV 0; it periodically AoEs and Freezes.
- Bar 3: similar, stronger.

## Cloud Knight Lieutenant: Yanqing

Weaknesses: Wind / Lightning / Imaginary — Toughness 180 (Ice RES, Freeze/Imprisonment/Entanglement RES).

- Turn 1: single-target attack → summons 4 **Flying Swords** (each weak to one of Lightning/Wind/Imaginary).
- Turn 2: Blast attack → single-target attack.
- Turn 3: Blast attack → single-target attack + Freeze.
- Turn 4: single-target attack → Charge.
- Turn 5: high-power AoE attack.
- While any Flying Sword is present: gains Weakness Protection and SPD +50.
- When all Flying Swords are destroyed: Yanqing takes damage.

Abilities: **Rapturous Wind**, **Swallow Return**, **Ironthorn**, **Ballad of Formation Breaker**, **Verging Edge**, **Cascading Laceration**, **Qi Advance**, **Qi Converge**, **Aethereal Dreamflux**, **Shadowless Sword Swirl**.

Flying Swords have 10 Toughness; Weakness Break destroys them immediately. They act once per turn with a single-target attack.

### (Spec)
Toughness 120, 3 HP bars. Each single-target attack grants Yanqing and all Flying Swords **Cold Light** DMG Up +10% (stacking, undispellable). While Flying Swords exist: Weakness Protection and SPD +60. When all are gone: Yanqing takes damage.
- Bar 1: T1 single-target + Cold Light → Blast; T2 single-target + Cold Light → single-target + Freeze; T3 single-target + Cold Light → Charge; T4 AoE.
- Bar 2: T1 single-target + Cold Light → summons 4 Flying Swords; T2 single-target → Blast; T3 single-target → single-target + Freeze; T4 Blast → Charge; T5 AoE.
- Bar 3: T1 summons 4 Flying Swords → lock-on; T2 single-target + Cold Light → Blast; T3 high-power single-target + removes all Flying Swords. Repeats twice, then lock-on/Charge/AoE loop. Flying Sword Toughness becomes 20 in later phase and applies Freeze after attacking.

## Abundant Ebon Deer (Boss)

Weaknesses: Fire / Ice / Quantum — Toughness 140 (Lightning/Wind RES, Freeze/Imprisonment RES).

- Bar 1:
  - T1: summons 1 **Pedicel: Wintry Wind** (Ice/Quantum/Imaginary) → single-target attack.
  - T2: summons 1 **Pedicel: Marple Leaf** (Fire/Quantum) → single-target attack.
  - T3: single-target → AoE attack.
  - If 2 branches of the corresponding type already exist: AoE instead of summon.
  - On phase transition all branches on field die.
- Bar 2:
  - T1: summons 1 **Pedicel: Glorious Blooms** (Fire/Quantum/Imaginary) + 1 **Pedicel: Lavish Fruits** (Ice/Imaginary).
  - T2: summons 1 Wintry Wind + 1 Marple Leaf.
  - T3: AoE → gains Toughness Protection + DEF Up.
  - If corresponding branch already exists: single-target instead of summon.
  - When 2 Lavish Fruits mature: immediately high-power AoE, removes all branches.

Abilities: **Pedicel: Wintry Wind**, **Pedicel: Marple Leaf**, **Pedicel: Glorious Blooms**, **Pedicel: Lavish Fruits**, **Wavering Bleat**, **Caress of Wind**, **Hardy Leaf Sheath**, **Flamboyant Gore**, **Rebirth**, **Everlife**, **Pedicel: Ivy Allure**, **Pedicel: Willow Sprig**, **Pedicel: Hazel Lush**, **Pedicel: Entwined Vines**, **Vigor Overflow**, **Pedicel: Fragrant Verdure**, **Pedicel: Exuberant Shade**, **Glorious Blooms**, **Seeking Immortality**, **Surrounded Protection**.

### (Spec)
Toughness 140, 3 HP bars. Lightning/Wind RES removed. Each time the Deer gains a buff, all enemies gain DMG Up +15% (stacking, undispellable, no limit? unverified).
- Bar 1: T1 summons 2 Wintry Winds → single-target; T2 single-target → AoE; T3 summons 2 Marple Leaves → single-target; T4 single-target → AoE.
- Bar 2: T1 summons 2 Marple Leaves + 1 Wintry Wind + 1 Glorious Blooms → single-target; T2 single-target → AoE; T3 single-target → heals self and gains **Sapling Rebirth** (HP +4% each turn, stacking, permanent).
- Bar 3: T1 summons 1 Marple Leaf + 1 Wintry Wind + 2 Lavish Fruits → single-target → AoE; T2 Toughness Protection + DEF Up → single-target → AoE; T3 single-target → single-target → AoE. When both Lavish Fruits trigger, immediate high-power AoE and kills all branches.

## Stellaron Hunter: Kafka

Weaknesses: Physical / Wind / Imaginary — Toughness 150 (Lightning RES, Freeze RES).

- Turn 1: single-target attack + Shock → applies **Domination** to one target and sets their AV to 0.
- Turn 2: Blast attack + if main target has Shock, applies Shock to adjacent allies → single-target + Shock.
- Turn 3: Blast attack (+ spread Shock) → AoE attack.
- Domination is dispelled before other debuffs.
- If a hit character already has Shock: Shock damage triggers.
- If an ally with Domination or an enemy with Shock is attacked as the main target: Kafka launches a follow-up attack.
- On Weakness Break: returns to Turn 1.

Abilities: **Midnight Tumult**, **Caressing Moonlight**, **Silent and Sharp Mockery**, **Spirit Whisper**, **Tremble**, **Cruelty**, **Seething Whisper of the Fallen**, **Psychological Suggestion**, **Griever**, **Oppression**, **Deprivation**.

### (Spec)
Toughness 150, 3 HP bars. Each Shock damage trigger grants DMG Up +2% (stacking, undispellable).
- Bar 1: same as normal; at 0 HP sets AV to 0.
- Bar 2: T1 single-target + Shock → applies **Psychological Suggestion** to 2 targets and adds **Reveal** to the Action Bar. T2 Blast + Shock spread → AoE. Reveal resolves at AV 0: removes Psychological Suggestion and applies Domination.
- Bar 3: T1 single-target + Shock + bonus damage to Shocked → 3 Psychological Suggestions + Reveal. T2 Blast + Shock → single-target + Shock + bonus damage. T3 Blast + Shock → AoE.

## Swarm: True Sting

Weaknesses: Ice / Quantum / Imaginary — Toughness 160.

- Bar 1:
  - T1: summons 2 **Lesser Stings** (Quantum/Imaginary) → single-target + 2 Wind Shear stacks.
  - T2: AoE + Wind Shear → single-target + 2 Wind Shear.
  - T3: single-target + Wind Shear trigger → AoE + Wind Shear.
- Bar 2:
  - T1: summons 2 Lesser Stings + 1 **Gnaw Sting** (Physical/Fire/Imaginary) → single-target + 2 Wind Shear.
  - T2: AoE + Wind Shear → **Swarm Onslaught** (Charge).
  - T3: **Swarm Onslaught** (high-power AoE + Wind Shear, damage scales with number of insects on field).

Abilities: **Time to Battle**, **War Gear**, **Cyclonic Swarm**, **Propagation**, **Ready Order**, **Swarm Onslaught**, **Entomon Eulogy**, **Transmission Pheromone**.

Lesser Stings can summon more Lesser Stings. Insects on death apply **Death Throes** (AoE damage + DMG Taken Up +10%, 2 turns). Swarm Onslaught damage increases with remaining insects.

### (Spec)
Toughness 180, 3 HP bars (Ice weakness removed, CC RES added). Each insect summoned grants all enemies DMG Up +8% (stacking). At 0 HP sets AV to 0. Bar 3 summons a **Swarm: True Sting (Spec)** with 1 HP bar; both act. Swarm Onslaught hits harder.

## Argenti

Weaknesses: Physical / Fire / Ice — Toughness 160 (CC RES).

- Bar 1:
  - T1: summons 2 random from **Speartip** (Physical/Fire), **The Shield** (Physical/Lightning), **The Honored** (Physical/Ice) → single-target attack.
  - T2: applies **Soulfreed** (3 turns) to a random enemy other than self → AoE attack.
  - T3: single-target → Blast attack.
- Bar 2:
  - T1: summons 4 random statues → applies Soulfreed to a random enemy other than self.
  - T2: Blast attack → AoE attack.
  - T3: applies Soulfreed to a random enemy other than self → AoE attack.

Abilities: **Piety**, **Imbue Devotion**, **Spear & Shield**, **Soul of Tenacity**, **Hymn of Gorgeous Courage**, **Thus Spoke The Spirit of Love**, **Sin and Absolution**, **Knights**, **Martyrdom of Grandiosity**.

Statues: **Speartip** performs a single-target attack every turn (DMG ×1.5 and extra effects while Soulfreed). The **Shield** grants a Barrier to Argenti (or all enemies if Soulfreed); on death gives a Barrier to the killer (or all allies). The **Honored** grants Argenti DMG Up (12%, stacking, or higher stacks if Soulfreed); on death gives the killer DMG Up (stacks).

### (Spec)
Toughness 160, 3 HP bars. Each time Argenti uses **Hymn of Gorgeous Courage** gains DMG Up +12% (stacking, permanent, undispellable). Summons sculptures; if 5 enemies on field, instead empowers a random sculpture with Soulfreed. Bar 3 summons 4 Speartips each phase.

## Stellaron Hunter: Sam

Weaknesses: Lightning / Quantum / Imaginary — Toughness 200 (CC RES).

- Turn 1: Blast attack.
- Turn 2: enters **Secondary Combustion** and deploys **Molten Field** → Blast attack.
- During Secondary Combustion:
  - Odd turns: single-target attack → high-power AoE + Burn.
  - Even turns: AoE attack → Blast attack.
- While not in Secondary Combustion and not Weakness Broken: gains Toughness Protection.
- During Secondary Combustion: SPD +50%, gains 5 **Molten Energy**, loses a small amount of HP each action.
- Allies inside Molten Field: spending SP deals a percentage of damage (cannot be lethal); healing done is reduced by 90%.
- Allies who attack by spending SP reduce Sam's Molten Energy and take additional Fire Fixed DMG (30% of original damage).
- Molten Energy reaching 0 or Weakness Break ends Secondary Combustion and Molten Field: applies DMG Taken Up (+50%, 1 turn) to Sam and fully restores SP.

Abilities: **BHF: Fiery Advance**, **BHF: Heavenly Fire**, **BBHF: Scorched Earth**, **DHGDR: Secondary Combustion**, **DHGDR: Supernova Overload**, **SGE: Molten Core**, **SGE: Molten Engine**, **DHGDR: Fire and Cinders**, **SEG: Thermocumulative Upgrade**, **SEG: Thermobaric Field**.

### (Spec)
Toughness 240, 3 HP bars. While in Secondary Combustion, each attack that costs HP grants DMG Up +3% (stacking, undispellable). At phase transition sets AV to 0. Bars 2–3 add a locked-on single-target strong attack (increases with Molten Energy). Bar 3 adds a reduction to recoverable Max HP when consuming burning SP or taking Burn DMG.

## Ten Stonehearts: Aventurine of Stratagems

Weaknesses: Physical / Ice / Lightning — Toughness 150 (Imaginary RES, CC RES).

- Bar 1:
  - Odd turns: single-target attack → AoE attack + Energy −10.
  - Even turns: 5-hit bounce attack → enters **Gamble Time** (see below).
- Bar 2:
  - T1: 8-hit bounce attack → single-target attack.
  - T2: AoE + Energy −10 → enters **Gamble Banquet** (see below).
  - T3: single-target → bounce attack (loops to T2).
- If a character lost the previous Gamble Banquet: T3 locks on to that character and uses high-power single-target + Imprisonment instead of single-target.

Abilities: **Heavy Stakes**, **Distributed Investment**, **Points Fountain**, **Time For A Bet**, **Big Spenders' Mad Party**, **The Loser's Time Is Over**, **The Winner Takes It All**, **Stratagems' Wagering**, **The Mad Abyss**, **Eyes Once Closed for Lies**, **Eyes Twice Closed for Trickery**, **Eyes Thrice Closed for Schemes**, **Deep in Debt**.

Gamble Time: one selected character duels at AV 0 (Aventurine cannot be attacked); unchosen characters cannot act. Two **All or Nothing** dice enemies are summoned; their green number is Aventurine's total (max 9). The dueling character attacks the dice; each hit rolls 1–6 and adds to the ally's Points (10+ becomes a gem and no longer increases; no hits = 0). If ally Points > Aventurine's total: win (full Energy + DMG Up +50%). If lower: lose (high-power single-target + Imprisonment + DMG Taken Up +20%). Tie: no effect. Loss attack triggers immediately at end of the dueling character's turn, so use Ultimates before ending turn.

Gamble Banquet: all 4 characters duel; 4 dice; result resolved on Aventurine's next turn; winners gain full Energy + DMG Up; losers all take single-target + Imprisonment + DMG Taken Up.

### (Spec)
Toughness 200, 3 HP bars. Each Gamble entered grants DMG Up +20% (stacking, undispellable). At phase transition sets AV to 0.
- Bar 1: odd turns single-target → AoE + Energy −20; even turns bounce → Gamble Time.
- Bar 2: odd turns bounce → single-target; even turns AoE + Energy −20 → Gamble Banquet.
- Bar 3: odd turns bounce → single-target; even turns AoE + Energy drain → **Abyss of Frenzy**. Weakness Break returns to Turn 1.
Odds increase when hitting the leftmost die; higher odds = bigger win/loss buffs (up to 4×/16×). Dice can be reduced to 1 HP to guarantee 6 points; exploding dice deal damage to Aventurine after Gamble. Abyss of Frenzy: 4 dice, all 4 characters duel; total ally Points vs Aventurine's 3 dice ×2.

## The Past, Present, and Eternal Show

Weaknesses: none.

- 2 HP bars. Shares HP with **"Past Confined and Caged"**, **"Present Inebriated in Revelry"**, and **"Tomorrow in Harmonious Chords"** (Toughness 60/80/60).
- Bar 1: at battle start, applies **Director** to one puppet.
- Bar 2: at start adds **Admonition** to the Action Bar at AV 0, clears all Weakness Break states and debuffs on all puppets and applies Director to all.
- When Admonition reaches AV 0: removes Weakness Break and action-limit debuffs from all 3 puppets and uses **Dance for Synchrony** (AoE Wind Shear or Shock → AoE Alien Dream → AoE attack in sequence).

Abilities: **Hearing, Together As One**, **Appeal, Singular Grace**, **Decree, Unified with Divine**, **Enact, Heed Thy Command**, **Dance for Synchrony**, **Verdict, Eternal Life**.

Director: the Director puppet acts twice per turn and gains SPD Up but receives extra action delay on Weakness Break. When the Director is Weakness Broken, Director transfers to another puppet. When all 3 are Weakness Broken at once: ~15% of total HP as Fixed DMG, heavy action delay, and DMG Taken Up debuff. Bar 2: all 3 puppets have Director and higher speed. Admonition is delayed each time a puppet is Weakness Broken.

### (Spec)
Toughness: Past 120 / Present 120 / Future 120; SPD 80. 3 HP bars. Each Dance for Synchrony grants all enemies DMG +20% (stacking, undispellable). At phase transition sets AV to 0 and uses Dance for Synchrony. In bar 2, all puppets gain Director again. In bar 3, an extra Admonition is added. Puppets also have their Spec modifiers (Future: ATK +15% per Alien-Dreamed character, Alien Dream DMG taken ×1.2; Present: DEF Down −30% but DoT stacks only 1; Past: +15% ATK per hit during Charge with 7 stacks, skill damage reduced ~30%). In bars 2+, while not Weakness Broken they enter **Guard** (reduced DMG taken).

## Borisin Warhead: Hoolay

Weaknesses: Physical / Fire / Wind — Toughness 240 (Freeze/Imprisonment/Entanglement RES).

- Bar 1:
  - Odd turns: single-target → Blast.
  - Even turns: single-target → AoE.
  - During Moon Rage: same odd/even patterns (odd single→Blast; even single→AoE).
- Bar 2:
  - Odd turns: single-target → Blast.
  - Even turns: single-target → AoE.
  - During Moon Rage: T1 AoE + delays all other characters → Blast; T2 single-target → Blast; T3 single-target → AoE.
- Moon Rage: every enemy attack grants 1 stack of Bloodthirst; at 6 stacks adds a countdown to the Action Bar and enters Moon Rage (SPD +40%/80% in Bar 1/2). Removed by Weakness Break.
- During Moon Rage: every attack grants 1 **Fury** (Hoolay's attacks grant 2); allies' attacks reduce it by 1. At 8 stacks: single-target attack + Lingering Fear; at 0 stacks: reduces Hoolay's Toughness by 60 and slightly delays it.
- Adds **Pack Call** to the Action Bar: when it acts summons 1/2 **Wolflings** (Shadowfang: Fire/Imaginary; Moonfang: Physical/Wind).

Abilities: **Broken Blades as Fang**, **Severed Iron as Claws**, **Barrenness of Earth Gouged**, **Decimation of Roaring Storms**, **Lupine Chase Calls Bloody Gleam**, **Warhead Moon Rage**, **Moonhowl Lupus**, **To My Howls the Pack Obeys**, **Moon Rage**, **Muster**, **Crimson Moon's Might**. (Fulminating Wolflord shares some ability names.)

### (Spec)
Toughness 240, 3 HP bars (CC RES). Each AoE + Lingering Fear grants DMG Up +5% (stacking, undispellable). At phase transition sets AV to 0; on entering Bar 3 immediately enters Moon Rage.
- Moon Rage requires 8 Bloodthirst; SPD +30%. Fury max 10.
- Pack Call summons 1/2/3 Wolflings in bars 1/2/3.
- Moon Rage attack pattern in Bar 3: T1 AoE + delay → AoE + Lingering Fear; T2 single-target → AoE + Lingering Fear; T3 Blast → AoE + Lingering Fear. Lingering Fear + max-stack single-target in Moon Rage turns into Fear.

## Wonder Forest's Banacademic Office Staff

Weaknesses: Fire / Ice / Lightning / Imaginary.

- 2 HP bars. Shares HP with **Harmonious BananAdvisor (Banacademic Office)**, **Dreamweaver BananAdvisor**, **Charmony BananAdvisor**, **Fortune BananAdvisor**, and **Banacademic Office Assistant** (Toughness 140 / 60 / 60 / 60 / 60).
- Bar 1: does nothing.
- Bar 2: adds **End-of-Term Party** to the Action Bar at AV 0, clears all Weakness Break states and debuffs on the Banacademic members and sets them to **Classroom Channel**.
- When End-of-Term Party reaches AV 0: uses **Banacademic Achievement Presentation** (ATK Up, Quantum + Fire DMG, reduces allies' Energy/SP, chance Slow and Burn). Afterwards all members are in Classroom Channel.
- Each time a member is Weakness Broken: delays End-of-Term Party (sets AV +15?).

Abilities: **Pride of the Monkey Pack**, **Banacademic Curriculum**, **To the Doctor: Banacademic Report**, **Banacademic Curriculum**, **Braised Blaznana**, **Regular Examination**.

Members: **Assistant** (Off-Class: restores 50% Energy to one ally / Classroom: AoE + reduces all Energy by 15), **Dreamweaver** (Off-Class: advances all allies 50% / Classroom: advances all enemies 50%), **Fortune** (Off-Class: +2 SP / Classroom: −1 SP), **Charmony** (Off-Class: +10% ATK ×2 to all allies / Classroom: AoE or Blast + Burn; second action applies **Extra Tutoring** to self and 2/3 random members so they cannot become Off-Class even when attacked; removed on Weakness Break or when its turn comes while active).

When the 4 non-Charmony members act in Off-Class Channel, they use a beneficial skill then switch channel (2 actions). An interrupt attack right after the first action lets them use the beneficial skill twice.

### (Spec)
Toughness 120, 3 HP bars (CC RES; Banacademic members have Physical/Wind/Quantum RES). Each Charmony AoE grants all enemies DMG +20% (stacking, undispellable). Toughness/speed: Harmony 240/190, Assistant 60/132, Wealth 60/132, Dreamweaver 80/158. Off-Class actions also reduce Banacademic Toughness by 15, and on Weakness Break all enemies are delayed. Harmony no longer applies Extra Tutoring; Assistant Energy drain is reduced. Switching to Off-Class requires multiple hits (like Blaznana Monkey Trick); no instant Weakness Break/extra action.

## Savage God, Mad King, Incarnation of Strife

Weaknesses: Ice / Lightning / Quantum — Toughness 240 (CC RES).

- Bar 1:
  - Odd turns: single-target → AoE.
  - Even turns: bounce attack → AoE, grants 1 **Glory** to allies and removes **War Armor**, applies 12 stacks of **Titan's Divine Body** to self. At next turn start both expire and self gains 7 War Armor stacks.
- Bar 2: on transition sets AV to 0.
  - T1: single-target → AoE; T2: bounce → AoE + Glory + War Armor removed + 12 Titan's Divine Body; T3: high-power AoE (shared damage) → Blast.
- Starts with 7 War Armor (DMG taken −10%). Titan's Divine Body: DMG taken −30%, next attack DMG Up + Imprisonment.
- When War Armor reaches 0: the character who broke it restores Energy.
- When Titan's Divine Body reaches 0: self takes Fixed DMG (10% HP), action delay, all allies restore Energy; then removes Titan's Divine Body and grants 0 War Armor. If attacked while War Armor is 0: additional Imaginary DMG (1% HP, scales with type resistance debuffs).

Abilities: **Lightning Spear of the Firmament**, **Worldsplitting Spine**, **Hewing of the River of Souls**, **Survivors Unto Dead Waters**, **Unceasing Flames of War**, **Pyre of High Graves**, **Sky-Piercing Lance**, **Ruination of Night and Light**, **Calamity Eternal**, **All Realms Leveled, All Legions to Dust**, **Polis Protector**, **Valorous Death Before Glorious Return**, **Borrowed Mercy**.

Glory: per stack DMG +30% and Energy regeneration +10%; each attack reduces Titan's Divine Body by Glory stacks (Skill/Ultimate raises stacks to 2). In Bar 2's big attack is shared damage.

### (Spec)
Same structure, 3 HP bars. Titan's Divine Body grants all allies Glory stacks up to 3; War Armor returns to 8. Additional phase details in the Japanese page.

## The Giver, Master of Legions, Lance of Fury

Weaknesses: none. Appears simultaneously with **Savage God, Mad King, Incarnation of Strife** (shares speed; acts immediately after it).

- Bar 1: inflicts **Submission** on all allies (Max HP −60%).
- Bar 2: on transition sets AV to 0. On Bar 2 start and after Weakness Break recovery Turn 1: applies **Subjugation** (Max HP −50%) → **Fear Granted by Strife** (DMG Taken +10%, no duration; removed when the corresponding **Conquer or Be Conquered** is defeated).
- 2 turns after summoning Conquer or Be Conquered: absorbs all of them, removes all CC debuffs and Weakness Break from Incarnation of Strife, grants Toughness Protection and **Valor** (undispellable, per stack next attack DMG Up) based on number absorbed → high-power AoE (DEF-ignoring HP-percentage attack: 20% × (1 + number absorbed)) + Imprisonment.

Abilities: **The Vanquished Behold Woe**, **Glory to All Honorable Dead**, **Fury Falls, and All Bows to Strife**, **The Fallen Feeds My Might**, **Submit or Die**.

When a character becomes Subjugated, the corresponding **Conquer or Be Conquered** (Lightning/Quantum/Imaginary, Toughness 80) is summoned. It does not act; takes +100% DMG from its paired character; when its HP decreases, the paired character's Max HP reduction decreases. While it exists, the shared attack gains Imprisonment. When it dies, deals Fixed DMG (15% HP) to Incarnation of Strife. If 4 remain when the attack fires: 100% HP damage → likely wipe.

## Decimator, Karma of Daythunder, Eye of Twilight

Weaknesses: Ice / Lightning / Quantum — Toughness 240 (Freeze/Entanglement/Imprisonment RES).

- Bar 1:
  - T1: Blast attack + summons 2 **Broken Vessels** → AoE + 60% of damage as **Corrosion** + summons 2 Broken Vessels.
  - T2: moves Broken Vessels to **Concelebrant** state → Blast attack + absorbs simultaneously attacking Broken Vessels.
  - T3: AoE + 60% Corrosion + absorbs simultaneously attacking Vessels → AoE. Consumes all **Calamity Power** stacks and hits that many extra times.
  - If no Broken Vessel exists before T2: returns to T1.
- Bar 2: on transition AV 0.
  - T1: AoE + 80% Corrosion + summons 4 Broken Vessels → moves Vessels to Concelebrant and reduces own AV by 50%.
  - T2: AoE + 80% Corrosion + absorbs all Vessels → gains 8 Calamity Power and **Silent Grief** (Charge; next action high-power AoE), summons 4 Vessels and reduces own AV by 150%.
  - T3: high-power AoE; consumes all Calamity Power and adds hits.
- When summoning a Vessel: consumes 2% of remaining HP per Vessel summoned and gains that many **Lingering Pain**. When absorbing: restores HP equal to absorption and converts Lingering Pain into Calamity Power.
- When a Broken Vessel dies: takes Physical DMG (5% Max HP).
- At battle start has 8 stacks of DMG reduction (undispellable, 5% per stack, −1 stack each time a Vessel dies outside absorption).
- During Silent Grief, summoned Vessels are weaker (Toughness 40), and the boss consumes 5% remaining HP per summon. If a Vessel dies during this state: consumes 5% remaining HP and Calamity Power to immediately resummon a Vessel.

Abilities: **Demise's Storm**, **Fading Fate**, **Roads Mingled**, **Underworld's Grief**, **Dying Sobs**, **Silent Sorrow**, **But Suffering is Essential**, **Cry Not For The Discarded**, **Pain of Parting**, **Lost Sacrifice**, **Shackle Shatter**, **Calamity's Resurrection**.

## Flame Reaver of the Deepest Dark / Flame Reaver of Doomsday Led Astray

Weaknesses: Ice / Lightning / Quantum — Toughness 240 (Freeze/Entanglement/Imprisonment RES).

- Shares HP with 2 **Hands of Pity** (Toughness 30; left weak to Lightning/Quantum/Imaginary, right weak to Lightning/Wind/Quantum).
- At battle start and phase transition, Bolux and Hands of Pity take −90% DMG (undispellable) until entering **Death's Fragrance**.
- When ally HP decreases, Bolux gains **Bubbles Luring to Death** equal to the loss.
- Bar 1:
  - When Bubbles reach max, immediately acts.
  - T1: single-target attack; if target HP ≥ 50%, additional Withering DMG → random 3-target attack + Withering DMG.
  - T2: shared-damage attack; if target HP ≥ 50%, Withering DMG → enhances one Hand of Pity for 3 turns and advances its action.
  - T3: random 3-target attack + Withering DMG → shared-damage attack + Withering DMG if target HP ≥ 50%.
  - At max Bubbles: non-lethal AoE, Withering DMG, applies **In Eternal Sleep** to all allies and enters Death's Fragrance.
- Bar 2: on transition AV 0. Same pattern; at Death's Fragrance also gains Toughness Protection and Action Delay RES until next action.
- The turn after entering Death's Fragrance: high-power AoE + Withering DMG. Allies with In Eternal Sleep take extra Withering DMG, action delay, and high chance Entanglement. If Death's Fragrance was already removed: normal turn.
- Hands of Pity: delayed when Bolux enters Death's Fragrance. Normal: single-target. Enhanced: Blast attack + Withering DMG if target HP ≥ 50%.
- In Eternal Sleep: enemies deal up to −90% DMG to the afflicted; healing weakens the effect; removed at 50% Max HP healed.
- Death's Fragrance: SPD +5%; each Bolux turn end additionally SPD +5% (permanent, undispellable).
- In Death's Fragrance Bubbles no longer increase; when Bolux HP decreases Bubbles decrease and heal allies by the same amount. When Bubbles expire: at end of that turn Death's Fragrance ends, all allies heal to full, Fixed DMG (12% Max HP) is taken; Bubbles do not increase until next Bolux turn.
- **Audience with Death**: debuff from Bolux/Hand attacks; Quantum DoT; damage scales with current HP percentage (higher HP = more damage); non-lethal, permanent, unresistable/undispellable.

Abilities: **To Stay the Fallen**, **To Bury the Slumbered**, **To Mourn the Departing**, **Bitterness Delivers Belated Evil News**, **To Die in Aromatic Pain**, **Death Wishes For More Death**, **Inky Fog of a Near-Death Dream**, **Because I Could Not Stop For Death**, **Putrescence That Follows**; **Blessed Arm** etc.

### (Spec)
Toughness 240, 3 HP bars. Same pattern but no −90% DMG reduction; no Toughness Protection/Action Delay RES before the big attack. In Eternal Sleep requires healing 25% Max HP to remove. Bar 3 starts in Death's Fragrance, Hands permanently enhanced; Bar 3 re-applies Eternal Sleep when HP < 25% while in Death's Fragrance.

## First Genius, Entelechy, Zandar

Weaknesses: Physical / Ice / Wind — Toughness 200 (CC RES). One HP bar but 5 visible HP segments; very high total HP.

- **Evolution Form**:
  - Summons 2 **Celestial Punishers** (Titan's Kin). Counts ally Memosprites + enemy summons; at 4 immediately acts and shifts to **Demonstration Form**, adds **Mythos Life Evolution System** to the Action Bar (when its turn arrives summons 2 Celestial Punishers).
  - Odd turns: Blast attack → applies **Potential Realization** (DMG Up, HP restoration on action) to one enemy, and makes that enemy act immediately. If no enemy other than Zandar: bounce attack instead.
  - Even turns: bounce attack → single-target attack + **Antinomy** to that ally.
- Potential Realization: DMG Up, restores HP when acting; undispellable.
- Antinomy: afflicted ally can cast Ultimate immediately, but takes 50% Max HP DMG when doing so (barrier effective, non-lethal). If Ultimate is not used during the duration, Energy returns to previous value. 1 turn.
- **Demonstration Form**:
  - On entry removes CC debuffs and sets AV 0.
  - Constantly generates **Black Tide Blade** and **Axe** (2 each). Adds **CALL_Destruction Demonstration Method** to the Action Bar; each turn it gains **Infinite Recursion**, enhancing Zandar's Ultimate. Counts defeated enemies + incapacitated allies + disappeared Memosprites; at 10 unleashes Ultimate AoE (shared damage) and applies Entanglement to allies equal to enhancement stacks, then returns to Evolution Form.
  - T1: applies **Howling Wind** and **"Law" Commandment** to all enemies → attacks 2 random targets and applies Antinomy.
  - T2: Blast attack → bounce attack.
  - T3: Blast attack → attacks 2 random targets and applies Antinomy (loops T2, alternating until form changes).
- Infinite Recursion: undispellable; Ultimate DMG +40%, and applies Entanglement equal to stacks.
- Howling Wind: undispellable; at end of turn attacks again; removed by Weakness Break.
- "Law" Commandment: undispellable; after acting, loses 20% HP.

Abilities: **Celestial Displacement Theory**, **Potential Realization Conjecture**, **Antinomy of Erudition**, **Imaginary Geometric Inference Method**, **SET Proof_Method=Black_Tide**, **DEL Invasion_Variable**, **DEFRAG Life_Optimization**, **Origination && Destruction**, **FORMAT Malfunction_Zone**, **Query: Prime Mover's Outcome**, **Mythos Axiom**, **Logos ALG**, **Corporeal Formula**.

Phase changes grant Zandar **Transformation** (DMG taken +50%).

## Golden-Blood Memory Spirit: She Who Ordains Oblivion (EN data: Ichor Memosprite: Judge of Oblivion)

Weaknesses: Physical / Ice / Imaginary — Toughness 120 × 4 bars (CC RES).

- Bar 1: starts with **Swift Condemnation**.
  - T1: locks on to one ally, gains 3 **Pursuit** stacks and Extra Turn → single-target attack on designated ally → summons 2 **Parthian Memory Spirits**.
  - T2: single-target attack on designated ally → summons 2.
  - T3: high-power single-target attack on designated ally, converts 50% of damage dealt into Corrosion → AoE attack, 50% Corrosion.
- Bar 2:
  - T1: AoE attack, 50% Corrosion → summons 2 Parthian Memory Spirits.
  - T2: **"Hand Over the Mastermind"**: player selects one character as **Mastermind** (Memory Spirits cannot be chosen) → AoE attack; increased damage vs Mastermind; applies **Bloodsin Corrosion** equal to 50% of damage not blocked by Barrier.
  - T3: locks on to one ally, gains 3 Pursuit stacks and Extra Turn → single-target attack → summons 2.
  - T4: single-target attack → summons 2.
  - T5: high-power single-target attack, 50% Corrosion → AoE attack, 50% Corrosion. (Loops to T2.)
  - If 4 Parthian Memory Spirits already on field when summoning: AoE (50% Corrosion) instead.
- Swift Condemnation: DMG taken −50%; on Weakness Break action delayed 200% and takes 20% Max HP Imaginary DMG; while Weakness Broken DMG taken +50%.
- Pursuit: designated locked target becomes Pursuit Target; SPD +50%; each single-target attack on Pursuit Target consumes 1 stack.
- Bloodsin Corrosion: at turn start takes fixed Imaginary DMG; dispellable.
- Parthian Memory Spirits: each defeated reduces boss Toughness by 60; a barrier on the locked target when hit also reduces Toughness by 60 (Toughness stops at 1 from barrier reduction).

Abilities: **Funereal Kiss**, **Sunken Rain**, **Biting Obituary**, **Fading Radiance**, **Losing Eventide Light**, **Toward Moonrise**, **Watery Dissolution**, **Desolation Without Lamentation**, **Harrowing Obituary**, **Go Into That Good Night**, **Sad True Lover Never Find My Grave**; **Parthian Memory Spirit** summons.

### (Spec)
Toughness 180 × 4 bars, 3 HP bars. Each skill that applies Corrosion grants boss DMG +6% (stacking, permanent). Same patterns for bars 1–2. Bar 3: T1 AoE, 50% Corrosion → summons 4 Parthian Memory Spirits; T2 "Hand Over the Mastermind" selects a character without **Bloodsin Erosion** as Mastermind → applies Bloodsin Erosion → AoE; increased vs Mastermind; applies 50% Bloodsin Corrosion. Bloodsin Erosion: cannot be chosen as Mastermind; if all allies have it, removed. Swift Condemnation values change to 40%. In bars 2+, a character already targeted by "Hand Over the Mastermind" cannot be chosen again until all have been chosen.

## Harbinger of Death: Swarm Nightmare

Weaknesses: Physical / Fire / Wind — Toughness 200 (CC RES).

- One HP bar. Enters **Gene Copy** state and changes pattern.
- Normal state: T1 weak single-target attack → enters Gene Copy, summons 4 **Lesser Stings** (Quantum/Imaginary), grants **Rapid Evolution**, makes one chosen ally act immediately and grants **Natural Enemy**, gains 1 **Slaughter Instinct**.
- Gene Copy: each Lesser Sting attack grants 1 Slaughter Instinct (max 5). At max, immediately acts.
  - T1: single-target attack → all Lesser Stings SPD +20 (2 turns).
  - T2: weak single-target attack → Blast attack.
  - At max Slaughter Instinct: AoE attack; heals HP equal to Corrosion received (cap 10% Max HP).
- Boss prioritizes non-Natural-Enemy targets. When damaged, part of lost HP converts to Corrosion; Corrosion disappears when Gene Copy ends.
- Gene Copy: SPD +50%, adds Fire DMG based on number of Lesser Stings on field. When all summoned Lesser Stings are defeated: removed, boss becomes Weakness Broken, 200% action delay; DMG taken +50% until recovery.
- Rapid Evolution: cannot be critically hit.
- Natural Enemy: Break Effect +200%, can critically hit Rapid Evolution enemies, but targeted by Lesser Stings.
- Slaughter Instinct resets when Gene Copy ends.

Abilities: **Malignform Elytra**, **Rapacious Appendages**, **Encroach, Mangle, Sate**, **Rend, Putrefy, Engorge**, **Primordial Tide, Swarm of Death**, **Primal Hunger**, **Whirling Carapace**, **Symbiosis, Swarm, Gnaw**, **Universal Blight, Howl of the Life Eater**.

### (Spec)
Toughness 200, 3 HP bars. Each Slaughter Instinct gained grants DMG +3% (stacking, permanent).
- Bar 1: T1 summons 2 Lesser Stings (instead of 4).
- Bar 2: T1 summons 4; same patterns.
- Bar 3: Slaughter Instinct max is 3. More frequent big attacks.

## @SparxiConOfficial / Super Idol: Center of Attention

Weaknesses: Fire / Quantum / Imaginary — Toughness 320 (CC RES).

- 2 HP bars. Shares HP with **Output Terminal No. 1** and **Output Terminal No. 2**.
- Bar 1:
  - T1: single-target attack → **Collab Showdown**. Player selects 1 character; that character moves to the sub-field, AV becomes 0. Summons 3 **Aggressive Reading Materials** in the sub-field, adds countdown to Action Bar.
  - During Collab Showdown: advances enemy action in sub-field; grants Crit Rate +30% (2 turns).
  - On countdown turn: high-power AoE + Entanglement.
  - If all sub-field enemies defeated during Collab Showdown: boss gains **Mental Breakdown**, action delayed, Aha gains Extra Turn.
  - Turn after Collab Showdown ends: single-target → AoE.
- Bar 2:
  - T1: AoE → Collab Showdown; player selects 1 character (to sub-field, AV 0); summons 1 **Livestream Assistant** + 2 Aggressive Reading Materials; adds countdown.
  - Same Collab Showdown mechanics.
  - Turn after end: AoE → single-target.
- Output Terminals do nothing outside Collab Showdown. During Collab Showdown, when their turn arrives they don't act but gain **Donation** stacks (max 4; Terminal 1 starts 0, Terminal 2 starts 4). When attacked while not at max/min: Terminal 1 gains 1 Donation, Terminal 2 loses 1, and they immediately act to change buffs on sub-field allies/enemies based on current stacks.
- Terminal 1: each Donation stack grants sub-field allies All-Type RES PEN +5%.
- Terminal 2: each Donation stack grants sub-field enemies DMG +10%.
- Main-field and sub-field units cannot target enemies in the other field. Aha Time and Elation Skills prioritize sub-field enemies.

Abilities: **Commence Chat Bombing!**, **Bullet Comments Ready!**, **Net Battle!**, **Bring the Beat In!**, **Get On the Mic!**, **Stream Promo**, **Friendship Level Adjustment**, **Fan Frenzy**, **Super Idol**, **Dedicated Streamer**.

## Alloy Mechatron: King Pom-Pom

Weaknesses: Fire / Lightning / Imaginary — Toughness 240 (CC RES).

- 2 HP bars. Adds **Venue Order Maintenance** to the Action Bar.
- Bar 1:
  - T1: single-target attack → enters **High-Temp Sterilization Mode**.
  - T2+: single-target attack → AoE attack + grants 3 Punchline.
- Bar 2: on phase transition immediately acts and enters High-Temp Sterilization Mode.
  - T1: AoE, applies **"Work Is Bliss!"** to target and grants Punchline → AoE + 3 Punchline.
  - T2: AoE → enters **Fired Up** (Charge; Toughness Protection during charge).
  - T3: high-power AoE.
  - The T1 "Work Is Bliss!" AoE is replaced by single-target attack on subsequent uses.
- High-Temp Sterilization Mode: gains 2 stacks of **Continuous Sterilization** (Bar 1: DMG taken −30%; Bar 2: −45%; at 0 stacks removes it and **Steam Cleaning**, deals 10% Max HP Fixed DMG) and **Steam Cleaning** (DMG dealt +30%).
- Venue Order Maintenance: summons 2 **Alloy Cleaning Pom-Poms** on enemy field and 1 on ally field. Only 1 ally-side Pom-Pom can exist.
- Ally Alloy Cleaning Pom-Pom: normal attack only (does not recover SP), target selectable, no HP, cannot be targeted, not treated as ally. Gains 1 Extra Turn for every 20 total Punchline; during Extra Turn uses Enhanced Basic ATK. Enhanced Basic ATK against King Pom-Pom removes 1 Continuous Sterilization stack.
- "Work Is Bliss!": Other effect (not debuff, cannot be resisted). Using Basic ATK deals 2% Max HP True DMG to target and grants 5 Punchline; using Skill restores 1 SP. Either effect triggers once then removes the state.

Abilities: **Soulmend Shears**, **Zero-Blind-Spot Cleanse**, **High-Temp Sterilization Mode**, **Potent Foam Soap**, **Duty Prep in Progress...**, **Saturation Cleaning!**, **Scrubber's Mutiny**.

## Paramount Bliss Inverted: Illwish Archlotus

Weaknesses: Physical / Lightning / Imaginary — Toughness 240 (Fire/Ice/Wind/Quantum RES).

- 2 HP bars.
- Bar 1:
  - T1: single-target attack → applies **Bliss** to 2 random allies.
  - T2: attacks Bliss/Bliss Puppet targets; restores HP per target hit → single-target attack.
- Bar 2:
  - T1: single-target attack → applies Bliss to all allies.
  - T2: attacks Bliss/Bliss Puppet targets; restores HP per target hit → Charge and gains Toughness Protection.
  - T3: high-power AoE. If self has **Evil Smile**, turns all allies into **Bliss Puppets**.
- Bliss: adds 2 stacks on application and at start of turn (max 6). When a Bliss-afflicted character's turn starts, summons 2 **Evil-Wish Lotus** (Fire/Ice/Imaginary) onto the enemy field. Attacking/killing an enemy reduces Bliss by 1 stack. At turn end if 6 stacks: removes Bliss and turns into **Bliss Puppet**. At 0 stacks: removes Bliss and grants **Inverted Severance**.
- Bliss Puppet: cannot act; on its turn randomly uses **Rage** or **Domination** effect and gains Punchline. Undispellable.
- Inverted Severance: CRIT DMG +200% (80% in 4.2 Anomaly Arbitration), 3 turns; immune to Bliss Puppet.
- Evil Smile: DMG +10%, permanent, max 10 stacks, undispellable.
- Laugh Stop: starts at 0 stacks, max 6. Each Evil-Wish Lotus death grants +1. At 6: applies **Hekate's Tease** (DMG taken +20%, 2 turns, stackable) to all allies and removes all Evil Smile stacks.

Abilities: **Rift Pistil**, **Siphon Woe**, **Illwish Spray**, **Incipient Bloom**, **Euphoric Embrace**, **Laughter's End**, **All Wishes**; **Evil-Wish Lotus**.

### (Spec)
3 HP bars. Base specs same; element resistances removed. Each Bliss application grants boss DMG +2% (permanent, stacking). Evil Smile DMG +2% per stack with no cap. Bliss Puppet duration 1 turn. Inverted Severance CRIT DMG 80%.
- Bar 1: T1 single-target → Bliss on 2 random allies; T2 attacks Bliss/Puppet, heals per target → single-target.
- Bar 2: T1 single-target → Bliss on 3 random allies; T2 same; T3 AoE, if Evil Smile → all Bliss Puppets.
- Bar 3: T1 Bliss on all allies → Charge + Toughness Protection; T2 high-power AoE, if Evil Smile → all Bliss Puppets; T3+ attacks Bliss/Puppet and heals per target → single-target.

## Murata Graphia, Founding Artist

Weaknesses: Fire / Lightning / Quantum — Toughness 360 (Physical/Ice/Wind/Imaginary RES).

- 2 HP bars.
- Bar 1:
  - T1: single-target attack → single-target attack, applies **Burning Resentment** to target.
  - T2: summons 2 **God-Devourer Offspring** (Fire/Lightning/Imaginary) and applies 1 stack of **Otherworldly Realm** to all summoned units (enemies with 2 stacks immediately act) → single-target attack.
- Bar 2 (endgame version does not use T1's 4-summon):
  - T1: summons 4 God-Devourer Offspring and applies 1 Otherworldly Realm to all summons (2 stacks act immediately) → AoE attack, applies Burning Resentment to targets.
  - T2: summons 2 God-Devourer Offspring + 1 Otherworldly Realm → single-target attack.
  - T3: single-target attack → attacks 2 allies, applies Burning Resentment.
  - T4: summons 2 God-Devourer Offspring + 1 Otherworldly Realm → single-target attack.
  - In endgame, God-Devourer Offspring use single-target attacks only.

Burning Resentment: cannot act, takes Fire DoT; when its turn arrives, instead of normal action chooses **Extinguish Flame** or **Endure Flame**. 1 turn, undispellable.
- Endure Flame: select Basic ATK command; restores 1 SP then immediately ends turn, gains **Endurance** (DMG taken −70%, 1 turn).
- Extinguish Flame: select Skill command (does not cost SP). 33% chance to remove Burning Resentment and heal 30% Max HP; on failure takes 30% Max HP Fire DMG. Each failure increases success rate (33 → 66 → 100%). Whether success or failure, turn does not end.
- Otherworldly Realm: per stack increases Max HP and DMG dealt. On death deals Fire DMG to summoner and restores 1 SP.

Abilities: **Cinder Crimson Blockprint**, **Infernal Gory Blockprint**, **Infernal Gory Blockprint: Finest Ink**, **Phantasmal Fiend-Sketch**, **Grand Vista: Devourer Murata**, **Everburning Grudge**.

## Darth Apollyon / Blood of the Fallen God: Apollyon

> EN raw data name (fandom `enemies.json`): **Blood of the Fallen God: Yabuli**. JP wiki: 堕神の血・アポリ.

Weaknesses: Ice / Quantum / Imaginary — Toughness 360 (CC RES).

- 2 HP bars. Adds **Broodcell Division** to the Action Bar. Each action summons 2 **Feral Embryos** (Fire/Wind/Imaginary).
- Bar 1: does not act, but when attacked advances Feral Embryos' action.
- Bar 2: on phase transition immediately acts.
  - Each boss action lights 1 **Greedy Eye** and grants 1 **Beast's Gaze**. On transition and when ending a turn with 6 Beast's Gaze stacks, gains an Extra Turn.
  - T1: single-target attack + 1 **Fallen God's Decay** → AoE attack.
  - T2: absorbs 1 Feral Embryo to heal HP and gains 1 **Endocytosis** → single-target attack + 1 Fallen God's Decay.
  - T3: same as T2.
  - Extra Turn: high-power AoE + 1 **Essence Devour**.
  - If no Feral Embryo exists when absorbing: AoE instead.
- Feral Embryo:
  - T1: heals 1 enemy and grants 1 **Predatory Evolution**.
  - T2: single-target attack + 1 Decay.
  - Embryos summoned on the right start their rotation from T2 (single-target).
- While boss is on field, Feral Embryo attacks also apply Fallen God's Decay and Essence Devour. When the boss is attacked, the Feral Embryo locks on to the attacking ally (Memory Spirits are not locked on).
- Each time the boss's HP first drops below 70% in a phase, gains **Blood-Brain Barrier**.
- While Blood-Brain Barrier exists, adds **Homeostatic Disorder** to the Action Bar. Each Feral Embryo defeat grants Homeostatic Disorder 1 charge; when its turn arrives deals damage to Blood-Brain Barrier based on charges.
- Blood-Brain Barrier: special barrier preventing damage. While active: DMG taken reduced 75% (except Elation DMG), SPD +50%, gains Toughness Protection. When removed: boss takes Fixed DMG and becomes Weakness Broken.
- Fallen God's Decay: at 3 stacks becomes **Phantasm**; decrements by 1 when using any Skill. Undispellable, 3 turns; Memory Spirits unaffected.
- Phantasm: self and summons temporarily leave, and summons a **Feral Embryo** as an ally instead. If all allies become Phantasms: defeat. Ends after a number of turns or at 0 HP.
- Essence Devour: per stack recoverable HP −5%, max 5 stacks, undispellable.
- Decay: per stack SPD −10%, max 5 stacks, undispellable, 3 turns.
- Endocytosis: DMG +10%, max 5 stacks, 3 turns.
- Predatory Evolution: same effect as Endocytosis.

Abilities: **Exhalation of the Month of Everday**? — see boss entry; relevant abilities: **Essence Devour**, **Decay**, **Endocytosis**, **Predatory Evolution**, **Fallen God's Decay**, **Blood-Brain Barrier**, **Half-Life Embryo**.

---

# Ability Name Notes

- Names above follow `hsr-data/enemies.json` English entries where available.
- Older Japanese descriptive names map to the current English skill names in the same enemy's `skills` array.
- Weakness Break recovers to pattern Turn 1 unless noted otherwise.
