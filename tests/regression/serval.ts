/**
 * C25 serval — Talent "Galvanic Chords": after Serval attacks, she deals Lightning Additional DMG to
 * all Shocked enemies. This pins that a Basic attack on a Shocked enemy deals more total damage than
 * the same Basic on an un-Shocked enemy with the same seed (the only extra source is the Talent pop).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const basicDamage = (shock: boolean): number => {
  const sim = prepareBattle({
    team: [{ kitId: 'serval', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C25 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const s = sim.roster.find(u => u.kitId === 'serval')!
  const e = sim.livingEnemiesOf(s)[0]!
  if (shock) sim.applyDot(e, { kind: 'Shock', elem: 'Lightning', baseDmg: 100, turns: 2 } as never)
  const before = e.hp
  sim.kits.get('serval')!.perform(sim, s, { kind: 'basic' }, sim.rt(s))
  return before - e.hp
}

export default (): Case[] => {
  const plain = basicDamage(false)
  const shocked = basicDamage(true)
  return [
    t.ok('Talent: attack on a Shocked enemy deals extra Lightning DMG', shocked > plain, `${plain} vs ${shocked}`),
  ]
}
