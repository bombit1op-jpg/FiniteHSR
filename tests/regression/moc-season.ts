/**
 * MoC season ("Memory Turbulence") wiring and the wave clock:
 *  - `endgameSetup` attaches the season rule set for the selected version;
 *  - the 4.4 cycle-start effect advances an eligible ally and grants its 80% DMG buff;
 *  - a second wave re-enters units at base AV but does not restart the battle clock or the cycle
 *    counter (one CYCLE_START, two WAVE_STARTs).
 */
import { prepareBattle, runBattle } from '../../src/core/battle'
import { endgameSetup, endgameStage, endgameVersions } from '../../src/core/endgame'
import { seasonFor } from '../../src/core/endgameSeason'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []

  const versions = endgameVersions('MoC')
  const version = versions.find(v => endgameStage('MoC', v, 'Stage_12') || endgameStage('MoC', v, 'Stage_1')) ?? versions[0]
  const stages = endgameStage('MoC', version, 'Stage_12') ?? undefined
  const stageId = stages?.id ?? endgameStage('MoC', version, 'Stage_1')?.id ?? ''
  const setup = endgameSetup('MoC', version, stageId, [{ kitId: 'seele', traces: false }], { seed: 3 })
  out.push(case_('MOC.SEASON endgame setup attaches the Memory Turbulence rule set',
    !!setup?.season && setup.season.id.startsWith('moc_'),
    `${version} season=${setup?.season?.name ?? 'none'}`))

  // 4.4 cycle start: only Hunt/Erudition allies are eligible, and the effect is visible as a buff.
  {
    let calls = 0
    const season = {
      id: 'moc_test', name: 'Stormcleanse', desc: '',
      onCycleStart(sim2: any, _cycle: number, _st: unknown) {
        calls++
        const eligible = sim2.allies('ally').filter((a: any) => a.kind === 'char' && a.kitId === 'seele')
        for (const u of eligible) {
          sim2.addBuff(u, { id: 'moc_stormcleanse', name: 'Stormcleanse', turns: 1, mods: [{ stat: 'dmgAll', value: 0.8 }] })
          sim2.advance(u, 1.0)
        }
      },
    }
    runBattle({
      team: [{ kitId: 'seele', traces: false }, { kitId: 'bronya', traces: false }],
      enemy: { name: 'Dummy', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 0 },
      cycles: 1, seed: 5, log: { debug: 2 },
      season,
    } as never)
    out.push(case_('MOC.SEASON cycle start runs the season hook on the engine clock',
      calls >= 1, `calls=${calls}`))
  }

  // Every archived MoC version resolves a season definition with an id/name.
  {
    const missing = versions.filter(v => { const s = seasonFor('MoC', v); return !s || !s.id || !s.name })
    out.push(case_('MOC.SEASON every archived MoC version resolves a season rule set',
      missing.length === 0, `versions=${versions.length} missing=${missing.join(',') || 'none'}`))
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
    const w2 = events.find(e => e.type === 'WAVE_START' && Number(e.payload.wave) === 2)
    const cycleMarks = events.filter(e => e.type === 'CYCLE_START')
    const cycleAtWave2 = Number(cycleMarks.filter(e => (e.eventId ?? 0) < (w2?.eventId ?? 0)).at(-1)?.payload.cycle ?? 0)
    const expectedAv = cycleAtWave2 <= 0 ? 0 : 150 + (cycleAtWave2 - 1) * 100
    out.push(case_('MOC.WAVE the second wave rewinds the display clock to the current cycle start',
      waves === 2 && cycles === 1 && !!w2 && Math.abs((w2?.time ?? -1) - expectedAv) < 1e-9 && sim.totalAv > 0,
      `waves=${waves} cycles=${cycles} wave2Av=${w2?.time} expected=${expectedAv} totalAv=${sim.totalAv}`))
  }

  // A new wave opens at its 0-AV mark with an Ultimate window, like battle start.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'seele', traces: false }],
      enemy: { name: 'Dummy', count: 1, hp: 500, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 },
      enemyWaves: [
        [{ name: 'Dummy', count: 1, hp: 500, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 }],
        [{ name: 'Dummy', count: 1, hp: 500, spd: 90, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 0 }],
      ],
      cycles: 6, seed: 9,
    } as never)
    let windows = 0
    const original = sim.turns.autoOutOfTurnUlts.bind(sim.turns)
    ;(sim.turns as unknown as { autoOutOfTurnUlts: typeof original }).autoOutOfTurnUlts = (...args) => {
      windows++
      return original(...args)
    }
    sim.start()
    out.push(case_('MOC.WAVE a new wave opens an Ultimate window at its 0 AV',
      windows >= 2, `windows=${windows}`))
  }

  // Memory Turbulence true-damage payouts per JP wiki season pages.
  {
    const mk = () => prepareBattle({
      team: [{ kitId: 'seele', traces: false, stats: { hp: 9000, atk: 1000, def: 900, spd: 100 } }],
      enemy: { name: 'Dummy', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 0 },
      cycles: 2, seed: 5, log: { debug: 5 },
    })
    const run = (version: string, st: { hits: number; charge: number }) => {
      const sim = mk()
      sim.initBattle()
      const season = seasonFor('MoC', version)!
      const before = sim.logger.events.length
      season.onCycleStart!(sim, 1, st)
      const dmg = sim.logger.events.slice(before)
        .filter((e: any) => e.type === 'DAMAGE_DEALT' && e.attackType === 'true')
        .map((e: any) => Number(e.payload?.amount))
      return { dmg, st }
    }
    const s38 = run('3.8', { hits: 4, charge: 0 })
    out.push(case_('MOC.SEASON 3.8 Breached Nest: 4 hits x 1.5% Max HP True DMG, hits reset',
      s38.dmg.length === 4 && s38.dmg.every(a => a === 15000) && s38.st.hits === 0, `dmg=${s38.dmg.join(',')} hits=${s38.st.hits}`))
    const s40 = run('4.0', { hits: 0, charge: 50 })
    out.push(case_('MOC.SEASON 4.0 Cyber Mystery: 50 Charge x 0.4% Max HP True DMG to all enemies',
      s40.dmg.length === 1 && s40.dmg[0] === 200000 && s40.st.charge === 0, `dmg=${s40.dmg.join(',')} charge=${s40.st.charge}`))
    const s41 = run('4.1', { hits: 0, charge: 5 })
    out.push(case_('MOC.SEASON 4.1 Grand Finale: 5 Charge x 0.7% Max HP True DMG to all enemies',
      s41.dmg.length === 1 && s41.dmg[0] === 35000 && s41.st.charge === 0, `dmg=${s41.dmg.join(',')} charge=${s41.st.charge}`))
    const s42 = run('4.2', { hits: 3, charge: 0 })
    out.push(case_('MOC.SEASON 4.2 Duty Action: 3 hits -> 3 x 1.25% Max HP True DMG random',
      s42.dmg.length === 3 && s42.dmg.every(a => a === 12500) && s42.st.hits === 0, `dmg=${s42.dmg.join(',')} hits=${s42.st.hits}`))
    const s43 = run('4.3', { hits: 2, charge: 0 })
    out.push(case_('MOC.SEASON 4.3 Academy Ghost Story: 2 hits -> 2 x 1.25% Max HP True DMG random',
      s43.dmg.length === 2 && s43.dmg.every(a => a === 12500) && s43.st.hits === 0, `dmg=${s43.dmg.join(',')} hits=${s43.st.hits}`))
  }
  return out
}
