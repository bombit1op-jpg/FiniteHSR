/**
 * C29 Sushang — Mountainfall 2-hit split, guaranteed Sword Stance vs Broken, E1 SP refund,
 * E2 on every Sword Stance (including Dawn Herald extras), and E6 talent stacking only on breaks.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { id?: string; label?: string } }
const mk = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'sushang', stats: { hp: 30000, atk: 2000, def: 800, spd: 107 }, eidolon }],
    enemy: { name: 'C29 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const s = sim.roster.find(u => u.kitId === 'sushang')!
  return { sim, s, kit: sim.kits.get('sushang')!, foe: sim.livingEnemiesOf(s)[0] }
}

export default (): Case[] => {
  const cases: Case[] = []
  {
    const { sim, s, kit, foe } = mk(1)
    foe.broken = true
    const spBefore = sim.sp()
    const mark = sim.logger.events.length
    kit.perform(sim, s, { kind: 'skill' }, sim.rt(s))
    const hits = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Mountainfall').length
    cases.push(t.eq('Mountainfall is 2 hits', hits, 2))
    cases.push(t.eq('E1 refunds the Skill SP vs Broken', sim.sp(), spBefore))
    cases.push(t.ok('guaranteed Sword Stance vs Broken', (sim.logger.events as Ev[]).slice(mark).some(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Sword Stance')))
  }
  {
    const { sim, s, kit, foe } = mk(2)
    foe.broken = true
    sim.addBuff(s, { id: 'sushang_ult', name: 'Dawn Herald', mods: [{ stat: 'atkPct', value: 0.3 }], turns: 2 })
    ;(sim as unknown as { rng: () => number }).rng = () => 0
    const mark = sim.logger.events.length
    kit.perform(sim, s, { kind: 'skill' }, sim.rt(s))
    const e2 = (sim.logger.events as Ev[]).slice(mark).filter(e =>
      (e.type === 'BUFF_APPLIED' || e.type === 'BUFF_REFRESHED') && e.payload?.id === 'sushang_e2').length
    cases.push(t.eq('E2 fires for primary + 2 extra Sword Stance', e2, 3))
  }
  {
    const { sim, s, kit, foe } = mk(6)
    const db = () => s.buffs.find(b => b.id === 'sushang_db')
    cases.push(t.eq('E6 battle-start stack', db()?.stacks ?? 1, 1))
    foe.broken = true
    kit.onTurnStart?.(sim, s, sim.rt(s))
    cases.push(t.eq('E6 turn start refreshes without stacking', db()?.stacks ?? 1, 1))
    kit.onBreak?.(sim, s, foe, sim.rt(s), 0)
    cases.push(t.eq('E6 break adds the second stack', db()?.stacks ?? 1, 2))
  }
  return cases
}
