/**
 * Hoolay "To My Howls the Pack Obeys" + "Moonhowl Lupus": Summon the Pack is a real 105-SPD
 * countdown that summons a Wolftrooper and re-arms; Moon Rage builds Irate from attacks and the
 * threshold queues a real Extra Action (Lupine Chase).
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { MOON_RAGE } from '../../src/core/enemy/passive'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Borisin Warhead: Hoolay', count: 1, hp: 3_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Lightning'], atk: 300 },
    cycles: 3, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hoolay = sim.roster.find(u => u.side === 'enemy')!
  const passive = enemyBehavior('Borisin Warhead: Hoolay')!.passive!
  const pack = sim.roster.find(u => u.kind === 'timer' && u.name === 'Summon the Pack')
  const irateStart = (sim.rt(hoolay) as Record<string, unknown>).irate

  const beforeCount = sim.roster.filter(u => u.side === 'enemy' && !u.dead).length
  if (pack) sim.takeTurn(pack)
  const afterCount = sim.roster.filter(u => u.side === 'enemy' && !u.dead).length
  const summoned = afterCount > beforeCount
  const rearmed = sim.roster.some(u => u.kind === 'timer' && u.name === 'Summon the Pack' && u !== pack)

  sim.addBuff(hoolay, { id: MOON_RAGE, name: 'Moon Rage', mods: [], turns: Infinity, sourceId: hoolay.id })
  passive.onAfterAttack!(sim, hoolay, [], { id: 'hoolay_fang', name: 'Broken Blades as Fang' })
  const irateAfterSelf = (sim.rt(hoolay) as Record<string, unknown>).irate
  for (let i = 0; i < 3; i++) passive.onAllyAttack!(sim, hoolay, hoolay, [], { id: 'probe', name: 'Probe' })
  const queued = sim.enemyExtraQueue.filter(u => u.id === hoolay.id).length
  const irateAfterThreshold = (sim.rt(hoolay) as Record<string, unknown>).irate

  passive.onAllyAttack!(sim, hoolay, hoolay, [], { id: 'probe2', name: 'Probe 2' })
  const toughBefore = hoolay.toughness
  passive.onHitTaken!(sim, hoolay, sim.allies('ally')[0]!)
  const reduced = (sim.rt(hoolay) as Record<string, unknown>).irate as number
  const toughAfter = hoolay.toughness

  return [
    raw('Summon the Pack is added at 105 SPD on Hoolay spawn', pack?.base.spd === 105, `spd=${pack?.base.spd}`),
    raw('Irate starts at 3', irateStart === 3, `irate=${irateStart}`),
    raw('Summon the Pack summons a Wolftrooper', summoned, `allies=${beforeCount}->${afterCount}`),
    raw('Summon the Pack re-arms itself after acting', rearmed, `rearmed=${rearmed}`),
    raw('Hoolay attacks add 2 Irate while in Moon Rage', irateAfterSelf === 5, `irate=${irateAfterSelf}`),
    raw('the Irate threshold queues a real Extra Action', queued === 1 && irateAfterThreshold === 0, `queued=${queued} irate=${irateAfterThreshold}`),
    raw('player attack reduces Irate and at 0 cuts Toughness by 60 then resets Irate to 4', reduced === 4 && toughAfter === toughBefore - 60, `irate=${reduced} tough=${toughBefore}->${toughAfter}`),
  ]
}
