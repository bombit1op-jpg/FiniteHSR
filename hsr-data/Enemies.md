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

JP:
ヴォイドレンジャー・蹂躙 
敵アイコン_ヴォイドレンジャー・蹂躙.webp
弱点:属性_物理.webp属性_風.webp属性_虚数.webp
靭性100


1ターン目:単体強攻撃→キャラ単体をロックオン
2ターン目:ロックオン先に量子もつれ付き強攻撃→拡散攻撃
3ターン目:単体攻撃→拡散攻撃
弱点撃破からの復帰後、1ターン目の行動に戻る。

最初に戦う精鋭だけあって行動はシンプル。2ターン目に行う強攻撃→拡散攻撃が危険なので、事前にバリアを貼っておくなり回復＆弱体解除用のSPを用意しておくこと。


靭性140
1ターン目:単体強攻撃→キャラ単体をロックオン
2ターン目:ロックオン先に量子もつれ付き強攻撃→キャラ単体をロックオン
3ターン目:ロックオン先に量子もつれ付き強攻撃→キャラ単体をロックオン
4ターン目:ロックオン先に量子もつれ付き強攻撃→単体攻撃
5ターン目:単体攻撃→拡散攻撃
弱点撃破からの復帰後、1ターン目の行動に戻る。

やたらロックオンが増えている。単体への攻撃回数が上がっている為事故死に注意。

宇宙からの氷 
敵アイコン_宇宙からの氷.webp
弱点：属性_炎.webp属性_風.webp属性_量子.webp
靭性100
※氷耐性・凍結抵抗


1ターン目:単体攻撃→自身に「氷点」を付与
2ターン目:全体攻撃＆凍結付与→単体攻撃
弱点撃破された際、「氷点」は解除され、次の行動は1ターン目のものとなる

凍結付与に長けた、こちらの行動を制限してくる精鋭。2ターン目以降毎ターン全体凍結付与を行う為、運次第では全員凍って動けなくなることもある。
敵の効果命中や速度ステータスが敵レベルによって増加する都合上敵のレベルが上がれば上がる程厄介になっていく。
「氷点」の付与を見たら積極的に弱点撃破を狙うこと。
2ターン目以降の単体攻撃は凍った味方を優先的に狙い、追加でダメージを与える。

単体でもまあまあ面倒だが、忘却の庭においては弱点が炎・風・量子なのが嫌らしい。というのも似た弱点の中に禁錮で行動を封じてくる金人・門番(雷風量子弱点)や減速付与攻撃を行う雑魚を召喚する冷寒徘徊者(炎雷量子弱点)がいる為、推奨属性次第では一緒に出てきてハメ技のようにこちらの行動を潰してきて為すすべなく負けることがある。
一緒に出てくるシーズンの場合、特にヒーラーだけでも効果抵抗を高めておきたい。


靭性120
1ターン目:自身に「氷点」を付与→全体攻撃＆凍結付与
2ターン目以降:単体攻撃(凍結状態の味方がいる場合は凍結を解除する拡散攻撃)→全体攻撃＆凍結付与

弱点撃破された際、「氷点」は解除され、次の行動は1ターン目のものとなる

1ターン目から全体凍結を飛ばしてくる上、凍結すると行動遅延まで受ける。効果抵抗は厚めに取っておきたい。
行動遅延などが重なり凍結状態のまま宇宙からの氷にターンが回ってきてしまうと高威力の拡散攻撃をされてしまう。

宇宙からの炎 
敵アイコン_宇宙からの炎.webp
弱点：属性_物理.webp属性_氷.webp属性_量子.webp
靭性100
※炎耐性・燃焼抵抗


1ターン目:単体攻撃＆焼却(累積)付与→自身に「自然発火」効果を付与
2ターン目以降:ランダム多段攻撃＆1ヒットごとに燃焼(累積)付与→自身に攻撃力+30％(3層まで累積可能)を付与
弱点撃破されると「自然発火」が解除され、1ターン目の行動に戻る

毎ターン強くなっていくタイプ。累積バフにはターン制限がないため、放置しているといつの間にかすごい攻撃力になっている。攻撃力によって焼却ダメージも増加する。
弱点撃破で全てのバフを解除できる為、靭性削り能力の高い壊滅や巡狩のアタッカーで定期的に靭性を削り切ることが大事。
その他ではペラやルカなどなら弱点を突きつつ攻撃バフの解除が可能。自然発火状態はバフでは無くその他の効果扱いなので解除不可。


靭性120
1ターン目:自身に「自然発火」効果を付与→単体攻撃＆焼却(累積)付与
2ターン目:5回のバウンド攻撃＆1ヒットごとに焼却(累積)付与→自身に攻撃力+30％(3層まで累積可能)を付与
3ターン目:キャラの焼却状態をすべて解除、解除された燃焼の層数により自身に与ダメージアップ(累積、このターン終了時に解除)→全体攻撃＆焼却(累積)付与
「自然発火」状態の場合、2ターン目と3ターン目の行動を交互に行う。
弱点撃破されると「自然発火」が解除され、1ターン目の行動に戻る

3ターン目に大技が追加されている。対処法は同じで弱点撃破で動きを止めたりバフ解除が有効な他、フォフォやリンクスなどで全体攻撃の前に焼却を全解除できれば骨抜き。

守護者の影 
敵アイコン_守護者の影.webp
弱点：属性_物理.webp属性_風.webp属性_量子.webp
靭性100


1ターン目:単体攻撃→ランダムな「禁令」を付与
2ターン目:ランダムな「禁令」を付与→単体攻撃
3ターン目:同時攻撃(拡散攻撃のように一人をターゲットしその左右も同時に攻撃するが、脇へのダメージが減らない)→8回バウンド攻撃&確率で感電付与
自身が弱点撃破された時、自身が付与した「禁令」デバフを全て解除する。

こちらへ「禁令」デバフを付与し、特定の行動に対して懲罰(カウンター攻撃)を行う行動制限系の精鋭。
「通常攻撃禁止」「戦闘スキル禁止」「自身(「禁令」を付与した守護者の影)への攻撃禁止」の3種の禁令がある。どれも1ターン持続で、デバフ解除効果を持つ戦闘スキルや必殺技を受ければ解除可能。

崩壊:スターレイルのゲームシステム上そもそもコマンド自体が少ない為、禁令を全て回避しながら戦うのは非常に難しい…というか自身1人になっても容赦なく「自身への攻撃禁止」禁令を使ってくるのでほぼ無理。
その為禁令をあまり気にせず、「1ターンごとに攻撃してくる回数が変わる敵」と見なして普通に戦う方が無難。細かく削られる為HP管理はしっかりと。
守護者の影を弱点撃破すると禁令デバフは解除される他、守護者の影が凍結などの行動制限デバフにかかっているとカウンターが発動しないので安全。
弱点が物理風なので、刃やクラーラのようなむしろ被弾したいキャラで積極的に禁令を破っていけると戦いやすい。ちなみにカウンターには回数制限がある為無限にカウンターしあうことは無く、例えばクラーラで通常攻撃禁令を破った際は「クラーラ通常攻撃→守護者の影のカウンター→クラーラのカウンター」まで発動する。

高難度模擬宇宙で出会えるバグ個体は、靭性120。
禁令を破った時のカウンターが全体攻撃になっている。禁令をガン無視していると凄い勢いでHPが減っていくので、お互いの状況をよく見て慎重に動きたい。

蚕食者の影 
敵アイコン_蚕食者の影.webp
弱点：属性_炎.webp属性_雷.webp属性_風.webp
靭性100


1ターン目:単体攻撃
2ターン目:単体強攻撃
3ターン目:自身に「追憶のスケール」を9層付与＆自身の行動値を100%下げる。
4ターン目:多段攻撃。ヒット数は自身に付与されている「追憶のスケール」の数と同じ。自身の「追憶のスケール」を全て削除
攻撃した時、対象に確率で禁錮付与する。味方の通常攻撃、戦闘スキル、必殺技、追加攻撃の被ダメ-10%。
自身が攻撃を受けるたび、「追憶のスケール」が付与されているならそれを1層消費する。
弱点撃破された時、「追憶のスケール」を全て削除する。

禁錮おばさん。Ver.1.0の精鋭ということで今では珍しい1回行動。

全ての攻撃に低確率で禁錮付与が付いてきており、綿密な速度調整をしているパーティの場合一手でグダグダにされることがある。
特徴的なのは3ターン目の追憶のスケール。これを減らせば次のターンに飛んでくる多段ヒット攻撃の被害が減る。
攻撃を当てるたびに1層減るので0ダメージに抑えるには9回攻撃が必要。攻撃で無いといけないため持続ダメージや付加ダメージは対象外で、ヒット数が多くても1層ずつしか減らない。割り込み追加攻撃持ちのキャラや再行動持ちのキャラは層数を減らすのが得意。
余程集中しなければキャラが落ちるほどの火力では無い為全員で殴って5層程度にすれば十分だが、この攻撃の禁錮付与はヒットごとに判定が行われるため、複数人に禁錮が付く可能性がある。
弱点撃破のタイミングを3ターン目の行動後に合わせる方が簡単だろう。


靭性130
1ターン目:単体強攻撃
2ターン目:自身に「追憶のスケール」を9層付与＆自身の行動値を75%下げる。
3ターン目:多段攻撃。ヒット数は自身に付与されている「追憶のスケール」の数と同じ。自身の「追憶のスケール」を全て削除
4ターン目:単体攻撃
攻撃した時、対象に確率で禁錮付与する。味方の通常攻撃、戦闘スキル、必殺技、追加攻撃の被ダメ-10%。
自身が攻撃を受けるたび、「追憶のスケール」が付与されているならそれを1層消費する。
弱点撃破された時、「追憶のスケール」を全て削除する。

仕様は通常とほぼ同じ。禁錮付与の確率と速度が上昇しているので注意。
多段攻撃(黄金時代の解放)の火力が高いので、攻撃必殺技で割り込んだり追加攻撃などで手数を稼いで段数を減らそう。弱点撃破でも中断できる。

冷寒徘徊者 
敵アイコン_冷寒徘徊者.webp 敵アイコン_永冬の災影.webp
弱点：属性_炎.webp属性_雷.webp属性_量子.webp
靭性100
※氷耐性・凍結抵抗


5行動1ループ？要検証

1ターン目:「永冬の災影(弱点：属性_物理.webp属性_炎.webp属性_量子.webp)」を2体召喚→全体攻撃＆冷寒付与
2ターン目:単体攻撃→「誘導体吸収」
3ターン目:ロックオンしている場合ロックオン先に、していない場合は通常のヘイトに従い、単体攻撃→「永冬の幻影」を2体召喚
※「冷寒」:一層につき氷属性耐性-20％、速度-12％。最大3層まで。(解除しない限り永続)
「誘導体吸収」発動時に永冬の災影が存在する場合、吸収して自身に攻撃力アップ(＋50％)を付与し、味方一人をロックオンする。災影が存在しない場合、自身に防御デバフ(-50％)を付与。
弱点撃破された場合、1ターン目の行動に戻る。

2種の行動遅延によりこちらの行動回数を減らすことに特化した精鋭。

召喚される「永冬の災影」が行動順低下付き単体攻撃、本体が全体に速度ダウン+氷耐性低下の複合デバフをばらまいてくる。
前者はデバフでないので効果抵抗は意味を為さず、後者は全体なので全員分の解除はフォフォやリンクスを使うかアベンチュリンで抵抗するなど対策方法は限られる。
冷寒デバフは累積なので、3層溜まると被ダメージもかなり痛くなる。HPが減ったキャラはこまめに冷寒解除ついでに回復しておきたい。

開拓者-存護や姫子で弱点撃破を絡めてまとめて倒すのが無難な対処法。冷寒徘徊者の行動までに2体の幻影を倒せれば50％防御ダウンというすさまじいデバフを自身に付与してくれるので、そういう意味でも雑魚処理は積極的に。
クラーラも行動順低下も速度低下もほぼノーデメリットなので相性が良い。


靭性120
1ターン目:「永冬の災影(弱点：属性_物理.webp属性_炎.webp属性_量子.webp)」を4体召喚→全体攻撃＆冷寒(速度ダウン+氷耐性低下、3層まで累積)付与
2ターン目:単体攻撃→「誘導体吸収」
3ターン目:高威力全体攻撃&冷寒付与→「永冬の災影(弱点：属性_物理.webp属性_炎.webp属性_量子.webp)」を4体召喚(2ターン目に戻りループ)
「誘導体吸収」発動時に永冬の災影が存在する場合、全て吸収して自身に攻撃力アップ(＋50％)を付与。吸収した数で次の高威力全体攻撃の段数が増える。災影が存在しない場合、自身に防御デバフ(-50％)を付与。
弱点撃破された場合、1ターン目の行動に戻る。
永冬の災影は毎ターン単体攻撃&行動順遅延。

大技が追加されており、吸収した永冬の災影の数が多いほど威力が上がる。自身に攻撃力アップ付与や冷寒デバフで味方の氷耐性が下げられることもあって火力が高い。大技の頻度も高いが災影を範囲アタッカーで倒したり本体の弱点撃破を絡めて中断しよう。

灼焔徘徊者 
敵アイコン_灼焔徘徊者.webp
弱点：属性_氷.webp属性_雷.webp属性_虚数.webp
靭性100
※炎耐性・燃焼抵抗


1ターン目:単体攻撃＆燃焼付与
2ターン目:拡散攻撃。燃焼状態の敵を優先的にターゲットする。
3ターン目:自身に「狂熱」付与(攻撃力+20％、速度+100)(永続)
燃焼状態のキャラに攻撃した時、与ダメージアップバフ+6％(累積、最大5層)を得る。

「狂熱」付与時
奇数ターン目:全体攻撃＆燃焼状態のキャラに追加ダメージ
偶数ターン目:単体攻撃＆燃焼付与

かなり珍しく2回行動しない精鋭。かなり強力な3ターン目の「狂熱」バフを含む自前の火力上昇バフを2種所持している。
1ターン目の燃焼付与をトリガーに火力が上がり、3ターン目の速度上昇で手数が増える。
こちらの燃焼デバフを解除して、3ターン目の敵のバフを解除できれば完璧。
3ターン目のバフ自体は攻撃力+20%＆速度+100とかなり強力なので、ペラや羅刹を持ち込みたい。忘却の庭で出てくる際は、ターン数制限的にも全体攻撃が来る前に倒すくらいのパーティ火力を目指したいところ。


靭性120
1ターン目:自身に「狂熱」付与(攻撃力+20％、速度+100)(永続)
2ターン目:全体攻撃＆燃焼付与＆燃焼状態のキャラに追加ダメージ
3ターン目:チャージ
4ターン目:全体攻撃＆味方の燃焼を爆発させて解除(燃焼状態のキャラがいない場合、拡散攻撃)
5ターン目:単体攻撃＆燃焼付与(2ターン目の行動に戻る)
燃焼状態のキャラに攻撃した時、与ダメージアップバフ+6％(累積、最大5層)を得る。

「狂熱」状態の時に使用するチャージ行動から放つ、全体攻撃をしつつ燃焼状態の味方を基準に拡散ダメージを与える大技が追加。仮に全員が燃焼状態の時に発動を許すと甚大な被害を被るので、迅速に弱点撃破するか燃焼を解除しておくべし。どのバフも、ペラとか羅刹のスキルで解除可能になっているのでおすすめ。

ストーム 
敵アイコン_ストーム.webp
弱点:属性_炎.webp属性_氷.webp属性_虚数.webp
靭性100
※風耐性


1ターン目:拡散攻撃＆風化付与→風化状態になっているキャラクターをロックオン
2ターン目:風化状態になっているキャラ全てに攻撃
3ターン目:単体攻撃＆風化付与→単体攻撃＆風化付与
風化を付与されているキャラクターに攻撃した時、自身の攻撃力＋8%(5層まで累積)

見た目もモーションも「ヴォイドレンジャー・蹂躙」のコンパチ。
1ターン目の拡散攻撃で複数人に風化を付与し2ターン目に複数人に攻撃する流れでHPが減りやすいので、ヘイトの高い存護キャラはパーティの端に置くこと。拡散攻撃が端の存護に飛べば風化を受けるキャラもロックオンされるキャラも2人で済む。
ロックオンされているキャラ全員の風化が解除されている場合、2ターン目の攻撃は失敗する。複数人のデバフを同時に解除できるフォフォやリンクスなら被弾を抑えやすい。風化は2ターンしか継続しないので、高速キャラで大技発動前に切らすのもアリ。


靭性120
奇数ターン:拡散攻撃＆風化付与→風化状態になっているキャラクターをロックオン
偶数ターン:風化状態になっているキャラ全てに攻撃→「風の造物(弱点:属性_炎.webp属性_雷.webp)」を4体召喚
風化状態のキャラクターに攻撃した時、自身の攻撃力＋8％(10層まで累積、弱点撃破で解除)。
風の造物の行動は毎ターン単体攻撃&風化付与

こちらに風化デバフ(3ターン)を付与しつつそれを起点に強攻撃をしてくる。
本体の拡散攻撃に加えて造物による攻撃もあるので風化付与の手数が多くなっている。
効果抵抗の高いキャラで抵抗するか、こまめなデバフ解除ができると被弾を抑えやすい。
祝福などによって高速で動くか再行動を絡めることで味方のターン消費を速くすると、風化の継続ターン切れで強攻撃を避けることも可能。

シルバーメイン・尉官 
敵アイコン_シルバーメイン・尉官.webp 敵アイコン_シルバーメイン・近衛.webp
弱点:属性_物理.webp属性_氷.webp属性_量子.webp
靭性80


1ターン目:単体攻撃
2ターン目:「シルバーメイン・近衛(弱点:属性_風.webp属性_量子.webp)」を2体召喚→自身にカウンターを1回付与
3ターン目:高威力単体攻撃(カウンター状態中に攻撃を受けると、即座に行動して攻撃発動)

召喚とカウンターによって手数の多い精鋭。代わりに珍しく1回行動しかしないターンがある。
召喚される敵も含めて単体攻撃しかしない為、ヘイト操作+単体回復を組み合わせることで大きく被害を減らせる。カウンターは1回だけなので、存護など防御力の高いキャラでカウンターを消費させるのも有効。
景元やトパーズ＆カブなど召喚物による追加攻撃ではカウンターが発生しない。


靭性120
奇数ターン:単体攻撃→高威力単体攻撃
偶数ターン:「シルバーメイン・近衛(弱点:属性_風.webp属性_量子.webp)」または「シルバーメイン・狙撃手(弱点:属性_物理.webp属性_氷.webp)」を2体ずつ召喚→自身にカウンターを1回付与
召喚したシルバーメインが場に存在している場合:高威力単体攻撃→自身以外のシルバーメインの攻撃力アップ(1ターン)、かつ全員の行動値を0にする→自身にカウンターを1回付与
カウンターとして高威力単体攻撃を行う。
カウンターを行った際、自身にカウンターを1回付与

無限カウンター編。
2ターン目に召喚するシルバーメインを全て倒さない限りこちらの攻撃に対してひたすらカウンターを行う。2回行動にもなっているので、結果として火力が激増している。
基本的には運命の反響などを含む全体攻撃で取り巻きを一掃してから攻めるのが正攻法。その他ではクラーラや刃ならカウンターが嬉しく一般兵の弱点も突ける。

自動機兵・グリズリー 
敵アイコン_自動機兵・グリズリー.webp 敵アイコン_自動機兵・パウーク.webp
弱点：属性_炎.webp属性_氷.webp属性_雷.webp
靭性140


1ターン目:単体攻撃→「自動機兵・パウーク(弱点:属性_雷.webp属性_風.webp)」を2体召喚
2ターン目:全体に挑発付与(50％)→チャージバフを自身に付与(解除不可、次ターンの与ダメージ+50％)
3ターン目:高威力全体攻撃

雑魚敵を召喚する精鋭のチュートリアルにして、それよりも3ターン目の高威力全体攻撃が厄介な精鋭。
1ターン目で召喚されるパウークは3ターン目に自爆攻撃でこちらのHPを大きく減らしてくるが、逆にこちらが倒すと自爆によって敵全体にダメージを与えてくれる。
この自爆はダメージを与えてくれるだけでなく、炎ダメージなのでグリズリーの靭性も削ってくれる。「雑魚を召喚してくるが倒すとこちらに優位になる」ボスの先駆け。
グリズリーとパウークは両方雷弱点なので、雷属性アタッカーが最適。特に配布でもらえるセーバルは拡散攻撃で3体同時に攻撃してくれるのでおあつらえ向き。

3ターン目の全体攻撃の破壊力が凄まじく、敵のレベルとこちらの育成次第ではHP満タンから赤ゲージまで持ってかれることも十分起こる。忘却の庭想定ならそれまでに倒すのが理想。あるいはチャージ中に弱点撃破で中断することも可能(復帰ターンに再びチャージバフ付与はされる)。


靭性160
1ターン目:「自動機兵・パウーク(弱点:属性_雷.webp属性_風.webp)」と「自動機兵・ジューク(弱点:属性_雷.webp属性_風.webp属性_虚数.webp)」を2体ずつ召喚→チャージバフを自身に付与(解除不可、次ターンの与ダメージ+50%)
2ターン目:高威力全体攻撃→チャージバフを自身に付与(解除不可、次ターンの与ダメージ+50%)
3ターン目:高威力全体攻撃→全体に挑発付与(100％)
自動機兵が既に4体いる時、召喚の代わりに単体攻撃

パウークは通常と同じく自爆攻撃を使い、それより前に倒せれば敵にダメージを与える。ジュークは毎ターン単体攻撃&自身にバリア付与。
自バフの乗った高威力全体攻撃の頻度が上がっているのが脅威となる。全体バリアや頻度の高い回復などで耐久を確保したい。
召喚される雑魚も増えており、雷属性の範囲アタッカーが最も相性が良い。

自動機兵・ヴォルク 
敵アイコン_自動機兵・ヴォルク.webp
弱点：属性_氷.webp属性_雷.webp属性_虚数.webp
靭性100


奇数ターン:単体攻撃＆裂創付与→キャラ一人をロックオン＆自身の行動値を25%下げる。
偶数ターン:ロックオン先に高威力単体攻撃(10ヒット)＆ヒットごとに裂創を1層付与→単体攻撃＆裂創を1層付与。攻撃対象にバリアがある場合、この攻撃は発動されない

裂創による持続ダメージが特徴の精鋭。
全攻撃に裂創デバフが付いている為常にHPを減らされ続けながら戦うことになる。フォフォ以外はデバフ全解除を考える必要は無い。
特にロックオン先に飛んでくる多重裂創が痛く、出来れば存護で攻撃を吸いたいところ。

Ver1.0で登場したこともあり精鋭の中では靭性もHPも攻撃力も低めなので単体では怖くないが、それがちょうどいいのか忘却の庭では推奨属性的にジェパ―ドや「星核ハンター」サムといったボスのお供に付いてくることがそれなりに多い。
特にサムと組んだ際はサムの回復阻害に持続ダメージが組み合わさって一気に凶悪さが増す。星3を狙うならなるべくこちらをさっさと倒せるだけの火力を確保したいところ。


靭性120
1ターン目:単体攻撃＆裂創付与→キャラ二名をロックオン＆自身の行動値を25%下げる。
2,3ターン目:ロックオン先に高威力単体攻撃(10ヒット)＆ヒットごとに裂創を1層付与→単体攻撃＆裂創を1層付与。攻撃対象にバリアがある場合、この攻撃は発動されない

ロックオン対象が2名に増えている。
バリアが無いとその分追加行動も増えるので、
バリア要員がいないなら猛攻に耐え切れる耐久力は必須となる。

薬王秘伝・鍛錬者 
敵アイコン_薬王秘伝・鍛錬者.webp 敵アイコン_魔陰の身・兵卒.webp
弱点:属性_氷.webp属性_風.webp属性_虚数.webp
靭性120
※雷耐性


1ターン目:単体攻撃→自身の最大HPの10％を消費し、「魔陰の身・兵卒(弱点:属性_炎.webp属性_氷.webp属性_量子.webp)」を2体召喚し、自身に「命中回復」を付与
2ターン目:単体攻撃→高威力単体攻撃(8ヒット)
3ターン目:単体攻撃→拡散攻撃
自身に「命中回復」が付与されている時、攻撃が1ヒットするごとにHPを2.5％回復する
「魔陰の身・兵卒」の「復活」が全て解除されている場合、自身の「命中回復」を解除する

バフの解除か素早い雑魚処理能力が求められる精鋭。
肝は1ターン目の召喚。ここで召喚される「魔陰の身・兵卒」は「復活」バフにより倒しても一度だけHP半分で蘇る厄介な能力を持っているのだが、この復活バフが残っている間鍛錬者本人には「命中回復」バフが付与される。
これは「攻撃してダメージを与えた時自身のHPを回復する」バフで、回復量は1ヒットごとに固定値。2ターン目の高威力単体攻撃は8ヒットするため、せっかく削ったHPを一瞬で回復されてしまう。

一度バフを解除すれば再度兵卒を召喚するまで再び命中回復バフが付くことは無いので、対処法は全体攻撃などで兵卒を一度倒し切り復活バフを消費させるか、命中回復バフを直接解除すること。
鍛錬者と兵卒両方の弱点を突きつつ戦闘スキルでバフを解除できるペラと、必殺技で兵卒の復活バフも含めてまとめて解除できる羅刹が一番わかりやすい。
アタッカーでの兵卒処理も有効だが、この兵卒の召喚先は恐らくランダムなため、他の精鋭と一緒に出てくるパターンだとまとめて倒すには拡散では無く全体攻撃が必要になる事が多い。


靭性120
1ターン目:単体攻撃→自身の最大HPの15％を消費し、「魔陰の身・兵卒(弱点:属性_炎.webp属性_氷.webp属性_量子.webp)」2体と「薬王秘伝・内丹士(弱点:属性_物理.webp属性_虚数.webp)」2体を召喚する。自身に「命中回復」を付与
2ターン目:高威力単体攻撃→拡散攻撃
3ターン目:単体攻撃→高威力単体攻撃

速度が上昇しており、「命中回復」バフを所持している間のHP回復が3%に上がっている。
被ダメージが大きく増えることになるので、不安なら何かしら耐久系祝福を取っておくこと。

金人・門番 
敵アイコン_金人門番.webp 敵アイコン_入魔機巧・灯火龍魚.webp
弱点:属性_雷.webp属性_風.webp属性_量子.webp
靭性100
※虚数耐性


懲戒度100未満の場合:全体攻撃＆虚弱付与＆懲戒度を33％(最大値の1/3)溜める
懲戒度100になった場合:即座に行動値を0にし、2ターンの間「懲罰モード」に移行し、「入魔機巧・灯火龍魚」を2体召喚する。また、その間の自身の速度＋30。
懲罰モードの場合:単体攻撃→高威力単体攻撃＆高確率禁錮付与

戦闘スキルか必殺技で攻撃するか門番自身の攻撃によって1/3溜まる「懲戒度」がネック。これのおかげで普通のパーティだとあっという間に懲戒度が溜まり、強化形態となる「懲罰モード」に移行する。攻撃以外のスキル・必殺技は判定に含まれず、スキルによる通常攻撃の強化も対象外。
懲罰モードでは速度が上昇し、弱点保護がかかり、禁錮付きの強力な単体攻撃を繰り出してくる。特に召喚によって被弾が増えることもあり禁錮付与でヒーラーが止められると致命的で、弱点破壊などで強制的に中断させることも出来ない為懲罰モード中は常に事故死に怯えながら戦うことになる。
金魚は毎ターン防御デバフ(-30％)付きの全体攻撃を繰り返してくる。この防御デバフが重ねがけされると非常に脆弱になる上、金魚を倒すと逆に敵全体にダメージと防御デバフが付与されるためなるべく早めに処理しておきたい。

懲戒度が溜まる条件が「戦闘スキルか必殺技で攻撃する、または金人門番にターンが回ってくる」なのがキーポイントで、通常攻撃や追加攻撃で攻撃する分には懲戒度が溜まらない。その為通常攻撃を主力とするアグライア、刃、青雀を使い、加速や遅延を駆使してなるべく金人門番にターンが回ってこないようにすることが一つの回答となる。丹恒・飲月は虚数属性で攻撃が通りづらいが、取り巻きの金魚の処理に便利なので採用する価値はある。
あるいは通常攻撃等の手数で懲戒度100未満のうちに靱性を削りきり、撃破中にスキル、必殺技を叩き込むのも有効。ただし弱点撃破しても懲戒度が0になったりはしない為、弱点撃破からの復帰を許すとすぐに懲罰モードになることが多い。
追加攻撃の方は弱点が合う飛霄、モゼ、サフェルなど。追加攻撃のトリガーに戦闘スキルを必要とするキャラは調整が必要だが、素早く靭性を削れるなら活躍が期待できる。
また基本的には懲罰モードになると敵の即時行動によってすぐさま禁錮付き攻撃を受けることになるが、懲戒度を66%まで貯めておく→敵ターン中に100%&懲罰モード移行となるようにすると、即時行動をキャンセルできる。強攻撃を受ける機会が減るため、高難度コンテンツなどではこの懲戒度調整をするのは有力。

耐久面ではなるべくヒーラーキャラには効果抵抗を積み、割り込み回復ができるようにEPを溜めておくのが無難な対処法となる。羅刹は高威力攻撃で味方のHPが50%以下になる→オート回復しつつ禁錮を解除してくれることが多い。


靭性100
「懲罰モード・慎刑」に入ると速度＋75%、同時に3キャラをロックオンする。本来通常攻撃→禁錮攻撃の順だったのが通常攻撃が無くなってロックオン先に禁錮攻撃のみ行う。
強化状態が3ターンに伸びているので、3人禁錮される可能性があり事故率は上がったが、同じキャラに2回禁錮攻撃は飛んでこなくなっている。

豊穣の霊獣・長右 
敵アイコン_豊穣の霊獣・長右.webp
弱点:属性_炎.webp属性_氷.webp属性_風.webp
靭性120


1ターン目:自身に「元気」を3つ付与
2~4ターン目:自身に与ダメージアップ(累積)を付与→「元気」を1つ消費し、ターゲッティングされているキャラに単体攻撃
以上の4ターンのサイクルを繰り返す。弱点撃破が挟まってもサイクルは変わらない。
自身に「元気」が無くなった時、与ダメージバフは解除される。
自身に「元気」がある時、戦闘スキルを使用したキャラを自動的にターゲッティングする。

見た目通りのパワータイプでありながら、こちらの行動を縛ってくる要素も持つ剛柔合わさったボス。
言ってしまえば4ターンに3回単体攻撃をするだけなのだが、「戦闘スキルを使ったキャラをターゲットする」という性質から防御系ステータスの低いアタッカーが狙われやすく、特に敵のステータスが高い忘却の庭後半では与ダメバフの乗った一撃でHPを7~8割吹っ飛ばされることもザラ。
更にゴリラの見た目からは想像しづらいが速度が相当早く、短いスパンで超火力を3回叩き込んでくる。ヒーラーの行動の間に2回殴られるのは覚悟したい。

基本的には左上のタイムラインで行動順を見つつ、SPを使うキャラを選び同じキャラが2度続けて殴られるのを防ぐか回復を挟むことになる。
速度が早いおかげで、逆に同じキャラが2回連続で殴られること自体は避けやすい。上手いこと殴られるキャラをコントロールすること。
与ダメージバフは解除可能なのでペラや羅刹で被害を抑えることが可能。その他では開拓者-存護の挑発でターゲッティングを無視して攻撃を誘導できるが、如何せん効果時間が1ターンなのであまり有効とは言えない。


靭性120
1ターン目:全体攻撃→ロックオン
2ターン目:単体攻撃→全体攻撃

単体攻撃よりは威力の低い全体攻撃が追加され、「元気」の仕様も変更。
誰かをロックオンしている時に戦闘スキルを発動するとそのキャラにターゲットが移り、「元気」を1層獲得する(最大3層)。
そして単体攻撃の際に全ての元気を消費し、与ダメージを増加させる。
なぜか追加された全体攻撃が符玄と相性悪い。
通常個体と違って戦闘スキルを使えば使うほど火力は上がるので、スキルの使用はより慎重にする必要がある。
弱点撃破すれば元気は解除可能。

承露天人 
敵アイコン_承露天人.webp
弱点:属性_物理.webp属性_氷.webp属性_雷.webp
靭性140
※風耐性


1ターン目:単体攻撃＆風化付与→拡散攻撃＆風化付与
2ターン目:5回のバウンド攻撃＆風化付与→チャージ
3ターン目:全体に「噬命」デバフ(最大HP減少、最大HPの30％)付与→単体攻撃＆風化付与

