/**
 * P2.03 Buff lifecycle: fresh/stack/refresh/replace/expire/remove outcomes, emitted events,
 * and onBuffExpire hooks that must ignore the buff currently expiring.
 */
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { t, type Case } from '../suites'

type Ev = { type: string; sourceId?: string; payload?: Record<string, unknown> }

const events = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const count = (sim: Simulator, type: string): number => events(sim).filter(e => e.type === type).length
const last = (sim: Simulator, type: string): Ev | undefined => events(sim).filter(e => e.type === type).at(-1)

export default (): Case[] => {
  const cases: Case[] = []

  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  const base = sim.kits.get('pela')!
  const seen: { id?: string; stacks?: number; turns?: number; sourceId?: string }[] = []
  sim.kits.set('pela', {
    ...base,
    onBuffApplied(_s, _u, b, _rt, src) {
      if (String(b.id).startsWith('probe_')) seen.push({ id: b.id, stacks: b.stacks, turns: b.turns, sourceId: src?.id })
    },
  })
  const u = sim.addChar('pela', 'Probe Holder')
  const src = sim.addChar('pela', 'Probe Source')

  const freshSpec = { id: 'probe_fresh', name: 'Probe Fresh', mods: [{ stat: 'atkPct' as const, value: 0.1 }], turns: 3, sourceId: src.id }
  sim.addBuff(u, freshSpec)
  freshSpec.mods[0].value = 0.99
  const fresh = u.buffs.find(b => b.id === 'probe_fresh')
  cases.push(t.truthy('fresh apply emits BUFF_APPLIED and stores a separate record',
    count(sim, 'BUFF_APPLIED') === 1 && !!fresh && fresh.mods[0].value === 0.1 && fresh.sourceId === src.id,
    JSON.stringify({ applied: count(sim, 'BUFF_APPLIED'), stored: fresh })))

  const stackSpec = { id: 'probe_stack', name: 'Probe Stack', mods: [{ stat: 'atkPct' as const, value: 0.1 }], turns: 2, maxStacks: 3, sourceId: src.id }
  for (let i = 0; i < 4; i++) sim.addBuff(u, { ...stackSpec, turns: i + 1 })
  const stacked = u.buffs.find(b => b.id === 'probe_stack')
  const stackEv = last(sim, 'BUFF_STACKED')
  cases.push(t.truthy('stack emits BUFF_STACKED, caps stacks, and hands stored state to hooks',
    count(sim, 'BUFF_STACKED') === 3 && stacked?.stacks === 3 && stacked.turns === 4 &&
    stackEv?.payload?.stacks === 3 && seen.at(-1)?.stacks === 3,
    JSON.stringify({ stacked: count(sim, 'BUFF_STACKED'), stored: stacked, event: stackEv?.payload, hook: seen.at(-1) })))

  sim.addBuff(u, { id: 'probe_refresh', name: 'Probe Refresh', mods: [{ stat: 'atkPct' as const, value: 0.1 }], turns: 1, sourceId: src.id })
  sim.addBuff(u, { id: 'probe_refresh', name: 'Probe Refresh', mods: [{ stat: 'atkPct', value: 0.3 }], turns: 2, sourceId: u.id })
  const refreshed = u.buffs.find(b => b.id === 'probe_refresh')
  cases.push(t.truthy('refresh emits BUFF_REFRESHED, replaces mods, and refreshes duration',
    count(sim, 'BUFF_REFRESHED') === 1 && refreshed?.turns === 2 && refreshed.mods[0].value === 0.3 &&
    last(sim, 'BUFF_REFRESHED')?.payload?.turns === 2 && seen.at(-1)?.turns === 2,
    JSON.stringify({ refreshed: count(sim, 'BUFF_REFRESHED'), stored: refreshed, hook: seen.at(-1) })))

  sim.addBuff(u, {
    id: 'probe_replace', name: 'Probe Replace', mods: [{ stat: 'atkPct' as const, value: 0.1 }], turns: 1,
    sourceId: src.id, appliedById: src.id, provenance: { sourceKind: 'passive', abilityName: 'old' },
  } as never)
  sim.addBuff(u, {
    id: 'probe_replace', name: 'Probe Replace', mods: [{ stat: 'atkPct', value: 0.2 }], turns: 2,
    sourceId: u.id, appliedById: u.id, provenance: { sourceKind: 'enemyAbility', abilityName: 'new' },
  } as never)
  const replaced = u.buffs.find(b => b.id === 'probe_replace')
  cases.push(t.truthy('same-id reapply replaces provenance through the refresh path',
    replaced?.mods[0].value === 0.2 && replaced.appliedById === u.id && replaced.provenance?.abilityName === 'new',
    JSON.stringify(replaced)))

  sim.addBuff(u, { id: 'probe_expire', name: 'Probe Expire', mods: [], turns: 1, sourceId: src.id })
  const expiredBefore = count(sim, 'BUFF_EXPIRED')
  const ticked = sim.buffs.expire(u, 1)
  cases.push(t.truthy('expire emits BUFF_EXPIRED once and removes the timed buff',
    ticked >= 1 && count(sim, 'BUFF_EXPIRED') === expiredBefore + 1 && !u.buffs.some(b => b.id === 'probe_expire'),
    `ticked=${ticked} expired=${count(sim, 'BUFF_EXPIRED') - expiredBefore}`))

  sim.addBuff(u, { id: 'probe_dispel', name: 'Probe Dispel', mods: [{ stat: 'atkPct', value: -0.1 }], turns: 3, sourceId: src.id })
  const dispelledBefore = count(sim, 'DISPELLED')
  const dispelled = sim.dispel(u)
  cases.push(t.truthy('dispel removes through the event-emitting path',
    dispelled && count(sim, 'DISPELLED') === dispelledBefore + 1 && !u.buffs.some(b => b.id === 'probe_dispel'),
    `removed=${dispelled} dispelled=${count(sim, 'DISPELLED') - dispelledBefore}`))

  const aSim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) aSim.kits.set(k.id, k)
  const anaxa = aSim.addChar('anaxa', 'Anaxa')
  const foe = aSim.addEnemy({ name: 'Probe Enemy', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Physical', 'Fire', 'Ice', 'Wind'], atk: 800 })
  aSim.addBuff(foe, { id: 'axa_weak', name: 'Tetrad Wisdom Reigns Thrice', mods: [], turns: 1, payload: 'Fire', sourceId: anaxa.id } as never)
  const hadFire = foe.weaknesses.includes('Fire')
  aSim.buffs.expire(foe, 1)
  cases.push(t.truthy('expire hook ignores the expiring buff itself when checking for remaining copies',
    hadFire && !foe.weaknesses.includes('Fire') && !foe.buffs.some(b => b.id === 'axa_weak'),
    JSON.stringify({ before: hadFire, after: foe.weaknesses.includes('Fire'), buffs: foe.buffs.map(b => b.id) })))

  return cases
}
