import type { Unit, Elem } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { DoT } from '../effects/Buff'
import { computeDotDamage } from './DamageCalculator'

/** Tutorial "Black Tide Fever" (Servant of Tides / Lady of Crashing Waves family).
 *
 *  "Revel in Destruction" is the pack state that enables the fever; a fixed-SPD countdown (raw
 *  notes: 80) dispels both the state and the fever across the enemy side.
 *  "Black Tide Fever" is a DoT debuff: at the start of every affected turn the unit takes one
 *  Wind Shear, Burn, Shock and Bleed tick. Stacking resets its duration. Allies' fever is
 *  dispelled the moment their HP is fully restored.
 *
 *  Raw values for the four ticks are absent; the authored rule is one standard level-scaled DoT
 *  tick per element (same base as the generic DoT table). */

export const REVEL_IN_DESTRUCTION = 'revel_in_destruction'
export const BLACK_TIDE_FEVER = 'black_tide_fever'

/** Per-ability raw damage ledger (attacker -> target -> resolved hit damage) for the
 *  "X% of DMG dealt" Black Tide Fever calculation. WeakMap keeps mock SimApi probes working. */
const ABILITY_DAMAGE = new WeakMap<Unit, Record<string, number>>()
export function resetBlackTideDamage(actor: Unit): void { ABILITY_DAMAGE.set(actor, {}) }
export function recordBlackTideDamage(actor: Unit, target: Unit, dmg: number): void {
  if (!(dmg > 0)) return
  const map = ABILITY_DAMAGE.get(actor) ?? {}
  map[target.id] = (map[target.id] ?? 0) + dmg
  ABILITY_DAMAGE.set(actor, map)
}
export function blackTideDamageTo(actor: Unit, target: Unit): number {
  return Number(ABILITY_DAMAGE.get(actor)?.[target.id] ?? 0)
}

const FEVER_KINDS: Array<{ kind: 'WindShear' | 'Burn' | 'Shock' | 'Bleed'; elem: Elem }> = [
  { kind: 'WindShear', elem: 'Wind' },
  { kind: 'Burn', elem: 'Fire' },
  { kind: 'Shock', elem: 'Lightning' },
  { kind: 'Bleed', elem: 'Physical' },
]

/** Enter Revel in Destruction for the source's side and put its 80-SPD countdown on the order.
 *  One countdown per battle: a second entry while the timer is live only refreshes the buff. */
export function applyRevel(sim: SimApi, source: Unit): void {
  const side = sim.units().filter(u => u.side === source.side && !u.dead && u.kind !== 'timer')
  for (const u of side) {
    const existing = u.buffs.find(b => b.id === REVEL_IN_DESTRUCTION)
    sim.addBuff(u, {
      id: REVEL_IN_DESTRUCTION,
      name: 'Revel in Destruction',
      mods: [],
      turns: Infinity,
      sourceId: source.id,
      ...(existing ? { stacks: (existing.stacks ?? 1) + 1 } : {}),
    })
  }
  if ((sim.rt(source).revelTimer as string | undefined)) return
  const timer = sim.scheduleCountdown(source, {
    id: `revel_${source.id}`,
    name: 'Revel in Destruction',
    side: source.side,
    elem: source.elem,
    spd: 80,
    onEnd(s) {
      for (const u of s.units()) {
        if (u.dead || u.side !== source.side || u.kind === 'timer') continue
        if (u.buffs.some(b => b.id === REVEL_IN_DESTRUCTION)) s.removeBuff(u, REVEL_IN_DESTRUCTION)
        if (u.buffs.some(b => b.id === BLACK_TIDE_FEVER)) {
          s.removeBuff(u, BLACK_TIDE_FEVER)
          s.logger.emit({ type: 'DISPELLED', source: source.name, target: u.name, sourceId: source.id, targetId: u.id, payload: { id: BLACK_TIDE_FEVER, name: 'Black Tide Fever', reason: 'revel_ended' } })
        }
      }
      s.log('Revel in Destruction ends — Black Tide Fever is dispelled across the enemy side')
    },
  })
  timer.av = sim.baseAv(timer)
  sim.rt(source).revelTimer = timer.id
  sim.log(`${source.name}: Revel in Destruction begins (countdown at 80 SPD)`)
}

