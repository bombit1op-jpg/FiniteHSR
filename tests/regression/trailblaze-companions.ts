/**
 * P1.48 Trailblaze Companions: raw category membership, Fallen Star Anchorage gating,
 * and Assist Skill protocol gating for every listed companion variant.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { REPO_ROOT, t, type Case } from '../suites'

const stats = { hp: 8000, atk: 3000, def: 1000, spd: 120 } as const
const COMPANIONS: Array<[string, string]> = [
  ['Dan Heng', 'danheng'],
  ['Dan Heng • IL', 'danhengil'],
  ['Dan Heng • PT', 'danhengperman'],
  ['Evernight', 'evernight'],
  ['Himeko Nova', 'himeko_nova'],
  ['March 7th', 'march7th'],
  ['March 7th (The Hunt)', 'march7th_the_hunt'],
  ['Trailblazer (Destruction)', 'trailblazer_destruction'],
  ['Trailblazer (Elation)', 'trailblazer_elation'],
  ['Trailblazer (Harmony)', 'trailblazer_harmony'],
  ['Trailblazer (Preservation)', 'trailblazer_preservation'],
  ['Trailblazer (Remembrance)', 'trailblazer_remembrance'],
  ['Sunday', 'sunday'],
  ['Welt', 'welt'],
]
const VERDICT = ['danheng', 'danhengil', 'danhengperman', 'sunday',
  'trailblazer_destruction', 'trailblazer_elation', 'trailblazer_harmony',
  'trailblazer_preservation', 'trailblazer_remembrance']
const DECIMATION = ['march7th', 'evernight', 'welt', 'himeko']
const norm = (s: string): string => s.replace(/<[^>]*>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

const battle = (kitId: string, mate: string, fallen: boolean, enemies = 1) => prepareBattle({
  team: [
    { kitId, ...stats, ...(fallen ? { gear: { planarId: 'fallen' } } : {}) },
    { kitId: mate, ...stats },
  ],
  enemy: {
    name: 'Foe', count: enemies, hp: 50_000_000, spd: 100, level: 80,
    toughness: 180, weaknesses: ['Fire'] as never, atk: 60,
  },
  cycles: 1,
  seed: 11,
})

export default (): Case[] => {
  const cases: Case[] = []
  const raw = (JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Trailblaze Companions'] as { text: string }).text
  const start = raw.lastIndexOf('List of Trailblaze Companions')
  const list = raw.slice(start, raw.indexOf('Abilities', start))
  const rawList = list.split('\n').map(s => s.trim()).filter(Boolean)
    .filter(s => s !== '[' && s !== ']' && s !== 'List of Trailblaze Companions').map(norm).join('')
  const expectedList = COMPANIONS.map(([name]) => norm(name)).join('')

  cases.push(t.ok('P1.48.DATA.001 — raw companion list matches all listed variants',
    rawList === expectedList && COMPANIONS.length === 14,
    `raw=${rawList.slice(0, 240)}; expected=${expectedList.slice(0, 240)}`))

  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as Array<Record<string, any>>
  const nova = chars.find(c => c.name === 'Himeko • Nova')!
  const notes = `${nova.skills['151025']?.notes ?? ''}\n${nova.skills['151026']?.notes ?? ''}`
  cases.push(t.ok('P1.48.DATA.002 — raw protocol notes exclude March 7th (The Hunt) and Nova',
    !/The Hunt/.test(notes) && !/Himeko • Nova/.test(notes) && /March 7th/.test(notes) && /Trailblazer/.test(notes),
    norm(notes).slice(0, 200)))

  for (const [name, id] of COMPANIONS) {
    const mate = id === 'himeko_nova' ? 'danheng' : 'himeko_nova'
    const s = battle(id, mate, true)
    s.initBattle()
    const u = s.roster.find(x => x.kitId === id)!
    const b = u.buffs.find(x => x.id === 'fallen')
    const cd = b?.mods.filter(m => m.stat === 'critDmg').reduce((n, m) => n + m.value, 0) ?? 0
    cases.push(t.ok(`P1.48.EXEC.001 — ${name}: Fallen Star Companion CRIT DMG`, Math.abs(cd - 0.32) < 1e-9, `critDmg=${cd}`))
  }

  const non = battle('kafka', 'danheng', true)
  non.initBattle()
  const kafka = non.roster.find(x => x.kitId === 'kafka')!
  cases.push(t.ok('P1.48.EXEC.002 — non-companion wearer gets no Companion CRIT DMG',
    !non.hasBuff(kafka, 'fallen'), `buffs=${kafka.buffs.map(b => b.id).join(',')}`))

  const baseHimeko = battle('himeko', 'danheng', true)
  baseHimeko.initBattle()
  const himeko = baseHimeko.roster.find(x => x.kitId === 'himeko')!
  cases.push(t.ok('P1.48.EXEC.002b — base Himeko is not a Trailblaze Companion',
    !baseHimeko.hasBuff(himeko, 'fallen'), `buffs=${himeko.buffs.map(b => b.id).join(',')}`))

  for (const id of VERDICT) {
    const s = battle(id, 'himeko_nova', false)
    s.initBattle()
    const actor = s.roster.find(x => x.kitId === id)!
    cases.push(t.ok(`P1.48.EXEC.003 — ${id}: Verdict giver offered with one enemy`, s.events.assistOffered(actor)))
  }
  for (const id of DECIMATION) {
    const s = battle(id, 'himeko_nova', false, 2)
    s.initBattle()
    const actor = s.roster.find(x => x.kitId === id)!
    cases.push(t.ok(`P1.48.EXEC.004 — ${id}: Decimation giver offered with two enemies`, s.events.assistOffered(actor)))
  }
  const hunt = battle('march7th_the_hunt', 'himeko_nova', false)
  hunt.initBattle()
  const huntActor = hunt.roster.find(x => x.kitId === 'march7th_the_hunt')!
  cases.push(t.ok('P1.48.EXEC.005 — March 7th (The Hunt) is a companion and can use the granted Assist Skill',
    hunt.events.assistOffered(huntActor)))

  return cases
}
