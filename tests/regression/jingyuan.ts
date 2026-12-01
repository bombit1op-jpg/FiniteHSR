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

  return cases
}
