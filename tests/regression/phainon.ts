/**
 * C70 Phainon — E2 adds one Khaslana extra turn when Verdict consumes 4+ Scourge;
 * A3 does not gain a second ATK-surge stack at transformation start.
 * Extended 2026-12-09: Verdict #5 cap, E1 kill-scaled SPD inheritance, A2 energy-regen
 * Coreflame, Khaslana killing-blow survival + reduced final hit.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { t, case_, type Case } from '../suites'

const transform = (eidolon: number, kills = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 }, eidolon }],
    enemy: { name: 'C70 Foe', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ph = sim.roster.find(u => u.kitId === 'phainon')!
  const kit = sim.kits.get('phainon')!
  sim.rt(ph).coreflame = 12
  sim.rt(ph).kills = kills
  kit.perform(sim, ph, { kind: 'ult' }, sim.rt(ph))
  const kh = sim.roster.find(u => u.name === 'Khaslana')!
  return { sim, ph, kh, kit }
}

export default (): Case[] => {
  const e0 = transform(0)
  const e2 = transform(2)
  const e2Before = Number(e2.sim.rt(e2.ph).extraLeft)
  e2.kit.onSummonTurn!(e2.sim, e2.kh, e2.ph, e2.sim.rt(e2.ph))
  const e0Before = Number(e0.sim.rt(e0.ph).extraLeft)
  e0.kit.onSummonTurn!(e0.sim, e0.kh, e0.ph, e0.sim.rt(e0.ph))

  // E1 SPD inheritance: 66% + 1.5% per kill, cap 84%. Stats SPD is 100 in this probe.
  const e1 = transform(1, 4)
  const e1NoKills = transform(1, 0)
  const e1Spd = e1.kh.base.spd
  const e1BaseSpd = e1NoKills.kh.base.spd
  const e1ExpectedBase = Math.round(eff(e1NoKills.ph).spd * 0.66)
  const e1ExpectedKills = Math.round(eff(e1.ph).spd * 0.72)

  // Verdict cap (#5): 7 Scourge × 4 = 28 instances, capped to 26 at L10 (11.7 / 0.45).
  const capCase = transform(0)
  capCase.sim.rt(capCase.ph).scourge = 7
  capCase.sim.logLines.length = 0
  capCase.kit.onSummonTurn!(capCase.sim, capCase.kh, capCase.ph, capCase.sim.rt(capCase.ph))
  const verdictLine = capCase.sim.logLines.find(l => l.includes('Stardeath Verdict (7 Scourge'))

  // Killing blow: restore 25% Max HP, launch the final hit, end the transformation.
  const lethal = transform(0)
  const foe = lethal.sim.roster.find(u => u.side === 'enemy')!
  lethal.sim.logLines.length = 0
  lethal.sim.kill(foe, lethal.kh)
  const khGone = !lethal.sim.roster.some(u => u.id === lethal.kh.id)
  const survived = lethal.sim.logLines.some(l => l.includes('survives the killing blow'))

  // A2: Energy Regeneration from a teammate's ability → +1 Coreflame; own energy does nothing.
  const a2 = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }, { kitId: 'natasha' }],
    enemy: { name: 'C70 A2', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  a2.initBattle()
  const ph = a2.roster.find(u => u.kitId === 'phainon')!
  const nat = a2.roster.find(u => u.kitId === 'natasha')!
  a2.rt(ph).coreflame = 3
  a2.currentActor = nat
  a2.gainEnergy(ph, 25)
  const afterTeammate = Number(a2.rt(ph).coreflame)
  a2.currentActor = ph
  a2.gainEnergy(ph, 25)
  const afterSelf = Number(a2.rt(ph).coreflame)

  return [
    t.eq('A3 does not add a second ATK-surge stack at transformation start', e0.sim.rt(e0.ph).surge, 1),
    t.eq('E2 Verdict +4 Scourge adds one extra turn', e2.sim.rt(e2.ph).extraLeft, e2Before),
    t.eq('E0 Verdict does not add an extra turn', e0.sim.rt(e0.ph).extraLeft, e0Before - 1),
    t.ok('E2 grants Physical RES PEN to Khaslana',
      !!e2.kh.buffs.find(b => b.id === 'ph_e2_pen' && b.mods.some(m => m.stat === 'resPen:Physical' && m.value === 0.2))),
    t.eq('E1 inherits 66% SPD with no kills', e1BaseSpd, e1ExpectedBase),
    t.eq('E1 adds 1.5% SPD inheritance per kill (4 kills → 72%)', e1Spd, e1ExpectedKills),
    case_('Verdict #5 caps random instances at Scourge 7', !!verdictLine && verdictLine.includes('26 hits'), verdictLine ?? 'no line'),    case_('Khaslana survives a killing blow and ends the transformation', khGone && survived && !lethal.sim.rt(lethal.ph).territory, `gone=${khGone} survived=${survived} territory=${lethal.sim.rt(lethal.ph).territory}`),
    t.eq('A2 teammate Energy Regeneration grants +1 Coreflame', afterTeammate, 4),
    t.eq('A2 own Energy does not grant Coreflame', afterSelf, 4),
  ]
}
