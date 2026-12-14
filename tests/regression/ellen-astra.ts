/**
 * New pair: Ellen (Destruction/Ice, Sharkboo + Bite Mark + Ice Sea Diving) and Astra Yao
 * (Harmony/Quantum, ATK buff, Cadenza Cascade, Astral Encore Zone, Syncopation).
 */
import { prepareBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []
  const sim = prepareBattle({
    team: ['ellen', 'astra_yao', 'castorice', 'hyacine'].map(kitId => ({ kitId, traces: false })),
    enemy: { name: 'EA Foe', count: 1, hp: 9_000_000, spd: 60, level: 80, toughness: 400, weaknesses: ['Ice', 'Quantum'], res: {}, atk: 100 },
    cycles: 2, seed: 7, log: { debug: 7 },
  } as never)
  sim.initBattle()
  const ellen = sim.roster.find(u => u.kitId === 'ellen')!
  const astra = sim.roster.find(u => u.kitId === 'astra_yao')!
  const foe = sim.livingEnemiesOf(ellen)[0]!
  const elKit = sim.kits.get('ellen')!
  const ayKit = sim.kits.get('astra_yao')!
  const elRt = sim.rt(ellen) as { bites?: number }
  const ayRt = sim.rt(astra) as { sync?: number; zone?: number; cadenza?: number }
  const events = (since: number) => sim.logger.events.slice(since)

  const shark = sim.roster.find(u => u.name === 'Sharkboo')
  out.push(case_("EA.ELLEN onStart summons Sharkboo and grants 3 Shark's Gotta Bite",
    !!shark && elRt.bites === 3, `shark=${!!shark} bites=${elRt.bites}`))

  const atSkill = sim.logger.events.length
  sim.newAttack()
  elKit.perform!(sim, ellen, { kind: 'skill' }, sim.rt(ellen))
  const mark = foe.buffs.find(b => b.id === 'ellen_bite_mark')
  const skillHits = events(atSkill).filter((e: any) => e.type === 'HIT_START').length
  out.push(case_('EA.ELLEN Skill marks the target, gains one charge and lands its hit',
    !!mark && elRt.bites === 4 && skillHits >= 1,
    `mark=${!!mark} bites=${elRt.bites} hits=${skillHits}`))

  const atShark = sim.logger.events.length
  sim.newAttack()
  elKit.onSummonTurn!(sim, shark!, ellen, sim.rt(ellen))
  const fua = events(atShark).filter((e: any) => e.type === 'HIT_START' && String(e.payload?.label) === 'Better Call Bangboo')
  out.push(case_('EA.ELLEN Sharkboo follows up on the Bite Mark target and grants 1 charge',
    fua.length === 1 && elRt.bites === 5, `fua=${fua.length} bites=${elRt.bites}`))

  const atDive = sim.logger.events.length
  sim.newAttack()
  elKit.perform!(sim, ellen, { kind: 'basic' }, sim.rt(ellen))
  const diveHits = events(atDive).filter((e: any) => e.type === 'HIT_START').length
  out.push(case_('EA.ELLEN enhanced Basic "Ice Sea Diving" consumes all charges and adds instances',
    elRt.bites === 0 && diveHits >= 3, `bites=${elRt.bites} hits=${diveHits}`))

  sim.newAttack()
  ayKit.perform!(sim, astra, { kind: 'skill' }, sim.rt(astra))
  const atkBuff = ellen.buffs.find(b => b.id === 'astra_atk')
  out.push(case_('EA.ASTRA Skill raises ally ATK and enables Cadenza Cascade',
    !!atkBuff && ayRt.cadenza === 3, `atk=${!!atkBuff} cadenza=${ayRt.cadenza}`))

  const atCadenza = sim.logger.events.length
  sim.newAttack()
  ayKit.perform!(sim, astra, { kind: 'basic' }, sim.rt(astra))
  const cadenza = events(atCadenza).filter((e: any) => e.type === 'HIT_START' && /Cadenza/.test(String(e.payload?.label)))
  out.push(case_('EA.ASTRA enhanced Basic is the AoE "Cadenza Cascade"', cadenza.length >= 1, `hits=${cadenza.length}`))

  astra.energy = astra.maxEnergy
  sim.newAttack()
  ayKit.perform!(sim, astra, { kind: 'ult' }, sim.rt(astra))
  const zone = foe.buffs.find(b => b.id === 'astra_zone')
  out.push(case_('EA.ASTRA Ultimate deploys the Astral Encore Zone (enemy DMG taken+)',
    (ayRt.zone ?? 0) > 0 && !!zone && zone.mods.some(m => m.stat === 'vulnAll'),
    `zone=${ayRt.zone} buff=${!!zone}`))

  ayRt.sync = 0
  elRt.bites = 0 // force the normal Basic ATK for this check
  const atBasic = sim.logger.events.length
  sim.newAttack()
  elKit.perform!(sim, ellen, { kind: 'basic' }, sim.rt(ellen))
  const areaAdd = events(atBasic).filter((e: any) => e.type === 'HIT_START' && /Astral Encore \(Additional DMG\)/.test(String(e.payload?.label)))
  out.push(case_('EA.SYNERGY ally Basic ATK adds Syncopation and the Zone Additional DMG instance',
    (ayRt.sync ?? 0) > 0 && areaAdd.length === 1, `sync=${ayRt.sync} add=${areaAdd.length}`))

  return out
}
