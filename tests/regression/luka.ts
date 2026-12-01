/**
 * C19 luka — 111104 Talent: ≥2 Fighting Will → Basic becomes Sky-Shatter Fist (Direct Punch ×3 +
 * Rising Uppercut); Rising Uppercut on a Bleeding target bursts the Bleed.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const cnt = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'luka', stats: { hp: 12000, atk: 2000, def: 800, spd: 103 } }],
    enemy: { name: 'C19 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const l = sim.roster.find(u => u.kitId === 'luka')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('luka')!
  sim.rt(l).fighting = 2
  foe.dots.push({ kind: 'Bleed', elem: 'Physical', turns: 3, baseDmg: 100, sourceUnit: l } as never)

  const mark = sim.logger.events.length
  kit.perform(sim, l, { kind: 'basic' }, sim.rt(l))

  return [
    t.ok('Sky-Shatter Fist fires at ≥2 Fighting Will', cnt(sim, mark, 'Sky-Shatter Fist') >= 3),
    t.ok('Rising Uppercut resolves', cnt(sim, mark, 'Rising Uppercut') >= 1),
    t.ok('Rising Uppercut bursts the Bleed', cnt(sim, mark, 'Bleed Burst') >= 1),
  ]
}
