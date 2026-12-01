/**
 * C34 yao_guang — Decalight Zone + Hexagram Ultimate. The Skill deploys a Zone that shares Yao
 * Guang's Elation with all allies; the Ultimate grants Punchline and a team All-Type RES PEN buff.
 * This pins both the Zone's Elation mod and the Ultimate's Punchline/RES-PEN grants.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'yao_guang', stats: { hp: 6000, atk: 1500, def: 800, spd: 135 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1200, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C34 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const yg = sim.roster.find(u => u.kitId === 'yao_guang')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  const kit = sim.kits.get('yao_guang')!

  kit.perform(sim, yg, { kind: 'skill' }, sim.rt(yg))
  const zoneEl = ally.buffs.find(b => b.id === 'yg_zone')?.mods.find(m => m.stat === 'elation')?.value ?? 0

  yg.energy = yg.maxEnergy
  const plBefore = sim.punchlinePool()
  kit.perform(sim, yg, { kind: 'ult' }, sim.rt(yg))
  const pen = ally.buffs.find(b => b.id === 'yg_rpen')?.mods.find(m => m.stat === 'resPenAll')?.value ?? 0

  return [
    t.ok('Skill: Zone shares Elation with allies', zoneEl > 0, `${zoneEl}`),
    t.ok('Ultimate: grants Punchline', sim.punchlinePool() > plBefore, `${plBefore} -> ${sim.punchlinePool()}`),
    t.ok('Ultimate: grants team All-Type RES PEN', pen > 0, `${pen}`),
  ]
}
