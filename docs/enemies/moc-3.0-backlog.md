# MoC 1.0 – 3.0 Enemy Backlog

Scope: every enemy in the nanoka MoC archive through version 3.0
(`hsr-data/endgame-moc.json`: 92 unique base enemies across 29 versions).
`docs/enemies/mechanics-audit.md` matches raw **skill names**; passive hooks, state machines and
shared primitives are often reported as missing even when they are authored. Treat the audit as a
candidate queue, not a defect list.

## Implemented

### 2026-12-14 pass
- **Kafka**: `Tremble` (Shock detonates once after her attack); `Cruelty` (follow-up once per
  action when another enemy hits a Shocked ally) through the new
  `EnemyPassive.onTargetAttacked` → `EventBus.fireAfterAttack` hook.
- **Sam**: `Secondary Combustion` + 5 `Molten Energy`; SP-consuming Skill burns 160% ATK HP and
  removes 1 energy; healing received −90%; Weakness Break / 0 energy dispels the state, restores
  all SP and applies +50% DMG taken.
- **Aurumaton Spectral Envoy**: Reverberation converts into Strong Reverberation (Imprisonment
  1 turn + 70% delay) when the target is attacked; the original marker is consumed.
- **Juvenile Sting**: `Meiotic Division` self-summon with a 2-turn cooldown.
- **Argenti**: `Spear & Shield` summons a random `"Speartip"` / `"The Shield"` / `"The Honored"`.

### 2026-12-15 pass
- **Something Unto Death**: player actions lock targets on; on the boss turn each locked
  character gets Morbid Dream + a matching Sombrous Sepulcher; all characters Dreamed or downed
  ends the battle in defeat (`Simulator.forceDefeat` + `BattleEngine` check); killing a Sepulcher
  clears its owner's Dream; Biting Obituary is removed on Weakness Break.
- **Ten Stonehearts: Aventurine of Stratagems**: per-turn Gamble (`Favored by Fortune` +50% DMG /
  `Down on Your Luck` +20% DMG taken), Points Fountain drains 10 Energy, loser/winner abilities
  inflict Imprisonment.
- **The Past, Present, and Eternal Show**: shared HP group with the three puppets, Impresario
  selection (+10% SPD, extra action, 175% break delay / all-broken 15% self-damage + 100% delay
  + 50% vulnerability, recovery re-designation), Commandment countdown (70 SPD, 25% delay on
  puppet break, Dance for Synchrony dispels/restores puppets), new `onAllyBreak` / `onAllyRecover`
  hooks in `BreakResolver`.
- **Sam**: 30% Fire echo of the original skill damage on Combusted SP.
- **Argenti**: Soulfreed after all three statue variants die (+66.7% DMG, cleared by break),
  Speartip death-rattle 80% Max HP / 20 Toughness while Soulfreed, The Shield barrier on Argenti
  and attacker shield on death, honors/statue behaviors kept.
- **Furiae Praetor**: `Rise from the Grave` summons two Furiae Warriors.
- **The Giver**: War Armor (7 stacks), Conquered + Strife-Granted Fear per character, a linked
  Conquer or Be Conquered add per character (removed on add death).
- **Wonder Forest's Banacademic Office Staff**: shared HP with Banacademic members,
  End-of-Semester Dinner countdown resets Off-Class channels / clears CC / restores broken bars,
  `Monkey Yes! Holiday Activities!` (+10% ATK, 2 stacks, 2 turns), `Teach Monkeys a Banalesson`
  Slow (50% roll, −20% SPD, 2 turns).
- **Mara-Struck Warden**: `Sawing Evil: Chop` available once Maddening is dispelled.
- **Memory Zone Meme "Insatiable Vanity"**: Deception's Crown also dispelled on Weakness Break.

### 2026-12-15 follow-up pass
- **The Giver**: `damageTakenMult` hook in `DamagePipeline` — attacked by a `Conquered` character
  gives ×2 damage (`Bearing All Wounds`); Conquer or Be Conquered reflects its HP loss as
  percentage healing to its linked character; its death drains 13.5%/10% (Complete) Max HP from
  The Giver.
- **Savage God**: `Valorous Death` / `Calamity Eternal` covered by the existing Glory + Titanic
  Corpus stack mechanics (Titanic Corpus overrides War Armor, dispels per Glory stack, restores
  at turn end); phase 2 transition keeps the authored 50% HP threshold.
- **Argenti (Complete)**: exact variant kit — Piety 500%, Imbue Devotion 440%/220%, So Cometh
  Beauty's Knight 220% / 330% Soulfreed, Martyrdom of Grandiosity +12%/attack stack, Spear &
  Shield, Knights (4 Speartips + full heal of statues).
- **Something Unto Death (Complete)**: exact variant kit — Harrowing Obituary 50% for 1 turn,
  stacking 12% DMG Boost per use, +1 Sepulcher HP bar per use (authored +50% HP), Soulfreed-
  style Morbid Dream lock-on/defeat condition.
- **The Past, Present, and Eternal Show**: `Dance for Synchrony` now queues an extra action for
  every Puppet of the Order after clearing CC/broken states; Phase 2 (`hpBelow 50%`) makes
  Commandment immediate, gives Tomorrow an extra action, advances Present 35% and delays Past 35%.
