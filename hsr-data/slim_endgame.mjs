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

const keepBlock = (b, keepContent) => {
  const out = { label: b.label }
  if (b.list) out.list = b.list
  if (b.types) out.types = b.types
  if (b.cards) out.cards = b.cards
  if (b.nodes) out.nodes = b.nodes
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
        url: sec.url,
        blocks: blocks.map(b => keepBlock(b, !combat)),
      }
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
const before = readFileSync(SRC).length
console.log(`slim endgame: ${(before / 1048576).toFixed(1)} MB -> ${(text.length / 1048576).toFixed(2)} MB (${OUT})`)
