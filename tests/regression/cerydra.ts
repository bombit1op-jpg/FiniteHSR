/**
 * C41 Cerydra: raw 141201-141204/141207 audit regressions. Pins E1 def-ignore gating and
 * Skill-only +20%, additive E4, E6 Merit RES PEN (carrier + self), E2/E6 cleanup, per-use
 * Charge/A3, Coup de Main copy of the real carrier Skill, CC dispel + Peerage follow-up,
 * self/team target rules, dynamic A1, and the raw 10/15 level caps.
 */
import { kitById } from '../../src/core/kits'
import { prepareBattle, resolveLevels, type BattleSetup } from '../../src/core/battle'
import { case_, type Case } from '../suites'
import type { Unit } from '../../src/core/entities/Unit'
import type { Simulator } from '../../src/core/simulator'

const near = (a: number, b: number, tol = 1e-9): boolean => Math.abs(a - b) <= tol
const statOf = (u: Unit | undefined, id: string, stat: string): number =>
  u?.buffs.find(b => b.id === id)?.mods.find(m => m.stat === stat)?.value ?? NaN

function setup(eidolon = 0, mate = 'danheng', techniques?: string[]): Simulator {
  const battle: BattleSetup = {
    team: [
      { kitId: 'cerydra', stats: { hp: 10000, atk: 3000, def: 800, spd: 150 }, eidolon, energyStartFrac: 1 },
      { kitId: mate, stats: { hp: 10000, atk: 2600, def: 800, spd: 140 } },
    ],
    enemy: {
      name: 'Foe', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300,
      weaknesses: ['Wind', 'Fire'] as never, atk: 0,
    },
    cycles: 1, seed: 7, techniques, log: { debug: 5 },
  }
  const s = prepareBattle(battle)
  s.initBattle()
  return s
}

const unit = (s: Simulator, kitId: string): Unit => s.roster.find(u => u.kitId === kitId)!

