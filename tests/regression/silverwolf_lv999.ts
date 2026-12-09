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
  return [
    t.ok('Technique adds the fixed 99 Certified Banger (on top of the 20 starting CB)', sim.cbOf(sw) >= 99, `cb=${sim.cbOf(sw)}`),
    t.ok('Technique triggers a Top Loot Box at wave start', boxes.length >= 2, `boxes=${boxes.length}`),
  ]
}
