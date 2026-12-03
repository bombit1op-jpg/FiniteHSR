/**
 * C11 archer — raw 101502/101503/101504: Circuit Connection SP gate, E2 Quantum RES down,
 * E4 Ultimate DMG Boost, and additive Skill DMG stacks.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const make = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'archer', stats: { hp: 5000, atk: 2400, def: 1300, spd: 101 }, eidolon }],
    enemy: { name: 'C11 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'archer')!
  return { sim, h, kit: sim.kits.get('archer')! }
}

export default (): Case[] => {
  const e2 = make(2)
  e2.h.energy = e2.h.maxEnergy
  e2.kit.perform(e2.sim, e2.h, { kind: 'ult' }, e2.sim.rt(e2.h))
  const e2Buff = e2.sim.livingEnemiesOf(e2.h)[0].buffs.find(b => b.id === 'archer_e2')

  const cc = make(0)
  cc.sim.rt(cc.h).inCC = true
  cc.sim.rt(cc.h).ccStacks = 2
  cc.sim.res.pool = 1
  const before = cc.sim.logger.events.length
  cc.kit.perform(cc.sim, cc.h, { kind: 'skill' }, cc.sim.rt(cc.h))
  const after = cc.sim.logger.events.slice(before)
  const ccHits = after.filter(e => e.type === 'DAMAGE_DEALT' && (e.payload as { label?: string } | undefined)?.label === 'Caladbolg II').length
  const basicHits = after.filter(e => e.type === 'DAMAGE_DEALT' && (e.payload as { label?: string } | undefined)?.label === 'Kanshou and Bakuya').length

  const stack = make(0)
  stack.sim.res.pool = 10
  stack.sim.rt(stack.h).inCC = true
  stack.sim.rt(stack.h).ccStacks = 2
  const stackMark = stack.sim.logger.events.length
  stack.kit.perform(stack.sim, stack.h, { kind: 'skill' }, stack.sim.rt(stack.h))
  const stackBuff = stack.sim.logger.events.slice(stackMark).find(e => e.type === 'BUFF_APPLIED' && (e.payload as { id?: string } | undefined)?.id === 'archer_cc')

  const e4 = make(4)
  const e4Buff = e4.h.buffs.find(b => b.id === 'archer_e4')

  return [
    t.eq('E2 applies Quantum RES down', e2Buff?.mods?.[0]?.stat, 'resRed:Quantum'),
    t.near('E2 Quantum RES down is 20%', e2Buff?.mods?.[0]?.value ?? 0, 0.2, 1e-9),
    t.eq('CC exits instead of falling back to Basic when SP < 2', cc.sim.rt(cc.h).inCC, false),
    t.eq('CC exit deals no Caladbolg damage', ccHits, 0),
    t.eq('CC exit deals no Basic damage', basicHits, 0),
    t.near('Skill stack is a DMG Boost, not base multiplier', (stackBuff?.payload as { mods?: Array<{ stat: string; value: number }> } | undefined)?.mods?.[0]?.value ?? 0, 2, 1e-9),
    t.near('E4 grants Ultimate DMG Boost 150%', e4Buff?.mods?.[0]?.value ?? 0, 1.5, 1e-9),
  ]
}
