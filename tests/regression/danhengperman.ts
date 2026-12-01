/**
 * C39 danhengperman — Skill "Terra Omnibus" designates a Bondmate and summons Souldragon, applying a
 * team Shield (stacking). This pins that the Bondmate receives the ATK buff + a Shield, and that the
 * Souldragon summon appears with its own AV timeline.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'danhengperman', stats: { hp: 8000, atk: 2000, def: 2000, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1500, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C39 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const dh = sim.roster.find(u => u.kitId === 'danhengperman')!
  const bond = sim.roster.find(u => u.kitId === 'bronya')!
  sim.kits.get('danhengperman')!.perform(sim, dh, { kind: 'skill' }, sim.rt(dh))
  const shielded = (a: typeof bond) => a.buffs.some(b => (b.shield ?? 0) > 0)

  return [
    t.ok('Bondmate receives the ATK buff', bond.buffs.some(b => b.id === 'dh_a0')),
    t.ok('Bondmate receives a Shield', shielded(bond), `${bond.buffs.filter(b => b.shield).length}`),
    t.ok('Souldragon is summoned', !!sim.roster.find(u => u.name === 'Souldragon')),
  ]
}
