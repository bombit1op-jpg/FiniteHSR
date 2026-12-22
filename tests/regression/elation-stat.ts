/**
 * P1.24 Elation (Stat) regression — raw threshold/cap sources, battle-start generation, 3-turn
 * windows, gear hooks, lifetime sweeps, and event/snapshot evidence. Covers Sparxie A0, TB A0,
 * Yao Guang A0/E2/zone, Aventurine Waveflair A0/A1, Silver Wolf LV.999 A0, Pearl A0, Evanescia
 * talent conversion, and Elation cones/relics. No Punchline or Elation DMG assertions here.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ENEMY_PRESETS, runBattle, type TeamSpec } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import type { Elem } from '../../src/core/entities/Unit'
import { KITS, KIT_PATH } from '../../src/core/kits/index'
import { runAllyProbe, unitState, type ProbeOptions, type ProbeResult } from '../_helpers/allyProbe'
import { REPO_ROOT, t, type Case } from '../suites'

type Payload = Record<string, any>
type ProbeExtra = Omit<ProbeOptions, 'team' | 'enemy' | 'log'>
interface RawChar {
  name: string
  base_type: string
  bonus_abilities?: Record<string, { desc?: string }>
  ranks?: Record<string, { desc?: string }>
  skills?: Record<string, { desc?: string; levels?: Record<string, { params: number[] }> }>
}
interface RawCone { refinements?: { desc?: string; level?: Record<string, { param_list?: number[] }> } }

const ELEMS = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as Elem[]
const norm = (s: string): string => s.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]+/g, '')
const payload = (e?: { payload?: unknown }): Payload => e?.payload && typeof e.payload === 'object' ? e.payload as Payload : {}
const eventTag = (e?: { eventId: number; type: string }): string => e ? `${e.eventId}:${e.type}` : 'none'
const near = (a: number | undefined, b: number): boolean => typeof a === 'number' && Math.abs(a - b) < 1e-9
const foeSpec = () => ({ ...ENEMY_PRESETS.mob, count: 1, hp: 100_000, toughness: 30, weaknesses: ELEMS })
function probe(team: TeamSpec[], extra: Partial<ProbeExtra> = {}): ProbeResult {
  return runAllyProbe({ team, enemy: foeSpec(), cycles: 4, log: { debug: 6 }, ...extra })
}
function findUnit(r: ProbeResult, kitId: string) {
  return r.sim.roster.find(u => u.kitId === kitId)
}
function allBuffEvents(r: ProbeResult, id: string) {
  return r.events.filter(e => ['BUFF_APPLIED', 'BUFF_STACKED', 'BUFF_REFRESHED', 'DEBUFF_APPLIED', 'DEBUFF_STACKED', 'DEBUFF_REFRESHED'].includes(e.type) && payload(e).id === id)
}
function buffEvent(r: ProbeResult, id: string) {
  return r.events.find(e => (e.type === 'BUFF_APPLIED' || e.type === 'DEBUFF_APPLIED') && payload(e).id === id)
}
function modsOf(e?: { payload?: unknown }): Array<{ stat: string; value: number }> {
  const mods = payload(e).mods
  return Array.isArray(mods) ? mods as Array<{ stat: string; value: number }> : []
}
function buffMod(r: ProbeResult, id: string, stat = 'elation'): number | undefined {
  return modsOf(buffEvent(r, id)).find(m => m.stat === stat)?.value
}
function statProbe(kitId: string, stats: NonNullable<TeamSpec['stats']>, cycles = 1): ProbeResult {
  return probe([{ kitId, stats, traces: false }], { cycles })
}

export default (): Case[] => {
  const cases: Case[] = []
  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as RawChar[]
  const cones = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/lightcones.json'), 'utf8')) as Record<string, RawCone>
  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Elation (Stat).md'), 'utf8')
  const char = (name: string): RawChar | undefined => chars.find(c => norm(c.name) === norm(name))
  const ba = (c: RawChar | undefined, key: string): string => c?.bonus_abilities?.[key]?.desc ?? ''
  const rank = (c: RawChar | undefined, key: string): string => c?.ranks?.[key]?.desc ?? ''
  const skill = (c: RawChar | undefined, key: string): string => c?.skills?.[key]?.desc ?? ''
  const coneParam = (id: string, si: string, i: number): number | undefined =>
    cones[id]?.refinements?.level?.[si]?.param_list?.[i]
  const sparxie = char('Sparxie')
  const yguang = char('Yao Guang')
  const sw = char('Silver Wolf LV.999')
  const aw = char('Aventurine • Waveflair')
  const pearl = char('Pearl')
  const eva = char('Evanescia')
  const tb = chars.find(c => c.base_type === 'Elation' && /NICKNAME/i.test(c.name))
  const dataOk = [
    /exceeds 2000/.test(ba(sparxie, '0')) && /5\.0%/.test(ba(sparxie, '0')) && /80\.0%/.test(ba(sparxie, '0')),
    /exceeds 1000/.test(ba(tb, '0')) && /10\.0%/.test(ba(tb, '0')) && /60\.0%/.test(ba(tb, '0')),
    /120 or higher/.test(ba(yguang, '0')) && /30%/.test(ba(yguang, '0')) && /200 excess SPD/.test(ba(yguang, '0')),
    /160 or higher/.test(ba(sw, '0')) && /50%/.test(ba(sw, '0')) && /100 excess SPD/.test(ba(sw, '0')),
    /140 or higher/.test(ba(aw, '0')) && /30%/.test(ba(aw, '0')) && /200 excess SPD/.test(ba(aw, '0')),
    /20%/.test(ba(aw, '1')) && /80%/.test(ba(aw, '1')),
    /2400 or higher/.test(ba(pearl, '0')) && /3600 excess DEF/.test(ba(pearl, '0')),
    /#5\[i\]% of CRIT DMG/.test(skill(eva, '150504')),
    /16%/.test(rank(yguang, '2')) && /12%/.test(rank(yguang, '2')),
    /#1\[i\] turn\(s\)/.test(skill(yguang, '150202')) && /decreases by 1/.test(skill(yguang, '150202')),
    /low chance/.test(skill(tb, '800907')) && /high chance/.test(skill(tb, '800907')) && /#5\[i\] turn\(s\)/.test(skill(tb, '800907')),
    /10%-22%/.test(docs) && /low chance/.test(docs) && /3 turn\(s\)/.test(docs),
    near(coneParam('20023', '1', 0), 0.16) && near(coneParam('20023', '5', 0), 0.32),
    near(coneParam('21064', '1', 0), 0.12) && near(coneParam('21064', '5', 0), 0.2) && near(coneParam('21064', '5', 2), 2),
    near(coneParam('21065', '1', 1), 0.12) && near(coneParam('21065', '5', 1), 0.2) && near(coneParam('21065', '5', 2), 2),
    near(coneParam('22007', '1', 1), 0.08) && near(coneParam('22007', '5', 1), 0.12) && near(coneParam('22007', '5', 2), 1),
  ].every(Boolean)
  cases.push(t.ok('P1.24.DATA.001 raw Elation-stat thresholds, caps, and windows',
    dataOk,
    `chars=${chars.length}; sources=${['sparxie', 'tb', 'yguang', 'sw', 'aw', 'pearl', 'eva'].join(',')}; cones=20023,21064,21065,22007; all=${dataOk}`))

  const statCases: Array<[string, string, NonNullable<TeamSpec['stats']>, string, number]> = [
    ['sparxie', 'sparxie', { atk: 2200 }, 'sparxie_a0', 0.1],
    ['sparxie_cap', 'sparxie', { atk: 4000 }, 'sparxie_a0', 0.8],
    ['tb', 'trailblazer_elation', { atk: 1400 }, 'tb_el_a0', 0.2],
    ['tb_cap', 'trailblazer_elation', { atk: 4000 }, 'tb_el_a0', 0.6],
    ['yao', 'yao_guang', { spd: 180 }, 'yg_a0', 0.9],
    ['yao_cap', 'yao_guang', { spd: 400 }, 'yg_a0', 2.3],
    ['aw', 'aventurine_waveflair', { spd: 180 }, 'aw_a0', 0.7],
    ['aw_cap', 'aventurine_waveflair', { spd: 500 }, 'aw_a0', 2.3],
    ['sw', 'silver_wolf_lv999', { spd: 200 }, 'sw_a1', 1.3],
    ['sw_cap', 'silver_wolf_lv999', { spd: 400 }, 'sw_a1', 2.5],
    ['pearl', 'pearl', { def: 3000 }, 'pearl_a0', 0.5],
    ['pearl_cap', 'pearl', { def: 7000 }, 'pearl_a0', 1.4],
  ]
  const statRows = statCases.map(([label, kitId, stats, id, want]) => {
    const r = statProbe(kitId, stats)
    return { label, id, want, got: buffMod(r, id), event: eventTag(buffEvent(r, id)) }
  })
  const statOk = statRows.every(r => near(r.got, r.want))
  const lowOk = !buffEvent(statProbe('sparxie', { atk: 2000 }), 'sparxie_a0')
    && !buffEvent(statProbe('yao_guang', { spd: 119 }), 'yg_a0')
    && !buffEvent(statProbe('aventurine_waveflair', { spd: 139 }), 'aw_a0')
    && !buffEvent(statProbe('silver_wolf_lv999', { spd: 159 }), 'sw_a1')
  const evaProbe = statProbe('evanescia', { critDmg: 2 })
  const evaUnit = findUnit(evaProbe, 'evanescia')
  const evaEl = buffMod(evaProbe, 'ev_el')
  const evaWant = evaUnit ? 0.2 * eff(evaUnit).critDmg : NaN
  cases.push(t.ok('P1.24.STAT.001 threshold ladders, caps, and CRIT DMG conversion',
    statOk && lowOk && near(evaEl, evaWant) && !!evaUnit,
    `${statRows.map(r => `${r.label}=${r.got ?? '-'}/${r.want}@${r.event}`).join(' ')}; belowThreshold=${lowOk}; ev_el=${evaEl ?? '-'} want=${evaWant}`))

  const awSpec: TeamSpec = { kitId: 'aventurine_waveflair', stats: { spd: 100 }, traces: false }
  const mixed = probe([awSpec, { kitId: 'sparxie', traces: false }])
  const solo = probe([awSpec, { kitId: 'gallagher', traces: false }])
  const partyTargets = new Set(allBuffEvents(mixed, 'aw_a1_party').map(e => payload(e).targetId))
  const selfMod = buffMod(mixed, 'aw_a1_self')
  const soloGated = allBuffEvents(solo, 'aw_a1_party').length === 0 && allBuffEvents(solo, 'aw_a1_self').length === 0
  cases.push(t.ok('P1.24.EXEC.001 Aventurine Waveflair A1 Elation-count gate',
    partyTargets.size === 2 && near(selfMod, 0.8) && soloGated,
    `partyTargets=${[...partyTargets].join(',')}; self=${selfMod ?? '-'}@${eventTag(buffEvent(mixed, 'aw_a1_self'))}; soloGated=${soloGated}`))

  const tech = probe([{ kitId: 'trailblazer_elation', traces: false }], { techniques: ['trailblazer_elation'], cycles: 1 })
  const techApplied = buffEvent(tech, 'tb_el_tech')
  const techVal = buffMod(tech, 'tb_el_tech')
  const techUnit = findUnit(tech, 'trailblazer_elation')
  if (techUnit) for (let i = 0; i < 3; i++) tech.sim.expireBuffs(techUnit)
  const techExpired = tech.sim.logger.events.find(e => e.type === 'BUFF_EXPIRED' && payload(e).id === 'tb_el_tech')
  cases.push(t.ok('P1.24.EXEC.002 Trailblazer Technique 3-turn Elation window',
    !!techApplied && (near(techVal, 0.2) || near(techVal, 0.3)) && payload(techApplied).turns === 3 && !!techExpired,
    `applied=${eventTag(techApplied)} value=${techVal ?? '-'} turns=${payload(techApplied).turns ?? '-'}; expired=${eventTag(techExpired)}`))

  const zone = probe([{ kitId: 'yao_guang', stats: { spd: 180 }, traces: false, eidolon: 2 }], { techniques: ['yao_guang'] })
  const zoneApplied = buffEvent(zone, 'yg_zone')
  const zoneEl = modsOf(zoneApplied).filter(m => m.stat === 'elation').map(m => m.value)
  const zoneSpd = modsOf(zoneApplied).find(m => m.stat === 'spdPct')?.value
  const zoneUnit = findUnit(zone, 'yao_guang')
  const zoneStart = zoneUnit ? Number(zone.sim.rt(zoneUnit).ygZone) : NaN
  if (zoneUnit) {
    zone.sim.rt(zoneUnit).ygZone = 1
    zone.sim.kits.get('yao_guang')!.onTurnStart!(zone.sim, zoneUnit, zone.sim.rt(zoneUnit))
  }
  const zoneEnded = !!zoneUnit && zoneUnit.buffs.every(b => b.id !== 'yg_zone')
    && zone.logLines.concat(zone.sim.logLines.slice(zone.logLines.length)).some(l => /Decalight Zone ends/.test(l))
  cases.push(t.ok('P1.24.EXEC.003 Yao Guang zone share, E2 bonus, and expiry',
    !!zoneApplied && near(zoneEl[0], 0.18) && near(zoneEl[1], 0.16) && near(zoneSpd, 0.12)
      && zoneStart > 0 && zoneStart <= 3 && zoneEnded,
    `applied=${eventTag(zoneApplied)} elation=[${zoneEl.join(',')}] spdPct=${zoneSpd ?? '-'} initial=${zoneStart}; ended=${zoneEnded}`))

  let badState = 0
  let badMods = 0
  const patchById: Record<string, NonNullable<TeamSpec['stats']>> = {
    sparxie: { atk: 4000 }, trailblazer_elation: { atk: 4000 }, yao_guang: { spd: 500 },
    aventurine_waveflair: { spd: 500 }, silver_wolf_lv999: { spd: 400 }, pearl: { def: 7000 },
    evanescia: { critDmg: 2 },
  }
  const elationKits = KITS.filter(k => KIT_PATH[k.id] === 'Elation')
  for (const k of elationKits) {
    for (let e = 0; e <= 6; e++) {
      const sim = runBattle({ cycles: 2, seed: 7, team: [{ kitId: k.id, eidolon: e, stats: patchById[k.id], traces: false }], enemy: foeSpec() })
      for (const u of sim.roster) {
        if (u.side !== 'ally' || u.kind !== 'char') continue
        const el = eff(u).elation
        if (!Number.isFinite(el) || el < 0) badState++
        for (const b of u.buffs) for (const m of b.mods) {
          if (m.stat === 'elation' && (!Number.isFinite(m.value) || m.value < 0)) badMods++
        }
      }
    }
  }
  cases.push(t.ok('P1.24.LIFE.001 Elation-kit rank sweep has finite non-negative stat state',
    elationKits.length > 0 && badState === 0 && badMods === 0,
    `swept ${elationKits.length} Elation kits × 7 ranks = ${elationKits.length * 7} battles; badStat=${badState}, badMod=${badMods}`))

  const gearSneer = probe([{ kitId: 'sparxie', traces: false, gear: { coneId: 'sneering', si: 5 } }])
  const ahaId = gearSneer.sim.roster.find(u => u.kind === 'aha')?.id
  const sneer = buffEvent(gearSneer, 'sneering_el')
  const sneerOk = !!sneer && near(buffMod(gearSneer, 'sneering_el'), 0.32) && payload(sneer).turns === 1
    && payload(sneer).sourceId === ahaId
  const gearLuck = probe([{ kitId: 'sparxie', traces: false, gear: { coneId: 'today_good_luck', si: 1 } }])
  const luckStack = allBuffEvents(gearLuck, 'tgl_elation').map(e => payload(e).stacks)
  const luckOk = near(buffMod(gearLuck, 'tgl_elation'), 0.12) && luckStack.includes(1) && luckStack.includes(2)
    && allBuffEvents(gearLuck, 'tgl_elation').every(e => payload(e).maxStacks === 2)
  const gearMushy = probe([{ kitId: 'sparxie', traces: false, gear: { coneId: 'mushy_shroomy', si: 1 } }], { enemy: { ...foeSpec(), hp: 5_000_000 }, cycles: 4 } as any)
  const mushyEnemy = gearMushy.sim.roster.find(u => u.side === 'enemy' && u.buffs.some(b => b.id === 'shroomy_vuln'))
  if (mushyEnemy) {
    gearMushy.sim.expireBuffs(mushyEnemy)
    gearMushy.sim.expireBuffs(mushyEnemy)
  }
  const mushyExpiry = gearMushy.sim.logger.events.find(e => e.type === 'DEBUFF_EXPIRED' && payload(e).id === 'shroomy_vuln')
  const gearDiviner = probe([{ kitId: 'sparxie', traces: false, gear: { relicSets: ['diviner', 'diviner'] } }])
  const divinerApplied = allBuffEvents(gearDiviner, 'diviner_e').filter(e => e.type.endsWith('_APPLIED'))
  const logMixed = mixed.snapshots.find(s => {
    const st = unitState(s, findUnit(mixed, 'aventurine_waveflair')?.id ?? 'a1')
    return !!st?.buffs.some(b => b.id === 'aw_a1_self' && near(b.mods.find(m => m.stat === 'elation')?.value, 0.8))
  })
  const logZone = zone.snapshots.find(s => {
    const st = unitState(s, findUnit(zone, 'yao_guang')?.id ?? 'a1')
    return !!st?.buffs.some(b => b.id === 'yg_zone' && b.mods.some(m => m.stat === 'elation' && near(m.value, 0.16)))
  })
  cases.push(t.ok('P1.24.LOG.001 event stream, snapshots, and gear windows expose Elation stat evidence',
    sneerOk && luckOk && !!mushyExpiry && divinerApplied.length === 1 && !!logMixed && !!logZone,
    `sneering=${eventTag(sneer)} src=${payload(sneer).sourceId ?? '-'}/${ahaId ?? '-'} turns=${payload(sneer).turns ?? '-'}; luckStacks=[${luckStack.join(',')}]; shroomyExpired=${eventTag(mushyExpiry)}; divinerApplied=${divinerApplied.length}; snapshots=${logMixed?.snapshotId ?? 'none'}/${logZone?.snapshotId ?? 'none'}`))

  return cases
}
