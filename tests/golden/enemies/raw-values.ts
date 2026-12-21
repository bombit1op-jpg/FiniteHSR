/**
 * §63.2 raw-value sweep: every modeled enemy ability whose raw skill description
 * prints "( X% ATK )" must use that multiplier. The sweep reads the real catalog,
 * so a profile that drifts away from raw data fails here instead of silently
 * shipping a wrong number.
 *
 * Documented deviations are allowlisted by "Enemy :: Ability": raw either prints a
 * different number for a rider (DoT), splits the total across targets, or carries a
 * value the engine deliberately authors because the data has none.
 */
import { readFileSync } from 'node:fs'
import { t } from '../../suites'
import { DEFINITIONS, enemyBehavior } from '../../../src/core/enemy'

type RawSkill = { name: string; description?: string; desc?: string }
type RawRow = { title?: string; baseName?: string; skills?: Record<string, RawSkill> }

const ALLOWED = new Set([
  'Celestial Maiden :: Arboreal Thorns', // raw % is the Wind Shear DoT, not the hit
  'The Ascended :: Arboreal Thorns', // same rider
  'Guide of Withering and Decay :: To Bury the Slumbered', // 1200% is split across targets -> authored 600% each
  'Imaginary Weaver :: Carolburst', // sweep matches the base 250%; the charged Defensive-Position form is authored 450%
  '"Speartip" :: So Cometh Beauty\'s Knight', // raw prints 400% (Soulfreed form) in prose without the "( X% ATK )" pattern
  'Disciples of Sanctus Medicus: Shape Shifter :: Thudding Calamity', // 500% total split across 8 hits (62.5% x8)
  "The Long Arms of Sorrow :: The Dead Shan't Avoid", // 100% converts to Atrophy above 50% HP; authored 300% blast
])

const ALLOWED_DOT = new Set<string>([
  // raw prints one DoT rider per ability; the model applies the same rider from a shared helper
  // or a different stack wording. Keep this list explicit and short.
  'Blaze Out of Space :: Rain of Purifying Flames', // DoT rider is attached to the bounce effect (dot:), not a separate op
  'Disciples of Sanctus Medicus: Shape Shifter :: Thudding Calamity', // 500% total split across 8 hits (62.5% x8)
])

const ALLOWED_CHANCE = new Set<string>([
  // The Banashment Slow rider (authored 50%) shares the card with the raw 80% Burn line.
  "Banacademic Office's Charmony BananAdvisor :: Physical Banashment! Take This!",
  // "Grudge Ablaze" is not modelled; the Burn stand-in keeps its authored chance and the raw
  // base chance is flagged "[ verification needed ]" in the catalog itself.
  'Murata Graphia, Founding Artist :: Infernal Gory Blockprint',
])

