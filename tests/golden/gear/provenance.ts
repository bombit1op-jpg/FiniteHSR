import { prepareBattle } from '../../../src/core/battle'
import { t, type Case } from '../../suites'
import type { EnemySpec } from '../../../src/core/battle'

/**
 * Gear provenance and 2pc/4pc activation. These checks run through the real gear aggregate and
 * event fan-out: a cavern set's 4pc hook must not fire on a 2pc equip, and gear-created buffs must
 * carry their Light Cone / relic source, superimposition, and owner.
 */
const foe: EnemySpec = { name: 'Dummy', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 0 }

const boot = (gear: Record<string, unknown>, kitId = 'seele') => {
  const sim = prepareBattle({ team: [{ kitId, gear }], enemy: foe, cycles: 1, seed: 7, log: { debug: 5 } })
  sim.initBattle()
  return { sim, u: sim.roster.find(x => x.kitId === kitId)! }
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const two = boot({ relicSets: ['hunter_glacial'] })
    const four = boot({ relicSets: ['hunter_glacial', 'hunter_glacial'] })
    two.sim.fireGear('onAfterUlt', two.u)
    four.sim.fireGear('onAfterUlt', four.u)
    cases.push(t.ok('relic 2pc does not fire the 4pc onAfterUlt hook',
      !two.u.buffs.some(b => b.id === 'glacial') && four.u.buffs.some(b => b.id === 'glacial')))
  }

  {
    const { sim, u } = boot({ relicSets: ['hunter_glacial', 'hunter_glacial'] })
    sim.fireGear('onAfterUlt', u)
    const b = u.buffs.find(x => x.id === 'glacial')
    cases.push(t.ok('relic buff provenance carries set source and owner',
      b?.provenance?.sourceKind === 'relic' && b.provenance.abilityId === 'hunter_glacial' &&
      b.provenance.triggeredByUnitId === u.id,
      JSON.stringify(b?.provenance)))
    const ev = (sim.logger.events as Array<{ type: string; payload?: { id?: string }; provenance?: { sourceKind?: string; abilityId?: string } }>)
      .find(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'glacial')
    cases.push(t.ok('gear provenance survives into the BUFF_APPLIED event',
      ev?.provenance?.sourceKind === 'relic' && ev.provenance.abilityId === 'hunter_glacial',
      JSON.stringify(ev?.provenance)))
  }

  {
    const { sim, u } = boot({ coneId: 'earthly_escapade', si: 2 }, 'bronya')
    sim.fireGear('onAfterUlt', u)
    const b = u.buffs.find(x => x.id === 'mask')
    cases.push(t.ok('light-cone buff provenance carries cone source, SI, and owner',
      b?.provenance?.sourceKind === 'lightCone' && b.provenance.abilityId === 'earthly_escapade' &&
      b.provenance.si === 2 && b.provenance.triggeredByUnitId === u.id,
      JSON.stringify(b?.provenance)))
  }

  return cases
}
