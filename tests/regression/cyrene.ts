/**
 * C76 Cyrene — Recollection overflow (24 + 27), Verse ◦ Vow ∞ enters Ripples,
 * and the enhanced Basic gains Recollection and hits single + all enemies.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const setup = () => {
  const sim = prepareBattle({
    team: [{ kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } }],
    enemy: { name: 'C76 Foe', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const cy = sim.roster.find(u => u.kitId === 'cyrene')!
  return { sim, cy, kit: sim.kits.get('cyrene')! }
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const { sim, cy, kit } = setup()
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'basic', targetId: sim.livingEnemiesOf(cy)[0].id }, sim.rt(cy))
    cases.push(t.eq('Recollection can overflow above 24 by up to 3', sim.rt(cy).cyRec, 25))
    sim.rt(cy).cyRec = 50
    kit.perform(sim, cy, { kind: 'basic', targetId: sim.livingEnemiesOf(cy)[0].id }, sim.rt(cy))
    cases.push(t.eq('Recollection absolute cap is 27', sim.rt(cy).cyRec, 27))
  }

  {
    const { sim, cy, kit } = setup()
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const demi = sim.roster.find(u => u.name === 'Demiurge')
    cases.push(t.ok('Verse ◦ Vow ∞ enters Ripples and summons Demiurge',
      sim.rt(cy).cyRipples === true && !!demi && sim.rt(cy).cyRec === 12,
      `ripples=${String(sim.rt(cy).cyRipples)} demi=${!!demi} rec=${sim.rt(cy).cyRec}`))
    const mark = sim.logger.events.length
    kit.perform(sim, cy, { kind: 'basic', targetId: sim.livingEnemiesOf(cy)[0].id }, sim.rt(cy))
    const hits = (sim.logger.events.slice(mark) as any[]).filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload?.label).startsWith('To Love and Tomorrow'))
    const labels = new Set(hits.map(e => e.payload.label))
    cases.push(t.ok('Ripples Basic gains 3 Recollection and hits single + AoE',
      sim.rt(cy).cyRec === 15 && labels.has('To Love and Tomorrow (single)') && labels.has('To Love and Tomorrow (AoE)'),
      `rec=${sim.rt(cy).cyRec} hits=${[...labels].join(',')}`))
  }

  return cases
}
