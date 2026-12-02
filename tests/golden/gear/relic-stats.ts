import { readFileSync } from 'node:fs'
import { t, type Case } from '../../suites'
import { RELIC_MAIN_VALUES, SPHERE_DMG_MAIN, SUBSTAT_TIERS } from '../../../src/core/gear'

/**
 * Raw relic-stat coverage (P4/G03). The 5-star substat table is parsed directly from
 * hsr-data/data/relic_stats.json; main-stat maxima are the 5-star +15 column from the same raw
 * page. This pins the engine tables to the dataset instead of to remembered wiki values.
 */
const raw = JSON.parse(readFileSync('hsr-data/data/relic_stats.json', 'utf8')) as {
  tables: Array<Array<Record<string, string>>>
}

const KEY: Record<string, string> = {
  HP: 'hpFlat', ATK: 'atkFlat', DEF: 'defFlat',
  'HP%': 'hpPct', 'ATK%': 'atkPct', 'DEF%': 'defPct',
  SPD: 'spd', 'Break Effect%': 'be', 'Effect Hit Rate%': 'ehr',
  'Effect RES%': 'effRes', 'CRIT Rate%': 'critRate', 'CRIT DMG%': 'critDmg',
}
const num = (s: string): number => Number(String(s).replace(/&#160;|%/g, '').replace(/,/g, ''))
const near = (a: number, b: number, eps = 1e-4) => Math.abs(a - b) <= eps

export default (): Case[] => {
  const cases: Case[] = []
  const table = raw.tables.find(tb => tb[0]?.Stat === 'HP' && tb[0]?.Low !== undefined) ?? []
  for (const row of table) {
    const key = KEY[row.Stat]
    if (!key) continue
    const actual = SUBSTAT_TIERS[key]
    const expected = [num(row.Low), num(row.Med), num(row.High)]
    cases.push(t.ok(`substat ${row.Stat} matches raw 5-star tiers`, !!actual && expected.every((v, i) => near(actual[i], v)), `${actual?.join('/')} vs ${expected.join('/')}`))
  }

  const mains: Record<string, number> = {
    spd: 25.032, hpFlat: 705.6, atkFlat: 352.8,
    hpPct: 0.432, atkPct: 0.432, defPct: 0.54,
    be: 0.648, ehr: 0.432, err: 0.194394,
    outHeal: 0.345606, critRate: 0.324, critDmg: 0.648,
  }
  for (const [key, expected] of Object.entries(mains))
    cases.push(t.ok(`main ${key} matches raw 5-star +15`, near(RELIC_MAIN_VALUES[key] ?? NaN, expected), `${RELIC_MAIN_VALUES[key]} vs ${expected}`))
  cases.push(t.ok('sphere DMG main matches raw 5-star +15', near(SPHERE_DMG_MAIN, 0.388803), `${SPHERE_DMG_MAIN}`))

  return cases
}
