/**
 * Phainon Coreflame sources — raw 140804 "When Phainon is targeted by an ability from any
 * other target, gains 1 Coreflame", plus A2's teammate Energy-Regeneration clause.
 * Single-target ally abilities count (Cerydra Skill/Technique, DHPT Skill/Technique);
 * team-wide buffs do not; flat trace Energy Regeneration does.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const team = () => prepareBattle({
  team: [
    { kitId: 'phainon', stats: { hp: 9000, atk: 2000, def: 700, spd: 100 } },
    { kitId: 'cerydra', stats: { hp: 9000, atk: 1200, def: 700, spd: 110 } },
    { kitId: 'danhengperman', stats: { hp: 9000, atk: 800, def: 1200, spd: 100 } },
  ],
  enemy: { name: 'Coreflame Foe', count: 1, hp: 20_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
  cycles: 1, seed: 7, log: { debug: 5 },
})

export default (): Case[] => {
  const cases: Case[] = []

  // ---- Cerydra Skill + Technique: single-target Merit ----
  {
    const sim = team()
    sim.initBattle()
    const ph = sim.roster.find(u => u.kitId === 'phainon')!
    const cy = sim.roster.find(u => u.kitId === 'cerydra')!
    const kit = sim.kits.get('cerydra')!
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(cy)
    kit.technique!.apply(sim, cy, sim.rt(cy))
    cases.push(t.eq('Cerydra Technique targeting Phainon grants +1 Coreflame', sim.rt(ph).coreflame, 1))
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(cy)
    kit.perform(sim, cy, { kind: 'skill', targetId: ph.id }, sim.rt(cy))
    cases.push(t.eq('Cerydra Skill targeting Phainon grants +1 Coreflame', sim.rt(ph).coreflame, 1))
  }

  // ---- DHPT Skill + Technique: single-target Bondmate designation ----
  {
    const sim = team()
    sim.initBattle()
    const ph = sim.roster.find(u => u.kitId === 'phainon')!
    const dh = sim.roster.find(u => u.kitId === 'danhengperman')!
    const kit = sim.kits.get('danhengperman')!
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(dh)
    kit.perform(sim, dh, { kind: 'skill' }, sim.rt(dh))
    cases.push(t.eq('DHPT Skill designating Phainon grants +1 Coreflame', sim.rt(ph).coreflame, 1))
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(dh)
    kit.technique!.apply(sim, dh, sim.rt(dh))
    cases.push(t.eq('DHPT Technique designating Phainon grants +1 Coreflame', sim.rt(ph).coreflame, 1))
  }

  // ---- Team-wide buff is not a single-target ability ----
  {
    const sim = team()
    sim.initBattle()
    const ph = sim.roster.find(u => u.kitId === 'phainon')!
    const cy = sim.roster.find(u => u.kitId === 'cerydra')!
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(cy)
    sim.markAlliedTarget('team')
    cases.push(t.eq('A team-wide buff does not grant Coreflame', sim.rt(ph).coreflame, 0))
  }

  // ---- Teammate flat Energy Regeneration (trace / technique / light cone) ----
  {
    const sim = team()
    sim.initBattle()
    const ph = sim.roster.find(u => u.kitId === 'phainon')!
    const cy = sim.roster.find(u => u.kitId === 'cerydra')!
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(cy)
    sim.gainEnergyFlat(ph, 10)
    cases.push(t.eq('A teammate flat Energy Regeneration grants +1 Coreflame', sim.rt(ph).coreflame, 1))
    sim.rt(ph).coreflame = 0
    sim.setCurrentActor(ph)
    sim.gainEnergyFlat(ph, 10)
    cases.push(t.eq('Phainon\'s own flat Energy Regeneration grants no Coreflame', sim.rt(ph).coreflame, 0))
  }

  return cases
}
