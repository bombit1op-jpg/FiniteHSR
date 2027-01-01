/** Stage 3 (P1): event dispatch catalogue + explicit EventBus semantics.
 *  Locks the contract table, the thin EventBus facade, TriggerQueue FIFO, and depth-first per-hit order. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { case_, REPO_ROOT, type Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import type { KitDef } from '../../src/core/kit'
import { EVENT_CATALOG } from '../../src/core/battle/EventCatalog'

function customKits(overrides: Record<string, Partial<KitDef>>): KitDef[] {
  const base = KITS[0]
  return Object.entries(overrides).map(([id, patch]) => ({ ...base, id, name: id, ...patch, base: { ...base.base } }))
}

export default (): Case[] => {
  const ebSrc = readFileSync(join(REPO_ROOT, 'src/core/battle/EventBus.ts'), 'utf8')
  const disSrc = readFileSync(join(REPO_ROOT, 'src/core/battle/KitHookDispatcher.ts'), 'utf8')
  const busMethods = [...ebSrc.matchAll(/^  ([a-zA-Z]\w*)\(/gm)].map(m => m[1]).filter(m => m !== 'constructor')
  const catalogKeys = new Set(EVENT_CATALOG.map(e => e.key))
  const duplicateKeys = EVENT_CATALOG.length !== catalogKeys.size
  const missingCatalog = busMethods.filter(m => !catalogKeys.has(m))
  const invalidEntries = EVENT_CATALOG.filter(e => !e.source.trim() || !e.audience.trim() || (e.timing === 'trigger-queue' && !e.window))

  const thinFacade = !/\bkits\.get\(|\broster\b|for\s*\(/.test(ebSrc)
    && ebSrc.includes('new KitHookDispatcher') && ebSrc.includes('new ActionInterception') && ebSrc.includes('new RosterQueries')
  const dispatcherNoRosterWalk = !/\broster\b|for\s*\([^)]*of\s*this\.s\./ .test(disSrc)

  // Depth-first per-hit: onAfterAttack runs directly inside the emitter, so a nested hit resolves
  // before the outer listener returns (reverse roster order: B then A).
  const logD: string[] = []
  let nested = false
  const kitsD = customKits({
    testA: {
      id: 'testA',
      onAfterAttack(sim, a, t) {
        logD.push(nested ? 'a-in' : 'a-out')
        if (!nested) {
          nested = true;
          (sim as Simulator).events.fireAfterAttack(a, t, 'physical' as never)
          logD.push('a-end')
        }
      },
    },
    testB: { id: 'testB', onAfterAttack() { logD.push('b') } },
  })
  const simD = new Simulator({ cycles: 1, seed: 7 })
  for (const k of kitsD) simD.kits.set(k.id, k)
  simD.addChar('testA', 'A')
  simD.addChar('testB', 'B')
  const du = simD.units()
  simD.events.fireAfterAttack(du[0], du[1], 'physical' as never)
  const depthOk = logD.join(',') === 'b,a-out,b,a-in,a-end'

  // TriggerQueue FIFO: a reaction queued while draining resolves after the current trigger
  // (not recursively before it), and keeps the roster order of listeners.
  const logQ: string[] = []
  const kitsQ = customKits({
    testA: {
      id: 'testA',
      onBreak(sim, a, t) { logQ.push('breakA'); (sim as Simulator).events.fireAllyHit(a, t, 1) },
      onAllyHit() { logQ.push('allyHitA') },
    },
    testB: {
      id: 'testB',
      onBreak() { logQ.push('breakB') },
      onAllyHit() { logQ.push('allyHitB') },
    },
  })
  const simQ = new Simulator({ cycles: 1, seed: 7 })
  for (const k of kitsQ) simQ.kits.set(k.id, k)
  simQ.addChar('testA', 'A')
  simQ.addChar('testB', 'B')
  const qu = simQ.units()
  simQ.events.fireBreak(qu[0], qu[1])
  const queueOk = logQ.join(',') === 'breakA,breakB,allyHitA,allyHitB'

  // Audience: dead kit listeners are skipped; fireCbGain only reaches living ally chars.
  const logA: string[] = []
  const kitsA = customKits({
    testA: { id: 'testA', onCbGain() { logA.push('A') } },
    testB: { id: 'testB', onCbGain() { logA.push('B') } },
  })
  const simA = new Simulator({ cycles: 1, seed: 7 })
  for (const k of kitsA) simA.kits.set(k.id, k)
  const ua = simA.addChar('testA', 'A')
  const ub = simA.addChar('testB', 'B')
  ub.dead = true
  simA.events.fireCbGain(ua, 1)
  const audienceOk = logA.join(',') === 'A'

  return [
    case_('EVENT.001 EventCatalog covers every EventBus method with valid semantics', !duplicateKeys && missingCatalog.length === 0 && invalidEntries.length === 0,
      `dup=${duplicateKeys} missing=${missingCatalog.join('|')} invalid=${invalidEntries.map(e => e.key).join('|')}`),
    case_('EVENT.002 EventBus is a thin facade over RosterQueries/KitHookDispatcher/ActionInterception', thinFacade, ebSrc.slice(0, 80)),
    case_('EVENT.003 KitHookDispatcher delegates audience selection to RosterQueries', dispatcherNoRosterWalk, 'direct roster walk in dispatcher'),
    case_('EVENT.004 fireAfterAttack resolves depth-first per hit in reverse roster order', depthOk, logD.join('|')),
    case_('EVENT.005 TriggerQueue preserves FIFO when a reaction queues another event', queueOk, logQ.join('|')),
    case_('EVENT.006 dead kit listeners are excluded from audience fan-out', audienceOk, logA.join('|')),
  ]
}
