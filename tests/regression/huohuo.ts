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
      { kitId: 'aglaea', stats: { hp: 12000, atk: 2000, def: 800, spd: 110 }, energyStartFrac: 1 },
    ],
    enemy: { name: 'C09 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const hh = sim.roster.find(u => u.kitId === 'huohuo')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('huohuo')!
  const cases: Case[] = []

  cases.push(t.ok('A2 grants Divine Provision at battle start', sim.hasBuff(hh, 'divine_prov')))
  seele.hp = Math.floor(seele.maxHp * 0.5)
  const startMark = sim.logger.events.length
  sim.fireAllyTurnStart(seele)
  const startHeals = (sim.logger.events as any[]).slice(startMark).filter(e => e.type === 'HEAL_APPLIED' && e.sourceId === hh.id)
  cases.push(t.ok('Talent heals at an ally turn start with battle-start Divine Provision', startHeals.length > 0, `heals=${startHeals.length}`))

  // Raw AoE clause includes the triggering ally: if still ≤50% after the first heal, it heals again.
  seele.hp = Math.floor(seele.maxHp * 0.2)
  const aoemark = sim.logger.events.length
  sim.fireAllyTurnStart(seele)
  const seeleHeals = (sim.logger.events as any[]).slice(aoemark)
    .filter(e => e.type === 'HEAL_APPLIED' && e.sourceId === hh.id && e.targetId === seele.id)
  cases.push(t.ok('Talent ≤50% AoE also heals the triggering ally', seeleHeals.length >= 2, `heals=${seeleHeals.length}`))

  // Basic is HP-scaled (scaleStat 'hp'), never ATK
  const mark = sim.logger.events.length
  kit.perform(sim, hh, { kind: 'basic' }, sim.rt(hh))
  const hwaa = (sim.logger.events as Ev[]).slice(mark).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Banner: Stormcaller')
  cases.push(t.eq('Basic Banner: Stormcaller scales off Max HP (scaleStat hp)', hwaa?.payload?.scaleStat, 'hp'))

  // Skill dispels a debuff from the (lowest-HP) ally it targets
  seele.hp = Math.floor(seele.maxHp * 0.5)
  sim.addBuff(seele, { id: 'hh_probe_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  kit.perform(sim, hh, { kind: 'skill' }, sim.rt(hh))
  cases.push(t.ok('Skill dispels a debuff from the target ally', !seele.buffs.some(b => b.id === 'hh_probe_debuff')))

  // Talent also triggers at the start of an ally memosprite's turn.
  const ag = sim.roster.find(u => u.kitId === 'aglaea')!
  sim.kits.get('aglaea')!.perform(sim, ag, { kind: 'skill' }, sim.rt(ag))
  const gm = sim.roster.find(u => u.name === 'Garmentmaker')!
  sim.addBuff(hh, { id: 'divine_prov', name: 'Tail: Spiritual Domination', mods: [], turns: Infinity })
  sim.rt(hh).divineProvTriggers = 0
  sim.rt(hh).divineProvMax = 6
  seele.hp = Math.floor(seele.maxHp * 0.5)
  const gmMark = sim.logger.events.length
  sim.fireAllyMemospriteTurnStart(gm)
  const gmHeals = (sim.logger.events as any[]).slice(gmMark).filter(e => e.type === 'HEAL_APPLIED' && e.sourceId === hh.id)
  cases.push(t.ok('Talent heals at a memosprite turn start', !!gm && gmHeals.length > 0, `gm=${!!gm} heals=${gmHeals.length}`))

  // Her own Ultimate counts as an ally target using their Ultimate.
  sim.rt(hh).divineProvTriggers = 0
  seele.hp = Math.floor(seele.maxHp * 0.5)
  const selfMark = sim.logger.events.length
  sim.kits.get('huohuo')!.onSelfUlt!(sim, hh, sim.rt(hh))
  const selfHeals = (sim.logger.events as any[]).slice(selfMark).filter(e => e.type === 'HEAL_APPLIED' && e.sourceId === hh.id)
  cases.push(t.ok('Talent heals on HuoHuo own Ultimate', selfHeals.length > 0, `heals=${selfHeals.length}`))

  // Her own turn start is also an ally-target turn start.
  sim.rt(hh).divineProvTriggers = 0
  hh.hp = Math.floor(hh.maxHp * 0.5)
  const turnMark = sim.logger.events.length
  sim.kits.get('huohuo')!.onTurnStart!(sim, hh, sim.rt(hh))
  const turnHeals = (sim.logger.events as any[]).slice(turnMark).filter(e => e.type === 'HEAL_APPLIED' && e.sourceId === hh.id)
  cases.push(t.ok('Talent heals on HuoHuo own turn start', turnHeals.length > 0, `heals=${turnHeals.length}`))

  // The 6-use budget limits dispels only; healing continues until Divine Provision expires.
  sim.rt(hh).divineProvTriggers = 6
  seele.hp = Math.floor(seele.maxHp * 0.5)
  const cappedMark = sim.logger.events.length
  sim.fireAllyTurnStart(seele)
  const cappedHeals = (sim.logger.events as any[]).slice(cappedMark).filter(e => e.type === 'HEAL_APPLIED' && e.sourceId === hh.id)
  cases.push(t.ok('Talent keeps healing after the 6-dispel budget is spent', cappedHeals.length > 0, `heals=${cappedHeals.length}`))

  // Out-of-turn ally Ultimate: its HuoHuo heal must belong to the Ultimate's own action card.
  const out = prepareBattle({
    team: [
      { kitId: 'huohuo', stats: { hp: 12000, atk: 1000, def: 800, spd: 110 } },
      { kitId: 'tribbie', stats: { hp: 12000, atk: 1500, def: 800, spd: 100 }, energyStartFrac: 1 },
    ],
    enemy: { name: 'C09 Out Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  out.initBattle()
  const outTribbie = out.roster.find(u => u.kitId === 'tribbie')!
  outTribbie.energy = outTribbie.maxEnergy
  outTribbie.hp = Math.floor(outTribbie.maxHp * 0.5)
  const outMark = out.logger.events.length
  out.turns.autoOutOfTurnUlts([outTribbie], true)
  const outEvents = out.logger.events.slice(outMark) as any[]
  const ultId = outEvents.find(e => e.type === 'ACTION_START' && e.sourceId === outTribbie.id)?.combatActionId
  const ultHeals = outEvents.filter(e => e.type === 'HEAL_APPLIED' && e.combatActionId === ultId)
  cases.push(t.ok('Out-of-turn ally Ultimate keeps its HuoHuo heal on the ult card',
    !!ultId && ultHeals.length > 0, `ult=${ultId} heals=${ultHeals.length}`))

  return cases
}
