/**
 * C82 Silver Wolf LV.999 — 150607 This? Absolute Meta!: while Funky Munch Bean
 * is present, a guaranteed Top Loot Box (fixed 99 Certified Banger) triggers at
 * the start of each wave.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { aggregateCombatActions, collectSnapshots } from '../../src/ui/combatActionView'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 2, toughness: 300, weaknesses: ['Imaginary'] }),
    techniques: ['silver_wolf_lv999'],
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const sw = sim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  const boxes = sim.logger.events.filter((e: BattleEvent) =>
    e.type === 'DAMAGE_DEALT' && e.payload.label === 'Top Loot Box')
  // Enhanced Basic: 100 real bounces (34 + 34 + 32) + a Final Hit split evenly.
  const eb = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats }],
    enemy: mob({ hp: 1e9, count: 3, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  eb.initBattle()
  const ebSw = eb.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  eb.rt(ebSw).swGod = true
  eb.rt(ebSw).swEb = 1
  eb.rt(ebSw).swLoot = 0
  eb.logger.turnStart(ebSw.name, 'basic', {}, ebSw.id)
  try {
    eb.kits.get('silver_wolf_lv999')!.perform(eb, ebSw, { kind: 'basic' }, eb.rt(ebSw))
  } finally {
    eb.logger.turnEnd(ebSw.name, 'basic', ebSw.id)
  }
  const ev = eb.logger.events.filter(e => e.type === 'HIT_START' || e.type === 'DAMAGE_DEALT') as Array<{ type: string; payload: Record<string, unknown> }>
  const bounceHits = ev.filter(e => e.type === 'HIT_START' && String(e.payload.label).startsWith('Bonus Stage: aWolf Instant'))
  const finalHits = ev.filter(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'aWolf Instant: Final Hit')
  const finalMults = new Set(finalHits.map(e => Number(e.payload.mult)))

  const q = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 2, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  q.initBattle()
  const qSw = q.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  q.rt(qSw).swGod = true
  q.addCb(qSw, 20)
  for (let i = 0; i < 3; i++) {
    q.rt(qSw).swLoot = 1
    q.spendSp(1)
  }
  const lootCards = q.logger.events.filter(e => e.type === 'ACTION_START' && e.payload?.actionKind === 'effect') as BattleEvent[]
  const titles = lootCards.map(e => String(e.payload?.action ?? ''))
  const giftNames = new Set(['Big Flipping Sword', 'Kaboom Eggsplosion', 'Funky Munch Bean'])
  const uiCards = aggregateCombatActions(q.logger.events, q, collectSnapshots(q.logger))
    .filter(a => a.category === 'effect' && a.sourceName === qSw.name && giftNames.has(a.abilityName))

  const mmrSim = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  mmrSim.initBattle()
  const mmrSw = mmrSim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  mmrSim.rt(mmrSw).swMmr = 0
  mmrSim.gainPunchline(7)
  const mmrFromPunchline = Number(mmrSim.rt(mmrSw).swMmr ?? 0)
  mmrSim.gainPunchline(-7)
  const mmrAfterSpend = Number(mmrSim.rt(mmrSw).swMmr ?? 0)

  // Ultimate consumes 60 Hidden MMR, then A3 grants 20 on entering Godmode.
  const ultSim = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  ultSim.initBattle()
  const ultSw = ultSim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  ultSim.rt(ultSw).swMmr = 75
  ultSim.kits.get('silver_wolf_lv999')!.perform!(ultSim, ultSw, { kind: 'ult' }, ultSim.rt(ultSw))
  const mmrAfterUlt = Number(ultSim.rt(ultSw).swMmr ?? 0)

  // Trace "True Ending Unlocked": Elation Skill at >=20 / >=40 Punchline taken into account
  // grants +20 / +40 Hidden MMR on top of Pro-Gamer Move's flat 15.
  const traceSim = prepareBattle({
    team: [{ kitId: 'silver_wolf_lv999', stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 300, weaknesses: ['Imaginary'] }),
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  traceSim.initBattle()
  const traceSw = traceSim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  const traceKit = traceSim.kits.get('silver_wolf_lv999')!
  traceSim.rt(traceSw).swMmr = 0
  traceSim.punchline = 20
  traceKit.onAhaInstant!(traceSim, traceSw, traceSim.rt(traceSw))
  const mmr20 = Number(traceSim.rt(traceSw).swMmr ?? 0)
  traceSim.rt(traceSw).swMmr = 0
  traceSim.punchline = 40
  traceKit.onAhaInstant!(traceSim, traceSw, traceSim.rt(traceSw))
  const mmr40 = Number(traceSim.rt(traceSw).swMmr ?? 0)

  return [
    t.ok('Technique adds the fixed 99 Certified Banger (on top of the 20 starting CB)', sim.cbOf(sw) >= 99, `cb=${sim.cbOf(sw)}`),
    t.ok('Technique triggers a Top Loot Box at wave start', boxes.length >= 2, `boxes=${boxes.length}`),
    t.eq('each SP-spend Top Loot Box opens its own Effect card', lootCards.length, 3),
    t.ok('Effect cards are titled by the rolled gift', titles.length === 3 && titles.every(n => giftNames.has(n)), titles.join('|')),
    t.eq('the UI groups each Top Loot Box as an Effect card', uiCards.length, 3),
    t.eq('gaining Punchline grants the same Hidden MMR', mmrFromPunchline, 7),
    t.eq('spending Punchline never removes Hidden MMR', mmrAfterSpend, 7),
    t.eq('Ultimate consumes 60 Hidden MMR then A3 adds 20 on Godmode entry', mmrAfterUlt, 35),
    t.ok('Godmode entry logs the actual Enhanced Basic uses', ultSim.logLines.some(l => /enters Godmode Player \(3 Enhanced Basic uses\)/.test(l)),
      ultSim.logLines.find(l => /enters Godmode Player/.test(l)) ?? 'missing'),
    t.eq('True Ending Unlocked: 20 Punchline adds +20 Hidden MMR on top of Pro-Gamer Move', mmr20, 35),
    t.eq('True Ending Unlocked: 40 Punchline adds +40 Hidden MMR on top of Pro-Gamer Move', mmr40, 55),
    t.eq('Enhanced Basic deals 100 individual bounces, not 3 collapsed sets', bounceHits.length, 100),
    t.eq('Final Hit hits every enemy', finalHits.length, 3),
    t.eq('Final Hit is split evenly across enemies', finalMults.size, 1),
  ]
}
