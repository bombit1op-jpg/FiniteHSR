/**
 * C81 Evanescia raw recheck: Skill CB Elation only hits the attacked Blast targets,
 * E6's 120-Energy refund follows the raw 1st/5th/9th Ultimate cadence, and the
 * Talent's Elation conversion tracks live CRIT DMG instead of a battle-start snapshot.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: Record<string, unknown> }

export default (): Case[] => {
  const mk = (eidolon = 0) => {
    const sim = prepareBattle({
      team: [{ kitId: 'evanescia', eidolon, traces: false, stats: { hp: 9000, atk: 2000, spd: 110, critRate: 0.5, critDmg: 1 } }],
      enemy: { name: 'C81 Foe', count: 3, hp: 20_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    return { sim, ev: sim.roster.find(u => u.kitId === 'evanescia')!, kit: sim.kits.get('evanescia')! }
  }

  const { sim, ev, kit } = mk()
  sim.addCb(ev, 100, 2)
  const skillMark = sim.logger.events.length
  kit.perform(sim, ev, { kind: 'skill' }, sim.rt(ev))
  const cbHits = (sim.logger.events as Ev[]).slice(skillMark)
    .filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Discipline: Final Verdict (CB)').length

  const em = mk(6)
  let e6Refunds = 0
  for (let i = 0; i < 5; i++) {
    em.ev.energy = em.ev.maxEnergy / 2
    const before = em.sim.logLines.length
    em.kit.perform(em.sim, em.ev, { kind: 'ult' }, em.sim.rt(em.ev))
    e6Refunds += em.sim.logLines.slice(before).filter(l => l.includes('Evanescia E6: Maiden')).length
  }

  const pid = prepareBattle({
    team: [
      { kitId: 'aventurine_waveflair', traces: false, stats: { hp: 8000, atk: 1500, spd: 100 } },
      { kitId: 'evanescia', traces: false, stats: { hp: 9000, atk: 2000, spd: 110 } },
      { kitId: 'sparxie', traces: false, stats: { hp: 8000, atk: 2000, spd: 100 } },
    ],
    enemy: { name: 'C81 PID Foe', count: 1, hp: 20_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  pid.initBattle()
  const pidEv = pid.roster.find(u => u.kitId === 'evanescia')!
  const pidKit = pid.kits.get('evanescia')!
  const lower = pid.roster.find(u => u.kitId === 'sparxie')!
  const higher = pid.roster.find(u => u.kitId === 'aventurine_waveflair')!
  const cb0 = pid.cbOf(pidEv)
  pidKit.onCbGain!(pid, lower, 100, pid.rt(pidEv))
  const lowerGain = pid.cbOf(pidEv) - cb0
  pidKit.onCbGain!(pid, higher, 100, pid.rt(pidEv))
  const higherGain = pid.cbOf(pidEv) - cb0 - lowerGain

  const dyn = mk()
  const oldElation = eff(dyn.ev).elation
  dyn.sim.addBuff(dyn.ev, { id: 'c81_cd', name: 'C81 CD', mods: [{ stat: 'critDmg', value: 1 }], turns: 3 })
  dyn.kit.onAhaInstant!(dyn.sim, dyn.ev, dyn.sim.rt(dyn.ev))
  const liveElation = eff(dyn.ev).elation
  const wantElation = 0.2 * eff(dyn.ev).critDmg

  return [
    t.eq('C81.HIT.001 Skill CB Elation hits only primary + adjacent', cbHits, 2),
    t.eq('C81.ULT.001 E6 refunds at Ult 1 and 5, not 1 and 6', e6Refunds, 2),
    t.ok('C81.STAT.002 A2 converts only lower Participant-ID teammates',
      lowerGain === 50 && higherGain === 0, `lower=${lowerGain} higher=${higherGain}`),
    t.ok('C81.STAT.001 Talent Elation follows live CRIT DMG',
      Math.abs(liveElation - wantElation) < 1e-9 && liveElation > oldElation,
      `old=${oldElation} live=${liveElation} want=${wantElation}`),
  ]
}
