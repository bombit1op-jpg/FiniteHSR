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

  // A lethal turn-start DoT kills the enemy in the prologue: it never acts or damages allies.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'hook', traces: false, stats: { ...BASE, atk: 1000 } }],
      enemy: { name: 'Low HP DoT Foe', count: 1, hp: 400, spd: 100, level: 80, toughness: 30, weaknesses: ['Fire'], atk: 900 },
      cycles: 1, seed: 7, log: { debug: 5 },
    } as never)
    sim.initBattle()
    const hook = sim.roster.find(u => u.kitId === 'hook')!
    const foe = sim.livingEnemiesOf(hook)[0]!
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 1000, sourceUnit: hook })
    const hpBefore = hook.hp
    const mark = evs(sim).length
    sim.takeTurn(foe)
    const after = evs(sim).slice(mark)
    const enemyActed = after.some(e => e.type === 'ACTION_START' && e.sourceId === foe.id)
    const enemyHit = after.some(e => (e.type === 'DAMAGE_DEALT' || e.type === 'HIT_START') && e.sourceId === foe.id)
    const death = after.find(e => e.type === 'DEATH')
    const cancelled = after.find(e => e.type === 'ACTION_CANCELLED')
    out.push(t.ok('DOT.UNI.008 lethal turn-start DoT kills before the enemy action (no enemy damage)',
      foe.dead === true && hook.hp === hpBefore && !enemyActed && !enemyHit
      && death?.sourceId === hook.id && cancelled?.payload?.reason === 'died_in_prologue',
      `dead=${String(foe.dead)} hp=${hpBefore}->${hook.hp} acted=${enemyActed} hit=${enemyHit} death=${death?.sourceId} cancel=${String(cancelled?.payload?.reason)}`))
  }

  // Guinaifen: Burn damage applies Firekiss even when the damage is a triggered detonation,
  // and only her own Burn feeds E4 energy.
  {
    const sim = setup([
      { kitId: 'guinaifen', eidolon: 4, stats: { ...BASE, atk: 2000 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const gui = sim.roster.find(u => u.kitId === 'guinaifen')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(gui)[0]!
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: other })
    const e0 = gui.energy
    sim.triggerDot(foe, foe.dots.find(d => d.kind === 'Burn')!, { frac: 1, label: 'DoT Detonation', activator: other })
    out.push(t.ok('DOT.UNI.009 Guinaifen Firekiss applies on triggered foreign Burn damage',
      sim.hasBuff(foe, 'firekiss') && gui.energy === e0,
      `firekiss=${sim.hasBuff(foe, 'firekiss')} energy=${e0}->${gui.energy}`))
    // own Burn detonation: Firekiss + E4 +2 energy through the same DoT-damage hook
    sim.applyOrRefreshDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: gui, turnsMode: 'replace' })
    const own = foe.dots.find(d => d.kind === 'Burn')!
    const e1 = gui.energy
    sim.triggerDot(foe, own, { frac: 1, label: 'DoT Detonation', activator: gui })
    out.push(t.ok('DOT.UNI.010 own Burn triggered damage feeds Guinaifen E4 energy',
      gui.energy === e1 + 2, `${e1}->${gui.energy}`))
  }

  // Hysilens Zone reacts to triggered DoT damage, not only turn-start ticks.
  {
    const sim = setup([
      { kitId: 'hysilens', stats: { ...BASE, atk: 2000 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const hys = sim.roster.find(u => u.kitId === 'hysilens')!
    const other = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(hys)[0]!
    sim.applyDot(foe, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: 100, sourceUnit: other })
    const shock = foe.dots.find(d => d.kind === 'Shock')!
    sim.triggerDot(foe, shock, { frac: 1, label: 'DoT Detonation', activator: other })
    out.push(t.ok('DOT.UNI.011 Hysilens Zone applies its Physical DoT on triggered DoT damage',
      foe.dots.some(d => d.kind === 'Bleed' && d.sourceUnit?.id === hys.id),
      foe.dots.map(d => `${d.kind}:${d.sourceUnit?.name ?? '?'}`).join(',')))
  }

  // Kafka E4 gains energy from Shock damage triggered by a detonation, not only ticks.
  {
    const sim = setup([{ kitId: 'kafka', eidolon: 4, stats: { ...BASE, atk: 2000 } }])
    const kafka = sim.roster.find(u => u.kitId === 'kafka')!
    const foe = sim.livingEnemiesOf(kafka)[0]!
    sim.applyDot(foe, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: 100, sourceUnit: kafka })
    const shock = foe.dots.find(d => d.kind === 'Shock')!
    const e0 = kafka.energy
    sim.triggerDot(foe, shock, { frac: 1, label: 'DoT Detonation', activator: kafka })
    out.push(t.ok('DOT.UNI.012 Kafka E4 triggers on triggered Shock damage', kafka.energy === e0 + 2, `${e0}->${kafka.energy}`))
  }

  // Black Swan Talent reacts to triggered DoT damage by rolling Arcana stacks.
  {
    const sim = setup([{ kitId: 'blackswan', stats: { ...BASE, atk: 1800, ehr: 5 } }])
    const bs = sim.roster.find(u => u.kitId === 'blackswan')!
    const foe = sim.livingEnemiesOf(bs)[0]!
    const other = sim.roster.find(u => u.id !== bs.id && u.side === 'ally')
    void other
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: bs })
    const before = Number(((sim.rt(bs).arcana as Record<string, number>)[foe.id]) ?? 0)
    sim.triggerDot(foe, foe.dots.find(d => d.kind === 'Burn')!, { frac: 1, label: 'DoT Detonation', activator: bs })
    const after = Number(((sim.rt(bs).arcana as Record<string, number>)[foe.id]) ?? 0)
    out.push(t.ok('DOT.UNI.013 Black Swan Arcana talent rolls on triggered DoT damage',
      after > before, `arcana ${before}->${after}`))
  }

  return out
}
