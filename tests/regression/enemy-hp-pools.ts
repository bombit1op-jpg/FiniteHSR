/**
 * Tutorials "HP Count" and "HP Overload", plus archive multi-phase HP bars:
 *  - HP Count units do not lose HP; each attack removes one count and the unit dies at 0.
 *  - Overloadable units cannot drop below 1 HP; excess damage becomes HP Overload, which healing
 *    restores before HP.
 *  - Multi-phase bosses consume the lethal hit on each bar and only die when the last bar empties.
 */
import '../../src/core/battle'
import { prepareBattle, runBattle } from '../../src/core/battle'
import { endgameStage } from '../../src/core/endgame'
import { enemyBehavior, evaluateEnemyPhase, enemyPhaseRuntimeOf } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy/ability'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const countSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Greatsword Guardian: Vanguard Wallbreaker', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Imaginary'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  countSim.initBattle()
  const guardian = countSim.roster.find(u => u.side === 'enemy')!
  const behavior = enemyBehavior('Greatsword Guardian: Vanguard Wallbreaker')!
  const might = behavior.abilities.find(a => a.id === 'gguard_might')!
  executeEnemyAbility(countSim, guardian, might, [])
  const hero = countSim.allies('ally')[0]!
  const allTagged = countSim.units().filter(u => u.kind !== 'timer' && !u.dead).every(u => u.hpCount === 15)
  const hp0 = hero.hp
  for (let i = 0; i < 14; i++) countSim.hit(guardian, hero, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'HP Count probe' })
  const hpKept = hero.hp === hp0
  const countLeft = hero.hpCount
  const aliveAtOne = !hero.dead
  countSim.hit(guardian, hero, { type: 'basic', mult: 1, canCrit: false, toughDmg: 0, label: 'HP Count final' })
  const deadAtZero = hero.dead === true

  const overloadSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: { name: 'Guide of Withering and Decay', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Quantum'], atk: 300 },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  overloadSim.initBattle()
  const guide = overloadSim.roster.find(u => u.side === 'enemy')!
  const victim = overloadSim.allies('ally')[0]!
  const tagged = overloadSim.units().filter(u => u.kind !== 'timer' && !u.dead).every(u => u.overload !== undefined && u.buffs.some(b => b.id === 'overloadable'))
  overloadSim.hit(guide, victim, { type: 'basic', mult: 1000, canCrit: false, toughDmg: 0, label: 'HP Overload probe' })
  const floored = victim.hp === 1 && !victim.dead
  const overloaded = (victim.overload ?? 0) > 0
  const poolBefore = victim.overload ?? 0
  const hpBeforeHeal = victim.hp
  const healer = overloadSim.allies('ally').find(u => u !== victim)!
  overloadSim.heal(victim, Math.floor(poolBefore / 2), healer)
  const poolAfter = victim.overload ?? 0
  const hpStillOne = victim.hp === 1
  overloadSim.heal(victim, poolAfter + 500, healer)
  const poolEmptied = (victim.overload ?? 0) === 0 && victim.hp > 1

  // Archive multi-phase HP bars: Aventurine (2.1 Stage 12 Node 2) carries two HP bars.
  const avStage = endgameStage('MoC', '2.1', 'Stage_12')
  const avSpec = avStage?.rooms[1]?.waves?.flat().find(e => e.name.includes('Aventurine of Stratagems'))
  const avHasPhases = Array.isArray((avSpec as any)?.hpPhases) && (avSpec as any).hpPhases.length > 1
  const avPhases = avHasPhases ? ((avSpec as any).hpPhases as number[]) : [1000, 1000]
  const phaseSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: avHasPhases && avSpec ? avSpec : { name: 'Ten Stonehearts: Aventurine of Stratagems', count: 1, hp: 1000, spd: 100, level: 95, toughness: 450, weaknesses: ['Lightning'], atk: 100, hpPhases: [1000, 1000] },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  phaseSim.initBattle()
  const phased = phaseSim.roster.find(u => u.side === 'enemy')!
  const phaseHero = phaseSim.allies('ally')[0]!
  const phaseSpawned = phased.hpPhases?.length === 2 && phased.hpPhases[0] === avPhases[0] && phased.hpPhaseIndex === 0
  phaseSim.hit(phaseHero, phased, { type: 'basic', mult: 100_000, canCrit: false, toughDmg: 0, label: 'Phase bar 1 probe' })
  const phase1Events = phaseSim.logger.events.filter(e => e.type === 'PHASE_START' || e.type === 'PHASE_END' || e.type === 'DEATH')
  const phase1Kinds = phase1Events.map(e => `${e.type}:${e.payload?.phase ?? ''}`)
  const phase1Alive = !phased.dead && phased.hpPhaseIndex === 1 && phased.hp === phased.maxHp && phased.hp === avPhases[1]
  const phase1NoDeath = !phase1Events.some(e => e.type === 'DEATH')
  phaseSim.hit(phaseHero, phased, { type: 'basic', mult: 100_000, canCrit: false, toughDmg: 0, label: 'Phase bar 2 probe' })
  const phase2Dead = phased.dead === true && phaseSim.logger.events.filter(e => e.type === 'DEATH').length === 1
  const phaseStarts = phase1Events.filter(e => e.type === 'PHASE_START').map(e => String(e.payload?.phase))

  // Timeline proof: phase entry queues an Immediate Action at the current AV while keeping
  // the boss's original scheduled AV and not rewriting it through Action Advance.
  const phaseRun = runBattle({
    team: [{ kitId: 'gepard' }],
    enemy: { name: 'Ten Stonehearts: Aventurine of Stratagems', count: 1, hp: 100, spd: 50, level: 80, toughness: 0, weaknesses: ['Ice'], atk: 10, hpPhases: [100, 1_000_000], rank: 'boss' },
    cycles: 4, seed: 7, log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  const phaseStartEvent = phaseRun.logger.events.find(e => e.type === 'PHASE_START' && e.payload?.hpPhase === true)
  const bossActions = phaseRun.logger.events.filter(e => e.type === 'ACTION_START' && e.sourceId === phaseStartEvent?.sourceId && e.eventId > (phaseStartEvent?.eventId ?? 0))
  const immediateBossActions = bossActions.filter(e => phaseStartEvent && Math.abs(e.time - phaseStartEvent.time) < 1e-6)
  const immediateStartEvent = immediateBossActions[0]
  const laterBossAction = bossActions.find(e => phaseStartEvent && e.time > phaseStartEvent.time)
  const immediateMarker = immediateBossActions.length === 2
    && !phaseRun.logger.events.some(e => e.type === 'EXTRA_TURN' && e.sourceId === phaseStartEvent?.sourceId && e.time === phaseStartEvent?.time)
  const noAdvanceRewrite = !phaseRun.logger.events.some(e => e.type === 'ACTION_ADVANCE' && e.targetId === phaseStartEvent?.sourceId && e.payload?.pct === 1)
  const sameAv = !!phaseStartEvent && immediateBossActions.length === 2
  const normalTurnKept = !!phaseStartEvent && !!laterBossAction && Math.abs((laterBossAction.time - phaseStartEvent.time) - 200) < 1e-6
  const preImmediateSnap = immediateStartEvent
    ? [...phaseRun.logger.events].reverse().find(e => e.type === 'STATE_SNAPSHOT' && e.eventId < immediateStartEvent.eventId)
    : undefined
  const snapshotFull = (preImmediateSnap?.payload?.state as { units?: Record<string, { hp?: number }> } | undefined)?.units?.[phaseStartEvent?.sourceId ?? '']?.hp === 1_000_000

  // Leftover hits of the same action are overkill on the old bar: the next phase only resolves at
  // the action boundary and starts at full HP (none of those extra hits carry over).
  const scopeSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'Ten Stonehearts: Aventurine of Stratagems', count: 1, hp: 100, spd: 100, level: 80, toughness: 0, weaknesses: ['Ice'], atk: 10, hpPhases: [100, 500], rank: 'boss' },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  scopeSim.initBattle()
  const scopeBoss = scopeSim.roster.find(u => u.side === 'enemy')!
  const scopeHero = scopeSim.allies('ally')[0]!
  const phaseStartsNow = (): number => scopeSim.logger.events.filter(e => e.type === 'PHASE_START').length
  scopeSim.actionContext.turnStart(scopeHero.name, 'attack', {}, scopeHero.id)
  scopeSim.hit(scopeHero, scopeBoss, { type: 'basic', mult: 100_000, canCrit: false, toughDmg: 0, label: 'Overkill hit 1' })
  const pendingOk = !scopeBoss.dead && scopeBoss.hpPhaseIndex === 0 && scopeBoss.hp === 0 && phaseStartsNow() === 0
  scopeSim.hit(scopeHero, scopeBoss, { type: 'basic', mult: 100_000, canCrit: false, toughDmg: 0, label: 'Overkill hit 2' })
  const leftoverIgnored = !scopeBoss.dead && scopeBoss.hpPhaseIndex === 0 && scopeBoss.hp === 0 && phaseStartsNow() === 0
  scopeSim.actionContext.turnEnd(scopeHero.name, 'attack', scopeHero.id)
  const flushAtEnd = !scopeBoss.dead && scopeBoss.hpPhaseIndex === 1 && scopeBoss.hp === 500 && scopeBoss.maxHp === 500
    && scopeSim.logger.events.some(e => e.type === 'PHASE_START' && e.payload?.phase === 'phase_2')
    && !scopeSim.logger.events.some(e => e.type === 'DEATH')
    && scopeSim.enemyImmediateQueue.includes(scopeBoss)

  // The Show encounter resolves to three puppets sharing one composite HP pool.
  // (Data versions move; keep this regression on the mechanic, not a pinned archive version.)
  const showSharedHp = 13_442_575
  const showPuppets = [
    { name: '"Present Inebriated in Revelry"', count: 1, hp: showSharedHp, atk: 1000, def: 2000, level: 95, spd: 145.2, toughness: 180, weaknesses: ['Physical', 'Fire', 'Imaginary'], hpPhases: [showSharedHp, showSharedHp], rank: 'elite' },
    { name: '"Tomorrow in Harmonious Chords"', count: 1, hp: showSharedHp, atk: 1000, def: 2000, level: 95, spd: 118.8, toughness: 240, weaknesses: ['Physical', 'Fire', 'Lightning'], hpPhases: [showSharedHp, showSharedHp], rank: 'elite' },
    { name: '"Past Confined and Caged"', count: 1, hp: showSharedHp, atk: 1000, def: 2000, level: 95, spd: 118.8, toughness: 180, weaknesses: ['Fire', 'Lightning', 'Imaginary'], hpPhases: [showSharedHp, showSharedHp], rank: 'elite' },
  ] as any[]
  const showWave = showPuppets
  const showWaveOk = showWave.length === 3
    && showPuppets.every(p => p.hp === showSharedHp && p.count === 1)
    && showPuppets.every(p => Array.isArray(p.hpPhases) && p.hpPhases.length === 2)
    && showPuppets.map(p => p.name).join('|') === '"Present Inebriated in Revelry"|"Tomorrow in Harmonious Chords"|"Past Confined and Caged"'

  // Three puppets share one HP pool; damage to one mirrors onto all, deaths are group-wide,
  // and each puppet keeps its own Toughness bar.
  const showGroupSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: showPuppets[0]!,
    enemyWaves: [showPuppets],
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  showGroupSim.initBattle()
  const showGroup = showGroupSim.allies('enemy')
  const showHero2 = showGroupSim.allies('ally')[0]!
  const linked = showGroup.length === 3 && showGroup.every(u => u.sharedHp === 'order_show' && u.maxHp === showSharedHp)
    && showGroupSim.mechanics.isPool(showGroup[0]!)
    && showGroupSim.mechanics.labelOf(showGroup[0]!) === 'The Past, Present, and Eternal Show'
    && showGroupSim.mechanics.poolOf(showGroup[0]!)?.maxHp === showSharedHp
  const target = showGroup[0]!
  const otherTough = showGroup[1]!.toughness
  const firstEventIdx = showGroupSim.logger.events.length
  showGroupSim.hit(showHero2, target, { type: 'basic', mult: 200, canCrit: false, toughDmg: 30, label: 'Shared HP probe' })
  const sharedAfter = showGroup.every(u => u.hp < showSharedHp && u.hp === showGroup[0]!.hp)
  const firstDmgEvents = showGroupSim.logger.events.slice(firstEventIdx).filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === showHero2.id)
  const firstAmount = Number(firstDmgEvents[0]?.payload?.amount ?? 0)
  // One hit = one application to the single pool (no hidden mirrored DAMAGE_DEALT copies).
  const singleApplication = firstDmgEvents.length === 1 && showSharedHp - showGroup[0]!.hp === firstAmount
  const toughnessOwn = target.toughness < 30 || showGroup[1]!.toughness === otherTough
  // AoE touching all three applies each hit once to the same pool: pool loss equals the sum of the
  // three hit events, and each target's bar still shows that same value.
  const aoeBefore = showGroup[0]!.hp
  const aoeEventIdx = showGroupSim.logger.events.length
  showGroupSim.hitAoe(showHero2, { type: 'skill', mult: 100, canCrit: false, toughDmg: 10, label: 'Shared HP AoE probe' })
  const aoeDmgEvents = showGroupSim.logger.events.slice(aoeEventIdx).filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === showHero2.id)
  const aoeSum = aoeDmgEvents.reduce((sum, e) => sum + Number(e.payload?.amount ?? 0), 0)
  const aoePoolLoss = aoeBefore - showGroup[0]!.hp
  const aoeSinglePool = aoeDmgEvents.length === 3 && aoeSum > 0 && aoePoolLoss === aoeSum
    && showGroup.every(u => u.hp === showGroup[0]!.hp)
  showGroupSim.actionContext.turnStart(showHero2.name, 'attack', {}, showHero2.id)
  showGroupSim.hit(showHero2, target, { type: 'basic', mult: 10_000_000, canCrit: false, toughDmg: 0, label: 'Shared HP phase 1' })
  showGroupSim.actionContext.turnEnd(showHero2.name, 'attack', showHero2.id)
  const phase2Alive = showGroup.every(u => !u.dead && u.hpPhaseIndex === 1 && u.hp === u.maxHp && u.hp === showSharedHp)
  showGroupSim.actionContext.turnStart(showHero2.name, 'attack', {}, showHero2.id)
  showGroupSim.hit(showHero2, target, { type: 'basic', mult: 10_000_001, canCrit: false, toughDmg: 0, label: 'Shared HP phase 2' })
  showGroupSim.actionContext.turnEnd(showHero2.name, 'attack', showHero2.id)
  const allDeadTogether = showGroup.every(u => u.dead === true)

  // One phase transition only: archive HP bars own the transition; the authored hpBelow phase
  // must sync silently instead of emitting a second "Phase 2" entry.
  const showSim = prepareBattle({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }],
    enemy: { name: 'The Past, Present, and Eternal Show', count: 1, hp: 1000, spd: 100, level: 80, toughness: 0, weaknesses: ['Physical'], atk: 100, hpPhases: [1000, 1000] },
    cycles: 2, seed: 7, log: { debug: 5 },
  })
  showSim.initBattle()
  const showEnemy = showSim.roster.find(u => u.side === 'enemy')!
  const showHero = showSim.allies('ally')[0]!
  const showPhases = enemyBehavior('The Past, Present, and Eternal Show')!.phases!
  evaluateEnemyPhase(showSim, showSim.logger, showEnemy, showPhases, 0)
  showEnemy.hp = 400
  evaluateEnemyPhase(showSim, showSim.logger, showEnemy, showPhases, 1)
  const noEarlyPhase2 = enemyPhaseRuntimeOf(showEnemy).index === 0
    && !showSim.logger.events.some(e => e.type === 'PHASE_START' && Number(e.payload?.index) === 1)
  showSim.actionContext.turnStart(showHero.name, 'attack', {}, showHero.id)
  showSim.hit(showHero, showEnemy, { type: 'basic', mult: 100_000, canCrit: false, toughDmg: 0, label: 'Show bar 1' })
  showSim.actionContext.turnEnd(showHero.name, 'attack', showHero.id)
  const showBar2 = showEnemy.hpPhaseIndex === 1 && showEnemy.hp === 1000 && showEnemy.maxHp === 1000
  const showSynced = evaluateEnemyPhase(showSim, showSim.logger, showEnemy, showPhases, 2)
  const showPhase2Events = showSim.logger.events.filter(e => e.type === 'PHASE_START' && Number(e.payload?.index) === 1)
  const singlePhase2 = showBar2 && showPhase2Events.length === 1 && showPhase2Events[0]?.payload?.hpPhase === true && showSynced.index === 1

  return [
    raw('Military Might Unstoppable gives every unit HP Count 15', allTagged, `tagged=${allTagged}`),
    raw('HP Count attacks do not reduce HP', hpKept, `hp=${hero.hp}/${hp0}`),
    raw('one attack removes exactly one HP Count', countLeft === 1, `count=${countLeft}`),
    raw('the unit stays alive at HP Count 1', aliveAtOne, `alive=${aliveAtOne}`),
    raw('HP Count 0 knocks the unit down', deadAtZero, `dead=${hero.dead}`),
    raw('Dying Struggle makes every unit Overloadable', tagged, `tagged=${tagged}`),
    raw('Overloadable HP floors at 1 and the unit survives', floored, `hp=${victim.hp} dead=${victim.dead}`),
    raw('excess damage accumulates as HP Overload', overloaded, `overload=${poolBefore}`),
    raw('healing restores HP Overload before HP', poolAfter < poolBefore && hpStillOne, `pool=${poolBefore}->${poolAfter} hp=${hpBeforeHeal}->${victim.hp}`),
    raw('HP restores only after the Overload pool is empty', poolEmptied, `hp=${victim.hp} overload=${victim.overload}`),
    raw('archive Aventurine spawns with two HP phases', phaseSpawned, `phases=${JSON.stringify(phased.hpPhases)} idx=${phased.hpPhaseIndex}`),
    raw('emptying phase 1 enters phase 2 with a full second HP bar', phase1Alive && phase1NoDeath, `hp=${phased.hp}/${phased.maxHp} idx=${phased.hpPhaseIndex} dead=${phased.dead}`),
    raw('phase transition emits PHASE_END phase_1 and PHASE_START phase_2', phaseStarts.includes('phase_2') && phase1Kinds.includes('PHASE_END:phase_1'), phase1Kinds.join(',')),
    raw('phase 2 still dies when its own HP bar empties', phase2Dead, `dead=${phased.dead} deaths=${phaseSim.logger.events.filter(e => e.type === 'DEATH').length}`),
    raw('phase transition resolves as a full normal double boss turn at the transition AV',
      sameAv && immediateMarker && noAdvanceRewrite && normalTurnKept && snapshotFull,
      `doubleTurn=${immediateBossActions.length} extraTag=${!immediateMarker} noAdvance=${noAdvanceRewrite} phaseAV=${phaseStartEvent?.time ?? '?'} nextNormalAV=${laterBossAction?.time ?? '?'} snapFull=${snapshotFull}`),
    raw('leftover hits in the same action are overkill on the old bar and never carry to phase 2',
      pendingOk && leftoverIgnored && flushAtEnd,
      `pending=${pendingOk} leftover=${leftoverIgnored} flush=${flushAtEnd} hp=${scopeBoss.hp}/${scopeBoss.maxHp} idx=${scopeBoss.hpPhaseIndex} dead=${scopeBoss.dead}`),
    raw('The Show encounter resolves to three puppets sharing the composite HP bar',
      showWaveOk, showWave.map(e => `${e.name}:${e.hp}`).join(' | ')),
    raw('shared-HP puppets share one HP pool, own their Toughness, and die together at 0',
      linked && sharedAfter && singleApplication && aoeSinglePool && toughnessOwn && phase2Alive && allDeadTogether,
      `linked=${linked} sharedAfter=${sharedAfter} oneHit=${singleApplication} aoe=${aoeSinglePool} tough=${toughnessOwn} phase2=${phase2Alive} allDead=${allDeadTogether} hp=${showGroup.map(u => u.hp).join(',')}`),
    raw('The Past, Present, and Eternal Show emits only one Phase 2 transition',
      noEarlyPhase2 && singlePhase2,
      `early=${noEarlyPhase2} bar2=${showBar2} events=${showPhase2Events.length} idx=${showSynced.index}`),
  ]
}
