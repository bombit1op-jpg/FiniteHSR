/**
 * C79 Pearl — raw 150301-150304/150307/150308/150310/150320 + E1-E6.
 * Pins the CB↔Repellency pool (including global battle-start CB), the A2 dispels,
 * the E6 Technique Deep Learning, and the extra-turn CB/Punchline ownership.
 */
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { t, type Case } from '../suites'

const enemy: EnemySpec = { name: 'C79 Foe', count: 2, hp: 9_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 }
const ev = (sim: ReturnType<typeof prepareBattle>, type: string) => sim.logger.events.filter(e => e.type === type)
const p = (e: unknown): Record<string, unknown> => (e as { payload?: Record<string, unknown> }).payload ?? {}

export default (): Case[] => {
  const cases: Case[] = []

  // ---- battle-start Certified Banger feeds Repellency ----
  const base = prepareBattle({
    team: [
      { kitId: 'pearl', stats: { hp: 9000, atk: 500, def: 2400, spd: 100 } },
      { kitId: 'sparxie', stats: { hp: 9000, atk: 2000, def: 600, spd: 110 } },
    ],
    enemy, cycles: 1, seed: 7, log: { debug: 5 },
  })
  base.initBattle()
  const pearl = base.roster.find(u => u.kitId === 'pearl')!
  const mate = base.roster.find(u => u.kitId === 'sparxie')!
  cases.push(t.eq('Battle-start 20 CB converts to 4000 Repellency (200 per CB)', base.rt(pearl).pearlRep as number, 4000))

  // ---- A2: Skill and Enhanced Basic dispel one debuff from all allies ----
  const addDebuff = (u: typeof pearl) => base.addBuff(u, { id: 'pearl_probe_debuff', name: 'Probe Debuff', mods: [{ stat: 'atkPct', value: -0.2 }], turns: 2, debuff: true })
  const hasDebuff = (u: typeof pearl) => !!u.buffs.find(b => b.id === 'pearl_probe_debuff')
  addDebuff(pearl)
  addDebuff(mate)
  base.kits.get('pearl')!.perform(base, pearl, { kind: 'skill' }, base.rt(pearl))
  cases.push(t.ok('A2 Sensory Latitude: Skill dispels a debuff from all allies', !hasDebuff(pearl) && !hasDebuff(mate)))

  base.rt(pearl).pearlArchetype = mate.id
  base.rt(pearl).pearlDeep = 2
  base.addBuff(mate, { id: 'pearl_deep', name: 'Deep Learning', mods: [], turns: 999 })
  addDebuff(pearl)
  addDebuff(mate)
  const enhancedMark = base.logger.events.length
  base.kits.get('pearl')!.perform(base, pearl, { kind: 'basic' }, base.rt(pearl))
  const enhancedSlice = (base.logger.events.slice(enhancedMark) as Array<{ type: string; payload?: Record<string, unknown> }>)
  const enhancedHit = enhancedSlice.find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Brushstroke: Imagenate the Starry Night')
  cases.push(t.ok('A2 Sensory Latitude: Enhanced Basic dispels a debuff from all allies', !hasDebuff(pearl) && !hasDebuff(mate)))
  cases.push(t.eq('A Deep Learning charge is consumed by the Enhanced Basic', base.rt(pearl).pearlDeep as number, 1))
  cases.push(t.ok('Pearl uses the Elation-archetype enhanced Basic (Imagenate the Starry Night)', !!enhancedHit))
  cases.push(t.ok('Enhanced Basic heals allies and restores 1 SP',
    enhancedSlice.some(e => e.type === 'HEAL_APPLIED') && enhancedSlice.some(e => e.type === 'SP_GAIN')))
  // AI preference: while Deep Learning is active, a heal turn chooses Basic (the enhanced heal)
  // instead of spending SP on Skill — even with 5 SP and a wounded ally.
  base.rt(pearl).pearlDeep = 2
  base.rt(pearl).pearlArchetype = mate.id
  base.gainSp(5)
  pearl.hp = Math.round(pearl.maxHp * 0.5)
  const deepChoice = base.kits.get('pearl')!.decide(base, pearl, base.rt(pearl))
  cases.push(t.eq('Deep Learning active: Pearl prefers enhanced Basic over Skill for healing', deepChoice.kind, 'basic'))
  pearl.hp = pearl.maxHp

  // ---- 4+ Elation extra turn: temporary 30 CB / 60 Punchline belong to the Archetype ----
  const ult = prepareBattle({
    team: [
      { kitId: 'pearl', stats: { hp: 9000, atk: 500, def: 2400, spd: 100 }, energyStartFrac: 1 },
      { kitId: 'sparxie', stats: { hp: 9000, atk: 2000, def: 600, spd: 110 } },
      { kitId: 'yao_guang', stats: { hp: 9000, atk: 1500, def: 800, spd: 105 }, skillPriority: -1 },
      { kitId: 'silver_wolf_lv999', stats: { hp: 9000, atk: 1200, def: 700, spd: 115 } },
    ],
    enemy, cycles: 1, seed: 7, log: { debug: 5 },
  })
  ult.initBattle()
  const up = ult.roster.find(u => u.kitId === 'pearl')!
  const sw = ult.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  const swMmrBefore = Number(ult.rt(sw).swMmr ?? 0)
  up.energy = up.maxEnergy
  const repBefore = ult.rt(up).pearlRep as number
  const mark = ult.logger.events.length
  ult.kits.get('pearl')!.perform(ult, up, { kind: 'ult' }, ult.rt(up))
  const archId = ult.rt(up).pearlArchetype as string
  const archCb = ev(ult, 'RESOURCE_CHANGED').filter(e => p(e).resource === 'Certified Banger' && (e as { targetId?: string }).targetId === archId)
  const punch = (ult.logger.events.slice(mark) as Array<{ payload?: Record<string, unknown> }>)
    .filter(e => p(e).resource === 'Punchline')
  cases.push(t.eq('Pearl\'s Ult Repellency gain is its own #3=20 CB, not the Archetype #8=30 CB',
    (ult.rt(up).pearlRep as number) - repBefore, 4000))
  cases.push(t.ok('The Aesthetic Archetype gains then loses the temporary #8=30 CB',
    archCb.some(e => p(e).action === 'gain' && p(e).amount === 30) && archCb.some(e => p(e).action === 'lose' && p(e).amount === 30),
    archCb.map(e => `${p(e).action}:${p(e).amount}`).join(',')))
  cases.push(t.ok('The temporary #7=60 Punchline is granted then removed',
    punch.some(e => p(e).action === 'gain' && p(e).amount === 60) && punch.some(e => p(e).action === 'spend' && p(e).amount === 60),
    punch.map(e => `${p(e).action}:${p(e).amount}`).join(',')))
  cases.push(t.ok('Pearl Ult temporary Punchline feeds Silver Wolf Hidden MMR even off-target',
    Number(ult.rt(sw).swMmr ?? 0) - swMmrBefore >= 60,
    `mmr ${swMmrBefore} -> ${ult.rt(sw).swMmr}`))

  // ---- Deep Learning Ice Elation DMG belongs to Pearl; Dissolve only hits the attack target ----
  {
    const d = prepareBattle({
      team: [
        { kitId: 'pearl', stats: { hp: 9000, atk: 500, def: 2400, spd: 100 } },
        { kitId: 'sparxie', stats: { hp: 9000, atk: 2000, def: 600, spd: 110 } },
      ],
      enemy: { ...enemy, count: 2 }, cycles: 1, seed: 7, log: { debug: 5 },
    })
    d.initBattle()
    const dp = d.roster.find(u => u.kitId === 'pearl')!
    const ds = d.roster.find(u => u.kitId === 'sparxie')!
    const foes = d.roster.filter(u => u.side === 'enemy')
    d.rt(dp).pearlArchetype = ds.id
    d.rt(dp).pearlDeep = 1
    d.rt(dp).pearlElPct = 0.4
    d.addBuff(ds, { id: 'pearl_deep', name: 'Deep Learning', mods: [], turns: 999 })
    // Dissolve Reason is consumed by Pearl's own enhanced Basic ATK next.
    d.addBuff(dp, { id: 'pearl_el', name: 'Dissolve Reason into Elation', mods: [], turns: 2 })
    const m = d.logger.events.length
    d.kits.get('pearl')!.perform(d, dp, { kind: 'basic' }, d.rt(dp))
    const slice = d.logger.events.slice(m) as Array<{ type: string; source?: string; target?: string; element?: string; payload?: Record<string, unknown> }>
    const deep = slice.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Deep Learning')
    const dissolve = slice.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Dissolve Reason into Elation')
    const enhanced = slice.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Brushstroke: Imagenate the Starry Night')
    cases.push(t.ok('Deep Learning additional Ice Elation DMG is attributed to Pearl',
      deep.length > 0 && deep.every(e => e.source === dp.name && e.element === 'Ice'),
      `${deep.map(e => `${e.source}/${e.element}`).join(',')}`))
    cases.push(t.ok('Enhanced Basic is Pearl-owned AoE and does not wait for the Archetype attack',
      enhanced.length >= 2 && enhanced.every(e => e.source === dp.name && e.element === 'Ice'),
      `${enhanced.map(e => `${e.source}/${e.target}`).join(',')}`))
    cases.push(t.ok('Dissolve Reason deals corresponding-Type Elation DMG only to the attack target',
      dissolve.length > 0 && dissolve.every(e => e.target === foes[0]!.name && e.element === 'Ice'),
      `${dissolve.map(e => `${e.target}/${e.element}`).join(',')}`))
  }
  // Non-Elation Aesthetic Archetype: Pearl's enhanced Basic becomes Render the Great Wave.
  {
    const d = prepareBattle({
      team: [
        { kitId: 'pearl', stats: { hp: 9000, atk: 500, def: 2400, spd: 100 } },
        { kitId: 'danheng', stats: { hp: 9000, atk: 2000, def: 600, spd: 110 } },
      ],
      enemy: { ...enemy, count: 1 }, cycles: 1, seed: 7, log: { debug: 5 },
    })
    d.initBattle()
    const dp = d.roster.find(u => u.kitId === 'pearl')!
    const dh = d.roster.find(u => u.kitId === 'danheng')!
    d.rt(dp).pearlArchetype = dh.id
    d.rt(dp).pearlDeep = 1
    d.addBuff(dh, { id: 'pearl_deep', name: 'Deep Learning', mods: [], turns: 999 })
    const m = d.logger.events.length
    d.kits.get('pearl')!.perform(d, dp, { kind: 'basic' }, d.rt(dp))
    const slice = d.logger.events.slice(m) as Array<{ type: string; payload?: Record<string, unknown> }>
    cases.push(t.ok('Non-Elation archetype turns Pearl Basic into Render the Great Wave',
      slice.some(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Brushstroke: Render the Great Wave')))
  }

  // ---- E6 Technique Deep Learning also carries the RES PEN ----
  const tech = prepareBattle({
    team: [
      { kitId: 'pearl', eidolon: 6, stats: { hp: 9000, atk: 500, def: 2400, spd: 100 } },
      { kitId: 'sparxie', stats: { hp: 9000, atk: 2000, def: 600, spd: 110 } },
    ],
    enemy, cycles: 1, seed: 7, techniques: ['pearl'], log: { debug: 5 },
  })
  tech.initBattle()
  const tp = tech.roster.find(u => u.kitId === 'pearl')!
  const ts = tech.roster.find(u => u.kitId === 'sparxie')!
  cases.push(t.ok('E6: the Technique\'s Deep Learning grants the +20% All-Type RES PEN to allies',
    !!tp.buffs.find(b => b.id === 'pearl_e6') && !!ts.buffs.find(b => b.id === 'pearl_e6')))

  // ---- A2 "up to 50 CB" budget (5 per ally turn) ----
  {
    const pk = base.kits.get('pearl')!
    base.rt(pearl).pearlRep = 0
    base.rt(pearl).pearlA2Gain = 0
    for (let i = 0; i < 12; i++) pk.onAllyTurnStart!(base, mate, base.rt(pearl))
    cases.push(t.eq('A2 ally-turn CB gain is capped at 50 per Pearl turn', base.rt(pearl).pearlRep as number, 10000))
  }

  // ---- A3 Aesthetic Firewall re-arms after Pearl's Ultimate ----
  {
    const pk = ult.kits.get('pearl')!
    const arch = ult.find(archId)!
    const e0 = up.energy
    pk.onAllyUlt!(ult, arch, ult.rt(up))
    cases.push(t.ok('A3 Aesthetic Firewall grants +90 Energy to Pearl on the Archetype ult',
      up.energy > e0 && (ult.rt(up).pearlFirewall as number) === 0))
    up.energy = up.maxEnergy
    pk.perform(ult, up, { kind: 'ult' }, ult.rt(up))
    cases.push(t.eq('A3 re-arms on Pearl\'s next Ultimate', ult.rt(up).pearlFirewall as number, 1))
  }

  return cases
}
