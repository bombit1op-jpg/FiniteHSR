/**
 * C08 gallagher — per hsr-data/characters.json:
 *   130108 Nectar Blitz reduces the target's ATK by #2% for 2 turns (and has no weakness-ignore).
 *   130103 Ult applies Besotted and enhances the next Basic into Nectar Blitz (A4 Organic Yeast adv).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type BuffLike = { id: string; turns?: number; mods: Array<{ stat: string; value: number }> }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'gallagher', energyStartFrac: 1, stats: { hp: 12000, atk: 1500, def: 800, spd: 110 } }],
    enemy: { name: 'C08 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const gal = sim.roster.find(u => u.kitId === 'gallagher')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('gallagher')!
  const cases: Case[] = []

  gal.energy = gal.maxEnergy
  kit.perform(sim, gal, { kind: 'ult' }, sim.rt(gal))

  cases.push(t.ok('Ult applies Besotted', foe.buffs.some(b => (b as BuffLike).id === 'besotted')))
  cases.push(t.ok('A4 Organic Yeast queues a 100% action advance (not an extra turn)',
    ((sim.rt(gal).pendingAdvancePct as number) ?? 0) === 1, `pending=${sim.rt(gal).pendingAdvancePct}`))

  // The advanced turn then resolves the enhanced Basic (Nectar Blitz).
  sim.newAttack()
  kit.perform(sim, gal, { kind: 'basic' }, sim.rt(gal))
  const atkDown = (foe.buffs as BuffLike[]).find(b => b.id === 'gallagher_nectar_atk')
  const atkVal = atkDown?.mods.find(m => m.stat === 'atkPct')?.value
  cases.push(t.ok('Nectar Blitz reduces the target ATK (atkPct < 0)', (atkVal ?? 0) < 0, `${atkVal}`))
  cases.push(t.eq('Nectar Blitz ATK-down lasts 2 turns', atkDown?.turns, 2))

  return cases
}
