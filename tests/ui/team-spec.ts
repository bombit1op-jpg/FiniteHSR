import { raw } from '../_helpers/battle'
import { charFinalStats } from '../../src/core/charStats'
import { store, type TeamRowState } from '@/entities/party'
import { collect, toTeamSpec } from '@/features/party-editor'

/**
 * §84.6.1 Phase D — per-node battle-entry knobs. `traces` (minor traces → permanent buff) and
 * `energyStartFrac` (start energy, engine default 0.5) are per-character, so a team row must map
 * both onto its own TeamSpec — not a team-wide setting.
 */
export default () => {
  const row = (id: string, kitId: string, patch: Partial<TeamRowState> = {}): TeamRowState => ({
    id, kitId, stats: {}, coneId: '', si: 1, relic1: '', relic2: '', planar: '',
    eidolon: 0, levels: { basic: 1, skill: 1, ult: 1, talent: 1 }, traces: true,
    skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [], ...patch,
  })

  const off = toTeamSpec(row('s1', 'danheng', { traces: false, energyStartFrac: 0 }))
  const quarter = toTeamSpec(row('s2', 'pela', { energyStartFrac: 0.25 }))
  const absent = toTeamSpec(row('s3', 'bronya'))
  const ex = toTeamSpec(row('s8', 'jingyuan', { ex: true }))
  const legacyEx = toTeamSpec(row('s9', 'jingyuan', { eidolon: 7 }))
  // legacy rows persisted by the removed battle page carry manual ATK/SPD/CRIT/CD/BE overrides;
  // the party panel must not apply them (stats are engine-resolved from kit + level + gear + traces)
  const legacy = toTeamSpec(row('s4', 'seele', { stats: { atk: 2600, spd: 140, critRate: 0.7, critDmg: 1.8, be: 3.6 } }))
  const cleanPreview = charFinalStats(toTeamSpec(row('s5', 'seele')))
  const legacyPreview = charFinalStats(legacy)
  const noErr = charFinalStats(toTeamSpec(row('s6', 'seele')))
  const coneErr = charFinalStats(toTeamSpec(row('s7', 'bronya', { coneId: 'bbibo', si: 1 })))
  // legacy set-only gear (relic1/relic2/planar, no piece rows) must materialize the same six
  // pieces the party preview shows, so simulation applies their mains as well as the set bonuses
  const legacyGear = toTeamSpec(row('g1', 'seele', { relic1: 'musketeer', relic2: 'musketeer', planar: 'sss' }))
  const legacyGearPieces = legacyGear.gear?.pieces ?? []
  const legacyGearStats = charFinalStats(legacyGear)
  const bareStats = charFinalStats(toTeamSpec(row('g2', 'seele')))
  // partially-saved builds (e.g. four cavern pieces persisted, planar still only shorthand)
  // must also gain the missing sphere/rope from the legacy fields
  const partialGear = toTeamSpec(row('g3', 'seele', {
    relic1: 'musketeer', relic2: 'musketeer', planar: 'sss',
    pieces: [
      { slot: 'head', setId: 'musketeer', main: 'hpFlat', subs: [] },
      { slot: 'hands', setId: 'musketeer', main: 'atkFlat', subs: [] },
      { slot: 'body', setId: 'musketeer', main: 'atkPct', subs: [] },
      { slot: 'feet', setId: 'musketeer', main: 'spd', subs: [] },
    ],
  }))
  const partialPieces = partialGear.gear?.pieces ?? []

  const rows = [row('e1', 'seele', { traces: false, energyStartFrac: 0.75 }), row('e2', 'pela', { energyStartFrac: 0 })]
  for (const r of rows) store.dispatch({ type: 'team/add', row: r })
  const setup = collect()
  for (const r of rows) store.dispatch({ type: 'team/remove', id: r.id })

  return [
    raw('per-node traces reach TeamSpec (each row its own flag)', off.traces === false && quarter.traces === true, `${off.traces}/${quarter.traces}`),
    raw('per-node energyStartFrac reaches TeamSpec', off.energyStartFrac === 0 && quarter.energyStartFrac === 0.25, `${off.energyStartFrac}/${quarter.energyStartFrac}`),
    raw('absent energyStartFrac stays undefined (engine default 0.5)', absent.energyStartFrac === undefined, String(absent.energyStartFrac)),
    raw('EX flag reaches TeamSpec independently from eidolon', ex.ex === true && ex.eidolon === 0, `${ex.eidolon}/${ex.ex}`),
    raw('legacy eidolon 7 maps to E6+EX', legacyEx.eidolon === 6 && legacyEx.ex === true, `${legacyEx.eidolon}/${legacyEx.ex}`),
    raw('collect() carries both knobs per row into BattleSetup.team', JSON.stringify(setup.team.map(t => [t.traces, t.energyStartFrac])) === JSON.stringify([[false, 0.75], [true, 0]]), JSON.stringify(setup.team.map(t => [t.traces, t.energyStartFrac]))),
    raw('legacy per-row stat overrides do not reach TeamSpec', legacy.stats === undefined, JSON.stringify(legacy.stats)),
    raw('preview resolver ignores legacy row stats (ATK/SPD/CRIT/CD/BE)', !!cleanPreview && !!legacyPreview
      && legacyPreview.atk === cleanPreview.atk && legacyPreview.spd === cleanPreview.spd
      && legacyPreview.critRate === cleanPreview.critRate && legacyPreview.critDmg === cleanPreview.critDmg
      && legacyPreview.be === cleanPreview.be,
      `${cleanPreview?.atk}/${legacyPreview?.atk} atk, ${cleanPreview?.spd}/${legacyPreview?.spd} spd`),
    raw('ERR displays as a total from the 100% base', noErr?.err === 1, String(noErr?.err)),
    raw('ERR total includes the cone bonus (bbibo S1 +10%)', Math.abs((coneErr?.err ?? 0) - 1.1) < 1e-9, String(coneErr?.err)),
    raw('legacy set-only gear materializes all six piece rows for the engine', legacyGearPieces.length === 6
      && new Set(legacyGearPieces.map(p => p.slot)).size === 6
      && legacyGearPieces.every(p => !!p.setId && !!p.main),
      JSON.stringify(legacyGearPieces.map(p => [p.slot, p.setId, p.main]))),
    raw('legacy set-only gear piece mains reach final stats (not just set bonuses)', !!legacyGearStats && !!bareStats
      && legacyGearStats.hp > bareStats.hp && legacyGearStats.atk > bareStats.atk,
      `${bareStats?.hp}/${legacyGearStats?.hp} hp, ${bareStats?.atk}/${legacyGearStats?.atk} atk`),
    raw('partial piece builds gain the missing planar pieces from shorthand', partialPieces.length === 6
      && partialPieces.some(p => p.slot === 'sphere' && p.setId === 'sss')
      && partialPieces.some(p => p.slot === 'rope' && p.setId === 'sss'),
      JSON.stringify(partialPieces.map(p => [p.slot, p.setId]))),
  ]
}
