/**
 * Tutorial "Black Tide Fever": Revel in Destruction enables the fever; every affected turn takes
 * Wind Shear, Burn, Shock and Bleed; stacking refreshes it; a full heal dispels it; the
 * 80-SPD Revel countdown dispels the pack state.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { applyBlackTideFever, REVEL_IN_DESTRUCTION, BLACK_TIDE_FEVER, blackTideDamageTo } from '../../src/core/combat/BlackTide'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Lady of Crashing Waves', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Ice'], atk: 300 },
    cycles: 3, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const lady = sim.roster.find(u => u.side === 'enemy')!
  const ladyBehavior = enemyBehavior('Lady of Crashing Waves')!
  const gift = ladyBehavior.abilities.find(a => a.id === 'lady_gift')!
  executeEnemyAbility(sim, lady, gift, [])
  ladyBehavior.passive!.onAfterAttack!(sim, lady, [], gift)
  const revel = sim.units().filter(u => u.side === 'enemy' && !u.dead && u.kind !== 'timer').every(u => u.buffs.some(b => b.id === REVEL_IN_DESTRUCTION))
  const timer = sim.roster.find(u => u.kind === 'timer' && u.name === 'Revel in Destruction')

  const servant = sim.addEnemy({ name: 'Servant of Tides', hp: 400_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Ice'], atk: 300 })
  enemyBehavior('Servant of Tides')!.passive!.onSpawn?.(sim, servant)
  sim.addBuff(servant, { id: REVEL_IN_DESTRUCTION, name: 'Revel in Destruction', mods: [], turns: Infinity, sourceId: lady.id })
  const undine = enemyBehavior('Servant of Tides')!.abilities[0]!
  const victim = sim.allies('ally')[0]!
  executeEnemyAbility(sim, servant, undine, [victim])
  enemyBehavior('Servant of Tides')!.passive!.onAfterAttack!(sim, servant, sim.allies('ally'), undine)
  const fever = victim.buffs.find(b => b.id === BLACK_TIDE_FEVER)
  const feverApplied = fever !== undefined && fever.debuff === true
  const dealtToVictim = blackTideDamageTo(servant, victim)
  const feverPool = Number(fever?.payload ?? 0)

  // Stacking refreshes the duration instead of adding a second record.
  const stackTarget = sim.allies('ally').find(u => u !== victim)!
  applyBlackTideFever(sim, servant, [stackTarget])
  const t1 = stackTarget.buffs.find(b => b.id === BLACK_TIDE_FEVER)!.turns
  stackTarget.buffs.find(b => b.id === BLACK_TIDE_FEVER)!.turns = 1
  applyBlackTideFever(sim, servant, [stackTarget])
  const refreshed = stackTarget.buffs.filter(b => b.id === BLACK_TIDE_FEVER).length === 1 && (stackTarget.buffs.find(b => b.id === BLACK_TIDE_FEVER)!.turns ?? 0) > 1

  const mark = sim.logLines.length
  sim.takeTurn(victim)
  const ticks = sim.logger.events.filter(e => e.type === 'DOT_TICK' && e.targetId === victim.id)
  const kinds = new Set(ticks.map(e => String((e.payload as Record<string, unknown> | undefined)?.kind)))
  const lines = sim.logLines.slice(mark).join('\n')
  const fourKinds = ['WindShear', 'Burn', 'Shock', 'Bleed'].every(k => kinds.has(k) || lines.includes(k))
  const tickTotal = ticks.reduce((n, e) => n + Number((e.payload as Record<string, unknown> | undefined)?.amount ?? 0), 0)
  const feverScaled = dealtToVictim > 0
    && feverPool === Math.floor(dealtToVictim * 0.7)
    && tickTotal > 0
    && tickTotal <= Math.ceil(feverPool / 2)
    && tickTotal >= Math.floor(feverPool / 2) - 12

  sim.heal(victim, victim.maxHp * 10)
  const feverCleared = !victim.buffs.some(b => b.id === BLACK_TIDE_FEVER)

  if (timer) sim.takeTurn(timer)
  const revelCleared = sim.units().filter(u => u.side === 'enemy' && !u.dead).every(u => !u.buffs.some(b => b.id === REVEL_IN_DESTRUCTION))

  return [
    raw('Heed The Ocean\u2019s Gift starts Revel in Destruction for the enemy side', revel, `revel=${revel}`),
    raw('Revel in Destruction adds its 80-SPD countdown', timer?.base.spd === 80, `spd=${timer?.base.spd}`),
    raw('Undine\u2019s Fluttering Hem applies Black Tide Fever while in Revel', feverApplied, `fever=${feverApplied}`),
    raw('Black Tide Fever ticks Wind Shear, Burn, Shock and Bleed at turn start', fourKinds, `kinds=${[...kinds].join(',')}`),
    raw('Black Tide Fever pool is 70% of DMG dealt and tick damage stays scaled to it',
      feverScaled, `dealt=${dealtToVictim} pool=${feverPool} tick=${tickTotal}`),
    raw('full HP dispels Black Tide Fever', feverCleared, `cleared=${feverCleared}`),
    raw('the Revel countdown dispels the pack state', revelCleared, `cleared=${revelCleared}`),
    raw('stacking refreshes the fever duration (one record)', refreshed && t1 !== undefined, `turns=${t1}`),
  ]
}
