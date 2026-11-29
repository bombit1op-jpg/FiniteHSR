/**
 * §P1.42 Speed regression corpus. Pins SPD scaling, AV proration on speed buff changes,
 * explicit advance/delay arithmetic, sub-1 AV rounding and deterministic tie-breaks. These
 * cases catch a timeline refactor that replaces AV math with SPD mutation, drops the AV
 * floor, or changes same-AV actor order.
 */
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { eff } from '../../src/core/combat/StatResolver'
import { ActionQueue } from '../../src/core/timeline/ActionQueue'

function mk(): { sim: Simulator; a: ReturnType<Simulator['addChar']>; b: ReturnType<Simulator['addChar']> } {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const a = sim.addChar('seele', 'A', { spd: 100 })
  const b = sim.addChar('seele', 'B', { spd: 100 })
  return { sim, a, b }
}

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9

export default function (): Case[] {
  const base = mk()
  const baseAvOk = near(base.sim.baseAv(base.a), 100)

  const adv = mk()
  adv.a.av = 100
  adv.sim.advance(adv.a, 0.5)
  const half = adv.a.av
  adv.sim.advance(adv.a, 10)
  const floor = adv.a.av
  adv.a.av = 100
  adv.sim.delay(adv.a, 0.25)
  const delayed = adv.a.av
  const advanceOk = near(half, 50) && floor === 0 && near(delayed, 125)

  const dynamic = mk()
  dynamic.sim.addBuff(dynamic.a, { id: 'perm_spd', name: 'perm', mods: [{ stat: 'spdFlat', value: 60 }], turns: Infinity })
  const beforeDynamic = eff(dynamic.a).spd
  dynamic.a.av = 40
  dynamic.sim.setSpeedDynamic(dynamic.a, dynamic.a.base.spd + 15)
  const dynamicOk = near(dynamic.a.av, 40 * beforeDynamic / (beforeDynamic + 15))

  const apply = mk()
  apply.a.av = 50
  apply.sim.addBuff(apply.a, { id: 'spd_pct', name: 'SPD', mods: [{ stat: 'spdPct', value: 0.2 }], turns: 1 })
  const afterApply = apply.a.av
  const applyOk = near(afterApply, 50 / 1.2)

  apply.sim.buffs.expire(apply.a, 1)
  const afterExpire = apply.a.av
  const expireOk = near(afterExpire, 50)

  const stack = mk()
  stack.a.av = 50
  const speedBuff = { id: 'spd_stack', name: 'SPD', mods: [{ stat: 'spdFlat' as const, value: 10 }], turns: 2, maxStacks: 3 }
  stack.sim.addBuff(stack.a, speedBuff)
  const afterFirst = stack.a.av
  stack.sim.addBuff(stack.a, speedBuff)
  const afterSecond = stack.a.av
  const stackOk = near(afterFirst, 50 * 100 / 110) && near(afterSecond, 50 * 100 / 120)

  const queue = mk()
  queue.a.av = 80
  queue.b.av = 70
  const q = new ActionQueue()
  const earliest = q.next([queue.a, queue.b])
  queue.a.av = 70
  queue.b.av = 70
  const tied = q.next([queue.a, queue.b])
  const orderOk = earliest === queue.b && tied === queue.a

  return [
    raw('P1.42.STAT.001', baseAvOk, `baseAv=${base.sim.baseAv(base.a)}`),
    raw('P1.42.EXEC.001', advanceOk, `half=${half} floor=${floor} delayed=${delayed}`),
    raw('P1.42.EXEC.002', dynamicOk, `av=${dynamic.a.av} expected=${40 * beforeDynamic / (beforeDynamic + 15)}`),
    raw('P1.42.EXEC.003', applyOk, `av=${afterApply} expected=${50 / 1.2}`),
    raw('P1.42.EXEC.004', expireOk, `av=${afterExpire} expected=50`),
    raw('P1.42.EXEC.005', stackOk, `first=${afterFirst} second=${afterSecond}`),
    raw('P1.42.EXEC.006', orderOk, `earliest=${earliest?.name} tied=${tied?.name}`),
  ]
}
