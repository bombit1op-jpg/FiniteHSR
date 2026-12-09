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
  const ult = ults.find(a => a.totalDamage > 0 || a.attacks.length > 0) ?? ults[0]
  const separate = actions.find(a => a.sourceName === 'Demiurge' && !!a.parentActionId)
  const demiHitCount = ult?.attacks.filter(a => a.sourceName === 'Demiurge' || /Lo, Hope/i.test(a.abilityName)).flatMap(a => a.hits).length ?? 0
  return [
    raw('Cyrene ult absorbs the Demiurge extra action', !!ult && !separate, `ult=${!!ult} separate=${!!separate}`),
    raw('Cyrene ult keeps Demiurge damage/hits', demiHitCount > 0 || (ult?.totalDamage ?? 0) > 0, `hits=${demiHitCount} dmg=${ult?.totalDamage ?? 0}`),
    raw('Cyrene ult is not tagged as an extra turn', !!ult && !ult.tags.includes('extraTurn'), ult?.tags.join(',') ?? 'missing'),
  ]
}
