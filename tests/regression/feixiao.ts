/**
 * C41 Feixiao — raw 122001/122002/122003/122004/122007/122008/122009.
 * Pins A1 Heavenpath, Talent FUA retargeting, E6 Ultimate-res-tagging, and the
 * unbroken-only Weakness Break Efficiency on Terrasplit.
 */
import { prepareBattle, type EnemySpec, type TeamSpec } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
const stats = { hp: 6000, atk: 1800, def: 600, spd: 120, critRate: 1, critDmg: 0.5 }

function mk(team: TeamSpec[], enemy: EnemySpec = mob({ hp: 1e9 })): Sim {
  const sim = prepareBattle({ team, enemy, cycles: 2, seed: 7, log: { debug: 6 } })
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const cases: Case[] = []

  // A1 Heavenpath is a bonus ability: +3 Flying Aureus regardless of the skill policy.
  const a1 = mk([{ kitId: 'feixiao', stats, skillPriority: -1 }])
  const a1Unit = a1.roster.find(u => u.kitId === 'feixiao')!
  cases.push(t.ok('A1 Heavenpath grants +3 Flying Aureus even with skillPriority -1',
    ((a1.rt(a1Unit).aureus as number) ?? 0) >= 3, `aureus=${a1.rt(a1Unit).aureus}`))

  // Talent FUA: when the attacked primary is already dead, hit a random living enemy.
  const retarget = mk([
    { kitId: 'feixiao', stats },
    { kitId: 'march7th_the_hunt', stats },
  ], mob({ hp: 1e9, count: 2 }))
  const fx = retarget.roster.find(u => u.kitId === 'feixiao')!
  const ally = retarget.roster.find(u => u.kitId === 'march7th_the_hunt')!
  const foes = retarget.roster.filter(u => u.side === 'enemy')
  foes[0].hp = 0
  foes[0].dead = true
  const at = retarget.logger.events.length
  retarget.kits.get('feixiao')!.onAfterAttack!(retarget, ally, foes[0], 'basic', retarget.rt(fx))
  const evs: BattleEvent[] = retarget.logger.events.slice(at)
  const hits = evs.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === fx.id)
  cases.push(t.ok('Talent FUA retargets a random living enemy when the primary is dead',
    hits.length > 0 && hits.every(e => e.targetId === foes[1].id),
    `hits=${hits.length} targets=${JSON.stringify(hits.map(e => e.targetId))}`))

  // E6: Talent FUA is Ultimate DMG and receives the 20% All-Type RES PEN.
  const e6 = mk([
    { kitId: 'feixiao', stats, eidolon: 6 },
    { kitId: 'march7th_the_hunt', stats },
  ])
  const e6Fx = e6.roster.find(u => u.kitId === 'feixiao')!
  const e6Ally = e6.roster.find(u => u.kitId === 'march7th_the_hunt')!
  const e6Foe = e6.roster.find(u => u.side === 'enemy' && !u.dead)!
  const e6At = e6.logger.events.length
  e6.kits.get('feixiao')!.onAfterAttack!(e6, e6Ally, e6Foe, 'basic', e6.rt(e6Fx))
  const e6Fua = e6.logger.events.slice(e6At).find(e =>
    e.type === 'DAMAGE_DEALT' && e.sourceId === e6Fx.id && e.payload.label === 'Thunderhunt FUA') as
    (BattleEvent & { payload: { breakdown?: { resPen?: number } } }) | undefined
  cases.push(t.ok('E6 Talent FUA carries the 20% All-Type RES PEN',
    (e6Fua?.payload.breakdown?.resPen ?? 0) >= 0.2 - 1e-9, `resPen=${e6Fua?.payload.breakdown?.resPen}`))

  // 122003: +100% Weakness Break Efficiency only while the target is unbroken.
  const wbe = mk([{ kitId: 'feixiao', stats }], mob({ hp: 1e9, toughness: 600, weaknesses: ['Wind'] }))
  const wbeFx = wbe.roster.find(u => u.kitId === 'feixiao')!
  wbe.rt(wbeFx).aureus = 6
  const wbeAt = wbe.logger.events.length
  wbe.kits.get('feixiao')!.perform!(wbe, wbeFx, { kind: 'ult' } as never, wbe.rt(wbeFx))
  const wbeEvents = wbe.logger.events.slice(wbeAt).filter(e => e.type === 'TOUGHNESS_DAMAGE')
  cases.push(t.ok('Terrasplit strikes use WBE +100% on an unbroken target',
    wbeEvents.length > 0 && wbeEvents.every(e => Number(e.payload.wbe ?? 0) === 2),
    `wbe=${JSON.stringify(wbeEvents.map(e => e.payload.wbe))}`))

  // Auto-Ult cascade: an ally Ultimate that feeds the last Flying Aureus (via Feixiao's FUA)
  // must fire Feixiao's Ultimate in the SAME out-of-turn window, not at her own turn.
  const cascade = mk([
    { kitId: 'feixiao', stats },
    { kitId: 'seele', stats },
  ], mob({ hp: 1e9 }))
  const casFx = cascade.roster.find(u => u.kitId === 'feixiao')!
  const casSeele = cascade.roster.find(u => u.kitId === 'seele')!
  cascade.rt(casFx).aureus = 5
  cascade.rt(casFx).allyAttackCount = 1
  casSeele.energy = casSeele.maxEnergy
  const casAt = cascade.logger.events.length
  cascade.turns.autoOutOfTurnUlts(cascade.roster.filter(u => !u.dead))
  const casUlts = cascade.logger.events.slice(casAt)
    .filter(e => e.type === 'ABILITY_USED' && e.payload.actionKind === 'ultimate')
    .map(e => e.source as string)
  cases.push(t.ok('Auto-Ult cascade fires Feixiao in the same window after an ally Ultimate grants Flying Aureus',
    casUlts.includes('Seele') && casUlts.includes('Feixiao') && casUlts.indexOf('Seele') < casUlts.indexOf('Feixiao'),
    casUlts.join(',')))

  return cases
}
