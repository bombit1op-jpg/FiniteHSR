/** L31 Healing canon (hsr-data combat_mechanics.json "Healing" / "Outgoing Healing Boost",
 *  LC 20001 Cornucopia, LC Time Waits for No One, E4 Castorice, Hyacine+Little Ica):
 *  Heal = (Stat × % + Flat) × (1 + OHB_Healer + IHB_Target − IHR_Target), floored at 0.
 *  OHB source MUST be the explicit heal source (including memosprites), overheal reports
 *  requested vs applied, and the calculated stage is observable before HP mutation. */
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { prepareBattle, type TeamSpec } from '../../src/core/battle'
import type { Unit } from '../../src/core/entities/Unit'
import { case_, type Case } from '../suites'

const SUP = { hp: 30000, atk: 2000, def: 1000, spd: 100 }
const foe = () => ({ name: 'Test Foe', count: 1, hp: 5_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'] as never, atk: 600 })
const natasha = (over: Partial<TeamSpec> = {}): TeamSpec => ({ kitId: 'natasha', stats: { ...SUP }, traces: false, skillPriority: 0, ...over })
const hook = (over: Partial<TeamSpec> = {}): TeamSpec => ({ kitId: 'hook', stats: { ...SUP }, traces: false, skillPriority: 1, ...over })

const mk = (team: TeamSpec[] = [natasha(), hook()]) => {
  const s = prepareBattle({ team, enemy: foe(), cycles: 1, seed: 7, log: { debug: 7 } })
  s.initBattle()
  const n = s.roster.find(u => u.kitId === 'natasha') ?? s.roster.find(u => u.side === 'ally')!
  const h = s.roster.find(u => u.kitId === 'hook') ?? n
  return { s, n, h }
}

const ev = (s: ReturnType<typeof mk>['s'], from: number, type: string) =>
  s.logger.events.slice(from).find(x => x.type === type)
const pay = (e: { payload?: Record<string, unknown> } | undefined): Record<string, unknown> => e?.payload ?? {}
const lastApplied = (s: ReturnType<typeof mk>['s'], from: number) =>
  pay(ev(s, from, 'HEAL_APPLIED')).amount ?? -1

const coreHealCallsWithoutSource = (dir: string): string[] => {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = resolve(dir, entry.name)
    if (entry.isDirectory()) out.push(...coreHealCallsWithoutSource(path))
    else if (entry.name.endsWith('.ts')) {
      const text = readFileSync(path, 'utf8')
      let at = 0
      while ((at = text.indexOf('.heal(', at)) >= 0) {
        let depth = 1
        let commas = 0
        for (let i = at + 6; i < text.length && depth > 0; i++) {
          const ch = text[i]
          if (ch === '(') depth++
          else if (ch === ')') depth--
          else if (ch === ',' && depth === 1) commas++
        }
        if (commas < 2) out.push(`${path}:${text.slice(0, at).split('\n').length}`)
        at += 6
      }
    }
  }
  return out
}

const memoOf = (s: ReturnType<typeof mk>['s'], owner: Unit, suffix = '', sharesOwnerBuffs = false): Unit => {
  const m: Unit = {
    ...owner,
    id: `memo${suffix}`,
    name: `memo${suffix}`,
    kitId: '',
    kind: 'summon',
    sharesOwnerBuffs,
    buffs: [],
    dots: [],
    hp: owner.maxHp,
    maxHp: owner.maxHp,
    energy: 0,
    maxEnergy: 0,
    av: owner.av,
    dead: false,
  }
  s.rt(m).ownerId = owner.id
  s.registerUnit(m)
  return m
}

export default (): Case[] => {
  const cases: Case[] = []
  const root = process.cwd()
  const mechanics = JSON.parse(readFileSync(resolve(root, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text: string; tables: unknown }>
  const coneMap = JSON.parse(readFileSync(resolve(root, 'hsr-data/data/lightcones.json'), 'utf8')) as Record<string, { id: string; name: string; refinements?: { desc?: string; level?: Record<string, { param_list: number[] }> } }>
  const cones = Object.values(coneMap)
  const formula = mechanics.Healing.text.replace(/\s+/g, ' ')
  const corn = cones.find(c => c.id === '20001')!
  const ohbTables = JSON.stringify(mechanics['Outgoing Healing Boost'].tables)

  cases.push(case_('P1.31.DATA.001 raw additive healing formula',
    formula.includes('Healing Amount') && formula.includes('Healing Boost Multiplier') &&
    formula.includes('Outgoing Healing Boost') && formula.includes('Incoming Healing Boost'),
    'Healing/Outgoing Healing Boost text'))

  cases.push(case_('P1.31.DATA.002 raw Cornucopia SI1 OHB',
    corn.name === 'Cornucopia' && /Outgoing Healing increases by #1\[i\]%/.test(corn.refinements?.desc ?? '') &&
    corn.refinements?.level?.['1']?.param_list[0] === 0.12,
    `${corn.name} SI1=${corn.refinements?.level?.['1']?.param_list[0]}`))

  cases.push(case_('P1.31.DATA.003 raw summon OHB sources',
    ohbTables.includes("Hyacine and Little Ica's Outgoing Healing by 25%") &&
    ohbTables.includes("increases Hyacine's and Little Ica's Outgoing Healing by 1%"),
    'Hyacine A2/A6 OHB table entries'))

  {
    const { s, h } = mk()
    s.addBuff(h, { id: 'ohb', name: 'ohb', mods: [{ stat: 'outHeal', value: 0.12 }] })
    s.addBuff(h, { id: 'ihb', name: 'ihb', mods: [{ stat: 'inHeal', value: 0.2 }] })
    h.hp = h.maxHp - 20000
    const from = s.logger.events.length
    s.heal(h, 1000, h)
    cases.push(case_('P1.31.STAT.001 OHB+IHB additive 1.32', lastApplied(s, from) === 1320, String(lastApplied(s, from))))
  }

  {
    const { s, n } = mk([natasha({ gear: { coneId: 'cornucopia', si: 1 } }), hook()])
    const mini = {
      id: 'mini', name: 'mini', elem: 'Fire', energyMax: 100, base: n.base,
      decide: () => ({ kind: 'basic' } as const),
      perform: (_s: unknown, u: Unit) => s.heal(u, 1000, u),
    } as never
    n.hp = n.maxHp - 20000
    const from = s.logger.events.length
    s.performAbility(mini, n, { kind: 'skill' }, s.rt(n))
    cases.push(case_('P1.31.EXEC.001 Cornucopia skill OHB 12%', lastApplied(s, from) === 1220, String(lastApplied(s, from))))
  }

  {
    const { s, n } = mk()
    const m = memoOf(s, n)
    s.addBuff(m, { id: 'memo_ohb', name: 'memo_ohb', mods: [{ stat: 'outHeal', value: 0.25 }] })
    n.hp = n.maxHp - 20000
    const from = s.logger.events.length
    s.heal(n, 1000, m)
    cases.push(case_('P1.31.EXEC.002 memosprite source OHB counts', lastApplied(s, from) === 1250, String(lastApplied(s, from))))
  }

  {
    const { s, n } = mk()
    const m = memoOf(s, n, '2')
    s.addBuff(n, { id: 'actor_ohb', name: 'actor_ohb', mods: [{ stat: 'outHeal', value: 0.5 }] })
    s.addBuff(m, { id: 'src_ohb', name: 'src_ohb', mods: [{ stat: 'outHeal', value: 0.12 }] })
    s.setCurrentActor(n)
    n.hp = n.maxHp - 20000
    const from = s.logger.events.length
    s.heal(n, 1000, m)
    const e = ev(s, from, 'HEAL_APPLIED')
    cases.push(case_('P1.31.EXEC.003 explicit src wins over currentActor',
      lastApplied(s, from) === 1120 && e?.sourceId === m.id && pay(e).ohb === 0.12,
      `amount=${lastApplied(s, from)} sourceId=${e?.sourceId} ohb=${String(pay(e).ohb)}`))
  }

  {
    const { s, n } = mk([natasha({ gear: { coneId: 'time_waits', si: 1 } }), hook()])
    n.hp = n.maxHp - 500
    const from = s.logger.events.length
    s.heal(n, 1000, n)
    const applied = ev(s, from, 'HEAL_APPLIED')
    const pa = pay(applied)
    const tally = s.rt(n).twTally as number | undefined
    cases.push(case_('P1.31.LIFE.001 overheal requested vs applied',
      pa.requested === 1220 && pa.amount === 500 && pa.applied === 500 && n.hp === n.maxHp && tally === 500,
      `requested=${String(pa.requested)} applied=${String(pa.applied)} tally=${String(tally)}`))
  }

  {
    const { s, h } = mk([{ kitId: 'castorice', stats: { ...SUP }, eidolon: 4, skillPriority: 0 }, hook()])
    const c = s.roster.find(u => u.kitId === 'castorice')!
    h.hp = h.maxHp - 20000
    const from = s.logger.events.length
    s.heal(h, 1000, c)
    const e = ev(s, from, 'HEAL_APPLIED')
    cases.push(case_('P1.31.EXEC.004 Castorice E4 incoming heal +20%',
      lastApplied(s, from) === 1200 && pay(e).ihb === 0.2,
      `amount=${lastApplied(s, from)} ihb=${String(pay(e).ihb)}`))
  }

  {
    const { s, n, h } = mk([natasha({ gear: { relicSets: ['warrior_goddess', 'warrior_goddess'] } }), hook()])
    const m = memoOf(s, n, '3')
    h.hp = h.maxHp - 20000
    s.heal(h, 1000, m)
    cases.push(case_('P1.31.EXEC.005 memosprite heal triggers owner relic hook',
      h.buffs.some(b => b.id === 'goddess_cd'),
      `buffs=${h.buffs.map(b => b.id).join(',')}`))
  }

  {
    const { s, n, h } = mk()
    s.addBuff(n, { id: 'fallback_ohb', name: 'fallback_ohb', mods: [{ stat: 'outHeal', value: 0.25 }] })
    s.setCurrentActor(n)
    h.hp = h.maxHp - 20000
    const from = s.logger.events.length
    s.heal(h, 1000)
    cases.push(case_('P1.31.EXEC.006 no-src heal uses currentActor OHB',
      lastApplied(s, from) === 1350 && ev(s, from, 'HEAL_APPLIED')?.sourceId === n.id,
      String(lastApplied(s, from))))
  }

  {
    const { s, n, h } = mk()
    s.addBuff(n, { id: 'calc_ohb', name: 'calc_ohb', mods: [{ stat: 'outHeal', value: 0.2 }] })
    s.addBuff(h, { id: 'calc_ihb', name: 'calc_ihb', mods: [{ stat: 'inHeal', value: 0.1 }] })
    h.hp = h.maxHp - 20000
    const from = s.logger.events.length
    s.heal(h, 1000, n)
    const events = s.logger.events.slice(from)
    const ci = events.findIndex(e => e.type === 'HEAL_CALCULATED')
    const ai = events.findIndex(e => e.type === 'HEAL_APPLIED')
    const pc = pay(events[ci])
    cases.push(case_('P1.31.LOG.001 HEAL_CALCULATED before HEAL_APPLIED',
      ci >= 0 && ci < ai && pc.requested === 1400 &&
      Math.abs(Number(pc.ohb) - 0.3) < 1e-9 && Math.abs(Number(pc.ihb) - 0.1) < 1e-9,
      `calc=${ci} applied=${ai} payload=${JSON.stringify(pc)}`))
  }

  {
    const missingSource = coreHealCallsWithoutSource(resolve(root, 'src/core'))
    cases.push(case_('P1.36.STAT.001 every core heal call carries explicit source',
      missingSource.length === 0,
      missingSource.join(' | ') || '0 no-source heal calls'))
  }

  {
    const { s, n: a } = mk([{ kitId: 'aglaea', stats: { ...SUP }, skillPriority: 0 }, hook()])
    const kit = s.kits.get('aglaea')!
    kit.technique!.apply(s, a, s.rt(a))
    const gm = s.roster.find(u => u.kind === 'summon' && u.name.includes('Garmentmaker'))!
    const missing = Math.min(1000, Math.floor(gm.maxHp / 2))
    gm.hp = gm.maxHp - missing
    s.addBuff(a, { id: 'ag_ohb', name: 'ag_ohb', mods: [{ stat: 'outHeal', value: 0.5 }] })
    a.energy = a.maxEnergy
    const from = s.logger.events.length
    kit.perform(s, a, { kind: 'ult' }, s.rt(a))
    const calc = ev(s, from, 'HEAL_CALCULATED')
    const applied = ev(s, from, 'HEAL_APPLIED')
    cases.push(case_('P1.36.EXEC.001 Aglaea ult restore uses heal pipeline + OHB source',
      calc?.targetId === gm.id && pay(calc).base === missing && pay(calc).requested === Math.round(missing * 1.5) &&
      applied?.sourceId === a.id && pay(applied).amount === missing && pay(applied).ohb === 0.5,
      `base=${String(pay(calc).base)} requested=${String(pay(calc).requested)} sourceId=${applied?.sourceId} amount=${String(pay(applied).amount)}`))
  }

  {
    const { s, n: g, h } = mk([{ kitId: 'gallagher', stats: { ...SUP }, skillPriority: 0 }, hook()])
    const enemy = s.livingEnemiesOf(g)[0]!
    s.addBuff(enemy, { id: 'besotted', name: 'besotted', mods: [], healAttackerOnHit: 1000, sourceId: g.id, turns: 2 })
    s.addBuff(g, { id: 'gall_ohb', name: 'gall_ohb', mods: [{ stat: 'outHeal', value: 0.5 }] })
    s.addBuff(h, { id: 'hook_ohb', name: 'hook_ohb', mods: [{ stat: 'outHeal', value: 0.2 }] })
    h.hp = h.maxHp - 20000
    s.setCurrentActor(h)
    const from = s.logger.events.length
    s.kits.get('gallagher')!.onAfterAttack!(s, h, enemy, 'skill', s.rt(h))
    const calc = ev(s, from, 'HEAL_CALCULATED')
    const applied = ev(s, from, 'HEAL_APPLIED')
    cases.push(case_('P1.36.EXEC.002 off-turn heal uses kit-owner OHB, not currentActor',
      applied?.sourceId === g.id && pay(applied).ohb === 0.5 &&
      Math.abs(Number(pay(calc).mult) - 1.5) < 1e-9,
      `sourceId=${applied?.sourceId} ohb=${String(pay(applied).ohb)} mult=${String(pay(calc).mult)} requested=${String(pay(calc).requested)}`))
  }

  {
    const { s, h } = mk()
    const fy = memoOf(s, h, 'fy', true)
    s.addBuff(h, { id: 'fy_owner_ohb', name: 'fy_owner_ohb', mods: [{ stat: 'outHeal', value: 0.25 }] })
    h.hp = h.maxHp - 20000
    const from = s.logger.events.length
    s.heal(h, 1000, fy)
    const e = ev(s, from, 'HEAL_APPLIED')
    cases.push(case_('P1.36.EXEC.003 true summon heal inherits owner OHB',
      lastApplied(s, from) === 1250 && e?.sourceId === fy.id && pay(e).ohb === 0.25,
      `amount=${lastApplied(s, from)} sourceId=${e?.sourceId} ohb=${String(pay(e).ohb)}`))
  }

  {
    const { s, n } = mk()
    const m = memoOf(s, n, 'raw')
    s.addBuff(n, { id: 'raw_ohb', name: 'raw_ohb', mods: [{ stat: 'outHeal', value: 0.5 }] })
    m.hp = m.maxHp - 500
    const from = s.logger.events.length
    const delta = s.hpChange(m, 200, 'heal')
    const healEvents = s.logger.events.slice(from).some(e => e.type === 'HEAL_CALCULATED' || e.type === 'HEAL_APPLIED')
    cases.push(case_('P1.36.LIFE.001 typed hpChange heal stays raw conversion',
      delta === 200 && m.hp === m.maxHp - 300 && !healEvents,
      `delta=${delta} hp=${m.hp} healEvents=${healEvents}`))
  }

  return cases
}
