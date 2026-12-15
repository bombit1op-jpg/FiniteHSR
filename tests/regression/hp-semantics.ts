/** P1.32 HP canon (hsr-data combat_mechanics.json "HP" / characters.json / docs/combat_mechanics/HP.md):
 *  HP loss, consumption, drain, restore, revival and redirect are separate semantics.
 *  Self costs and drains must mutate HP through one typed choke point and then announce the
 *  actual amount through `fireAllyHpLoss`. Mooncocoon consumes 500% of the original value after
 *  the ally is floored at 1 HP. Fu Xuan distributes 65% of incoming damage before shields, under
 *  an explicit Max HP-based cap; post-hit damage must not be redistributed twice. Mydei A1 turns
 *  a killing blow in Vendetta into a 50% Max HP revival, three times per battle. Intercept and
 *  redirect events must carry source identity, kind and phase for log inspection. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { prepareBattle, type TeamSpec } from '../../src/core/battle'
import type { Unit } from '../../src/core/entities/Unit'
import { case_, type Case } from '../suites'

const SUP = { hp: 30000, atk: 2000, def: 1000, spd: 100 }
const foe = () => ({ name: 'HP Test Foe', count: 1, hp: 5_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'] as never, atk: 600 })
const member = (kitId: string, over: Partial<TeamSpec> = {}): TeamSpec => ({ kitId, stats: { ...SUP }, traces: false, skillPriority: 0, ...over })
const mk = (team: TeamSpec[]) => {
  const s = prepareBattle({ team, enemy: foe(), cycles: 1, seed: 7, log: { debug: 7 } })
  s.initBattle()
  return { s, enemyUnit: s.roster.find(u => u.side === 'enemy')! }
}
const unitOf = (s: ReturnType<typeof mk>['s'], kitId: string): Unit => s.roster.find(u => u.side === 'ally' && u.kitId === kitId)!
const pay = (e: { payload?: Record<string, unknown> } | undefined): Record<string, unknown> => e?.payload ?? {}
const after = (s: ReturnType<typeof mk>['s'], from: number, type: string) => s.logger.events.slice(from).find(e => e.type === type)

type Loss = { name: string; amount: number }
const installProbe = (s: ReturnType<typeof mk>['s'], keep: Unit[]): Loss[] => {
  const losses: Loss[] = []
  const kit = {
    id: 'hpProbe', name: 'HP Probe', elem: 'Fire', energyMax: 100,
    base: { level: 80, hp: 1000, atk: 1, def: 1, spd: 100 },
    decide: () => ({ kind: 'basic' } as const),
    perform: () => {},
    onAllyHpLoss: (_s: unknown, _owner: Unit, target: Unit, amount: number) => { losses.push({ name: target.name, amount }) },
  } as never
  s.kits.set('hpProbe', kit)
  const probe = s.roster.find(u => u.side === 'ally' && u.kind === 'char' && !keep.includes(u))!
  probe.kitId = 'hpProbe'
  return losses
}

export default (): Case[] => {
  const cases: Case[] = []
  const root = process.cwd()
  const raw = JSON.parse(readFileSync(resolve(root, 'hsr-data/characters.json'), 'utf8')) as Record<string, unknown>
  const characters = (Array.isArray(raw) ? raw : Object.values(raw)) as Array<Record<string, any>>
  const char = (name: string) => characters.find(c => c.name === name)!
  const skill = (name: string, id: string): number[] =>
    char(name).skills[id].levels['1'].params ?? char(name).skills[id].levels['1'].param_list
  const hpDoc = readFileSync(resolve(root, 'docs/combat_mechanics/HP.md'), 'utf8')

  cases.push(case_('P1.32.DATA.001 raw self-cost scalars',
    skill('Arlan', '100802')[0] === 0.15 &&
    skill('Mortenax Blade', '150702')[3] === 0.1 &&
    skill('Mortenax Blade', '150703')[0] === 0.2 &&
    skill('Jade', '131402')[1] === 0.02,
    `Arlan=${skill('Arlan', '100802')[0]} MB=${skill('Mortenax Blade', '150702')[3]}/${skill('Mortenax Blade', '150703')[0]} Jade=${skill('Jade', '131402')[1]}`))

  cases.push(case_('P1.32.DATA.002 raw drain and revive scalars',
    skill('Castorice', '140707')[0] === 0.4 &&
    skill('Evernight', '141302')[5] === 0.1 &&
    hpDoc.includes('consumes 5% of this unit\'s current HP') &&
    skill('Mydei', '140404')[3] === 0.5 &&
    hpDoc.includes('restores HP by 50% of his Max HP'),
    `Cast=${skill('Castorice', '140707')[0]} Ever=${skill('Evernight', '141302')[5]} Mydei=${skill('Mydei', '140404')[3]}`))

  cases.push(case_('P1.32.DATA.003 raw redirect scalars',
    skill('Fu Xuan', '120802')[0] === 0.65 &&
    hpDoc.includes('before this DMG is mitigated by any Shields') &&
    hpDoc.includes('consume HP at 500% of the original value') &&
    skill('Castorice', '140703')[4] === 0,
    `FuXuan=${skill('Fu Xuan', '120802')[0]} Moon=500% wing=${skill('Castorice', '140703')[4]}`))

  {
    const { s, enemyUnit } = mk([member('arlan'), member('hook')])
    const a = unitOf(s, 'arlan')
    const losses = installProbe(s, [a])
    const cost = Math.round(a.maxHp * 0.15)
    s.kits.get('arlan')!.perform!(s, a, { kind: 'skill' }, s.rt(a))
    cases.push(case_('P1.32.EXEC.001 Arlan skill consumes Max HP and fires hook',
      a.hp === a.maxHp - cost && losses.some(x => x.name === a.name && x.amount === cost),
      `hp=${a.hp}/${a.maxHp} losses=${JSON.stringify(losses)}`))
    void enemyUnit
  }

  {
    const { s } = mk([member('mortenax_blade'), member('hook')])
    const m = unitOf(s, 'mortenax_blade')
    const losses = installProbe(s, [m])
    m.energy = m.maxEnergy
    const cost = Math.round(m.maxHp * 0.2)
    s.kits.get('mortenax_blade')!.perform!(s, m, { kind: 'ult' }, s.rt(m))
    cases.push(case_('P1.32.EXEC.002 Blade ult consumes Max HP and fires hook',
      m.hp === m.maxHp - cost && losses.some(x => x.name === m.name && x.amount === cost),
      `hp=${m.hp}/${m.maxHp} losses=${JSON.stringify(losses)}`))
  }

  {
    const { s, enemyUnit } = mk([member('jade'), member('hook')])
    const j = unitOf(s, 'jade')
    const collector = unitOf(s, 'hook')
    const losses = installProbe(s, [j])
    s.rt(j).debtId = collector.id
    collector.hp = collector.maxHp
    const cost = Math.round(collector.maxHp * 0.02)
    s.newAttack()
    s.kits.get('jade')!.onAfterAttack!(s, collector, enemyUnit, 'skill', s.rt(j))
    cases.push(case_('P1.32.EXEC.003 Jade Debt Collector consumes Max HP and fires hook',
      collector.hp === collector.maxHp - cost && losses.some(x => x.name === collector.name && x.amount === cost),
      `hp=${collector.hp}/${collector.maxHp} losses=${JSON.stringify(losses)}`))
  }

  {
    const { s } = mk([member('castorice'), member('hook')])
    const c = unitOf(s, 'castorice')
    const losses = installProbe(s, [c])
    const cost = Math.round(c.maxHp * 0.4)
    s.kits.get('castorice')!.technique!.apply(s, c, s.rt(c))
    cases.push(case_('P1.32.EXEC.004 Castorice technique consumes current HP and fires hook',
      c.hp === c.maxHp - cost && losses.some(x => x.name === c.name && x.amount === cost),
      `hp=${c.hp}/${c.maxHp} losses=${JSON.stringify(losses)}`))
  }

  {
    const { s, enemyUnit } = mk([member('evernight'), member('hook')])
    const e = unitOf(s, 'evernight')
    const losses = installProbe(s, [e])
    const cost = Math.round(e.hp * 0.05)
    void enemyUnit
    s.performAbility(s.kits.get('evernight')!, e, { kind: 'basic' }, s.rt(e))
    cases.push(case_('P1.32.EXEC.005 Evernight A0 drains current HP and fires hook',
      e.hp === e.maxHp - cost && losses.some(x => x.name === e.name && x.amount === cost),
      `hp=${e.hp}/${e.maxHp} losses=${JSON.stringify(losses)}`))
  }

  {
    const { s, enemyUnit } = mk([member('castorice'), member('hook')])
    const c = unitOf(s, 'castorice')
    const mate = unitOf(s, 'hook')
    s.rt(c).newbud = 34000
    s.kits.get('castorice')!.perform!(s, c, { kind: 'ult' }, s.rt(c))
    const wing = s.roster.find(u => u.name.startsWith('Netherwing'))!
    mate.hp = 400
    const from = s.logger.events.length
    const absorbed = s.interceptLoss(mate, 1000, 'attack', enemyUnit)
    const e = after(s, from, 'HP_REDIRECT')
    cases.push(case_('P1.32.EXEC.006 Mooncocoon consumes 500% of original loss',
      wing.hp === 29000 && absorbed === 601 && pay(e).amount === 601 && pay(e).by === 'redirector',
      `wing=${wing.hp} absorbed=${absorbed} payload=${JSON.stringify(pay(e))}`))
  }

  {
    const { s, enemyUnit } = mk([member('castorice'), member('hook')])
    const c = unitOf(s, 'castorice')
    const mate = unitOf(s, 'hook')
    s.rt(c).newbud = 34000
    s.kits.get('castorice')!.perform!(s, c, { kind: 'ult' }, s.rt(c))
    const wing = s.roster.find(u => u.name.startsWith('Netherwing'))!
    wing.hp = 40
    mate.hp = 1
    const absorbed = s.interceptLoss(mate, 2000, 'attack', enemyUnit)
    cases.push(case_('P1.32.EXEC.007 Mooncocoon floor despawns wing',
      absorbed === 2000 && wing.hp === 1 && !s.find(wing.id),
      `absorbed=${absorbed} wingHp=${wing.hp} present=${!!s.find(wing.id)}`))
  }

  {
    const { s, enemyUnit } = mk([member('fuxuan'), member('hook')])
    const fx = unitOf(s, 'fuxuan')
    const mate = unitOf(s, 'hook')
    s.addBuff(fx, { id: 'fx_matrix', name: 'Matrix of Prescience', mods: [], turns: 2 })
    s.addBuff(mate, { id: 'test_shield', name: 'shield', mods: [], shield: 5000 })
    const before = fx.hp
    const from = s.logger.events.length
    const absorbed = s.interceptPreShieldLoss(mate, 1000, 'attack', enemyUnit)
    const post = s.interceptLoss(mate, 1000 - absorbed, 'attack', enemyUnit)
    const e = after(s, from, 'HP_REDIRECT')
    cases.push(case_('P1.32.EXEC.008 Fu Xuan redirects 65% before shields',
      absorbed === 650 && post === 0 && fx.hp === before - 650 &&
      mate.buffs.find(b => b.id === 'test_shield')?.shield === 5000 &&
      e?.source === enemyUnit.name && e?.sourceId === enemyUnit.id &&
      pay(e).phase === 'preShield' && pay(e).kind === 'attack' && pay(e).by === 'redirector',
      `absorbed=${absorbed} post=${post} fxHp=${fx.hp}/${before} event=${JSON.stringify(e?.payload)}`))
  }

  {
    const { s, enemyUnit } = mk([member('fuxuan'), member('hook')])
    const fx = unitOf(s, 'fuxuan')
    const mate = unitOf(s, 'hook')
    s.addBuff(fx, { id: 'fx_matrix', name: 'Matrix of Prescience', mods: [], turns: 2 })
    s.rt(fx).matrixPaid = Math.round(fx.maxHp * 1.5) - 100
    const before = fx.hp
    const absorbed = s.interceptPreShieldLoss(mate, 1000, 'attack', enemyUnit)
    cases.push(case_('P1.32.EXEC.009 Fu Xuan redirect has no 1.5x Max HP cap',
      absorbed === 650 && fx.hp === before - 650,
      `absorbed=${absorbed} fxHp=${fx.hp}/${before} paid=${String(s.rt(fx).matrixPaid)}`))
  }

  {
    const { s, enemyUnit } = mk([member('mydei'), member('hook')])
    const m = unitOf(s, 'mydei')
    m.hp = 100
    s.rt(m).mydeiVendetta = true
    s.rt(m).mydeiCharge = 80
    const from = s.logger.events.length
    const absorbed = s.interceptLoss(m, 5000, 'attack', enemyUnit)
    const e = after(s, from, 'REVIVAL')
    cases.push(case_('P1.32.LIFE.001 Mydei A1 survives killing blow with 50% restore, keeping Vendetta',
      absorbed === 5000 && !m.dead && m.hp === Math.round(m.maxHp * 0.5) &&
      s.rt(m).mydeiCharge === 0 && s.rt(m).mydeiVendetta === true &&
      s.rt(m).mydeiRevives === 2 && e?.source === enemyUnit.name && pay(e).hp === m.hp,
      `absorbed=${absorbed} hp=${m.hp}/${m.maxHp} revives=${String(s.rt(m).mydeiRevives)} event=${JSON.stringify(pay(e))}`))
  }

  {
    const { s, enemyUnit } = mk([member('mydei'), member('hook')])
    const m = unitOf(s, 'mydei')
    const hp = Math.round(m.maxHp * 0.5)
    for (let i = 0; i < 3; i++) {
      m.hp = 100
      s.rt(m).mydeiVendetta = true
      s.interceptLoss(m, 5000, 'attack', enemyUnit)
    }
    m.hp = 100
    s.rt(m).mydeiVendetta = true
    const absorbed = s.interceptLoss(m, 5000, 'attack', enemyUnit)
    cases.push(case_('P1.32.LIFE.002 Mydei A1 limited to three revives',
      s.rt(m).mydeiRevives === 0 && absorbed === 0 && m.hp === 100 &&
      s.rt(m).mydeiVendetta === true && hp === 15000,
      `revives=${String(s.rt(m).mydeiRevives)} absorbed=${absorbed} hp=${m.hp}`))
  }

  {
    const { s, enemyUnit } = mk([member('hook'), member('natasha')])
    const h = unitOf(s, 'hook')
    let seen = -1
    const fn = (_t: Unit, dmg: number, kind: string) => { seen = dmg; return 100 }
    s.addLossInterceptor(fn as never)
    const from = s.logger.events.length
    const absorbed = s.interceptLoss(h, 1000, 'dot', enemyUnit)
    const e = after(s, from, 'HP_INTERCEPT')
    cases.push(case_('P1.32.LOG.001 HP_INTERCEPT carries source kind and by',
      seen === 1000 && absorbed === 100 &&
      e?.source === enemyUnit.name && e?.sourceId === enemyUnit.id &&
      pay(e).amount === 100 && pay(e).remaining === 900 &&
      pay(e).incoming === 1000 && pay(e).kind === 'dot' && pay(e).by === 'interceptor',
      `absorbed=${absorbed} event=${JSON.stringify(e)}`))
  }

  return cases
}
