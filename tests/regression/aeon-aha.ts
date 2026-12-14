/**
 * Aeon ★ Aha (Elation/Quantum): Wishpower Ultimate gate, Emanator of Elation ally state,
 * Aha Instant Elation Skill and the Faces of Elation state.
 */
import { prepareBattle } from '../../src/core/battle'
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
  kit.perform!(sim, aha, { kind: 'skill' }, sim.rt(aha))
  const emanator = ally.buffs.find(b => b.id === 'aha_emanator')
  const fua = events(atSkill).filter((e: any) => e.type === 'HIT_START' && /This Emanator Was Certified/.test(String(e.payload?.label)))
  out.push(case_('AHA.SKILL marks the ally as Emanator of Elation and fires its Follow-Up ATK',
    !!emanator && fua.length >= 1 && rt.wish === 2, `emanator=${!!emanator} fua=${fua.length} wish=${rt.wish}`))

  rt.wish = 8
  const atUlt = sim.logger.events.length
  sim.newAttack()
  kit.perform!(sim, aha, { kind: 'ult' }, sim.rt(aha))
  const ultHits = events(atUlt).filter((e: any) => e.type === 'HIT_START' && /Aha! Let There Be Laughter/.test(String(e.payload?.label)))
  const faces = aha.buffs.find(b => b.id === 'aha_faces_cr')
  out.push(case_('AHA.ULT at 8 Wishpower: AoE + 5 instances, Faces of Elation state',
    ultHits.length === 7 && !!faces && rt.faces === 3,
    `hits=${ultHits.length} faces=${rt.faces} cr=${!!faces}`))

  rt.instantTally = 1000
  const atInstant = sim.logger.events.length
  kit.onAhaInstant!(sim, aha, sim.rt(aha))
  const elSkill = events(atInstant).filter((e: any) => e.type === 'HIT_START' && /Yes Aha At Full Moon/.test(String(e.payload?.label)))
  const trueDmg = events(atInstant).filter((e: any) => e.type === 'DAMAGE_DEALT' && e.attackType === 'true')
  out.push(case_('AHA.AHAINSTANT Elation Skill hits every enemy and pays the True DMG share',
    elSkill.length >= 2 && trueDmg.length >= 1,
    `elSkill=${elSkill.length} true=${trueDmg.length}`))

  return out
}
