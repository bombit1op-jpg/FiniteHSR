/**
 * C76 Cyrene — Recollection overflow (24 + 27), Verse ◦ Vow ∞ enters Ripples,
 * and the enhanced Basic gains Recollection and hits single + all enemies.
 */
import { prepareBattle } from '../../src/core/battle'
import { cyreneMemoSkillLevel } from '../../src/core/kit'
import { eff } from '../../src/core/combat/StatResolver'
import { mult } from '../../src/core/progression'
import { t, type Case } from '../suites'

const setup = () => {
  const sim = prepareBattle({
    team: [{ kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } }],
    enemy: { name: 'C76 Foe', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const cy = sim.roster.find(u => u.kitId === 'cyrene')!
  return { sim, cy, kit: sim.kits.get('cyrene')! }
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const { sim, cy, kit } = setup()
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'basic', targetId: sim.livingEnemiesOf(cy)[0].id }, sim.rt(cy))
    cases.push(t.eq('Recollection can overflow above 24 by up to 3', sim.rt(cy).cyRec, 25))
    sim.rt(cy).cyRec = 50
    kit.perform(sim, cy, { kind: 'basic', targetId: sim.livingEnemiesOf(cy)[0].id }, sim.rt(cy))
    cases.push(t.eq('Recollection absolute cap is 27', sim.rt(cy).cyRec, 27))
  }

  {
    const { sim, cy, kit } = setup()
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const demi = sim.roster.find(u => u.name === 'Demiurge')
    cases.push(t.ok('Verse ◦ Vow ∞ enters Ripples and summons Demiurge',
      sim.rt(cy).cyRipples === true && !!demi && sim.rt(cy).cyRec === 12,
      `ripples=${String(sim.rt(cy).cyRipples)} demi=${!!demi} rec=${sim.rt(cy).cyRec}`))
    const mark = sim.logger.events.length
    kit.perform(sim, cy, { kind: 'basic', targetId: sim.livingEnemiesOf(cy)[0].id }, sim.rt(cy))
    const hits = (sim.logger.events.slice(mark) as any[]).filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload?.label).startsWith('To Love and Tomorrow'))
    const labels = new Set(hits.map(e => e.payload.label))
    cases.push(t.ok('Ripples Basic gains 3 Recollection and hits single + AoE',
      sim.rt(cy).cyRec === 15 && labels.has('To Love and Tomorrow (single)') && labels.has('To Love and Tomorrow (AoE)'),
      `rec=${sim.rt(cy).cyRec} hits=${[...labels].join(',')}`))
  }

  {
    const { sim, cy } = setup()
    sim.rt(cy).cyRec = 24
    sim.charTurn(cy)
    const ultimates = sim.logger.events.filter(e =>
      e.type === 'ACTION_START' && e.sourceId === cy.id && e.payload?.action === 'ultimate').length
    cases.push(t.ok('Verse ◦ Vow ∞ immediately enables Reunion at First Sight',
      ultimates === 2 && sim.rt(cy).cyRec === 3, `ultimates=${ultimates} rec=${sim.rt(cy).cyRec}`))
  }

  // Entering Ripples fills every teammate's Energy before activating their Ultimates.
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'seele', stats: { hp: 6000, atk: 2000, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C76 Ally', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Quantum'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ally = sim.roster.find(u => u.kitId === 'seele')!
    sim.rt(cy).cyRec = 24
    ally.energy = 0
    sim.charTurn(cy)
    const allyUlt = sim.logger.events.some(e => e.type === 'ACTION_START' && e.sourceId === ally.id && e.payload?.action === 'ultimate')
    const fillLog = sim.logLines.some(l => l.includes('Energy set to max'))
    cases.push(t.ok('Ripples fills a teammate Energy bar to max', fillLog))
    cases.push(t.ok('A teammate at 0 Energy still activates their Ultimate from Ripples', allyUlt))
  }

  // ---- Basic and Enhanced Basic honor the designated enemy ----
  {
    const { sim, cy, kit } = setup()
    const [e0, e1] = sim.livingEnemiesOf(cy)
    e0.hp = 100
    e1.hp = 4_000_000
    const mark = sim.logger.events.length
    kit.perform(sim, cy, { kind: 'basic', targetId: e1.id }, sim.rt(cy))
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; targetId?: string; payload?: Record<string, unknown> }>
    const hit = evs.find(e => e.type === 'HIT_START' && e.payload?.label === 'Lo, Hope Takes Flight!')
    cases.push(t.eq('Basic hits designated target instead of lowest HP', hit?.targetId, e1.id))
    sim.rt(cy).cyRipples = true
    const mark2 = sim.logger.events.length
    kit.perform(sim, cy, { kind: 'basic', targetId: e1.id }, sim.rt(cy))
    const evs2 = sim.logger.events.slice(mark2) as Array<{ type: string; targetId?: string; payload?: Record<string, unknown> }>
    const single = evs2.find(e => e.type === 'HIT_START' && e.payload?.label === 'To Love and Tomorrow (single)')
    cases.push(t.eq('Enhanced Basic single hit follows designated target', single?.targetId, e1.id))
  }

  // ---- Ultimate cleanses debuffs, summon dispels ally CC, Demiurge HP mirrors; Verse once per battle ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'seele', stats: { hp: 6000, atk: 2000, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C76 Dispel', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ally = sim.roster.find(u => u.kitId === 'seele')!
    const kit = sim.kits.get('cyrene')!
    sim.addBuff(cy, { id: 'dominance', name: 'Dominance', mods: [], turns: 2, debuff: true })
    sim.addBuff(cy, { id: 'test_debuff', name: 'Test Debuff', mods: [], turns: 2, debuff: true })
    sim.applyDot(cy, { kind: 'Freeze', elem: 'Ice', turns: 2, baseDmg: 10 })
    sim.addBuff(ally, { id: 'dominance', name: 'Dominance', mods: [], turns: 2, debuff: true })
    sim.addBuff(ally, { id: 'slow_test', name: 'Slow Test', mods: [], turns: 2, debuff: true })
    sim.applyDot(ally, { kind: 'Freeze', elem: 'Ice', turns: 2, baseDmg: 10 })
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    cases.push(t.ok('Ultimate dispels all debuffs from Cyrene (buff + Freeze DoT)',
      cy.buffs.every(b => b.debuff !== true) && !cy.dots.some(d => d.kind === 'Freeze')))
    cases.push(t.ok('Demiurge summon dispels ally CC but keeps non-CC debuff',
      !ally.buffs.some(b => b.id === 'dominance') && !ally.dots.some(d => d.kind === 'Freeze') &&
      ally.buffs.some(b => b.id === 'slow_test')))
    const demi = sim.roster.find(u => u.name === 'Demiurge')!
    const ratioDiff = () => Math.abs((demi.hp / demi.maxHp) - (cy.hp / cy.maxHp))
    cases.push(t.ok('Demiurge starts with Cyrene HP percentage', !!demi && ratioDiff() < 0.002, `cy=${cy.hp}/${cy.maxHp} demi=${demi?.hp}/${demi?.maxHp}`))
    const demiBefore = demi.hp
    const cyLost = sim.hpDamage(cy, 2400, 'normal').hpLoss
    sim.fireAllyHpLoss(cy, cyLost)
    cases.push(t.ok('Demiurge HP percentage mirrors Cyrene HP loss', demi.hp < demiBefore && ratioDiff() < 0.002, `cy=${cy.hp}/${cy.maxHp} demi=${demi.hp}/${demi.maxHp}`))
    sim.heal(cy, 1200, cy)
    cases.push(t.ok('Demiurge HP percentage mirrors Cyrene healing', ratioDiff() < 0.002, `cy=${cy.hp}/${cy.maxHp} demi=${demi.hp}/${demi.maxHp}`))
    // Verse once per battle guard
    sim.rt(cy).cyRipples = false
    sim.rt(cy).cyRec = 24
    const ultra = kit.ultActivation as { kind: 'ready'; check: (sim: any, u: any, ctx: any) => boolean }
    cases.push(t.ok('Verse cannot be activated a second time in one battle', ultra.check(sim, cy, sim.rt(cy)) === false))
  }

  // ---- Demiurge continuous-effect decay after its ability ----
  {
    const sim = prepareBattle({
      team: [{ kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } }],
      enemy: { name: 'C76 Decay', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const kit = sim.kits.get('cyrene')!
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const demi = sim.roster.find(u => u.name === 'Demiurge')!
    sim.addBuff(demi, { id: 'test_cont', name: 'Test Continuous', mods: [], turns: 2 })
    kit.perform(sim, demi, { kind: 'basic' }, sim.rt(demi))
    const b = demi.buffs.find(x => x.id === 'test_cont')
    cases.push(t.eq('After Demiurge uses an ability, timed Continuous Effect -1 turn', b?.turns, 1))
  }

  // ---- Minuet toughness 10 (raw stance 30/3), Ode to Ego bounce has no toughness ----
  {
    const sim = prepareBattle({
      team: [{ kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } }],
      enemy: { name: 'C76 Tough', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Ice'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const foe = sim.livingEnemiesOf(cy)[0]
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    cases.push(t.eq('Minuet of Blooms and Plumes reduces 10 Toughness (AoE stance 30/3)', foe.toughness, 90))
  }
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'boothill', stats: { hp: 6000, atk: 2000, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C76 Bounce', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Ice', 'Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const kit = sim.kits.get('cyrene')!
    const foe = sim.livingEnemiesOf(cy)[0]
    sim.rt(cy).cyDistinct = new Set(['boothill'])
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const demi = sim.roster.find(u => u.name === 'Demiurge')!
    const beforeMinuet = foe.toughness
    sim.rt(cy).cyDemiMinuet = true
    kit.perform(sim, demi, { kind: 'basic' }, sim.rt(demi))
    cases.push(t.eq('Minuet + Ode to Ego bounce strips only Minuet 10 Toughness', beforeMinuet - foe.toughness, 10))
  }

  // ---- Ode to Genesis: ATK/CRIT on TB and Mem, Enhanced Basic triggers Demiurge Minuet ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'trailblazer_remembrance', stats: { hp: 5000, atk: 1200, def: 700, spd: 110 } },
      ],
      enemy: { name: 'C76 Genesis', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const tb = sim.roster.find(u => u.kitId === 'trailblazer_remembrance')!
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const demi = sim.roster.find(u => u.name === 'Demiurge')!
    const ode = tb.buffs.find(b => b.id === 'cy_ode')
    const gen = tb.buffs.find(b => b.id === 'tb_ode_genesis')
    const expectedAtk = Math.round(eff(demi).hp * mult('cyrene', 'mem_skill_en2', 10))
    const expectedCr = eff(demi).critRate * mult('cyrene', 'mem_skill_en2_a2', 10)
    cases.push(t.ok('Ode to Genesis applied as special effect (no generic dmgAll)',
      ode?.name === 'Ode to Genesis' && ode.mods.length === 0 && gen !== undefined))
    cases.push(t.eq('Ode to Genesis ATK = 22.4% of Demiurge MaxHP', gen?.mods.find(m => m.stat === 'atkFlat')?.value, expectedAtk))
    cases.push(t.ok('Ode to Genesis CRIT Rate = 100.8% of Demiurge CRIT Rate',
      Math.abs((gen?.mods.find(m => m.stat === 'critRate')?.value ?? 0) - expectedCr) < 1e-9, `${gen?.mods.find(m => m.stat === 'critRate')?.value} vs ${expectedCr}`))
    // summon Mem through TB Skill and check it copies the boosted ATK/CRIT
    sim.spendSp(1)
    sim.kits.get('trailblazer_remembrance')!.perform(sim, tb, { kind: 'skill' }, sim.rt(tb))
    const mem = sim.roster.find(u => u.name === 'Mem')!
    cases.push(t.ok('Ode to Genesis also applies to Mem (ATK copied, CRIT mirrored)',
      !!mem && eff(mem).critRate >= eff(tb).critRate - 1e-9 && eff(mem).atk > 1000,
      `memAtk=${eff(mem)?.atk} memCR=${eff(mem)?.critRate} tbCR=${eff(tb).critRate}`))
    // Trigger TB Enhanced Basic -> Demiurge auto Minuet
    sim.rt(tb).tbRemEpic = 1
    const mark = sim.logger.events.length
    sim.kits.get('trailblazer_remembrance')!.perform(sim, tb, { kind: 'basic' }, sim.rt(tb))
    const minuet = (sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .some(e => e.type === 'HIT_START' && e.payload?.label === 'Minuet of Blooms and Plumes')
    cases.push(t.ok('TB Enhanced Basic triggers Demiurge extra turn + Minuet', minuet))
  }

  // ---- Future for teammate memosprite on summon (A1), never consumed from memosprite ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'aglaea', stats: { hp: 6000, atk: 1800, def: 800, spd: 140 } },
      ],
      enemy: { name: 'C76 Mem', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Lightning'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ag = sim.roster.find(u => u.kitId === 'aglaea')!
    sim.kits.get('aglaea')!.perform(sim, ag, { kind: 'skill' }, sim.rt(ag))
    const gm = sim.roster.find(u => u.name === 'Garmentmaker')!
    cases.push(t.ok('Teammate memosprite summoned later receives Future', !!gm && sim.hasBuff(gm, 'cy_future')))
    const recBefore = (sim.rt(cy).cyRec as number) ?? 0
    sim.takeTurn(gm)
    cases.push(t.ok('Memosprite Future is not consumed by its action', sim.hasBuff(gm, 'cy_future')))
    cases.push(t.eq('Memosprite action grants no Recollection via Future', (sim.rt(cy).cyRec as number) ?? 0, recBefore))
  }

  // ---- This Ode: Heirs get no generic dmgAll; non-Heirs retain raw +DMG 2 turns ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'phainon', stats: { hp: 9000, atk: 2000, def: 700, spd: 100 } },
      ],
      enemy: { name: 'C76 OdeHeir', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ph = sim.roster.find(u => u.kitId === 'phainon')!
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const ode = ph.buffs.find(b => b.id === 'cy_ode')
    cases.push(t.ok('Chrysos Heir Ode has no generic dmgAll, permanent marker',
      ode?.name === 'Ode to Worldbearing' && ode.mods.length === 0 && ode.turns === Infinity))
  }
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'boothill', stats: { hp: 6000, atk: 2000, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C76 OdeNonHeir', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const bo = sim.roster.find(u => u.kitId === 'boothill')!
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const ode = bo.buffs.find(b => b.id === 'cy_ode')
    const expectedDmg = mult('cyrene', 'mem_skill_en_a2', 10)
    const expectedTurns = mult('cyrene', 'mem_skill_en_a3', 10)
    cases.push(t.ok('Non-Heir This Ode grants generic +DMG for 2 turns',
      ode?.mods.some(m => m.stat === 'dmgAll' && Math.abs(m.value - expectedDmg) < 1e-9) === true && ode.turns === expectedTurns,
      `mods=${JSON.stringify(ode?.mods)} turns=${ode?.turns}`))
  }

  // ---- E3/E5 Memosprite levels: raw memosprite bump stays separate from normal-track bump ----
  {
    const sim = prepareBattle({
      team: [{ kitId: 'cyrene', eidolon: 5, levels: { basic: 6, skill: 8, ult: 8, talent: 8 }, stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } }],
      enemy: { name: 'C76 Levels', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const kit = sim.kits.get('cyrene')!
    cases.push(t.eq('Cyrene E3+E5 Memosprite Skill level at base skill 8 = 9', cyreneMemoSkillLevel(sim), 9))
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const hpBuff = cy.buffs.find(b => b.id === 'cy_demi_hp')
    const expectedHp = mult('cyrene', 'mem_talent', 9)
    cases.push(t.ok('Cyrene E5 Memosprite Talent level at base talent 8 = 9',
      hpBuff?.mods.some(m => m.stat === 'hpPct' && Math.abs(m.value - expectedHp) < 1e-9) === true,
      `${JSON.stringify(hpBuff?.mods)} expected=${expectedHp}`))
  }

  // ---- E6: first Ultimate advances Cyrene too; 1st Ode DEF shred, later Ode advances Cyrene ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', eidolon: 6, stats: { hp: 8000, atk: 1500, def: 800, spd: 180 } },
        { kitId: 'boothill', stats: { hp: 6000, atk: 2000, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C76 E6', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const kit = sim.kits.get('cyrene')!
    const foe = sim.livingEnemiesOf(cy)[0]
    cy.av = 50
    sim.rt(cy).cyRec = 24
    kit.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    cases.push(t.eq('E6 first Ultimate advances Cyrene too by 100%', cy.av, 0))
    const demi = sim.roster.find(u => u.name === 'Demiurge')!
    sim.rt(cy).cyDemiMinuet = true
    kit.perform(sim, demi, { kind: 'basic' }, sim.rt(demi))
    const e6Def = foe.buffs.find(b => b.id === 'cy_e6_def')?.mods.find(m => m.stat === 'defRed')?.value
    cases.push(t.eq('E6 1st Ode to Ego applies all-enemy DEF -20%', e6Def, 0.2))
    cy.av = 100
    const mark = sim.logger.events.length
    sim.rt(cy).cyDemiMinuet = true
    kit.perform(sim, demi, { kind: 'basic' }, sim.rt(demi))
    const selfAdv = (sim.logger.events.slice(mark) as Array<{ type: string; targetId?: string; payload?: Record<string, unknown> }>)
      .some(e => e.type === 'ACTION_ADVANCE' && e.targetId === cy.id && e.payload?.pct === 0.24)
    cases.push(t.eq('E6 2nd Ode to Ego advances Cyrene by 24%', selfAdv, true))
  }

  return cases
}
