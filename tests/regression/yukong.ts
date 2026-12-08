/**
 * C30 Yukong — Basic is single-hit normally; Seven Layers makes it 3 hits + the extra hit.
 * Roaring Bowstrings drains at ally turn ends (Skill gain turn exempt) and feeds A6; E2 fires when
 * any ally reaches full Energy, not only on an ally Ultimate.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string } }
const countLabel = (sim: { logger: { events: unknown[] } }, from: number, label: string) =>
  (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

const mk = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [
      { kitId: 'yukong', stats: { hp: 12000, atk: 2000, def: 800, spd: 107 }, eidolon },
      { kitId: 'pela', stats: { hp: 12000, atk: 1500, def: 800, spd: 110 } },
    ],
    enemy: { name: 'C30 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary', 'Ice'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const yk = sim.roster.find(u => u.kitId === 'yukong')!
  const ally = sim.roster.find(u => u.kitId === 'pela')!
  return { sim, yk, ally, kit: sim.kits.get('yukong')! }
}

export default (): Case[] => {
  const cases: Case[] = []
  {
    const { sim, yk, kit } = mk()
    sim.rt(yk).talentCd = 1
    let mark = sim.logger.events.length
    kit.perform(sim, yk, { kind: 'basic' }, sim.rt(yk))
    cases.push(t.eq('non-talent Basic is a single hit', countLabel(sim, mark, 'Arrowslinger'), 1))
    cases.push(t.eq('non-talent turn has no Seven Layers hit', countLabel(sim, mark, 'Seven Layers, One Arrow'), 0))
    sim.rt(yk).talentCd = 0
    mark = sim.logger.events.length
    kit.perform(sim, yk, { kind: 'basic' }, sim.rt(yk))
    cases.push(t.eq('talent-enhanced Basic is 3 hits', countLabel(sim, mark, 'Arrowslinger'), 3))
    cases.push(t.eq('talent turn adds Seven Layers hit', countLabel(sim, mark, 'Seven Layers, One Arrow'), 1))
  }
  {
    const { sim, yk, kit } = mk()
    const rt = sim.rt(yk)
    kit.perform(sim, yk, { kind: 'skill' }, rt)
    const roaring = () => Number(rt.roaring ?? 0)
    cases.push(t.eq('Skill grants 2 Roaring stacks', roaring(), 2))
    kit.onAllyActionEnd?.(sim, yk, rt)
    cases.push(t.eq('Skill turn end does not consume Roaring', roaring(), 2))
    yk.energy = 50
    kit.onTurnStart?.(sim, yk, rt)
    cases.push(t.ok('A6 grants Energy on Yukong action', yk.energy >= 52))
    kit.onAllyActionEnd?.(sim, yk, rt)
    cases.push(t.eq('next turn end consumes one stack', roaring(), 1))
    kit.onAllyActionEnd?.(sim, yk, rt)
    cases.push(t.eq('last stack removes the buff', roaring(), 0))
    cases.push(t.ok('Roaring buff is gone', !yk.buffs.some(b => b.id === 'roaring_bow')))
  }
  {
    const { sim, yk, ally, kit } = mk()
    cases.push(t.ok('A4 aura is on allies', ally.buffs.some(b => b.id === 'yukong_dmg')))
    kit.onUnitDeath?.(sim, yk, sim.rt(yk))
    cases.push(t.ok('A4 aura clears when Yukong dies', !ally.buffs.some(b => b.id === 'yukong_dmg')))
  }
  {
    const { sim, yk, kit } = mk()
    const foe = sim.livingEnemiesOf(yk)[0]
    const rt = sim.rt(yk)
    sim.applyDebuff(foe, yk, 1.0, () => sim.addBuff(yk, { id: 'probe_debuff', name: 'Probe', mods: [{ stat: 'spdDown', value: 0.1 }], turns: 1, debuff: true }), 'Probe')
    cases.push(t.ok('A2 resists one debuff application', !sim.hasBuff(yk, 'probe_debuff')))
    cases.push(t.eq('A2 starts its 2-turn cooldown', rt.yukongA2Cd, 2))
    kit.onTurnStart?.(sim, yk, rt)
    kit.onTurnStart?.(sim, yk, rt)
    cases.push(t.ok('A2 re-arms after the cooldown', sim.hasBuff(yk, 'yukong_a2')))
  }
  {
    const { sim, yk, ally, kit } = mk(2)
    yk.energy = 50
    ally.energy = ally.maxEnergy - 10
    sim.gainEnergy(ally, 100)
    cases.push(t.eq('E2 fires on ally reaching full Energy', yk.energy, 55))
    sim.gainEnergy(ally, 100)
    cases.push(t.eq('E2 is once per ally', yk.energy, 55))
    yk.energy = yk.maxEnergy
    kit.perform(sim, yk, { kind: 'ult' }, sim.rt(yk))
    yk.energy = 50
    ally.energy = ally.maxEnergy - 10
    sim.gainEnergy(ally, 100)
    cases.push(t.eq('E2 resets after Yukong Ultimate', yk.energy, 55))
  }
  {
    const tgt = prepareBattle({
      team: [{ kitId: 'yukong', stats: { hp: 5000, atk: 1200, def: 800, spd: 112 } }],
      enemy: { name: 'C30 Target', count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    tgt.initBattle()
    const tk = tgt.roster.find(u => u.kitId === 'yukong')!
    const tfoes = tgt.roster.filter(u => u.side === 'enemy')
    tfoes[0].hp = 100_000
    const tmark = tgt.logger.events.length
    tgt.kits.get('yukong')!.perform(tgt, tk, { kind: 'basic', targetId: tfoes[1].id }, tgt.rt(tk))
    const basicTargets = (tgt.logger.events.slice(tmark) as Array<{ type: string; target?: string; payload?: { label?: string } }>)
      .filter(e => e.type === 'HIT_START' && (e.payload?.label === 'Arrowslinger' || e.payload?.label === 'Seven Layers, One Arrow')).map(e => e.target)
    cases.push(t.ok('Basic ATK (+Talent) hits the selected target',
      basicTargets.length > 0 && basicTargets.every(n => n === tfoes[1].name), basicTargets.join(',')))
  }
  return cases
}
