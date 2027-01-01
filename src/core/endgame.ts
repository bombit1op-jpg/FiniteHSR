import ENDGAME from '../../hsr-data/data/endgame-slim.json'
import ENDGAME_EFFECT_META from '../../hsr-data/data/endgame-effects.json'
import { ELEMS } from './enemy'
import { enemyAtLevel } from './enemy/level'
import { ENEMY_FORMATIONS } from './enemy/mechanics'
import type { Elem } from './entities/Unit'
import type { BattleSetup, EnemySpec, TeamSpec } from './battle'
import { seasonFor, SEASON_MODS } from './endgameSeason'

export type EndgameMode = 'MoC' | 'PF' | 'AS' | 'AA'

export const ENDGAME_MODES: EndgameMode[] = ['MoC', 'PF', 'AS', 'AA']

export { ELEMS }

export interface EndgameCard {
  name: string
  count: number
  weaknesses?: Elem[]
  /** archive cards sometimes carry the fandom singular spelling */
  weakness?: Elem[]
  /** stage-resolved stats from nanoka endgame archive (base enemy stats otherwise) */
  hp?: number
  atk?: number
  def?: number
  spd?: number
  toughness?: number
  monsterId?: number
  hpPhases?: number[]
  invasionLevel?: number
  voracityHpRatio?: number
  voracityHp?: number
}

export interface EndgameNode {
  label: string
  /** flattened card list; derived from waves when omitted */
  cards?: EndgameCard[]
  /** real wave split of this node; `cards` is the flattened fallback */
  waves?: EndgameCard[][]
  types?: Elem[]
  invasionLevel?: number
  voracityHpRatio?: number
  invasionDesc?: string
}

export interface EndgameSection {
  id: string
  title: string
  url: string
  blocks: EndgameBlock[]
}

export interface EndgameBlock {
  label: string
  list?: string[]
  content?: string
  types?: Elem[]
  cards?: EndgameCard[]
  waves?: EndgameCard[][]
  nodes?: EndgameNode[]
}

export interface EndgameStage {
  mode: EndgameMode
  version: string
  id: string
  title: string
  maxCycles: number | number[]
  enemyLevels: number[]
  objectives: string[]
  /** Named rooms in source order; MoC rooms are sequential waves of one stage run. */
  rooms: EndgameRoom[]
  battles: EndgameBattle[]
}

export interface EndgameRoom {
  id: string
  /** Existing enemy profiles with the archive's level curve applied. */
  enemies: EnemySpec[]
  /** real waves of the node (each half has its own sequence); `[enemies]` when unknown */
  waves?: EnemySpec[][]
  types?: Elem[]
  invasionLevel?: number
  voracityHpRatio?: number
  invasionDesc?: string
}

export interface EndgameBattle {
  /** Independently selectable room/fight, e.g. 'Node 1'. */
  id: string
  /** Enemy level of this room (AS: chosen stage level). */
  level: number
  /** Sequential waves inside this room; a Node is not itself a wave. */
  waves: EnemySpec[][]
  types?: Elem[]
}

export interface EndgameEffect {
  id: string
  label: string
  description: string
  types?: Elem[]
  rotationId?: string
  liveBegin?: string
  liveEnd?: string
  begin?: string
  end?: string
}

function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------- sources

let NANOKA: any = null
let MOC_ARCHIVE: any = null
let endgameDataPromise: Promise<void> | null = null

function buildEndgameData(): Record<EndgameMode, any[]> {
  const nanoka = ((NANOKA as any)?.modes ?? {}) as Record<string, any[]>
  const moc = nanoka.MoC?.length ? nanoka.MoC : ((MOC_ARCHIVE as any)?.modes?.MoC ?? (ENDGAME as any).modes?.MoC)
  return {
    ...(ENDGAME as any).modes,
    ...(nanoka.PF?.length ? { PF: nanoka.PF } : {}),
    ...(nanoka.AS?.length ? { AS: nanoka.AS } : {}),
    ...(nanoka.AA?.length ? { AA: nanoka.AA } : {}),
    MoC: moc,
  } as Record<EndgameMode, any[]>
}

let data = buildEndgameData()