風化と最大HP減少の2つのデバフによってこちらのHPを削ることに特化している。
単体だと火力不足気味であまり怖い敵では無いが、忘却の庭などで他の精鋭と一緒に出てくると面倒なタイプ。
デバフの全解除はフォフォや霊砂といった範囲が広く頻度の高い豊穣キャラでなければ厳しいので、デバフは受け入れHPを高めに保ちたい。その他ではリンクスならば最大HP減少に合わせて必殺技を撃つことで、削れたHPを戻しつつ最大HP減少デバフを消すことが出来る。


靭性140
1ターン目:全体に「噬命」デバフ(最大HP減少、最大HPの20％)付与→拡散攻撃＆風化付与
2ターン目:単体攻撃＆風化付与→拡散攻撃＆風化付与
3ターン目:5回のバウンド攻撃＆風化付与→単体攻撃＆風化付与
攻撃した時攻撃対象が「噬命」を持っている場合、その効果量を上昇させる(最大50％)。

「噬命」状態のターゲットを攻撃する時、その攻撃のダメージは「噬命」によって減らされた分の最大HPに転換し、「噬命」の継続時間をリセットする。「噬命」は最大で 50%で、デバフ解除がないとHP半分で戦うことになる。

金人・勾魂 
敵アイコン_金人・勾魂.webp
弱点：属性_物理.webp属性_雷.webp属性_虚数.webp
靭性100


奇数ターン目:単体攻撃→単体攻撃＆「震とう」付与
偶数ターン目:単体攻撃＆「震とう」付与→全体攻撃＆確率で「震とう」付与
こちらの戦闘キャラに「強烈震とう」が付与された場合、そのキャラをロックオンし、次のターンは本来の行動の代わりに「天墜(単体強攻撃、「強烈震とう」解除)」が発動する。攻撃対象の「強烈震とう」が解除されている場合、天墜の威力は減少する

「震とう」デバフが付与されているキャラが攻撃を受けると、それが解除される代わりに行動不能状態の一つである「強烈震とう」デバフに変化する。これを駆使しこちらの行動を妨害することに重点を置いた厄介な精鋭。単独でもそれなりに面倒だが、同じく「震とう」デバフを使用する幽府武弁や範囲攻撃に優れる敵などと一緒に出てこられると一度に複数人行動不能にさせられて大損害を受けることがある。
特に偶数ターンでは単体攻撃に伴う「震とう」付与→全体攻撃で必ず1人は行動不能になってしまう。全体攻撃が後ろの行動なので、割り込みで必殺技を撃ち弱点撃破などで行動をキャンセルできると一気に楽になる。
重要なのはデバフ解除ということで羅刹やフォフォなどのデバフ解除が得意な耐久役やブローニャのようなデバフ解除役がいると回しやすい他、アベンチュリンなどで効果抵抗を盛ることで「震とう」自体に抵抗すれば快適に戦える。
確率とは言え被弾と同時に自身のデバフを解除できるクラーラも「強烈震とう」でカウンターを止められることを加味しても相性が良い。


靭性120
奇数ターン目:単体攻撃＆「震とう」付与→「幽府武弁(弱点:属性_物理.webp属性_氷.webp属性_風.webp)」を2体召喚
偶数ターン目:単体攻撃＆「震とう」付与→全体攻撃＆確率で「震とう」付与
フィールドにすでに武弁が2体いる場合、召喚行動の代わりに単体攻撃を発動する。
こちらの戦闘キャラに「強烈震とう」が付与された場合、そのキャラをロックオンし、次のターンは本来の行動の代わりに「天墜(単体強攻撃、「強烈震とう」解除)」が発動する。攻撃対象の「強烈震とう」が解除されている場合、天墜の威力は減少する

バグ精鋭の仕様上他の精鋭と出てくることがなく「震とう」が付与されたキャラを他の敵に攻撃させて強烈震とうにするのが難しいからか、自分で他の雑魚を呼ぶようになった。そんなことしなくていいから
幽府武弁も毎行動震とう付与を行うため、効果抵抗が薄いと複数人が強烈震とう状態になりグダグダになる。
祝福で強化された火力でさっさと雑魚処理をするか、耐久系祝福をとって耐えるのがわかりやすい。

ベテラン社員・チームリーダー 
敵アイコン_ベテラン社員・チームリーダー.webp 敵アイコン_平社員・外勤.webp 敵アイコン_平社員・警備.webp
弱点:属性_炎.webp属性_氷.webp属性_虚数.webp
靭性120


1ターン目:単体攻撃→「平社員・外勤(弱点:属性_炎.webp属性_氷.webp)」と「平社員・警備(弱点:属性_物理.webp属性_炎.webp属性_氷.webp)」をランダムに3体召喚、「KPI(与ダメージ+50％、最大3層、自身の攻撃後に全て削除)」を全てのカンパニー社員に1層付与
2ターン目:「KPI」を全て回収→チャージ
3ターン目:全体攻撃→「平社員・外勤(弱点:属性_炎.webp属性_氷.webp)」と「平社員・警備(弱点:属性_物理.webp属性_炎.webp属性_氷.webp)」をランダムに3体召喚、「KPI(与ダメージ+50％、最大3層、自身の攻撃後に全て削除)」を全てのカンパニー社員に1層付与
4ターン目:平社員の「KPI」を全て回収→単体強攻撃
「KPI」を持つエネミーが弱点撃破、もしくはキャラに倒された場合、そのキャラに同数の「KPI」を付与する。
自身が弱点撃破から復帰した場合、1ターン目の行動に戻る。

人海戦術に優れ、更にそれを利用し自身の火力も確保する精鋭。
2ターンに一度3体の雑魚を召喚するのはVer.2.1現在の精鋭の中では断トツの召喚数。そこまで無視できるほど弱いわけでも無く、単純に被ダメージが嵩む。

独自のギミックとして「KPI」が存在する。これはチームリーダーと社員が攻撃するたびにそれぞれ自身に1層付与する累積バフで、攻撃するたびに消えるが1層で与ダメージ+50％とかなり数値が高い。
山場は3ターン目。直前のターンに他の社員からKPIを全て回収しており、最大+150％の与ダメバフを乗せた全体攻撃が降ってきてHPを吹っ飛ばされる。
このKPIは弱点撃破か倒すことでこちらが奪うことができ、回収前に雑魚を弱点撃破したり、回収後にチームリーダーを弱点撃破することで、敵のバフを阻害しこちらの火力を上げられる。KPIはバフなのでペラスキルなどでも解除できるが、その場合味方のバフは得られない。
アタッカーの戦闘スキルで弱点破壊しKPIを確保→与ダメバフ3層の乗った必殺技を叩き込んで倒す、とできれば理想的。

弱点的にも敵の数的にもヘルタや姫子が戦いやすい数少ない精鋭となる。もちろんチームリーダーを殴る為の単体アタッカーも用意したい。
その他同組織の上司にあたるアベンチュリンは被弾が多く「ブラインドベット」を溜めやすい虚数属性、トパーズ＆カブは追加攻撃により弱点撃破を取りやすい炎属性と相性が良い。

ちなみにKPIは「Key Performance Indicator」、重要業績評価指標。造語では無くちゃんとビジネス用語。アベンチュリンの攻撃で撃破した時に獲得できるアチーブメントは「業績面談」。


靭性120
1ターン目:単体攻撃→「平社員・外勤(弱点:属性_炎.webp属性_氷.webp)」と「平社員・警備(弱点:属性_物理.webp属性_炎.webp属性_氷.webp)」を4体まで召喚し、平社員全員に「KPI」1層付与
2ターン目:「平社員・外勤(弱点:属性_炎.webp属性_氷.webp)」と「平社員・警備(弱点:属性_物理.webp属性_炎.webp属性_氷.webp)」を4体まで召喚し、平社員全員に「KPI」1層付与→単体攻撃
3ターン目:平社員の「KPI」を全て回収→チャージ
4ターン目:全体攻撃→「平社員・外勤(弱点:属性_炎.webp属性_氷.webp)」と「平社員・警備(弱点:属性_物理.webp属性_炎.webp属性_氷.webp)」を4体まで召喚し、平社員全員に「KPI」1層付与

平社員・外勤(弱点:属性_炎.webp属性_氷.webp):単体攻撃&攻撃するたび「KPI」獲得
平社員・警備(弱点:属性_物理.webp属性_炎.webp属性_氷.webp):拡散攻撃&攻撃するたび「KPI」獲得
「KPI」: 与ダメージ+50％、最大3層、自身の攻撃後に全て削除。KPIを持つエネミーが弱点撃破、もしくはキャラに倒された場合、そのキャラに同数のKPIを付与する。
※召喚する時に社員が4体いる場合、無能と見做した社員(KPIがない、弱点撃破されている、HP割合が低いなど)一名を強制的に排除して再召喚する。

召喚の頻度が高く、ほぼフィールド上に敵が5体いる状態で戦うことになる。手数が多いだけでなく、KPIの乗った攻撃は威力も高い。
特にチャージ後の全体攻撃にはバフを乗せないように気をつけたい。
炎か氷属性のアタッカーでKPIを奪いながら攻めると良いだろう。姫子やマダム・ヘルタがおすすめ。

ナイトメア劇団・スウィート・ゴリラ 
敵アイコン_ナイトメア劇団・スウィート・ゴリラ.webp 敵アイコン_ナイトメア劇団・ソーダドッグ.webp
弱点:属性_物理.webp属性_炎.webp属性_虚数.webp
靭性100


1ターン目:単体攻撃→「ナイトメア劇団・ソーダドッグ(弱点:属性_物理.webp属性_雷.webp属性_風.webp)」を両隣に2体召喚
2ターン目:単体攻撃→チャージ&自身に弱点保護
3ターン目:4回のバウンド攻撃

バリア付与と雑魚処理が重要になる精鋭。
行動自体はそこまで厄介では無いが、スウィートゴリラの攻撃がバリアを持っているキャラにヒットした場合に、その攻撃を反射しスウィートゴリラ自身にダメージと防御ダウンを与えることが出来る。
これを活かし事前にバリアを張っておくことで、敵が動くたびに反射で勝手にHPが減っていく。
また横に呼ばれるソーダドッグは倒すと両隣の敵に加速バフと裂創デバフを付与してくれる。裂創は最大HPからの割合ダメージなので、ゴリラの速度が上がることで持続ダメージを受ける回数も増えこれもHPが勝手に減っていく。
ソーダドッグは基本的にスウィートゴリラの横に召喚されるので、スウィートゴリラのターンで数えて3ターン以内にソーダドッグを倒せなかった場合、それより前に召喚されたソーダドッグは外側に追いやられ、倒してもゴリラに裂創が入らなくなる点に注意。また他の精鋭やボスと並んでいる場合はポップ場所が変動する場合がある。

厄介なのはその体力で、おそらくはこのバリアでの反射ギミックと裂創を前提としている為かやたらとHPが高い(忘却の庭初登場のシーズン9では同難易度に登場した「星核ハンター・カフカ」と同程度)。
安定した全体バリアを張れるアベンチュリンやジェパードがいると楽になる。
弱点保護も地味にいやらしく、ゴリ押ししようとすると時間を取られがち。
逆に言うとギミックさえ対処できれば裂創と反射だけでもかなりの勢いでHPを減らせる為、手持ちと同時に出てくる敵次第ではゴリラではなくソーダドッグの弱点を突くようにするとむしろ楽になる。特にソーダドッグを複数倒した後にカフカやルカで複数付与された裂創を起爆するとすごい勢いでHPが吹っ飛ぶ。


靭性120
1ターン目:単体攻撃→「ナイトメア劇団・ソーダドッグ(弱点:属性_物理.webp属性_雷.webp属性_風.webp)」を2体召喚
2ターン目:単体攻撃→チャージ&自身に弱点保護(1ターン)
3ターン目:4回のバウンド攻撃
4ターン目:チャージ&自身に弱点保護(1ターン)
5ターン目:バウンド攻撃

基本行動は同じ。
バウンド攻撃の火力は下がったが、バリアを持っていない味方を攻撃時に凍結付与を持っている。
バリアさえあれば反射ダメージ&防御ダウンで反撃できるので、バリアキャラを入れて攻略しよう。

ナイトメア劇団・エクセスウェルダン 
敵アイコン_ナイトメア劇団・エクセスウェルダン.webp
弱点:属性_炎.webp属性_雷.webp属性_風.webp
靭性160


「弱火」状態
1ターン目:単体攻撃→拡散攻撃
2ターン目:拡散攻撃→単体攻撃
「強火」状態
高威力全体攻撃を行い、「弱火」状態に戻る
すべての攻撃に確率で減速付与効果が付加される
ダメージ判定を6回受けた時、行動値を初期値に戻し、「強火」状態に移行する
「強火」状態でダメージ判定を6回受けた時、自身を含む敵全体に炎属性ダメージを与え、防御力ダウン。「弱火」状態に戻る
「強火」状態で弱点撃破された場合、「弱火」状態に戻る

ダメージの発生回数が重要になる、パーティ選出次第で難易度が大きく変わる精鋭。
ダメージが与えられるたびに「コンロ」のスタックが溜まり、6溜まると即座に行動し「強火」状態に移行、スタックが0に戻る。この行動は差し込み行動であり、行動順に影響はない。「強火」状態でエクセスウェルダンのターンが回ってくると味方全体に大ダメージを与える「爆裂炒め」を放ち、「弱火」スタック0に戻る。「爆裂炒め」はターンが回ってくる前にもう一度コンロのスタックを6まで再度溜め「厨房事故」を起こすか、弱点撃破することで阻止可能。状態にかかわらず、弱点撃破するとスタックゲージが消滅し、復活すると「弱火」スタック0にリセットされる。

「強火」状態の時に6スタック溜まった場合、「厨房事故」を起こしてエクセスウェルダン自身を含む敵全体に大ダメージを与える。エクセスウェルダン自身のHPを30%失う大ダメージなので、積極的に狙っていきたい。このギミックを活かす前提なのか、他の精鋭よりもHPが高め。

コンロのスタックの溜まり方は少し特殊で、攻撃を受けるか持続ダメージを受けるたびに1溜まる。
通常の攻撃はhit数に関わらず一度の攻撃判定で1だが、持続ダメージはスタック溜めがしやすく、敵ターンやカフカの起爆で複数持続ダメージが発生するとその数だけスタックが溜まる。
このためカフカやブラックスワンを中心とした持続ダメージパーティだと非常に戦いやすい。属性も炎・雷・風と露骨に持続ダメージを意識している。ただし「強火」状態で弱点撃破すると「厨房事故」を起こせなくなってしまう点は注意。どうしてもスタックが溜められない時は緊急避難として利用できるが、なるべく撃破は「弱火」状態を狙い、「強火」時はスタックを溜めて「厨房事故」を起こすことを優先したい。

なお、「弱火」状態では2回行動なのだが、1回目の行動が終わった直後に割り込み攻撃でスタックを6にした場合、本来行う攻撃と強火移行アクションをキャンセルし、即座に高威力攻撃を繰り出してくる点には注意。また行動順に影響がないため、エクセスウェルダンの行動順が近ければそれだけスタックを溜めるのが難しくなる。「強火」にするのはエクセスウェルダンの行動が終わった直後が望ましい。

またオートにすると必殺技を溜まり次第撃つ仕様上、爆裂炒めを連発されピンチになりかねない（取り巻きにMr.円幕がいれば尚更）。基本的には手動でプレイした方が良いだろう。オートにしたければ、上述のように持続ダメージに特化したパーティにするか、ホタルなど靱性削りに優れたキャラクターを入れ、爆裂炒めに移行する前に確実に撃破できる編成にすると良い。


靭性240

「弱火」状態
1ターン目:単体攻撃→拡散攻撃
2ターン目:拡散攻撃→単体攻撃
「強火」状態
毎ターン:高威力全体攻撃
すべての攻撃に確率で減速付与効果が付加される
ダメージ判定を4回受けた時、行動値を初期値に戻し、「強火」状態に移行する。さらに速度+50%
「強火」状態でダメージ判定を12回受けた時、自身を含む敵全体に炎属性ダメージを与え、防御力ダウン。「弱火」状態に戻る
「強火」状態で弱点撃破された場合、「弱火」状態に戻る

仕様は通常とほぼ同じ。ただし「強火」状態に移行しやすくなり、「強火」状態を解除するために必要な判定が12回と増えている。
また、「強火」状態に移行するとスタックを溜めきるか弱点撃破するまで毎ターン高威力全体攻撃をし続ける。スタックを素早く溜めることで敵の自爆を誘発しつつ倒そう。
通常と同様にカフカ等を中心とした持続ダメージ編成が非常に相性が良い。

記憶域ミーム「怒りの抜け殻」 
敵アイコン_記憶域ミーム「怒りの抜け殻」.webp
弱点:属性_雷.webp属性_量子.webp属性_虚数.webp
靭性120


1ターン目:単体攻撃、自身に「怒りの炎」を1層付与→多段攻撃
2ターン目:全体攻撃、自身に「怒りの炎」を1層付与→多段攻撃
3ターン目:自身に「怒りの炎」を3層付与→多段攻撃
弱点撃破された時、自身の「怒りの炎」を全て消し、1ターン目の行動に戻る。
多段攻撃のヒット数は3+「怒りの炎」の層数となる。「怒りの炎」は最大5層。
弱点撃破されていない時、被ダメージが減る。弱点撃破された時、行動遅延が長くなり、弱点撃破されている間は被ダメージが増える。

ターンが進むと強くなる精鋭。加えて防御能力も持っている。

火力源はヒット数が増えていく多段攻撃。3ターン目にヒット数が最大値になる。
2ターン目の全体→多段、3ターン目以降の8ヒット攻撃でHPが減りやすい他、多段攻撃の常として一人に集中すると落ちやすい。

またVer.2.0で登場した雑魚敵の「記憶域ミーム「砕け散った心」」と同じく、靭性が残っている時限定で被ダメ-60%。
靭性が他の精鋭と比べて硬めなので弱点撃破には苦労するが、弱点撃破時に行動遅延量が＋75%になる能力も併せ持っている為殴れる時間は長めに取れる。
弱点撃破効率バフを持つルアン・メェイ+弱点属性のアタッカーがいると効率よく撃破に持っていける。

「怒りの炎」が弱点撃破で層数リセットされることも合わせ、確実に弱点を付ける編成で挑みたい。ラウンド制限のあるコンテンツなら一度の弱点撃破で倒し切りたいところ。


靭性120
1ターン目:全体攻撃、自身に「骨を灼く炎」を1層付与→拡散バウンド攻撃
2ターン目:自身に「骨を灼く炎」を3層付与→拡散バウンド攻撃

バウンド攻撃が拡散するようになり、火力増強。また、「骨を灼く炎」の上限は10層になっており、最大になると13回のバウンド攻撃になるので、弱点撃破がより重要になってくる。

「囚われの身の過去」 
敵アイコン_「囚われの身の過去」.webp
弱点:属性_炎.webp属性_雷.webp属性_虚数.webp
靭性100


1ターン目:単体攻撃→拡散攻撃
2ターン目:拡散攻撃→キャラ一人をロックオンし、自身に「使者の鎖」を付与
3ターン目:ロックオンしたキャラ全員に攻撃。このダメージはロックオンしたキャラ全員で分担される→単体攻撃
「使者の鎖」が付与されているとき、自身に攻撃したキャラをロックオンする。
弱点撃破された時、「使者の鎖」を解除する。

所謂「頭割り」が必要になる精鋭。
3ターン目にロックオン先に撃ってくる「籠の中の福音」のダメージは単体で耐えきるのは難しい大ダメージ。
2ターン目に「使者の鎖」が付与された後攻撃したキャラが追加でロックオンされるので、出来るだけ多人数でダメージを分担することがほぼ必須になる。
ある程度速度を盛っておき、使者の鎖の付与前にバフの付与などを完了しておこう。
4人でダメージ分担をしても結構痛く拡散攻撃の火力も高いので、きちんとHPを戻す体制も作っておくこと。


靭性100
1ターン目:「ナイトメア劇団・ソーダドッグ(弱点:属性_物理.webp属性_雷.webp属性_風.webp)」を2体召喚→キャラ一人をロックオンし、自身に「使者の鎖」を付与
2ターン目:ロックオンしたキャラ全員に攻撃。このダメージはロックオンしたキャラ全員で分担される→単体攻撃
3ターン目:拡散攻撃→単体攻撃
以降、ソーダドッグが2体いる時は1ターン目の召喚の代わりに拡散攻撃。
「使者の鎖」が付与されているとき、自身に攻撃したキャラをロックオンする。
弱点撃破された時、「使者の鎖」を解除する。

「籠の中の福音」のチャージ中に自身に攻撃力+30%を7層も付与する。攻撃するごとに1層減らせるので、ダメージ分担の為にも敵の攻撃前に複数のキャラで攻撃しておこう。

「宴に酔いしれる現在」 
敵アイコン_「宴に酔いしれる現在」.webp
弱点:属性_物理.webp属性_炎.webp属性_虚数.webp
靭性100


奇数ターン:全体に持続ダメージ1層付与→全体に持続ダメージ2層付与&自身に「溢れんばかりの幸福」を付与
偶数ターン:全体の持続ダメージを即座に触発させ（100%）、全ての持続ダメージ状態を解除→単体に持続ダメージ1層付与
弱点撃破された時、「溢れんばかりの幸福」を解除する。

持続ダメージ特化の精鋭。
普通の攻撃は一切なく、ひたすら2種の持続ダメージ付与を連発してくる。付与する持続ダメージは「宴の罪」と「宴荒らしの罪」。どちらも3層まで累積し、2ターン継続する。
効果抵抗が何よりも重要だが、持続ダメージ付与行動では「ブラインドベット」が溜められないのでアベンチュリンはそこまで相性が良くない。
ヒーラーの育成度が試される他、フォフォやリンクスがいればかなり楽になる。


靭性100
1ターン目:単体に持続ダメージ1層付与&防御力ダウン→全体に持続ダメージ2層付与&自身に「溢れんばかりの幸福」を付与
2ターン目:全体の持続ダメージを即座に触発（125%）→全体に持続ダメージ1層付与
3ターン目:単体に持続ダメージ1層付与&防御力ダウン(-30%)→単体に持続ダメージ1層付与&防御力ダウン

持続ダメージ状態の味方がいない時:2ターン目の「溢れんばかりの幸福」の代わりに単体に持続ダメージ1層付与&防御力ダウン(この行動がループする)
弱点撃破復帰1ターン目:全体に持続ダメージ1層付与→単体に持続ダメージ1層付与&防御力ダウン
弱点撃破された時、「溢れんばかりの幸福」を解除する。

累積していく持続ダメージが厄介な敵。触発されても持続ダメージが解除されなくなっている。
ほぼ全行動に持続ダメージ付与がついており頻度が高いうえに防御力ダウンデバフも使う。出来れば全体に効果抵抗を盛って対策したい。

「調律された未来」 
敵アイコン_「調律された未来」.webp
弱点:属性_物理.webp属性_炎.webp属性_雷.webp
靭性100


1ターン目:単体攻撃→単体に「異夢」を付与
2ターン目:単体強攻撃→自身に「聖なる夜」を付与
3ターン目:全体に「異夢」を付与→単体攻撃
弱点撃破された時、「聖なる夜」を解除し、1ターン目の行動に戻る。

行動不能デバフが厄介な精鋭。
異夢状態のキャラは行動不能となり被ダメージ大幅増(1.5倍)となる。ターンが回ってくるとHPを35%回復し、攻撃を受けると解除される。継続2ターン。
効果抵抗で弾ければベストだがアタッカーはそうも言ってられないので、ヒーラーなどデバフ解除持ちでケアしておきたい。
3ターン目の全体異夢付与が凶悪だが、弱点撃破で1ターン目の行動に戻る。他の敵よりも優先して靭性を削っておき、3ターン目開始までに弱点撃破する体制を整えておけば厄介な行動は飛んでこない。


靭性100
1ターン目:単体強攻撃→自身に「聖なる夜」を付与
2ターン目:全体に「異夢」を付与→単体攻撃
3ターン目:単体攻撃→単体に「異夢」を付与

「未来」自身の攻撃では異夢デバフが解除されなくなっている。そのままにしておくと、行動不能だけではなく、何回も被ダメージアップの乗った攻撃を受けることになり危険。
また、異夢状態の味方が多いほど「未来」の攻撃力がアップする(1人につき攻撃力+30%)。このバフはペラなどのスキルで解除不可。
弱点撃破でチャージを中断したり、効果抵抗の高いデバフ解除持ちキャラを連れて行きたい。

咆哮の棺 
敵アイコン_咆哮の棺.webp
弱点:属性_雷.webp属性_風.webp属性_虚数.webp
靭性120


通常時:単体攻撃→拡散攻撃
「月狂い」状態時
1ターン目:全体攻撃&「まとわりつく恐怖」付与
2ターン目:拡散攻撃&「まとわりつく恐怖」または「恐怖」時追加ダメージ
「月狂い」:敵が攻撃を行うたび、「嗜血」を1層付与。6層溜まった時、アクションバーにカウントダウンを追加し、「月狂い」状態に入る。月狂い状態時速度+30％、弱点撃破で解除される。

狼兵と共通する「月狂い」状態移行ギミックを持ち、「恐怖」系デバフを使う精鋭。
「月狂い」に必要な嗜血を-2層する。これは敵全体に有効で、同じく「月狂い」ギミックを持つ狼兵を連れて出てくる場合などは敵が「月狂い」状態に入るまでが早くなる。
「月狂い」になると速度アップして1回行動になり、「まとわりつく恐怖」デバフを使い始める。通常、この状態で3ターン行動した後に通常状態に戻る。
「まとわりつく恐怖」デバフは味方による解除不可（抵抗は可能）だが、デバフを受けた味方自身がデバフ付与者である敵を直接攻撃することで解除できる。デバフを受けるとキャラアイコンの上に赤い記号が表示される。
サポーターであっても2ターンの猶予の間に咆哮の棺に通常攻撃を1回行えば良いので解除は難しくない。行動制限系デバフを受けている場合やスキルしか使わないことの多いブローニャ、花火等は注意。
解除しない場合、2ターン後に「恐怖」デバフに変化し1ターン行動不能。こちらは解除可能デバフであり、例えばフォフォの厄払いがあるとターン始めに行動不能→即解除されるため通常通り行動できる。


靭性120
通常時:単体攻撃→拡散攻撃
「月狂い」状態時
1ターン目:全体攻撃→拡散攻撃
2ターン目:拡散攻撃&「まとわりつく恐怖」または「恐怖」時追加ダメージ→単体攻撃

「月狂い」:敵が攻撃を行うたび、「嗜血」を1層付与。6層溜まった時、アクションバーにカウントダウンを追加し、「月狂い」状態に入る。月狂い状態時速度+30％、弱点撃破で解除される。
「月狂い」に必要な嗜血を-3層する。これは敵全体に有効で、同じく「月狂い」ギミックを持つ狼兵を連れて出てくる場合などは敵が「月狂い」状態に入るまでが早くなる。

追加ダメージを与えられる拡散攻撃以外の全ての攻撃で「まつわりつく恐怖」を付与できる。

ハーモニーバナ師（バナ研） 
敵アイコン_ハーモニーバナ師（バナ研）.webp
弱点:属性_炎.webp属性_氷.webp属性_虚数.webp


奇想ジャングルのバナ研用の精鋭。

天罰の先兵 
敵アイコン_天罰の先兵.webp 敵アイコン_天罰の闘士.webp
弱点:属性_氷.webp属性_雷.webp属性_量子.webp
靭性160


1ターン目:左薙ぎ払い攻撃→「天罰の闘士」2体を召喚
2ターン目:右薙ぎ払い攻撃→チャージ
3ターン目:全体攻撃＆被ダメージアップ(+120%÷攻撃を受けた味方の数)付与。攻撃開始時「天罰の闘士」が残っているならそれを吸収し威力アップ。
弱点撃破からの復帰後、1ターン目の行動に戻る。
戦闘開始時「戦鎧」を6層保持。

Ver.3.Xにおける最初の精鋭で、シンプルな行動パターンと新要素を組み合わせている。
戦鎧はオンパロスの多くの敵に共通するギミック。保持している間は被ダメージ-10%、保持しているスタックを0にすると行動遅延(-10％)が入り、かつ0にする攻撃を放ったキャラのEPが回復する(15％)。したがってオンパロスの敵には攻撃回数の多いキャラや即時行動サポーターを編成するのが基本となる。
薙ぎ払い攻撃は対象が固定された3人同時攻撃。拡散攻撃と違い「ヘイトの高いキャラを端に置くことで攻撃を誘導し被ターゲットを減らす」対策が取れず、必ず3人がダメージをもらう。雲璃の確定挑発も無効になるので注意。

3ターン目の攻撃のダメージとデバフ量はパーティー全体で均等に配分される、新たに実装された「分担ダメージ」となる（実際の被弾量は防御力等に影響されるため均等ではない）。開拓者-記憶等HP持ち召喚物を出しておくと分母が増え被弾量を減らすことができる。
したがって大技はバリアを固めるか、召喚物で分担するか、取り巻きを倒すか、弱点撃破で阻止するかのいずれかあるいは組み合わせでしのぐことになる。編成に応じて戦略を組み立てていこう。


靭性160
1ターン目:左薙ぎ払い攻撃→右薙ぎ払い攻撃
2ターン目:「天罰の闘士」4体を召喚→チャージ
3ターン目:全体攻撃＆被ダメージアップ(+120%÷攻撃を受けた味方の数)付与。攻撃開始時「天罰の闘士」が残っているならそれを吸収し威力アップ。
戦闘開始時「戦鎧」を8層保持。保持している間は被ダメージ-20%。

1ターン目の行動が薙ぎ払い攻撃×2になっており、中央のキャラの被ダメージはかなり痛くなる。防御面を盛ったキャラやカウンターキャラを中央に置いておこう。
また召喚から大技発動までに猶予が無いためそこも危険。雑魚の数も増えているため全吸収を許すと一気にHPが消し飛ぶ。なるべく範囲アタッカーを当てたい。

サンライトグリフォン 
敵アイコン_サンライトグリフォン.webp 敵アイコン_メテオイーグル.webp
弱点:属性_物理.webp属性_量子.webp属性_虚数.webp
靭性160


1ターン目:単体攻撃→左薙ぎ払い攻撃&「エーグルの印」付与&「メテオイーグル(弱点:属性_風.webp属性_量子.webp属性_虚数.webp)」を4体まで召喚
2ターン目:単体攻撃→味方1名ロックオン
3ターン目:ロックオン先中心に拡散攻撃&「エーグルの印」付与

「エーグルの印」が二重に付与された時、炎ダメージを受け、EPが40減少する。
任意の味方が敵を倒すことで解除できる（倒した味方優先）。
「エーグルの印」に加えて「オロニクスの印」が同時に付与された時、最大HP25%分の確定ダメージを受け、EP減少、もつれデバフを受ける。
独自効果の印を2層付与された時にデバフを受けるのが特徴の精鋭。
印を付与する攻撃は左3名指定薙ぎ払い攻撃とロックオンから1ターン後の拡散攻撃であるため、どのキャラが狙われるかは事前に分かる。
同時出現する敵や召喚されたメテオイーグルを倒すことで印を解除できる。
メテオイーグルがランダムな敵単体を再行動させるバフ「吹き荒れる風」を持つため、連続行動されたくない点からも範囲攻撃などで速攻で倒したい。
印を付与された味方以外で敵を倒しても良いため、アタッカーはEP減少を受けづらい先頭側の編成位置に置く方が対処しやすいだろう。
特に、同時付与でさらに不利を受ける「オロニクスの印」を使うムーンライトペガサスと同時出現する場合は注意して解除したい。


靭性160
1ターン目:左薙ぎ払い攻撃&「焼却」付与&メテオイーグルを4体召喚→単体攻撃&「焼却」付与
2ターン目:左薙ぎ払い攻撃&「焼却」付与&メテオイーグルを4体召喚→チャージを行い、味方1人をロックオン
3ターン目:ロックオン対象をメインターゲットに拡散攻撃。「焼却」状態の味方には追加ダメージ。

焼却:炎属性持続ダメージデバフ。累積可能。

「エーグルの印」を使用しなくなり、代わりに持続ダメージデバフを付与してくるように。この持続ダメージデバフを受けていると大技の威力が増すので、適当なデバフ解除手段を用意しておくと戦いやすい。
通常個体同様メテオイーグルが付与する「吹き荒れる風」で連続行動してくる場合があるため、連続攻撃で倒されないようこちらのHPには常に気を配っておこう。

ムーンライトペガサス 
敵アイコン_ムーンライトペガサス.webp
弱点:属性_炎.webp属性_量子.webp属性_虚数.webp
靭性160


1ターン目:単体攻撃→味方2名ロックオン
2ターン目:ロックオン先に攻撃&「オロニクスの印」付与
3ターン目:単体攻撃→右薙ぎ払い攻撃&「オロニクスの印」付与

