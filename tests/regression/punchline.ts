/**
 * P1.38 Punchline: team-shared gain/spend/cap/source. Pins resource events, Aha drain
 * through the resource API, Sparxie E1 post-instant gain, Yao Guang fixed-pool preservation,
 * out-of-turn source attribution, and the Welcome to the Cosmic City one-shot/3-Basic reset.
 */
import { run, raw, mob } from '../_helpers/battle'
import type { Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { punchlineMult } from '../../src/core/elation'
import { LIGHT_CONES, type GearAggregate } from '../../src/core/gear'

type Ev = { type: string; source?: string; sourceId?: string; payload?: Record<string, unknown> }

const evOf = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const pEv = (sim: Simulator): Ev[] => evOf(sim).filter(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Punchline')
const amount = (e: Ev): number => Number(e.payload?.amount ?? 0)
const gains = (ev: Ev[], source?: string): number[] => ev
  .filter(e => e.payload?.action === 'gain' && (!source || e.source === source))
  .map(amount)
const spends = (ev: Ev[], source?: string): number[] => ev
  .filter(e => e.payload?.action === 'spend' && (!source || e.source === source))
  .map(amount)
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)
const withKits = (sim: Simulator): Simulator => {
  for (const k of KITS) sim.kits.set(k.id, k)
  return sim
}

export default function (): Case[] {
  const spx0 = run({ team: [{ kitId: 'sparxie', energyStartFrac: 1, stats: { spd: 100 } }], enemy: mob({ hp: 400_000 }), cycles: 1 })
  const spx1 = run({ team: [{ kitId: 'sparxie', eidolon: 1, energyStartFrac: 1, stats: { spd: 100 } }], enemy: mob({ hp: 400_000 }), cycles: 2 })
  const spx4 = run({ team: [{ kitId: 'sparxie', eidolon: 4, energyStartFrac: 1, stats: { spd: 100 } }], enemy: mob({ hp: 400_000 }), cycles: 1 })
  const spxName = spx0.sim.roster.find(u => u.kitId === 'sparxie')?.name ?? 'Sparxie'
  // Ult gains are the Punchline generated before the first Engagement Farming trigger (the skill
  // chains up to 20 farmings in one action, which is pinned separately).
  const ultGains = (r: ReturnType<typeof run>): number[] => {
    const evs = evOf(r.sim)
    const cut = evs.findIndex(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')
    return gains(pEv(r.sim).filter(e => cut < 0 || evs.indexOf(e) < cut), spxName)
  }
  const spxGains0 = ultGains(spx0)
  const spxGains4 = ultGains(spx4)
  const spx1Events = pEv(spx1.sim)
  const firstSpend = spx1Events.findIndex(e => e.payload?.action === 'spend')
  const e1Gain = firstSpend >= 0 ? gains(spx1Events.slice(firstSpend + 1), spxName) : []

  const yg = run({ team: [{ kitId: 'yao_guang', energyStartFrac: 1, stats: { spd: 200 } }], enemy: mob({ hp: 400_000 }), cycles: 1 })
  const ygName = yg.sim.roster.find(u => u.kitId === 'yao_guang')?.name ?? 'Yao Guang'
  const ygGains = gains(pEv(yg.sim), ygName)
  const ygAll = evOf(yg.sim)
  const ahaStart = ygAll.findIndex(e => e.type === 'ACTION_START' && e.payload?.action === 'aha_instant')
  const fixedStart = ahaStart >= 0 && ygAll[ahaStart]?.payload?.fixed === 20
  const spendBeforeFixed = ahaStart < 0 ? -1 : ygAll.slice(0, ahaStart).filter(e =>
    e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Punchline' && e.payload?.action === 'spend').length

  const aw = run({ team: [{ kitId: 'aventurine_waveflair', stats: { spd: 100 } }, { kitId: 'gepard', stats: { spd: 120 } }], enemy: mob({ hp: 400_000 }), cycles: 2 })
  const awName = aw.sim.roster.find(u => u.kitId === 'aventurine_waveflair')?.name ?? 'Aventurine • Waveflair'

  const cone = LIGHT_CONES.find(c => c.id === 'welcome_cosmic_city')!
  const gearOf = (si: number): GearAggregate => ({ baseAdd: { hp: 0, atk: 0, def: 0 }, mods: [], shieldMult: 0, cone, coneSi: si, relicSets: [], relicSets4: [], post: new Set() })
  const gear = withKits(new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } }))
  const gu = gear.addChar('yao_guang', 'Yao Guang', { spd: 100 })
  gear.gearMap.set(gu.id, gearOf(1))
  const target = gear.addEnemy({ name: 'Elite', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Physical'] })
  const ult = () => { gear.state.setLastAbilityTarget(gu); cone.onAfterUlt!(gear, gu, 1, gear.rt(gu)) }
  ult(); const gearFirst = gear.punchline
  ult(); const gearSecond = gear.punchline
  for (let i = 0; i < 3; i++) cone.onAfterAttack!(gear, gu, target, 'basic', 1)
  ult(); const gearReset = gear.punchline

  const gear5 = withKits(new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } }))
  const gu5 = gear5.addChar('yao_guang', 'Yao Guang', { spd: 100 })
  gear5.gearMap.set(gu5.id, gearOf(5))
  gear5.state.setLastAbilityTarget(gu5)
  cone.onAfterUlt!(gear5, gu5, 5, gear5.rt(gu5))

  const cap = withKits(new Simulator({ cycles: 1, seed: 7 }))
  cap.gainPunchline(1000, 'test')
  const capMult = punchlineMult(cap.punchline)
  cap.ahaFixedP = 20
  const fixedPool = cap.punchlinePool()

  const allPunchEvents = [...pEv(spx0.sim), ...pEv(yg.sim), ...pEv(aw.sim), ...pEv(gear), ...pEv(gear5)]
  const schemaOk = allPunchEvents.length > 0 && allPunchEvents.every(e =>
    e.source !== undefined && e.source !== '' && e.payload?.resource === 'Punchline' &&
    (e.payload?.action === 'gain' || e.payload?.action === 'spend') &&
    typeof e.payload?.amount === 'number' && (e.payload.amount as number) > 0 &&
    typeof e.payload?.total === 'number' && (e.payload.total as number) >= 0)

  return [
    raw('P1.38.LOG.001', schemaOk, `events=${allPunchEvents.length}`),
    raw('P1.38.EXEC.001', sum(spxGains0) === 4, `gain=${sum(spxGains0)} events=${spxGains0.join('|')}`),
    raw('P1.38.EXEC.002', sum(spxGains4) === 9, `gain=${sum(spxGains4)} events=${spxGains4.join('|')}`),
    raw('P1.38.EXEC.003', e1Gain.includes(5), `afterSpend=${e1Gain.join('|')}`),
    raw('P1.38.EXEC.004', ygGains.includes(3) && ygGains.includes(5), `gain=${ygGains.join('|')}`),
    raw('P1.38.EXEC.005', spends(pEv(spx1.sim)).some(a => a > 0), `spend=${spends(pEv(spx1.sim)).join('|')}`),
    raw('P1.38.EXEC.006', fixedStart && spendBeforeFixed === 0, `fixed=${fixedStart} spendBefore=${spendBeforeFixed}`),
    raw('P1.38.EXEC.007', gearFirst === 20 && gearSecond === 20 && gearReset === 40 && gear5.punchline === 40, `si1=${gearFirst}/${gearSecond}/${gearReset} si5=${gear5.punchline}`),
    raw('P1.38.EXEC.008', gains(pEv(aw.sim), awName).length > 0, `source=${awName} gains=${gains(pEv(aw.sim), awName).join('|')}`),
    raw('P1.38.STAT.001', cap.punchline === 1000 && cap.punchlinePeak() === 1000 && Math.abs(capMult - (1 + 5000 / 1240)) < 1e-9, `pool=${cap.punchline} peak=${cap.punchlinePeak()} mult=${capMult}`),
    raw('P1.38.STAT.002', fixedPool === 20 && cap.punchline === 1000, `pool=${cap.punchline} fixed=${fixedPool}`),
  ]
}
