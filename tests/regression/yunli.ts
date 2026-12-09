/**
 * C42 Yunli — 122107 Posterior Precedence must cast the full Intuit: Cull
 * (main + adjacent + extra random hits) with E1 scaling, and E2's DEF-ignore
 * must stay scoped to the Counter instead of lingering as a target debuff.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
const stats = { hp: 12000, atk: 2000, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

function mk(eidolon = 0, count = 3): Sim {
  const sim = prepareBattle({
    team: [{ kitId: 'yunli', stats, eidolon }],
    enemy: mob({ hp: 1e8, count, toughness: 300, weaknesses: ['Physical'] }),
    cycles: 2, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const cases: Case[] = []

  const tech = (eidolon: number) => {
    const sim = mk(eidolon)
    const u = sim.roster.find(x => x.kitId === 'yunli')!
    const at = sim.logger.events.length
    sim.kits.get('yunli')!.technique!.apply!(sim, u, sim.rt(u))
    const evs: BattleEvent[] = sim.logger.events.slice(at)
    const dmg = (label: string) => evs.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === label)
    return { main: dmg('Posterior Precedence (Intuit: Cull)'), adj: dmg('Posterior Precedence (Intuit: Cull adj)'), cull: dmg('Intuit: Cull (hit)') }
  }

  const e0 = tech(0)
  cases.push(t.ok('Technique Cull hits the target and adjacent enemies', e0.main.length === 1 && e0.adj.length >= 1,
    `main=${e0.main.length} adj=${e0.adj.length}`))
  cases.push(t.eq('Technique Cull rolls 6 extra hits at E0', e0.cull.length, 6))
  cases.push(t.ok('Technique main carries the +80% Cull boost', Math.abs((e0.main[0]!.payload.mult as number) - 3.96) < 1e-6,
    `mult=${e0.main[0]!.payload.mult}`))

  const e1 = tech(1)
  cases.push(t.eq('Technique Cull rolls 9 extra hits at E1', e1.cull.length, 9))
  cases.push(t.ok('Technique main carries E1 +20% Intuit damage', Math.abs((e1.main[0]!.payload.mult as number) - 4.752) < 1e-6,
    `mult=${e1.main[0]!.payload.mult}`))

  // E2 Counter DEF-ignore is consumed by the counter, not left on the target.
  const counter = mk(2, 1)
  const yunli = counter.roster.find(x => x.kitId === 'yunli')!
  const foe = counter.roster.find(x => x.side === 'enemy')!
  const at = counter.logger.events.length
  counter.kits.get('yunli')!.onAllyHit!(counter, foe, yunli, 100, counter.rt(yunli))
  const hit = counter.logger.events.slice(at).some(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Flashforge Counter')
  cases.push(t.ok('Counter resolves and removes its E2 DEF-ignore', hit && !foe.buffs.some(b => b.id === 'yunli_e2_def'),
    `hit=${hit} buff=${foe.buffs.some(b => b.id === 'yunli_e2_def')}`))

  return cases
}
