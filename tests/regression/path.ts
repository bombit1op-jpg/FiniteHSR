/**
 * Path re-audit regression: pins path-gated ally mechanics that repeatedly drifted — Aventurine • Waveflair's solo-Elation SPD/FUA branch, same-Path gear gates, and the per-path count gates across Erudition, Nihility, Remembrance, Elation, Destruction/Preservation, Harmony and The Hunt. Each case reads raw canon or observes the engine through setupSim, so a future "similar-looking" buff cannot silently replace the real path condition again.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ENEMY_PRESETS, prepareBattle, type EnemySpec, type TeamSpec } from '../../src/core/battle'
import { BattleEngine } from '../../src/core/battle/BattleEngine'
import { eff } from '../../src/core/combat/StatResolver'
import type { Unit } from '../../src/core/entities/Unit'
import type { LightCone } from '../../src/core/gear'
import type { KitDef } from '../../src/core/kit'
import { KITS, KIT_PATH } from '../../src/core/kits'
import type { Simulator } from '../../src/core/simulator'
import { raw } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Ev = {
  type: string
  sourceId?: string
  attackType?: string
  payload?: Record<string, unknown>
}

type RawChar = { name: string; base_type: string; bonus_abilities?: Array<{ name: string; desc: string }> }
type RawCone = { name: string; base_type: string; refinements?: { desc?: string; level?: Record<string, unknown> } }
type RawSet = { name: string; set_bonuses: Record<string, { desc: string }> }

const json = <T>(rel: string): T => JSON.parse(readFileSync(join(REPO_ROOT, rel), 'utf8')) as T
const source = (rel: string): string => readFileSync(join(REPO_ROOT, rel), 'utf8')
const ev = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const num = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? v : NaN
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6

const started = (team: TeamSpec[], over: Partial<EnemySpec> = {}): Simulator => {
  const sim = prepareBattle({
    cycles: 4,
    seed: 7,
    log: { debug: 5 },
    team,
    enemy: { ...ENEMY_PRESETS.mob, count: 1, hp: 1_000_000, ...over },
  })
  new BattleEngine(sim).initBattle()
  if (sim.aha) sim.ahaSync(sim.aha)
  return sim
}

const unitOf = (sim: Simulator, kitId: string): Unit => sim.roster.find(u => u.kitId === kitId)!
const foeOf = (sim: Simulator): Unit => sim.roster.find(u => u.side === 'enemy')!
const runtime = (sim: Simulator, u: Unit): Record<string, unknown> => sim.rt(u) as unknown as Record<string, unknown>
const hasBuff = (u: Unit, needle: string): boolean => u.buffs.some(b => b.name.includes(needle))

const speedEvents = (sim: Simulator, reason: string): Ev[] => ev(sim).filter(e =>
  e.type === 'STAT_CHANGED' && e.payload?.stat === 'spd' && e.payload?.reason === reason)

const probeCone = (hits: string[], afters: string[]): LightCone => ({
  id: 'path_probe',
  name: 'Path Probe',
  rarity: 5,
  path: 'Elation',
  hp: 0,
  atk: 0,
  def: 0,
  hitMods(_sim, _u, _target, type) {
    hits.push(type)
    return []
  },
  onAfterAttack(_sim, _u, _target, type) {
    afters.push(type)
  },
})

export default (): Case[] => {
  const cases: Case[] = []

  const chars = json<RawChar[]>('hsr-data/characters.json')
  const aw = chars.find(c => c.name === 'Aventurine • Waveflair')
  const awBa = aw?.bonus_abilities?.find(b => b.name === 'Revel in Raging Tides')
  const awText = (awBa?.desc ?? '').replace(/\s+/g, ' ')
  cases.push(raw('P1.37.DATA.001 — raw AW BA1 has solo and multi Elation branches',
    !!aw && aw.base_type === 'Elation' && /only Elation character/.test(awText) &&
    /Elation Skill.*Follow-Up ATK/.test(awText) &&
    /Aha's SPD by 25/.test(awText) &&
    /allies' Elation by 20%/.test(awText),
    `${aw?.base_type}; ${awText.length} chars`))

  const cones = json<Record<string, RawCone>>('hsr-data/data/lightcones.json')
  const cone = cones['21046']
  cases.push(raw('P1.37.DATA.002 — raw Poised to Bloom same-Path gate',
    cone?.base_type === 'Harmony' && /same Path/.test(JSON.stringify(cone?.refinements)),
    `${cone?.name} / ${cone?.base_type}`))

  const sets = json<Record<string, RawSet>>('hsr-data/data/relicsets.json')
  const izumo = sets['314']
  cases.push(raw('P1.37.DATA.003 — raw Izumo same-Path gate',
    izumo?.name === 'Izumo Gensei and Takama Divine Realm' &&
    /same Path/.test(izumo?.set_bonuses?.['2']?.desc ?? ''),
    izumo?.name ?? 'missing'))

  cases.push(raw('P1.37.DATA.004 — KIT_PATH covers every kit and agrees with kit base.path',
    Object.keys(KIT_PATH).length === KITS.length &&
    KITS.every(k => !!KIT_PATH[k.id] && (!k.base.path || k.base.path === KIT_PATH[k.id])),
    `${Object.keys(KIT_PATH).length}/${KITS.length}`))

  const inventory: Array<[string, string, string]> = [
    ['Nihility count', 'src/core/kits/nihility.ts', "base.path === 'Nihility'"],
    ['Remembrance count', 'src/core/kits/remembrance.ts', "base.path === 'Remembrance'"],
    ['Elation path helper', 'src/core/elation.ts', "=== 'Elation'"],
    ['Elation count gate', 'src/core/kits/elation.ts', 'isElation(sim, a)'],
    ['The Hunt Shifu split', 'src/core/kits/hunt.ts', 'STRIKER.includes'],
    ['Harmony no immediate action', 'src/core/kits/harmony.ts', "t.base.path !== 'Harmony'"],
    ['same-Path cone', 'src/core/gear.ts', 'group.length >= 2'],
    ['FUA gear hook', 'src/core/gear.ts', "'fua'"],
  ]
  for (const [label, rel, token] of inventory)
    cases.push(raw(`P1.37.DATA.INV — ${label}`, source(rel).includes(token), `${rel} :: ${token}`))

  const solo = started([
    { kitId: 'aventurine_waveflair', stats: { spd: 120 } },
    { kitId: 'gepard', stats: { spd: 100 } },
  ])
  const awS = unitOf(solo, 'aventurine_waveflair')
  const gepS = unitOf(solo, 'gepard')
  const ahaS = solo.aha!
  const cbS = solo.cbOf(awS)
  const punchS = solo.punchlinePool()
  const spdS = eff(ahaS).spd
  const fromS = ev(solo).length
  solo.fireAfterAttack(gepS, foeOf(solo), 'skill', 10, 0, 'skill')
  cases.push(raw('P1.37.EXEC.001 — solo AW gains 2 Certified Banger after ally attack',
    solo.cbOf(awS) - cbS === 2, `${cbS} → ${solo.cbOf(awS)}`))
  cases.push(raw('P1.37.EXEC.002 — solo AW gains Punchline after ally attack',
    solo.punchlinePool() > punchS, `${punchS} → ${solo.punchlinePool()}`))
  cases.push(raw('P1.37.STAT.001 — solo AW raises Aha SPD by 25 via runtime source',
    near(eff(ahaS).spd - spdS, 25) && runtime(solo, ahaS).ahaSpdBonus === 25,
    `${spdS} → ${eff(ahaS).spd}`))
  cases.push(raw('P1.37.LOG.001 — Aha SPD grant emits STAT_CHANGED',
    speedEvents(solo, 'Revel in Raging Tides').length === 1 &&
    ev(solo).slice(fromS).some(e => e.type === 'STAT_CHANGED' && e.payload?.stat === 'spd'),
    `${speedEvents(solo, 'Revel in Raging Tides').length} grant events`))
  cases.push(raw('P1.37.STAT.002 — Aha SPD grant is not a spdFlat buff',
    !awS.buffs.some(b => b.id === 'aw_a1_aha_spd') &&
    !ahaS.buffs.some(b => b.mods.some(m => m.stat === 'spdFlat' && m.value === 25)),
    `${awS.buffs.length} AW buffs`))
  const beforeClear = eff(ahaS).spd
  solo.clearAhaSpdBonus(ahaS)
  cases.push(raw('P1.37.LIFE.001 — Aha Instant end clears AW SPD and logs it',
    near(beforeClear - eff(ahaS).spd, 25) &&
    runtime(solo, ahaS).ahaSpdBonus === undefined &&
    speedEvents(solo, 'Aha Instant end').length === 1,
    `${beforeClear} → ${eff(ahaS).spd}`))

  const multi = started([
    { kitId: 'aventurine_waveflair' },
    { kitId: 'yao_guang' },
    { kitId: 'gepard' },
  ])
  const awM = unitOf(multi, 'aventurine_waveflair')
  const gepM = unitOf(multi, 'gepard')
  const ahaM = multi.aha!
  const cbM = multi.cbOf(awM)
  const spdM = eff(ahaM).spd
  multi.fireAfterAttack(gepM, foeOf(multi), 'skill', 10, 0, 'skill')
  cases.push(raw('P1.37.STAT.003 — multi-Elation AW does not grant Aha SPD',
    eff(ahaM).spd === spdM && runtime(multi, ahaM).ahaSpdBonus === undefined &&
    speedEvents(multi, 'Revel in Raging Tides').length === 0,
    `${spdM} → ${eff(ahaM).spd}`))
  cases.push(raw('P1.37.EXEC.003 — multi-Elation AW does not gain solo-branch Certified Banger',
    multi.cbOf(awM) - cbM === 0, `${cbM} → ${multi.cbOf(awM)}`))

  const probe = started([
    { kitId: 'aventurine_waveflair', gear: { planarId: 'duran' } },
    { kitId: 'gepard' },
  ])
  const awP = unitOf(probe, 'aventurine_waveflair')
  const hits: string[] = []
  const afters: string[] = []
  const abilities: unknown[] = []
  const gear = probe.gearMap.get(awP.id)
  if (gear) gear.cone = probeCone(hits, afters)
  const gepKit = probe.kits.get('gepard') as KitDef | undefined
  if (gepKit) probe.kits.set('gepard', {
    ...gepKit,
    onAfterAttack(_sim, _attacker, _target, _dmgType, _ctx, _dmg, _tough, abilityType) {
      abilities.push(abilityType)
    },
  })
  const meritBefore = num(runtime(probe, awP).merit) || 0
  const awKit = probe.kits.get('aventurine_waveflair')
  awKit?.onAhaInstant?.(probe, awP, probe.rt(awP))
  probe.fireElationSkill(awP, 'revel_in_raging_tides')
  const pEvents = ev(probe)
  const fuStarts = pEvents.filter(e => e.type === 'ACTION_START' && e.sourceId === awP.id && e.payload?.actionKind === 'followUpAttack')
  const fuAbilities = pEvents.filter(e => e.type === 'ABILITY_USED' && e.sourceId === awP.id && e.payload?.actionKind === 'followUpAttack')
  const skillDamage = pEvents.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === awP.id && /Blaze|Fireworks|Triumph/.test(String(e.payload?.label ?? '')))
  cases.push(raw('P1.37.TRG.001 — solo AW Elation Skill opens a Follow-Up Attack action',
    fuStarts.length > 0 && fuAbilities.length > 0 &&
    pEvents.some(e => e.type === 'ACTION_END' && e.sourceId === awP.id),
    `${fuStarts.length} starts / ${fuAbilities.length} abilities`))
  cases.push(raw('P1.37.HIT.001 — solo AW Skill damage keeps Elation identity and FUA tag',
    skillDamage.length > 0 && skillDamage.every(e =>
      e.attackType === 'elation' && Array.isArray(e.payload?.tags) && e.payload!.tags!.includes('fua')),
    `${skillDamage.length} skill damage events`))
  cases.push(raw('P1.37.TRG.002 — gear sees afterAttackType FUA without abilityType rewrite',
    hits.length > 0 && afters.includes('fua') && hits.every(h => h === 'fua') &&
    abilities.length > 0 && abilities.every(a => a !== 'fua'),
    `hits=${hits.join(',')} afters=${afters.join(',')} abilities=${JSON.stringify(abilities)}`))
  cases.push(raw('P1.37.EXEC.004 — solo AW FUA earns Duran merit',
    num(runtime(probe, awP).merit) > meritBefore,
    `${meritBefore} → ${num(runtime(probe, awP).merit)}`))
  cases.push(raw('P1.37.STAT.004 — solo AW runtime SPD vanished after FUA check',
    runtime(probe, awP).ahaSpdBonus === undefined && !awP.buffs.some(b => b.id === 'aw_a1_aha_spd'),
    `${awP.buffs.length} AW buffs`))

  const lynxSim = started([
    { kitId: 'lynx' },
    { kitId: 'clara' },
    { kitId: 'gepard' },
    { kitId: 'tingyun' },
  ])
  const lynx = unitOf(lynxSim, 'lynx')
  const clara = unitOf(lynxSim, 'clara')
  clara.hp = clara.maxHp * 0.2
  lynxSim.kits.get('lynx')?.perform(lynxSim, lynx, { kind: 'skill' }, lynxSim.rt(lynx))
  const sr = clara.buffs.find(b => b.id === 'lynx_sr')
  cases.push(raw('P1.37.STAT.005 — Lynx Survival Response aggro gate follows target Path',
    !!sr && sr.mods.some(m => m.stat === 'aggro' && m.value === 5),
    `${clara.base.path ?? 'no path'} / ${sr?.mods.map(m => `${m.stat}:${m.value}`).join(',') ?? 'no SR'}`))

  const hertaPair = started([{ kitId: 'the_herta' }, { kitId: 'anaxa' }, { kitId: 'gepard' }])
  const hertaSolo = started([{ kitId: 'the_herta' }, { kitId: 'gepard' }])
  cases.push(raw('P1.37.STAT.006 — The Herta message needs two Erudition',
    hasBuff(unitOf(hertaPair, 'the_herta'), 'Message From Beyond the Veil') &&
    hasBuff(unitOf(hertaPair, 'anaxa'), 'Message From Beyond the Veil') &&
    !hasBuff(unitOf(hertaSolo, 'the_herta'), 'Message From Beyond the Veil'),
    `pair=${hasBuff(unitOf(hertaPair, 'the_herta'), 'Message From Beyond the Veil')} solo=${hasBuff(unitOf(hertaSolo, 'the_herta'), 'Message From Beyond the Veil')}`))

  const anaxaPair = started([{ kitId: 'anaxa' }, { kitId: 'the_herta' }, { kitId: 'gepard' }])
  const anaxaSolo = started([{ kitId: 'anaxa' }, { kitId: 'gepard' }])
  cases.push(raw('P1.37.STAT.007 — Anaxa A4 needs two Erudition',
    unitOf(anaxaPair, 'gepard').buffs.some(b => b.id === 'axa_a4_team') &&
    unitOf(anaxaPair, 'anaxa').buffs.some(b => b.id === 'axa_a4_team') &&
    unitOf(anaxaSolo, 'anaxa').buffs.some(b => b.id === 'axa_a4_cd') &&
    !unitOf(anaxaSolo, 'gepard').buffs.some(b => b.id === 'axa_a4_team'),
    `pair=${unitOf(anaxaPair, 'gepard').buffs.length} solo=${unitOf(anaxaSolo, 'anaxa').buffs.length}`))

  const bloomPair = started([
    { kitId: 'sparkle', gear: { coneId: 'poised_bloom', si: 1 } },
    { kitId: 'tingyun' },
    { kitId: 'gepard' },
  ])
  const bloomSolo = started([
    { kitId: 'sparkle', gear: { coneId: 'poised_bloom', si: 1 } },
    { kitId: 'jingliu' },
    { kitId: 'gepard' },
  ])
  cases.push(raw('P1.37.STAT.008 — Poised to Bloom needs two same-Path chars',
    hasBuff(unitOf(bloomPair, 'sparkle'), 'Poised to Bloom') &&
    hasBuff(unitOf(bloomPair, 'tingyun'), 'Poised to Bloom') &&
    !hasBuff(unitOf(bloomSolo, 'sparkle'), 'Poised to Bloom'),
    `pair=${hasBuff(unitOf(bloomPair, 'sparkle'), 'Poised to Bloom')} solo=${hasBuff(unitOf(bloomSolo, 'sparkle'), 'Poised to Bloom')}`))

  cases.push(t.eq('P1.37.DATA.005 — Aha SPD bonus cleared in tests', runtime(solo, ahaS).ahaSpdBonus, undefined))
  return cases
}