const CHANCE_OPS = new Set(['dot', 'control', 'debuff', 'corrosion', 'alienDream'])
const rawChances = (text: string): number[] =>
  [...text.matchAll(/\(\s*([\d.]+)\s*%\s*Base Chance/gi)].map(m => Number(m[1]))

const pctOf = (text: string): number[] =>
  [...text.matchAll(/\(\s*([\d.]+)\s*%\s*ATK/g)].map(m => Number(m[1]))

/** "( 50% ATK DoT Per Stack ..." — the DoT rider value; the hit value is `pctOf`. */
const dotPctOf = (text: string): number[] =>
  [...text.matchAll(/\(\s*([\d.]+)\s*%\s*ATK[^)]{0,40}?DoT/gi)].map(m => Number(m[1]))

export default () => {
  const parsed: RawRow[] | Record<string, RawRow> = JSON.parse(readFileSync('hsr-data/enemies.json', 'utf8'))
  const rows = Array.isArray(parsed) ? parsed : Object.values(parsed)
  const byBase = new Map<string, RawRow[]>()
  for (const r of rows) {
    const base = r.baseName || r.title || ''
    if (!base) continue
    byBase.set(base, [...(byBase.get(base) ?? []), r])
  }

  const mismatches: string[] = []
  const dotMismatches: string[] = []
  const chanceMismatches: string[] = []
  let checked = 0
  let dotChecked = 0
  let chanceChecked = 0
  for (const def of DEFINITIONS) {
    const behavior = enemyBehavior(def.baseName)
    if (!behavior) continue
    const rawSkills = (byBase.get(def.baseName) ?? []).flatMap(r => Object.values(r.skills ?? {}))
    for (const ability of behavior.abilities) {
      const skill = rawSkills.find(s => s.name === ability.name)
      if (!skill) continue
      const text = String(skill.description ?? skill.desc ?? '')

      // direct hit multiplier
      const raw = pctOf(text)
      if (raw.length) {
        const modeled = ability.effects
          .filter(e => e.op === 'attack' || e.op === 'blast' || e.op === 'aoe' || e.op === 'bounce')
          .map(e => Math.round((e.mult ?? 0) * 100))
        if (modeled.length) {
          checked++
          const match = modeled.some(m => raw.some(r => Math.abs(m - r) <= 0.5))
          if (!match) mismatches.push(`${def.baseName} :: ${ability.name} model=${modeled.join('/')} raw=${raw.join('/')}`)
        }
        // DoT rider: only when raw prints its own "( X% ATK ... DoT" clause.
        const rawDot = dotPctOf(text)
        if (rawDot.length) {
          dotChecked++
          const modDot = ability.effects.filter(e => e.op === 'dot').map(e => Math.round((e.mult ?? 0) * 100))
          const dotOk = modDot.some(m => rawDot.some(r => Math.abs(m - r) <= 0.5))
          if (!dotOk) dotMismatches.push(`${def.baseName} :: ${ability.name} modelDoT=${modDot.join('/') || 'none'} rawDoT=${rawDot.join('/')}`)
        }
      }

      // debuff / control / DoT chance against "( X% Base Chance )"
      const rawCh = rawChances(text)
      if (rawCh.length) {
        const modCh = ability.effects
          .filter(e => CHANCE_OPS.has(e.op))
          .map(e => Math.round(((e as { chance?: number }).chance ?? 1) * 100))
        if (modCh.length) {
          chanceChecked++
          const chanceOk = modCh.every(m => rawCh.some(r => Math.abs(m - r) <= 0.5))
          if (!chanceOk) chanceMismatches.push(`${def.baseName} :: ${ability.name} modelChance=${modCh.join('/')} rawChance=${rawCh.join('/')}`)
        }
      }
    }
  }

  const unexpected = mismatches.filter(m => !ALLOWED.has(m.split(' model=')[0]!))
  const unexpectedDots = dotMismatches.filter(m => !ALLOWED_DOT.has(m.split(' modelDoT=')[0]!))
  const unexpectedChances = chanceMismatches.filter(m => !ALLOWED_CHANCE.has(m.split(' modelChance=')[0]!))

  return [
    t.ok('raw-value sweep covers the roster', checked > 300, `checked=${checked}`),
    t.ok('every modeled enemy multiplier matches its raw description', unexpected.length === 0,
      unexpected.join(' | ') || `${checked} abilities`),
    t.ok('raw-DoT sweep covers wind shear / burn riders', dotChecked > 15, `checked=${dotChecked}`),
    t.ok('every modeled enemy DoT matches its raw rider value', unexpectedDots.length === 0,
      unexpectedDots.join(' | ') || `${dotChecked} DoT riders`),
    t.ok('chance sweep covers debuff/control riders', chanceChecked > 40, `checked=${chanceChecked}`),
    t.ok('every modeled enemy chance matches its raw Base Chance', unexpectedChances.length === 0,
      unexpectedChances.join(' | ') || `${chanceChecked} riders`),
  ]
}
