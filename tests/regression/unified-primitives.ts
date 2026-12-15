/**
 * Shared engine primitives added by the kit unification pass:
 *  - applyOrRefreshDot merges a same-kind DoT instead of stacking duplicate statuses;
 *  - per-attack target gates/state reset when the attack sequence advances;
 *  - dispelAll / dispelAllies route cleanses through the single dispel path;
 *  - loseHp applies typed HP loss and broadcasts onAllyHpLoss once.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'pela', stats: { hp: 1000, atk: 1000, def: 500, spd: 100 } }],
    enemy: { name: 'Probe', count: 1, hp: 100_000, spd: 90, level: 80, toughness: 30, weaknesses: ['Ice'], atk: 0 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hero = sim.roster.find(u => u.kitId === 'pela')!
  const foe = sim.livingEnemiesOf(hero)[0]!
  const out: Case[] = []

  sim.applyOrRefreshDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: hero })
  sim.applyOrRefreshDot(foe, { kind: 'Burn', elem: 'Fire', turns: 3, baseDmg: 150, sourceUnit: hero })
  const burns = foe.dots.filter(d => d.kind === 'Burn')
  out.push(t.ok('applyOrRefreshDot merges same-kind DoT (max base/turns, new source)',
    burns.length === 1 && burns[0]?.baseDmg === 150 && burns[0]?.turns === 3 && burns[0]?.sourceUnit === hero,
    `count=${burns.length} base=${burns[0]?.baseDmg} turns=${burns[0]?.turns}`))

  const first = sim.oncePerAttackTarget('probe:target', foe.id)
  const repeated = sim.oncePerAttackTarget('probe:target', foe.id)
  sim.attackSeq = sim.attackSeq + 1
  const nextAttack = sim.oncePerAttackTarget('probe:target', foe.id)
  out.push(t.ok('oncePerAttackTarget resets on the next attack sequence',
    first && !repeated && nextAttack, `${first}/${repeated}/${nextAttack}`))

  sim.addBuff(hero, { id: 'probe_d1', name: 'Probe D1', mods: [], turns: 2, debuff: true })
  sim.addBuff(hero, { id: 'probe_d2', name: 'Probe D2', mods: [], turns: 2, debuff: true })
  const one = sim.dispelAllies(hero, 1)
  const rest = sim.dispelAll(hero, hero)
  out.push(t.ok('dispelAllies/dispelAll remove the requested number of debuffs',
    one === 1 && rest === 1 && hero.buffs.every(b => !b.debuff), `one=${one} rest=${rest}`))

  hero.hp = 800
  const lost = sim.loseHp(hero, 300, 'cost')
  out.push(t.ok('loseHp applies bounded HP loss and returns the actual amount',
    lost === 300 && hero.hp === 500, `lost=${lost} hp=${hero.hp}`))
  return out
}
