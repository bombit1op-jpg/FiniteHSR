import { readFileSync, writeFileSync } from 'node:fs'

const BASE = 'https://static.nanoka.cc/hsr/4.7.55'
const OUT = 'hsr-data/endgame-nanoka.json'

const ELEM = { Physical:'Physical', Fire:'Fire', Ice:'Ice', Thunder:'Lightning', Lightning:'Lightning', Wind:'Wind', Quantum:'Quantum', Imaginary:'Imaginary' }
const elem = (list) => [...new Set((list ?? []).map(x => ELEM[x]).filter(Boolean))]
const stripTags = (s) => String(s ?? '').replace(/<[^>]+>/g, '')
const fmtParam = (v) => { if (typeof v !== 'number') return String(v); if (v > 0 && v < 1) return String(Math.round(v * 100)); return String(v) }
const fmtText = (text, params = []) => stripTags(text).replace(/#(\d+)\[i\]/g, (_, n) => fmtParam(params[Number(n) - 1]))
const cleanLabel = (label) => String(label).replace(/\s*Note\s*\d+$/i, '').trim()
const cleanName = (raw) => cleanLabel(String(raw ?? '').replace(/\s*\([IVXLC0-9]+\)\s*$/, '').trim())

const rawEnemies = JSON.parse(readFileSync('hsr-data/enemies.json', 'utf8'))
const rawList = Array.isArray(rawEnemies) ? rawEnemies : Object.values(rawEnemies)
const byTitle = new Map(), byBase = new Map()
for (const e of rawList) { if (!e.title) continue; byTitle.set(e.title, e); const base = e.baseName || e.title; byBase.set(base, [...(byBase.get(base) ?? []), e]) }
const ALIASES = { Cocolia: 'Cocolia (Boss)', Gepard: 'Gepard (Boss)' }
const projectTitle = (name) => {
  if (ALIASES[name]) return ALIASES[name]
  if (byTitle.has(name)) return name
  const variants = byBase.get(name) ?? []
  if (variants.length) {
    const ranked = [...variants].sort((a,b)=>{ const boss=(x)=>/(Boss|Complete|Illusion|Bug|Projection|Giant|Synthetic)/.test(x.title)?1:0; return boss(b)-boss(a) })
    return ranked[0].title
  }
  return name
}

async function getJson(path) { const res = await fetch(`${BASE}/${path}`); if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`); return res.json() }
async function getJsonOr(path, fb) { const res = await fetch(`${BASE}/${path}`); if (!res.ok) return fb; return res.json() }

const [maze, mazeVer, monster, monsterValue, eliteGroups, hardLevels, storySum, bossSum, peakSum, peakVer] = await Promise.all([
  getJson('maze.json'), getJson('en/maze/version.json'), getJson('monster.json'), getJson('monstervalue.json'),
  getJson('EliteGroup.json'), getJson('HardLevelGroup.json'), getJson('maze_extra.json'), getJson('maze_boss.json'),
  getJson('maze_peak.json'), getJson('en/peak/version.json'),
])

const childStats = new Map()
for (const record of Object.values(monsterValue)) for (const child of record.child ?? []) childStats.set(child.Id, { record, child })
const eliteById = new Map(eliteGroups.map(x => [x.EliteGroup, x]))
const hardByKey = new Map(hardLevels.map(x => [`${x.HardLevelGroup}:${x.Level}`, x]))
const hardLevel = (group, level) => {
  const exact = hardByKey.get(`${group}:${level}`); if (exact) return exact
  const rows = hardLevels.filter(x => x.HardLevelGroup === group); if (!rows.length) return undefined
  return rows.reduce((best, x) => (Math.abs(x.Level - level) < Math.abs(best.Level - level) ? x : best), rows[0])
}
const elemOf = (monsterId) => { const mid = resolveMonsterId(monsterId); const entry = childStats.get(mid) ?? childStats.get(monsterId); return elem(entry?.child?.StanceWeakList ?? monster[String(mid)]?.weak ?? []) }
const unresolved = new Set()
const resolveMonsterId = (id) => {
  const s = String(id)
  if (monster[s]) return Number(s)
  if (s.length > 7 && monster[s.slice(0,7)]) return Number(s.slice(0,7))
  if (s.length > 6 && monster[s.slice(0,6)]) return Number(s.slice(0,6))
  return Number(s)
}
const cardOf = (monsterId, level, hardGroup, eliteGroup) => {
  const mid = resolveMonsterId(monsterId)
  const raw = monster[String(mid)]; if (!raw) return undefined
  const entry = childStats.get(mid) ?? childStats.get(monsterId)
  const record = entry?.record ?? Object.values(monsterValue).find(r => r.child?.some(c => c.Id === mid || c.Id === monsterId))
  const child = entry?.child ?? (record?.child ?? []).find(c => c.Id === mid || c.Id === monsterId)
  const eg = eliteById.get(eliteGroup) ?? { AttackRatio:1,DefenceRatio:1,HPRatio:1,SpeedRatio:1,StanceRatio:1 }
  const hl = hardLevel(hardGroup, level)
  const name = projectTitle(raw.en)
  if (!byTitle.has(name) && !byBase.has(name)) unresolved.add(name)
  const card = { name, monsterId }
  const weak = elemOf(monsterId); if (weak.length) card.weaknesses = weak
  if (record && child && hl) {
    const hp = record.HPBase * (child.HPModifyRatio ?? 1) * eg.HPRatio * hl.HPRatio
    const atk = record.AttackBase * (child.AttackModifyRatio ?? 1) * eg.AttackRatio * hl.AttackRatio
    const def = record.DefenceBase * (child.DefenceModifyRatio ?? 1) * eg.DefenceRatio * hl.DefenceRatio
    const spd = child.SpeedModifyValue ?? record.SpeedBase * (child.SpeedModifyRatio ?? 1) * eg.SpeedRatio * hl.SpeedRatio
    const stance = child.StanceModifyValue ?? record.StanceBase * (child.StanceModifyRatio ?? 1) * (eg.StanceRatio ?? 1) * hl.StanceRatio
    card.hp = Math.max(1, Math.round(hp)); card.atk = Math.round(atk); card.def = Math.round(def)
    if (Number.isFinite(spd) && spd > 0) card.spd = Math.round(spd * 10) / 10
    if (Number.isFinite(stance) && stance > 0) card.toughness = Math.round(stance)
    const phaseList = Array.isArray(record.PhaseList) ? record.PhaseList : []
    const ratios = phaseList.map(p => Number(p?.PhaseMaxHPRatio ?? 1)).filter(n => Number.isFinite(n) && n > 0)
    if (ratios.length > 1) card.hpPhases = ratios.map(r => Math.round(hp * r))
  }
  return card
}
const cardsFromMonsterList = (monsterList, level, hardGroup, eliteGroup) =>
  (monsterList ?? []).map(wave => Object.values(wave).map(id => cardOf(Number(id), level, hardGroup, eliteGroup)).filter(Boolean)).filter(w => w.length > 0)

function nodeFromEvent(label, event, eliteGroup, damageTypes) {
  if (!event?.monster_list) return undefined
  const level = Number(event.level) || 80
  const hardGroup = Number(event.hard_level_group ?? event.HardLevelGroup) || 1
  const eg = Number(event.elite_group ?? event.EliteGroup ?? eliteGroup) || 1
  const waves = cardsFromMonsterList(event.monster_list, level, hardGroup, eg)
  if (!waves.length) return undefined
  const out = { label, waves }
  const types = elem(damageTypes); if (types.length) out.types = types
  const inv = event?.invasion
  if (inv && typeof inv === 'object') {
    const invLevel = Number(inv.level ?? inv.Level ?? 0)
    const params = inv.maze_buff_param ?? inv.MazeBuffParam ?? []
    const voracityHpRatio = Number(params?.[1] ?? 0)
    const invList = Array.isArray(inv.monster_list ?? inv.MonsterList) ? (inv.monster_list ?? inv.MonsterList) : []
    const invIds = new Set(invList.map(x => Number(x?.monster_id ?? x?.MonsterID ?? x?.monsterId ?? x?.id ?? x)))
    const desc = String(inv.desc ?? inv.Desc ?? '').replace(/\\n/g, '\n').trim()
    if (invLevel > 0) out.invasionLevel = invLevel
    if (voracityHpRatio > 0) out.voracityHpRatio = voracityHpRatio
    if (desc) out.invasionDesc = desc
    if (invLevel > 0 || voracityHpRatio > 0) {
      for (const wave of waves) for (const c of wave) {
        const mid = Number(c.monsterId)
        const hit = invIds.size === 0 || invIds.has(mid) || invIds.has(resolveMonsterId(mid))
        if (hit) {
          if (invLevel > 0) c.invasionLevel = invLevel
          if (voracityHpRatio > 0) c.voracityHpRatio = voracityHpRatio
          if (voracityHpRatio > 0 && typeof c.hp === 'number') c.voracityHp = Math.round(c.hp * voracityHpRatio)
        }
      }
    }
  }
  return out
}

async function buildMoC() {
  const versionKeys = Object.keys(mazeVer).filter(v => v !== 'static').sort((a,b)=>{ const pa=a.split('.').map(Number), pb=b.split('.').map(Number); for(let i=0;i<Math.max(pa.length,pb.length);i++){ const d=(pa[i]??0)-(pb[i]??0); if(d) return d } return 0 })
  const mapped = new Set(Object.values(mazeVer).flat().map(String))
  const extra = Object.keys(maze).filter(id=>/^\d+$/.test(id)&&Number(id)>=1000&&!mapped.has(id)&&(maze[id]?.en||maze[id]?.begin||maze[id]?.live_begin)).sort((a,b)=>Number(a)-Number(b))
  const extraVer = (() => { if (!extra.length) return null; const last=versionKeys[versionKeys.length-1]??'0.0'; const [maj,min]=last.split('.').map(Number); return {version:`${maj}.${(min??0)+1}`, rotationIds:extra} })()
  // Order: newest first (same as nanoka), permanent/static last as separate entries.
  const staticIds = (mazeVer.static ?? []).map(String)
  const plan = [
    ...(extraVer ? [extraVer] : []),
    ...[...versionKeys].reverse().map(v => ({ version:v, rotationIds:(mazeVer[v]??[]).map(String) })),
    ...staticIds.map(id => ({ version: id, rotationIds: [id] })),
  ]

  const cache = new Map()
  const rotData = async (id) => { if(!cache.has(id)) cache.set(id, await getJson(`en/maze/${id}.json`)); return cache.get(id) }

  const versions = []
  for (const {version, rotationIds} of plan) {
    if (!rotationIds.length) continue
    const sections = []
    const effects = []
    const stagesByNumber = new Map()
    for (const rotId of rotationIds) {
      const meta = maze[rotId] ?? {}
      const entries = await rotData(rotId).catch(()=>undefined)
      if (!entries) continue
      const first = entries[0]
      const label = cleanName(meta.en || first?.name || first?.group_name || meta.ja || meta.zh || rotId)
      effects.push({ label, content: fmtText(first?.desc ?? meta.en ?? label, first?.param ?? meta.param ?? []), rotationId: rotId, liveBegin:String(meta.live_begin??''), liveEnd:String(meta.live_end??''), begin:String(meta.begin??''), end:String(meta.end??'') })
      const idToStageNo = new Map(entries.map((e, i) => [Number(e.id), i + 1]))
      for (let ei = 0; ei < entries.length; ei++) {
        const entry = entries[ei]
        let stageNo = ei + 1
        const isExtraNode = !!(entry.pre_id && !entry.event_id_list1 && entry.event_id_list?.[0]?.monster_list)
        if (isExtraNode) stageNo = idToStageNo.get(Number(entry.pre_id)) ?? stageNo
        if (!stagesByNumber.has(stageNo)) stagesByNumber.set(stageNo, [])
        const nodes = []
        for (let ni = 1; ni <= 6; ni++) {
          const key = `event_id_list${ni}`
          const ev = entry[key]?.[0]
          if (!ev?.monster_list) continue
          const n = nodeFromEvent(`Node ${ni}`, ev, entry[`maze_group_id${ni}`], entry[`damage_type${ni}`])
          if (n) nodes.push(n)
        }
        // singular event_id_list (MoC special Node 3 entry)
        const singular = entry.event_id_list?.[0]
        if (singular?.monster_list && nodes.length === 0) {
          const n = nodeFromEvent(isExtraNode ? 'Node 3' : 'Node 1', singular, entry.maze_group_id1 ?? entry.maze_group_id ?? 1, entry.damage_type ?? entry.damage_type1)
          if (n) nodes.push(n)
        }
        if (!nodes.length) continue
        if (isExtraNode) {
          const arr = stagesByNumber.get(stageNo)
          const last = arr[arr.length - 1]
          if (last?.blocks) {
            const en = last.blocks.find(b => b.label === 'Enemies')
            if (en?.nodes) { en.nodes.push(...nodes); continue }
          }
        }
        const level = Number(entry.event_id_list1?.[0]?.level ?? singular?.level) || 80
        const cycles = Number(entry.countdown) || 20
        const challenges = (entry.challenge ?? []).map(c => fmtText(c.name, c.param))
        const types = elem([1,2,3,4,5,6].flatMap(ni => entry[`damage_type${ni}`] ?? (entry.damage_type ?? [])))
        stagesByNumber.get(stageNo).push({
          blocks: [
            { label:'Rotation', list:[label] },
            { label:'General Information', list:[`Maximum Cycles: ${cycles}`, `Enemy Levels: ${level}`] },
            { label:'Objectives', list: challenges },
            { label:'Enemies', nodes, ...(types.length ? {types} : {}) },
          ],
        })
      }
    }
    sections.push({ id:'Memory_Turbulence', title:'Memory Turbulence', blocks: effects })
    for (const stageNo of [...stagesByNumber.keys()].sort((a,b)=>a-b)) {
      const unique = []; const seen = new Set()
      for (const stage of stagesByNumber.get(stageNo)) { const key=JSON.stringify(stage.blocks.filter(b=>b.label!=='Rotation')); if(seen.has(key)) continue; seen.add(key); unique.push(stage) }
      if (!unique.length) continue
      sections.push({ id:`Stage_${stageNo}`, title:`Stage ${stageNo}`, layouts: unique.map((s,i)=>({current:i===unique.length-1, blocks:s.blocks})) })
    }
    versions.push({ version, sections })
  }
  return versions
}

async function buildPF() {
  const ids = Object.keys(storySum).filter(id=>/^\d+$/.test(id)).sort((a,b)=>Number(a)-Number(b))
  // version grouping: use "PF {n}" by order? Or use patch-like grouping? nanoka story has no version.json.
  // Keep one "version" per entry is wrong for app. Better group into existing version buckets is hard.
  // Practical: emit each as its own version id = String(id) with readable name, OR group by game version if we can.
  // But app expects versions list like 1.6,2.0... We'll keep simple: use story id as version key, and also set title.
  // However the app's UI shows "v{version}". Better preserve existing version scheme by mapping to endgame.json? No, we want nanoka source.
  // Use a compact scheme: version = entry name date order index mapped to known PF versions from existing archive.
  const existing = JSON.parse(readFileSync('hsr-data/endgame.json','utf8'))
  const pfVersions = existing.modes.PF.map(v=>v.version)
  // Map story ids to PF versions by order (both are chronological, same count roughly)
  const versions = []
  for (let i=0;i<ids.length;i++) {
    const id = ids[i]
    const meta = storySum[id] ?? {}
    const detail = await getJsonOr(`en/story/${id}.json`, null)
    if (!detail) continue
    const version = pfVersions[i] || `PF-${id}`
    const name = cleanName(detail.name || detail.level?.[0]?.name || meta.en || meta.zh || id)
    const sections = []
    // meta/buff section
    const metaBlocks = []
    if (detail.buff?.desc) metaBlocks.push({ label: cleanLabel(detail.buff.name || name), content: fmtText(detail.buff.desc, detail.buff.param || []), rotationId:id, liveBegin:String(meta.live_begin??meta.begin??detail.begin_time??''), liveEnd:String(meta.live_end??meta.end??detail.end_time??'') })
    sections.push({ id: `PF_${id}`, title: name, blocks: metaBlocks })

    const levels = detail.level ?? []
    for (let li=0; li<levels.length; li++) {
      const lv = levels[li]
      const stageNo = li + 1
      const nodes = []
      for (let ni = 1; ni <= 6; ni++) {
        const ev = lv[`event_id_list${ni}`]?.[0]
        if (!ev?.monster_list) continue
        const n = nodeFromEvent(`Node ${ni}`, ev, lv[`maze_group_id${ni}`], lv[`damage_type${ni}`])
        if (n) nodes.push(n)
      }
      if (!nodes.length) continue
      const levelNum = Number(lv.event_id_list1?.[0]?.level) || Number(lv.event_id_list2?.[0]?.level) || 0
      const types = elem([1,2,3,4,5,6].flatMap(ni => lv[`damage_type${ni}`] ?? []))
      sections.push({ id:`Stage_${stageNo}`, title:`Stage ${stageNo}`, blocks:[
        { label:'Rotation', list:[name] },
        { label:'General Information', list:[...(levelNum?[`Enemy Levels: ${levelNum}`]:[])] },
        { label:'Objectives', list: (lv.challenge ?? []).map(c=>fmtText(c.name,c.param)) },
        { label:'Enemies', nodes, ...(types.length?{types}:{}) },
      ] })
    }
    versions.push({ version, sections })
  }
  return versions.reverse()
}

async function buildAS() {
  const ids = Object.keys(bossSum).filter(id=>/^\d+$/.test(id)).sort((a,b)=>Number(a)-Number(b))
  const existing = JSON.parse(readFileSync('hsr-data/endgame.json','utf8'))
  const asVersions = existing.modes.AS.map(v=>v.version)
  const versions = []
  for (let i=0;i<ids.length;i++) {
    const id = ids[i]
    const meta = bossSum[id] ?? {}
    const detail = await getJsonOr(`en/boss/${id}.json`, null)
    if (!detail) continue
    const version = asVersions[i] || `AS-${id}`
    const name = cleanName(detail.name || meta.en || meta.zh || id)
    const sections = []
    const metaBlocks = []
    if (detail.buff?.desc) metaBlocks.push({ label: cleanLabel(detail.buff.name || name), content: fmtText(detail.buff.desc, detail.buff.param||[]), rotationId:id, liveBegin:String(meta.live_begin??meta.begin??detail.begin_time??''), liveEnd:String(meta.live_end??meta.end??detail.end_time??'') })
    sections.push({ id: `AS_${id}`, title: name, blocks: metaBlocks })

    // AS: each difficulty is a level entry with 2 boss nodes
    const levels = detail.level ?? []
    for (let li=0; li<levels.length; li++) {
      const lv = levels[li]
      const stageNo = li + 1
      const nodes = []
      for (let ni = 1; ni <= 6; ni++) {
        const ev = lv[`event_id_list${ni}`]?.[0]
        if (!ev?.monster_list) continue
        const n = nodeFromEvent(`Node ${ni}`, ev, lv[`maze_group_id${ni}`], lv[`damage_type${ni}`])
        if (n) nodes.push(n)
      }
      if (!nodes.length) continue
      const levelNum = Number(lv.event_id_list1?.[0]?.level) || Number(lv.event_id_list2?.[0]?.level) || 0
      const types = elem([1,2,3,4,5,6].flatMap(ni => lv[`damage_type${ni}`] ?? []))
      sections.push({ id:`Stage_${stageNo}`, title:`Stage ${stageNo}`, blocks:[
        { label:'Rotation', list:[name] },
        { label:'General Information', list:[...(levelNum?[`Enemy Levels: ${levelNum}`]:[])] },
        { label:'Objectives', list: (lv.challenge ?? []).map(c=>fmtText(c.name,c.param)) },
        { label:'Enemies', nodes, ...(types.length?{types}:{}) },
      ] })
    }
    versions.push({ version, sections })
  }
  return versions.reverse()
}

async function buildAA() {
  const ids = Object.keys(peakSum).filter(id=>/^\d+$/.test(id)).sort((a,b)=>Number(a)-Number(b))
  const existing = JSON.parse(readFileSync('hsr-data/endgame.json','utf8'))
  const aaVersions = existing.modes.AA.map(v=>v.version)
  const versions = []
  for (let i=0;i<ids.length;i++) {
    const id = ids[i]
    const meta = peakSum[id] ?? {}
    const detail = await getJsonOr(`en/peak/${id}.json`, null)
    if (!detail) continue
    const version = aaVersions[i] || `AA-${id}`
    const name = cleanName(detail.name || meta.en || meta.zh || id)
    const sections = []
    const metaBlocks = []
    metaBlocks.push({ label: name, content: fmtText(detail.buff?.desc || '', detail.buff?.param || []), rotationId:id, liveBegin:String(meta.live_begin??meta.begin??''), liveEnd:String(meta.live_end??meta.end??'') })
    sections.push({ id:`AA_${id}`, title:name, blocks:metaBlocks })

    // pre levels
    const pre = detail.pre_level
    const preArr = Array.isArray(pre) ? pre : (pre && typeof pre==='object' ? Object.values(pre) : [])
    const preNodes = []
    for (let pi=0; pi<preArr.length; pi++) {
      const lv = preArr[pi]; if(!lv) continue
      const ev = lv.event_id_list?.[0]
      const n = nodeFromEvent(`Pre ${pi+1}`, ev, lv.maze_group_id ?? 1, lv.damage_type)
      if (n) {
        const inv = ev?.invasion
        if (inv && typeof inv === 'object') {
          const level = Number(inv.level ?? inv.Level ?? 0)
          const params = inv.maze_buff_param ?? inv.MazeBuffParam ?? []
          const voracityHpRatio = Number(params?.[1] ?? 0)
          if (level > 0) n.invasionLevel = level
          if (voracityHpRatio > 0) n.voracityHpRatio = voracityHpRatio
        }
        preNodes.push(n)
      }
    }
    // boss
    const bl = detail.boss_level
    const bossEv = bl?.event_id_list?.[0]
    const bossNode = nodeFromEvent(bl?.name || 'Boss', bossEv, bl?.maze_group_id ?? 5, bl?.damage_type)
    if (bossNode) {
      const inv = bossEv?.invasion
      if (inv && typeof inv === 'object') {
        const level = Number(inv.level ?? inv.Level ?? 0)
        const params = inv.maze_buff_param ?? inv.MazeBuffParam ?? []
        const voracityHpRatio = Number(params?.[1] ?? 0)
        if (level > 0) bossNode.invasionLevel = level
        if (voracityHpRatio > 0) bossNode.voracityHpRatio = voracityHpRatio
      }
    }
    const nodes = [...preNodes, ...(bossNode?[bossNode]:[])]
    if (nodes.length) {
      sections.push({ id:'Stage_1', title:name, blocks:[
        { label:'Rotation', list:[name] },
        { label:'Enemies', nodes, types: elem([...(bl?.damage_type??[])]) },
      ] })
    }
    versions.push({ version, sections })
  }
  return versions.reverse()
}

const [moc, pf, as, aa] = await Promise.all([buildMoC(), buildPF(), buildAS(), buildAA()])
const out = {
  meta: { source: 'static.nanoka.cc', dataset: BASE.split('/').slice(-1)[0], built: new Date().toISOString() },
  modes: { MoC: moc, PF: pf, AS: as, AA: aa },
}
writeFileSync(OUT, JSON.stringify(out, null, 1))
console.log(`wrote ${OUT}`)
for (const k of Object.keys(out.modes)) console.log(`  ${k}: ${out.modes[k].length} versions`)
if (unresolved.size) console.log(`unresolved (${unresolved.size}): ${[...unresolved].join(', ')}`)