「オロニクスの印」が二重に付与された時、量子ダメージ&もつれデバフを受ける。
付与された味方が必殺技を発動することで解除できる。
「オロニクスの印」に加えて「エーグルの印」が同時に付与された時、最大HP25%分の確定ダメージを受け、EP減少、もつれデバフを受ける。
独自効果の印を2層付与された時にデバフを受けるのが特徴の精鋭。
印を付与する攻撃はロックオンから1ターン後の攻撃と右3名指定薙ぎ払い攻撃であるため、どのキャラが狙われるかは事前に分かる。
もつれで行動制限されないよう、印が1層付与されたタイミングで必殺技を使って解除しよう。
性質上、必殺技の回転率が良いキャラを先頭側の編成位置に置いておくと対処しやすい。
特に、同時付与でさらに不利を受ける「エーグルの印」を使うサンライトグリフォンと同時出現する場合は注意して解除したい。

暗黒の潮の魔獣 
敵アイコン_暗黒の潮の魔獣.webp
弱点:属性_物理.webp属性_風.webp属性_量子.webp
靭性160


1ターン目:単体攻撃→5回のバウンド攻撃
2ターン目以降:「侵蝕」を吸収→バウンド攻撃（スタックが貯まるまで繰り返す）

ダメージを受けると削ったHPの50％が「侵蝕」に変換され、敵に攻撃を行うと侵蝕された分のHPを回復できる。敵一体に攻撃が当たるごとに侵蝕の20％分回復。全体攻撃などで敵五体に当たると一気に全回復できる。
味方がHPを消費するとすべて「侵蝕」に変換される。「侵蝕」をHP回復で解除すると「新生」（次の攻撃の与ダメージ+50%）を得る。
味方の「侵蝕」を吸収するたびにスタックを貯め、3層になるとチャージ、その次の行動で全体攻撃&最大HPの20%を「侵蝕」に変換する。
暗黒の潮の造物に共通する「侵蝕」を使う精鋭。それ以外の行動はかなりシンプル。
「侵蝕」はダメージを受けるとHPバーの一部が赤くなり、敵を攻撃してその分を回復するか、直接HP回復することで解除できるギミック。
攻撃による回復は範囲攻撃の方が効率が良い程度で、通常通りの味方による回復でも解除してダメージアップを得られる。

バリアで攻撃を完全に防ぐか吸収より前にHP回復で侵蝕を解除すると、スタックを貯められず大技を使わない。
また、敵が侵蝕吸収に失敗すると1ターン防御力ダウン(-30%)デバフが付与され攻撃も通りやすくなる。
耐久枠がヒーラーならこまめな全体回復、バリアキャラなら攻撃を完全に防ぎダメージを受けないことで有利に戦える。

暗黒の潮の闘将 
敵アイコン_暗黒の潮の闘将.webp
弱点:属性_物理.webp属性_雷.webp属性_風.webp
靭性160


1ターン目:拡散攻撃
2ターン目:自身と味方1名を「決闘」状態にする&単体攻撃
3ターン目:単体攻撃
4ターン目:単体攻撃
5ターン目:全体攻撃＆決闘終了

「決闘」中は解除不可の挑発状態になりその敵しか攻撃できない。
「決闘」状態の敵は指定された味方からのダメージを受けると決闘ゲージが減り、0になるか弱点撃破されると敵の敗北となって「決闘」が解除される。
状態中、速度+50%、敵味方問わず対象でないキャラからの被ダメージ-50%、攻撃するたび「士気」(与ダメージ+20%)を1層獲得する。
ダメージを受けるとHPの50％が「侵蝕」に変換され、敵に攻撃を行うと侵蝕された分のHPを回復できる。
味方がHPを消費するとすべて「侵蝕」に変換される。「侵蝕」をHP回復で解除すると「新生」（次の攻撃の与ダメージ+50%）を得る。
1対1の「決闘」ギミックを使う精鋭。精鋭としては珍しく1回行動(ver1の金人・門番ぶり)。
決闘対象に指定される味方はその時点でのバフ数が最も多いキャラ。記憶キャラの場合は精霊も同時に決闘状態になる。
そのままにしていると3ターン後に全体攻撃を行うが、敵にダメージを与えて決闘ゲージを減らしきるか弱点撃破で決闘に勝利できる。
勝利後は味方全体が与ダメ+20%バフ（2ターン）をもらえる。
バッファーを編成してアタッカーにバフを集めていると指定してもらいやすい。決闘対象は速度バフや与ダメバフも貰えるので、そのままアタッカーで攻勢をかけよう。


靭性160
1ターン目:自身と味方1名を「決闘」状態にする→単体攻撃
2ターン目:単体攻撃
3ターン目:全体攻撃&決闘終了
4ターン目:拡散攻撃

暗黒の潮の参議4体と同時に出現。
初動から「決闘」を開始してくるようになっている他、決闘終了までの行動数も減っている。
階差宇宙の補正と決闘の速度バフの相乗効果により凄まじい勢いでアタッカーが削られ、全体攻撃でまとめて消し飛ぶといった事態も十分に発生し得る。

エクリプスグリフォン 
敵アイコン_エクリプスグリフォン.webp 敵アイコン_暗黒の潮の弓.webp
弱点:属性_物理.webp属性_炎.webp属性_量子.webp
靭性160


1ターン目:全体攻撃&「侵蝕」付与→「エクリプスアーチャー(弱点：属性_物理.webp属性_氷.webp属性_量子.webp)」を2体召喚
2ターン目:全体攻撃&「侵蝕」付与→チャージ
3ターン目:全体強攻撃&「侵蝕」分のHPを失わせる

召喚されたエクリプスアーチャーは自ターンを持たないが、エクリプスグリフォンが攻撃するたびに追従して全体攻撃を1回行う。召喚したアーチャーが倒れると、自身の最大HP12%を失う。
ダメージを受けるとHPの50％が「侵蝕」に変換され、敵に攻撃を行うと侵蝕された分のHPを回復できる。
味方がHPを消費するとすべて「侵蝕」に変換される。「侵蝕」をHP回復で解除すると「新生」（次の攻撃の与ダメージ+50%）を得る。
召喚物と合わせた攻撃の手数が多く、「侵蝕」も使う精鋭。
通常の全体攻撃と召喚物の攻撃はすべて「侵蝕」付与がついている。
チャージ攻撃は「侵蝕」されたHPが多いほど威力が上がり、かつ「侵蝕」分のHPを直接失うため、この攻撃までに味方を回復しきるようにしたい。
敵の攻撃はすべて全体攻撃であり、また敵ターンで連続攻撃されるため、全体回復や全体バリア（特に割り込み可能なキャラ）があると安定して戦える。

波濤の夫人 
敵アイコン_波濤の夫人.webp 敵アイコン_波の侍女.webp
弱点:属性_物理.webp属性_炎.webp属性_雷.webp
靭性180


1ターン目:拡散攻撃→全体攻撃&防御力・耐性ダウン(-15%、2ターン)付与
2ターン目:「波の侍女(弱点：属性_物理.webp属性_雷.webp属性_風.webp)」を2体召喚→侍女と共に「壊滅の狂宴」に入り、自身に「共舞への渇望」を付与
「共舞への渇望」状態時:全体攻撃&「暗黒の潮の熱病」付与

一定の回数通常攻撃、戦闘スキル、必殺技、精霊スキルで攻撃されると自身の行動値を0にして即時行動する(追加攻撃や敵側の自爆ではカウントはたまらない)。必要な攻撃回数は通常時が5回、壊滅の狂宴では4回。
「壊滅の狂宴」:アクションバーにカウントダウンを追加し、波濤の夫人および波の侍女が攻撃するまたはされる時、ダメージの70%を「暗黒の潮の熱病」デバフとして与える。
「共舞への渇望」:行動パターンが変化。弱点撃破されると解除。
「暗黒の潮の熱病」は持続ダメージ系デバフでありターンが回ってくるたびに記録されたダメージの50%の風化、燃焼、感電、裂創ダメージを受ける。敵は「壊滅の狂宴」終了時、味方はHPを最大まで回復した時に解除される。
独自の持続ダメージギミックを敵味方に付与する精鋭。
また攻撃回数を稼ぐことで敵を即時行動させることができる。強化中は敵ターン始めの持続ダメージ発生に繋がるほか、全体攻撃により被弾EPも貰いやすい。この攻撃回数に追加攻撃はカウントされないので注意。
なお攻撃により即時行動させなければ波濤の夫人は強化中に2回行動する。

強化中は敵自身が持続ダメージ状態となるため、それを利用できる持続ダメージ編成と相性が良い。敵ターンの持続ダメージ発生加速も嬉しい。
セイレンスが持続ダメージを受けた敵にさらに物理持続ダメージを与えられ、「暗黒の潮の熱病」による持続ダメージはカフカ等の持続ダメージ起爆効果でも誘発できる。
属性的にも波の侍女と合わせて持続4属性が弱点をつける。
その他範囲攻撃の手数が多い編成も耐久できるなら比較的敵のギミックを利用しやすい。
HPを最大まで回復することでデバフを解除できるため、耐久はヒーラーが向いている。


靭性180
1ターン目:全体攻撃&防御力・耐性ダウン(-15%、2ターン)付与→侍女と共に「壊滅の狂宴」に入り、自身に「共舞への渇望」を付与
2ターン目:拡散攻撃→波の侍女を2体召喚
「共舞への渇望」状態時：全体攻撃&「暗黒の潮の熱病」付与

即時行動するための被弾回数が4回になっている(壊滅の狂宴中は3回)。
波の侍女2体と同時に出現。
初動から「壊滅の狂宴」を展開してくるようになっている他、即行動に必要な攻撃回数が減っている。
持続ダメージの発生頻度は上がっているものの、当然攻撃も激しくなるのでしっかり耐久力は確保しておきたい。

黄金の血の記憶の精霊・オフィス 
敵アイコン_黄金の血の記憶の精霊・オフィス.webp
弱点:属性_物理.webp属性_炎.webp属性_氷.webp
靭性160


1ターン目:拡散攻撃→「纏絡」5層獲得＆チャージ＆自身の行動値を50%下げる
2ターン目:全体攻撃、削ったHPの50%侵蝕。「纏絡」の層数が多いほど威力が上がる。（「纏絡」がない場合、2ターン目の行動は飛ばされて3ターン目の行動になる）
3ターン目:単体攻撃→「纏絡」5層獲得＆チャージ＆自身の行動値を50%下げる
4ターン目:全体攻撃、削ったHPの50%侵蝕。「纏絡」の層数が多いほど威力が上がる。（「纏絡」がない場合、4ターン目の行動は飛ばされて1ターン目の行動になる）
※チャージ中に攻撃を受けた時、「纏絡」が0でない場合、1つ消費して威力弱めの全体攻撃（50%侵蝕）を発動する。この効果は任意のターゲットのターン毎に味方1体につき1回まで発動できる。「纏絡」が0になった時、チャージは解除される。

カウンターを誘発させる事で弱体化できる大技を扱う精鋭。
チャージ行動で尻尾で身を守る様な構えを取り、専用スタック「纏絡」を5つ獲得し次のターンで放つ大技のダメージをその層数に応じて上昇させる。
チャージしているオフィスに攻撃を行うと、「纏絡」を1層消費し全体攻撃でカウンターを行うので、このカウンターを誘発する事で大技を弱体化、ないしは発動を失敗させていくことになる。
このカウンター誘発効果は1ターンに1人1回までの制限が存在するので、同じターン内で同じ味方が必殺技や追加攻撃などを発動してもカウンターは1度までな点には注意。
基本的には記憶の精霊などで頭数を増やすか、他の味方のターンで攻撃必殺技や追加攻撃を発動すれば割と簡単に「纏絡」を削り切る事ができる。
カウンターを誘発するという事は全体攻撃が高頻度で飛んでくるという意味でもあるため、耐久枠の育成はしっかりしておきたい。
ちなみにオフィス（ὄφις）とは、ギリシャ語で「蛇」の意味。officeではない。

颶風の母 
敵アイコン_颶風の母.webp 敵アイコン_泡沫の稚児.webp
弱点:属性_炎.webp属性_氷.webp属性_雷.webp
靭性160


1ターン目:単体攻撃→拡散攻撃
2ターン目:単体攻撃→自身に「育みの狂潮」を付与し、アクションバーに「孵化」を追加
「海の胎動」状態中:全体攻撃

一定の回数通常攻撃、戦闘スキル、必殺技、精霊スキルで攻撃されると自身の行動値を0にして即時行動する(追加攻撃や敵側の自爆などではカウントはたまらない)。必要な攻撃回数は通常時が4回。
「育みの狂潮」状態になった時、卵を4つ獲得し、受けるダメージが減少する。自身の次の行動は「孵化」の直後に固定される。
この間に攻撃を受けることで行動が早まった、或いは弱点撃破された時、自身は最大HP5%分のダメージを受け、卵を2つ孵化させて泡沫の稚児(弱点:属性_炎.webp属性_雷.webp)を2体召喚する。この効果により召喚された稚児は「か弱き子」(防御力-30%)を付与され、最大HPの50%を失っている。
「孵化」のターンが回ってくると残っている全ての卵を孵化させ、泡沫の稚児を最大4体まで召喚する。この時召喚された稚児は「台風の目の巣」(攻撃を1度無効化するバリア)を付与され、自身は召喚の成否に関わらず「海の胎動」状態に入る。
「海の胎動」状態の間、靭性保護を獲得する。孵化した稚児が全て倒されると解除。
卵を温め、孵化した子供たちとともに波状攻撃を仕掛ける精鋭。
セイレーン系統の共通ギミックである「一定回数攻撃を受けると即時行動」を活用する事で、孵化する子供たちを弱体化させつつ本体にも固定ダメージを与えていくのが基本となる。
召喚した稚児がいる間は本体はひたすら全体攻撃を連打してくるが、稚児は味方1名をロックオンし集中攻撃を仕掛けてくる。耐久の低いキャラが狙われた状態で敵の行動が連続すると一気に落とされる危険性もあるので、味方のHPには常に気を配っておこう。

ロックの狂人 
敵アイコン_ロックの狂人.webp
弱点:属性_物理.webp属性_炎.webp属性_風.webp
靭性120


1ターン目:右薙ぎ払い攻撃→チャージ
2ターン目:全体強攻撃
3ターン目:左薙ぎ払い攻撃→「ぶち上がれ！」

チャージ中にアッハタイムが発動するとチャージが中断され、自身の被ダメージ+50%(2ターン)。同時に爆笑ネタを10個獲得。
アッハタイムが発動すると「狂奏」状態になる。
「ぶち上がれ！」は通常時は自身を除く敵全体に速度バフ(+50%、1ターン継続)を与えるが、自身が「狂奏」状態の場合は速度バフの代わりに虚数属性ダメージを与え「陶酔」状態を付与し、爆笑ネタを10個獲得する。
「陶酔」状態の敵は行動できない。「陶酔」中の敵なターンが回ってくる時に付与者がチャージ中でないなら、付与者が薙ぎ払い攻撃を行う。2ターン継続。
チャージ行動を行うタイミングで既に他の「ロックの狂人」がチャージ状態にある場合、代わりに左薙ぎ払い攻撃を行う。
Ver.4.X最初の精鋭らしく、シンプルな行動パターンと新要素で有利になるギミックを搭載している。
やっている事は「天罰の尖兵」とほぼ同じだが、こちらは取り巻きを召喚しない他、チャージを新要素「アッハタイム」で中断できるのが特徴。
中断に成功すると大技を受けなくて済むのはもちろん、被ダメージアップデバフまで付いた上で次のターンに他の敵を攻撃してくれるといい事ずくめ。
ただ条件が「アッハタイム」である都合上、ごく一部の例外を除き愉悦の運命のキャラがいないと利用できず、愉悦キャラがいてもアッハの行動タイミングと噛み合う必要がある。
爻光の必殺技なら任意のタイミングでアッハタイムを発生させられるので、持っているなら是非とも編成したい。
因みにチャージ中に弱点撃破することでも大技自体は阻止できる。ただそれ以外の効果は発生しないので注意。


靭性120
行動パターンは通常個体と同じ。

アッハタイムによってチャージを解除した時の被ダメージアップの量が+40%に変更。
「狂奏」状態でない時の「ぶち上がれ！」によるバフ効果に与ダメージバフ(+50%、1ターン継続、解除不可)と即座行動が追加。
「狂奏」状態の時の「ぶち上がれ！」による「陶酔」状態の付与が効果抵抗の影響を受けるように。
基本的な仕様は同じなものの、「ぶち上がれ！」が全体的に強化されている。
愉悦キャラを編成しない場合、3ターン目の薙ぎ払い→バフによって強化された取り巻きの攻撃という流れが中々に痛烈。
そもそも速度がかなり高いため、開幕のチャージ攻撃にこちらの耐久枠の行動が間に合わず壊滅させられる、ということもありうる。
相当な難敵に仕上がっているので、たかが精鋭と油断しないように。

パレットクジャク 
敵アイコン_パレットクジャク.webp
弱点:無し
靭性120


「無色」状態
自身のターン:単体攻撃
「色彩」状態
1ターン目:単体攻撃→全体攻撃
2ターン目:単体攻撃→全体強攻撃

弱点撃破されていない時、全属性耐性+40%。「無色」状態の時は弱点撃破されず、靱性値は1を下回らない。
「無色」状態の時に攻撃を受けるとその属性に応じた色の「絵具」を1層獲得する。攻撃に愉悦ダメージが含まれていた場合は、追加で2層獲得する。
「絵具」の合計が6層に達すると「色彩」状態に移行。所持している「絵具」の属性を弱点として自身に付与し、その属性への耐性-60%。この効果は「無色」状態に戻るまで継続。同時に爆笑ネタを最も多い色の「絵具」の数×5個獲得する。
「色彩」状態で攻撃を行うとランダムな「絵具」を1層消費し、消費した絵具の属性に応じた付加ダメージを与える。全体強攻撃の場合は残っている「絵具」を全て消費する。この付加ダメージの属性が被弾したキャラの属性と一致しない場合はダメージが上昇する。
「色彩」状態の時に弱点撃破されると所持している「絵の具」を全て消費し、その数と属性に応じたダメージを受ける。
「色彩」状態でターンが終了した時に「絵具」が全て消費されている、或いは弱点撃破から復帰すると「無色」状態に戻る。
受けた攻撃を絵の具として溜め込み、弱点を自ら描いていく精鋭。
弱点撃破しない限り全属性耐性がアップしているのに弱点を持たず靱性を削れないため、「無色」状態ではなかなかダメージが通らない。
「色彩」状態に移行させる事で弱点を付与しつつ耐性を下げ、弱点撃破して耐性アップの解除を狙うのが基本になる。
「色彩」状態は2ターンで終了してしまうが、靱性は120とそれなりに硬いので可能な限りパーティー全員で靱性削りを行いたい。
銀狼やホタルなどによる弱点付与、飛霄などによる弱点無視を活用すれば「無色」状態の時点から靱性を削りに行ける。「色彩」状態でないと靱性値は1でストッパーがかかるため、「色彩」状態に入った瞬間弱点撃破といった芸当もしやすくなる。

色彩状態に移行するための攻撃回数のカウントは愉悦ダメージなら3倍になるため愉悦パーティーなら手早く「色彩」にできる他、アッハタイムの存在も相まって靱性を削りやすく相性が良い。
手数の多い追加攻撃パーティー、靱性削り性能が高い弱点撃破パーティーも比較的有利に戦える。


靭性120?
「無色」状態
自身のターン:単体攻撃
「色彩」状態
1ターン目:全体攻撃→単体攻撃
2ターン目:全体攻撃→全体強攻撃

ギミックの仕様は通常個体とほぼ同じ。
「色彩」状態による耐性低下の数値が「対応する色の絵具の数×10%」に変化。例:「無色」状態の時に炎属性で4回、氷属性で2回攻撃した場合は炎耐性-40%、氷耐性-20%になる
やっている事そのものは変わらないものの、「色彩」状態の耐性ダウンの仕様変更により地味に硬くなっている。
攻撃もかなり激しくなっており、特に「色彩」2ターン目は全体攻撃が連続するため要注意。

払暁戦隊・レッド 
敵アイコン_払暁戦隊・レッド.webp
弱点:属性_物理.webp属性_量子.webp属性_虚数.webp
※高い炎属性耐性
靭性160


1ターン目:単体攻撃→拡散攻撃
2ターン目:拡散攻撃→「払暁フィールド」展開
「払暁フィールド」展開中:単体強攻撃

払暁フィールド:靱性保護と行動制限抵抗を得て、単体強攻撃を発動するようになる。炎属性の攻撃を受けると即座に行動する(付加ダメージは対象外)。この状態で7回攻撃を受けると、即座に行動して自身に「失意」(被ダメージ+30%、炎属性耐性-40%、2ターン継続)を付与する。
圧倒的な攻撃力と特定の属性への凄まじい防御性能を誇る精鋭。
精鋭としては初の「高い属性耐性」の保持者であり、なんとその耐性は+80%。基本的にその属性のアタッカーを主軸に戦うのは現実的ではない。
レッドは炎属性に高い耐性を持っているうえ、払暁フィールド展開中に炎属性ダメージを受けると即座に攻撃してくるので、できるだけ炎属性のキャラの編成は避けたほうが良いだろう。
払暁フィールドを解除した時に付与される「失意」で被ダメージがアップし対応する属性(レッドは炎属性)が下がるが、それでも普通に弱点属性の方がダメージが出る。

また、耐性どうこう以前に火力がめちゃくちゃ高い。単体攻撃と拡散攻撃が重なれば低耐久アタッカーや耐久に振っていないサポーターは致命傷、強攻撃もごっそりHPを持っていかれる。取り巻きの攻撃が絡むと普通にHP最大からでも倒されかねないイカれた破壊力の持ち主であるため、耐久枠の性能も求められる。

雑魚敵の召喚は行わず、ギミックの払暁フィールドは手数が多いほど破り易いので、愉悦や追加攻撃パーティーやアーチャーなどの巡狩キャラは相性が良い。

払暁戦隊・ブルー 
敵アイコン_払暁戦隊・ブルー.webp
弱点:属性_物理.webp属性_炎.webp属性_虚数.webp
※高い量子属性耐性
靭性160


行動パターンはレッドと同じなので省略

払暁戦隊は全員行動パターンは同じだが、対応する属性(高い耐性を持ち、払暁フィールド展開中に受けると即行動する属性)が異なる。
ブルーは量子属性に対応している。
トリビーやサフェルが本来の実力を発揮しにくくなる点は留意しておくべし。

払暁戦隊・イエロー 
敵アイコン_払暁戦隊・イエロー.webp
弱点:属性_物理.webp属性_炎.webp属性_量子.webp
※高い虚数属性耐性
靭性160


行動パターンはレッドと同じなので省略

イエローは虚数属性に対応している。
アベンチュリンやヴェルトなどのパフォーマンスが落ちてしまうので注意。

払暁戦隊・グレー 
敵アイコン_払暁戦隊・グレー.webp
弱点:属性_炎.webp属性_量子.webp属性_虚数.webp
※高い物理属性耐性
靭性160


行動パターンはレッドと同じなので省略

グレーは物理属性に対応している。
丹恒・騰荒が耐性に引っかかっているのが苦しい。ロビンの付加ダメージも通りにくい。

楽変天人 
敵アイコン_楽変天人.webp
弱点:属性_炎.webp属性_雷.webp属性_虚数.webp
靭性140


1ターン目:単体攻撃→バウンド攻撃&確率で「極楽」付与
2ターン目:バウンド攻撃&確率で「極楽」付与→チャージ
3ターン目:全体攻撃。味方の「極楽」を解除し、解除された味方は行動を遅延、SPが解除された「極楽」の数×2減少→単体攻撃

※1ターン目の行動は「楽変天人」の最初のターンしか行わず、以降は2、3ターン目をループする。「楽変天人・始」と「楽変天人・終」は最初から2、3ターン目の行動しかしない。

「楽変天人」のHPが0になった時、「楽変天人・始」2体に分裂し、爆笑ネタを5個獲得。HPが20%?、靱性が20減少した状態で召喚される。
「楽変天人・始」のHPが0になった時、「楽変天人・終」2体に分裂し、爆笑ネタを5個獲得。HPが40%?、靱性が60減少した状態で召喚される。
フィールドに他の行動できる楽変天人がいる場合、その数に応じてバウンド攻撃のヒット数が増加する。
極楽:通常攻撃を行うと解除され、確率でSPを1回復する。「その他の効果」扱いなので抵抗、解除不可。
どんどん分裂し集団で笑いを振り撒く精鋭。
HP自体は他の精鋭と比較するとかなり少ないものの、実質的にHPゲージが7本あるので総体力はかなり多い。
楽変天人が並べば並ぶほどバウンド攻撃が痛くなるので、強力な単体攻撃で各個撃破するか、範囲攻撃で一掃して対処したい。
特に銀狼LV.999はメイン火力がバウンド攻撃や分担攻撃のため敵が何体でも火力に無駄が出にくく、強化通常攻撃の最中に削り切れれば追加ターンを獲得できるため、分裂後に追い討ちを掛けられる。
ギミックの「極楽」の解除条件が通常攻撃な点も相性が良い。
1体ずつ倒すのであれば不死途がおすすめ。倒しやすい個体を自動で狙ってくれるのでスムーズに各個撃破が狙える。


靭性140
1ターン目:バウンド攻撃&確率で「極楽」付与→チャージ
2ターン目:全体攻撃。味方の「極楽」を解除し、解除された味方は行動を遅延、SPが解除された「極楽」の数×2減少→単体攻撃

1ターン目の単体攻撃→バウンド攻撃がカットされ、最速でチャージ攻撃をぶちかましてくる。
多くに分裂した状態でのバウンド攻撃は凄まじい破壊力を誇るので、のちに控えているチャージ全体攻撃も含めて注意が必要。

呑神の子 
敵アイコン_呑神の子.webp
弱点:属性_炎.webp属性_雷.webp属性_虚数.webp
靭性180


「満腹」状態でないターン:単体攻撃&防御ダウン(-20%。1ターン継続)→味方単体を「貪り食い」状態にし、自身は「満腹」状態に移行
「満腹」状態のターン:単体攻撃&防御ダウン→全体攻撃

貪り食い:回復可能HP-50%、攻撃力が基礎攻撃力と同数値分(最大で1000pt)低下する。解除不可。
満腹:「貪り食い」によって低下している攻撃力と同数値分、自身の攻撃力をアップさせる。攻撃を受けると「貪り食い」状態の味方の回復可能HPと攻撃力が段階的に返還される。累計6回攻撃を受けるか、弱点撃破されると解除し、最後の攻撃を行なった味方キャラに、「貪り食い」状態だった味方キャラの基礎攻撃力50%分(最大500pt)の攻撃力バフ(3ターン継続)を与える。
味方のステータスを喰らい自身を強化する精鋭。
味方1人を「貪り食い」状態にし、回復可能HPを半分にしてしまうと同時に、攻撃力を奪って自分のものにしてしまう。
攻撃を行うたびに奪われたHPと攻撃力は段階的に返還されるので、積極的に手数を出して行きたい。
6回攻撃するか弱点撃破すれば「貪り食い」は解除され、解除の決め手になる攻撃をしたキャラはオマケの攻撃力バフを得られる。


靭性調査中
「満腹」状態でないターン:単体攻撃&防御ダウン(-20%。1ターン継続)→味方単体を「貪り食い」状態にし、自身は「満腹」状態に移行
「満腹」状態のターン:全体攻撃→全体攻撃

「貪り食い」による回復可能HP減少効果の最大値が-80%に強化。

ライトハウス 
&ref(): File not found: "敵アイコン_ライトハウス.webp" at page "画像";
弱点:属性_炎.webp属性_風.webp属性_量子.webp
靭性160


1ターン目:千星ガード(弱点:属性_風.webp属性_量子.webp)を4体召喚→チャージを行い「人々の願い」を12層獲得、同数の「鼓舞」と靱性保護を敵全体に付与。
2ターン目:全体強攻撃&行動遅延。「人々の願い」の層数に応じ威力アップ→拡散攻撃

※「人々の願い」が0層になった時、自身のチャージ状態と行動制限系デバフを解除し行動を遅延、敵全体に「失堕」を付与し「鼓舞」と靱性保護を解除。その後1ターン目の行動に戻る。
※召喚行動を行う時にフィールドに空きがない場合、代わりに拡散攻撃を行う。

人々の願い:ライトハウスがチャージ攻撃を行う時、層数に応じて威力が上昇する。攻撃を受けるたびに1層減少し、敵が攻撃を行うたびに1層増加する。
鼓舞:1層ごとに被ダメージ-5%。この効果の層数は常に「人々の願い」と同じ層数になる。ライトハウスがチャージ攻撃を発動するかチャージを中断させられると解除。
失堕:被ダメージ+100%。2ターン継続。
仲間の願いを背負い悪を裁く庶民派ヒーロー精鋭。
チャージ中の固有スタック「人々の願い」は、呼雷の「憤激」の様にお互いの攻撃によって増減する。
「人々の願い」が多いほどチャージ攻撃の威力が増加する他、このチャージ攻撃にはかなり大きな全体行動遅延がついてくるので、可能な限り受けたくない。
味方の攻撃で「人々の願い」を減らして0層にできればチャージを中断でき、さらに敵全体の被ダメージが激増するデバフ「失堕」を付与してくれる。
このため可能な限りチャージを中断させたいが、開幕で召喚される手数特化型のザコ敵「千星ガード」たちがそれを阻むため、真っ向からチャージ解除を狙うには相当な瞬間手数が必要になる。
さらにライトハウスがチャージしている間は「鼓舞」により敵全体が硬くなってしまううえ、靱性保護までかけてくる。「鼓舞」のダメージ軽減は「人々の願い」1層ごとに5%、つまり最大で60%にもなるため、ギミックを無視してゴリ押しで倒すのはなかなか難しい。

「人々の願い」をある程度減らし「鼓舞」を弱める→千星ガードを倒し「人々の願い」増加を阻止→「人々の願い」を0層にしてチャージ中断、と言った流れが理想的。
チャージを中断させて「失堕」さえ付与してしまえば凄まじく柔らかくなるため一気に押し切れる。
アーチャーと遠坂凛、千冶・刃と不死途などのダブルアタッカー編成なら手数と範囲火力を両立できるため相性が良い。
サポーターの中ではヴェルトの遅延が敵全員を足止めしてこちらの連続行動のチャンスを作ってくれるため、特筆して相性が良いと言える。
ロビン・夏空の歌も「夏空フライト」の速度が非常に速いので相性は良好。

淵獣のプロトマー 
&ref(): File not found: "敵アイコン_淵獣のプロトマー.webp" at page "画像";
弱点:属性_炎.webp属性_量子.webp属性_虚数.webp
靭性200


1ターン目:拡散攻撃&「獣毒」付与→チャージ
2ターン目:全体攻撃&味方の「獣毒」を「麻痺」に変化させる→全体攻撃

獣毒:与ダメージが低下し、必殺技が使用不能になる。付与されたキャラが愉悦スキルを発動するか、付与者を弱点撃破すると解除され、解除したキャラは行動順が100%早まる。2ターン継続、解除不可。
麻痺:行動できない。付与された時にEPが減少する。1ターン継続。
こちらの行動阻害に非常に長けた精鋭。
拡散攻撃で付与される「獣毒」は必殺技が使えなくなる効果を持つ。そして愉悦スキルを発動するか、プロトマーを弱点撃破しないと解除できないというのが非常に厄介。解除すれば即座に行動できるので、付与されたのが愉悦キャラなら愉悦スキル≒アッハタイムの直後にキャラの行動がずらりと並ぶ。
「獣毒」状態で次のターンに発動する大技を受けてしまうと、「獣毒」が「麻痺」に変化。EPが減り、行動もできなくなる。ただ麻痺は通常のデバフ解除で治療できる。

ボスエネミー 
週ボスについては歴戦余韻のページを参照。
模擬宇宙の最終面に登場する強化版（「スペック」）については模擬宇宙のページにも簡易攻略が掲載されている。

スヴァローグ 
敵アイコン_スヴァローグ.webp
弱点:属性_炎.webp属性_雷.webp属性_風.webp
靭性140
※行動制限抵抗


奇数ターン:単体攻撃→単体攻撃＆行動遅延30％
偶数ターン:「マニピュレーターユニット(弱点:属性_雷.webp属性_風.webp属性_量子.webp)」を召喚→全体攻撃＆防御力ダウン(-30%)付与
偶数ターン目開始時に既にマニピュレーターユニットがフィールドに存在する場合、代わりに単体攻撃＆行動遅延を行う。

弱点を突けないと非常に面倒なボスその1。推奨属性は雷風>炎>量子>>その他。
忘却の庭・混沌の記憶が12ステージ制になってからというもののステージ11への抜擢率が非常に高く、一種の門番として立ちはだかる。

