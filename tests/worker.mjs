// Test-suite worker: runs a slice of suites in its own process and writes JSON results.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const [inputPath, outputPath] = process.argv.slice(2)
const payload = JSON.parse(readFileSync(inputPath, 'utf8'))
const results = []
for (const entry of payload.entries) {
  let cases = []
  try {
    const mod = await import(pathToFileURL(entry.path).href)
    if (typeof mod.default !== 'function') throw new Error(`${entry.file} has no default export`)
    cases = await mod.default()
  } catch (e) {
    cases = [{
      name: `${entry.name} threw`,
      ok: false,
      detail: e instanceof Error ? e.message : String(e),
    }]
  }
  results.push({ file: entry.file, name: entry.name, cases })
}
writeFileSync(outputPath, JSON.stringify(results))
