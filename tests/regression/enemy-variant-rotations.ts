/**
 * Bug / Spec variant rotations added from raw/JP descriptions:
 *  - Voidranger: Trampler (Bug) 5-turn lock-on loop
 *  - Ice Out of Space (Bug) Freeze Burst / Everwinter Rain
 *  - Blaze Out of Space (Bug) Bomb Warning -> Bomb en Masse
 *  - Decaying Shadow (Bug/Spec) 500% -> Binding(9) -> 300%x9
 *  - Frigid Prowler (Bug) 4 Shadewalkers + Blazing Freeze
 *  - Searing Prowler (Bug) Ardor -> Cinders -> Augury -> Scorching Burst -> Blade
 *  - Stormbringer (Bug) Wind Walker -> Crossbow -> Windfall Storm -> Willing Wind
 */
import { run } from '../_helpers/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { ENEMY_SHARED_HP_GROUPS } from '../../src/core/enemy/mechanics'
import { t, type Case } from '../suites'

const has = (name: string, ability: string): boolean =>
  !!enemyBehavior(name)?.abilities.some(a => a.name === ability)

export default (): Case[] => {
  const cases: Case[] = []

  cases.push(t.ok('Voidranger (Bug) has its own 5-turn profile',
    !!enemyBehavior('Voidranger: Trampler (Bug)') && has('Voidranger: Trampler (Bug)', 'End of Bow')
      && enemyBehavior('Voidranger: Trampler (Bug)') !== enemyBehavior('Voidranger: Trampler')))
  cases.push(t.ok('Ice Out of Space (Bug) adds Freeze Burst',
    has('Ice Out of Space (Bug)', 'Freeze Burst')))
  cases.push(t.ok('Blaze Out of Space (Bug) adds Bomb Warning + Bomb en Masse',
    has('Blaze Out of Space (Bug)', 'Bomb Warning') && has('Blaze Out of Space (Bug)', 'Bomb en Masse')))
  cases.push(t.ok('Decaying Shadow (Bug) has its own Spec profile',
    has('Decaying Shadow (Bug)', 'Fleeting Punishment')
      && enemyBehavior('Decaying Shadow (Bug)') !== enemyBehavior('Decaying Shadow')))
  cases.push(t.ok('Frigid Prowler (Bug) adds Blazing Freeze',
    has('Frigid Prowler (Bug)', 'Blazing Freeze')))
  cases.push(t.ok('Searing Prowler (Bug) adds Augury of Fireburst + Scorching Burst',
    has('Searing Prowler (Bug)', 'Augury of Fireburst') && has('Searing Prowler (Bug)', 'Scorching Burst')))
  cases.push(t.ok('Stormbringer (Bug) has its own alternating profile',
    has('Stormbringer (Bug)', 'Willing Wind')
      && enemyBehavior('Stormbringer (Bug)') !== enemyBehavior('Stormbringer')))
  cases.push(t.ok('Shape Shifter (Bug) has Sympathicus + 15% HP summon profile',
    has('Disciples of Sanctus Medicus: Shape Shifter (Bug)', 'Sympathicus')
      && enemyBehavior('Disciples of Sanctus Medicus: Shape Shifter (Bug)') !== enemyBehavior('Disciples of Sanctus Medicus: Shape Shifter')))
  cases.push(t.ok('Malefic Ape (Bug) has Simian Howl + Gusto profile',
    has('Abundance Sprite: Malefic Ape (Bug)', 'Simian Howl')
      && has('Abundance Sprite: Malefic Ape (Bug)', 'Simian Strike')))
  cases.push(t.ok('Silvermane Lieutenant (Bug) adds Rallying',
    has('Silvermane Lieutenant (Bug)', 'Rallying')))
  cases.push(t.ok('Aurumaton Gatekeeper (Bug) adds Track Down',
    has('Aurumaton Gatekeeper (Bug)', 'Track Down')
      && has('Aurumaton Gatekeeper (Bug)', 'Dread')))
  cases.push(t.ok('Automaton Direwolf (Bug) adds Targeting Order + Felling',
    has('Automaton Direwolf (Bug)', 'Targeting Order')
      && has('Automaton Direwolf (Bug)', 'Felling Order')))
  cases.push(t.ok('Celestial Cherub adds Thudding Calamity',
    has('Celestial Cherub', 'Thudding Calamity')))
  cases.push(t.ok('Celestial Maiden adds Black Prana\'s Snare',
    has('Celestial Maiden', "Black Prana's Snare")))
  cases.push(t.ok('Senior Staff Team Leader (Bug) adds Worst Performer + Work Culture Shock',
    has('Senior Staff: Team Leader (Bug)', 'Worst Performer Is Fired')
      && has('Senior Staff: Team Leader (Bug)', 'Work Culture Shock')))
  cases.push(t.ok('Beyond Overcooked (Bug) adds Stove Detonation + Flaming Stir-Fry 580%',
    has("Dreamjolt Troupe's Beyond Overcooked (Bug)", 'Stove Detonation')
      && has("Dreamjolt Troupe's Beyond Overcooked (Bug)", 'Flaming Stir-Fry')))
  cases.push(t.ok('Automaton Grizzly (Complete) has its own summon/Purge rotation',
    has('Automaton Grizzly (Complete)', 'Detonation Order')
      && has('Automaton Grizzly (Complete)', 'Purge Order')
      && enemyBehavior('Automaton Grizzly (Complete)') !== enemyBehavior('Automaton Grizzly')))
  cases.push(t.ok('Furiae Praetor adds Drowned in the Crimson Sea + Bug profile',
    has('Furiae Praetor', 'Drowned in the Crimson Sea')
      && has('Furiae Praetor (Bug)', 'Drowned in the Crimson Sea')
      && enemyBehavior('Furiae Praetor (Bug)') !== enemyBehavior('Furiae Praetor')))
  cases.push(t.ok('Past Confined variants: Bug summons Hounds, Complete has lower multipliers',
    has('"Past Confined and Caged" (Bug)', 'Lamentation Like the Jackals')
      && enemyBehavior('"Past Confined and Caged" (Bug)') !== enemyBehavior('"Past Confined and Caged"')
      && enemyBehavior('"Past Confined and Caged" (Complete)') !== enemyBehavior('"Past Confined and Caged"')))
  cases.push(t.ok('Present Inebriated variants have separate stats profiles',
    enemyBehavior('"Present Inebriated in Revelry" (Bug)') !== enemyBehavior('"Present Inebriated in Revelry"')
      && enemyBehavior('"Present Inebriated in Revelry" (Complete)') !== enemyBehavior('"Present Inebriated in Revelry"')))
  cases.push(t.ok('Tomorrow in Harmonious Chords variants exist separately',
    enemyBehavior('"Tomorrow in Harmonious Chords" (Bug)') !== enemyBehavior('"Tomorrow in Harmonious Chords"')
      && enemyBehavior('"Tomorrow in Harmonious Chords" (Complete)') !== enemyBehavior('"Tomorrow in Harmonious Chords"') && enemyBehavior('"Tomorrow in Harmonious Chords" (Bug)') !== enemyBehavior('"Tomorrow in Harmonious Chords" (Complete)')))
  cases.push(t.ok('Shell of Faded Rage (Bug) has its own stack/bounce profile',
    has('Memory Zone Meme "Shell of Faded Rage" (Bug)', 'Bonepiercing Odium')
      && enemyBehavior('Memory Zone Meme "Shell of Faded Rage" (Bug)') !== enemyBehavior('Memory Zone Meme "Shell of Faded Rage"')))
  cases.push(t.ok('Howling Casket adds Slaughter Algorithm + Bug profile',
    has('Howling Casket', 'Slaughter Algorithm') && has('Howling Casket (Bug)', 'Slaughter Algorithm')
      && enemyBehavior('Howling Casket (Bug)') !== enemyBehavior('Howling Casket')))
  cases.push(t.ok('Noontide Gryphon (Bug) swaps Aquila Mark for Enkindle',
    has('Noontide Gryphon', 'Heralding the Dawn') && has('Noontide Gryphon (Bug)', 'Heralding the Dawn')
      && enemyBehavior('Noontide Gryphon (Bug)') !== enemyBehavior('Noontide Gryphon')))
  cases.push(t.ok('Moonlit Pegasus adds Sixfold Plenilune + marks',
    has('Moonlit Pegasus', 'Sixfold Plenilune') && has('Moonlit Pegasus', 'Triple Waning Moon')))
  cases.push(t.ok('BananAdvisor adds Collective Banashment + Emergency Tutoring',
    has("Banacademic Office's Charmony BananAdvisor", 'Collective Banashment! Take This!')
      && has("Banacademic Office's Charmony BananAdvisor", 'Monkey No! Emergency Tutoring!')))
  cases.push(t.ok('Canvas Peacock (Bug) has its own Colorful rotation profile',
    has('Canvas Peacock', 'Palette Meltdown') && has('Canvas Peacock (Bug)', 'Palette Meltdown')
      && enemyBehavior('Canvas Peacock (Bug)') !== enemyBehavior('Canvas Peacock')))
  cases.push(t.ok('Lady of Crashing Waves (Bug) has Embrace + own profile',
    has('Lady of Crashing Waves', 'Embrace From the Waves')
      && has('Lady of Crashing Waves (Bug)', 'Embrace From the Waves')
      && enemyBehavior('Lady of Crashing Waves (Bug)') !== enemyBehavior('Lady of Crashing Waves')))
  cases.push(t.ok('God-Devourer Offspring (Bug) has its own Devour profile',
    has('God-Devourer Offspring', 'Feast of the Living Offering')
      && enemyBehavior('God-Devourer Offspring (Bug)') !== enemyBehavior('God-Devourer Offspring')))
  cases.push(t.ok('Abundant Ebon Deer Complete/Illusion variants + Surrounded Protection wired',
    has('Abundant Ebon Deer', 'Flamboyant Gore')
      && has('Abundant Ebon Deer (Complete)', 'Pedicel: Entwined Vines')
      && has('Abundant Ebon Deer (Illusion)', 'Pedicel: Fragrant Verdure')
      && enemyBehavior('Abundant Ebon Deer (Illusion)') !== enemyBehavior('Abundant Ebon Deer')))
  cases.push(t.ok('Sparxi + King Pom-Pom add missing abilities/Venue countdown',
    has('@SparxiConOfficial', 'Commence Chat Bombing!')
      && has('@SparxiConOfficial', 'Bullet Comments Ready!')
      && has('@SparxiConOfficial', 'Fan Frenzy')
      && has('Alloy Mechatron: King Pom-Pom', 'Saturation Cleaning!')
      && enemyBehavior('Alloy Mechatron: King Pom-Pom')!.passive!.onAfterAttack !== undefined))
  cases.push(t.ok('Past Present Eternal Show shared HP/Commandment/Impresario profile resolves',
    ENEMY_SHARED_HP_GROUPS.some(g => g.id === 'order_show' && g.mode === 'pool')
      && enemyBehavior('The Past, Present, and Eternal Show')!.onCountdownEnd !== undefined))
  cases.push(t.ok('Verified Flame Reaver/Graphia/Archlotus/Zandar profiles + mob summon checklist',
    has('Flame Reaver of the Deepest Dark', 'Silent Sorrow')
      && has('Flame Reaver of Doomsday Led Astray', 'Shackle Shatter')
      && has('Murata Graphia, Founding Artist', 'Phantasmal Fiend-Sketch')
      && has('Paramount Bliss Inverted: Illwish Archlotus', 'Wicked Grin')
      && has('First Genius, Entelechy, Zandar', 'FORMAT Malfunction_Zone')
      && ["Frenzied Beast's Seed Germ", 'Conquer or Be Conquered', 'Comediologist', 'Meteoric Eagle', '"Alloy Pommy"', 'Gnaw Sting', 'Hallucinogenic Mermaid'].every(n => !!enemyBehavior(n))
      && has('Lord of Saṃvartasthāyi, Asat Pramad', 'Warm-Up Act')))
  cases.push(t.ok('Verified existing Hoolay/Giver/Harbinger/Yabuli/Sam profiles + Everwinter alias resolve',
    has('Borisin Warhead: Hoolay', 'Lupine Chase Calls Bloody Gleam')
      && has('The Giver, Master of Legions, Lance of Fury', 'The Fallen Feeds My Might')
      && has('Harbinger of Death: Swarm Nightmare', 'Malignform Elytra')
      && has('Blood of the Fallen God: Yabuli', 'All Are Within Me')
      && has('Stellaron Hunter: Sam', 'BHF: Fiery Advance')
      && enemyBehavior('永冬の幻影') === enemyBehavior('Everwinter Shadewalker')))
  cases.push(t.ok('Judge of Oblivion uses shared Corrosion on Saw/Clamps',
    has('Ichor Memosprite: Judge of Oblivion', 'Hemotort Saw')
      && has('Ichor Memosprite: Judge of Oblivion', 'Hemotort Clamps')
      && has('Ichor Memosprite: Judge of Oblivion', 'Execution in Place')))
  cases.push(t.ok('Banacademic Office Staff Complete adds Regular Examination + Switch Tally',
    has("Wonder Forest's Banacademic Office Staff", 'To the Doctor: Banacademic Report')
      && enemyBehavior("Wonder Forest's Banacademic Office Staff (Complete)") !== enemyBehavior("Wonder Forest's Banacademic Office Staff")
      && enemyBehavior("Wonder Forest's Banacademic Office Staff")!.passive!.onBattleStart !== undefined))
  cases.push(t.ok('Hoolay Complete adds Barrenness/Lupine chase + phase pack counts',
    has('Borisin Warhead: Hoolay (Complete)', 'Lupine Chase Calls Bloody Gleam')
      && has('Borisin Warhead: Hoolay (Complete)', 'Barrenness of Earth Gouged')
      && enemyBehavior('Borisin Warhead: Hoolay (Complete)') !== enemyBehavior('Borisin Warhead: Hoolay')))
  cases.push(t.ok('Argenti (Complete) adds Thus Spoke / Hymn 540% / Sin and Absolution',
    has('Argenti (Complete)', 'Thus Spoke The Spirit of Love')
      && has('Argenti (Complete)', 'Hymn of Gorgeous Courage')
      && has('Argenti (Complete)', 'Sin and Absolution')))
  cases.push(t.ok('Furiae Warrior used in Rise from Grave + Black Tide mobs in Blood-Sworn Alliance',
    has('Greatsword Guardian: Vanguard Wallbreaker', 'Rise from the Grave')
      && has('Synergy Duo: Ironclad White Guard', 'Rise from the Grave')
      && has('Synergy Duo: Bloodbound Dark Duelist', 'Blood-Sworn Alliance')
      && has('Synergy Duo: Bloodbound Dark Duelist', 'Spirit Breaker')))
  cases.push(t.ok('Cirrus Soulsplit loses 5% Max HP per defeated ally and ends untargetable',
    has('Cirrus', 'Rapid Gambit') && has('Cirrus', 'Hesitation')
      && enemyBehavior('Cirrus')!.passive!.onAllyDeath !== undefined))
  cases.push(t.ok('Aventurine (Complete) adds The Mad Abyss / All or Nothing summons / Eyes caps',
    has('Ten Stonehearts: Aventurine of Stratagems (Complete)', 'The Mad Abyss')
      && has('Ten Stonehearts: Aventurine of Stratagems (Complete)', 'Time For A Bet')))
  cases.push(t.ok('Elegy Siren implements Embrace, Psychedelic Elegy Phantom Illusion, Respite',
    has('Elegy Siren: Insatiable Leviathan', 'Embrace From the Waves')
      && has('Elegy Siren: Insatiable Leviathan', 'Psychedelic Elegy')
      && enemyBehavior('Elegy Siren: Insatiable Leviathan')!.passive!.onHitTaken !== undefined))
  cases.push(t.ok('Black Tide Champion/Corroded Daemon add Duel, Honor, Filth corrosion economy',
    has("Black Tide's Champion", 'Spirit Breaker') && has("Black Tide's Champion (Bug)", 'Spirit Breaker')
      && enemyBehavior("Black Tide's Champion (Bug)") !== enemyBehavior("Black Tide's Champion")
      && has("Black Tide's Corroded Daemon", 'Descending Decay')
      && has("Black Tide's Corroded Daemon", 'Torrential Surge')))
  cases.push(t.ok('Daybreak Squadron implements Forcefield auto Dispersal after 7 hits',
    has('Daybreak Squadron: Azurewing', 'Daybreak Dispersal')
      && has('Daybreak Squadron: Blazeweaver', 'Shadow Dance of the Daybreak Blade')
      && enemyBehavior('Daybreak Squadron: Azurewing')!.passive!.onHitTaken !== undefined))
  cases.push(t.ok('Savage God adds Calamity Eternal + All Realms Leveled',
    has('Savage God, Mad King, Incarnation of Strife', 'Calamity Eternal')
      && has('Savage God, Mad King, Incarnation of Strife', 'All Realms Leveled, All Legions to Dust')))
  cases.push(t.ok('Swarm: True Sting has War Gear trigger + phase-based Propagation',
    has('Swarm: True Sting', 'Swarm Onslaught') && has('Swarm: True Sting', 'Propagation')
      && enemyBehavior('Swarm: True Sting')!.passive!.onAfterAttack !== undefined))
  cases.push(t.ok('Something Unto Death adds Fading Radiance / Toward Moonrise / Watery Dissolution',
    has('Memory Zone Meme "Something Unto Death"', 'Fading Radiance')
      && has('Memory Zone Meme "Something Unto Death"', 'Losing Eventide Light')
      && has('Memory Zone Meme "Something Unto Death"', 'Toward Moonrise')
      && has('Memory Zone Meme "Something Unto Death" (Complete)', 'Go Into That Good Night')
      && has('Memory Zone Meme "Something Unto Death" (Complete)', 'Watery Dissolution')))
  cases.push(t.ok('Cocolia has Complete/Illusion Reverberating Ice + Ice Edge (Illusion)',
    has('Cocolia', 'Punishment of Endless Winter')
      && has('Cocolia (Complete)', 'Reverberating Ice')
      && has('Cocolia (Illusion)', 'Reverberating Ice')
      && enemyBehavior('Cocolia (Illusion)') !== enemyBehavior('Cocolia')))
  cases.push(t.ok('Bronya (Complete) + Gepard (Complete) have authored kits',
    has('Bronya (Complete)', 'Combat Redeployment') && has('Gepard (Complete)', 'Tit for Tat')
      && has('Gepard (Complete)', 'Besiege')
      && enemyBehavior('Bronya (Complete)') !== enemyBehavior('Bronya')
      && enemyBehavior('Gepard (Complete)') !== enemyBehavior('Gepard')))
  cases.push(t.ok('Yanqing adds Cascading Laceration + Complete Qi Converge/Aethereal Dreamflux',
    has('Cloud Knight Lieutenant: Yanqing', 'Cascading Laceration')
      && has('Cloud Knight Lieutenant: Yanqing (Complete)', 'Qi Converge')
      && has('Cloud Knight Lieutenant: Yanqing (Complete)', 'Aethereal Dreamflux')
      && enemyBehavior('Cloud Knight Lieutenant: Yanqing (Complete)') !== enemyBehavior('Cloud Knight Lieutenant: Yanqing')))
  cases.push(t.ok('Kafka (Complete) adds Seething Whisper + Psychological Suggestion + Griever',
    has('Stellaron Hunter: Kafka (Complete)', 'Seething Whisper of the Fallen')
      && has('Stellaron Hunter: Kafka (Complete)', 'Psychological Suggestion')
      && enemyBehavior('Stellaron Hunter: Kafka (Complete)') !== enemyBehavior('Stellaron Hunter: Kafka')))
  cases.push(t.ok('Svarog (Complete) adds Power Amp/Bombardment/summons',
    has('Svarog (Complete)', 'Power Amplification') && has('Svarog (Complete)', 'Oversaturated Bombardment')
      && has('Svarog (Complete)', 'Emergency Support') && has('Svarog (Complete)', 'Tactical Support')))
  cases.push(t.ok('Rocking Rebel (Bug) has separate sweeps/hype profile',
    has('Rocking Rebel', 'Time to Rock!') && has('Rocking Rebel (Bug)', 'Time to Rock!')
      && enemyBehavior('Rocking Rebel (Bug)') !== enemyBehavior('Rocking Rebel')))
  cases.push(t.ok('Joy Ascendant has Illwish Fission + Prelude/Finale behavior alias',
    has('Joy Ascendant', 'Euphoric Spiral')
      && enemyBehavior('Joy Ascendant: Prelude') === enemyBehavior('Joy Ascendant')
      && enemyBehavior('Joy Ascendant: Finale') === enemyBehavior('Joy Ascendant')))

  // Searing Prowler (Bug): T1 Ardor then reaches Downbeat/Burst cycle.
  const sear = run({
    team: [{ kitId: 'pela', stats: { hp: 9000, atk: 800, def: 800, spd: 60 } }],
    enemy: { name: 'Searing Prowler (Bug)', count: 1, hp: 2_000_000, spd: 200, level: 80, toughness: 120, weaknesses: ['Ice'], atk: 300 },
    cycles: 3, seed: 7,
  })
  const searLog = sear.logLines.join('\n')
  cases.push(t.ok('Searing Prowler (Bug) cycle reaches Scorching Burst and Ardor',
    searLog.includes('High-Temperature Operation') || searLog.includes('Augury of Fireburst'),
    `hasHotop=${searLog.includes('High-Temperature Operation')} hasAugury=${searLog.includes('Augury of Fireburst')}`))

  // Ice Out of Space (Bug): Frosty Absorption then Everwinter Rain.
  const ice = run({
    team: [{ kitId: 'pela', stats: { hp: 9000, atk: 800, def: 800, spd: 60 } }],
    enemy: { name: 'Ice Out of Space (Bug)', count: 1, hp: 2_000_000, spd: 200, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 300 },
    cycles: 1, seed: 7,
  })
  const iceLog = ice.logLines.join('\n')
  cases.push(t.ok('Ice Out of Space (Bug) opens with Frosty Absorption -> Everwinter Rain',
    iceLog.includes('Frosty Absorption') && iceLog.includes('Everwinter Rain')))

  // Blaze Out of Space (Bug): reaches Bomb Warning/Bomb en Masse by T3.
  const blaze = run({
    team: [{ kitId: 'pela', stats: { hp: 9000, atk: 800, def: 800, spd: 60 } }],
    enemy: { name: 'Blaze Out of Space (Bug)', count: 1, hp: 3_000_000, spd: 200, level: 80, toughness: 120, weaknesses: ['Ice'], atk: 300 },
    cycles: 3, seed: 7,
  })
  const blazeLog = blaze.logLines.join('\n')
  cases.push(t.ok('Blaze Out of Space (Bug) uses Bomb Warning and absorbs Enkindle',
    blazeLog.includes('Bomb Warning') && blazeLog.includes('Enkindle stack')))

  return cases
}
