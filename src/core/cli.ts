/**
 * Unified project CLI (`npm run cli -- <command>` / `npm run trace -- ...`).
 *
 * Covers the runnable project surface from one command:
 * - arbitrary deterministic battle simulation + Trace/combat log/damage/events
 * - saved-party import from `FiniteHSR.parties` exports
 * - catalog listing: kits, presets, enemies, encounters, gear, endgame, capabilities
 * - validation/build commands and pass-through to every existing npm/tsx script
 * - `api <module> <export>` as the generic escape hatch for every exported function
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { isAbsolute, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runBattle, presetTeam, ENEMY_PRESETS, ENCOUNTER_PRESETS } from './battle'
import type { BattleSetup, EnemySpec, TeamSpec } from './battle'
import { KITS, KIT_PATH, kitById } from './kits'
import { PRESETS, presetTeams } from './presets'
import { normElem } from './entities/Unit'
import type { AbilityLevels, Elem, GearConfig, RelicPiece } from './entities/Unit'
import { enemyAtLevel } from './enemy/level'
import { DEFINITIONS, getVariant } from './enemy'
import { endgameSections, endgameSetup, endgameStage, endgameVersions, ENDGAME_MODES } from './endgame'
import type { EndgameMode } from './endgame'
import { getRecommendedMainStat } from './relicScore'
import { LIGHT_CONES, PLANAR_SETS, RELIC_SETS, SLOT_MAINS } from './gear'
import { validateEncounter } from './encounter'
import type { EncounterSpec } from './encounter'
import { applyBuild, resolveBuild, validateBuild } from './build'
import type { BuildSpec } from './build'
import { CAPABILITIES } from '../shared/config/capabilities'
import { auditTeam } from '../analysis/audit'
import { analyzeRun } from '../analysis/run'
import { attributeDamage } from '../analysis/attribution'
import { behaviorProfile } from '../analysis/profile'
import type { Simulator } from './simulator'

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)))

type FlagItem = string | boolean
type FlagValue = FlagItem | FlagItem[]
type Flags = Record<string, FlagValue>
interface Parsed { _: string[]; flags: Flags }

function parseArgs(argv: string[]): Parsed {
  const _: string[] = []
  const flags: Flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '--') { _.push(...argv.slice(i + 1)); break }
    if (a.startsWith('--') && a.length > 2) {
      let key = a.slice(2)
      let val: FlagItem = true
      const eq = key.indexOf('=')
      if (eq >= 0) { val = key.slice(eq + 1); key = key.slice(0, eq) }
      else if (i + 1 < argv.length && !argv[i + 1]!.startsWith('--')) val = argv[++i]!
      const old = flags[key]
      if (old === undefined) flags[key] = val
      else if (Array.isArray(old)) old.push(val)
      else flags[key] = [old, val]
      continue
    }
    _.push(a)
  }
  return { _: _, flags }
}

const lastFlag = (p: Parsed, key: string): string | boolean | undefined => {
  const v = p.flags[key]
  return Array.isArray(v) ? v[v.length - 1] : v
}
const str = (p: Parsed, key: string): string | undefined => {
  const v = lastFlag(p, key)
  return typeof v === 'string' ? v : undefined
}
const bool = (p: Parsed, key: string): boolean => {
  const v = lastFlag(p, key)
  return v === true || v === 'true' || v === '1'
}
const num = (p: Parsed, key: string, def: number): number => {
  const s = str(p, key)
  if (s === undefined || s === '') return def
  const n = Number(s)
  return Number.isFinite(n) ? n : def
}
const list = (p: Parsed, key: string): string[] => {
  const raw = p.flags[key]
  if (raw === undefined) return []
  const arr = Array.isArray(raw) ? raw : [raw]
  return arr.flatMap(x => typeof x === 'string' ? x.split(',').map(s => s.trim()).filter(Boolean) : [])
}
const given = (p: Parsed, key: string): boolean => p.flags[key] !== undefined

function readJsonArg(spec: string): any {
  const t = spec.trim()
  if (!t) throw new Error('empty JSON argument')
  if (t.startsWith('{') || t.startsWith('[') || t.startsWith('"')) return JSON.parse(t)
  const path = isAbsolute(spec) ? spec : resolve(process.cwd(), spec)
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'))
  return JSON.parse(t)
}

function outputText(text: string, out?: string): void {
  const body = text.endsWith('\n') ? text : `${text}\n`
  if (out) {
    const path = isAbsolute(out) ? out : resolve(process.cwd(), out)
    writeFileSync(path, body, 'utf8')
    console.log(`written: ${path}`)
  } else process.stdout.write(body)
}

function jsonOut(value: unknown, out?: string): void {
  outputText(stringifyResult(value), out)
}

function stringifyResult(result: unknown): string {
  if (typeof result === 'string') return result
  const seen = new WeakSet<object>()
  try {
    return JSON.stringify(result, (_k, v: unknown) => {
      if (v instanceof Map) return Object.fromEntries(v)
      if (v instanceof Set) return [...v]
      if (typeof v === 'bigint') return v.toString()
      if (typeof v === 'function') return undefined
      if (v && typeof v === 'object') {
        if (seen.has(v)) return '[Circular]'
        seen.add(v)
      }
      return v
    }, 2) ?? String(result)
  } catch {
    return String(result)
  }
}

// ------------------------------------------------------------------ saved parties

interface SavedParty { id: string; name: string; slots: any[] }
interface PartyCollection { parties: SavedParty[]; activeId?: string | null }

interface BrowserSettings { defaultSeed?: number; debugLevel?: number }
interface StoredSimulation { prefs?: StoredPrefs; lastLog?: unknown }
interface StoredPrefs {
  mode?: 'preset' | 'endgame' | 'custom'
  cycles?: number
  seed?: number
  debug?: number
  endgame?: { mode?: string; version?: string; stage?: string; room?: string; battle?: string }
  custom?: EncounterSpec
}
interface BrowserStorage {
  source: string
  settings: BrowserSettings
  simulation: StoredSimulation
  parties: PartyCollection
}

const STORAGE_DEFAULT_FILE = 'finitehsr-storage.json'
const STORAGE_KEYS = {
  settings: 'FiniteHSR.settings',
  simulation: 'FiniteHSR.simulation',
  parties: 'FiniteHSR.parties',
  relics: 'FiniteHSR.relics',
  relicGen: 'FiniteHSR.relicGen',
}

function normalizeParties(raw: any): PartyCollection {
  const col = raw?.collection ?? raw
  if (Array.isArray(col)) {
    return { parties: [{ id: 'imported', name: 'Imported', slots: col }], activeId: 'imported' }
  }
  const parties = Array.isArray(col?.parties) ? col.parties : []
  return { parties, activeId: col?.activeId ?? null }
}

function loadParties(spec: string): PartyCollection {
  return normalizeParties(readJsonArg(spec))
}

function parseStoredValue(v: unknown): any {
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { return v }
}

function loadBrowserStorage(p: Parsed, opts: { required?: boolean } = {}): BrowserStorage | undefined {
  let spec = str(p, 'browser-storage') ?? str(p, 'storage') ?? str(p, 'local-storage')
  if (!spec && !bool(p, 'no-browser-storage')) {
    const env = process.env.FINITEHSR_STORAGE
    if (env) spec = env
    else {
      const candidate = resolve(process.cwd(), STORAGE_DEFAULT_FILE)
      if (existsSync(candidate)) spec = candidate
      else {
        const rootCandidate = resolve(ROOT, STORAGE_DEFAULT_FILE)
        if (existsSync(rootCandidate)) spec = rootCandidate
      }
    }
  }
  if (!spec) {
    if (opts.required) throw new Error('browser storage required: pass --browser-storage <json|file|-> (or set FINITEHSR_STORAGE / finitehsr-storage.json)')
    return undefined
  }
  let raw: any
  if (spec === '-') raw = JSON.parse(readFileSync(0, 'utf8'))
  else raw = readJsonArg(spec)
  if (Array.isArray(raw)) raw = Object.fromEntries(raw.map((e: any) => Array.isArray(e) ? [e[0], e[1]] : [e?.key, e?.value]))
  if (!raw || typeof raw !== 'object') throw new Error(`invalid browser storage payload from ${spec}`)
  const pick = (full: string, short: string): unknown => raw[full] ?? raw[short]
  const settingsRaw = parseStoredValue(pick(STORAGE_KEYS.settings, 'settings')) ?? {}
  const simRaw = parseStoredValue(pick(STORAGE_KEYS.simulation, 'simulation')) ?? {}
  const partiesRaw = parseStoredValue(pick(STORAGE_KEYS.parties, 'parties'))
  const settings: BrowserSettings = settingsRaw && typeof settingsRaw === 'object' ? settingsRaw : {}
  const simulation: StoredSimulation = simRaw && typeof simRaw === 'object' ? simRaw : {}
  if (simulation.prefs === undefined && (simRaw as any)?.mode) simulation.prefs = simRaw as StoredPrefs
  const parties = normalizeParties(partiesRaw)
  const inline = spec.trim().startsWith('{') || spec.trim().startsWith('[')
  const source = spec === '-' ? '<stdin>' : inline ? '<inline>' : (isAbsolute(spec) ? spec : resolve(process.cwd(), spec))
  return { source, settings, simulation, parties }
}

function pickParty(p: Parsed, col: PartyCollection, selector?: string): SavedParty {
  const sel = selector ?? str(p, 'party')
  if (sel) {
    const byId = col.parties.find(x => x.id === sel)
    const byName = col.parties.find(x => x.name === sel)
    const idx = Number(sel)
    const byIdx = Number.isInteger(idx) ? col.parties[idx] : undefined
    const hit = byId ?? byName ?? byIdx
    if (!hit) throw new Error(`party "${sel}" not found (have: ${col.parties.map(x => `${x.name}(${x.id})`).join(', ') || 'none'})`)
    return hit
  }
  const active = col.parties.find(x => x.id === col.activeId) ?? col.parties[0]
  if (!active) throw new Error('parties file contains no parties')
  return active
}

const SLOT_ORDER: RelicPiece['slot'][] = ['head', 'hands', 'body', 'feet', 'sphere', 'rope']

function gearOfSlot(tr: any): GearConfig | undefined {
  const pieces: RelicPiece[] = []
  for (const p of tr.pieces ?? []) {
    if (!p?.setId) continue
    pieces.push({
      setId: p.setId,
      slot: p.slot,
      main: p.main,
      subs: (p.subs ?? []).filter((s: any) => s.stat && s.rolls > 0)
        .map((s: any) => ({ stat: s.stat, tier: s.tier, rolls: s.rolls, spread: s.spread })),
    })
  }
  const saved = new Set(pieces.map(p => p.slot))
  if (tr.kitId) {
    for (const slot of SLOT_ORDER) {
      if (saved.has(slot)) continue
      const planar = slot === 'sphere' || slot === 'rope'
      const setId = planar ? tr.planar : (slot === 'head' || slot === 'hands' ? tr.relic1 : tr.relic2)
      if (!setId) continue
      const main = getRecommendedMainStat(tr.kitId, slot) ?? SLOT_MAINS[slot]?.[0] ?? ''
      pieces.push({ setId, slot, main, subs: [] })
    }
  }
  const sets = [tr.relic1, tr.relic2].filter(Boolean)
  if (!tr.coneId && !sets.length && !tr.planar && !pieces.length) return undefined
  return {
    coneId: tr.coneId || undefined,
    si: tr.si,
    coneLevel: tr.coneLevel,
    relicSets: sets,
    planarId: tr.planar || undefined,
    pieces: pieces.length ? pieces : undefined,
  }
}

function slotToTeamSpec(tr: any): TeamSpec {
  return {
    kitId: tr.kitId,
    gear: gearOfSlot(tr),
    eidolon: Math.min(tr.eidolon ?? 0, 6),
    ex: tr.ex === true || (kitById(tr.kitId)?.exFromEidolon7 === true && (tr.eidolon ?? 0) >= 7),
    levels: tr.levels,
    level: tr.level,
    traces: tr.traces,
    energyStartFrac: tr.energyStartFrac,
    skillPriority: tr.skillPriority,
    skillPattern: tr.skillPattern,
    skillRotation: tr.skillRotation,
    strategy: tr.strategy,
  }
}

function teamFromParty(slotRows: any[]): { team: TeamSpec[]; techniques: string[] } {
  const levels: AbilityLevels = { basic: 6, skill: 10, ult: 10, talent: 10 }
  const team = slotRows.filter(r => r?.kitId).map(r => {
    const row = { ...r, levels: r.levels ?? levels }
    return slotToTeamSpec(row)
  })
  const techniques = slotRows.flatMap(r => Array.from({ length: r.techniqueUses ?? 0 }, () => String(r.kitId)))
  return { team, techniques }
}

// ------------------------------------------------------------------ setup resolution

function parseWeakness(raw?: string): Elem[] | undefined {
  if (!raw) return undefined
  return raw.split(',').map(s => normElem(s.trim())).filter(Boolean)
}

function resolveTeam(p: Parsed, storage?: BrowserStorage): { team: TeamSpec[]; partyTechniques?: string[]; source?: string } {
  const teamJson = str(p, 'team-json')
  if (teamJson) {
    const val = readJsonArg(teamJson)
    const arr = Array.isArray(val) ? val : val?.team
    if (!Array.isArray(arr)) throw new Error('--team-json must be TeamSpec[] or {team:[...]}')
    return { team: arr, source: '--team-json' }
  }
  const partyFile = str(p, 'party-file') ?? str(p, 'parties-file')
  if (partyFile) {
    const col = loadParties(partyFile)
    const party = pickParty(p, col)
    const { team, techniques } = teamFromParty(party.slots)
    return { team, partyTechniques: techniques, source: `party-file:${party.name}` }
  }
  const partySelector = str(p, 'party')
  if (partySelector) {
    if (!storage?.parties.parties.length) throw new Error('--party needs --party-file or browser storage with FiniteHSR.parties')
    const party = pickParty(p, storage.parties, partySelector)
    const { team, techniques } = teamFromParty(party.slots)
    return { team, partyTechniques: techniques, source: `browser-party:${party.name}` }
  }
  const presetId = str(p, 'preset')
  if (presetId) {
    const team = presetTeam(presetId)
    if (!team.length) throw new Error(`no preset/team for kit "${presetId}"`)
    return { team, source: `preset:${presetId}` }
  }
  const rawTeamFlags = p.flags['team']
  const teamFlagStrings = rawTeamFlags === undefined ? [] : (Array.isArray(rawTeamFlags) ? rawTeamFlags : [rawTeamFlags])
    .filter((x): x is string => typeof x === 'string')
  const tokens = teamFlagStrings.flatMap(x => x.split(',')).map(s => s.trim()).filter(Boolean)
  if (tokens.length) {
    const team: TeamSpec[] = tokens.map(tok => {
      const [kitId, eidRaw] = tok.split('@')
      if (!kitId || !kitById(kitId)) throw new Error(`unknown kit "${kitId}" (use "cli list kits")`)
      const out: TeamSpec = { kitId }
      if (eidRaw !== undefined) out.eidolon = Math.max(0, Math.min(6, Number(eidRaw) || 0))
      return out
    })
    const eidolons = list(p, 'eidolons').map(Number)
    if (eidolons.length) team.forEach((t, i) => { if (Number.isFinite(eidolons[i])) t.eidolon = Math.max(0, Math.min(6, eidolons[i]!)) })
    const uniformEidolon = str(p, 'eidolon')
    if (uniformEidolon !== undefined) team.forEach(t => { t.eidolon = Math.max(0, Math.min(6, Number(uniformEidolon) || 0)) })
    const level = str(p, 'level')
    if (level !== undefined) team.forEach(t => { t.level = Math.max(1, Math.min(80, Number(level) || 80)) })
    return { team, source: '--team' }
  }
  if (storage?.parties.parties.length) {
    const party = pickParty(p, storage.parties)
    const { team, techniques } = teamFromParty(party.slots)
    return { team, partyTechniques: techniques, source: `browser-active:${party.name}` }
  }
  throw new Error('team required: use --team kit1,kit2 --preset <kit> --party-file <json> --party <name> --team-json <json|file> or --browser-storage <export>')
}

function resolveEncounter(p: Parsed): EncounterSpec | undefined {
  const raw = str(p, 'encounter')
  if (!raw) return undefined
  if (ENCOUNTER_PRESETS[raw]) return JSON.parse(JSON.stringify(ENCOUNTER_PRESETS[raw])) as EncounterSpec
  const enc = readJsonArg(raw) as EncounterSpec
  if (!enc || !Array.isArray(enc.waves)) throw new Error('--encounter must be an ENCOUNTER_PRESETS key or EncounterSpec JSON (with waves[])')
  if (!enc.id) enc.id = 'cli-encounter'
  const errors = validateEncounter(enc)
  if (errors.length) throw new Error(`invalid encounter: ${errors.join('; ')}`)
  return enc
}

function resolveEnemy(p: Parsed): EnemySpec {
  const jsonSpec = str(p, 'enemy-json')
  let spec: EnemySpec
  if (jsonSpec) {
    const parsed = readJsonArg(jsonSpec) as Partial<EnemySpec>
    spec = {
      name: parsed.name ?? 'CLI Enemy', count: parsed.count ?? 1, hp: parsed.hp ?? 500_000,
      spd: parsed.spd ?? 100, level: parsed.level ?? 80, toughness: parsed.toughness ?? 120,
      weaknesses: parsed.weaknesses ?? [], ...parsed,
    } as EnemySpec
  } else {
    const name = str(p, 'enemy') ?? 'boss'
    const level = Math.max(1, Math.round(num(p, 'enemy-level', 80)))
    const count = Math.max(1, Math.round(num(p, 'enemy-count', 1)))
    const weaknesses = parseWeakness(str(p, 'weakness'))
    if (ENEMY_PRESETS[name]) {
      spec = { ...ENEMY_PRESETS[name]!, count }
    } else {
      const fromCatalog = enemyAtLevel(name, level, count, weaknesses)
      if (!fromCatalog) {
        if (getVariant(name)) throw new Error(`enemy "${name}" has no raw stat table; use --enemy-json for custom numbers`)
        throw new Error(`unknown enemy "${name}" (try "cli list enemies <text>" or preset keys: ${Object.keys(ENEMY_PRESETS).join(', ')})`)
      }
      spec = fromCatalog
    }
  }
  if (given(p, 'enemy-count')) spec.count = Math.max(1, Math.round(num(p, 'enemy-count', spec.count)))
  if (given(p, 'enemy-level')) spec.level = Math.max(1, Math.round(num(p, 'enemy-level', spec.level)))
  if (given(p, 'enemy-hp')) spec.hp = Math.max(1, Math.round(num(p, 'enemy-hp', spec.hp)))
  if (given(p, 'enemy-spd')) spec.spd = num(p, 'enemy-spd', spec.spd)
  if (given(p, 'enemy-toughness')) spec.toughness = Math.max(0, num(p, 'enemy-toughness', spec.toughness))
  if (given(p, 'enemy-atk')) spec.atk = Math.max(0, num(p, 'enemy-atk', spec.atk ?? 0))
  if (given(p, 'enemy-effect-res')) spec.effectRes = num(p, 'enemy-effect-res', spec.effectRes ?? 0)
  const weakness = parseWeakness(str(p, 'weakness'))
  if (weakness) spec.weaknesses = weakness
  return spec
}

function endgameMode(v: string): EndgameMode {
  if ((ENDGAME_MODES as string[]).includes(v)) return v as EndgameMode
  throw new Error(`unknown endgame mode "${v}" (use: ${ENDGAME_MODES.join(', ')})`)
}

function buildSetup(p: Parsed): { setup: BattleSetup; context: Record<string, unknown> } {
  const storage = loadBrowserStorage(p)
  const prefs = storage?.simulation.prefs
  const settings = storage?.settings ?? {}
  const { team, partyTechniques, source: teamSource } = resolveTeam(p, storage)
  const seed = Math.round(given(p, 'seed') ? num(p, 'seed', 7)
    : Number.isFinite(prefs?.seed) ? prefs!.seed!
    : Number.isFinite(settings.defaultSeed) ? settings.defaultSeed!
    : 7)
  const debug = Math.max(0, Math.min(7, Math.round(given(p, 'debug') ? num(p, 'debug', 5)
    : Number.isFinite(prefs?.debug) ? prefs!.debug!
    : Number.isFinite(settings.debugLevel) ? settings.debugLevel!
    : 5)))
  const techniques = [...list(p, 'techniques'), ...list(p, 'technique')]
  const finalTech = techniques.length ? techniques : (bool(p, 'no-techniques') ? [] : (partyTechniques ?? []))
  const explicitEnemy = str(p, 'enemy') ?? str(p, 'enemy-json')
  const explicitEncounter = resolveEncounter(p)
  const egRaw = str(p, 'endgame')
  const explicitEgMode = str(p, 'endgame-mode') ?? (egRaw ? egRaw.split(':')[0] : undefined)

  const applyCycles = (setup: BattleSetup): void => {
    if (!given(p, 'cycles')) return
    setup.cycles = Math.max(1, Math.round(num(p, 'cycles', setup.cycles)))
    if (setup.encounter && typeof setup.encounter !== 'string') setup.encounter = { ...setup.encounter, cycles: setup.cycles }
  }

  let setup: BattleSetup
  if (explicitEgMode) {
    const parts = egRaw ? egRaw.split(':') : []
    const mode = endgameMode(explicitEgMode)
    const version = str(p, 'endgame-version') ?? parts[1]
    const section = str(p, 'endgame-section') ?? parts[2]
    if (!version || !section) {
      const versions = endgameVersions(mode)
      throw new Error(`--endgame requires mode:version:section (e.g. ${mode}:${versions[versions.length - 1] ?? '?'}:<section>); use "cli list endgame ${mode}"`)
    }
    const stage = str(p, 'endgame-stage') ?? parts[3]
    const room = str(p, 'endgame-room') ?? parts[4]
    const battle = str(p, 'endgame-battle') ?? parts[5]
    const eg = endgameSetup(mode, version, section, team, {
      stage: stage !== undefined ? Number(stage) : undefined,
      room: room !== undefined ? Number(room) : undefined,
      battle: battle !== undefined ? Number(battle) : undefined,
      seed,
    })
    if (!eg) throw new Error(`endgame stage not found: ${mode}:${version}:${section} (use "cli list endgame ${mode} ${version}")`)
    setup = eg
    applyCycles(setup)
  } else if (!explicitEncounter && !explicitEnemy && prefs?.mode === 'endgame' && prefs.endgame?.mode && prefs.endgame.version && prefs.endgame.stage) {
    const egp = prefs!.endgame!
    const mode = endgameMode(egp.mode!)
    const roomIdx = (mode === 'MoC' || mode === 'AA') && egp.room !== undefined && egp.room !== ''
      ? Number(egp.room) : undefined
    const battleIdx = egp.battle !== undefined && egp.battle !== '' ? Number(egp.battle) : 0
    const eg = endgameSetup(mode, egp.version!, egp.stage!, team, {
      room: Number.isFinite(roomIdx) ? roomIdx : undefined,
      battle: Number.isFinite(battleIdx) ? battleIdx : 0,
      seed,
    })
    if (!eg) throw new Error(`browser storage endgame prefs not resolvable: ${egp.mode}:${egp.version}:${egp.stage}`)
    setup = eg
    applyCycles(setup)
  } else if (explicitEncounter) {
    const enemy = explicitEnemy ? resolveEnemy(p) : explicitEncounter.waves[0]![0]!
    const cycles = Math.max(1, Math.round(given(p, 'cycles')
      ? num(p, 'cycles', 4)
      : explicitEnemy && Number.isFinite(prefs?.cycles) && prefs!.cycles! > 0 ? prefs!.cycles!
      : (explicitEncounter.cycles ?? 4)))
    setup = { team, enemy, cycles, seed }
    if (!explicitEnemy) {
      explicitEncounter.cycles = cycles
      setup.encounter = explicitEncounter
    } else setup.enemy = enemy
  } else if (!explicitEnemy && prefs?.mode === 'custom' && prefs.custom && Array.isArray(prefs.custom.waves) && prefs.custom.waves.length) {
    const custom = JSON.parse(JSON.stringify(prefs.custom)) as EncounterSpec
    if (!custom.id) custom.id = 'browser-custom-encounter'
    const errors = validateEncounter(custom)
    if (errors.length) throw new Error(`browser storage custom encounter is invalid: ${errors.join('; ')}`)
    const cycles = Math.max(1, Math.round(given(p, 'cycles') ? num(p, 'cycles', 4)
      : Number.isFinite(prefs.cycles) && prefs.cycles! > 0 ? prefs.cycles! : (custom.cycles ?? 4)))
    custom.cycles = cycles
    setup = { team, enemy: custom.waves[0]![0]!, cycles, seed, encounter: custom }
  } else {
    const enemy = resolveEnemy(p)
    const cycles = Math.max(1, Math.round(given(p, 'cycles') ? num(p, 'cycles', 4)
      : Number.isFinite(prefs?.cycles) && prefs!.cycles! > 0 ? prefs!.cycles! : 4))
    setup = { team, enemy, cycles, seed }
  }
  setup.seed = seed
  setup.log = { debug: debug as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 }
  if (finalTech.length) setup.techniques = finalTech
  if (bool(p, 'aha')) setup.aha = true
  if (bool(p, 'no-aha')) setup.aha = false
  if (given(p, 'exo-toughness')) setup.enemyExoToughnessPct = num(p, 'exo-toughness', 0)
  if (bool(p, 'battlefield-split')) setup.battlefieldSplit = true
  const hpScale = num(p, 'enemy-hp-mult', num(p, 'hp-scale', 1))
  if (Number.isFinite(hpScale) && hpScale > 0 && hpScale !== 1) {
    const seen = new WeakSet<object>()
    const scaleEnemy = (e: EnemySpec): void => {
      if (seen.has(e)) return
      seen.add(e)
      e.hp = Math.max(1, Math.round(e.hp * hpScale))
      if (Array.isArray(e.hpPhases)) e.hpPhases = e.hpPhases.map(x => Math.max(1, Math.round(x * hpScale)))
    }
    if (setup.encounter && typeof setup.encounter !== 'string') {
      for (const wave of setup.encounter.waves ?? []) for (const e of wave ?? []) scaleEnemy(e)
    }
    for (const wave of setup.enemyWaves ?? []) for (const e of wave ?? []) scaleEnemy(e)
    scaleEnemy(setup.enemy)
  }
  const modsRaw = str(p, 'manual-mods')
  const mods = modsRaw ? readJsonArg(modsRaw) : []
  const manualMods = Array.isArray(mods) ? [...mods] : []
  for (const m of list(p, 'manual-mod')) {
    const [stat, side, value] = m.split(':')
    if (!stat || (side !== 'ally' && side !== 'enemy') || !Number.isFinite(Number(value))) {
      throw new Error(`--manual-mod expects stat:side:value, got "${m}"`)
    }
    manualMods.push({ stat, side, value: Number(value) })
  }
  if (manualMods.length) setup.manualMods = [...(setup.manualMods ?? []), ...manualMods]
  const context = {
    team: setup.team.map(t => ({ kitId: t.kitId, eidolon: t.eidolon ?? 0, level: t.level ?? 80, gear: t.gear ? { coneId: t.gear.coneId, si: t.gear.si, relicSets: t.gear.relicSets, planarId: t.gear.planarId } : undefined })),
    teamSource,
    enemy: setup.encounter ? undefined : { name: setup.enemy.name, count: setup.enemy.count, level: setup.enemy.level, hp: setup.enemy.hp, spd: setup.enemy.spd, toughness: setup.enemy.toughness, weaknesses: setup.enemy.weaknesses },
    encounter: typeof setup.encounter === 'string' ? setup.encounter : setup.encounter?.id,
    cycles: setup.cycles,
    seed: setup.seed,
    techniques: setup.techniques ?? [],
    debug,
    storage: storage?.source,
  }
  return { setup, context }
}

function renderSim(show: string[], sim: Simulator, fullTrace: boolean, context: Record<string, unknown>): string[] {
  const blocks: string[] = []
  const expand = show.includes('all') ? ['summary', 'trace', 'damage'] : show
  for (const kind of expand) {
    switch (kind) {
      case 'trace': blocks.push(sim.logger.debugTrace({ full: fullTrace })); break
      case 'trace-full': blocks.push(sim.logger.debugTrace({ full: true })); break
      case 'summary': blocks.push(sim.logger.summary()); break
      case 'summary-json': blocks.push(sim.logger.summaryJson()); break
      case 'combat': blocks.push(sim.logger.combatLog()); break
      case 'damage': blocks.push(sim.logger.damageBreakdown()); break
      case 'events': blocks.push(sim.logger.jsonl()); break
      case 'events-jsonl': blocks.push(sim.logger.jsonl()); break
      case 'damage-jsonl': blocks.push(sim.logger.damageJsonl()); break
      case 'states': blocks.push(sim.logger.statesJsonl()); break
      case 'states-jsonl': blocks.push(sim.logger.statesJsonl()); break
      case 'replay': blocks.push(sim.logger.replay()); break
      case 'context': blocks.push(JSON.stringify(context, null, 2)); break
      case 'json':
        blocks.push(JSON.stringify({
          context,
          summary: JSON.parse(sim.logger.summaryJson()),
          damage: sim.logger.damage,
        }, null, 2))
        break
      default: throw new Error(`unknown --show value "${kind}" (use summary, trace, trace-full, combat, damage, events, events-jsonl, states-jsonl, damage-jsonl, summary-json, replay, context, json, all)`)
    }
  }
  return blocks
}

function cmdTrace(p: Parsed): void {
  const { setup, context } = buildSetup(p)
  const sim = runBattle(setup)
  const show = (str(p, 'show') ?? str(p, 'format') ?? 'trace').split(',').map(s => s.trim()).filter(Boolean)
  const blocks = renderSim(show, sim, bool(p, 'full-trace'), context)
  const text = blocks.join('\n\n')
  const outDir = str(p, 'out-dir')
  if (outDir) {
    const dir = isAbsolute(outDir) ? outDir : resolve(process.cwd(), outDir)
    mkdirSync(dir, { recursive: true })
    writeFileSync(resolve(dir, 'context.json'), JSON.stringify(context, null, 2), 'utf8')
    writeFileSync(resolve(dir, 'summary.json'), sim.logger.summaryJson(), 'utf8')
    writeFileSync(resolve(dir, 'combat.log'), sim.logger.combatLog(), 'utf8')
    writeFileSync(resolve(dir, 'trace.txt'), sim.logger.debugTrace({ full: bool(p, 'full-trace') }), 'utf8')
    writeFileSync(resolve(dir, 'events.jsonl'), sim.logger.jsonl(), 'utf8')
    writeFileSync(resolve(dir, 'damage.jsonl'), sim.logger.damageJsonl(), 'utf8')
    writeFileSync(resolve(dir, 'damage.txt'), sim.logger.damageBreakdown(), 'utf8')
    if (sim.logger.debug >= 6) writeFileSync(resolve(dir, 'states.jsonl'), sim.logger.statesJsonl(), 'utf8')
    console.log(`written: ${dir}`)
  }
  outputText(text, str(p, 'out'))
}

function runSimWithSetup(p: Parsed): { setup: BattleSetup; sim: Simulator } {
  const { setup } = buildSetup(p)
  return { setup, sim: runBattle(setup) }
}

function rerunHashes(setup: BattleSetup): { eventHash: string; stateHash: string } {
  const s2 = runBattle(setup)
  return { eventHash: s2.logger.eventHash(), stateHash: s2.logger.hash() }
}

function cmdAudit(p: Parsed): void {
  const { setup, sim } = runSimWithSetup(p)
  const rerun = bool(p, 'no-rerun') ? undefined : rerunHashes(setup)
  const report = auditTeam({ sim, team: setup.team, rerun })
  if (bool(p, 'json')) jsonOut(report, str(p, 'out'))
  else outputText(report.text, str(p, 'out'))
  if (!report.ok) process.exitCode = 1
}

function cmdAnalyze(p: Parsed): void {
  const { setup, sim } = runSimWithSetup(p)
  const rerun = bool(p, 'no-rerun') ? undefined : rerunHashes(setup)
  const result = analyzeRun({ sim, team: setup.team, rerun })
  if (bool(p, 'json')) jsonOut(result, str(p, 'out'))
  else outputText(result.text, str(p, 'out'))
  if (!result.ok) process.exitCode = 1
}

function cmdAttribution(p: Parsed): void {
  const { sim } = runSimWithSetup(p)
  jsonOut(attributeDamage(sim), str(p, 'out'))
}

function cmdProfile(p: Parsed): void {
  const { sim } = runSimWithSetup(p)
  jsonOut(behaviorProfile(sim), str(p, 'out'))
}

// ------------------------------------------------------------------ catalogs / validation / pass-through

function cmdList(p: Parsed): void {
  const sub = p._[1] ?? ''
  const search = (p._[2] ?? str(p, 'filter') ?? '').toLowerCase()
  const asJson = bool(p, 'json')
  const match = (s: string): boolean => !search || s.toLowerCase().includes(search)
  if (sub === 'kits') {
    const rows = KITS.filter(k => match(`${k.id} ${k.name} ${KIT_PATH[k.id] ?? ''}`))
    if (asJson) jsonOut(rows.map(k => ({ id: k.id, name: k.name, path: KIT_PATH[k.id] ?? '' })))
    else for (const k of rows) console.log(`${k.id.padEnd(28)} ${(KIT_PATH[k.id] ?? '').padEnd(16)} ${k.name}`)
    return
  }
  if (sub === 'presets') {
    const ids = Object.keys(PRESETS).filter(id => match(id)).sort()
    if (search) {
      const id = ids[0] ?? (PRESETS[search] ? search : undefined)
      if (!id) throw new Error(`unknown preset "${search}"`)
      const info = { id, preset: PRESETS[id], teams: presetTeams(id) }
      if (asJson) jsonOut(info)
      else console.log(JSON.stringify(info, null, 2))
    } else if (asJson) jsonOut(ids)
    else console.log(ids.join('\n'))
    return
  }
  if (sub === 'enemies') {
    const rows = DEFINITIONS.filter(d => match(`${d.baseName} ${d.faction.join(' ')} ${d.variants.map(v => v.title).join(' ')}`))
    if (asJson) jsonOut(rows.map(d => ({ baseName: d.baseName, rank: d.defaultRank, faction: d.faction, variants: d.variants.map(v => ({ title: v.title, mode: v.mode, rank: v.rank })) })))
    else for (const d of rows) console.log(`${d.baseName} [${d.defaultRank}] — ${d.variants.map(v => `${v.title}${v.mode ? ` (${v.mode})` : ''}`).join(', ')}`)
    return
  }
  if (sub === 'encounters') {
    if (asJson) jsonOut(Object.keys(ENCOUNTER_PRESETS))
    else for (const [k, v] of Object.entries(ENCOUNTER_PRESETS)) console.log(`${k.padEnd(12)} ${v.mode ?? ''} cycles=${v.cycles ?? ''} waves=${v.waves.length}`)
    return
  }
  if (sub === 'gear') {
    const type = str(p, 'type')
    const rows = [
      ...(type && type !== 'cone' ? [] : LIGHT_CONES.map(x => ({ type: 'cone', id: x.id, name: x.name, path: x.path }))),
      ...(type && type !== 'relic' ? [] : RELIC_SETS.map(x => ({ type: 'relic', id: x.id, name: x.name }))),
      ...(type && type !== 'planar' ? [] : PLANAR_SETS.map(x => ({ type: 'planar', id: x.id, name: x.name }))),
    ].filter(x => match(`${x.type} ${x.id} ${x.name} ${'path' in x ? x.path ?? '' : ''}`))
    if (asJson) jsonOut(rows)
    else for (const x of rows) console.log(`${x.type.padEnd(7)} ${x.id.padEnd(36)} ${x.name ?? ''}`)
    return
  }
  if (sub === 'endgame') {
    const modeArg = p._[2]
    const versionArg = p._[3]
    if (!modeArg) { for (const m of ENDGAME_MODES) console.log(m); return }
    const mode = endgameMode(modeArg)
    if (!versionArg) { for (const v of endgameVersions(mode)) console.log(v); return }
    const rows = endgameSections(mode, versionArg).map(s => {
      const st = endgameStage(mode, versionArg, s.id)
      return { id: s.id, title: s.title, battles: st?.battles.length ?? 0, rooms: st?.rooms.length ?? 0, maxCycles: st?.maxCycles }
    })
    if (asJson) jsonOut(rows)
    else for (const r of rows) console.log(`${r.id.padEnd(24)} ${r.title} battles=${r.battles} rooms=${r.rooms} cycles=${Array.isArray(r.maxCycles) ? r.maxCycles.join('+') : r.maxCycles}`)
    return
  }
  if (sub === 'capabilities') {
    const rows = CAPABILITIES.filter(c => match(`${c.group} ${c.id} ${c.label} ${c.status} ${c.backend.join(' ')}`))
    if (asJson) jsonOut(rows)
    else for (const c of rows) console.log(`${c.group.padEnd(9)} ${c.status.padEnd(10)} ${c.id.padEnd(24)} ${c.label} :: ${c.backend.join(', ')}`)
    return
  }
  if (sub === 'parties') {
    const file = str(p, 'file') ?? p._[2]
    const col = file ? loadParties(file) : loadBrowserStorage(p, { required: true })!.parties
    if (asJson) jsonOut(col)
    else for (const party of col.parties) {
      const slots = party.slots.map(s => `${s.kitId || '?'}${s.eidolon ? `@${s.eidolon}` : ''}`).join(', ')
      console.log(`${party.id} ${party.name}: ${slots}`)
    }
    return
  }
  throw new Error(`unknown list target "${sub}" (use kits|presets|enemies|encounters|gear|endgame|capabilities|parties)`)
}

function cmdParties(p: Parsed): void {
  const sub = p._[1] ?? 'list'
  const file = str(p, 'file') ?? str(p, 'party-file') ?? (sub !== 'run' ? p._[2] : undefined)
  const storage = file ? undefined : loadBrowserStorage(p, { required: true })
  const col = file ? loadParties(file) : storage!.parties
  if (sub === 'list') {
    if (bool(p, 'json')) jsonOut(col)
    else for (const party of col.parties) {
      console.log(`${party.id}\t${party.name}\t${party.slots.map(s => `${s.kitId || '?'}${s.eidolon ? `@${s.eidolon}` : ''}`).join(', ')}`)
    }
    return
  }
  if (sub === 'show') {
    const party = pickParty(p, col)
    jsonOut({ id: party.id, name: party.name, slots: party.slots, team: teamFromParty(party.slots) }, str(p, 'out'))
    return
  }
  if (sub === 'run') {
    if (file) p.flags['party-file'] = file
    cmdTrace(p)
    return
  }
  throw new Error(`unknown parties command "${sub}" (use list|show|run)`)
}

function cmdStorage(p: Parsed): void {
  const sub = p._[1] ?? 'show'
  const storage = loadBrowserStorage(p, { required: true })!
  const normalized = {
    source: storage.source,
    settings: storage.settings,
    prefs: storage.simulation.prefs ?? {},
    hasLastLog: storage.simulation.lastLog !== undefined,
    parties: storage.parties.parties.map(party => ({
      id: party.id, name: party.name, active: party.id === storage.parties.activeId,
      slots: party.slots.map(s => `${s.kitId || '?'}${s.eidolon ? `@${s.eidolon}` : ''}`),
    })),
  }
  if (sub === 'json' || bool(p, 'json')) { jsonOut(normalized, str(p, 'out')); return }
  if (sub === 'show' || sub === 'inspect') {
    console.log(`storage: ${normalized.source}`)
    console.log(`settings: ${JSON.stringify(normalized.settings)}`)
    console.log(`prefs: ${JSON.stringify(normalized.prefs)}`)
    console.log(`lastLog: ${normalized.hasLastLog ? 'present' : 'none'}`)
    console.log(`parties: ${normalized.parties.length}`)
    for (const party of normalized.parties) console.log(`  ${party.active ? '*' : ' '} ${party.id} ${party.name}: ${party.slots.join(', ')}`)
    return
  }
  throw new Error(`unknown storage command "${sub}" (use show|json)`)
}

function cmdEndgame(p: Parsed): void {
  const sub = p._[1] ?? 'list'
  if (sub === 'list') {
    const rest = { ...p, _: ['list', 'endgame', ...p._.slice(2)] }
    cmdList(rest)
    return
  }
  if (sub === 'run') {
    // `endgame run MoC:version:section:stage:room:battle ...` or with --endgame
    if (p._.length > 2 && !str(p, 'endgame')) p.flags['endgame'] = p._.slice(2).join(':')
    cmdTrace(p)
    return
  }
  throw new Error(`unknown endgame command "${sub}" (use list|run)`)
}

function cmdValidate(p: Parsed): void {
  const sub = p._[1]
  const spec = str(p, 'file') ?? str(p, 'json')
  if (!spec) throw new Error(`validate ${sub ?? ''} requires --file <path> or --json <value>`)
  const value = readJsonArg(spec)
  if (sub === 'encounter') {
    const errors = validateEncounter(value)
    if (bool(p, 'json')) jsonOut({ ok: errors.length === 0, errors })
    else if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 } else console.log('ok')
    return
  }
  if (sub === 'build') {
    const errors = validateBuild(value as BuildSpec)
    if (bool(p, 'json')) jsonOut({ ok: errors.length === 0, errors, resolved: errors.length ? undefined : resolveBuild(value as BuildSpec) })
    else if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 } else console.log('ok')
    return
  }
  if (sub === 'team') {
    const arr = Array.isArray(value) ? value : value?.team
    const errors: string[] = []
    if (!Array.isArray(arr)) errors.push('team must be an array')
    else for (const t of arr) {
      if (!t?.kitId || !kitById(t.kitId)) errors.push(`unknown kit: ${t?.kitId ?? '?'}`)
      if ((t?.eidolon ?? 0) < 0 || (t?.eidolon ?? 0) > 6) errors.push(`eidolon out of range for ${t.kitId}: ${t.eidolon}`)
    }
    if (bool(p, 'json')) jsonOut({ ok: errors.length === 0, errors })
    else if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 } else console.log('ok')
    return
  }
  throw new Error(`unknown validate target "${sub ?? ''}" (use encounter|build|team)`)
}

function cmdBuild(p: Parsed): void {
  const sub = p._[1]
  const spec = str(p, 'file') ?? str(p, 'json')
  if (!spec) throw new Error(`build ${sub ?? ''} requires --file <path> or --json <value>`)
  const value = readJsonArg(spec) as BuildSpec & Partial<TeamSpec>
  const buildSpec: BuildSpec = value.build ?? value
  if (sub === 'resolve') { jsonOut(resolveBuild(buildSpec), str(p, 'out')); return }
  if (sub === 'validate') {
    const errors = validateBuild(buildSpec)
    if (bool(p, 'json')) jsonOut({ ok: errors.length === 0, errors })
    else if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 } else console.log('ok')
    return
  }
  if (sub === 'apply') {
    const teamSpec = value.build ? value : { kitId: '', build: value }
    jsonOut(applyBuild(teamSpec as TeamSpec), str(p, 'out'))
    return
  }
  throw new Error(`unknown build command "${sub ?? ''}" (use resolve|validate|apply)`)
}

function cmdCapabilities(p: Parsed): void {
  if (bool(p, 'json')) jsonOut(CAPABILITIES)
  else for (const c of CAPABILITIES) console.log(`${c.group.padEnd(9)} ${c.status.padEnd(10)} ${c.id.padEnd(24)} ${c.label} :: ${c.backend.join(', ')}`)
}

function cmdListHelp(): void {
  console.log(`list <target> [search]
  kits [filter]                 all kits (id, path, name)
  presets [kit]                 preset ids / one preset detail + teams
  enemies [search]              enemy catalog (base names + variants)
  encounters                    ENCOUNTER_PRESETS
  gear [search] [--type cone|relic|planar]
  endgame [mode] [version]      endgame modes / versions / sections
  capabilities [search]         backend capability registry
  parties --file <json>         saved parties from FiniteHSR.parties export`)
}

function runSpawn(cmd: string, args: string[], extraEnv?: Record<string, string>): never {
  const r = spawnSync(cmd, args, {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...extraEnv },
    shell: process.platform === 'win32',
  })
  process.exit(r.status ?? 1)
}

function cmdPassThrough(cmd: string, p: Parsed, rawArgs: string[]): never {
  const tsx = (file: string, args: string[] = []) => runSpawn(process.execPath, ['--max-old-space-size=12288', '--import', 'tsx', resolve(ROOT, file), ...args])
  const npm = (script: string, args: string[] = []) => runSpawn('npm', ['run', script, ...args])
  if (cmd === 'verify') tsx('src/verification/index.ts', rawArgs)
  if (cmd === 'test') tsx('tests/index.ts', rawArgs)
  if (cmd === 'check') tsx('src/core/check.ts', rawArgs)
  if (cmd === 'deviations') tsx('src/verification/deviations.ts', rawArgs)
  if (cmd === 'sweep') tsx('src/core/debug-sweep.ts', rawArgs)
  if (cmd === 'debug-kits') tsx('src/core/debug-kits.ts', rawArgs)
  if (cmd === 'probe-eidolon') tsx('src/core/probe-eidolon-ladder.ts', rawArgs)
  if (cmd === 'lint') npm('lint', rawArgs)
  if (cmd === 'ci') npm('ci', rawArgs)
  if (cmd === 'web-build') npm('build', rawArgs)
  if (cmd === 'lab') {
    const name = p._[1] ?? 'all'
    const file = name === 'all' ? 'debug/lab/all.ts' : `debug/lab/${name}.ts`
    if (!existsSync(resolve(ROOT, file))) throw new Error(`unknown lab "${name}" (available: all, damage, timeline, break, buffs, energy, fua, gear, summons, teams, guard)`)
    tsx(file, rawArgs.filter(a => a !== name))
  }
  if (cmd === 'data') {
    const which = p._[1] ?? ''
    const map: Record<string, string> = { moc: 'scripts/build-endgame-moc.mjs', nanoka: 'scripts/build-endgame-nanoka.mjs' }
    const file = map[which]
    if (!file) throw new Error(`unknown data target "${which}" (use moc|nanoka)`)
    runSpawn(process.execPath, [resolve(ROOT, file), ...rawArgs.slice(1)])
  }
  throw new Error(`unknown pass-through command ${cmd}`)
}

async function cmdApi(p: Parsed): Promise<void> {
  const modArg = p._[1]
  const exportName = p._[2]
  if (!modArg) throw new Error('api requires <module> <export> [json args...] (or api <module> --list)')
  const modPath = isAbsolute(modArg) ? modArg : resolve(ROOT, modArg)
  const file = existsSync(modPath) ? modPath : existsSync(`${modPath}.ts`) ? `${modPath}.ts` : modPath
  if (!existsSync(file)) throw new Error(`module not found: ${modArg}`)
  const mod = await import(pathToFileURL(file).href) as Record<string, unknown>
  if (bool(p, 'list')) {
    const names = Object.keys(mod).filter(k => k !== 'default').sort()
    outputText(names.join('\n'), str(p, 'out'))
    return
  }
  if (!exportName) throw new Error(`api ${modArg}: export name required or use --list`)
  const fn = mod[exportName]
  if (typeof fn !== 'function') throw new Error(`export "${exportName}" in ${modArg} is not a function`)
  let args: unknown[]
  const argsJson = str(p, 'args-json')
  const argsFile = str(p, 'args-file')
  if (argsJson !== undefined) {
    const parsed = JSON.parse(argsJson)
    args = Array.isArray(parsed) ? parsed : [parsed]
  } else if (argsFile) {
    const parsed = JSON.parse(readFileSync(isAbsolute(argsFile) ? argsFile : resolve(process.cwd(), argsFile), 'utf8'))
    args = Array.isArray(parsed) ? parsed : [parsed]
  } else {
    args = p._.slice(3).map(a => { try { return JSON.parse(a) } catch { return a } })
  }
  const result = await (fn as (...a: unknown[]) => unknown)(...args)
  jsonOut(result, str(p, 'out'))
}

const HELP = `FiniteHSR CLI

Usage:
  npm run cli -- <command> [options]
  npm run trace -- --team <kits> --enemy <name> [--seed 7] [--show trace]
  npm run cli -- api <module> <export> [json args...]  # call any exported function

Trace / simulation:
  trace (aliases: run, battle, simulate, preset)
    --team <kit1,kit2,...>        kit ids; optional @eidolon: castorice@2,evernight@2
    --eidolons <n1,n2,...>        positional eidolons override
    --eidolon <n>                 same eidolon for all team members
    --level <1..80>               same level for all team members
    --preset <kit>                run the kit's recommended preset team
    --team-json <json|file>       full TeamSpec[] (gear, levels, traces, strategy, ...)
    --party-file <json>           exported localStorage FiniteHSR.parties JSON
    --party <name|id|index>       party to pick from --party-file or browser storage
    --browser-storage <json|file|-> apply browser localStorage export
                                  (FiniteHSR.settings, FiniteHSR.simulation, FiniteHSR.parties);
                                  auto-detected from FINITEHSR_STORAGE or finitehsr-storage.json
    --no-browser-storage          ignore auto-detected browser storage
    --enemy <preset-key|name>     ENEMY_PRESETS key or enemy catalog title/base name
    --enemy-json <json|file>      custom EnemySpec
    --enemy-count/level/hp/spd/toughness/atk/effect-res <n>  overrides
    --enemy-hp-mult <x>           scale enemy HP (and HP phases) by x; alias --hp-scale
    --weakness <Fire,Quantum,...> enemy weakness override
    --encounter <key|json|file>   ENCOUNTER_PRESETS key or EncounterSpec
    --endgame <mode:version:section[:stage[:room[:battle]]]>
    --seed <n> (default 7) --cycles <n> (default 4) --debug <0..7> (default 5)
    --techniques <a,b> / --technique <kit> (repeatable) / --no-techniques
    --aha / --no-aha --exo-toughness <pct> --battlefield-split
    --manual-mod <stat:side:value> (repeatable) / --manual-mods <json>
    --show <list>                 summary, trace, trace-full, combat, damage,
                                  events-jsonl, states-jsonl, damage-jsonl,
                                  summary-json, replay, json, all (default trace)
    --full-trace                  include multiplier breakdown in trace
    --out <file>                  write output instead of stdout
    --out-dir <dir>               write context/summary/combat/trace/events/damage files
    --format <list>               alias of --show

Saved parties / browser storage:
  parties list --file <FiniteHSR.parties JSON> | --browser-storage <export.json>
  parties show --file <json> --party <name|id|index>
  parties run --file <json> [--party ...] [trace options]
  list parties --file <json> | --browser-storage <export.json>
  storage show --browser-storage <export.json>      # parsed browser settings/prefs/parties
  storage json --browser-storage <export.json>

Catalogs:
  list kits|presets|enemies|encounters|gear|endgame|capabilities|parties [search] [--json]
  endgame list [mode] [version]
  endgame run <mode:version:section[:stage[:room[:battle]]]> [trace options]
  capabilities
  audit [trace options]          Equity/invariant audit report (team audit)
  analyze [trace options]        Full run analysis (metrics + audit + attribution)
  attribution [trace options]    Damage attribution JSON
  profile [trace options]        Behavior profile JSON

Validation / config:
  validate encounter|build|team --file <json> | --json <json>
  build resolve|validate|apply --file <json> | --json <json>

Generic API escape hatch (any exported TS function):
  api <module> --list
  api <module> <export> [json args...] | --args-json '<json array>' | --args-file <json>
  example: npm run cli -- api src/analysis/audit.ts auditTeam --args-file input.json

Existing project entrypoints:
  verify [kit] [--golden] [--log] [--log-damage] [--slot name]
  test [filter]
  check
  lab [all|damage|timeline|break|buffs|energy|fua|gear|summons|teams|guard]
  deviations
  sweep
  debug-kits
  probe-eidolon
  data moc|nanoka
  lint
  web-build
  ci
`

async function main(argv: string[]): Promise<void> {
  if (!argv.length || argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h') {
    process.stdout.write(HELP)
    return
  }
  const cmd = argv[0]!
  const rest = argv.slice(1)
  const parsed = parseArgs(rest)
  if (cmd === 'preset' && !str(parsed, 'preset') && parsed._[0] && !str(parsed, 'team')) {
    parsed.flags['preset'] = parsed._[0]
    parsed._ = parsed._.slice(1)
  }
  const prefixed = { ...parsed, _: [cmd, ...parsed._] }
  if (cmd === 'trace' || cmd === 'run' || cmd === 'battle' || cmd === 'simulate' || cmd === 'preset') {
    cmdTrace(prefixed)
    return
  }
  if (cmd === 'list') { cmdList(prefixed); return }
  if (cmd === 'parties') { cmdParties(prefixed); return }
  if (cmd === 'storage') { cmdStorage(prefixed); return }
  if (cmd === 'endgame') { cmdEndgame(prefixed); return }
  if (cmd === 'validate') { cmdValidate(prefixed); return }
  if (cmd === 'build') { cmdBuild(prefixed); return }
  if (cmd === 'capabilities') { cmdCapabilities(prefixed); return }
  if (cmd === 'audit') { cmdAudit(prefixed); return }
  if (cmd === 'analyze') { cmdAnalyze(prefixed); return }
  if (cmd === 'attribution') { cmdAttribution(prefixed); return }
  if (cmd === 'profile') { cmdProfile(prefixed); return }
  if (cmd === 'help-list') { cmdListHelp(); return }
  if (cmd === 'api') { await cmdApi(prefixed); return }
  if (['verify', 'test', 'check', 'lab', 'deviations', 'sweep', 'debug-kits', 'probe-eidolon', 'data', 'lint', 'web-build', 'ci'].includes(cmd)) {
    cmdPassThrough(cmd, prefixed, rest)
  }
  throw new Error(`unknown command "${cmd}" (run with --help)`)
}

main(process.argv.slice(2)).catch(err => {
  console.error(`cli: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
