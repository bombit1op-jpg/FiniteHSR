/**
 * C22 asta — 100902 Meteor Storm: 1 designated + 4 random hits (5 at E0); Talent Astrometry charges
 * per distinct enemy hit (+1 Fire-weak) and gives all allies ATK.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'asta', stats: { hp: 12000, atk: 1500, def: 800, spd: 106 } }],
    enemy: { name: 'C22 Foe', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const a = sim.roster.find(u => u.kitId === 'asta')!
  const kit = sim.kits.get('asta')!
  const mark = sim.logger.events.length
  kit.perform(sim, a, { kind: 'skill' }, sim.rt(a))

  const meteor = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Meteor Storm').length
  const charging = (sim.rt(a).charging as number) ?? 0

  return [
    t.eq('Meteor Storm fires 5 hits at E0', meteor, 5),
    t.ok('Talent builds Charging stacks from distinct enemy hits', charging > 0, `${charging}`),
    t.ok('Charging grants all allies ATK', a.buffs.some(b => b.id === 'asta_talent')),
  ]
}
