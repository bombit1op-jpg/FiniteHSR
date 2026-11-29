/** P1.33 Joint ATK canon (docs/combat_mechanics/Joint ATK.md, hsr-data/characters.json, reference/total_guide.txt):
 *  Joint ATK is several attacks in one action with explicit attacker order, ownership, split and toughness.
 *  Aglaea+Garmentmaker, Castorice+Netherwing, Rin+Archer and Gilgamesh+Saber must keep raw hit shape, source
 *  identity, owner damage attribution, and FUA/action-frame semantics separate from normal single-actor hits. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { prepareBattle, type TeamSpec } from '../../src/core/battle'
import type { Unit } from '../../src/core/entities/Unit'
import { case_, type Case } from '../suites'

const SUP = { hp: 30000, atk: 2500, def: 1200, spd: 140 }
const foe = (over: Partial<any> = {}) => ({ name: 'Joint Foe', count: 1, hp: 8_000_000, spd: 80, level: 80, toughness: 120, weaknesses: ['Lightning', 'Quantum', 'Ice', 'Wind'] as never, atk: 500, ...over })
const member = (kitId: string, over: Partial<TeamSpec> = {}): TeamSpec => ({ kitId, stats: { ...SUP }, traces: false, skillPriority: 0, ...over })
const mk = (team: TeamSpec[], enemyOver: Partial<any> = {}) => {
  const s = prepareBattle({ team, enemy: foe(enemyOver), cycles: 1, seed: 7, log: { debug: 7 } })
  s.initBattle()
  return { s, enemy: s.roster.find(u => u.side === 'enemy')! }
}
const unit = (s: any, kitId: string): Unit => s.roster.find((u: Unit) => u.side === 'ally' && u.kitId === kitId)!

export default (): Case[] => {
  const cases: Case[] = []
  const root = process.cwd()
  const raw = JSON.parse(readFileSync(resolve(root, 'hsr-data/characters.json'), 'utf8')) as any[]
  const chars = Array.isArray(raw) ? raw : Object.values(raw)
  const byName = (name: string) => chars.find((c: any) => c.name === name)
  const params = (c: any, skillId: string) => c.skills[skillId].levels['1'].params ?? c.skills[skillId].levels['1'].param_list
  const notes = (c: any, skillId: string) => String(c.skills[skillId].notes ?? '')

  const aglaea = byName('Aglaea')
  const castorice = byName('Castorice')
  const rin = byName('Rin Tohsaka')
  const gil = byName('Gilgamesh')
  const trail = chars.find((c: any) => String(c.skills?.['800708']?.name ?? '').includes('Together, We Script Tomorrow!'))

  const agP = params(aglaea, '140208')
  const caP = params(castorice, '140709')
  const rinP = params(rin, '150805')
  const gilP = params(gil, '150905')
  cases.push(case_('P1.33.DATA.001 raw joint params and split notes',
    JSON.stringify(agP) === JSON.stringify([1, 0.45, 1, 0.45]) &&
    /Aglaea attacks first, followed by Garmentmaker/.test(notes(aglaea, '140208')) &&
    /25% \+ 25% \+ 25% \+ 25%/.test(notes(aglaea, '140208')) &&
    JSON.stringify(caP) === JSON.stringify([0.4, 0.15, 0.25]) &&
    JSON.stringify(rinP) === JSON.stringify([1.5, 4, 3, 1.5]) &&
    /25% \+ 25% \+ 25% \+ 25%/.test(notes(rin, '150805')) &&
    /20% \+ 20% \+ 20% \+ 20% \+ 20%/.test(notes(rin, '150805')) &&
    JSON.stringify(gilP) === JSON.stringify([2, 3, 3, 120, 8, 1.2]) &&
    /18% \+ 18% \+ 18% \+ 46%/.test(notes(gil, '150905')),
    `ag=${JSON.stringify(agP)} ca=${JSON.stringify(caP)} rin=${JSON.stringify(rinP)} gil=${JSON.stringify(gilP)}`))

  cases.push(case_('P1.33.DATA.002 raw toughness and actor ordering',
    /Aglaea's attack deals 10 Toughness Reduction .* and 5 Toughness Reduction/.test(notes(aglaea, '140208')) &&
    /Garmentmaker's attack deals 10 Toughness Reduction .* and 5 Toughness Reduction/.test(notes(aglaea, '140208')) &&
    /Castorice's attack deals 10 Toughness Reduction/.test(notes(castorice, '140709')) &&
    /Netherwing's attack deals 10 Toughness Reduction/.test(notes(castorice, '140709')) &&
    /Trailblazer's attack deals 5 Toughness Reduction/.test(notes(trail, '800708')) &&
    /Mem's attack deals 5 Toughness Reduction/.test(notes(trail, '800708')) &&
    /Saber attacks first, followed by Gilgamesh/.test(notes(gil, '150905')),
    'raw toughness/order'))

  {
    const { s, enemy } = mk([member('aglaea', { eidolon: 6 }), member('hook')], { count: 2, toughness: 200 })
    const a = unit(s, 'aglaea')
    const kit = s.kits.get('aglaea')!
    const ctx = s.rt(a)
    ctx.eidolon = 6
    a.energy = a.maxEnergy
    kit.perform!(s, a, { kind: 'ult' }, ctx)
    const gm = s.roster.find((u: Unit) => u.kind === 'summon' && u.name.includes('Garmentmaker'))!
    ;(a as any).spd = 170
    ;(gm as any).spd = 330
    const from = s.logger.events.length
    ctx.supreme = true
    kit.perform!(s, a, { kind: 'basic', targetId: enemy.id } as never, ctx)
    const seg = s.logger.events.slice(from)
    const agMain = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Joint ATK (main)' && e.sourceId === a.id)
    const gmMain = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Joint ATK (main)' && e.sourceId === gm.id)
    const agAdj = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Joint ATK (adj)' && e.sourceId === a.id)
    const gmAdj = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Joint ATK (adj)' && e.sourceId === gm.id)
    const labels = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && String(e.payload?.label ?? '').startsWith('Joint ATK')).map((e: any) => `${e.sourceId === a.id ? 'A' : 'G'}:${e.payload.label}`)
    const castT = seg.filter((e: any) => e.type === 'TOUGHNESS_DAMAGE' && e.sourceId === a.id).reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    const gmT = seg.filter((e: any) => e.type === 'TOUGHNESS_DAMAGE' && e.sourceId === gm.id).reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    cases.push(case_('P1.33.HIT.001 Aglaea joint split order and toughness',
      agMain.length === 4 && gmMain.length === 1 && agAdj.length >= 1 && gmAdj.length >= 1 &&
      labels.slice(0, 4).every((x: string) => x.startsWith('A:Joint ATK (main)')) &&
      labels.indexOf('G:Joint ATK (main)') > labels.lastIndexOf('A:Joint ATK (main)') &&
      castT >= 15 && gmT >= 15,
      `labels=${labels.join('|')} castT=${castT} gmT=${gmT}`))
  }

  {
    const { s } = mk([member('aglaea', { eidolon: 6 }), member('hook')])
    const a = unit(s, 'aglaea')
    const kit = s.kits.get('aglaea')!
    const ctx = s.rt(a)
    ctx.eidolon = 6
    a.energy = a.maxEnergy
    kit.perform!(s, a, { kind: 'ult' }, ctx)
    const run = (aspd: number, gspd: number) => {
      const S = mk([member('aglaea', { eidolon: 6 }), member('hook')])
      const A = unit(S.s, 'aglaea')
      const K = S.s.kits.get('aglaea')!
      const C = S.s.rt(A) as any
      C.eidolon = 6
      A.energy = A.maxEnergy
      K.perform!(S.s, A, { kind: 'ult' }, C)
      const G = S.s.roster.find((u: Unit) => u.kind === 'summon' && u.name.includes('Garmentmaker'))!
      A.base.spd = aspd; G.base.spd = gspd; C.supreme = true; C.supStacks = 6
      const from = S.s.logger.events.length
      K.perform!(S.s, A, { kind: 'basic', targetId: S.enemy.id } as never, C)
      const seg = S.s.logger.events.slice(from)
      const aDmg = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.sourceId === A.id && e.payload?.label === 'Joint ATK (main)').reduce((n: number, e: any) => n + Number(e.payload.amount), 0)
      const gDmg = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.sourceId === G.id && e.payload?.label === 'Joint ATK (main)').reduce((n: number, e: any) => n + Number(e.payload.amount), 0)
      return { aDmg, gDmg }
    }
    const base = run(100, 100)
    const boosted = run(170, 330)
    cases.push(case_('P1.33.DMG.001 Aglaea E6 per-actor joint damage bonus',
      boosted.aDmg > base.aDmg && boosted.gDmg > base.gDmg &&
      boosted.gDmg / base.gDmg > boosted.aDmg / base.aDmg,
      `base=${JSON.stringify(base)} boosted=${JSON.stringify(boosted)}`))
  }

  {
    const { s } = mk([member('castorice'), member('hook')])
    const c = unit(s, 'castorice')
    const ctx = s.rt(c)
    ctx.newbud = 34000
    s.kits.get('castorice')!.perform!(s, c, { kind: 'ult' }, ctx)
    const nw = s.roster.find((u: Unit) => u.kind === 'summon' && String(u.name).includes('Netherwing'))!
    const before = s.logger.events.length
    s.kits.get('castorice')!.perform!(s, c, { kind: 'skill' }, ctx)
    const seg = s.logger.events.slice(before)
    const cHits = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.sourceId === c.id && e.payload?.label === 'Boneclaw (Castorice)')
    const nHits = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.sourceId === nw.id && e.payload?.label === 'Boneclaw (Netherwing)')
    const owner = s.ownerDamage.get(c.id) ?? 0
    const nwDirect = s.accounts.get(nw.name)?.total ?? 0
    cases.push(case_('P1.33.DMG.002 Castorice Boneclaw HP scaling and owner fold',
      cHits.length >= 1 && nHits.length >= 1 &&
      cHits[0].payload?.label === 'Boneclaw (Castorice)' &&
      nHits[0].payload?.label === 'Boneclaw (Netherwing)' &&
      owner >= nwDirect && nwDirect > 0,
      `cHits=${cHits.length} nHits=${nHits.length} owner=${owner} nwDirect=${nwDirect}`))
  }

  {
    const { s } = mk([member('castorice'), member('hook')])
    const c = unit(s, 'castorice')
    const ctx = s.rt(c)
    ctx.newbud = 34000
    s.kits.get('castorice')!.perform!(s, c, { kind: 'ult' }, ctx)
    const nw = s.roster.find((u: Unit) => u.kind === 'summon' && String(u.name).includes('Netherwing'))!
    const from = s.logger.events.length
    s.kits.get('castorice')!.perform!(s, c, { kind: 'skill' }, ctx)
    const seg = s.logger.events.slice(from)
    const tough = seg.filter((e: any) => e.type === 'TOUGHNESS_DAMAGE')
    const castT = tough.filter((e: any) => e.sourceId === c.id).reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    const nwT = tough.filter((e: any) => e.sourceId === nw.id).reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    cases.push(case_('P1.33.HIT.002 Castorice Boneclaw toughness per actor',
      castT === 10 && nwT === 10,
      `castT=${castT} nwT=${nwT}`))
  }

  {
    const { s } = mk([member('trailblazer_remembrance'), member('hook')])
    const tb = unit(s, 'trailblazer_remembrance')
    const ctx = s.rt(tb)
    const kit = s.kits.get('trailblazer_remembrance')!
    kit.onStart?.(s, tb, ctx)
    s.sp = 5 as any
    kit.perform!(s, tb, { kind: 'skill' }, ctx)
    const mem = s.roster.find((u: Unit) => u.kind === 'summon' && String(u.name).includes('Mem'))!
    ctx.tbRemEpic = 1
    const from = s.logger.events.length
    kit.perform!(s, tb, { kind: 'basic' }, ctx)
    const seg = s.logger.events.slice(from)
    const tHits = seg.filter((e: any) => e.type === 'TOUGHNESS_DAMAGE' && e.sourceId === tb.id)
    const mHits = seg.filter((e: any) => e.type === 'TOUGHNESS_DAMAGE' && e.sourceId === mem?.id)
    const tbT = tHits.reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    const memT = mHits.reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    cases.push(case_('P1.33.HIT.003 Trailblazer enhanced basic 5+5 toughness',
      !!mem && tbT === 5 && memT === 5,
      `mem=${mem?.name} tbT=${tbT} memT=${memT}`))
  }

  {
    const { s } = mk([member('rin'), member('archer')])
    const rinU = unit(s, 'rin')
    const archer = unit(s, 'archer')
    const ctx = s.rt(rinU)
    s.kits.get('rin')!.onStart?.(s, rinU, ctx)
    const enemy = s.livingEnemiesOf(rinU)[0]
    while (s.sp() > 0) s.spendSp(1)
    const spBefore = s.sp()
    const from = s.logger.events.length
    s.kits.get('rin')!.onAfterAttack!(s, archer, enemy, 'skill', ctx)
    const seg = s.logger.events.slice(from)
    const aHits = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Freeform (Archer)')
    const rHits = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Freeform (Rin)')
    const actionStarts = seg.filter((e: any) => e.type === 'ACTION_START' && e.actionCategory === 'followUpAttack')
    const actionEnds = seg.filter((e: any) => e.type === 'ACTION_END' && e.actionCategory === 'followUpAttack')
    const spGains = seg.filter((e: any) => e.type === 'SP_GAIN').reduce((n: number, e: any) => n + Number(e.payload?.n ?? 0), 0)
    const orderOk = aHits.length === 4 && rHits.length === 5 && seg.findIndex((e: any) => e === aHits[3]) < seg.findIndex((e: any) => e === rHits[0])
    const freeformGain = seg.filter((e: any) => e.type === 'SP_GAIN' && Number(e.payload?.n ?? 0) === 4).length
    cases.push(case_('P1.33.EXEC.001 Rin Freeform joint FUA order split and frame',
      orderOk && actionStarts.length === 1 && actionEnds.length === 1 && freeformGain === 1 && spGains >= 4,
      `aHits=${aHits.length} rHits=${rHits.length} starts=${actionStarts.length} ends=${actionEnds.length} dSp=${s.sp() - spBefore} spGains=${spGains} freeformGain=${freeformGain}`))
  }

  {
    const { s } = mk([member('gilgamesh'), member('saber')])
    const g = unit(s, 'gilgamesh')
    const ctx = s.rt(g)
    s.kits.get('gilgamesh')!.onStart?.(s, g, ctx)
    ctx.tally = 7
    const enemy = s.livingEnemiesOf(g)[0]
    const from = s.logger.events.length
    s.kits.get('gilgamesh')!.onAfterAttack!(s, g, enemy, 'basic', ctx)
    const seg = s.logger.events.slice(from)
    const sHits = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Joint FUA (Saber)')
    const gHits = seg.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Joint FUA (Gilgamesh)')
    const actionStarts = seg.filter((e: any) => e.type === 'ACTION_START' && e.actionCategory === 'followUpAttack')
    const orderOk = sHits.length === 1 && gHits.length === 4 && seg.findIndex((e: any) => e === sHits[0]) < seg.findIndex((e: any) => e === gHits[0])
    cases.push(case_('P1.33.EXEC.002 Gilgamesh joint FUA order split tally reset and frame',
      orderOk && ctx.tally === 0 && actionStarts.length === 1,
      `sHits=${sHits.length} gHits=${gHits.length} tally=${ctx.tally} starts=${actionStarts.length}`))
  }

  {
    const { s } = mk([member('castorice'), member('hook')])
    const c = unit(s, 'castorice')
    const ctx = s.rt(c)
    ctx.newbud = 34000
    s.kits.get('castorice')!.perform!(s, c, { kind: 'ult' }, ctx)
    const nw = s.roster.find((u: Unit) => u.kind === 'summon' && String(u.name).includes('Netherwing'))!
    s.kits.get('castorice')!.perform!(s, c, { kind: 'skill' }, ctx)
    const owner = s.ownerDamage.get(c.id) ?? 0
    const direct = (s.accounts.get(c.name)?.total ?? 0) + (s.accounts.get(nw.name)?.total ?? 0)
    cases.push(case_('P1.33.LOG.001 ownerDamage folds summon joint hit attribution',
      owner === direct && direct > 0,
      `owner=${owner} direct=${direct}`))
  }

  return cases
}
