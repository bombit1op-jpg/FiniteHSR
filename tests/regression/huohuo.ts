/**
 * C09 huohuo — per hsr-data/characters.json:
 *   1121701 Basic scales off Huohuo's MAX HP (not ATK), 4 hits.
 *   1121702 Skill dispels 1 debuff from the designated ally.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string; scaleStat?: string } }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'huohuo', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C09 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hh = sim.roster.find(u => u.kitId === 'huohuo')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('huohuo')!
  const cases: Case[] = []

  // Basic is HP-scaled (scaleStat 'hp'), never ATK
  const mark = sim.logger.events.length
  kit.perform(sim, hh, { kind: 'basic' }, sim.rt(hh))
  const hwaa = (sim.logger.events as Ev[]).slice(mark).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Hwaa!')
  cases.push(t.eq('Basic Hwaa! scales off Max HP (scaleStat hp)', hwaa?.payload?.scaleStat, 'hp'))

  // Skill dispels a debuff from the (lowest-HP) ally it targets
  seele.hp = Math.floor(seele.maxHp * 0.5)
  sim.addBuff(seele, { id: 'hh_probe_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  kit.perform(sim, hh, { kind: 'skill' }, sim.rt(hh))
  cases.push(t.ok('Skill dispels a debuff from the target ally', !seele.buffs.some(b => b.id === 'hh_probe_debuff')))

  return cases
}
