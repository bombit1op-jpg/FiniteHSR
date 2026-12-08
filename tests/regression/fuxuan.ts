/**
 * C31 fuxuan — 120802 Skill activates Matrix of Prescience + Knowledge (allies gain Max HP / CRIT);
 * when Fu Xuan is knocked down the Matrix is dispelled and Knowledge + Misfortune Avoidance end.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'fuxuan', stats: { hp: 16000, atk: 1200, def: 900, spd: 100 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C21 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const fx = sim.roster.find(u => u.kitId === 'fuxuan')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('fuxuan')!

  kit.perform(sim, fx, { kind: 'skill' }, sim.rt(fx))
  const cases: Case[] = [
    t.ok('Skill activates Matrix of Prescience', fx.buffs.some(b => b.id === 'fx_matrix')),
    t.ok('Skill grants Knowledge to allies', seele.buffs.some(b => b.id === 'fx_knowledge')),
    t.ok('Misfortune Avoidance on allies', seele.buffs.some(b => b.id === 'fx_ma')),
  ]

  fx.hp = 0
  sim.kill(foe, fx)
  cases.push(t.ok('On Fu Xuan death: Matrix/Knowledge/Misfortune are removed',
    !fx.buffs.some(b => b.id === 'fx_matrix') && !seele.buffs.some(b => b.id === 'fx_knowledge') && !seele.buffs.some(b => b.id === 'fx_ma')))

  {
    const tgt = prepareBattle({
      team: [{ kitId: 'fuxuan', stats: { hp: 12000, atk: 1200, def: 800, spd: 100 } }],
      enemy: { name: 'C31 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Quantum'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    tgt.initBattle()
    const tf = tgt.roster.find(u => u.kitId === 'fuxuan')!
    const tfoes = tgt.roster.filter(u => u.side === 'enemy')
    tfoes[0].hp = 100_000
    const tmark = tgt.logger.events.length
    tgt.kits.get('fuxuan')!.perform(tgt, tf, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tf))
    const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
      .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Novaburst').map(e => e.target)
    cases.push(t.ok('Basic ATK hits the selected target',
      basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')))
  }

  return cases
}