なんといっても偶数ターンに行動値0で召喚される「マニピュレーターユニット」が非常に厄介。このユニットは初手でこちらのパーティメンバー1人を「束縛」状態にし、回復やバフを受け取れないが攻撃も受けないという特殊な行動不能状態にしてくる。この束縛対象は通常通りヘイトの高いキャラが選ばれやすい。
効果抵抗を無視する為逃れることが出来ず、ヒーラーが捕まると回復手段が無くなる、アタッカーが捕まるとユニットを破壊しづらくなる、と一般的なパーティの場合1/2で半壊することになる。

この束縛状態はユニットの弱点撃破を引き起こす、ユニットを倒す、もしくは束縛されてからユニットのターンで数えて2ターン目のユニットの行動「過負荷警告(次のターンに自爆攻撃)」によって解消する。
一番わかりやすいのは弱点撃破。靭性30なので必殺技を絡めてさっさと弱点撃破したいところ。
またこのユニットはスヴァローグの命令が無い(つまりスヴァローグが行動不能の場合)と動かない指示待ちロボットなので、召喚に合わせてスヴァローグを弱点撃破するのも〇。
その他では束縛状態のキャラにはターンが回ってこない為、ルアン・メェイや符玄といった結界型の効果を持っている場合は束縛されても被害が薄い。
ただしユニットを放っておくと発動される制御起爆は単体に非常に高いダメージを与えるので、それまでに撃破したい。

ユニットばかりに目を向けたが、スヴァローグ本体も厄介。行動パターンが2つしか無いが、厳密な速度調整をしている場合にそれが狂う行動遅延と、ユニット召喚＆全体攻撃を高いスパンで行ってくるので被ダメージも普通に痛い。
できればダブルアタッカー編成など、高速で靭性を削れるパーティを選出したい。Ver.2.0現在ではカフカとブラックスワンと桂乃芬を擁する持続ダメージパーティがベスト。


靭性120
模擬宇宙・第四世界のボス。3ゲージ制。
※凍結抵抗・禁錮抵抗・量子もつれ抵抗
スキルで敵全体に与ダメージアップ+15％(累積、解除不可)を付与する。
段階移行時に前段階で召喚された自動機兵は消え、スヴァローグの行動値は0になる。

ゲージ1
1ターン目:「自動機兵・ジューク(弱点:属性_雷.webp属性_風.webp属性_虚数.webp)」と「自動機兵・サバーカ(弱点:属性_物理.webp属性_雷.webp)」をランダムに4体まで召喚→単体攻撃
2ターン目:単体攻撃&行動遅延50％→与ダメージアップ
3ターン目:単体攻撃&行動遅延→単体攻撃
フィールドに自動機兵が既に4体いる時、2ターン目と3ターン目の行動をループ
ゲージ2
1ターン目:「自動機兵・ヴォルク(弱点:属性_氷.webp属性_雷.webp属性_虚数.webp)」を2体召喚→与ダメージアップ
2ターン目:単体攻撃&行動遅延→全体攻撃&防御力ダウン
3ターン目:単体攻撃→与ダメージアップ(2ターン目に戻りループ)
ゲージ3
奇数ターン:「マニピュレーターユニット(弱点:属性_雷.webp属性_風.webp属性_量子.webp)」を召喚→単体攻撃
偶数ターン:単体攻撃&行動遅延→全体攻撃&防御力ダウン
自動機兵・ジューク:単体攻撃&自身にバリア付与
自動機兵・サバーカ:敵全体回復
自動機兵・ヴォルク:単体攻撃&裂創付与
マニピュレーターユニット:「束縛」・2ターン後に過負荷警告・3ターン後に制御起爆
自動機兵とマニピュレーターユニットを召喚し、連携攻撃してくるボス。
マニピュレーターユニットによる抵抗できない状態異常の「束縛」が厄介なのは変わらない。靱性値30のユニットを弱点撃破するため、召喚タイミングに合わせて弱点属性の必殺技を温存しておくと良い。スヴァローグを弱点撃破することでも束縛を回避できる。
ユニットが3ターン後に使う制御起爆は単体に特大ダメージを与える。累積与ダメージアップが乗ることもあり、場合によってはバリアがあっても耐えられない。発動前までに範囲攻撃に巻き込むなどして倒しておきたい。
2ゲージ目以降頻繁に使う全体攻撃の他、ヴォルクによる裂創やスヴァローグによる防御力ダウンも累積すると強力であり、弱点属性で速攻出来ないならば耐久面を祝福で補うと良い。

アタッカーは雷・風属性キャラ推奨。
行動遅延は抵抗不可なので、低速型ブローニャのような速度調整が前提の編成は戦いにくい。

ブローニャ 
敵アイコン_ブローニャ.webp 敵アイコン_シルバーメイン・近衛.webp 敵アイコン_シルバーメイン・狙撃手.webp
弱点:属性_物理.webp属性_炎.webp属性_虚数.webp
靭性80
※行動制限抵抗


1ターン目:単体攻撃→自身以外の敵単体の行動値を0にし、デバフをすべて解除。他の敵がいない場合、代わりに「シルバーメイン・近衛(弱点:属性_風.webp属性_量子.webp)」または「シルバーメイン・狙撃手(弱点:属性_物理.webp属性_氷.webp)」1体ずつ召喚
2ターン目:単体攻撃→高威力単体攻撃＆遅延50％

他に敵がいる場合、自身に弱点保護を付与する。

分類はボス扱いだが、Ver.1.0初出ということを加味しても靭性やHPは柔らかめ。性能もサポート寄りで少し硬い精鋭といった趣。
キャラとしてのブローニャも行う再行動＆デバフ「全」解除が特徴で、Dr.レイシオや桂乃芬などは戦いにくい。こっちで使う時もデバフ全解除してほしい…
自身が召喚したものを含む他のエネミーが場にいる場合は靭性保護がかかっており、弱点撃破ダメージが狙いにくい分少し硬く感じるかもしれない。まずは周りから片付け、次にブローニャ本人に火力を集中すると戦いやすい。
拡散攻撃を主とするアタッカーだと雑魚掃除にも使えて無駄が無い。

ジェパ―ド 
敵アイコン_ジェパード.webp 敵アイコン_シルバーメイン・砲兵.webp 敵アイコン_シルバーメイン・近衛.webp
弱点:属性_物理.webp属性_雷.webp属性_虚数.webp
靭性120
※氷耐性・行動制限抵抗


1ターン目:単体攻撃→単体強攻撃
2ターン目:「シルバーメイン・狙撃手(弱点:属性_物理.webp属性_氷.webp)」×2か「シルバーメイン・砲兵(弱点:属性_物理.webp属性_氷.webp属性_虚数.webp)」×1のどちらかを召喚＆ロックオン→自身以外の全員にバリア付与
3ターン目:全体攻撃
召喚されたシルバーメインはロックオンされたキャラクターを攻撃する。

初期も初期の実装だけあって特に厄介な行動の無いボス。これといった対策は必要無く、普通に戦っていればどうにでもなる。
召喚されるシルバーメインも含めて全員物理弱点なので物理アタッカーがベストだが、混沌の記憶では雷か虚数の推奨属性で非物理弱点の精鋭と並んで出てくることも多いので臨機応変に。
2ターン目に張られるバリアは「自動機兵・ジューク」のものと同じ1度だけ攻撃を完全に0ダメージにするもので、並ラーメンも常勝不敗も夢中になっちゃえもボリュクスブレスもイカルンドリルもノン隕石も無効。ただし、持続ダメージ含めデバフ効果は貫通する。全体攻撃をメインアタッカー以外に一人、できれば必殺技で差し込んで撃てるキャラを連れていけると楽できる。

※ちなみに裏庭「創世の柱」12層で登場したジェパードは少し行動が変化しており、召喚しなくなっている。
奇数ターン:単体強攻撃→自身以外にバリア付与
偶数ターン:単体攻撃→全体攻撃

以前のもそうだが、バリアはなぜか自身には張らない。召喚行動は無くなったものの、攻撃の頻度も上昇し、2ターン目の連続攻撃でバリアが剥がれやすくなっているので注意。先にジェパード以外の敵を殲滅してしまえばバリアをはる行動が実質無意味になるので、意識して戦うとヨシ。


靭性100
模擬宇宙・第三世界のボス。3ゲージ制。
※氷耐性・凍結、禁錮、量子もつれ抵抗
模擬宇宙の(スペック)と名の付くボスはどれも上限無しかつ解除不可の累積与ダメアップバフを持つ。ジェパ―ドはギターケースを叩きつける全体攻撃の発動が条件の与ダメージアップ+12%。

ゲージ1
戦闘開始時、「シルバーメイン・狙撃手(弱点:属性_物理.webp属性_氷.webp)」と「シルバーメイン・砲兵(弱点:属性_物理.webp属性_氷.webp属性_虚数.webp)」を召喚する。
以後召喚されたシルバーメインはロックオン先のキャラを攻撃する。
1ターン目:ロックオン＆シルバーメインの行動値を0にする
2ターン目:全体攻撃＆自身に与ダメージアップ付与
3ターン目:自身にカウンター付与。自身を攻撃したキャラに単体強攻撃を行う
4ターン目:単体攻撃
ゲージ2
2ゲージ目開始時、「シルバーメイン・砲兵(弱点:属性_物理.webp属性_氷.webp属性_虚数.webp)」を2体召喚する。
1ターン目:ロックオン＆シルバーメインの行動値を0にする→全体攻撃＆自身に与ダメージアップ付与
2ターン目:全体に実数値バリア＆弱点保護→全体攻撃＆自身に与ダメージアップ付与
3ターン目以降:単体強攻撃→全体攻撃＆自身に与ダメージアップ付与(バリアがある限りこの行動)
ゲージ3
3ゲージ目開始時、「シルバーメイン・尉官(スペック)(弱点:属性_物理.webp属性_氷.webp属性_量子.webp)」を2体召喚する。
1ターン目:ロックオン＆シルバーメインの行動値を0にする→単体攻撃
2ターン目:全体に実数値バリア＆弱点保護→全体攻撃＆自身に与ダメージアップ付与
3ターン目以降:単体強攻撃→全体攻撃＆自身に与ダメージアップ付与(バリアがある限りこの行動)
バリア失効後
1ターン目:ロックオン＆シルバーメインの行動値を0にする→単体強攻撃
2ターン目:カウンター付与→単体強攻撃
3ターン目:単体攻撃→全体攻撃＆自身に与ダメージアップ付与
バリアが失効した時、ダメージを受けるとともに自身を含む全体が弱点撃破状態になる。

大量のシルバーメインと共に手数で押してくるボス。
2ゲージ目以降、通常と違い被弾1回限りではないHP肩代わりの大量のバリアを張るのが特徴。弱点保護もかかるのでホタルをはじめとする撃破パーティと非常に相性が悪い。しかし、このバリアを割ると30%のダメージ+全体弱点撃破により一気に有利になるので、会心系のアタッカーで積極的に攻めていきたい。バリアは敵全体で耐久値共有なので、拡散攻撃や全体攻撃キャラを使うならバリア展開前に取り巻きを倒してしまうより、あえて残しておいた方が効率よくバリアを削れる。

2ゲージ目以降は全体攻撃連打で一気にダメージが嵩むことになる。耐久重視の長期戦だとジリ貧になるので、速攻でバリアを割ってそのまま押し切る方がやりやすいだろう。

カカリア 
敵アイコン_カカリア.webp
弱点:属性_炎.webp属性_雷.webp属性_量子.webp
靭性140
※物理耐性・氷耐性・風耐性・凍結抵抗・行動制限抵抗


1ターン目:単体攻撃→単体攻撃
2ターン目:「氷刃(弱点:属性_炎.webp属性_雷.webp)」を召喚
3ターン目:単体攻撃＆凍結付与→チャージ
4ターン目:高威力全体攻撃

「氷刃」は毎ターン全体攻撃を行う。
3、4ターン目が山場のボス。3ターン目の凍結は2ターンの間行動不能になるので、効果抵抗やデバフ解除が重要になって来る。やたら耐性が多いので、アタッカーは必ず弱点の炎・雷・量子から選ぶこと。
よくある負けパターンとしては3ターン目の凍結付与でヒーラーが凍る→チャージ後の全体攻撃でキャラが落ちる、という流れ。ヒーラーの効果抵抗か速度を盛っておきたい。


靭性120
模擬宇宙・第六世界のボス。3ゲージ制。
キャラを凍結状態にした時、自身と「氷刃」に与ダメージアップ+10％(累積、解除不可)を付与。
凍結状態の敵がいる場合、単体攻撃の代わりに拡散攻撃を行い、攻撃対象の凍結を解除する。また攻撃対象に隣接している凍結状態のキャラがいる場合、もう一度同じ攻撃対象に同じ攻撃を行う。

ゲージ1
奇数ターン:単体攻撃→「氷刃(弱点:属性_炎.webp属性_量子.webp)」を召喚
偶数ターン:単体攻撃＆凍結付与→単体攻撃
1ゲージ目のHPが0になった時、「ブローニャ」を召喚し、自身の行動値を0にする。
ゲージ2
1ターン目:「氷刃(弱点:属性_炎.webp属性_量子.webp)」と「氷刃(弱点:属性_炎.webp属性_雷.webp)」を召喚→単体攻撃＆凍結付与
2ターン目:単体攻撃→チャージ＆与ダメ＋30％
3ターン目:高威力全体攻撃→単体攻撃
ゲージ2のHPが0になった時、定期的に全体攻撃＆凍結付与を行う「終末の氷瀑」を召喚し、自身の行動値を0にする。
ゲージ3
1ターン目:「氷刃(弱点:属性_炎.webp属性_量子.webp)」と「氷刃(弱点:属性_炎.webp属性_雷.webp)」を召喚→単体攻撃＆凍結付与
2ターン目:単体攻撃→チャージ
3ターン目:高威力全体攻撃→単体攻撃＆凍結付与
2ゲージ目が山場。即座に召喚されるブローニャがカカリアを即座に行動させることで被ダメージが嵩む。ご丁寧にカカリアの速度-1に設定されているようで、カカリアがチャージ→ブローニャがカカリアを再行動→カカリアが高威力全体攻撃、という流れを行ってくる。デバフ解除もあって非常に面倒なので、ブローニャを最優先で落としたい。
因みにブローニャを倒さずカカリアを倒し切るとアチーブメントが獲得できる。
「終末の氷瀑」は味方全体に少量のダメージを与え、確率で凍結状態を付与できる。召喚物扱いでフィールドには出てこず、左のアクションバーで確認できる。これによる攻撃はキャラの「攻撃を受けた時」条件を満たさない。
あとは効果抵抗と防御系を祝福で多少盛れていればあまり危険な行動は飛んでこない。

雲騎驍衛・彦卿 
敵アイコン_雲騎驍衛・彦卿.webp
弱点:属性_風.webp属性_雷.webp属性_虚数.webp
靭性180
※氷耐性・凍結抵抗・禁錮抵抗・量子もつれ抵抗


1ターン目:単体攻撃→「飛剣(弱点:属性_雷.webp属性_風.webp属性_虚数.webpのいずれか1つ)」を4本召喚
2ターン目:拡散攻撃→単体攻撃
3ターン目:拡散攻撃→単体攻撃＆凍結付与
4ターン目:単体攻撃→チャージ
5ターン目:高威力全体攻撃
「飛剣」が場に存在する時、自身に弱点保護を付与し、速度+50。
「飛剣」が全て倒された時、彦卿がダメージを受ける。

弱点を突けないと非常に面倒なボスその2。
1ターン目に召喚する「飛剣」は雷・風・虚数のいずれか1つを弱点に持っているが、どれが弱点なのかはその属性で攻撃するまで不明で、3本以下の「飛剣」が召喚された場合弱点が重複することは無い。また、靱性値10であり弱点撃破されると即座に消滅する。行動は毎ターン単体攻撃。
これを倒さない限りは靭性を削ることができない為戦闘時間が伸びがちな上、敵速度の爆増と飛剣による削りも相まって被害が大きくなる。

飛剣は非弱点属性で普通に攻撃して壊すこともできるが、それなりに硬い上に当然撃破ダメージも狙えない。素直に雷・風・虚数のメンバーを並べたい。
…のだがVer.2.2現在の恒常キャラは、虚数はヴェルト、雷は範囲アタッカーのセーバルがいるものの、その他は相性の良いキャラが少なく手持ち次第では対策が取りづらい。開拓者-調和やサンポのバウンド攻撃はターゲット以外は1hitで靱性を削りきれない点に注意。
黄泉や乱破など弱点を無視して範囲・全体攻撃できるキャラや、アナイクスやファイノンなどの弱点付与できるキャラは相性が良い。
ただ、オートにすると弱点の剣を優先的に狙うという裏技なのか表技なのかよくわからない仕様があり、うまく活用すれば範囲攻撃手段が限られていても少ないターンで撃破できる。

いずれにせよ、キャラがある程度揃っていなければ、オートを活用しない限りはゴリ押しするしかないタイプのボスなので、割り切りとガチャ計画が一番大事だったりする。


靭性120
模擬宇宙・第八世界のボス。3ゲージ制。
単体攻撃を行うたびに自身とすべての「飛剣」に冷光という名の与ダメージアップ+10％(累積、解除不可)を付与する。
「飛剣」が場に存在する時、自身に弱点保護を付与し、速度+60。「飛剣」が全て倒された時、彦卿がダメージを受ける。

ゲージ1
1ターン目:単体攻撃&冷光付与→拡散攻撃
2ターン目:単体攻撃&冷光付与→単体攻撃&凍結付与
3ターン目:単体攻撃&冷光付与→チャージ
4ターン目:高威力全体攻撃
ゲージ2
1ターン目:単体攻撃&冷光付与→「飛剣(弱点:属性_雷.webp属性_風.webp属性_虚数.webpのいずれか1つ)」を4本召喚
2ターン目:単体攻撃&冷光付与→拡散攻撃
3ターン目:単体攻撃&冷光付与→単体攻撃&凍結付与
4ターン目:拡散攻撃→チャージ
5ターン目:高威力全体攻撃(この後3ターン目に戻りループ)
ゲージ3
1ターン目:「飛剣(弱点:属性_雷.webp属性_風.webp属性_虚数.webpのいずれか1つ)」を4本召喚→ロックオン
2ターン目:単体攻撃&冷光付与→拡散攻撃
3ターン目:高威力単体攻撃&「飛剣」をすべて消す
上記行動を2回ループした後下記行動に移る
1ターン目:単体攻撃&冷光付与(拡散攻撃・ループ毎に交互に適用)→チャージ
2ターン目:高威力全体攻撃
3ターン目:単体攻撃&冷光付与→単体攻撃&凍結付与
2ゲージ目以降「飛剣」を召喚する。通常と同じく、この「飛剣」を倒していくことが攻略の要となる。これの撃破が遅れると速度アップで次々に累積する与ダメージバフにより、敵全体の攻撃が苛烈になっていく。
チャージ1ターンの高威力全体攻撃の他に3ゲージ目では大技がもう一つ追加され、ロックオンから2ターン後に単体に特大ダメージを与える。このダメージはフィールド上にいる「飛剣」の数が多いほど増えるので、やはり急いで対処したい。
さらに3ゲージ目では一定数の「飛剣」の靱性値が20に増え、攻撃後に凍結付与するようになる。この強化を受けた「飛剣」は弱点属性の攻撃であっても通常攻撃1回では倒せなくなる。早期に弱点撃破するためにはしっかり弱点属性キャラを揃えた上で、範囲攻撃をするかオート仕様(上記の簡易攻略参照)を利用すると良いだろう。
実は「飛剣」の召喚回数に限りがあるので、耐久ができれば最終的には彦卿単体との戦闘に持ち込める。

弱点属性かつ削靱値20の全体攻撃が使える景元、カフカ、セーバル、ブラックスワンや範囲攻撃のできる壊滅キャラ等は相性が良い。
単体対象ではあるが時々凍結付与してくるので、効果抵抗が高くデバフ解除ができるキャラが1人いるとやりやすい。

豊穣の玄鹿 
敵アイコン_豊穣の玄鹿.webp
弱点:属性_炎.webp属性_氷.webp属性_量子.webp
靭性140
※雷耐性・風耐性・凍結抵抗・禁錮抵抗


ゲージ1
1ターン目:「厳風の梢(弱点:属性_氷.webp属性_量子.webp属性_虚数.webp)」を1体召喚→単体攻撃
2ターン目:「黄葉の梢(弱点:属性_炎.webp属性_量子.webp)」を1体召喚→単体攻撃
3ターン目:単体攻撃→全体攻撃
フィールドに既に対応する梢が2体いる時、上記召喚行動の代わりに全体攻撃
段階移行する時、フィールド上の梢は全て倒れる。
ゲージ2
1ターン目:「嘉実の梢(弱点:属性_炎.webp属性_量子.webp属性_虚数.webp)」を1体、「万花の梢(弱点:属性_氷.webp属性_虚数.webp)」を1体召喚
2ターン目:「厳風の梢(弱点:属性_氷.webp属性_量子.webp属性_虚数.webp)」を1体、「黄葉の梢(弱点:属性_炎.webp属性_量子.webp)」を1体召喚
3ターン目:全体攻撃→自身に靭性保護と防御アップ
フィールドに既に対応する梢がいる時、上記召喚行動の代わりに単体攻撃
嘉実が2つ実った時、即時に高威力全体攻撃をし全ての梢を消す
4種もの「梢」を召喚し、連携して攻撃してくるボス。
単体に怒躁デバフを付与する「厳風の梢」、カウンター攻撃と鹿の強化を交互に行う「黄葉の梢」、2ゲージ目では敵全体を回復する「万花の梢」、ボスの全体攻撃ギミック用の「嘉実の梢」が追加される。重要なのは「嘉実の梢」で、2ゲージ目で召喚された後放置しているとボスの3ターン目より前にチャージが完了して全体高威力攻撃をされる。これを優先して倒しておけばこの全体攻撃をされずに済む。

弱点は多少ばらけているが、ボスと「嘉実の梢」に共通する炎、量子がやや有利。
どの梢も放置しておくと地味に厄介なので範囲攻撃でどんどん倒していくのがおすすめ。
アタッカーの行動を制限されると嘉実のチャージを許してしまうことにもなるので、怒躁対策にデバフ解除等は用意しておきたい。


靭性140
模擬宇宙・第七世界のボス。3ゲージ制。
雷耐性、風耐性が削除。
豊穣の玄鹿にバフ効果が付与されるたび、全ての敵に与ダメージアップ+15％(累積、消去不可、上限無し？要検証)を付与する。
段階移行する時、フィールド上の梢は全て倒れる。

ゲージ1
1ターン目:「厳風の梢(弱点:属性_氷.webp属性_量子.webp属性_虚数.webp)」を2体召喚→単体攻撃
2ターン目:単体攻撃→全体攻撃
3ターン目:「黄葉の梢(弱点:属性_炎.webp属性_量子.webp)」を2体召喚→単体攻撃
4ターン目:単体攻撃→全体攻撃
ゲージ2
1ターン目:「黄葉の梢(弱点:属性_炎.webp属性_量子.webp)」を2体、「厳風の梢(弱点:属性_氷.webp属性_量子.webp属性_虚数.webp)」を1体、「万花の梢(弱点:属性_氷.webp属性_虚数.webp)」を1体召喚→単体攻撃
2ターン目:単体攻撃→全体攻撃
3ターン目:単体攻撃→自身のHPを回復、自身に「若木化生(自身のターンが来るたびにHPを4％回復、累積、永続)」を付与
ゲージ3
1ターン目:「黄葉の梢(弱点:属性_炎.webp属性_量子.webp)」を1体、「厳風の梢(弱点:属性_氷.webp属性_量子.webp属性_虚数.webp)」を1体、「嘉実の梢(弱点:属性_量子.webp属性_炎.webp属性_虚数.webp)」を2体召喚→単体攻撃→全体攻撃
2ターン目:自身に靭性保護と防御アップ→単体攻撃→全体攻撃
3ターン目:単体攻撃→単体攻撃→全体攻撃
「嘉実の梢」が2体とも「重い実」を発動した時、行動順を無視して即座に高威力全体攻撃を行い、場の梢が全て死亡する。
模擬宇宙の例に漏れず3ゲージ制。与ダメバフ1層辺りの火力増加量が高いため、道中で必ず耐久系祝福を取ること。
ゲージ1、2は梢の召喚数が増えたことにより攻撃回数が増えている他、厳風と黄葉の梢が攻撃に合わせて持続ダメージを付与してくる。
無理せず取れるようなら祝福で効果抵抗を上げておきたい。また、与ダメバフを付与されすぎると3段階目で飛んでくる必殺技が致死級になる。なるべく量子、次点で炎の範囲攻撃アタッカーを採用し、黄葉の梢を弱点撃破で遅延、もしくは反響も絡めて倒し切っておきたい。
この場合アタッカーにカウンターと持続ダメージが飛んでくるため、耐久役によるケアもしっかりと。

ゲージ3が本番で、ここから1ターン3回行動になる。
また2本召喚される「嘉実の梢」の実が生ると高威力全体攻撃が飛んでくるのは通常と同じだが、その威力に模擬宇宙補正と自己バフが乗って凄まじい威力になる。その上模擬宇宙補正で梢のHPもかなり高く、飛んでくる前に倒すのも難しくなっている。
これに関してはキャラがどうこうというよりは祝福をきちんと取り火力を盛って梢をさっさと壊せるかにかかっている。祝福次第では2本ともまとめて倒したりガン無視で本体だけ狙い続けることも可能。

「星核ハンター」カフカ 
敵アイコン_「星核ハンター」カフカ.webp
弱点:属性_物理.webp属性_風.webp属性_虚数.webp
靭性150
※雷耐性・凍結抵抗


1ターン目:単体攻撃＆感電付与→単体に「支配」を付与＆対象の行動値を0にする
2ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→単体攻撃＆感電付与
3ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→全体攻撃
「支配」状態は他のデバフよりも優先的に解除される。
攻撃を受けた味方が既に感電状態の場合、感電ダメージが発生する。
支配状態の味方キャラか他の敵が感電状態のキャラをメインターゲットとして攻撃した場合、追加攻撃を行う。
弱点撃破された場合、1ターン目の行動に戻る。

初期のボスだけあって行動自体には癖が少ないボス。
1ターン目に飛んでくる「支配」という行動不能デバフが厄介な他、比較的複数対象攻撃が多めな上に感電付与＆その拡散、そして感電触発によってとにかく手数が多く、チーム全体のHPの減りは早め。
デバフの全解除はフォフォ(とターゲット次第でリンクス)以外は不可能なので諦めて、支配を解除しつつ殴っていきたい。
確実に狙えるものでは無いが、リンクスや符玄の「事前にかけておくデバフ抵抗効果」の付与や効果抵抗を高めたキャラならば、支配を弾きつつ行動値短縮の恩恵だけを受けられる。モーディスやファイノン(カスライナ)は行動制限系デバフに完全に抵抗する能力を持っているので、アタッカーとしておすすめ。


靭性150
模擬宇宙・第五世界のボス。3ゲージ制。
味方の感電ダメージが触発するごとに、与ダメージバフ+2.0％(累積、解除不可)を自身に付与

ゲージ1
1ターン目:単体攻撃＆感電付与→単体に支配付与＆対象の行動値を0にする。
2ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→単体攻撃＆感電付与
3ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→全体攻撃
1ゲージ目のHPが0になった時、自身の行動値を0にする。
ゲージ2
1ターン目:単体攻撃＆感電付与→2人に心理暗示付与＆アクションバーに「公開」を追加する。
2ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→全体攻撃
3ターン目:(確認できてません)
心理暗示状態は他のデバフよりも優先的に解除される。
公開はフィールドには出ず、行動値が0になった時、心理暗示状態のキャラの心理暗示を解除し、支配状態にする。
2ゲージ目のHPが0になった時、自身の行動値を0にする。
ゲージ3
1ターン目:単体攻撃＆感電付与＆感電状態のキャラにダメージ→3人に心理暗示付与＆アクションバーに「公開」を追加する。
2ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→単体攻撃＆感電付与＆感電状態のキャラにダメージ
3ターン目:拡散攻撃＆メインターゲットが感電状態の場合、左右の味方に感電状態を付与→全体攻撃
支配と感電という2つのデバフを使いこなす点は通常と変わらず、ゲージが進むごとに支配されるキャラが多くなっていく点が非常に厄介。
ただし2ゲージ目以降は支配されるまでに猶予があり、ヒーラーの戦闘スキルなどで順番に解除可能な他、フォフォやリンクスでいっぺんに解除するのも有効。感電より優先して解除されるので祝福などで速度を盛ったりすれば対処はしやすい。
どちらかというと怖いのは感電による与ダメージアップ。溜まる速度が見た目以上に早く、いつの間にか凄まじい火力で殴ってくるようになる。
しかしそこは模擬宇宙、存護や豊穣のオートデバフ解除があればギミックをほぼ無視でき全く怖くなくなる。特にキャラが揃っていないような場合は豊穣の運命の反響構音がデバフに強いのでおすすめ。

スウォーム・真蟄虫 
敵アイコン_スウォーム・真蟄虫.webp 敵アイコン_幼蟄虫.webp 敵アイコン_次蟄虫.webp
弱点:属性_氷.webp属性_量子.webp属性_虚数.webp
靭性160


2ゲージ制。

ゲージ1
1ターン目:「幼蟄虫(弱点:属性_量子.webp属性_虚数.webp)」を2体召喚→単体攻撃＆風化2層付与
2ターン目:全体攻撃＆風化付与→単体攻撃＆風化2層付与
3ターン目:単体攻撃＆風化触発→全体攻撃＆風化付与
ゲージ2
1ターン目:「幼蟄虫(弱点:属性_量子.webp属性_虚数.webp)」を2体と「次蟄虫(弱点:属性_物理.webp属性_炎.webp属性_虚数.webp)」を1体→単体攻撃＆風化2層付与
2ターン目:全体攻撃＆風化付与→「強襲準備(チャージ)」
3ターン目:「スウォーム強襲(高威力全体攻撃＆風化付与、フィールド上にいる虫の数だけダメージ増加)」
繁殖の運命を体現したような、召喚特化型のボス。のように見えて、おまけのように付けられた風化がとても痛い。
1ターン目に召喚される幼蟄虫は自身でも幼蟄虫を召喚(エフェクト上は「分裂」だが、分裂元のHPや靭性に関わらず新品の状態でフィールドに出現)する為、あっという間にフィールドが虫に埋め尽くされる。この雑魚も風化付与を行ってくるので、手数もあってとにかくHPが減らされやすい。
やはり対策としてわかりやすいのは雑魚処理。繁殖の虫の雑魚エネミーの共通点として、死亡時に「虫の断末魔」という敵全体ダメージ＆被ダメ上昇デバフ(＋10%、2ターン)を撒いてくれる特徴がある。
雑魚処理が結果的に他の雑魚処理とボスのHP削りにも貢献できるので、積極的に雑魚を狩っていきたい。2ゲージ目の高威力全体攻撃は場に残っている雑魚の数だけ威力が上がるので、耐久面でも役立つ。慣れてきたらわざと雑魚を召喚させて一気に仕留めるなども狙っていこう。
その他、この爆発はデバフ付きのスキルとして処理されるので、弱点は合わないが黄泉がいる状態で雑魚を倒すと残夢のスタックが凄い勢いで溜まっていく。


靭性180
模擬宇宙/宇宙の蝗害のボス。3ゲージ制。
宇宙の蝗害及び黄金と機械では氷弱点が削除。行動制限抵抗が追加。
フィールドに虫が召喚されるたび、全ての敵に与ダメージアップ+8％(累積)を付与

