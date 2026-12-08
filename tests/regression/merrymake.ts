/**
 * §44 P1.35 Merrymake regression: pins raw eidolon params, character-only application,
 * additive buff aggregation, Elation-only damage multiplier, source-side Certified Banger
 * attribution, and CB-linked refresh/expiration of Evanescia's dynamic Merrymake value.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT, case_, t, type Case } from '../suites'
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { cbElationHit, elationHit } from '../../src/core/elation'
import { evanesciaKit, silverWolfLv999Kit, yao_guangKit } from '../../src/core/kits/elation'

const CHARACTERS = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data', 'characters.json'), 'utf8')) as any[]
const MERRY_DOC = readFileSync(join(REPO_ROOT, 'docs', 'combat_mechanics', 'Merrymake.md'), 'utf8')

const SUP = { hp: 30000, atk: 2500, def: 1200, spd: 140 }
const ENEMY = {
  name: 'Merrymake Foe',
  count: 1,
  hp: 8_000_000,
  spd: 80,
  level: 90,
  toughness: 120,
  weaknesses: ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as never,
  atk: 500,
}

type Any = any

function member(kitId: string, over: Any = {}): Any {
  return {
    kitId,
    stats: { ...SUP },
    eidolon: 0,
    levels: { basic: 10, skill: 10, ult: 10, talent: 10 },
    traces: false,
    skillPriority: 0,
    ...over,
  }
}

function mk(...team: Any[]): Any {
  const s = prepareBattle({
    team,
    enemy: { ...ENEMY },
    cycles: 1,
    seed: 7,
    log: { debug: 3 },
  })
  s.initBattle()
  return s
}

function charOf(s: Any, kitId: string): Any {
  const u = s.roster.find((x: Any) => x.kind === 'char' && x.kitId === kitId)
  if (!u) throw new Error(`missing char ${kitId}`)
  return u
}

function rankOf(id: number): Any {
  for (const c of CHARACTERS) {
    const r = Object.values(c.ranks ?? {}).find((x: Any) => x?.id === id)
    if (r) return r
  }
  throw new Error(`missing raw rank ${id}`)
}

function eventsFrom(s: Any, from: number, type: string, pred?: (e: Any) => boolean): Any[] {
  return s.logger.events.slice(from).filter((e: Any) => e.type === type && (!pred || pred(e)))
}

function buffOf(u: Any, id: string): Any | undefined {
  return u.buffs.find((b: Any) => b.id === id)
}

function elationProbe(apply?: (s: Any, u: Any) => void): number {
  const s = mk(member('aventurine_waveflair'))
  const u = charOf(s, 'aventurine_waveflair')
  const target = s.allies('enemy')[0]
  u.base.critRate = 0
  apply?.(s, u)
  return elationHit(s, u, target, 10, 'Merrymake Probe', 'Quantum', false, 100)
}

function yaoSkillProbe(eidolon: number): number {
  const s = mk(member('yao_guang', { eidolon }))
  const u = charOf(s, 'yao_guang')
  u.base.critRate = 0
  ;(s as Any).ahaFixedP = 100
  // isolate the Elation Skill itself: with no Certified Banger the skill's own attack still
  // deals its Elation damage but does not add a Great Boon proc on top.
  s.rt(u).cbStacks = []
  const from = s.logger.events.length
  yao_guangKit.onAhaInstant?.(s, u, s.rt(u))
  return eventsFrom(s, from, 'HIT_END').reduce((sum, e) => sum + Number(e.payload?.amount ?? 0) || 0, 0)
}

function cbSourceProbe(eidolon: number): number {
  const s = mk(member('yao_guang', { eidolon }), member('aventurine_waveflair'))
  const src = charOf(s, 'yao_guang')
  const attacker = charOf(s, 'aventurine_waveflair')
  const target = s.allies('enemy')[0]
  attacker.base.critRate = 0
  s.addCb(src, 100)
  return cbElationHit(s, attacker, target, 10, 'Merrymake CB Probe', 'Physical', src)
}

export default function merrymakeSuite(): Case[] {
  const out: Case[] = []

  {
    const yao = rankOf(150206)
    const pearl = rankOf(150302)
    const ev = rankOf(150506)
    const sw = rankOf(150606)
    const aw = rankOf(151306)
    out.push(t.eq('P1.35.DATA.001 Yao Guang E6 raw params', yao.param_list, [0.25, 1]))
    out.push(t.eq('P1.35.DATA.001 Pearl E2 raw params', pearl.param_list, [0.15, 1]))
    out.push(t.eq('P1.35.DATA.001 Evanescia E6 raw params', ev.param_list, [0.15, 1, 0.02, 120, 4]))
    out.push(t.eq('P1.35.DATA.001 Silver Wolf LV.999 E6 raw params', sw.param_list, [0.2, 0.5]))
    out.push(t.eq('P1.35.DATA.001 Aventurine Waveflair E6 raw params', aw.param_list, [2, 0.25]))
    out.push(t.truthy('P1.35.DATA.001 Merrymake doc is character-only', /character-only stat/i.test(MERRY_DOC) && /increases Elation DMG dealt by a percentage/i.test(MERRY_DOC)))
  }

  {
    const s = mk(member('yao_guang', { eidolon: 6 }), member('pearl'))
    const yao = charOf(s, 'yao_guang')
    const pearl = charOf(s, 'pearl')
    out.push(t.near('P1.35.STAT.001 Yao E6 grants +25% Merrymake', eff(yao).merrymake, 0.25, 1e-9))
    out.push(t.near('P1.35.STAT.001 Yao E6 reaches all ally chars', eff(pearl).merrymake, 0.25, 1e-9))
    out.push(t.eq('P1.35.STAT.001 Yao E6 buff is permanent', buffOf(yao, 'yg_e6')?.turns, Infinity))
    const applied = s.logger.events.filter((e: Any) => e.type === 'BUFF_APPLIED' && e.payload?.id === 'yg_e6')
    out.push(t.eq('P1.35.STAT.001 Yao E6 BUFF_APPLIED count', applied.length, s.roster.filter((x: Any) => x.kind === 'char' && x.side === 'ally').length))
    out.push(t.truthy('P1.35.LOG.001 Yao E6 buff mod exposed', applied.some((e: Any) => (e.payload?.mods ?? []).some((m: Any) => m.stat === 'merrymake' && m.value === 0.25)), JSON.stringify(applied.map((e: Any) => e.payload?.mods))))
  }

  {
    const s = mk(member('pearl', { eidolon: 2 }), member('yao_guang'))
    const pearl = charOf(s, 'pearl')
    const yao = charOf(s, 'yao_guang')
    out.push(t.near('P1.35.STAT.002 Pearl E2 grants +15% Merrymake', eff(pearl).merrymake, 0.15, 1e-9))
    out.push(t.near('P1.35.STAT.002 Pearl E2 reaches ally chars', eff(yao).merrymake, 0.15, 1e-9))
    const leaked = s.roster.filter((x: Any) => x.side === 'ally' && x.kind !== 'char' && x.buffs?.some((b: Any) => b.id === 'pearl_e2'))
    out.push(case_('P1.35.STAT.002 Pearl E2 stays character-only', leaked.length === 0, JSON.stringify(leaked.map((x: Any) => [x.id, x.kind]))))
  }

  {
    const s = mk(member('evanescia', { eidolon: 6 }))
    const ev = charOf(s, 'evanescia')
    out.push(t.near('P1.35.STAT.003 Evanescia E6 base Merrymake', eff(ev).merrymake, 0.15, 1e-9))
    const low = mk(member('evanescia', { eidolon: 5 }))
    out.push(t.near('P1.35.STAT.003 Evanescia below E6 has no Merrymake', eff(charOf(low, 'evanescia')).merrymake, 0, 1e-9))

    const from = s.logger.events.length
    s.addCb(ev, 100)
    out.push(t.near('P1.35.STAT.003 100 CB adds 2% Merrymake', eff(ev).merrymake, 0.17, 1e-9))
    s.addCb(ev, 1100)
    out.push(t.near('P1.35.STAT.003 CB Merrymake caps at 1000 points', eff(ev).merrymake, 0.35, 1e-9))

    const conv = mk(member('evanescia', { eidolon: 6 }))
    const convEv = charOf(conv, 'evanescia')
    const convFrom = conv.logger.events.length
    conv.gainEnergy(convEv, 80)
    out.push(t.near('P1.35.STAT.003 Energy-to-CB conversion refreshes Merrymake', eff(convEv).merrymake, 0.17, 1e-9))
    const convRefresh = eventsFrom(conv, convFrom, 'BUFF_REFRESHED', (e: Any) => e.payload?.id === 'ev_e6_merry')
    out.push(t.truthy('P1.35.LOG.002 Energy-to-CB conversion logs refresh', convRefresh.length === 1, JSON.stringify(convRefresh.map((e: Any) => [e.eventId, e.payload?.mods]))))

    const refreshed = eventsFrom(s, from, 'BUFF_REFRESHED', (e: Any) => e.payload?.id === 'ev_e6_merry')
    out.push(t.truthy('P1.35.LOG.002 CB gain refreshes ev_e6_merry', refreshed.length >= 2, JSON.stringify(refreshed.map((e: Any) => [e.eventId, e.payload?.mods]))))

    const beforeExpire = s.logger.events.length
    ;(s.rt(ev) as Any).cbStacks = []
    evanesciaKit.onCbEnd?.(s, ev, 1200, s.rt(ev))
    out.push(t.near('P1.35.LIFE.001 CB loss removes CB-scaled Merrymake', eff(ev).merrymake, 0.15, 1e-9))
    const expireRefresh = eventsFrom(s, beforeExpire, 'BUFF_REFRESHED', (e: Any) => e.payload?.id === 'ev_e6_merry')
    out.push(t.truthy('P1.35.LOG.002 CB loss refreshes ev_e6_merry', expireRefresh.length === 1, JSON.stringify(expireRefresh.map((e: Any) => [e.eventId, e.payload?.mods]))))
  }

  {
    const s = mk(member('silver_wolf_lv999', { eidolon: 6 }))
    const sw = charOf(s, 'silver_wolf_lv999')
    const ctx = s.rt(sw) as Any
    ctx.swGod = true
    ctx.swEb = 1
    ctx.swMmr = 100
    const from = s.logger.events.length
    silverWolfLv999Kit.perform?.(s, sw, { kind: 'basic' }, ctx)
    const applied = eventsFrom(s, from, 'BUFF_APPLIED', (e: Any) => e.payload?.id === 'sw_e6')
    out.push(t.eq('P1.35.STAT.004 Enhanced Basic applies sw_e6 once', applied.length, 1))
    out.push(t.truthy('P1.35.STAT.004 sw_e6 carries +50% Merrymake', applied.some((e: Any) => (e.payload?.mods ?? []).some((m: Any) => m.stat === 'merrymake' && m.value === 0.5)), JSON.stringify(applied.map((e: Any) => e.payload?.mods))))
    out.push(case_('P1.35.LIFE.002 sw_e6 removed after Enhanced Basic', !buffOf(sw, 'sw_e6')))
  }

  {
    const s = mk(member('aventurine_waveflair', { eidolon: 6 }), member('pearl'))
    const aw = charOf(s, 'aventurine_waveflair')
    const pearl = charOf(s, 'pearl')
    out.push(t.near('P1.35.STAT.005 Aventurine E6 self +25% Merrymake', eff(aw).merrymake, 0.25, 1e-9))
    out.push(t.near('P1.35.STAT.005 Aventurine E6 not team-wide', eff(pearl).merrymake, 0, 1e-9))
    out.push(case_('P1.35.STAT.005 aw_e6 is owner-scoped', !!buffOf(aw, 'aw_e6') && !buffOf(pearl, 'aw_e6')))
  }

  {
    const s = mk(member('yao_guang', { eidolon: 6 }), member('pearl', { eidolon: 2 }))
    const yao = charOf(s, 'yao_guang')
    out.push(t.near('P1.35.STAT.006 Merrymake buffs stack additively', eff(yao).merrymake, 0.4, 1e-9))
    s.addBuff(yao, { id: 'probe_merry', name: 'Probe Merrymake', mods: [{ stat: 'merrymake', value: 0.1 }], turns: Infinity })
    out.push(t.near('P1.35.STAT.006 third Merrymake source adds', eff(yao).merrymake, 0.5, 1e-9))
    s.addBuff(yao, { id: 'probe_merry', name: 'Probe Merrymake', mods: [{ stat: 'merrymake', value: 0.2 }], turns: Infinity })
    out.push(t.near('P1.35.STAT.006 same id refreshes, not stacks', eff(yao).merrymake, 0.6, 1e-9))
    out.push(t.eq('P1.35.STAT.006 same id keeps one buff', yao.buffs.filter((b: Any) => b.id === 'probe_merry').length, 1))
  }

  {
    const base = elationProbe()
    const merry = elationProbe((_s, u) => _s.addBuff(u, { id: 'probe_merry', name: 'Probe Merrymake', mods: [{ stat: 'merrymake', value: 0.25 }], turns: Infinity }))
    out.push(t.near('P1.35.DMG.001 +25% Merrymake multiplies Elation DMG by 1.25', merry / base, 1.25, 2e-3))

    const boosted = elationProbe((_s, u) => _s.addBuff(u, { id: 'probe_boost', name: 'Probe DMG Boost', mods: [{ stat: 'dmgAll', value: 1 }], turns: Infinity }))
    out.push(t.near('P1.35.DMG.002 DMG Boost does not affect Elation DMG', boosted / base, 1, 2e-3))

    out.push(t.near('P1.35.DMG.003 Yao E6 doubles skill multiplier and adds +25% Merrymake', yaoSkillProbe(6) / yaoSkillProbe(5), 2.5, 0.05))
    out.push(t.near('P1.35.DMG.004 CB Elation uses Merrymake from stats source', cbSourceProbe(6) / cbSourceProbe(4), 1.25, 2e-3))
  }

  return out
}
