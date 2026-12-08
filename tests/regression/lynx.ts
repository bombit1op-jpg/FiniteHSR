/**
 * C28 lynx — Skill "Salted Camping Cans" heals one ally and grants Survival Response (Max HP raise),
 * and at E2 a Survival Response holder resists one debuff application. This pins the heal + hpFlat SR
 * buff, and the one-shot debuff block that E2 adds to that buff.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

const skillProbe = () => {
  const sim = prepareBattle({
    team: [
      { kitId: 'lynx', eidolon: 2, stats: { hp: 6000, atk: 800, def: 800, spd: 100 } },
      { kitId: 'bronya', stats: { hp: 5000, atk: 1000, def: 800, spd: 90 } },
    ],
    enemy: { name: 'C28 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const l = sim.roster.find(u => u.kitId === 'lynx')!
  const ally = sim.roster.find(u => u.kitId === 'bronya')!
  ally.hp = Math.floor(ally.maxHp * 0.4)
  const hpBefore = ally.hp
  sim.kits.get('lynx')!.perform(sim, l, { kind: 'skill' }, sim.rt(l))
  const sr = ally.buffs.find(b => b.id === 'lynx_sr')
  const hot = !!((sim.rt(l).hots as Record<string, unknown> | undefined)?.[ally.id])
  return { sim, l, ally, hpBefore, sr, hot }
}
export default (): Case[] => {
  const { sim, l, ally, hpBefore, sr, hot } = skillProbe()

  const tgt = prepareBattle({
    team: [{ kitId: 'lynx', stats: { hp: 6000, atk: 800, def: 800, spd: 100 } }],
    enemy: { name: 'C28 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tl = tgt.roster.find(u => u.kitId === 'lynx')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('lynx')!.perform(tgt, tl, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tl))
  const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Ice Crampon Technique').map(e => e.target)
  const basicTargetOk = basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name)

  let firstLanded = 0
  let secondLanded = 0
  sim.applyDebuff(l, ally, 1.0, () => { firstLanded++ }, 'C28 Debuff A')
  sim.applyDebuff(l, ally, 1.0, () => { secondLanded++ }, 'C28 Debuff B')

  return [
    t.ok('Survival Response applied to the healed ally', !!sr),
    t.ok('Skill heals the target', ally.hp > hpBefore, `${hpBefore} -> ${ally.hp}`),
    t.ok('Survival Response carries a Max HP increase', !!sr && sr.mods.some(m => m.stat === 'hpFlat' && m.value > 0)),
    t.ok('Skill also applies the Talent HoT', hot),
    t.eq('E2: first debuff application is resisted', firstLanded, 0),
    t.eq('E2: second debuff application lands', secondLanded, 1),
    t.ok('Basic ATK hits the selected target', basicTargetOk, basicTargets.join(',')),
  ]
}
