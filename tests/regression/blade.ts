/**
 * C28 Blade — 1120501 Shard Sword is 2 hits 50/50; 1120504 Talent: full Charge → Shuhu's Gift FUA
 * (AoE 3 hits) + self-heal. DoT HP loss feeds Charge/tally; Crowd Control holds the FUA until it clears.
 */
import { prepareBattle } from '../../src/core/battle'
import type { DoT } from '../../src/core/effects/Buff'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const cnt = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

const mk = () => {
  const sim = prepareBattle({
    team: [{ kitId: 'blade', stats: { hp: 30000, atk: 1500, def: 800, spd: 97 } }],
    enemy: { name: 'C28 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const b = sim.roster.find(u => u.kitId === 'blade')!
  return { sim, b, kit: sim.kits.get('blade')! }
}

export default (): Case[] => {
  const cases: Case[] = []
  {
    const { sim, b, kit } = mk()
    sim.rt(b).charge = 0
    const mark = sim.logger.events.length
    kit.perform(sim, b, { kind: 'basic' }, sim.rt(b))
    cases.push(t.eq('Shard Sword is 2 hits', cnt(sim, mark, 'Shard Sword'), 2))

    sim.rt(b).charge = 4
    const fuaMark = sim.logger.events.length
    kit.perform(sim, b, { kind: 'skill' }, sim.rt(b))
    cases.push(t.ok("Full Charge triggers Shuhu's Gift FUA", cnt(sim, fuaMark, "Shuhu's Gift (FUA)") > 0))
  }
  {
    const { sim, b, kit } = mk()
    kit.perform(sim, b, { kind: 'skill' }, sim.rt(b))
    sim.turnPrologue(b)
    sim.endTick(b)
    cases.push(t.eq('Hellscape keeps 3 turns after its extra Basic', b.buffs.find(x => x.id === 'hellscape')?.turns, 3))
  }
  {
    const { sim, b } = mk()
    const foe = sim.livingEnemiesOf(b)[0]
    sim.rt(b).charge = 0
    sim.rt(b).hpTally = 0
    sim.applyDot(b, { kind: 'WindShear', elem: 'Wind', turns: 2, baseDmg: 1000, sourceUnit: foe } as DoT & { sourceUnit: typeof foe })
    sim.turnPrologue(b)
    cases.push(t.eq('DoT HP loss grants Charge', sim.rt(b).charge, 1))
    cases.push(t.ok('DoT HP loss feeds Ultimate tally', Number(sim.rt(b).hpTally) > 0))
  }
  {
    const { sim, b, kit } = mk()
    const foe = sim.livingEnemiesOf(b)[0]
    sim.rt(b).charge = 4
    sim.applyDot(b, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 0, sourceUnit: foe } as DoT & { sourceUnit: typeof foe })
    sim.fireAllyHpLoss(b, 100)
    const mark = sim.logger.events.length
    cases.push(t.eq("Crowd Control holds Shuhu's Gift", cnt(sim, mark, "Shuhu's Gift (FUA)"), 0))
    cases.push(t.ok('held FUA is pending', sim.rt(b).fuaPending === true))
    b.dots = b.dots.filter(d => d.kind !== 'Freeze')
    kit.onTurnStart?.(sim, b, sim.rt(b))
    cases.push(t.ok("Shuhu's Gift fires after CC clears", cnt(sim, mark, "Shuhu's Gift (FUA)") > 0))
  }
  {
    const tgt = prepareBattle({
      team: [{ kitId: 'blade', stats: { hp: 30000, atk: 1500, def: 800, spd: 97 } }],
      enemy: { name: 'C28 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    tgt.initBattle()
    const b = tgt.roster.find(u => u.kitId === 'blade')!
    const tfoes = tgt.roster.filter(u => u.side === 'enemy')
    tfoes[0].hp = 100_000
    const tmark = tgt.logger.events.length
    tgt.kits.get('blade')!.perform(tgt, b, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(b))
    const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
      .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Shard Sword').map(e => e.target)
    cases.push(t.ok('Basic ATK hits the selected target',
      basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')))
  }
  return cases
}
