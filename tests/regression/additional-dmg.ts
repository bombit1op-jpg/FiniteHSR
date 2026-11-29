/**
 * P1.01 Additional DMG: canonical non-attack semantics from docs/combat_mechanics/Additional DMG.md.
 * Pins the dedicated add hook, no generic onAfterAttack/counter/onHitTaken fanout, no double count,
 * and Frozen/Entanglement ignoring DMG Boost and CRIT.
 */
import { prepareBattle } from '../../src/core/battle'
import {
  SimpleAI, registerEnemyBehavior, unregisterEnemyBehavior, enemyCounterOf,
  type EnemyAbilityDefinition,
} from '../../src/core/enemy'
import { warArmor } from '../../src/core/enemy/passive'
import type { DoTWithSource } from '../../src/core/simulator'
import { case_, type Case } from '../suites'

const SUP = { hp: 30000, atk: 2000, def: 1000, spd: 100 }
const foe = (name: string) => ({
  name, count: 1, hp: 5_000_000, spd: 100, level: 80, toughness: 0,
  weaknesses: ['Ice'] as never, atk: 60,
})
type Sim = ReturnType<typeof prepareBattle>
type Unit = Sim['roster'][number]
type Ev = Sim['logger']['events'][number]

const payloadOf = (ev: Ev): Record<string, unknown> =>
  (ev.payload as Record<string, unknown> | undefined) ?? {}
const dmgWith = (s: Sim, from: number, label: string): Ev[] =>
  s.logger.events.slice(from).filter(ev => ev.type === 'DAMAGE_DEALT' && payloadOf(ev).label === label)
const amountOf = (ev: Ev): number => Number(payloadOf(ev).amount)

const ARMED = 'Silvermane Lieutenant (add probe)'
const PIERCE: EnemyAbilityDefinition = {
  id: 'pierce', name: 'Pierce', targetRule: 'single',
  effects: [{ op: 'attack', mult: 1 }],
}
const reflect: EnemyAbilityDefinition = {
  id: 'shield_reflect', name: 'Shield Reflect', aiPriority: 10,
  effects: [{ op: 'counter', ability: PIERCE, exit: 'manual' }],
}
const armCounter = (): { s: Sim; h: Unit; e: Unit } => {
  const s = prepareBattle({
    team: [{ kitId: 'hook', stats: { ...SUP }, traces: false, skillPriority: 0 }],
    enemy: { ...foe(ARMED), weaknesses: ['Fire'] as never },
    cycles: 1, seed: 7, log: { debug: 7 },
  })
  s.initBattle()
  const h = s.roster.find(u => u.kitId === 'hook')!
  const e = s.roster.find(u => u.side === 'enemy')!
  s.enemyTurn(e, 1)
  return { s, h, e }
}
const castsSince = (s: Sim, from: number, e: Unit, h: Unit): number =>
  s.logger.events.slice(from).filter(ev =>
    ev.type === 'DAMAGE_DEALT' && ev.source === e.name && ev.target === h.name).length
const armorStacks = (e: Unit): number | undefined =>
  e.buffs.find(b => b.id === 'warArmor')?.stacks

const frozenProbe = (boost: boolean) => {
  const s = prepareBattle({
    team: [{ kitId: 'gepard', stats: { ...SUP }, traces: false, skillPriority: 0 }],
    enemy: foe('Frozen probe'), cycles: 1, seed: 7, log: { debug: 7 },
  })
  s.initBattle()
  const u = s.roster.find(x => x.kitId === 'gepard')!
  const t = s.roster.find(x => x.side === 'enemy')!
  if (boost) s.addBuff(u, {
    id: 'probe_boost', name: 'probe boost',
    mods: [{ stat: 'dmgAll', value: 1 }, { stat: 'critRate', value: 1 }, { stat: 'critDmg', value: 1 }],
    turns: 99,
  })
  s.applyDot(t, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 10_000, sourceUnit: u } as DoTWithSource)
  const from = s.logger.events.length
  s.fireFrozenTurn(t)
  const hits = dmgWith(s, from, 'Frozen Additional DMG')
  return { count: hits.length, amount: amountOf(hits[0]), type: hits[0]?.attackType, crit: payloadOf(hits[0]).crit }
}

