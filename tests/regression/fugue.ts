/**
 * C46 Fugue — 122502/122503/122508: Foxian Prayer moves to the newest Skill
 * target, Torrid Scorch ends with its bearer, the Ultimate pierces non-Fire
 * Toughness, and the enhanced Basic is a Blast.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

type Sim = ReturnType<typeof prepareBattle>
const stats = { hp: 12000, atk: 1800, def: 600, spd: 120, critRate: 0, critDmg: 0.5, be: 1.0 }

function mk(): Sim {
  const sim = prepareBattle({
    team: [{ kitId: 'fugue', stats }, { kitId: 'danheng', stats }, { kitId: 'march7th', stats }],
    enemy: mob({ hp: 1e9, count: 3, toughness: 300, weaknesses: ['Wind'] }),
    cycles: 2, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const cases: Case[] = []

  const move = mk()
  const fg = move.roster.find(x => x.kitId === 'fugue')!
  const dan = move.roster.find(x => x.kitId === 'danheng')!
  const march = move.roster.find(x => x.kitId === 'march7th')!
  const kit = move.kits.get('fugue')!
  move.gainSp(2)
  move.newAttack()
  kit.perform!(move, fg, { kind: 'skill', targetId: dan.id } as never, move.rt(fg))
  const firstOk = dan.buffs.some(b => b.id === 'fox_prayer') && !march.buffs.some(b => b.id === 'fox_prayer')
  move.newAttack()
  kit.perform!(move, fg, { kind: 'skill', targetId: march.id } as never, move.rt(fg))
  cases.push(t.ok('Foxian Prayer moves to the newest Skill target only',
    firstOk && march.buffs.some(b => b.id === 'fox_prayer') && !dan.buffs.some(b => b.id === 'fox_prayer'),
    `first=${firstOk} dan=${dan.buffs.some(b => b.id === 'fox_prayer')} march=${march.buffs.some(b => b.id === 'fox_prayer')}`))

  // Enhanced Basic is a Blast while Torrid Scorch is active.
  const at = move.logger.events.length
  move.newAttack()
  kit.perform!(move, fg, { kind: 'basic' }, move.rt(fg))
  const evs = move.logger.events.slice(at).filter((e: BattleEvent) => e.type === 'DAMAGE_DEALT')
  cases.push(t.ok('Torrid Scorch turns Basic into a Blast (single + adjacent)',
    evs.some(e => e.payload.label === 'Fiery Caress') && evs.some(e => e.payload.label === 'Fiery Caress (adj)'),
    `labels=${JSON.stringify(evs.map(e => e.payload.label))}`))

  // Ultimate ignores Weakness Type for Toughness on a non-Fire-weak enemy.
  const ult = mk()
  const uf = ult.roster.find(x => x.kitId === 'fugue')!
  uf.energy = uf.maxEnergy
  const uAt = ult.logger.events.length
  ult.newAttack()
  ult.kits.get('fugue')!.perform!(ult, uf, { kind: 'ult' } as never, ult.rt(uf))
  const tough = ult.logger.events.slice(uAt).filter((e: BattleEvent) => e.type === 'TOUGHNESS_DAMAGE' && e.sourceId === uf.id)
  cases.push(t.ok('Solar Splendor pierces non-Fire Toughness', tough.length > 0,
    `events=${tough.length}`))

  // Torrid Scorch ends when its Foxian Prayer bearer is down.
  const death = mk()
  const df = death.roster.find(x => x.kitId === 'fugue')!
  const dd = death.roster.find(x => x.kitId === 'danheng')!
  const foe = death.roster.find(x => x.side === 'enemy')!
  death.gainSp(2)
  death.newAttack()
  death.kits.get('fugue')!.perform!(death, df, { kind: 'skill', targetId: dd.id } as never, death.rt(df))
  const before = (death.rt(df).scorch as number) ?? 0
  death.kill(foe, dd)
  cases.push(t.ok('Bearer death removes Torrid Scorch', before > 0 && ((death.rt(df).scorch as number) ?? 0) === 0,
    `before=${before} after=${death.rt(df).scorch}`))

  return cases
}
