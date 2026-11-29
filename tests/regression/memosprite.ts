/**
 * §44 P1.34 memosprite regression: pins raw hp_skill params, owner-derived stats, live crit mirror,
 * off-timeline summon turns, action identity, Extra Turns, despawn ownership, and SUMMON_CREATED logs.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT, case_, t } from '../suites'
import { prepareBattle } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import { aglaeaKit, castoriceKit, cyreneKit, evernightKit, hyacineKit, robinSummerettoKit, trailblazerRemembranceKit } from '../../src/core/kits/remembrance'

const CHARACTERS = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data', 'characters.json'), 'utf8')) as any[]
const MEMOSPRITE_DOC = readFileSync(join(REPO_ROOT, 'docs', 'combat_mechanics', 'Memosprite.md'), 'utf8')

const SUP = { hp: 30000, atk: 2500, def: 1200, spd: 140 }
const ENEMY = {
  name: 'Memosprite Foe',
  count: 1,
  hp: 8_000_000,
  spd: 80,
  level: 80,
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
    levels: { basic: 6, skill: 10, ult: 10, talent: 10 },
    traces: false,
    skillPriority: 0,
    ...over,
  }
}

function mk(...kitIds: string[]): Any {
  const s = prepareBattle({
    team: kitIds.map(id => member(id)) as Any,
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

function summonOf(s: Any, id: string): Any {
  const u = (s as Any).roster.find((x: Any) => x.id === id)
  if (!u) throw new Error(`missing summon ${id}`)
  return u
}

function rawChar(name: string, hpSkill?: number): Any {
  const c = CHARACTERS.find((x: Any) => x.name === name && (hpSkill === undefined || x.memosprite?.hp_skill === hpSkill))
  if (!c) throw new Error(`missing raw char ${name}`)
  return c
}

function hpParams(name: string, skillId: number, level: string, hpSkill?: number): number[] {
  return rawChar(name, hpSkill).skills[skillId].levels[level].params
}

function spriteParam(name: string, skillId: number, level: string, idx: number, hpSkill?: number): number {
  return rawChar(name, hpSkill).memosprite.skills[skillId].level[level].param_list[idx]
}

function events(s: Any, type: string, pred?: (e: Any) => boolean): Any[] {
  return s.logger.events.filter((e: Any) => e.type === type && (!pred || pred(e)))
}

function eventsFrom(s: Any, from: number, type: string, pred?: (e: Any) => boolean): Any[] {
  return s.logger.events.slice(from).filter((e: Any) => e.type === type && (!pred || pred(e)))
}

function mark(s: Any): number {
  return s.logger.events.length
}

export default (): Any[] => {
  const out: Any[] = []

  {
    const lv1: Array<[string, number, number[]]> = [
      ['Aglaea', 140204, [0.12, 0, 0, 0.35, 0.44, 180]],
      ['Castorice', 140703, [165, 3, 1, 0.1, 0]],
      ['Hyacine', 140904, [0.5, 1, 0.4, 2, 3]],
      ['Evernight', 141304, [2, 0.3, 2, 160, 0.5, 16, 0.05]],
      ['Cyrene', 141503, [1, 24, 0.25, 12]],
      ['Robin • Summeretto', 151204, [0.7, 1.8, 0, 0, 50, 6, 12, 0.1, 0.005]],
      ['{NICKNAME}', 800704, [130, 0.5, 10, 400]],
    ]
    const lv10: Array<[string, number, number[]]> = [
      ['Aglaea', 140204, [0.3, 0, 0, 0.35, 0.66, 720]],
      ['Castorice', 140703, [165, 3, 1, 0.2, 0]],
      ['Hyacine', 140904, [0.5, 1, 0.8, 2, 3]],
      ['Evernight', 141304, [2, 0.6, 2, 160, 0.5, 16, 0.05]],
      ['Cyrene', 141503, [1, 24, 0.5, 12]],
      ['Robin • Summeretto', 151204, [0.7, 1.8, 0, 0, 50, 6, 12, 0.15, 0.005]],
      ['{NICKNAME}', 800704, [130, 0.8, 10, 640]],
    ]
    const ok1 = lv1.every(([name, id, want]) => JSON.stringify(hpParams(name, id, '1', name === '{NICKNAME}' ? 800704 : undefined)) === JSON.stringify(want))
    const ok10 = lv10.every(([name, id, want]) => JSON.stringify(hpParams(name, id, '10', name === '{NICKNAME}' ? 800704 : undefined)) === JSON.stringify(want))
    const spriteOk = spriteParam('Aglaea', 1140201, '1', 0) === 0.55 && spriteParam('Aglaea', 1140201, '10', 0) === 1.54
    out.push(case_('P1.34.DATA.001 raw hp_skill params and sprite param_list', ok1 && ok10 && spriteOk, `lv1=${ok1} lv10=${ok10} sprite=${spriteOk}`))
  }

  {
    const ok = [
      /100/.test(MEMOSPRITE_DOC),
      /self-destruct/i.test(MEMOSPRITE_DOC),
      /Garmentmaker disappears/i.test(MEMOSPRITE_DOC),
      /10%/.test(MEMOSPRITE_DOC),
      /160/.test(MEMOSPRITE_DOC),
      /50%/.test(MEMOSPRITE_DOC),
      /165/.test(MEMOSPRITE_DOC),
      /Newbud/i.test(MEMOSPRITE_DOC),
      /Demiurge/.test(MEMOSPRITE_DOC),
      /immediately takes action/i.test(MEMOSPRITE_DOC),
      /3 turns/.test(MEMOSPRITE_DOC),
      /30%—66%/.test(MEMOSPRITE_DOC),
      /10% Charge/.test(MEMOSPRITE_DOC),
    ].every(Boolean)
    out.push(case_('P1.34.DATA.002 memosprite canon snippets', ok))
  }

  {
    const s = mk('aglaea', 'hook')
    const a = charOf(s, 'aglaea')
    const before = eff(a)
    aglaeaKit.technique!.apply(s, a, s.rt(a))
    const gm = summonOf(s, `gm_${a.id}`)
    const p = hpParams('Aglaea', 140204, '10')
    out.push(t.eq('P1.34.STAT.001 Garmentmaker HP from owner', gm.base.hp, Math.max(1, Math.round(before.hp * p[4] + p[5]))))
    out.push(t.eq('P1.34.STAT.001 Garmentmaker SPD from owner', gm.base.spd, Math.max(1, Math.round(before.spd * p[3]))))
    out.push(t.eq('P1.34.STAT.001 Garmentmaker ATK from owner', gm.base.atk, before.atk))
    out.push(t.near('P1.34.STAT.001 Garmentmaker CRIT from owner', eff(gm).critRate, eff(a).critRate, 1e-9))
    out.push(t.eq('P1.34.STAT.001 Garmentmaker ownerId', s.rt(gm).ownerId, a.id))

    const created = events(s, 'SUMMON_CREATED').find((ev: Any) => ev.targetId === gm.id)
    out.push(t.truthy('P1.34.LOG.001 Garmentmaker SUMMON_CREATED owner attribution', !!created && created.sourceId === a.id && created.payload?.ownerId === a.id && created.payload?.kind === 'summon', JSON.stringify(created)))

    const from = mark(s)
    const beforeDamage = s.ownerDamage.get(a.id) ?? 0
    ;(s as Any).turns.summonTurn(gm)
    const action = eventsFrom(s, from, 'ACTION_START').find((ev: Any) => ev.sourceId === gm.id)
    const afterDamage = s.ownerDamage.get(a.id) ?? 0
    out.push(t.truthy('P1.34.EXEC.001 Garmentmaker ACTION_START source identity', !!action && action.payload?.ownerId === a.id && action.payload?.kind === 'summon', JSON.stringify(action)))
    out.push(t.truthy('P1.34.EXEC.001 Garmentmaker damage folded to owner', afterDamage > beforeDamage, `${beforeDamage} -> ${afterDamage}`))
  }

  {
    const s = mk('hyacine', 'hook')
    const h = charOf(s, 'hyacine')
    const before = eff(h)
    s.sp = 5 as Any
    hyacineKit.perform(s, h, { kind: 'skill' }, s.rt(h))
    const ica = summonOf(s, `ica_${h.id}`)
    const p = hpParams('Hyacine', 140904, '10')
    out.push(t.eq('P1.34.STAT.002 Little Ica HP from owner', ica.base.hp, Math.max(1, Math.round(before.hp * p[0]))))
    out.push(t.eq('P1.34.STAT.002 Little Ica ATK from owner', ica.base.atk, before.atk))
    out.push(t.eq('P1.34.STAT.002 Little Ica off-timeline SPD', ica.base.spd, 0))
    out.push(t.near('P1.34.STAT.002 Little Ica live CRIT Rate', eff(ica).critRate, eff(h).critRate, 1e-9))
    out.push(t.near('P1.34.STAT.002 Little Ica live CRIT DMG', eff(ica).critDmg, eff(h).critDmg, 1e-9))
    out.push(t.eq('P1.34.STAT.002 Little Ica ownerId', s.rt(ica).ownerId, h.id))

    const from = mark(s)
    ;(s as Any).turns.summonTurn(ica)
    out.push(case_('P1.34.EXEC.002 off-timeline summon has no summon-turn ACTION_START', !eventsFrom(s, from, 'ACTION_START').some((ev: Any) => ev.sourceId === ica.id), ica.id))
  }

  {
    const s = mk('evernight', 'hook')
    const e = charOf(s, 'evernight')
    const eve = summonOf(s, `evey_${e.id}`)
    const before = eff(e)
    const p = hpParams('Evernight', 141304, '10')
    out.push(t.eq('P1.34.STAT.003 Evey HP from owner', eve.base.hp, Math.max(1, Math.round(before.hp * p[4]))))
    out.push(t.eq('P1.34.STAT.003 Evey SPD from owner', eve.base.spd, p[3]))
    out.push(t.eq('P1.34.STAT.003 Evey ATK from owner', eve.base.atk, before.atk))
    out.push(t.near('P1.34.STAT.003 Evey CRIT Rate source', eff(eve).critRate, eff(e).critRate, 1e-9))
    out.push(t.eq('P1.34.STAT.003 Evey ownerId', s.rt(eve).ownerId, e.id))

    ;(s.rt(e) as Any).everMemoria = 15
    const from = mark(s)
    evernightKit.technique!.apply(s, e, s.rt(e))
    out.push(t.truthy('P1.34.EXEC.003 Evey immediate turn at memoria cap', eventsFrom(s, from, 'EXTRA_TURN').some((ev: Any) => ev.targetId === eve.id), JSON.stringify(eventsFrom(s, from, 'EXTRA_TURN').map((ev: Any) => [ev.eventId, ev.targetId]))))
  }

  {
    const s = mk('castorice', 'hook')
    const c = charOf(s, 'castorice')
    const ctx = s.rt(c)
    ctx.newbud = 34000
    castoriceKit.perform(s, c, { kind: 'ult' }, ctx)
    const nw = summonOf(s, `nw_${c.id}`)
    out.push(t.eq('P1.34.STAT.004 Netherwing HP equals Newbud cap', nw.base.hp, 34000))
    out.push(t.eq('P1.34.STAT.004 Netherwing SPD from raw ult', nw.base.spd, hpParams('Castorice', 140703, '10')[0]))
    out.push(t.eq('P1.34.STAT.004 Netherwing ownerId', s.rt(nw).ownerId, c.id))

    ;(s.rt(nw) as Any).nwTurns = 2
    ;(s as Any).roster.filter((u: Any) => u.side === 'enemy').forEach((u: Any) => { u.dead = true })
    const from = mark(s)
    castoriceKit.onSummonTurn?.(s, nw, c, ctx)
    const despawns = eventsFrom(s, from, 'SUMMON_DESPAWNED')
    out.push(case_('P1.34.LIFE.002 Netherwing despawns after third turn', !(s as Any).roster.some((u: Any) => u.id === nw.id)))
    out.push(case_('P1.34.LIFE.002 Netherwing despawn event carries ownerId', despawns.some((ev: Any) => ev.targetId === nw.id && ev.payload?.ownerId === c.id), JSON.stringify(despawns.map((ev: Any) => [ev.eventId, ev.targetId, ev.payload?.ownerId]))))
  }

  {
    const s = mk('cyrene', 'hook')
    const c = charOf(s, 'cyrene')
    const before = eff(c)
    const p = hpParams('Cyrene', 141503, '10')
    const ctx = s.rt(c)
    ctx.cyRec = p[1]
    ctx.cyRipples = false
    cyreneKit.perform(s, c, { kind: 'ult' }, ctx)
    const demi = summonOf(s, `demi_${c.id}`)
    out.push(t.eq('P1.34.STAT.005 Demiurge HP from owner', demi.base.hp, Math.max(1, Math.round(before.hp * p[0]))))
    out.push(t.eq('P1.34.STAT.005 Demiurge off-timeline SPD', demi.base.spd, 0))
    out.push(t.eq('P1.34.STAT.005 Demiurge untargetable', demi.untargetable, true))
    out.push(t.near('P1.34.STAT.005 Demiurge CRIT Rate source', eff(demi).critRate, eff(c).critRate, 1e-9))
    out.push(t.eq('P1.34.STAT.005 Demiurge ownerId', s.rt(demi).ownerId, c.id))
    out.push(t.truthy('P1.34.EXEC.003 Demiurge extra turn', events(s, 'EXTRA_TURN').some((ev: Any) => ev.targetId === demi.id), JSON.stringify(events(s, 'EXTRA_TURN').map((ev: Any) => [ev.eventId, ev.targetId]))))

    const from = mark(s)
    ;(s as Any).turns.summonTurn(demi)
    out.push(case_('P1.34.EXEC.002 Demiurge absent from summon-turn timeline', !eventsFrom(s, from, 'ACTION_START').some((ev: Any) => ev.sourceId === demi.id) && demi.base.spd === 0, `spd=${demi.base.spd}`))
  }

  {
    const s = mk('robin', 'hook')
    const r = charOf(s, 'robin')
    const before = eff(r)
    const p = hpParams('Robin • Summeretto', 151204, '10')
    s.sp = 5 as Any
    robinSummerettoKit.perform(s, r, { kind: 'skill' }, s.rt(r))
    const bird = summonOf(s, `bird_${r.id}`)
    out.push(t.eq('P1.34.STAT.006 Summer Songbirds HP from owner', bird.base.hp, Math.max(1, Math.round(before.hp * p[0]))))
    out.push(t.eq('P1.34.STAT.006 Summer Songbirds off-fever SPD', bird.base.spd, 0))
    out.push(t.near('P1.34.STAT.006 Summer Songbirds CRIT Rate source', eff(bird).critRate, eff(r).critRate, 1e-9))
    out.push(t.eq('P1.34.STAT.006 Summer Songbirds ownerId', s.rt(bird).ownerId, r.id))
  }

  {
    const s = mk('trailblazer_remembrance', 'hook')
    const tb = charOf(s, 'trailblazer_remembrance')
    const ctx = s.rt(tb)
    trailblazerRemembranceKit.onStart?.(s, tb, ctx)
    const before = eff(tb)
    const p = hpParams('{NICKNAME}', 800704, '10', 800704)
    s.sp = 5 as Any
    trailblazerRemembranceKit.perform(s, tb, { kind: 'skill' }, ctx)
    const mem = summonOf(s, `mem_${tb.id}`)
    out.push(t.eq('P1.34.STAT.007 Mem HP from owner', mem.base.hp, Math.max(1, Math.round(before.hp * p[1] + p[3]))))
    out.push(t.eq('P1.34.STAT.007 Mem SPD from raw hp_skill', mem.base.spd, p[0]))
    out.push(t.eq('P1.34.STAT.007 Mem ATK from owner', mem.base.atk, Math.round(before.atk)))
    out.push(t.near('P1.34.STAT.007 Mem live CRIT Rate', eff(mem).critRate, eff(tb).critRate, 1e-9))
    out.push(t.near('P1.34.STAT.007 Mem live CRIT DMG', eff(mem).critDmg, eff(tb).critDmg, 1e-9))
    out.push(t.eq('P1.34.STAT.007 Mem ownerId', s.rt(mem).ownerId, tb.id))

    ctx.memActionQueued = true
    const from = mark(s)
    trailblazerRemembranceKit.onTurnEnd?.(s, tb, ctx)
    out.push(t.truthy('P1.34.EXEC.003 Mem extra turn on queued charge', eventsFrom(s, from, 'EXTRA_TURN').some((ev: Any) => ev.targetId === mem.id), JSON.stringify(eventsFrom(s, from, 'EXTRA_TURN').map((ev: Any) => [ev.eventId, ev.targetId]))))
  }

  {
    const s = mk('aglaea', 'hook')
    const a = charOf(s, 'aglaea')
    a.energy = a.maxEnergy
    const ctx = s.rt(a)
    aglaeaKit.perform(s, a, { kind: 'ult' }, ctx)
    const gm = summonOf(s, `gm_${a.id}`)
    const cd = summonOf(s, `gmcd_${a.id}`)
    out.push(t.eq('P1.34.LIFE.001 Garmentmaker countdown SPD', cd.base.spd, 100))
    const energyBefore = a.energy
    const from = mark(s)
    ;(s as Any).turns.timerTurn(cd)
    const despawns = eventsFrom(s, from, 'SUMMON_DESPAWNED')
    out.push(case_('P1.34.LIFE.001 countdown despawns Garmentmaker and timer', !s.find(gm.id) && !s.find(cd.id)))
    out.push(case_('P1.34.LIFE.001 despawn events carry ownerId', ['gm_' + a.id, 'gmcd_' + a.id].every(id => despawns.some((ev: Any) => ev.targetId === id && ev.payload?.ownerId === a.id)), JSON.stringify(despawns.map((ev: Any) => [ev.eventId, ev.targetId, ev.payload?.ownerId]))))
    out.push(case_('P1.34.LIFE.001 Supreme ends and Energy refunded', ctx.supreme === false && a.energy >= energyBefore + 20, `${energyBefore} -> ${a.energy}, supreme=${ctx.supreme}`))
  }

  return out
}
