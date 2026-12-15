/**
 * New gear sets wired through the real engine: The Edacious Heretic (Basic ATK -> ATK buff),
 * Dreamlit Actor (Skill/Ult on a single ally -> Elation buff), and the gear hooks' new
 * arguments (`abilityType` on onAfterAttack, ally `target` on onAfterUlt).
 */
import { prepareBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []
  const sim = prepareBattle({
    team: [
      { kitId: 'ellen', traces: false, gear: { relicSets: ['heretic', 'heretic'] } },
      { kitId: 'sunday', traces: false, gear: { relicSets: ['dreamlit', 'dreamlit'] } },
    ],
    enemy: { name: 'SET Foe', count: 1, hp: 9_000_000, spd: 60, level: 80, toughness: 400, weaknesses: ['Ice', 'Imaginary'], res: {}, atk: 100 },
    cycles: 1, seed: 7, log: { debug: 7 },
  } as never)
  sim.initBattle()
  const ellen = sim.roster.find(u => u.kitId === 'ellen')!
  const sunday = sim.roster.find(u => u.kitId === 'sunday')!
  const elKit = sim.kits.get('ellen')!

  sim.newAttack()
  elKit.perform!(sim, ellen, { kind: 'basic' }, sim.rt(ellen))
  const atkBuff = ellen.buffs.find(b => b.id === 'heretic_atk')
  out.push(case_('SETS.HERETIC Basic ATK grants the wearer ATK +20% for 2 turns',
    !!atkBuff && atkBuff.turns === 2 && atkBuff.mods.some(m => m.stat === 'atkPct' && Math.abs(m.value - 0.20) < 1e-9),
    `buff=${!!atkBuff}`))

  sim.newAttack()
  elKit.perform!(sim, ellen, { kind: 'skill' }, sim.rt(ellen))
  const buffsAfterSkill = ellen.buffs.filter(b => b.id === 'heretic_atk').length
  out.push(case_('SETS.HERETIC Skill does not re-trigger the Basic-only ATK buff beyond the existing one',
    buffsAfterSkill === 1, `count=${buffsAfterSkill}`))

  sim.fireGear('onAfterUlt', sunday, ellen, false)
  const elationBuff = ellen.buffs.find(b => b.id === 'dreamlit_e')
  out.push(case_('SETS.DREAMLIT Ultimate on a single ally grants that ally Elation +16% for 3 turns',
    !!elationBuff && elationBuff.turns === 3 && elationBuff.mods.some(m => m.stat === 'elation' && Math.abs(m.value - 0.16) < 1e-9),
    `buff=${!!elationBuff}`))

  return out
}
