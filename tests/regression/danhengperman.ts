/**
 * C75 Dan Heng • Permansor Terrae — A2 Sylvanity: a Bondmate attack gives
 * Dan Heng 6 Energy and advances Souldragon 15% once per attack, not per hit.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'danhengperman', stats: { hp: 10000, atk: 1500, def: 1000, spd: 110 } },
      { kitId: 'seele', stats: { hp: 8000, atk: 2200, def: 800, spd: 120 } },
    ],
    enemy: { name: 'C75 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const dh = sim.roster.find(u => u.kitId === 'danhengperman')!
  const mate = sim.roster.find(u => u.kitId === 'seele')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('danhengperman')!
  kit.perform(sim, dh, { kind: 'skill' }, sim.rt(dh))
  dh.energy = 0
  const mark = sim.logger.events.length
  sim.hit(mate, foe, { type: 'basic', elem: 'Quantum', mult: 1, toughDmg: 10, split: [0.2, 0.2, 0.2, 0.2, 0.2] })
  const gains = (sim.logger.events.slice(mark) as any[])
    .filter(e => e.type === 'ENERGY_GAIN' && e.targetId === dh.id && e.payload?.n === 6)
  return [
    t.ok('Bondmate Skill is designated', sim.rt(dh).dhBondmate === mate.id),
    t.eq('A2 Sylvanity gives 6 Energy once per Bondmate attack, not per hit', gains.length, 1),
  ]
}
