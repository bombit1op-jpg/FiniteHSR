/**
 * P2.06 Conditional mods: pins ability-gated OHB, type/element tags, hit-time state gates,
 * and the transient damage-mod window. Snapshots prove gear conditionals exist only during calculation.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import { dmgBoostMult } from '../../src/core/combat/StatResolver'
import type { Buff } from '../../src/core/effects/Buff'
import type { DmgType, Unit } from '../../src/core/entities/Unit'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Ev = { type: string; payload?: Record<string, unknown> }
type Snapshot = { units: Record<string, { buffs: Array<{ id: string; mods: Array<{ stat: string; value: number }> }> }> }

const evs = (sim: ReturnType<typeof prepareBattle>): Ev[] => sim.logger.events as unknown as Ev[]
const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9
const buffs = (mods: Array<[string, number]>): Buff[] => mods.map(([stat, value], i) => ({
  id: `p26_${i}`, name: `p26_${i}`, turns: Infinity,
  mods: [{ stat: stat as Buff['mods'][number]['stat'], value }],
}) as Buff)

const snapshotsAfter = (events: Ev[], type: string): Snapshot[] => {
  const out: Snapshot[] = []
  events.forEach((e, i) => {
    if (e.type !== type) return
    const next = events.slice(i + 1).find(v => v.type === 'STATE_SNAPSHOT')
    const state = next?.payload?.state as Snapshot | undefined
    if (state) out.push(state)
  })
  return out
}

const healAmt = (sim: ReturnType<typeof prepareBattle>, from: number): number => {
  const last = evs(sim).slice(from).filter(e => e.type === 'HEAL_APPLIED').at(-1)
  return (last?.payload as { amount?: number } | undefined)?.amount ?? -1
}

const mkHeal = () => {
  const sim = prepareBattle({
    team: [{ kitId: 'hook', path: 'Abundance', stats: { hp: 30000, atk: 2000, def: 1000, spd: 100 }, gear: { coneId: 'cornucopia', si: 1 } }],
    enemy: mob({ hp: 1_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 600 }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'hook')!
  h.hp = h.maxHp - 10000
  return { sim, h }
}

const mkHit = (hpFrac: number, type: DmgType) => {
  const sim = prepareBattle({
    team: [{ kitId: 'danheng', path: 'Erudition', traces: false, stats: { atk: 1000, critRate: 0, critDmg: 0.5 }, gear: { coneId: 'birth_self', si: 1 } }],
    enemy: mob({ hp: 1_000_000, level: 95, res: {}, toughness: 0, toughnessBars: [] }),
    cycles: 1, seed: 7,
    log: { debug: 6, snapshotOn: ['DAMAGE_CALCULATED', 'HIT_END'] },
  } satisfies BattleSetup)
  const a = sim.roster.find(u => u.name === 'Dan Heng' || u.kitId === 'danheng')!
  const e = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  e.hp = Math.floor(e.maxHp * hpFrac)
  sim.hit(a, e, { type, elem: 'Wind', mult: 1, flat: 0, canCrit: false, label: 'P2.06 probe' })
  return { sim, a }
}

export default (): Case[] => {
  const cases: Case[] = []
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/lightcones.json'), 'utf8')) as Record<string, { name?: string; refinements?: { desc?: string } }>
  const corn = Object.values(raw).find(c => c.name === 'Cornucopia')
  cases.push(t.truthy('P2.06.DATA.001 raw Cornucopia gates OHB to Skill/Ultimate',
    !!corn && /uses their Skill or Ultimate/.test(corn.refinements?.desc ?? ''),
    corn?.refinements?.desc ?? 'missing'))

  const { sim: hs, h } = mkHeal()
  const mini = {
    id: 'mini', name: 'mini', elem: 'Fire', energyMax: 100, base: h.base,
    decide: () => ({ kind: 'basic' } as const),
    perform: (_s: unknown, u: Unit) => hs.heal(u, 1000, u),
  } as never
  let from = evs(hs).length
  hs.heal(h, 1000, h)
  const off = healAmt(hs, from)
  from = evs(hs).length
  hs.performAbility(mini, h, { kind: 'skill' }, hs.rt(h))
  const skill = healAmt(hs, from)
  from = evs(hs).length
  hs.performAbility(mini, h, { kind: 'basic' }, hs.rt(h))
  const basic = healAmt(hs, from)
  cases.push(t.truthy('P2.06.ABILITY.001 whenAbility gates OHB at heal time, not at buff apply',
    off === 1000 && skill === 1120 && basic === 1000,
    `off=${off} skill=${skill} basic=${basic}`))

  const pool = buffs([['boost:skill', 0.2], ['dmg:Wind', 0.3], ['dmgAll', 0.1], ['boost:fua', 0.15], ['boost:ult', 0.4]])
  cases.push(t.truthy('P2.06.TYPE.001 type/element/also tags select boosts without leaking across tags',
    near(dmgBoostMult(pool, 'Wind', 'skill'), 1.6)
    && near(dmgBoostMult(pool, 'Wind', 'skill', ['fua']), 1.75)
    && near(dmgBoostMult(pool, 'Fire', 'skill'), 1.3)
    && near(dmgBoostMult(pool, 'Wind', 'ult'), 1.8),
    `skill=${dmgBoostMult(pool, 'Wind', 'skill')} also=${dmgBoostMult(pool, 'Wind', 'skill', ['fua'])} fire=${dmgBoostMult(pool, 'Fire', 'skill')} ult=${dmgBoostMult(pool, 'Wind', 'ult')}`))

  const low = mkHit(0.4, 'fua')
  const healthy = mkHit(1, 'fua')
  const wrongType = mkHit(0.4, 'skill')
  const lowBoost = low.sim.logger.damage[0]?.boost ?? -1
  const healthyBoost = healthy.sim.logger.damage[0]?.boost ?? -1
  const wrongBoost = wrongType.sim.logger.damage[0]?.boost ?? -1
  cases.push(t.truthy('P2.06.STATE.001 gear state gate reads current target HP and hit type',
    near(lowBoost, 0.48) && near(healthyBoost, 0.24) && near(wrongBoost, 0),
    `low=${lowBoost} healthy=${healthyBoost} skill=${wrongBoost}`))

  const calcSnaps = snapshotsAfter(evs(low.sim), 'DAMAGE_CALCULATED')
  const endSnaps = snapshotsAfter(evs(low.sim), 'HIT_END')
  const hasGearBuff = (s: Snapshot | undefined): boolean =>
    !!s?.units[low.a.id]?.buffs.some(b => b.id === '_gearhm' && b.mods.some(m => m.stat === 'boost:fua'))
  cases.push(t.truthy('P2.06.SNAPSHOT.001 conditional hit mods exist during calculation and are gone by HIT_END',
    calcSnaps.some(hasGearBuff) && !endSnaps.some(hasGearBuff)
    && low.a.buffs.every(b => b.id !== '_gearhm'),
    `calc=${calcSnaps.map(hasGearBuff).join(',')} end=${endSnaps.map(hasGearBuff).join(',')} residual=${low.a.buffs.some(b => b.id === '_gearhm')}`))

  return cases
}
