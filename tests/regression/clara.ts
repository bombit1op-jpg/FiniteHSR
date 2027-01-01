/**
 * C18 Clara — one Svarog Counter per enemy attack on Clara (not per hit), and the Ultimate's
 * enhanced counter does not apply Mark of Counter unless the normal/E6 path does.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const counterCount = (sim: { logger: { events: unknown[] } }) =>
  (sim.logger.events as Ev[]).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Svarog Counter').length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'clara', stats: { hp: 20000, atk: 1500, def: 1500, spd: 90 } },
      { kitId: 'bronya', stats: { hp: 12000, atk: 1000, def: 800, spd: 110 } },
    ],
    enemy: { name: 'C18 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const clara = sim.roster.find(u => u.kitId === 'clara')!
  const foe = sim.livingEnemiesOf(clara)[0]
  const kit = sim.kits.get('clara')!
  sim.actionContext.turnStart(foe.name, 'attack', { actionKind: 'enemyAttack' }, foe.id)
  try {
    kit.onAllyHit!(sim, foe, clara, 100, sim.rt(clara))
    kit.onAllyHit!(sim, foe, clara, 100, sim.rt(clara))
  } finally {
    sim.actionContext.turnEnd(foe.name, 'attack', foe.id)
  }
  const normal = counterCount(sim)
  const marked = sim.hasBuff(foe, 'clara_mark')

  const ult = prepareBattle({
    team: [
      { kitId: 'clara', stats: { hp: 20000, atk: 1500, def: 1500, spd: 90 } },
      { kitId: 'bronya', stats: { hp: 12000, atk: 1000, def: 800, spd: 110 } },
    ],
    enemy: { name: 'C18 Ult Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  ult.initBattle()
  const c2 = ult.roster.find(u => u.kitId === 'clara')!
  const b2 = ult.roster.find(u => u.kitId === 'bronya')!
  const f2 = ult.livingEnemiesOf(c2)[0]
  const k2 = ult.kits.get('clara')!
  c2.energy = c2.maxEnergy
  k2.perform(ult, c2, { kind: 'ult' }, ult.rt(c2))
  k2.onAllyHit!(ult, f2, b2, 100, ult.rt(c2))

  const abilityHit = prepareBattle({
    team: [{ kitId: 'clara', stats: { hp: 20000, atk: 1500, def: 1500, spd: 90 } }],
    enemy: { name: 'C18 Ability Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  abilityHit.initBattle()
  const c3 = abilityHit.roster.find(u => u.kitId === 'clara')!
  const f3 = abilityHit.livingEnemiesOf(c3)[0]
  const beforeAbility = counterCount(abilityHit)
  abilityHit.hit(f3, c3, { type: 'basic', mult: 1, elem: 'Physical' })
  const abilityCounter = counterCount(abilityHit) > beforeAbility

  const enhancedHit = (ult.logger.events as Array<{ type: string; payload?: { label?: string; mult?: number } }>)
    .find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Svarog Counter')
  return [
    t.eq('one Counter per enemy attack on Clara', normal, 1),
    t.ok('normal Counter applies Mark of Counter', marked),
    t.eq('Ultimate enhanced Counter fires', counterCount(ult), 1),
    t.near('Enhanced Counter = normal Counter × (1 + ult #2)', enhancedHit?.payload?.mult ?? 0, 1.6 * 1.3 * 2.6, 1e-6),
    t.ok('enhanced Counter does not apply Mark of Counter', !ult.hasBuff(f2, 'clara_mark')),
    t.ok('enemy ability hit through DamagePipeline triggers Counter', abilityCounter),
  ]
}
