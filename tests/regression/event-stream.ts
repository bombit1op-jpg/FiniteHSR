/**
 * P2.15 event-stream completeness: a representative battle must surface every core trigger
 * category in the structured stream (not only in free-text log lines), the ids stay strictly
 * monotonic, and the §27/§35 invariants (action pairing, dead-actor, roster bounds) hold.
 *
 * This is the category-level guard: if a subsystem stops emitting its event (a trigger logged
 * but no longer emitted, or dropped entirely), the presence check fails.
 */
import { run, all } from '../_helpers/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const c = run({
    team: [
      { kitId: 'seele', stats: { hp: 12000, atk: 2000, def: 800, spd: 120, critRate: 0.8, critDmg: 1.6 }, skillPriority: 2 },
      { kitId: 'bronya', stats: { hp: 12000, atk: 1200, def: 800, spd: 110 }, skillPriority: 2 },
    ],
    enemy: { name: 'P215 Foe', count: 1, hp: 600_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 60 },
    cycles: 4,
  })

  const ev = c.sim.logger.events
  const types = new Set<string>(ev.map(e => String(e.type)))
  // core trigger categories that any normal battle must emit as structured events
  const need = [
    'BATTLE_START', 'BATTLE_END',
    'ACTION_START', 'ACTION_END', 'ABILITY_USED',
    'HIT_START', 'DAMAGE_DEALT',
    'ENERGY_GAIN', 'SP_GAIN', 'SP_LOSS',
    'TOUGHNESS_DAMAGE',
    'BUFF_APPLIED',
  ]
  const missing = need.filter(x => !types.has(x))

  // §16 damage-trace attribution: every dealt hit names either the pressed ability (pipeline hit) or
  // its incoming kind (enemy basic / DoT / Entanglement, which have no pressed ability); a
  // summon/memosprite hit also names its owning unit (Lightning-Lord is a reliable owned attacker).
  const dmg = all(c, 'DAMAGE_DEALT')
  const abilityOk = dmg.length > 0 && dmg.every(n => {
    const p = n.payload as { abilityType?: unknown; kind?: unknown }
    return typeof p.abilityType === 'string' || typeof p.kind === 'string'
  })
  const sj = run({
    team: [{ kitId: 'jingyuan', stats: { hp: 12000, atk: 2200, def: 800, spd: 100, critRate: 0.8, critDmg: 1.6 }, skillPriority: 2 }],
    enemy: { name: 'P216 Foe', count: 1, hp: 800_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Lightning'], atk: 60 },
    cycles: 3,
  })
  const owned = all(sj, 'DAMAGE_DEALT').filter(n => (n.payload as { ownerId?: unknown }).ownerId !== undefined)

  return [
    t.ok('every core trigger category appears in the structured event stream', missing.length === 0, `missing: ${missing.join(', ')}`),
    t.ok('event ids are strictly monotonic', ev.every((e, i) => i === 0 || e.eventId > ev[i - 1]!.eventId), `${ev.length} events`),
    t.eq('event-stream invariants clean (action pairing / dead-actor / roster bounds)', c.sim.logger.verify(), []),
    t.ok('ability usage is observable per slot', ['basic', 'skill', 'ultimate'].every(slot => all(c, 'ABILITY_USED').some(n => n.payload?.action === slot)),
      all(c, 'ABILITY_USED').map(n => String(n.payload?.action)).filter((v, i, a) => a.indexOf(v) === i).join(',')),
    t.ok('every DAMAGE_DEALT carries the pressed abilityType', abilityOk, `${dmg.length} hits`),
    t.ok('summon/memosprite DAMAGE_DEALT carries the owning unit', owned.length > 0, `${owned.length} owned hits`),
  ]
}
