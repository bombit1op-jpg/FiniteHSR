/**
 * Boss phase transitions: action/attack debuffs and DoTs are cleared, field auras persist,
 * Toughness (including Exo-Toughness bars) is restored fully. Exo-Toughness bars are visible
 * in snapshots and Ruan Mei's Talent Break DMG fires when an Exo-Toughness bar is depleted.
 */
import { prepareBattle } from '../../src/core/battle'
import { advanceEnemyHpPhase } from '../../src/core/enemy/phase'
import { t, type Case } from '../suites'

type Ev = { type: string; targetId?: string; payload?: Record<string, unknown> }
const eventsSince = (sim: ReturnType<typeof prepareBattle>, mark: number): Ev[] =>
  (sim.logger.events as unknown as Ev[]).slice(mark)

export default (): Case[] => {
  const cases: Case[] = []

  {
    const sim = prepareBattle({
      team: [{ kitId: 'ruanmei', stats: { hp: 10000, atk: 2000, def: 600, spd: 120 } }],
      enemy: {
        name: 'Phase Boss', count: 1, hp: 10_000_000, spd: 90, level: 80, toughness: 300,
        weaknesses: ['Fire'], atk: 50, hpPhases: [10_000_000, 20_000_000], rank: 'boss',
      },
      enemyExoToughnessPct: 0.4, cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const ally = sim.roster.find(u => u.side === 'ally')!
    const boss = sim.roster.find(u => u.side === 'enemy')!
    sim.applyToughness(ally, boss, 'Fire', 300, 0)
    const exoFull = boss.exoToughness?.current ?? -1
    sim.applyToughness(ally, boss, 'Ice', 30, 0)
    const exoPartial = boss.exoToughness?.current ?? -1
    sim.addBuff(boss, { id: 'probe_action_def', name: 'Action DEF down', mods: [{ stat: 'defRed', value: 0.2 }], turns: 2, debuff: true })
    sim.addBuff(boss, { id: 'probe_field_aura', name: 'Field aura', mods: [{ stat: 'vulnAll', value: 0.2 }], turns: Infinity, debuff: true, field: true })
    sim.applyDot(boss, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: ally })
    const mark = sim.logger.events.length
    const advanced = advanceEnemyHpPhase(sim, sim.logger, boss)

    cases.push(t.ok('PHASE.AUDIT.001 HP-phase transition happens at lethal boundary', advanced && boss.hpPhaseIndex === 1, `advanced=${advanced} idx=${boss.hpPhaseIndex}`))
    cases.push(t.ok('PHASE.AUDIT.002 action-applied debuff + DoT are cleared on phase transition',
      !boss.buffs.some(b => b.id === 'probe_action_def') && boss.dots.length === 0 && boss.buffs.length <= 2,
      `buffs=${boss.buffs.map(b => b.id).join(',')} dots=${boss.dots.map(d => d.kind).join(',')}`))
    cases.push(t.ok('PHASE.AUDIT.003 field aura debuff persists through phase transition',
      boss.buffs.some(b => b.id === 'probe_field_aura'), boss.buffs.map(b => b.id).join(',')))
    cases.push(t.ok('PHASE.AUDIT.004 Toughness is restored fully and Broken flag cleared',
      !boss.broken && boss.toughness === boss.maxToughness, `broken=${boss.broken} tough=${boss.toughness}/${boss.maxToughness}`))
    cases.push(t.ok('PHASE.AUDIT.005 Exo-Toughness bar is restored to full on phase transition',
      exoFull === 120 && exoPartial === 90 && (boss.exoToughness?.current ?? -1) === exoFull,
      `full=${exoFull} partial=${exoPartial} after=${boss.exoToughness?.current}`))
    cases.push(t.ok('PHASE.AUDIT.006 phase cleanup emits DISPELLED and DOT_EXPIRED events',
      eventsSince(sim, mark).some(e => e.type === 'DISPELLED' && e.payload?.id === 'probe_action_def')
        && eventsSince(sim, mark).some(e => e.type === 'DOT_EXPIRED'),
      JSON.stringify(eventsSince(sim, mark).map(e => e.type))))
  }

  {
    // Cloudflame snapshot visibility + drain on off-weakness attack.
    const sim = prepareBattle({
      team: [{ kitId: 'fugue', stats: { hp: 10000, atk: 1800, def: 600, spd: 120 } }],
      enemy: { name: 'Exo Display Foe', count: 1, hp: 10_000_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Fire'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const fug = sim.roster.find(u => u.kitId === 'fugue')!
    const boss = sim.roster.find(u => u.side === 'enemy')!
    boss.broken = true
    boss.toughness = 0
    const mExo = sim.logger.events.length
    sim.applyToughness(fug, boss, 'Wind', 20, 0) // off-weakness still drains Cloudflame
    const exoEvents = eventsSince(sim, mExo).filter(e => e.type === 'TOUGHNESS_DAMAGE' && e.payload?.exo === true && e.payload?.barId === 'cloudflame')
    const bars = sim.exoToughnessBars(boss)
    const snap = sim.logger.snapshot()
    const snapBars = snap.units[boss.id]?.exoBars ?? []
    cases.push(t.ok('EXO.AUDIT.001 Cloudflame Exo-Toughness bar is exposed in sim + state snapshot',
      bars.some(b => b.id === 'cloudflame' && b.max === 40 && b.current === 20)
        && snapBars.some(b => b.id === 'cloudflame' && b.current === 20 && b.max === 40),
      JSON.stringify({ bars, snapBars })))
    cases.push(t.ok('EXO.AUDIT.002 Exo-Toughness drain emits TOUGHNESS_DAMAGE (exo:true) for combat log/UI',
      exoEvents.length === 1 && Number(exoEvents[0]!.payload?.amount) === 20,
      JSON.stringify(exoEvents.map(e => e.payload))))
  }

  {
    // Legacy enemy Exo-Toughness visibility + RM Talent DMG on both main and exo break.
    const sim = prepareBattle({
      team: [
        { kitId: 'ruanmei', stats: { hp: 10000, atk: 2000, def: 600, spd: 120, be: 1.0 } },
      ],
      enemy: { name: 'Exo RM Foe', count: 1, hp: 10_000_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Ice'], atk: 50 },
      enemyExoToughnessPct: 0.4, cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
    const boss = sim.roster.find(u => u.side === 'enemy')!
    const m0 = sim.logger.events.length
    sim.applyToughness(rm, boss, 'Ice', 100, 0) // main break
    const mainRm = eventsSince(sim, m0).filter(e => e.type === 'BREAK_DAMAGE' && e.payload?.label === 'Somatotypical Helix (Break)').length
    const legacyBar = sim.exoToughnessBars(boss).find(b => b.id === 'exo')
    const m1 = sim.logger.events.length
    sim.applyToughness(rm, boss, 'Ice', 40, 0) // depletes legacy Exo-Toughness (max 40)
    const afterExo = eventsSince(sim, m1)
    const exoBreak = afterExo.some(e => e.type === 'WEAKNESS_BREAK')
    const rmExo = afterExo.filter(e => e.type === 'BREAK_DAMAGE' && e.payload?.label === 'Somatotypical Helix (Break)').length
    cases.push(t.ok('RM.EXO.001 legacy Exo-Toughness bar is exposed with current/max', legacyBar?.max === 40 && legacyBar?.current === 40, JSON.stringify(legacyBar)))
    cases.push(t.ok('RM.EXO.002 Ruan Mei Talent Break DMG fires on main break and on Exo-Toughness break',
      mainRm === 1 && exoBreak && rmExo === 1, `main=${mainRm} exoBreak=${exoBreak} exoRm=${rmExo}`))
  }

  return cases
}
