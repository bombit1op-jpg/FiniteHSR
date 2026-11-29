import { chk, run, raw, all } from '../../_helpers/battle'

/**
 * Acheron's Ultimate is gated on Slashed Dream, a non-Energy resource in `rt.sd`
 * (cap 9, `ultConsumption: 'none'`). The family rule: Energy stays 0, the gauge never
 * emits ENERGY_LOSS/ENERGY_GAIN, and the only refill path is the kit's own gainSD from
 * debuffs. A kit that silently used the Energy system would fail the zero-cap / no-refund
 * checks.
 */
export default () => {
  const c = run({ team: [{ kitId: 'acheron', energyStartFrac: 1 }] })
  const losses = all(c, 'ENERGY_LOSS').filter(n => n.source === 'Acheron')
  const gains = all(c, 'ENERGY_GAIN').filter(n => n.source === 'Acheron')
  const ults = all(c, 'ABILITY_USED').filter(n => n.source === 'Acheron' && n.payload.action === 'ultimate')
  const a = c.sim.roster.find(u => u.kitId === 'acheron')!
  const sd = (c.sim.rt(a).sd as number) ?? 0
  return [
    chk('Acheron has no Energy gauge', c, { assert: 'unitState', kitId: 'acheron', field: 'maxEnergy', value: 0 }),
    raw('custom gauge is never paid through ENERGY_LOSS', losses.length === 0, `losses=${losses.length}`),
    raw('custom gauge never refills through ENERGY_GAIN', gains.length === 0, `gains=${gains.length}`),
    raw('full custom gauge casts the Ultimate', ults.length >= 1, `ults=${ults.length}`),
    raw('custom gauge stays within [0, cap]', sd >= 0 && sd <= 9, `sd=${sd}`),
  ]
}
