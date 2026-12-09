/**
 * Trailblazer variations ({NICKNAME}) — raw-derived checks for the five paths.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 900, spd: 120, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const cases: Case[] = []

  // Destruction: E4 +25% CRIT Rate vs broken (critRateVsBroken), Fighting Will is not a target vuln.
  const dest = prepareBattle({
    team: [{ kitId: 'trailblazer_destruction', eidolon: 4, stats }],
    enemy: mob({ hp: 1e9, count: 3, toughness: 500, weaknesses: ['Physical'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  dest.initBattle()
  const dU = dest.roster.find(x => x.kitId === 'trailblazer_destruction')!
  const dFoe = dest.roster.find(x => x.side === 'enemy')!
  const e4 = dU.buffs.find(b => b.id === 'tb_dest_e4')?.mods.find(m => m.stat === 'critRateVsBroken')?.value
  dest.newAttack()
  dest.kits.get('trailblazer_destruction')!.perform!(dest, dU, { kind: 'skill', targetId: dFoe.id } as never, dest.rt(dU))
  cases.push(t.eq('Destruction E4 grants critRateVsBroken 25%', e4, 0.25))
  cases.push(t.ok('Fighting Will is not applied as an all-source target vuln', !dFoe.buffs.some(b => b.id === 'tb_dest_fw')))

  // Preservation: Skill mitigation is raw 50%, and E1 enhanced extra hits only the primary.
  const pres = prepareBattle({
    team: [{ kitId: 'trailblazer_preservation', eidolon: 1, stats }],
    enemy: mob({ hp: 1e9, count: 3, toughness: 500, weaknesses: ['Fire'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  pres.initBattle()
  const pU = pres.roster.find(x => x.kitId === 'trailblazer_preservation')!
  const pFoe = pres.roster.find(x => x.side === 'enemy')!
  pres.gainSp(2)
  pres.newAttack()
  pres.kits.get('trailblazer_preservation')!.perform!(pres, pU, { kind: 'skill', targetId: pFoe.id } as never, pres.rt(pU))
  const mit = pU.buffs.find(b => b.id === 'tb_pres_skill')?.mods.find(m => m.stat === 'mitigation')?.value
  pres.rt(pU).mw = 4
  const at = pres.logger.events.length
  pres.newAttack()
  pres.kits.get('trailblazer_preservation')!.perform!(pres, pU, { kind: 'basic', targetId: pFoe.id } as never, pres.rt(pU))
  const e1Hits = pres.logger.events.slice(at).filter((e: BattleEvent) => e.type === 'DAMAGE_DEALT' && e.payload.label === 'E1 Enhanced Bonus')
  cases.push(t.eq('Preservation Skill mitigation is 50%', mit, 0.5))
  cases.push(t.eq('Preservation E1 enhanced extra hits only the primary', e1Hits.length, 1))

  // Harmony: Backup Dancer Super Break is one instance per action using the attack's Toughness.
  const harm = prepareBattle({
    team: [{ kitId: 'trailblazer_harmony', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Wind'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  harm.initBattle()
  const hAlly = harm.roster.find(x => x.kitId === 'danheng')!
  const hFoe = harm.roster.find(x => x.side === 'enemy')!
  hFoe.broken = true
  hFoe.toughness = 0
  harm.addBuff(hAlly, { id: 'tb_harm_bd', name: 'Backup Dancer', mods: [], turns: Infinity })
  const hAt = harm.logger.events.length
  harm.newAttack()
  harm.hit(hAlly, hFoe, { type: 'basic', mult: 0.01, toughDmg: 10, split: [1 / 3, 1 / 3, 1 / 3] })
  const sb = harm.logger.events.slice(hAt).filter((e: BattleEvent) => e.type === 'SUPERBREAK')
  cases.push(t.eq('Backup Dancer Super Break fires once per attack', sb.length, 1))

  // Remembrance: Skill summons Mem, Ult grants Charge and Mem deals the ult damage.
  const rem = prepareBattle({
    team: [{ kitId: 'trailblazer_remembrance', energyStartFrac: 1, stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Ice'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  rem.initBattle()
  const rU = rem.roster.find(x => x.kitId === 'trailblazer_remembrance')!
  const rKit = rem.kits.get('trailblazer_remembrance')!
  rem.newAttack()
  rKit.perform!(rem, rU, { kind: 'skill' }, rem.rt(rU))
  const mem = rem.find(`mem_${rU.id}`)
  const rAt = rem.logger.events.length
  rem.newAttack()
  rKit.perform!(rem, rU, { kind: 'ult' }, rem.rt(rU))
  const ultHits = rem.logger.events.slice(rAt).filter((e: BattleEvent) => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Together, Mem!')
  cases.push(t.ok('Remembrance Skill summons Mem', !!mem))
  cases.push(t.ok('Remembrance Ult lets Mem deal the damage', ultHits.length > 0 && ((rem.rt(rU).memCharge as number) ?? 0) >= 40))

  // Elation: the Ult honors the chosen ally and dispels a CC debuff on them.
  const ela = prepareBattle({
    team: [{ kitId: 'trailblazer_elation', energyStartFrac: 1, stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Lightning'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  ela.initBattle()
  const eU = ela.roster.find(x => x.kitId === 'trailblazer_elation')!
  const eAlly = ela.roster.find(x => x.kitId === 'danheng')!
  ela.addBuff(eAlly, { id: 'probe_cc', name: 'Probe CC', mods: [], turns: 2, debuff: true })
  ela.newAttack()
  ela.kits.get('trailblazer_elation')!.perform!(ela, eU, { kind: 'ult', targetId: eAlly.id } as never, ela.rt(eU))
  cases.push(t.ok('Elation Ult buffs/dispels the chosen ally',
    eAlly.buffs.some(b => b.id === 'tb_ela_ult') && !eAlly.buffs.some(b => b.id === 'probe_cc')))

  return cases
}
