/**
 * Unified DoT damage & display:
 * - triggered DoT damage (detonation/burst) is credited to the DoT's applier, not the activator;
 * - Arcana exposes its real stack count / cap / source on snapshots and DOT_APPLIED events;
 * - all character DoTs carry a resolved source for ticks and triggers.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; source?: string; sourceId?: string; targetId?: string; attackType?: string; element?: string; payload?: Record<string, unknown> }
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
    const zoneHit = detonation(sim, 'Hysilens Zone Phys DoT')
    out.push(t.ok('DOT.UNI.011 Hysilens Zone deals an immediate Physical DoT on triggered DoT damage without adding a Bleed status',
      !!zoneHit && zoneHit.sourceId === hys.id && Number(zoneHit.payload?.amount ?? 0) > 0
        && !foe.dots.some(d => d.kind === 'Bleed' && d.sourceUnit?.id === hys.id),
      `hit=${zoneHit?.sourceId}/${zoneHit?.payload?.amount} dots=${foe.dots.map(d => `${d.kind}:${d.sourceUnit?.name ?? '?'}`).join(',')}`))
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

  // Kafka A6 Thorns: the Talent FUA detonates target DoTs at 80% even before any Ultimate.
  {
    const sim = setup([
      { kitId: 'kafka', stats: { ...BASE, atk: 2200 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const ally = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(ally)[0]!
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: ally })
    const mark = evs(sim).length
    sim.kits.get('danheng')!.perform(sim, ally, { kind: 'basic' }, sim.rt(ally))
    const det = evs(sim).slice(mark).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'DoT Detonation')
    out.push(t.ok('DOT.UNI.014 Kafka Talent FUA detonates target DoTs without Ultimate',
      !!det && det.sourceId === ally.id && Number(det.payload?.amount ?? 0) > 0,
      `source=${det?.sourceId}/${det?.source} amount=${String(det?.payload?.amount)}`))
    out.push(t.ok('DOT.UNI.015 triggered DoT damage carries its dotKind for UI icons',
      det?.attackType === 'dot' && det.payload?.dotKind === 'Burn',
      `type=${det?.attackType} dotKind=${String(det?.payload?.dotKind)}`))
  }

  // Kafka Talent does not trigger from non-attack damage (DoT, Break, Additional) and still
  // triggers from a real ally attack afterwards.
  {
    const sim = setup([
      { kitId: 'kafka', stats: { ...BASE, atk: 2200 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const kafka = sim.roster.find(u => u.kitId === 'kafka')!
    const ally = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(kafka)[0]!
    const kctx = sim.rt(kafka)
    const mark = evs(sim).length
    sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 100, sourceUnit: ally })
    sim.triggerDot(foe, foe.dots.find(d => d.kind === 'Burn')!, { frac: 0.05, label: 'Probe DoT', activator: ally })
    sim.hit(ally, foe, { type: 'break', mult: 0.01, elem: 'Physical', statValue: 10, noSeq: true })
    sim.hit(ally, foe, { type: 'add', mult: 0.01, elem: 'Fire', statValue: 10, noSeq: true })
    const fuaBefore = evs(sim).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Gentle but Cruel').length
    const usesBefore = Number(kctx.fuUses ?? 0)
    sim.kits.get('danheng')!.perform(sim, ally, { kind: 'basic' }, sim.rt(ally))
    const fuaAfter = evs(sim).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Gentle but Cruel').length
    out.push(t.ok('DOT.UNI.016 non-attack damage does not trigger Kafka FUA; a real ally attack does',
      fuaBefore === 0 && usesBefore === 0 && fuaAfter > 0 && Number(kctx.fuUses ?? 0) === 1,
      `fua=${fuaBefore}->${fuaAfter} uses=${usesBefore}->${String(kctx.fuUses)}`))
  }

  // Talent FUA regenerates its 10 Energy even when the Follow-Up hit kills the target.
  {
    const sim = setup([
      { kitId: 'kafka', stats: { ...BASE, atk: 2200 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ])
    const kafka = sim.roster.find(u => u.kitId === 'kafka')!
    const ally = sim.roster.find(u => u.kitId === 'danheng')!
    const foe = sim.livingEnemiesOf(kafka)[0]!
    kafka.energy = 0
    foe.hp = 1
    const mark = evs(sim).length
    sim.kits.get('kafka')!.onAfterAttack!(sim, ally, foe, 'basic', sim.rt(kafka))
    const talentGain = evs(sim).slice(mark).some(e => e.type === 'ENERGY_GAIN' && e.targetId === kafka.id
      && Number(e.payload?.n ?? 0) === 10 && e.payload?.reason === undefined)
    // 10 from the Talent FUA + 10 from the generic on-kill Energy.
    out.push(t.ok('DOT.UNI.017 Kafka FUA grants 10 Energy even when it kills the target',
      foe.dead === true && kafka.energy === 20 && talentGain,
      `dead=${String(foe.dead)} energy=${kafka.energy} talentGain=${String(talentGain)}`))
  }

  // Black Swan Arcana triggered damage also reports dotKind Arcana (UI icon key).
  {
    const sim = setup([{ kitId: 'blackswan', stats: { ...BASE, atk: 1800 } }])
    const bs = sim.roster.find(u => u.kitId === 'blackswan')!
    const foe = sim.livingEnemiesOf(bs)[0]!
    sim.applyDot(foe, { kind: 'Arcana', elem: 'Wind', turns: 5, baseDmg: 500, sourceUnit: bs, stackCount: 7, maxStacks: 50 })
    const mark = evs(sim).length
    sim.triggerDot(foe, foe.dots.find(d => d.kind === 'Arcana')!, { frac: 0.1, label: 'Arcana Probe', activator: bs })
    const hit = evs(sim).slice(mark).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Arcana Probe')
    out.push(t.ok('DOT.UNI.018 Arcana triggered damage carries its own dotKind',
      !!hit && hit.attackType === 'dot' && hit.payload?.dotKind === 'Arcana',
      `type=${hit?.attackType} dotKind=${String(hit?.payload?.dotKind)}`))
  }

  // Hysilens Talent applies to every enemy hit by one AoE ally attack, once per target.
  {
    const sim = setup([
      { kitId: 'hysilens', stats: { ...BASE, atk: 2000, ehr: 5 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ], {
      enemy: { name: 'DoT Foe', count: 2, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Fire', 'Lightning', 'Physical', 'Wind', 'Quantum'], atk: 10, effectRes: 0 },
    })
    const hys = sim.roster.find(u => u.kitId === 'hysilens')!
    const ally = sim.roster.find(u => u.kitId === 'danheng')!
    const foes = sim.livingEnemiesOf(hys)
    sim.hitAoe(ally, { type: 'skill', mult: 0.0001, elem: 'Wind', statValue: 1, toughDmg: 0 })
    const withDot = foes.filter(e => e.dots.some(d => ['WindShear', 'Bleed', 'Burn', 'Shock'].includes(d.kind) && d.sourceUnit?.id === hys.id))
    out.push(t.ok('DOT.UNI.019 Hysilens Talent applies its DoT to every enemy hit by an AoE attack',
      foes.length === 2 && withDot.length === 2,
      foes.map(e => e.dots.map(d => `${d.kind}:${d.sourceUnit?.name ?? '?'}`).join(',') || '-').join(' | ')))
  }

  // Black Swan E6 marks every enemy target hit by one teammate AoE attack.
  {
    const sim = setup([
      { kitId: 'blackswan', eidolon: 6, stats: { ...BASE, atk: 1800, ehr: 5 } },
      { kitId: 'danheng', stats: { ...BASE, atk: 1500 } },
    ], {
      enemy: { name: 'DoT Foe', count: 2, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Fire', 'Lightning', 'Physical', 'Wind', 'Quantum'], atk: 10, effectRes: 0 },
    })
    const bs = sim.roster.find(u => u.kitId === 'blackswan')!
    const ally = sim.roster.find(u => u.kitId === 'danheng')!
    const foes = sim.livingEnemiesOf(bs)
    const before = foes.map(e => Number(((sim.rt(bs).arcana as Record<string, number>) ?? {})[e.id] ?? 0))
    sim.hitAoe(ally, { type: 'skill', mult: 0.0001, elem: 'Wind', statValue: 1, toughDmg: 0 })
    const after = foes.map(e => Number(((sim.rt(bs).arcana as Record<string, number>) ?? {})[e.id] ?? 0))
    out.push(t.ok('DOT.UNI.020 Black Swan E6 rolls Arcana on every enemy target of an AoE ally attack',
      foes.length === 2 && after.every((v, i) => v > before[i]),
      `arcana ${before.join(',')} -> ${after.join(',')}`))
  }

  // Guinaifen A6 applies to her Burn DoT damage (ticks and detonations) as well as hits.
  {
    const probeBurn = (keepA6: boolean): number => {
      const sim = setup([{ kitId: 'guinaifen', stats: { ...BASE, atk: 2000 } }])
      const gui = sim.roster.find(u => u.kitId === 'guinaifen')!
      const foe = sim.livingEnemiesOf(gui)[0]!
      if (!keepA6) sim.removeBuff(gui, 'gui_a6_dot')
      sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 1000, sourceUnit: gui })
      const mark = evs(sim).length
      sim.triggerDot(foe, foe.dots.find(d => d.kind === 'Burn')!, { frac: 1, label: 'A6 Probe', activator: gui })
      const hit = evs(sim).slice(mark).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'A6 Probe')
      return Number(hit?.payload?.amount ?? 0)
    }
    const withA6 = probeBurn(true)
    const without = probeBurn(false)
    out.push(t.ok('DOT.UNI.021 Guinaifen A6 +20% applies to her Burn DoT damage',
      without > 0 && withA6 === Math.round(without * 1.2),
      `with=${withA6} without=${without} ratio=${without ? (withA6 / without).toFixed(3) : 'n/a'}`))
  }

  // Himeko E2 Convergence (+15% DMG vs enemies ≤50% HP) rides on Burn DoT ticks and triggers.
  {
    const probeHimekoBurn = (hpFrac: number, viaTrigger: boolean): number => {
      const sim = setup([{ kitId: 'himeko', eidolon: 2, stats: { ...BASE, atk: 2000 } }])
      const hm = sim.roster.find(u => u.kitId === 'himeko')!
      const foe = sim.livingEnemiesOf(hm)[0]!
      foe.hp = Math.floor(foe.maxHp * hpFrac)
      sim.applyDot(foe, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 1000, sourceUnit: hm })
      const mark = evs(sim).length
      if (viaTrigger) sim.triggerDot(foe, foe.dots.find(d => d.kind === 'Burn')!, { frac: 1, label: 'Himeko E2 Probe', activator: hm })
      else sim.takeTurn(foe)
      const ev = evs(sim).slice(mark).find(e => viaTrigger
        ? e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Himeko E2 Probe'
        : e.type === 'DOT_TICK' && e.payload?.kind === 'Burn')
      return Number(ev?.payload?.amount ?? 0)
    }
    const tickHigh = probeHimekoBurn(0.8, false)
    const tickLow = probeHimekoBurn(0.4, false)
    out.push(t.ok('DOT.UNI.022 Himeko E2 +15% applies to Burn DoT turn-start ticks at ≤50% HP',
      tickHigh > 0 && tickLow > tickHigh && Math.abs(tickLow - tickHigh * 1.15) <= 2,
      `high=${tickHigh} low=${tickLow}`))
    const trigHigh = probeHimekoBurn(0.8, true)
    const trigLow = probeHimekoBurn(0.4, true)
    out.push(t.ok('DOT.UNI.023 Himeko E2 +15% applies to triggered Burn DoT damage at ≤50% HP',
      trigHigh > 0 && trigLow > trigHigh && Math.abs(trigLow - trigHigh * 1.15) <= 2,
      `high=${trigHigh} low=${trigLow}`))
  }

  // Black Swan Arcana turn-start tick splashes 180% ATK Wind DoT onto adjacent enemies
  // immediately (not a persistent Wind Shear debuff).
  {
    const sim = setup([{ kitId: 'blackswan', stats: { ...BASE, atk: 1800 } }], {
      enemy: { name: 'DoT Foe', count: 3, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Fire', 'Lightning', 'Physical', 'Wind', 'Quantum'], atk: 0 },
    })
    const bs = sim.roster.find(u => u.kitId === 'blackswan')!
    const foes = sim.livingEnemiesOf(bs)
    for (const e of foes) sim.removeDots(e, () => true)
    const middle = foes[1]!
    for (const n of [foes[0]!, foes[2]!]) {
      sim.applyDot(n, { kind: 'Arcana', elem: 'Wind', turns: 5, baseDmg: 400, sourceUnit: bs, stackCount: 5, maxStacks: 50 })
    }
    // clear the generator Arcana on adjacent targets? keep them as unrelated DoT for adjacency check
    sim.applyDot(middle, { kind: 'Arcana', elem: 'Wind', turns: 5, baseDmg: 500, sourceUnit: bs, stackCount: 7, maxStacks: 50 })
    const mark = evs(sim).length
    sim.takeTurn(middle)
    const splashes = evs(sim).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Arcana Splash')
    const adjIds = new Set([foes[0]!.id, foes[2]!.id])
    out.push(t.ok('DOT.UNI.024 Arcana turn-start tick splashes Wind DoT damage onto adjacent enemies',
      splashes.length === 2 && splashes.every(e => adjIds.has(String(e.targetId)) && e.sourceId === bs.id
        && e.attackType === 'dot' && e.element === 'Wind' && Number(e.payload?.amount ?? 0) > 0),
      splashes.map(e => `${e.targetId}:${e.payload?.amount}`).join(',')))
    out.push(t.ok('DOT.UNI.025 Arcana splash is immediate damage, not a Wind Shear debuff',
      foes.every(e => !e.dots.some(d => d.kind === 'WindShear' && d.sourceUnit?.id === bs.id)),
      foes.map(e => e.dots.map(d => d.kind).join('+') || '-').join(' | ')))
  }

  return out
}
