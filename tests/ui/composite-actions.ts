/**
 * Composite actions are one card with expandable internal stages:
 *  - Silver Wolf LV.999 Enhanced Basic: 3 bounce sets / 3 Top Loot Boxes / Final Hit;
 *  - Netherwing turn: 4 Breath presses + Wings Sweep;
 *  - Cyrene Ultimate: its cast + Demiurge + ally Ultimates (one action);
 *  - Aeon ★ Aha Skill: effect + Follow-Up ATK;
 *  - Hyacine + immediate Little Ica action.
 */
import { prepareBattle, runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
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
  swSim.logger.turnStart(sw.name, 'basic', {}, sw.id)
  swSim.kits.get('silver_wolf_lv999')!.perform!(swSim, sw, { kind: 'basic' }, swSim.rt(sw))
  swSim.logger.turnEnd(sw.name, 'basic', sw.id)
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

  // --- Cyrene Ultimate --------------------------------------------------------------------
  const cy = runBattle({
    team: ['cyrene', 'anaxa', 'cerydra', 'danhengperman'].map(kitId => ({ kitId, energyStartFrac: 1 })),
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 0, weaknesses: ['Ice', 'Wind'] }),
    cycles: 1, seed: 7, log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  const cyActs = aggregateCombatActions(cy.logger.events, cy, collectSnapshots(cy.logger))
  const cyUlt = cyActs.find(a => a.sourceName === 'Cyrene' && a.abilityName.includes('Verse') && a.stages?.length && (a.stages ?? []).some(s => s.sourceName === 'Anaxa'))
  const cyStageNames = (cyUlt?.stages ?? []).map(s => `${s.sourceName}:${s.label}`)
  const cyOk = !!cyUlt &&
    cyStageNames.join('|') === [
      'Cyrene:Verse ◦ Vow ∞',
      'Demiurge:This Ode: Ode to Law',
      'Anaxa:Sprouting Life Sculpts Earth',
      'Cerydra:Scholar\'s Mate',
      'Dan Heng • Permansor Terrae:A Dragon\'s Zenith Knows No Rue',
    ].join('|') &&
    !cyActs.some(a => a.parentActionId === cyUlt.combatActionId)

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

  return [
    raw('SW999 Enhanced Basic is one action with 7 stages (bounces/box/final)', swOk, stageSummary(swAct)),
    raw('Netherwing turn folds 4 Breath presses + Wings Sweep into 5 stages', nwOk, nwParents.map(stageSummary).join(' || ')),
    raw('Cyrene Ultimate folds Demiurge + ally Ultimates into ordered stages', cyOk, cyStageNames.join(' | ')),
    raw('Aeon Aha Skill combines effect + Follow-Up ATK into 2 stages', ahaOk, em.map(stageSummary).join(' || ')),
    raw('Hyacine folds immediate Little Ica action into her card', hyOk, hyUlt ? stageSummary(hyUlt) : 'missing'),
  ]
}
