import type { Buff, DmgType, Elem, Mod, StatKey, Unit } from '../entities/Unit'

export function buffSum(buffs: readonly Buff[], key: StatKey): number {
  let v = 0
  for (const b of buffs) {
    const st = b.stacks ?? 1
    for (const m of b.mods) if (m.stat === key) v += m.value * st
  }
  return v
}

/** Read-only per-hit union of a unit's own buffs and inherited source buffs. The entity itself
 *  is never mutated; callers use this view for calculation only. */
export function unitWithBuffs(u: Unit, extra: readonly Buff[]): Unit {
  return { ...u, buffs: [...u.buffs, ...extra] }
}

export function mergedBuffs(u: Unit, extra: readonly Buff[]): readonly Buff[] {
  return extra.length ? [...u.buffs, ...extra] : u.buffs
}

export function effectHitRateOf(u: Unit): number {
  return (u.base.ehr ?? 0) + buffSum(u.buffs, 'ehr')
}

function critDmgScalingFeed(u: Unit): number {
  let v = 0
  for (const b of u.buffs) {
    const st = b.stacks ?? 1
    for (const m of b.mods) if (m.stat === 'critDmg' && m.noScalingFeed) v += m.value * st
  }
  const co = u.critOwner && u.critOwner.kind === 'char' && u.critOwner !== u ? u.critOwner : undefined
  return v + (co ? critDmgScalingFeed(co) : 0)
}

export function effCritDmgSource(u: Unit): number {
  return eff(u).critDmg - critDmgScalingFeed(u)
}

/** Combat stats of a unit including active buffs. */
export interface EffStats {
  atk: number
  def: number
  spd: number
  hp: number
  critRate: number
  critDmg: number
  be: number
  elation: number
  merrymake: number
  elSkillDmg: number
}
export function eff(u: Unit): EffStats {
  return computeEff(u, u.buffs, true)
}

/** Pure stat calculation over an explicit buff list. Does not sync `maxHp`/`hp` onto `u`. */
export function effWithBuffs(u: Unit, buffs: readonly Buff[]): EffStats {
  return computeEff(u, buffs, false)
}

function computeEff(u: Unit, b: readonly Buff[], syncEntity: boolean): EffStats {
  const maxHp = Math.round(u.base.hp * (1 + buffSum(b, 'hpPct')) + buffSum(b, 'hpFlat'))
  if (syncEntity) {
    u.maxHp = maxHp
    // §27: current HP can never exceed Max HP. This is the single site that lowers `maxHp`, so cap
    // `hp` here: a Max-HP buff expiring (or a Max-HP stack dropping) recomputes `maxHp` below `hp`
    // when the unit healed up to the buffed cap, and the cap keeps the invariant without a fake
    // event. Overkill's deliberately sub-zero `hp` (§18) is untouched — only the upper bound moves.
    if (u.hp > maxHp) u.hp = maxHp
  }

  // A memosprite crits with its Memomaster's CURRENT CRIT (Memosprite.md), so resolve the
  // owner's live values instead of a snapshot taken at summon time. `kind === 'char'` is
  // both canon (only Memomasters own memosprites) and the recursion stop.
  const co = u.critOwner && u.critOwner.kind === 'char' ? u.critOwner : undefined
  // A buff mirrored onto both the Memomaster and the memosprite must not count twice:
  // owner-side CRIT already travels through `co`, so skip our copy of any buff id the owner also has.
  const ownCritBuffSum = (key: StatKey): number => {
    let v = 0
    for (const buff of b) {
      if (co?.buffs.some(ob => ob.id === buff.id)) continue
      const st = buff.stacks ?? 1
      for (const m of buff.mods) if (m.stat === key) v += m.value * st
    }
    return v
  }
  return {
    atk: u.base.atk * (1 + buffSum(b, 'atkPct')) + buffSum(b, 'atkFlat'),
    def: u.base.def * (1 + buffSum(b, 'defPct')) + buffSum(b, 'defFlat'),
    spd: Math.max(1, u.base.spd * (1 + buffSum(b, 'spdPct') - buffSum(b, 'spdDown')) + buffSum(b, 'spdFlat')),
    hp: maxHp,
    critRate: (co ? eff(co).critRate : (u.base.critRate ?? 0.05)) + (co ? ownCritBuffSum('critRate') : buffSum(b, 'critRate')),
    critDmg: (co ? eff(co).critDmg : (u.base.critDmg ?? 0.5)) + (co ? ownCritBuffSum('critDmg') : buffSum(b, 'critDmg')),
    be: buffSum(b, 'be'),
    elation: buffSum(b, 'elation'),
    merrymake: buffSum(b, 'merrymake'),
    elSkillDmg: buffSum(b, 'elSkillDmg'),
  }
}

