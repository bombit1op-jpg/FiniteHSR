/**
 * P1.49 True DMG: canonical bypass semantics, raw source list per wiki table, direct HP mutation,
 * structured true-type event identity, and Cipher/Phainon source paths.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { raw as check } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'

type Ev = {
  type: string
  sourceId?: string
  targetId?: string
  attackType?: string
  payload?: Record<string, unknown>
}

const kit = (id: string) => KITS.find(k => k.id === id)!
const events = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const damage = (sim: Simulator, from = 0): Ev[] =>
  events(sim).slice(from).filter(e => e.type === 'DAMAGE_DEALT')
const amount = (e?: Ev): number => typeof e?.payload?.amount === 'number' ? e.payload.amount : NaN
const label = (e?: Ev): string => String(e?.payload?.label ?? '')
const named = (s: string): string => s.replace(/\s+/g, ' ').trim()

export default function (): Case[] {
  const cases: Case[] = []
  const mechanicsRaw = readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')
  const mechanics = JSON.parse(mechanicsRaw) as Record<string, { text?: string; tables?: unknown[] }>
  const trueDmg = mechanics['True DMG']!
  const text = trueDmg.text ?? ''
  const tables = trueDmg.tables ?? []
  const rows = (i: number): Record<string, string>[] => Object.values((tables[i] ?? {}) as Record<string, Record<string, string>>)

  const abilityNames = rows(0).map(r => named(r.Name ?? ''))
  const bonusNames = rows(1).map(r => named(r.Name ?? ''))
  const eidolonNames = rows(2).map(r => named(r.Name ?? ''))
  const rawOk = tables.length === 7 && rows(0).length === 5 && rows(1).length === 1 && rows(2).length === 5
    && text.includes('not considered an attack') && text.includes('not') && text.includes('modified by other multipliers')
    && ['Bloom, Elysium of Beyond', 'God Mode: ON!', "Lemme! Help You!", 'Vibe Checker', 'Yours Truly']
      .every(n => abilityNames.some(x => x.startsWith(n)))
    && bonusNames.some(x => x.startsWith('Magnets and Long Chains'))
    && ['Rite of Sugar Scoop', 'A Tomorrow in Thirteen Shades', 'Dancer of the Muse',
      'Embers of Old Rise Still', 'Shattering Shambles'].every(n => eidolonNames.some(x => x.startsWith(n)))
    && ['Corrupting Shadowfiend: Torrential Rotbringer', 'Moonlit Pegasus', 'Noontide Gryphon',
      'Noontide Gryphon (Bug)'].every(n => text.includes(n))
  cases.push(check('P1.49.RAW.001 raw True DMG definition and source tables', rawOk,
    `tables=${tables.length} ability=${rows(0).length} bonus=${rows(1).length} eidolon=${rows(2).length}`))

  const bypass = new Simulator({ cycles: 1, seed: 7, log: { debug: 7 } })
  for (const k of KITS) bypass.kits.set(k.id, k)
  const src = bypass.addChar('gepard', 'True Probe Source', { hp: 20_000, spd: 100 })
  const foe = bypass.addEnemy({ name: 'True Probe Foe', hp: 100_000, spd: 1, level: 80, toughness: 0, weaknesses: ['Physical'], atk: 800 })
  bypass.addBuff(src, { id: 'probe_src_boost', name: 'probe source boost', mods: [{ stat: 'dmgAll', value: 1 }, { stat: 'critRate', value: 1 }, { stat: 'critDmg', value: 2 }], turns: 99 })
  bypass.addBuff(foe, { id: 'probe_foe_shield', name: 'probe shield', mods: [], shield: 50_000, turns: 99 })
  bypass.addBuff(foe, { id: 'probe_foe_vuln', name: 'probe vulnerability', mods: [{ stat: 'vulnAll', value: 2 }], turns: 99 })
  let intercepted = 0
  bypass.addLossInterceptor((_u, dmg) => { intercepted += dmg; return dmg })
  const hpBefore = foe.hp
  const from = events(bypass).length
  bypass.trueDamage(src, foe, 1_234)
  const produced = damage(bypass, from)
  const calc = events(bypass).slice(from).filter(e => e.type === 'DAMAGE_CALCULATED')
  const hitStart = events(bypass).slice(from).filter(e => e.type === 'HIT_START')
  const shield = foe.buffs.find(b => b.id === 'probe_foe_shield')
  const bypassOk = hpBefore - foe.hp === 1_234 && intercepted === 0 && shield?.shield === 50_000
    && produced.length === 1 && produced[0]?.attackType === 'true' && produced[0]?.sourceId === src.id
    && produced[0]?.targetId === foe.id && amount(produced[0]!) === 1_234 && label(produced[0]!) === 'True DMG'
    && calc.length === 0 && hitStart.length === 0
  cases.push(check('P1.49.BYP.001 True DMG is direct HP mutation with true-type source event',
    bypassOk,
    `loss=${hpBefore - foe.hp} intercepted=${intercepted} shield=${shield?.shield} events=${produced.length}/${calc.length}/${hitStart.length} type=${produced[0]?.attackType}`))

  const cipherSetup = (enemyHp: number[]) => {
    const s = new Simulator({ cycles: 1, seed: 7, log: { debug: 7 } })
    for (const k of KITS) s.kits.set(k.id, k)
    const u = s.addChar('cipher', 'Cipher', { hp: 20_000, atk: 2_000, spd: 200 })
    const foes = enemyHp.map((hp, i) => s.addEnemy({ name: `Cipher Foe ${i + 1}`, hp, spd: 1, level: 80, toughness: 0, weaknesses: ['Quantum'], atk: 800 }))
    u.energy = u.maxEnergy
    ;(s.rt(u).cipherTally as number) = 4_000
    const start = events(s).length
    kit('cipher').perform(s, u, { kind: 'ult' }, s.rt(u))
    const truths = damage(s, start).filter(e => e.attackType === 'true')
    return { s, u, foes, truths }
  }
  const cipherSplit = cipherSetup([1_000_000, 900_000])
  const cipherSingle = cipherSetup([1_000_000])
  const splitMain = cipherSplit.truths.filter(e => e.targetId === cipherSplit.foes[0]!.id).map(amount)
  const splitAdj = cipherSplit.truths.filter(e => e.targetId === cipherSplit.foes[1]!.id).map(amount)
  const singleMain = cipherSingle.truths.filter(e => e.targetId === cipherSingle.foes[0]!.id).map(amount)
  const count = (xs: number[], v: number): number => xs.filter(x => x === v).length
  const cipherOk = splitMain.length === 6 && count(splitMain, 200) === 5 && count(splitMain, 1_500) === 1
    && splitAdj.length === 1 && splitAdj[0] === 1_500
    && singleMain.length === 6 && count(singleMain, 200) === 5 && count(singleMain, 3_000) === 1
    && cipherSplit.truths.every(e => e.sourceId === cipherSplit.u.id && label(e) === 'True DMG')
  cases.push(check('P1.49.SRC.001 Cipher ult: first True 25% as 5 equal instances + distributed 75% share',
    cipherOk,
    `splitMain=[${splitMain.join(',')}] splitAdj=[${splitAdj.join(',')}] singleMain=[${singleMain.join(',')}] types=${cipherSplit.truths.map(e => e.attackType).join(',')}`))

  const phainon = new Simulator({ cycles: 1, seed: 7, log: { debug: 7 } })
  for (const k of KITS) phainon.kits.set(k.id, k)
  const owner = phainon.addChar('phainon', 'Phainon', { hp: 20_000, atk: 2_000, spd: 100 })
  const phFoes = [1_000_000, 900_000].map((hp, i) => phainon.addEnemy({ name: `Phainon Foe ${i + 1}`, hp, spd: 1, level: 80, toughness: 0, weaknesses: ['Physical'], atk: 800 }))
  const pctx = phainon.rt(owner)
  pctx.eidolon = 6
  ;(pctx.coreflame as number) = 12
  kit('phainon').perform(phainon, owner, { kind: 'ult' }, pctx)
  const kh = phainon.find(`kh_${owner.id}`)!
  const verdictFrom = events(phainon).length
  kit('phainon').onSummonTurn!(phainon, kh, owner, pctx)
  const verdict = damage(phainon, verdictFrom)
  const verdictTotal = verdict.filter(e => label(e).startsWith('Stardeath Verdict')).reduce((sum, e) => sum + amount(e), 0)
  const pTrue = verdict.filter(e => e.attackType === 'true')
  const highest = phFoes.reduce((m, e) => e.hp > m.hp ? e : m, phFoes[0]!)
  const e6Amount = Math.round(verdictTotal * 0.36)
  const phainonOk = pTrue.length === 1 && pTrue[0]?.targetId === highest.id && pTrue[0]?.sourceId === kh.id
    && amount(pTrue[0]!) === e6Amount && (phainon.ownerDamage.get(owner.id) ?? 0) >= e6Amount
  cases.push(check('P1.49.SRC.002 Phainon E6 deals 36% of Verdict total as owned true bypass',
    phainonOk,
    `true=${pTrue.length} amount=${amount(pTrue[0]!)}/${e6Amount} target=${pTrue[0]?.targetId}/${highest.id} source=${pTrue[0]?.sourceId}/${kh.id}`))

  return cases
}
