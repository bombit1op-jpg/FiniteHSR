/**
 * Aeon ★ Aha (Elation/Quantum): Wishpower Ultimate gate, Emanator of Elation ally state,
 * Aha Instant Elation Skill and the Faces of Elation state.
 */
import { prepareBattle } from '../../src/core/battle'
import { evaluateEnemyPhase } from '../../src/core/enemy'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []
  const sim = prepareBattle({
    team: ['aeon_aha', 'sparxie'].map(kitId => ({ kitId, traces: false })),
    enemy: { name: 'AHA Foe', count: 2, hp: 6_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Quantum', 'Fire'], res: {}, atk: 100 },
    cycles: 2, seed: 7, log: { debug: 7 },
  } as never)
  sim.initBattle()
  const aha = sim.roster.find(u => u.kitId === 'aeon_aha')!
  const ally = sim.roster.find(u => u.kitId === 'sparxie')!
  const kit = sim.kits.get('aeon_aha')!
  const rt = sim.rt(aha) as { wish?: number; faces?: number; instantTally?: number }
  const events = (since: number) => sim.logger.events.slice(since)

  out.push(case_('AHA.START starts with 0 Wishpower at E0', (rt.wish ?? 0) === 0, `wish=${rt.wish}`))

  const atBasic = sim.logger.events.length
  sim.newAttack()
  kit.perform!(sim, aha, { kind: 'basic' }, sim.rt(aha))
  const basicHit = events(atBasic).filter((e: any) => e.type === 'HIT_START' && String(e.payload?.label) === 'Starfrost, Showtime!')
  out.push(case_('AHA.BASIC Starfrost, Showtime! deals Elation DMG and grants Wishpower',
    basicHit.length === 1 && rt.wish === 1, `hits=${basicHit.length} wish=${rt.wish}`))

  const atSkill = sim.logger.events.length
  sim.newAttack()
  const spBeforeSkill = sim.sp()
  kit.perform!(sim, aha, { kind: 'skill' }, sim.rt(aha))
  const emanator = ally.buffs.find(b => b.id === 'aha_emanator')
  const fua = events(atSkill).filter((e: any) => e.type === 'HIT_START' && /This Emanator Was Certified/.test(String(e.payload?.label)))
  const fuaDmg = events(atSkill).filter((e: any) => e.type === 'DAMAGE_DEALT' && /This Emanator Was Certified/.test(String(e.payload?.label)))
  out.push(case_('AHA.SKILL marks the ally as Emanator of Elation and fires its Follow-Up ATK',
    !!emanator && fua.length >= 1 && rt.wish === 2, `emanator=${!!emanator} fua=${fua.length} wish=${rt.wish}`))
  out.push(case_('AHA.SKILL skill costs 1 SP and A Prank on Aeons refunds it, FUA is tagged FUA',
    sim.sp() === spBeforeSkill && fuaDmg.length >= 2 && fuaDmg.every((e: any) => e.attackType === 'elation'
      && Array.isArray(e.payload?.tags) && e.payload.tags.includes('fua')),
    `sp=${sim.sp()} tags=${fuaDmg.map((e: any) => JSON.stringify(e.payload?.tags)).join('|')}`))

  rt.wish = 8
  const atUlt = sim.logger.events.length
  sim.newAttack()
  kit.perform!(sim, aha, { kind: 'ult' }, sim.rt(aha))
  const ultHits = events(atUlt).filter((e: any) => e.type === 'HIT_START' && /Aha! Let There Be Laughter/.test(String(e.payload?.label)))
  const faces = aha.buffs.find(b => b.id === 'aha_faces_cr')
  out.push(case_('AHA.ULT at 8 Wishpower: AoE + 5 instances, Faces of Elation state, consumes 8 Wishpower',
    ultHits.length === 7 && !!faces && rt.faces === 3 && (rt.wish ?? 0) === 0,
    `hits=${ultHits.length} faces=${rt.faces} cr=${!!faces} wish=${rt.wish}`))
  rt.wish = 10
  sim.newAttack()
  kit.perform!(sim, aha, { kind: 'ult' }, sim.rt(aha))
  out.push(case_('AHA.ULT Wishpower cap is 10 total (8 cost + 2 overcap carry over)', rt.wish === 2 && (sim.rt(aha) as { wish?: number }).wish === 2,
    `wish=${rt.wish}`))

  const emanBefore = rt.wish ?? 0
  rt.instantTally = 1000
  const atInstant = sim.logger.events.length
  kit.onAhaInstant!(sim, aha, sim.rt(aha))
  const elSkill = events(atInstant).filter((e: any) => e.type === 'HIT_START' && /Yes Aha At Full Moon/.test(String(e.payload?.label)))
  const trueDmg = events(atInstant).filter((e: any) => e.type === 'DAMAGE_DEALT' && e.attackType === 'true')
  out.push(case_('AHA.AHAINSTANT Elation Skill hits every enemy and pays the True DMG share',
    elSkill.length >= 2 && trueDmg.length >= 1,
    `elSkill=${elSkill.length} true=${trueDmg.length}`))
  out.push(case_('AHA.AHAINSTANT Elation Skill grants 1 Wishpower', (rt.wish ?? 0) - emanBefore === 1,
    `wish=${emanBefore}->${rt.wish}`))
  const turnBefore = rt.wish ?? 0
  kit.onAllyTurnStart!(sim, ally, sim.rt(aha))
  const afterEmanTurn = rt.wish ?? 0
  kit.onAllyTurnStart!(sim, aha, sim.rt(aha))
  out.push(case_('AHA.SKILL Emanator start of turn grants Aha 1 Wishpower, non-Emanator does not',
    afterEmanTurn - turnBefore === 1 && (rt.wish ?? 0) === afterEmanTurn,
    `wish=${turnBefore}->${afterEmanTurn}->${rt.wish}`))

  // Auto Skill decision + enemy target id must still enable an ally Emanator (not the enemy).
  rt.wish = 0
  const autoDecision = kit.decide!(sim, aha, sim.rt(aha))
  for (const a of sim.allies('ally')) sim.removeBuff(a, 'aha_emanator')
  sim.newAttack()
  const enemyId = sim.livingEnemiesOf(aha)[0]!.id
  kit.perform!(sim, aha, { kind: 'skill', targetId: enemyId } as never, sim.rt(aha))
  out.push(case_('AHA.SKILL auto decides Skill at positive SP and enemy target id never gets Emanator',
    autoDecision.kind === 'skill' && ally.buffs.some(b => b.id === 'aha_emanator')
    && sim.livingEnemiesOf(aha).every(e => !e.buffs.some(b => b.id === 'aha_emanator')),
    `decision=${autoDecision.kind} allyEmanator=${ally.buffs.some(b => b.id === 'aha_emanator')}`))

  // Elation Debt: absolute HP held on the target from MaxHP, persists through boss phase changes,
  // and immediately claims any current HP inside the claimed bottom portion.
  {
    const s2 = prepareBattle({
      team: [{ kitId: 'aeon_aha', traces: false }, { kitId: 'sparxie', traces: false }],
      enemy: { name: 'Phase Foe', count: 1, hp: 100_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Quantum'], res: {}, atk: 100 },
      cycles: 1, seed: 7,
    } as never)
    s2.initBattle()
    const aha2 = s2.roster.find(u => u.kitId === 'aeon_aha')!
    const foe = s2.livingEnemiesOf(aha2)[0]!
    const kit2 = s2.kits.get('aeon_aha')!
    foe.hp = foe.maxHp
    kit2.onAfterAttack!(s2, aha2, foe, 'basic', s2.rt(aha2), foe.maxHp * 0.8)
    const capped = foe.elationDebt ?? 0
    const marker = foe.buffs.find(b => b.id === 'aha_debt')
    // transition to phase 2 while HP is above debt: debt must stay on the unit
    foe.hp = foe.maxHp * 0.5
    const phases = [{ id: 'p1' }, { id: 'p2', start: { hpBelow: 0.75 } }]
    const phaseRt = evaluateEnemyPhase(s2, s2.logger, foe, phases)
    const persisted = phaseRt.index === 1 && (foe.elationDebt ?? 0) === capped && foe.hp === foe.maxHp * 0.5
    // hpChange into the claimed portion loses all remaining HP immediately
    s2.hpChange(foe, -(foe.maxHp * 0.45), 'damage')
    out.push(case_('AHA.DEBT debt caps at 10% MaxHP, has a marker without giant stacks, persists and claims inside HP',
      Math.abs(capped - foe.maxHp * 0.1) < 1e-6 && !!marker && marker.stacks === undefined && persisted
      && foe.dead === true && foe.hp === 0,
      `debt=${Math.round(capped)}/${Math.round(foe.maxHp * 0.1)} marker=${!!marker} stacks=${marker?.stacks} persisted=${persisted} dead=${foe.dead}`))
  }

  return out
}
