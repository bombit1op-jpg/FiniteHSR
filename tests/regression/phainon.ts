/**
 * C70 Phainon — E2 adds one Khaslana extra turn when Verdict consumes 4+ Scourge;
 * A3 does not gain a second ATK-surge stack at transformation start.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const transform = (eidolon: number) => {
  const sim = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 }, eidolon }],
    enemy: { name: 'C70 Foe', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ph = sim.roster.find(u => u.kitId === 'phainon')!
  const kit = sim.kits.get('phainon')!
  sim.rt(ph).coreflame = 12
  kit.perform(sim, ph, { kind: 'ult' }, sim.rt(ph))
  const kh = sim.roster.find(u => u.name === 'Khaslana')!
  return { sim, ph, kh, kit }
}

export default (): Case[] => {
  const e0 = transform(0)
  const e2 = transform(2)
  const e2Before = Number(e2.sim.rt(e2.ph).extraLeft)
  e2.kit.onSummonTurn!(e2.sim, e2.kh, e2.ph, e2.sim.rt(e2.ph))
  const e0Before = Number(e0.sim.rt(e0.ph).extraLeft)
  e0.kit.onSummonTurn!(e0.sim, e0.kh, e0.ph, e0.sim.rt(e0.ph))
  return [
    t.eq('A3 does not add a second ATK-surge stack at transformation start', e0.sim.rt(e0.ph).surge, 1),
    t.eq('E2 Verdict +4 Scourge adds one extra turn', e2.sim.rt(e2.ph).extraLeft, e2Before),
    t.eq('E0 Verdict does not add an extra turn', e0.sim.rt(e0.ph).extraLeft, e0Before - 1),
    t.ok('E2 grants Physical RES PEN to Khaslana',
      !!e2.kh.buffs.find(b => b.id === 'ph_e2_pen' && b.mods.some(m => m.stat === 'resPen:Physical' && m.value === 0.2))),
  ]
}
