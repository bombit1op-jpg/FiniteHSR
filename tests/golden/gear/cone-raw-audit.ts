/**
 * Raw light-cone audit: every `hsr-data/data/lightcones.json` entry must have exactly one
 * implementation, with matching name, rarity, Path and level-80 base stats. This is the rewrite
 * of the old hand-maintained cone coverage: it is generated from raw, so a missing or renamed
 * cone cannot silently pass.
 */
import { LIGHT_CONES } from '../../../src/core/gear'
import RAW from '../../../hsr-data/data/lightcones.json'
import { t } from '../../suites'

const PATH: Record<string, string> = {
  Warrior: 'Destruction', Rogue: 'Hunt', Mage: 'Erudition', Shaman: 'Harmony',
  Warlock: 'Nihility', Knight: 'Preservation', Priest: 'Abundance',
  Memory: 'Remembrance', Elation: 'Elation', 'The Hunt': 'Hunt',
}
const norm = (s: string): string => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '')
const rawList = Object.values(RAW as Record<string, any>)
const implBy = new Map(LIGHT_CONES.map(c => [norm(c.name), c]))
const rawNames = new Set(rawList.map((c: any) => norm(c.names?.en ?? c.name ?? '')))

const missing = rawList.filter((c: any) => !implBy.has(norm(c.names?.en ?? c.name ?? '')))
const extra = LIGHT_CONES.filter(c => !rawNames.has(norm(c.name)))
const metadata: string[] = []
const stats: string[] = []
for (const r of rawList) {
  const c = implBy.get(norm(r.names?.en ?? r.name ?? ''))
  if (!c) continue
  const rarity = Number(String(r.rarity).match(/(\d)$/)?.[1] ?? 0)
  const path = PATH[r.base_type] ?? r.base_type
  if (c.rarity !== rarity) metadata.push(`${c.id}: rarity ${c.rarity}/${rarity}`)
  if (c.path !== path) metadata.push(`${c.id}: path ${c.path}/${path}`)
  const s = r.stats?.find((x: any) => x.max_level === 80)
  if (s) {
    const expected = [s.base_hp, s.base_attack, s.base_defence].map(v => Math.round(v * 2.16))
    const got = [c.hp, c.atk, c.def]
    for (let i = 0; i < 3; i++) if (Math.abs(expected[i]! - got[i]!) > 2) stats.push(`${c.id}[${i}] ${got[i]}/${expected[i]}`)
  }
}
const noPassive = LIGHT_CONES.filter(c => {
  const hooks = Object.keys(c).filter(k => /^on[A-Z]|^hitMods$/.test(k))
  return !c.mods && !c.cond && hooks.length === 0
}).map(c => c.id)

export default () => [
  t.eq('raw light cones == implemented light cones', rawList.length, LIGHT_CONES.length),
  t.eq('every raw light cone has an implementation', missing.length, 0),
  t.eq('every implemented light cone exists in raw', extra.length, 0),
  t.eq('rarity and Path match raw', metadata.length, 0),
  t.eq('level-80 base HP/ATK/DEF match raw (display scale)', stats.length, 0),
  t.eq('every light cone declares a passive (mods/cond/hook)', noPassive.length, 0),
  t.ok('detail', missing.length === 0 && extra.length === 0 && metadata.length === 0 && stats.length === 0,
    [...missing.map((c: any) => `missing:${c.id}`), ...extra.map(c => `extra:${c.id}`), ...metadata, ...stats].slice(0, 10).join(' | ')),
]
