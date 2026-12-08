/**
 * C02 jingyuan — Lightning-Lord lifecycle per hsr-data/characters.json #120404:
 *   - the Lightning-Lord disappears when Jing Yuan is knocked down;
 *   - while Jing Yuan is under Crowd Control, the Lightning-Lord cannot take action.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const llHits = (sim: { logger: { events: unknown[] } }) =>
  (sim.logger.events as Ev[]).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Lightning-Lord').length

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'jingyuan', energyStartFrac: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 100, critRate: 0.8, critDmg: 1.5 } }],
    enemy: { name: 'C02 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const jy = sim.roster.find(u => u.kitId === 'jingyuan')!
  const ll = sim.find(`ll_${jy.id}`)
  const kit = sim.kits.get('jingyuan')!
  const cases: Case[] = []

  cases.push(t.ok('Lightning-Lord summoned at battle start', !!ll))

  // CC on Jing Yuan → Lightning-Lord cannot act (no Lightning-Lord damage this turn)
  jy.dots.push({ kind: 'Imprisonment', elem: 'Imaginary', turns: 1, baseDmg: 0 } as never)
  const beforeCC = llHits(sim)
  kit.onSummonTurn!(sim, ll!, jy, sim.rt(jy))
  cases.push(t.eq('Crowd Control on Jing Yuan skips the Lightning-Lord action', llHits(sim), beforeCC))

  // clear CC → the Lightning-Lord acts
  jy.dots = jy.dots.filter(d => d.kind !== 'Imprisonment')
  const beforeAct = llHits(sim)
  kit.onSummonTurn!(sim, ll!, jy, sim.rt(jy))
  cases.push(t.ok('without CC the Lightning-Lord acts (deals Follow-Up hits)', llHits(sim) > beforeAct, `${llHits(sim) - beforeAct} hits`))

  // Jing Yuan knocked down → Lightning-Lord disappears
  const killer = sim.roster.find(u => u.side === 'enemy')!
  jy.hp = 0
  sim.kill(killer, jy)
  cases.push(t.ok('Lightning-Lord disappears when Jing Yuan is knocked down',
    sim.find(`ll_${jy.id}`) === undefined && !sim.roster.some(u => u.id === `ll_${jy.id}`), `ll gone=${sim.find(`ll_${jy.id}`) === undefined}`))

  const e6 = prepareBattle({
    team: [{ kitId: 'jingyuan', eidolon: 6, stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C02 E6 Foe', count: 5, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  e6.initBattle()
  const ej = e6.roster.find(u => u.kitId === 'jingyuan')!
  const el = e6.find(`ll_${ej.id}`)!
  const emark = e6.logger.events.length
  e6.kits.get('jingyuan')!.onSummonTurn!(e6, el, ej, e6.rt(ej))
  const vulnTargets = new Set((e6.logger.events as Array<{ type: string; payload?: { id?: string; targetId?: string } }>)
    .slice(emark).filter(e => e.type === 'DEBUFF_APPLIED' && e.payload?.id === 'jy_e6').map(e => e.payload?.targetId))
  cases.push(t.ok('E6 Vulnerable applies only to hit targets, not every enemy', vulnTargets.size > 0 && vulnTargets.size <= 3, `${vulnTargets.size} targets`))
  cases.push(t.ok('E6 Vulnerable clears after the Lightning-Lord turn', e6.livingEnemiesOf(ej).every(e => !e6.hasBuff(e, 'jy_e6'))))

  const tgt = prepareBattle({
    team: [{ kitId: 'jingyuan', stats: { hp: 12000, atk: 2200, def: 800, spd: 100 } }],
    enemy: { name: 'C02 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Lightning'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  tgt.initBattle()
  const tj = tgt.roster.find(u => u.kitId === 'jingyuan')!
  const tfoes = tgt.roster.filter(u => u.side === 'enemy')
  tfoes[0].hp = 100_000
  const tmark = tgt.logger.events.length
  tgt.kits.get('jingyuan')!.perform(tgt, tj, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tj))
  const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
    .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Glistening Light').map(e => e.target)
  cases.push(t.ok('Basic ATK hits the selected target',
    basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')))

  return cases
}
