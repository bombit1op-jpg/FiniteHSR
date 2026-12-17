import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(process.cwd(), 'src')
const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full)
    else if (name.endsWith('.ts')) files.push(full)
  }
}
walk(ROOT)
const rel = (p) => relative(process.cwd(), p).split(sep).join('/')
const known = new Set(files.map(rel))
const resolveSpec = (from, spec) => {
  let base
  if (spec.startsWith('@/')) base = resolve(ROOT, spec.slice(2))
  else if (spec.startsWith('@root/')) base = resolve(process.cwd(), spec.slice(6))
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec)
  else return undefined
  for (const c of [base, `${base}.ts`, join(base, 'index.ts')]) {
    const r = rel(c)
    if (known.has(r)) return r
  }
  return undefined
}
const graph = new Map()
for (const file of files) {
  const from = rel(file)
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const deps = new Set()
  const add = (node, spec) => {
    const dep = resolveSpec(file, spec)
    if (dep && dep !== from) deps.add(dep)
  }
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) {
      add(node, node.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      add(node, node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length) {
      const arg = node.arguments[0]
      if (ts.isStringLiteral(arg)) add(node, arg.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  graph.set(from, [...deps])
}
const state = new Map()
const stack = []
const cycles = []
const dfs = (v) => {
  state.set(v, 1)
  stack.push(v)
  for (const w of graph.get(v) ?? []) {
    if (state.get(w) === 1) cycles.push([...stack.slice(stack.indexOf(w)), w])
    else if (!state.get(w)) dfs(w)
  }
  stack.pop()
  state.set(v, 2)
}
for (const f of graph.keys()) if (!state.get(f)) dfs(f)
if (cycles.length) {
  console.error(`Circular runtime dependencies found (${cycles.length}):`)
  for (const c of cycles) console.error('  ' + c.join(' -> '))
  process.exit(1)
}
console.log(`No circular runtime dependencies (${files.length} modules checked)`)
