/**
 * C16 luocha — 120302 Skill heals the target ally and (Cleansing Revival) dispels 1 debuff; 120303
 * Ult dispels 1 buff per enemy.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'luocha', stats: { hp: 12000, atk: 1500, def: 800, spd: 101 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C16 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const lc = sim.roster.find(u => u.kitId === 'luocha')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('luocha')!

  seele.hp = Math.floor(seele.maxHp * 0.4)
  const hpBefore = seele.hp
  sim.addBuff(seele, { id: 'lc_probe_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  kit.perform(sim, lc, { kind: 'skill' }, sim.rt(lc))

  return [
    t.ok('Skill heals the target ally', seele.hp > hpBefore, `${hpBefore} -> ${seele.hp}`),
    t.ok('Skill (Cleansing Revival) dispels a debuff from the ally', !seele.buffs.some(b => b.id === 'lc_probe_debuff')),
  ]
}
