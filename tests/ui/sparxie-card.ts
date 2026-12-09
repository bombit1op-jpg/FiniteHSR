/**
 * Sparxie's Skill must log the Enhancement cost and the Engagement Farming gift/odds
 * as structured events, not only free-text notes. The card renderer reads these events.
 */
import { runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { mob } from '../_helpers/battle'
import { raw } from '../_helpers/battle'

export default () => {
  const sim = runBattle({
    team: ['sparxie', 'yao_guang', 'trailblazer_elation', 'pearl'].map(kitId => ({ kitId, energyStartFrac: 1 })),
    enemy: mob({ hp: 5_000_000, count: 3, toughness: 120, weaknesses: ['Fire', 'Physical', 'Lightning'], atk: 1 }),
    cycles: 6, seed: 7,
    log: { debug: 5, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END', 'DAMAGE_DEALT'] },
  })
  const actions = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const skill = actions.find(a => a.abilityName.includes("Boom! Sparxicle's Poppin'"))
  const gift = skill?.events.find(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')
  const sp = skill?.events.find(e => e.type === 'SP_LOSS' && typeof e.payload?.equivalent === 'string')
  return [
    raw('Sparxie Skill logs Engagement Farming gift/odds', !!gift && typeof gift.payload?.gift === 'string' && Number(gift.payload?.chance) > 0 && Number(gift.payload?.pity) >= 0, gift ? JSON.stringify(gift.payload) : 'missing'),
    raw('Sparxie Skill logs the SP/Thrill cost', !!sp && Number(sp.payload?.n) === 1, sp ? JSON.stringify(sp.payload) : 'missing'),
  ]
}