export async function ensureEndgameData(): Promise<void> {
  if (NANOKA && MOC_ARCHIVE) return
  if (!endgameDataPromise) {
    endgameDataPromise = Promise.all([
      import('../../hsr-data/endgame-nanoka.json'),
      import('../../hsr-data/endgame-moc.json'),
    ]).then(([nanokaMod, mocMod]) => {
      NANOKA = (nanokaMod as any).default ?? nanokaMod
      MOC_ARCHIVE = (mocMod as any).default ?? mocMod
      data = buildEndgameData()
    })
  }
  return endgameDataPromise
}

// ---------------------------------------------------------------- level curves / enemy specs
// Live in `enemy/level.ts` so the battle engine does not bundle the archive JSON.

export { enemyAtLevel } from './enemy/level'

export function buildEnemies(cards: EndgameCard[], level: number, stage?: number): EnemySpec[] {
  const out: EnemySpec[] = []
  for (const c of cards) {
    const spec = enemyAtLevel(c.name, level, c.count ?? 1, (c.weaknesses?.length ? c.weaknesses : c.weakness))
    if (spec) {
      if (typeof c.hp === 'number') spec.hp = Math.round(c.hp)
      if (typeof c.atk === 'number') spec.atk = Math.round(c.atk)
      if (typeof c.def === 'number') spec.def = Math.round(c.def)
      if (typeof c.spd === 'number') spec.spd = Math.round(c.spd * 10) / 10
      if (typeof c.toughness === 'number') spec.toughness = Math.round(c.toughness)
      if (Array.isArray(c.hpPhases) && c.hpPhases.length > 1) (spec as any).hpPhases = c.hpPhases
      if (typeof c.invasionLevel === 'number') (spec as any).invasionLevel = c.invasionLevel
      if (typeof c.voracityHpRatio === 'number') (spec as any).voracityHpRatio = c.voracityHpRatio
      if (typeof c.voracityHp === 'number') (spec as any).voracityHp = c.voracityHp
      if (stage !== undefined) spec.stage = stage
      out.push(spec)
      continue
    }
    // Fallback: nanoka stage-resolved card with no local registry match.
    if (typeof c.hp === 'number' && typeof c.atk === 'number') {
      out.push({
        name: c.name,
        count: c.count ?? 1,
        hp: Math.round(c.hp),
        atk: Math.round(c.atk),
        def: typeof c.def === 'number' ? Math.round(c.def) : 200 + 10 * level,
        spd: typeof c.spd === 'number' ? Math.round(c.spd * 10) / 10 : 120,
        level,
        ...(stage !== undefined ? { stage } : {}),
        toughness: typeof c.toughness === 'number' ? Math.round(c.toughness) : 30,
        weaknesses: (c.weaknesses?.length ? c.weaknesses : c.weakness) ?? [],
        ...(typeof c.invasionLevel === 'number' ? { invasionLevel: c.invasionLevel } : {}),
        ...(typeof c.voracityHpRatio === 'number' ? { voracityHpRatio: c.voracityHpRatio } : {}),
        ...(typeof c.voracityHp === 'number' ? { voracityHp: c.voracityHp } : {}),
        ...(Array.isArray(c.hpPhases) && c.hpPhases.length > 1 ? { hpPhases: c.hpPhases } : {}),
      } as any)
    }
  }
  // Encounter formations: newer nanoka cards collapse a multi-unit formation into one composite
  // card, older archives list the composite plus its members. Apply the centralized definition
  // so both shapes resolve to the same member units with the same shared-HP group.
  for (const formation of ENEMY_FORMATIONS) {
    const composite = out.find(e => e.name === formation.composite)
    if (!composite) continue
    const memberNames = new Set(formation.members.map(m => m.name))
    const insertAt = out.findIndex(e => e.name === formation.composite || memberNames.has(e.name))
    const units: EnemySpec[] = []
    for (const p of formation.members) {
      const existing = out.find(e => e.name === p.name)
      const base = existing ?? enemyAtLevel(p.name, composite.level, 1, [...p.weaknesses])
      if (!base) continue
      units.push({
        ...base,
        name: p.name,
        count: 1,
        hp: composite.hp,
        atk: composite.atk ?? base.atk,
        def: composite.def ?? base.def,
        level: composite.level,
        spd: p.spd,
        toughness: p.toughness,
        toughnessBars: undefined,
        weaknesses: [...p.weaknesses],
        rank: 'elite',
        hpPhases: composite.hpPhases ? [...composite.hpPhases] : undefined,
      } as EnemySpec)
    }
    if (units.length === formation.members.length) {
      const rest = out.filter(e => e.name !== formation.composite && !memberNames.has(e.name))
      rest.splice(Math.min(insertAt, rest.length), 0, ...units)
      out.length = 0
      out.push(...rest)
    }
  }
  return out
}

