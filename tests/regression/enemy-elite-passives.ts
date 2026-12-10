/**
 * MoC 1.0 elite passives restored from raw:
 *  - Stormbringer Storm Cyclone: ATK up after attacking a Wind-Sheared target.
 *  - Searing Prowler Melt: DMG up after attacking a Burned target.
 *  - Decaying Shadow Fleeting Veil: 20% base chance to Imprison the target it attacks.
 */
import '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { run, raw } from '../_helpers/battle'
import type { Case } from '../suites'
import type { EnemySpec } from '../../src/core/battle'

const storm: EnemySpec = {
  name: 'Stormbringer', count: 1, hp: 2_000_000, spd: 120, level: 80,
  toughness: 120, weaknesses: ['Physical', 'Fire', 'Ice'], atk: 400,
}
const sear: EnemySpec = {
  name: 'Searing Prowler', count: 1, hp: 2_000_000, spd: 120, level: 80,
  toughness: 120, weaknesses: ['Ice', 'Wind', 'Quantum'], atk: 400,
}

const team = [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }]

export default (): Case[] => {
  const stormBattle = run({ team, enemy: storm, cycles: 4, seed: 7 })
  const searBattle = run({ team, enemy: sear, cycles: 4, seed: 7 })

  const stormBuff = stormBattle.sim.buffLog.filter(b => b.name === 'Storm Cyclone')
  const searBuff = searBattle.sim.buffLog.filter(b => b.name === 'Melt')

  const ds = enemyBehavior('Decaying Shadow')!
  const dots: string[] = []
  const delays: number[] = []
  const debuffs: string[] = []
  const target = { id: 't', name: 'Target', dead: false, dots: [], buffs: [] } as never
  const self = { id: 's', name: 'Decaying Shadow', dead: false, dots: [], buffs: [] } as never
  const stub = {
    rng: () => 0,
    applyDot: (_t: never, d: { kind: string }) => { dots.push(d.kind); return d },
    delay: (_t: never, pct: number) => { delays.push(pct) },
    addBuff: (_t: never, b: { id: string }) => { debuffs.push(b.id) },
  } as never
  ds.passive?.onAfterAttack?.(stub, self, [target], { id: 'probe', name: 'Probe' })

  return [
    raw('Stormbringer gains Storm Cyclone after attacking a Wind-Sheared target', stormBuff.length > 0, `buffs=${stormBuff.length}`),
    raw('Searing Prowler gains Melt after attacking a Burned target', searBuff.length > 0, `buffs=${searBuff.length}`),
    raw('Decaying Shadow applies Imprisonment through the shared DoT path',
      dots.includes('Imprisonment') && delays.includes(0.5) && debuffs.includes('imprisonSpd'),
      `${dots.join(',')} delay=${delays.join(',')} ${debuffs.join(',')}`),
  ]
}
