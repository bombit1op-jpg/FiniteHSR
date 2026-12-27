/**
 * Enemy summon primitive (MoC 1.0 boss batch).
 *
 * Raw: Cocolia "Omen of Everlasting Freeze" summons Ice Edges; Gepard "Siege Support" summons a
 * Silvermane Gunner/Cannoneer; Svarog "Boost Deployment" summons the Auxiliary Robot Arm Unit;
 * Bronya "Coordinated Reinforcement" summons a Soldier/Gunner; Automaton Grizzly summons Spiders.
 * The summon must join the battle roster with owner attribution and act on its own AV.
 */
import '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { run, raw, all } from '../_helpers/battle'
import type { Case } from '../suites'
import type { EnemySpec } from '../../src/core/battle'

const cocolia: EnemySpec = {
  name: 'Cocolia (Boss)', count: 1, hp: 3_000_000, spd: 120, level: 80,
  toughness: 180, weaknesses: ['Physical', 'Fire', 'Ice'], atk: 500,
}

export default (): Case[] => {
  const battle = run({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: cocolia,
    cycles: 4,
    seed: 7,
  })
  const summons = all(battle, 'SUMMON_CREATED').filter(n => String(n.source ?? '').includes('Cocolia'))
  const minions = battle.sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Ice Edge'))
  const minionActs = all(battle, 'ACTION_START').filter(n => minions.some(m => m.name === n.source))
  const ownerOk = summons.length >= 2 && summons.every(n => String(n.payload?.ownerId ?? '').length > 0)
  const rawEvents = battle.sim.logger.events.filter(e => e.source === 'Cocolia (Boss)' || String(e.source ?? '').startsWith('Cocolia'))
  const rawCreated = rawEvents.filter(e => e.type === 'SUMMON_CREATED')
  const createdByTarget = new Map<string, number>()
  for (const n of rawCreated) createdByTarget.set(String(n.targetId), (createdByTarget.get(String(n.targetId)) ?? 0) + 1)
  const oneEventEach = createdByTarget.size >= 2 && [...createdByTarget.values()].every(n => n === 1)
  const payloadOk = rawCreated.every(n => n.payload?.kind === 'summon' && n.payload?.side === 'enemy' &&
    Number(n.payload?.spd) > 0 && Number(n.payload?.hp) > 0 && Number(n.payload?.av) > 0)
  const despawnByTarget = new Map<string, number>()
  for (const n of rawEvents.filter(e => e.type === 'SUMMON_DESPAWNED')) despawnByTarget.set(String(n.targetId), (despawnByTarget.get(String(n.targetId)) ?? 0) + 1)
  const noDupDespawn = [...despawnByTarget.values()].every(n => n <= 1)
  const summonFx = (enemy: string, id: string) =>
    (enemyBehavior(enemy)?.abilities.find(a => a.id === id)?.effects ?? [])
      .filter((e): e is Extract<typeof e, { op: 'summon' }> => e.op === 'summon')
  const ltFx = summonFx('Silvermane Lieutenant', 'lt_reinforcement')[0]
  const gepFx = summonFx('Gepard', 'gepard_siege')[0]
  const gryFx = summonFx('Noontide Gryphon', 'gryphon_dawn')[0]
  const rawNamesOk = ltFx?.names.includes('Silvermane Soldier') === true && ltFx?.names.includes('Silvermane Gunner') === true &&
    gepFx?.names.includes('Silvermane Gunner') === true && gepFx?.names.includes('Silvermane Cannoneer') === true &&
    !gepFx?.names.includes('Silvermane Sniper')
  const rawCountOk = gryFx?.names.join(',') === 'Meteoric Eagle' && gryFx?.count === 3

  return [
    raw('raw summon tables: Lieutenant/Gepard names and Noontide count match descriptions',
      rawNamesOk && rawCountOk, `lt=${JSON.stringify(ltFx?.names)} gep=${JSON.stringify(gepFx?.names)} gry=${JSON.stringify(gryFx?.names)}x${gryFx?.count ?? '?'}`),
    raw('Cocolia Omen of Everlasting Freeze summons Ice Edges', summons.length >= 2, `${summons.length} summons`),
    raw('summoned enemies join the enemy roster', minions.length >= 2, minions.map(m => m.name).join(', ')),
    raw('summon carries owner attribution', ownerOk, summons.map(n => String(n.payload?.ownerId ?? '?')).join(',')),
    raw('summoned units act on the timeline', minionActs.length > 0, `${minionActs.length} actions`),
    raw('each enemy summon emits one complete SUMMON_CREATED with SPD/AV/hp payload',
      oneEventEach && payloadOk, JSON.stringify(rawCreated.map(n => [n.targetId, n.payload?.kind, n.payload?.spd, n.payload?.av, n.payload?.hp]))),
    raw('enemy summons do not emit duplicate SUMMON_DESPAWNED per id', noDupDespawn,
      JSON.stringify([...despawnByTarget.entries()])),
  ] as Case[]
}