// ---------------------------------------------------------------- GI helpers

const LAYOUT_SUFFIX = '__layout_'

function allBlockLayouts(sec: any): EndgameBlock[][] {
  if (sec.layouts?.length) return sec.layouts.map((layout: any) => layout.blocks ?? [])
  const raw = (sec.blocks ?? []) as EndgameBlock[]
  if (!raw.some(b => b.label === 'General Information')) return raw.length ? [raw] : []

  // Some source pages contain multiple archived versions of the same stage flattened into
  // one blocks array. A repeated General Information starts another layout.
  const layouts: EndgameBlock[][] = []
  let current: EndgameBlock[] = []
  for (const block of raw) {
    if (block.label === 'General Information' && current.some(b => b.label === 'General Information')) {
      layouts.push(current)
      current = []
    }
    current.push(block)
  }
  if (current.length) layouts.push(current)
  return layouts
}

function currentLayoutIndex(sec: any, layouts = allBlockLayouts(sec)): number {
  if (sec.layouts?.length) {
    const current = sec.layouts.findIndex((layout: any) => layout.current)
    if (current >= 0) return current
  }
  return Math.max(0, layouts.length - 1)
}

function blocksOf(sec: any, layoutIndex?: number): EndgameBlock[] {
  const layouts = allBlockLayouts(sec)
  if (!layouts.length) return []
  const index = layoutIndex ?? currentLayoutIndex(sec, layouts)
  return layouts[Math.max(0, Math.min(index, layouts.length - 1))]
}

function hasEnemyBlock(blocks: EndgameBlock[]): boolean {
  return blocks.some(b => b.label === 'Enemies' || b.label.startsWith('Enemies '))
}

function layoutTitle(sec: any, blocks: EndgameBlock[], layoutCount: number): string {
  const base = sec.title || sec.id
  if (layoutCount <= 1) return base
  const enemyBlock = blocks.find(b => b.label === 'Enemies' || b.label.startsWith('Enemies '))
  const roomCount = extract(enemyBlock).length
  const general = blocks.find(b => b.label === 'General Information')
  const cycleLine = general?.list?.find(x => x.includes('Maximum Cycles'))
  const cycleValue = cycleLine?.match(/:\s*([\d+ ]+)/)?.[1]?.replace(/\s+/g, '')
  const roomText = roomCount === 1 ? '1 комната' : roomCount >= 2 && roomCount <= 4 ? roomCount + ' комнаты' : roomCount + ' комнат'
  const rotation = blocks.find(b => b.label === 'Rotation')?.list?.[0]
  return base + (rotation ? ' · ' + rotation : '') + ' · ' + roomText + (cycleValue ? ' · ' + cycleValue + ' циклов' : '')
}

function layoutOrder(sec: any, layouts: EndgameBlock[][]): number[] {
  const current = currentLayoutIndex(sec, layouts)
  return [current, ...layouts.map((_, i) => i).filter(i => i !== current).sort((a, b) => b - a)]
}

function endgameSectionId(mode: EndgameMode, version: string, selectedId: string): EndgameSection | undefined {
  const ver = data[mode].find((v: any) => v.version === version)
  if (!ver) return undefined
  const suffixAt = selectedId.lastIndexOf(LAYOUT_SUFFIX)
  const hasLayoutSuffix = suffixAt >= 0 && /^\d+$/.test(selectedId.slice(suffixAt + LAYOUT_SUFFIX.length))
  const sourceId = hasLayoutSuffix ? selectedId.slice(0, suffixAt) : selectedId
  const requestedIndex = hasLayoutSuffix ? Number(selectedId.slice(suffixAt + LAYOUT_SUFFIX.length)) - 1 : undefined
  const sec = (ver.sections ?? []).find((s: any) => s.id === sourceId)
  if (!sec) return undefined
  const layouts = allBlockLayouts(sec)
  if (!layouts.length) return undefined
  const index = requestedIndex ?? currentLayoutIndex(sec, layouts)
  if (index < 0 || index >= layouts.length) return undefined
  const blocks = blocksOf(sec, index)
  if (!blocks.length) return undefined
  return {
    id: layouts.length > 1 ? sec.id + LAYOUT_SUFFIX + (index + 1) : sec.id,
    title: layoutTitle(sec, blocks, layouts.length),
    url: sec.url ?? '',
    blocks,
  }
}

