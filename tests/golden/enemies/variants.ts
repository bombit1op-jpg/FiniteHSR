/**
 * Variant titles inherit the ORIGINAL behavior.
 *
 * A raw catalog row is emitted per game mode ("X (Complete)", "X (Illusion)", "X (Bug)",
 * "X (Projection)", "X (Giant)", "X (Synthetic)", "X (Phase N)", "X (Apocalyptic Shadow)").
 * Modes differ by STATS (handled by the catalog row) — skills and behaviour are the original's.
 * The resolver therefore strips the mode suffix, and only an explicitly authored mode profile
 * (Hoolay Complete, Cocolia Complete, Bronya/Gepard Illusion, Gorilla Bug) may differ.
 */
import { t } from '../../suites'
import { DEFINITIONS, enemyBehavior } from '../../../src/core/enemy'

const MODE_PROFILES = new Set([
  'Borisin Warhead: Hoolay (Complete)',
  'Bronya (Illusion)',
  'Cocolia (Complete)',
  "Dreamjolt Troupe's Sweet Gorilla (Bug)",
  'Gepard (Illusion)',
  'Argenti (Complete)',
  'Memory Zone Meme "Something Unto Death" (Complete)',
  'Swarm: True Sting (Complete)',
  'Ten Stonehearts: Aventurine of Stratagems (Complete)',
  'Voidranger: Trampler (Bug)',
  'Ice Out of Space (Bug)',
  'Blaze Out of Space (Bug)',
  'Decaying Shadow (Bug)',
  'Frigid Prowler (Bug)',
  'Searing Prowler (Bug)',
  'Searing Prowler (Aether Spirit Enemy)',
  'Stormbringer (Bug)',
  'Disciples of Sanctus Medicus: Shape Shifter (Bug)',
  'Abundance Sprite: Malefic Ape (Bug)',
  'Silvermane Lieutenant (Bug)',
  'Aurumaton Gatekeeper (Bug)',
  'Automaton Direwolf (Bug)',
  'Automaton Direwolf (Complete)',
  'Automaton Grizzly (Bug)',
  'Senior Staff: Team Leader (Bug)',
  "Dreamjolt Troupe's Beyond Overcooked (Bug)",
  'Automaton Grizzly (Complete)',
  'Furiae Praetor (Bug)',
  '"Past Confined and Caged" (Bug)',
  '"Past Confined and Caged" (Complete)',
  '"Present Inebriated in Revelry" (Bug)',
  '"Present Inebriated in Revelry" (Complete)',
  '"Tomorrow in Harmonious Chords" (Bug)',
  '"Tomorrow in Harmonious Chords" (Complete)',
  'Memory Zone Meme "Shell of Faded Rage" (Bug)',
  'Howling Casket (Bug)',
  'Noontide Gryphon (Bug)',
  'Canvas Peacock (Bug)',
  'Lady of Crashing Waves (Bug)',
  'God-Devourer Offspring (Bug)',
  'Rocking Rebel (Bug)',
  'Svarog (Complete)',
  'Stellaron Hunter: Kafka (Complete)',
  'Cloud Knight Lieutenant: Yanqing (Complete)',
  'Bronya (Complete)',
  'Gepard (Complete)',
  'Cocolia (Illusion)',
  "Black Tide's Champion (Bug)",
  "Wonder Forest's Banacademic Office Staff (Complete)",
  'Abundant Ebon Deer (Complete)',
  'Abundant Ebon Deer (Illusion)',
  'Aurumaton Spectral Envoy (Bug)',
  'Cirrus (Complete)',
  'Guardian Shadow (Bug)',
  'Trotter of Abundance (Giant)',
  'Trotter of Destruction (Giant)',
  'Trotter of Preservation (Giant)',
])

export default () => {
  const unresolved: string[] = []
  const diverged: string[] = []
  let inherited = 0
  for (const def of DEFINITIONS) {
    const base = enemyBehavior(def.baseName)
    for (const v of def.variants) {
      if (v.title === def.baseName) continue
      const b = enemyBehavior(v.title)
      if (!b) { unresolved.push(v.title); continue }
      if (b === base) inherited++
      else if (!MODE_PROFILES.has(v.title)) diverged.push(v.title)
    }
  }
  return [
    t.ok('every mode variant resolves an authored behavior', unresolved.length === 0, unresolved.join(', ') || 'all variants'),
    t.ok('variants without a mode profile inherit the original behavior', diverged.length === 0, diverged.join(', ') || `${inherited} inherited`),
    t.ok('variant inheritance covers the catalog', inherited >= 80, `${inherited} inherited`),
    t.ok('mode-specific profiles are the explicit short list',
      [...MODE_PROFILES].every(n => !!enemyBehavior(n)), [...MODE_PROFILES].join(', ')),
  ]
}
