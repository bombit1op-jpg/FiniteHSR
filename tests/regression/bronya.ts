/**
 * C04 bronya — Skill "Combat Redeployment" (110102): dispels a debuff from a single ally, grants them
 * an immediate action + a DMG buff; with no other ally Bronya targets herself (no extra action).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; target?: string; payload?: { id?: string } }

export default (): Case[] => {
  // --- dispel + buff on the chosen ally ---
  const sim = prepareBattle({
    team: [
      { kitId: 'bronya', stats: { hp: 12000, atk: 1200, def: 800, spd: 110 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C04 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('bronya')!
  sim.addBuff(seele, { id: 'probe_debuff', name: 'Probe Debuff', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  const mark = sim.logger.events.length
  kit.perform(sim, bronya, { kind: 'skill' }, sim.rt(bronya))
  const dispelled = (sim.logger.events as Ev[]).slice(mark).some(e => e.type === 'DISPELLED' && e.target === seele.name)

  const cases: Case[] = [
    t.ok('Skill dispels a debuff from the ally', !seele.buffs.some(b => b.id === 'probe_debuff') && dispelled),
    t.ok('Skill grants the ally the Combat Redeployment DMG buff', seele.buffs.some(b => b.id === 'bronya_dmg')),
  ]

  // --- solo self-cast: Buff lands on Bronya, no "act again" needed, no crash ---
  const solo = prepareBattle({
    team: [{ kitId: 'bronya', stats: { hp: 12000, atk: 1500, def: 800, spd: 110 } }],
    enemy: { name: 'C04 Solo Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  solo.initBattle()
  const b2 = solo.roster.find(u => u.kitId === 'bronya')!
  solo.addBuff(b2, { id: 'probe_self_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  solo.kits.get('bronya')!.perform(solo, b2, { kind: 'skill' }, solo.rt(b2))
  cases.push(t.ok('solo Bronya self-casts: dispels own debuff and gains the DMG buff',
    !b2.buffs.some(b => b.id === 'probe_self_debuff') && b2.buffs.some(b => b.id === 'bronya_dmg')))

  return cases
}
