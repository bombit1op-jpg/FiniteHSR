/**
 * C30 jingliu — Syzygy → Spectral Transmigration. Two Skill casts reach 2 Syzygy and flip her into
 * Spectral Transmigration (enhanced Skill available, CRIT Rate buff), and the enhanced Skill then
 * consumes a Syzygy stack without spending a Skill Point. This pins the state machine + free skill.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'jingliu', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C30 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const jl = sim.roster.find(u => u.kitId === 'jingliu')!
  const kit = sim.kits.get('jingliu')!
  const rt = sim.rt(jl) as Record<string, unknown>

  kit.perform(sim, jl, { kind: 'skill' }, sim.rt(jl))
  kit.perform(sim, jl, { kind: 'skill' }, sim.rt(jl))
  const inSpectral = rt.jlInSpectral === true
  const syzygyBefore = rt.syzygy as number
  const spBefore = sim.sp()
  kit.perform(sim, jl, { kind: 'skill' }, sim.rt(jl)) // enhanced Moon On Glacial River

  return [
    t.eq('Two Skills enter Spectral Transmigration', inSpectral, true),
    t.ok('Enhanced Skill consumes a Syzygy stack', (rt.syzygy as number) < syzygyBefore, `${syzygyBefore} -> ${rt.syzygy}`),
    t.eq('Enhanced Skill costs no Skill Point', sim.sp(), spBefore),
  ]
}
