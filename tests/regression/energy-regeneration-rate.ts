/**
 * P1.27 Energy Regeneration Rate: pins ERR on multiplicative Energy gain, flat exceptions such as
 * Tingyun's Ultimate, actual-gained semantics for ally-energy hooks, and pre-cap overflow for
 * Mortenax Blade. LOG evidence checks that Energy events expose the applied rate and flat flag.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { KITS } from '../../src/core/kits'
import { REPO_ROOT, t, type Case } from '../suites'

const enemy: EnemySpec = { name: 'Elite', count: 1, hp: 1_000_000, spd: 90, level: 95, toughness: 30, weaknesses: ['Fire'], atk: 100 }

type GainEvent = { type: string; targetId?: string; payload?: Record<string, unknown> }

export default (): Case[] => {
  const cases: Case[] = []

  const errDoc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Energy Regeneration Rate.md'), 'utf8')
  const rawChars = readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')
  const names = [
    'Aglaea', 'Ashveil', 'Bailu', 'Evanescia', 'Firefly', 'Gilgamesh', 'Mortenax Blade',
    'Saber', 'The Dahlia', 'The Herta', 'Tingyun', 'Trailblazer (Elation)',
    'A Thankless Coronation', 'Past Self in Mirror', 'Reforged in Hellfire', 'When She Decided to See',
  ]
  const missing = names.filter(n => !errDoc.includes(n))
  cases.push(t.eq(
    'P1.27.DATA.001 ERR formula and flat-exception source names',
    { formula: /Real Energy Regeneration=\s*Base Energy Regeneration/.test(errDoc), missing, raw: /"sp_need"/.test(rawChars) },
    { formula: true, missing: [], raw: true },
  ))

  const generic = prepareBattle({ team: [{ kitId: 'asta' }], enemy, cycles: 4, seed: 7 })
  const a = generic.roster.find(u => u.kitId === 'asta')!
  a.energy = 0
  generic.addBuff(a, { id: 'p127_err', name: 'p127_err', mods: [{ stat: 'err', value: 0.5 }], turns: Infinity })
  generic.gainEnergy(a, 20, 'p127_probe')
  const afterErr = a.energy
  generic.gainEnergyFlat(a, 20)
  cases.push(t.eq('P1.27.EXEC.001 ERR scales regular gain but not flat gain',
    { afterErr, afterFlat: a.energy },
    { afterErr: 30, afterFlat: 50 }))

  const flat = prepareBattle({ team: [{ kitId: 'tingyun' }, { kitId: 'asta' }], enemy, cycles: 4, seed: 7 })
  const ty = flat.roster.find(u => u.kitId === 'tingyun')!
  const target = flat.roster.find(u => u.kitId === 'asta')!
  target.energy = 0
  ty.energy = ty.maxEnergy
  flat.addBuff(target, { id: 'p127_err', name: 'p127_err', mods: [{ stat: 'err', value: 0.5 }], turns: Infinity })
  KITS.find(k => k.id === 'tingyun')!.perform(flat, ty, { kind: 'ult' }, flat.rt(ty))
  cases.push(t.eq('P1.27.EXEC.002 Tingyun Ultimate Energy is a flat exception',
    { targetEnergy: target.energy, targetMax: target.maxEnergy },
    { targetEnergy: 50, targetMax: 120 }))

  const hook = prepareBattle({ team: [{ kitId: 'trailblazer_remembrance' }, { kitId: 'asta' }], enemy, cycles: 4, seed: 7 })
  const ally = hook.roster.find(u => u.kitId === 'asta')!
  const tb = hook.roster.find(u => u.kitId === 'trailblazer_remembrance')!
  ally.energy = 0
  hook.addBuff(ally, { id: 'p127_err', name: 'p127_err', mods: [{ stat: 'err', value: 0.5 }], turns: Infinity })
  hook.gainEnergy(ally, 20, 'p127_hook')
  cases.push(t.eq('P1.27.STAT.001 ally-energy hook counts actual gained Energy',
    { allyEnergy: ally.energy, memTotal: hook.rt(tb).tbRemEnergyTotal },
    { allyEnergy: 30, memTotal: 30 }))

  const mbSim = prepareBattle({ team: [{ kitId: 'mortenax_blade' }], enemy, cycles: 4, seed: 7 })
  const mb = mbSim.roster.find(u => u.kitId === 'mortenax_blade')!
  mb.energy = mb.maxEnergy - 10
  mbSim.rt(mb).mbEnergy = mb.energy
  mbSim.addBuff(mb, { id: 'p127_err', name: 'p127_err', mods: [{ stat: 'err', value: 0.5 }], turns: Infinity })
  mbSim.gainEnergy(mb, 20, 'p127_probe')
  cases.push(t.eq('P1.27.EXEC.003 Mortenax Blade overflow uses pre-cap regen amount',
    { energy: mb.energy, mbOf: mbSim.rt(mb).mbOf },
    { energy: mb.maxEnergy, mbOf: 20 }))

  const logged = prepareBattle({ team: [{ kitId: 'asta' }], enemy, cycles: 4, seed: 7, log: { debug: 5 } })
  const logUnit = logged.roster.find(u => u.kitId === 'asta')!
  logUnit.energy = 0
  logged.addBuff(logUnit, { id: 'p127_err', name: 'p127_err', mods: [{ stat: 'err', value: 0.5 }], turns: Infinity })
  logged.gainEnergy(logUnit, 20, 'p127_probe')
  logged.gainEnergyFlat(logUnit, 20)
  const events = logged.logger.events as unknown as GainEvent[]
  const errGain = events.some(e => e.type === 'ENERGY_GAIN' && e.targetId === logUnit.id && e.payload?.n === 30 && e.payload?.err === 0.5)
  const flatGain = events.some(e => e.type === 'ENERGY_GAIN' && e.targetId === logUnit.id && e.payload?.n === 20 && e.payload?.flat === true)
  cases.push(t.eq('P1.27.LOG.001 Energy events expose ERR gain and flat gain distinctly',
    { errGain, flatGain },
    { errGain: true, flatGain: true }))

  return cases
}
