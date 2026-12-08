/**
 * C16 luocha — 120302 Skill heals the target ally and (Cleansing Revival) dispels 1 debuff; 120303
 * Ult dispels 1 buff per enemy.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'luocha', stats: { hp: 12000, atk: 1500, def: 800, spd: 101 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C16 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const lc = sim.roster.find(u => u.kitId === 'luocha')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('luocha')!

  seele.hp = Math.floor(seele.maxHp * 0.4)
  const hpBefore = seele.hp
  sim.addBuff(seele, { id: 'lc_probe_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  kit.perform(sim, lc, { kind: 'skill' }, sim.rt(lc))

  const zone = prepareBattle({
    team: [
      { kitId: 'luocha', stats: { hp: 12000, atk: 1500, def: 800, spd: 101 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C16 Zone Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  zone.initBattle()
  const zl = zone.roster.find(u => u.kitId === 'luocha')!
  const zs = zone.roster.find(u => u.kitId === 'seele')!
  zone.addBuff(zl, { id: 'luocha_zone', name: 'Prayer of Abyss Flower', mods: [], turns: 2 })
  const zmark = zone.logger.events.length
  zone.kits.get('seele')!.perform(zone, zs, { kind: 'basic' }, zone.rt(zs))
  const zoneHeals = (zone.logger.events as Array<{ type: string; target?: string; source?: string }>)
    .slice(zmark).filter(e => e.type === 'HEAL_APPLIED' && e.source === 'Luocha' && e.target === zs.name).length

  const auto = prepareBattle({
    team: [
      { kitId: 'luocha', stats: { hp: 12000, atk: 1500, def: 800, spd: 101 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C16 Auto Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  auto.initBattle()
  const al = auto.roster.find(u => u.kitId === 'luocha')!
  const as = auto.roster.find(u => u.kitId === 'seele')!
  const ae = auto.livingEnemiesOf(al)[0]
  as.hp = Math.floor(as.maxHp * 0.4)
  auto.addBuff(as, { id: 'lc_auto_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.2 }], turns: 3, debuff: true })
  auto.kits.get('luocha')!.onAllyHit!(auto, ae, as, 100, auto.rt(al))
  const e1 = prepareBattle({
    team: [
      { kitId: 'luocha', eidolon: 1, stats: { hp: 12000, atk: 1500, def: 800, spd: 101 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C16 E1 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, techniques: ['luocha'], log: { debug: 5 },
  })
  e1.initBattle()
  const e1s = e1.roster.find(u => u.kitId === 'seele')!

  const tgt = prepareBattle({
    team: [{ kitId: 'luocha', stats: { hp: 12000, atk: 1500, def: 800, spd: 101 } }],
    enemy: { name: 'C16 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tl = tgt.roster.find(u => u.kitId === 'luocha')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('luocha')!.perform(tgt, tl, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tl))
  const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Thorns of the Abyss').map(e => e.target)

  return [
    t.ok('Skill heals the target ally', seele.hp > hpBefore, `${hpBefore} -> ${seele.hp}`),
    t.ok('Skill (Cleansing Revival) dispels a debuff from the ally', !seele.buffs.some(b => b.id === 'lc_probe_debuff')),
    t.eq('Zone heals once per attack, not per hit', zoneHeals, 1),
    t.ok('Auto-triggered Skill also dispels a debuff', !as.buffs.some(b => b.id === 'lc_auto_debuff')),
    t.ok('E1 Zone ATK applies immediately when the Zone deploys', e1s.buffs.some(b => b.id === 'luocha_e1')),
    t.ok('Basic ATK hits the selected target',
      basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')),
  ]
}
