/**
 * C51 Dr. Ratio — 130503 Wiseman's Folly: the next 2 ally *attacks* trigger the
 * Talent FUA, one charge per attack rather than per hit.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'dr_ratio', energyStartFrac: 1, stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const ratio = sim.roster.find(x => x.kitId === 'dr_ratio')!
  const ally = sim.roster.find(x => x.kitId === 'danheng')!
  const foe = sim.roster.find(x => x.side === 'enemy')!
  const kit = sim.kits.get('dr_ratio')!
  sim.newAttack()
  kit.perform!(sim, ratio, { kind: 'ult' }, sim.rt(ratio))
  const at = sim.logger.events.length
  // One ally attack, three hits.
  sim.newAttack()
  sim.hit(ally, foe, { type: 'basic', mult: 0.01, toughDmg: 10, split: [1 / 3, 1 / 3, 1 / 3] })
  const evs: BattleEvent[] = sim.logger.events.slice(at)
  const fua = evs.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Cogito, Ergo Sum FUA')
  const charges = sim.rt(ratio).wisemanCharges as number
  return [
    t.eq('A 3-hit ally attack consumes one Wiseman charge / FUA', fua.length, 1),
    t.eq('Wiseman charges drop 2 -> 1 after one attack', charges, 1),
  ]
}
