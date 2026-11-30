/**
 * P2.05 Buff lifetime: owner/source clocks, tickOnSource, Infinity, and wave/cycle/battle scope. Pins expiry clock bugs.
 */
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; sourceId?: string; targetId?: string; payload?: Record<string, unknown> }

const events = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const count = (sim: Simulator, type: string): number => events(sim).filter(e => e.type === type).length
const last = (sim: Simulator, type: string): Ev | undefined => events(sim).filter(e => e.type === type).at(-1)

export default (): Case[] => {
  const cases: Case[] = []

  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const holder = sim.addChar('pela', 'Lifetime Holder')
  const source = sim.addChar('pela', 'Lifetime Source')
  sim.addBuff(holder, { id: 'lt_source', name: 'Lifetime Source Clock', mods: [], turns: 2, tickOnSource: true, sourceId: source.id })
  sim.addBuff(holder, { id: 'lt_owner', name: 'Lifetime Owner Clock', mods: [], turns: 2, sourceId: source.id })

  const turnsOf = (id: string): number | undefined => holder.buffs.find(b => b.id === id)?.turns
  sim.buffs.expire(holder)
  cases.push(t.truthy('tickOnSource buff ignores holder turn and owner-clock buff ticks',
    turnsOf('lt_source') === 2 && turnsOf('lt_owner') === 1 && count(sim, 'BUFF_EXPIRED') === 0,
    JSON.stringify({ source: turnsOf('lt_source'), owner: turnsOf('lt_owner'), expired: count(sim, 'BUFF_EXPIRED') })))

  sim.buffs.expireOnSource(source)
  cases.push(t.truthy('tickOnSource buff ticks exactly once on source turn',
    turnsOf('lt_source') === 1 && turnsOf('lt_owner') === 1 && count(sim, 'BUFF_EXPIRED') === 0,
    JSON.stringify({ source: turnsOf('lt_source'), owner: turnsOf('lt_owner'), expired: count(sim, 'BUFF_EXPIRED') })))

  sim.buffs.expire(holder)
  sim.buffs.expireOnSource(source)
  const expiry = last(sim, 'BUFF_EXPIRED')
  cases.push(t.truthy('source-clock expiry emits one BUFF_EXPIRED and removes the buff',
    turnsOf('lt_source') === undefined && turnsOf('lt_owner') === undefined &&
    count(sim, 'BUFF_EXPIRED') === 2 && expiry?.sourceId === source.id && expiry.targetId === holder.id &&
    expiry.payload?.id === 'lt_source',
    JSON.stringify({ source: turnsOf('lt_source'), owner: turnsOf('lt_owner'), expired: count(sim, 'BUFF_EXPIRED'), last: expiry })))

  sim.addBuff(holder, { id: 'lt_inf', name: 'Lifetime Infinity', mods: [], turns: Infinity, tickOnSource: true, sourceId: source.id })
  for (let i = 0; i < 5; i++) sim.buffs.expireOnSource(source)
  cases.push(t.truthy('Infinity buff never ticks on owner or source clock',
    holder.buffs.find(b => b.id === 'lt_inf')?.turns === Infinity,
    JSON.stringify(holder.buffs.find(b => b.id === 'lt_inf'))))

  const waveSim = prepareBattle({
    team: [{ kitId: 'pela', stats: { hp: 8000, atk: 3000, def: 1000, spd: 120 } }],
    enemy: { name: 'Foe A', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 180, weaknesses: ['Physical'], atk: 60 },
    enemyWaves: [
      [{ name: 'Foe A', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 180, weaknesses: ['Physical'], atk: 60 }],
      [{ name: 'Foe B', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 180, weaknesses: ['Physical'], atk: 60 }],
    ],
    cycles: 2,
    seed: 7,
  })
  waveSim.initBattle()
  const ally = waveSim.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  waveSim.addBuff(ally, { id: 'lt_wave', name: 'Lifetime Wave', mods: [], turns: 2 })
  waveSim.addBuff(ally, { id: 'lt_battle', name: 'Lifetime Battle', mods: [], turns: Infinity })
  const before = { wave: waveSim.wave, turns: ally.buffs.find(b => b.id === 'lt_wave')?.turns, infinity: ally.buffs.find(b => b.id === 'lt_battle')?.turns }
  ;(waveSim as unknown as { engine: { advanceWave(): void } }).engine.advanceWave()
  waveSim.fireCycle('end', 0)
  waveSim.fireCycle('start', 1)
  const after = { wave: waveSim.wave, turns: ally.buffs.find(b => b.id === 'lt_wave')?.turns, infinity: ally.buffs.find(b => b.id === 'lt_battle')?.turns }
  cases.push(t.truthy('wave and cycle transitions preserve ally buff duration and battle-scope Infinity',
    before.wave === 1 && before.turns === 2 && before.infinity === Infinity &&
    after.wave === 2 && after.turns === 2 && after.infinity === Infinity,
    JSON.stringify({ before, after })))

  return cases
}
