/**
 * C82 Silver Wolf LV.999 — 150607 This? Absolute Meta!: while Funky Munch Bean
 * is present, a guaranteed Top Loot Box (fixed 99 Certified Banger) triggers at
 * the start of each wave.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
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

  return [
    t.ok('Technique adds the fixed 99 Certified Banger (on top of the 20 starting CB)', sim.cbOf(sw) >= 99, `cb=${sim.cbOf(sw)}`),
    t.ok('Technique triggers a Top Loot Box at wave start', boxes.length >= 2, `boxes=${boxes.length}`),
    t.eq('Enhanced Basic deals 100 individual bounces, not 3 collapsed sets', bounceHits.length, 100),
    t.eq('Final Hit hits every enemy', finalHits.length, 3),
    t.eq('Final Hit is split evenly across enemies', finalMults.size, 1),
  ]
}
