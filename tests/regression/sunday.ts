/**
 * C58 sunday — Ultimate "Ode to Caress and Cicatrix". "The Beatified" only takes effect on the most
 * recent Ultimate target, prefers damage-oriented allies, and is dispelled when Sunday is knocked down.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'sunday', stats: { hp: 6000, atk: 1200, def: 800, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 2000, def: 800, spd: 90 } },
      { kitId: 'pela', stats: { hp: 5000, atk: 1500, def: 800, spd: 95 } },
    ],
    enemy: { name: 'C38 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const sun = sim.roster.find(u => u.kitId === 'sunday')!
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!
  const pela = sim.roster.find(u => u.kitId === 'pela')!
  sim.addBuff(bronya, { id: 'beatified', name: 'The Beatified', mods: [], turns: 3 })
  sim.addBuff(pela, { id: 'beatified', name: 'The Beatified', mods: [], turns: 3 })

  sun.energy = sun.maxEnergy
  sim.kits.get('sunday')!.perform(sim, sun, { kind: 'ult' }, sim.rt(sun))
  const beatified = () => [bronya, pela].filter(a => a.buffs.some(b => b.id === 'beatified')).length
  const afterUlt = beatified()

  sim.kits.get('sunday')!.onUnitDeath!(sim, sun, sim.rt(sun))
  const afterDeath = beatified()

  const pick = prepareBattle({
    team: [
      { kitId: 'sunday', stats: { hp: 6000, atk: 1200, def: 800, spd: 100 } },
      { kitId: 'danhengperman', stats: { hp: 12000, atk: 9000, def: 900, spd: 110 } },
      { kitId: 'danhengil', stats: { hp: 12000, atk: 2000, def: 900, spd: 110 } },
    ],
    enemy: { name: 'C58 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  pick.initBattle()
  const pickSun = pick.roster.find(u => u.kitId === 'sunday')!
  const pickDhil = pick.roster.find(u => u.kitId === 'danhengil')!
  const pickDhpt = pick.roster.find(u => u.kitId === 'danhengperman')!
  pickSun.energy = pickSun.maxEnergy
  pick.kits.get('sunday')!.perform(pick, pickSun, { kind: 'ult' }, pick.rt(pickSun))
  const onDhil = pickDhil.buffs.some(b => b.id === 'beatified')
  const onDhpt = pickDhpt.buffs.some(b => b.id === 'beatified')

  const overflow = prepareBattle({
    team: [
      { kitId: 'sunday', eidolon: 6, stats: { hp: 6000, atk: 1200, def: 800, spd: 100 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 900, spd: 115 } },
    ],
    enemy: { name: 'C58 Crit Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  overflow.initBattle()
  const ovSun = overflow.roster.find(u => u.kitId === 'sunday')!
  const ovTarget = overflow.roster.find(u => u.kitId === 'seele')!
  overflow.addBuff(ovTarget, { id: 'probe_cr', name: 'Probe CR', mods: [{ stat: 'critRate', value: 0.9 }], turns: Infinity })
  overflow.kits.get('sunday')!.perform(overflow, ovSun, { kind: 'skill', targetId: ovTarget.id }, overflow.rt(ovSun))
  const talent6 = ovTarget.buffs.find(b => b.id === 'sunday_talent')
  const cd6 = ovTarget.buffs.find(b => b.id === 'sunday_cr2cd')
  const expectedCd = Math.max(0, eff(ovTarget).critRate - 1) * 2

  return [
    t.eq('Beatified only on the most recent Ultimate target', afterUlt, 1),
    t.eq('Sunday death dispels Beatified from all allies', afterDeath, 0),
    t.ok('Sunday Ultimate prefers damage-path ally over higher-ATK Preservation', onDhil && !onDhpt, `dhil=${onDhil} dhpt=${onDhpt}`),
    t.eq('E6 Talent stacks up to 3', talent6?.maxStacks, 3),
    t.ok('E6 CR overflow converts to CRIT DMG at 2% per 1% excess',
      !!cd6 && Math.abs((cd6.mods.find(m => m.stat === 'critDmg')?.value ?? -1) - expectedCd) < 1e-9,
      `cd=${String(cd6?.mods.find(m => m.stat === 'critDmg')?.value)} expected=${expectedCd} cr=${eff(ovTarget).critRate}`),
  ]
}
