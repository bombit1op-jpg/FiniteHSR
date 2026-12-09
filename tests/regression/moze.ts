/**
 * C44 Moze — 122304 Charge cycle: every 3 of the 9 Charge points launches one
 * Talent FUA, including the 9th point that also dispels Prey.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
const stats = { hp: 12000, atk: 2000, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

function mk(): Sim {
  const sim = prepareBattle({
    team: [{ kitId: 'moze', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Lightning'] }),
    cycles: 2, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const sim = mk()
  const moze = sim.roster.find(x => x.kitId === 'moze')!
  const ally = sim.roster.find(x => x.kitId === 'danheng')!
  const foe = sim.roster.find(x => x.side === 'enemy')!
  const kit = sim.kits.get('moze')!
  sim.gainSp(2)
  sim.newAttack()
  kit.perform!(sim, moze, { kind: 'skill' }, sim.rt(moze))
  const at = sim.logger.events.length
  for (let i = 0; i < 9; i++) {
    sim.newAttack()
    sim.hit(ally, foe, { type: 'basic', mult: 0.01, toughDmg: 10 })
  }
  const evs: BattleEvent[] = sim.logger.events.slice(at)
  const fua = evs.filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload.label).startsWith('Cascading Featherblade FUA'))
  const additional = evs.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Cascading Featherblade (Additional)')

  return [
    t.eq('Nine Prey attacks roll nine Additional DMG instances', additional.length, 9),
    t.eq('Every 3 consumed Charge launches a Talent FUA (3 per 9)', fua.length, 3 * 6),
    t.ok('The 9th Charge dispels Prey and Departed', !foe.buffs.some(b => b.id === 'prey') && moze.departedFlag === false),
  ]
}
