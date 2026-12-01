/**
 * C56 feixiao — hit shapes + Ult attribution from hsr-data/characters.json:
 *   #122001 Basic  3 hits 20/20/60
 *   #122002 Skill  3 hits 34/33/33 + 1 extra Talent FUA
 *   #122003 Ult    six Blitz/Skyward + final Terrasplit; Skyward single, Blitz 2 hits
 *   #122009 Wind RES PEN (E6) must sit on the ATTACKER side, not the target.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'feixiao', energyStartFrac: 1, eidolon: 6, stats: { hp: 12000, atk: 2200, def: 800, spd: 134, critRate: 0.8, critDmg: 1.6 } }],
    enemy: { name: 'C56 Boss', count: 1, hp: 100_000_000, spd: 90, level: 80, toughness: 5000, weaknesses: ['Wind'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const fx = sim.roster.find(u => u.kitId === 'feixiao')!
  const kit = sim.kits.get('feixiao')!
  const boss = sim.roster.find(u => u.side === 'enemy')!
  const hitsFrom = (from: number, label: string) =>
    (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'HIT_START' && e.payload?.label === label)

  let mark = sim.logger.events.length
  kit.perform(sim, fx, { kind: 'basic' }, sim.rt(fx))
  const bolts = hitsFrom(mark, 'Boltsunder')

  mark = sim.logger.events.length
  kit.perform(sim, fx, { kind: 'skill' }, sim.rt(fx))
  const waraxe = hitsFrom(mark, 'Waraxe')
  const skillFua = hitsFrom(mark, 'Thunderhunt FUA')

  sim.rt(fx).aureus = 6
  mark = sim.logger.events.length
  kit.perform(sim, fx, { kind: 'ult' }, sim.rt(fx))
  const skyward = hitsFrom(mark, 'Waraxe Skyward') // intact target → Skyward (single hit each)
  const terrasplit = hitsFrom(mark, 'Terrasplit')
  const e6OnEnemy = boss.buffs.some(b => b.id === 'feixiao_e6_respen')

  return [
    t.eq('Basic Boltsunder is 3 hits', bolts.length, 3),
    t.eq('Skill Waraxe is 3 hits', waraxe.length, 3),
    t.eq('Skill launches 1 extra Talent FUA', skillFua.length, 1),
    t.eq('Ult performs 6 Waraxe Skyward on an intact target', skyward.length, 6),
    t.eq('Ult ends with 1 Terrasplit', terrasplit.length, 1),
    t.ok('E6 RES PEN sits on the attacker side, never on the enemy target', !e6OnEnemy),
  ]
}