- **Aurumaton Spectral Envoy**: `Soul Warrant` resolves `Heaven's Fall` on Strong-Reverberated
  targets at the next Envoy turn (coefficient authored 360% Physical because raw has no value).
- **Argenti base**: statue death-rattle scales to 80% Max HP / 20 Toughness while Soulfreed.
- **Marа-Struck Warden / Insatiable Vanity**: Maddening dispel exposes Chop; Crown is dispelled
  on Weakness Break.
- **Small mobs**: Hoolay Moon Rage / Moonhowl Lupus, Grizzly Firepower Refactor, Heartbreaker
  Safeguard, Dragonfish Candle Flame, Shell/Heartbreaker Aegis and Winder Goon Set Alarm were
  confirmed implemented (false positives).

### Jest / suite status
- `tests/regression/enemy-moc30.ts`: 16 cases.
- `tests/golden/enemies/inventory.ts`: 704 abilities, 3574 requirements, 67 state-gated,
  2 phased behaviours.
- Full suite: only the two pre-existing missing `reference/total_guide.txt` regressions fail.

### 2026-12-15 completion pass
- **Giver**: new `maxRestorablePct` stat in `Unit` + `HealingPipeline` cap — `Conquered` now
  reduces Maximum Restorable HP by 50% (was `inHeal −50%`); Conquer or Be Conquered healing uses
  the reduced pool; `Glory to All Honorable Dead` clears `Strife-Granted Fear` when `Conquered`
  is gone; `The Fallen Feeds My Might` absorbs remaining adds on Giver death, cleanses/de-breaks
  Savage God and grants Toughness Protection + absorbed DMG.
- **Aventurine (Complete)**: exact Complete values (300/110×5-8/200/500%), `Eyes Once/Twice/
  Thrice Closed` odds 1→16, Fenge's Gift (+15% DMG/stack) / Fenge's Curse (+2% taken/stack) with
  stacks equal to odds, Deep in Debt (+20% DMG per Gamble), `Big Spenders' Mad Party` advances
  next action 60%, Imprisonment 50% delay.
- **Something Unto Death**: Morbid Dream freezes duration ticking (`TurnManager.endTick`),
  `Toward Moonrise` regenerates 100% Max Energy for all characters when Morbid Dream is applied;
  Complete `Harrowing Obituary` variant kit.
- **The Show / Present**: `Dance for Synchrony` authored 200% ATK Physical to living characters;
  Present's `Wash Away All Sins For You` releases 300% ATK Wind on WindShear/Shock-afflicted
  characters after `A Cup Runneth Over For You`.
- **Checked existing**: `Dreamjolt Troupe's Fortune Seller` (Prizepool / Lost 50/50 / Guarantee /
  Jackpot by killing-blow type), `Bubble Hound` (Hearty Revelry / Libation of Sweetness),
  `Mask of No Thought` (Energy Burst +15 Energy) were already authored in `mob-profiles.ts`.

## Remaining authored/edge items (MoC ≤3.0)

1. **The Giver**: `Glory to All Honorable Dead` (Fear follows Conquered dispel) full link,
   `The Fallen Feeds My Might` absorption into Savage God, and exact Max-Restorable-HP pool
   (currently `inHeal −50%` approximation).
2. **Savage God**: `Calamity Eternal` is not a raw skill entry; Glory/Titanic Corpus run from
   spawn + per-skill/ult Glory gain; authored 9 Corpus stacks.
3. **Argenti base vs Complete**: exact Soulfreed encounter trigger script is not in raw;
   Complete variant ladders are now exact, base statue ladders remain 60/80% authored.
4. **Something Unto Death**: trapped-character buff duration freeze and `Toward Moonrise` ally
   Energy regeneration are not implemented; Sepulcher HP bar growth uses authored +50%/bar.
5. **The Show**: exact `Dance for Synchrony` damage is absent from raw (extra actions are
   authored); Present's released `Wash Away All Sins For You` still has no coefficient.
6. **Aventurine**: full blind-bet/dice/debt economy (`Big Spenders' Mad Party`, "Eyes" riders
   are absent from raw skills); per-turn Gamble is authored.
7. **Aurumaton Spectral Envoy**: `Heaven's Fall` coefficient authored 360% (raw has no value).
8. **Sam**: 30% echo uses the captured last hit; exact per-SP-slot accounting / healing source
   exception remain minor deviations.
9. **Dreamjolt Fortune Seller / Bubble Hound channels** and Mask of No Thought `Energy Burst`
   remain unauthored.

## Audit false positives (already implemented, name mismatch)

Guardian Shadow `Inevitable Punishment`, Grunt/Senior Staff `Performance Boost`,
Shape Shifter `Vigor Draining`, Beyond Overcooked `Kitchen Mishap` / `Flame-Forged Feast` /
`Inferno Stove`, Golden Hound `Rebound Roar`, Searing Prowler `Melt`, Stormbringer
`Wind-Twisting Crossbow` / `Storm Cyclone`, Decaying Shadow `Fleeting Veil`, Automaton
Grizzly/Spider `Chains of Destruction`, Aurumaton Gatekeeper `Farewell Etiquette`,
Furiae/Savage God `Polis Protector`, Heartbreaker `Aegis of the Unyielding`,
Shell of Faded Rage `Disembodied Shell`, Entranced Dragonfish `Candle Flame`,
Winder Goon `Set Alarm` (shared cast), Hoolay `Moon Rage` / `Moonhowl Lupus` helpers.
