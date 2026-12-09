/**
 * C54 Acheron — 130804: when any unit inflicts a debuff "while using their
 * ability", Slashed Dream +1 and Crimson Knot +1, but only once per ability
 * use. A multi-target debuff must not feed Acheron once per enemy.
 */
import { prepareBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 110, critRate: 0, critDmg: 0.5, ehr: 1 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'acheron', energyStartFrac: 0, stats }, { kitId: 'pela', stats }],
    enemy: mob({ hp: 1e9, count: 2, toughness: 300, weaknesses: ['Lightning'] }),
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const acheron = sim.roster.find(x => x.kitId === 'acheron')!
  const pela = sim.roster.find(x => x.kitId === 'pela')!
  const foes = sim.roster.filter(x => x.side === 'enemy')
  const ckTotal = () => foes.reduce((n, e) => n + (e.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0), 0)
  const sdBefore = (sim.rt(acheron).sd as number) ?? 0
  const ckBefore = ckTotal()
  sim.newAttack()
  for (const e of foes) {
    sim.applyDebuff(pela, e, 1.0, () => sim.addBuff(e, {
      id: 'probe_debuff', name: 'Probe DEF↓', mods: [{ stat: 'defRed', value: 0.1 }], turns: 2, debuff: true,
    }), 'Probe DEF↓')
  }
  const sdAfter = (sim.rt(acheron).sd as number) ?? 0
  const ckAfter = ckTotal()
  return [
    t.eq('One ability feeding two enemies grants Slashed Dream once', sdAfter - sdBefore, 1),
    t.eq('One ability feeding two enemies grants one Crimson Knot', ckAfter - ckBefore, 1),
  ]
}