ゲージ1
1ターン目:「幼蟄虫(弱点:属性_量子.webp属性_虚数.webp)」を2体召喚→単体攻撃＆風化2層付与
2ターン目:全体攻撃＆風化付与→単体攻撃＆ダメージ触発
3ターン目:単体攻撃＆風化2層付与→全体攻撃＆風化付与
1ゲージ目のHPが0になった時、自身の行動値を0にする。
ゲージ2
1ターン目:「幼蟄虫(弱点:属性_量子.webp属性_虚数.webp)」を2体と「次蟄虫(弱点:属性_物理.webp属性_炎.webp属性_虚数.webp)」を1体召喚→単体攻撃＆風化2層付与
2ターン目:全体攻撃＆風化付与→単体攻撃＆風化ダメージ触発
3ターン目:(確認できていません)
2ゲージ目のHPが0になった時、自身の行動値を0にする。
ゲージ3
1ターン目:「スウォーム・真蟄虫(スペック)」を1体召喚する。このスウォーム・真蟄虫(スペック)はHPが1ゲージであり、本体と同じ弱点を持ち、1ターン目の行動では「スウォーム・真蟄虫(スペック)」を1体召喚する代わりに「幼蟄虫(弱点:属性_量子.webp属性_虚数.webp)」を2体と「次蟄虫(弱点:属性_物理.webp属性_炎.webp属性_虚数.webp)」を1体召喚する。
2ターン目:全体攻撃＆風化付与→単体攻撃＆風化2層付与。召喚された「スウォーム・真蟄虫(スペック)」は単体攻撃＆風化2層付与の代わりに「強襲準備(チャージ)」を行う。
3ターン目:単体攻撃＆風化2層付与→「強襲準備(チャージ)」。召喚された「スウォーム・真蟄虫(スペック)」は「スウォーム強襲(高威力全体攻撃、フィールド上にいる虫の数だけダメージ増加)」→単体攻撃＆風化2層付与。
4ターン目:「スウォーム強襲(高威力全体攻撃＆風化付与、フィールド上にいる虫の数だけダメージ増加)」→単体攻撃＆風化触発。召喚された「スウォーム・真蟄虫(スペック)」は1ターン目の行動に戻る。
本体は4ターン目の行動終了後、2ターン目の行動に戻る。
模擬宇宙の例に漏れず3ゲージ制で、バフのスタックが早くあっという間にすさまじい火力になる。道中で必ず耐久系祝福を取ること。
ゲージ1、2は通常のものとあまり変わらない。本体の攻撃、召喚された虫の攻撃、風化と手数が非常に多いので、回復と風化解除は適切に。2ゲージ目の次蟄虫によってヒーラーが怒躁状態をもらって満足に動けず壊滅という流れが怖いので、なるべく迅速に処理するか、効果抵抗系かデバフ解除系の祝福を用意しておきたい。

ゲージ3が本番。なんとボスが1体増える上にチャージ＆高威力攻撃が解禁され、連続で降ってくる高威力全体攻撃で一気にHPを持っていかれる。
本体だけ倒せばOKではなく分裂したもう一体の真蟄虫もちゃんと倒さなきゃダメ。片方を集中して倒すか取り巻きごと殴り自爆ダメージを稼ぎつつ同時に削っていくかは祝福と選択運命次第。Dr.レイシオ軸の愉悦ならリルタ重力で片方を封じ込めたり、ゼーレ軸の巡狩で1匹ずつ狩っていくのもあり。
チャージ攻撃は先に取り巻きを減らせばダメージが減る。耐久系祝福が上手く取得できていない場合は取り巻き処理を優先すること。

階差宇宙/楽園漫記の次元界IIボスとしても登場することがある。
閾値プロトコルの補正により取り巻きの耐久力も上がるため、最後に幼蟄虫が残ってしまうと、2ターンおきの増殖（次分裂）を止められずループにハマって詰む。

対策としては倒す順序を意識する。
真蟄虫の「増殖」で生まれた幼蟄虫は親撃破と同時に死亡するが、「次分裂」で生まれたものは死亡しない。
Wave3になったら次分裂産のHPを適度に削り、放置して親を集中攻撃。親撃破と同時に増殖産が全滅するので、すかさず割り込み必殺技でトドメを刺す。
弱点撃破による遅延も有効活用するといい。

アルジェンティ 
敵アイコン_アルジェンティ.webp
弱点:属性_物理.webp属性_炎.webp属性_氷.webp
靭性160
※行動制限抵抗


1ゲージ目
1ターン目:「槍先(弱点:属性_物理.webp属性_炎.webp)」、盾(弱点:属性_物理.webp属性_雷.webp)」、「叙勲(弱点:属性_物理.webp属性_氷.webp)」のうちランダムで2体召喚→単体攻撃
2ターン目:自身以外のランダムな敵1体に「魂の解放(3ターン)」を付与→全体攻撃
3ターン目:単体攻撃→拡散攻撃
2ゲージ目
1ターン目:「槍先(弱点:属性_物理.webp属性_炎.webp)」、「盾(弱点:属性_物理.webp属性_雷.webp)」、「叙勲(弱点:属性_物理.webp属性_氷.webp)」のうちランダムで4体召喚→自身以外のランダムな敵1体に「魂の解放」を付与
2ターン目:拡散攻撃→全体攻撃
3ターン目:自身以外のランダムな敵1体に「魂の解放」を付与→全体攻撃
「槍先」は毎ターン全体攻撃を行う。「魂の解放」状態なら与ダメージ1.5倍。死亡時、敵全体に物理ダメージを与え、アルジェンティ含め物理弱点の敵の靭性を10削る。「魂の解放」状態ならこのダメージがアップし、削る靭性は20になる。
「盾」はアルジェンティにバリアを付与する。「魂の解放」状態なら代わりに敵全体にバリアを付与する。死亡時、倒したキャラにバリアを付与する。「魂の解放」状態なら代わりに味方全体にバリアを付与する。
「叙勲」はアルジェンティに与ダメージアップ(12％、累積)を付与する。「魂の解放」状態なら一度に与える層数が増加する。死亡時、倒したキャラに与ダメージアップ(累積)を付与する。「魂の解放」状態なら一度に与える層数が増加する。

いくつもの彫刻を召喚し、彫刻からのバフを受けながら攻め立ててくるボス。
自身もそこそこ速く、知恵キャラらしく拡散と全体攻撃が多めで純粋にチーム全体の被弾量が高い。全体攻撃に強い耐久キャラを使いたい。

彫刻は全体攻撃の「槍先」、バリア付与の「盾」、バッファーの「叙勲」の3種類。どれもアルジェンティが行う魂の解放を付与された場合行動が強化される。盾のバリアはジェパードと同じ1回のみ無敵タイプ。
特に魂の解放の付きの槍先の火力は本体以上で、放置しているとあっという間にHPを削られてしまう。

この手のボスの例に漏れず、彫刻を倒すと本来敵がもらう恩恵をこちらが受けることができる。本体と彫刻は全て物理弱点が共通しているため、本人を含む物理かつ範囲攻撃のできるアタッカーだと戦いやすい。後述の通り「叙勲」が非常に厄介なので、優先的に倒せるよう物理か氷のアタッカーは必ず編成しておきたい。どうしても適切なキャラがいなければ、開拓者-壊滅でも良い。

「叙勲」のバフは2ターン有効だが、無限に重ね掛け可能かつ有効ターンが更新される。彫刻はいくら倒してもキリがないが、かといって放置すると大量にバフをかけられなすすべもなく全滅してしまう。彫刻を瞬殺できる程度の火力があれば問題ないが、そうでなければ長期戦になるほど不利になっていく。短期決戦が難しければバフ解除要員を必ず一人は入れておこう。ペラはスキルでこまめにバフ解除でき氷弱点を突ける、羅刹は必殺技でしか解除できないがヒーラーを兼ねられるとそれぞれにメリットがある。枠に余裕があれば両方入れてもいい。なお、バリアが残っているとそちらにバフ解除が使われてしまうため、破ってからバフ解除を行うこと。

攻撃は痛いが、幸いアルジェンティ自身の耐久はそれほどでもなく、彫刻を倒せばバフをくれるため、バッファーを省いてパーティを耐久寄りにするのも一つの手。


靭性160
模擬宇宙/黄金と機械のボスの一人。3ゲージ制。
段階移行する時、フィールド上の彫刻は全て倒れる。
アルジェンティが全体攻撃「純美の勇気賛歌」を発動するたび、与ダメージ+12％(累積、永続、解除不可)を得る。

1ゲージ目
奇数ターン:単体攻撃→ランダムに彫刻を2体召喚
偶数ターン:拡散攻撃→ランダムに彫刻を2体召喚
フィールドの敵が既に5体(アルジェンティ+彫刻4体)いる場合、召喚の代わりにランダムな彫刻1体を「魂の解放」状態にする。
2ゲージ目
1ターン目:単体攻撃→ランダムに彫刻を4体召喚
2ターン目:拡散攻撃→ランダムに彫刻を4体召喚
3ターン目:全体攻撃→ランダムに彫刻を4体召喚
フィールドの敵が既に5体(アルジェンティ+彫刻4体)いる場合、召喚の代わりにランダムな彫刻1体を「魂の解放」状態にする。
2ゲージ目のHPが0になった時、4体の「槍先(弱点:属性_物理.webp属性_炎.webp)」を召喚する。
3ゲージ目
1ターン目:全ての彫刻を「魂の解放」状態にする。→単体攻撃
2ターン目:全体攻撃→全ての彫刻のHPを全回復する。
3ターン目:拡散攻撃→単体攻撃
4ターン目:全体攻撃→
5ターン目:4体の「槍先(弱点:属性_物理.webp属性_炎.webp)」を召喚する。→全ての彫刻を「魂の解放」状態にする。
6ターン目:単体攻撃→全体攻撃
以降、5ターン目と6ターン目の行動をループする。
フィールドの敵が既に5体(アルジェンティ+彫刻4体)いる場合、召喚の代わりに全ての彫刻のHPを全回復する。
模擬宇宙の例に漏れず3ゲージ制。物量攻め一辺倒。
基本は通常のボス時と同じではあるがとにかく彫刻の召喚回数が凄まじく、あっという間にフィールドを埋め尽くされる。

大量の祝福を取れる高難易度コンテンツである黄金と機械で戦うことを前提としている為か彫刻の方も硬くなっている。
3ゲージ目ではひたすら槍先を召喚して全体攻撃を連打し、アルジェンティは彫刻のHPを全回復する行動も取る。他のボスも持つ累積与ダメージアップこそ1ゲージ目でストックを溜めないこともありあまり気にならないが、防御系祝福が薄いとそんな些細なことは関係無く槍先の全体攻撃連打であっという間にHPを削り取られてしまう。

とはいえ戦う場所が黄金と機械なので、ゲームルールとサイコロを理解しきちんと祝福を取っていければどの運命でも火力面・耐久面で影響は出にくい。
強いて言うなら同時実装された全体攻撃に優れ片っ端から彫刻を一掃できる知恵、大量の彫刻を足掛かりに再行動を連打できる巡狩、敵が多いほど持続ダメージ回数が増え反響が回しやすくなる虚無は比較的与しやすい。

浮煙 
敵アイコン_浮煙.webp
弱点:なし
※行動制限抵抗


浮煙のターン:敵全体の行動値を0にする
ボス自身を直接攻撃することは出来ず、同時にフィールドに現れる他の敵を倒すことによってHPを減らせる。
敵を倒す毎に決まった割合ずつ削れるので、特に難しいことはなくフィールド上の敵を全て倒せばクリアとなる。
スキルは敵全員を即時行動させるというシンプルなものだけだが、敵の数が多い場合は特に被弾が増えることに注意。

敵の行動数が増えることから、クラーラなどカウンターキャラと相性が良い。
アベンチュリン、三月なのかもバリアで味方を守りつつ反撃が出来る。
持続ダメージ編成も比較的相性が良い。


1ゲージ目
浮煙のターン:敵全体の行動値を0にし、与ダメージアップ+6%を付与
2ゲージ目
浮煙のターン:敵全体の行動値を0にし、速度アップ+6%を付与
3ゲージ目
浮煙のターン:敵全体の行動値を0にし、与ダメージアップ+6%と速度アップ+6%を付与
階差宇宙のボスのうちの一体。ボス(スペック)の例に漏れず3ゲージ制。
行動ごとに敵全体を即時行動させるのは同じだが、さらに与ダメージアップと速度アップ(累積、解除不可)を敵全体にかける。行動数と手数で攻めるタイプ。
通常と異なりバグ精鋭を呼び出すのが特徴で、数もそれなりに出てくるので要求火力は他のスペックボスと遜色無い。
連続行動による攻撃が同じキャラに集中することがあるので、割り込み回復などがあるとやりやすい。

ゲージ1では雑魚のみ、ゲージ2では記憶域ミーム「怒りの抜け殻」、ゲージ3では守護者の影、宇宙からの炎(バグ)、宇宙からの氷(バグ)を召喚する。
ゲージ2以降は精鋭敵と雑魚がHP共有している。2024/06/26の調整で行動遅延持ちの永冬の災影は召喚しなくなった。
ゲージ3ではすべての敵がHP共有している。浮煙のターンごとに5体が動くことに注意。
フィールド上にほぼ常に敵が5体が出てくるので範囲アタッカーが効率良く戦える。また、召喚する敵の弱点の都合で量子キャラが有利。
推奨運命は当然対多数戦に強い知恵。敵を倒して再行動の取りやすい巡狩、大量の「胞子」を撒き散らして片っ端からダメージを与えられる繁殖も強い。反面1体1体のステータスは高くない為、火力を出すまでに手間がかかる壊滅や記憶は戦いづらい。

記憶域ミーム「死へ向かうのは何物」 
敵アイコン_記憶域ミーム「死へ向かうのは何物」.webp
弱点:属性_炎.webp属性_風.webp属性_虚数.webp
靭性240
※凍結抵抗・量子もつれ抵抗
名前が長い為「ネムリ」と呼ばれることが多い。


2ゲージ制。

ゲージ1
1ターン目:単体攻撃→全体攻撃
2ターン目:単体攻撃→「日没」状態に移行(味方が通常攻撃・戦闘スキル・必殺技を使うたびにカウントを1つ溜め、3カウント目の行動を行ったキャラを即座に「夢死」状態にする)
3ターン目:全体攻撃→自身に「鋭い弔辞(攻撃力+100％、1ターン)」付与
ゲージ2
1ターン目:「夜の到来」状態に移行(味方のEPを全回復し、通常攻撃・戦闘スキル・必殺技を使ったキャラを最大2人までターゲットする)
2ターン目:ターゲットしたキャラを「夢死」状態にする→単体攻撃
3ターン目:単体攻撃→自身に「鋭い弔辞」付与
4ターン目:全体攻撃→単体攻撃
キャラクターが「夢死」状態になった時、対応する「永眠の墓碑(弱点:属性_炎.webp属性_風.webp属性_虚数.webp)」を召喚する
永眠の墓碑を壊すと対応するキャラはHP半減、EP全回復の状態でフィールドに復帰する
疑似的な即死攻撃によってこちらの行動を縛るその名の通り「死」をテーマとしつつ、そんなことは関係無くバフを乗せた攻撃が滅茶苦茶痛いボス。
やたらと靭性が硬く、弱点撃破によるダメージは狙いづらい。

1ゲージ目では3回目の行動を行ったキャラを即座に、2ゲージ目では技を使用してから行動したキャラ最大2人をターゲットし次のミームのターンが回ってくると同時に、対象を「夢死」という特殊な行動不能状態に移行させる。
この「夢死」状態のキャラはHPが0の死亡状態として扱われ、バフは乗らず回復もされず、必殺技も使用できずターンも回ってこない。ただし普通の死亡と違いそのキャラが展開している結界型のバフなどは解除されない。
またキャラクターが「夢死」状態になると同時にミームの横に召喚される永眠の墓碑は攻撃などを一切行わず、靭性30と特殊なHPを持つ。HPは敵レベルに関わらず5マスで固定だが、ダメージの大きさやヒット数に関係無く、攻撃判定1回で1マスずつのみ減る。弱点撃破時や敵ターンの持続ダメージ発生でも減らせる。性質としてはナイトメア劇団・エクセスウェルダンのコンロ値に近いダメージ発生減の数だけを見るタイプ。よって同じく持続ダメージは有利。

即死攻撃とはいうもののようするにやっていることはスヴァローグのマニピュレーターユニットとほぼ同じで特殊な行動不能にしているだけなので、弱点撃破や持続ダメージを絡めて墓碑をさっさと壊せばほぼ損失無く戦える。しかし時間経過で解除されることがない性質上、全員が夢死か戦闘不能のいずれかとなれば敗北扱いとなる。
また前述の通り結界系バフは解除されないので、ルアン・メェイやアスターは機能停止しにくい。耐久枠では符玄ならダメージ肩代わりを機能させたまま本人はHP0なのでダメージを無視するという裏技じみた挙動になる。
なおファイノンが変身中の場合、強制的に変身を解除した上で夢死状態になる。
対象がランダムであるマニピュレーターユニットと違って対象を決めるルールが明確でこちらで調節できるため、1ゲージ目、2ゲージ目共に必殺技で行動順を調整して夢死状態になっても被害が少ないキャラを狙わせるのが定番。

むしろ怖いのは3ターン目に使う攻撃力アップ+100%バフ(1ターン持続)。ダメージが倍近くなるので、特に裏庭の終盤のような高レベルで出現した場合防御の薄いアタッカーが狙われると本当に即死する可能性も高い。
この攻撃バフは解除可能なので、ミームを弱点撃破するか羅刹などで解除してしまうのが手っ取り早い。バフ解除を用意出来ない場合はバリアで即死を防いだり開拓者-存護の挑発で攻撃を吸うのが無難。

永眠の墓碑は行動回数の少ないキャラだと壊しづらい為、ブラックスワンを軸とした持続ダメージパーティだと戦いやすい。
また2ゲージ目では「夜の到来」状態移行時と夢死解除時にそれぞれEPを全回復してくれる点に着目し、必殺技の火力が高いアタッカーはわざと夢死状態になった後に他キャラで解除しもう一回必殺技を叩き込むというムーブも狙い目。復帰時はHPが半減されており「鋭い弔辞」も近いので、本当の即死に注意。

行動できる味方が1人の状態で倒すとアチーブメントが獲得できる。普通であれば3人が戦闘不能または夢死である必要があるというなかなか厳しい条件だが、ファイノンの変身中に倒しても達成可能。確かに1人だけど……


靭性240
模擬宇宙・第九世界のボス。3ゲージ制。
スキルの「哀しい弔辞(与ダメージ+50%、1ターン)」と同じタイミングでさらに与ダメージアップ+12％(累積、解除不可)を付与し、永眠の墓碑のHPを1マス増やす。
段階移行時に「夢死」状態の味方は解放され、ボスの行動値が0になる。

ゲージ1
1ターン目:全体攻撃→自身に「哀しい弔辞」付与
2ターン目:単体攻撃→「日没」状態に移行
3ターン目:全体攻撃→単体攻撃
ゲージ2
1ターン目:単体攻撃→「夜の到来」状態に移行し、自身に弱点保護(1ターン)を付与
2ターン目:ターゲットしたキャラを「夢死」状態にする→全体攻撃
3ターン目:単体攻撃→自身に「哀しい弔辞」付与
ゲージ3
1ターン目:単体攻撃→「夜の到来」状態に移行し、自身に弱点保護(1ターン)を付与
2ターン目:ターゲットしたキャラを「夢死」状態にする→自身に「哀しい弔辞」付与
3ターン目:全体攻撃→「日没」状態に移行
キャラクターが「夢死」状態になった時、対応する「永眠の墓碑(弱点:属性_炎.webp属性_風.webp属性_虚数.webp)」を召喚する
永眠の墓碑を壊すと対応するキャラはHP半減、EP全回復の状態でフィールドに復帰する
基本的なルールは通常種と変わらないが、夜の到来時に弱点保護がかかるようになっている。
模擬宇宙ボス共通ギミックの累積する与ダメージアップと同時に、永眠の墓碑のHPも累積して増えていく(初期HP4マス)。よって時間をかけるほど「夢死」から味方を助け出すのが大変になりジリ貧になりやすい。味方4人全員が「夢死」になってしまうと戦闘失敗なので、耐久重視の長期戦は推奨できない。

ボスの攻撃自体は単純で、攻撃が痛いなら1ターン限定の与ダメージアップ+50%バフは弱点撃破かバフ解除スキルで解除できる。
2ゲージ目以降は「夜の到来」状態のターンのみ弱点保護される。弱点撃破で「夢死」行動を回避することはできない。
3ゲージ目では「日没」と「夜の到来」の両方を使うので「夢死」による妨害が激化する。この頃には永眠の墓碑のHPも増えているので、味方の人数を制限されながら戦うことになる。
結界型バフを持つキャラや手数の少ないキャラなど、「夢死」にされても影響の少ない味方を行動順によってコントロールするのが大事。
「夢死」からの復帰時とミームが「夜の到来」状態になる時に味方のEPが全回復するので、これを利用して必殺技が重要なキャラの必殺技回数を増やすといったことも出来る。
運命選択は攻撃の手数が多く弱点属性が一致するDr.レイシオとトパーズ＆カブを軸とした愉悦、永眠の墓碑のHPを減らすのが得意な虚無、必殺技を連発できる知恵が向いている。逆にダメージでない方法で即死させてくる為壊滅・存護・豊穣は苦しい。
手持ち次第では多少のシナジーの無さを無視して虚無の運命を選び、運命の反響で付与する持続ダメージで墓碑を壊しに行くことも考えたい。

「星核ハンター」サム 
敵アイコン_「星核ハンター」サム.webp
弱点:属性_雷.webp属性_量子.webp属性_虚数.webp
靭性200
※行動制限抵抗


1ターン目:拡散攻撃
2ターン目:「二次燃焼」状態に突入し「熔火フィールド」を展開→拡散攻撃
「二次燃焼」状態中
奇数ターン:単体攻撃→全体強攻撃＆燃焼付与
偶数ターン:全体攻撃→拡散攻撃
サムが「二次燃焼」状態でも弱点撃破状態でも無い場合、靭性保護状態になる。
「二次燃焼」中のサムは速度+50%、「熔火エネルギー」を5つ獲得し、行動する度にサム自身のHPを少量消費する。
「熔火フィールド」内にいる味方キャラがSPを消費すると、消費したSPの数に応じた割合ダメージを受ける。このダメージでは戦闘不能にならない。また他のキャラを回復する場合、治癒量が激減(-90％)する。
「熔火フィールド」内にいる味方がSPを消費して攻撃を行うと、サムの「熔火エネルギー」が減少し、その攻撃に応じた炎属性固定ダメージ(本来のダメージの30%)を追加で与える。
「熔火エネルギー」が0になる、或いは弱点撃破状態になると「二次燃焼」と「熔火フィールド」が解除されると同時に、サムに被ダメージアップデバフ(＋50％、1ターン)が付与され、SPが全回復する。
「SPを使って攻撃する」ことが半必須になるボス。ピノコニ―のボスの例に漏れずHPも速度も高く靭性も200と硬い代わりに、ギミック解除で恩恵があるタイプ。後述するフィールドを展開していない間は靭性保護まで付いており、ギミック無視での攻略は至難。

開始及び弱点撃破状態から復帰後の2ターン目に展開する「熔火フィールド」の対処が鍵。ここにギミックが詰め込まれている。
まずこの状態になるとサムの靭性保護状態が解除され、サムの速度が爆増(1.5倍)し、サムに5層の「熔火エネルギー」が付与され、本来青白く光っているSPがオレンジ色に燃え、他者を回復する際の治癒量が激減する。

フィールド展開中は他キャラへの回復量が激減する為、ヒーラーのみ採用だと長期戦が難しい。
サム本体の火力は見た目の派手さほどには高くないが、速度が非常に高い為被弾回数が多く、キャラが燃焼したSPを使うごとに固定ダメージを受けるのでHPの減り自体はかなり早い。燃焼による持続ダメージもある。
フィールド展開中のサムは行動する度に自身のHPを僅かに消費するが、消費量が本当に僅かなのと治癒力の弱体化によって耐久が厳しい事もあり、これをメインダメージソースにするのは現実的ではない。

フィールドの解除条件は「熔火エネルギー」を0にするか、サムの弱点撃破。解除に成功した場合サムに1ターン持続の被ダメージアップデバフが付与され、SPが最大値まで回復する。
「熔火エネルギー」を減らすには、「SPを使用した行動で敵にダメージを与える」必要がある。もちろん必殺技は駄目で、鏡流、キャストリス、長夜月のようにSPを消費しない戦闘スキルや刃と青雀のように戦闘スキルでSPを消費して「通常攻撃を強化する」のも駄目。
丹恒・飲月は逆に強化通常攻撃が「戦闘スキルを使って通常攻撃を強化する」判定では無い為相性が良い。むしろ熔火エネルギーはSPを複数回消費した場合その数だけ減る、しかも逆鱗を消費して燃えるSPを使わず熔火エネルギーを削れるなど良い事ずくめ。もちろん逆鱗を使えない場合は燃焼SPのダメージを最大3回もらうので落ちやすくなる為、残りのエネルギーをどう削るかはきちんと考える必要がある。
それ以外では基本的に1ずつ減らしていくことになる。アタッカー2人採用も視野に入れたい他、寒鴉はSPを使ってエネルギーを減らしながらSPを供給できるので相性良好。

また、バリアは治癒量ダウンの影響を受けないためヒーラーよりも耐久補強としての優先度が高い。…のだが、現状実装されているバリアキャラは限定星5のアベンチュリンと恒常星5のジェパード以外はいまいち相性が良くない。羅刹など単独の回復性能が高いキャラがいないならば、耐久枠を2人にしフィールド対策に重きを置くのが無難だろう。

フィールドの解除に成功した時、サムへの被ダメデバフ付与に加えてSPを全回復してくれる。如何せんサムは速いので被ダメデバフは活かしづらいが、このSP供給により多少SP面で無理のある編成でも回せる可能性もあるので、高速アタッカーや低速型ブローニャを扱えるなら考慮に入れたい。


靭性240
階差宇宙/人間喜劇のボスのうちの一体(Ver.2.6まで)。3ゲージ制。
「二次燃焼」中にサムが攻撃してHPを失うたび、自身に与ダメージ+3%(累積、解除不可)を付与する。
段階移行時に行動値が0になる。

ゲージ1
1ターン目:拡散攻撃
2ターン目:「二次燃焼」状態に突入し「熔火フィールド」を展開→拡散攻撃
「二次燃焼」状態中
奇数ターン:単体攻撃→全体攻撃&燃焼付与
偶数ターン:全体攻撃→拡散攻撃
ゲージ2
1ターン目:「二次燃焼」状態に突入し「熔火フィールド」を展開→単体攻撃＆ロックオン
2ターン目:ロックオン先に単体強攻撃→全体攻撃
3ターン目:拡散攻撃→全体攻撃&燃焼付与
4ターン目:全体攻撃→単体攻撃&ロックオン(2ターン目に戻りループ)
ゲージ3
1ターン目:「二次燃焼」状態に突入し「熔火フィールド」を展開→単体攻撃&ロックオン
2ターン目:ロックオン先に単体強攻撃→全体攻撃
3ターン目:拡散攻撃→全体攻撃&燃焼付与
4ターン目:全体攻撃→単体攻撃&ロックオン(2ターン目に戻りループ)
サムが「二次燃焼」状態でも弱点撃破状態でも無い場合、靭性保護状態になる。
「二次燃焼」中のサムは速度+50%、「熔火エネルギー」を5つ獲得し、行動する度にサム自身のHPを少量消費する。
「熔火フィールド」内にいる味方キャラがSPを消費すると、消費したSPの数に応じた割合ダメージを受ける。このダメージでは戦闘不能にならない。また他のキャラを回復する場合、治癒量が激減する。
「熔火フィールド」内にいる味方がSPを消費して攻撃を行うと、サムの「熔火エネルギー」が減少し、その攻撃に応じた炎属性固定ダメージを追加で与える。
「熔火エネルギー」が0になる、或いは弱点撃破状態になると「二次燃焼」と「熔火フィールド」が解除されると同時に、サムに被ダメージアップデバフ(1ターン)が付与され、SPが全回復する。
模擬宇宙ボス共通の与ダメージバフは数値は3%と低いが高速行動で層を重ねてくるタイプ。二次燃焼状態を早期に解除することがより重要になる。

2ゲージ目以降にロックオン付きの単体強攻撃が増えている。この攻撃は「熔火エネルギー」の層数が多いほど威力が上がる。また、単体攻撃→次ターンに単体強攻撃→全体攻撃と連続で同じキャラが攻撃されるため、割り込みでバリアや回復ができると良い。
3ゲージ目ではさらに実質最大HPを減少させるギミックがある。二次燃焼中に燃えるSPを消費するか燃焼ダメージを受けると、同じ分の回復できる最大HPが減らされる。強制的に低HPとなるので連続攻撃されるとキャラが落ちやすい。バリアの他に一回限り蘇生の祝福などもあると事故防止に良いだろう。

攻略方法としては通常と同じく5回「SPを使って攻撃」するか、あるいは弱点撃破で強化状態を終わらせることで対処したい。
耐久はバリアキャラ、あるいは大回復&割り込み回復を持つ羅刹等が適している。

「十の石心」博戯の砂金石 
敵アイコン_「十の石心」博戯の砂金石.webp
弱点:属性_物理.webp属性_氷.webp属性_雷.webp
靭性150
※虚数耐性・行動制限抵抗


2ゲージ制。

1ゲージ目
奇数ターン:単体攻撃→全体攻撃＆EP10減少
偶数ターン:5回のバウンド攻撃→「ギャンブルタイム」に入る。仕様は後述
2ゲージ目
1ターン目:8回のバウンド攻撃→単体攻撃
2ターン目:全体攻撃＆EP10減少→「博打の宴」に入る。仕様は後述
3ターン目:単体攻撃→バウンド攻撃(2ターン目に戻りループ)
1つ前のターンで「博打の宴」に敗北したキャラがいる場合、3ターン目の単体攻撃の代わりにそのキャラをロックオンし、高威力単体攻撃＆禁錮付与
誰が呼んだかボスンチュリン。Ver.2.1初出ではあまりの強さゆえかリリース3日目に行動パターンやステータスが調整されたほど。このページには弱体化後のものを表記する。
ギャンブラーというキャラ設定を反映してか、ギャンブルの結果が勝負の鍵を握る。
素の状態では耐久が非常に高く、バフを得ずに戦えば長期戦は必至。また速度も高く弱点撃破程度の遅延ではほとんど影響を受けない。
ギャンブルに確実に勝つ手段イカサマを持っているかが大きく影響するといっても過言ではない。

「ギャンブルタイム」では選ばれたキャラ1人が行動値0のギャンブルデュエル状態(以下デュエル)になり、博戯の砂金石には攻撃できなくなる。この対象は通常通りヘイト値が参照される。選ばれなかったキャラはギャンブル中のみ行動不能になる。
また、ダメージを受けず行動しないサイコロ型エネミー「オールオアナッシング」が2体召喚される。サイコロは登場と同時に緑の数字を表示し、これが博戯の砂金石の出目になる。相手の出目の最高値は9。
デュエル中のキャラはサイコロを攻撃することができ、攻撃を受けたサイコロはオレンジ色で1~6までの数字をランダムに表示する。この出目が味方側の「ポイント」となる。割り込み行動を入れた場合はその回数だけサイコロを更に振ることができ、ポイントが加算される。10以上は宝石マークに変わりそれ以上加算されなくなる。サイコロを攻撃しなかった場合のポイントは0。
このポイントが博戯の砂金石の出目の合計値を上回るとギャンブルに勝利、下回ると敗北となる。引き分けの場合効果なし。
勝利した場合はデュエルしたキャラの必殺技ゲージが最大まで溜まり与ダメアップバフ(＋50%)を得られ、敗北した場合はデュエルしたキャラが高威力単体攻撃&禁錮付与と被ダメアップデバフ(＋20%)を受ける。この攻撃は味方のターン終了即時に発動してくるため、ターン終了後の割り込み行動でサイコロ攻撃はできない。必殺技を使う際は必ず先に発動しておくこと。

2ゲージ目の「博打の宴」も基本はギャンブルタイムと同様だが、デュエルの対象が全キャラクターになり、サイコロが4つに増え、勝敗決定が次の博戯の砂金石のターンになる。
4人それぞれが1人ずつポイントを決定し、勝利したキャラは同じくEP全回復＆与ダメアップバフ、敗北したキャラは全員単体攻撃＆禁錮付与＆被ダメアップデバフを受ける。博戯の砂金石のターンが回ってくるまでは決算されないため、1ゲージ目と異なり最後のキャラのターン後の割り込み行動も加算対象となる。

ギャンブルで勝利するには範囲攻撃で一度に多くのサイコロを攻撃すること、あるいは追加攻撃や攻撃必殺技で攻撃回数を稼ぐことが重要になる。
アタッカーは拡散攻撃・全体攻撃が可能なキャラクターを選出し、かつ攻撃前にSPが0にならないようにしたい。
2ゲージ目ではバウンド攻撃や全体攻撃ができない耐久役やサポーターがほぼ確実にデュエルに負けることになる。敗北時の単体攻撃ダメージはかなり高い。立て直しの為に、特に耐久役は禁錮を受けないように効果抵抗を高めに盛りたい。
ギャラガーや羅刹といった必殺技で全体攻撃を行えるキャラなら、サイコロを4つ攻撃してデュエルに勝つ→EP全回復→サイコロを4つ攻撃してデュエルに勝つ、といったサイクルを作れるため非常に相性が良い。EP減少攻撃を受けても通常攻撃→必殺技ができる。
編成で対策ができるのでギャンブルというにはこちらに大分有利だが、全体攻撃持ちでも運が悪ければ負けることもある。

