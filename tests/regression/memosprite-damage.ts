/**
 * Memosprite damage audit (Castorice / Evernight / Robin • Summeretto / Hyacine team):
 * - Netherwing's Wings Sweep belongs to the wing and uses its live buffs (West Wind, E1, Zone).
 * - Evernight's Evey mirrors Evernight CRIT live and keeps its own memosprite CRIT DMG buffs.
 * - Summer Songbirds mirror Robin's CRIT live (trace not double-counted).
 * - Fever Zone DEF ignore reaches ally memosprites, including ones summoned after Fever starts.
 * - Evernight E1 is live on an ally memosprite summoned between Evernight turns.
 * - Evey's Ultimate refreshes her owner-derived Max HP before its damage resolves.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { castoriceKit, evernightKit, robinSummerettoKit } from '../../src/core/kits/remembrance'
import { case_, type Case } from '../suites'

type Any = any

const FOE = {
  name: 'Memo Damage Foe', count: 1, hp: 20_000_000, spd: 50, level: 80, toughness: 300,
  weaknesses: ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as never,
  res: {}, atk: 100,
}

function battle(team: Any[], enemy: Any = FOE): Any {
  const sim = prepareBattle({ team, enemy, cycles: 1, seed: 7, log: { debug: 7 } } as never)
  sim.initBattle()
  return sim
}

function charOf(sim: Any, kitId: string): Any {
  return sim.roster.find((u: Any) => u.kind === 'char' && u.kitId === kitId)!
}

function member(kitId: string, over: Any = {}): Any {
  return {
    kitId, traces: false,
    levels: { basic: 6, skill: 10, ult: 10, talent: 10 },
    ...over,
  }
}

export default (): Case[] => {
  const out: Case[] = []

  {
    // Wings Sweep: source is Netherwing (not Castorice) and carries the wing's own DMG buffs.
    const run = (wingBonus: number) => {
      const sim = battle([member('castorice')])
      const c = charOf(sim, 'castorice')
      const rt = sim.rt(c)
      rt.newbud = 34000
      castoriceKit.perform!(sim, c, { kind: 'ult' }, rt)
      const nw = sim.find(`nw_${c.id}`)!
      if (wingBonus > 0) sim.addBuff(nw, { id: 'probe_wing_dmg', name: 'Wing DMG probe', mods: [{ stat: 'dmgAll', value: wingBonus }], turns: Infinity })
      const from = sim.logger.events.length
      castoriceKit.onSummonTurn!(sim, nw, c, rt)
      const wingHits = sim.logger.events.slice(from)
        .filter((e: Any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Wings Sweep the Ruins')
      return { sim, nw, wingHits, total: wingHits.reduce((n: number, e: Any) => n + Number(e.payload?.amount ?? 0), 0) }
    }
    const base = run(0)
    const boosted = run(2)
    out.push(case_('MEMO.AUDIT.001 Wings Sweep is attributed to Netherwing, not Castorice',
      base.wingHits.length > 0 && base.wingHits.every((e: Any) => e.sourceId === base.nw.id),
      JSON.stringify(base.wingHits.map((e: Any) => [e.sourceId, e.payload?.amount]))))
    out.push(case_('MEMO.AUDIT.002 Wings Sweep uses Netherwing buffs (wing +200% DMG raises its damage)',
      boosted.total > base.total * 1.5,
      `base=${base.total} boosted=${boosted.total}`))
  }

  {
    // Evernight: Evey mirrors owner CRIT live, keeps Evey-only CRIT DMG buffs, and ult refreshes HP first.
    const sim = battle([member('evernight', { stats: { hp: 60000, atk: 2000, def: 1200, spd: 130 }, eidolon: 2 })])
    const e = charOf(sim, 'evernight')
    const eve = sim.find(`evey_${e.id}`)!
    const ownerBefore = eff(e).critDmg
    const eveBefore = eff(eve).critDmg
    sim.addBuff(e, { id: 'probe_owner_cd', name: 'Owner CRIT DMG probe', mods: [{ stat: 'critDmg', value: 0.5 }], turns: Infinity })
    const liveEve = eff(eve).critDmg
    out.push(case_('MEMO.AUDIT.003 Evey follows Evernight CRIT DMG live after summon',
      Math.abs(liveEve - (eveBefore + 0.5)) < 1e-9 && Math.abs(eff(e).critDmg - (ownerBefore + 0.5)) < 1e-9,
      `before=${eveBefore} after=${liveEve} owner=${eff(e).critDmg}`))

    sim.addBuff(eve, { id: 'probe_evey_cd', name: 'Evey-only CRIT DMG probe', mods: [{ stat: 'critDmg', value: 0.75 }], turns: Infinity })
    const cdWithOwnBefore = eff(eve).critDmg
    sim.turns.summonTurn(eve)
    const cdWithOwnAfter = eff(eve).critDmg
    out.push(case_('MEMO.AUDIT.004 Evey turn refresh keeps memosprite-only CRIT DMG buffs',
      Math.abs(cdWithOwnAfter - cdWithOwnBefore) < 1e-9 && Math.abs(cdWithOwnAfter - (eff(e).critDmg + 0.75)) < 1e-9,
      `before=${cdWithOwnBefore} after=${cdWithOwnAfter} owner=${eff(e).critDmg}`))

    const oldHp = eve.maxHp
    sim.addBuff(e, { id: 'probe_owner_hp', name: 'Owner Max HP probe', mods: [{ stat: 'hpPct', value: 1.0 }], turns: Infinity })
    e.energy = e.maxEnergy
    const from = sim.logger.events.length
    evernightKit.perform!(sim, e, { kind: 'ult' }, sim.rt(e))
    const ultHit = sim.logger.events.slice(from)
      .find((ev: Any) => ev.type === 'DAMAGE_DEALT' && ev.payload?.label === 'O Wakeful World, Goodnight')
    out.push(case_('MEMO.AUDIT.005 Evey Ultimate refreshes owner-derived Max HP before dealing damage',
      !!ultHit && Number(ultHit.payload?.statValue) === eve.maxHp && eve.maxHp > oldHp,
      `oldHp=${oldHp} newMaxHp=${eve.maxHp} statValue=${ultHit?.payload?.statValue}`))
  }

  {
    // Evernight E1 applies to an ally memosprite summoned after Evernight's turn already started.
    const sim = battle([
      member('evernight', { stats: { hp: 30000, atk: 1500, def: 800, spd: 130 }, eidolon: 1 }),
      member('castorice', { stats: { hp: 30000, atk: 1500, def: 800, spd: 100 } }),
    ])
    const c = charOf(sim, 'castorice')
    const rt = sim.rt(c)
    rt.newbud = 34000
    castoriceKit.perform!(sim, c, { kind: 'ult' }, rt)
    const nw = sim.find(`nw_${c.id}`)!
    const e1 = nw.buffs.find((b: Any) => b.id === 'ev_e1' && b.mods.some((m: Any) => m.stat === 'dmgAll' && m.value > 0))
    out.push(case_('MEMO.AUDIT.006 Evernight E1 reaches a newly summoned ally memosprite immediately',
      !!e1, JSON.stringify(nw.buffs.map((b: Any) => [b.id, b.mods.find((m: Any) => m.stat === 'dmgAll')?.value]))))
  }

  {
    // Robin • Summeretto: Songbirds mirror Robin's live CRIT, and the Fever Zone reaches memosprites.
    const sim = battle([
      member('robin_summeretto', { stats: { hp: 8000, atk: 1800, def: 800, spd: 120, critRate: 0.7, critDmg: 1.5 }, eidolon: 1 }),
      member('castorice', { stats: { hp: 9000, atk: 1800, def: 800, spd: 100 } }),
    ])
    const r = charOf(sim, 'robin_summeretto')
    const c = charOf(sim, 'castorice')
    sim.sp = 5
    robinSummerettoKit.perform!(sim, r, { kind: 'skill' }, sim.rt(r))
    const bird = sim.find(`bird_${r.id}`)!
    out.push(case_('MEMO.AUDIT.007 Summer Songbirds mirror Robin CRIT Rate/DMG without double-counting the trace',
      Math.abs(eff(bird).critRate - eff(r).critRate) < 1e-9 && Math.abs(eff(bird).critDmg - eff(r).critDmg) < 1e-9,
      `bird=${eff(bird).critRate}/${eff(bird).critDmg} robin=${eff(r).critRate}/${eff(r).critDmg}`))

    sim.addBuff(r, { id: 'probe_robin_cr', name: 'Robin CRIT Rate probe', mods: [{ stat: 'critRate', value: 0.2 }], turns: Infinity })
    out.push(case_('MEMO.AUDIT.008 Summer Songbirds follow Robin CRIT Rate live after summon',
      Math.abs(eff(bird).critRate - eff(r).critRate) < 1e-9,
      `bird=${eff(bird).critRate} robin=${eff(r).critRate}`))

    const foe = sim.livingEnemiesOf(r)[0]!
    for (let i = 0; i < 6; i++) robinSummerettoKit.onAfterAttack!(sim, c, foe, 'skill', sim.rt(c), 100)
    const birdZone = bird.buffs.find((b: Any) => b.id === 'rsu_zone')
    out.push(case_('MEMO.AUDIT.009 Fever Zone DEF ignore is applied to ally memosprites',
      sim.rt(r).fever === true && !!birdZone && birdZone.mods.some((m: Any) => m.stat === 'defIgnore' && m.value > 0),
      `fever=${sim.rt(r).fever} birdZone=${JSON.stringify(birdZone?.mods)}`))

    const rt = sim.rt(c)
    rt.newbud = 34000
    castoriceKit.perform!(sim, c, { kind: 'ult' }, rt)
    const nw = sim.find(`nw_${c.id}`)!
    const wingZone = nw.buffs.find((b: Any) => b.id === 'rsu_zone')
    out.push(case_('MEMO.AUDIT.010 A memosprite summoned during Fever receives the Zone DEF ignore',
      !!wingZone && wingZone.mods.some((m: Any) => m.stat === 'defIgnore' && m.value > 0),
      `wingZone=${JSON.stringify(wingZone?.mods)}`))
  }

  return out
}