export default (): Case[] => {
  const out: Case[] = []
  const kit = kitById('cerydra')!

  // E1 must be absent at E0; E1 is a 16% DEF-ignore Merit buff (no folded Peerage 20%).
  for (const eid of [0, 1]) {
    const s = setup(eid)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    s.gainSp(5)
    kit.perform(s, cer, { kind: 'skill', targetId: mate.id }, s.rt(cer))
    const def = statOf(mate, 'cerydra_def', 'defIgnore')
    out.push(case_(`E${eid} Merit DEF-ignore`, eid === 0 ? Number.isNaN(def) : near(def, 0.16), `defIgnore=${def}`))
  }

  // Military Merit is a visible carrier state whose badge is Cerydra's Charge.
  {
    const s = setup(0)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    s.gainSp(5)
    s.rt(cer).charge = 5
    kit.perform(s, cer, { kind: 'skill', targetId: mate.id }, s.rt(cer))
    const merit = mate.buffs.find(b => b.id === 'cerydra_merit')
    out.push(case_('Military Merit buff is visible on the carrier', merit?.name === 'Military Merit', merit?.name ?? 'missing'))
    out.push(case_('Military Merit badge equals Cerydra Charge', merit?.stacks === 6 && s.rt(cer).charge === 6, `stacks=${merit?.stacks} charge=${s.rt(cer).charge}`))
  }

  // E4 is additive +2.4; E5's Ult+2 raises the base before the additive term.
  for (const [eid, expected] of [[4, 4.8], [5, 4.992]] as const) {
    const s = setup(eid)
    const cer = unit(s, 'cerydra')
    s.rt(cer).mmId = unit(s, 'danheng').id
    kit.perform(s, cer, { kind: 'ult' }, s.rt(cer))
    const mults = s.logger.events
      .filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === "Scholar's Mate")
      .map(e => Number(e.payload.mult))
    out.push(case_(`E${eid} additive Scholar's Mate`, mults.some(v => near(v, expected, 1e-6)), `mult=${mults.join('/')}`))
  }

  // E6: carrier RES PEN while Merit (not only Peerage), Cerydra self RES PEN while a teammate holds Merit.
  {
    const s = setup(6)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    s.gainSp(5)
    kit.perform(s, cer, { kind: 'skill', targetId: mate.id }, s.rt(cer))
    out.push(case_('E6 carrier Merit RES PEN', near(statOf(mate, 'cerydra_e6', 'resPenAll'), 0.2), `v=${statOf(mate, 'cerydra_e6', 'resPenAll')}`))
    out.push(case_('E6 Cerydra teammate-Merit RES PEN', near(statOf(cer, 'cerydra_e6self', 'resPenAll'), 0.2), `v=${statOf(cer, 'cerydra_e6self', 'resPenAll')}`))
    out.push(case_('E6 buff provenance', s.buffLog.some(e => e.id === 'cerydra_e6' && e.sourceId === cer.id), `sourceId=${cer.id}`))
    out.push(case_('E2 self buff present while teammate holds Merit', !!cer.buffs.find(b => b.id === 'cerydra_e2self')))
    s.kill(cer, mate)
    out.push(case_('E2/E6 self buffs clean on carrier death', !cer.buffs.some(b => b.id === 'cerydra_e2self' || b.id === 'cerydra_e6self'), `mmId=${String(s.rt(cer).mmId)}`))
  }

  // Technique solo: Cerydra may hold Merit herself, and the auto-Skill targets her.
  {
    const s = prepareBattle({
      team: [{ kitId: 'cerydra', stats: { hp: 10000, atk: 3000, def: 800, spd: 150 }, energyStartFrac: 1 }],
      enemy: { name: 'Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind'] as never, atk: 0 },
      cycles: 1, seed: 7, techniques: ['cerydra'], log: { debug: 5 },
    })
    s.initBattle()
    const cer = unit(s, 'cerydra')
    out.push(case_('Technique solo grants Merit to self', s.rt(cer).mmId === cer.id, `mmId=${String(s.rt(cer).mmId)}`))
    out.push(case_('Technique solo Merit ATK buff on self', Number.isFinite(statOf(cer, 'cerydra_atk', 'atkFlat')), `atk=${statOf(cer, 'cerydra_atk', 'atkFlat')}`))
  }

  // Ult fallback is "first character in the current team", including Cerydra.
  {
    const s = setup(0)
    const cer = unit(s, 'cerydra')
    s.rt(cer).mmId = undefined
    kit.perform(s, cer, { kind: 'ult' }, s.rt(cer))
    out.push(case_('Ult fallback first team character (self)', s.rt(cer).mmId === cer.id, `mmId=${String(s.rt(cer).mmId)}`))
  }

  // Charge/A3/Additional DMG are once per attack identity / ability, not per hit/target.
  {
    const s = setup(0)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    const enemies = s.livingEnemiesOf(cer)
    s.rt(cer).mmId = mate.id
    s.rt(cer).charge = 0
    s.rt(cer).coupCount = 0
    cer.energy = 0
    s.hit(mate, enemies[0]!, { type: 'skill', mult: 0.1 })
    s.hit(mate, enemies[1]!, { type: 'skill', mult: 0.1 })
    out.push(case_('Additional DMG once per carrier attack', s.rt(cer).coupCount === 1, `count=${String(s.rt(cer).coupCount)}`))
    kit.onAfterAbility!(s, mate, { kind: 'skill' }, s.rt(cer))
    out.push(case_('Charge once per carrier ability', s.rt(cer).charge === 1, `charge=${String(s.rt(cer).charge)}`))
    out.push(case_('A3 Energy once per carrier ability', near(cer.energy, 5), `energy=${cer.energy}`))
  }

  // Ability-use triggers work on non-attacking Skills/Ultimates too (Charge, Vici energy, Vidi).
  {
    const s = setup(0, 'sparkle')
    const cer = unit(s, 'cerydra'), sp = unit(s, 'sparkle')
    s.gainSp(5)
    s.rt(cer).mmId = sp.id
    s.rt(cer).charge = 0
    cer.energy = 0
    s.res.pool = 5
    s.performAbility(kitById('sparkle')!, sp, { kind: 'skill', targetId: sp.id }, s.rt(sp))
    out.push(case_('Non-attacking ally Skill grants Talent Charge', s.rt(cer).charge === 1, `charge=${String(s.rt(cer).charge)}`))
    out.push(case_('Non-attacking ally Skill grants A3 Vici energy', near(cer.energy, 5), `energy=${cer.energy}`))
    sp.energy = sp.maxEnergy
    s.performAbility(kitById('sparkle')!, sp, { kind: 'ult' }, s.rt(sp))
    const afterFirstUlt = Number(s.rt(cer).charge ?? 0)
    sp.energy = sp.maxEnergy
    s.performAbility(kitById('sparkle')!, sp, { kind: 'ult' }, s.rt(sp))
    const afterSecondUlt = Number(s.rt(cer).charge ?? 0)
    out.push(case_('Non-damaging Ultimate triggers Vidi once per battle',
      afterFirstUlt === 2 && afterSecondUlt === 2 && s.rt(cer).a2Done === true,
      `first=${afterFirstUlt} second=${afterSecondUlt} done=${String(s.rt(cer).a2Done)}`))
  }

  // Coup de Main: real Skill copy, original target, one free copy + paid original, E1 Skill-only 20%.
  {
    const s = setup(1)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    const enemies = s.livingEnemiesOf(cer)
    s.gainSp(5)
    s.rt(cer).mmId = mate.id
    s.rt(cer).charge = 5
    kit.onAfterAbility!(s, mate, { kind: 'basic' }, s.rt(cer))
    s.rt(cer).charge = 8
    const sp0 = s.sp()
    const target = enemies[1]!
    kit.onBeforeAction!(s, mate, { kind: 'skill', targetId: target.id }, s.rt(cer))
    const hits = s.logger.events.filter(e => e.type === 'HIT_START' && e.source === mate.name && e.payload.label === 'Cloudlancer Art: Torrent')
    const onTarget = hits.filter(e => e.target === target.name).length
    const coupEvents = s.logger.events.filter(e => e.type === 'ABILITY_USED' && e.source === mate.name && e.payload.actionKind === 'coupDeMain')
    const coupAbility = coupEvents.length
    const coupName = String((coupEvents[0] as { payload?: Record<string, unknown> } | undefined)?.payload?.action ?? '')
    out.push(case_('Coup original + copy both use the carrier hit profile', hits.length === 8, `hits=${hits.length}`))
    out.push(case_('Coup original + copy share the target', onTarget === 8, `targetHits=${onTarget}`))
    out.push(case_('Coup copy has one own ability event', coupAbility === 1, `count=${coupAbility}`))
    out.push(case_('Coup card carries the copied ability name', coupName === 'Cloudlancer Art: Torrent', coupName))
    out.push(case_('Coup original is free, the copy pays one SP', s.sp() === sp0 - 1, `sp ${sp0}->${s.sp()}`))
    out.push(case_('E1 Peerage Skill-only DEF-ignore', s.buffLog.some(e => e.id === 'cerydra_e1_skilldef' && near((e.mods ?? []).find(m => m.stat === 'defIgnoreSkill')?.value ?? NaN, 0.2)), 'cerydra_e1_skilldef=defIgnoreSkill 0.20'))
    out.push(case_('Coup Peerage reverted after original + copy', s.rt(cer).peerage === false && s.rt(cer).charge === 2, `peerage=${String(s.rt(cer).peerage)} charge=${String(s.rt(cer).charge)}`))
    out.push(case_('Coup reversion removes E1 Skill-only DEF-ignore', !mate.buffs.some(b => b.id === 'cerydra_e1_skilldef'), `buff=${!!mate.buffs.find(b => b.id === 'cerydra_e1_skilldef')}`))
    out.push(case_('Coup no re-hijack / clean lock', s.rt(cer).coupLock === false && s.rt(mate).coupOriginal === false && s.rt(mate).coupCopyAction === false,
      `lock=${String(s.rt(cer).coupLock)}`))
  }

  // Coup de Main through the real performAbility path (not only a direct hook call):
  // the original resolves first, then the Coup copy on its own card.
  {
    const s = setup(1)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    const target = s.livingEnemiesOf(cer)[1]!
    s.gainSp(5)
    s.rt(cer).mmId = mate.id
    s.rt(cer).charge = 5
    kit.onAfterAbility!(s, mate, { kind: 'basic' }, s.rt(cer))
    s.rt(cer).charge = 8
    const mark = s.logger.events.length
    s.performAbility(kitById('danheng')!, mate, { kind: 'skill', targetId: target.id }, s.rt(mate))
    const evs = s.logger.events.slice(mark) as Array<{ type: string; sourceId?: string; payload?: Record<string, unknown> }>
    const coup = evs.filter(e => e.type === 'ABILITY_USED' && e.payload?.actionKind === 'coupDeMain').length
    const hits = evs.filter(e => e.type === 'HIT_START' && e.payload?.label === 'Cloudlancer Art: Torrent').length
    out.push(case_('Coup fires through performAbility', coup === 1, `coup=${coup}`))
    out.push(case_('Original and copy both resolve through performAbility', hits === 8, `hits=${hits}`))
  }

  // Coup rejects ally-target / self-Skill cases, including ally-target skills without targetId.
  {
    const s = setup(0)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    const enemy = s.livingEnemiesOf(cer)[0]!
    s.rt(cer).mmId = mate.id
    s.rt(cer).peerage = true
    out.push(case_('Coup rejects ally-target Skill', kit.onBeforeAction!(s, mate, { kind: 'skill', targetId: cer.id }, s.rt(cer)) === false))
    s.rt(cer).mmId = cer.id
    s.rt(cer).peerage = true
    out.push(case_('Coup rejects Cerydra own support Skill', kit.onBeforeAction!(s, cer, { kind: 'skill', targetId: enemy.id }, s.rt(cer)) === false))
  }

  // Ally-target profiles are rejected even when auto-targeting omitted targetId.
  {
    const s = setup(0, 'sparkle')
    const cer = unit(s, 'cerydra'), sp = unit(s, 'sparkle')
    s.rt(cer).mmId = sp.id
    s.rt(cer).peerage = true
    out.push(case_('Coup rejects ally-buff Skill without explicit targetId',
      kit.onBeforeAction!(s, sp, { kind: 'skill' }, s.rt(cer)) === false))
  }

  // Peerage upgrade dispels CC and emits the Cerydra follow-up action.
  {
    const s = setup(0)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    s.rt(cer).mmId = mate.id
    s.rt(cer).charge = 5
    mate.dots.push({ kind: 'Freeze', elem: 'Ice', baseDmg: 0, turns: 1 })
    s.addBuff(mate, { id: 'alien_dream', name: 'Alien Dream', mods: [], debuff: true })
    s.addBuff(mate, { id: 'paralysis', name: 'Paralysis', mods: [], debuff: true })
    kit.onAfterAbility!(s, mate, { kind: 'basic' }, s.rt(cer))
    const follow = s.logger.events.some(e => e.type === 'ABILITY_USED' && e.source === cer.name && e.payload.action === 'Peerage')
    out.push(case_('Peerage dispels CC dots/buffs incl. Paralysis',
      !mate.dots.some(d => d.kind === 'Freeze') && !mate.buffs.some(b => b.id === 'alien_dream' || b.id === 'paralysis'),
      `dots=${mate.dots.map(d => d.kind).join(',')} buffs=${mate.buffs.map(b => b.id).join(',')}`))
    out.push(case_('Peerage upgrade emits Cerydra follow-up', follow))
  }

  // E1 Peerage DEF ignore is a Skill-only stat applied by the damage pipeline.
  {
    const s = setup(1)
    const cer = unit(s, 'cerydra'), mate = unit(s, 'danheng')
    const enemy = s.livingEnemiesOf(cer)[0]!
    s.rt(cer).mmId = mate.id
    s.rt(cer).charge = 5
    kit.onAfterAbility!(s, mate, { kind: 'basic' }, s.rt(cer)) // Charge 6 -> Peerage
    const base = { elem: 'Physical' as never, mult: 1, canCrit: false, toughDmg: 0 }
    const dmgBasic = s.hit(mate, enemy, { ...base, type: 'basic' })
    const dmgSkill = s.hit(mate, enemy, { ...base, type: 'skill' })
    out.push(case_('E1 Peerage 20% DEF ignore boosts Skill DMG only',
      near(statOf(mate, 'cerydra_e1_skilldef', 'defIgnoreSkill'), 0.2) && dmgSkill > dmgBasic,
      `skill=${dmgSkill} basic=${dmgBasic} defIgnoreSkill=${statOf(mate, 'cerydra_e1_skilldef', 'defIgnoreSkill')}`))
  }

  // A1 uses current ATK, not the battle-start snapshot.
  {
    const s = setup(0)
    const cer = unit(s, 'cerydra')
    const before = statOf(cer, 'cerydra_cd', 'critDmg')
    s.addBuff(cer, { id: 'test_atk', name: 'test ATK', mods: [{ stat: 'atkFlat', value: 1000 }], turns: Infinity })
    kit.onTurnStart!(s, cer, s.rt(cer))
    const after = statOf(cer, 'cerydra_cd', 'critDmg')
    out.push(case_('A1 CRIT DMG updates from current ATK', !Number.isNaN(before) && !Number.isNaN(after) && after > before, `before=${before} after=${after}`))
  }

  // Ode to Law moves with the current Merit holder and remains armed after Coup ends.
  {
    const s = prepareBattle({
      team: [
        { kitId: 'cerydra', stats: { hp: 10000, atk: 3000, def: 800, spd: 150 }, energyStartFrac: 1 },
        { kitId: 'danheng', stats: { hp: 10000, atk: 2600, def: 800, spd: 140 } },
        { kitId: 'natasha', stats: { hp: 10000, atk: 2000, def: 800, spd: 130 } },
      ],
      enemy: { name: 'Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Wind', 'Physical'] as never, atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const cer = unit(s, 'cerydra'), m1 = unit(s, 'danheng'), m2 = unit(s, 'natasha')
    const enemy = s.livingEnemiesOf(cer)[0]!
    s.gainSp(5)
    kit.perform(s, cer, { kind: 'skill', targetId: m1.id }, s.rt(cer))
    kit.onOdeApplied!(s, 'Ode to Law', s.rt(cer))
    const odeOnM1 = statOf(m1, 'cerydra_ode_law_cd', 'critDmg')
    s.rt(cer).charge = 5
    kit.onAfterAbility!(s, m1, { kind: 'basic' }, s.rt(cer)) // -> Charge 6 -> Peerage
    s.rt(cer).charge = 8
    kit.onBeforeAction!(s, m1, { kind: 'skill', targetId: enemy.id }, s.rt(cer))
    const chargeAfterCoup = Number(s.rt(cer).charge)
    const odeStillArmed = s.rt(cer).cyOdeLawCharge === 1
    kit.perform(s, cer, { kind: 'skill', targetId: m2.id }, s.rt(cer))
    const odeMoved = near(statOf(m2, 'cerydra_ode_law_cd', 'critDmg'), odeOnM1)
      && Number.isNaN(statOf(m1, 'cerydra_ode_law_cd', 'critDmg'))
    out.push(case_('Ode to Law follows the current Merit holder', odeMoved, `m1=${statOf(m1, 'cerydra_ode_law_cd', 'critDmg')} m2=${statOf(m2, 'cerydra_ode_law_cd', 'critDmg')}`))
    out.push(case_('Ode to Law grants Charge after Coup and stays armed',
      chargeAfterCoup === 3 && odeStillArmed && s.rt(cer).charge === 1,
      `afterCoup=${chargeAfterCoup} armed=${String(s.rt(cer).cyOdeLawCharge)} afterSwitch=${String(s.rt(cer).charge)}`))
  }

  // Raw ladders: basic 10, skill/ult/talent 15.
  {
    const lv = resolveLevels({ kitId: 'cerydra', eidolon: 6, levels: { basic: 10, skill: 14, ult: 14, talent: 14 } } as never)
    out.push(case_('Cerydra level caps 10/15/15/15', lv.basic === 10 && lv.skill === 15 && lv.ult === 15 && lv.talent === 15, `${lv.basic}/${lv.skill}/${lv.ult}/${lv.talent}`))
  }

  return out
}
