/**
 * Trailblazer (Elation) Ultimate triggers an ally Elation Skill. They are two actions:
 * the Ultimate card and a separate `elationSkill` card linked by parentActionId.
 */
import { runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { mob } from '../_helpers/battle'
import { raw } from '../_helpers/battle'

export default () => {
  const sim = runBattle({
    team: ['trailblazer_elation', 'sparxie', 'yao_guang', 'pearl'].map(kitId => ({ kitId, energyStartFrac: 1 })),
    enemy: mob({ hp: 5_000_000, count: 3, toughness: 120, weaknesses: ['Fire', 'Physical', 'Lightning'], atk: 1 }),
    cycles: 4, seed: 7,
    log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END', 'DAMAGE_DEALT'] },
  })
  const acts = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const ult = acts.find(a => a.abilityName.includes('May the Trailblaze Fly You Starward'))
  const skill = acts.find(a => a.tags.includes('elationSkill'))
  return [
    raw('TB Elation Ultimate and Elation Skill are separate cards', !!ult && !!skill && ult.combatActionId !== skill.combatActionId, `ult=${ult?.combatActionId} skill=${skill?.combatActionId}`),
    raw('Elation Skill is linked to the triggering Ultimate', !!ult && skill?.parentActionId === ult.combatActionId, `parent=${skill?.parentActionId} ult=${ult?.combatActionId}`),
    raw('Elation Skill has its own tag, not extraTurn', !!skill && skill.tags.includes('elationSkill') && !skill.tags.includes('extraTurn'), skill?.tags.join(',') ?? 'missing'),
  ]
}
