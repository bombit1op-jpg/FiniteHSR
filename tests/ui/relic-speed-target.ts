import { raw } from '../_helpers/battle'
import { generateRelic, distributeUsefulRolls, maxRemainingUsefulRolls, RELIC_TOTAL_ROLLS } from '@/core/relics'

/** Target-SPD generation: reserved SPD substat rolls occupy physical slots before other useful stats. */
export default () => {
  const forced = generateRelic({
    kitId: 'the_dahlia',
    slot: 'head',
    setId: 'musketeer',
    main: 'hpFlat',
    usefulStats: ['be', 'spd'],
    usefulRolls: 2,
    totalRolls: RELIC_TOTAL_ROLLS,
    maxUsefulPerPiece: RELIC_TOTAL_ROLLS,
    forcedSubs: [{ stat: 'spd', spread: [2, 2, 2] }],
    rng: () => 0.5,
  })
  const spd = forced.subs.find(s => s.stat === 'spd')
  const be = forced.subs.find(s => s.stat === 'be')
  const totalRolls = forced.subs.reduce((n, s) => n + s.spread!.length, 0)
  const cap = maxRemainingUsefulRolls(['be'], 'hpFlat', 1, 3, 9, 9)
  const alloc = distributeUsefulRolls(20, [
    { usefulStats: ['be'], main: 'hpFlat', maxUseful: 9, forcedLines: 1, forcedRolls: 3 },
  ], 9, () => 0.5)
  return [
    raw('forced SPD spread is kept exactly and total rolls stay 9',
      !!spd && spd.spread!.length === 3 && spd.spread!.every(t => t === 2) && totalRolls === 9,
      `spd=${spd?.spread?.join(',')} total=${totalRolls}`),
    raw('extra useful rolls go to other selected stats, not extra SPD',
      !!be && be.spread!.length === 2 && forced.subs.filter(s => s.stat === 'spd').length === 1,
      forced.subs.map(s => `${s.stat}:${s.spread!.length}`).join(' ')),
    raw('forced lines reduce remaining useful capacity and allocation uses that cap',
      cap === 4 && alloc[0] === 4, `cap=${cap} alloc=${alloc[0]}`),
  ]
}
