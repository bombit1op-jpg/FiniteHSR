/**
 * C40 Cipher re-audit: raw 140601/140602/140603/140604/140607 + A0/A2/A3/E1..E6.
 * Focused probes for Patron, tally sources/overflow, Ultimate True split, Blast scope,
 * manual targeting and E4 once-per-attack.
 */
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import type { Unit } from '../../src/core/entities/Unit'
import type { DoT } from '../../src/core/effects/Buff'
import { t, type Case } from '../suites'

const DPS = { hp: 20000, atk: 2000, def: 600, spd: 120 }
const enemy = (count: number, hp = 1_000_000): EnemySpec => ({
  name: 'E', count, hp, spd: 90, level: 80, toughness: 0,
  weaknesses: ['Quantum'], atk: 100,
})
const ev = (sim: ReturnType<typeof prepareBattle>, type: string) => sim.logger.events.filter(e => e.type === type)
const p = (e: unknown): Record<string, unknown> => (e as { payload?: Record<string, unknown> }).payload ?? {}
const targets = (sim: ReturnType<typeof prepareBattle>, type: string, label?: string) =>
  ev(sim, type).filter(e => !label || p(e).label === label).map(e => (e as { target?: string }).target)
const amount = (e: unknown): number => Number(p(e).amount ?? 0)

