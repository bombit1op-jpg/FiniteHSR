/**
 * Enemy summon primitive (MoC 1.0 boss batch).
 *
 * Raw: Cocolia "Omen of Everlasting Freeze" summons Ice Edges; Gepard "Siege Support" summons a
 * Silvermane Gunner/Cannoneer; Svarog "Boost Deployment" summons the Auxiliary Robot Arm Unit;
 * Bronya "Coordinated Reinforcement" summons a Soldier/Gunner; Automaton Grizzly summons Spiders.
 * The summon must join the battle roster with owner attribution and act on its own AV.
 */
import '../../src/core/battle'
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

  return [
    raw('Cocolia Omen of Everlasting Freeze summons Ice Edges', summons.length >= 2, `${summons.length} summons`),
    raw('summoned enemies join the enemy roster', minions.length >= 2, minions.map(m => m.name).join(', ')),
    raw('summon carries owner attribution', ownerOk, summons.map(n => String(n.payload?.ownerId ?? '?')).join(',')),
    raw('summoned units act on the timeline', minionActs.length > 0, `${minionActs.length} actions`),
  ] as Case[]
}
