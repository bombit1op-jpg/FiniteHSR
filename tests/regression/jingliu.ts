/**
 * C35 jingliu — Syzygy → Spectral Transmigration, raw hit shapes, state-dependent
 * availability, any-HP-loss Moonlight, deferred exit, Ult extension, and Technique Freeze.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string; mult?: number; kind?: string } }
const events = (s: { logger: { events: unknown[] } }): Ev[] => s.logger.events as Ev[]

export default (): Case[] => {
  const mk = () => prepareBattle({
    team: [{ kitId: 'jingliu', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } }],
    enemy: { name: 'C35 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })

  const sim = mk()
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

  const av = sim.availableAbilities(jl)
  const spectralAvailability = av.mode === 'spectral' && av.variant.basic === null && av.variant.skill === 'enhanced'

  kit.perform(sim, jl, { kind: 'skill' }, sim.rt(jl))
  kit.perform(sim, jl, { kind: 'skill' }, sim.rt(jl))
  const zeroPending = rt.jlExitPending === true && rt.jlInSpectral === true && (rt.syzygy as number) === 0
  kit.onTurnEnd!(sim, jl, sim.rt(jl))
  const exitedAtTurnEnd = rt.jlInSpectral === false && rt.jlExitPending !== true

  const basicSim = mk()
  basicSim.initBattle()
  const basicJl = basicSim.roster.find(u => u.kitId === 'jingliu')!
  const basicKit = basicSim.kits.get('jingliu')!
  const basicMark = events(basicSim).length
  basicKit.perform(basicSim, basicJl, { kind: 'basic' }, basicSim.rt(basicJl))
  const basicHits = events(basicSim).slice(basicMark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Lucent Moonglow')
  const basicMults = basicHits.map(e => e.payload?.mult ?? NaN)

  const hpSim = prepareBattle({
    team: [
      { kitId: 'jingliu', stats: { hp: 8000, atk: 2000, def: 800, spd: 110 } },
      { kitId: 'danheng', stats: { hp: 6000, atk: 1800, def: 600, spd: 115 } },
    ],
    enemy: { name: 'C35 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  hpSim.initBattle()
  const hpJl = hpSim.roster.find(u => u.kitId === 'jingliu')!
  const hpKit = hpSim.kits.get('jingliu')!
  const hpRt = hpSim.rt(hpJl) as Record<string, unknown>
  hpKit.perform(hpSim, hpJl, { kind: 'skill' }, hpSim.rt(hpJl))
  hpKit.perform(hpSim, hpJl, { kind: 'skill' }, hpSim.rt(hpJl))
  const dh = hpSim.roster.find(u => u.kitId === 'danheng')!
  const moonBefore = (hpRt.jlMoon as number) ?? 0
  hpSim.fireAllyHpLoss(dh, 100)
  const moonAfter = (hpRt.jlMoon as number) ?? 0

  const ultSim = mk()
  ultSim.initBattle()
  const ultJl = ultSim.roster.find(u => u.kitId === 'jingliu')!
  const ultKit = ultSim.kits.get('jingliu')!
  const ultRt = ultSim.rt(ultJl) as Record<string, unknown>
  ultKit.perform(ultSim, ultJl, { kind: 'skill' }, ultSim.rt(ultJl))
  ultKit.perform(ultSim, ultJl, { kind: 'skill' }, ultSim.rt(ultJl))
  for (let i = 0; i < 3; i++) ultKit.perform(ultSim, ultJl, { kind: 'skill' }, ultSim.rt(ultJl))
  const pendingBeforeUlt = ultRt.jlExitPending === true
  ultJl.energy = 140
  ultKit.perform(ultSim, ultJl, { kind: 'ult' }, ultSim.rt(ultJl))
  const ultExtended = pendingBeforeUlt && ultRt.jlExitPending !== true && ultRt.jlInSpectral === true && (ultRt.syzygy as number) >= 1

  const techSim = prepareBattle({
    team: [{ kitId: 'jingliu' }],
    enemy: { name: 'Tech Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 30, weaknesses: ['Ice'], atk: 0 },
    cycles: 1, seed: 7, techniques: ['jingliu'], log: { debug: 5 },
  })
  techSim.initBattle()
  const freezeApplied = events(techSim).some(e => e.type === 'DOT_APPLIED' && e.payload?.kind === 'Freeze')

  return [
    t.eq('Two Skills enter Spectral Transmigration', inSpectral, true),
    t.ok('Enhanced Skill consumes a Syzygy stack', (rt.syzygy as number) < syzygyBefore, `${syzygyBefore} -> ${rt.syzygy}`),
    t.eq('Enhanced Skill costs no Skill Point', sim.sp(), spBefore),
    t.ok('Spectral availability suppresses Basic', spectralAvailability, JSON.stringify(av)),
    t.ok('Basic deals 2 hits (30% + 70%)', basicHits.length === 2, `hits=${basicHits.length}`),
    t.ok('Basic hit multipliers are 0.15 / 0.35 (L6 split)', Math.abs(basicMults[0] - 0.15) < 1e-9 && Math.abs(basicMults[1] - 0.35) < 1e-9, basicMults.join('/')),
    t.ok('Syzygy 0 defers exit to end of turn', zeroPending, `syzygy=${rt.syzygy}`),
    t.ok('onTurnEnd leaves Spectral Transmigration', exitedAtTurnEnd),
    t.ok('Any ally HP loss adds Moonlight', moonAfter > moonBefore, `${moonBefore} -> ${moonAfter}`),
    t.ok('Ultimate before turn end extends Spectral', ultExtended, `syzygy=${ultRt.syzygy}`),
    t.ok('Technique Freeze uses applyDot', freezeApplied),
  ]
}
