/**
 * C83 Mortenax Blade — the Talent's extra Skill is a Follow-Up ATK and must be
 * visible as its own bonus-action card.
 */
import { prepareBattle } from '../../src/core/battle'
import type { BattleEvent } from '../../src/core/battlelog'
import { mob } from '../_helpers/battle'
import { t, type Case } from '../suites'

const stats = { hp: 16000, atk: 1800, def: 1000, spd: 110, critRate: 0, critDmg: 0.5 }

export default (): Case[] => {
  const sim = prepareBattle({
    team: [{ kitId: 'mortenax_blade', energyStartFrac: 1, stats }, { kitId: 'danheng', stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Fire'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const m = sim.roster.find(x => x.kitId === 'mortenax_blade')!
  const ally = sim.roster.find(x => x.kitId === 'danheng')!
  const foe = sim.roster.find(x => x.side === 'enemy')!
  const kit = sim.kits.get('mortenax_blade')!
  sim.newAttack()
  kit.perform!(sim, m, { kind: 'ult' } as never, sim.rt(m))
  sim.rt(m).mbChg = 8 // E0 cap 9: one ally attack crosses the threshold
  const at = sim.logger.events.length
  sim.newAttack()
  sim.hit(ally, foe, { type: 'basic', mult: 0.01, toughDmg: 5 })
  const evs: BattleEvent[] = sim.logger.events.slice(at)
  const fuaStart = evs.filter(e => e.type === 'ACTION_START' && e.payload.actionKind === 'followUpAttack' && e.sourceId === m.id)
  const fuaHits = evs.filter(e => e.type === 'DAMAGE_DEALT' && String(e.payload.label).startsWith('A Rain of Blades Seals Fate (extra Skill)'))
  return [
    t.eq('Extra Skill opens its own Follow-Up ATK action', fuaStart.length, 1),
    t.ok('Extra Skill damage is tagged as the Follow-Up ATK', fuaHits.length > 0, `hits=${fuaHits.length}`),
  ]
}
