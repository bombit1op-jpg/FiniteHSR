/**
 * C84 ashveil — full reaudit against hsr-data/characters.json:
 *   hit shapes (#150402 2 hits 60/40, #150404 10×10%, #150403 20×5%; Gluttony instances = no Toughness),
 *   bonus abilities: A2 Damnation Trail (Skill +1 / Ult +2 Gluttony; FUA kill +1),
 *   A4 Phantom Limb (FUA DMG +80% +10%/Gluttony), A6 First Fang (ally CRIT DMG +40% / +80% FUA),
 *   E1 escalation (≤50% HP → 36%).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string; toughDmg?: number; frac?: number; stat?: string } }
type BuffLike = { id: string; mods: Array<{ stat: string; value: number }> }
const modOf = (b: BuffLike | undefined, stat: string): number | undefined => b?.mods.find(m => m.stat === stat)?.value

const ashTeam = (eidolon = 0) => ({
  kitId: 'ashveil', energyStartFrac: 1, eidolon,
  stats: { hp: 12000, atk: 2200, def: 800, spd: 110, critRate: 0.5, critDmg: 1.5 },
})
const foeSpec = { name: 'C84 Boss', count: 1, hp: 100_000_000, spd: 90, level: 80, toughness: 1000, weaknesses: ['Lightning'] as never, atk: 50 }

export default (): Case[] => {
  // ---- hit shapes + zero-toughness Gluttony chain ----
  const sim = prepareBattle({ team: [ashTeam(0)], enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 } })
  sim.initBattle()
  const ash = sim.roster.find(u => u.kitId === 'ashveil')!
  const kit = sim.kits.get('ashveil')!
  const hitsFrom = (from: number, label: string) =>
    (sim.logger.events as Ev[]).slice(from).filter(e => e.type === 'HIT_START' && e.payload?.label === label)

  let mark = sim.logger.events.length
  kit.perform(sim, ash, { kind: 'skill' }, sim.rt(ash))
  const flog = hitsFrom(mark, 'Flog: Smite Evil')

  sim.rt(ash).ashGlut = 8
  ash.energy = ash.maxEnergy
  mark = sim.logger.events.length
  kit.perform(sim, ash, { kind: 'ult' }, sim.rt(ash))
  const banquet = hitsFrom(mark, 'Banquet: Insatiable Appetite')
  const rancor = hitsFrom(mark, 'Rancor: Enmity Reprisal')
  const gluttony = hitsFrom(mark, 'Enhanced Talent Follow-Up')

  // ---- traces + E1 ----
  const s2 = prepareBattle({
    team: [ashTeam(1), { kitId: 'pela', stats: { hp: 12000, atk: 1200, def: 800, spd: 105 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  s2.initBattle()
  const ash2 = s2.roster.find(u => u.kitId === 'ashveil')!
  const pela = s2.roster.find(u => u.kitId === 'pela')!
  const kit2 = s2.kits.get('ashveil')!
  const boss = s2.roster.find(u => u.side === 'enemy')!

  const phantom0 = modOf(ash2.buffs.find(b => b.id === 'ash_phantom') as BuffLike, 'boost:fua')
  const firstFangAsh = pela.buffs.find(b => b.id === 'ash_first_fang') as BuffLike | undefined
  const e1Base = modOf(boss.buffs.find(b => b.id === 'ash_e1') as BuffLike, 'vulnAll')

  // A2: Skill grants +1 Gluttony
  s2.rt(ash2).ashGlut = 0
  kit2.perform(s2, ash2, { kind: 'skill' }, s2.rt(ash2))
  const glutAfterSkill = s2.rt(ash2).ashGlut as number
  const phantomAfter = modOf(ash2.buffs.find(b => b.id === 'ash_phantom') as BuffLike, 'boost:fua')

  // E1 escalation: drop the foe to ≤50% then run the after-attack hook to refresh
  boss.hp = Math.floor(boss.maxHp * 0.4)
  kit2.onAfterAttack!(s2, pela, boss, 'basic', s2.rt(ash2))
  const e1Low = modOf(boss.buffs.find(b => b.id === 'ash_e1') as BuffLike, 'vulnAll')

  return [
    t.eq('Skill #1 is 2 hits (60% + 40%)', flog.map(h => h.payload?.frac), [0.6, 0.4]),
    t.eq('Ult #1 is 20 hits (5% × 20)', banquet.length, 20),
    t.eq('Talent FUA is 10 hits (10% × 10)', rancor.length, 10),
    t.ok('Gluttony chain fired at least one additional instance', gluttony.length > 0, `${gluttony.length}`),
    t.ok('Gluttony additional instances do NOT reduce Toughness (toughDmg 0)', gluttony.every(h => h.payload?.toughDmg === 0),
      gluttony.map(h => h.payload?.toughDmg).join(',')),
    t.eq('A4 Phantom Limb: FUA DMG +80% at 0 Gluttony', phantom0, 0.8),
    t.eq('A6 First Fang: ally CRIT DMG +40% / FUA CRIT DMG +80%',
      [modOf(firstFangAsh, 'critDmg'), modOf(firstFangAsh, 'critDmg:fua')], [0.4, 0.8]),
    t.eq('E1 Beware: base enemy DMG taken +24%', e1Base, 0.24),
    t.eq('A2 Damnation Trail: Skill grants +1 Gluttony', glutAfterSkill, 1),
    t.eq('A4 Phantom Limb scales with Gluttony (+90% at 1 stack)', phantomAfter, 0.9),
    t.eq('E1 escalation: ≤50% HP → +36% DMG taken', e1Low, 0.36),
  ]
}
