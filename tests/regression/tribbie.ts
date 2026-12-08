/**
 * C37 tribbie — Talent "Busy as Tribbie": after ANOTHER ally uses an Ultimate, Tribbie launches a
 * Follow-Up ATK, but only up to once per character (reset when Tribbie uses her own Ultimate). This pins
 * that a second Ultimate from the same ally (with no Tribbie Ult in between) does NOT re-trigger it.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const zoneCase = (eidolon: number) => {
    const z = prepareBattle({
      team: [
        { kitId: 'tribbie', stats: { hp: 6000, atk: 1000, def: 800, spd: 100 }, eidolon, energyStartFrac: 1 },
        { kitId: 'seele', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } },
      ],
      enemy: { name: 'C65 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    z.initBattle()
    const tri = z.roster.find(u => u.kitId === 'tribbie')!
    const sel = z.roster.find(u => u.kitId === 'seele')!
    const foe = z.roster.find(u => u.side === 'enemy')!
    z.kits.get('tribbie')!.perform(z, tri, { kind: 'ult' }, z.rt(tri))
    const mark = z.logger.events.length
    z.hit(sel, foe, { type: 'basic', elem: 'Physical', mult: 1, toughDmg: 10, split: [0.2, 0.2, 0.2, 0.2, 0.2] })
    return (z.logger.events.slice(mark) as any[]).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Zone Additional DMG').length
  }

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
    t.eq('Zone Additional DMG is one instance per target hit, not per hit', zoneCase(0), 1),
    t.eq('E2 adds the second Zone Additional DMG instance', zoneCase(2), 2),
  ]
}
