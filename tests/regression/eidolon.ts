/**
 * Eidolon ladder and rank gates — raw E3/E5 level bumps must drive EIDOLON_LV/resolveLevels for all
 * 93 kits, cumulative ranks must never leak a higher `_eN` buff, and `TeamSpec.eidolon` plus
 * `BuildSpec.eidolon` must reach the live `ctx.eidolon` gate. Gallagher pins representative E1/E2/E4/E6
 * effects: battle-start Energy+RES, Skill dispel+2-turn RES, Besotted duration, and BE/WBE.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ENEMY_PRESETS, EIDOLON_LV, levelCaps, resolveLevels, runBattle, type TeamSpec } from '../../src/core/battle'
import { applyBuild } from '../../src/core/build'
import { DEFAULT_LEVELS } from '../../src/core/kit'
import { KITS } from '../../src/core/kits/index'
import type { Elem } from '../../src/core/entities/Unit'
import { runAllyProbe, unitState, type ProbeResult } from '../_helpers/allyProbe'
import { REPO_ROOT, t, type Case } from '../suites'

type Ladder = { basic?: number; skill?: number; ult?: number; talent?: number; el_skill?: number }
type LevelKey = keyof Ladder
interface CharRec { name: string; base_type: string; ranks: Record<string, { desc?: string }> }

const LEVEL_KEYS: LevelKey[] = ['basic', 'skill', 'ult', 'talent', 'el_skill']
const ABIL: Array<[string, LevelKey]> = [
  ['Basic ATK', 'basic'], ['Elation Skill', 'el_skill'],
  ['Skill', 'skill'], ['Ultimate', 'ult'], ['Talent', 'talent'],
]
const ALIAS: Record<string, string> = { march7th_the_hunt: 'March 7th' }
const TB_PATH: Record<string, string> = {
  trailblazer_destruction: 'Destruction', trailblazer_preservation: 'Preservation',
  trailblazer_harmony: 'Harmony', trailblazer_remembrance: 'Remembrance', trailblazer_elation: 'Elation',
}
const ELEMS = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as Elem[]
const norm = (s: string): string => s.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]+/g, '')

function parseRank(desc: string): Ladder {
  const out: Ladder = {}
  const re = /(Memosprite Skill|Memosprite Talent|Basic ATK|Elation Skill|Skill|Ultimate|Talent) Lv\. \+(\d)/g
  for (const m of desc.matchAll(re)) {
    const key = ABIL.find(([label]) => label === m[1])?.[1]
    if (key) out[key] = (out[key] ?? 0) + Number(m[2])
  }
  return out
}

function derive(): { chars: CharRec[]; out: Record<string, Record<number, Ladder>>; missing: string[] } {
  const chars = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as CharRec[]
  const claimed = new Set<CharRec>()
  const out: Record<string, Record<number, Ladder>> = {}
  const missing: string[] = []
  for (const k of KITS) {
    const path = TB_PATH[k.id]
    const c = chars.find(x => !claimed.has(x) && (path
      ? x.name === '{NICKNAME}' && x.base_type === path
      : norm(x.name) === norm(ALIAS[k.id] ?? k.name)))
    if (!c) { missing.push(k.id); continue }
    claimed.add(c)
    const r: Record<number, Ladder> = {}
    for (const n of [3, 5]) {
      const d = parseRank(c.ranks[String(n)]?.desc ?? '')
      if (Object.keys(d).length) r[n] = d
    }
    out[k.id] = r
  }
  return { chars, out, missing }
}

function ladderEq(a: Ladder | undefined, b: Ladder | undefined): boolean {
  return LEVEL_KEYS.every(k => (a?.[k] ?? 0) === (b?.[k] ?? 0))
}

type Payload = Record<string, any>
const payload = (e?: { payload?: unknown }): Payload =>
  e?.payload && typeof e.payload === 'object' ? e.payload as Payload : {}
const eventOf = (r: ProbeResult, type: string, id?: string) =>
  r.events.find(e => e.type === type && (id === undefined || payload(e).id === id))
const eventTag = (e?: { eventId: number; type: string }): string => e ? `${e.eventId}:${e.type}` : 'none'
const buffMod = (r: ProbeResult, id: string, stat: string): number | undefined => {
  const e = eventOf(r, 'BUFF_APPLIED', id)
  return ((payload(e).mods as Array<{ stat: string; value: number }> | undefined) ?? [])
    .find(m => m.stat === stat)?.value
}
const SEED = {
  id: 'p23_seed', name: 'P23 Seed', mods: [{ stat: 'atkPct' as const, value: -0.1 }],
  turns: 5, targetName: 'Gallagher',
}
const foeSpec = () => ({
  ...ENEMY_PRESETS.mob, count: 1, hp: 100_000, toughness: 30,
  weaknesses: ['Fire' as Elem], debuff: { ...SEED },
})
type RankSpec = Pick<TeamSpec, 'eidolon'> | Pick<TeamSpec, 'build'>
function gallagherProbe(spec: RankSpec, energyStartFrac = 1, cycles = 2): ProbeResult {
  return runAllyProbe({
    team: [{ kitId: 'gallagher', ...spec, energyStartFrac, skillPriority: 1, traces: false }],
    enemy: foeSpec(),
    cycles,
    log: { debug: 6, snapshotOn: ['BUFF_APPLIED', 'DEBUFF_APPLIED', 'ENERGY_GAIN', 'HIT_START', 'HIT_END'] },
  })
}

export default (): Case[] => {
  const cases: Case[] = []
  const { chars, out: derived, missing } = derive()
  const rawGallagher = chars.find(c => c.name === 'Gallagher')

  let drift = 0
  for (const k of KITS) {
    if (missing.includes(k.id)) continue
    const want = EIDOLON_LV[k.id] ?? {}
    const got = derived[k.id] ?? {}
    for (const n of [3, 5]) if (!ladderEq(want[n], got[n])) drift++
  }
  const gRank3 = rawGallagher?.ranks['3']?.desc ?? ''
  const gRank5 = rawGallagher?.ranks['5']?.desc ?? ''
  cases.push(t.ok('P1.23.DATA.001 raw E3/E5 ladders match all 93 engine entries',
    KITS.length === 93 && missing.length === 0 && drift === 0
      && /Skill Lv\. \+2/.test(gRank3) && /Basic ATK Lv\. \+1/.test(gRank3)
      && /Ultimate Lv\. \+2/.test(gRank5) && /Talent Lv\. \+2/.test(gRank5),
    `kits=${KITS.length}, missing=${missing.length}, drift=${drift}; raw E3=${JSON.stringify(derived.gallagher?.[3] ?? {})}, E5=${JSON.stringify(derived.gallagher?.[5] ?? {})}`))

  let levelMismatch = 0
  for (const k of KITS) {
    const per = derived[k.id] ?? {}
    const cap = levelCaps(k.id)
    for (let e = 0; e <= 6; e++) {
      const got = resolveLevels({ kitId: k.id, eidolon: e })
      for (const a of LEVEL_KEYS) {
        let add = 0
        for (const n of [3, 5]) if (e >= n) add += per[n]?.[a] ?? 0
        const base = a === 'el_skill' ? (DEFAULT_LEVELS.el_skill ?? DEFAULT_LEVELS.skill) : DEFAULT_LEVELS[a]
        const want = Math.min((base ?? 0) + add, cap[a] ?? 12)
        if ((got[a] ?? 0) !== want) levelMismatch++
      }
    }
  }
  const gLv = (e: number): string => JSON.stringify(resolveLevels({ kitId: 'gallagher', eidolon: e }))
  const swCap = resolveLevels({
    kitId: 'silver_wolf_lv999', eidolon: 6,
    levels: { basic: 10, skill: 15, ult: 15, talent: 15, el_skill: 15 },
  })
  cases.push(t.ok('P1.23.STAT.001 cumulative +2/+1 levels and per-kit caps',
    levelMismatch === 0 && gLv(5) === JSON.stringify({ basic: 7, skill: 12, ult: 12, talent: 12, el_skill: 10 })
      && swCap.basic === 10 && LEVEL_KEYS.filter(a => a !== 'basic').every(a => swCap[a] === 15),
    `mismatch=${levelMismatch}; Gallagher E0=${gLv(0)}, E3=${gLv(3)}, E5=${gLv(5)}; Silver Wolf LV.999 E6=${JSON.stringify(swCap)}`))

  const built: TeamSpec = applyBuild({ kitId: 'gallagher', build: { eidolon: 4 } })
  const explicit: TeamSpec = applyBuild({ kitId: 'gallagher', eidolon: 6, build: { eidolon: 4 } })
  const buildProbe = gallagherProbe({ build: { eidolon: 1 } }, 0.5, 1)
  const buildUnit = buildProbe.sim.roster.find(u => u.kitId === 'gallagher')
  const buildSnapshot = buildProbe.snapshots[0]
  const buildSnap = buildSnapshot ? unitState(buildSnapshot, buildUnit?.id ?? 'a1') : undefined
  const buildStartEnergy = eventOf(buildProbe, 'ENERGY_GAIN')
  cases.push(t.ok('P1.23.EXEC.001 build/explicit eidolon reaches runtime gates',
    built.eidolon === 4 && explicit.eidolon === 6
      && buildProbe.sim.rt(buildUnit!).eidolon === 1 && Number(buildSnap?.runtime.eidolon) === 1
      && !!eventOf(buildProbe, 'BUFF_APPLIED', 'gallagher_e1')
      && payload(buildStartEnergy).n === 20,
    `build=${built.eidolon}, explicit=${explicit.eidolon}, runtime=${buildProbe.sim.rt(buildUnit!).eidolon}, snap=${buildSnapshot?.snapshotId ?? 'none'}/${buildSnap?.runtime.eidolon ?? '-'}, e1=${eventTag(eventOf(buildProbe, 'BUFF_APPLIED', 'gallagher_e1'))}, energy=${eventTag(buildStartEnergy)} n=${payload(buildStartEnergy).n ?? '-'}`))

  const p0 = gallagherProbe({ eidolon: 0 })
  const p1 = gallagherProbe({ eidolon: 1 }, 0.5)
  const p2 = gallagherProbe({ eidolon: 2 })
  const g1 = p1.sim.roster.find(u => u.kitId === 'gallagher')
  const g2 = p2.sim.roster.find(u => u.kitId === 'gallagher')
  const e1Energy = p1.events.find(e => e.type === 'ENERGY_GAIN' && payload(e).n === 20)
  const e2Buff = eventOf(p2, 'BUFF_APPLIED', 'gallagher_e2')
  const seedGone = !g2?.buffs.some(b => b.id === SEED.id)
  const e1EffRes = buffMod(p1, 'gallagher_e1', 'effRes')
  const e2EffRes = buffMod(p2, 'gallagher_e2', 'effRes')
  cases.push(t.ok('P1.23.EXEC.002 E1 and E2 gates fire only at their rank',
    !eventOf(p0, 'BUFF_APPLIED', 'gallagher_e1') && !eventOf(p0, 'BUFF_APPLIED', 'gallagher_e2')
      && e1EffRes === 0.5 && Number(payload(e1Energy).n) === 20 && Number(payload(e1Energy).total) === 75
      && eventTag(eventOf(p1, 'BUFF_APPLIED', 'gallagher_e2')) === 'none'
      && eventTag(e2Buff) !== 'none' && e2EffRes === 0.3 && payload(e2Buff).turns === 2 && seedGone,
    `E0 e1/e2=none; E1 energy=${eventTag(e1Energy)} n=${payload(e1Energy).n ?? '-'} total=${payload(e1Energy).total ?? '-'}, e1=${eventTag(eventOf(p1, 'BUFF_APPLIED', 'gallagher_e1'))} effRes=${e1EffRes}; E2 e2=${eventTag(e2Buff)} effRes=${e2EffRes} turns=${payload(e2Buff).turns ?? '-'} seedGone=${seedGone}`))

  const p4 = gallagherProbe({ eidolon: 4 })
  const p6 = gallagherProbe({ eidolon: 6 })
  const bes0 = eventOf(p0, 'DEBUFF_APPLIED', 'besotted')
  const bes4 = eventOf(p4, 'DEBUFF_APPLIED', 'besotted')
  const e6Buff = eventOf(p6, 'BUFF_APPLIED', 'gallagher_e6')
  const tough0 = p0.events.find(e => e.type === 'TOUGHNESS_DAMAGE' && payload(e).amount === 20)
  const tough6 = p6.events.find(e => e.type === 'TOUGHNESS_DAMAGE' && payload(e).wbe === 1.2)
  cases.push(t.ok('P1.23.EXEC.003 E4 duration and E6 BE/WBE gates',
    payload(bes0).turns === 2 && payload(bes4).turns === 3
      && !eventOf(p4, 'BUFF_APPLIED', 'gallagher_e6') && buffMod(p6, 'gallagher_e6', 'be') === 0.2
      && Number(payload(tough6).amount) === 24 && Number(payload(tough0).wbe) === 1,
    `besotted E0=${eventTag(bes0)} turns=${payload(bes0).turns ?? '-'} → E4=${eventTag(bes4)} turns=${payload(bes4).turns ?? '-'}; E6=${eventTag(e6Buff)} be=${buffMod(p6, 'gallagher_e6', 'be')}, toughness E0=${eventTag(tough0)} amount=${payload(tough0).amount ?? '-'} wbe=${payload(tough0).wbe ?? '-'} → E6=${eventTag(tough6)} amount=${payload(tough6).amount ?? '-'} wbe=${payload(tough6).wbe ?? '-'}`))

  let leaks = 0
  let badState = 0
  for (const k of KITS) {
    for (let e = 0; e <= 6; e++) {
      const sim = runBattle({ cycles: 2, seed: 7, team: [{ kitId: k.id, eidolon: e }], enemy: { ...ENEMY_PRESETS.mob, count: 1, weaknesses: ELEMS } })
      for (const u of sim.roster) {
        if (!Number.isFinite(u.hp) || u.hp < 0 || !Number.isFinite(u.energy) || u.energy < 0) badState++
      }
      for (const b of sim.buffLog) {
        const [, rank] = /_e(\d)$/.exec(b.id) ?? []
        if (rank && Number(rank) > e) leaks++
      }
    }
  }
  cases.push(t.ok('P1.23.LIFE.001 no higher-rank buffs leak below their gate',
    leaks === 0 && badState === 0,
    `swept ${KITS.length} kits × 7 ranks = ${KITS.length * 7} battles; leaks=${leaks}, invalidState=${badState}`))

  const logEnemyId = p6.sim.roster.find(u => u.side === 'enemy')?.id ?? 'e1'
  const logSnap = p6.snapshots.find(s => {
    const su = unitState(s, g1?.id ?? 'a1')
    const se = unitState(s, logEnemyId)
    return su?.buffs.some(b => b.id === 'gallagher_e6')
      && [...(se?.buffs ?? []), ...(se?.debuffs ?? [])].some(b => b.id === 'besotted' && b.turns === 3)
  })
  const logUnit = logSnap ? unitState(logSnap, g1?.id ?? 'a1') : undefined
  const logEnemy = logSnap ? unitState(logSnap, logEnemyId) : undefined
  cases.push(t.ok('P1.23.LOG.001 event stream and snapshots expose gate evidence',
    eventTag(eventOf(p6, 'BUFF_APPLIED', 'gallagher_e1')) !== 'none'
      && eventTag(eventOf(p6, 'BUFF_APPLIED', 'gallagher_e6')) !== 'none'
      && !!logSnap && Number(logUnit?.runtime.eidolon) === 6
      && !!logUnit?.buffs.some(b => b.id === 'gallagher_e6')
      && [...(logEnemy?.buffs ?? []), ...(logEnemy?.debuffs ?? [])].some(b => b.id === 'besotted' && b.turns === 3),
    `snap=${logSnap?.snapshotId ?? 'none'}, runtime.eidolon=${logUnit?.runtime.eidolon ?? '-'}, buffs=${(logUnit?.buffs ?? []).map(b => b.id).join('+')}, enemy.besotted=${[...(logEnemy?.buffs ?? []), ...(logEnemy?.debuffs ?? [])].find(b => b.id === 'besotted')?.turns ?? '-'}, events=${p6.events.filter(e => ['ENERGY_GAIN', 'BUFF_APPLIED', 'TOUGHNESS_DAMAGE'].includes(e.type)).slice(0, 5).map(e => eventTag(e)).join(' ')})`))

  return cases
}
