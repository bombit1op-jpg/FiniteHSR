/**
 * C03 firefly — per hsr-data/characters.json:
 *   1131004 Chrysalid Pyronexus: DMG reduction ramps with lost HP (max at ≤20%); on reaching max
 *     Energy, dispel all debuffs on SAM.
 *   E1: the Enhanced Skill costs no SP (usable at 0 SP).
 *   E2: at most one extra turn per SAM turn (resets at her turn start).
 */
import { prepareBattle, runBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
type BuffLike = { id: string; mods: Array<{ stat: string; value: number }> }
const mitOf = (u: { buffs: unknown[] }): number | undefined =>
  (u.buffs as BuffLike[]).find(b => b.id === 'ff_mit')?.mods.find(m => m.stat === 'mitigation')?.value

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'firefly', energyStartFrac: 1, eidolon: 6, stats: { hp: 12000, atk: 2200, def: 800, spd: 134, critRate: 0.5, critDmg: 1.5 } }],
    enemy: { name: 'C03 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ff = sim.roster.find(u => u.kitId === 'firefly')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('firefly')!
  const cases: Case[] = []

  // --- HP-scaled DMG reduction (outside CC) ---
  ff.hp = ff.maxHp
  kit.onAllyHit!(sim, foe, ff, 0, sim.rt(ff))
  const fullMit = mitOf(ff)
  ff.hp = Math.floor(ff.maxHp * 0.1)
  kit.onAllyHit!(sim, foe, ff, 0, sim.rt(ff))
  const lowMit = mitOf(ff)
  cases.push(t.ok('no DMG-reduction buff at full HP', fullMit === undefined, `${fullMit}`))
  cases.push(t.ok('DMG reduction ramps up at ≤20% HP (max effect)', (lowMit ?? 0) > 0, `${lowMit}`))

  // --- energy full → dispel all debuffs ---
  ff.hp = ff.maxHp
  sim.addBuff(ff, { id: 'ff_probe_debuff', name: 'probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  ff.energy = ff.maxEnergy - 10
  sim.gainEnergy(ff, 100)
  cases.push(t.ok('reaching max Energy dispels all debuffs on SAM',
    ff.energy >= ff.maxEnergy && !ff.buffs.some(b => b.id === 'ff_probe_debuff'), `energy=${ff.energy}`))

  // --- E1: Enhanced Skill costs no SP (usable at 0 SP) ---
  sim.addBuff(ff, { id: 'cc_state', name: 'Complete Combustion', mods: [] })
  while (sim.sp() > 0) sim.spendSp(1)
  const spBefore = sim.sp()
  const choice = kit.decide(sim, ff, sim.rt(ff))
  const mark = sim.logger.events.length
  kit.perform(sim, ff, { kind: 'skill' }, sim.rt(ff))
  const deathstar = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Deathstar Overload').length
  cases.push(t.ok('E1 Enhanced Skill fires at 0 SP and spends none', deathstar > 0 && sim.sp() === spBefore, `hits=${deathstar} sp=${sim.sp()}`))
  cases.push(t.eq('E1 makes auto choose the free Enhanced Skill at 0 SP', choice.kind, 'skill'))

  // --- E2: at most one extra turn per turn ---
  sim.rt(ff).ffE2Used = false
  const beforeTurn = (sim.logger.events as Ev[]).filter(e => e.type === 'EXTRA_TURN' && (e as { target?: string }).target === ff.name).length
  kit.onBreak!(sim, ff, foe, sim.rt(ff))
  kit.onBreak!(sim, ff, foe, sim.rt(ff))
  const afterTurn = (sim.logger.events as Ev[]).filter(e => e.type === 'EXTRA_TURN' && (e as { target?: string }).target === ff.name).length
  cases.push(t.eq('E2 grants at most one extra turn per turn', afterTurn - beforeTurn, 1))

  // Out-of-turn Ult: the 100% advance must pull Firefly's next action immediately.
  const auto = runBattle({
    team: [{ kitId: 'firefly', eidolon: 2, energyStartFrac: 1, stats: { spd: 150, hp: 8000, atk: 2000 } }],
    enemy: { name: 'C03 Auto Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  const autoFf = auto.roster.find(u => u.kitId === 'firefly')!
  const starts = auto.logger.events.filter(e => e.type === 'ACTION_START' && e.sourceId === autoFf.id)
  const ultIdx = starts.findIndex(e => (e.payload as { action?: string }).action === 'ultimate')
  const ult = starts[ultIdx]
  const next = starts[ultIdx + 1]
  cases.push(t.ok('Ultimate 100% advance pulls the immediate next Firefly action',
    !!ult && !!next && Math.abs(next.time - ult.time) < 1e-9,
    `ult=${ult?.time ?? 'missing'} next=${next?.time ?? 'missing'}`))

  // Normal Skill: 40% Max HP cost, 60% Max Energy regen, next-action advance 25%.
  const skillSim = prepareBattle({
    team: [{ kitId: 'firefly', stats: { hp: 12000, atk: 2200, def: 800, spd: 134 } }],
    enemy: { name: 'C03 Skill Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  skillSim.initBattle()
  const sff = skillSim.roster.find(u => u.kitId === 'firefly')!
  const sKit = skillSim.kits.get('firefly')!
  sff.hp = sff.maxHp
  sff.energy = 0
  sKit.perform(skillSim, sff, { kind: 'skill', targetId: skillSim.livingEnemiesOf(sff)[0].id }, skillSim.rt(sff))
  cases.push(t.ok('Normal Skill costs 40% Max HP, restores 60% Max Energy, advances 25%',
    sff.hp === Math.round(sff.maxHp * 0.6) &&
    sff.energy === sff.maxEnergy * 0.6 &&
    skillSim.rt(sff).pendingAdvancePct === 0.25,
    `hp=${sff.hp}/${sff.maxHp} en=${sff.energy}/${sff.maxEnergy} adv=${skillSim.rt(sff).pendingAdvancePct}`))

  return cases
}
