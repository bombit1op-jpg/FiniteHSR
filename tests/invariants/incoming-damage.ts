/**
 * §13 incoming damage: the seam that enemy basic attacks, DoT ticks and Entanglement share.
 * Interceptor order, shield absorption, HP classification and the damage trace are asserted here
 * without running a battle; the Entanglement case runs one battle to pin the emitted event.
 */
import { prepareBattle } from '../../src/core/battle'
import { resolveIncoming } from '../../src/core/combat/IncomingDamage'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

export default function (): Case[] {
  const sim = prepareBattle({
    team: [{ kitId: 'seele' }], enemy: mob(), cycles: 1, seed: 7, log: { debug: 5 },
  })
  const ally = sim.roster.find(u => u.kitId === 'seele')!
  const foe = sim.roster.find(u => u.side === 'enemy')!

  const cases: Case[] = []

  // --- basic application + event -------------------------------------------------
  const before = foe.hp
  const hit = resolveIncoming(sim, foe, { kind: 'attack', source: ally, elem: 'Physical', base: 100, label: 'probe' })
  cases.push(t.eq('applied damage equals the resolved base without interceptors', hit.applied, 100))
  cases.push(t.eq('HP drops by the applied amount', before - foe.hp, 100))
  const ev = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'probe').at(-1)
  cases.push(t.ok('trace records amount and hpAfter',
    ev?.payload?.amount === 100 && ev?.payload?.hpAfter === foe.hp,
    JSON.stringify(ev?.payload ?? {})))

  // --- shield absorbs before the post-shield interceptor --------------------------
  sim.addBuff(ally, { id: 'probe_shield', name: 'Probe Shield', mods: [], shield: 400, turns: 2 })
  let postKind = ''
  sim.addLossInterceptor((_u, dmg, kind) => { postKind = kind; return 0 })
  const shielded = resolveIncoming(sim, ally, { kind: 'dot', source: foe, elem: 'Fire', base: 1000 })
  cases.push(t.eq('shield absorbs first, the post interceptor sees the remainder', shielded.applied, 600))
  cases.push(t.eq('intercepted total is resolved minus applied', shielded.intercepted, 400))
  cases.push(t.ok('DoT keeps its historical `add` interceptor label', postKind === 'add', postKind))

  // --- overkill must stay sub-zero ------------------------------------------------
  const lethal = resolveIncoming(sim, ally, { kind: 'attack', source: foe, elem: 'Physical', base: 999_999 })
  cases.push(t.ok('lethal hit keeps HP sub-zero (overkill)', lethal.hpAfter < 0, `hp=${lethal.hpAfter}`))

  // --- suppressed events -----------------------------------------------------------
  const seen = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT').length
  resolveIncoming(sim, foe, { kind: 'additional', source: ally, elem: 'Quantum', base: 10, label: 'silent', emitDamage: false })
  cases.push(t.eq('emitDamage=false writes no damage event', sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT').length, seen))

  // --- Entanglement through a real battle ------------------------------------------
  const battle = prepareBattle({
    team: [{ kitId: 'seele' }], enemy: mob(), cycles: 1, seed: 7, log: { debug: 5 },
  })
  const target = battle.roster.find(u => u.kitId === 'seele')!
  battle.applyDot(target, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: 0, stacks: 1 })
  battle.start()
  const ent = battle.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.kind === 'additional')
  cases.push(t.ok('Entanglement emits DAMAGE_DEALT', ent.length > 0, `events=${ent.length}`))
  cases.push(t.ok('Entanglement damage is classified as additional', ent[0]?.payload?.kind === 'additional',
    `kind=${String(ent[0]?.payload?.kind)}`))

  return cases
}
