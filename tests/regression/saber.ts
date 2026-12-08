/**
 * C10 saber — raw 101401-101408: E6 overflow max 560, self-Ult Dragon Reactor, additive Core
 * Resonance Skill multiplier, and Mana Burst consumption on a qualifying Skill.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const make = (eidolon = 0, energy = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'saber', stats: { hp: 5000, atk: 2400, def: 1300, spd: 101 }, eidolon }],
    enemy: { name: 'C10 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'saber')!
  h.energy = energy
  return { sim, h, kit: sim.kits.get('saber')! }
}

export default (): Case[] => {
  const e0 = make(0)
  const e6 = make(6)
  const self = make(0, 360)
  const crBefore = (self.sim.rt(self.h).cr as number) ?? 0
  self.kit.perform(self.sim, self.h, { kind: 'ult' }, self.sim.rt(self.h))
  self.kit.onSelfUlt!(self.sim, self.h, self.sim.rt(self.h))

  const boost = make(0, 430)
  boost.sim.rt(boost.h).cr = 3
  boost.sim.rt(boost.h).manaBurst = false
  boost.kit.perform(boost.sim, boost.h, { kind: 'skill' }, boost.sim.rt(boost.h))
  const firstStrike = (boost.sim.logger.events as Array<{ type: string; payload?: { label?: string; mult?: number } }>)
    .find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Strike Air (main)')

  const mana = make(0, 430)
  mana.sim.rt(mana.h).cr = 3
  mana.sim.rt(mana.h).manaBurst = true
  mana.kit.perform(mana.sim, mana.h, { kind: 'skill' }, mana.sim.rt(mana.h))

  // Boundary: energy 441 → after the Skill's +30 = 471, +8/CR = 479 < 480, so CR must NOT be
  // consumed (old code double-counted the +30 and consumed it).
  const noFull = make(0, 441)
  noFull.sim.rt(noFull.h).cr = 1
  noFull.sim.rt(noFull.h).manaBurst = false
  noFull.kit.perform(noFull.sim, noFull.h, { kind: 'skill' }, noFull.sim.rt(noFull.h))
  const noFullHit = (noFull.sim.logger.events as Array<{ type: string; payload?: { label?: string; mult?: number } }>)
    .find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Strike Air (main)')

  // Boundary: energy 442 → 472 + 8 = 480, exactly refills → CR consumed and the Skill boosted.
  const exact = make(0, 442)
  exact.sim.rt(exact.h).cr = 1
  exact.sim.rt(exact.h).manaBurst = false
  exact.kit.perform(exact.sim, exact.h, { kind: 'skill' }, exact.sim.rt(exact.h))
  const exactHit = (exact.sim.logger.events as Array<{ type: string; payload?: { label?: string; mult?: number } }>)
    .find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Strike Air (main)')

  return [
    t.eq('E0 max Energy is 360 + 120 overflow', e0.h.maxEnergy, 480),
    t.eq('E6 max Energy is 360 + 200 overflow', e6.h.maxEnergy, 560),
    t.eq('Self Ultimate gains Dragon Reactor +3 Core Resonance', (self.sim.rt(self.h).cr as number) - crBefore, 3),
    t.ok('Self Ultimate applies Dragon Reactor DMG buff', self.h.buffs.some(b => b.id === 'saber_talent')),
    t.near('Core Resonance Skill boost is additive, not multiplicative', firstStrike?.payload?.mult ?? 0, 0.192, 1e-9),
    t.ok('Mana Burst consumes on a qualifying Skill', mana.sim.logLines.some(l => l.includes('Mana Burst: +1 SP, bonus turn'))),
    t.ok('CR is not consumed when the Skill falls 1 Energy short of a full refill',
      (noFull.sim.rt(noFull.h).cr as number) === 4, `${noFull.sim.rt(noFull.h).cr}`),
    t.near('...and the Skill keeps its unboosted multiplier', noFullHit?.payload?.mult ?? 0, 0.15, 1e-9),
    t.ok('CR is consumed when the Skill exactly refills Energy', (exact.sim.rt(exact.h).cr as number) === 0,
      `${exact.sim.rt(exact.h).cr}`),
    t.near('...and the Skill gets the additive boost', exactHit?.payload?.mult ?? 0, 0.164, 1e-9),
  ]
}
