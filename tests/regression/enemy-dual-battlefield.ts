/**
 * Tutorial "Dual Battlefield": ally and enemy targets are split between two battlefields and
 * cannot attack targets on the other battlefield.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Automaton Direwolf', count: 2, hp: 500_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 }, battlefieldSplit: true,
  })
  sim.initBattle()
  const allies = sim.allies('ally')
  const foes = sim.allies('enemy')
  const a0 = allies[0]!
  const a1 = allies[1]!
  const e0 = foes[0]!
  const e1 = foes[1]!
  const split = sim.battlefieldOf.get(a0.id) === 0 && sim.battlefieldOf.get(e0.id) === 0 && sim.battlefieldOf.get(a1.id) === 1

  const reach0 = sim.livingEnemiesOf(a0).map(u => u.id)
  const reach1 = sim.livingEnemiesOf(a1).map(u => u.id)
  const isolated = reach0.length === 1 && reach0[0] === e0.id && reach1.length === 1 && reach1[0] === e1.id

  const hp0 = e0.hp
  const hp1 = e1.hp
  sim.hitAoe(a0, { mult: 1, elem: 'Physical', type: 'skill', canCrit: false, toughDmg: 0, label: 'Dual Battlefield probe' })
  const onlyOwnField = e0.hp < hp0 && e1.hp === hp1

  return [
    raw('units are alternatingly assigned to two battlefields', split, `ally0=${sim.battlefieldOf.get(a0.id)} ally1=${sim.battlefieldOf.get(a1.id)}`),
    raw('targeting only resolves units on the same battlefield', isolated, `reach0=${reach0.length} reach1=${reach1.length}`),
    raw('AoE does not cross the battlefield boundary', onlyOwnField, `e0=${hp0}->${e0.hp} e1=${hp1}->${e1.hp}`),
  ]
}
