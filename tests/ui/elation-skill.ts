/**
 * Trailblazer (Elation) Ultimate triggers an ally Elation Skill. They are two actions:
 * the Ultimate card and a separate `elationSkill` card linked by parentActionId.
 */
import { runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { formatCombatLogText, vitalLabelsForSnapshot } from '../../src/ui/simulationPanel'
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
  const fixedAha = acts.find(a => a.abilityName === 'Aha Instant' && a.events.some(e => e.payload.fixed === 20))
  const fixedStart = fixedAha?.events.find(e => e.type === 'ACTION_START' && String(e.payload.action ?? e.payload.actionKind) === 'aha_instant')
  const ahaCopy = fixedAha ? formatCombatLogText([fixedAha], sim) : ''
  const ahaLabels = vitalLabelsForSnapshot({ kind: 'aha' })
  return [
    raw('TB Elation Ultimate and Elation Skill are separate cards', !!ult && !!skill && ult.combatActionId !== skill.combatActionId, `ult=${ult?.combatActionId} skill=${skill?.combatActionId}`),
    raw('Elation Skill is linked to the triggering Ultimate', !!ult && skill?.parentActionId === ult.combatActionId, `parent=${skill?.parentActionId} ult=${ult?.combatActionId}`),
    raw('Elation Skill has its own tag, not extraTurn', !!skill && skill.tags.includes('elationSkill') && !skill.tags.includes('extraTurn'), skill?.tags.join(',') ?? 'missing'),
    raw('Yao extra Aha Instant is tagged as an extra turn', !!fixedAha && fixedAha.category === 'extraTurn' && fixedAha.tags.includes('extraTurn'),
      `category=${fixedAha?.category} tags=${fixedAha?.tags.join(',')}`),
    raw('Fixed Aha Instant keeps the taken Punchline pool in its action payload', Number(fixedStart?.payload.punchline) === 20 && Number(fixedStart?.payload.fixed) === 20,
      `punchline=${String(fixedStart?.payload.punchline)} fixed=${String(fixedStart?.payload.fixed)}`),
    raw('Aha card has no HP/Energy bars', !ahaLabels.includes('HP') && !ahaLabels.includes('EN'), ahaLabels.join(',')),
    raw('Aha Instant copy text omits HP 1000000000 and keeps TEAM SP', !/^HP /m.test(ahaCopy) && /ОД /.test(ahaCopy), ahaCopy.split('\n').slice(0, 4).join(' | ')),
  ]
}
