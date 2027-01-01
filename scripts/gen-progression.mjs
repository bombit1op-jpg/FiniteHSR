import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RAW_PATH = join(ROOT, 'hsr-data', 'characters.json')
const SOURCES_PATH = join(ROOT, 'scripts', 'progression-sources.json')
const OUT_PATH = join(ROOT, 'src', 'core', 'progression.ts')

const TRACE_STAT = {
  AttackAddedRatio: 'atkPct',
  CriticalDamageBase: 'critDmg',
  CriticalChanceBase: 'critRate',
  DefenceAddedRatio: 'defPct',
  HPAddedRatio: 'hpPct',
  SpeedDelta: 'spdFlat',
  StatusProbabilityBase: 'ehr',
  StatusResistanceBase: 'effRes',
  BreakDamageAddedRatioBase: 'be',
  ElationDamageAddedRatioBase: 'elation',
  PhysicalAddedRatio: 'dmg:Physical',
  FireAddedRatio: 'dmg:Fire',
  IceAddedRatio: 'dmg:Ice',
  ThunderAddedRatio: 'dmg:Lightning',
  WindAddedRatio: 'dmg:Wind',
  QuantumAddedRatio: 'dmg:Quantum',
  ImaginaryAddedRatio: 'dmg:Imaginary',
}

const raw = JSON.parse(readFileSync(RAW_PATH, 'utf8'))
const manifest = JSON.parse(readFileSync(SOURCES_PATH, 'utf8'))

const cleanText = (s) => String(s ?? '')
  .replace(/<[^>]*>/g, '')
  .replace(/\s+/g, ' ')
  .trim()

const num = (n) => JSON.stringify(n)

function rawSeries(char, source, skillId, param) {
  if (source === 'rank') {
    const rank = char.ranks?.[skillId]
    const p = rank?.param_list?.[param]
    if (typeof p !== 'number') throw new Error(`${char.name}: rank ${skillId}[${param}] missing`)
    return [p]
  }
  const skills = source === 'memosprite' ? char.memosprite?.skills ?? {} : char.skills ?? {}
  const skill = skills[skillId]
  if (!skill) throw new Error(`${char.name}: missing ${source}.${skillId}`)
  const lv = Object.keys(skill.levels ?? {}).sort((a, b) => Number(a) - Number(b))
  return lv.map(l => {
    const p = skill.levels[l]?.params?.[param]
    if (typeof p !== 'number') throw new Error(`${char.name}: ${skillId}[${param}] missing at level ${l}`)
    return p
  })
}

function abilityValues(char, key, spec) {
  if (spec.literal) return spec.literal
  if (spec.repeat) {
    const skill = (spec.type === 'memosprite' ? char.memosprite?.skills : char.skills)?.[spec.skillId]
    const p = skill?.levels?.['1']?.params?.[spec.param]
    if (typeof p !== 'number') throw new Error(`${char.name}: repeat source ${spec.skillId}[${spec.param}] missing`)
    return Array.from({ length: spec.repeat }, () => p)
  }
  return rawSeries(char, spec.type, spec.skillId, spec.param)
}

function renderArray(a) {
  return `[${a.map(num).join(', ')}]`
}

function renderChar(entry) {
  const char = raw[entry.rawIndex]
  if (!char || char.name !== entry.rawName) {
    throw new Error(`manifest mismatch for ${entry.const}: raw[${entry.rawIndex}] is ${char?.name}`)
  }
  const byLevel = Object.keys(char.byLevel).map(Number).sort((a, b) => a - b)
  const base = char.byLevel['80']
  if (!base) throw new Error(`${char.name}: missing byLevel 80`)
  const lines = []
  lines.push(`const ${entry.const}: CharProg = {`)
  lines.push(`  base: { hp: ${base.hp}, atk: ${base.atk}, def: ${base.def}, spd: ${base.spd} },`)
  lines.push('  byLevel: {')
  byLevel.forEach((lv, i) => {
    const v = char.byLevel[String(lv)]
    lines.push(`    ${lv}: { hp: ${v.hp}, atk: ${v.atk}, def: ${v.def}, spd: ${v.spd} }${i < byLevel.length - 1 ? ',' : ''}`)
  })
  lines.push('  },')
  lines.push('  abilities: {')
  for (const [key, spec] of Object.entries(entry.abilities)) {
    lines.push(`    ${key}: ${renderArray(abilityValues(char, key, spec))},`)
  }
  lines.push('  },')
  lines.push('  eidolons: [')
  const ranks = Object.keys(char.ranks ?? {}).sort((a, b) => Number(a) - Number(b))
  for (const rank of ranks) {
    const r = char.ranks[rank]
    lines.push(`    ${JSON.stringify(`E${rank}: ${cleanText(r.name)} — ${cleanText(r.desc)}`)},`)
  }
  lines.push('  ],')
  lines.push('  traces: [')
  for (const b of char.stat_bonus ?? []) {
    const stat = TRACE_STAT[b.property]
    if (!stat) throw new Error(`${char.name}: unknown trace property ${b.property}`)
    lines.push(`    { stat: ${JSON.stringify(stat)}, value: ${num(b.value)} },`)
  }
  lines.push('  ],')
  lines.push('}')
  return lines.join('\n')
}

const chars = manifest.characters.map(renderChar).join('\n\n')
const progLines = manifest.prog.map(([key, constant]) => `  ${key}: ${constant},`).join('\n')

const out = `// AUTO-GENERATED from hsr-data/characters.json + scripts/progression-sources.json.
// Do not edit by hand. Regenerate: node scripts/gen-progression.mjs
// Check drift: node scripts/gen-progression.mjs --check

export interface CharProg {
  base: { hp: number; atk: number; def: number; spd: number }
  /** base stats at each ascension boundary - floor from hsr-data/characters.json */
  byLevel: Record<number, { hp: number; atk: number; def: number; spd: number }>
  /** slot -> multiplier per ability level (index = level-1) */
  abilities: Record<string, number[]>
  /** flat heal values (Gallagher skill) use these raw numbers */
  eidolons: string[]
  traces: Array<{ stat: string; value: number }>
}

${chars}

export const PROG: Record<string, CharProg> = {
${progLines}
}

/** multiplier for slot at given level (1-based), defaulting to max */
export function mult(char: string, slot: string, level?: number): number {
  const arr = PROG[char]?.abilities[slot]
  if (!arr || !arr.length) return 0
  const lv = Math.max(1, Math.min(arr.length, level ?? arr.length))
  return arr[lv - 1]
}

/** summed minor-trace mods as StatKey/value pairs */
export function traceMods(char: string): Array<{ stat: string; value: number }> {
  return PROG[char]?.traces ?? []
}
`

const args = process.argv.slice(2)
const check = args.includes('--check')
const outIdx = args.indexOf('--out')
const outPath = outIdx >= 0 && args[outIdx + 1] ? resolve(args[outIdx + 1]) : OUT_PATH

if (check) {
  const current = readFileSync(outPath, 'utf8')
  if (current !== out) {
    console.error(`progression drift: ${outPath} does not match generated output`)
    process.exit(1)
  }
  console.log(`progression OK (${manifest.characters.length} characters, ${manifest.prog.length} aliases)`)
} else {
  writeFileSync(outPath, out)
  console.log(`wrote ${outPath} (${manifest.characters.length} characters, ${manifest.prog.length} aliases)`)
}
