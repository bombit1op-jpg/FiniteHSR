/**
 * Variant-specific enemy mechanics supplied by the raw guides:
 *  - Automaton Grizzly (Complete): Firepower Refactor recovery countdown + stacking DMG.
 *  - Stormbringer (Bug): Willing Wind summons 4 Windspawn (normal Stormbringer has no summon).
 *  - Automaton Direwolf (Aether Spirit Enemy): Pressure stacks raise ATK/SPD; Combat Speed-Up +3.
 *  - Grizzly-summoned Spiders start in Timed Module and cannot use Ram.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

const make = (name: string): { sim: ReturnType<typeof prepareBattle>; actor: any } => {
  const sim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name, count: 1, hp: 2_000_000, spd: 120, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 400 },
    cycles: 3, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  return { sim, actor: sim.roster.find(u => u.side === 'enemy')! }
}

export default (): Case[] => {
  const cases: Case[] = []

  // ---- Grizzly (Complete): lethal -> Firepower Recovery -> revive + buff -------------------
  {
    const { sim, actor } = make('Automaton Grizzly (Complete)')
    const ally = sim.roster.find(u => u.side === 'ally' && !u.dead)!
    sim.kill(ally, actor)
    const timer = sim.roster.find(u => u.kind === 'timer' && u.name === 'Firepower Recovery')
    if (timer) sim.takeTurn(timer)
    const recoveryBuff = actor.buffs.find((b: any) => b.id === 'grizzly_firepower')
    cases.push(raw('Grizzly (Complete) enters Firepower Recovery instead of staying dead',
      !!timer && !actor.dead && actor.hp > 0,
      `timer=${!!timer} dead=${actor.dead} hp=${actor.hp}`))
    cases.push(raw('Firepower Refactor grants the stacking DMG buff on return',
      !!recoveryBuff && (recoveryBuff.mods[0]?.value ?? 0) > 0,
      JSON.stringify(recoveryBuff?.mods)))
    // normal Grizzly must NOT revive
    const normal = make('Automaton Grizzly')
    normal.sim.kill(normal.sim.roster.find(u => u.side === 'ally' && !u.dead)!, normal.actor)
    cases.push(raw('normal Automaton Grizzly has no Firepower Refactor',
      normal.actor.dead && !normal.sim.roster.some(u => u.kind === 'timer' && u.name === 'Firepower Recovery'),
      `dead=${normal.actor.dead}`))
  }

  // ---- Stormbringer (Bug): Willing Wind summons 4 Windspawn --------------------------------
  {
    const bug = make('Stormbringer (Bug)')
    const err = enemyBehavior('Stormbringer (Bug)')!
    executeEnemyAbility(bug.sim, bug.actor, err.abilities.find(a => a.id === 'storm_bug_willing')!, [])
    const spawns = bug.sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Windspawn'))
    cases.push(raw('Stormbringer (Bug) Willing Wind summons 4 Windspawn',
      bug.actor.buffs.some((b: any) => b.id === 'storm_bug') && spawns.length === 4, `spawns=${spawns.length}`))
  }

  // ---- Direwolf (Aether Spirit): inherits base kit and executes without throw ---------------
  {
    const aether = make('Automaton Direwolf (Aether Spirit Enemy)')
    const beh = enemyBehavior('Automaton Direwolf (Aether Spirit Enemy)')!
    const ids = beh.abilities.map(a => a.id)
    const dis = beh.abilities.find(a => a.id === 'direwolf_disintegration')!
    executeEnemyAbility(aether.sim, aether.actor, dis, [aether.sim.allies('ally')[0]!])
    const hit = aether.sim.logger.events.some((e: any) => e.type === 'HIT_START' && e.sourceId === aether.actor.id)
    cases.push(raw('Aether Direwolf inherits base kit and can execute Disintegration Order',
      ids.includes('direwolf_disintegration') && hit, `ids=${ids.join(',')} hit=${hit}`))
  }

  // ---- Grizzly spiders: Timed Module armed, Ram unavailable --------------------------------
  {
    const { sim, actor } = make('Automaton Grizzly')
    executeEnemyAbility(sim, actor, enemyBehavior('Automaton Grizzly')!.abilities.find(a => a.id === 'grizzly_detonation')!, [])
    const spiders = sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Automaton Spider'))
    const armed = spiders.filter(u => u.buffs.some((b: any) => b.id === 'spider_timed')).length
    const ram = enemyBehavior('Automaton Spider')!.abilities.find(a => a.id === 'spider_ram')!
    cases.push(raw('summoned Spiders are armed with Timed Module',
      spiders.length === 2 && armed === 2, `spiders=${spiders.length} armed=${armed}`))
    cases.push(raw('Ram is gated off while Timed Module is active', ram.require?.noBuff === 'spider_timed', JSON.stringify(ram.require)))
  }

  return cases
}
