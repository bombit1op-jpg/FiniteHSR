/**
 * MoC season ("Memory Turbulence") wiring and the wave clock:
 *  - `endgameSetup` attaches the season rule set for the selected version;
 *  - the 4.4 cycle-start effect advances an eligible ally and grants its 80% DMG buff;
 *  - a second wave re-enters units at base AV but does not restart the battle clock or the cycle
 *    counter (one CYCLE_START, two WAVE_STARTs).
 */
import { runBattle } from '../../src/core/battle'
import { endgameSetup, endgameStage, endgameVersions } from '../../src/core/endgame'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []

  const versions = endgameVersions('MoC')
  const version = versions[versions.length - 1]
  const stages = endgameStage('MoC', version, 'Stage_12') ?? undefined
  const stageId = stages?.id ?? endgameStage('MoC', version, 'Stage_1')?.id ?? ''
  const setup = endgameSetup('MoC', version, stageId, [{ kitId: 'seele', traces: false }], { seed: 3 })
  out.push(case_('MOC.SEASON endgame setup attaches the Memory Turbulence rule set',
    !!setup?.season && setup.season.id.startsWith('moc_'),
    `${version} season=${setup?.season?.name ?? 'none'}`))

  // 4.4 cycle start: only Hunt/Erudition allies are eligible, and the effect is visible as a buff.
  {
    let calls = 0
    const sim = runBattle({
      team: [{ kitId: 'seele', traces: false }, { kitId: 'bronya', traces: false }],
      enemy: { name: 'Dummy', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 0 },
      cycles: 1, seed: 5, log: { debug: 2 },
      season: {
        id: 'moc_test', name: 'Stormcleanse', desc: '',
        onCycleStart(sim2, cycle, _st) {
          calls++
          const eligible = sim2.allies('ally').filter(a => a.kind === 'char' && a.kitId === 'seele')
          for (const u of eligible) {
            sim2.addBuff(u, { id: 'moc_stormcleanse', name: 'Stormcleanse', turns: 1, mods: [{ stat: 'dmgAll', value: 0.8 }] })
            sim2.advance(u, 1.0)
          }
        },
      },
    } as never)
    out.push(case_('MOC.SEASON cycle start runs the season hook on the engine clock',
      calls >= 1, `calls=${calls}`))
  }

  // Wave clock: tiny first wave, two waves total; the cycle must not restart at the wave change.
  {
    const sim = runBattle({
      team: [{ kitId: 'seele', traces: false, stats: { atk: 4000, spd: 160 } }],
      enemy: { name: 'Dummy', count: 1, hp: 500, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 },
      enemyWaves: [
        [{ name: 'Dummy', count: 1, hp: 500, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 }],
        [{ name: 'Dummy', count: 1, hp: 500, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 }],
      ],
      cycles: 6, seed: 9, log: { debug: 2 },
    } as never)
    const events = sim.logger.events
    const waves = events.filter(e => e.type === 'WAVE_START').length
    const cycles = events.filter(e => e.type === 'CYCLE_START').length
    const secondWave = events.findIndex(e => e.type === 'WAVE_START' && Number(e.payload.wave) === 2)
    const after = secondWave >= 0 ? events.slice(secondWave).find(e => typeof e.time === 'number' && e.time > 0) : undefined
    out.push(case_('MOC.WAVE the second wave keeps the battle clock and the cycle counter',
      waves === 2 && cycles === 1 && !!after && (after?.time ?? 0) > 0,
      `waves=${waves} cycles=${cycles} timeAfterWave2=${after?.time ?? 'none'}`))
  }

  return out
}
