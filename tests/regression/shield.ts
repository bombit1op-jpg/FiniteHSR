/**
 * P1.40 Shield: raw no-stack rule plus apply/absorb/break/expire/source/order.
 * Pins simultaneous absorption over every standing shield, overflow from the highest shield,
 * background break cleanup, source attribution, expiry, and event order through the shared hull.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { absorbWithShields } from '../../src/core/combat/ShieldResolver'
import type { Unit } from '../../src/core/entities/Unit'
import { LIGHT_CONES } from '../../src/core/gear'
import { kitById } from '../../src/core/kits'
import type { Simulator } from '../../src/core/simulator'
import { raw } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Ev = { type: string; source?: string; sourceId?: string; targetId?: string; payload?: Record<string, unknown> }

const evOf = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const evIds = (sim: Simulator, match: (e: Ev) => boolean): number[] => evOf(sim).flatMap((e, i) => match(e) ? [i + 1] : [])
const spec = (): EnemySpec => ({ name: 'Shield Probe Foe', count: 1, hp: 1e9, spd: 1, level: 80, toughness: 0, weaknesses: ['Fire', 'Lightning'], atk: 800 })

const mk = (): { sim: Simulator; ally: Unit; enemy: Unit; march: Unit; gepard: Unit } => {
  const sim = prepareBattle({
    cycles: 3, seed: 7, log: { debug: 5 },
    team: [{ kitId: 'march7th', stats: { hp: 50000, def: 1000 } }, { kitId: 'gepard', stats: { hp: 50000, def: 1000 } }],
    enemy: spec(),
  })
  const byKit = (id: string): Unit => sim.roster.find(u => u.kitId === id)!
  return { sim, ally: byKit('march7th'), enemy: sim.roster.find(u => u.side === 'enemy')!, march: byKit('march7th'), gepard: byKit('gepard') }
}

const addShield = (sim: Simulator, u: Unit, id: string, shield: number, sourceId: string, mods: { stat: 'aggro'; value: number }[] = []): void => {
  sim.addBuff(u, { id, name: id, mods, turns: 3, shield, sourceId })
}

const amounts = (sim: Simulator, from = 0): number[] => evOf(sim).slice(from)
  .filter(e => e.type === 'SHIELD_ABSORBED')
  .map(e => Number(e.payload?.amount ?? -1))
  .sort((a, b) => a - b)

export default function (): Case[] {
  const cases: Case[] = []

  const mechanics = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['Shield'] as { text: string }
  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Shield.md'), 'utf8')
  cases.push(raw('P1.40.DATA.001 — Shield canon says no stack, highest effective value, simultaneous absorb',
    mechanics.text.includes('will not stack') && mechanics.text.includes('shield with the highest value') &&
    mechanics.text.includes('absorb the full amount of DMG simultaneously') &&
    mechanics.text.includes('lower-value shield can break in the background') &&
    docs.includes('Shield Value = (Stat × Stat Scaling') && docs.includes('overflow'),
    `text=${mechanics.text.length} docs=${docs.length}`))

  cases.push(...(() => {
    const { sim, march, gepard } = mk()
    sim.initBattle()
    const m0 = sim.logger.events.length
    sim.performAbility(kitById('march7th')!, march, { kind: 'skill' }, sim.rt(march))
    const m1 = sim.logger.events.length
    gepard.energy = gepard.maxEnergy
    sim.performAbility(kitById('gepard')!, gepard, { kind: 'ult' }, sim.rt(gepard))
    const applied = evOf(sim)
    const marchApply = applied.slice(m0, m1).find(e => e.type === 'SHIELD_APPLIED')
    const gepardApply = applied.slice(m1).find(e => e.type === 'SHIELD_APPLIED')
    return [
      raw('P1.40.EXEC.001 — March skill shield carries its own source and positive amount',
        marchApply?.sourceId === march.id && Number(marchApply.payload?.amount ?? 0) > 0,
        `sourceId=${marchApply?.sourceId} amount=${String(marchApply?.payload?.amount)}`),
      raw('P1.40.EXEC.001 — Gepard ult shield carries its own source and positive amount',
        gepardApply?.sourceId === gepard.id && Number(gepardApply.payload?.amount ?? 0) > 0,
        `sourceId=${gepardApply?.sourceId} expected=${gepard.id} amount=${String(gepardApply?.payload?.amount)}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, gepard } = mk()
    sim.initBattle()
    gepard.energy = gepard.maxEnergy
    sim.performAbility(kitById('gepard')!, gepard, { kind: 'ult' }, sim.rt(gepard))
    const first = gepard.buffs.find(b => b.id === 'gepard_shield')?.shield ?? -1
    const stored = gepard.buffs.find(b => b.id === 'gepard_shield')!
    stored.shield = 1
    gepard.energy = gepard.maxEnergy
    sim.performAbility(kitById('gepard')!, gepard, { kind: 'ult' }, sim.rt(gepard))
    const refreshed = gepard.buffs.find(b => b.id === 'gepard_shield')?.shield ?? -1
    const reapplied = evIds(sim, e => e.type === 'SHIELD_APPLIED' && e.payload?.id === 'gepard_shield')
    return [
      raw('P1.40.EXEC.003 — re-applied shield resets its remaining value', first > 1 && refreshed === first, `first=${first} refreshed=${refreshed}`),
      raw('P1.40.LOG.002 — re-applied shield emits SHIELD_APPLIED', reapplied.length >= 2, `SHIELD_APPLIED=${reapplied.join('|')}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, march, gepard } = mk()
    addShield(sim, ally, 'low_shield', 100, march.id)
    addShield(sim, ally, 'high_shield', 400, gepard.id)
    const mark = sim.logger.events.length
    const left = absorbWithShields(sim, ally, 250)
    const broken = evIds(sim, e => e.type === 'SHIELD_BROKEN')
    return [
      t.eq('P1.40.DMG.001 — overflow uses the highest shield, not the sum', left, 0),
      t.eq('P1.40.DMG.001 — every shield absorbs the full incoming hit', amounts(sim, mark).join(','), '100,250'),
      raw('P1.40.DMG.001 — lower shield breaks while higher remains',
        !sim.hasBuff(ally, 'low_shield') && sim.hasBuff(ally, 'high_shield') && ally.buffs.find(b => b.id === 'high_shield')?.shield === 150,
        `low=${sim.hasBuff(ally, 'low_shield')} high=${ally.buffs.find(b => b.id === 'high_shield')?.shield} SHIELD_BROKEN=${broken.join('|')}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, march, gepard } = mk()
    addShield(sim, ally, 'low_shield', 100, march.id)
    addShield(sim, ally, 'high_shield', 400, gepard.id)
    const mark = sim.logger.events.length
    const left = absorbWithShields(sim, ally, 500)
    const broken = evIds(sim, e => e.type === 'SHIELD_BROKEN' && typeof e.payload?.id === 'string')
    return [
      t.eq('P1.40.EXEC.002 — overflow past the highest shield reaches HP', left, 100),
      t.eq('P1.40.EXEC.002 — both shields absorb the full incoming hit', amounts(sim, mark).join(','), '100,400'),
      t.eq('P1.40.EXEC.002 — both shields break', broken.length, 2),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, march, gepard } = mk()
    addShield(sim, ally, 'march_aggro_shield', 100, march.id, [{ stat: 'aggro', value: 5 }])
    addShield(sim, ally, 'gepard_shield', 400, gepard.id)
    absorbWithShields(sim, ally, 250)
    const aggroLeft = ally.buffs.some(b => b.mods.some(m => m.stat === 'aggro'))
    return [
      raw('P1.40.LIFE.001 — background break drops the status and its extra effect',
        !sim.hasBuff(ally, 'march_aggro_shield') && !aggroLeft && sim.hasBuff(ally, 'gepard_shield'),
        `march=${sim.hasBuff(ally, 'march_aggro_shield')} aggro=${aggroLeft} gepard=${sim.hasBuff(ally, 'gepard_shield')}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, gepard } = mk()
    sim.addBuff(ally, { id: 'timed_shield', name: 'Timed Shield', mods: [], turns: 1, shield: 77, sourceId: gepard.id })
    sim.expireBuffs(ally, 1)
    const expired = evIds(sim, e => e.type === 'BUFF_EXPIRED' && e.payload?.id === 'timed_shield')
    const broken = evIds(sim, e => e.type === 'SHIELD_BROKEN' && e.payload?.id === 'timed_shield')
    return [
      raw('P1.40.LIFE.002 — timed shield expires on the owner clock with source attribution',
        !sim.hasBuff(ally, 'timed_shield') && expired.length === 1 &&
        evOf(sim)[expired[0]! - 1]?.sourceId === gepard.id,
        `present=${sim.hasBuff(ally, 'timed_shield')} BUFF_EXPIRED=${expired.join('|')}`),
      t.eq('P1.40.LIFE.002 — expiry is not a shield break', broken.length, 0),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, enemy, gepard } = mk()
    addShield(sim, ally, 'order_shield', 5000, gepard.id)
    sim.hit(enemy, ally, { type: 'basic', mult: 10, canCrit: false, toughDmg: 0, label: 'shield order probe' })
    const ev = evOf(sim)
    const apply = evIds(sim, e => e.type === 'SHIELD_APPLIED' && e.payload?.id === 'order_shield').at(-1) ?? -1
    const absorb = evIds(sim, e => e.type === 'SHIELD_ABSORBED' && e.payload?.id === 'order_shield').at(-1) ?? -1
    const dealt = evIds(sim, e => e.type === 'DAMAGE_DEALT' && e.targetId === ally.id).at(-1) ?? -1
    return [
      raw('P1.40.LOG.001 — SHIELD_APPLIED → SHIELD_ABSORBED → DAMAGE_DEALT order',
        apply > 0 && apply < absorb && absorb < dealt && ev[dealt - 1]?.type === 'DAMAGE_DEALT',
        `APPLIED=${apply} ABSORBED=${absorb} DEALT=${dealt}`),
    ]
  })())

  cases.push(...(() => {
    const { sim, ally, march, gepard } = mk()
    addShield(sim, ally, 'low_shield', 100, march.id)
    addShield(sim, ally, 'high_shield', 400, gepard.id)
    const snap = sim.logger.snapshot().units[ally.id]
    return [
      t.eq('P1.40.LOG.003 — snapshot reports the highest shield as effective value', snap?.shield, 400),
    ]
  })())

  cases.push(...(() => {
    const { sim, gepard } = mk()
    const cone = LIGHT_CONES.find(c => c.id === 'texture_memories')!
    cone.onHitTaken?.(sim, gepard, 1)
    const applied = evIds(sim, e => e.type === 'SHIELD_APPLIED' && e.payload?.id === 'texture_shield')
    const source = applied.length ? evOf(sim)[applied[0]! - 1]?.payload : undefined
    return [
      raw('P1.40.EXEC.004 — gear shield keeps gear source and wearer owner',
        source?.sourceId === 'gear' && source?.appliedById === gepard.id,
        `sourceId=${String(source?.sourceId)} appliedById=${String(source?.appliedById)}`),
    ]
  })())

  return cases
}
