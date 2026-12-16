/**
 * Cyrene's Ultimate + Demiurge's immediate extra turn are ONE displayed action.
 * Aggregation must keep the Demiurge hits on the Cyrene Ultimate card, not emit a
 * second card at the same AV, and must not turn the Ultimate into an extraTurn tag.
 */
import { runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { mob } from '../_helpers/battle'
import { raw } from '../_helpers/battle'

export default () => {
  const sim = runBattle({
    team: ['cyrene', 'anaxa', 'cerydra', 'danhengperman'].map(kitId => ({ kitId, energyStartFrac: 1 })),
    enemy: mob({ hp: 20_000_000, count: 2, toughness: 0, weaknesses: ['Ice', 'Wind'] }),
    cycles: 2, seed: 7,
    log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END'] },
  })
  const actions = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const ults = actions.filter(a => a.sourceName === 'Cyrene' && a.abilityName.includes('Verse'))
  const ult = ults.find(a => a.stages?.length) ?? ults[0]
  const separate = actions.find(a => a.sourceName === 'Demiurge' && !!a.parentActionId)
  const demiStages = (ult?.stages ?? []).filter(s => s.sourceName === 'Demiurge' || /This Ode|Lo, Hope Takes Flight/.test(s.label))
  const allyUltsSeparate = actions.filter(a => a.category === 'ultimate' && a.parentActionId === ult?.combatActionId && a.sourceName !== 'Cyrene' && a.sourceName !== 'Demiurge')
  return [
    raw('Cyrene ult absorbs every Demiurge Ode application as stages', !!ult && !separate && demiStages.length > 0, `ult=${!!ult} separate=${!!separate} stages=${demiStages.length}`),
    raw('Cyrene ult keeps its own cast stage', (ult?.stages ?? []).some(s => s.sourceName === 'Cyrene'), (ult?.stages ?? []).map(s => s.sourceName).join(',')),
    raw('Ally Ultimates stay separate (not folded into the Cyrene card)', allyUltsSeparate.length > 0 && !(ult?.stages ?? []).some(s => s.sourceName === 'Anaxa' || s.sourceName === 'Cerydra'), `separate=${allyUltsSeparate.length}`),
    raw('Cyrene ult is not tagged as an extra turn', !!ult && !ult.tags.includes('extraTurn'), ult?.tags.join(',') ?? 'missing'),
  ]
}
