/**
 * P1.26 Energy regression: pins default half start for ordinary Energy kits, zero Energy for
 * special-resource kits, ERR vs flat gain/cap semantics, and the invariant that a custom gauge
 * never borrows the Energy event stream. Explicit energyStartFrac seeds the custom gauges only.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { REPO_ROOT, t, type Case } from '../suites'
import { all, run } from '../_helpers/battle'

const enemy: EnemySpec = { name: 'Elite', count: 1, hp: 1_000_000, spd: 90, level: 95, toughness: 30, weaknesses: ['Fire'], atk: 100 }

export default (): Case[] => {
  const cases: Case[] = []

  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Energy.md'), 'utf8')
  const phase = readFileSync(join(REPO_ROOT, 'docs/audit/PHASE_D.md'), 'utf8')
  const rawChars = readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')
  const zeroRows = docs.split('\n').filter(l =>
    /^\|.*(Acheron|Castorice|Cyrene|Feixiao|Phainon|Silver Wolf LV)/.test(l) && /\|\s*0\s*\|/.test(l)).length
  cases.push(t.ok(
    'P1.26.DATA.001 raw/docs zero-Energy kits, half ults, ERR formula and half start',
    zeroRows >= 6
      && /not use the Energy system/.test(docs)
      && /half of their Max Energy/.test(docs)
      && /Real Energy Regeneration=Base Energy Regeneration× Energy Regeneration Rate/.test(docs)
      && /energyStartFrac defaults 0\.5/.test(phase)
      && /"sp_need"/.test(rawChars),
    `zeroRows=${zeroRows}`,
  ))

  const normal = prepareBattle({ team: [{ kitId: 'asta' }], enemy, cycles: 4, seed: 7 })
  const asta = normal.roster.find(u => u.kitId === 'asta')!
  const zero = prepareBattle({ team: [{ kitId: 'acheron', energyStartFrac: 1 }], enemy, cycles: 4, seed: 7 })
  const achZero = zero.roster.find(u => u.kitId === 'acheron')!
  cases.push(t.eq('P1.26.EXEC.001 standard start is half, special start is zero',
    { asta: asta.energy, acheron: achZero.energy, achMax: achZero.maxEnergy },
    { asta: 60, acheron: 0, achMax: 0 }))

  const gain = prepareBattle({ team: [{ kitId: 'asta' }], enemy, cycles: 4, seed: 7 })
  const a = gain.roster.find(u => u.kitId === 'asta')!
  a.energy = 0
  gain.addBuff(a, { id: 'p126_err', name: 'p126_err', mods: [{ stat: 'err', value: 0.5 }], turns: Infinity })
  gain.gainEnergy(a, 20, 'p126_probe')
  const afterErr = a.energy
  gain.gainEnergyFlat(a, 20)
  const afterFlat = a.energy
  gain.gainEnergy(a, 1000, 'p126_probe')
  cases.push(t.eq('P1.26.STAT.001 ERR multiplies gained Energy, flat ignores ERR, cap holds',
    { afterErr, afterFlat, capped: a.energy },
    { afterErr: 30, afterFlat: 50, capped: 120 }))

  const seeded = prepareBattle({
    team: [
      { kitId: 'acheron', energyStartFrac: 1 },
      { kitId: 'feixiao', energyStartFrac: 1 },
      { kitId: 'cyrene', energyStartFrac: 1 },
    ],
    enemy,
    cycles: 4,
    seed: 7,
  })
  seeded.initBattle()
  const sa = seeded.roster.find(u => u.kitId === 'acheron')!
  const sf = seeded.roster.find(u => u.kitId === 'feixiao')!
  const sc = seeded.roster.find(u => u.kitId === 'cyrene')!
  cases.push(t.eq('P1.26.EXEC.002 explicit fraction seeds custom gauges, not Energy',
    {
      acheron: { energy: sa.energy, sd: seeded.rt(sa).sd },
      feixiao: { energy: sf.energy, aureus: seeded.rt(sf).aureus },
      cyrene: { energy: sc.energy, cyRec: seeded.rt(sc).cyRec },
    },
    {
      acheron: { energy: 0, sd: 9 },
      feixiao: { energy: 0, aureus: 12 },
      cyrene: { energy: 0, cyRec: 24 },
    }))

  const leak = prepareBattle({ team: [{ kitId: 'acheron', energyStartFrac: 1 }], enemy, cycles: 4, seed: 7 })
  leak.initBattle()
  const la = leak.roster.find(u => u.kitId === 'acheron')!
  const before = la.energy
  leak.gainEnergy(la, 50, 'p126_probe')
  leak.gainEnergyFlat(la, 50)
  cases.push(t.eq('P1.26.EXEC.003 non-Energy kit rejects generic Energy gains',
    { before, after: la.energy, max: la.maxEnergy },
    { before: 0, after: 0, max: 0 }))

  // §7 special-resource ult consumption: below the cap the ult is a no-op; at the cap it resets
  // the gauge to 0 and marks the cast (ultCastSeq) — the custom gauge never touches Energy.
  const ultConsume = prepareBattle({ team: [{ kitId: 'acheron', energyStartFrac: 1 }], enemy, cycles: 1, seed: 7 })
  ultConsume.initBattle()
  const uc = ultConsume.roster.find(u => u.kitId === 'acheron')!
  const ucCtx = ultConsume.rt(uc)
  const ucKit = ultConsume.kits.get('acheron')!
  const energyBefore = uc.energy
  ucCtx.sd = 4
  ucKit.perform(ultConsume, uc, { kind: 'ult' }, ucCtx)
  const belowCap = ucCtx.sd as number
  ucCtx.sd = 9
  ucKit.perform(ultConsume, uc, { kind: 'ult' }, ucCtx)
  const afterUlt = ucCtx.sd as number
  const castSeq = (ucCtx.ultCastSeq as number) ?? 0
  cases.push(t.eq('P2.13.EXEC.001 special-gauge ult consumes at cap, no-ops below, never touches Energy',
    { belowCap, afterUlt, castSeq, energyBefore, energyAfter: uc.energy },
    { belowCap: 4, afterUlt: 0, castSeq: 1, energyBefore: 0, energyAfter: 0 }))

  const c = run({
    team: [
      { kitId: 'acheron', energyStartFrac: 1 },
      { kitId: 'feixiao', energyStartFrac: 1 },
      { kitId: 'cyrene', energyStartFrac: 1 },
    ],
    enemy,
    cycles: 4,
  })
  const sources = new Set(['Acheron', 'Feixiao', 'Cyrene'])
  const gains = all(c, 'ENERGY_GAIN').filter(n => sources.has(n.source ?? '')).length
  const losses = all(c, 'ENERGY_LOSS').filter(n => sources.has(n.source ?? '')).length
  const casts = ['acheron', 'feixiao', 'cyrene'].map(id =>
    ((c.sim.rt(c.sim.roster.find(u => u.kitId === id)!).ultCastSeq as number) ?? 0))
  cases.push(t.eq('P1.26.LOG.001 custom gauges emit no ENERGY_GAIN/ENERGY_LOSS and mark Ult casts',
    { gains, losses, casts: casts.every(n => n > 0) },
    { gains: 0, losses: 0, casts: true }))

  return cases
}
