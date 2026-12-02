/**
 * P1.02 Aggro: canonical fractional modifier formula, gear/kit modifier values, and Taunt lifetime.
 * Pins weighted targeting, Mydei/Yunli/Boothill/Mortenax forced-target rules, and aggro UI display.
 */
import { run, raw, mob } from '../_helpers/battle'
import type { Case } from '../suites'
import type { Unit } from '../../src/core/entities/Unit'
import { aggroWeight } from '../../src/core/simulator'
import { LIGHT_CONES } from '../../src/core/gear'

const fake = (aggro: number, value: number): Unit =>
  ({ aggro, buffs: [{ id: 'probe', mods: [{ stat: 'aggro', value }], turns: 99 }] }) as unknown as Unit

const coneAggro = (id: string): number | undefined => {
  const c = LIGHT_CONES.find(x => x.id === id)
  if (!c?.mods) return undefined
  const mods = typeof c.mods === 'function' ? c.mods(1) : c.mods
  return mods.find(m => m.stat === 'aggro')?.value
}

const overridesFrom = (sim: ReturnType<typeof run>['sim'], id: string) =>
  [...sim.targetOverrides.values()].filter(o => o.sourceId === id)

export default function (): Case[] {
  const gepard = run({ team: [{ kitId: 'gepard' }], enemy: mob(), cycles: 1 })
  const clara = run({ team: [{ kitId: 'clara', energyStartFrac: 1 }], techniques: ['clara'], enemy: mob({ count: 2 }), cycles: 1 })
  const mydei = run({ team: [{ kitId: 'mydei', energyStartFrac: 1 }], enemy: mob({ count: 4 }), cycles: 1 })
  const yunli = run({ team: [{ kitId: 'yunli', energyStartFrac: 0.5 }], enemy: mob({ count: 2 }), cycles: 2 })
  const boothill = run({ team: [{ kitId: 'boothill', skillPriority: 2 }], enemy: mob({ atk: 1, count: 2 }), cycles: 5 })
  const mortenax = run({ team: [{ kitId: 'mortenax_blade', skillPriority: 0 }], enemy: mob({ count: 2 }), cycles: 1 })
  const seele = run({ team: [{ kitId: 'seele', hpFrac: 0.4, traces: false }], enemy: mob({ atk: 1 }), cycles: 2 })
  const yanqing = run({ team: [{ kitId: 'yanqing', skillPriority: 2 }], enemy: mob({ atk: 1 }), cycles: 2 })
  const sushang = run({ team: [{ kitId: 'sushang', hpFrac: 0.4, traces: false }], enemy: mob({ atk: 1 }), cycles: 1 })
  const danheng = run({ team: [{ kitId: 'danheng', hpFrac: 0.4, traces: false }], enemy: mob({ atk: 1, count: 2 }), cycles: 2 })

  const s = seele.sim.roster.find(u => u.kitId === 'seele')
  const yq = yanqing.sim.roster.find(u => u.kitId === 'yanqing')
  const gepBuff = gepard.buffLog.find(b => b.id === 'gepard_integrity')
  const clTech = clara.buffLog.filter(b => b.id === 'clara_tech_aggro')
  const clUlt = clara.buffLog.filter(b => b.id === 'clara_ult')
  const myLine = mydei.logLines.find(l => l.includes('THRONE OF BONES'))
  const tauntCount = Number(myLine?.match(/Taunt \d+ turn\(s\) on (\d+) enemy\/enemies/)?.[1] ?? NaN)
  const yunliId = yunli.sim.roster.find(u => u.kitId === 'yunli')?.id ?? ''
  const boothillId = boothill.sim.roster.find(u => u.kitId === 'boothill')?.id ?? ''
  const hasAggroMod = (id: string, value: number): boolean =>
    [clTech, clUlt, gepard.buffLog].some(list => list.some(b => b.id === id && (b.mods ?? []).some(m => m.stat === 'aggro' && Math.abs(m.value - value) < 1e-9)))

  return [
    raw('P1.02.STAT.001 aggroWeight applies fractional modifiers and floors at zero',
      Math.abs(aggroWeight(fake(100, 5)) - 600) < 1e-9 &&
      Math.abs(aggroWeight(fake(75, -0.5)) - 37.5) < 1e-9 &&
      aggroWeight(fake(100, -2)) === 0,
      `+500%=${aggroWeight(fake(100, 5))}, -50%=${aggroWeight(fake(75, -0.5))}, floor=${aggroWeight(fake(100, -2))}`),
    raw('P1.02.STAT.002 gear aggro mods match raw percentages',
      coneAggro('moment_victory') === 2 && coneAggro('landau_choice') === 2 && coneAggro('dance_sunset') === 5,
      `moment=${coneAggro('moment_victory')} landau=${coneAggro('landau_choice')} dance=${coneAggro('dance_sunset')}`),
    raw('P1.02.STAT.003 Gepard A2 adds +300% aggro',
      (gepBuff?.mods ?? []).some(m => m.stat === 'aggro' && Math.abs(m.value - 3) < 1e-9),
      `${gepBuff?.id ?? 'none'} ${JSON.stringify(gepBuff?.mods ?? [])}`),
    raw('P1.02.STAT.004 Clara Tech and Ult use +500% aggro',
      hasAggroMod('clara_tech_aggro', 5) && hasAggroMod('clara_ult', 5),
      `tech=${JSON.stringify(clTech.map(b => b.mods))} ult=${JSON.stringify(clUlt.map(b => b.mods))}`),
    raw('P1.02.STAT.005 Seele and Yanqing base aggro reductions are fractional',
      !!s && !!yq && Math.abs((s.aggro ?? NaN) - 37.5) < 1e-9 && Math.abs((yq.aggro ?? NaN) - 30) < 1e-9,
      `seele=${s?.aggro} yanqing=${yq?.aggro}`),
    raw('P1.02.STAT.006 Dan Heng and Sushang use -50% aggro mods',
      danheng.buffLog.some(b => b.id === 'danheng_a2' && (b.mods ?? []).some(m => m.stat === 'aggro' && Math.abs(m.value + 0.5) < 1e-9)) &&
      sushang.buffLog.some(b => b.id === 'sushang_a1' && (b.mods ?? []).some(m => m.stat === 'aggro' && Math.abs(m.value + 0.5) < 1e-9)),
      `danheng=${JSON.stringify(danheng.buffLog.filter(b => b.id === 'danheng_a2').map(b => b.mods))} sushang=${JSON.stringify(sushang.buffLog.filter(b => b.id === 'sushang_a1').map(b => b.mods))}`),
    raw('P1.02.TGT.001 Mydei Ult taunts primary and adjacent only',
      !!myLine && Number.isFinite(tauntCount) && tauntCount >= 2 && tauntCount <= 3,
      `${myLine ?? 'no ult line'}`),
    raw('P1.02.TGT.002 Yunli Ult taunt clears when Parry closes',
      yunli.logLines.some(l => l.includes('Taunt all enemies until Parry ends')) && overridesFrom(yunli.sim, yunliId).length === 0,
      `taunt=${yunli.logLines.some(l => l.includes('Taunt all enemies'))} leaks=${overridesFrom(yunli.sim, yunliId).length}`),
    raw('P1.02.TGT.003 Boothill Standoff taunts target and clears on end',
      boothill.logLines.some(l => l.includes('enters the Standoff (Taunt')) && overridesFrom(boothill.sim, boothillId).length === 0,
      `standoff=${boothill.logLines.some(l => l.includes('enters the Standoff (Taunt'))} leaks=${overridesFrom(boothill.sim, boothillId).length}`),
    raw('P1.02.TGT.004 Mortenax Basic taunts its target for one turn',
      mortenax.logLines.some(l => /Basic: Taunt .+ \(1 turn\)/.test(l)),
      mortenax.logLines.filter(l => l.includes('Taunt')).join(' | ')),
  ]
}