export function endgameSections(mode: EndgameMode, version: string): { id: string; title: string }[] {
  const ver = data[mode].find((v: any) => v.version === version)
  if (!ver) return []
  const out: { id: string; title: string }[] = []
  for (const sec of ver.sections ?? []) {
    const layouts = allBlockLayouts(sec)
    for (const index of layoutOrder(sec, layouts)) {
      const blocks = layouts[index] ?? []
      if (!hasEnemyBlock(blocks)) continue
      out.push({
        id: layouts.length > 1 ? sec.id + LAYOUT_SUFFIX + (index + 1) : sec.id,
        title: layoutTitle(sec, blocks, layouts.length),
      })
    }
  }
  return out
}

export function endgameVersions(mode: EndgameMode): string[] {
  return data[mode].map((v: any) => v.version)
}

/** Archive effect descriptions are display metadata, not proof of executable engine support. */
export function endgameEffects(mode: EndgameMode, version: string): EndgameEffect[] {
  // Before ensureEndgameData() resolves, slim sections lack nanoka rotation dates; use the
  // pre-extracted nanoka meta blocks so sync callers get the same result in both states.
  const pre = !NANOKA
    ? (ENDGAME_EFFECT_META.modes as any)[mode]?.find((v: any) => v.version === version)
    : undefined
  if (pre) {
    return (pre.blocks as any[]).map((b, i) => ({
      id: pre.id + ':' + i,
      label: b.label || pre.title || 'Effect',
      description: plainText(b.content),
      types: b.types,
      ...(b.rotationId ? { rotationId: String(b.rotationId) } : {}),
      ...(b.liveBegin ? { liveBegin: String(b.liveBegin) } : {}),
      ...(b.liveEnd ? { liveEnd: String(b.liveEnd) } : {}),
      ...(b.begin ? { begin: String(b.begin) } : {}),
      ...(b.end ? { end: String(b.end) } : {}),
    }))
  }
  const ver = data[mode].find((v: any) => v.version === version)
  if (!ver) return []
  const meta = (ver.sections ?? []).find((s: any) => {
    const blocks = blocksOf(s) as EndgameBlock[]
    return !blocks.some(b => b.label === 'Enemies' || String(b.label ?? '').startsWith('Enemies ')) &&
      blocks.some(b => !!b.content && b.label !== 'Duration')
  })
  if (!meta) return []
  return (blocksOf(meta) as any[])
    .filter(b => !!b.content && b.label !== 'Duration')
    .map((b, i) => ({
      id: meta.id + ':' + i,
      label: b.label || meta.title || 'Effect',
      description: plainText(b.content!),
      types: b.types,
      ...(b.rotationId ? { rotationId: String(b.rotationId) } : {}),
      ...(b.liveBegin ? { liveBegin: String(b.liveBegin) } : {}),
      ...(b.liveEnd ? { liveEnd: String(b.liveEnd) } : {}),
      ...(b.begin ? { begin: String(b.begin) } : {}),
      ...(b.end ? { end: String(b.end) } : {}),
    }))
}

// ---------------------------------------------------------------- stage assembly

function giList(sec: EndgameSection): string[] {
  return [...(sec.blocks.find(b => b.label === 'General Information')?.list ?? [])]
}

function normalizeCard(c: EndgameCard): EndgameCard {
  const weaknesses = c.weaknesses?.length ? c.weaknesses : c.weakness
  return { ...c, count: c.count ?? 1, weaknesses }
}

