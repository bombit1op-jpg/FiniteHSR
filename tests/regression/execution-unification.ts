/** Stage 4/P1.4: auto/manual execution share lifecycle and produce the same game state/facts. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { case_, REPO_ROOT, type Case } from '../suites'
import { prepareBattle, runBattle, runBattleManual, ENEMY_PRESETS, type BattleIO, type BattleSetup } from '../../src/core/battle'
import type { Simulator } from '../../src/core/simulator'
import type { Unit } from '../../src/core/entities/Unit'
import type { Action } from '../../src/core/kit'
import { autoDecide, autoPickUlts, autoTargetAction } from '../../src/core/autoai'
import { stableJson } from '../../src/core/battlelog'

/** Mirror auto's per-turn decision on the manual sim; this is the same action sequence in both modes. */
function autoTurnPlan(sim: Simulator, u: Unit): Action[] {
  const kit = sim.kits.get(u.kitId!)!
  const ctx = sim.rt(u)
  const isExtra = !!ctx.inExtraTurn
  const holdUlt = kit.holdUlt ? kit.holdUlt(sim, u, ctx) : false
  const seq: Action[] = []
  let ultThisTurn = false
  if (sim.turns.canUltimate(kit, u) && !isExtra && !holdUlt) {
    seq.push({ kind: 'ult' })
    ultThisTurn = true
  }
  let chosen = autoDecide(sim, u, ctx, kit) ?? kit.decide(sim, u, ctx)
  if (ultThisTurn && chosen.kind === 'ult' && !kit.allowSecondUlt?.(sim, u, ctx))
    chosen = { kind: sim.sp() >= 1 ? 'skill' : 'basic' }
  const targeted = autoTargetAction(sim, u, chosen)
  if (targeted.kind === 'ult') {
    seq.push({ kind: 'ult' })
    let normal = autoDecide(sim, u, ctx, kit) ?? kit.decide(sim, u, ctx)
    if (normal.kind === 'ult') normal = { kind: sim.sp() >= 1 ? 'skill' : 'basic' }
    seq.push(autoTargetAction(sim, u, normal))
    return seq
  }
  const assist = sim.events.assistAction(u)
  seq.push(assist && assist.provider.id !== u.id ? assist.action : targeted)
  return seq
}

function mirrorAutoIO(sim: Simulator): BattleIO {
  return {
    async pickUlts(ready) { return autoPickUlts(sim, ready) },
    async planTurn(u) { return autoTurnPlan(sim, u) },
  }
}

const sortedMap = (m: ReadonlyMap<string, number>): Array<[string, number]> =>
  [...m.entries()].sort(([a], [b]) => a.localeCompare(b))

const sortedNested = (m: ReadonlyMap<string, ReadonlyMap<string, number>>): Array<[string, Array<[string, number]>]> =>
  [...m.entries()].map(([k, v]) => [k, sortedMap(v)] as [string, Array<[string, number]>]).sort(([a], [b]) => a.localeCompare(b))

