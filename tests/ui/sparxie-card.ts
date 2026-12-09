/**
 * Sparxie's Skill must log the Enhancement cost and the Engagement Farming gift/odds
 * as structured events, not only free-text notes. The card renderer reads these events.
 */
import { runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { formatCombatLogText } from '../../src/ui/simulationPanel'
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
  const skill = actions.find(a => a.abilityName.includes("Boom! Sparxicle's Poppin'") && a.events.some(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming'))
  const gift = skill?.events.find(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')
  const sp = skill?.events.find(e => e.type === 'SP_LOSS' && typeof e.payload?.equivalent === 'string')
  const copy = skill ? formatCombatLogText([skill], sim) : ''
  return [
    raw('Sparxie Skill logs Engagement Farming gift/odds', !!gift && typeof gift.payload?.gift === 'string' && Number(gift.payload?.chance) > 0 && Number(gift.payload?.pity) >= 0, gift ? JSON.stringify(gift.payload) : 'missing'),
    raw('Sparxie Skill logs the SP/Thrill cost', !!sp && Number(sp.payload?.n) === 1, sp ? JSON.stringify(sp.payload) : 'missing'),
    raw('copy text includes gift, OD, energy, hits, effects and events', /Gift:/.test(copy) && /ОД: /.test(copy) && /Energy:/.test(copy) && /Попадания:/.test(copy) && /Эффекты:/.test(copy) && /События:/.test(copy) && /Ресурсы:/.test(copy) && /Buff Targets|Attack Targets/.test(copy), `atk=${skill?.attacks.length} tgt=${skill?.targetNames.length} gift=${/Gift:/.test(copy)} od=${/ОД: /.test(copy)} en=${/Energy:/.test(copy)} hits=${/Попадания:/.test(copy)} fx=${/Эффекты:/.test(copy)} ev=${/События:/.test(copy)} res=${/Ресурсы:/.test(copy)} tgtg=${/Buff Targets|Attack Targets/.test(copy)}`),
  ]
}
