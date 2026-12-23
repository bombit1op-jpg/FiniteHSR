/**
 * Rebuilds the MoC portion of the endgame archive from the nanoka dataset.
 *
 * Reads authoritative stage data from static.nanoka.cc:
 *   maze.json, en/maze/version.json, en/maze/<rotation>.json,
 *   monster.json, monstervalue.json, EliteGroup.json, HardLevelGroup.json
 * and writes `hsr-data/endgame-moc.json` with both halves, their real waves and the
 * stage-level HP/ATK/DEF/SPD of every monster.
 *
 * Version grouping comes from nanoka's en/maze/version.json. PF/AS/AA stay as-is
 * in `hsr-data/endgame.json`; `src/core/endgame.ts` merges this file over the MoC mode.
 *
 * Usage: node scripts/build-endgame-moc.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'

const BASE = 'https://static.nanoka.cc/hsr/4.7.55'
const OUT = 'hsr-data/endgame-moc.json'

const ELEM = {
  Physical: 'Physical', Fire: 'Fire', Ice: 'Ice', Thunder: 'Lightning',
  Lightning: 'Lightning', Wind: 'Wind', Quantum: 'Quantum', Imaginary: 'Imaginary',
}
const elem = (list) => [...new Set((list ?? []).map(x => ELEM[x]).filter(Boolean))]

const stripTags = (s) => String(s ?? '').replace(/<[^>]+>/g, '')
const fmtParam = (v) => {
  if (typeof v !== 'number') return String(v)
  // Templates print their own "%": #1[i]% / 10 turns.
  if (v > 0 && v < 1) return String(Math.round(v * 100))
  return String(v)
}
const fmtText = (text, params = []) =>
  stripTags(text).replace(/#(\d+)\[i\]/g, (_, n) => fmtParam(params[Number(n) - 1]))

const rawEnemies = JSON.parse(readFileSync('hsr-data/enemies.json', 'utf8'))
const rawList = Array.isArray(rawEnemies) ? rawEnemies : Object.values(rawEnemies)

const byTitle = new Map()
const byBase = new Map()
for (const e of rawList) {
  if (!e.title) continue
  byTitle.set(e.title, e)
  const base = e.baseName || e.title
  byBase.set(base, [...(byBase.get(base) ?? []), e])
}

const ALIASES = {
  Cocolia: 'Cocolia (Boss)',
  Gepard: 'Gepard (Boss)',
}
const projectTitle = (name) => {
  if (ALIASES[name]) return ALIASES[name]
  if (byTitle.has(name)) return name
  const variants = byBase.get(name) ?? []
  if (variants.length) {
    const ranked = [...variants].sort((a, b) => {
      const boss = (x) => (/(Boss|Complete|Illusion|Bug|Projection|Giant|Synthetic)/.test(x.title) ? 1 : 0)
      return boss(b) - boss(a)
    })
    return ranked[0].title
  }
  return name
}

async function getJson(path) {
  const res = await fetch(`${BASE}/${path}`)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return res.json()
}

const [maze, versionMap, monster, monsterValue, eliteGroups, hardLevels] = await Promise.all([
  getJson('maze.json'),
  getJson('en/maze/version.json'),
  getJson('monster.json'),
  getJson('monstervalue.json'),
  getJson('EliteGroup.json'),
  getJson('HardLevelGroup.json'),
])

const childStats = new Map()
for (const record of Object.values(monsterValue)) {
  for (const child of record.child ?? []) childStats.set(child.Id, { record, child })
}
const eliteById = new Map(eliteGroups.map(x => [x.EliteGroup, x]))
const hardByKey = new Map(hardLevels.map(x => [`${x.HardLevelGroup}:${x.Level}`, x]))
const hardLevel = (group, level) => {
  const exact = hardByKey.get(`${group}:${level}`)
  if (exact) return exact
  const rows = hardLevels.filter(x => x.HardLevelGroup === group)
  if (!rows.length) return undefined
  return rows.reduce((best, x) => (Math.abs(x.Level - level) < Math.abs(best.Level - level) ? x : best), rows[0])
}

const elemOf = (monsterId) => {
  const entry = childStats.get(monsterId)
  return elem(entry?.child?.StanceWeakList ?? monster[String(monsterId)]?.weak ?? [])
}

const cardOf = (monsterId, level, hardGroup, eliteGroup) => {
  const raw = monster[String(monsterId)]
  if (!raw) return undefined
  const entry = childStats.get(monsterId)
  const record = entry?.record ?? Object.values(monsterValue).find(r => r.child?.some(c => c.Id === monsterId))
  const child = entry?.child
  const eg = eliteById.get(eliteGroup) ?? { AttackRatio: 1, DefenceRatio: 1, HPRatio: 1, SpeedRatio: 1, StanceRatio: 1 }
  const hl = hardLevel(hardGroup, level)
  const name = projectTitle(raw.en)
  const card = {
    name,
    monsterId,
  }
  const weak = elemOf(monsterId)
  if (weak.length) card.weaknesses = weak
  if (record && child && hl) {
    const hp = record.HPBase * (child.HPModifyRatio ?? 1) * eg.HPRatio * hl.HPRatio
    const atk = record.AttackBase * (child.AttackModifyRatio ?? 1) * eg.AttackRatio * hl.AttackRatio
    const def = record.DefenceBase * (child.DefenceModifyRatio ?? 1) * eg.DefenceRatio * hl.DefenceRatio
    const spd = child.SpeedModifyValue ?? record.SpeedBase * (child.SpeedModifyRatio ?? 1) * eg.SpeedRatio * hl.SpeedRatio
    card.hp = Math.max(1, Math.round(hp))
    card.atk = Math.round(atk)
    card.def = Math.round(def)
    if (Number.isFinite(spd) && spd > 0) card.spd = Math.round(spd * 10) / 10
  }
  return card
}

const cleanLabel = (label) => String(label).replace(/\s*Note\s*\d+$/i, '').trim()

const versionKeys = Object.keys(versionMap)
  .filter(v => v !== 'static')
  .sort((a, b) => {
    const pa = a.split('.').map(Number)
    const pb = b.split('.').map(Number)
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] ?? 0) - (pb[i] ?? 0)
      if (d) return d
    }
    return 0
  })

const cache = new Map()
const rotationData = async (id) => {
  if (!cache.has(id)) cache.set(id, await getJson(`en/maze/${id}.json`))
  return cache.get(id)
}

const unresolved = new Set()
const buildStage = (entry, rotationName) => {
  const nodes = []
  for (let ni = 1; ni <= 6; ni++) {
    const key = `event_id_list${ni}`
    const event = entry[key]?.[0]
    if (!event?.monster_list) continue
    const level = Number(event.level) || 80
    const hardGroup = Number(event.hard_level_group ?? event.HardLevelGroup) || 1
    const eg = Number(event.elite_group ?? event.EliteGroup ?? entry[`maze_group_id${ni}`]) || 1
    const waves = event.monster_list
      .map(wave => Object.values(wave)
        .map(id => cardOf(Number(id), level, hardGroup, eg))
        .filter(Boolean))
      .filter(wave => wave.length > 0)
    for (const wave of waves) for (const card of wave) {
      if (!byTitle.has(card.name) && !byBase.has(card.name)) unresolved.add(card.name)
    }
    const types = elem(entry[`damage_type${ni}`])
    const node = { label: `Node ${ni}`, waves, ...(types.length ? { types } : {}) }
    const inv = event?.invasion
    if (inv && typeof inv === 'object') {
      const invLevel = Number(inv.level ?? inv.Level ?? 0)
      const params = inv.maze_buff_param ?? inv.MazeBuffParam ?? []
      const voracityHpRatio = Number(params?.[1] ?? 0)
      if (invLevel > 0) node.invasionLevel = invLevel
      if (voracityHpRatio > 0) node.voracityHpRatio = voracityHpRatio
    }
    nodes.push(node)
  }
  if (!nodes.length) return undefined
  const level = Number(entry.event_id_list1?.[0]?.level) || 80
  const cycles = Number(entry.countdown) || 20
  const challenges = (entry.challenge ?? []).map(c => fmtText(c.name, c.param))
  const types = elem([1,2,3,4,5,6].flatMap(ni => entry[`damage_type${ni}`] ?? []))
  return {
    title: `Stage ${Number(String(entry.id).slice(-2))}`,
    rotationName,
    blocks: [
      { label: 'Rotation', list: [rotationName] },
      {
        label: 'General Information',
        list: [`Maximum Cycles: ${cycles}`, `Enemy Levels: ${level}`],
      },
      { label: 'Objectives', list: challenges },
      { label: 'Enemies', nodes, types: types.length ? types : undefined },
    ],
    types,
  }
}

const mapped = new Set(Object.values(versionMap).flat().map(String))

// Include rotations not yet assigned in version.json (e.g. future/live rotations).
const extraRotations = Object.entries(maze)
  .filter(([id, v]) => /^\d+$/.test(id) && Number(id) >= 1000 && !mapped.has(id) && (v.en || v.begin || v.live_begin))
  .map(([id]) => id)
  .sort((a, b) => Number(a) - Number(b))

const versionPlan = versionKeys.map(v => ({ version: v, rotationIds: (versionMap[v] ?? []).map(String) }))
if (extraRotations.length) {
  // Assign to next patch version after the last known numeric one.
  const last = versionKeys[versionKeys.length - 1] ?? '0.0'
  const [maj, min] = last.split('.').map(Number)
  versionPlan.push({ version: `${maj}.${(min ?? 0) + 1}`, rotationIds: extraRotations })
}

const versions = []
for (const { version, rotationIds } of versionPlan) {
  if (!rotationIds.length) continue
  const sections = []
  const effects = []
  const stagesByNumber = new Map()
  for (const rotId of rotationIds) {
    const meta = maze[rotId] ?? {}
    const entries = await rotationData(rotId).catch(() => undefined)
    if (!entries) continue
    const first = entries[0]
    const rawName = first?.name || first?.group_name || meta.en || meta.ja || meta.zh || rotId
    const label = cleanLabel(String(rawName).replace(/\s*\([IVXLC0-9]+\)\s*$/, '').trim())
    effects.push({
      label,
      content: fmtText(first?.desc ?? meta.en ?? label, first?.param ?? meta.param ?? []),
      rotationId: rotId,
      liveBegin: String(meta.live_begin ?? ''),
      liveEnd: String(meta.live_end ?? ''),
      begin: String(meta.begin ?? ''),
      end: String(meta.end ?? ''),
    })
    for (let ei = 0; ei < entries.length; ei++) {
      const entry = entries[ei]
      const stageNo = ei + 1
      if (!stagesByNumber.has(stageNo)) stagesByNumber.set(stageNo, [])
      stagesByNumber.get(stageNo).push(buildStage(entry, label))
    }
  }
  sections.push({ id: 'Memory_Turbulence', title: 'Memory Turbulence', blocks: effects })
  for (const stageNo of [...stagesByNumber.keys()].sort((a, b) => a - b)) {
    const unique = []
    const seen = new Set()
    for (const stage of stagesByNumber.get(stageNo).filter(Boolean)) {
      const key = JSON.stringify(stage.blocks.filter(b => b.label !== 'Rotation'))
      if (seen.has(key)) continue
      seen.add(key)
      unique.push(stage)
    }
    const layouts = unique.map((stage, index) => ({
      current: index === unique.length - 1,
      blocks: stage.blocks,
    }))
    if (!layouts.length) continue
    sections.push({ id: `Stage_${stageNo}`, title: `Stage ${stageNo}`, layouts })
  }
  versions.push({ version, sections })
}

writeFileSync(OUT, JSON.stringify({
  meta: { source: 'static.nanoka.cc', dataset: BASE.split('/').slice(-1)[0], built: new Date().toISOString() },
  modes: { MoC: versions },
}, null, 1))
console.log(`wrote ${OUT}: ${versions.length} versions, ${versions.reduce((n, v) => n + v.sections.length, 0)} sections`)
if (unresolved.size) console.log(`unresolved enemy names (${unresolved.size}):`, [...unresolved].join(', '))