デュエルで強制的に1ターン消費させられるため、各キャラのバフの持続時間が短くなる。デュエルに勝てばバフをくれるので、バッファーを入れる代わりにアタッカーを増やしても良い。
行動順加速系のバッファーは、自身は負けることになるもののアタッカーを再行動させ無理やりギャンブルに勝たせる動きが可能。
2ゲージ目はギャンブル用に攻撃手段を温存する必要がある関係上、本体を攻撃するチャンスが限られる。持続ダメージアタッカーを入れると効率が良い。
知恵の全体攻撃アタッカーはギャンブルでは有利だが、よほど鍛えていない限りは肝心のアベンチュリン本体へのダメージに貢献しにくいため、必要性は高くない。特に景元は神君がギャンブル中に当たると完全に無駄撃ちになってしまう。
アルジェンティならギャンブルはまず負けない上にEP回復で180必殺技のバウンド攻撃を本体に叩き込めるので十分戦える。
削靱サポーターのルアン・メェイや靱性削りの得意なミーシャなどを使って該当ターンの前に弱点撃破することでギャンブル回数を減らす戦術も可能。


靭性200
階差宇宙/人間喜劇のボスのうちの一体…だったが、2024/6/26以降は出現しなくなった。強すぎたためか突然出禁となった
3ゲージ制。
ギャンブルに入るたびに自身に与ダメージ+20%(累積、解除不可)を付与する。
段階移行時に行動値が0になる。

ゲージ1
奇数ターン:単体攻撃→全体攻撃＆EP20減少
偶数ターン:バウンド攻撃→「ギャンブルタイム」に入る
ゲージ2
奇数ターン:バウンド攻撃→単体攻撃
偶数ターン:全体攻撃＆EP減少→「博打の宴」に入る
ゲージ3
奇数ターン:バウンド攻撃→単体攻撃
偶数ターン:全体攻撃＆EP減少→「狂熱の深淵」に入る
弱点撃破すると1ターン目の行動に戻る
基本の行動は通常とほぼ同じだが、ギャンブルの仕様に手が入っている。基本仕様は上記の簡易攻略を参照。
ギャンブル中に一番左のサイコロを攻撃すると、最大4倍(ゲージ1)~16倍(ゲージ3)までオッズが上げられる。初期オッズは1で攻撃するたび倍増。
オッズが上がると、勝った時の与ダメアップバフまたは負けた時の被ダメアップデバフがその層数分だけ大きくなる。まさにハイリスク・ハイリターン。
また、ギャンブル中に出てくるサイコロがダメージ無効ではなくなり、サイコロをHP1まで削ると攻撃を当てた時に必ず6ポイントを得られる。さらにHP1のサイコロはギャンブル終了後に爆発して博戯の砂金石にダメージを与える。
それなりのHPを削らなければならないが、サイコロを集中攻撃して削りきってしまえば以後は6ポイントずつ加算できるので、運より実力でギャンブルに勝ちやすくなった。
ギャンブル中は自ターン直後の割り込み必殺技でもサイコロを振れる。

3ゲージ目の「狂熱の深淵」ではサイコロ4つを召喚し味方全体をデュエルの対象にする。博戯の砂金石のポイントはサイコロ3つの出目を2倍したもの。
今回は1人ずつではなく、味方4人の合計ポイントで勝敗を決める。勝利すれば全員がEP回復&与ダメアップバフ、敗北すれば全員が単体攻撃＆禁錮付与＆被ダメアップデバフを受ける。
合計ポイントで良いので、範囲アタッカーの行動数を増やすなどすれば単体ではポイントを稼ぎづらいバッファー等がいても全員が勝利時の恩恵を受けられる。

博戯の砂金石のポイントの最大はゲージ1で6、ゲージ2で9、ゲージ3でおそらく36。
勝てそうな編成ならば一番左のサイコロを攻撃してオッズを上げると良い。与ダメバフは1ターンのみだが+15%×層数で最大+240%とかなり大きく、EP回復で必殺技を使えることもあり攻勢をかけるチャンスとなる。
逆に無闇にオッズを上げると敗北時は被ダメアップデバフの層が増えることで非常に大きいダメージを受ける。ギャンブルに勝てそうにない時は耐久するため左のサイコロは攻撃しない方が良いだろう。

過去、今、そして永遠に続く演目 
敵アイコン_過去、今、そして永遠に続く演目.webp 敵アイコン_「宴に酔いしれる現在」.webp 敵アイコン_「調律された未来」.webp 敵アイコン_「囚われの身の過去」.webp
弱点:なし


2ゲージ制。精鋭エネミーの「囚われの身の過去(弱点:属性_炎.webp属性_雷.webp属性_虚数.webp)」、「調律された未来(弱点:属性_物理.webp属性_炎.webp属性_雷.webp)」、「宴に酔いしれる現在(弱点:属性_物理.webp属性_炎.webp属性_虚数.webp)」と同時に出現する。
「囚われの身の過去」　　靭性60
「調律された未来」　　　靭性80
「宴に酔いしれる現在」　靭性60

1ゲージ目
戦闘開始時、傀儡1体に「司律」を付与する。
2ゲージ目
2ゲージ目の開始時、アクションバーに「戒め」を行動値0で追加し、全ての傀儡の弱点撃破状態とデバフを解除して「司律」状態にする。
「戒め」の行動値が0になった時、3体の傀儡全ての弱点撃破と行動不能デバフを解除し、「同一律に捧ぐ舞(全体風化or感電付与、全体「異夢」付与、全体攻撃を順に行う)」を発動
精鋭である「囚われの身の過去」、「調律された未来」、「宴に酔いしれる現在」の3体の「秩序の傀儡(以下傀儡)」がHPを共有している形のボス。
HP共有という仕様上敵HPは均等に減り、各個撃破はできないので常に3体を相手することになる。
「過去、今、そして永遠に続く演目」はおそらく3体の総称で、そういった名前の敵が出てくるわけではない。
仕様上は同値のHPを持つエネミー3体の共有という形なので、記憶の乱流など敵単体のHPの一定割合のダメージを与える効果は実質的な恩恵が低くなる。

まず、戦闘開始時に選ばれた傀儡1体は「司律」という永続バフを得ている。最初に司律になるのは「未来」で固定の模様。
司律状態でない傀儡は1回行動で、司律状態の傀儡は2回行動&速度アップの代わりに弱点撃破された時に追加の行動遅延が入る。エネミー詳細からバフ欄を見てもいいが、1体だけ光っているので見た目でもわかりやすい。
司律状態の傀儡を弱点撃破すると他の傀儡に司律状態が移る。特に行動不能状態にしてくる「未来」が面倒なので、未来が司律状態の場合は積極的に弱点撃破を狙いたい。
3体が同時に弱点撃破状態になると、総HPの約15％ほどの固定ダメージ&行動順の大幅遅延&被ダメアップデバフが付与され大幅に有利になる。行動遅延の入る司律状態の傀儡を優先しつつ、3体の靭性はある程度バランス良く削っていきたい。

2ゲージ目からが本番。
司律状態に関するルール自体は変わらないが、まず傀儡3体全員が司律状態になる。単純に速度の上がった2回行動の精鋭3体を同時に相手にすることになるので被ダメやデバフも痛い。
次に、2ゲージ目開始時に全体攻撃「同一律に捧ぐ舞」が降ってくる。持続ダメージ付与→「異夢」デバフ付与→全体攻撃の順なので、「異夢」デバフを抵抗できなかったキャラはダメージが増える。特にアタッカーは効果抵抗を盛る余裕が無い分大ダメージを食らいがちなので、1ゲージ目が終わる前にきちんとHPを戻しておくこと。この連携攻撃では敵の必殺技カットインのようなものが見られる。
最後に、アクションバーに「戒め」が追加される。カウントダウンのような扱いであり、これの行動値が0になった時、傀儡全ての弱点撃破状態と行動制限デバフが解除され、上記の「同一律に捧ぐ舞」が発動する。
この戒めは傀儡が弱点撃破されるごとに行動が遅延するため、傀儡の弱点撃破を急ごう。3体を弱点撃破すれば1ゲージ目と同じようにダメージ&デバフ&遅延が入る。

対処法としては「とにかく弱点撃破すること」に尽きる。特に3体を同時に弱点撃破した際のリターンが非常に大きい。
HP共有前提の高HPであるため、拡散・全体攻撃を主軸としたキャラで効率良くHP・靭性を削っていくのがベスト。
3体の共通弱点である炎、3体中2体が弱点とする物理・雷・虚数からアタッカーを選択したい。ストーリー中で戦う前に解放される開拓者-調和も2体の弱点を突け、3体弱点撃破後の行動遅延中に存分に超撃破ダメージをたたきつけることが可能。


速度80
「囚われの身の過去」　　靭性120
「調律された未来」　　　靭性120
「宴に酔いしれる現在」　靭性120

階差宇宙/人間喜劇のボスのうちの一体。3ゲージ制。
「同一律に捧ぐ舞」を行う度に全体に与ダメージ+20%(累積、解除不可)を付与する。
段階移行時に行動値が0になり、「同一律に捧ぐ舞」を行う。

1ゲージ目
戦闘開始時、傀儡1体に「司律」を付与する。
2ゲージ目
2ゲージ目開始時、アクションバーに「戒め」を追加し、全ての傀儡の弱点撃破状態とデバフを解除して「司律」状態にする。
3ゲージ目
3ゲージ目開始時、アクションバーに「戒め」をさらに追加し、全ての傀儡の弱点撃破状態とデバフを解除して「司律」状態にする。
「同一律に捧ぐ舞」:全体風化or感電付与、全体「異夢」付与、全体攻撃を順に行う。
「秩序の傀儡」である精鋭の「囚われの身の過去」、「調律された未来」、「宴に酔いしれる現在」もスペック個体となっており、行動等は対応するバグ個体に似ている。
「未来」は異夢デバフの味方の数に応じて攻撃力アップ(＋15%)を獲得するが、異夢の被ダメージが1.2倍となっている。
「現在」は単体への技で防御力ダウン(-30%)を付与するが、持続ダメージの累積が1層だけになる。
「過去」はチャージの際に攻撃命中で減らせる攻撃力アップ(＋15%)を7層獲得するが、技の威力が30%くらい減少している。
各精鋭エネミーは靱性値120と通常より靱性を削りづらい。また、2ゲージ目以降は弱点撃破状態でない時に「守備」状態に入り、受けるダメージがダウンする。
3ゲージ目では「戒め」がもう一つ追加されることにより、連携攻撃の頻度が上がっていることにも注意。

弱点撃破が非常に重要な点は同じで、3体同時に弱点撃破状態にすることを意識しつつ対応する属性のアタッカーで靱性を削ろう。弱点撃破中は攻撃の通りが良くなる。
また、耐久面では頻度の高い異夢デバフと持続ダメージ対策のためにデバフ解除を用意したり、出来れば全体の効果抵抗を上げておきたい。靱性削りにも貢献できるアベンチュリンなど。

弱点撃破が最重要ということで推奨運命は壊滅。3体が常に並んでいるので知恵も強力。
模擬宇宙系列のボスとしては珍しく行動制限抵抗を持たないので、記憶でハメ殺してもいい。

歩離人の戦首・呼雷 
敵アイコン_歩離人の戦首・呼雷.webp 敵アイコン_狼兵・玄爪.webp 敵アイコン_狼兵・蝕月.webp
弱点:属性_物理.webp属性_炎.webp属性_風.webp
靭性240
※凍結抵抗・禁錮抵抗・量子もつれ抵抗


2ゲージ制。

1ゲージ目
奇数ターン:単体攻撃→拡散攻撃
偶数ターン:単体攻撃→全体攻撃
「月狂い」状態時
奇数ターン:単体攻撃→拡散攻撃
偶数ターン:単体攻撃→全体攻撃
2ゲージ目
奇数ターン:単体攻撃→拡散攻撃
偶数ターン:単体攻撃→全体攻撃
「月狂い」状態時
1ターン目:全体攻撃&自身以外行動順遅延→拡散攻撃
2ターン目:単体攻撃→拡散攻撃
3ターン目:単体攻撃→全体攻撃
「月狂い」:敵が攻撃を行うたび、「嗜血」を1層付与。6層溜まった時、アクションバーにカウントダウンを追加し、「月狂い」状態に入り速度+40%/80%(ゲージ1/2)。弱点撃破で解除される。
「月狂い」状態時、敵が攻撃を行うたび「憤激」を1層付与(呼雷の攻撃は2層付与)、味方が攻撃を行うたび1層減少。8層になると単体攻撃&「まとわりつく恐怖」付与、0層になると呼雷の靱性を削り行動順が少量遅延する。
アクションバーに「狼群召集」を出現させ、その行動時に「狼兵・玄爪(弱点:属性_炎.webp属性_虚数.webp)」または「狼兵・蝕月(弱点:属性_物理.webp属性_風.webp)」を1体/2体(ゲージ1/2)召喚。
速度が高く、狼兵を召喚することもあり攻撃回数の多い敵。
敵味方の攻撃回数に関わる「月狂い」状態移行ギミックと「月狂い」時の憤激スタックを持つ。
「月狂い」時は呼雷の速度が大幅に上がることもあり高頻度で攻撃される。元の敵の2連続行動中に憤激が8層になれば3連続で攻撃されるので、割り込みで回復やバリアが使えると耐久しやすい。
憤激が8層になると即座に単体強攻撃&まとわりつく恐怖付与を行うが、このデバフは付与されてしまっても呼雷を攻撃すれば解除できるので脅威ではない。
逆に味方の攻撃回数により0層に出来れば、追加で靱性を60削れる。靱性値240と多いのでこれを利用すると削りがしやすい。
2ゲージ目では狼兵の召喚数が増え、月狂い時に全体行動遅延攻撃を使うようになる。遅延がやや厄介で敵の攻撃回数がより増えやすい点以外は1ゲージ目と同じ。

飛霄等の手数の多い追加攻撃編成は憤激を0層にしやすく戦いやすい。敵の攻撃の多さを利用してカウンターを出せるクラーラ、雲璃やアベンチュリンも有利。
ブートヒルなど弱点撃破をとれる編成も敵の行動を封じつつ戦える。


靭性240
階差宇宙、模擬宇宙/不可知域のボスのうちの一体。3ゲージ制。
全体攻撃&「まとわりつく恐怖」付与を発動するたびに自身に与ダメージ+5%(累積、解除不可)を付与する。
段階移行時に行動値が0になる。3ゲージ目に移行時、即座に「月狂い」状態になる。
※行動制限抵抗

1ゲージ目
奇数ターン:単体攻撃→全体攻撃&「まとわりつく恐怖」付与
偶数ターン:単体攻撃→拡散攻撃
「月狂い」状態時
奇数ターン:単体攻撃→全体攻撃&「まとわりつく恐怖」付与
偶数ターン:拡散攻撃→全体攻撃&「まとわりつく恐怖」付与
2ゲージ目
奇数ターン:単体攻撃→全体攻撃&「まとわりつく恐怖」付与
偶数ターン:単体攻撃→拡散攻撃
「月狂い」状態時
奇数ターン:全体攻撃&自身以外行動順遅延→全体攻撃&「まとわりつく恐怖」付与
偶数ターン:拡散攻撃→全体攻撃&「まとわりつく恐怖」付与
3ゲージ目
「月狂い」状態時
1ターン目:全体攻撃&自身以外行動順遅延→全体攻撃&「まとわりつく恐怖」付与
2ターン目:単体攻撃→全体攻撃&「まとわりつく恐怖」付与
3ターン目:拡散攻撃→全体攻撃&「まとわりつく恐怖」付与
通常時
奇数ターン:単体攻撃→全体攻撃&「まとわりつく恐怖」付与
偶数ターン:単体攻撃→拡散攻撃
「月狂い」:敵が攻撃を行うたび、「嗜血」を1層付与。8層溜まった時、アクションバーにカウントダウンを追加し、「月狂い」状態に入り速度+30%。弱点撃破で解除される。
「月狂い」状態時、敵が攻撃を行うたび「怒り」を1層付与(呼雷の攻撃は2層付与)、味方が攻撃を行うたび1層減少。10層になると単体攻撃&「まとわりつく恐怖」付与、0層になると呼雷の靱性を削り行動順が少量遅延する。
アクションバーに「狼群召集」を出現させ、その行動時に「狼兵・玄爪(弱点:属性_炎.webp属性_虚数.webp)」または「狼兵・蝕月(弱点:属性_物理.webp属性_風.webp)」を1体/2体/3体(ゲージ1/2/3)召喚。
「まとわりつく恐怖」を付与する頻度が上がっている。また、「まとわりつく恐怖」状態で「月狂い」中のスタック10での単体攻撃を受けると「恐怖」状態になる。デバフを受けたら呼雷を攻撃して解除しておこう。
「月狂い」中は狼兵も2回行動となり敵の手数がかなり多い。割り込みバリア・回復があると良い。
敵からの攻撃を利用する形のキャラのカウンターや存護の祝福による「反震」ダメージは狙いやすい。

奇想ジャングルのバナ研 
敵アイコン_奇想ジャングルのバナ研.webp 敵アイコン_ドリームメイクバナ師（バナ研）.webp 敵アイコン_バナシスタント（バナ研）.webp 敵アイコン_ハーモニーバナ師（バナ研）.webp 敵アイコン_バナシスタント（バナ研）.webp 敵アイコン_ウェルスバナ師（バナ研）.webp
弱点:属性_炎.webp属性_氷.webp属性_雷.webp属性_虚数.webp


2ゲージ制。精鋭エネミーの「ハーモニーバナ師（バナ研）(弱点:属性_炎.webp属性_氷.webp属性_虚数.webp)」、通常エネミーの「ウェルスバナ師(弱点:属性_炎.webp属性_雷.webp属性_虚数.webp)」、「ドリームメイクバナ師(弱点:属性_炎.webp属性_氷.webp属性_雷.webp)」、「バナシスタント(弱点:属性_氷.webp属性_雷.webp属性_虚数.webp)」2体と同時に出現する。

ハーモニーバナ師　　　靭性140
バナシスタント　　　　靭性60
ウェルスバナ師　　　　靭性60
ドリームメイクバナ師　 靭性60

1期目
何もしない。
2期目
アクションバーに「学期末パーティー」を行動値0で追加し、全てのバナ研メンバーの弱点撃破状態とデバフを解除して「講義チャンネル」状態にする。
「学期末パーティー」の行動値が0になった時、「バナ育成果発表会」(攻撃力アップ、量子+炎ダメージ、味方のEP&SP減少、確率で減速と燃焼付与)を発動する。この攻撃の後、全てのバナ研メンバーは「講義チャンネル」状態になる。
バナ研メンバーが弱点撃破されるたび、「学期末パーティー」の行動順が遅延(行動値+15で固定？)する。
5体のバナ研エネミーが同時出現するHP共有ボス。HP共有という仕様上敵HPは均等に減り、各個撃破はできないので常に5体を相手することになる。
HP共有ボスの先輩である演目と同じくバナ研はおそらく総称で、本体のようなものはない。
基本の仕様として、バナ研エネミーは「空きコマチャンネル」(青画面・笑顔)と「講義チャンネル」(赤画面・怒り顔)の2つの状態が存在する。空きコマチャンネルではダメージ無しで味方に有利なスキルを、講義チャンネルでは攻撃や味方に不利な効果を与えるスキルを使う。
講義チャンネルのバナ研に攻撃することで空きコマチャンネルになる。逆に空きコマのバナ研に攻撃しても講義チャンネルになることはない。
またバナ研メンバーは真面目なので、空きコマチャンネルで行動後は講義チャンネルに切り替わる。
これを利用し、こちらはなるべく講義をサボって有利な効果を維持しながら戦うことになる。

編成は中央に恐竜型のハーモニー、その横に細身のバナシスタント2体、左端にごつい人型のウェルス、右端にガチャポンのドリームメイク。
靱性値はハーモニーが140、その他が60。
いずれも元となったナイトメア劇団に近い行動(以下:空きコマ / 講義)を行う。
バナシスタント:味方単体EP50％回復 / 全体攻撃&全体EP15減少
ドリームメイク:味方全体の行動50％加速 / 敵全体の行動50％加速
ウェルス:SP+2 / SP-1。
ハーモニーは少し特殊。空きコマでは味方全体に攻撃力+10%を2層付与、講義では全体攻撃or拡散攻撃+燃焼付与。それに加え、2回目の行動で自身ともう2/3体のランダムなバナ研を攻撃されても空きコマ状態にならない「補習」状態にする。補習状態は弱点撃破か、補習状態中にターンが回ってくると解除。補習状態のバナ研はテレビ画面にノイズが入っている。
ハーモニーを除く4体のバナ研は空きコマ時、有利なスキル発動→チャンネル変更という2回行動をする。しかし、1回目のスキル発動直後に割り込みでその敵を攻撃(攻撃必殺技)すると、有利なスキル発動→有利なスキル発動という挙動に変わる。これを上手く利用すると空きコマの恩恵を2倍受けることも可能。

2ゲージ目にはこれも演目と同じくアクションバーに「学期末パーティー」が追加される。カウントダウンのような扱いであり、これの行動値が0になった時、バナ研メンバー全ての弱点撃破状態と行動制限デバフが解除され、カットイン付き必殺技の「バナ育成果発表会」が発動し、全てのバナ研が講義チャンネルになる。
この発表会はバナ研が弱点撃破されるごとに行動順が遅延するが、弱点撃破1回ごとの遅延量は大きくない。
発表会→講義チャンネルでの攻撃連打による壊滅が一番怖いので、事前にHPを回復しておいたり、発表会直後に割り込み攻撃などで空きコマに切り替えられると良い。
直後に割り込むにはEPの必要な必殺技は不可だが、黄泉等の必殺技や雲璃等のカウンターや霊砂、アベンチュリンの追加攻撃なら可能。

5体のHP共有であることから知恵キャラなど攻撃範囲が広いキャラで戦うのが基本で、それ前提の高体力となっている。
加えて補習対策になるべく弱点を突けるキャラで固めたい。推奨属性かつ非弱点の敵の靭性も削れる乱破や黄泉、ホタルはもちろん、姫子やヘルタ、セーバルなど手に入りやすい知恵キャラで最低3体の弱点を突けるのでこのうちのどれかを使えば問題無い。
加えて補習状態の付与で被害が増えやすいハーモニーを弱点撃破で黙らせるキャラがいると戦いやすい。単体攻撃のサブアタッカーや、霊砂やギャラガー、羅刹といった耐久役やペラなどのデバッファーで靭性削りの補助を入れられるとベスト。

靭性値の高さから補習対策は上手く行かないこともあるが、丁寧に講義を潰していけば空きコマでの恩恵もありこちらへの被害は意外と大きくない。どのメンバーが講義中/補習中なのか、どれを攻撃すれば空きコマにできるかを逐一確認しつつ冷静に戦っていきたい。また、EP回復をしてくれる2体のバナシスタントは優先して空きコマにしたいところ。


靭性120
3ゲージ制。精鋭エネミーの「ハーモニーバナ師（バナ研）(弱点:属性_炎.webp属性_氷.webp属性_虚数.webp)」、通常エネミーの「ウェルスバナ師(弱点:属性_炎.webp属性_雷.webp属性_虚数.webp)」、「ドリームメイクバナ師(弱点:属性_炎.webp属性_氷.webp属性_雷.webp)」、「バナシスタント(弱点:属性_氷.webp属性_雷.webp属性_虚数.webp)」2体と同時に出現する。
※行動制限抵抗・バナ研メンバーに物理・風・量子耐性
ハーモニーバナ師が全体攻撃を行う度に敵全体に与ダメージ+20%(累積、解除不可)を付与する。

ハーモニーバナ師　　　靭性240, 速度190
バナシスタント　　　　靭性60, 速度132
ウェルスバナ師　　　　靭性60, 速度132
ドリームメイクバナ師　 靭性80, 速度158

バナ研メンバーの空きコマでの行動時、味方に有利なスキル発動と同時にバナ研の靱性を15削る。バナ研が弱点撃破されるとダメージが入り、敵全員の行動順が遅延する。
ハーモニーバナ師は「補習」状態付与を行わない。また、バナシスタントによる全体EP減少攻撃の減少量が減っている。
ちなみに、バナ研メンバーが空きコマ時、1回目の行動後に割り込み必殺技で攻撃することで2回有利なスキル発動をさせるテクニックが使えなくなっている。


切り替えカウントについて
講義を避け空きコマにするのは通常と同様だが、末日の幻影/シーズン5に登場したバナゆいモンキートリックと同様、空きコマにする為に複数回の攻撃が要求されるようになっている。ただしそちらと異なり空きコマで即時弱点撃破や有利スキル発動はしない。
その為単発火力重視のキャラが明確に不利で、範囲攻撃かつ手数のあるキャラが非常に有利。HP共有の仕様からも知恵キャラを始めとする範囲アタッカーが推奨。
また特にハーモニーの靭性が非常に硬く、弱点撃破で強引に止めるのは難しい。
成果発表会は3学期限定。2学期目までをスムーズに終わらせる火力があるなら発表会開催前に閉校させることもできる。
段階移行直後にバナシスタントが講義チャンネル状態で攻撃してくるため、割り込みで先制攻撃することで空きコマに変えることができると少し有利。一部キャラの即時行動付きの必殺技や巡狩、繁殖の臨界方程式があればやりやすい。

蛮神、狂王、紛争の化身 
敵アイコン_蛮神、狂王、紛争の化身.webp
弱点:属性_氷.webp属性_雷.webp属性_量子.webp
靭性240
※行動制限抵抗


2ゲージ制。

1ゲージ目
奇数ターン目:単体攻撃→全体攻撃
偶数ターン目:バウンド攻撃→全体攻撃、味方に「栄光」を1層付与＆「戦鎧」を消去し自身に「タイタンの神躯」12層を付与。次のターン開始時にどちらも消滅し、自身に「戦鎧」を7層付与。
2ゲージ目
2ゲージ目移行時、行動値を0にする。
1ターン目:単体攻撃→全体攻撃
2ターン目:バウンド攻撃→全体攻撃、味方に「栄光」を1層付与＆「戦鎧」を消去し自身に「タイタンの神躯」12層を付与。次のターン開始時にどちらも消滅し、自身に「戦鎧」を7層付与。
3ターン目:高威力全体攻撃(分担)→拡散攻撃
戦闘開始時、「戦鎧」を7層所持。「戦鎧」所持中、被ダメージ-10％。「タイタンの神躯」所持中、被ダメージ-30％、次の攻撃のダメージアップ＆禁錮付与。
「戦鎧」が0になった場合、0にしたキャラクターのEP回復。
「タイタンの神躯」が0になった場合自身に固定ダメ―ジ(HPの10％)、行動順遅延、味方全体のEP回復。その後「タイタンの神躯」を消去し、「戦鎧」を0層付与された状態になる。
「戦鎧」が0の場合に攻撃を受けた場合、追加の虚数ダメージ(HPの1%。属性ダメージなので耐性ダウンなどをかけた場合ダメージが増える)を受ける。
意外と珍しい雑魚召喚無しの単体ボス。HPが非常に高く、ギミックを活かしてダメージを稼ぐ前提となっている。
基本ルールは同Ver.で登場した自身の眷属と同じ「戦鎧」だが、専用の上位ギミック「タイタンの神躯」を備えている。

「タイタンの神躯」が付与されると、まず味方全体にそれぞれ層数1、最大2の「栄光」が付与される。味方が攻撃するごとに、その味方に付与されている「栄光」層数の分だけ「タイタンの神躯」が削られる。
スキルまたは必殺技を使用すると「栄光」の層数が2に増え、以降は通常攻撃を行っても「タイタンの神躯」を2層削ることができる。

「タイタンの神躯」を削り切ると「戦鎧」もろとも消滅し、行動順遅延+固定の大ダメージを与えられる。したがって通常時に「戦鎧」を無理に削るよりは、必殺技やSPを温存して「タイタンの神躯」を削った方が効率が良い。
「栄光」には1層につき与ダメージアップ+30％とEP回復効率+10％の効果もあるので、なるべく弱点撃破のタイミングも栄光が残っている間に合わせ、殴れるターンを増やしたいところ。

2ゲージ目の大技は分担ダメージ。記憶キャラを編成してパーティ人数を増やしておくとダメージを軽減できる。

アタッカーについては一度でもスキルか必殺を使えば「栄光」を獲得できるので（攻撃である必要はない）、スタック削りに関しては特筆して相性の悪いものは少ない。
ただし、敵が行動すると「戦鎧」が7層に戻ってしまうため、効果的にダメージを与えるためには「タイタンの神躯」を削ってから敵が行動するまでに攻撃を集中的に叩きこむ必要がある。したがって、相手が動く必要のあるカウンターアタッカーや持続ダメージ主軸のアタッカーは分が悪め。
スタックと攻撃のどちらの面でも手数に優れたアタッカーは相性が良い。再行動持ちの鏡流や召喚アタッカーのアグライアと景元、必殺重視アタッカーの黄泉辺りが有力候補。
追加攻撃持ちアタッカーも弱点属性が合うキャラは限られるがギミックとの相性は良い。

サポーターや耐久枠は攻撃技や再行動を使えたりタイタンの神躯付与に間に合う程度の高スパンで必殺技を発動できるキャラを選ぶなど、手数を増やしていく方向で編成したい。
範囲攻撃が多いので全体回復・全体バリアの優先度も高い。反面被弾EPを溜めやすくもある。タイタンの神躯さえ破ればデバフも飛んでこない。

与えし者、千軍の首、天罰の矛 
敵アイコン_与えし者、千軍の首、天罰の矛.webp
弱点:無し


蛮神、狂王、紛争の化身の各ゲージの特定のターンごとにアクションバーに同じ速度で出現し、紛争の化身の行動の直後に行動を行う。

1ゲージ目
味方キャラ全員を「服従(最大HPが60％低下)」状態にする。
2ゲージ目
2ゲージ目移行と共に行動値を0にする。
2ゲージ目開始か弱点撃破からの復帰後1ターン目:味方キャラ全員を「屈服(最大HPが50％低下)」状態を付与。→味方全員に「紛争より賜りし畏怖(被ダメージ+10％、ターン数制限無し。自身に対応する「征服か屈服か」を倒すと解除)」
「征服か屈服か」を召喚してから2ターン目:全ての「征服か屈服か」を吸収する。蛮神、狂王、紛争の化身の行動不能系のデバフと弱点撃破状態をすべて解除し、靭性保護と吸収した「征服か屈服か」の数に応じて紛争の化身に「武勇」(解除不可、1層につき次の攻撃の与ダメージアップ)を付与→全体強攻撃(防御無視のHP割合攻撃。20％×(1+「征服か屈服か」の吸収数))＆禁錮付与
キャラクターが「服従」状態になった時、対応する「征服か屈服か(弱点:属性_雷.webp属性_量子.webp属性_虚数.webp)」を召喚する。
「征服か屈服か」は行動せず、対応するキャラクターからの被ダメージ+100％。また「征服か屈服か」のHPが減少した場合、対応するキャラの最大HP低下デバフの効果量が減少する。
「征服か屈服か」が戦場に存在する時、紛争の化身の分担攻撃に禁錮効果が付与される。
「征服か屈服か」が死亡した時、紛争の化身に固定ダメージ(HPの15％)を与える。
真の姿を取り戻したニカドリー。蛮神、狂王、紛争の化身と同時に出現する。
戦場には出ず紛争の化身とHP共有をしているので、性質上は演目やバナ研に近い。それらと違うのはカウントダウン形式でなく、紛争の化身と同時に行動が発生すること。
紛争の化身の基本行動は変わらず、そこに天罰の矛が追加の行動を加えるという形になる。

天罰の矛の基本ギミックは記憶域ミーム「死へ向かうのは何物」と似た、キャラに対応した槍にような形のエネミー「征服か屈服か(以下「槍」)」。
靭性80でHPも高めのこれが4体召喚されるので、単体ボスだった紛争の化身と比べて範囲攻撃キャラが有利。
これの召喚と同時に各キャラの回復可能な最大HPが60％減少する。このデバフの効果量は召喚された「征服か屈服か」の現在HPと連動しており、倒すとデバフは解除される。
承露天人やサムと同じく「槍」を倒してもHPは戻ってこない。耐久キャラは純粋に回復制限の影響を受けないバリアの方が有利。ただし、バリアキャラは一度バリアを破られると減ったHPで素受けしなければならない点に注意。特に手数が求められる敵なだけにターン消費には十分気を配ろう。
単純にHPが低下し耐久がきついのもそうだが、これを倒すことで固定ダメージを与えられる点、紛争の化身のターンで数えて2ターン後に「槍」の数に応じて強化された必殺技が降ってくる点からも、最低でも2ターン後までには全ての、最低でも3本は「槍」を倒し切りたい。
必殺技は「槍」の本数に応じてダメージが増える防御無視でHPの一定割合を削る攻撃＆禁錮付与。仮に4本残った状態の場合HP100％分の割合ダメージなので、バリアが無いと即全滅する。バリアがあっても最大HPが減少している都合上かなりきついダメージをもらう上禁錮がついてくるため、よほど効果抵抗を盛っていなければそのまま全員なすすべなくとどめを刺され全滅する。いずれにせよ4本残してのゴリ押しはアベンチュリンの効果抵抗バフをもってしても運頼みとなり現実的ではない。

