/** Shared formatting helpers (no DOM dependency). */

const PCT_STATS = new Set([
  'hpPct', 'atkPct', 'defPct', 'be', 'ehr', 'effRes', 'err',
  'critRate', 'critDmg', 'outHeal', 'elation',
  'dmg:Physical', 'dmg:Fire', 'dmg:Ice', 'dmg:Wind', 'dmg:Lightning', 'dmg:Quantum', 'dmg:Imaginary',
])

export function fmtStatVal(stat: string, v: number): string {
  if (PCT_STATS.has(stat)) return (Math.round(v * 1000) / 10) + '%'
  return String(Math.round(v * 10) / 10)
}

export function fmt(n: number): string {
  return n >= 10_000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n))
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
