/**
 * Unified DoT damage & display:
 * - triggered DoT damage (detonation/burst) is credited to the DoT's applier, not the activator;
 * - Arcana exposes its real stack count / cap / source on snapshots and DOT_APPLIED events;
 * - all character DoTs carry a resolved source for ticks and triggers.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; source?: string; sourceId?: string; payload?: Record<string, unknown> }
const evs = (sim: ReturnType<typeof prepareBattle>): Ev[] => sim.logger.events as unknown as Ev[]
const detonation = (sim: ReturnType<typeof prepareBattle>, label: string): Ev | undefined =>
  evs(sim).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label)

const BASE = { hp: 12000, atk: 1800, def: 800, spd: 100 }

function setup(team: Array<Record<string, unknown>>, opts: Record<string, unknown> = {}) {
  const sim = prepareBattle({
    team: team.map(x => ({ traces: false, ...x })),
    enemy: { name: 'DoT Foe', count: 1, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Fire', 'Lightning', 'Physical', 'Wind', 'Quantum'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
    ...opts,
  } as never)
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const out: Case[] = []

  // Kafka detonation of a Burn applied by another ally → damage belongs to the Burn applier.
  {
    const sim = setup([
      { kitId: 'kafka', stats: { ...BASE, atk: 2200 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const kafka = sim.roster.find(u => u.kitId === 'kafka')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(kafka)[0]!
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: other })
    sim.kits.get('kafka')!.perform(sim, kafka, { kind: 'skill' }, sim.rt(kafka))
    const hit = detonation(sim, 'DoT Detonation')
    out.push(t.ok('DOT.UNI.001 Kafka detonation is credited to the Burn applier',
      !!hit && hit.sourceId === other.id && hit.source === other.name && Number(hit.payload?.amount ?? 0) > 0,
      `source=${hit?.sourceId}/${hit?.source}`))
  }

  // Guinaifen Ult detonation with a sourceId-only Burn (resolved through the roster).
  {
    const sim = setup([
      { kitId: 'guinaifen', eidolon: 0, energyStartFrac: 1, stats: { ...BASE, atk: 2000 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const gui = sim.roster.find(u => u.kitId === 'guinaifen')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(gui)[0]!
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceId: other.id })
    sim.kits.get('guinaifen')!.perform(sim, gui, { kind: 'ult' }, sim.rt(gui))
    const hit = detonation(sim, 'Burn Detonation')
    out.push(t.ok('DOT.UNI.002 Guinaifen Burn Detonation resolves sourceId to the applier',
      !!hit && hit.sourceId === other.id && hit.source === other.name,
      `source=${hit?.sourceId}/${hit?.source}`))
  }

  // Luka Rising Uppercut Bleed Burst → Bleed applier, not Luka.
  {
    const sim = setup([
      { kitId: 'luka', stats: { ...BASE, atk: 2200 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const luka = sim.roster.find(u => u.kitId === 'luka')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(luka)[0]!
    sim.rt(luka).fighting = 2
    sim.applyDot(foe, { kind: 'Bleed', elem: 'Physical', turns: 3, baseDmg: 100, sourceUnit: other })
    sim.kits.get('luka')!.perform(sim, luka, { kind: 'basic' }, sim.rt(luka))
    const hit = detonation(sim, 'Bleed Burst')
    out.push(t.ok('DOT.UNI.003 Luka Bleed Burst is credited to the Bleed applier',
      !!hit && hit.sourceId === other.id && hit.source === other.name,
      `source=${hit?.sourceId}/${hit?.source}`))
  }

  // Sampo E4 Deeper the Love → Wind Shear applier.
  {
    const sim = setup([
      { kitId: 'sampo', eidolon: 4, stats: { ...BASE, atk: 2000 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const sampo = sim.roster.find(u => u.kitId === 'sampo')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(sampo)[0]!
    sim.applyDot(foe, { kind: 'WindShear', elem: 'Wind', turns: 3, baseDmg: 100, stacks: 5, sourceUnit: other })
    sim.kits.get('sampo')!.perform(sim, sampo, { kind: 'skill' }, sim.rt(sampo))
    const hit = detonation(sim, 'Deeper the Love')
    out.push(t.ok('DOT.UNI.004 Sampo Deeper the Love is credited to the Wind Shear applier',
      !!hit && hit.sourceId === other.id && hit.source === other.name,
      `source=${hit?.sourceId}/${hit?.source}`))
  }

  // Hysilens Ultimate Bubble of Banquets → each DoT's applier.
  {
    const sim = setup([
      { kitId: 'hysilens', energyStartFrac: 1, stats: { ...BASE, atk: 2000 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const hys = sim.roster.find(u => u.kitId === 'hysilens')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(hys)[0]!
    sim.applyDot(foe, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: 100, sourceUnit: other })
    sim.kits.get('hysilens')!.perform(sim, hys, { kind: 'ult' }, sim.rt(hys))
    const hit = detonation(sim, 'The Bubble of Banquets')
    out.push(t.ok('DOT.UNI.005 Hysilens Bubble of Banquets keeps the DoT applier as source',
      !!hit && hit.sourceId === other.id && hit.source === other.name,
      `source=${hit?.sourceId}/${hit?.source}`))
  }

  // Arcana snapshot + status event expose real stacks, cap, display name and source.
  {
    const sim = setup([{ kitId: 'blackswan', eidolon: 2, stats: { ...BASE, atk: 1800 } }])
    const bs = sim.roster.find(u => u.kitId === 'blackswan')!
    const foe = sim.livingEnemiesOf(bs)[0]!
    const liveStacks = Number((((sim.rt(bs).arcana as Record<string, number>) ?? {})[foe.id]) ?? 0)
    const snap = sim.logger.snapshot().units[foe.id]
    const arc = snap.dots.find(d => d.id === 'Arcana')
    out.push(t.ok('DOT.UNI.006 Arcana snapshot shows live stacks, cap, name and source',
      !!arc && liveStacks > 0 && arc.name === 'Arcana' && arc.stacks === liveStacks
      && arc.maxStacks === 50 && arc.sourceId === bs.id && arc.sourceName === bs.name
      && (arc.damage ?? 0) > 0,
      JSON.stringify(arc)))
    const applied = evs(sim).filter(e => e.type === 'DOT_APPLIED' && e.payload?.kind === 'Arcana').at(-1)
    out.push(t.ok('DOT.UNI.007 Arcana DOT_APPLIED carries display name on the shared DoT channel',
      !!applied && applied.payload?.name === 'Arcana' && Number(applied.payload?.stacks ?? 0) >= 1
      && applied.sourceId === bs.id,
      JSON.stringify(applied?.payload)))
  }

  return out
}
