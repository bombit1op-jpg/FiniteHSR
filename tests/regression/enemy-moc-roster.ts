/**
 * Full MoC 1.0 roster regression.
 *
 * The stage pages name 33 distinct enemies across Stages 1-10. This suite pins:
 *  1. every displayed card resolves an authored behavior (including `(Boss)` variants);
 *  2. every declared ability is reachable from its AI pattern and every pattern id exists;
 *  3. every ability executes through the shared pipeline without throwing and emits events;
 *  4. every generated EnemySpec has positive HP/SPD/ATK and an endgame level.
 */
import '../../src/core/battle'
import { prepareBattle, runBattle } from '../../src/core/battle'
import { endgameStage, endgameSetup } from '../../src/core/endgame'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility, type EnemyAbilityDefinition } from '../../src/core/enemy/ability'
import { case_, type Case } from '../suites'

const STAGES = Array.from({ length: 10 }, (_, i) => `Stage_${i + 1}`)
const patternOf = (behavior: NonNullable<ReturnType<typeof enemyBehavior>>): string[] | undefined => {
  const pattern = (behavior.ai as unknown as { pattern?: unknown }).pattern
  return Array.isArray(pattern) && pattern.every(x => typeof x === 'string') ? pattern as string[] : undefined
}

const targetsFor = (ability: EnemyAbilityDefinition, allies: any[]): any[] => {
  switch (ability.targetRule ?? 'single') {
    case 'self': return []
    case 'random': return []
    case 'aoe': return allies
    case 'blast': return allies.slice(0, 2)
    default: return allies.slice(0, 1)
  }
}

export default (): Case[] => {
  const cases: Case[] = []
  const stages = STAGES.map(id => ({ id, stage: endgameStage('MoC', '1.0', id) }))
  const rooms = stages.flatMap(s => s.stage?.rooms ?? [])
  const names = [...new Set(rooms.flatMap(r => r.enemies.map(e => e.name)))].sort()

  cases.push(case_(
    'MoC 1.0 exposes 10 stages x 2 nodes',
    stages.length === 10 && stages.every(s => (s.stage?.rooms.length ?? 0) === 2),
    stages.map(s => `${s.id}:${s.stage?.rooms.length ?? 0}`).join(','),
  ))

  const unresolved = names.filter(name => !enemyBehavior(name))
  cases.push(case_('every MoC 1.0 card resolves an authored behavior', unresolved.length === 0, unresolved.join(', ') || `${names.length} enemies`))

  const specs = rooms.flatMap(r => r.enemies)
  const badSpecs = specs.filter(e => !(e.hp > 0) || !(e.spd > 0) || !((e.atk ?? 0) > 0) || !(e.level > 0))
  cases.push(case_('every MoC 1.0 EnemySpec has positive HP/SPD/ATK and a level', badSpecs.length === 0,
    badSpecs.map(e => `${e.name}:${e.hp}/${e.spd}/${e.atk}@${e.level}`).join(' | ')))

  const beh = names.map(name => ({ name, behavior: enemyBehavior(name)! })).filter(x => !!x.behavior)
  const deadAbilities: string[] = []
  const unknownIds: string[] = []
  for (const { name, behavior } of beh) {
    const pattern = patternOf(behavior)
    if (!pattern) continue
    for (const a of behavior.abilities) if (!pattern.includes(a.id)) deadAbilities.push(`${name}/${a.id}`)
    for (const id of pattern) if (!behavior.abilities.some(a => a.id === id)) unknownIds.push(`${name}/${id}`)
  }
  cases.push(case_('every MoC 1.0 ability is reachable and every pattern id exists',
    deadAbilities.length === 0 && unknownIds.length === 0,
    [...deadAbilities, ...unknownIds].join(', ') || `${beh.length} behaviors`))

  const failures: string[] = []
  let executed = 0
  for (const { name, behavior } of beh) {
    for (const ability of behavior.abilities) {
      const spec = { name, count: 1, hp: 2_000_000, spd: 120, level: 80, toughness: 120, weaknesses: ['Physical'] as any, atk: 400 }
      const sim = prepareBattle({
        team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
        enemy: spec,
        enemyWaves: [[spec, { name: 'Automaton Hound', count: 1, hp: 500_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 250 }]],
        cycles: 1, seed: 7, log: { debug: 5 },
      })
      sim.initBattle()
      const actor = sim.roster.find(u => u.side === 'enemy')!
      // satisfy a state gate so the released ability is exercised too
      if (ability.require?.buff) sim.addBuff(actor, { id: ability.require.buff, name: ability.require.buff, mods: [], turns: 2 })
      const before = sim.logger.events.length
      try {
        executeEnemyAbility(sim, actor, ability, targetsFor(ability, sim.roster.filter(u => u.side === 'ally' && !u.dead)))
        behavior.passive?.onAfterAttack?.(sim, actor, targetsFor(ability, sim.roster.filter(u => u.side === 'ally' && !u.dead)), ability as any)
        const events = sim.logger.events.length - before
        if (events === 0) failures.push(`${name}/${ability.id}: no events`)
        executed++
      } catch (e) {
        failures.push(`${name}/${ability.id}: ${String(e)}`)
      }
    }
  }
  cases.push(case_('every MoC 1.0 ability executes without throwing and emits events',
    failures.length === 0, `${executed} executions | ${failures.slice(0, 6).join(' | ')}`))

  // ---- real endgame encounters from the same data path (all 10 stages) --------------------
  const team = [
    { kitId: 'gepard', energyStartFrac: 1 },
    { kitId: 'natasha', energyStartFrac: 1 },
    { kitId: 'march7th', energyStartFrac: 1 },
    { kitId: 'danheng', energyStartFrac: 1 },
  ]
  const stageFailures: string[] = []
  for (const id of STAGES) {
    const setup = endgameSetup('MoC', '1.0', id, team, { seed: 7 })
    if (!setup) { stageFailures.push(`${id}: no setup`); continue }
    const battle = runBattle({ ...setup, cycles: 2, log: { debug: 5 } })
    const enemyActs = battle.logger.events.filter(e => e.type === 'ACTION_START' && e.sourceId?.startsWith('e')).length
    const invariantErrors = battle.logger.verify()
    if (enemyActs <= 0) stageFailures.push(`${id}: no enemy actions`)
    if (invariantErrors.length) stageFailures.push(`${id}: ${invariantErrors.slice(0, 2).join('; ')}`)
  }
  cases.push(case_('all MoC 1.0 stages run as real encounters without invariant errors',
    stageFailures.length === 0, stageFailures.slice(0, 4).join(' | ')))

  return cases
}
