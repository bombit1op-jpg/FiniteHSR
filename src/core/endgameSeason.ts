/**
 * MoC "Memory Turbulence" seasonal effects (endgame mode MoC).
 *
 * The archive (`hsr-data/endgame-moc.json`) stores each season as prose only, so this module is the
 * explicit table of what the engine actually models. Every entry logs its activation as a NOTE with
 * `payload.season = true`, which the combat journal renders as a pale-pink season card.
 *
 * Modelled vs. text-only:
 *  - 4.4 Stormcleanse: fully modelled (cycle-start advance + 80% DMG for the eligible ally).
 *  - 4.2 Duty Action / 4.3 Academy Ghost Story: static DMG boosts are modelled; the per-hit True
 *    DMG amounts are NOT in the raw data, so the cycle start logs the accumulated hits without
 *    inventing damage numbers.
 *  - 3.8 / 4.0 / 4.1: hit/charge accumulation + the "Punchline per wave/cycle" parts are logged;
 *    their True DMG magnitudes are also absent from raw data.
 */
import type { SimApi } from './kit'
import type { Unit } from './entities/Unit'
import type { EndgameMode } from './endgame'
import type { ManualMod } from './battle'
import { KIT_PATH } from './kits/index'

export interface SeasonRuntime {
  hits: number
  charge: number
}

export interface SeasonDef {
  id: string
  /** archive block label, e.g. "Stormcleanse" */
  name: string
  desc: string
  /** static battle-start modifiers (applied as encounter effects) */
  mods?: ManualMod[]
  onBattleStart?(sim: SimApi, st: SeasonRuntime): void
  onWaveStart?(sim: SimApi, st: SeasonRuntime): void
  onCycleStart?(sim: SimApi, cycle: number, st: SeasonRuntime): void
  onAllyAttack?(sim: SimApi, attacker: Unit, abilityType?: string, dmgType?: string, st?: SeasonRuntime): void
}

const ALLY: ManualMod['side'] = 'ally'

/** true when this unit follows one of the eligible paths (registered kit path) */
function pathOf(u: Unit): string {
  return u.kitId ? KIT_PATH[u.kitId] ?? '' : ''
}

function logSeason(sim: SimApi, season: SeasonDef, detail: string, cycle: number): void {
  sim.logger.emit({
    type: 'NOTE', source: 'Memory Turbulence', payload: {
      season: true, id: season.id, name: season.name, cycle, detail,
    },
  })
  sim.log(`Memory Turbulence · ${season.name}: ${detail}`)
}

