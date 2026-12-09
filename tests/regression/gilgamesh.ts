/**
 * C85 Gilgamesh — 150902/150905: Gate of Babylon splashes only adjacent targets,
 * and the Joint FUA attack tally counts once per attack, not per hit.
 */
import { prepareBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gilgamesh', stats }],
    enemy: mob({ hp: 1e9, count: 4, toughness: 500, weaknesses: ['Lightning'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const gil = sim.roster.find(x => x.kitId === 'gilgamesh')!
  const kit = sim.kits.get('gilgamesh')!
  const ctx = sim.rt(gil)
  const foes = sim.roster.filter(x => x.side === 'enemy')
  const cases: Case[] = []

  // Primary at the edge: only its single neighbour is adjacent (not all other enemies).
  const at = sim.logger.events.length
  sim.newAttack()
  kit.perform!(sim, gil, { kind: 'skill', targetId: foes[0].id } as never, ctx)
  const adj = sim.logger.events.slice(at).filter((e: { type: string; payload?: { label?: string } }) =>
    e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Gate of Babylon (adj)')
  cases.push(t.eq('Gate of Babylon splashes only the adjacent target', adj.length, 1))

  // One 3-hit Basic = one tally point.
  ctx.tally = 0
  sim.newAttack()
  sim.hit(gil, foes[0], { type: 'basic', mult: 0.01, toughDmg: 10, split: [1 / 3, 1 / 3, 1 / 3] })
  cases.push(t.eq('Attack tally counts once per attack (3 hits -> +1)', ctx.tally, 1))

  return cases
}
