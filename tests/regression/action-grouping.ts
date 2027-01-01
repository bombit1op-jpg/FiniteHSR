/**
 * Combat-log action grouping:
 *  - a triggered Ashveil Talent FUA is its own bonus-action card;
 *  - an Aventurine • Waveflair solo-Elation Elation Skill stays inside the Aha
 *    Instant action instead of opening a separate follow-up card.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }
export default (): Case[] => {
  const cases: Case[] = []

  // 1) Ashveil's Talent FUA must open its own follow-up action.
  const ash = prepareBattle({
    team: [{ kitId: 'ashveil', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Lightning'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  ash.initBattle()
  const ashU = ash.roster.find(x => x.kitId === 'ashveil')!
  const ashAlly = ash.roster.find(x => x.kitId === 'danheng')!
  const bait = ash.roster.find(x => x.side === 'enemy')!
  ash.gainSp(2)
  ash.newAttack()
  ash.kits.get('ashveil')!.perform!(ash, ashU, { kind: 'skill' }, ash.rt(ashU))
  const at = ash.logger.events.length
  ash.newAttack()
  ash.hit(ashAlly, bait, { type: 'basic', mult: 0.01, toughDmg: 5, split: [1 / 3, 1 / 3, 1 / 3] })
  const after: BattleEvent[] = ash.logger.events.slice(at)
  const fuaStart = after.filter(e => e.type === 'ACTION_START' && e.payload.actionKind === 'followUpAttack' && e.sourceId === ashU.id)
  const fuaHit = after.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Rancor: Enmity Reprisal')
  cases.push(t.ok('Triggered Ashveil Talent FUA opens its own action card',
    fuaStart.length === 1 && fuaHit.length > 0, `starts=${fuaStart.length} hits=${fuaHit.length}`))

  // No Charge -> no empty FUA card.
  const empty = prepareBattle({
    team: [{ kitId: 'ashveil', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Lightning'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  empty.initBattle()
  const eU = empty.roster.find(x => x.kitId === 'ashveil')!
  const eAlly = empty.roster.find(x => x.kitId === 'danheng')!
  const eFoe = empty.roster.find(x => x.side === 'enemy')!
  empty.gainSp(2)
  empty.newAttack()
  empty.kits.get('ashveil')!.perform!(empty, eU, { kind: 'skill' }, empty.rt(eU))
  empty.rt(eU).ashCharge = 0
  const eAt = empty.logger.events.length
  empty.newAttack()
  empty.hit(eAlly, eFoe, { type: 'basic', mult: 0.01, toughDmg: 5 })
  const eAfter: BattleEvent[] = empty.logger.events.slice(eAt)
  cases.push(t.ok('Zero Charge does not create an empty FUA card',
    !eAfter.some(e => e.type === 'ACTION_START' && e.payload.actionKind === 'followUpAttack' && e.sourceId === eU.id) &&
    !eAfter.some(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Rancor: Enmity Reprisal')))

  // Mortenax's noSeq extra Skill must trigger Ashveil's Rancor once, not once per hit.
  const combo = prepareBattle({
    team: [
      { kitId: 'mortenax_blade', energyStartFrac: 1, stats },
      { kitId: 'ashveil', stats },
    ],
    enemy: mob({ hp: 1e9, count: 2, toughness: 500, weaknesses: ['Lightning', 'Fire'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  combo.initBattle()
  const cM = combo.roster.find(x => x.kitId === 'mortenax_blade')!
  const cA = combo.roster.find(x => x.kitId === 'ashveil')!
  const cFoes = combo.roster.filter(x => x.side === 'enemy')
  combo.gainSp(2)
  combo.newAttack()
  combo.kits.get('ashveil')!.perform!(combo, cA, { kind: 'skill', targetId: cFoes[1].id } as never, combo.rt(cA))
  combo.newAttack()
  combo.kits.get('mortenax_blade')!.perform!(combo, cM, { kind: 'ult' } as never, combo.rt(cM))
  combo.rt(cM).mbChg = 8
  const cAt = combo.logger.events.length
  combo.newAttack()
  combo.hit(cA, cFoes[0], { type: 'basic', mult: 0.01, toughDmg: 5 })
  const cAfter: BattleEvent[] = combo.logger.events.slice(cAt)
  const rancorStarts = cAfter.filter(e => e.type === 'ACTION_START' && e.payload.actionKind === 'followUpAttack' &&
    e.sourceId === cA.id && e.payload.action === 'Rancor: Enmity Reprisal')
  cases.push(t.eq('One Mortenax extra Skill triggers one Rancor', rancorStarts.length, 1))

  // 2) Aha Instant: the solo-Elation Elation Skill shares the Aha combatActionId.
  const ahaSim = prepareBattle({
    team: [{ kitId: 'aventurine_waveflair', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Quantum'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  ahaSim.initBattle()
  const aw = ahaSim.roster.find(x => x.kitId === 'aventurine_waveflair')!
  const aha = ahaSim.aha!
  ahaSim.actionContext.turnStart('Aha', 'aha_instant', { punchline: 10, fixed: null, users: [aw.name], userIds: [aw.id] }, aha.id)
  const ahaActionId = (ahaSim.logger.events.find(e => e.type === 'ACTION_START' && e.payload.actionKind === 'aha_instant') as BattleEvent | undefined)?.combatActionId
  const aAt = ahaSim.logger.events.length
  ahaSim.kits.get('aventurine_waveflair')!.onAhaInstant!(ahaSim, aw, ahaSim.rt(aw))
  const ahaAfter: BattleEvent[] = ahaSim.logger.events.slice(aAt)
  ahaSim.actionContext.turnEnd('Aha', 'aha_instant', aha.id)
  const extraStarts = ahaAfter.filter(e => e.type === 'ACTION_START')
  const elationHits = ahaAfter.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === aw.id)
  cases.push(t.ok('Solo-Elation Elation Skill stays in the Aha Instant card',
    extraStarts.length === 0 && elationHits.length > 0 && elationHits.every(e => e.combatActionId === ahaActionId),
    `starts=${extraStarts.length} hits=${elationHits.length} ids=${JSON.stringify([...new Set(elationHits.map(e => e.combatActionId))])} aha=${ahaActionId}`))

  return cases
}
