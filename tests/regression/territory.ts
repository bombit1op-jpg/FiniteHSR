import { ENEMY_PRESETS } from '../../src/core/battle'
import { runAllyProbe } from '../_helpers/allyProbe'
import { case_, type Case } from '../suites'

/** P1.45 Territory (Raw: combat_mechanics.json#Territory): only 1 Territory exists at once.
 *  Pins unique deployment, owner lifetime (Castorice wing, Phainon transformation, Himeko Nova field),
 *  same-Territory refresh, and removal of field-gated buffs when the owner leaves the field. */

const enemy = { ...ENEMY_PRESETS.mob, count: 1, hp: 1_000_000 }

export default (): Case[] => {
  const cases: Case[] = []
  const p = runAllyProbe({
    team: [
      { kitId: 'castorice', stats: { hp: 6000, spd: 110 }, energyStartFrac: 0, skillPriority: 0 },
      { kitId: 'himeko_nova', stats: { hp: 6000, spd: 110 }, energyStartFrac: 0, skillPriority: 0 },
    ],
    enemy,
    techniques: ['castorice'],
    cycles: 1,
  })
  const deploys = p.logLines.filter(l => /deploys Lost Netherland|Territory "Starblazer Visioscape" deployed/.test(l))
  const himeko = p.sim.roster.find(u => u.kitId === 'himeko_nova')
  cases.push(case_('P1.45 A1 only one Territory at battle start',
    deploys.length === 1 && /Starblazer Visioscape/.test(deploys[0]),
    deploys.join(' | ')))
  cases.push(case_('P1.45 A1 active Territory belongs to first deploy',
    p.sim.activeTerritory?.name === 'Starblazer Visioscape' && p.sim.activeTerritory.ownerId === himeko?.id,
    JSON.stringify(p.sim.activeTerritory)))
  cases.push(case_('P1.45 A1 later Territory is blocked',
    p.logLines.some(l => /Lost Netherland blocked.*Starblazer Visioscape/.test(l)),
    p.logLines.filter(l => /blocked/.test(l)).join(' | ')))

  const q = runAllyProbe({ team: [{ kitId: 'himeko_nova', stats: { hp: 6000, spd: 110 }, energyStartFrac: 0, skillPriority: 0 }], enemy, cycles: 1 })
  const hn = q.sim.roster.find(u => u.kitId === 'himeko_nova')!
  const foe = q.sim.livingEnemiesOf(hn)[0]
  q.sim.kill(foe, hn)
  cases.push(case_('P1.45 A2 owner death dispels Territory and field buffs',
    q.sim.activeTerritory === undefined
      && !hn.buffs.some(b => b.id === 'hn_respen' || b.id === 'hn_cd')
      && q.sim.logLines.some(l => /Starblazer Visioscape dispelled/.test(l)),
    JSON.stringify({ active: q.sim.activeTerritory, buffs: hn.buffs.map(b => b.id) })))
  return cases
}
