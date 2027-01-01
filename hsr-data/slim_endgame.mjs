/**
 * Build the browser archive feed from the raw wiki dump.
 *
 * `hsr-data/endgame.json` is ~20 MB and most of it is wiki prose (`content`) that the engine
 * never reads. The UI/verify side only needs: version + section identity, the stage blocks
 * (General Information / Objectives lists, Enemies cards/nodes) and the effect text of the
 * non-combat meta sections. Generate that subset so the archive route chunk stays small.
 *
 * Run: node hsr-data/slim_endgame.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const SRC = join(ROOT, 'hsr-data', 'endgame.json')
const OUT = join(ROOT, 'hsr-data', 'data', 'endgame-slim.json')

const raw = JSON.parse(readFileSync(SRC, 'utf8'))
const modes = raw.modes ?? {}

const cleanCard = (c) => {
  const out = { name: c.name }
  if (c.count && c.count !== 1) out.count = c.count
  if (Array.isArray(c.weaknesses) && c.weaknesses.length) out.weaknesses = c.weaknesses
  else if (Array.isArray(c.weakness) && c.weakness.length) out.weaknesses = c.weakness
  if (c.hp != null) out.hp = c.hp
  if (c.atk != null) out.atk = c.atk
  if (c.def != null) out.def = c.def
  if (c.spd != null) out.spd = c.spd
  if (c.monsterId != null) out.monsterId = c.monsterId
  return out
}

const cleanNode = (n) => {
  const out = {}
  if (n.label) out.label = n.label
  if (Array.isArray(n.waves) && n.waves.length) out.waves = n.waves.map(w => Array.isArray(w) ? w.map(cleanCard) : w)
  else if (Array.isArray(n.cards) && n.cards.length) out.cards = n.cards.map(cleanCard)
  if (Array.isArray(n.types) && n.types.length) out.types = n.types
  return out
}

const keepBlock = (b, keepContent) => {
  const out = { label: b.label }
  if (Array.isArray(b.list) && b.list.length) out.list = b.list
  if (Array.isArray(b.types) && b.types.length) out.types = b.types
  if (Array.isArray(b.nodes) && b.nodes.length) out.nodes = b.nodes.map(cleanNode)
  else if (Array.isArray(b.waves) && b.waves.length) out.waves = b.waves.map(w => Array.isArray(w) ? w.map(cleanCard) : w)
  else if (Array.isArray(b.cards) && b.cards.length) out.cards = b.cards.map(cleanCard)
  if (keepContent && b.content) out.content = b.content
  return out
}

const slim = { modes: {} }
for (const [mode, versions] of Object.entries(modes)) {
  slim.modes[mode] = versions.map(v => ({
    version: v.version,
    sections: (v.sections ?? []).map(sec => {
      const blocks = sec.blocks ?? []
      const combat = blocks.some(b => b.label === 'Enemies' || String(b.label ?? '').startsWith('Enemies '))
      const section = {
        id: sec.id,
        title: sec.title,
        blocks: blocks.map(b => keepBlock(b, !combat)),
      }
      if (sec.url) section.url = sec.url
      if (sec.layouts) {
        section.layouts = sec.layouts.map(l => ({
          blocks: (l.blocks ?? []).map(b => keepBlock(b, !combat)),
        }))
      }
      return section
    }),
  }))
}

const text = JSON.stringify(slim)
writeFileSync(OUT, text)

// Rotation/effect metadata (rotationId, liveBegin/liveEnd) lives only in endgame-nanoka.json,
// which is loaded lazily. Emit a tiny sync feed so endgameEffects() returns the same metadata
// before and after ensureEndgameData().
const nanokaPath = join(ROOT, 'hsr-data', 'endgame-nanoka.json')
const nanoka = JSON.parse(readFileSync(nanokaPath, 'utf8'))
const effectModes = {}
for (const mode of ['MoC', 'PF', 'AS', 'AA']) {
  const versions = nanoka.modes?.[mode]
  if (!versions?.length) continue
  effectModes[mode] = versions.map(v => {
    const meta = (v.sections ?? []).find(s => {
      const blocks = s.blocks ?? []
      return !blocks.some(b => b.label === 'Enemies' || String(b.label ?? '').startsWith('Enemies ')) &&
        blocks.some(b => !!b.content && b.label !== 'Duration')
    })
    const blocks = meta
      ? (meta.blocks ?? []).filter(b => !!b.content && b.label !== 'Duration').map(b => ({
          ...(b.label ? { label: b.label } : {}),
          content: b.content,
          ...(Array.isArray(b.types) && b.types.length ? { types: b.types } : {}),
          ...(b.rotationId != null && b.rotationId !== '' ? { rotationId: String(b.rotationId) } : {}),
          ...(b.liveBegin ? { liveBegin: String(b.liveBegin) } : {}),
          ...(b.liveEnd ? { liveEnd: String(b.liveEnd) } : {}),
          ...(b.begin ? { begin: String(b.begin) } : {}),
          ...(b.end ? { end: String(b.end) } : {}),
        }))
      : []
    return { version: v.version, id: meta?.id ?? '', ...(meta?.title ? { title: meta.title } : {}), blocks }
  })
}
writeFileSync(join(ROOT, 'hsr-data', 'data', 'endgame-effects.json'), JSON.stringify({ modes: effectModes }))
const before = readFileSync(SRC).length
console.log(`slim endgame: ${(before / 1048576).toFixed(1)} MB -> ${(text.length / 1048576).toFixed(2)} MB (${OUT})`)