const entanglementLoss = (boost: boolean): number => {
  const s = prepareBattle({
    team: [{ kitId: 'hook', stats: { ...SUP }, traces: false, skillPriority: 0 }],
    enemy: foe('Entanglement probe'), cycles: 1, seed: 7, log: { debug: 7 },
  })
  s.initBattle()
  const u = s.roster.find(x => x.kitId === 'hook')!
  const t = s.roster.find(x => x.side === 'enemy')!
  if (boost) s.addBuff(u, {
    id: 'probe_boost', name: 'probe boost',
    mods: [{ stat: 'dmgAll', value: 1 }, { stat: 'critRate', value: 1 }, { stat: 'critDmg', value: 1 }],
    turns: 99,
  })
  s.applyDot(t, { kind: 'Entanglement', elem: 'Quantum', turns: 1, baseDmg: 0, sourceUnit: u } as DoTWithSource)
  const before = t.hp
  s.turnPrologue(t)
  return before - t.hp
}

export default (): Case[] => {
  const cases: Case[] = []
  registerEnemyBehavior(ARMED, {
    abilities: [reflect, PIERCE], ai: new SimpleAI(),
    passive: warArmor({ stacks: 7, dmgReduction: 0, shatterPct: 0, brokenPct: 0, delayPct: 0, energyPct: 0 }),
  })
  try {
    {
      const s = prepareBattle({
        team: [{ kitId: 'tribbie', eidolon: 1, stats: { ...SUP }, traces: false, skillPriority: 0 }],
        enemy: foe('Tribbie probe'), cycles: 1, seed: 7, log: { debug: 7 },
      })
      s.initBattle()
      const u = s.roster.find(x => x.kitId === 'tribbie')!
      const t = s.roster.find(x => x.side === 'enemy')!
      s.rt(u).zone = 1
      s.addBuff(u, { id: 'tri_respen', name: 'Numinosity', mods: [], turns: 99 })
      const from = s.logger.events.length
      s.hit(u, t, { type: 'add', statValue: 1000, mult: 1, canCrit: false, noDmgBoost: true, noSeq: true, label: 'probe add' })
      const evs = s.logger.events.slice(from).filter(ev => ev.type === 'DAMAGE_DEALT')
      const adds = evs.filter(ev => payloadOf(ev).label === 'probe add')
      const zones = evs.filter(ev => payloadOf(ev).label === 'Zone Additional DMG')
      const trues = evs.filter(ev => payloadOf(ev).label === 'True DMG')
      cases.push(case_('P1.01.TRG.001 add: dedicated onAdditionalDamage hook replaces generic onAfterAttack',
        adds.length === 1 && zones.length === 0 && trues.length === 1 && adds[0]?.attackType === 'add',
        `add=${adds.length} zone=${zones.length} true=${trues.length} type=${adds[0]?.attackType}`))
    }
    {
      const { s, h, e } = armCounter()
      const hp = h.hp
      const stack = armorStacks(e)
      const from = s.logger.events.length
      s.hit(h, e, { type: 'add', statValue: 1000, mult: 1, canCrit: false, noSeq: true, label: 'probe add' })
      const casts = castsSince(s, from, e, h)
      cases.push(case_('P1.01.TRG.002 add: no enemy Counter and no War Armor stack loss',
        casts === 0 && h.hp === hp && armorStacks(e) === stack && enemyCounterOf(e) !== undefined,
        `casts=${casts} hp=${hp}→${h.hp} armor=${stack}→${armorStacks(e)} armed=${enemyCounterOf(e) !== undefined}`))
    }
    {
      const { s, h, e } = armCounter()
      const stack = armorStacks(e)
      const from = s.logger.events.length
      s.hit(h, e, { type: 'basic', statValue: 1000, mult: 1, canCrit: false, noSeq: true, label: 'probe basic' })
      cases.push(case_('P1.01.TRG.003 attack control: basic still triggers counter and War Armor',
        castsSince(s, from, e, h) === 1 && armorStacks(e) === (stack ?? 0) - 1,
        `casts=${castsSince(s, from, e, h)} armor=${stack}→${armorStacks(e)}`))
    }
    {
      const plain = frozenProbe(false)
      const boosted = frozenProbe(true)
      cases.push(case_('P1.01.DMG.001 Frozen ignores DMG Boost and cannot CRIT',
        plain.count === 1 && boosted.count === 1 && plain.type === 'add' && boosted.type === 'add'
        && boosted.crit === false && plain.amount > 0 && Math.abs(plain.amount - boosted.amount) < 0.001,
        `n=${plain.count}/${boosted.count} type=${plain.type}/${boosted.type} crit=${String(boosted.crit)} dmg=${plain.amount}/${boosted.amount}`))
    }
    {
      const plain = entanglementLoss(false)
      const boosted = entanglementLoss(true)
      cases.push(case_('P1.01.DMG.002 Entanglement ignores DMG Boost and CRIT',
        plain > 0 && Math.abs(plain - boosted) < 0.001,
        `loss=${plain}/${boosted}`))
    }
  } finally {
    unregisterEnemyBehavior(ARMED)
  }
  return cases
}
