/**
 * Tutorial "Glory": Skill/Ultimate use adds Glory stacks; each stack buffs the holder; attacking
 * consumes Titanic Corpus stacks equal to the attacker's Glory. The Ravaged Unconquerable variant
 * gains Glory per Skill Point spent.
 */
import '../../src/core/battle'
import '../../src/core/enemy'
import { prepareBattle } from '../../src/core/battle'
import { gainGlory, gloryStacks } from '../../src/core/combat/Glory'
import { TITANIC_CORPUS } from '../../src/core/enemy/passive'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'bronya' }, { kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'Savage God, Mad King, Incarnation of Strife', count: 1, hp: 3_000_000, spd: 100, level: 80, toughness: 240, weaknesses: ['Imaginary'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const boss = sim.roster.find(u => u.side === 'enemy')!
  const bronya = sim.allies('ally').find(u => u.kitId === 'bronya')!
  const initial = gloryStacks(bronya)
  const corpus = boss.buffs.find(b => b.id === TITANIC_CORPUS)
  const corpusStart = corpus?.stacks ?? 0

  sim.performAbility(sim.kits.get('bronya')!, bronya, { kind: 'skill' }, sim.rt(bronya))
  const afterSkill = gloryStacks(bronya)

  gainGlory(sim, bronya, 2)
  const stacked = gloryStacks(bronya)
  const beforeHit = boss.buffs.find(b => b.id === TITANIC_CORPUS)?.stacks ?? 0
  sim.hit(bronya, boss, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'Corpus probe' })
  const afterHit = boss.buffs.find(b => b.id === TITANIC_CORPUS)?.stacks ?? 0
  const dropped = beforeHit - afterHit

  // Enough Glory destroys the Corpus in one attack and deals its shatter damage.
  gainGlory(sim, bronya, 20)
  const hpBefore = boss.hp
  sim.newAttack()
  sim.hit(bronya, boss, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'Corpus break' })
  const corpusGone = !boss.buffs.some(b => b.id === TITANIC_CORPUS)
  const shatter = hpBefore - boss.hp > 0

  const ravaged = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'The Ravaged Unconquerable', count: 1, hp: 3_000_000, spd: 100, level: 80, toughness: 240, weaknesses: ['Imaginary'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  ravaged.initBattle()
  const hero = ravaged.allies('ally')[0]!
  const startStacks = gloryStacks(hero)
  ravaged.spendSp(2)
  const spStacks = gloryStacks(hero)
  const critMod = hero.buffs.find(b => b.name === 'Glory')?.mods.find(m => m.stat === 'critDmg')?.value

  return [
    raw('Calamity Eternal grants Glory to the player team', initial === 1, `initial=${initial}`),
    raw('Titanic Corpus replaces War Armor on the Savage God', corpusStart === 9 && !boss.buffs.some(b => b.id === 'warArmor'), `corpus=${corpusStart}`),
    raw('using a Skill adds one Glory stack', afterSkill === initial + 1, `stack=${afterSkill}`),
    raw('attacking removes Corpus stacks equal to Glory', dropped === stacked, `dropped=${dropped} glory=${stacked}`),
    raw('0 Corpus stacks removes the state and shatters', corpusGone && shatter, `gone=${corpusGone} shatter=${shatter}`),
    raw('The Ravaged Unconquerable gains Glory per Skill Point spent', spStacks === startStacks + 2, `stacks=${startStacks}->${spStacks}`),
    raw('The Ravaged Unconquerable Glory grants +2% CRIT DMG per stack', critMod === 0.02, `critDmg=${critMod}`),
  ]
}
