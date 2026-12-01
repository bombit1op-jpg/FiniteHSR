/**
 * C07 sparkle — per hsr-data/characters.json:
 *   1130604 Talent Red Herring: max SP +2; SP spend grants Figment (DMG-taken boost).
 *   1130602 Skill Dreamdiver: ally +CRIT DMG (from Sparkle CD) + 50% advance.
 *   A6 Nocturne: all allies ATK +45%.
 * (Known deviation: Figment/Cipher are modelled as ally dmgAll rather than enemy DMG-taken vuln —
 *  damage-equivalent; converting to a real enemy debuff would cascade into other kits' debuff hooks.)
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type BuffLike = { id: string; mods: Array<{ stat: string; value: number }> }
const mod = (u: { buffs: unknown[] }, id: string, stat: string): number | undefined =>
  (u.buffs as BuffLike[]).find(b => b.id === id)?.mods.find(m => m.stat === stat)?.value

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'sparkle', stats: { hp: 12000, atk: 1200, def: 800, spd: 110, critDmg: 2.0 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C07 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const sparkle = sim.roster.find(u => u.kitId === 'sparkle')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('sparkle')!
  const cases: Case[] = []

  cases.push(t.eq('Talent Red Herring raises max SP by 2 (5 -> 7)', sim.maxSp, 7))

  // Dreamdiver: CD buff on the main DPS + A6 ATK on allies
  kit.perform(sim, sparkle, { kind: 'skill' }, sim.rt(sparkle))
  const cd = mod(seele, 'dreamdiver', 'critDmg')
  cases.push(t.ok('Skill grants Dreamdiver CRIT DMG to the ally', (cd ?? 0) > 0, `${cd}`))
  cases.push(t.eq('A6 Nocturne gives all allies ATK +45%', mod(seele, 'sparkle_a6', 'atkPct'), 0.45))

  // Figment is an ENEMY DMG-taken (vulnAll) debuff applied on SP spend
  sim.spendSp(1)
  const foe = sim.roster.find(u => u.side === 'enemy')!
  cases.push(t.ok('Spending an SP applies Figment as an enemy DMG-taken (vulnAll) debuff',
    mod(foe, 'figment', 'vulnAll') !== undefined && seele.buffs.every(b => (b as BuffLike).id !== 'figment')))

  return cases
}
