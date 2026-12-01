/**
 * C24 herta — Icing trace: her Ultimate deals 20% more DMG to Frozen enemies. This pins that a
 * pre-frozen target takes more Ultimate damage than an identical unfrozen target with the same seed
 * (so the only difference is the Icing bonus, ~1.2x on the Ult hit).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const ultDamage = (freeze: boolean): number => {
  const sim = prepareBattle({
    team: [{ kitId: 'herta', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C24 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'herta')!
  const e = sim.livingEnemiesOf(h)[0]!
  if (freeze) sim.applyDot(e, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 0, sourceUnit: h } as never)
  h.energy = h.maxEnergy
  const before = e.hp
  sim.kits.get('herta')!.perform(sim, h, { kind: 'ult' }, sim.rt(h))
  return before - e.hp
}

export default (): Case[] => {
  const plain = ultDamage(false)
  const frozen = ultDamage(true)
  return [
    t.ok('Icing: Ult hits Frozen enemy harder', frozen > plain, `${plain} vs ${frozen}`),
    t.near('Icing is +20% DMG', frozen / plain, 1.2, 0.05),
  ]
}
