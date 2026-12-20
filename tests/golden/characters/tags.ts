/**
 * Dataset tag coverage for the combat-log "Follow-Up ATK" chip.
 *
 * The log tags an action `belongs to a Follow-Up ATK` from `hsr-data/characters.json` tags, not
 * from the `fua` damage type (memosprite skills and Talent bounces are typed `fua` for damage-bonus
 * purposes but are not follow-ups). This pins that the dataset is consistent for every character:
 *  - every chip sits on an entry whose own text calls it a Follow-Up ATK,
 *  - every ability/eidolon whose text calls it a Follow-Up ATK carries the chip, except a short
 *    reviewed list of entries that only *reference* another unit's follow-up,
 *  - the generated FOLLOW_UP_KITS comes from skills/memosprite skills only (a trace or eidolon
 *    that boosts FUA does not make the kit a follow-up kit — Robin / Waveflair),
 *  - counter-only kits (Clara, March 7th, Yunli) are not follow-up kits.
 */
import { readFileSync } from 'node:fs'
import { t } from '../../suites'
import { FOLLOW_UP_ABILITIES, FOLLOW_UP_KITS } from '../../../src/core/abilityNames'

type Tag = { id: number; name: string }
type TagRef = number | Tag
type Entry = { name?: string; desc?: string; notes?: string; tags?: TagRef[] }
type Char = { name: string; skills?: Record<string, Entry>; ranks?: Record<string, Entry>; bonus_abilities?: Entry[]; memosprite?: { skills?: Record<string, Entry> }; tag_defs?: Tag[] }
const resolveTags = (c: Char, e: Entry): Entry => ({
  ...e,
  tags: (e.tags ?? []).map(t => typeof t === 'number' ? (c.tag_defs?.find(d => d.id === t) ?? { id: t, name: '' }) : t),
})

/** Entries that mention "Follow-Up ATK" only as a reference to another unit's ability. */
const REFERENCE_ONLY = new Set([
  'Topaz & Numby | skill 111201 Deficit...',
  'Feixiao | skill 122003 Terrasplit',
  'Feixiao | skill 122014 Terrasplit',
  'Yunli | skill 122103 Earthbind, Etherbreak',
  'Robin | skill 130903 Vox Harmonique, Opus Cosmique',
  'Tribbie | skill 140303 Guess Who Lives Here',
  'Cyrene | memo 1141515 Ode to Passage',
])

const FUA = 'Follow-Up ATK'
const text = (e: Entry): string => `${e.desc ?? ''} ${e.notes ?? ''}`
const mentions = (e: Entry): boolean => /follow-?up atk|follow-?up attack/i.test(text(e))
const tagged = (e: Entry): boolean => (e.tags ?? []).some(x => typeof x !== 'number' && x.name === FUA)

export default () => {
  const parsed: Char[] | Record<string, Char> = JSON.parse(readFileSync('hsr-data/characters.json', 'utf8'))
  const chars = Array.isArray(parsed) ? parsed : Object.values(parsed)

  const wronglyTagged: string[] = []
  const untagged: string[] = []
  const abilityNames = new Set<string>()
  const kitHasFua = new Set<string>()
  for (const c of chars) {
    const groups: Array<[string, Entry[], boolean]> = [
      ['skill', Object.entries(c.skills ?? {}).map(([k, v]) => ({ ...resolveTags(c, v), name: `${k} ${v.name ?? ''}` })), true],
      ['rank', Object.entries(c.ranks ?? {}).map(([k, v]) => ({ ...resolveTags(c, v), name: `${k} ${v.name ?? ''}` })), false],
      ['bonus', (c.bonus_abilities ?? []).map(v => resolveTags(c, v)), false],
      ['memo', Object.entries(c.memosprite?.skills ?? {}).map(([k, v]) => ({ ...resolveTags(c, v), name: `${k} ${v.name ?? ''}` })), true],
    ]
    for (const [kind, arr, isAbility] of groups) {
      for (const e of arr) {
        const has = tagged(e)
        const says = mentions(e)
        const key = `${c.name} | ${kind} ${e.name}`
        if (has && !says) wronglyTagged.push(key)
        if (says && !has && !REFERENCE_ONLY.has(key)) untagged.push(key)
        if (has && isAbility) {
          abilityNames.add(String(e.name ?? '').replace(/^\d+\s+/, '').replace(/<[^>]*>/g, '').trim())
          kitHasFua.add(c.name)
        }
      }
    }
  }

  const EXPECTED_KITS = ['topaz', 'feixiao', 'dr_ratio', 'jingyuan', 'moze', 'jade', 'tribbie', 'cipher', 'lingsha', 'the_dahlia', 'ashveil', 'evanescia', 'mortenax_blade', 'danhengperman']
  const COUNTER_ONLY = ['clara', 'march7th', 'yunli']

  return [
    t.ok('every Follow-Up ATK chip sits on an entry that calls itself a follow-up',
      wronglyTagged.length === 0, wronglyTagged.join(' | ') || 'all chips consistent'),
    t.ok('no ability/eidolon that launches a follow-up is missing the chip',
      untagged.length === 0, untagged.join(' | ') || 'all covered'),
    t.ok('generated ability list matches the dataset tags',
      [...abilityNames].every(n => FOLLOW_UP_ABILITIES.includes(n)),
      `${abilityNames.size} dataset names / ${FOLLOW_UP_ABILITIES.length} generated`),
    t.ok('follow-up kits come from abilities, not eidolons/traces',
      !FOLLOW_UP_KITS.includes('robin') && !FOLLOW_UP_KITS.includes('aventurine_waveflair'),
      FOLLOW_UP_KITS.join(',')),
    t.ok('counter-only kits are not follow-up kits',
      COUNTER_ONLY.every(n => !FOLLOW_UP_KITS.includes(n)), COUNTER_ONLY.join(',')),
    t.ok('key follow-up kits are present', EXPECTED_KITS.every(n => FOLLOW_UP_KITS.includes(n)),
      EXPECTED_KITS.filter(n => !FOLLOW_UP_KITS.includes(n)).join(',') || `${EXPECTED_KITS.length} kits`),
  ]
}


