/**
 * Jiaoqiu E6: defeated Ashen Roast targets transfer their accumulated stacks to the
 * living enemy with the lowest current stack count.
 */
import { prepareBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

const stats = { hp: 8000, atk: 3000, def: 1000, spd: 120 }
const foes = (count: number) => ({
  name: 'Foe', count, hp: 1_000_000, spd: 100, level: 80,
  toughness: 180, weaknesses: ['Fire'] as never, atk: 60,
})

const stacksOf = (u: ReturnType<typeof prepareBattle>['roster'][number]): number =>
  u.buffs.find(b => b.id === 'jq_roast')?.stacks ?? 0

export default function (): Case[] {
  const sim = prepareBattle({
    team: [{ kitId: 'jiaoqiu', ...stats, eidolon: 6, skillPriority: 1 }],
    enemy: foes(2), cycles: 1, seed: 7,
  })
  sim.initBattle()
  const jq = sim.roster.find(u => u.kitId === 'jiaoqiu')!
  const kit = sim.kits.get('jiaoqiu')!
  const [first, second] = sim.livingEnemiesOf(jq)
  sim.performAbility(kit, jq, { kind: 'skill' }, sim.rt(jq))
  const before = stacksOf(first)
  const otherBefore = stacksOf(second)
  sim.kill(jq, first)
  const otherAfter = stacksOf(sim.livingEnemiesOf(jq)[0])

  return [
    case_('P1.JQ.E6 Ashen Roast transfers to lowest-stack enemy on defeat',
      before > 0 && otherAfter >= otherBefore + before,
      `before=${before} other=${otherBefore}->${otherAfter}`),
  ]
}
