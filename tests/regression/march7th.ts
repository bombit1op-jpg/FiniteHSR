/**
 * C10 march7th (base, Preservation/Ice) — per hsr-data/characters.json 100102:
 *   Skill grants the target ally a Shield = #1% DEF + #4; if the ally is ≥30% HP it raises aggro.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { t, type Case } from '../suites'

type BuffLike = { id: string; shield?: number; mods: Array<{ stat: string; value: number }> }

function mk(eidolon: number) {
  const sim = prepareBattle({
    team: [
      { kitId: 'march7th', stats: { hp: 12000, atk: 1200, def: 2000, spd: 110 }, eidolon },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C10 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const march = sim.roster.find(u => u.kitId === 'march7th')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  return { sim, march, seele, rt: sim.rt(march), kit: sim.kits.get('march7th')! }
}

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
  // ---- E2: battle-start shield amount and duration ----
  {
    const { march } = mk(2)
    const sh = (march.buffs as BuffLike[]).find(b => b.id === 'march_shield')
    cases.push(t.eq('E2 battle-start shield = 24% DEF + 320', sh?.shield, Math.round(eff(march).def * 0.24 + 320)))
    cases.push(t.eq('E2 battle-start shield lasts 3 turns', (sh as { turns?: number } | undefined)?.turns, 3))
  }

  // ---- E6: shielded unit heals 4% Max HP + 106 at its own turn start ----
  {
    const { sim, march, rt, kit } = mk(6)
    sim.addBuff(march, { id: 'march_shield', name: 'March 7th, the Apex Heroine', mods: [], turns: 3, shield: 1000, provenance: { sourceKind: 'ability', abilityName: 'The Power of Cuteness', abilitySlot: 'skill' } })
    march.hp = 10_000
    kit.onTurnStart!(sim, march, rt)
    const heal = sim.logger.events.find(e => e.type === 'HEAL_APPLIED' && e.target === march.name)
    cases.push(t.near('E6 heals March at her own turn start', Number(heal?.payload.amount ?? 0), 586, 1))
  }

  // ---- E6 does not heal the E2 battle-start shield (Skill shield only) ----
  {
    const { sim, march, rt, kit } = mk(6)
    sim.removeBuff(march, 'march_shield')
    sim.addBuff(march, { id: 'march_shield', name: 'March 7th, the Apex Heroine', mods: [], turns: 3, shield: 1000 })
    march.hp = 10_000
    const before = sim.logger.events.length
    kit.onTurnStart!(sim, march, rt)
    const healed = sim.logger.events.slice(before).some(e => e.type === 'HEAL_APPLIED' && e.target === march.name)
    cases.push(t.ok('E6 does not heal an E2/non-Skill shield', !healed))
  }

  // ---- E6: shielded ally heals at their turn start (onAllyTurnStart path) ----
  {
    const { sim, seele, rt, kit } = mk(6)
    sim.addBuff(seele, { id: 'march_shield', name: 'March 7th, the Apex Heroine', mods: [], turns: 3, shield: 1000, provenance: { sourceKind: 'ability', abilityName: 'The Power of Cuteness', abilitySlot: 'skill' } })
    seele.hp = 10_000
    kit.onAllyTurnStart!(sim, seele, rt)
    const heal = sim.logger.events.find(e => e.type === 'HEAL_APPLIED' && e.target === seele.name)
    cases.push(t.near('E6 heals a shielded ally at their turn start', Number(heal?.payload.amount ?? 0), 586, 1))
  }

  // ---- E4: +1 counter per turn and 30% DEF flat damage ----
  for (const eid of [3, 4] as const) {
    const { sim, march, seele, rt, kit } = mk(eid)
    sim.addBuff(seele, { id: 'march_shield', name: 'March 7th, the Apex Heroine', mods: [], turns: 3, shield: 1000 })
    kit.onTurnStart!(sim, march, rt)
    const foe = sim.roster.find(u => u.side === 'enemy')!
    const mark = sim.logger.events.length
    for (let i = 0; i < 4; i++) kit.onAllyHit!(sim, foe, seele, 100, rt)
    const counters = sim.logger.events
      .slice(mark)
      .filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Girl Power (Counter)')
    const want = eid >= 4 ? 3 : 2
    cases.push(t.eq(`E${eid} allows ${want} counters per turn`, counters.length, want))
    const flat = Number((counters[0]?.payload as { breakdown?: { flat?: number } } | undefined)?.breakdown?.flat ?? 0)
    cases.push(t.ok(`E${eid} counter ${eid >= 4 ? 'gains 30% DEF flat damage' : 'has no flat bonus'}`, eid >= 4 ? flat > 0 : flat === 0, `flat=${flat}`))
  }

  // ---- A2 Purify: Skill dispels 1 debuff from the shielded ally ----
  {
    const { sim, march, seele, rt, kit } = mk(0)
    sim.addBuff(march, { id: 'march_shield', name: 'March 7th, the Apex Heroine', mods: [], turns: 3, shield: 1000 })
    sim.addBuff(seele, { id: 'test_debuff', name: 'Test Debuff', mods: [], turns: 2, debuff: true })
    const had = sim.hasBuff(seele, 'test_debuff')
    kit.perform(sim, march, { kind: 'skill' }, rt)
    cases.push(t.ok('A2 Purify dispels a debuff from the shielded ally', had && !sim.hasBuff(seele, 'test_debuff')))
  }

  // ---- Skill aggro gate: no aggro below 30% HP ----
  {
    const { sim, march, seele, rt, kit } = mk(0)
    sim.addBuff(march, { id: 'march_shield', name: 'March 7th, the Apex Heroine', mods: [], turns: 3, shield: 1000 })
    seele.hp = Math.floor(seele.maxHp * 0.2)
    kit.perform(sim, march, { kind: 'skill' }, rt)
    const sh = (seele.buffs as BuffLike[]).find(b => b.id === 'march_shield')
    cases.push(t.ok('Shield below 30% HP does not add aggro', !sh?.mods.some(m => m.stat === 'aggro')))
  }

  // ---- Talent counter triggers on any shield, not only March's Skill shield ----
  {
    const { sim, march, seele, rt, kit } = mk(0)
    sim.addBuff(seele, { id: 'test_shield', name: 'Test Shield', mods: [], turns: 2, shield: 500 })
    kit.onTurnStart!(sim, march, rt)
    const foe = sim.roster.find(u => u.side === 'enemy')!
    const mark = sim.logger.events.length
    kit.onAllyHit!(sim, foe, seele, 100, rt)
    const countered = sim.logger.events.slice(mark).some(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Girl Power (Counter)')
    cases.push(t.ok('Talent counters when the ally is shielded by any source', countered))
  }

  return cases
}
