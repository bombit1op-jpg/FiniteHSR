/**
 * P1.05 ATK: raw formula, base/percent/flat order, source-dependent snapshots, and hit-time ATK evidence.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { raw as check } from '../_helpers/battle'
import { eventsOf, runAllyProbe, type ProbeResult } from '../_helpers/allyProbe'
import { REPO_ROOT } from '../suites'
import { resolveLevels } from '../../src/core/battle'
import { charFinalStats } from '../../src/core/charStats'
import { RELIC_MAIN_VALUES } from '../../src/core/gear'
import { buffSum, eff } from '../../src/core/combat/StatResolver'
import { mult } from '../../src/core/progression'
import type { BattleEvent } from '../../src/core/battlelog'
import type { RelicPiece, Unit } from '../../src/core/entities/Unit'

const hands: RelicPiece = { setId: 'atk_probe_hands', slot: 'hands', main: 'atkFlat', subs: [] }
const body: RelicPiece = { setId: 'atk_probe_body', slot: 'body', main: 'atkPct', subs: [] }

const unitOf = (r: ProbeResult, kitId: string): Unit => r.sim.roster.find(u => u.kitId === kitId)!
const modOf = (u: Unit | undefined, id: string, stat: string): number =>
  u?.buffs.find(b => b.id === id)?.mods.find(m => m.stat === stat)?.value ?? NaN
const modOfEvent = (e: BattleEvent | undefined, stat: string): number =>
  (e?.payload.mods as readonly { stat: string; value: number }[] | undefined)?.find(m => m.stat === stat)?.value ?? NaN
const applied = (r: ProbeResult, id: string): BattleEvent | undefined =>
  eventsOf(r, 'BUFF_APPLIED').find(e => e.payload.id === id)

export default function () {
  const doc = readFileSync(join(REPO_ROOT, 'hsr-data', 'data', 'combat_mechanics.json'), 'utf8')
  const dataOk = doc.includes('Base ATK') && doc.includes('Percentage ATK Bonus') && doc.includes('Additive ATK Bonus')
  const cases = [check('P1.05.DATA.001', dataOk, 'raw formula fields present')]

  const baseAtk = charFinalStats({ kitId: 'pela', traces: false })?.atk
  const gearedAtk = charFinalStats({ kitId: 'pela', traces: false, gear: { pieces: [hands, body] } })?.atk
  const expectedOrder = (baseAtk ?? NaN) * (1 + RELIC_MAIN_VALUES.atkPct) + RELIC_MAIN_VALUES.atkFlat
  cases.push(check('P1.05.STAT.001', Math.abs((gearedAtk ?? NaN) - expectedOrder) < 1e-6,
    `actual=${gearedAtk}, expected=${expectedOrder}, base=${baseAtk}`))

  const ty = runAllyProbe({ team: [
    { kitId: 'tingyun', traces: false, skillPriority: 10, energyStartFrac: 0 },
    { kitId: 'pela', traces: false },
  ], cycles: 2 })
  const tyEv = applied(ty, 'benediction')
  const tyTarget = ty.sim.roster.find(u => u.id === tyEv?.targetId)
  const tyLv = resolveLevels({ kitId: 'tingyun' })
  const tyPct = mult('tingyun', 'skill_a2', tyLv.skill)
  const tyCap = mult('tingyun', 'skill_a3', tyLv.skill)
  const tyExpected = Math.floor(Math.min((tyTarget?.base.atk ?? NaN) * tyPct, tyCap * eff(unitOf(ty, 'tingyun')).atk))
  cases.push(check('P1.05.STAT.002', Math.abs(modOfEvent(tyEv, 'atkFlat') - tyExpected) < 1e-9,
    `event=${tyEv?.eventId}, value=${modOfEvent(tyEv, 'atkFlat')}, expected=${tyExpected}`))

  const gp = runAllyProbe({ team: [{ kitId: 'gepard', traces: false, skillPriority: -1, energyStartFrac: 0 }], cycles: 6 })
  const gu = unitOf(gp, 'gepard')
  const gpExpected = Math.floor(eff(gu).def * 0.35)
  const gpRefresh = eventsOf(gp, 'BUFF_REFRESHED').filter(e => e.payload.id === 'gepard_a2')
  const gpLast = gpRefresh[gpRefresh.length - 1]
  cases.push(check('P1.05.LOG.001', Math.abs(modOfEvent(gpLast, 'atkFlat') - gpExpected) < 1e-9 && gpRefresh.length > 0,
    `value=${modOfEvent(gpLast, 'atkFlat')}, expected=${gpExpected}, refreshEvents=${gpRefresh.length}`))

  const ce = runAllyProbe({ team: [
    { kitId: 'cerydra', traces: false, skillPriority: 10 },
    { kitId: 'pela', traces: false },
  ], techniques: ['cerydra'], cycles: 1 })
  const ceEv = applied(ce, 'cerydra_atk')
  const ceLv = resolveLevels({ kitId: 'cerydra' })
  const ceExpected = mult('cerydra', 'talent_a2', ceLv.talent) * eff(unitOf(ce, 'cerydra')).atk
  cases.push(check('P1.05.STAT.003', Math.abs(modOfEvent(ceEv, 'atkFlat') - ceExpected) < 1e-6,
    `event=${ceEv?.eventId}, value=${modOfEvent(ceEv, 'atkFlat')}, expected=${ceExpected}`))

  const rb = runAllyProbe({ team: [
    { kitId: 'robin', traces: false, energyStartFrac: 1 },
    { kitId: 'pela', traces: false },
  ], cycles: 2 })
  const rbEv = applied(rb, 'robin_concerto')
  const rbLv = resolveLevels({ kitId: 'robin' })
  const rbExpected = Math.round(eff(unitOf(rb, 'robin')).atk * mult('robin', 'ult_a2', rbLv.ult)) + mult('robin', 'ult_a3', rbLv.ult)
  cases.push(check('P1.05.STAT.004', Math.abs(modOfEvent(rbEv, 'atkFlat') - rbExpected) < 1e-9,
    `event=${rbEv?.eventId}, value=${modOfEvent(rbEv, 'atkFlat')}, expected=${rbExpected}`))

  const dh = runAllyProbe({ team: [
    { kitId: 'danhengperman', traces: false },
    { kitId: 'pela', traces: false },
  ], techniques: ['danhengperman'], cycles: 1 })
  const dhEv = applied(dh, 'dh_a0')
  const dhExpected = eff(unitOf(dh, 'danhengperman')).atk * 0.15
  cases.push(check('P1.05.STAT.005', Math.abs(modOfEvent(dhEv, 'atkFlat') - dhExpected) < 1e-6,
    `event=${dhEv?.eventId}, value=${modOfEvent(dhEv, 'atkFlat')}, expected=${dhExpected}`))

  const ly = runAllyProbe({ team: [
    { kitId: 'lynx', eidolon: 4, traces: false, energyStartFrac: 0 },
    { kitId: 'pela', traces: false, hpFrac: 0.5 },
  ], cycles: 2 })
  const lyEv = applied(ly, 'lynx_e4')
  const lyExpected = Math.round(unitOf(ly, 'lynx').maxHp * 0.03)
  cases.push(check('P1.05.STAT.006', Math.abs(modOfEvent(lyEv, 'atkFlat') - lyExpected) < 1e-9,
    `event=${lyEv?.eventId}, value=${modOfEvent(lyEv, 'atkFlat')}, expected=${lyExpected}`))

  const sw = runAllyProbe({ team: [{ kitId: 'silverwolf', traces: false, stats: { ehr: 0.35 } }], cycles: 1 })
  const swUnit = unitOf(sw, 'silverwolf')
  const swEhr = (swUnit.base.ehr ?? 0) + buffSum(swUnit.buffs, 'ehr')
  const swExpected = Math.min(0.5, Math.floor(swEhr / 0.1) * 0.1)
  cases.push(check('P1.05.STAT.007', Math.abs(modOf(swUnit, 'sw_a6', 'atkPct') - swExpected) < 1e-9,
    `ehr=${swEhr}, value=${modOf(swUnit, 'sw_a6', 'atkPct')}, expected=${swExpected}`))

  const rs = runAllyProbe({ team: [
    { kitId: 'robin_summeretto', traces: false, hpFrac: 0.5 },
    { kitId: 'pela', traces: false, stats: { atk: 5000 } },
  ], techniques: ['robin_summeretto'], cycles: 3 })
  const rsu = unitOf(rs, 'robin_summeretto')
  const rsVibes = [...eventsOf(rs, 'BUFF_APPLIED'), ...eventsOf(rs, 'BUFF_REFRESHED')]
    .filter(e => e.payload.id === 'rsu_dev')
    .map(e => (modOfEvent(e, 'atkFlat') / rsu.maxHp - 0.16) / 0.004)
  // atkFlat is rounded to an integer, so the back-solved Vibes value carries up to 0.5/(maxHp·0.004).
  const vibesTol = 0.5 / (rsu.maxHp * 0.004) + 1e-6
  const rsOk = Number(rs.sim.rt(rsu).vibes ?? 0) > 0 && rsVibes.length > 0 &&
    rsVibes.every(v => v >= 1 && Math.abs(v - Math.round(v)) <= vibesTol)
  cases.push(check('P1.05.STAT.008', rsOk,
    `vibesFromBuff=${rsVibes.map(v => v.toFixed(3)).join(',')}, maxHp=${rsu.maxHp}, hp=${rsu.hp}`))

  const dm = runAllyProbe({ team: [{ kitId: 'pela', traces: false }], cycles: 1 })
  const hit = dm.hits.find(h => h.start.sourceId === unitOf(dm, 'pela').id)
  const hmAtk = eventsOf(dm, 'BUFF_APPLIED').filter(e => e.payload.id === '_gearhm' &&
    (e.payload.mods as readonly { stat: string }[] | undefined)?.some(m => m.stat.startsWith('atk')))
  const dmExpected = unitOf(dm, 'pela').base.atk
  cases.push(check('P1.05.DMG.001', !!hit && Math.abs(Number(hit?.start.payload.statValue) - dmExpected) < 1e-9 && hmAtk.length === 0,
    `statValue=${hit?.start.payload.statValue}, expected=${dmExpected}, gearAtkMods=${hmAtk.length}`))

  return cases
}
