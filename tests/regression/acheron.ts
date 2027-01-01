/**
 * C54 Acheron — 130804: when any unit inflicts a debuff "while using their
 * ability", Slashed Dream +1 and Crimson Knot +1, but only once per ability
 * use. A multi-target debuff must not feed Acheron once per enemy.
 */
import { prepareBattle } from '../../src/core/battle'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 110, critRate: 0, critDmg: 0.5, ehr: 1 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'acheron', energyStartFrac: 0, stats }, { kitId: 'pela', stats }],
    enemy: mob({ hp: 1e9, count: 2, toughness: 300, weaknesses: ['Lightning'] }),
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const acheron = sim.roster.find(x => x.kitId === 'acheron')!
  const pela = sim.roster.find(x => x.kitId === 'pela')!
  const foes = sim.roster.filter(x => x.side === 'enemy')
  const ckTotal = () => foes.reduce((n, e) => n + (e.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0), 0)
  const sdBefore = (sim.rt(acheron).sd as number) ?? 0
  const ckBefore = ckTotal()
  sim.newAttack()
  for (const e of foes) {
    sim.applyDebuff(pela, e, 1.0, () => sim.addBuff(e, {
      id: 'probe_debuff', name: 'Probe DEF↓', mods: [{ stat: 'defRed', value: 0.1 }], turns: 2, debuff: true,
    }), 'Probe DEF↓')
  }
  const sdAfter = (sim.rt(acheron).sd as number) ?? 0
  const ckAfter = ckTotal()
  const out: Case[] = [
    t.eq('One ability feeding two enemies grants Slashed Dream once', sdAfter - sdBefore, 1),
    t.eq('One ability feeding two enemies grants one Crimson Knot', ckAfter - ckBefore, 1),
  ]

  // Debuff applied through addBuff (not applyDebuff), refreshed in a later ability, and DoTs:
  // every ability that lands or refreshes a debuff on an enemy feeds Acheron once.
  {
    const a = prepareBattle({
      team: [{ kitId: 'acheron', energyStartFrac: 0, stats }, { kitId: 'pela', stats }],
      enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Lightning'] }),
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    a.initBattle()
    const ach = a.roster.find(x => x.kitId === 'acheron')!
    const pela = a.roster.find(x => x.kitId === 'pela')!
    const foe = a.roster.find(x => x.side === 'enemy')!
    const sd = () => (a.rt(ach).sd as number) ?? 0
    const ck = () => foe.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0
    let s0 = sd(), c0 = ck()
    a.newAttack()
    a.addBuff(foe, { id: 'probe_def', name: 'Probe DEF↓', mods: [{ stat: 'defRed', value: 0.1 }], turns: 2, debuff: true, sourceId: pela.id })
    out.push(t.ok('A direct addBuff debuff feeds Slashed Dream +1 and Crimson Knot +1', sd() - s0 === 1 && ck() - c0 === 1, `sd=${s0}->${sd()} ck=${c0}->${ck()}`))
    a.addBuff(foe, { id: 'probe_def', name: 'Probe DEF↓', mods: [{ stat: 'defRed', value: 0.1 }], turns: 2, debuff: true, sourceId: pela.id })
    out.push(t.ok('Refreshing the same debuff inside one ability still counts once', sd() - s0 === 1, `sd=${sd()}`))
    a.newAttack()
    a.addBuff(foe, { id: 'probe_def', name: 'Probe DEF↓', mods: [{ stat: 'defRed', value: 0.1 }], turns: 2, debuff: true, sourceId: pela.id })
    out.push(t.ok('Refreshing a debuff in a new ability feeds Acheron again', sd() - s0 === 2, `sd=${sd()}`))
    s0 = sd(); c0 = ck()
    a.newAttack()
    a.applyDot(foe, { kind: 'Burn', elem: 'Fire', baseDmg: 100, turns: 2, sourceUnit: pela })
    out.push(t.ok('Applying a DoT feeds Slashed Dream +1 and Crimson Knot +1', sd() - s0 === 1 && ck() - c0 === 1, `sd=${s0}->${sd()} ck=${c0}->${ck()}`))
  }

  // Acheron's own Skill: skill text +1 SD and #3 CK, plus the talent trigger for its Crimson Knot.
  {
    const a = prepareBattle({
      team: [{ kitId: 'acheron', energyStartFrac: 0, stats }],
      enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Lightning'] }),
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    a.initBattle()
    const ach = a.roster.find(x => x.kitId === 'acheron')!
    const foe = a.roster.find(x => x.side === 'enemy')!
    const sd = () => (a.rt(ach).sd as number) ?? 0
    const ck = () => foe.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0
    const s0 = sd(), c0 = ck()
    a.setCurrentActor(ach)
    a.newAttack()
    a.kits.get('acheron')!.perform!(a, ach, { kind: 'skill' }, a.rt(ach))
    a.setCurrentActor(undefined)
    out.push(t.ok('Acheron Skill grants its own SD/CK and the talent debuff trigger (SD +2, CK +2)',
      sd() - s0 === 2 && ck() - c0 === 2, `sd=${s0}->${sd()} ck=${c0}->${ck()}`))
  }

  // Basic deals damage only — no Slashed Dream (raw 130801).
  {
    const a = prepareBattle({
      team: [{ kitId: 'acheron', energyStartFrac: 0, stats }],
      enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Lightning'] }),
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    a.initBattle()
    const ach = a.roster.find(x => x.kitId === 'acheron')!
    const kit = a.kits.get('acheron')!
    a.setCurrentActor(ach)
    ;(a.rt(ach) as { sd?: number }).sd = 0
    a.newAttack()
    kit.perform!(a, ach, { kind: 'basic' }, a.rt(ach))
    out.push(t.ok('Basic ATK grants no Slashed Dream', ((a.rt(ach).sd as number) ?? 0) === 0, `sd=${a.rt(ach).sd}`))
    a.setCurrentActor(undefined)
  }

  // Overflow above 9 becomes Quadrivalent Ascendance stacks (Red Oni), max 3.
  {
    const a = prepareBattle({
      team: [{ kitId: 'acheron', energyStartFrac: 0, stats }],
      enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Lightning'] }),
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    a.initBattle()
    const ach = a.roster.find(x => x.kitId === 'acheron')!
    const kit = a.kits.get('acheron')!
    a.setCurrentActor(ach)
    ;(a.rt(ach) as { sd?: number; achQa?: number }).sd = 8
    ;(a.rt(ach) as { sd?: number; achQa?: number }).achQa = 0
    a.newAttack()
    kit.perform!(a, ach, { kind: 'skill' }, a.rt(ach))
    const rt = a.rt(ach) as { sd?: number; achQa?: number }
    out.push(t.ok('Skill caps Slashed Dream at 9 and turns overflow into Quadrivalent Ascendance',
      rt.sd === 9 && rt.achQa === 1, `sd=${rt.sd} qa=${rt.achQa}`))
    a.setCurrentActor(undefined)
  }

  // During the Ultimate no Slashed Dream / Crimson Knot is generated; technique grants 1 SD/CK
  // only after the Ultimate finishes.
  {
    const a = prepareBattle({
      team: [{ kitId: 'acheron', energyStartFrac: 0, stats }],
      enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Lightning'] }),
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    a.initBattle()
    const ach = a.roster.find(x => x.kitId === 'acheron')!
    const foe = a.roster.find(x => x.side === 'enemy')!
    const kit = a.kits.get('acheron')!
    a.setCurrentActor(ach)
    ;(a.rt(ach) as { sd?: number }).sd = 9
    a.newAttack()
    kit.perform!(a, ach, { kind: 'ult' }, a.rt(ach))
    const rt = a.rt(ach) as { sd?: number }
    const ckAfter = foe.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0
    out.push(t.ok('Ultimate clears Crimson Knot and does not feed Slashed Dream without the technique',
      rt.sd === 0 && ckAfter === 0, `sd=${rt.sd} ck=${ckAfter}`))
    a.setCurrentActor(undefined)
  }

  return out
}