/** Add/refresh Black Tide Fever on the resolved targets. `pct` is the raw skill share of DMG
 *  dealt (Embrace 50%, Undine's Fluttering Hem 70%) converted into a 2-turn DoT pool. */
export function applyBlackTideFever(sim: SimApi, source: Unit, targets: Unit[], pct = 0.7): void {
  for (const t of targets) {
    if (t.dead) continue
    const dealt = blackTideDamageTo(source, t)
    const pool = dealt > 0 ? Math.max(1, Math.floor(dealt * pct)) : 0
    const existing = t.buffs.find(b => b.id === BLACK_TIDE_FEVER)
    const carried = Math.max(0, Math.floor(Number(existing?.payload ?? 0)))
    sim.addBuff(t, {
      id: BLACK_TIDE_FEVER,
      name: 'Black Tide Fever',
      mods: [],
      debuff: true,
      turns: 2,
      sourceId: source.id,
      stacks: existing ? Math.min(3, (existing.stacks ?? 1) + 1) : 1,
      maxStacks: 3,
    })
    const stored = t.buffs.find(b => b.id === BLACK_TIDE_FEVER)
    if (stored) stored.payload = carried + pool
    sim.log(`${source.name}: Black Tide Fever ${existing ? 'refreshed' : 'applied'} on ${t.name} (${Math.round(pct * 100)}% of ${Math.round(dealt)} = ${pool} DoT)`)
  }
}

/** Turn-start tick: split the stored DoT pool over the remaining turns into the four raw DoT
 *  kinds (Wind Shear, Burn, Shock, Bleed). The share is the final damage (`DMG dealt × pct /
 *  turns`), so baseDmg is compensated for the target's current DoT mitigation. */
export function tickBlackTideFever(sim: SimApi, u: Unit): void {
  const fever = u.buffs.find(b => b.id === BLACK_TIDE_FEVER)
  if (!fever) return
  const pool = Math.max(0, Math.floor(Number(fever.payload ?? 0)))
  if (pool <= 0) return
  const turnsLeft = Math.max(1, Number(fever.turns ?? 1))
  const tickTotal = turnsLeft <= 1 ? pool : Math.max(1, Math.floor(pool / turnsLeft))
  fever.payload = Math.max(0, pool - tickTotal)
  const src = (fever.sourceId ? sim.units().find(x => x.id === fever.sourceId) : undefined) ?? u
  const each = Math.floor(tickTotal / FEVER_KINDS.length)
  let remainder = tickTotal - each * FEVER_KINDS.length
  sim.log(`${u.name}: Black Tide Fever — Wind Shear, Burn, Shock and Bleed (${tickTotal} DoT)`)
  for (const { kind, elem } of FEVER_KINDS) {
    const share = each + (remainder > 0 ? 1 : 0)
    if (remainder > 0) remainder--
    if (share <= 0) continue
    const probe: Pick<DoT, 'kind' | 'elem' | 'baseDmg'> = { kind, elem, baseDmg: 10_000 }
    const probeDmg = computeDotDamage(src, u, probe as DoT)
    const perBase = probeDmg / 10_000
    const baseDmg = perBase > 0 ? Math.max(1, Math.round(share / perBase)) : share
    sim.applyOrRefreshDot(u, {
      kind, elem, turns: 1, baseDmg, stacks: 1, sourceId: fever.sourceId, sourceUnit: src,
      tag: 'black_tide_fever', baseMode: 'replace', turnsMode: 'replace',
    })
  }
}

/** Ally fever ends the moment HP is fully restored (tutorial), even if turns remain. */
export function dispelBlackTideOnFullHp(sim: Pick<SimApi, 'removeBuff' | 'logger' | 'log'>, u: Unit): void {
  if (u.hp < u.maxHp) return
  if (!u.buffs.some(b => b.id === BLACK_TIDE_FEVER)) return
  sim.removeBuff(u, BLACK_TIDE_FEVER)
  sim.logger.emit({ type: 'DISPELLED', target: u.name, targetId: u.id, payload: { id: BLACK_TIDE_FEVER, name: 'Black Tide Fever', reason: 'full_hp' } })
  sim.log(`${u.name}: Black Tide Fever dispelled by full HP`)
}
