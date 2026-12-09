/**
 * Lingsha / Fuyuan: a Fuyuan action combines its Follow-Up ATK damage, dispel,
 * and party heal in one combat action. The Follow-Up context must not split the
 * heal into a separate effect action from the damage action.
 */
import { prepareBattle, runBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = runBattle({
    team: [{ kitId: 'lingsha', energyStartFrac: 1, stats: { spd: 120, hp: 6000, atk: 2000 } }],
    enemy: { name: 'Lingsha Probe', count: 1, hp: 30_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 4, seed: 7,
    log: { debug: 4, captureUiHistory: true, snapshotOn: ['ACTION_START', 'ACTION_END', 'DAMAGE_DEALT'] },
  })
  const actions = aggregateCombatActions(sim.logger.events, sim, collectSnapshots(sim.logger))
  const fuyuan = actions.filter(a => a.sourceName === 'Fuyuan')
  const combined = fuyuan.filter(a => a.totalDamage > 0 && a.effects.heals.length > 0)
  const healOnly = fuyuan.filter(a => a.totalDamage === 0 && a.effects.heals.length > 0)

  const cases: Case[] = [
    t.ok('Fuyuan actions combine damage and healing', combined.length > 0,
      `fuyuan=${fuyuan.length} combined=${combined.length}`),
    t.ok('Fuyuan healing is not split into a separate action', healOnly.length === 0,
      `healOnly=${healOnly.length}`),
  ]

  // 122204: Fuyuan disappears when Lingsha is knocked down (and E6 RES is cleared).
  const death = prepareBattle({
    team: [{ kitId: 'lingsha', eidolon: 6, stats: { spd: 120, hp: 6000, atk: 2000 } }],
    enemy: { name: 'Death Probe', count: 1, hp: 30_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 4 },
  })
  death.initBattle()
  const ls = death.roster.find(x => x.kitId === 'lingsha')!
  const foe = death.roster.find(x => x.side === 'enemy')!
  death.gainSp(2)
  death.newAttack()
  death.kits.get('lingsha')!.perform!(death, ls, { kind: 'skill' }, death.rt(ls))
  const fyId = `fy_${ls.id}`
  const spawned = !!death.find(fyId) && foe.buffs.some(b => b.id === 'lingsha_e6_res')
  death.kill(foe, ls)
  cases.push(t.ok('Fuyuan despawns when Lingsha is down', spawned && !death.find(fyId) && !foe.buffs.some(b => b.id === 'lingsha_e6_res'),
    `spawned=${spawned} fuyuan=${!!death.find(fyId)} res=${foe.buffs.some(b => b.id === 'lingsha_e6_res')}`))

  return cases
}