function extract(enemiesBlock: EndgameBlock | undefined): EndgameNode[] {
  if (!enemiesBlock) return []
  const normalizeNode = (n: EndgameNode): EndgameNode => {
    const waves = n.waves?.map(w => w.map(normalizeCard))
    const cards = (n.cards ?? waves?.flat() ?? []).map(normalizeCard)
    return { ...n, cards, waves }
  }
  if (enemiesBlock.nodes?.length) return enemiesBlock.nodes.map(normalizeNode)
  if (enemiesBlock.cards?.length || enemiesBlock.waves?.length) {
    const waves = enemiesBlock.waves?.map(w => w.map(normalizeCard))
    const cards = (enemiesBlock.cards ?? waves?.flat() ?? []).map(normalizeCard)
    return [{ label: 'Wave 1', cards, waves, types: enemiesBlock.types }]
  }
  return []
}

function parseLevels(gi: string[]): number[] {
  const line = gi.find(x => x.includes('Enemy Levels'))
  if (!line) return []
  const m = line.match(/: ?([\d/]+)/)
  if (!m) return []
  const parts = m[1].split('/').filter(Boolean)
  const lv = parts.map(Number).sort((a, b) => a - b)
  if (lv.length > 2 && lv[lv.length - 1] === lv[0]) return [lv[0]]
  return lv
}

/** one stage per battlable second: MoC/AA sequential Node/Wave groups = waves of one
 *  fight; PF and AS treat each Node as an independent fight (choose a side/boss). */
export function endgameStage(mode: EndgameMode, version: string, secId: string, opts?: { stage?: number }): EndgameStage | undefined {
  const sec = endgameSectionId(mode, version, secId)
  if (!sec) return undefined
  const gi = giList(sec)
  const cycles = parseCycles(gi, mode)
  const levels = parseLevels(gi)
  const objectives = [...(sec.blocks.find(b => b.label === 'Objectives')?.list ?? [])]
  const en = sec.blocks.find(b => b.label === 'Enemies' || b.label.startsWith('Enemies '))
  const nodes = extract(en)
  if (!nodes.length) return undefined // season-trait page (Duration/Effect/Cacophony), not a combat stage

  // AS: boss roster per Node is level-agnostic; level comes from the chosen stage.
  const stagePick = opts?.stage
  const stageLevel = levels.length > 1 && stagePick !== undefined
    ? levels[Math.min(stagePick, levels.length - 1)]
    : levels.length ? levels[levels.length - 1] : 80

  // Keep the variable room count and names from endgame.json. A room is one half (Node) and
  // carries its real wave split when the archive provides it.
  const rooms: EndgameRoom[] = nodes.map((node, i) => {
    const enemies = buildEnemies(node.cards ?? [], stageLevel)
    const waves = node.waves
      ?.map(wave => buildEnemies(wave, stageLevel))
      .filter(wave => wave.length > 0)
    return {
      id: node.label || 'Room ' + (i + 1),
      enemies,
      waves: waves?.length ? waves : [enemies],
      types: node.types,
      ...(node.invasionLevel ? { invasionLevel: node.invasionLevel } : {}),
      ...(node.voracityHpRatio ? { voracityHpRatio: node.voracityHpRatio } : {}),
      ...(node.invasionDesc ? { invasionDesc: node.invasionDesc } : {}),
    }
  })

  if (mode === 'MoC') {
    const waves = rooms.flatMap(room => room.waves ?? [room.enemies])
    return {
      mode, version, id: sec.id, title: sec.title,
      maxCycles: cycles, enemyLevels: levels, objectives, rooms,
      battles: [{ id: sec.title || sec.id, level: stageLevel, waves }],
    }
  }

  if (mode === 'PF' || mode === 'AS') {
    const battles: EndgameBattle[] = rooms.map(room => ({
      id: room.id,
      level: stageLevel,
      waves: room.waves ?? [room.enemies],
      types: room.types,
    }))
    return { mode, version, id: sec.id, title: sec.title, maxCycles: cycles, enemyLevels: levels, objectives, rooms, battles }
  }

  // Arbitral Arena retains its mode-specific wave interpretation for now.
  const waves = rooms.flatMap(room => room.waves ?? [room.enemies])
  return {
    mode, version, id: sec.id, title: sec.title,
    maxCycles: cycles, enemyLevels: levels, objectives, rooms,
    battles: [{ id: rooms[0]?.id ?? 'Stage', level: stageLevel, waves }],
  }
}

