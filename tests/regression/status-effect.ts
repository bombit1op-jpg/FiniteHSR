/**
 * P1.43 pins status-effect rules from the wiki: buffs and debuffs share one Buff state, dispel
 * skips unremovable Other Effects, refresh and stack keep the newest source and provenance,
 * owner-clock durations expire on the holder, and tickOnSource buffs tick on the source.
 */
import { Simulator } from '../../src/core/simulator'
import type { Unit } from '../../src/core/entities/Unit'
import type { Buff, BuffProvenance } from '../../src/core/effects/Buff'
import { isDebuff } from '../../src/core/combat/StatResolver'
import { t, type Case } from '../suites'

const mkUnit = (id: string): Unit => ({
  id,
  name: id,
  side: 'ally',
  kind: 'char',
  elem: 'Physical',
  base: { level: 80, hp: 1000, atk: 100, def: 100, spd: 100 },
  hp: 1000,
  maxHp: 1000,
  energy: 0,
  maxEnergy: 100,
  av: 0,
  buffs: [],
  dots: [],
  toughness: 0,
  maxToughness: 0,
  broken: false,
  weaknesses: [],
  res: {},
})

const prov = (abilityId: string): BuffProvenance => ({ sourceKind: 'ability', abilityId })

const setup = () => {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 3 } })
  const srcA = mkUnit('srcA')
  const srcB = mkUnit('srcB')
  const target = mkUnit('target')
  sim.roster.push(srcA, srcB, target)
  return { sim, srcA, srcB, target }
}

const debuff = (id: string, source: string, turns: number, extra: Partial<Buff> = {}): Buff => ({
  id,
  name: id,
  mods: [],
  turns,
  debuff: true,
  sourceId: source,
  appliedById: source,
  provenance: prov(source),
  ...extra,
})

export default function (): Case[] {
  const cases: Case[] = []

  {
    const { sim, target } = setup()
    sim.addBuff(target, debuff('deb', 'srcA', 2))
    sim.addBuff(target, debuff('deb', 'srcB', 3))
    const b = target.buffs[0]
    cases.push(t.eq('P1.43.EXEC.001 refresh keeps newest source and provenance',
      [b.turns, b.sourceId, b.appliedById, b.provenance?.abilityId],
      [3, 'srcB', 'srcB', 'srcB']))
  }

  {
    const { sim, target } = setup()
    sim.addBuff(target, debuff('stack', 'srcA', 2, { maxStacks: 3 }))
    sim.addBuff(target, debuff('stack', 'srcB', 2, { maxStacks: 3 }))
    const b = target.buffs[0]
    cases.push(t.eq('P1.43.EXEC.002 stack keeps newest source and provenance',
      [b.stacks, b.sourceId, b.appliedById, b.provenance?.abilityId],
      [2, 'srcB', 'srcB', 'srcB']))
  }

  {
    const { sim, srcB, target } = setup()
    sim.addBuff(target, debuff('deb', 'srcA', 2))
    const removed = sim.dispel(target, srcB)
    const e = sim.logger.events.find(x => x.type === 'DISPELLED')
    cases.push(t.eq('P1.43.EXEC.003 dispel event names dispeller and preserves buff source',
      [removed, e?.source, e?.sourceId, e?.payload?.sourceId],
      [true, 'srcB', 'srcB', 'srcA']))
  }

  {
    const { sim, srcB, target } = setup()
    sim.addBuff(target, debuff('unremovable', 'srcA', 2, { unremovable: true }))
    const removed = sim.dispel(target, srcB)
    cases.push(t.eq('P1.43.EXEC.004 unremovable status survives dispel',
      [removed, target.buffs.length], [false, 1]))
  }

  {
    const { sim, srcB, target } = setup()
    sim.addBuff(target, debuff('unremovable', 'srcA', 2, { unremovable: true }))
    sim.addBuff(target, debuff('removable', 'srcA', 2))
    const removed = sim.dispel(target, srcB)
    cases.push(t.eq('P1.43.EXEC.005 dispel skips unremovable and removes first removable',
      [removed, target.buffs.map(b => b.id)], [true, ['unremovable']]))
  }

  {
    const { sim, srcA, target } = setup()
    sim.addBuff(target, debuff('timed', 'srcA', 2))
    sim.addBuff(target, debuff('sourceTick', 'srcA', 1, { tickOnSource: true }))
    sim.expireBuffs(target)
    cases.push(t.eq('P1.43.EXEC.006 owner-clock duration ticks on owner turn only',
      [target.buffs.find(b => b.id === 'timed')?.turns, target.buffs.find(b => b.id === 'sourceTick')?.turns],
      [1, 1]))
    sim.expireBuffs(target)
    sim.turns.endTick(srcA)
    cases.push(t.eq('P1.43.EXEC.007 owner-clock expiry leaves no buff and emits expire events',
      [target.buffs.length, sim.logger.events.filter(x => x.type === 'DEBUFF_EXPIRED').length],
      [0, 2]))
  }

  {
    const mk = (id: string, mods: Buff['mods'], debuff?: boolean): Buff => ({ id, name: id, mods, turns: 1, debuff })
    cases.push(t.eq('P2.08.EXEC.001 isDebuff follows explicit polarity and harmful modifiers',
      [
        isDebuff(mk('neg', [{ stat: 'critRate', value: -0.1 }])),
        isDebuff(mk('vuln', [{ stat: 'vulnAll', value: 0.2 }])),
        isDebuff(mk('poet', [{ stat: 'spdPct', value: -0.08 }], false)),
        isDebuff(mk('aggro', [{ stat: 'aggro', value: -0.5 }])),
      ],
      [true, true, false, false]))
  }

  {
    const { sim, srcB, target } = setup()
    sim.addBuff(target, { id: 'poet', name: 'Poet Drawback', mods: [{ stat: 'spdPct', value: -0.08 }], turns: Infinity, debuff: false })
    sim.addBuff(target, { id: 'vuln', name: 'Vulnerable', mods: [{ stat: 'vulnAll', value: 0.2 }], turns: 2 })
    const removed = sim.dispel(target, srcB)
    cases.push(t.eq('P2.08.EXEC.002 dispel skips beneficial negative stats and removes harmful positive stats',
      [removed, target.buffs.map(b => b.id)], [true, ['poet']]))
  }

  return cases
}