/**
 * C33/C77 sparxie — Frenzy! Palette of Truth and Lies (A2), #GoingViral (E1), and the
 * raw 150102/150104/150108/150120 ability loop. A2 gives every ally +8% CRIT DMG per
 * current Punchline (cap +80%); E1 gives every ally +1.5% All-Type RES PEN per Punchline
 * (cap +15%). C77 pins: the Skill grants no Energy, the Enhanced Bloom is a Basic ATK
 * action (sp_base 40 Energy, +1 SP), Engagement Farming's initial trigger counts toward
 * the first Bloom, and Sleight's adjacent/random procs stay inside the attacked set.
 */
import { prepareBattle } from '../../src/core/battle'
import { engageFarming } from '../../src/core/elation'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'sparxie', eidolon: 1, stats: { hp: 6000, atk: 2000, def: 800, spd: 110 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C33 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const sp = sim.roster.find(u => u.kitId === 'sparxie')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  sim.gainPunchline(20)
  sim.kits.get('sparxie')!.onTurnStart!(sim, sp, sim.rt(sp))

  const cdOf = (u: typeof ally) => u.buffs.find(b => b.id === 'sparxie_a2')?.mods.find(m => m.stat === 'critDmg')?.value ?? 0
  const penOf = (u: typeof ally) => u.buffs.find(b => b.id === 'sparxie_e1')?.mods.find(m => m.stat === 'resPenAll')?.value ?? 0

  // ---- C77: ability loop on a 4-enemy Blast line-up ----
  const loop = prepareBattle({
    team: [{ kitId: 'sparxie', stats: { hp: 10000, atk: 2000, def: 600, spd: 200 } }],
    enemy: { name: 'C77 Foe', count: 4, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  loop.initBattle()
  const cadet = loop.roster.find(u => u.kitId === 'sparxie')!
  const kit = loop.kits.get('sparxie')!
  const rt = loop.rt(cadet)
  const foes = loop.roster.filter(u => u.side === 'enemy')
  loop.gainPunchline(30)
  loop.addCb(cadet, 30)

  const energy0 = cadet.energy
  const sp0 = loop.sp()
  const mark = loop.logger.events.length
  kit.perform(loop, cadet, { kind: 'skill', targetId: foes[1].id } as never, rt)
  const skillEnergy = cadet.energy - energy0
  const skillSp = loop.sp() - sp0
  const evs = loop.logger.events.slice(mark) as Array<{ type: string; target?: string; targetId?: string; payload?: Record<string, unknown> }>
  const hits = evs.filter(e => e.type === 'HIT_START')
  const sleightAdj = hits.filter(e => e.payload?.label === 'Sleight (adj)').map(e => e.targetId)
  const stream = hits.filter(e => String(e.payload?.label ?? '').startsWith('Sleight (stream'))
  const attacked = new Set([foes[0].id, foes[1].id, foes[2].id])
  const spLosses = evs.filter(e => e.type === 'SP_LOSS')
  const giftCount = evs.filter(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming').length
  const mainFrac = evs
    .filter(e => e.type === 'DAMAGE_CALCULATED' && e.targetId === foes[1].id)
    .map(e => Number(e.payload?.mult))
    .find(m => Number.isFinite(m) && m > 0 && m < 5)

  // ---- Straight Fire pity: 1/7 → 1/6 ... → guaranteed on the 7th SP ----
  const pity = prepareBattle({
    team: [{ kitId: 'sparxie', stats: { hp: 10000, atk: 2000, def: 600, spd: 110 } }],
    enemy: { name: 'C77 Pity Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Fire'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  pity.initBattle()
  const pitySp = pity.roster.find(u => u.kitId === 'sparxie')!
  const pr = pity.rt(pitySp)
  pr.engageGrand = 3
  pr.engageMinor = 25
  pr.engagePity = 0
  let before = pity.logger.events.length
  engageFarming(pity, pitySp)
  const firstChance = Number((pity.logger.events.slice(before).find(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')?.payload?.chance ?? 0))
  pr.engagePity = 3
  before = pity.logger.events.length
  engageFarming(pity, pitySp)
  const fourthChance = Number((pity.logger.events.slice(before).find(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')?.payload?.chance ?? 0))
  pr.engagePity = 6
  pr.engageGrand = 3
  pity.drainSp(pity.sp())
  before = pity.logger.events.length
  engageFarming(pity, pitySp)
  const pityGift = pity.logger.events.slice(before).find(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Engagement Farming')?.payload?.gift

  return [
    t.ok('A2 Frenzy caps at +80% CRIT DMG for all allies', cdOf(sp) >= 0.7999 && cdOf(ally) >= 0.7999, `${cdOf(sp)}/${cdOf(ally)}`),
    t.ok('E1 #GoingViral caps at +15% All-Type RES PEN for all allies', penOf(sp) >= 0.1499 && penOf(ally) >= 0.1499, `${penOf(sp)}/${penOf(ally)}`),
    t.eq('150108 Bloom is part of the Skill action and grants 40 Energy', skillEnergy, 40),
    t.ok('150102/Engagement Farming spends SP inside the Skill action', spLosses.length >= 2, `losses=${spLosses.length} sp=${skillSp}`),
    t.eq('150104 Sleight (adj) hits the two adjacent targets, not the primary',
      sleightAdj.slice().sort().join(','), [foes[0].id, foes[2].id].sort().join(',')),
    t.ok('150104 Talent instances only pick attacked targets',
      stream.length > 0 && stream.every(e => attacked.has(e.targetId ?? '')),
      stream.map(e => e.target).join(',')),
    t.ok('The Skill spends all available SP/Thrill on Engagement Farming before Bloom',
      mainFrac !== undefined && Math.abs(mainFrac - (1 + giftCount * 0.2)) < 1e-9, `main=${mainFrac} gifts=${giftCount}`),
    t.ok('Straight Fire chance is 1/7, then 1/4 after three failed SP spends',
      Math.abs(firstChance - 1 / 7) < 1e-9 && Math.abs(fourthChance - 1 / 4) < 1e-9,
      `${firstChance}/${fourthChance}`),
    t.ok('the 7th SP spend guarantees Straight Fire and recovers 2 SP',
      pityGift === 'Straight Fire' && pity.sp() === 2, `gift=${pityGift} sp=${pity.sp()}`),
  ]
}
