/**
 * §44 kit-facing primitives: the rules kits were re-implementing per character.
 * `payUlt` = the Ultimate energy gate plus zeroing; `unitOfKit` = the living-ally lookup.
 */
import { payUlt, unitOfKit } from '../../src/core/kit'
import { prepareBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'
import type { Unit } from '../../src/core/entities/Unit'

const unit = (energy: number, maxEnergy: number): Unit =>
  ({ name: 'T', side: 'ally', kind: 'char', energy, maxEnergy, buffs: [], dots: [] }) as unknown as Unit

export default function (): Case[] {
  const short = unit(60, 120)
  const ready = unit(120, 120)

  const sim = prepareBattle({
    team: [{ kitId: 'seele' }, { kitId: 'pela' }], enemy: mob(), cycles: 1, seed: 7,
  })
  const pela = sim.roster.find(u => u.kitId === 'pela')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  pela.dead = true

  // a summon inherits its owner's kitId — a dead owner must not be answered by the summon
  const jy = prepareBattle({ team: [{ kitId: 'jingyuan' }], enemy: mob(), cycles: 1, seed: 7 })
  jy.start()
  const owner = jy.roster.find(u => u.kind === 'char' && u.kitId === 'jingyuan')!
  const lord = jy.roster.find(u => u.kind === 'summon' && u.kitId === 'jingyuan')!
  owner.dead = true

  return [
    t.ok('payUlt refuses below the cap and leaves energy untouched',
      payUlt(short) === false && short.energy === 60, `energy=${short.energy}`),
    t.ok('payUlt at the cap zeroes energy and reports success',
      payUlt(ready) === true && ready.energy === 0, `energy=${ready.energy}`),
    t.ok('unitOfKit finds the living ally char', unitOfKit(sim, 'seele') === seele,
      `found=${unitOfKit(sim, 'seele')?.id ?? 'none'}`),
    t.ok('unitOfKit skips a dead ally', unitOfKit(sim, 'pela') === undefined,
      `found=${unitOfKit(sim, 'pela')?.id ?? 'none'}`),
    t.ok('unitOfKit returns undefined for a kit that is not in the team',
      unitOfKit(sim, 'himeko') === undefined, 'no himeko'),
    t.ok('unitOfKit ignores a summon that inherited the owner kitId',
      lord !== undefined && unitOfKit(jy, 'jingyuan') === undefined,
      `summon=${lord?.id} found=${unitOfKit(jy, 'jingyuan')?.id ?? 'none'}`),
  ]
}
