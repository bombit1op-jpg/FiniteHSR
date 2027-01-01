/**
 * FUA identity in the action log comes from the dataset ("Follow-Up ATK" chip): Topaz's Skill and
 * Numby attacks carry the bonus tag. Clara's Svarog Counter is a counter, and the dataset does not
 * label it a Follow-Up ATK, so it gets only the counter tag.
 */
import { prepareBattle } from '../../src/core/battle'
import { aggregateCombatActions, collectSnapshots } from '@/entities/combat-log'
import { raw } from '../_helpers/battle'

const stats = { hp: 20000, atk: 1500, def: 1500, spd: 90 }
const foe = { name: 'Foe', count: 1, hp: 5_000_000, spd: 200, level: 80, toughness: 300, weaknesses: ['Fire', 'Physical'] as never, atk: 1000 }

export default function () {
  const topaz = prepareBattle({
    team: [{ kitId: 'topaz', stats }], enemy: foe, cycles: 1, seed: 7, log: { debug: 5 },
  })
  topaz.initBattle()
  const tp = topaz.roster.find(u => u.kitId === 'topaz')!
  const nb = topaz.roster.find(u => u.name === 'Numby')!
  topaz.charTurn(tp)
  topaz.actionContext.turnStart(nb.name, 'ability', { kind: nb.kind, owner: tp.name, ownerId: tp.id }, nb.id)
  topaz.kits.get('topaz')!.onSummonTurn!(topaz, nb, tp, topaz.rt(tp))
  topaz.actionContext.turnEnd(nb.name, 'ability', nb.id)
  const tActs = aggregateCombatActions(topaz.logger.events, topaz, collectSnapshots(topaz.logger))
  const topazSkill = tActs.find(a => a.abilityName === 'Difficulty Paying?')
  const numby = tActs.find(a => a.sourceId === nb.id)

  const clara = prepareBattle({
    team: [{ kitId: 'clara', stats }], enemy: foe, cycles: 1, seed: 7, log: { debug: 5 },
  })
  clara.initBattle()
  const cl = clara.roster.find(u => u.kitId === 'clara')!
  const cf = clara.livingEnemiesOf(cl)[0]
  clara.kits.get('clara')!.onAllyHit!(clara, cf, cl, 100, clara.rt(cl))
  const cActs = aggregateCombatActions(clara.logger.events, clara, collectSnapshots(clara.logger))
  const counter = cActs.find(a => a.abilityName === 'Svarog Counter')

  return [
    raw('Topaz Skill carries the Follow-Up tag', !!topazSkill?.tags.includes('bonusAttack'),
      `tags=${topazSkill?.tags.join(',') ?? 'missing'}`),
    raw('Numby attack carries the Follow-Up tag', !!numby?.tags.includes('bonusAttack'),
      `tags=${numby?.tags.join(',') ?? 'missing'}`),
    raw('Clara Counter is a counter, not a Follow-Up ATK', !!counter?.tags.includes('counter') && !counter?.tags.includes('bonusAttack'),
      `tags=${counter?.tags.join(',') ?? 'missing'}`),
  ]
}