/** Resolved Effect RES (§16) — the single value a debuff-landing roll checks against.
 *  Static base (enemies carry it in `Unit.effectRes` from the raw stat table) plus any active
 *  `effRes` buff mods (traces/cones/kits and Effect-RES-reduction debuffs like Spring Loader's
 *  "Effect RES −20%"). Without the buff term the engine has no path to LOWER a target's Effect RES. */
export function effectResOf(u: Unit): number {
  return (u.effectRes ?? 0) + buffSum(u.buffs, 'effRes')
}

/** Debuff RES categories the engine can gate a debuff-landing roll on. */
export type DebuffCategory = 'Bleed' | 'Burn' | 'Shock' | 'WindShear' | 'Freeze' | 'Entanglement' | 'Imprisonment' | 'Control'
/** category → raw column index in the target's `Unit.debuffRes` table. */
const DEBUFF_RES_COL: Record<DebuffCategory, number> = {
  Bleed: 0, Burn: 1, Freeze: 2, Shock: 3, WindShear: 4, Entanglement: 5, Imprisonment: 6, Control: 7,
}
const CONTROL_DEBUFFS: ReadonlySet<DebuffCategory> = new Set(['Freeze', 'Entanglement', 'Imprisonment', 'Control'])
const DOT_DEBUFFS: ReadonlySet<DebuffCategory> = new Set(['Bleed', 'Burn', 'Shock', 'WindShear'])

/** Debuff RES landing multiplier (§16) for a debuff `kind`: 1 = unaffected. Category columns and
 *  buff-based Control/DoT Debuff RES are separate sources; overlaps multiply (docs/combat_mechanics/Debuff RES.md). */
export function debuffResMult(u: Unit, kind?: DebuffCategory): number {
  if (!kind) return 1
  const dr = u.debuffRes
  const spec = kind === 'Control' || !dr ? 0 : (dr[DEBUFF_RES_COL[kind]] ?? 0)
  const ctrl = CONTROL_DEBUFFS.has(kind) ? ((dr?.[7] ?? 0) + buffSum(u.buffs, 'controlRes')) : 0
  const dot = DOT_DEBUFFS.has(kind) ? buffSum(u.buffs, 'dotDebuffRes') : 0
  return (1 - spec) * (1 - ctrl) * (1 - dot)
}

/** `also`: extra damage tags on a dual-typed hit (e.g. a Skill that also counts as a Follow-Up
 *  ATK). Type-keyed boosts of every tag apply; the primary `type` drives gates and event identity. */
export function dmgBoostMult(attackerBuffs: readonly Buff[], elem: Elem, type: DmgType, also?: DmgType[]): number {
  let v = 1 + buffSum(attackerBuffs, `boost:${type}`) + buffSum(attackerBuffs, `dmg:${elem}`) + buffSum(attackerBuffs, 'dmgAll')
  if (also) for (const t of also) v += buffSum(attackerBuffs, `boost:${t}`)
  return v
}

export function resFactor(target: Unit, attackerBuffs: readonly Buff[], elem: Elem): number {
  const pen = buffSum(attackerBuffs, 'resPenAll') + buffSum(attackerBuffs, `resPen:${elem}`)
  const red = buffSum(target.buffs, `resRed:${elem}`)
  const resAll = buffSum(target.buffs, 'resAll')
  // RES reduction caps at 90%; RES PEN bottoms out at -100% (max 2.0x). No floor at 0.
  return 1 - Math.min(0.9, Math.max(-1, (target.res[elem] ?? 0) + resAll - pen - red))
}

/** Vulnerability bonus caps at +250% (max 3.5x taken) and cannot go below 0. */
export function vulnFactor(bonus: number): number {
  return 1 + Math.min(2.5, Math.max(0, bonus))
}