export default (): Case[] => {
  const cases: Case[] = []

  // 1. Patron at battle start + Technique 200% tally boost; raw Technique has no toughness.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: { ...DPS, spd: 120 } }], enemy: enemy(2), cycles: 1, seed: 7, log: { debug: 7 }, techniques: ['cipher'] })
    const foes = sim.roster.filter(u => u.side === 'enemy')
    const before = new Map(foes.map(u => [u.id, u.hp]))
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const rt = sim.rt(u)
    const patron = String(rt.cipherPatron ?? '')
    const other = foes.find(e => e.id !== patron)!
    const loss = (e: Unit) => (before.get(e.id) ?? e.hp) - e.hp
    const expected = Math.round(loss(foes.find(e => e.id === patron)!) * 0.12 * 3) + Math.round(loss(other) * 0.08)
    cases.push(t.ok('C40 Patron initialised before Technique', !!patron && sim.find(patron) != null))
    cases.push(t.eq('C40 Technique tally: Patron 12%x3 + other 8%', rt.cipherTally, expected))
    cases.push(t.ok('C40 Technique deals no Toughness', ev(sim, 'HIT_START').filter(e => p(e).label === 'Puss in Boots').every(e => p(e).toughDmg === 0)))
  }

  // 2. Ultimate: 5 equal first-True instances, 75% distributed only across primary+adjacent.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(4), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const foes = sim.roster.filter(x => x.side === 'enemy')
    const main = foes[1]!
    u.energy = u.maxEnergy
    sim.rt(u).cipherTally = 4000
    sim.kits.get('cipher')!.perform(sim, u, { kind: 'ult', targetId: main.id }, sim.rt(u))
    const truths = ev(sim, 'DAMAGE_DEALT').filter(e => (e as { attackType?: string }).attackType === 'true')
    const mainTrue = truths.filter(e => (e as { target?: string }).target === main.name).map(amount)
    const adjTrue = foes[2]!.name
    cases.push(t.eq('C40 Ult first True = 5x200 on main', mainTrue.filter(v => v === 200).length, 5))
    cases.push(t.eq('C40 Ult main also gets one 75% share', mainTrue.filter(v => v === 1000).length, 1))
    cases.push(t.eq('C40 Ult adjacent gets one 1000 True share', truths.filter(e => (e as { target?: string }).target === adjTrue).map(amount), [1000]))
    cases.push(t.ok('C40 Ult Blast excludes far target', !targets(sim, 'HIT_START', 'Yours Truly (adj)').includes(foes[3]!.name) && !truths.some(e => (e as { target?: string }).target === foes[3]!.name)))
  }

  // 3. Skill: manual target honoured; Weaken/damage only primary+adjacent; ATK buff renamed.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(4), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const foes = sim.roster.filter(x => x.side === 'enemy')
    const main = foes[1]!
    sim.kits.get('cipher')!.perform(sim, u, { kind: 'skill', targetId: main.id }, sim.rt(u))
    const weaken = ev(sim, 'DEBUFF_APPLIED').filter(e => p(e).id === 'cipher_weaken').map(e => (e as { target?: string }).target)
    const mainHits = ev(sim, 'HIT_START').filter(e => p(e).label === 'Jackpot (main)').map(e => (e as { target?: string }).target)
    const adjHits = ev(sim, 'HIT_START').filter(e => p(e).label === 'Jackpot (adj)').map(e => (e as { target?: string }).target)
    cases.push(t.eq('C40 Skill designated target becomes Patron', sim.rt(u).cipherPatron, main.id))
    cases.push(t.eq('C40 Skill main target = manual target', mainHits.every(x => x === main.name), true))
    cases.push(t.eq('C40 Skill Weaken scope = primary+adjacent', weaken.sort(), [foes[0]!.name, foes[1]!.name, foes[2]!.name].sort()))
    cases.push(t.eq('C40 Skill adjacency hits = 2', adjHits.sort(), [foes[0]!.name, foes[2]!.name].sort()))
    cases.push(t.ok('C40 Skill does not hit far target', !ev(sim, 'DAMAGE_DEALT').some(e => (e as { target?: string }).target === foes[3]!.name)))
    cases.push(t.ok('C40 Cipher ATK buff id renamed', sim.buffLog.some(b => b.id === 'cipher_skill_atk' && b.mods?.some(m => m.stat === 'atkPct' && Math.abs(m.value - 0.3) < 1e-9))))
    cases.push(t.ok('C40 Cipher no longer writes Sparkle cipher_atk id', !sim.buffLog.some(b => b.id === 'cipher_atk')))
  }

  // 4. Basic honours manual target.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(3), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const target = sim.roster.filter(x => x.side === 'enemy')[2]!
    sim.kits.get('cipher')!.perform(sim, u, { kind: 'basic', targetId: target.id }, sim.rt(u))
    cases.push(t.eq('C40 Basic honours targetId', ev(sim, 'HIT_START').filter(e => p(e).label === 'Missed Catch').map(e => (e as { target?: string }).target), [target.name]))
  }

  // 5. Lethal hit: only non-overflow portion is tallied.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(1, 100), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const foe = sim.roster.find(x => x.side === 'enemy')!
    sim.kits.get('cipher')!.perform(sim, u, { kind: 'basic', targetId: foe.id }, sim.rt(u))
    cases.push(t.eq('C40 lethal hit tallies non-overflow only', sim.rt(u).cipherTally, 12))
  }

  // 6. Non-True DoT/Break/Add tally to Patron.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(1), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const foe = sim.roster.find(x => x.side === 'enemy')!
    const rt = sim.rt(u)
    rt.cipherTally = 0
    const kit = sim.kits.get('cipher')!
    kit.onDoTTick!(sim, u, foe, {} as DoT, rt, u, 1000)
    kit.onBreak!(sim, u, foe, rt, 1000)
    kit.onAdditionalDamage!(sim, u, foe, rt, 1000, 1000)
    cases.push(t.eq('C40 DoT+Break+Add tally 12% each', rt.cipherTally, 360))
  }

  // 7. E1/A0/E6 composition and E6 16% only on Cipher Talent FUA.
  {
    const mk = (eidolon: number) => {
      const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS, eidolon }, { kitId: 'danheng', stats: DPS }], enemy: enemy(2), cycles: 1, seed: 7, log: { debug: 7 } })
      sim.initBattle()
      const u = sim.roster.find(x => x.kitId === 'cipher')!
      const ally = sim.roster.find(x => x.kitId === 'danheng')!
      const foes = sim.roster.filter(x => x.side === 'enemy')
      const patron = sim.roster.find(x => x.id === sim.rt(u).cipherPatron)!
      return { sim, u, ally, foes, patron, rt: sim.rt(u), kit: sim.kits.get('cipher')! }
    }
    const e1 = mk(1)
    e1.rt.cipherTally = 0
    e1.kit.onAfterAttack!(e1.sim, e1.u, e1.foes.find(x => x.id !== e1.patron.id)!, 'basic', e1.rt, 1000, undefined, undefined, 1000)
    cases.push(t.eq('C40 E1 scales A2 off-Patron tally', e1.rt.cipherTally, 120))

    const e6a = mk(6)
    e6a.rt.cipherTally = 0
    e6a.patron.dead = true
    e6a.kit.onAfterAttack!(e6a.sim, e6a.u, e6a.patron, 'fua', e6a.rt, 1000, undefined, undefined, 1000)
    cases.push(t.eq('C40 E1+E6 Cipher FUA tally = (12%+16%)x1.5', e6a.rt.cipherTally, 420))

    const e6b = mk(6)
    e6b.rt.cipherTally = 0
    e6b.patron.dead = true
    e6b.kit.onAfterAttack!(e6b.sim, e6b.ally, e6b.patron, 'fua', e6b.rt, 1000, undefined, undefined, 1000)
    cases.push(t.eq('C40 E6 16% not applied to other ally FUA', e6b.rt.cipherTally, 180))
  }

  // 8. E4 once per attack-target, not per hit.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS, eidolon: 4 }, { kitId: 'danheng', stats: DPS }], enemy: enemy(1), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const ally = sim.roster.find(x => x.kitId === 'danheng')!
    const foe = sim.roster.find(x => x.side === 'enemy')!
    sim.rt(u).cipherFuaCount = 1
    sim.hit(ally, foe, { type: 'basic', elem: 'Physical', mult: 1, label: 'probe 1' })
    sim.hit(ally, foe, { type: 'basic', elem: 'Physical', mult: 1, label: 'probe 2' })
    cases.push(t.eq('C40 E4 once per attack-target', ev(sim, 'DAMAGE_DEALT').filter(e => p(e).label === 'E4 add DMG').length, 1))
  }

  // 9. Patron reselects after a killing hit.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: { ...DPS, atk: 100000 } }], enemy: enemy(2), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const foes = sim.roster.filter(x => x.side === 'enemy')
    const patron = sim.roster.find(x => x.id === sim.rt(u).cipherPatron)!
    const other = foes.find(x => x.id !== patron.id)!
    sim.hit(u, patron, { type: 'basic', elem: 'Quantum', mult: 100, label: 'kill patron' })
    cases.push(t.eq('C40 Patron reselects after death', sim.rt(u).cipherPatron, other.id))
  }

  // 10. A0 CRIT threshold is live.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(1), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const rt = sim.rt(u)
    const kit = sim.kits.get('cipher')!
    const hasA0 = () => u.buffs.find(b => b.id === 'cipher_a0')?.mods.find(m => m.stat === 'critRate')?.value
    sim.addBuff(u, { id: 'probe_spd_a', name: 'probe', mods: [{ stat: 'spdFlat', value: 30 }], turns: 99 })
    kit.onTurnStart!(sim, u, rt)
    cases.push(t.eq('C40 A0 gains +25% CRIT at SPD>=140', hasA0(), 0.25))
    sim.addBuff(u, { id: 'probe_spd_b', name: 'probe', mods: [{ stat: 'spdFlat', value: 30 }], turns: 99 })
    kit.onTurnStart!(sim, u, rt)
    cases.push(t.eq('C40 A0 upgrades to +50% CRIT at SPD>=170', hasA0(), 0.5))
    sim.removeBuff(u, 'probe_spd_a')
    sim.removeBuff(u, 'probe_spd_b')
    kit.onTurnStart!(sim, u, rt)
    cases.push(t.eq('C40 A0 drops below threshold', hasA0(), undefined))
  }

  // 11. A3 aura on later wave/spawn and cleanup on Cipher death.
  {
    const sim = prepareBattle({ team: [{ kitId: 'cipher', stats: DPS }], enemy: enemy(1), cycles: 1, seed: 7, log: { debug: 7 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'cipher')!
    const kit = sim.kits.get('cipher')!
    const late = sim.addEnemy({ name: 'Late', hp: 1000, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 10 })
    kit.onWaveStart!(sim, u, sim.rt(u))
    cases.push(t.ok('C40 A3 aura reaches later wave enemy', late.buffs.some(b => b.id === 'cipher_a6' && b.mods.some(m => m.stat === 'vulnAll' && Math.abs(m.value - 0.4) < 1e-9))))
    const killer = sim.roster.find(x => x.side === 'enemy')!
    sim.kill(killer, u)
    cases.push(t.ok('C40 A3 aura ends when Cipher dies', sim.roster.filter(x => x.side === 'enemy').every(e => !e.buffs.some(b => b.id === 'cipher_a6'))))
  }

  return cases
}
