/**
 * Tutorial "Moon Rage" / Howling Casket "Lupitoxin Synthesis" and Hoolay "Decimation of Roaring
 * Storms": Terror Grip is a delayed control — the first owner turn passes, the second is consumed
 * by Terrified, and attacking the caster once before then dispels it. Howling Casket's "Moon Rage
 * Mimicry" enters the shared Moon Rage state with the raw 60-SPD countdown.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

const casketBattle = (team: { kitId: string; energyStartFrac?: number }[] = [
  { kitId: 'gepard', energyStartFrac: 1 },
  { kitId: 'natasha', energyStartFrac: 1 },
]) => {
  const sim = prepareBattle({
    team,
    enemy: { name: 'Howling Casket', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 300 },
    cycles: 3, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const casket = sim.roster.find(u => u.side === 'enemy' && u.name === 'Howling Casket')!
  const behavior = enemyBehavior('Howling Casket')!
  behavior.passive!.onSpawn?.(sim, casket)
  const lupitoxin = behavior.abilities.find(a => a.id === 'casket_lupitoxin')!
  sim.rng = () => 0
  executeEnemyAbility(sim, casket, lupitoxin, sim.allies('ally'))
  return { sim, casket, behavior }
}

export default (): Case[] => {
  const applied = casketBattle()
  const gripOn = applied.sim.allies('ally').filter(u => u.buffs.some(b => b.id === 'terror_grip'))
  const gripBuff = applied.sim.allies('ally')[0]!.buffs.find(b => b.id === 'terror_grip')

  // Dispelled by attacking the caster once before the second turn.
  const dispelledBattle = casketBattle()
  const dispelHero = dispelledBattle.sim.allies('ally')[0]!
  dispelledBattle.sim.hit(dispelHero, dispelledBattle.casket, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'Terror Grip dispel probe' })
  const gripAfterHit = dispelHero.buffs.some(b => b.id === 'terror_grip')
  const dispelledEvent = dispelledBattle.sim.logLines.some(l => l.includes('Terror Grip dispelled by attacking'))

  // Not dispelled → the second owner turn is skipped by Terrified. Bronya's Skill is a buff, so
  // she never attacks the caster (Natasha's Soothe trace would cleanse the grip instead).
  const scareBattle = casketBattle([{ kitId: 'bronya' }, { kitId: 'gepard', energyStartFrac: 1 }])
  const scared = scareBattle.sim.allies('ally')[0]!
  scareBattle.sim.takeTurn(scared)
  const firstTurnNormal = !scared.buffs.some(b => b.id === 'terrified') && scared.buffs.some(b => b.id === 'terror_grip')
  const lineMark = scareBattle.sim.logLines.length
  scareBattle.sim.takeTurn(scared)
  const newLines = scareBattle.sim.logLines.slice(lineMark).join('\n')
  const skipped = newLines.includes('cannot act (Terrified)')
  const gripConsumed = !scared.buffs.some(b => b.id === 'terror_grip')

  // Moon Rage Mimicry enters the shared state and adds the 60-SPD action-order countdown.
  const mimicBattle = casketBattle()
  const mimicry = mimicBattle.behavior.abilities.find(a => a.id === 'casket_mimicry')!
  executeEnemyAbility(mimicBattle.sim, mimicBattle.casket, mimicry, [])
  mimicBattle.behavior.passive!.onAfterAttack?.(mimicBattle.sim, mimicBattle.casket, [], mimicry)
  const raging = mimicBattle.casket.buffs.some(b => b.id === 'moonRage')
  const timer = mimicBattle.sim.roster.find(u => u.kind === 'timer' && u.name === 'Moon Rage')

  // Hoolay (Complete) resolves to its own authored kit: Terror Grip on Decimation + stacking DMG.
  const hoolaySim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'Borisin Warhead: Hoolay (Complete)', count: 1, hp: 2_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Lightning'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  hoolaySim.initBattle()
  const hoolay = hoolaySim.roster.find(u => u.side === 'enemy')!
  const hoolayBehavior = enemyBehavior('Borisin Warhead: Hoolay (Complete)')!
  const decimation = hoolayBehavior.abilities.find(a => a.id === 'hoolay_c_decimation')!
  for (let i = 0; i < 2; i++) {
    hoolaySim.rng = () => 0
    executeEnemyAbility(hoolaySim, hoolay, decimation, hoolaySim.allies('ally'))
    hoolayBehavior.passive!.onAfterAttack?.(hoolaySim, hoolay, hoolaySim.allies('ally'), decimation)
  }
  const hoolayGrip = hoolaySim.allies('ally').every(u => u.buffs.some(b => b.id === 'terror_grip'))
  const crimson = hoolay.buffs.find(b => b.id === 'hoolay_crimson_moon')?.stacks ?? 0

  return [
    raw('Lupitoxin Synthesis applies Terror Grip to every living ally', gripOn.length === applied.sim.allies('ally').length && gripOn.length === 2, `grip=${gripOn.length}`),
    raw('Terror Grip is a debuff sourced from the caster', gripBuff?.debuff === true && gripBuff?.sourceId === applied.casket.id, `debuff=${gripBuff?.debuff} source=${gripBuff?.sourceId}`),
    raw('attacking the caster once dispels Terror Grip', !gripAfterHit && dispelledEvent, `afterHit=${gripAfterHit} event=${dispelledEvent}`),
    raw('the first owner turn is not Terrified', firstTurnNormal, `normal=${firstTurnNormal}`),
    raw('the second owner turn is skipped by Terrified', skipped, `skipped=${skipped}`),
    raw('Terror Grip is consumed when it becomes Terrified', gripConsumed, `consumed=${gripConsumed}`),
    raw('Moon Rage Mimicry enters Moon Rage', raging, `raging=${raging}`),
    raw('Moon Rage countdown uses the raw 60 SPD', timer?.base.spd === 60, `spd=${timer?.base.spd}`),
    raw('Hoolay (Complete) Decimation applies Terror Grip to the whole team', hoolayGrip, `grip=${hoolayGrip}`),
    raw("Crimson Moon's Might stacks +5% DMG per Decimation", crimson === 2, `stacks=${crimson}`),
  ]
}
