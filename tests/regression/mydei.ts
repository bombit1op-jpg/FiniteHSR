/**
 * Mydei energy: the Skill and the Vendetta Enhanced Skill each restore a flat 30 Energy
 * (`characters.json` `sp_base` 30). The HP cost is not an Energy amount.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const setup = () => {
  const sim = prepareBattle({
    team: [{ kitId: 'mydei', stats: { hp: 9000, atk: 1200, def: 800, spd: 100 }, skillPriority: 2 }],
    enemy: { name: 'C-mydei Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const m = sim.roster.find(u => u.kitId === 'mydei')!
  return { sim, m, kit: sim.kits.get('mydei')! }
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const { sim, m, kit } = setup()
    m.energy = 0
    kit.perform(sim, m, { kind: 'skill', targetId: sim.livingEnemiesOf(m)[0].id }, sim.rt(m))
    cases.push(t.eq('Deaths are Legion restores 30 Energy', m.energy, 30))
  }

  {
    const { sim, m, kit } = setup()
    sim.rt(m).mydeiVendetta = true
    m.energy = 0
    kit.perform(sim, m, { kind: 'skill', targetId: sim.livingEnemiesOf(m)[0].id }, sim.rt(m))
    cases.push(t.eq('Kingslayer Be King restores 30 Energy', m.energy, 30))
  }

  return cases
}
