/**
 * C33 sparxie — Frenzy! Palette of Truth and Lies (A2) and #GoingViral (E1). A2 gives every ally
 * +8% CRIT DMG per current Punchline (cap +80%); E1 gives every ally +1.5% All-Type RES PEN per
 * Punchline (cap +15%). This pins both buffs at their caps once the shared pool is large enough.
 */
import { prepareBattle } from '../../src/core/battle'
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

  return [
    t.ok('A2 Frenzy caps at +80% CRIT DMG for all allies', cdOf(sp) >= 0.7999 && cdOf(ally) >= 0.7999, `${cdOf(sp)}/${cdOf(ally)}`),
    t.ok('E1 #GoingViral caps at +15% All-Type RES PEN for all allies', penOf(sp) >= 0.1499 && penOf(ally) >= 0.1499, `${penOf(sp)}/${penOf(ally)}`),
  ]
}
