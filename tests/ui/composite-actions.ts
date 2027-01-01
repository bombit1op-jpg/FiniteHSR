/**
 * Composite actions are one card with expandable internal stages:
 *  - Silver Wolf LV.999 Enhanced Basic: 3 bounce sets / 3 Top Loot Boxes / Final Hit;
 *  - Netherwing turn: 4 Breath presses + Wings Sweep;
 *  - Cyrene Ultimate: its cast + Demiurge + ally Ultimates (one action);
 *  - Aeon ★ Aha Skill: effect + Follow-Up ATK;
 *  - Hyacine + immediate Little Ica action.
 */
import { prepareBattle, runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '@/entities/combat-log'
import { mob, raw } from '../_helpers/battle'
import type { Case } from '../suites'

const stageSummary = (a: any) => (a.stages ?? []).map((s: any) => `${s.label}:${s.attacks.reduce((n: number, x: any) => n + x.hits.length, 0)}`).join('|')

export default (): Case[] => {
  // --- SW999 Enhanced Basic ---------------------------------------------------------------
  const swSim = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats: { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }, eidolon: 0, skillPriority: 2 }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 6, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  swSim.initBattle()
  const sw = swSim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  swSim.rt(sw).swGod = true
  swSim.rt(sw).swEb = 1
  swSim.rt(sw).swLoot = 0
  swSim.actionContext.turnStart(sw.name, 'basic', {}, sw.id)
  swSim.kits.get('silver_wolf_lv999')!.perform!(swSim, sw, { kind: 'basic' }, swSim.rt(sw))
  swSim.actionContext.turnEnd(sw.name, 'basic', sw.id)
  const swActs = aggregateCombatActions(swSim.logger.events, swSim, collectSnapshots(swSim.logger))
  const swAct = swActs.find(a => a.stages?.length)
  const swStages = (swAct?.stages ?? []).map(s => ({ label: s.label, hits: s.attacks.reduce((n, a) => n + a.hits.length, 0) }))
  const swOk = swStages.length === 7 &&
    swAct?.abilityName === 'Bonus Stage: aWolf Instant' &&
    swStages.map(s => s.label).join('|') === [
      'Bonus Stage: aWolf Instant', 'Top Loot Box',
      'Bonus Stage: aWolf Instant', 'Top Loot Box',
      'Bonus Stage: aWolf Instant', 'Top Loot Box',
      'aWolf Instant: Final Hit',
    ].join('|') &&
    swStages.map(s => s.hits).join(',') === '34,1,34,1,32,1,1'

  // --- Netherwing turn --------------------------------------------------------------------
  const cas = prepareBattle({
    team: [{ kitId: 'castorice', stats: { hp: 60000, atk: 1500, def: 1200, spd: 130, critRate: 0 }, traces: false, skillPriority: 0 }],
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 1000, weaknesses: ['Quantum', 'Ice'] }),
    cycles: 2, seed: 7, log: { debug: 7, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  cas.initBattle()
  const cast = cas.roster.find(u => u.kitId === 'castorice')!
  ;(cas.rt(cast) as { newbud?: number }).newbud = 34000
  cas.kits.get('castorice')!.perform!(cas, cast, { kind: 'ult' } as never, cas.rt(cast))
  cas.takeTurn(cas.find(`nw_${cast.id}`)!)
  const nwActs = aggregateCombatActions(cas.logger.events, cas, collectSnapshots(cas.logger))
  const nwParents = nwActs.filter(a => a.sourceName.startsWith('Netherwing: Pollux') && a.stages?.length)
  const nwAct = nwParents[0]
  const nwOk = nwParents.length === 1 &&
    (nwAct?.stages ?? []).map(s => s.label).join('|') === [
      'Breath Scorches', 'Breath Scorches', 'Breath Scorches', 'Breath Scorches', 'Wings Sweep the Ruins',
    ].join('|') &&
    (nwAct?.stages ?? []).map(s => s.attacks.reduce((n, a) => n + a.hits.length, 0)).join(',') === '20,20,20,20,6' &&
    !nwActs.some(a => a.parentActionId && a.sourceName.startsWith('Netherwing: Pollux'))

  // E2 Castorice: 2 extra Ardent Will presses -> 6 Breath stages + Wings = 7 stages.
  const cas2 = prepareBattle({
    team: [{ kitId: 'castorice', stats: { hp: 60000, atk: 1500, def: 1200, spd: 130, critRate: 0 }, traces: false, skillPriority: 0, eidolon: 2 }],
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 1000, weaknesses: ['Quantum', 'Ice'] }),
    cycles: 2, seed: 7, log: { debug: 7, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  cas2.initBattle()
  const cast2 = cas2.roster.find(u => u.kitId === 'castorice')!
  ;(cas2.rt(cast2) as { newbud?: number }).newbud = 34000
  cas2.kits.get('castorice')!.perform!(cas2, cast2, { kind: 'ult' } as never, cas2.rt(cast2))
  cas2.takeTurn(cas2.find(`nw_${cast2.id}`)!)
  const nw2 = aggregateCombatActions(cas2.logger.events, cas2, collectSnapshots(cas2.logger))
    .find(a => a.sourceName.startsWith('Netherwing') && a.stages?.length)
  const nw2Stages = nw2?.stages ?? []
  const nw2Ok = nw2Stages.length === 7 &&
    nw2Stages.filter(s => s.label === 'Breath Scorches').length === 6 &&
    nw2Stages[nw2Stages.length - 1]?.label === 'Wings Sweep the Ruins'

  // Two separate Netherwing summons in one battle must yield two separate Breath cards, not
  // one card with all later turns' Breath stages folded into the first (same nw_<owner> id).
  ;(cas2.rt(cast2) as { newbud?: number }).newbud = 34000
  cas2.kits.get('castorice')!.perform!(cas2, cast2, { kind: 'ult' } as never, cas2.rt(cast2))
  const nwB = cas2.find(`nw_${cast2.id}`)
  if (nwB) cas2.takeTurn(nwB)
  const nw2All = aggregateCombatActions(cas2.logger.events, cas2, collectSnapshots(cas2.logger))
  const nwBreathCards = nw2All.filter(a => a.sourceName.startsWith('Netherwing') &&
    a.abilityName === 'Breath Scorches' && (a.stages?.length ?? 0) > 0)
  const nwMultiOk = nwBreathCards.length === 2 &&
    nwBreathCards.every(a => a.stages!.length === 7 && a.totalDamage > 0) &&
    nwBreathCards[0]!.totalDamage > 0 && nwBreathCards[1]!.totalDamage > 0

  // --- Cyrene Ultimate --------------------------------------------------------------------
  const cy = runBattle({
    team: ['cyrene', 'anaxa', 'cerydra', 'danhengperman'].map(kitId => ({ kitId, energyStartFrac: 1 })),
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 0, weaknesses: ['Ice', 'Wind'] }),
    cycles: 1, seed: 7, log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  const cyActs = aggregateCombatActions(cy.logger.events, cy, collectSnapshots(cy.logger))
  const cyUlt = cyActs.find(a => a.sourceName === 'Cyrene' && a.abilityName.includes('Verse') && a.stages?.length && (a.stages ?? []).some(s => s.sourceName === 'Demiurge'))
  const cyStageNames = (cyUlt?.stages ?? []).map(s => `${s.sourceName}:${s.label}`)
  const cyAllyUlts = cyActs.filter(a => a.category === 'ultimate' && a.parentActionId === cyUlt?.combatActionId &&
    (a.sourceName === 'Anaxa' || a.sourceName === 'Cerydra' || a.sourceName === 'Dan Heng • Permansor Terrae'))
  const cyOk = !!cyUlt &&
    cyStageNames.join('|') === [
      'Cyrene:Verse ◦ Vow ∞',
      'Demiurge:This Ode: Ode to Reason',
    ].join('|') &&
    cyAllyUlts.length === 3 &&
    !(cyUlt?.stages ?? []).some(s => s.sourceName === 'Anaxa' || s.sourceName === 'Cerydra')

  // --- Aeon ★ Aha Skill -------------------------------------------------------------------
  const aha = runBattle({
    team: [{ kitId: 'aeon_aha', traces: false }, { kitId: 'sparxie', traces: false }],
    enemy: mob({ hp: 6_000_000, count: 2, toughness: 300, weaknesses: ['Quantum', 'Fire'] }),
    cycles: 1, seed: 7, log: { debug: 7, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  const ahaActs = aggregateCombatActions(aha.logger.events, aha, collectSnapshots(aha.logger))
  const em = ahaActs.filter(a => a.sourceName === 'Aeon ★ Aha' && a.abilityName === 'This Emanator Was Certified by Aha™')
  const ahaOk = em.length === 1 && (em[0]?.stages ?? []).length === 2 &&
    (em[0]?.stages ?? [])[0]?.attacks.length === 0 &&
    ((em[0]?.stages ?? [])[1]?.attacks.reduce((n, a) => n + a.hits.length, 0) ?? 0) > 0

  // --- Hyacine + Little Ica ---------------------------------------------------------------
  const hy = runBattle({
    team: [{ kitId: 'hyacine', traces: false }, { kitId: 'gepard', traces: false }],
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 100, weaknesses: ['Wind', 'Ice'] }),
    cycles: 2, seed: 7, log: { debug: 7, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  const hyActs = aggregateCombatActions(hy.logger.events, hy, collectSnapshots(hy.logger))
  const hyUlt = hyActs.find(a => a.sourceName === 'Hyacine' && a.category === 'ultimate' && a.stages?.length)
  const hyIcaStage = hyUlt?.stages?.find(s => s.sourceName === 'Little Ica')
  const hyOk = !!hyUlt && !!hyIcaStage && hyIcaStage.label === 'Rainclouds, Time to Go!' &&
    !hyActs.some(a => a.sourceName === 'Little Ica' && a.parentActionId)

  // Hyacine uses a Basic ATK and Little Ica follows with Rainclouds: still TWO attacks,
  // shown as two stages inside the Hyacine action card.
  const hyBasicSim = prepareBattle({
    team: [
      { kitId: 'hyacine', stats: { hp: 60000, atk: 1500, def: 1200, spd: 130, critRate: 0 }, traces: false, skillPriority: 0, energyStartFrac: 1 },
      { kitId: 'gepard', stats: { hp: 60000, atk: 1500, def: 1200, spd: 100 }, traces: false },
    ],
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 300, weaknesses: ['Wind', 'Ice'] }),
    cycles: 2, seed: 7, log: { debug: 7, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  hyBasicSim.initBattle()
  const hyUnit = hyBasicSim.roster.find(u => u.kitId === 'hyacine')!
  hyBasicSim.takeTurn(hyUnit) // Ult: After Rain + Little Ica + heal tally
  hyBasicSim.takeTurn(hyUnit) // Basic + immediate Little Ica Rainclouds
  const hyBasicActs = aggregateCombatActions(hyBasicSim.logger.events, hyBasicSim, collectSnapshots(hyBasicSim.logger))
  const hyBasicCard = hyBasicActs.find(a => a.sourceName === 'Hyacine' && a.category === 'attack' && a.stages?.length)
  const hyBasicStages = hyBasicCard?.stages ?? []
  const hyBasicOk = !!hyBasicCard &&
    hyBasicCard.attacks.length === 2 &&
    hyBasicStages.length === 2 &&
    hyBasicStages[0]?.sourceName === 'Hyacine' &&
    hyBasicStages[1]?.sourceName === 'Little Ica' &&
    (hyBasicStages[0]?.attacks.reduce((n, a) => n + a.hits.length, 0) ?? 0) > 0 &&
    (hyBasicStages[1]?.attacks.reduce((n, a) => n + a.hits.length, 0) ?? 0) > 0 &&
    hyBasicStages[1]?.label === 'Rainclouds, Time to Go!'

  // --- Soulscorch Edict cast + forced enemy turns + Counter record ------------------------
  const scSim = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }],
    enemy: mob({ name: 'C70 CounterSplit', count: 3, hp: 50_000_000, spd: 90, toughness: 300, weaknesses: ['Physical'], atk: 0 }),
    cycles: 1, seed: 7, log: { debug: 7, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  scSim.initBattle()
  const scPh = scSim.roster.find(u => u.kitId === 'phainon')!
  const scKit = scSim.kits.get('phainon')!
  scSim.rt(scPh).coreflame = 12
  scKit.perform(scSim, scPh, { kind: 'ult' }, scSim.rt(scPh))
  const scKh = scSim.find(`kh_${scPh.id}`)!
  scSim.rt(scPh).scourge = 0
  scSim.rt(scPh).extraLeft = 7 // call takeTurn: decrements to 6 -> Calamity: Soulscorch Edict
  scSim.takeTurn(scKh)
  const scActs = aggregateCombatActions(scSim.logger.events, scSim, collectSnapshots(scSim.logger))
  const scEdict = scActs.filter(a => a.abilityName === 'Calamity: Soulscorch Edict' && a.sourceName === 'Khaslana')
  const scCast = scEdict.find(a => a.category === 'extraTurn')
  const scCounter = scEdict.find(a => a.tags.includes('counter'))
  const scCastIdx = scCast ? scActs.indexOf(scCast) : -1
  const scCounterIdx = scCounter ? scActs.indexOf(scCounter) : -1
  const scEnemyIdxs = scActs.map((a, i) => a.sourceName.startsWith('C70 CounterSplit') ? i : -1).filter(i => i >= 0)
  const scOk = scEdict.length === 2 && !!scCast && !!scCounter
    && scCast.attacks.length === 0 && scCast.totalDamage === 0
    && scCounter.attacks.length > 0 && scCounter.totalDamage > 0
    && scCounter.tags.includes('attack') && scCounter.tags.includes('counter')
    && scEnemyIdxs.length === 3
    && scCastIdx < scEnemyIdxs[0]! && scEnemyIdxs[scEnemyIdxs.length - 1]! < scCounterIdx

  // --- Elite/boss double action: two separate cards in the combat log ----------------------
  const runDouble = (rank: 'elite' | 'boss' | 'mob') => {
    const sim = runBattle({
      team: [{ kitId: 'seele', stats: { hp: 100000, atk: 1000, def: 800, spd: 100 } }],
      enemy: { name: 'Probe Dummy', rank, count: 1, hp: 50_000_000, spd: 110, level: 80, toughness: 30, weaknesses: ['Quantum'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
    })
    return aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
      .filter(a => a.sourceName === 'Probe Dummy')
  }
  const eliteCards = runDouble('elite')
  const bossCards = runDouble('boss')
  const mobCards = runDouble('mob')
  const doubleOk = eliteCards.length === 2 && bossCards.length === 2 && mobCards.length === 1 &&
    [...eliteCards, ...bossCards].every(a => a.stages === undefined && a.attacks.length > 0) &&
    new Set(eliteCards.map(a => a.combatActionId)).size === 2

  return [
    raw('elite/boss double action renders as two separate action cards (mob = one)', doubleOk,
      `elite=${eliteCards.length} boss=${bossCards.length} mob=${mobCards.length}`),
    raw('Soulscorch Edict cast and Counter are two records of the same skill, enemies between; Counter tagged', scOk,
      scActs.map((a, i) => `${i}:${a.sourceName}:${a.abilityName}:${a.tags.join('/')}:${a.totalDamage}`).join(' | ')),
    raw('SW999 Enhanced Basic is one action with 7 stages (bounces/box/final)', swOk, stageSummary(swAct)),
    raw('Netherwing turn folds 4 Breath presses + Wings Sweep into 5 stages', nwOk, nwParents.map(stageSummary).join(' || ')),
    raw('Netherwing E2 (2 extra Ardent Will presses) yields 6 Breath stages + Wings', nw2Ok, nw2Stages.map(s => s.label).join(' | ')),
    raw('Two Netherwing summons produce two separate Breath cards with their own damage', nwMultiOk,
      nwBreathCards.map(a => `${a.stages?.length}st/${a.totalDamage}`).join(' | ')),
    raw('Cyrene Ultimate folds only own cast + Demiurge Ode; ally Ultimates stay separate', cyOk, `${cyStageNames.join(' | ')} || allyUlts=${cyAllyUlts.length}`),
    raw('Aeon Aha Skill combines effect + Follow-Up ATK into 2 stages', ahaOk, em.map(stageSummary).join(' || ')),
    raw('Hyacine folds immediate Little Ica action into her card', hyOk, hyUlt ? stageSummary(hyUlt) : 'missing'),
    raw('Hyacine Basic + Little Ica remain 2 separate attacks inside 2 stages', hyBasicOk,
      hyBasicCard ? `attacks=${hyBasicCard.attacks.length} stages=${stageSummary(hyBasicCard)}` : 'missing'),
  ]
}
