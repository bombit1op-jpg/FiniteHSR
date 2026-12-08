/**
 * C61 Rappa — Enhanced Basic "Ningu: Demonbane Petalblade" (131718):
 * first 2 hits are main+adjacent, the 3rd hit hits ALL enemies; 5+5+10 Energy.
 * E2 increases the first two designated-target toughness reductions by 50%.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const setup = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'rappa', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 }, eidolon, energyStartFrac: 1 }],
    enemy: { name: 'Rappa A', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    enemyWaves: [[
      { name: 'Rappa A', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
      { name: 'Rappa B', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
      { name: 'Rappa C', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    ]],
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const rap = sim.roster.find(u => u.kitId === 'rappa')!
  sim.rt(rap).ink = 1
  rap.energy = 0
  return { sim, rap, kit: sim.kits.get('rappa')! }
}

export default (): Case[] => {
  const cases: Case[] = []
  {
    const { sim, rap, kit } = setup()
    const primary = sim.livingEnemiesOf(rap)[0]
    const mark = sim.logger.events.length
    kit.perform(sim, rap, { kind: 'basic', targetId: primary.id }, sim.rt(rap))
    const hits = (sim.logger.events as any[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.attackType === 'basic')
    const main = hits.filter(e => e.payload.label === 'Ningu: Demonbane Petalblade' && e.targetId === primary.id)
    const adj = hits.filter(e => String(e.payload.label).includes('(adj)'))
    const third = hits.filter(e => String(e.payload.label).includes('(3rd)'))
    cases.push(t.eq('Enhanced Basic first 2 hits are main+adj', main.length, 2))
    cases.push(t.eq('Enhanced Basic first 2 hits hit adjacent targets', adj.length, 2))
    cases.push(t.eq('Enhanced Basic 3rd hit hits all 3 enemies', third.length, 3))
    cases.push(t.eq('Enhanced Basic restores 20 Energy', rap.energy, 20))
  }
  {
    const { sim, rap, kit } = setup(2)
    const primary = sim.livingEnemiesOf(rap)[0]
    const mark = sim.logger.events.length
    kit.perform(sim, rap, { kind: 'basic', targetId: primary.id }, sim.rt(rap))
    const tough = (sim.logger.events as any[]).slice(mark)
      .filter(e => e.type === 'TOUGHNESS_DAMAGE' && e.targetId === primary.id && e.payload?.amount === 45)
    cases.push(t.ok('E2 gives the first two designated hits +50% toughness (45)', tough.length >= 2, `hits=${tough.length}`))
  }
  return cases
}
