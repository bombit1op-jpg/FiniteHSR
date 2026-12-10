/**
 * Cyrene "This Ode, to All Lives" → Ode to Worldbearing (Support, entire battle).
 * Raw: after it is used on Phainon, Phainon gains 6 Coreflame and Eternal Ignition.
 * On transform: excess Coreflame (>12) gives Khaslana +12% CRIT DMG per point (cap 72%);
 * Eternal Ignition gives +16% CRIT Rate. When the 8 extra turns deplete the stance does
 * not end: extra turns refresh and +4 Scourge. Each extra turn costs 15% current HP and
 * each attack adds 5×10% ATK Fire Additional DMG.
 */
import { prepareBattle } from '../../src/core/battle'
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
  cases.push(t.eq('Excess Coreflame gives +72% Khaslana CRIT DMG', buffMod(kh, 'ph_ei_cd', 'critDmg'), 0.72))
  cases.push(t.eq('Eternal Ignition gives +16% Khaslana CRIT Rate', buffMod(kh, 'ph_ei_cr', 'critRate'), 0.16))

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
    b.currentActor = bd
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
    b.currentActor = bd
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
    b.currentActor = bc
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

  return cases
}