/** Full behavioral fingerprint: HP/buffs/resources/AV/summons/damage/game facts. */
function stateFingerprint(sim: Simulator): string {
  const snap = sim.logger.snapshot()
  const extra = sim.roster.map(u => ({
    id: u.id,
    fled: !!u.fled,
    hpPhaseIndex: u.hpPhaseIndex ?? 0,
    hpCount: u.hpCount ?? null,
    overload: u.overload ?? 0,
    elationDebt: u.elationDebt ?? 0,
    ownerId: sim.rt(u).ownerId ?? null,
    ultResource: sim.ultResourceOf(u) ?? null,
    cb: sim.cbOf(u),
  }))
  const facts = sim.roster.flatMap(src => [
    ...sim.roster.map(tgt => ({
      kind: 'last', src: src.id, tgt: tgt.id, value: sim.facts.lastDamageTo(tgt.id, src.id) ?? null,
    })),
    { kind: 'positive', src: src.id, value: sim.facts.lastPositiveDamageBy(src.id) ?? null },
    { kind: 'window', src: src.id, value: sim.facts.windowHits(src.id) },
  ])
  const summonEvents = sim.logger.events
    .filter(e => e.type === 'SUMMON_CREATED' || e.type === 'SUMMON_DESPAWNED')
    .map(e => ({ type: e.type, sourceId: e.sourceId, targetId: e.targetId, payload: e.payload }))
  const state = {
    endReason: sim.endReason ?? null,
    forcedDefeat: sim.forcedDefeat ?? null,
    wave: sim.wave, waveCount: sim.waveCount, cycle: sim.cycle,
    avElapsed: sim.avElapsed, totalAv: sim.totalAv,
    sp: sim.sp(), maxSp: sim.maxSp, punchline: sim.punchline,
    attackSeq: sim.attackSeq, actSeq: sim.actSeq, rollCount: sim.rollCount,
    turn: sim.actionContext.turn, actionId: sim.actionContext.actionId,
  }
  return stableJson({
    snap, extra, state, facts, summonEvents,
    ownerDamage: sortedMap(sim.ownerDamage),
    ownerSkill: sortedNested(sim.ownerSkill),
    ownerAxis: sortedNested(sim.ownerAxis),
    ownerElem: sortedNested(sim.ownerElem),
  })
}

function firstDiff(a: string, b: string): string {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return `len=${a.length}/${b.length} at ${i}: ${a.slice(Math.max(0, i - 60), i + 120)} || ${b.slice(Math.max(0, i - 60), i + 120)}`
}

async function runPair(setup: BattleSetup): Promise<{ auto: Simulator; manual: Simulator; fp: string; diff: string }> {
  const auto = runBattle(structuredClone(setup))
  const manual = prepareBattle(structuredClone(setup))
  await manual.startInteractive(mirrorAutoIO(manual))
  const a = stateFingerprint(auto)
  const b = stateFingerprint(manual)
  return { auto, manual, fp: a, diff: a === b ? '' : firstDiff(a, b) }
}