function parseCycles(gi: string[], mode: EndgameMode): number | number[] {
  const line = gi.find(x => x.includes('Maximum Cycles'))
  if (!line) return 0
  const m = line.match(/: ?([\d+\s]+)/)
  if (!m) return 0
  const parts = m[1].split('+').map(x => Number(x.trim()))
  const nums = parts.map(Number).filter(n => !isNaN(n))
  if (nums.length === 1) return nums[0]
  // PF-style split "5 + 5" / "5 + 5 + 5" — keep per-wave split
  return nums
}

// ---------------------------------------------------------------- BattleSetup bridge

function hpPhasesFromCard(card: any, name: string): number[] | undefined {
  if (card?.name === name && Array.isArray(card?.hpPhases) && card.hpPhases.length > 1) return card.hpPhases as number[]
  return undefined
}

function findHpPhasesInModes(modes: Record<string, any> | undefined, name: string): number[] | undefined {
  for (const versions of Object.values(modes ?? {}) as any[]) {
    const versionList = Array.isArray(versions) ? versions : (versions?.versions ?? [])
    for (const v of versionList as any[]) {
      for (const sec of (v?.sections ?? []) as any[]) {
        for (const card of (sec?.cards ?? []) as any[]) {
          const hit = hpPhasesFromCard(card, name)
          if (hit) return hit
        }
        for (const wave of (sec?.waves ?? []) as any[]) {
          for (const card of (wave ?? []) as any[]) {
            const hit = hpPhasesFromCard(card, name)
            if (hit) return hit
          }
        }
        for (const layout of (sec?.layouts ?? []) as any[]) {
          for (const b of (layout?.blocks ?? []) as any[]) {
            for (const card of (b?.cards ?? []) as any[]) {
              const hit = hpPhasesFromCard(card, name)
              if (hit) return hit
            }
            for (const node of (b?.nodes ?? []) as any[]) {
              for (const wave of (node?.waves ?? []) as any[]) {
                for (const card of (wave ?? []) as any[]) {
                  const hit = hpPhasesFromCard(card, name)
                  if (hit) return hit
                }
              }
            }
          }
        }
      }
    }
  }
  return undefined
}

/** Real per-phase HP values from endgame archive data (merged nanoka/moc/slim), by enemy name.
 *  Source of truth is the same endgame card data used by buildEnemies/endgameSetup. */
export function endgameHpPhasesForName(name: string): number[] | undefined {
  // Merged runtime data first (same source as endgame flow), then raw archives, then slim.
  return findHpPhasesInModes(data as any, name)
    ?? findHpPhasesInModes((NANOKA as any)?.modes as any, name)
    ?? findHpPhasesInModes((MOC_ARCHIVE as any)?.modes as any, name)
    ?? findHpPhasesInModes((ENDGAME as any).modes as any, name)
}

export function endgameSetup(
  mode: EndgameMode, version: string, secId: string,
  team: TeamSpec[], opts?: { battle?: number; stage?: number; room?: number; seed?: number }
): BattleSetup | undefined {
  const st = endgameStage(mode, version, secId, opts)
  if (!st) return undefined
  const b = st.battles[Math.min(opts?.battle ?? 0, st.battles.length - 1)]
  // MoC runs one Node (room) at a time per team: an explicit room narrows the fight to it.
  const room = opts?.room !== undefined ? st.rooms[opts.room] : undefined
  const waves = room ? (room.waves ?? [room.enemies]) : b.waves
  const cycles = Array.isArray(st.maxCycles) ? st.maxCycles.reduce((a, x) => a + x, 0) : st.maxCycles
  const season = seasonFor(mode, version)
  return {
    team,
    enemy: waves[0]![0]!,
    enemyWaves: waves,
    cycles: cycles || 10,
    seed: opts?.seed ?? 1,
    ...(SEASON_MODS(version).length ? { manualMods: SEASON_MODS(version) } : {}),
    ...(season ? { season } : {}),
    // §59/§61: an endgame run is a real encounter — it carries mode/stage identity and explicit
    // victory/defeat conditions, so the engine resolves §61 encounter events for it.
    encounter: {
      id: `${mode}_${version}_${secId}_${b.id}${room ? '_' + room.id : ''}`,
      mode,
      stageId: secId,
      waves,
      cycles: cycles || 10,
      victoryCondition: 'All enemies defeated',
      defeatCondition: 'Team wiped or cycles expired',
    },
  }
}