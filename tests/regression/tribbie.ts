/**
 * C37 tribbie — Talent "Busy as Tribbie": after ANOTHER ally uses an Ultimate, Tribbie launches a
 * Follow-Up ATK, but only up to once per character (reset when Tribbie uses her own Ultimate). This pins
 * that a second Ultimate from the same ally (with no Tribbie Ult in between) does NOT re-trigger it.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'tribbie', stats: { hp: 6000, atk: 1000, def: 800, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C37 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const br = sim.roster.find(u => u.kitId === 'bronya')!
  const kit = sim.kits.get('tribbie')!
  const fuaCount = () => sim.logger.events.filter(e => e.type === 'HIT_START' && e.payload?.label === 'Busy as Tribbie').length

  kit.onAllyUlt!(sim, br, sim.rt(br))
  const afterFirst = fuaCount()
  kit.onAllyUlt!(sim, br, sim.rt(br))
  const afterSecond = fuaCount()

  return [
    t.ok('Ally Ultimate triggers the Talent FUA', afterFirst > 0, `${afterFirst}`),
    t.eq('Same ally cannot re-trigger it before Tribbie Ult', afterSecond, afterFirst),
  ]
}
