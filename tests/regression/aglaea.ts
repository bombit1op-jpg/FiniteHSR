/**
 * C64 aglaea — Ultimate "Dance, Destined Weaveress" summons Garmentmaker, enters Supreme Stance,
 * and (canon) Garmentmaker is immune to Crowd Control debuffs. Also pins the two raw-vs-engine
 * corrections from the reaudit:
 *  - Bonus Ability "Last Thread of Fate" (A4, NOT an Eidolon) retains 1 GM SPD stack even at E0.
 *  - "The Myopic's Doom" is applied once: GM ATK mirrors Aglaea's total ATK (no double-count of
 *    the flat ATK buff that GM carries itself).
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { enemyDefenseOf } from '../../src/core/enemy/defense'
import { aggregateCombatActions, collectSnapshots } from '@/entities/combat-log'
import { t, type Case } from '../suites'

const setup = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'aglaea', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 }, eidolon }],
    enemy: { name: 'C64 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ag = sim.roster.find(u => u.kitId === 'aglaea')!
  ag.energy = ag.maxEnergy
  sim.kits.get('aglaea')!.perform(sim, ag, { kind: 'ult' }, sim.rt(ag))
  const gm = sim.roster.find(u => u.name === 'Garmentmaker')
  return { sim, ag, gm }
}

export default (): Case[] => {
  const { sim, ag, gm } = setup()

  // Last Thread of Fate is a Bonus Ability (A4), so it is active at every Eidolon rank,
  // including E0. The countdown teardown keeps at most one memosprite SPD stack.
  const e0 = setup(0)
  e0.sim.rt(e0.ag).supStacks = 6
  e0.sim.kits.get('aglaea')!.onCcEnd!(e0.sim, e0.ag, e0.sim.rt(e0.ag))

  // After the Ultimate's immediate Joint ATK, both share one Myopic term: GM ATK == Aglaea ATK.
  const atkGap = gm ? Math.abs(eff(gm).atk - eff(ag).atk) : Number.POSITIVE_INFINITY

  const actions = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const joint = actions.find(a => (a.sourceIds?.length ?? 0) > 1)
  const seamHits = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && (e.payload as any).label === 'Seam Stitch')

  // E1 and E4 are per attack, not per hit: one Joint ATK must not multiply them by its hits.
  const e1 = setup(1)
  e1.ag.energy = 0
  e1.sim.kits.get('aglaea')!.perform(e1.sim, e1.ag, { kind: 'basic', targetId: e1.sim.livingEnemiesOf(e1.ag)[0].id }, e1.sim.rt(e1.ag))
  const e4 = setup(4)
  const e4Stacks = e4.sim.rt(e4.ag).supStacks

  // GM can die from enemy damage: Supreme must end immediately, countdown must disappear.
  const death = setup()
  death.sim.rt(death.ag).supStacks = 5
  const killer = death.sim.livingEnemiesOf(death.ag)[0]
  death.sim.kill(killer, death.gm!)
  const deathCountdown = death.sim.find(`gmcd_${death.ag.id}`)

  // Garmentmaker's own turn is a Summon-turn Skill, not a Follow-Up Attack: one card, no FUA tag.
  const gmStart = sim.logger.events.length
  sim.actionContext.turnStart(gm!.name, 'ability', { kind: gm!.kind }, gm!.id)
  sim.kits.get('aglaea')!.onSummonTurn!(sim, gm!, ag, sim.rt(ag))
  sim.actionContext.turnEnd(gm!.name, 'ability', gm!.id)
  const gmActs = aggregateCombatActions(sim.logger.events.slice(gmStart), sim, [])
  const thorned = gmActs.filter(a => a.events.some(e => String((e.payload as Record<string, unknown> | undefined)?.label ?? '').startsWith('Thorned Snare')))

  // Joint ATK: if Aglaea's part kills the primary, Garmentmaker's part must still land.
  const dying = prepareBattle({
    team: [{ kitId: 'aglaea', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 }, energyStartFrac: 1 }],
    enemy: { name: 'Joint Low', count: 1, hp: 3000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 10 },
    enemyWaves: [[
      { name: 'Joint Low', count: 1, hp: 3000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 10 },
      { name: 'Joint High', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 10 },
    ]],
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  dying.initBattle()
  const dAg = dying.roster.find(u => u.kitId === 'aglaea')!
  const dKit = dying.kits.get('aglaea')!
  dKit.perform(dying, dAg, { kind: 'skill' }, dying.rt(dAg)) // summon Garmentmaker
  const dGm = dying.roster.find(u => u.name === 'Garmentmaker')!
  const [low, high] = dying.roster.filter(u => u.side === 'enemy' && !u.dead)
  dying.rt(dAg).supreme = true
  low.hp = 1
  const dMark = dying.logger.events.length
  dKit.perform(dying, dAg, { kind: 'basic', targetId: low.id }, dying.rt(dAg))
  const gmHits = dying.logger.events.slice(dMark).filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === dGm.id)

  return [
    t.ok('Ultimate summons Garmentmaker', !!gm),
    t.eq('Ultimate enters Supreme Stance', sim.rt(ag).supreme, true),
    t.eq('Garmentmaker is Crowd Control immune', !!gm && enemyDefenseOf(gm).defense.controlImmune === true, true),
    t.eq('Last Thread of Fate retains 1 GM SPD stack at E0 (bonus ability)', e0.sim.rt(e0.ag).supStacks, 1),
    t.near('Myopic not double-counted: GM ATK mirrors Aglaea ATK', atkGap, 0, 0.5),
    t.ok('Joint ATK reports both attackers (Aglaea + Garmentmaker)',
      !!joint && !!gm && joint.sourceIds!.includes(ag.id) && joint.sourceIds!.includes(gm.id),
      joint?.sourceIds?.join(',') ?? 'no multi-source action'),
    t.eq('Supreme enhanced Basic is labeled Slash by a Thousandfold Kiss', joint?.abilityName, 'Slash by a Thousandfold Kiss'),
    t.eq('Supreme decide labels the enhanced Basic', sim.kits.get('aglaea')!.decide(sim, ag, sim.rt(ag)).abilityName, 'Slash by a Thousandfold Kiss'),
    t.ok('Thorned Snare is one Skill action, not a FUA/bonus action',
      thorned.length === 1 && thorned[0].tags.includes('attack') && !thorned[0].tags.includes('bonusAttack'),
      thorned.map(a => `${a.category}:${a.tags.join(',')}`).join(' | ') || 'no Thorned action'),
    t.ok('Joint ATK: Garmentmaker retargets when Aglaea kills the primary',
      gmHits.length > 0 && gmHits.every(e => e.targetId === high.id),
      `gm=${dGm.hp}/${dGm.maxHp} dead=${dGm.dead} lowDead=${low.dead} highHp=${high.hp} hits=${gmHits.length}`),
    t.eq('Seam Stitch Additional DMG fires once per attack, not per hit', seamHits.length, 1),
    t.eq('E1 regenerates 20 Energy per attacker attack, not per hit', e1.ag.energy, 60),
    t.eq('E4 grants one GM SPD stack per Aglaea attack (plus GM\'s own stack)', e4Stacks, 2),
    t.ok('Garmentmaker death ends Supreme and clears the countdown',
      death.sim.rt(death.ag).supreme === false && !deathCountdown && (death.sim.rt(death.ag).supStacks as number) <= 1,
      `supreme=${death.sim.rt(death.ag).supreme} cd=${!!deathCountdown} stacks=${death.sim.rt(death.ag).supStacks}`),
  ]
}
