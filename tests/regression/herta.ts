/**
 * C24 herta — Icing trace: her Ultimate deals 20% more DMG to Frozen enemies. This pins that a
 * pre-frozen target takes more Ultimate damage than an identical unfrozen target with the same seed
 * (so the only difference is the Icing bonus, ~1.2x on the Ult hit).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const ultDamage = (freeze: boolean): number => {
  const sim = prepareBattle({
    team: [{ kitId: 'herta', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C24 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'herta')!
  const e = sim.livingEnemiesOf(h)[0]!
  if (freeze) sim.applyDot(e, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 0, sourceUnit: h } as never)
  h.energy = h.maxEnergy
  const before = e.hp
  sim.kits.get('herta')!.perform(sim, h, { kind: 'ult' }, sim.rt(h))
  return before - e.hp
}

const e1Additional = (): number => {
  const sim = prepareBattle({
    team: [{ kitId: 'herta', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon: 1 }],
    enemy: { name: 'C24 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'herta')!
  const e = sim.livingEnemiesOf(h)[0]!
  e.hp = e.maxHp * 0.4
  sim.kits.get('herta')!.perform(sim, h, { kind: 'basic' }, sim.rt(h))
  return sim.logger.events.filter(x => x.type === 'HIT_START' && (x.payload as { label?: string } | undefined)?.label === 'Herta E1 Additional').length
}

const talentBuffs = (eidolon: number, triggers: number): { e2: number; e4: number } => {
  const sim = prepareBattle({
    team: [{ kitId: 'herta', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 }, eidolon }],
    enemy: { name: 'C24 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'herta')!
  const e = sim.livingEnemiesOf(h)[0]!
  for (let i = 0; i < triggers; i++) {
    e.hp = e.maxHp * 0.45
    sim.kits.get('herta')!.onAfterAttack!(sim, h, e, 'basic', sim.rt(h), 0, 0, 'basic', e.maxHp * 0.15)
    sim.newAttack()
  }
  const e2 = h.buffs.find(b => b.id === 'herta_e2')?.mods?.[0]?.value ?? 0
  const e4 = h.buffs.find(b => b.id === 'herta_e4')?.mods?.[0]?.value ?? 0
  return { e2, e4 }
}

const talentHits = (hpFrac: number, appliedFrac: number): number => {
  const sim = prepareBattle({
    team: [{ kitId: 'herta', stats: { hp: 5000, atk: 2000, def: 800, spd: 100 } }],
    enemy: { name: 'C24 Foe', count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const h = sim.roster.find(u => u.kitId === 'herta')!
  const e = sim.livingEnemiesOf(h)[0]!
  e.hp = e.maxHp * hpFrac
  sim.kits.get('herta')!.onAfterAttack!(sim, h, e, 'basic', sim.rt(h), 0, 0, 'basic', e.maxHp * appliedFrac)
  return sim.logger.events.filter(x => x.type === 'HIT_START' && (x.payload as { label?: string } | undefined)?.label === "Fine, I'll Do It Myself!").length
}

export default (): Case[] => {
  const plain = ultDamage(false)
  const frozen = ultDamage(true)
  const e2 = talentBuffs(2, 6)
  const e4 = talentBuffs(4, 1)
  return [
    t.ok('Icing: Ult hits Frozen enemy harder', frozen > plain, `${plain} vs ${frozen}`),
    t.near('Icing is +20% DMG', frozen / plain, 1.2, 0.05),
    t.eq('Talent does not re-fire when target was already <=50%', talentHits(0.4, 0.05), 0),
    t.eq('Talent fires when this hit crosses 50%', talentHits(0.45, 0.15), 1),
    t.eq('E1 Basic adds 40% ATK Ice Additional DMG at <=50%', e1Additional(), 1),
    t.near('E2 CRIT Rate caps at 5 stacks (+15%)', e2.e2, 0.15, 1e-9),
    t.near('E4 Talent trigger grants +10% DMG', e4.e4, 0.1, 1e-9),
  ]
}
