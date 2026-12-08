/**
 * C55 Robin — Concerto: teammates immediately act, Robin is CC-immune, the Ultimate
 * Additional DMG and Tonal Resonance Energy fire once per ally attack (not per hit).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'robin', stats: { hp: 6000, atk: 1500, def: 900, spd: 110 }, energyStartFrac: 1 },
      { kitId: 'seele', stats: { hp: 8000, atk: 1500, def: 800, spd: 110 } },
      { kitId: 'bronya', stats: { hp: 7000, atk: 1200, def: 800, spd: 100 } },
    ],
    enemy: { name: 'C55 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const robin = sim.roster.find(u => u.kitId === 'robin')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const bronya = sim.roster.find(u => u.kitId === 'bronya')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('robin')!
  const cases: Case[] = []

  kit.perform(sim, robin, { kind: 'ult' }, sim.rt(robin))
  const concerto = robin.buffs.find(b => b.id === 'robin_concerto')
  const ccImmune = concerto?.mods.some(m => m.stat === 'controlRes' && m.value >= 1)
  cases.push(t.ok('Concerto starts and grants Robin Crowd Control immunity', sim.rt(robin).concerto === true && !!ccImmune))
  cases.push(t.ok('Concerto makes teammates immediately act (AV 0)', seele.av === 0 && bronya.av === 0,
    `seele=${seele.av} bronya=${bronya.av}`))

  // One 5-hit ally attack: Ultimate Additional DMG and Talent Energy must fire once, not per hit.
  robin.energy = 0
  const mark = sim.logger.events.length
  sim.hit(seele, foe, { type: 'basic', elem: 'Physical', mult: 1, toughDmg: 10, split: [0.2, 0.2, 0.2, 0.2, 0.2] })
  const ev = sim.logger.events.slice(mark) as any[]
  const additional = ev.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Vox Harmonique (Additional)')
  const energy = ev.filter(e => e.type === 'ENERGY_GAIN' && e.targetId === robin.id)
  cases.push(t.eq('Concerto Additional DMG fires once per attack, not per hit', additional.length, 1))
  cases.push(t.eq('Tonal Resonance restores Energy once per attack, not per hit', energy.length, 1))

  return cases
}
