/**
 * Silver Wolf LV.999 raw-text audit regressions (nanoka 1506):
 *  - Top Loot Box splits its Elation DMG evenly among all enemies;
 *  - Enhanced Basic's Top Loot Box triggers are guaranteed and do not consume Zone fixed chance;
 *  - E1 Zone +20% is E1-only; A1 works at exactly 160 SPD; E6 sets Base RES to 0 / -20% Type RES;
 *  - McAwolfee 999 Firewall + Godmode CC immunity; Final Hit gets the MMR damage bonus;
 *  - characters.json carries the complete sub-skill text, stance and exclusive effect.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import type { EnemySpec, TeamSpec } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import CHARS from '../../hsr-data/characters.json'
import { mob, raw } from '../_helpers/battle'
import type { Case } from '../suites'

const baseStats = { hp: 12000, atk: 1800, def: 800, spd: 120, critRate: 0, critDmg: 0.5 }

function setup(opt: { eidolon?: number; count?: number; enemy?: Partial<EnemySpec>; stats?: Partial<typeof baseStats>; team?: TeamSpec[] } = {}) {
  const team: TeamSpec[] = opt.team ?? [{ kitId: 'silver_wolf_lv999', stats: { ...baseStats, ...(opt.stats ?? {}) }, eidolon: opt.eidolon ?? 0, skillPriority: 2 }]
  const sim = prepareBattle({
    team,
    enemy: mob({ hp: 1e9, count: opt.count ?? 1, toughness: 300, weaknesses: ['Imaginary'], ...(opt.enemy ?? {}) }),
    cycles: 1, seed: 7, log: { debug: 6 },
  })
  sim.initBattle()
  const sw = sim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
  return { sim, sw }
}

const dmg = (sim: ReturnType<typeof setup>['sim'], label: string, id: string): number =>
  sim.logger.events.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === label && e.targetId === id)
    .reduce((s: number, e: any) => s + Number(e.payload?.amount ?? 0), 0)

const enterGod = (sim: ReturnType<typeof setup>['sim'], sw: ReturnType<typeof setup>['sw'], mmr = 75): void => {
  sim.rt(sw).swMmr = mmr
  sim.kits.get('silver_wolf_lv999')!.perform!(sim, sw, { kind: 'ult' }, sim.rt(sw))
}

export default (): Case[] => {
  // --- Top Loot Box split across all enemies ------------------------------------------------
  const one = setup({ count: 1 })
  one.sim.rt(one.sw).swGod = true
  one.sim.addCb(one.sw, 99)
  one.sim.rt(one.sw).swLoot = 1
  one.sim.spendSp(1)
  const oneTotal = one.sim.logger.events.filter((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Top Loot Box')
    .reduce((s: number, e: any) => s + Number(e.payload?.amount ?? 0), 0)

  const three = setup({ count: 3 })
  three.sim.rt(three.sw).swGod = true
  three.sim.addCb(three.sw, 99)
  three.sim.rt(three.sw).swLoot = 1
  three.sim.spendSp(1)
  const foes3 = three.sim.allies('enemy')
  const threeTotal = foes3.reduce((s, e) => s + dmg(three.sim, 'Top Loot Box', e.id), 0)
  const perEnemy = foes3.map(e => dmg(three.sim, 'Top Loot Box', e.id))
  const splitOk = threeTotal > 0 && Math.abs(threeTotal - oneTotal) <= oneTotal * 0.05 && perEnemy.every(v => v < oneTotal * 0.6)

  // --- Enhanced Basic: 3 guaranteed boxes, no chance decay --------------------------------
  const eb = setup({ count: 3 })
  eb.sim.rt(eb.sw).swGod = true
  eb.sim.rt(eb.sw).swEb = 1
  eb.sim.rt(eb.sw).swLoot = 0
  eb.sim.kits.get('silver_wolf_lv999')!.perform!(eb.sim, eb.sw, { kind: 'basic' }, eb.sim.rt(eb.sw))
  const ebBoxes = eb.sim.logLines.filter(l => l.includes('Top Loot Box (Imaginary Elation')).length
  const ebLootUnchanged = eb.sim.rt(eb.sw).swLoot === 0

  // --- Final Hit gets the every-60-MMR +15% bonus -----------------------------------------
  const finalMult = (mmr: number): number => {
    const s = setup({ count: 1 })
    s.sim.rt(s.sw).swGod = true
    s.sim.rt(s.sw).swEb = 1
    s.sim.rt(s.sw).swMmr = mmr
    s.sim.kits.get('silver_wolf_lv999')!.perform!(s.sim, s.sw, { kind: 'basic' }, s.sim.rt(s.sw))
    const ev = s.sim.logger.events.find((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'aWolf Instant: Final Hit') as any
    return Number(ev?.payload?.mult ?? 0)
  }
  const f0 = finalMult(0)
  const f120 = finalMult(120)
  const finalBoost = f0 > 0 && Math.abs(f120 / f0 - 1.3) < 0.02

  // --- E1 Zone +20% only at E1 ------------------------------------------------------------
  const z0 = setup({ eidolon: 0 })
  enterGod(z0.sim, z0.sw)
  const z0vuln = z0.sim.allies('enemy').some(e => e.buffs.some(b => b.id === 'sw_zone'))
  const z1 = setup({ eidolon: 1 })
  enterGod(z1.sim, z1.sw, 100)
  const z1vuln = z1.sim.allies('enemy').some(e => e.buffs.some(b => b.id === 'sw_zone' && b.mods.some(m => m.stat === 'vulnAll')))

  // --- A1 at exactly 160 SPD (stats.spd + 9 trace) ---------------------------------------
  const a1at = setup({ stats: { spd: 151 } })
  const at160 = Math.abs(eff(a1at.sw).spd - 160) < 0.01
    && a1at.sw.buffs.some(b => b.id === 'sw_a1' && Math.abs((b.mods.find(m => m.stat === 'elation')?.value ?? 0) - 0.5) < 1e-9)
  const a1below = setup({ stats: { spd: 150 } })
  const below160 = !a1below.sw.buffs.some(b => b.id === 'sw_a1')

  // --- E6 Absolute Weakness: Base RES -> 0 / Type RES -20% if base 0 ---------------------
  const e6 = setup({ eidolon: 6, enemy: { res: { Imaginary: 0.4 } } })
  const foe = e6.sim.allies('enemy')[0]!
  const e6buff = foe.buffs.find(b => b.id === 'sw_absweak')
  const e6ok = e6buff !== undefined
    && !e6buff.mods.some(m => m.stat === 'vulnAll')
    && e6buff.mods.some(m => m.stat === 'resRed:Imaginary' && Math.abs(m.value - 0.4) < 1e-9)
  const e6zero = setup({ eidolon: 6 })
  const foeZero = e6zero.sim.allies('enemy')[0]!
  const e6red = foeZero.buffs.find(b => b.id === 'sw_absweak')?.mods.some(m => m.stat === 'resRed:Imaginary' && Math.abs(m.value - 0.2) < 1e-9)

  // --- McAwolfee 999: Firewall + Godmode CC immunity -------------------------------------
  const fw = setup({ team: [{ kitId: 'silver_wolf_lv999', stats: baseStats, eidolon: 0, skillPriority: 2 }, { kitId: 'gepard', stats: baseStats }] })
  const fwEnemy = fw.sim.allies('enemy')[0]!
  const fwAlly = fw.sim.allies('ally').find(u => u.kitId === 'gepard')!
  fw.sim.applyDebuff(fwEnemy, fwAlly, 10, () => fw.sim.addBuff(fwAlly, { id: 'probe_freeze', name: 'Freeze', mods: [], turns: 1, debuff: true }), 'Freeze')
  const firewall = fw.sim.allies('ally').every(u => u.buffs.some(b => b.id === 'sw_firewall' && b.mods.some(m => m.stat === 'controlRes' && m.value >= 0.999)))
  fw.sim.applyDebuff(fwEnemy, fwAlly, 10, () => fw.sim.addBuff(fwAlly, { id: 'probe_freeze2', name: 'Freeze 2', mods: [], turns: 1, debuff: true }), 'Freeze 2')
  const blockedAfter = !fwAlly.buffs.some(b => b.id === 'probe_freeze2')

  const imm = setup({ eidolon: 0 })
  enterGod(imm.sim, imm.sw)
  const immEnemy = imm.sim.allies('enemy')[0]!
  imm.sim.applyDebuff(immEnemy, imm.sw, 10, () => imm.sim.addBuff(imm.sw, { id: 'probe_cc', name: 'Freeze', mods: [], turns: 1, debuff: true }), 'Freeze')
  const godCCImmune = imm.sw.buffs.some(b => b.id === 'sw_god_immune')
    && !imm.sw.buffs.some(b => b.id === 'probe_cc')

  // --- Enhanced Basic order: 34 hits → box → 34 → box → 32 → box → Final Hit -------
  const ord = setup({ count: 1 })
  ord.sim.rt(ord.sw).swGod = true
  ord.sim.rt(ord.sw).swEb = 1
  ord.sim.rt(ord.sw).swLoot = 0
  ord.sim.kits.get('silver_wolf_lv999')!.perform!(ord.sim, ord.sw, { kind: 'basic' }, ord.sim.rt(ord.sw))
  const seq: string[] = []
  for (const l of ord.sim.logLines) {
    if (l.includes('Top Loot Box (Imaginary Elation')) seq.push('B')
    else if (l.includes(': Final Hit')) seq.push('F')
  }
  const bounceMatches = ord.sim.logger.events.filter((e: any) => e.type === 'HIT_START' && String(e.payload?.label ?? '').startsWith('Bonus Stage: aWolf Instant'))
  // Check ordering directly from event stream instead of log split:
  const evSeq: string[] = []
  for (const e of ord.sim.logger.events as any[]) {
    if (e.type === 'DAMAGE_DEALT' && e.payload?.label === 'aWolf Instant: Final Hit') evSeq.push('F')
    else if (e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Top Loot Box') evSeq.push('B')
    else if (e.type === 'HIT_START' && String(e.payload?.label ?? '').startsWith('Bonus Stage: aWolf Instant')) evSeq.push('H')
  }
  // Collapse consecutive identical symbols; Top Loot Box hits every enemy but count=1 here.
  const collapsed: string[] = []
  for (const c of evSeq) if (collapsed[collapsed.length - 1] !== c) collapsed.push(c)
  const orderOk = collapsed.join('') === 'HBHBHBF' && bounceMatches.length === 100 && seq.filter(x => x === 'B').length === 3

  // --- Resume across wave from exact breakpoint ------------------------------------------
  const res = setup({ count: 1 })
  res.sim.rt(res.sw).swGod = true
  res.sim.rt(res.sw).swEb = 1
  res.sim.rt(res.sw).swLoot = 0
  res.sim.rt(res.sw).swResumeBounce = 34
  res.sim.rt(res.sw).swResumeBoxPending = true
  res.sim.rt(res.sw).swResumeBoxes = 0
  res.sim.rt(res.sw).swPaused = true
  res.sim.kits.get('silver_wolf_lv999')!.perform!(res.sim, res.sw, { kind: 'basic' }, res.sim.rt(res.sw))
  const resEvents = res.sim.logger.events as any[]
  const resFirst = resEvents.findIndex((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Top Loot Box')
  const resHits = resEvents.filter((e: any) => e.type === 'HIT_START' && String(e.payload?.label ?? '').startsWith('Bonus Stage: aWolf Instant')).length
  const resBoxes = res.sim.logLines.filter(l => l.includes('Top Loot Box (Imaginary Elation')).length
  const resFinal = resEvents.some((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'aWolf Instant: Final Hit')
  const resumeOk = resFirst >= 0 && resHits === 66 && resBoxes === 3 && resFinal && res.sim.rt(res.sw).swPaused === false

  // --- Toughness matches nanoka show_stance_list / 3 (10 per attack) ---------------------
  const tSkill = setup({ count: 1 })
  const tFoe = tSkill.sim.allies('enemy')[0]!
  const toughBefore = tFoe.toughness
  tSkill.sim.kits.get('silver_wolf_lv999')!.perform!(tSkill.sim, tSkill.sw, { kind: 'skill' }, tSkill.sim.rt(tSkill.sw))
  const skillTough = toughBefore - tFoe.toughness
  const tEb = setup({ count: 1 })
  const tEbFoe = tEb.sim.allies('enemy')[0]!
  const ebToughBefore = tEbFoe.toughness
  tEb.sim.rt(tEb.sw).swGod = true
  tEb.sim.rt(tEb.sw).swEb = 1
  tEb.sim.rt(tEb.sw).swLoot = 0
  tEb.sim.kits.get('silver_wolf_lv999')!.perform!(tEb.sim, tEb.sw, { kind: 'basic' }, tEb.sim.rt(tEb.sw))
  // 10 distributed across 100 bounces + 3 Top Loot Boxes x 10 = 40 total.
  const ebTough = ebToughBefore - tEbFoe.toughness

  // --- Top Loot Box fixed-chance decay: 100% -> 20% -> 4% -> 0.8% -> 0.16% --------------
  const decay = setup({ count: 1 })
  decay.sim.rt(decay.sw).swGod = true
  decay.sim.addCb(decay.sw, 20)
  decay.sim.rt(decay.sw).swLoot = 1
  decay.sim.rng = () => 0 // every roll succeeds
  decay.sim.gainSp(2) // 3 -> 5 SP
  const chances: number[] = []
  for (let i = 0; i < 5; i++) {
    decay.sim.spendSp(1)
    chances.push(Number(decay.sim.rt(decay.sw).swLoot ?? 0))
  }
  const decayOk = chances.length === 5 && [0.2, 0.04, 0.008, 0.0016, 0.00032]
    .every((want, i) => Math.abs(chances[i]! - want) < 1e-9)

  // --- Data completeness in characters.json ----------------------------------------------
  const rawChar = (CHARS as any[]).find(c => typeof c.name === 'string' && c.name.includes('Silver Wolf LV.'))
  const rawOk = !!rawChar
    && !!rawChar.skills['150610']?.desc
    && !!rawChar.skills['150612']?.desc
    && !!rawChar.skills['150618']?.desc
    && Array.isArray(rawChar.skills['150608']?.show_stance_list)
    && rawChar.exclusive_effects?.some((e: any) => e.name === 'McAwolfee 999' && /Firewall/.test(e.desc))

  return [
    raw('Top Loot Box Elation DMG is split evenly among all enemies', splitOk, `one=${oneTotal} three=${threeTotal} per=${perEnemy.join(',')}`),
    raw('Enhanced Basic triggers 3 guaranteed Top Loot Boxes even with swLoot=0', ebBoxes === 3, `boxes=${ebBoxes}`),
    raw('Enhanced Basic does not consume the Zone fixed-chance pool', ebLootUnchanged, `swLoot=${eb.sim.rt(eb.sw).swLoot}`),
    raw('Enhanced Basic Final Hit applies the every-60-MMR +15% bonus', finalBoost, `f0=${f0} f120=${f120}`),
    raw('E0 Godmode does not apply the E1 Zone +20% vulnerability', !z0vuln, `vuln=${z0vuln}`),
    raw('E1 Godmode applies the Zone +20% vulnerability', z1vuln, `vuln=${z1vuln}`),
    raw('A1 False Ending gives +50% Elation at exactly 160 SPD', at160, `spd=${eff(a1at.sw).spd}`),
    raw('A1 False Ending is inactive below 160 SPD', below160, `spd=${eff(a1below.sw).spd}`),
    raw('E6 Absolute Weakness sets Base RES to 0 (no vulnAll approximation)', e6ok, `mod=${e6buff?.mods.find(m => m.stat === 'resRed:Imaginary')?.value}`),
    raw('E6 Absolute Weakness gives -20% Type RES when Base RES is already 0', !!e6red, `mod=${e6red}`),
    raw('McAwolfee 999 grants Firewall to all allies on enemy CC', firewall, `allies=${fw.sim.allies('ally').length}`),
    raw('Firewall blocks subsequent enemy CC', blockedAfter, `blocked=${blockedAfter}`),
    raw('Godmode Player is immune to Crowd Control', godCCImmune, `immune=${godCCImmune}`),
    raw('Enhanced Basic order is set1 -> box -> set2 -> box -> set3 -> box -> Final Hit', orderOk, `seq=${collapsed.join('')} bounces=${bounceMatches.length}`),
    raw('Enhanced Basic resumes across a wave from the exact breakpoint', resumeOk, `first=${resFirst} hits=${resHits} boxes=${resBoxes} final=${resFinal}`),
    raw('Trigger Happy deals 10 Toughness', Math.abs(skillTough - 10) < 1e-6, `tough=${skillTough}`),
    raw('Enhanced Basic total Toughness is 40 (10 bounces + 3 Top Loot Boxes x10)', Math.abs(ebTough - 40) < 1e-6, `tough=${ebTough}`),
    raw('Top Loot Box fixed chance decays x0.2 on every success: 100→20→4→0.8→0.16%', decayOk, `chances=${chances.map(c => (c * 100).toPrecision(4)).join(',')}`),
    raw('characters.json has complete SW999 sub-skill text, stance and exclusive effect', rawOk, `raw=${rawOk}`),
  ]
}
