/**
 * P2.01 Event fanout (KitDef): global kit hooks receive the listener's own runtime and only fire
 * for living ally characters on the roster. Pins Energy, Flat Energy, Certified Banger gain/expiry
 * listener sets and per-listener ctx identity.
 */
import { prepareBattle } from '../../src/core/battle'
import type { KitDef, KitRuntime } from '../../src/core/kit'
import { case_, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
type Hook = 'onAllyEnergy' | 'onCbGain' | 'onCbEnd'

const stats = { hp: 8000, atk: 3000, def: 1000, spd: 120 }
const foe = { name: 'Foe A', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 180, weaknesses: ['Physical'] as never, atk: 60 }

function make(): Sim {
  const sim = prepareBattle({
    team: [
      { ...stats, kitId: 'luocha' },
      { ...stats, kitId: 'pela' },
    ],
    enemy: foe,
    cycles: 1,
    seed: 7,
  })
  sim.initBattle()
  return sim
}

function unitOf(sim: Sim, kitId: string) {
  return sim.roster.find(u => u.kitId === kitId)!
}

function patch(sim: Sim, kitId: string, hook: Hook, heard: string[], ctxs: KitRuntime[]): void {
  const base = sim.kits.get(kitId)!
  const record = (name: string, ctx: KitRuntime) => { heard.push(name); ctxs.push(ctx) }
  if (hook === 'onAllyEnergy')
    sim.kits.set(kitId, { ...base, onAllyEnergy(_s, _u, _a, _g, ctx) { record(kitId, ctx) } })
  else if (hook === 'onCbGain')
    sim.kits.set(kitId, { ...base, onCbGain(_s, _u, _p, ctx) { record(kitId, ctx) } })
  else
    sim.kits.set(kitId, { ...base, onCbEnd(_s, _u, _p, ctx) { record(kitId, ctx) } })
}

function patchAbsent(sim: Sim, hook: Hook, heard: string[]): void {
  const kit = { id: 'probe_absent', name: 'Absent', elem: 'Physical', energyMax: 100, base: {} } as unknown as KitDef
  if (hook === 'onAllyEnergy') kit.onAllyEnergy = () => { heard.push('absent') }
  else if (hook === 'onCbGain') kit.onCbGain = () => { heard.push('absent') }
  else kit.onCbEnd = () => { heard.push('absent') }
  sim.kits.set(kit.id, kit)
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const sim = make()
    const lc = unitOf(sim, 'luocha')
    const pela = unitOf(sim, 'pela')
    const heard: string[] = []
    const ctxs: KitRuntime[] = []
    patch(sim, 'luocha', 'onAllyEnergy', heard, ctxs)
    patch(sim, 'pela', 'onAllyEnergy', heard, ctxs)
    patchAbsent(sim, 'onAllyEnergy', heard)
    sim.gainEnergy(lc, 10, 'probe')
    cases.push(case_('P2.01 A1 onAllyEnergy hears only living roster kits with per-listener ctx',
      JSON.stringify(heard) === JSON.stringify(['luocha', 'pela'])
        && ctxs[0] === sim.rt(lc) && ctxs[1] === sim.rt(pela),
      JSON.stringify({ heard, ctxOk: [ctxs[0] === sim.rt(lc), ctxs[1] === sim.rt(pela)] })))
    heard.length = 0
    ctxs.length = 0
    sim.gainEnergyFlat(lc, 10)
    cases.push(case_('P2.01 A2 onAllyEnergy flat path uses same listener set and ctx',
      JSON.stringify(heard) === JSON.stringify(['luocha', 'pela'])
        && ctxs[0] === sim.rt(lc) && ctxs[1] === sim.rt(pela),
      JSON.stringify({ heard, ctxOk: [ctxs[0] === sim.rt(lc), ctxs[1] === sim.rt(pela)] })))
    lc.dead = true
    heard.length = 0
    ctxs.length = 0
    sim.gainEnergy(pela, 10, 'probe-dead')
    cases.push(case_('P2.01 A3 dead ally kit excluded from onAllyEnergy fanout',
      JSON.stringify(heard) === JSON.stringify(['pela']) && ctxs[0] === sim.rt(pela),
      JSON.stringify({ heard })))
  }

  {
    const sim = make()
    const lc = unitOf(sim, 'luocha')
    const pela = unitOf(sim, 'pela')
    const heard: string[] = []
    const ctxs: KitRuntime[] = []
    patch(sim, 'luocha', 'onCbGain', heard, ctxs)
    patch(sim, 'pela', 'onCbGain', heard, ctxs)
    patchAbsent(sim, 'onCbGain', heard)
    sim.addCb(lc, 5, 2)
    cases.push(case_('P2.01 B1 onCbGain hears only living roster kits with per-listener ctx',
      JSON.stringify(heard) === JSON.stringify(['luocha', 'pela'])
        && ctxs[0] === sim.rt(lc) && ctxs[1] === sim.rt(pela),
      JSON.stringify({ heard, ctxOk: [ctxs[0] === sim.rt(lc), ctxs[1] === sim.rt(pela)] })))
  }

  {
    const sim = make()
    const lc = unitOf(sim, 'luocha')
    const pela = unitOf(sim, 'pela')
    const heard: string[] = []
    const ctxs: KitRuntime[] = []
    patch(sim, 'luocha', 'onCbEnd', heard, ctxs)
    patch(sim, 'pela', 'onCbEnd', heard, ctxs)
    patchAbsent(sim, 'onCbEnd', heard)
    sim.addCb(lc, 5, 1)
    heard.length = 0
    ctxs.length = 0
    sim.endTick(lc)
    cases.push(case_('P2.01 B2 onCbEnd hears only living roster kits with per-listener ctx',
      JSON.stringify(heard) === JSON.stringify(['luocha', 'pela'])
        && ctxs[0] === sim.rt(lc) && ctxs[1] === sim.rt(pela),
      JSON.stringify({ heard, ctxOk: [ctxs[0] === sim.rt(lc), ctxs[1] === sim.rt(pela)] })))
  }

  return cases
}
