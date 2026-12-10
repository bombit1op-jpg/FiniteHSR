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
  const ultFua = hitsFrom(mark, 'Enhanced Talent Follow-Up (Ultimate)')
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

  // ---- Bait maintenance: a surviving Bait is not retargeted by the Gluttony chain ----
  const s3 = prepareBattle({ team: [ashTeam(0)], enemy: { ...foeSpec, count: 2, hp: 100_000_000 }, cycles: 1, seed: 7, log: { debug: 5 } })
  s3.initBattle()
  const ash3 = s3.roster.find(u => u.kitId === 'ashveil')!
  const kit3 = s3.kits.get('ashveil')!
  const foes3 = s3.roster.filter(u => u.side === 'enemy')
  foes3[1].hp = foes3[1].maxHp * 0.5 // lower HP: the old code would switch the Bait here
  kit3.perform(s3, ash3, { kind: 'skill', targetId: foes3[0].id } as never, s3.rt(ash3))
  s3.rt(ash3).ashGlut = 8
  ash3.energy = ash3.maxEnergy
  const mark3 = s3.logger.events.length
  kit3.perform(s3, ash3, { kind: 'ult', targetId: foes3[0].id } as never, s3.rt(ash3))
  const chain = (s3.logger.events as Array<Ev & { target?: string }>).slice(mark3).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Enhanced Talent Follow-Up')
  const chainOnBait = chain.length > 0 && chain.every(h => h.target === foes3[0].name)

  // ---- Bait death: the lowest-HP living enemy immediately becomes the new Bait ----
  const s4 = prepareBattle({ team: [ashTeam(0), { kitId: 'pela', stats: { hp: 12000, atk: 1200, def: 800, spd: 105 } }], enemy: { ...foeSpec, count: 2, hp: 100_000_000 }, cycles: 1, seed: 7, log: { debug: 5 } })
  s4.initBattle()
  const ash4 = s4.roster.find(u => u.kitId === 'ashveil')!
  const pela4 = s4.roster.find(u => u.kitId === 'pela')!
  const foes4 = s4.roster.filter(u => u.side === 'enemy')
  s4.kits.get('ashveil')!.perform(s4, ash4, { kind: 'skill', targetId: foes4[0].id } as never, s4.rt(ash4))
  foes4[0].hp = 1
  s4.hit(pela4, foes4[0], { type: 'basic', elem: 'Physical', mult: 1, toughDmg: 0, label: 'Bait kill probe' })
  const newBait = foes4.find(e => !e.dead && e.buffs.some(b => b.id === 'ash_bait'))

  // ---- Bait death during the Ultimate/FUA: chain transfers to the next Bait -----------------
  const s6 = prepareBattle({
    team: [{ kitId: 'ashveil', energyStartFrac: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 110, critRate: 0, critDmg: 1.5 } }],
    enemy: { name: 'C84 Transfer Foe', count: 2, hp: 5_000, spd: 90, level: 80, toughness: 1000, weaknesses: ['Lightning'] as never, atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  s6.initBattle()
  const ash6 = s6.roster.find(u => u.kitId === 'ashveil')!
  const foes6 = s6.roster.filter(u => u.side === 'enemy')
  s6.rt(ash6).ashGlut = 8
  ash6.energy = ash6.maxEnergy
  const mark6 = s6.logger.events.length
  s6.kits.get('ashveil')!.perform(s6, ash6, { kind: 'ult', targetId: foes6[0]!.id } as never, s6.rt(ash6))
  const transferHits = (s6.logger.events as Array<Ev & { target?: string }>).slice(mark6)
    .filter(e => e.type === 'HIT_START' && (e.payload?.label === 'Enhanced Talent Follow-Up' || e.payload?.label === 'Enhanced Talent Follow-Up (Ultimate)'))
  const hitSecond = transferHits.some(h => h.target === foes6[1]!.name)
  const transferCase = t.ok('Ultimate FUA/Gluttony chain transfers to a new Bait after a kill',
    !!foes6[0]!.dead && hitSecond, transferHits.map(h => `${h.payload?.label}:${h.target}`).join(' | '))

  // ---- trigger order: Ultimate FUA before teammate on-ult reaction, then its Rancor ----
  const s7 = prepareBattle({
    team: [
      { kitId: 'ashveil', energyStartFrac: 1, stats: { hp: 12000, atk: 2200, def: 800, spd: 110, critRate: 0, critDmg: 1.5 } },
      { kitId: 'aventurine_waveflair', energyStartFrac: 0, eidolon: 2, stats: { hp: 12000, atk: 1200, def: 800, spd: 105 } },
    ],
    enemy: { ...foeSpec, hp: 100_000_000, count: 1 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  s7.initBattle()
  const ash7 = s7.roster.find(u => u.kitId === 'ashveil')!
  const av7 = s7.roster.find(u => u.kitId === 'aventurine_waveflair')!
  s7.rt(ash7).ashGlut = 8
  ash7.energy = ash7.maxEnergy
  s7.rt(av7).awFervor = 48
  s7.rt(av7).awThresh = 4
  const mark7 = s7.logger.events.length
  s7.kits.get('ashveil')!.perform(s7, ash7, { kind: 'ult' }, s7.rt(ash7))
  const started = (s7.logger.events as Array<{ type: string; source?: string; payload?: { action?: string } }>).slice(mark7)
    .filter(e => e.type === 'ACTION_START')
  const idxEnhanced = started.findIndex(e => e.payload?.action === 'Enhanced Talent Follow-Up')
  const idxCheers = started.findIndex(e => e.source?.startsWith('Aventurine') && String(e.payload?.action).includes('Cheers'))
  const idxRancor = started.findIndex(e => e.payload?.action === 'Rancor: Enmity Reprisal')
  const orderCase = t.ok('Ultimate FUA resolves before teammate reactions, then Rancor follows',
    idxEnhanced >= 0 && idxCheers > idxEnhanced && idxRancor > idxCheers,
    started.map(e => `${e.source}:${e.payload?.action}`).join(' | '))

  // ---- E6 RES↓ only while a Bait exists; E1/A6 drop when Ashveil is defeated ----
  const s5 = prepareBattle({ team: [ashTeam(6), { kitId: 'pela', stats: { hp: 12000, atk: 1200, def: 800, spd: 105 } }], enemy: { ...foeSpec, count: 1 }, cycles: 1, seed: 7, log: { debug: 5 } })
  s5.initBattle()
  const ash5 = s5.roster.find(u => u.kitId === 'ashveil')!
  const pela5 = s5.roster.find(u => u.kitId === 'pela')!
  const boss5 = s5.roster.find(u => u.side === 'enemy')!
  const e6BeforeBait = boss5.buffs.some(b => b.id === 'ash_e6_res')
  s5.kits.get('ashveil')!.perform(s5, ash5, { kind: 'skill' }, s5.rt(ash5))
  const e6AfterBait = boss5.buffs.some(b => b.id === 'ash_e6_res')
  s5.kill(boss5, ash5)
  const e1AfterDeath = boss5.buffs.some(b => b.id === 'ash_e1')
  const firstFangAfterDeath = pela5.buffs.some(b => b.id === 'ash_first_fang')

  return [
    t.eq('Skill #1 is 2 hits (60% + 40%)', flog.map(h => h.payload?.frac), [0.6, 0.4]),
    t.eq('Ult #1 is 20 hits (5% × 20)', banquet.length, 20),
    t.eq('Ultimate immediately launches its enhanced Talent FUA (10 hits)', ultFua.length, 10),
    transferCase,
    orderCase,
    t.eq('the Ultimate FUA is no longer reported as the ordinary Rancor hit', rancor.length, 0),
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
    t.ok('The Gluttony chain keeps hitting a surviving Bait (no lowest-HP retarget)',
      chainOnBait, chain.map(h => h.target).join(',')),
    t.ok('When the Bait dies, the lowest-HP living enemy immediately becomes the new Bait',
      newBait?.id === foes4[1].id, `new=${newBait?.name ?? 'none'}`),
    t.ok('E6 All-Type RES↓ is absent before a Bait exists', !e6BeforeBait),
    t.ok('E6 All-Type RES↓ applies once the Bait exists', e6AfterBait),
    t.ok('E1 and A6 drop when Ashveil is defeated', !e1AfterDeath && !firstFangAfterDeath,
      `e1=${e1AfterDeath} firstFang=${firstFangAfterDeath}`),
  ]
}
