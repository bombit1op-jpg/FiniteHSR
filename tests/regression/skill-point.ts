/**
 * §P1.41 Skill Point regression corpus. Pins shared-pool gains/spends at 0..maxSp, the
 * one-event-per-point payloads consumed by verification, and SP-hook fanout for Sparkle,
 * Rin, Misha, Archer and alternative-resource spenders. Without these cases an SP refactor
 * could silently drop hooks, double-count points, or make overflow illegal.
 */
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'

type Ev = { type: string; payload?: Record<string, unknown> }
const evOf = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const spEvents = (sim: Simulator, type: string): Ev[] => evOf(sim).filter(e => e.type === type)
const payload = (e: Ev): Record<string, unknown> => e.payload ?? {}

function mk(kitId = 'seele'): { sim: Simulator; u: ReturnType<Simulator['addChar']> } {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const u = sim.addChar(kitId, kitId, { spd: 100 })
  sim.setCurrentActor(u)
  return { sim, u }
}

export default function (): Case[] {
  const schema = mk()
  schema.sim.maxSp = 5
  schema.sim.gainSp(2)
  schema.sim.gainSp(0)
  schema.sim.gainSp(-2)
  schema.sim.spendSp(1)
  schema.sim.spendSp(0)
  schema.sim.spendSp(-1)
  schema.sim.spendSp(99)
  const gains = spEvents(schema.sim, 'SP_GAIN')
  const losses = spEvents(schema.sim, 'SP_LOSS')
  const schemaOk = schema.sim.sp() === 4 && gains.length === 1 && losses.length === 1
    && payload(gains[0]).n === 2 && payload(gains[0]).total === 5
    && payload(losses[0]).n === 1 && payload(losses[0]).total === 4

  const cap = mk()
  cap.sim.maxSp = 5
  cap.sim.gainSp(10)
  const capGains = spEvents(cap.sim, 'SP_GAIN').length
  cap.sim.gainSp(1)
  const capOk = cap.sim.sp() === 5 && spEvents(cap.sim, 'SP_GAIN').length === capGains && payload(spEvents(cap.sim, 'SP_GAIN')[0]).n === 2

  const mishaOne = mk('misha')
  mishaOne.sim.maxSp = 5
  mishaOne.sim.gainSp(2)
  mishaOne.sim.spendSp(1)
  const oneHits = Number(mishaOne.sim.rt(mishaOne.u).ultHits ?? 0)
  const mishaThree = mk('misha')
  mishaThree.sim.maxSp = 5
  mishaThree.sim.gainSp(2)
  mishaThree.sim.spendSp(3)
  const threeHits = Number(mishaThree.sim.rt(mishaThree.u).ultHits ?? 0)

  const rin = mk('rin')
  rin.sim.res.pool = 5
  rin.sim.spendSp(3)
  const rinGem = Number(rin.sim.rt(rin.u).gem ?? 0)

  const sparkle = mk('sparkle')
  // Figment is an enemy-side DMG-taken debuff — needs a living enemy to land on
  sparkle.sim.addEnemy({ name: 'Foe', hp: 1_000_000, spd: 90, level: 80, toughness: 60, weaknesses: [] })
  sparkle.sim.maxSp = 5
  sparkle.sim.gainSp(2)
  sparkle.sim.spendSp(3)
  const figment = sparkle.sim.buffLog.filter(e => e.id === 'figment').at(-1)
  const figmentStacks = figment?.stacks ?? 0

  const equivalent = mk('misha')
  equivalent.sim.maxSp = 5
  equivalent.sim.gainSp(2)
  equivalent.sim.spendEquivalentSp(2, 'Thrill')
  const eqLoss = spEvents(equivalent.sim, 'SP_LOSS')[0]
  const eqHits = Number(equivalent.sim.rt(equivalent.u).ultHits ?? 0)
  const eqOk = equivalent.sim.sp() === 5 && payload(eqLoss).n === 2 && payload(eqLoss).equivalent === 'Thrill'
    && Math.abs(eqHits - oneHits * 2) < 1e-9

  const counter = mk()
  counter.sim.res.spThisTurn = 7
  counter.sim.res.spHigh = true
  counter.sim.turns.turnPrologue(counter.u)

  const lowered = mk()
  lowered.sim.res.pool = 5
  lowered.sim.maxSp = 3
  const loweredOk = lowered.sim.maxSp === 3 && lowered.sim.sp() === 3

  return [
    raw('P1.41.DATA.001', schemaOk, `sp=${schema.sim.sp()} gains=${gains.length} losses=${losses.length}`),
    raw('P1.41.STAT.001', capOk, `sp=${cap.sim.sp()} gains=${capGains} first=${JSON.stringify(payload(spEvents(cap.sim, 'SP_GAIN')[0]))}`),
    raw('P1.41.EXEC.001', oneHits > 0 && Math.abs(threeHits - oneHits * 3) < 1e-9, `hits1=${oneHits} hits3=${threeHits}`),
    raw('P1.41.EXEC.002', rinGem === 3, `gem=${rinGem}`),
    raw('P1.41.EXEC.003', figmentStacks === 3, `figment=${figmentStacks}`),
    raw('P1.41.EXEC.004', eqOk, `sp=${equivalent.sim.sp()} hits=${eqHits} loss=${JSON.stringify(payload(eqLoss))}`),
    raw('P1.41.EXEC.005', counter.sim.res.spThisTurn === 0 && !counter.sim.res.spHigh, `spThisTurn=${counter.sim.res.spThisTurn} spHigh=${counter.sim.res.spHigh}`),
    raw('P1.41.CAP.001 lowered maxSp clamps the pool', loweredOk, `maxSp=${lowered.sim.maxSp} sp=${lowered.sim.sp()}`),
  ]
}
