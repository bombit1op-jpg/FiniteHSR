/**
 * P1.53 War Armor: pins the enemy-only status as an ally trigger — 10% mitigation, one stack per
 * attack-target, shatter payout, post-shatter minor damage, and restoration at the enemy's turn end.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { SimpleAI, registerEnemyBehavior, unregisterEnemyBehavior } from '../../src/core/enemy'
import { warArmor } from '../../src/core/enemy/passive'
import type { Unit } from '../../src/core/entities/Unit'
import { raw } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
type Ev = Sim['logger']['events'][number]

const flat = (s: string): string => s.replace(/\s+/g, ' ')
const SUP = { hp: 30000, atk: 2000, def: 1000, spd: 100 }
const foe = (name: string, hp = 1_000_000) => ({
  name, count: 1, hp, spd: 100, level: 80, toughness: 0,
  weaknesses: ['Ice'] as never, atk: 60,
})
const payloadOf = (ev: Ev): Record<string, unknown> =>
  (ev.payload as Record<string, unknown> | undefined) ?? {}
const damageOf = (s: Sim, from: number, label: string): number => {
  const ev = s.logger.events.slice(from).find(e =>
    e.type === 'DAMAGE_DEALT' && payloadOf(e).label === label && e.targetId === s.roster.find(u => u.side === 'enemy')?.id)
  return Number(payloadOf(ev!).amount)
}
const stacksOf = (e: Unit): number | undefined => e.buffs.find(b => b.id === 'warArmor')?.stacks
const hasBuff = (e: Unit, id: string): boolean => e.buffs.some(b => b.id === id)

function probe(name: string, hp = 1_000_000): { s: Sim; h: Unit; e: Unit } {
  const s = prepareBattle({
    team: [{ kitId: 'hook', stats: { ...SUP }, traces: false, skillPriority: 0 }],
    enemy: foe(name, hp), cycles: 1, seed: 7, log: { debug: 7 },
  })
  s.initBattle()
  const h = s.roster.find(u => u.side === 'ally' && u.kind === 'char')!
  const e = s.roster.find(u => u.name === name)!
  h.energy = 0
  return { s, h, e }
}

const LABEL = 'P53 probe'
function strike(s: Sim, h: Unit, e: Unit, extra: Record<string, unknown> = {}): number {
  const from = s.logger.events.length
  const { sameAttack, ...hitExtra } = extra
  // direct probe hits use noSeq so each call must declare whether it shares the current attack
  if (!sameAttack) s.state.bumpAttackSeq()
  s.hit(h, e, { type: 'skill', elem: 'Fire', mult: 1, statValue: 1000, canCrit: false, noSeq: true, label: LABEL, ...hitExtra })
  return damageOf(s, from, LABEL)
}

export default function (): Case[] {
  const cases: Case[] = []
  const cm = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8'))['War Armor'] as {
    tables: Array<Array<Record<string, string>>>
  }
  const desc = flat(cm.tables[0]![0]!.Description!)
  const enemyNames = cm.tables[1]!.map(r => r.Enemy!)
  const achievementNames = cm.tables[2]!.map(r => r.Name!)
  const md = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/War Armor.md'), 'utf8'))
  cases.push(raw('P1.53.DATA.001 raw War Armor definition',
    desc.includes('(Unremovable)') && desc.includes('Decreases DMG taken by 10%') &&
    desc.includes('Loses 1 stack') && desc.includes('delaying their action') &&
    desc.includes('regenerate Energy') && desc.includes('restored to maximum stacks') &&
    md.includes('unique status effect specific to Titankin enemies')))
  cases.push(raw('P1.53.DATA.002 raw War Armor carriers and achievements',
    enemyNames.length === 10 && enemyNames.includes('Furiae Praetor (Bug)') &&
    enemyNames.includes('The Ravaged Unconquerable') && achievementNames.length === 3 &&
    achievementNames.includes("Pankration's True Intention")))

  const DR = 'P53 DR probe'
  const STACKS = 'P53 Stacks probe'
  const SHATTER = 'P53 Shatter probe'
  registerEnemyBehavior(DR, {
    abilities: [], ai: new SimpleAI(),
    passive: warArmor({ stacks: 7, dmgReduction: 0.10, shatterPct: 0, brokenPct: 0, delayPct: 0, energyPct: 0 }),
  })
  registerEnemyBehavior(STACKS, {
    abilities: [], ai: new SimpleAI(),
    passive: warArmor({ stacks: 3, dmgReduction: 0, shatterPct: 0, brokenPct: 0, delayPct: 0, energyPct: 0 }),
  })
  registerEnemyBehavior(SHATTER, {
    abilities: [], ai: new SimpleAI(),
    passive: warArmor({ stacks: 1, dmgReduction: 0, shatterPct: 0.10, brokenPct: 0.02, delayPct: 0.25, energyPct: 0.06 }),
  })
  try {
    {
      const plain = probe('P53 Plain probe')
      const armored = probe(DR)
      const plainDamage = strike(plain.s, plain.h, plain.e)
      const armoredDamage = strike(armored.s, armored.h, armored.e)
      cases.push(t.near('P1.53.MIT.001 War Armor reduces incoming damage by 10%',
        armoredDamage / plainDamage, 0.9, 0.002))
    }
    {
      const { s, h, e } = probe(STACKS)
      const before = stacksOf(e)
      strike(s, h, e)
      const afterOne = stacksOf(e)
      strike(s, h, e, { split: [0.5, 0.5] })
      const afterMulti = stacksOf(e)
      cases.push(t.ok('P1.53.STACK.001 one stack per attack-target, including split hits',
        before === 3 && afterOne === 2 && afterMulti === 1,
        `stacks=${before}→${afterOne}→${afterMulti}`))
    }
    {
      const { s, h, e } = probe(SHATTER)
      const from = s.logger.events.length
      const hpBefore = e.hp
      const avBefore = e.av
      const normal = strike(s, h, e)
      const shatterLoss = hpBefore - e.hp - normal
      const delay = s.logger.events.slice(from).find(ev => ev.type === 'ACTION_DELAY' && ev.targetId === e.id)
      const energyGained = h.energy - 0
      const expectedShatter = Math.floor(e.maxHp * 0.1)
      cases.push(t.ok('P1.53.SHATTER.001 zero stacks destroys armor and pays attacker energy',
        stacksOf(e) === undefined && !hasBuff(e, 'warArmorMit') && hasBuff(e, 'warArmorBroken') &&
        shatterLoss === expectedShatter && payloadOf(delay!).pct === 0.25 && e.av > avBefore &&
        Math.abs(energyGained - h.maxEnergy * 0.06) < 1e-6,
        `loss=${shatterLoss} expected=${expectedShatter} delay=${String(payloadOf(delay!).pct)} energy=${energyGained}/${h.maxEnergy * 0.06}`))
    }
    {
      const { s, h, e } = probe(SHATTER)
      strike(s, h, e)
      const hpBefore = e.hp
      const normal = strike(s, h, e)
      const extra = hpBefore - e.hp - normal
      cases.push(t.ok('P1.53.BROKEN.001 destroyed armor adds minor Imaginary damage when attacked',
        extra === Math.floor(e.maxHp * 0.02) && stacksOf(e) === undefined,
        `extra=${extra} expected=${Math.floor(e.maxHp * 0.02)}`))
    }
    {
      // repeated sim.hit calls inside ONE attack sequence (multi-hit/bounce) = one attack-target
      const { s, h, e } = probe(STACKS)
      const before = stacksOf(e)
      strike(s, h, e)
      strike(s, h, e, { sameAttack: true })
      const after = stacksOf(e)
      cases.push(t.ok('P1.53.STACK.002 multi-hit attacks lose only one War Armor stack per attack-target',
        before === 3 && after === 2, `stacks=${before}→${after}`))
    }
    {
      const { s, h, e } = probe(SHATTER)
      strike(s, h, e)
      const hpBefore = e.hp
      const normal = strike(s, h, e, { sameAttack: true })
      const extra = hpBefore - e.hp - normal
      cases.push(t.ok('P1.53.BROKEN.002 multi-hit attacks do not repeat the broken bonus on every hit',
        extra === 0, `extra=${extra}`))
    }
    {
      const { s, h, e } = probe(STACKS)
      const before = stacksOf(e)
      strike(s, h, e, { type: 'dot' })
      const after = stacksOf(e)
      cases.push(t.ok('P1.53.STACK.003 DoT damage is not an attack and does not remove War Armor',
        before === 3 && after === 3, `stacks=${before}→${after}`))
    }
    {
      const { s, h, e } = probe(SHATTER)
      strike(s, h, e)
      const hpBefore = e.hp
      const normal = strike(s, h, e, { type: 'dot' })
      const extra = hpBefore - e.hp - normal
      cases.push(t.ok('P1.53.BROKEN.003 DoT damage does not trigger the broken bonus',
        extra === 0, `extra=${extra}`))
    }
    {
      const { s, h, e } = probe(SHATTER)
      strike(s, h, e)
      s.enemyTurn(e, 1)
      cases.push(t.ok('P1.53.RESTORE.001 armor and mitigation return at end of enemy turn',
        stacksOf(e) === 1 && hasBuff(e, 'warArmorMit') && !hasBuff(e, 'warArmorBroken'),
        `stacks=${String(stacksOf(e))} mit=${hasBuff(e, 'warArmorMit')} broken=${hasBuff(e, 'warArmorBroken')}`))
    }
  } finally {
    unregisterEnemyBehavior(DR)
    unregisterEnemyBehavior(STACKS)
    unregisterEnemyBehavior(SHATTER)
  }
  return cases
}
