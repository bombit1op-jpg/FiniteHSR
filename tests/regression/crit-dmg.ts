/**
 * P1.12 CRIT DMG: pins the raw CRIT Multiplier, type-keyed attacker and target crit lanes,
 * no global cap, memosprite live crit-owner source, stack caps, and the Bronya/Sparkle
 * percentage-scaling snapshot rule that forbids one stat-scaled CD buff feeding another.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dealDamage } from '../../src/core/combat/DamageCalculator'
import { eff } from '../../src/core/combat/StatResolver'
import type { Buff } from '../../src/core/effects/Buff'
import type { DmgType, Unit } from '../../src/core/entities/Unit'
import { KITS } from '../../src/core/kits'
import { mob, raw, run } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'

type Mods = [string, number][]
type Ev = { type: string; sourceId?: string; payload?: Record<string, unknown> }

function mkUnit(side: 'ally' | 'enemy', res: Record<string, number> = {}): Unit {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem: 'Physical',
    base: { level: 80, hp: 100000, atk: 100000, def: 500, spd: 100, critRate: 1, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0, buffs: [], dots: [],
    toughness: 0, maxToughness: 0, broken: false, weaknesses: [], res,
  } as unknown as Unit
}

function withBuffs(u: Unit, mods: Mods): Unit {
  if (mods.length)
    u.buffs.push({ id: 'probe', name: 'probe', turns: 99, mods: mods.map(([stat, value]) => ({ stat, value })) } as unknown as Buff)
  return u
}

function hit(type: DmgType, atkMods: Mods, foeMods: Mods, noCrit = false): number {
  const attacker = withBuffs(mkUnit('ally'), atkMods)
  const target = withBuffs(mkUnit('enemy', { Physical: 0.2 }), foeMods)
  return dealDamage({
    attacker, target, elem: 'Physical', type, statValue: 100000, mult: 1,
    canCrit: noCrit ? false : undefined, forceCrit: noCrit ? undefined : true, noDmgBoost: true,
  }, () => 0).dmg
}

function cdValue(u: Unit, id: string): number {
  return u.buffs.find(b => b.id === id)?.mods.find(m => m.stat === 'critDmg')?.value ?? NaN
}

function snapshot(kitId: 'bronya' | 'sparkle', extra?: { value: number; noScalingFeed: boolean }) {
  const c = run({
    team: [{ kitId, stats: { hp: 10000, atk: 1000, def: 500, spd: 100, critDmg: 0.5 }, energyStartFrac: 1 }],
    enemy: mob({ hp: 5_000_000 }),
  })
  const u = c.sim.roster.find(x => x.kitId === kitId)!
  u.base.critDmg = 0.5
  if (extra)
    u.buffs.push({
      id: extra.noScalingFeed ? 'probe_flag' : 'probe_raw', name: 'probe', turns: 99,
      mods: [{ stat: 'critDmg', value: extra.value, noScalingFeed: extra.noScalingFeed }],
    } as unknown as Buff)
  const kit = KITS.find(k => k.id === kitId)!
  if (kitId === 'bronya') {
    u.energy = u.maxEnergy
    kit.perform(c.sim, u, { kind: 'ult' }, c.sim.rt(u))
  } else {
    kit.perform(c.sim, u, { kind: 'skill' }, c.sim.rt(u))
  }
  return { value: cdValue(u, kitId === 'bronya' ? 'belobog_cd' : 'dreamdiver'), sim: c.sim, unit: u }
}

export default function (): Case[] {
  const textOf = (v: unknown): string => {
    if (typeof v === 'string') return v
    if (Array.isArray(v)) return v.map(textOf).join(' ')
    if (v && typeof v === 'object') return Object.values(v).map(textOf).join(' ')
    return ''
  }
  const mechanics = textOf(JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))).replace(/\s+/g, ' ')
  const chars = textOf(JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8'))).replace(/\s+/g, ' ')
  const dataOk = mechanics.includes('CRIT DMG is a character-only stat') &&
    /DoT\s*,\s*True DMG\s*,\s*and Weakness Break\s*-related DMG cannot CRIT/.test(mechanics) &&
    /CRIT Multiplier\s*=\s*\{\s*1\s*\+\s*CRIT DMG/.test(mechanics) &&
    chars.includes("Bronya's CRIT DMG increase via percentage scaling of stats") &&
    chars.includes("Sparkle's CRIT DMG increase via percentage scaling of stats") &&
    chars.includes('stacking up to 2 time(s)')

  const base = hit('skill', [], [])
  const skillTyped = hit('skill', [['critDmg:skill', 0.5]], [])
  const skillTypedOnFua = hit('fua', [['critDmg:skill', 0.5]], [])
  const fuaTyped = hit('fua', [['critDmg:fua', 0.5]], [])
  const addTyped = hit('add', [['critDmg:add', 1]], [])
  const statOk = Math.abs(skillTyped - base * 4 / 3) <= 2 && Math.abs(skillTypedOnFua - base) <= 2 &&
    Math.abs(fuaTyped - base * 4 / 3) <= 2 && Math.abs(addTyped - base * 5 / 3) <= 2

  const foeFua = hit('fua', [], [['critDmgTaken:fua', 0.25]])
  const foeSkill = hit('skill', [], [['critDmgTaken:fua', 0.25]])
  const attackerTaken = hit('skill', [['critDmgTaken:skill', 0.5]], [])
  const tgtOk = Math.abs(foeFua - base * 7 / 6) <= 2 && Math.abs(foeSkill - base) <= 2 && Math.abs(attackerTaken - base) <= 2

  const huge = hit('skill', [['critDmg', 5]], [])
  const noCrit = hit('skill', [['critDmg', 5]], [], true)
  const plainNoCrit = hit('skill', [], [], true)
  const dmgOk = Math.abs(huge - base * 13 / 3) <= 3 && noCrit === plainNoCrit

  const bBase = snapshot('bronya').value
  const bFlag = snapshot('bronya', { value: 10, noScalingFeed: true }).value
  const bRaw = snapshot('bronya', { value: 10, noScalingFeed: false }).value
  const sBase = snapshot('sparkle').value
  const sFlag = snapshot('sparkle', { value: 10, noScalingFeed: true }).value
  const sRaw = snapshot('sparkle', { value: 10, noScalingFeed: false }).value
  const execOk = Number.isFinite(bBase) && Number.isFinite(sBase) && Math.abs(bFlag - bBase) < 1e-9 &&
    Math.abs(sFlag - sBase) < 1e-9 && bRaw > bBase + 0.5 && sRaw > sBase + 0.5

  const owner = mkUnit('ally')
  owner.base.critDmg = 0.5
  const memo = mkUnit('ally')
  memo.kind = 'summon'
  memo.critOwner = owner
  const memoBefore = eff(memo).critDmg
  owner.buffs.push({ id: 'owner_cd', name: 'owner cd', turns: 99, mods: [{ stat: 'critDmg', value: 0.7 }] } as unknown as Buff)
  const memoAfter = eff(memo).critDmg

  const capCtx = run({ team: [{ kitId: 'gepard', stats: { hp: 20000, def: 2000, spd: 100 } }], enemy: mob({ hp: 5_000_000 }) })
  const foe = capCtx.sim.roster.find(x => x.kind === 'enemy')!
  for (let i = 0; i < 3; i++)
    capCtx.sim.addBuff(foe, { id: 'topaz_debtor', name: 'Debtor', sourceId: 'probe_topaz', turns: Infinity, maxStacks: 2, mods: [{ stat: 'critDmgTaken:fua', value: 0.25 }] })
  const stacks = foe.buffs.find(b => b.id === 'topaz_debtor')?.stacks ?? 0
  const lifeOk = Math.abs(memoBefore - 0.5) < 1e-9 && Math.abs(memoAfter - 1.2) < 1e-9 && stacks === 2

  const logCtx = snapshot('bronya', { value: 10, noScalingFeed: true })
  const events = logCtx.sim.logger.events as unknown as Ev[]
  const applied = events.find(e => e.type === 'BUFF_APPLIED' && e.payload?.id === 'belobog_cd')
  const mods = applied?.payload?.mods as { stat: string; value: number; noScalingFeed?: boolean }[] | undefined
  const logOk = !!applied && applied.sourceId === logCtx.unit.id && !!mods?.some(m => m.stat === 'critDmg' && m.noScalingFeed === true)

  return [
    raw('P1.12.DATA.001 raw CRIT DMG contract and Bronya/Sparkle non-recursion notes', dataOk),
    raw('P1.12.STAT.001 attacker critDmg type lanes add only on matching hit types', statOk,
      `skill=${skillTyped}/${base} fua=${fuaTyped}/${base} add=${addTyped}/${base}`),
    raw('P1.12.TGT.001 target critDmgTaken lane stays target-side and type-keyed', tgtOk,
      `foeFua=${foeFua} foeSkill=${foeSkill} attacker=${attackerTaken} base=${base}`),
    raw('P1.12.EXEC.001 stat-scaled CD buffs do not feed Bronya or Sparkle snapshots', execOk,
      `bronya=${bFlag}/${bBase}/${bRaw} sparkle=${sFlag}/${sBase}/${sRaw}`),
    raw('P1.12.DMG.001 no global CD cap and no crit multiplier on canCrit:false', dmgOk,
      `huge=${huge}/${base} noCrit=${noCrit}/${plainNoCrit}`),
    raw('P1.12.LIFE.001 memosprite reads live owner CD and Debtor caps at two stacks', lifeOk,
      `memo=${memoBefore}->${memoAfter} stacks=${stacks}`),
    raw('P1.12.LOG.001 sourced CD buff event carries raw-excluded mod metadata', logOk,
      `source=${String(applied?.sourceId)} mods=${JSON.stringify(mods)}`),
  ]
}
