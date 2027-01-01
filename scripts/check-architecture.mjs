import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(process.cwd(), 'src')
const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full)
    else if (/\.(?:ts|tsx)$/.test(name)) files.push(full)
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
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    const r = rel(c)
    if (known.has(r)) return r
  }
  return undefined
}

const UI_LAYERS = new Set(['app', 'pages', 'widgets', 'features', 'entities'])
const UI_SUBPATHS = ['src/shared/ui/', 'src/shared/styles/']
const ALLOWED = {
  shared: new Set(['shared']),
  core: new Set(['shared', 'core']),
  analysis: new Set(['shared', 'core', 'analysis']),
  optimizer: new Set(['shared', 'core', 'analysis', 'optimizer']),
  verification: new Set(['shared', 'core', 'verification']),
  entities: new Set(['shared', 'core', 'entities']),
  features: new Set(['shared', 'core', 'entities', 'features']),
  widgets: new Set(['shared', 'core', 'entities', 'features', 'widgets']),
  pages: new Set(['shared', 'core', 'entities', 'features', 'widgets', 'pages']),
  app: new Set(['shared', 'entities', 'features', 'widgets', 'pages', 'app']),
}
// CLI is the process composition root living under src/core; it may reach headless runners.
const COMPOSITION_EXCEPTIONS = new Map([
  ['src/core/cli.ts', new Set(['analysis', 'optimizer', 'verification'])],
])
const PROTECTED_SUBSYSTEMS = [
  'src/core/battle/', 'src/core/combat/', 'src/core/effects/', 'src/core/enemy/',
  'src/core/timeline/', 'src/core/entities/',
]
// Composition roots under core/battle may assemble the kit registry; generic runtime modules may not.
const COMPOSITION_MODULES = new Set(['src/core/battle/setup.ts', 'src/core/battle/factory.ts'])
// The decision layer short-circuits on the first matching ally; these hooks are documented
// exceptions in EventCatalog (resolveBeforeAction / assistProviderFor), not event fan-out.
const CROSS_ROSTER_HOOK_EXCEPTIONS = new Set([
  'src/core/battle/KitHookDispatcher.ts',
  'src/core/battle/ActionInterception.ts',
])
const BATTLE_STATE_FIELDS = new Set([
  'avElapsed', 'totalAv', 'wave', 'waveCount', 'attackSeq', 'actSeq', 'atkKey', 'atkAct',
  'cycle', 'rollCount', 'logLines', 'accounts', 'ownerDamage', 'ownerSkill', 'ownerAxis',
  'ownerElem', 'endReason', 'forcedDefeat', 'lastHitTarget', 'lastUltOutOfTurn',
  'inBattleStart', 'punchline', '_punchlinePeak', 'currentActor', 'activeTurnActor',
  'ultDuringActor', 'toughRed', 'attackToughRed', 'attackToughByTarget', 'attackBrokenBefore',
  'toughKey', 'lastAbilityTarget', 'buffLog', 'battleTurn', 'turnCount', 'targetOverrides',
])
const ASSIGNMENT_TOKENS = new Set([
  ts.SyntaxKind.EqualsToken, ts.SyntaxKind.PlusEqualsToken, ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken, ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.PercentEqualsToken, ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken,
  ts.SyntaxKind.AmpersandEqualsToken, ts.SyntaxKind.BarEqualsToken,
  ts.SyntaxKind.CaretEqualsToken, ts.SyntaxKind.LessThanLessThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
  ts.SyntaxKind.AsteriskAsteriskEqualsToken,
])
const STATE_RECEIVER = /(?:^|\.)state$|(?:^|\.)(?:sim|s)$/
const CROSS_ROSTER_ITERABLE = /(?:^|\.)(?:roster|allies|units|livingEnemiesOf|currentWaveEnemies|allyKitChars|runtimes|kits)\b|(?:allies|units|livingEnemiesOf|currentWaveEnemies|allyKitChars)\(/
const CROSS_ROSTER_HOOK = /\.kits\.get\([\s\S]*?\.(?:on[A-Z]\w*|assistReady|assistProviderFor|runAssist)\s*\??\.?\s*\(/
const TOOLING = /^src\/core\/(?:debug\/|debug-|check\.ts$|cli\.ts$|audit-|gen-|probe-)/
const loggerEvents = []
const violations = []
const push = (rule, file, line, msg, spec) => {
  violations.push({ rule, file, line: line + 1, msg, spec })
}

for (const abs of files) {
  const file = rel(abs)
  const text = readFileSync(abs, 'utf8')
  const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true)
  const sourceLayer = file.startsWith('src/') ? file.split('/')[1] : undefined

  const report = (rule, node, target, spec, msg) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
    push(rule, file, line, msg, spec)
  }

  const checkTarget = (node, spec) => {
    const target = resolveSpec(abs, spec)
    if (!target) return
    const targetLayer = target.startsWith('src/') ? target.split('/')[1] : undefined
    if (!targetLayer) return

    // 1) core must stay independent of every UI layer (including shared UI/styles).
    if (file.startsWith('src/core/')
      && (UI_LAYERS.has(targetLayer) || UI_SUBPATHS.some(p => target.startsWith(p)))) {
      report('core->ui', node, target, spec, `core module imports UI dependency ${target}`)
      return
    }

    // 2) shared runtime subsystems must not import concrete kit modules (or registry).
    if (!COMPOSITION_MODULES.has(file) && PROTECTED_SUBSYSTEMS.some(p => file.startsWith(p)) && target.startsWith('src/core/kits')) {
      report('subsystem->kits', node, target, spec, `generic subsystem imports kit module ${target}`)
      return
    }
    if (!file.startsWith('src/core/kits/') && target.startsWith('src/core/kits/') && target !== 'src/core/kits/index.ts') {
      report('concrete-kit-import', node, target, spec, `concrete kit module imported outside kits/: ${target}`)
      return
    }

    // 3) dependency direction: a layer only imports same/lower layers (plus explicit exceptions).
    const allowed = ALLOWED[sourceLayer]
    if (allowed && !allowed.has(targetLayer)) {
      const exception = COMPOSITION_EXCEPTIONS.get(file)
      if (!exception?.has(targetLayer)) {
        report('layer-direction', node, target, spec, `${sourceLayer} must not import ${targetLayer} (${target})`)
      }
    }
  }

  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      checkTarget(node, node.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      checkTarget(node, node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length) {
      const arg = node.arguments[0]
      if (ts.isStringLiteral(arg)) checkTarget(node, arg.text)
    } else if (file !== 'src/core/battle/BattleState.ts'
      && ((ts.isBinaryExpression(node) && ASSIGNMENT_TOKENS.has(node.operatorToken.kind)
        && ts.isPropertyAccessExpression(node.left))
        || ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
          && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)
          && ts.isPropertyAccessExpression(node.operand)))) {
      const target = ts.isBinaryExpression(node) ? node.left : node.operand
      const name = target.name.text
      const receiver = target.expression.getText(sf)
      if (BATTLE_STATE_FIELDS.has(name)
        && (STATE_RECEIVER.test(receiver) || (receiver === 'this' && PROTECTED_SUBSYSTEMS.some(p => file.startsWith(p))))) {
        report('battle-state-write', target, receiver, receiver, `direct write to BattleState field '${name}' bypasses controlled operations`)
      }
    } else if ((ts.isForOfStatement(node)
      && CROSS_ROSTER_ITERABLE.test(node.expression.getText(sf))
      && CROSS_ROSTER_HOOK.test(node.statement.getText(sf)))
      || (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
        && ['forEach', 'map', 'filter', 'some', 'every', 'reduce'].includes(node.expression.name.text)
        && CROSS_ROSTER_ITERABLE.test(node.expression.expression.getText(sf))
        && CROSS_ROSTER_HOOK.test(node.getText(sf)))) {
      if (!CROSS_ROSTER_HOOK_EXCEPTIONS.has(file)) {
        report('cross-roster-kit-hook', node, file, '', 'roster/kit loop calls foreign kit hooks directly; use EventBus/KitHookDispatcher')
      }
    } else if (ts.isPropertyAccessExpression(node) && node.name.text === 'events') {
      const expr = node.expression.getText(sf)
      if (file.startsWith('src/core/') && !TOOLING.test(file) && file !== 'src/core/battlelog.ts'
        && (expr === 'logger' || /(?:^|\.)logger$/.test(expr))) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
        loggerEvents.push({ file, line: line + 1 })
        push('logger-events', file, line, 'gameplay logic reads logger.events; use CombatFacts/BattleState/EventBus')
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}

if (loggerEvents.length) {
  // already added to violations
}
if (violations.length) {
  // dedupe same file/line/rule (logger.events nested chains can report twice)
  const seen = new Set()
  const unique = violations.filter(v => {
    const k = `${v.rule}|${v.file}|${v.line}|${v.spec ?? ''}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  console.error(`Architecture violations (${unique.length}):`)
  for (const v of unique) console.error(`  [${v.rule}] ${v.file}:${v.line} ${v.msg}${v.spec ? ` (${v.spec})` : ''}`)
  process.exit(1)
}
console.log(`Architecture OK (${files.length} modules: core->ui, layer direction, kit boundaries, logger.events)`)