export default async (): Promise<Case[]> => {
  const tm = readFileSync(join(REPO_ROOT, 'src/core/battle/TurnManager.ts'), 'utf8')
  const be = readFileSync(join(REPO_ROOT, 'src/core/battle/BattleEngine.ts'), 'utf8')
  const sharedTurn = tm.includes('private enterTurn(') && tm.includes('private finishTurn(')
    && (tm.match(/this\.enterTurn\(/g) ?? []).length >= 2
    && (tm.match(/this\.finishTurn\(/g) ?? []).length >= 2
  const sharedCards = tm.includes('private performUltCard(') && tm.includes('private performActionCard(')
    && (tm.match(/this\.performUltCard\(/g) ?? []).length >= 3
    && (tm.match(/this\.performActionCard\(/g) ?? []).length >= 3
  const sharedOutOfTurn = tm.includes('private outOfTurnReady(') && tm.includes('private castOutOfTurn(')
    && (tm.match(/this\.outOfTurnReady\(/g) ?? []).length >= 2
    && (tm.match(/this\.castOutOfTurn\(/g) ?? []).length >= 2
  const sharedTimeline = be.includes('private advanceToNext(') && be.includes('private drainEnemyQueues()')
    && be.includes('private orderChangedAfterUlt(')
    && (be.match(/this\.advanceToNext\(/g) ?? []).length >= 2
    && (be.match(/this\.drainEnemyQueues\(/g) ?? []).length >= 4
    && (be.match(/this\.orderChangedAfterUlt\(/g) ?? []).length >= 2

  const setup = {
    team: [{ kitId: 'seele', stats: { spd: 160 } }],
    enemy: { ...ENEMY_PRESETS.mob, count: 1 },
    cycles: 1, seed: 3, log: { debug: 5 as const },
  }
  const sim = await runBattleManual(setup, {
    async pickUlts() { return [] },
    async planTurn() { return [{ kind: 'basic' }] },
  })
  const char = sim.roster.find(u => u.kitId === 'seele')!
  const charStarts = sim.logger.events.filter(e => e.type === 'ACTION_START' && e.sourceId === char.id)
  const charEnds = sim.logger.events.filter(e => e.type === 'ACTION_END' && e.sourceId === char.id)
  const manualCardOk = charStarts.length > 0 && charStarts.length === charEnds.length
    && charStarts.every(e => !!e.combatActionId && e.payload?.action !== undefined)
  const turnIndexOk = (((sim.rt(char).turnIndex as number) ?? 0) > 0)

  // Behavioral equivalence: mixed team exercises immediate action (Bronya), out-of-turn ults
  // (Robin/Feixiao at battle start), follow-up (Feixiao) and a summon (Jing Yuan Lightning-Lord).
  const setupMixed: BattleSetup = {
    team: [
      { kitId: 'bronya', stats: { hp: 12000, atk: 1600, def: 800, spd: 134, critRate: 0.5, critDmg: 1.0 }, energyStartFrac: 0.75, skillPriority: 1 },
      { kitId: 'jingyuan', stats: { hp: 12000, atk: 2200, def: 800, spd: 120, critRate: 0.5, critDmg: 1.0 }, skillPriority: 1 },
      { kitId: 'robin', stats: { hp: 12000, atk: 1800, def: 800, spd: 115, critRate: 0.5, critDmg: 1.0 }, energyStartFrac: 1 },
      { kitId: 'feixiao', stats: { hp: 12000, atk: 2200, def: 800, spd: 140, critRate: 0.5, critDmg: 1.0 }, energyStartFrac: 1 },
    ],
    enemy: { name: 'Equiv Target', count: 1, hp: 2_000_000, spd: 95, level: 80, toughness: 180, weaknesses: ['Physical', 'Fire', 'Wind', 'Lightning', 'Quantum'], atk: 500, rank: 'elite' },
    cycles: 2, seed: 17, log: { debug: 5 },
  }
  const mixed = await runPair(setupMixed)
  const mixedEvents = mixed.auto.logger.events
  const hasImmediate = mixedEvents.some(e => e.type === 'EXTRA_TURN' && (e.payload as { av?: number }).av === 0)
  const hasOutOfTurnUlt = mixedEvents.some(e => e.type === 'ACTION_START' && e.actionCategory === 'ultimate'
    && e.payload.extra === true && !e.parentActionId)
  const hasFollowUp = mixedEvents.some(e => e.type === 'ACTION_START' && e.actionCategory === 'followUpAttack')
  const hasSummon = mixed.manual.logger.events.some(e => e.type === 'SUMMON_CREATED' && String(e.payload.name ?? '').includes('Lightning-Lord'))
  const mixedEqual = mixed.diff === ''

  // Broader matrix: multi-wave break transitions.
  const setupWaves: BattleSetup = {
    team: [
      { kitId: 'firefly', stats: { hp: 12000, atk: 2000, def: 800, spd: 140, critRate: 0.5, critDmg: 1.0 }, energyStartFrac: 1, skillPriority: 1 },
      { kitId: 'fugue', stats: { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0.5, critDmg: 1.0 }, energyStartFrac: 0.75, skillPriority: 1 },
    ],
    enemy: { name: 'Wave1 Fire', count: 2, hp: 12000, spd: 90, level: 80, toughness: 30, weaknesses: ['Fire', 'Physical'], atk: 800, rank: 'mob' },
    enemyWaves: [
      [{ name: 'Wave1 Fire', count: 2, hp: 12000, spd: 90, level: 80, toughness: 30, weaknesses: ['Fire', 'Physical'], atk: 800, rank: 'mob' }],
      [{ name: 'Wave2 Fire', count: 1, hp: 80000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire', 'Physical'], atk: 1200, rank: 'elite' }],
    ],
    cycles: 3, seed: 21, log: { debug: 5 },
  }
  const wavesPair = await runPair(setupWaves)
  const waveEvents = wavesPair.auto.logger.events
  const hasMultiWave = waveEvents.filter(e => e.type === 'WAVE_START').length >= 2
  const hasBreak = waveEvents.some(e => e.type === 'WEAKNESS_BREAK')

  // Death, CC (Freeze), action delay (Welt) and immediate actions (Bronya) together.
  const setupStress: BattleSetup = {
    team: [
      { kitId: 'gepard', stats: { hp: 5000, atk: 1200, def: 800, spd: 120, critRate: 0.2, critDmg: 0.5 }, energyStartFrac: 0.5, skillPriority: 1 },
      { kitId: 'welt', stats: { hp: 5000, atk: 1500, def: 800, spd: 130, critRate: 0.2, critDmg: 0.5 }, energyStartFrac: 0.75, skillPriority: 1 },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1500, def: 800, spd: 140, critRate: 0.2, critDmg: 0.5 }, energyStartFrac: 0.75, skillPriority: 1 },
      { kitId: 'seele', stats: { hp: 5000, atk: 1800, def: 800, spd: 150, critRate: 0.2, critDmg: 0.5 }, energyStartFrac: 0.5, skillPriority: 1 },
    ],
    enemy: { name: 'Stress Foe', count: 1, hp: 5_000_000, spd: 160, level: 120, toughness: 300, weaknesses: ['Ice', 'Imaginary', 'Quantum', 'Physical'], atk: 20000, rank: 'boss' },
    cycles: 2, seed: 33, log: { debug: 5 },
  }
  const stressPair = await runPair(setupStress)
  const stressEvents = stressPair.auto.logger.events
  const hasDeath = stressEvents.some(e => e.type === 'DEATH')
  const hasControl = stressEvents.some(e => e.type === 'CONTROL_APPLIED')
  const hasDelay = stressEvents.some(e => e.type === 'ACTION_DELAY')
  const hasImmediateStress = stressEvents.some(e => e.type === 'EXTRA_TURN' && (e.payload as { av?: number }).av === 0)

  return [
    case_('EXEC.001 auto/manual share turn prelude+epilogue', sharedTurn, ''),
    case_('EXEC.002 auto/manual share ult/action card execution', sharedCards, ''),
    case_('EXEC.003 auto/manual share out-of-turn ult candidate/cast logic', sharedOutOfTurn, ''),
    case_('EXEC.004 auto/manual loops share timeline/queue/order helpers', sharedTimeline, ''),
    case_('EXEC.005 manual turns emit the same action cards as auto', manualCardOk,
      `starts=${charStarts.length} ends=${charEnds.length}`),
    case_('EXEC.006 manual char turns advance turnIndex like auto', turnIndexOk, `turnIndex=${String(sim.rt(char).turnIndex)}`),
    case_('EXEC.007 auto/manual behavioral equivalence over HP/buffs/resources/AV/summons/damage/facts',
      mixedEqual, mixed.diff),
    case_('EXEC.008 equivalence scenario actually exercises immediate actions', hasImmediate, ''),
    case_('EXEC.009 equivalence scenario actually exercises out-of-turn Ultimates', hasOutOfTurnUlt, ''),
    case_('EXEC.010 equivalence scenario actually exercises follow-up attacks', hasFollowUp, ''),
    case_('EXEC.011 equivalence scenario actually exercises summons', hasSummon, ''),
    case_('EXEC.012 auto/manual equivalence across multi-wave transitions and Weakness Break',
      wavesPair.diff === '', wavesPair.diff),
    case_('EXEC.013 multi-wave equivalence scenario actually visits multiple waves and breaks',
      hasMultiWave && hasBreak, `waves=${hasMultiWave} break=${hasBreak}`),
    case_('EXEC.014 auto/manual equivalence under death, CC, delay and immediate actions',
      stressPair.diff === '', stressPair.diff),
    case_('EXEC.015 stress scenario exercises death, CC, action delay and immediate actions',
      hasDeath && hasControl && hasDelay && hasImmediateStress,
      `death=${hasDeath} cc=${hasControl} delay=${hasDelay} immediate=${hasImmediateStress}`),
  ]
}
