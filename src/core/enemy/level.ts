import { getVariant } from './registry'
import type { Elem } from '../entities/Unit'
import type { EnemySpec } from '../battle'

/** Level curves and the `EnemySpec` bridge.
 *
 *  Extracted from `endgame.ts` so the battle engine (enemy summons, passive profiles) does not
 *  pull the 20 MB archive JSON into every page: this module only touches the parsed enemy
 *  catalog. `endgame.ts` re-exports it for the archive/`verify` side. */

export interface GrowthCurves {
  hp: Map<number, number>
  atk: Map<number, number>
  hpBelow80: number
  hpLogSlope101to120: number
  atkGrowth: number
}

let GROWTH: GrowthCurves | undefined

function growthCurves(): GrowthCurves {
  if (GROWTH) return GROWTH
  const hp = new Map<number, number>()
  const atk = new Map<number, number>()
  const ref = getVariant('Stellaron Hunter: Sam')!.stats! // has full 80..100,120 table
  const s80 = ref[80]
  for (const k of [80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 120]) {
    const s = ref[k]
    if (!s) continue
    hp.set(k, s.hp / s80.hp)
    atk.set(k, s.atk / s80.atk)
  }
  GROWTH = {
    hp,
    atk,
    hpBelow80: hp.get(80)! / hp.get(81)!, // 1/1.0505 per level
    hpLogSlope101to120: Math.log(hp.get(120)! / hp.get(100)!) / 20,
    atkGrowth: atk.get(81)! / atk.get(80)!, // ~1.017/level
  }
  return GROWTH
}

function hpMult(level: number): number {
  const { hp: h, hpBelow80, hpLogSlope101to120 } = growthCurves()
  if (level >= 80 && level <= 100 && h.has(level)) return h.get(level)!
  if (level <= 120 && level >= 101) {
    const t = (level - 100) / 20
    return h.get(100)! * Math.exp(hpLogSlope101to120 * 20 * t)
  }
  if (level > 120) return h.get(120)! * Math.exp(hpLogSlope101to120 * (level - 120))
  return hpBelow80 ** (80 - level)
}

function atkMult(level: number): number {
  const { atk: a, atkGrowth } = growthCurves()
  if (level >= 80 && level <= 100 && a.has(level)) return a.get(level)!
  if (level >= 101) return a.get(100)! * Math.pow(a.get(120)! / a.get(100)!, (level - 100) / 20)
  return Math.pow(atkGrowth, level - 80)
}

function spdAt(level: number): number {
  // 80-85 base; 86+ ×1.1; 120+ ×1.25 (piecewise from raw data)
  if (level >= 120) return 1.25
  if (level >= 86) return 1.1
  return 1.0
}

export function enemyAtLevel(name: string, level: number, count = 1, weaknesses?: Elem[]): EnemySpec | undefined {
  const v = getVariant(name)
  if (!v) return undefined
  const s80 = v.stats?.[80]
  let baseSpd = s80?.spd ?? 0
  if (baseSpd <= 0) baseSpd = 100 // wiki has no SPD for composite-boss pages ("The Past, Present, and Eternal Show")
  const baseAtk = s80?.atk ?? 0
  const rank = v.rank
  const segs = v.toughnessModel.segments
  // multi-layer intrinsic bars: flatten every segment in order (e.g. Cacophonic Conductor 80 ×10 →
  // ten 80-bars). Single-segment/count-1 stays scalar so the common path keeps one bar. Phase-gated
  // segment lists are flattened too (no per-phase toughness override exists in the runtime yet).
  const toughnessBars = segs && segs.length > 0 && (segs.length > 1 || (segs[0]!.count ?? 1) > 1)
    ? segs.flatMap(s => Array(s.count ?? 1).fill(s.max))
    : undefined
  let toughness = toughnessBars ? toughnessBars[0]! : v.toughnessModel.primary
  if (toughness <= 0) toughness = rank === 'boss' ? 180 : rank === 'elite' ? 90 : 30 // wiki omits it for summon/construct entries
  const w = weaknesses ?? v.weaknesses
  // Raw per-level rows are the authority when present (special bosses scale differently from
  // the shared growth curve); the level curve is only a fallback.
  const row = v.stats?.[level]
  const hp = row?.hp && row.hp > 0 ? row.hp : Math.round((s80?.hp ?? 0) * hpMult(level))
  const spd = row?.spd && row.spd > 0 ? row.spd : Math.round(baseSpd * spdAt(level) * 10) / 10
  const atk = row?.atk && row.atk > 0 ? row.atk : Math.round(baseAtk * atkMult(level))
  return {
    name,
    count,
    hp,
    spd: Math.round(spd * 10) / 10,
    level,
    toughness,
    toughnessBars,
    weaknesses: w as Elem[],
    res: v.resistanceProfile,
    atk: Math.round(atk),
    effectRes: row?.effectRes ?? s80?.effectRes ?? 0,
    effectHitRate: row?.effectHitRate ?? s80?.effectHitRate ?? 0,
    debuffRes: v.effectResistanceProfile?.values,
    rank,
  }
}
