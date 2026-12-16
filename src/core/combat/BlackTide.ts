import type { Unit, Elem } from '../entities/Unit'
import { levelMultiplier } from './LevelMultiplier'
import type { SimApi } from '../kit'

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

/** Add/refresh Black Tide Fever on the resolved targets. */
export function applyBlackTideFever(sim: SimApi, source: Unit, targets: Unit[]): void {
  for (const t of targets) {
    if (t.dead) continue
    const existing = t.buffs.find(b => b.id === BLACK_TIDE_FEVER)
    sim.addBuff(t, {
      id: BLACK_TIDE_FEVER,
      name: 'Black Tide Fever',
      mods: [],
      debuff: true,
      turns: 3,
      sourceId: source.id,
      stacks: existing ? Math.min(3, (existing.stacks ?? 1) + 1) : 1,
      maxStacks: 3,
    })
    sim.log(`${source.name}: Black Tide Fever ${existing ? 'refreshed' : 'applied'} on ${t.name}`)
  }
}

/** Turn-start tick: each fever holder receives one tick of all four DoT kinds. */
export function tickBlackTideFever(sim: SimApi, u: Unit): void {
  const fever = u.buffs.find(b => b.id === BLACK_TIDE_FEVER)
  if (!fever) return
  const src = fever.sourceId ? sim.find(fever.sourceId) : undefined
  const base = levelMultiplier(src?.base.level ?? u.base.level)
  sim.log(`${u.name}: Black Tide Fever — Wind Shear, Burn, Shock and Bleed`)
  for (const { kind, elem } of FEVER_KINDS) {
    sim.applyOrRefreshDot(u, { kind, elem, turns: 1, baseDmg: base, stacks: 1, sourceId: fever.sourceId, sourceUnit: src })
  }
}

/** Ally fever ends the moment HP is fully restored (tutorial), even if turns remain. */
export function dispelBlackTideOnFullHp(sim: SimApi, u: Unit): void {
  if (u.hp < u.maxHp) return
  if (!u.buffs.some(b => b.id === BLACK_TIDE_FEVER)) return
  sim.removeBuff(u, BLACK_TIDE_FEVER)
  sim.logger.emit({ type: 'DISPELLED', target: u.name, targetId: u.id, payload: { id: BLACK_TIDE_FEVER, name: 'Black Tide Fever', reason: 'full_hp' } })
  sim.log(`${u.name}: Black Tide Fever dispelled by full HP`)
}
