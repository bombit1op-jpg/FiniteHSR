/**
 * Cyrene "This Ode, to All Lives" → Ode to Worldbearing (Support, entire battle).
 * Raw: after it is used on Phainon, Phainon gains 6 Coreflame and Eternal Ignition.
 * On transform: excess Coreflame (>12) gives Khaslana +12% CRIT DMG per point (cap 72%);
 * Eternal Ignition gives +16% CRIT Rate. When the 8 extra turns deplete the stance does
 * not end: extra turns refresh and +4 Scourge. Each extra turn costs 15% current HP and
 * each attack adds 5×10% ATK Fire Additional DMG.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { mult } from '../../src/core/progression'
import { t, type Case } from '../suites'

const setup = () => {
  const sim = prepareBattle({
    team: [
      { kitId: 'cyrene', stats: { hp: 8000, atk: 1500, def: 800, spd: 150 } },
      { kitId: 'phainon', stats: { hp: 9000, atk: 2000, def: 700, spd: 100 } },
    ],
    enemy: { name: 'Ode Foe', count: 2, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const cy = sim.roster.find(u => u.kitId === 'cyrene')!
  const ph = sim.roster.find(u => u.kitId === 'phainon')!
  return { sim, cy, ph }
}

const buffMod = (u: { buffs: Array<{ id: string; mods: Array<{ stat: string; value: number }> }> }, id: string, stat: string) =>
  u.buffs.find(b => b.id === id)?.mods.find(m => m.stat === stat)?.value

export default (): Case[] => {
  const cases: Case[] = []

  // ---- Demiurge applies the ally Ode before damaging; Phainon gets Ode to Worldbearing ----
  const { sim, cy, ph } = setup()
  sim.rt(ph).coreflame = 0
  sim.rt(cy).cyRec = 24
  sim.charTurn(cy)
  const ode = ph.buffs.find(b => b.id === 'cy_ode')
  const odeApplied = ode?.name === 'Ode to Worldbearing'
  const odeLog = sim.logLines.some(l => l.includes('Ode to Worldbearing (Support)'))
  cases.push(t.ok('Demiurge applies Ode to Worldbearing to Phainon first', odeApplied, ode?.name ?? 'none'))
  cases.push(t.ok('Ode log names the specific Ode and Support type', odeLog))
  cases.push(t.eq('Ode to Worldbearing grants +6 Coreflame', sim.rt(ph).coreflame, 6))
  cases.push(t.ok('Ode to Worldbearing sets Eternal Ignition', sim.rt(ph).eternalIgnition === true))

  // ---- Transform: excess Coreflame -> CRIT DMG, Eternal Ignition -> CRIT Rate ----
  sim.rt(ph).coreflame = 18 // 6 excess over the 12 activation cap
  sim.kits.get('phainon')!.perform(sim, ph, { kind: 'ult' }, sim.rt(ph))
  const kh = sim.find(`kh_${ph.id}`)!
  cases.push(t.eq('Excess Coreflame gives +100.8% Khaslana CRIT DMG', buffMod(kh, 'ph_ei_cd', 'critDmg'), 1.008))
  cases.push(t.eq('Eternal Ignition gives +22.4% Khaslana CRIT Rate', buffMod(kh, 'ph_ei_cr', 'critRate'), 0.224))

  // ---- 15% current HP cost + depleted extra turns refresh instead of ending ----
  kh.hp = 1000
  sim.rt(ph).extraLeft = 1
  sim.rt(ph).scourge = 0
  const khId = kh.id
  sim.kits.get('phainon')!.onSummonTurn!(sim, kh, ph, sim.rt(ph))
  cases.push(t.eq('Extra turn start consumes 15% current HP', kh.hp, 850))
  cases.push(t.eq('Depleted extra turns are refreshed to 8', sim.rt(ph).extraLeft, 8))
  cases.push(t.eq('Refresh grants +4 Scourge', sim.rt(ph).scourge, 4))
  cases.push(t.ok('Transformation does not end under Eternal Ignition',
    !!sim.find(khId) && sim.rt(ph).territory === true, `kh=${!!sim.find(khId)} territory=${sim.rt(ph).territory}`))

  // ---- 5 Fire Additional DMG instances after each attack ----
  kh.hp = 5000
  sim.rt(ph).extraLeft = 8
  sim.rt(ph).scourge = 0
  const mark = sim.logger.events.length
  sim.kits.get('phainon')!.onSummonTurn!(sim, kh, ph, sim.rt(ph))
  const adds = (sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
    .filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Eternal Ignition')
  const addElem = (sim.logger.events.slice(mark) as Array<{ type: string; element?: string; payload?: Record<string, unknown> }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Eternal Ignition')
    .every(e => e.element === 'Fire')
  cases.push(t.eq('Each attack adds 5 Eternal Ignition instances', adds.length, 5))
  cases.push(t.ok('Eternal Ignition Additional DMG is Fire', addElem))

  // ---- Ode to Reason (Anaxa) and Ode to Earth (DHPT) are real effects, not a bare dmgAll buff ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'anaxa', stats: { hp: 3000, atk: 2000, def: 800, spd: 110 } },
        { kitId: 'danhengperman', stats: { hp: 9000, atk: 1000, def: 1200, spd: 130 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
      ],
      enemy: { name: 'Ode Foe', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Wind'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const bx = b.roster.find(u => u.kitId === 'anaxa')!
    const bd = b.roster.find(u => u.kitId === 'danhengperman')!
    b.setCurrentActor(bd)
    b.spendSp(2)
    const spBefore = b.sp()
    b.kits.get('anaxa')!.onOdeApplied!(b, 'Ode to Reason', b.rt(bx))
    cases.push(t.eq('Ode to Reason recovers 1 Skill Point', b.sp() - spBefore, 1))
    cases.push(t.eq('Ode to Reason makes Anaxa act immediately (AV 0)', bx.av, 0))
    cases.push(t.eq('Ode to Reason grants +3 Skill DMG instances', b.rt(bx).axaTrueKnowledge === true && (bx.buffs.find(x => x.id === 'axa_ode_reason')?.payload as number), 3))
    const sMark = b.logger.events.length
    b.performAbility(b.kits.get('anaxa')!, bx, { kind: 'skill' }, b.rt(bx))
    const trueKnowledge = bx.buffs.find(x => x.id === 'axa_true_knowledge')
    cases.push(t.ok('First Basic/Skill after Ode to Reason grants True Knowledge',
      !!trueKnowledge && trueKnowledge.mods.some(m => m.stat === 'boost:skill'), trueKnowledge?.name ?? 'none'))
    const skillHits = (b.logger.events.slice(sMark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .filter(e => e.type === 'HIT_START' && /Fractal/.test(String(e.payload?.label ?? ''))).length
    cases.push(t.ok('Ode to Reason adds 3 Fractal instances to the Skill', skillHits >= 8, `hits=${skillHits}`))

    // Ode to Earth: Souldragon advances 100% and its next action is enhanced without consuming dhEnh.
    b.setCurrentActor(bd)
    b.kits.get('danhengperman')!.perform(b, bd, { kind: 'skill' }, b.rt(bd))
    const sd = b.roster.find(u => u.name === 'Souldragon')!
    b.rt(bd).dhEnh = 0
    b.kits.get('danhengperman')!.onOdeApplied!(b, 'Ode to Earth', b.rt(bd))
    cases.push(t.eq('Ode to Earth advances Souldragon 100%', sd.av, 0))
    const dMark = b.logger.events.length
    b.takeTurn(sd)
    const dEvs = b.logger.events.slice(dMark) as Array<{ type: string; payload?: Record<string, unknown> }>
    cases.push(t.ok('Ode to Earth enables the Ultimate-enhanced action with 0 dhEnh',
      dEvs.some(e => e.type === 'HIT_START' && e.payload?.label === 'Souldragon FUA'), `dhEnh=${String(b.rt(bd).dhEnh)}`))
    cases.push(t.eq('Ode to Earth is not consumed from the Ultimate enhancement count', b.rt(bd).dhEnh, 0))
    cases.push(t.ok('Ode to Earth adds Bondmate-type Additional DMG',
      dEvs.some(e => e.type === 'HIT_START' && e.payload?.label === 'Ode to Earth DMG')))

    // Demiurge Memosprite Skill refreshes the 3-attack rider; an Ode-enhanced Souldragon
    // action does not consume DHPT's own Ultimate enhancement count.
    b.rt(bd).dhOdeActs = 0
    b.fireDemiurgeSkill()
    cases.push(t.eq('Ode to Earth refreshes next 3 Souldragon attacks on Demiurge Skill', b.rt(bd).dhOdeActs, 3))
    b.rt(bd).dhEnh = 2
    b.rt(bd).dhOdeShield = 1.5
    b.takeTurn(sd)
    cases.push(t.eq('Ode-enhanced Souldragon action preserves dhEnh count', b.rt(bd).dhEnh, 2))
  }

  // ---- Story-filled Demiurge turn auto-casts Minuet instead of another Ode ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'anaxa', stats: { hp: 3000, atk: 2000, def: 800, spd: 110 } },
        { kitId: 'danhengperman', stats: { hp: 9000, atk: 1000, def: 1200, spd: 130 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
      ],
      enemy: { name: 'Story Foe', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const bc = b.roster.find(u => u.kitId === 'cyrene')!
    b.setCurrentActor(bc)
    b.rt(bc).cyRec = 24
    b.kits.get('cyrene')!.perform(b, bc, { kind: 'ult' }, b.rt(bc))
    const mark2 = b.logLines.length
    b.kits.get('cyrene')!.perform(b, bc, { kind: 'ult' }, b.rt(bc))
    const seg = b.logLines.slice(mark2)
    const storyIdx = seg.findIndex(l => /Story full/.test(l))
    const afterStory = storyIdx >= 0 ? seg.slice(storyIdx + 1) : []
    cases.push(t.ok('Demiurge Story extra turn auto-casts Minuet',
      afterStory.some(l => l.includes('[Minuet of Blooms and Plumes]'))))
    cases.push(t.ok('Demiurge Story extra turn does not cast another Ode',
      storyIdx >= 0 && !afterStory.some(l => /Demiurge casts Ode/.test(l))))
  }

  // ---- Ode to Romance (Aglaea): Romance, GM SPD cap, +DMG/DEF ignore until Supreme ends ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'aglaea', stats: { hp: 6000, atk: 1800, def: 800, spd: 140 } },
      ],
      enemy: { name: 'Ode Romance', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Lightning'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const ag = b.roster.find(u => u.kitId === 'aglaea')!
    const ak = b.kits.get('aglaea')!
    b.kits.get('aglaea')!.perform(b, ag, { kind: 'skill' }, b.rt(ag))
    const gm = b.roster.find(u => u.name === 'Garmentmaker')!
    ak.onOdeApplied!(b, 'Ode to Romance', b.rt(ag))
    b.addBuff(ag, { id: 'cy_ode', name: 'Ode to Romance', mods: [], turns: Infinity })
    const ode = ag.buffs.find(x => x.id === 'cy_ode')
    const dmgBuff = ag.buffs.find(x => x.id === 'aglaea_ode_dmg')?.mods.find(m => m.stat === 'dmgAll')?.value
    const defBuff = ag.buffs.find(x => x.id === 'aglaea_ode_def')?.mods.find(m => m.stat === 'defIgnore')?.value
    cases.push(t.ok('Ode to Romance has no generic dmgAll; applies Romance + buffs to A/GM',
      ode?.mods.length === 0 && b.hasBuff(ag, 'aglaea_romance') &&
      dmgBuff === mult('cyrene', 'mem_skill_en3_a2', 10) && defBuff === mult('cyrene', 'mem_skill_en3_a3', 10) &&
      !!gm.buffs.find(x => x.id === 'aglaea_ode_dmg') && !!gm.buffs.find(x => x.id === 'aglaea_ode_def'),
      `heap=${dmgBuff} def=${defBuff}`))
    cases.push(t.eq('Ode to Romance immediately caps Garmentmaker SPD Boost stacks', b.rt(ag).supStacks, 6))
    ag.energy = 0
    b.rt(ag).supreme = true
    ak.perform(b, ag, { kind: 'basic' }, b.rt(ag))
    cases.push(t.ok('Aglaea attack consumes Romance and regenerates 70 Energy',
      !b.hasBuff(ag, 'aglaea_romance') && ag.energy >= 70, `energy=${ag.energy}`))
    ak.onCcEnd!(b, ag, b.rt(ag))
    cases.push(t.ok('Exiting Supreme Stance removes Ode to Romance DMG/DEF buffs',
      !b.hasBuff(ag, 'aglaea_ode_dmg') && !b.hasBuff(ag, 'aglaea_ode_def')))
  }

  // ---- Ode to Passage (Tribbie): DEF ignore + one extra Zone Additional DMG on FUA ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'tribbie', stats: { hp: 7000, atk: 1200, def: 800, spd: 120 } },
      ],
      enemy: { name: 'Ode Passage', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Quantum'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const cy = b.roster.find(u => u.kitId === 'cyrene')!
    const tb = b.roster.find(u => u.kitId === 'tribbie')!
    const tk = b.kits.get('tribbie')!
    // Zone active for the FUA trigger (avoid reusing the Ult's same-attack target cache).
    b.rt(tb).zone = 2
    tk.onOdeApplied!(b, 'Ode to Passage', b.rt(tb))
    const def = tb.buffs.find(x => x.id === 'tri_ode_passage_def')?.mods.find(m => m.stat === 'defIgnore')?.value
    cases.push(t.eq('Ode to Passage grants raw DEF ignore', def, mult('cyrene', 'mem_skill_en4_a2', 10)))
    const mark = b.logger.events.length
    tk.onAllyUlt!(b, cy, b.rt(tb))
    const zoneHits = (b.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Zone Additional DMG').length
    cases.push(t.eq('Ode to Passage adds +1 Zone Additional DMG instance on Tribbie FUA', zoneHits, 2))
  }

  // ---- Ode to Strife (Mydei): CC strip + advance outside Vendetta, free Godslayer inside ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'mydei', stats: { hp: 9000, atk: 1500, def: 800, spd: 110 } },
      ],
      enemy: { name: 'Ode Strife', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Imaginary'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const my = b.roster.find(u => u.kitId === 'mydei')!
    const mk = b.kits.get('mydei')!
    my.av = 88
    b.addBuff(my, { id: 'dominance', name: 'Dominance', mods: [], turns: 2, debuff: true })
    b.addBuff(my, { id: 'slow_test', name: 'Slow Test', mods: [], turns: 2, debuff: true })
    mk.onOdeApplied!(b, 'Ode to Strife', b.rt(my))
    cases.push(t.ok('Ode to Strife outside Vendetta removes CC, keeps non-CC, advances 100%',
      my.av === 0 && !b.hasBuff(my, 'dominance') && b.hasBuff(my, 'slow_test'),
      `av=${my.av} dom=${b.hasBuff(my, 'dominance')} slow=${b.hasBuff(my, 'slow_test')}`))
    b.rt(my).mydeiVendetta = true
    b.rt(my).mydeiCharge = 200
    my.av = 60
    b.addBuff(my, { id: 'dominance', name: 'Dominance', mods: [], turns: 2, debuff: true })
    const mark = b.logger.events.length
    mk.onOdeApplied!(b, 'Ode to Strife', b.rt(my))
    const hits = (b.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .filter(e => e.type === 'HIT_START' && /Godslayer Be God/.test(String(e.payload?.label ?? ''))).length
    const cdBuff = b.buffLog.some(e => e.id === 'mydei_ode_strife_cd' &&
      e.mods?.some(m => m.stat === 'critDmg' && m.value === mult('cyrene', 'mem_skill_en5', 10)))
    cases.push(t.ok('Ode to Strife in Vendetta auto-casts Godslayer without Charge cost or advance',
      hits >= 2 && b.rt(my).mydeiCharge === 200 && my.av === 60 && cdBuff && !b.hasBuff(my, 'dominance'),
      `hits=${hits} charge=${b.rt(my).mydeiCharge} av=${my.av} cd=${cdBuff}`))
  }

  // ---- Ode to Sky (Hyacine): flat Energy, Demiurge stacks, healing tally bonus + stack consume ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'hyacine', stats: { hp: 7000, atk: 1200, def: 800, spd: 140 } },
      ],
      enemy: { name: 'Ode Sky', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Wind'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const cy = b.roster.find(u => u.kitId === 'cyrene')!
    const hy = b.roster.find(u => u.kitId === 'hyacine')!
    const hk = b.kits.get('hyacine')!
    hy.energy = 0
    hk.onOdeApplied!(b, 'Ode to Sky', b.rt(hy))
    const flatEnergy = mult('cyrene', 'mem_skill_en8_a2', 10)
    cases.push(t.ok('Ode to Sky grants flat Energy (raw #2) and marker',
      Math.abs(hy.energy - flatEnergy) < 1e-6 && b.hasBuff(hy, 'hy_ode_sky'), `energy=${hy.energy} want=${flatEnergy}`))
    b.fireDemiurgeSkill()
    cases.push(t.eq('Ode to Sky gains 2 stacks when Demiurge uses a Memosprite Skill', b.rt(hy).hyOdeSkyStacks, 2))
    const odeLost = b.hpDamage(cy, Math.round(cy.maxHp * 0.5), 'normal').hpLoss
    b.fireAllyHpLoss(cy, odeLost)
    const beforeHeal = cy.hp
    b.performAbility(hk, hy, { kind: 'skill' }, b.rt(hy))
    const healed = cy.hp - beforeHeal
    const tally = (b.rt(hy).hyTally as number) ?? 0
    const expectedTally = healed + Math.round(healed * mult('cyrene', 'mem_skill_en8', 10))
    cases.push(t.ok('Ode to Sky adds 100.8% of healing to Ica tally and consumes 1 stack after Skill',
      healed > 0 && Math.abs(tally - expectedTally) <= 1 && b.rt(hy).hyOdeSkyStacks === 1,
      `healed=${healed} tally=${tally} want=${expectedTally} stacks=${b.rt(hy).hyOdeSkyStacks}`))
  }

  // ---- Ode to Trickery (Cipher): DMG buff, Patron vs other enemy DEF shred follows Patron ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'cipher', stats: { hp: 5000, atk: 1800, def: 700, spd: 150 } },
      ],
      enemy: { name: 'Ode Trickery', count: 2, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Quantum'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const ci = b.roster.find(u => u.kitId === 'cipher')!
    const ck = b.kits.get('cipher')!
    const [e0, e1] = b.livingEnemiesOf(ci)
    ck.onOdeApplied!(b, 'Ode to Trickery', b.rt(ci))
    const selfDmg = ci.buffs.find(x => x.id === 'cipher_ode_trickery')?.mods.find(m => m.stat === 'dmgAll')?.value
    const p0 = e0.buffs.find(x => x.id === 'cipher_ode_patron_def')?.mods.find(m => m.stat === 'defRed')?.value
    const o1 = e1.buffs.find(x => x.id === 'cipher_ode_other_def')?.mods.find(m => m.stat === 'defRed')?.value
    cases.push(t.ok('Ode to Trickery grants Cipher DMG+ and Patron/other DEF shred',
      selfDmg === mult('cyrene', 'mem_skill_en9', 10) &&
      p0 === mult('cyrene', 'mem_skill_en9_a2', 10) &&
      o1 === mult('cyrene', 'mem_skill_en9_a3', 10),
      `dmg=${selfDmg} p=${p0} o=${o1}`))
    ci.energy = ci.maxEnergy
    ck.perform(b, ci, { kind: 'ult', targetId: e1.id }, b.rt(ci))
    const p1 = e1.buffs.find(x => x.id === 'cipher_ode_patron_def')?.mods.find(m => m.stat === 'defRed')?.value
    const o0 = e0.buffs.find(x => x.id === 'cipher_ode_other_def')?.mods.find(m => m.stat === 'defRed')?.value
    cases.push(t.ok('Ode to Trickery DEF shred moves with the new Patron',
      p1 === mult('cyrene', 'mem_skill_en9_a2', 10) && o0 === mult('cyrene', 'mem_skill_en9_a3', 10),
      `e1=${p1} e0=${o0}`))
  }

  // ---- Ode to Ocean (Hysilens): Flowing Warmth +60 Energy, Basic detonates all DoTs at 84% ----
  {
    const b = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
        { kitId: 'hysilens', stats: { hp: 6000, atk: 1800, def: 800, spd: 130 } },
      ],
      enemy: { name: 'Ode Ocean', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Physical'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const hy = b.roster.find(u => u.kitId === 'hysilens')!
    const hk = b.kits.get('hysilens')!
    const e = b.livingEnemiesOf(hy)[0]
    hk.onOdeApplied!(b, 'Ode to Ocean', b.rt(hy))
    const dmgBuff = hy.buffs.find(x => x.id === 'hys_ode_ocean')?.mods.find(m => m.stat === 'dmgAll')?.value
    cases.push(t.ok('Ode to Ocean grants Flowing Warmth and battle-long DMG+',
      dmgBuff === mult('cyrene', 'mem_skill_en11', 10) && b.hasBuff(hy, 'hys_flowing_warmth'),
      `dmg=${dmgBuff}`))
    b.applyDot(e, { kind: 'Burn', elem: 'Fire', turns: 3, baseDmg: 1000, sourceUnit: hy })
    hy.energy = 0
    const mark = b.logger.events.length
    hk.perform(b, hy, { kind: 'basic', targetId: e.id }, b.rt(hy))
    const evs = b.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const odeDmg = evs.filter(x => x.type === 'DAMAGE_DEALT' && x.payload?.label === 'Ode to Ocean')
    cases.push(t.ok('Ode to Ocean Flowing Warmth consumed on attack and regenerates 60 Energy',
      !b.hasBuff(hy, 'hys_flowing_warmth') && hy.energy >= 60, `energy=${hy.energy}`))
    cases.push(t.ok('Ode to Ocean Basic immediately detonates DoTs for 84% original DMG',
      odeDmg.length >= 1, `odeDmg=${odeDmg.length}`))
  }

  // ---- Ode to Time (Evernight): Dream DMG+, extra Memoria, Skill CRIT DMG coefficient ----
  {
    const make = (withOde: boolean) => {
      const b = prepareBattle({
        team: [
          { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 101 } },
          { kitId: 'evernight', stats: { hp: 7000, atk: 1200, def: 800, spd: 120 } },
        ],
        enemy: { name: 'Ode Time', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 10 },
        cycles: 1, seed: 7, log: { debug: 5 },
      })
      b.initBattle()
      if (withOde) b.kits.get('evernight')!.onOdeApplied!(b, 'Ode to Time', b.rt(b.roster.find(u => u.kitId === 'evernight')!))
      return b
    }
    const base = make(false)
    const ode = make(true)
    const dreamDmg = (b: any) => {
      const ev = b.roster.find((u: any) => u.kitId === 'evernight')
      const eve = b.roster.find((u: any) => u.name === 'Evey')
      b.rt(ev).everMemoria = 16
      const mark = b.logger.events.length
      b.kits.get('evernight').perform(b, eve, { kind: 'basic' }, b.rt(eve))
      return (b.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
        .filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Dream, Dissolving, as Dew')
        .reduce((s, e) => s + Number(e.payload?.amount ?? 0), 0)
    }
    const baseDmg = dreamDmg(base)
    const odeDmg = dreamDmg(ode)
    const wantRatio = 1 + mult('cyrene', 'mem_skill_en13', 10)
    cases.push(t.ok('Ode to Time increases Dream, Dissolving, as Dew DMG by 25.2%',
      baseDmg > 0 && Math.abs((odeDmg / baseDmg) - wantRatio) < 0.02,
      `base=${baseDmg} ode=${odeDmg} ratio=${(odeDmg / baseDmg).toFixed(3)}`))
    // Skill extra Memoria + CRIT DMG boost coefficient (fresh sims so Dream doesn't consume Memoria).
    const sBase = make(false)
    const sOde = make(true)
    const evBase = sBase.roster.find(u => u.kitId === 'evernight')!
    const evOde = sOde.roster.find(u => u.kitId === 'evernight')!
    sBase.rt(evBase).everMemoria = 0
    sOde.rt(evOde).everMemoria = 0
    const cdBefore = eff(evOde).critDmg
    sBase.performAbility(sBase.kits.get('evernight')!, evBase, { kind: 'skill' }, sBase.rt(evBase))
    sOde.performAbility(sOde.kits.get('evernight')!, evOde, { kind: 'skill' }, sOde.rt(evOde))
    cases.push(t.eq('Ode to Time adds 1 extra Memoria after Skill',
      (sOde.rt(evOde).everMemoria as number) - (sBase.rt(evBase).everMemoria as number), mult('cyrene', 'mem_skill_en13_a2', 10)))
    const eveOde = sOde.roster.find(u => u.name === 'Evey')!
    const cdMul = eveOde.buffs.find(x => x.id === 'ev_skill_cd')?.mods.find(m => m.stat === 'critDmg')?.value ?? 0
    const wantCd = (mult('evernight', 'skill', 10) + mult('cyrene', 'mem_skill_en13_a3', 10)) * cdBefore
    cases.push(t.ok('Ode to Time raises Skill CRIT DMG boost by 16.8% of Evernight CRIT DMG',
      Math.abs(cdMul - wantCd) < 1e-6, `got=${cdMul} want=${wantCd}`))
  }

  // ---- Ultimate Ode priority: Anaxa in the party gets Ode to Reason before damage/long Odes ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
        { kitId: 'anaxa', stats: { hp: 3000, atk: 1200, def: 800, spd: 110 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1800, def: 800, spd: 140 } },
        { kitId: 'tribbie', stats: { hp: 7000, atk: 1600, def: 800, spd: 100 } },
      ],
      enemy: { name: 'Ode Priority Foe', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Wind'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ax = sim.roster.find(u => u.kitId === 'anaxa')!
    const cr = sim.roster.find(u => u.kitId === 'cerydra')!
    const tr = sim.roster.find(u => u.kitId === 'tribbie')!
    sim.setCurrentActor(cy)
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const axOde = ax.buffs.find(b => b.id === 'cy_ode')
    cases.push(t.ok('With Anaxa in party, Cyrene Ult Ode prioritizes Ode to Reason on Anaxa',
      axOde?.name === 'Ode to Reason' && !cr.buffs.some(b => b.id === 'cy_ode') && !tr.buffs.some(b => b.id === 'cy_ode'),
      `anaxa=${axOde?.name ?? 'none'} cerydra=${cr.buffs.find(b => b.id === 'cy_ode')?.name ?? 'none'} tribbie=${tr.buffs.find(b => b.id === 'cy_ode')?.name ?? 'none'}`))
    cases.push(t.ok('Ode to Reason priority also grants Anaxa immediate action and True Knowledge gate',
      sim.rt(ax).axaTrueKnowledge === true && !!ax.buffs.find(b => b.id === 'axa_ode_reason') && ax.av === 0,
      `av=${ax.av} tk=${String(sim.rt(ax).axaTrueKnowledge)}`))
  }

  // ---- Reunion at First Sight: pending Anaxa Ode wins over Minuet/Ode to Ego damage ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
        { kitId: 'anaxa', stats: { hp: 3000, atk: 1200, def: 800, spd: 110 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1800, def: 800, spd: 140 } },
      ],
      enemy: { name: 'Ode Reunion Foe', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Wind'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ax = sim.roster.find(u => u.kitId === 'anaxa')!
    sim.setCurrentActor(cy)
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    // Simulate Anaxa still waiting for his Ode when the Ripples-state Ultimate is cast.
    ax.buffs = ax.buffs.filter(b => b.id !== 'cy_ode' && b.id !== 'axa_ode_reason')
    ;(sim.rt(cy).cyOdeSet as Set<string>).delete(ax.id)
    sim.rt(ax).axaTrueKnowledge = false
    ax.av = 50
    sim.rt(cy).cyRec = 12
    sim.rt(cy).cyStory = 0
    sim.rt(cy).cyDemiMinuet = true // even a stale Story/Minuet flag must not skip Anaxa's buff
    const mark = sim.logger.events.length
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const odeBuff = ax.buffs.find(b => b.id === 'cy_ode')
    cases.push(t.ok('Reunion Ult prioritizes Ode to Reason on pending Anaxa over Minuet damage',
      odeBuff?.name === 'Ode to Reason' && ax.av === 0 && sim.rt(ax).axaTrueKnowledge === true,
      `ode=${odeBuff?.name ?? 'none'} av=${ax.av} tk=${String(sim.rt(ax).axaTrueKnowledge)}`))
    cases.push(t.ok('Reunion Ult spent on Anaxa Ode deals no Minuet/Ode to Ego damage in that turn',
      !evs.some(e => e.type === 'HIT_START' && (e.payload?.label === 'Minuet of Blooms and Plumes' || e.payload?.label === 'Ode to Ego')),
      JSON.stringify(evs.filter(e => e.type === 'HIT_START').map(e => e.payload?.label))))
  }

  // ---- Ode to Reason is one-time: after Anaxa's Ode expires, repeated Ultimates reapply it ----
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'cyrene', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 }, energyStartFrac: 1 },
        { kitId: 'anaxa', stats: { hp: 3000, atk: 1200, def: 800, spd: 110 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1800, def: 800, spd: 140 } },
      ],
      enemy: { name: 'Ode Repeat Foe', count: 1, hp: 90_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice', 'Wind'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const cy = sim.roster.find(u => u.kitId === 'cyrene')!
    const ax = sim.roster.find(u => u.kitId === 'anaxa')!
    const cr = sim.roster.find(u => u.kitId === 'cerydra')!
    sim.setCurrentActor(cy)
    sim.rt(cy).cyRec = 24
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    // Anaxa's Ode to Reason has been used and its one-turn buff expired after his turn.
    ;(sim.rt(cy).cyOdeSet as Set<string>).add(cr.id) // all other allies already carry their Ode
    const axReason = ax.buffs.find(b => b.id === 'axa_ode_reason')!
    if (axReason) axReason.turns = 1
    sim.expireBuffs(ax)
    if (sim.hasBuff(ax, 'axa_ode_reason')) sim.removeBuff(ax, 'axa_ode_reason')
    sim.rt(ax).axaTrueKnowledge = false
    sim.rt(ax).axaTKActive = false
    ax.av = 50
    sim.spendSp(Math.max(0, sim.sp() - 2))
    sim.rt(cy).cyRec = 12
    sim.rt(cy).cyStory = 0
    sim.rt(cy).cyDemiMinuet = true
    const beforeSp = sim.sp()
    const mark = sim.logger.events.length
    sim.kits.get('cyrene')!.perform(sim, cy, { kind: 'ult' }, sim.rt(cy))
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const reapplied = ax.buffs.find(b => b.id === 'axa_ode_reason')
    cases.push(t.ok('Repeated Cyrene Ult reapplies Ode to Reason to Anaxa after his buff expires',
      !!reapplied && ax.av === 0 && sim.rt(ax).axaTrueKnowledge === true && sim.sp() === beforeSp + 1,
      `has=${!!reapplied} av=${ax.av} sp=${beforeSp}->${sim.sp()} tk=${String(sim.rt(ax).axaTrueKnowledge)}`))
    cases.push(t.ok('Repeated Ult targets Anaxa with Ode to Reason, not Minuet damage',
      evs.some(e => e.type === 'ACTION_START' && String(e.payload?.abilityName) === 'This Ode: Ode to Reason') &&
      !evs.some(e => e.type === 'HIT_START' && (e.payload?.label === 'Minuet of Blooms and Plumes' || e.payload?.label === 'Ode to Ego')),
      JSON.stringify(evs.filter(e => e.type === 'HIT_START' || e.type === 'ACTION_START').map(e => e.payload?.label ?? e.payload?.abilityName))))
  }

  return cases
}
