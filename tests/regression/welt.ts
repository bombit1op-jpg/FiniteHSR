/**
 * C13 welt — 1100403 Ult applies Weightless (Talent DEF-#2 40% / SPD-#3 5%) and Imprison (delay+SPD↓);
 * E4 adds All-Type RES -30% to Weightless enemies.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type BuffLike = { id: string; mods: Array<{ stat: string; value: number }> }
const mod = (u: { buffs: unknown[] }, id: string, stat: string): number | undefined =>
  (u.buffs as BuffLike[]).find(b => b.id === id)?.mods.find(m => m.stat === stat)?.value

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'welt', energyStartFrac: 1, eidolon: 4, stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
    enemy: { name: 'C13 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const w = sim.roster.find(u => u.kitId === 'welt')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('welt')!
  w.energy = w.maxEnergy
  kit.perform(sim, w, { kind: 'ult' }, sim.rt(w))

  const talent = prepareBattle({
    team: [{ kitId: 'welt', stats: { hp: 12000, atk: 2200, def: 800, spd: 102 } }],
    enemy: { name: 'C13 Slowed', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  talent.initBattle()
  const w2 = talent.roster.find(u => u.kitId === 'welt')!
  const foe2 = talent.roster.find(u => u.side === 'enemy')!
  talent.addBuff(foe2, { id: 'test_slow', name: 'Test Slow', mods: [{ stat: 'spdDown', value: 0.1 }], turns: 2, debuff: true })
  talent.kits.get('welt')!.perform!(talent, w2, { kind: 'skill' }, talent.rt(w2))
  const talentHits = (talent.logger.events as Array<{ type: string; source?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.source === 'Welt' && e.payload?.label === 'Time Distortion').length

  return [
    t.eq('Ult applies Weightless DEF reduction (Talent 40%)', mod(foe, 'welt_weightless', 'defRed'), 0.40),
    t.eq('Ult applies Weightless SPD reduction (Talent 5%)', mod(foe, 'welt_weightless', 'spdDown'), 0.05),
    t.eq('E4: Weightless enemies also get All-Type RES -30%', mod(foe, 'welt_weightless', 'resAll'), -0.30),
    t.ok('Ult applies Imprison SPD↓', foe.buffs.some(b => (b as BuffLike).id === 'welt_imprison')),
    t.eq('Talent fires on every Skill hit against a Slowed target', talentHits, 5),
  ]
}
