/** Stage 4: BuffSystem re-entry guard prevents hook-driven recursive apply/expire. */
import { case_, type Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import type { KitDef } from '../../src/core/kit'

function baseKit(): KitDef {
  const base = KITS[0]
  return { ...base, base: { ...base.base } }
}

export default (): Case[] => {
  let appliedCalls = 0
  let innerCalls = 0
  let expiredCalls = 0
  const kit: KitDef = {
    ...baseKit(), id: 'buff_probe', name: 'Buff Probe',
    onBuffApplied(sim, u, b) {
      if (b.id === 'loop_buff') {
        appliedCalls++
        sim.addBuff(u, { id: 'loop_buff', name: 'Loop', mods: [], turns: 2, maxStacks: 5 })
      }
      if (b.id === 'outer_buff') {
        sim.addBuff(u, { id: 'inner_buff', name: 'Inner', mods: [], turns: 1 })
      }
      if (b.id === 'inner_buff') innerCalls++
    },
    onBuffExpire(sim, u, b) {
      if (b.id === 'expire_buff') {
        expiredCalls++
        sim.expireBuffs(u)
      }
    },
  }
  const sim = new Simulator({ cycles: 1, seed: 7 })
  sim.kits.set(kit.id, kit)
  const u = sim.addChar('buff_probe', 'Probe')
  sim.addBuff(u, { id: 'loop_buff', name: 'Loop', mods: [], turns: 2, maxStacks: 5 })
  const loopOk = appliedCalls === 1 && u.buffs.filter(b => b.id === 'loop_buff').length === 1 && (u.buffs.find(b => b.id === 'loop_buff')?.stacks ?? 1) === 1
  // A second top-level application still works (guard only blocks re-entry).
  sim.addBuff(u, { id: 'loop_buff', name: 'Loop', mods: [], turns: 2, maxStacks: 5 })
  const secondApplyOk = appliedCalls === 2 && u.buffs.find(b => b.id === 'loop_buff')?.stacks === 2

  sim.addBuff(u, { id: 'outer_buff', name: 'Outer', mods: [], turns: 1 })
  const differentBuffOk = innerCalls === 1 && u.buffs.some(b => b.id === 'inner_buff')

  sim.addBuff(u, { id: 'expire_buff', name: 'Expire', mods: [], turns: 1 })
  sim.expireBuffs(u)
  const expireOk = expiredCalls === 1 && !u.buffs.some(b => b.id === 'expire_buff')

  return [
    case_('BUFF.GUARD.001 hook re-adding same buff does not recurse or duplicate state', loopOk,
      `calls=${appliedCalls} count=${u.buffs.filter(b => b.id === 'loop_buff').length}`),
    case_('BUFF.GUARD.002 later top-level apply still stacks normally', secondApplyOk,
      `calls=${appliedCalls} stacks=${u.buffs.find(b => b.id === 'loop_buff')?.stacks}`),
    case_('BUFF.GUARD.003 nested apply of a different buff still notifies', differentBuffOk,
      `innerCalls=${innerCalls}`),
    case_('BUFF.GUARD.004 expire hook re-entering expireBuffs does not recurse', expireOk,
      `expiredCalls=${expiredCalls}`),
  ]
}
