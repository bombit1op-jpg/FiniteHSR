/**
 * Tutorial "Antinomy": the Ultimate is activated regardless of Energy; using it consumes 50%
 * Max HP, prioritizes Shield, is non-fatal and removes the effect. Without Antinomy the same
 * unit cannot Ult at 0 Energy.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 0 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'First Genius, Entelechy, Zandar', count: 1, hp: 2_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Quantum'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hero = sim.allies('ally')[0]!
  hero.energy = 0
  const blocked = !sim.activateAllyUlt(hero)

  sim.addBuff(hero, { id: 'antinomy', name: 'Antinomy', mods: [], turns: 2, debuff: true, sourceId: sim.roster.find(u => u.side === 'enemy')!.id })
  const hpBefore = hero.hp
  const cast = sim.activateAllyUlt(hero)
  const hpAfter = hero.hp
  const cost = Math.round(hero.maxHp * 0.5)
  const lost = hpBefore - hpAfter
  const nonFatal = hpAfter >= 1
  const removed = !hero.buffs.some(b => b.id === 'antinomy')
  const ultSeen = sim.logger.events.some(e => e.type === 'ABILITY_USED' && e.sourceId === hero.id && (e.payload as Record<string, unknown> | undefined)?.action === 'ultimate')

  // Shield is consumed first, so the HP loss is reduced by the shield amount.
  const sim2 = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 0 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'First Genius, Entelechy, Zandar', count: 1, hp: 2_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Quantum'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim2.initBattle()
  const shielded = sim2.allies('ally')[0]!
  shielded.energy = 0
  sim2.addBuff(shielded, { id: 'antinomy', name: 'Antinomy', mods: [], turns: 2, debuff: true })
  sim2.addBuff(shielded, { id: 'probe_shield', name: 'Probe Shield', mods: [], turns: Infinity, shield: 500 })
  const hpB = shielded.hp
  sim2.activateAllyUlt(shielded)
  const shieldLoss = hpB - shielded.hp

  return [
    raw('without Antinomy, a 0-Energy Ultimate is not available', blocked, `blocked=${blocked}`),
    raw('Antinomy activates the Ultimate regardless of Energy', cast && ultSeen, `cast=${cast} event=${ultSeen}`),
    raw('using the Antinomy Ultimate costs 50% Max HP', lost === Math.min(cost, hpBefore - 1), `lost=${lost} cost=${cost}`),
    raw('the Antinomy HP cost is non-fatal', nonFatal, `hp=${hpAfter}`),
    raw('Antinomy is consumed by the Ultimate', removed, `removed=${removed}`),
    raw('Antinomy HP loss prioritizes Shield', shieldLoss === Math.max(0, Math.min(cost - 500, hpB - 1)), `lost=${shieldLoss}`),
  ]
}
