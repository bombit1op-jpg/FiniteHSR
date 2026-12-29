/**
 * MoC 1.0 elite mechanics restored after the first raw pass:
 *  - Imaginary Weaver: Reverberating Carol enters Defensive Position, next Carolburst is +80%.
 *  - Automaton Grizzly: Enrage Order taunts every living character.
 *  - Silvermane Cannoneer: Covering Support makes a follow-up blast after the supported ally attacks.
 */
import '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { prepareBattle } from '../../src/core/battle'
import { run, raw, all } from '../_helpers/battle'
import type { Case } from '../suites'
import type { EnemySpec } from '../../src/core/battle'

const weaver: EnemySpec = {
  name: 'Imaginary Weaver', count: 1, hp: 1_000_000, spd: 120, level: 80,
  toughness: 60, weaknesses: ['Physical', 'Lightning', 'Quantum'], atk: 300,
}
const grizzly: EnemySpec = {
  name: 'Automaton Grizzly', count: 1, hp: 1_000_000, spd: 120, level: 80,
  toughness: 120, weaknesses: ['Physical', 'Ice'], atk: 300,
}

export default (): Case[] => {
  const weaverBattle = run({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: weaver, cycles: 4, seed: 7,
  })
  const weaverActs = all(weaverBattle, 'ABILITY_USED').filter(n => n.source === 'Imaginary Weaver').map(n => String(n.payload?.abilityId ?? n.payload?.action))
  const defensive = weaverBattle.sim.buffLog.filter(b => b.name === 'Defensive Position')

  // Direct Enrage Order: the target-override map is the observable forced-target state.
  const sim = prepareBattle({
    team: [{ kitId: 'gepard' }, { kitId: 'natasha' }],
    enemy: grizzly, cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const bear = sim.roster.find(u => u.side === 'enemy')!
  const enrage = enemyBehavior('Automaton Grizzly')!.abilities.find(a => a.id === 'grizzly_enrage')!
  sim.rng = () => 0
  executeEnemyAbility(sim, bear, enrage, [])
  const taunted = sim.roster.filter(u => u.side === 'ally' && u.kind === 'char' && !u.dead)
  const overrides = taunted.filter(u => sim.targetOverrides.get(u.id)?.targetId === bear.id)

  const cannonBattle = run({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: [[
      { name: 'Silvermane Cannoneer', count: 1, hp: 300_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 250 },
      { name: 'Silvermane Soldier', count: 1, hp: 300_000, spd: 130, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 250 },
    ]],
    cycles: 4, seed: 7,
  })
  const coverHits = all(cannonBattle, 'HIT_START').filter(n => String(n.label ?? '') === 'Covering Support')

  return [
    raw('Imaginary Weaver enters Defensive Position after Reverberating Carol', defensive.length > 0, `buffs=${defensive.length}`),
    raw('the next Carolburst uses the charged ability', weaverActs.includes('weaver_carolburst_charged'), weaverActs.join(',')),
    raw('Automaton Grizzly Enrage Order taunts every living character', overrides.length === taunted.length && taunted.length > 0, `${overrides.length}/${taunted.length}`),
    raw('Silvermane Cannoneer Covering Support follows the supported ally attack', coverHits.length > 0, `${coverHits.length} hits`),
  ]
}