export function rawDefMult(attackerLevel: number, defenderLevel: number, mod = 1): number {
  const a = attackerLevel * 10 + 200
  return a / ((200 + 10 * defenderLevel) * Math.max(0, mod) + a)
}

export function resolvedDefMod(attackerBuffs: readonly Buff[], defender: Unit, extraDefIgnore = 0): number {
  return Math.max(0, 1
    + buffSum(defender.buffs, 'defBonus')
    - buffSum(defender.buffs, 'defRed')
    - buffSum(defender.buffs, 'defIgnore')
    - buffSum(attackerBuffs, 'defIgnore')
    - extraDefIgnore)
}

export function defMultiplier(attackerLevel: number, defenderLevel: number, defender: Unit, extraDefIgnore = 0, attackerBuffs: readonly Buff[] = []): number {
  return rawDefMult(attackerLevel, defenderLevel, resolvedDefMod(attackerBuffs, defender, extraDefIgnore))
}

export function vulnMult(target: Unit, elem: Elem, type: DmgType, also?: DmgType[]): number {
  let v = buffSum(target.buffs, 'vulnAll') + buffSum(target.buffs, `vuln:${elem}`)
    + buffSum(target.buffs, `vulnType:${type}`)
  if (also) for (const t of also) v += buffSum(target.buffs, `vulnType:${t}`)
  if (type === 'dot' || also?.includes('dot')) v += buffSum(target.buffs, 'dotVuln')
  return vulnFactor(v)
}

export function mitigationMult(target: Unit, type?: DmgType, also?: DmgType[]): number {
  let mult = 1
  for (const b of target.buffs) {
    const stacks = b.stacks ?? 1
    for (const m of b.mods) {
      if (m.stat === 'mitigation') {
        mult *= Math.max(0, 1 - m.value * stacks)
        continue
      }
      if (type && m.stat === `mitigationType:${type}`) {
        mult *= Math.max(0, 1 - m.value * stacks)
        continue
      }
      if (also) {
        for (const t of also) {
          if (m.stat === `mitigationType:${t}`) {
            mult *= Math.max(0, 1 - m.value * stacks)
            break
          }
        }
      }
    }
  }
  return mult
}

/** combined DEF × RES × vulnerability × mitigation multiplier (Simulator.stdMultipliers). */
export function stdMultipliers(attacker: Unit, target: Unit, elem: Elem, type: DmgType, also?: DmgType[]): number {
  const skillDefIgnore = type === 'skill' ? buffSum(attacker.buffs, 'defIgnoreSkill') : 0
  return defMultiplier(attacker.base.level, target.base.level, target, skillDefIgnore, attacker.buffs)
    * resFactor(target, attacker.buffs, elem)
    * vulnMult(target, elem, type, also)
    * mitigationMult(target, type, also)
}

function harmfulMod(m: Mod): boolean {
  const s = m.stat
  if (s === 'aggro') return false
  if (s === 'defRed' || s === 'spdDown' || s === 'weaken' || s === 'dotVuln' || s === 'vulnAll' || s === 'vulnElation') return m.value > 0
  if (s.startsWith('vuln:') || s.startsWith('vulnType:') || s.startsWith('resRed:') || s.startsWith('critDmgTaken:')) return m.value > 0
  return m.value < 0
}

export function isDebuff(b: Buff): boolean {
  if (b.debuff !== undefined) return b.debuff
  return b.mods.some(harmfulMod)
}

// kit runtime bag: stacks/counters/timers that change through battle
const RT_SKIP = new Set(['levels', 'eidolon', 'skillPriority', 'skillPattern', 'skillRotation', 'strategy', 'inExtraTurn', 'turnIndex', 'energyStartFrac'])
export function runtimeString(rt: Record<string, unknown>): string {
  return Object.entries(rt)
    .filter(([k, v]) => !RT_SKIP.has(k) && v !== undefined && v !== null && typeof v !== 'function')
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' ')
}

export function buffVal(u: Unit, key: string): number {
  return u.buffs.flatMap(b => b.mods)
    .filter(m => (m.stat as string) === key)
    .reduce((a, m) => a + m.value, 0)
}

export function aggroWeight(u: Unit): number {
  const base = u.aggro ?? 100
  return Math.max(0, base * (1 + buffVal(u, 'aggro')))
}
