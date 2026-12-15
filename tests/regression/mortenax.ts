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
  // A0 overflow: Ultimate is ready at full Energy even with an empty overflow pool (overflow is
  // not a gate), and both Fornax and Tenax clear/restore the separate overflow pool as Energy.
  const readySim = prepareBattle({
    team: [{ kitId: 'mortenax_blade', energyStartFrac: 1, stats }],
    enemy: mob({ hp: 1e9, count: 1, toughness: 500, weaknesses: ['Fire'] }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  readySim.initBattle()
  const readyM = readySim.roster.find(x => x.kitId === 'mortenax_blade')!
  const readyKit = readySim.kits.get('mortenax_blade')!
  const readyAtFullBar = readySim.turns.canUltimate(readyKit, readyM) && !(readyKit.holdUlt?.(readySim, readyM, readySim.rt(readyM)) ?? false)

  readyM.energy = readyM.maxEnergy
  readySim.gainEnergyFlat(readyM, 80)
  const storedForFornax = readySim.energyOverflow(readyM)
  readyKit.perform!(readySim, readyM, { kind: 'ult' }, readySim.rt(readyM))
  const fornaxEnergy = readyM.energy
  const fornaxOverflow = readySim.energyOverflow(readyM)

  readyM.energy = readyM.maxEnergy
  readySim.gainEnergyFlat(readyM, 40)
  const storedForTenax = readySim.energyOverflow(readyM)
  const beforeTenax = readySim.logger.events.length
  readyKit.perform!(readySim, readyM, { kind: 'ult' }, readySim.rt(readyM))
  const tenaxEnergy = readyM.energy
  const tenaxOverflow = readySim.energyOverflow(readyM)
  const tenaxHit = (readySim.logger.events.slice(beforeTenax) as BattleEvent[]).some(e => e.type === 'DAMAGE_DEALT' && e.payload.label === 'Tenax Per Ignem')

  return [
    t.eq('Extra Skill opens its own Follow-Up ATK action', fuaStart.length, 1),
    t.ok('Extra Skill damage is tagged as the Follow-Up ATK', fuaHits.length > 0, `hits=${fuaHits.length}`),
    t.ok('A0 Ultimate is ready at full Energy without filling the overflow pool', readyAtFullBar),
    t.eq('A0 Fornax banks overflow separately (cap 80)', storedForFornax, 80),
    t.eq('A0 Fornax clears overflow and restores it as Energy', { energy: fornaxEnergy, overflow: fornaxOverflow }, { energy: 80, overflow: 0 }),
    t.eq('A0 Tenax also banks overflow separately', storedForTenax, 40),
    t.ok('A0 Tenax clears overflow and restores it as Energy', tenaxHit && tenaxEnergy === 40 && tenaxOverflow === 0, `hit=${tenaxHit} energy=${tenaxEnergy} overflow=${tenaxOverflow}`),
  ]
}
