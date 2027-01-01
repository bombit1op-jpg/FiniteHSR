/**
 * C34/C78 yao_guang — Decalight Zone + Hexagram Ultimate + Great Boon. The Skill deploys a
 * Zone that shares Yao Guang's Elation with all allies; the Ultimate grants Punchline and a
 * team All-Type RES PEN buff. C78 pins the converted-stat rule (a Zone recast must not feed
 * its own Elation back in), the "while the Zone is active" Punchline clause, and Great Boon
 * resolving on the attacked target.
 */
import { prepareBattle } from '../../src/core/battle'
import { elationHit } from '../../src/core/elation'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'yao_guang', stats: { hp: 6000, atk: 1500, def: 800, spd: 135 } },
      { kitId: 'seele', stats: { hp: 5000, atk: 2000, def: 800, spd: 120 } },
    ],
    enemy: { name: 'C34 Foe', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const yg = sim.roster.find(u => u.kitId === 'yao_guang')!
  const ally = sim.roster.find(u => u.kitId === 'seele')!
  const foes = sim.roster.filter(u => u.side === 'enemy')
  const kit = sim.kits.get('yao_guang')!
  const rt = sim.rt(yg)
  const zoneEl = (): number => ally.buffs.find(b => b.id === 'yg_zone')?.mods.find(m => m.stat === 'elation')?.value ?? 0

  sim.gainSp(5)
  kit.perform(sim, yg, { kind: 'skill' }, rt)
  const zoneEl1 = zoneEl()
  kit.perform(sim, yg, { kind: 'skill' }, rt)
  const zoneEl2 = zoneEl()

  // Zone-active Punchline: +3 on Yao's own Basic.
  const pool0 = sim.punchlinePool()
  sim.hit(yg, foes[0], { type: 'basic', elem: 'Physical', mult: 1, toughDmg: 0, label: 'Yao basic (zone)' })
  const inZone = sim.punchlinePool() - pool0
  // Zone expired: the same Basic grants nothing. Reset the per-attack gate to model a new turn.
  rt.ygZone = 0
  for (const a of sim.allies('ally')) sim.removeBuff(a, 'yg_zone')
  sim.newAttack()
  const pool1 = sim.punchlinePool()
  sim.hit(yg, foes[0], { type: 'basic', elem: 'Physical', mult: 1, toughDmg: 0, label: 'Yao basic (no zone)' })
  const noZone = sim.punchlinePool() - pool1

  // Great Boon: an ally's single-target attack is the one it hits, not any other enemy.
  sim.addCb(yg, 20)
  const mark = sim.logger.events.length
  sim.hit(ally, foes[1], { type: 'basic', elem: 'Physical', mult: 1, toughDmg: 0, label: 'Boon probe' })
  const boons = (sim.logger.events.slice(mark) as Array<{ type: string; target?: string; payload?: Record<string, unknown> }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Great Boon')

  // An Elation Skill counts as an attack (Great Boon once); plain Elation DMG does not.
  const markSkill = sim.logger.events.length
  kit.onAhaInstant!(sim, yg, sim.rt(yg))
  const skillBoons = (sim.logger.events.slice(markSkill) as Array<{ type: string; payload?: Record<string, unknown> }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Great Boon')
  const markPlain = sim.logger.events.length
  elationHit(sim, yg, foes[0], 0.5, 'Plain Elation probe', 'Physical', false, 0)
  const plainBoons = (sim.logger.events.slice(markPlain) as Array<{ type: string; payload?: Record<string, unknown> }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Great Boon')

  // "If this attack consumes Skill Points, additionally triggers Great Boon 1 time."
  const boonRun = (spend: boolean, kind: 'basic' | 'skill'): number => {
    sim.addCb(yg, 20)
    rt.ygBoonBusy = false
    sim.newAttack()
    const markRun = sim.logger.events.length
    sim.actionContext.turnStart(ally.name, kind, {}, ally.id)
    try {
      if (spend && sim.spendSp(1)) { /* real SP-spending action */ }
      sim.hit(ally, foes[0], { type: kind, elem: 'Physical', mult: 1, toughDmg: 0, label: 'Boon SP probe' })
    } finally {
      sim.actionContext.turnEnd(ally.name, kind, ally.id)
    }
    return (sim.logger.events.slice(markRun) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Great Boon').length
  }
  sim.gainSp(3)
  const boonSpSkill = boonRun(true, 'skill')
  const boonFreeSkill = boonRun(false, 'skill')
  const boonBasic = boonRun(false, 'basic')

  // E1: Elation-only DEF ignore, not a global DEF-ignore buff.
  const e1 = prepareBattle({
    team: [{ kitId: 'yao_guang', eidolon: 1, stats: { hp: 6000, atk: 1500, def: 800, spd: 135 } }],
    enemy: { name: 'E1 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e1.initBattle()
  const e1Yg = e1.roster.find(u => u.kitId === 'yao_guang')!
  const e1Buff = e1Yg.buffs.find(b => b.id === 'yg_e1')
  const e1Global = e1Buff?.mods.some(m => m.stat === 'defIgnore') ?? false
  const e1Elation = e1Buff?.mods.find(m => m.stat === 'defIgnoreElation')?.value ?? 0

  // Basic ATK regenerates 1 Skill Point (universal Basic ATK rule).
  sim.drainSp(Math.max(0, sim.sp() - 2))
  const spBasicBefore = sim.sp()
  kit.perform(sim, yg, { kind: 'basic' }, sim.rt(yg))
  const basicSpGain = sim.sp() - spBasicBefore

  yg.energy = yg.maxEnergy
  const plBefore = sim.punchlinePool()
  kit.perform(sim, yg, { kind: 'ult' }, sim.rt(yg))
  const pen = ally.buffs.find(b => b.id === 'yg_rpen')?.mods.find(m => m.stat === 'resPenAll')?.value ?? 0

  return [
    t.ok('Skill: Zone shares Elation with allies', zoneEl1 > 0, `${zoneEl1}`),
    t.ok('A Zone recast does not feed its own Elation back into the converted share',
      Math.abs(zoneEl2 - zoneEl1) < 1e-9, `${zoneEl1} -> ${zoneEl2}`),
    t.eq('Yao Guang Basic ATK regenerates 1 Skill Point', basicSpGain, 1),
    t.eq('While the Zone is active, Yao\'s Basic grants 3 Punchline', inZone, 3),
    t.eq('After the Zone expires, Yao\'s Basic grants no Punchline', noZone, 0),
    t.ok('Great Boon hits the attacked target', boons.length === 1 && boons[0]?.target === foes[1].name,
      boons.map(b => b.target).join(',')),
    t.eq('An Elation Skill attack procs Great Boon once', skillBoons.length, 1),
    t.eq('Plain (non-Skill) Elation DMG does not proc Great Boon', plainBoons.length, 0),
    t.eq('An SP-spending attack procs Great Boon twice', boonSpSkill, 2),
    t.eq('A free Skill that spends no SP procs Great Boon once', boonFreeSkill, 1),
    t.eq('A Basic ATK procs Great Boon once', boonBasic, 1),
    t.eq('E1 keeps a dedicated Elation-only DEF-ignore stat', e1Elation, 0.2),
    t.eq('E1 does not apply a global DEF-ignore buff', e1Global, false),
    t.ok('Ultimate: grants Punchline', sim.punchlinePool() > plBefore, `${plBefore} -> ${sim.punchlinePool()}`),
    t.ok('Ultimate: grants team All-Type RES PEN', pen > 0, `${pen}`),
  ]
}
