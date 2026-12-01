/**
 * C10 march7th (base, Preservation/Ice) — per hsr-data/characters.json 100102:
 *   Skill grants the target ally a Shield = #1% DEF + #4; if the ally is ≥30% HP it raises aggro.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type BuffLike = { id: string; shield?: number; mods: Array<{ stat: string; value: number }> }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'march7th', stats: { hp: 12000, atk: 1200, def: 2000, spd: 110 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C10 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const march = sim.roster.find(u => u.kitId === 'march7th')!
  sim.kits.get('march7th')!.perform(sim, march, { kind: 'skill' }, sim.rt(march))

  const shielded = sim.allies('ally').filter(a => a.kind === 'char' && (a.buffs as BuffLike[]).some(b => b.id === 'march_shield'))
  const sh = (shielded[0]?.buffs as BuffLike[] | undefined)?.find(b => b.id === 'march_shield')
  const cases: Case[] = [
    t.ok('Skill grants a Shield to an ally', shielded.length >= 1 && (sh?.shield ?? 0) > 0, `shield=${sh?.shield}`),
  ]
  // A high-HP target also gets the aggro modifier
  const aggro = (shielded[0]?.buffs as BuffLike[] | undefined)?.find(b => b.id === 'march_shield')?.mods.find(m => m.stat === 'aggro')
  cases.push(t.ok('Shield on a ≥30% HP ally raises aggro', (aggro?.value ?? 0) > 0, `${aggro?.value}`))
  return cases
}
