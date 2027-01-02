/** Canonical display order for relic stats (mains and substats) across filters and cards. */
const STAT_ORDER = [
  'spd', 'hpFlat', 'atkFlat', 'defFlat',
  'hpPct', 'atkPct', 'defPct',
  'critRate', 'critDmg', 'ehr', 'effRes', 'be', 'err', 'outHeal',
  'dmg:Physical', 'dmg:Fire', 'dmg:Ice', 'dmg:Lightning', 'dmg:Wind', 'dmg:Quantum', 'dmg:Imaginary',
]

export function statOrderRank(stat: string): number {
  const i = STAT_ORDER.indexOf(stat)
  return i < 0 ? STAT_ORDER.length : i
}

export function sortStats<T extends string>(stats: readonly T[]): T[] {
  return [...stats].sort((a, b) => statOrderRank(a) - statOrderRank(b))
}