const SEASONS: Record<string, SeasonDef> = {
  '4.4': {
    id: 'moc_4_4', name: 'Stormcleanse', desc: 'At the beginning of each Cycle, randomly causes an ally target following the Path of The Hunt or the Path of Erudition to take action immediately, and increases their DMG dealt by 80% for 1 turn(s).',
    onCycleStart(sim, cycle, _st) {
      const eligible = sim.allies('ally').filter(a =>
        a.kind === 'char' && !a.dead && ['Hunt', 'Erudition'].includes(pathOf(a)))
      if (!eligible.length) {
        logSeason(sim, SEASONS['4.4'], 'нет союзника Пути Охоты или Эрудиции', cycle)
        return
      }
      const target = eligible[Math.floor(sim.rng() * eligible.length)]
      sim.addBuff(target, {
        id: 'moc_stormcleanse', name: 'Stormcleanse', sourceId: 'season', turns: 1,
        mods: [{ stat: 'dmgAll', value: 0.80 }],
      })
      sim.advance(target, 1.0)
      logSeason(sim, SEASONS['4.4'], `${target.name}: действие немедленно, DMG +80% на 1 ход`, cycle)
    },
  },
  '4.3': {
    id: 'moc_4_3', name: 'Academy Ghost Story', desc: 'Increases Ultimate and Follow-Up ATK DMG dealt by ally targets by 50%. After an ally character uses an Ultimate or Follow-Up ATK, adds 1 hit(s) to "Memory Turbulence", stacking up to 15 hit(s). At the start of each Cycle, each hit deals True DMG to a random enemy (magnitude absent from raw data).',
    mods: [{ stat: 'boost:ult', value: 0.5, side: ALLY }, { stat: 'boost:fua', value: 0.5, side: ALLY }],
    onAllyAttack(sim, _attacker, abilityType, _dmgType, st) {
      if (!st) return
      if (abilityType === 'ult' || abilityType === 'fua') st.hits = Math.min(15, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      logSeason(sim, SEASONS['4.3'], `${st.hits} накопленных попаданий Memory Turbulence (урон эффекта в данных отсутствует)`, cycle)
    },
  },
  '4.2': {
    id: 'moc_4_2', name: 'Duty Action', desc: 'Increases CRIT DMG dealt by ally targets when they use their Ultimate by 50%. After using an Ultimate, adds 2 hit(s) to "Memory Turbulence", stacking up to 20 hit(s). At the start of each Cycle, each hit deals True DMG to a random enemy (magnitude absent from raw data).',
    mods: [{ stat: 'critDmg:ult', value: 0.5, side: ALLY }],
    onAllyAttack(sim, _attacker, abilityType, _dmgType, st) {
      if (!st || abilityType !== 'ult') return
      st.hits = Math.min(20, st.hits + 2)
    },
    onCycleStart(sim, cycle, st) {
      logSeason(sim, SEASONS['4.2'], `${st.hits} накопленных попаданий Memory Turbulence (урон эффекта в данных отсутствует)`, cycle)
    },
  },
  '4.1': {
    id: 'moc_4_1', name: 'Grand Finale', desc: 'After an ally target uses an attack, they gain 1 Punchline and add 1 Charge to "Memory Turbulence" (cap 20). At the start of every Cycle it deals True DMG to all enemies based on Charge (magnitude absent from raw data).',
    onAllyAttack(sim, _attacker, _abilityType, _dmgType, st) {
      if (!st) return
      st.charge = Math.min(20, st.charge + 1)
    },
    onCycleStart(sim, cycle, st) {
      logSeason(sim, SEASONS['4.1'], `${st.charge} Charge Memory Turbulence (урон эффекта в данных отсутствует)`, cycle)
    },
  },
  '4.0': {
    id: 'moc_4_0', name: 'Cyber Mystery', desc: 'At the start of each wave or Cycle, gains 5 Punchline; Charge accumulates (cap 50). At the start of every Cycle it deals True DMG based on Charge (magnitude absent from raw data).',
    onBattleStart(sim, st) { st.charge = Math.min(50, st.charge + 5); sim.gainPunchline(5, 'season') },
    onWaveStart(sim, st) { st.charge = Math.min(50, st.charge + 5); sim.gainPunchline(5, 'season') },
    onCycleStart(sim, cycle, st) {
      st.charge = Math.min(50, st.charge + 5)
      sim.gainPunchline(5, 'season')
      logSeason(sim, SEASONS['4.0'], `${st.charge} Charge Memory Turbulence (урон эффекта в данных отсутствует)`, cycle)
    },
  },
  '3.8': {
    id: 'moc_3_8', name: 'Breached Nest', desc: 'At the start of each wave, recovers 4 Skill Points. Skills add 1 hit to "Memory Turbulence" (cap 15); at the start of each Cycle each hit deals True DMG to a random enemy (magnitude absent from raw data).',
    onBattleStart(sim) { sim.gainSp(4) },
    onWaveStart(sim) { sim.gainSp(4) },
    onAllyAttack(sim, _attacker, abilityType, _dmgType, st) {
      if (!st || abilityType !== 'skill') return
      st.hits = Math.min(15, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      logSeason(sim, SEASONS['3.8'], `${st.hits} накопленных попаданий Memory Turbulence (урон эффекта в данных отсутствует)`, cycle)
    },
  },
}

export function seasonFor(_mode: EndgameMode, version: string): SeasonDef | undefined {
  return SEASONS[version]
}

export const SEASON_MODS = (version: string): ManualMod[] => SEASONS[version]?.mods ?? []
