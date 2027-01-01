/**
 * C07 sparkle — per hsr-data/characters.json:
 *   1130604 Talent Red Herring: max SP +2; SP spend grants Figment (DMG-taken boost).
 *   1130602 Skill Dreamdiver: ally +CRIT DMG (from Sparkle CD) + 50% advance.
 *   A6 Nocturne: all allies ATK +45%.
 * Figment/E2 are enemy-side vulnAll/defRed debuffs driven by Sparkle's own 2-turn stack clock.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type BuffLike = { id: string; name?: string; turns?: number; stacks?: number; tickOnSource?: boolean; sourceId?: string; mods: Array<{ stat: string; value: number }> }
const mod = (u: { buffs: unknown[] }, id: string, stat: string): number | undefined =>
  (u.buffs as BuffLike[]).find(b => b.id === id)?.mods.find(m => m.stat === stat)?.value
const buff = (u: { buffs: unknown[] }, id: string): BuffLike | undefined =>
  (u.buffs as BuffLike[]).find(b => b.id === id)

export default (): Case[] => {
  const sim = prepareBattle({
    team: [
      { kitId: 'sparkle', stats: { hp: 12000, atk: 1200, def: 800, spd: 110, critDmg: 2.0 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C07 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const sparkle = sim.roster.find(u => u.kitId === 'sparkle')!
  const seele = sim.roster.find(u => u.kitId === 'seele')!
  const kit = sim.kits.get('sparkle')!
  const cases: Case[] = []

  cases.push(t.eq('Talent Red Herring raises max SP by 2 (5 -> 7)', sim.maxSp, 7))

  // Dreamdiver: CD buff on the main DPS + A6 ATK on allies
  kit.perform(sim, sparkle, { kind: 'skill' }, sim.rt(sparkle))
  const cd = mod(seele, 'dreamdiver', 'critDmg')
  cases.push(t.ok('Skill grants Dreamdiver CRIT DMG to the ally', (cd ?? 0) > 0, `${cd}`))
  cases.push(t.eq('A6 Nocturne gives all allies ATK +45%', mod(seele, 'sparkle_a6', 'atkPct'), 0.45))

  // Figment is an ENEMY DMG-taken (vulnAll) debuff applied on SP spend
  sim.spendSp(1)
  const foe = sim.roster.find(u => u.side === 'enemy')!
  cases.push(t.ok('Spending an SP applies Figment as an enemy DMG-taken (vulnAll) debuff',
    mod(foe, 'figment', 'vulnAll') !== undefined && seele.buffs.every(b => (b as BuffLike).id !== 'figment')))
  cases.push(t.ok('Figment debuff is owned by Sparkle and ticks on her turn clock',
    buff(foe, 'figment')?.sourceId === sparkle.id && buff(foe, 'figment')?.tickOnSource === true))

  // Enemy turns must not tick Sparkle's aura; it persists until Sparkle spends her turns.
  const foeBuff = buff(foe, 'figment')
  const turnsBefore = foeBuff?.turns ?? 0
  sim.endTick(foe)
  sim.endTick(foe)
  sim.endTick(foe)
  cases.push(t.ok('Enemy turn ends do not erode Sparkle Figment/Purely debuffs',
    mod(foe, 'figment', 'vulnAll') !== undefined && (buff(foe, 'figment')?.turns ?? 0) === turnsBefore,
    `turns=${buff(foe, 'figment')?.turns}/${turnsBefore}`))

  // Sparkle's own two turn ends expire the aura.
  sim.endTick(sparkle)
  sim.endTick(sparkle)
  cases.push(t.ok('Figment/Purely expire after two of Sparkle\'s own turn ends',
    mod(foe, 'figment', 'vulnAll') === undefined && mod(foe, 'sparkle_e2', 'defRed') === undefined))

  // Losing Red Herring lowers max SP; the current pool must not stay above the new cap.
  sim.res.pool = sim.maxSp
  kit.onUnitDeath?.(sim, sparkle, sim.rt(sparkle))
  cases.push(t.ok('Sparkle down: max SP returns to 5 and current SP clamps to the new cap',
    sim.maxSp === 5 && sim.sp() === 5, `maxSp=${sim.maxSp} sp=${sim.sp()}`))

  // E2 + Figment actually change damage taken, and off-field Sparkle still runs her talent.
  const off = prepareBattle({
    team: [
      { kitId: 'sparkle', eidolon: 2, stats: { hp: 12000, atk: 1200, def: 800, spd: 110, critDmg: 2.0 } },
      { kitId: 'seele', stats: { hp: 12000, atk: 3000, def: 800, spd: 115 } },
    ],
    enemy: { name: 'C07 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  off.initBattle()
  const offSp = off.roster.find(u => u.kitId === 'sparkle')!
  const offSeele = off.roster.find(u => u.kitId === 'seele')!
  const offFoe = off.roster.find(u => u.side === 'enemy')!
  offSp.departedFlag = true // Khaslana-style off-field ally: no turns, cannot be targeted
  off.setCurrentActor(offSeele)
  off.res.pool = 5
  off.spendSp(1)
  for (let i = 0; i < 4; i++) off.endTick(offFoe)
  const persisted = mod(offFoe, 'figment', 'vulnAll') !== undefined && mod(offFoe, 'sparkle_e2', 'defRed') !== undefined
  const dmgWith = off.hit(offSeele, offFoe, { type: 'basic', elem: 'Quantum', mult: 1, canCrit: false, label: 'probe' })
  off.removeBuff(offFoe, 'figment')
  off.removeBuff(offFoe, 'sparkle_e2')
  const dmgWithout = off.hit(offSeele, offFoe, { type: 'basic', elem: 'Quantum', mult: 1, canCrit: false, label: 'probe' })
  cases.push(t.ok('Departed Sparkle: Figment + E2 DEF down stay on enemies through enemy turns',
    persisted, `figment=${mod(offFoe, 'figment', 'vulnAll')} e2=${mod(offFoe, 'sparkle_e2', 'defRed')}`))
  cases.push(t.ok('Departed Sparkle: Figment/E2 increase damage taken by enemies',
    dmgWith > dmgWithout, `${dmgWith} > ${dmgWithout}`))
  // Off-field SP spends still add stacks and can be applied to a newly spawned wave.
  off.setCurrentActor(offSeele)
  off.spendSp(1)
  const extra = off.addEnemy({ name: 'C07 Wave2 Foe', hp: 1_000_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Quantum'], atk: 0 })
  off.kits.get('sparkle')!.onWaveStart?.(off, offSp, off.rt(offSp))
  cases.push(t.ok('Departed Sparkle keeps gaining Figment stacks while off-field',
    mod(offFoe, 'figment', 'vulnAll') !== undefined
    && ((offFoe.buffs.find(b => (b as BuffLike).id === 'figment') as BuffLike | undefined)?.stacks ?? 1) === 2,
    `stacks=${(offFoe.buffs.find(b => (b as BuffLike).id === 'figment') as BuffLike | undefined)?.stacks}`))
  cases.push(t.ok('A new wave enemy inherits Sparkle\'s active Figment/Purely debuffs',
    mod(extra, 'figment', 'vulnAll') !== undefined && mod(extra, 'sparkle_e2', 'defRed') !== undefined))

  return cases
}