「槍」の対処にある程度の範囲攻撃が、「タイタンの神躯」の対処に手数が求められる。また地味に紛争の化身の氷弱点と「槍」の虚数弱点が一致しておらず、なるべく雷か量子アタッカーを出したいなど全てに対応できるパーティを組むのはなかなか難しい。アグライアは手数が多く拡散攻撃持ちなので適性が高い。
「槍」は2ターン以内とそれなりに猶予はあり、「神躯」もパーティ全体で数を稼げる他弱点撃破や必殺技タイミングの調整などである程度誰でも対策できる。
「神躯」を必殺技+手数で剥がしつつ、範囲攻撃の巻き込みと溜まった「栄光」のバフで「槍」を倒すという流れが理想的。拡散や全体攻撃などで紛争の化身を巻き込めれば本体に集中する必要はあまり無いので、「槍」の撃破を優先しよう。
「神躯」の破壊中と「槍」の撃破で本体に固定ダメージが入るので知恵・壊滅などは意外と火力要求が高くない反面、単純に「槍」の数が多いので巡狩はかなり厳しい戦いを強いられる。


1ゲージ目(紛争の化身のみ)
奇数ターン目:単体攻撃→全体攻撃
偶数ターン目:バウンド攻撃→全体攻撃、味方に「栄光」を1層付与＆「戦鎧」を消去し自身に「タイタンの神躯」12層を付与。次のターン開始時にどちらも消滅し、自身に「戦鎧」を8層付与。
2ゲージ目(天罰の矛が追加)
1ターン目:紛争の化身は単体攻撃→全体攻撃、天罰の矛は味方全員に屈服と「恐怖への沈倫(被ダメージ+15％、ターン数制限無し。自身に対応する「征服か屈服か」を倒すと解除」付与
2ターン目:バウンド攻撃→全体攻撃、味方に「栄光」を1層付与＆「戦鎧」を消去し自身に「タイタンの神躯」12層を付与。次のターン開始時にどちらも消滅し、自身に「戦鎧」を8層付与。
3ターン目:分担攻撃→拡散攻撃
3ゲージ目
1ターン目:紛争の化身はバウンド攻撃→全体攻撃、味方に「栄光」を1層付与＆「戦鎧」を消去し自身に「タイタンの神躯」12層を付与。次のターン開始時にどちらも消滅し、自身に「戦鎧」を8層付与、天罰の矛は味方全員に屈服と「恐怖への沈倫(被ダメージ+15％、ターン数制限無し。自身に対応する「征服か屈服か」を倒すと解除」付与
2ターン目:分担攻撃→拡散攻撃
3ターン目:単体攻撃→全体攻撃
その他仕様は通常版を参照。

階差宇宙/千の面を持つ英雄のボスのうちの1体。靭性240。
1ゲージ目は紛争の化身のみ、2ゲージ目移行時に天罰の矛が追加される。
基本の流れは通常と同じで、3ゲージ目は1ターン目にタイタンの神躯と槍召喚を行ってくる。地味に被ダメージアップの倍率が上がっており、高プロトコルでHPを盛れていないと高威力の範囲攻撃で消し飛ばされることも多い。
ただし「栄光」が戦闘スキルと必殺技でそれぞれ1層獲得できる、つまり最大3層獲得できるようになっており、タイタンの神躯を割りやすくなっている。(高プロトコルだと敵速度に補正がかかるからだろうか？)
耐久枠はバリアが有利なのは変わらないが、HP回復可能な祝福を取っておくとバリアが切れた時も削られたHPで受けなければならない問題を大幅に軽減できるため、通常時よりも攻撃に集中できるようになる。出現したときは取っておきたい。
巡狩や記憶などで行動回数を増やしてタイタンの神躯を割ると同時に攻め立てると固定ダメージでガンガン削れるので、適したパーティを出せさえすればあっさりと沈む。知恵軸でも全体必殺などの連打で槍4本を折れば敵HPの半分以上を消し飛ばせるので相性が良いが、槍を出さない1ゲージ目が少し辛め。できればある程度単体にも範囲にも火力を出せるキャラを選択したい。
反面手数を稼ぎ辛い調和軸や低速繁殖軸などだと絶望的なHPと靭性、ダメージ軽減を真正面から相手にすることになり上振れ力が試される。良くも悪くも通常版以上に相性の有利不利が大きい。

漆黒の剣、フレイムスティーラー 
敵アイコン_漆黒の剣、フレイムスティーラー.webp
弱点:属性_氷.webp属性_雷.webp属性_量子.webp
靭性240
※凍結・量子もつれ・禁錮抵抗


2ゲージ制。

1ゲージ目
1ターン目:拡散攻撃＆「壊れた容器」を2体召喚→全体攻撃＆削ったHPの60%を「侵蝕」に変換＆「壊れた容器」を2体召喚
2ターン目:「壊れた容器」を「共祭」状態へ移行→拡散攻撃＆同時攻撃した「壊れた容器」を吸収
3ターン目:全体攻撃＆削ったHPの60%を「侵蝕」に変換＆同時攻撃した「壊れた容器」を吸収→全体攻撃。「厄災の力」を全て消費しその数だけ段数増加。
2ターン目開始前にフィールドに「壊れた容器」が存在しない場合、1ターン目の行動に戻る。
2ゲージ目
2ゲージ目移行時、行動値を0にする。
1ターン目:全体攻撃＆削ったHPの80%を「侵蝕」に変換＆「壊れた容器」を4体召喚→「壊れた容器」を「共祭」状態へ移行し、自身の行動値を50%下げる。
2ターン目:全体攻撃＆削ったHPの80%を「侵蝕」に変換＆「壊れた容器」を全て吸収→「厄災の力」を8層と「沈黙の悲嘆(チャージ。次の行動で全体強攻撃)」を得て、「壊れた容器」を4体召喚し、自身の行動値を150%下げる。
3ターン目:全体強攻撃。「厄災の力」を全て消費しその数だけ段数増加。
「壊れた容器」を召喚する場合、HPを一定値(1つ召喚するたびに残りHPの2％)消費し「まとわりつく苦痛」を召喚した数だけ得る。「壊れた容器」を吸収する際HPを一定値(吸収量と同値)回復し、「まとわりつく苦痛」を「厄災の力」に変換する。
「壊れた容器」が死亡した際、物理ダメージ(最大HPの5％)を受ける。

戦闘開始時ダメージ軽減(消去不可、1層につき被ダメージ-5%、「壊れた容器」が吸収以外で死亡するたび-1層)を8層持つ。
「沈黙の悲嘆」の時に召喚する「壊れた容器」は少し特殊で、靭性が40と低い上、体力も通常の容器より低めに設定されている。また、召喚する時にスティーラーは残りHP5%を消費する。
この状態中に「壊れた容器」が死亡した場合、残りHP5%と「厄災の力」を消費して即座に「壊れた容器」を召喚する。

分身を短いターン間にきちんと倒し切る必要があるボス。解除可能デバフが一切無く、小細工無しのストロングスタイルでひたすら範囲攻撃を叩き込んでくる。
ストーリーで「三手で十分」と言っている通り、1・2ゲージ目共に3ターン目に高威力の必殺技を撃ってくる。
書いてあることが長々としておりパッと理解しにくいが、ようは1.分身を召喚→2.分身と一緒に攻撃し、同時に攻撃した分身を吸収して固有スタックを溜める→3.固有スタックを消費して高威力攻撃を撃つ、というサイクルを繰り返す。ちなみに2ゲージ目の高威力攻撃はかっこいいカットインつき。

分身は1体につき本体のHPを分け与えられる形で出現し、死亡するとダメージが本体に入り、吸収されると分け与えたHPは元に戻る。そのため実質的にはHP共有ボスであり、範囲攻撃が有効でそれ前提の高HPとなっている。
分身は基本的には召喚された次のターンには吸収されてしまう上、吸収されると固有スタック「厄災の力」が溜まる。これの層数によって3手目の全体攻撃の威力が上がる為、なるべく処理したいところ。
ただし2手目の行動に入る前に全ての器を倒すと行動が1手目に戻り、再度範囲攻撃2回+4体の分身が召喚される。必殺技などのリソースを吐ききって分身を倒すとその後が続かなくなる為、ある程度恒常的に範囲火力を出せるようなパーティ編成が望ましい。もしくは拡散攻撃で脇の2体を倒す→次のターンに入ったのを確認した後に残る2体を倒すでも良い。

2ゲージ目は開幕から4体の分身を召喚、2ターン目に器とともに全体攻撃を行った後チャージと厄災の力を8層保持する。降って来る必殺技を8スタック状態で受けると概ね即死の高威力。
このチャージ中に分身を倒すと即座に復活する代わりに厄災の力スタックが1減る。行動値150程の猶予はもらえるので、分身をどんどん倒して被ダメージを減らしたい。
育成が十分でHPが最大なら、1、2ゲージ目共に必殺技時厄災の力2スタック程度なら受け切れる。そこが火力の要求値の最低限といったところ。

全体的にギミックというよりはDPSチェック*1の意味合いが強く、「攻撃は最大の防御」というように、耐久を固めるより取り巻きをいかに早く一体でも倒せるかが生存に直結する。したがって、要求される火力を満たしていれば容易く勝てるし足りていなければ勝てないとはっきりしている。
大技の威力を軽減したり敵のダメージ軽減を解除するために、虚構叙事のように取り巻きを手早く片付けることが重要。細かく火力を出せる追加攻撃や付加ダメージが向いている。弱点もVer.3.0ボスであるニカドリーと全く同じであり、天罰の矛と同様手数と範囲攻撃重視の作戦がそのまま通用する。単体アタッカーは厳しい戦いを強いられる点も変わらない。
やはり手数の多いアグライアは相性が良い。黄泉の全体攻撃は効くが、スタックを短時間で溜められる編成が必要になる。天罰の矛のような氷弱点が無い問題はないため、鏡流やマダム・ヘルタのような高威力範囲攻撃・全体攻撃アタッカーも問題なく投入できる。

冥魂の先導者、死竜の残躯、ボリュクス 
敵アイコン_冥魂の先導者、死竜の残躯、ボリュクス.webp
弱点:属性_風.webp属性_量子.webp属性_虚数.webp
靭性180
※行動制限抵抗


2ゲージ制。
憐憫の腕(靭性値30。左側の個体は弱点:属性_雷.webp属性_量子.webp属性_虚数.webp、右側の個体は弱点:属性_雷.webp属性_風.webp属性_量子.webp)2体と同時出現し、HPを共有する。

戦闘開始時及び段階移行時、ボリュクスと憐憫の腕は受けるダメージ-90%(解除不可)。「死の芳香」状態に入るとこの効果は解除される。

味方のHPが減ると、ボリュクスは減少量に応じて「死へと誘う泡」を増加させる。

行動パターン

1ゲージ目
「死へと誘う泡」が最大の時、ボリュクスは即座に行動する。
1ターン目:単体攻撃。被弾者のHPが50%以上なら衰亡ダメージ→ランダム3人攻撃。衰亡ダメージ。
2ターン目:分担攻撃。被弾者のHPが50%以上なら衰亡ダメージ→「憐憫の腕」1体を3ターンの間強化し行動順を早める。
3ターン目:ランダム3人攻撃。衰亡ダメージ→ 分担攻撃。被弾者のHPが50%以上なら衰亡ダメージ。
「死へと誘う泡」が最大の時:非致死性の全体攻撃。衰亡ダメージ。味方全体に「永遠の眠りの中」を付与し自身は「死の芳香」状態になる。
2ゲージ目
移行時、自身の行動値を0にする。
「死へと誘う泡」が最大の時、ボリュクスは即座に行動する。
1ターン目:単体攻撃。被弾者のHPが50%以上なら衰亡ダメージ→ランダム3人攻撃。衰亡ダメージ。
2ターン目:分担攻撃。被弾者のHPが50%以上なら衰亡ダメージ→「憐憫の腕」1体を3ターンの間強化し行動順を早める。
3ターン目:ランダム3人攻撃。衰亡ダメージ→ 分担攻撃。被弾者のHPが50%以上なら衰亡ダメージ。
「死へと誘う泡」が最大の時:非致死性の全体攻撃。衰亡ダメージ。味方全体に「永遠の眠りの中」を付与し自身は「死の芳香」状態になり、更に次の行動まで靱性保護と行動遅延抵抗を得る。
「死の芳香」に突入した次のターン:全体強攻撃。衰亡ダメージ。「永遠の眠りの中」状態の味方には追加で衰亡ダメージを与え、行動順を遅延し高確率でもつれ状態を付与。既に「死の芳香」が解除されていた場合は通常のターンとなる。
「憐憫の腕」の行動パターン
ボリュクスが「死の芳香」状態に入ると行動順が遅延する。
通常時:単体攻撃。
強化時:拡散攻撃。被弾者のHPが50%以上なら衰亡ダメージ。
永遠の眠りの中:敵にダメージを与えた時、その敵の受けるダメージが最大で-90%。HPが回復すると効果量が弱まり、最大HPの50%まで回復すると解除。
死の芳香:速度+5%。ボリュクスのターンが終了するたびに追加で速度+5%。永続、解除不可。

「死の芳香」状態では「死へと誘う泡」が増加しなくなり、ボリュクスのHPが減少すると「死へと誘う泡」が減少、その分味方全体のHPが回復する。
「死へと誘う泡」が尽きるとそのターン終了時に「死の芳香」は解除、味方全体のHPを全回復し固定ダメージ(最大HPの12%)を受ける。また、次のボリュクスのターン開始時まで「死へと誘う泡」は増加しない。
死神への謁見:ボリュクス及び憐憫の腕の攻撃を受けると付与される量子属性持続ダメージデバフ。このデバフによるダメージは非致死性だが、残りHP割合が高いほどダメージが増加する。永続、抵抗・解除不可。

他の何よりも「HPを回復する事」が最重要となるボス。
初の「衰亡ダメージ」の使い手。この攻撃はバリアを貫通し、分担不可であり、防御力に関係しない固定ダメージである。
ボリュクスは味方のHP減少に反応してチャージを溜め、上限に達すると全体攻撃で味方全員のHPを1にしつつ強化状態に突入する。
この強化状態に入るまでは強力なダメージ軽減効果を持っているため、基本的には強化状態に突入させてから攻撃していく事になる。
ただ強化状態に突入すると同時に、味方は自身のHPが少ない程与えるダメージが激減する特殊状態を付与されてしまう。HPを半分まで回復すると解除されるので、アタッカーを優先して回復してあげると良い。
強化状態のボリュクスのHPが減ると、チャージが減少しその分味方のHPも回復するので、アタッカーが火力を出せば自然と他の味方のHPも安全圏まで回復しているだろう。
2ゲージ目では強化状態に突入した次の行動に大技が追加。シンプルな全体攻撃なのだが、上記の特殊状態の味方にはダメージ増加+行動遅延+高確率でもつれ付与と恐ろしい追加効果が飛んでくるため、迅速に全員のHPを回復して解除しておきたい。
なお2ゲージ目で強化状態に入ってからこの大技を使うまでは靱性削りと行動遅延を無効化してしまうため、弱点撃破で中断するなどで時間稼ぎをする事はできない。
その代わり、発動前に攻撃してチャージを0まで削り切り強化状態を解除させることが出来れば、大技の発動を防ぐ事ができる。

ボリュクスが強化状態になり、かつ味方のHPを半分まで回復させないとまともにダメージが通らない都合上、豊穣キャラなどの味方の回復が可能なキャラが非常に重要。
反対に存護キャラはバリアや分担を衰亡ダメージで貫通され、ギミック的にも相性が悪いと散々。
強化状態になるまでを早めるために自身や味方のHPを能動的に減らせるキャストリス、モーディス、刃などは好相性。
その他ボスの持続ダメージ系デバフを受けた上で味方の行動数を増やすことでもHP減少をやや加速できる。
それ以外のアタッカーは敵の攻撃によってチャージが溜まるのを待ちつつ必殺技などを溜めておき、強化状態になったら一気に攻め立てる事を意識すれば戦いやすい。


靭性240
3ゲージ制。
階差宇宙/千の面を持つ英雄のボスのうちの1体。
基本的な行動パターンは通常個体と同様。
「死の芳香」状態の時にボリュクスのターンが終了するたびに、ボリュクスの与ダメージ+8%(累積可能、永続)。

通常個体で存在した「受けるダメージ-90%」の効果が削除。大技を放つ直前に付与されていた靱性保護と行動遅延抵抗が削除。
「永遠の眠りの中」を解除するために回復する必要のあるHP量が最大HPの25%に変更。
3段階目では移行と同時に「死の芳香」状態に突入し、全ての「憐憫の腕」が永続的に強化状態になる。また3段階目限定で「永遠の眠りの中」が強化され、HPを回復して解除しても、ボリュクスが「死の芳香」状態かつ味方のHPが25%未満になると再発するように。
当然「永遠の眠りの中」状態の味方に大打撃を与える大技も放ってくるため、とにかくHPを回復することが求められる。

ただ通常個体に存在したダメージカット、靱性保護などの面倒なギミックは軒並みオミットされており、かなり戦いやすくなっている。
衰亡ダメージは相変わらずなのでバリアはやはり貫通されてしまうが、幸い階差宇宙では祝福などで回復を外付けしやすいので、回復系の祝福や方程式、奇物さえ取得していれば耐久枠がバリアキャラでも渡り合う事ができる。

一人目の天才、エンテレケイア、ザンダー 
敵アイコン_一人目の天才、エンテレケイア、ザンダー.webp 敵アイコン_天罰の闘士.webp 敵アイコン_暗黒の潮の刃.webp 敵アイコン_暗黒の潮の斧.webp
弱点:属性_物理.webp属性_氷.webp属性_風.webp
靭性200
※行動制限抵抗


サム(ver.2.0)以来の1ゲージ制。ただし見た目上の体力ゲージが5本ある上に1本1本あたりのHPが他のボスと比較しても遜色無く、総合HP自体は歴代ボスと比べても断トツの高さ。

行動パターン

「進化形態」:「タイタンの眷属」(天罰の闘士×2)を召喚する。味方の記憶の精霊、および敵の召喚回数をカウントし、4になると即座に行動して「論証形態」に移行する。アクションバーに「神話生命進化システム」を追加し、ターンが回ってくると天罰の闘士を2体召喚する。
奇数ターン目:拡散攻撃→敵単体に「潜在能力発現(与ダメージアップ、行動時HP回復)」を付与し、その敵を即行動させる(ザンダー以外の敵がいない場合、代わりにバウンド攻撃)
偶数ターン目:バウンド攻撃→単体攻撃＆その味方を「二律背反」にする
「潜在能力発現」:与ダメージアップ、行動時HP回復。解除不可。
「二律背反」:付与された味方は必殺技が発動可能になるが、発動した時に自身の最大HP50%分のダメージを受ける(バリア有効、非致死性)。効果継続期間中に必殺技を発動しなかった場合、必殺技ゲージは元に戻る。1ターン持続。

「論証形態」
移行時、自身の行動制限系デバフを解除して行動値を0にする。
この形態中、暗黒の潮の刃と斧(常に2体ずつ)が絶えず生成される。同時にアクションバーに「CALL_壊滅論証法」が生成され、ターンが回ってくるたびに「無限再帰」を獲得し、ザンダーの必殺技が強化される。倒された敵の数、戦闘不能になった味方の数及び記憶の精霊が消えた回数をカウントし、10になると必殺技の全体攻撃(分担)を発動し、強化の回数分だけ味方をもつれ状態にする。その後、「進化形態」に移行する。
1ターン目:敵全体に「吹き荒れる風」と「『法』の戒め」を付与→ランダムな2体に攻撃＆「二律背反」付与
2ターン目:拡散攻撃→バウンド攻撃
3ターン目:拡散攻撃→ランダムな2体に攻撃＆「二律背反」付与(2ターン目の行動に戻り、形態が変わるまで交互に繰り返す)
「無限再帰」:解除不可。必殺技のダメージ+40％、スタックの数だけ追加で味方を量子もつれ状態にする。
「吹き荒れる風」:解除不可。ターン終了時、もう一度攻撃を行う。弱点撃破で解除。
「『法』の戒め」:解除不可。行動後、HPを20％失う。

形態が変化するたびにザンダーは「化形」を獲得し、被ダメージ＋50%。

腕を組んでいる「進化」と腕を広げる「論証」の2つの形態を切り替えていくボス。2つの形態でそれぞれBGMが違う手の込みよう。
「進化」は準備段階。ニカドリーの眷属を召喚しつつ攻撃してくるが、火力はかなり大人しい。
眷属が震とうを付与してくるため、行動不能に注意。
ギミックは「二律背反」。模擬宇宙の「缶詰の脳」と似たような挙動で必殺技を即座に発動可能にしてくれるが、代わりにこの効果で必殺技を発動するとHPが50％減少してしまう。発動しないならこの効果を受け取る前の必殺技ゲージに戻る。
キャラによって異なるが、基本的には発動しつつHPを戻す方が良いだろう。ヒーラーのリソース管理は怠らないこと。
雑魚と記憶の精霊を合わせて計4体召喚すると論証形態へ移行。なるべく攻撃必殺技などは温存しておけるとよい。

基本的に苦しいのは「論証」形態となる。
2回行動の雑魚が無限沸きしつつ、本体は外部からのチャージを受ける。倒れた雑魚敵、味方、記憶の精霊の合計数が10体になると形態が終了し、必殺技を発動しつつ「進化」形態へ戻る。
再行動付きで無限召喚される雑魚の攻撃がとにかく苛烈であっという間にこちらのHPを刈り取っていき、雑魚処理が遅かったり戻したHPが半端だと本体の高威力必殺技で全滅まっしぐら。
こちらでは味方2人が同時に二律背反状態をもらえるので、必殺技を絡めて迅速に雑魚を倒していきたい。必殺技の威力はアクションバーに追加される「CALL_壊滅論証法」の行動ごとにダメージともつれを付与する人数が強化され、3スタック目あたりから耐えられるかかなり怪しくなってくる。アタッカーの火力が十分でないなら、分担ダメージなのでサポーターの1人か2人は記憶の運命のキャラクターにしておきたい。
暗黒の潮の造物はHPが40％失われた状態で召喚される。「『法』の戒め」により、さらに行動するたびに最大HPの20％を失う。「吹き荒れる風」で2回行動するようになるので、造物は1ターンで40％失うことになる。
形態変化の度にザンダーは被ダメージ+50%のデバフを自身にかけるため、何度も形態を切り替えさせて膨大なHPを削っていこう。

アタッカー候補はギミックとの噛み合いが非常に良いファイノンが筆頭候補。論証形態になると共に変身することでギミックの難しい部分の大半を踏み倒せる。ほぼ確実に変身中に二律背反をもらえるので、ラストアタックを発動したら即刻再変身して息切れを防止できる点も◎。分担ダメージを一人で受けることになるが、倒れても変身が解けて新たな輪廻で火種を集めることになるだけなので、細かいことを考えず攻撃に集中できる。
同じくギミックとの相性が良い長夜月や、弱点こそあわないもののキャストリスも適性が高い。この2人は記憶の精霊の召喚、自爆でそれぞれ進化形態、論証形態のカウント進行を早めることも可能。
その他ではセイバー・アナイクス・アルジェンティといった範囲火力に優れたアタッカーを選出したい。二律背反により必殺技を発動しやすい点から必殺技重視のアタッカーは戦いやすいが、絶え間ない雑魚処理が必要なので手数もある程度要求される。
耐久力が高く雑魚戦にも強い雲璃や刃などでも良いが、エンドコンテンツでは敵構成にも左右される。
反面、極まったゼーレでもなければ巡狩は絶望的な相性となる。
雑魚の範囲攻撃が多いため、耐久枠はアベンチュリンやヒアンシーといった全体攻撃に強いキャラだと心強い。

黄金の血の記憶の精霊・忘却を定むもの 
敵アイコン_黄金の血の記憶の精霊・忘却を定むもの.webp 敵アイコン_黄金の血の記憶の精霊・パーシアノース.webp
弱点:属性_物理.webp属性_氷.webp属性_虚数.webp
靭性120×4本
※行動制限抵抗


2ゲージ制。
1ゲージ目
「迅速な断罪」を保持した状態で戦闘開始

1ターン目:味方1人をロックオンし、自身に「追討」を3層と再行動を付与→指定した味方に単体攻撃→黄金の血の記憶の精霊・パーシアーノス2体召喚
2ターン目:指定した味方に単体攻撃→2体召喚
3ターン目:指定した味方に高威力単体攻撃、削ったHPの50%を「侵蝕」に変換→全体攻撃、削ったHPの50%を「侵蝕」に変換
2ゲージ目

1ターン目:全体攻撃、削ったHPの50%を「侵蝕」に変換→黄金の血の記憶の精霊・パーシアーノスを2体召喚
2ターン目:「元凶を差し出せ」。プレイヤーはキャラ1名を「主犯」として指定する。記憶の精霊は指定不可。→全体攻撃。「主犯」に対して威力が増加し、バリアで防げなかったダメージの50%分の「血罪の腐蝕」を付与。
3ターン目:味方1人をロックオンし、自身に「追討」を3層と再行動を付与→指定した味方に単体攻撃→2体召喚
4ターン目:指定した味方に単体攻撃→2体召喚
5ターン目:指定した味方に高威力単体攻撃、削ったHPの50%を「侵蝕」に変換→全体攻撃、削ったHPの50%を「侵蝕」に変換
（2ターン目の行動に戻る）
※召喚行動する時、すでにフィールドにパーシアーノスが4体いる場合、代わりに全体攻撃（50%侵蝕）を行う。
「迅速な断罪」:受けるダメージが50％ダウン。弱点撃破された際に行動順が200%遅延し、最大HP20%分の虚数属性ダメージを受ける。弱点撃破状態の時、受けるダメージ＋50%。
「追討」:ロックオンした対象を「追討目標」とし、自身の速度＋50%。「追討目標」に単体攻撃を行う度に1層消費。
「血罪の腐蝕」:ターン開始時、固定の虚数属性ダメージを受ける。解除可能。

膨大な靱性をギミックを利用して削っていくボス。
弱点撃破すれば「迅速な断罪」による固定ダメージと被ダメージ増加により一気に倒し切れるのだが、問題はその靱性値。なんと120×4=480もあるため、ギミックを利用しないと削り切るには一苦労である。
靱性を削るギミックとして、ロックオンした味方に単体攻撃を発動する際その味方がバリアを持っていた時と、ボスによって召喚されたパーシアーノスが1体倒される毎に、それぞれ靱性を60も削れる。
バリアによる靱性削りでは靱性値は1で止まってしまう点には注意。
また、2ゲージ目からは大技が追加。直前に発動する「元凶を差し出せ」で味方1人を指定させてくる。この時選んだ味方は大技で受けるダメージが大幅に増加し、バリアで防ぎきれないと次のターン開始時に更にダメージを受けてしまうので、しっかり味方の残りHPと防御力、バリア耐久値を見て選ぶ味方を決めよう。

膨大な靱性値を削るためのギミックとしてバリアと雑魚処理を求められるため、大量のバリアを付与しつつ範囲攻撃も可能な丹恒・騰荒やアベンチュリンが居るととても心強い。
反対にバリアと相性が悪いモーディスや長夜月などのHP参照アタッカーは少々相性が悪いので注意が必要。


靭性180×4
3ゲージ制。
階差宇宙/千の面を持つ英雄のボスのうちの1体。

「侵蝕」効果を与えられるスキルを発動するたびに、ボスの与ダメージ+6%(累積可能、永続)。
1ゲージ目、2ゲージ目の行動パターンは通常個体と同様。
3ゲージ目

1ターン目:全体攻撃、削ったHPの50%を「侵蝕」に変換→黄金の血の記憶の精霊・パーシアーノスを4体召喚
2ターン目:「元凶を差し出せ」。プレイヤーは「血罪の浸食」を持たないキャラ1名を「主犯」として指定する。記憶の精霊は指定不可。指定したキャラに「血罪の浸食」を付与→全体攻撃。「主犯」に対して威力が増加し、バリアで防げなかったダメージの50%分の「血罪の腐蝕」を付与。
※召喚行動する時、すでにフィールドにパーシアーノスが4体いる場合、代わりに全体攻撃（50%侵蝕）を行う。
「血罪の浸食」:この効果を持っている味方は「元凶を差し出せ」のターゲットとして選択できない。全ての味方がこの効果を持っている場合、この効果は解除される。
「迅速な断罪」による被ダメージダウン効果と弱点撃破状態の被ダメージアップ効果がそれぞれ40%に変更。
2ゲージ目以降で使用する「元凶を差し出せ」に「一度ターゲットとした味方は以後ターゲットとして選択できない」という仕様が追加。味方全員がターゲットとして選択されるとリセットされる。
特に3ゲージ目ではロックオンしてからの単体攻撃を行わなくなるため「元凶を差し出せ」の頻度が激増している。
味方1人に耐久を全て請け負ってもらっている状態だと、低耐久の味方を強制的に選ばされて斬首刑になってしまいかねない。味方全員の耐久を高めるか、速攻で弱点撃破してそもそも行動させないなどして対策しよう。

また通常個体でも多かった靱性が更に増加。
ギミックによる靱性減少の量は据え置きのため、相対的にキャラクターの攻撃による靱性削りの重要性が増している。
ホタルなどを軸に据えた超撃破パーティーだとかなり戦いやすい。方程式や加重奇物の効果でバリアを獲得する事もできるのでギミック対応も十分可能。ただ調和の臨界方程式による「敵を弱点撃破する」効果では靱性は1本しか削ってくれないので注意。
どのパーティーで挑む場合でも弱点付与や撃破効率、バリアなどの効果がある祝福や方程式などを取っておくとグッと戦いやすくなるだろう。

階差宇宙/楽園漫記でも次元界IIIボスとして登場することがあるが、千の面を持つ英雄よりも閾値プロトコルの補正が強化されている事により「元凶を差し出せ」の威力がとんでもないことになっている。
無対策だと1万超えのダメージで、HP・防御力の低いキャラはバリア最大からでも即死する。丹恒・騰荒でもバリアが中途半端だと死ぬ。

対策としては壊滅★3の祝福・超高速インタークラウド媒体（味方が攻撃を受ける時、ダメージを味方全体で分担する。）が効果的。
用意できなかった場合は、効果が噛み合わなくてもいいので、アタッカーにHP・防御力のパラメータが高い★5光円錐を装備させる（戦闘中除きいつでも変更可）
それでも耐えられない場合は丹恒・騰荒＋ヒアンシーのようなダブル耐久編成にするしかないが、時間をかけすぎると敵全体に与ダメアップのバフがかかるので、火力不足だとジリ貧で負ける。

死を示す禍源:夢魘の蝗害 
敵アイコン_死を示す禍源：夢魘の蝗害.webp 敵アイコン_幼蟄虫.webp
弱点:属性_物理.webp属性_炎.webp属性_風.webp
靭性200
※行動制限抵抗


1ゲージ制。「遺伝子コピー」状態だと行動パターンが変化する。

通常状態

1ターン目:単体弱攻撃→「遺伝子コピー」状態に突入。幼蟄虫(弱点:属性_虚数.webp属性_量子.webp)を4体召喚し「急速進化」状態を付与、更に選択した味方キャラクター1名を即座に行動させ「天敵」状態を付与する。また、「死滅の本能」を1層獲得。
「遺伝子コピー」状態
幼蟄虫が攻撃すると、ボスは「死滅の本能」を1層獲得する。最大5層。
「死滅の本能」が最大に達すると即座に行動する。

1ターン目:単体攻撃→全ての幼蟄虫の速度+20(2ターン)。
2ターン目:単体弱攻撃→拡散攻撃
「死滅の本能」最大時:全体攻撃。同時に自身が受けた「侵蝕」分のHPを回復する。回復の上限は、最大HP10%分。
ボスは「天敵」ではない味方を優先的にターゲットする。
ボスが攻撃を受けた時、減少したHPの一部を「侵蝕」に転換する。「遺伝子コピー」状態が解除されると「侵蝕」も同時に消失する。

「遺伝子コピー」:速度が50%アップし、フィールドにいる幼蟄虫の数に応じ追加で炎属性ダメージを与えられる様になる。召喚した幼蟄虫が全滅すると解除され、同時に弱点撃破状態になり、行動順が200%遅延する。復帰するまで受けるダメージ+50%。
「急速進化」:攻撃を受ける時、会心が発生しなくなる。
「天敵」:撃破特効が200%アップし、「急速進化」状態の敵にも会心を発生させられる様になるが、幼蟄虫から集中攻撃される。
「死滅の本能」の層数は「遺伝子コピー」が解除されるとリセットされる。
スウォームと共に激しい波状攻撃を仕掛けてくるボス。
幼蟄虫を4枚召喚しつつ、その幼蟄虫の攻撃で大技のチャージを溜める。大技は単純に威力が高い上に必然的に幼蟄虫との連撃になるため実質的な被害が大きくなりやすく、「侵蝕」効果によるHP回復までも発生する。何度も発動されれば戦闘の長期化は必至。
幼蟄虫を倒せば大技のチャージを遅らせられるのはもちろん、自爆によるダメージ&被ダメージアップ効果も発生する。
幼蟄虫を全滅させればフィールドを解除でき更に被ダメージがアップ、行動も遅延して大チャンスとなるので、とにかく幼蟄虫を倒す事を意識すれば優位に立ち回れる。
問題はその幼蟄虫がこちらが指定した「天敵」の味方以外から会心を受けない事と、ボスと全く弱点を共有していない事。
「天敵」には1人しか指定できないので、幼蟄虫の殲滅は基本的にメインアタッカー1人で行うことになる。
また、「天敵」に指定した味方は幼蟄虫から集中砲火される。
ボスは「天敵」以外の味方を優先的に狙うものの拡散攻撃や全体攻撃の大技に巻き込まれる事はあるので、メインアタッカーが落ちてしまわないよう注意。

「天敵」に選んだ味方は撃破特効が大幅にアップするので、ホタルを始めとした撃破パは会心に頼らない点も相まって特に相性が良い…が、ボスと幼蟄虫には一致した弱点が無いので、ダリアなど弱点付与ができるキャラがいるととてもありがたい。
同じく会心に頼らない持続パも全員で幼蟄虫の殲滅にあたれる。
火力をメインアタッカー1名に依存するHC編成でも問題は薄いが、丹恒・騰荒やトリビーはボス本体にしかまともにダメージを与えられない事は留意しておくべし。


靭性200
3ゲージ制。
階差宇宙/千の面を持つ英雄のボスのうちの1体。

「死滅の本能」を獲得するたびに、ボスの与ダメージ+3%(累積可能、永続)。
1ゲージ目
通常状態

1ターン目:単体弱攻撃→「遺伝子コピー」状態に突入。幼蟄虫を2体召喚し「急速進化」状態を付与、更に選択した味方キャラクター1名を即座に行動させ「天敵」状態を付与する。また、「死滅の本能」を1層獲得。
「遺伝子コピー」状態
幼蟄虫が攻撃すると、ボスは「死滅の本能」を1層獲得する。最大5層。
「死滅の本能」が最大に達すると即座に行動する。

1ターン目:単体攻撃→拡散攻撃
2ターン目:単体弱攻撃→拡散攻撃
「死滅の本能」最大時:全体攻撃。同時に自身が受けた「侵蝕」分のHPを回復する。回復の上限は、最大HP10%分。
2ゲージ目
通常状態

1ターン目:単体弱攻撃→「遺伝子コピー」状態に突入。幼蟄虫を4体召喚し「急速進化」状態を付与、更に選択した味方キャラクター1名を即座に行動させ「天敵」状態を付与する。また、「死滅の本能」を1層獲得。
「遺伝子コピー」状態
幼蟄虫が攻撃すると、ボスは「死滅の本能」を1層獲得する。最大5層。
「死滅の本能」が最大に達すると即座に行動する。

1ターン目:単体攻撃→全ての幼蟄虫の速度+20(2ターン)。
2ターン目:単体弱攻撃→拡散攻撃
「死滅の本能」最大時:全体攻撃。同時に自身が受けた「侵蝕」分のHPを回復する。回復の上限は、最大HP10%分。
3ゲージ目

行動パターンは2ゲージ目と同様だが、「死滅の本能」の上限が3層に減少している。
1ゲージ目は召喚する幼蟄虫の数が2体に減少し速度バフを使用せず、2ゲージ目は通常個体と同じ、3ゲージ目は大技の頻度が増加している。
ステータス強化により幼蟄虫がなかなか倒せず何度も行動され、大技を何度も発動されてジリ貧になる危険性があるものの、戦いの場は階差宇宙やマネーウォーズ。こちらも方程式や絆効果で火力を高めたり、別枠の火力リソースを用意してやれば良い。
都合の良いことに「別枠の火力リソース」になり得る効果は基本的に会心という概念を持たないので、「急速進化」の心配もしなくて良い。

火花大会@official 
敵アイコン_火花大会@official.webp
弱点:属性_炎.webp属性_量子.webp属性_虚数.webp
靭性320
※行動制限抵抗


2ゲージ制。出力端子1号、出力端子2号と同時に出現し、HPを共有する。
1ゲージ目

1ターン目:単体攻撃→「コラボ対決」。プレイヤーはキャラ1名を指定。指定されたキャラはサブフィールドへ移動し、行動値が0になる。サブフィールドに「攻撃的な書物」3体を召喚し、アクションバーにカウントダウンを追加。
「コラボ対決」中:サブフィールドの敵の行動順を早め、会心率+30%バフを付与。2ターン継続。
「コラボ対決」カウントダウンのターン:全体強攻撃+もつれ
「コラボ対決」中にサブフィールドの敵が全滅:自身に「メンタル崩壊」を付与し行動順を遅延、アッハが追加ターンを獲得。
「コラボ対決」が終了した次のターン:単体攻撃→全体攻撃
2ゲージ目

1ターン目:全体攻撃→「コラボ対決」。プレイヤーはキャラ1名を指定。指定されたキャラはサブフィールドへ移動し、行動値が0になる。サブフィールドに「配信アシスタント」1体と「攻撃的な書物」2体を召喚し、アクションバーにカウントダウンを追加。
「コラボ対決」中:サブフィールドの敵の行動順を早め、会心率+30%バフを付与。2ターン継続。
「コラボ対決」カウントダウンのターン:全体強攻撃+もつれ
「コラボ対決」中にサブフィールドの敵が全滅:自身に「メンタル崩壊」を付与し行動順を遅延、アッハが追加ターンを獲得。
「コラボ対決」が終了した次のターン:全体攻撃→単体攻撃
出力端子1号、2号は「コラボ対決」していない時は行動しない。
「コラボ対決」が始まっても普通にターンが回ってきた場合は行動しないが、「投げ銭」スタックを獲得する。「投げ銭」の上限は4層、初期層数は1号は0、2号は4。
「投げ銭」がそれぞれ上限、下限に達していない時に味方の攻撃を受けると1号は「投げ銭」を1増加、2号は1減少させ即座に行動し、現在の自身の「投げ銭」の層数に応じてサブフィールドの味方、敵にかかっているバフを変動させる。
1号は「投げ銭」1層毎にサブフィールドの味方の全属性耐性貫通+5%、2号は「投げ銭」1層毎にサブフィールドの敵の与ダメージ+10%。

メインフィールドとサブフィールドにいる全てのユニットは、互いのフィールドの敵を攻撃対象として選択できない。
味方のアッハタイム及び愉悦スキルはサブフィールドの敵を優先的に攻撃する。

レスバして煽った上でこちらのキャラ1人を強制的にコラボ配信に誘ってくる厄介配信者。
「コラボしよう！」でこちらのキャラ1人をサブフィールドへ移動させ、1ゲージ目は「攻撃的な書物」3人と、2ゲージ目は配信アシスタント+「攻撃的な書物」2人と単独で戦わされる。
残った3人はメインフィールド(戦闘開始時のフィールド)で出力端子越しにそれを応援する。

まずはサブフィールドから。
コラボの勝利条件はサブフィールド内に配置されている敵のHP総量を0にすること。このため、コラボ先はアタッカーを選択しよう。
3体敵がおり2ゲージ目はHPの高いアシスタントが中央に配置されるため、拡散攻撃のできるアタッカーだと効率が良い。
一定行動値内に倒せないとコラボ配信に敗北し、全体ダメージ+量子もつれが降ってくる。

次にメインフィールドについて。
メインフィールドには味方キャラが映し出された出力端子1号、敵キャラが映し出された出力端子2号が存在する。火花本体もいるが、コラボ中はメインフィールドの敵は3体とも「プライバシー保護」により被ダメージ-60％なので火力を出せるかは気にしなくていい。微妙にカット量が心許ないのは何かの暗示だろうか…
メインフィールド内のキャラがやることは出力端子への攻撃。1号を攻撃するたびに投げ銭が飛び、コラボ中のキャラの全属性耐性貫通が5％×層数(最大4層)。
サブフィールド内の敵は投げ銭が4層からスタートし与ダメージ+10×4%されているが、こちらの攻撃を2号に当てるたびに1層減り、コラボ中のキャラの耐久に余裕が出る。

メイン・サブどちらにおいても、高頻度で範囲攻撃が出来るキャラだと戦いやすい。
サブフィールドの敵にはアッハタイムならメインフィールドにいるキャラもダメージを与えられる他、出現する「攻撃的な書物」は愉悦ダメージを受けるか、味方が所持する爆笑ネタを一定数以上にするまで被ダメが減るギミックを持つ為、一応愉悦キャラ推奨にはなっている。

合金メカヨロイ・パムキング 
敵アイコン_合金メカヨロイ・パムキング.webp
弱点:属性_炎.webp属性_雷.webp属性_虚数.webp
靭性240
※行動制限抵抗


2ゲージ制。
アクションバーに「会場の秩序維持」が追加。
1ゲージ目

1ターン目:単体攻撃→「高温殺菌モード」に入る。
2ターン目以降:単体攻撃→全体攻撃+爆笑ネタを3個付与。
2ゲージ目
段階以降時、即座に行動し「高温殺菌モード」に入る。

1ターン目:全体攻撃、ターゲットに「労働は最高の喜び！」を付与、爆笑ネタを付与→全体攻撃+爆笑ネタを3個付与。
2ターン目:全体攻撃→やる気満々(チャージ、チャージ中靭性保護)状態へ移行。
3ターン目:高威力全体攻撃
※1ターン目の「労働は最高の喜び！」を付与する全体攻撃は、次回以降単体攻撃に置き換わる。
高温殺菌モード:自身に「持続除菌(1ゲージ目は被ダメージ-30％、2ゲージ目は-45%。0層になった場合「蒸気洗浄」と共に解除され、最大HP10％の固定ダメージを受ける)」2層と「蒸気洗浄(与ダメージ+30％)」を付与。
会場の秩序維持:敵フィールドに2体、自軍フィールドに1体の「合金おそうじパム」を召喚。味方側の合金おそうじパムは最大1体のみフィールドに存在できる。
合金おそうじパム(味方):SPを回復しない通常攻撃のみ行える(ターゲット選択可能)。HPを持たず、攻撃対象にならない。味方キャラとしても扱わない。爆笑ネタを累計20獲得するたび追加ターンを1つ得る。追加ターン中は強化通常攻撃を発動。強化通常攻撃で合金メカヨロイ・パムキングに攻撃した時、ターゲットの「持続除菌」を1層解除。
労働は最高の喜び！:その他の効果(デバフでは無いので抵抗不可)。通常攻撃を使用すると攻撃対象に最大HP2％の確定ダメージを与え、爆笑ネタを5個得る。戦闘スキルを使用するとSPを1回復。どちらかの効果を1度発揮すると解除される。

高温殺菌モードによってこちらをお掃除しようとしてくるでっかいパム型メカ。ドスの利いたパムボイスで襲い掛かってくる。
その高温殺菌モードの内容は、高倍率の被ダメージ低下バフと火力バフ。純粋な火力と耐久力によってこちらをバシバシ殴ってくる。
これを解除するためには、こちらに配られるおそうじパムの力を借りる必要がある。
おそうじパムは爆笑ネタを累計20獲得するごとに追加ターンに入り、追加ターンの攻撃でパムキングの被ダメージ低下バフを1層解除。2層解除することで敵の高温殺菌モードは終了し、固定ダメージが入る。
敵側に定期的に召喚されるおそうじパムを倒すと爆笑ネタを5個得られる。

2ゲージ目もやることは変わらないが、高温殺菌モードの被ダメージ軽減効果が最大60%から最大90%に強化されている他、段階以降と同時に高温殺菌モードに入るため隙がない。
また新たに「労働は最高の喜び！」という効果をこちらに付与してくる。
これは事実上、純粋にこちらへのバフ効果。通常攻撃なら爆笑ネタ5個+敵最大HP2%の確定ダメージ、戦闘スキルならSP1回復。基本的にはギミック解除の為に通常攻撃を振りたいが、戦闘スキルで爆笑ネタを得られる愉悦パなら全員で戦闘スキルを振り回せる。
また大技が追加され2ターン目にチャージが入るが、チャージ後の攻撃は特に追加効果の無い普通の全体攻撃。普通に痛いので、できるだけこの攻撃が来る前に高温殺菌モードを解除し火力を下げておきたい。
注意点として、2段階目の1ターン目は確実に高温殺菌モードのバフが乗った全体攻撃が2連続で飛んでくる。HPが減っている状態で移行するとなすすべなく倒される危険性が高いので注意。

元がパムだからかこちらを妨害するような行動は一切ないものの、ひたすらにフィジカルが強い。ギミック解除を素早く行えないと火力も耐久も不足するので、爆笑ネタを高速で獲得できる愉悦パ推奨。
ボスの全体攻撃やおそうじパム(敵)の討伐でも爆笑ネタは獲得できるので、時間はかかるがギミック解除そのものはどんな編成でも可能。
雑魚掃除の早い編成や、通常攻撃を使うことが問題になりにくい編成で臨みたい。

極楽顛倒・邪願蓮主 
敵アイコン_極楽顛倒・邪願蓮主.webp
弱点:属性_物理.webp属性_雷.webp属性_虚数.webp
靭性240
※炎/氷/風/量子耐性


2ゲージ制。
1ゲージ目

1ターン目:単体攻撃→ランダムな味方2名を「幸福」にする。
2ターン目:幸福及び幸福傀儡状態のキャラを対象に攻撃、対象1人ごとにHPを回復→単体攻撃
2ゲージ目

1ターン目:単体攻撃→ランダムな味方全体を「幸福」にする。
2ターン目:幸福及び幸福傀儡状態のキャラを対象に攻撃、対象1人ごとにHPを回復→チャージし、靱性保護を得る。
3ターン目:全体強攻撃。自身に「邪笑」が付与されている場合、味方全体を「幸福傀儡」にする。
幸福:付与時と自ターン開始時に2層追加する。最大6スタック。幸福状態のキャラのターン開始時、「邪願蓮華」(弱点:属性_炎.webp属性_氷.webp属性_虚数.webp)を敵フィールド上に2体召喚する。自身が敵を攻撃するか自身が敵を倒すたびそれぞれ1層減少。ターン終了時に6層の場合この効果を削除し、「幸福傀儡」へ変化。0層になった時この効果を削除し、「顛倒離断」へ変化。
幸福傀儡:行動不可。自身のターンが回ってきた時ランダムで「怒噪」か「支配」の効果を発動し、爆笑ネタを得る。解除不可。
顛倒離断:会心ダメージ+200%(4.2異相の仲裁では80%)。3ターン。この効果を持っている場合「幸福傀儡」の効果を受けない。
邪笑:与ダメージ+10%。永続、上限10層のスタック制。解除不可。
止笑:バトル開始時0層。最大6層。「邪願蓮華」が死亡するたび+1層。6層になった時、敵全体に「からかい」(被ダメージ+20%、2ターン継続。累積可能)を付与し、自身の「邪笑」を全て解除する。

こちらを幸福漬けにしてくるボス。ギミックが今までのボスと比較してもかなり厄介なだけでなく、特にオンパロスの多くのキャラが不利となる制約がかかっており編成幅が狭く、キャラプールが豊富でないプレイヤーは厳しい戦いを強いられる。
1ゲージ目は味方2名ずつ、2ゲージ目は味方全員に「幸福」を付与してくる。
「幸福」状態を付与されると、3ターンの間ターンが来るたびにボスが取り巻きを2体召喚し、スタックが2層増加していく。このスタックが6層以上の時にターンが終了すると、2ターン継続する「幸福傀儡」となり、敵味方ランダムに通常攻撃を行うだけのポンコツとなってしまう(効果抵抗では防げず、デバフ解除効果のあるスキルで解除もできない)ため、「幸福」を6層以上にしない、可能なら0にすることが重要になる。
「幸福」は付与されたキャラクターが敵を攻撃するか敵を倒すと1層減らすことができる。記憶の精霊は対象外なため注意(記憶の精霊でない召喚物はOK)。
3ターン経過すれば「幸福」は自然に解除されるため、毎ターン攻撃を行えばギリギリ「幸福傀儡」は回避できる。
攻撃を重ね「幸福」を0層にできれば「顛倒離断」を獲得し、3ターンの間会心ダメージが大幅に増加し、「幸福傀儡」の影響も受けなくなる。
非常に強力な効果のため積極的に受けたいが、そのためには毎ターン3回以上攻撃するか、取り巻きを1体以上倒し続ける必要がある。
通常のアタッカーであれば攻撃系の必殺技や範囲攻撃に追加攻撃を活用し十分達成できる範囲だが、付与されたキャラ自身が攻撃、討伐を要求される都合上、キャストリスなどの記憶の運命のキャラクターは「幸福傀儡」にならないようにするだけで精一杯。さらに長夜月、サンデー、ヒアンシーなどの毎ターン味方相手にスキルを撃つことが想定されるキャラに至っては本来の役割を放棄して通常攻撃を行うか、「幸福傀儡」を受けるかの2択を強要される。
できる限りトリビーや爻光、丹恒・騰荒といった自発的かつそれなりの頻度の攻撃手段を持つサポーターを採用するか、デバッファー中心の手数優先の編成とするのが望ましい。
因みに銀狼LV.999のパッシブスキルなどの「効果抵抗とは別で行動制限デバフに抵抗する」効果なら「幸福傀儡」は問題なく防げる。

取り巻きは攻撃を行わず、ボスに与ダメージアップの永続バフである「邪笑」を付与する。放置しているとボスの火力がどんどん上がっていってしまうので、「幸福」の減少狙いも兼ねて取り巻きはどんどん倒したい。
倒すと爆笑ネタを獲得できる他、累計6体倒す度にボスの被ダメージがアップし、取り巻きがボスに与えた「邪笑」がリセットされる。

また2ゲージ目から追加される大技には、「邪笑」を1層でも所持していると味方全員を強制的に「幸福傀儡」にするという恐ろしい効果が備わっている。取り巻きを倒し続けてバフをかけた状態での発動を防ぐか、事前に「幸福」を0層にする事で「顛倒離断」を獲得するなどの手段で「幸福傀儡」を無効化するかのどちらかが要求される。

アッハタイムで一斉攻撃が可能な愉悦編成であれば、低火力で会心ダメバフと爆笑ネタを大量に提供してくれるため非常に戦いやすい。
味方全員で連続攻撃を仕掛けられる追加攻撃や持続編成も適性が高い。
他にも、変身中は自ターンが回ってこないファイノンなら全てのギミックを無視して戦える。仕様が特殊すぎてギミックをことごとく無視する男
ただ、ギミックとの相性の良し悪し以前に弱点属性以外の全属性に耐性を持っている点には注意が必要。


靭性？
3ゲージ制。
階差宇宙/楽園漫記のボスのうちの1体。

基本的な仕様は通常個体と同様。属性耐性が削除されている。
味方に「幸福」を付与するたびに自身の与ダメージ+2%。永続、累積可能。
「邪笑」による与ダメージアップ効果が1層につき2%に変更、累積上限撤廃。
「幸福傀儡」の効果ターンが1ターンに減少。
「顛倒離断」による会心ダメージアップ効果が80%に変更。

行動パターン
1ゲージ目

1ターン目:単体攻撃→ランダムな味方2名を「幸福」にする。
2ターン目:幸福及び幸福傀儡状態のキャラを対象に攻撃、対象1人ごとにHPを回復→単体攻撃
2ゲージ目

1ターン目:単体攻撃→ランダムな味方3名を「幸福」にする。
2ターン目:幸福及び幸福傀儡状態のキャラを対象に攻撃、対象1人ごとにHPを回復→チャージし、靱性保護を得る。
3ターン目:全体強攻撃。自身に「邪笑」が付与されている場合、味方全体を「幸福傀儡」にする。
3ゲージ目

1ターン目:味方全体を「幸福」にする→チャージし、靱性保護を得る。
2ターン目:全体強攻撃。自身に「邪笑」が付与されている場合、味方全体を「幸福傀儡」にする。
3ターン目以降:幸福及び幸福傀儡状態のキャラを対象に攻撃、対象1人ごとにHPを回復→単体攻撃
属性耐性の消滅により、通常個体よりは編成を選ばなくなっている。しかし「幸福」の仕様は据え置きのため、相変わらず記憶の運命のキャラは攻撃しないサポーターは不利。「幸福傀儡」の継続ターンは短くなっているのが救いか。
また3ゲージ目では開幕から全員に「幸福」付与→チャージと殺意全開のコンボを放ってくる。取り巻きにバフを付与され「幸福傀儡」でロックされ、なすすべなく倒される…なんて事がないように、火力強化は念入りにしておきたい。

創始の絵師、無量塔グラフィエ 
敵アイコン_創始の絵師、無量塔グラフィエ.webp
弱点:属性_炎.webp属性_雷.webp属性_量子.webp
靭性360
※物理/氷/風/虚数耐性


2ゲージ制。
1ゲージ目

1ターン目:単体攻撃→単体攻撃、対象を「身を焼く怨炎」状態にする。
2ターン目:「呑神の子」(弱点:属性_炎.webp属性_雷.webp属性_虚数.webp)を2体召喚し、全ての召喚物に「人外魔境」を1層付与。人外魔境が2層の敵は全て即座に行動する。→単体攻撃
2ゲージ目
※エンドコンテンツで戦う個体は1ターン目の4体召喚を行わない。

1ターン目:「呑神の子」を4体召喚し、全ての召喚物に「人外魔境」を1層付与。人外魔境が2層の敵は全て即座に行動する。→全体攻撃、対象を「身を焼く怨炎」状態にする。
2ターン目:「呑神の子」を2体召喚し、全ての召喚物に「人外魔境」を1層付与。人外魔境が2層の敵は全て即座に行動する。→単体攻撃
3ターン目:単体攻撃→ 味方2人を攻撃、対象を「身を焼く怨炎」状態にする。
4ターン目:「呑神の子」を2体召喚し、全ての召喚物に「人外魔境」を1層付与。人外魔境が2層の敵は全て即座に行動する。→単体攻撃
※「呑神の子」は通常の個体と異なり、単体攻撃のみ行う。

身を焼く怨炎:行動不能になり、炎属性持続ダメージを受ける。ターンが回ってきた時、通常の行動の代わりに「炎を消す」か「炎に耐える」を選択する。1ターン継続、解除不可。
炎に耐える:「身を焼く怨炎」状態の時、通常攻撃コマンドを選択で発動。SPを1回復した後ターンを即座に終了し、「忍耐」(被ダメージ-70%。1ターン継続)を獲得。
炎を消す:「身を焼く怨炎」状態の時、戦闘スキルコマンドを選択で発動。 SPは消費しない。33％の確率で「身を焼く怨炎」を解除し、HPを最大HP30%？回復。解除に失敗した場合は最大HP30％？の炎属性ダメージを受ける。失敗した場合66→100％の順で成功率がアップ。成功・失敗に関わらずターンは終了しない。
人外魔境:1層毎に最大HPと与ダメージが上昇。倒された時召喚者に炎属性ダメージを与え、SPを1回復。

壊滅の力により暴走した伝説の絵師。
行動自体は取り巻き召喚&強化を定期的に行う以外はシンプルに殴ってくるだけだが、一部攻撃に付随する行動制限デバフ「身を焼く怨炎」が厄介。
これを付与されると次の自身のターンが来るまで必殺技や追加攻撃などが発動できないのは当然として、愉悦スキルを持つキャラクターがアッハタイムで行動制限デバフを解除する仕様でも解除できない。
付与されたキャラクターは自身のターンが来ると、「炎に耐える」で被ダメージ低下バフと1SPと引き換えにそのターンをスキップするか、「炎を消す」でSPを消費し即座に解除して通常通り行動するかを選ぶ事になる。
「炎を消す」による解除の成否は確率であり、失敗すると最大HPに応じた固定ダメージを受けてしまう。この解除失敗ダメージを受けた時にHPが足りないと普通に倒れる。初期の解除成功確率は33%、成功率は失敗する度に上がり3回目で確定で成功するので、炎を消すならHPやSPに余裕を持った状態で臨みたい。成功した時は失敗した時に受けるダメージと同じ量のHPを回復するので、失敗回数が1回で済めばHPは戻ってくる。

通常のデバフ解除では解除不可なのでかなり鬱陶しいが、凍結の様な強制ターンスキップ、もつれや禁錮の様な行動遅延は発生しないうえ、1ターンしか継続しない(ターンスキップを選んでもターン終了時に自然と解除される)ため幸福傀儡のように長期的に拘束される事もない。
またボス専用デバフにしては珍しく効果抵抗で防ぐことができるので、残りHPとSPにさえ気をつければ比較的対処しやすい行動不能デバフだろう。

ただその代わりか、かなり攻撃が苛烈。
召喚される取り巻きは防御ダウン付きの単体攻撃しか行わないが、2回行動なうえバフ「人外魔境」により火力と耐久が強化されており、倒すのが遅れるとグラフィエのターンでさらに強化&即時行動までさせてくる。
残りHPが危ない状態で「身を焼く怨炎」を受けたなら、あえてターンスキップを選択し被ダメージ軽減バフを受け取るのも手。
取り巻きを倒すとSPを1回復してグラフィエにダメージを与えてくれるので、SPを惜しまず使い範囲攻撃で速攻で倒したい。

ギミック的には範囲攻撃があると楽になる程度で割とどのアタッカーでも挑めるはずなのだが、邪願蓮主に引き続き何故か弱点以外の全属性に耐性を持っているため、弱点をつけるキャラクターをメインアタッカーとして選出したい。
敵の手数の多さとヘイトアップを活用してチャージを溜め、範囲攻撃で取り巻きを倒しに行くことができる千冶・刃が最適性。一緒に編成されやすい不死途や黄泉もしっかり弱点をつける点も追い風。
次点で豊富なHPで敵の攻撃を受け自身の火力に変換できるキャストリスも相性が良いが、一緒に編成されがちなキャラクターがほぼ全員耐性に引っ掛かる点には注意。

反対に愉悦の運命はメインアタッカーである銀狼LV.999と緋英が耐性に引っかかっており、そのうえアッハタイムと「身を焼く怨炎」が重なるとそのキャラがアッハタイムに不参加になってしまうという致命的な問題まであるため、相性がかなり悪くなっている。

堕神の血・アポリ 
&ref(): File not found: "敵アイコン_堕神の血・アポリ.webp" at page "画像";
弱点:属性_氷.webp属性_量子.webp属性_虚数.webp
靭性360
※行動制限抵抗


2ゲージ制。
アクションバーに「破胞の分裂」が追加。行動するたびに「狂獣の胚芽」(弱点:属性_炎.webp属性_風.webp属性_虚数.webp)が2体召喚される。

1ゲージ目
行動しないが、攻撃を受けると「狂獣の胚芽」の行動順を早める。

2ゲージ目
段階以降時、即座に行動する。
ボスが行動するたび、「貪欲の眼」を1つ灯し「獣の視線」を1層獲得する。
段階以降時と「獣の視線」を6層所持した状態でのターン終了時、追加ターンを獲得する。

1ターン目:単体攻撃&「堕神の衰腐」1層付与→全体攻撃
2ターン目:「狂獣の胚芽」1体を吸収しHP回復&自身に「エンドサイトーシス」1層付与→単体攻撃&「堕神の衰腐」1層付与
3ターン目:2ターン目と同様
追加ターン:全体強攻撃&「源質呑み」1層付与
※吸収行動を行う時フィールドに「狂獣の胚芽」がいない場合、代わりに全体攻撃を行う。
「狂獣の胚芽」の行動パターン

1ターン目:敵1体のHPを回復し、「捕食の進化」を1層付与
2ターン目:単体攻撃&「衰腐」1層付与
※こちらから見て右側に召喚される個体は、2ターン目の行動＝単体攻撃からローテーションが開始する。

ボスがフィールドにいる時、「狂獣の胚芽」の攻撃は追加で「堕神の衰腐」と「源質呑み」を1層付与できるようになる。
また、ボスが攻撃を受けると「狂獣の胚芽」はその攻撃を行った味方キャラをロックオンする。記憶の精霊はロックオンされない。
「狂獣の胚芽」が倒されるとボスは固定ダメージを受ける。
各段階で初めてボスのHPが70%未満になった時、ボスは自身に「血液脳関門」を付与する。
「血液脳関門」がある間、アクションバーに「恒常性の乱れ」が追加される。「狂獣の胚芽」を1体倒す毎に「恒常性の乱れ」はチャージを1層獲得し、ターンが回ってくるとチャージ量に応じて「血液脳関門」にダメージを与える。
血液脳関門:ダメージを防ぐ特殊なバリア。継続中、愉悦ダメージを除き受けるダメージ-75%、速度+50%。さらに靱性保護を獲得する。解除された時、ボスは固定ダメージを受け、弱点撃破状態になる。
堕神の衰腐:3層に達すると「幻怪」状態に変化。何かしらのスキルを発動すると1層減少。解除不可、3ターン継続。記憶の精霊はこの効果を受けない。
幻怪:自身とその召喚物は一時離脱し、代わりに味方として「狂獣の胚芽」を召喚する。全ての味方がこの状態になると敗北する。一定ターン経過するか、HPが0になると解除。
源質呑み:1層毎に回復可能HP-5%。5層まで累積可能、解除不可。
衰腐:1層毎に速度-10%。5層まで累積可能、解除不可。3ターン継続。
エンドサイトーシス:与ダメージ+10%。5層まで累積可能。3ターン継続。
捕食の進化:エンドサイトーシスと同じ効果。

「貪欲」と同化し異形と化した狂気の探究者。
第一段階はボス本体は一切行動せず、第二段階から行動を開始する。

最大の特徴はHPが一定値を下回った時に発動する特殊なバリア「血液脳関門」。
このバリアは1形態ごとに使用し、HPが70%以下になると割り込みで発動してくる。また「血液脳関門」展開前はHP30%までしかHPが減らないようになっているため、大ダメージでギミックをスキップすることはできない。
「血液脳関門」は愉悦ダメージ・確定ダメージ以外を75%軽減する極悪仕様。加えて確定ダメージは「血液脳関門」に与えたダメージを記録できない。
また「血液脳関門」が展開されるとアクションバーに「恒常性の乱れ」が追加される。こちらはプレイヤーに有利な要素であり、ターンが回ってくるとチャージ量に応じて「血液脳関門」にダメージを与えてくれる。
定期的に召喚される「狂獣の胚芽」を倒せばボスにダメージが入る他、「恒常性の乱れ」のチャージが増加し効率良く「血液脳関門」を削れる。

他にも「源質呑み」と「衰腐」でこちらの回復可能HPと速度を削いできたり、「堕神の衰腐」を累積させて味方を強制的に一時離脱させてきたり、「狂獣の胚芽」を活用して回復、自己強化したりなど、厄介な能力が目白押し。
特に「源質呑み」は永続かつ解除不可、さらにエーグルの時のような味方の最大HPを増やせるギミックもないため、長期戦になればなるほど不利になっていく。というか普通に火力が高いので殴り倒される。
「狂獣の胚芽」に行動させなければ「源質呑み」以外の妨害要素はほぼ発動できないため、「狂獣の胚芽」が召喚されたら最優先で倒すべし。
「堕神の衰腐」はこちらがスキルを発動するたびに1層減らせるので、速度が高いか、自身のターン以外でもスキルが発動できるキャラなら容易に対処できる。

最も適性が高いのは弱点をつける愉悦アタッカーである銀狼LV.999とアベンチュリン・波と戯れる夏。もちろん緋英や火花も有利に戦いを進められる。
「血液脳関門」の仕様上、愉悦キャラ以外はどうしても非常に困難な戦いを強いられる事になってしまう。
確定ダメージでゴリ押す手もあるが、上記の通り「血液脳関門」に与えたダメージを記録できないため、記録と放出が同タイミングで行われる開拓者-記憶とキュレネはかなり不利。
一方で「血液脳関門」展開中も取り巻きへのダメージは記録できるため、取り巻きへのダメージから確定ダメージを転移できる1凸トリビーは多少有利。
記録と放出が別タイミングで行われるサフェル、1凸ロビン・夏空の歌、完凸ゼーレなどは、バリア展開前に与えたダメージを元に確定ダメージを「血液脳関門」にぶつけることができるため更に有利。

「血液脳関門」の極悪仕様が故かHPそのものは少なめ。バリアさえ割ってしまえばどうとでもなるため、とにかくバリアの破壊に全力を尽くそう。

