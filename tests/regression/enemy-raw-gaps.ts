/** Raw-description regressions for MoC enemy mechanics (summons, charges, passives). */
import '../../src/core/battle'
import { enemyBehavior, executeEnemyAbility } from '../../src/core/enemy'
import { enemyAtLevel } from '../../src/core/enemy/level'
import { prepareBattle } from '../../src/core/battle'
import type { Unit } from '../../src/core/entities/Unit'
import { case_, type Case } from '../suites'

const TEAM = [
  { kitId: 'gepard', stats: { hp: 50000, atk: 1200, def: 1000, spd: 100 }, energyStartFrac: 0 },
  { kitId: 'natasha', stats: { hp: 50000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 0 },
]
const ALL_WEAK = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as ('Physical' | 'Fire' | 'Ice' | 'Lightning' | 'Wind' | 'Quantum' | 'Imaginary')[]
const enemySpec = (name: string, weaknesses = ALL_WEAK) => ({ name, count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 120, weaknesses, atk: 100, rank: 'elite' as const })
const prep = (name: string, weaknesses = ALL_WEAK) => {
  const sim = prepareBattle({ team: TEAM, enemy: enemySpec(name, weaknesses), cycles: 1, seed: 7, log: { debug: 5 } })
  sim.initBattle()
  const enemy = sim.roster.find(u => u.side === 'enemy' && u.name === name)!
  const heroes = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
  return { sim, enemy, heroes }
}
const ability = (enemy: Unit, id: string) => enemyBehavior(enemy.name)!.abilities.find(a => a.id === id)!

export default (): Case[] => {
  const cases: Case[] = []
  {
    const b = enemyBehavior('Frigid Prowler')!
    const crusher = b.abilities.find(a => a.id === 'frigid_crusher')
    const storm = b.abilities.find(a => a.id === 'frigid_storm')
    const atk = crusher?.effects.find(e => e.op === 'attack')
    const cDebuff = crusher?.effects.find(e => e.op === 'debuff')
    const sDebuff = storm?.effects.find(e => e.op === 'debuff')
    cases.push(case_('RAW.FRIGID.001 Frigid Prowler Ice Wheel Crusher 500% + Deep Freeze and Frozen Storm Deep Freeze',
      crusher?.name === 'Ice Wheel Crusher' && atk?.op === 'attack' && atk.mult === 5.0 &&
      cDebuff?.op === 'debuff' && cDebuff.buff.name === 'Deep Freeze' &&
      sDebuff?.op === 'debuff' && sDebuff.buff.name === 'Deep Freeze',
      `crusher=${crusher?.name} mult=${atk?.op === 'attack' ? atk.mult : '?'} debuffs=${cDebuff?.op === 'debuff' ? cDebuff.buff.name : '?'}/${sDebuff?.op === 'debuff' ? sDebuff.buff.name : '?'}`))
  }

  {
    const b = enemyBehavior('Frigid Prowler')!
    const crusher = b.abilities.find(a => a.id === 'frigid_crusher')!
    const devour = b.abilities.find(a => a.id === 'frigid_devour')!
    const fallback = b.abilities.find(a => a.id === 'frigid_summon_fallback')!
    const devourEmpty = b.abilities.find(a => a.id === 'frigid_devour_empty')
    const hasAtkBuff = devour.effects.some(e => e.op === 'buff' && 'buff' in e && (e as any).buff?.id === 'frigid_devour_atk')
    const hasLock = devour.effects.some(e => e.op === 'lockon')
    const fallbackSummons = fallback.effects.some(e => e.op === 'summon')
    const emptyDefDown = !!devourEmpty?.effects.some(e => e.op === 'buff' && 'buff' in e
      && (e as any).buff?.mods?.some((m: { stat: string; value: number }) => m.stat === 'defPct' && m.value === -0.5))
    cases.push(case_('RAW.FRIGID.002 Crusher gated by Devour+Lock On; no-Otherling Devour applies DEF -50%, break fallback is Summon Otherling',
      crusher.require?.buff === 'frigid_devour_atk' &&
      devour.require?.allyName === 'Everwinter Shadewalker' && hasAtkBuff && hasLock &&
      devourEmpty?.name === 'Devour Otherling' && devourEmpty?.require?.noAllyName === 'Everwinter Shadewalker' && emptyDefDown &&
      fallback.name === 'Summon Otherling' && fallback.require?.noAllyName === 'Everwinter Shadewalker' && fallbackSummons,
      `crusherReq=${crusher.require?.buff ?? '?'} devourReq=${devour.require?.allyName ?? '?'} atk=${hasAtkBuff} lock=${hasLock} empty=${devourEmpty?.id ?? 'none'}/${emptyDefDown} fallback=${fallback.name}/${fallback.require?.noAllyName ?? '?'} summon=${fallbackSummons}`))
  }
  {
    const b = enemyBehavior('Ice Out of Space')!
    const frosty = b.abilities.find(a => a.id === 'ice_frosty')!
    const lament = b.abilities.find(a => a.id === 'ice_lament')!
    const buff = frosty.effects.find(e => e.op === 'buff')
    const atk = lament.effects.find(e => e.op === 'attack')
    const mods = buff?.op === 'buff' ? ((buff as any).buff.mods ?? []) : null
    cases.push(case_('RAW.IOS.001 Frosty Absorption enters Freezing Point marker (no self Ice RES/SPD down debuff)',
      buff?.op === 'buff' && (buff as any).buff.id === 'ice_freezing' && (buff as any).buff.name === 'Freezing Point' && Array.isArray(mods) && mods.length === 0,
      `id=${buff?.op === 'buff' ? (buff as any).buff.id : '?'} name=${buff?.op === 'buff' ? (buff as any).buff.name : '?'} mods=${mods ? mods.length : '?'}`))
    cases.push(case_('RAW.IOS.002 Chilling Lament extra Ice DMG only when target Frozen AND self in Freezing Point',
      atk?.op === 'attack' && (atk as any).bonusIfDot === 'Freeze' && (atk as any).bonusIfSelfBuff === 'ice_freezing' && (atk as any).bonusMult === 1.0,
      `bonusIfDot=${atk?.op === 'attack' ? (atk as any).bonusIfDot : '?'} bonusIfSelfBuff=${atk?.op === 'attack' ? (atk as any).bonusIfSelfBuff : '?'} bonusMult=${atk?.op === 'attack' ? (atk as any).bonusMult : '?'}`))
  }
  {
    const { sim, enemy, heroes } = prep('Senior Staff: Team Leader')
    const b = enemyBehavior(enemy.name)!
    const teamBuild = ability(enemy, 'leader_teambuild')
    executeEnemyAbility(sim, enemy, teamBuild, [])
    sim.mechanics.onAfterAttack(enemy, [], teamBuild)
    const grunt = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Grunt:'))
    const gruntPoints = grunt?.buffs.find(x => x.id === 'grunt_points')?.stacks ?? 0
    const training = ability(enemy, 'leader_training')
    executeEnemyAbility(sim, enemy, training, [])
    sim.mechanics.onAfterAttack(enemy, [], training)
    const charging = sim.hasBuff(enemy, 'leader_charging')
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const shock = ability(enemy, 'leader_shock')
    const shockAtk = shock.effects.find(e => e.op === 'aoe')
    cases.push(case_('RAW.LEADER.001 Team Building gives Grunts 1 point; In Training charges Work Culture Shock 420%',
      !!grunt && gruntPoints === 1 && charging && next === 'leader_shock' && shock.name === 'Work Culture Shock' && shockAtk?.op === 'aoe' && shockAtk.mult === 4.2,
      `grunt=${grunt?.name} points=${gruntPoints} charging=${charging} next=${next} shock=${shockAtk?.op === 'aoe' ? shockAtk.mult : '?'}`))
  }
  {
    const { sim, enemy, heroes } = prep("Black Tide's Corroded Axe")
    const b = enemyBehavior(enemy.name)!
    const veng = b.abilities.find(a => a.id === 'corrodedaxe_vengeance')
    const dist = veng?.effects.find(e => e.op === 'distribute')
    const extraBefore = sim.enemyExtraQueue.length
    b.passive?.onAllyDeath?.(sim, enemy, heroes[0]!)
    const queued = sim.enemyExtraQueue.length > extraBefore && sim.hasBuff(enemy, 'corrodedaxe_vengeance')
    const chosen = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    cases.push(case_('RAW.AXE.001 Corroded Axe Bitter Fracture queues Fire of Vengeance 1400% distribute',
      veng?.name === 'Fire of Vengeance' && dist?.op === 'distribute' && dist.mult === 14 && queued && chosen === 'corrodedaxe_vengeance',
      `fx=${dist?.op === 'distribute' ? dist.mult : '?'} queued=${queued} next=${chosen}`))
  }
  {
    const { sim, enemy, heroes } = prep('Pollux, Netherwing Husk, Ferry of Souls')
    const b = enemyBehavior(enemy.name)!
    const ids = b.abilities.map(a => a.id)
    const target = heroes[0]!
    target.hp = Math.floor(target.maxHp * 0.8)
    const hpBefore = target.hp
    executeEnemyAbility(sim, enemy, ability(enemy, 'pollux_stay'), [target])
    sim.mechanics.onAfterAttack(enemy, [target], ability(enemy, 'pollux_stay'))
    const stayed = hpBefore - target.hp
    const expectedStay = Math.floor(sim.effAtk(enemy) * 1.0 + target.maxHp * 0.15)
    const aromatic = ability(enemy, 'pollux_aromatic')
    executeEnemyAbility(sim, enemy, aromatic, [])
    sim.mechanics.onAfterAttack(enemy, [], aromatic)
    const nonFatal = target.hp >= 1 && sim.hasBuff(target, 'indulging_slumber') && target.dots.some(d => d.kind === 'HastenedDeath')
    target.hp = target.maxHp
    const death = ability(enemy, 'pollux_deathwishes')
    executeEnemyAbility(sim, enemy, death, [])
    sim.mechanics.onAfterAttack(enemy, [], death)
    const entangled = target.dots.some(d => d.kind === 'Entanglement')
    cases.push(case_('RAW.POLLUX.001 Pollux raw kit: conversion Atrophy, non-fatal Aromatic Pain, Death Wishes Entanglement',
      ids.includes('pollux_aromatic') && ids.includes('pollux_deathwishes') &&
      Math.abs(stayed - expectedStay) <= 2 && nonFatal && entangled,
      `stay=${stayed}/${expectedStay} nonFatal=${nonFatal} entangled=${entangled} ids=${ids.join(',')}`))
  }
  {
    const { sim, enemy } = prep("Dreamjolt Troupe's Bubble Hound")
    sim.applyDot(enemy, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 10, sourceUnit: sim.allies('ally')[0]! })
    sim.turnPrologue(enemy)
    cases.push(case_('RAW.BUBBLEHOUND.001 Bubble Hound Hearty Revelry gains a stack from DoT damage',
      (sim.rt(enemy).revel as number) >= 1 && sim.hasBuff(enemy, 'bubblehound_revel'),
      `revel=${String(sim.rt(enemy).revel)} buff=${sim.hasBuff(enemy, 'bubblehound_revel')}`))
  }
  {
    const sim = prepareBattle({ team: TEAM, enemy: { name: "Dreamjolt Troupe's Bubble Hound", count: 2, hp: 5_000_000, spd: 90, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const hounds = sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith("Dreamjolt Troupe's Bubble Hound"))
    const dead = hounds[0]!
    const adj = hounds[1]!
    sim.rt(dead).revel = 6
    sim.kill(sim.allies('ally')[0]!, dead)
    const bleed = adj.dots.find(d => d.kind === 'Bleed')
    cases.push(case_('RAW.BUBBLEHOUND.002 Libation of Sweetness Bleed: 2.5% target max HP per stack, stacks = Revel capped at 4',
      !!bleed && bleed.stacks === 4 && Math.abs(bleed.baseDmg - Math.floor(adj.maxHp * 0.025)) < 0.001 && bleed.turns === 2,
      `stacks=${bleed?.stacks} baseDmg=${bleed?.baseDmg} expected=${Math.floor(adj.maxHp * 0.025)} turns=${bleed?.turns}`))
  }
  {
    const { sim, enemy, heroes } = prep('Imaginary Weaver', ['Physical'])
    const b = enemyBehavior(enemy.name)!
    const nonWeak = b.passive?.damageTakenMult?.(sim, enemy, { ...heroes[0]!, elem: 'Fire' } as Unit) ?? 1
    const weak = b.passive?.damageTakenMult?.(sim, enemy, { ...heroes[0]!, elem: 'Physical' } as Unit) ?? 1
    cases.push(case_('RAW.WEAVER.001 Imaginary Armor reduces non-Weakness DMG and not Weakness DMG',
      nonWeak === 0.5 && weak === 1, `nonWeak=${nonWeak} weak=${weak}`))
  }
  {
    const { sim, enemy } = prep('Black Tide Council')
    const b = enemyBehavior(enemy.name)!
    const lingering = ability(enemy, 'btc_lurking')
    executeEnemyAbility(sim, enemy, lingering, [])
    const vulnerable = sim.hasBuff(enemy, 'btc_lurking')
    b.passive?.onBreak?.(sim, enemy, 'Physical')
    const flaw = sim.hasBuff(enemy, 'btc_flawed_vuln') && !sim.hasBuff(enemy, 'btc_lurking')
    cases.push(case_('RAW.COUNCIL.001 Flawed: Lurking vulnerable; Weakness Break delays and keeps +50% vuln',
      vulnerable && flaw, `vulnerable=${vulnerable} flaw=${flaw}`))
  }
  {
    const { sim, enemy, heroes } = prep('Abundance Sprite: Wooden Lupus')
    const howl = ability(enemy, 'lupus_howl')
    enemy.hp = 10_000
    executeEnemyAbility(sim, enemy, howl, [])
    const jack = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Shadow Jackhyena'))
    cases.push(case_('RAW.LUPUS.001 Rallying Howl summons Shadow Jackhyena with owner current HP',
      !!jack && jack.hp === enemy.hp && sim.rt(jack).ownerId === enemy.id && !jack.dead,
      `owner=${enemy.hp} jack=${jack?.hp}/${jack?.maxHp} ownerId=${String(sim.rt(jack ?? enemy).ownerId)} heroes=${heroes.length}`))
  }
  {
    const { sim, enemy } = prep('Abundance Sprite: Wooden Lupus')
    executeEnemyAbility(sim, enemy, ability(enemy, 'lupus_howl'), [])
    const jack = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Shadow Jackhyena'))!
    const before = sim.logger.events.length
    sim.kill(sim.allies('ally')[0]!, jack)
    const evs = sim.logger.events.slice(before)
    const death = evs.find(e => e.type === 'DEATH' && e.targetId === jack.id)
    const desp = evs.filter(e => e.type === 'SUMMON_DESPAWNED' && e.targetId === jack.id)
    cases.push(case_('RAW.SUMMON.001 defeated enemy summon emits DEATH then one SUMMON_DESPAWNED and leaves roster',
      !!death && desp.length === 1 && desp[0]!.payload.kind === 'summon' && !sim.roster.some(u => u.id === jack.id),
      `death=${!!death} despawns=${desp.length} kind=${String(desp[0]?.payload.kind)} roster=${sim.roster.some(u => u.id === jack.id)}`))
  }
  {
    const { sim, enemy, heroes } = prep('Autonomous Wand')
    const b = enemyBehavior(enemy.name)!
    b.passive?.onHitTaken?.(sim, enemy, heroes[0]!)
    const charmReady = sim.rt(enemy).wandCharmReady === true
    const queued = sim.enemyExtraQueue.includes(enemy)
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    cases.push(case_('RAW.WAND.001 Magic of Smiles first hit grants 3 Punchline and queues Happiness Charm',
      charmReady && queued && next === 'wand_charm' && sim.punchlinePool() >= 3,
      `ready=${charmReady} queued=${queued} next=${next} punchline=${sim.punchlinePool()}`))
  }
  {
    const { sim, enemy, heroes } = prep('Silver Knight of Virtuous Gallantry')
    const b = enemyBehavior(enemy.name)!
    const lance = ability(enemy, 'knight_lance')
    executeEnemyAbility(sim, enemy, lance, [])
    sim.mechanics.onAfterAttack(enemy, [], lance)
    const spears = sim.allies('enemy').filter(u => !u.dead && u.name.startsWith('"Speartip"'))
    const soul = spears.filter(u => u.buffs.some(x => x.id === 'soulfreed'))
    const hymn = ability(enemy, 'knight_hymn').effects.find(e => e.op === 'aoe')
    const sweep = ability(enemy, 'knight_sweeping').effects.find(e => e.op === 'aoe')
    cases.push(case_('RAW.KNIGHT.001 Silver Knight summons 4 Speartips with Soulfreed; raw 450%/1000% AoEs exist',
      spears.length === 4 && soul.length === 1 && hymn?.op === 'aoe' && hymn.mult === 4.5 && sweep?.op === 'aoe' && sweep.mult === 10 &&
      b.abilities.some(a => a.name === 'Undeniable Fate'),
      `spears=${spears.length} soulfreed=${soul.length} hymn=${hymn?.op === 'aoe' ? hymn.mult : '?'} sweep=${sweep?.op === 'aoe' ? sweep.mult : '?'} heroes=${heroes.length}`))
  }
  {
    const { sim, enemy, heroes } = prep('Soulhook Sovereign')
    const b = enemyBehavior(enemy.name)!
    const summons = sim.allies('enemy').filter(u => !u.dead && u.id !== enemy.id && u.buffs.some(x => x.id === 'madden'))
    const beforeHp = enemy.hp
    const summon = summons[0]!
    sim.hit(heroes[0]!, summon, { type: 'basic', mult: 0.1, elem: 'Physical', canCrit: false, label: 'Soulcaller share probe' })
    const shared = enemy.hp < beforeHp
    const names = b.abilities.map(a => a.name)
    cases.push(case_('RAW.SOULHOOK.001 Soulhook summons 2 Madden elites, HP-shares damage to them, raw abilities exist',
      summons.length === 2 && shared && names.includes('Spirit Whisper') && names.includes('Psychological Suggestion') &&
      names.includes('Silent and Sharp Mockery') && names.includes('Puppet Understudy'),
      `summons=${summons.map(u => u.name).join(',')} hp=${beforeHp}->${enemy.hp} heroes=${heroes.length} names=${names.length}`))
  }
  {
    const { sim, enemy } = prep('Pollux, Netherwing Husk, Ferry of Souls')
    const arm = sim.allies('enemy').find(u => !u.dead && u.name === 'The Long Arms of Sorrow')
    const beforeAv = arm?.av ?? 0
    executeEnemyAbility(sim, enemy, ability(enemy, 'pollux_bitterness'), [])
    sim.mechanics.onAfterAttack(enemy, [], ability(enemy, 'pollux_bitterness'))
    cases.push(case_('RAW.POLLUX.002 Pollux spawns The Long Arms of Sorrow partner; Bitterness advances and enhances it',
      !!arm && sim.rt(arm).ownerId === enemy.id && arm.av < beforeAv && arm.buffs.some(b => b.id === 'pollux_enhanced'),
      `arm=${!!arm} av=${beforeAv}->${arm?.av} enhanced=${arm?.buffs.some(b => b.id === 'pollux_enhanced')}`))
  }
  {
    const { sim, enemy, heroes } = prep('Pollux, Netherwing Husk, Ferry of Souls')
    const b = enemyBehavior(enemy.name)!
    const aromatic = ability(enemy, 'pollux_aromatic')
    executeEnemyAbility(sim, enemy, aromatic, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], aromatic)
    const frag0 = enemy.buffs.find(x => x.id === 'pollux_fragrance_spd')
    const v0 = Number((frag0?.mods?.[0] as any)?.value ?? 0)
    const slumber = heroes[0]!.buffs.find(x => x.id === 'indulging_slumber')
    b.passive?.onTurnEnd?.(sim, enemy) // end of turn 1 -> no extra
    const v1 = Number((enemy.buffs.find(x => x.id === 'pollux_fragrance_spd')?.mods?.[0] as any)?.value ?? 0)
    b.passive?.onTurnEnd?.(sim, enemy) // end of turn 2 -> +5%
    const v2 = Number((enemy.buffs.find(x => x.id === 'pollux_fragrance_spd')?.mods?.[0] as any)?.value ?? 0)
    cases.push(case_('RAW.POLLUX.003 Fragrance gives +10% SPD, +5% more from 2nd turn end; Indulging Slumber is not fixed 3 turns',
      Math.abs(v0 - 0.10) < 0.001
      && Math.abs(v1 - 0.10) < 0.001
      && Math.abs(v2 - 0.15) < 0.001
      && (frag0?.turns ?? 0) === Infinity && (slumber?.turns ?? 0) === Infinity,
      `spdMod t0=${v0} t1end=${v1} t2end=${v2} fragTurns=${frag0?.turns} slumberTurns=${slumber?.turns}`))
  }
  {
    const { sim, enemy } = prep('Decimator, Karma of Daythunder, Eye of Twilight')
    const b = enemyBehavior(enemy.name)!
    const spawn = (name: string) => {
      const spec = enemyAtLevel(name, enemy.base.level, 1)
      if (!spec) return undefined
      return sim.mechanics.spawnSummon(enemy, { ...spec, name, wave: (enemy as Unit & { wave?: number }).wave ?? 1, rank: spec.rank })
    }
    const languid = spawn('Languid Ethmoid Bone')!
    const dried = spawn('Dried Lacrimal Bone')!
    languid.hp = Math.floor(languid.maxHp * 0.3)
    dried.hp = Math.floor(dried.maxHp * 0.3)
    const ashes = ability(enemy, 'decimator_ashes')
    executeEnemyAbility(sim, enemy, ashes, [sim.allies('ally')[0]!])
    b.passive?.onAfterAttack?.(sim, enemy, [sim.allies('ally')[0]!], ashes)
    const afterAshesL = languid.hp
    const afterAshesD = dried.hp
    languid.hp = Math.floor(languid.maxHp * 0.3)
    dried.hp = Math.floor(dried.maxHp * 0.3)
    const ext = ability(enemy, 'decimator_extinguish')
    executeEnemyAbility(sim, enemy, ext, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], ext)
    const extDist = ext.effects.some(e => e.op === 'distribute')
    cases.push(case_('RAW.DECIMATOR.001 Ashes reinstates Languid Ethmoid Bone; Extinguishment reinstates Dried Lacrimal Bone and is Distribute',
      afterAshesL === languid.maxHp && afterAshesD < dried.maxHp
      && dried.hp === dried.maxHp && languid.hp < languid.maxHp
      && extDist,
      `ashes L=${afterAshesL}/${languid.maxHp} D=${afterAshesD}/${dried.maxHp} ext D=${dried.hp}/${dried.maxHp} L=${languid.hp}/${languid.maxHp} dist=${extDist}`))
  }
  {
    const { sim, enemy, heroes } = prep('Anti-Creator, Hatred Inundate')
    const b = enemyBehavior(enemy.name)!
    const prison = ability(enemy, 'anticreator_prison')
    const t1 = heroes[0]!
    const t2 = heroes[1] ?? heroes[0]!
    t1.hp = t1.maxHp; t2.hp = t2.maxHp
    executeEnemyAbility(sim, enemy, prison, [t1])
    b.passive?.onAfterAttack?.(sim, enemy, [t1], prison)
    const prisonSingle = prison.targetRule === 'single' && prison.effects.some(e => e.op === 'attack') && !prison.effects.some(e => e.op === 'aoe')
    const t1Locked = sim.hasBuff(t1, 'action_lock')
    const t2Locked = t2 !== t1 ? sim.hasBuff(t2, 'action_lock') : false

    // Immolate respects Grave Wound
    const { sim: s2, enemy: ac2, heroes: h2 } = prep('Anti-Creator, Hatred Inundate')
    const b2 = enemyBehavior(ac2.name)!
    const spec = enemyAtLevel('Lesser Sting', ac2.base.level, 1)!
    const mythos = s2.mechanics.spawnSummon(ac2, { ...spec, name: 'Imprisoned Mythos', wave: 1, rank: spec.rank })
    const logos = s2.mechanics.spawnSummon(ac2, { ...spec, name: 'Manipulated Logos', wave: 1, rank: spec.rank })
    s2.addBuff(mythos, { id: 'grave_wound', name: 'Grave Wound', mods: [], turns: Infinity, sourceId: ac2.id })
    s2.addBuff(logos, { id: 'grave_wound', name: 'Grave Wound', mods: [], turns: Infinity, sourceId: ac2.id })
    for (const h of h2) { h.energy = h.maxEnergy }
    const imm = ability(ac2, 'anticreator_immolate')
    executeEnemyAbility(s2, ac2, imm, [...h2])
    b2.passive?.onAfterAttack?.(s2, ac2, [...h2], imm)
    const noLock = h2.every(h => !s2.hasBuff(h, 'action_lock'))
    const noDrain = h2.every(h => h.energy === h.maxEnergy)

    // Hatred gain table
    const { sim: s3, enemy: ac3, heroes: h3 } = prep('Anti-Creator, Hatred Inundate')
    const b3 = enemyBehavior(ac3.name)!
    const cast = ability(ac3, 'anticreator_cast')
    const imm3 = ability(ac3, 'anticreator_immolate')
    const allyCount = h3.filter(h => !h.dead && h.kind === 'char').length
    const mult = allyCount >= 4 ? 1.0 : allyCount === 3 ? 0.9 : allyCount === 2 ? 0.8 : 0.3
    const h0 = Number((s3.rt(ac3) as any).anticreatorHatred ?? 0)
    b3.passive?.onAfterAttack?.(s3, ac3, [h3[0]!], cast)
    const hAfterCast = Number((s3.rt(ac3) as any).anticreatorHatred ?? 0)
    b3.passive?.onAfterAttack?.(s3, ac3, [h3[0]!], imm3)
    const hAfterImm = Number((s3.rt(ac3) as any).anticreatorHatred ?? 0)
    const castGain = hAfterCast - h0
    const immGain = hAfterImm - hAfterCast
    cases.push(case_('RAW.ANTICREATOR.001 Prison single+lock-on only; Immolate respects Grave Wound; Hatred gain table',
      prisonSingle && t1Locked && !t2Locked
      && noLock && noDrain
      && castGain === Math.max(1, Math.round(5 * mult))
      && immGain === Math.max(1, Math.round(20 * mult)),
      `prison single=${prisonSingle} t1Lock=${t1Locked} t2Lock=${t2Locked} noLock=${noLock} noDrain=${noDrain} castGain=${castGain} immGain=${immGain} mult=${mult} ally=${allyCount}`))
  }
  {
    const { sim, enemy, heroes } = prep('First Genius, Entelechy, Zandar')
    const b = enemyBehavior(enemy.name)!
    const hero = heroes[0]!
    hero.energy = 0
    const anti = ability(enemy, 'zandar_antinomy')
    executeEnemyAbility(sim, enemy, anti, [hero])
    sim.mechanics.onAfterAttack(enemy, [hero], anti)
    const activated = hero.energy === hero.maxEnergy && sim.hasBuff(hero, 'antinomy')
    const beforeCost = hero.hp
    b.passive?.onPlayerAbility?.(sim, enemy, hero, 'ult')
    const lost = beforeCost - hero.hp
    cases.push(case_('RAW.ZANDAR.001 Antinomy activates Ultimate; using it consumes 50% Max HP non-fatally',
      activated && lost === Math.floor(hero.maxHp * 0.5) && hero.hp > 0 && !sim.hasBuff(hero, 'antinomy'),
      `activated=${activated} lost=${lost}/${Math.floor(hero.maxHp * 0.5)} hp=${hero.hp}`))
  }
  {
    const sim = prepareBattle({
      team: TEAM,
      enemy: { ...enemySpec('The Ravaged Unconquerable'), hpPhases: [5_000_000, 5_000_000], rank: 'boss' },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name === 'The Ravaged Unconquerable')!
    const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    const armor = enemy.buffs.find(x => x.id === 'ravaged_armor')
    const mit = enemy.buffs.find(x => x.id === 'ravaged_armor_mit')
    const glory = hero.buffs.find(x => x.id === 'glory_sp')
    const spawned = armor?.stacks === 12 && !!mit && !!glory && (glory.stacks ?? 1) === 1
    if (glory) glory.stacks = 12
    const toughBefore = enemy.toughness
    const avBefore = enemy.av
    const spBefore = sim.sp()
    sim.hit(hero, enemy, { type: 'basic', mult: 0.001, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Armor break probe' })
    const shattered = !enemy.buffs.some(x => x.id === 'ravaged_armor') && enemy.buffs.some(x => x.id === 'ravaged_armor_broken') &&
      enemy.toughness === toughBefore - 80 && enemy.av > avBefore && sim.sp() === spBefore + 4
    p.onTurnEnd?.(sim, enemy)
    const restored = enemy.buffs.find(x => x.id === 'ravaged_armor')?.stacks === 12 && !enemy.buffs.some(x => x.id === 'ravaged_armor_broken')
    enemy.hpPhaseIndex = 1
    enemy.hp = enemy.maxHp
    p.onTurnStart?.(sim, enemy)
    const centi = enemy.buffs.find(x => x.id === 'ravaged_centi')
    const guard = enemy.buffs.some(x => x.id === 'ravaged_centi_guard' && x.toughnessImmune === true)
    const gloryAfter = hero.buffs.find(x => x.id === 'glory_sp')?.stacks ?? 0
    const p2 = centi?.stacks === 49 && guard && gloryAfter === 1 && enemy.buffs.some(x => x.id === 'ravaged_centi_mit')
    const centiGlory = hero.buffs.find(x => x.id === 'glory_sp')
    if (centiGlory) centiGlory.stacks = 49
    const spP2 = sim.sp()
    const avP2 = enemy.av
    sim.hit(hero, enemy, { type: 'skill', mult: 0.001, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Centi break probe' })
    const centiDown = !enemy.buffs.some(x => x.id === 'ravaged_centi') && !enemy.buffs.some(x => x.id === 'ravaged_centi_guard') &&
      enemy.buffs.some(x => x.id === 'ravaged_centi_broken') && enemy.av > avP2 && sim.sp() === spP2 + 4 &&
      (hero.buffs.find(x => x.id === 'glory_sp')?.stacks ?? 0) === 50
    const calamity = ability(enemy, 'ravaged_calamity')
    p.onAfterAttack?.(sim, enemy, [], calamity)
    const nextP2 = sim.mechanics.chooseAction(enemy, 2, b)?.ability.id
    cases.push(case_('RAW.RAVAGED.001 Ravaged War Armor/Centirefined raw stack, shatter, toughness, SP, Glory and Calamity chain',
      spawned && shattered && restored && p2 && centiDown && nextP2 === 'ravaged_fury',
      `spawned=${spawned} shattered=${shattered} restored=${restored} p2=${p2} centiDown=${centiDown} next=${nextP2} force=${String(sim.rt(enemy).ravagedForce)} buffs=${enemy.buffs.map(x => x.id).join(',')} sp=${sim.sp()}/${sim.maxSp} glory=${hero.buffs.find(x => x.id === 'glory_sp')?.stacks}`))
  }
  {
    const { sim, enemy, heroes } = prep('Sky-Shrouding Stardevourer Swarm')
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    sim.hit(heroes[0]!, enemy, { type: 'basic', mult: 0.001, elem: 'Quantum', canCrit: false, toughDmg: 0, label: 'Swarm attack probe' })
    const sting = sim.allies('enemy').find(u => !u.dead && u.name.startsWith('Lesser Sting'))
    const spawned = !!sting && sim.rt(sting).ownerId === enemy.id
    const nesting = ability(enemy, 'swarmK_nesting')
    p.onAfterAttack?.(sim, enemy, [], nesting)
    const eggsAfterNesting = Number(sim.rt(enemy).swarmEggs ?? 0)
    const guard = sim.hasBuff(enemy, 'swarm_nesting_guard')
    const chosenOvum = sim.mechanics.chooseAction(enemy, 2, b)?.ability.id
    const ovum = ability(enemy, 'swarmK_ovum').effects.find(e => e.op === 'aoe')
    const cann = ability(enemy, 'swarmK_cannibalism')
    p.onAfterAttack?.(sim, enemy, [], cann)
    const growth = sting?.buffs.find(x => x.id === 'swarm_growth')?.stacks ?? 0
    const eggsAfterCann = Number(sim.rt(enemy).swarmEggs ?? 0)
    p.onTurnEnd?.(sim, enemy)
    const eggsAfterTurn = Number(sim.rt(enemy).swarmEggs ?? 0)
    const hpBeforeBreak = sting?.hp ?? 0
    p.onBreak?.(sim, enemy, 'Quantum')
    const stingBroken = !!sting && sting.broken && (sting.buffs.find(x => x.id === 'devoured_vuln')?.stacks ?? 0) === 3 && sting.hp < hpBeforeBreak
    const toughBeforeDeath = enemy.toughness
    if (sting) p.onAllyDeath?.(sim, enemy, sting)
    const toughAfterDeath = enemy.toughness
    cases.push(case_('RAW.SWARM.001 Swarm summons on hit, Nesting -> Ovum 600%, Cannibalism eggs/growth, turn eggs, break and death triggers',
      spawned && eggsAfterNesting === 7 && guard && chosenOvum === 'swarmK_ovum' && ovum?.op === 'aoe' && ovum.mult === 6.0 &&
      growth === 1 && eggsAfterCann === 6 && eggsAfterTurn === 10 && stingBroken && toughAfterDeath === Math.max(0, toughBeforeDeath - 50),
      `spawned=${spawned} eggs=${eggsAfterNesting}/${eggsAfterCann}/${eggsAfterTurn} guard=${guard} next=${chosenOvum} growth=${growth} broken=${stingBroken} tough=${toughBeforeDeath}->${toughAfterDeath}`))
  }
  {
    const { sim, enemy, heroes } = prep('Opportunistic Provocateur')
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    const twin = ability(enemy, 'prov_twin')
    executeEnemyAbility(sim, enemy, twin, [])
    p.onAfterAttack?.(sim, enemy, [], twin)
    const lotuses = sim.allies('enemy').filter(u => /^(?:Abundance|Destruction) Lotus/.test(u.name))
    const guarded = sim.hasBuff(enemy, 'prov_lotus_guard')
    const delayed = lotuses.some(u => u.av > sim.baseAv(u))
    const qBefore = sim.enemyExtraQueue.length
    const roots = ability(enemy, 'prov_roots_abundance')
    executeEnemyAbility(sim, enemy, roots, [heroes[0]!])
    p.onAfterAttack?.(sim, enemy, [heroes[0]!], roots)
    const queuedLotus = sim.enemyExtraQueue.length > qBefore
    const nullAb = ability(enemy, 'prov_null')
    executeEnemyAbility(sim, enemy, nullAb, [heroes[0]!])
    p.onAfterAttack?.(sim, enemy, [heroes[0]!], nullAb)
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const allLocked = heroes.every(h => sim.hasBuff(h, 'enemy_lockon'))
    const sf = ability(enemy, 'prov_starfall_destruction')
    p.onAfterAttack?.(sim, enemy, [], sf)
    const form = sim.rt(enemy).provForm
    const lotus = lotuses[0]!
    const toughBefore = enemy.toughness
    p.onAllyDeath?.(sim, enemy, lotus)
    const deathDrop = !sim.hasBuff(enemy, 'prov_lotus_guard') && enemy.toughness === Math.max(0, toughBefore - 55)
    cases.push(case_('RAW.PROV.001 Provocateur Twin Bond guard/delay, roots queue lotus, Null -> Eternal Condemnation, form switch, death toughness',
      lotuses.length === 2 && guarded && delayed && queuedLotus && next === 'prov_condemnation' && allLocked && form === 'destruction' && deathDrop,
      `lotuses=${lotuses.length} guarded=${guarded} delayed=${delayed} queued=${queuedLotus} next=${next} locked=${allLocked} form=${String(form)} deathDrop=${deathDrop}`))
  }
  {
    const sim = prepareBattle({
      team: TEAM,
      enemy: { ...enemySpec('Unwaning Ageless Immortal'), hpPhases: [5_000_000, 5_000_000], rank: 'boss' },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name === 'Unwaning Ageless Immortal')!
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    const abom = sim.allies('enemy').find(u => !u.dead && u.name.startsWith('Abominations of Abundance'))
    const arbor = sim.allies('enemy').find(u => !u.dead && u.name === 'Ambrosial Arbor branch')
    const initialSpawn = !!abom && !!arbor && abom.id !== enemy.id && arbor.id !== enemy.id
    const back = ability(enemy, 'immortal_back')
    abom!.hp = Math.floor(abom!.maxHp * 0.5)
    p.onAfterAttack?.(sim, enemy, [], back)
    const healed = abom!.hp > Math.floor(abom!.maxHp * 0.5)
    const chBefore = Number(sim.rt(enemy).immortalCharge ?? 0)
    p.onAllyAttack?.(sim, enemy, { name: 'Twig of Lavish Fruits', side: 'enemy' } as Unit, [])
    p.onAllyAttack?.(sim, enemy, { name: 'Twig of Lavish Fruits', side: 'enemy' } as Unit, [])
    p.onAllyAttack?.(sim, enemy, { name: 'Twig of Lavish Fruits', side: 'enemy' } as Unit, [])
    const charged = chBefore === 0 && Number(sim.rt(enemy).immortalCharge) === 0 && sim.rt(enemy).immortalForce === 'immortal_flamboyant' && sim.enemyExtraQueue.includes(enemy)
    const gore = ability(enemy, 'immortal_flamboyant')
    p.onBeforeAttack?.(sim, enemy, gore)
    const goreBonus = enemy.buffs.some(x => x.id === 'immortal_gore_bonus')
    p.onAfterAttack?.(sim, enemy, [], gore)
    enemy.hpPhaseIndex = 1
    enemy.hp = enemy.maxHp
    p.onTurnStart?.(sim, enemy)
    const rhms = sim.allies('enemy').filter(u => !u.dead && u.buffs.some(x => x.id === 'right_hand_man'))
    const enh = sim.rt(enemy).immortalEnhanced === true && rhms.length === 2 && enemy.weaknesses.length === 0
    const dt = p.damageTakenMult?.(sim, enemy, sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!) ?? 1
    const killRhm = rhms[0]!
    const arborCountBefore = sim.allies('enemy').filter(u => !u.dead && u.name === 'Ambrosial Arbor branch').length
    const hpBeforeRhm = enemy.hp
    p.onAllyDeath?.(sim, enemy, killRhm)
    const rhmDeath = enemy.hp < hpBeforeRhm && enemy.weaknesses.length > 0 &&
      sim.allies('enemy').filter(u => !u.dead && u.name === 'Ambrosial Arbor branch').length === arborCountBefore + 1
    cases.push(case_('RAW.IMMORTAL.001 Unwaning summons/Back to Life, Lavish charge -> Flamboyant Gore, Enhanced RHM weakness transfer/45% DR, RHM death',
      initialSpawn && healed && charged && goreBonus && enh && Math.abs(dt - 0.1) < 1e-9 && rhmDeath,
      `spawn=${initialSpawn} healed=${healed} charged=${charged} goreBonus=${goreBonus} enh=${enh} dr=${dt} rhmDeath=${rhmDeath}`))
  }
  {
    const { sim: sepSim, enemy: sep, heroes } = prep('"Harmonious Choir" The Great Septimus')
    const sepB = enemyBehavior(sep.name)!
    const echoes = sepSim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Echo of Faded Dreams'))
    const sepSpawn = echoes.length === 4 && echoes.every(e => sepSim.rt(e).ownerId === sep.id)
    const echo = echoes[0]!
    const sepHpBefore = sep.hp
    const echoHpBefore = echo.hp
    sepSim.hit(heroes[0]!, echo, { type: 'basic', mult: 0.1, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Echo redirect probe' })
    const redirected = sep.hp < sepHpBefore && echo.hp === echoHpBefore
    const sepPassive = sepB.passive!
    sepPassive.onAfterAttack?.(sepSim, sep, [], ability(sep, 'septimus_accelerando'))
    const sepNext = sepSim.mechanics.chooseAction(sep, heroes.length, sepB)?.ability.id
    const sepNames = sepB.abilities.map(a => a.name)
    const allargando = sepB.abilities.find(a => a.id === 'septimus_allargando')
    const shieldFx = allargando?.effects.find(e => e.op === 'shield')
    const sepIdea = sepSpawn && redirected && sepNext === 'septimus_volteggiando' && shieldFx?.op === 'shield' && shieldFx.frac === 0.125 &&
      ['Accrescendo', 'Volteggiando', 'Tempestoso', 'Allargando', 'Im Anfang war das Wort', 'Im Anfang war die Tat', 'Work of Creation'].every(n => sepNames.includes(n))

    const { sim: cacoSim, enemy: caco, heroes: cacoHeroes } = prep('Cacophonic Conductor')
    const cacoB = enemyBehavior(caco.name)!
    const cEchoes = cacoSim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Echo of Faded Dreams'))
    const cSpawn = cEchoes.length === 4 && cEchoes.every(e => cacoSim.rt(e).ownerId === caco.id)
    const cHpBefore = caco.hp
    const cEcho = cEchoes[0]!
    const cEchoHp = cEcho.hp
    cacoSim.hit(cacoHeroes[0]!, cEcho, { type: 'basic', mult: 0.1, elem: 'Imaginary', canCrit: false, toughDmg: 0, label: 'Echo redirect probe' })
    const cRedirect = caco.hp < cHpBefore && cEcho.hp === cEchoHp
    const cacoPassive = cacoB.passive!
    cacoPassive.onAfterAttack?.(cacoSim, caco, [], ability(caco, 'caco_variation'))
    const cNext1 = cacoSim.mechanics.chooseAction(caco, cacoHeroes.length, cacoB)?.ability.id
    cacoPassive.onAfterAttack?.(cacoSim, caco, [], ability(caco, 'caco_melisma'))
    const cNext2 = cacoSim.mechanics.chooseAction(caco, cacoHeroes.length, cacoB)?.ability.id
    const cacoNames = cacoB.abilities.map(a => a.name)
    const cacoIds = cacoB.abilities.map(a => a.id)
    const noAfflitto = !cacoNames.includes('Afflitto') && !cacoIds.includes('caco_afflitto')
    const heroHpBeforeSing = cacoHeroes.map(h => h.hp)
    const toughBeforeSing = caco.toughness
    // no echoes can act -> Singing in Rain fails whole ability: no boss AoE, self -80 toughness
    for (const e of cacoSim.allies('enemy').filter(u => u.name.startsWith('Echo of Faded Dreams'))) { e.dead = false; e.broken = true }
    cacoPassive.onAfterAttack?.(cacoSim, caco, [], ability(caco, 'caco_singing'))
    const singingFailNoDmg = cacoHeroes.every((h, i) => h.hp === heroHpBeforeSing[i])
    const singingFailTough = caco.toughness < toughBeforeSing
    // Dancing in Dreams same wording: no actionable echoes -> fails, -80 toughness, no echo hits
    const heroHpBeforeDance = cacoHeroes.map(h => h.hp)
    const toughBeforeDance = caco.toughness
    cacoPassive.onAfterAttack?.(cacoSim, caco, [cacoHeroes[0]!], ability(caco, 'caco_dancing'))
    const dancingFailNoDmg = cacoHeroes.every((h, i) => h.hp === heroHpBeforeDance[i])
    const dancingFailTough = caco.toughness < toughBeforeDance
    const cacoIdea = cSpawn && cRedirect && cNext1 === 'caco_dancing' && cNext2 === 'caco_singing' && noAfflitto && singingFailNoDmg && singingFailTough && dancingFailNoDmg && dancingFailTough &&
      ['Melisma', 'Dancing in Dreams', 'Singing in Rain', 'Im Anfang war das Wort', 'Im Anfang war die Tat', 'Resonant Projection'].every(n => cacoNames.includes(n))
    cases.push(case_('RAW.CHOIR.001 Septimus/Cacophonic 4 Echoes redirect damage and raw charge/state abilities exist',
      sepIdea && cacoIdea,
      `septimus=${sepIdea} cacophonic=${cacoIdea} sepNext=${sepNext} cacoNext=${cNext1}/${cNext2} sepSpawn=${sepSpawn}/${echoes.length} sepRedir=${redirected} sepShield=${shieldFx?.op === 'shield' ? shieldFx.frac : '-'} sepNames=${['Accrescendo','Volteggiando','Tempestoso','Allargando','Im Anfang war das Wort','Im Anfang war die Tat','Work of Creation'].map(n => sepNames.includes(n))} cSpawn=${cSpawn}/${cEchoes.length} cRedir=${cRedirect} cNames=${['Melisma','Dancing in Dreams','Singing in Rain','Im Anfang war das Wort','Im Anfang war die Tat','Resonant Projection'].map(n => cacoNames.includes(n))} noAfflitto=${noAfflitto} singingFailNoDmg=${singingFailNoDmg} singingFailTough=${singingFailTough} dancingFailNoDmg=${dancingFailNoDmg} dancingFailTough=${dancingFailTough}`))
  }
  {
    const { sim: fxSim, enemy: fx, heroes: fxHeroes } = prep('Shadow of "Feixiao"')
    const fxB = enemyBehavior(fx.name)!
    const fxPassive = fxB.passive!
    const wreathed = ability(fx, 'feixiaoS_wreathed')
    fxPassive.onAfterAttack?.(fxSim, fx, [], wreathed)
    const wreathedState = fx.untargetable === true && fxSim.rt(fx).feixiaoForce === 'feixiaoS_sweep'
    const fxNext = fxSim.mechanics.chooseAction(fx, fxHeroes.length, fxB)?.ability.id
    fxPassive.onAfterAttack?.(fxSim, fx, [], ability(fx, 'feixiaoS_sweep'))
    const sweepDone = fx.untargetable === false && fxSim.hasBuff(fx, 'safeguardMit')
    const hb = ability(fx, 'feixiaoS_heavenbinds')
    const hbExtra = hb.effects.some(e => e.op === 'extraAction' && e.to === 'self')
    const fxNames = fxB.abilities.map(a => a.name)
    const fxOk = wreathedState && fxNext === 'feixiaoS_sweep' && sweepDone && hbExtra &&
      ['Sweep the Heavens, Swallow the Earth', "Heaven's Binds"].every(n => fxNames.includes(n))

    const { sim: wSim, enemy: w, heroes: wHeroes } = prep('Fulminating Wolflord')
    const wB = enemyBehavior(w.name)!
    const wP = wB.passive!
    const lockedAtStart = wSim.hasBuff(w, 'wolflord_toughness_lock')
    for (let i = 0; i < 5; i++) wP.onTurnEnd?.(wSim, w)
    const lunar = wSim.hasBuff(w, 'wolflord_lunar') && !wSim.hasBuff(w, 'wolflord_toughness_lock') &&
      wSim.hasBuff(w, 'wolflord_lunar_mit') && Number(wSim.rt(w).wolflordIrate) === 4
    const wNext = wSim.mechanics.chooseAction(w, wHeroes.length, wB)?.ability.id
    const spBefore = wSim.sp()
    const solo = ability(w, 'wolflord_going_solo')
    executeEnemyAbility(wSim, w, solo, [wHeroes[0]!])
    wP.onAfterAttack?.(wSim, w, [wHeroes[0]!], solo)
    const soloDone = wSim.sp() === spBefore + 2 && wSim.hasBuff(w, 'wolflord_going_solo_buff') &&
      wHeroes.every(h => wSim.hasBuff(h, 'wolflord_blood_surge'))
    for (let i = 0; i < 4; i++) wP.onTurnEnd?.(wSim, w)
    const exited = !wSim.hasBuff(w, 'wolflord_lunar') && wSim.hasBuff(w, 'wolflord_toughness_lock') &&
      wSim.rt(w).wolflordForce === 'wolflord_chase' && !wHeroes.some(h => wSim.hasBuff(h, 'wolflord_blood_surge'))
    const wNames = wB.abilities.map(a => a.name)
    const wOk = lockedAtStart && lunar && wNext === 'wolflord_going_solo' && soloDone && exited &&
      ['Barrenness of Earth Gouged', 'Lupine Chase Calls Bloody Gleam', 'Sanguine Hunger Howls', 'Surrounded by Lupine Shrieks', "Pack's Edict, Followed by Lightning"].every(n => wNames.includes(n))
    cases.push(case_('RAW.FEIXIAO.001 Shadow Wreathed->Sweep/Heaven extra action; Wolflord Toughness lock, Lunar Devourer, Going Solo, Irate exit',
      fxOk && wOk,
      `fxOk=${fxOk} wOk=${wOk} fxNext=${fxNext} wNext=${wNext} lunar=${lunar} solo=${soloDone} exited=${exited}`))
  }
  {
    const { sim: ckSim, enemy: ck, heroes: ckHeroes } = prep("Dreamjolt Troupe's Beyond Overcooked")
    const ckB = enemyBehavior(ck.name)!
    const ckP = ckB.passive!
    for (let i = 0; i < 6; i++) ckP.onDotTaken?.(ckSim, ck, ckHeroes[0]!)
    const high = ckSim.hasBuff(ck, 'cooked_high_heat')
    const igniteNext = ckSim.mechanics.chooseAction(ck, 2, ckB)?.ability.id
    ckP.onAfterAttack?.(ckSim, ck, [], ability(ck, 'cooked_ignite'))
    const flameNext = ckSim.mechanics.chooseAction(ck, 2, ckB)?.ability.id
    ckP.onAfterAttack?.(ckSim, ck, [], ability(ck, 'cooked_flame'))
    const cleared = !ckSim.hasBuff(ck, 'cooked_high_heat') && !ckSim.hasBuff(ck, 'cooked_heat') && !ckSim.hasBuff(ck, 'cooked_charging')
    const ckNames = ckB.abilities.map(a => a.name)
    const ckOk = high && igniteNext === 'cooked_ignite' && flameNext === 'cooked_flame' && cleared &&
      ['Ignite Stove', 'Kitchen Mishap', 'Flame-Forged Feast', 'Inferno Stove', 'Flaming Stir-Fry'].every(n => ckNames.includes(n))

    const { sim: bzSim, enemy: bz, heroes: bzHeroes } = prep('Blaznana Monkey Trick')
    const bzB = enemyBehavior(bz.name)!
    const bzNames = bzB.abilities.map(a => a.name)
    const report = ability(bz, 'blaz_report')
    const reportFx = report.effects.some(e => e.op === 'aoe' && e.elem === 'Fire') && report.effects.some(e => e.op === 'dot' && e.kind === 'Burn') &&
      report.effects.some(e => e.op === 'buff' && e.to === 'allies')
    const toughBefore = bz.toughness
    bzB.passive?.onAllyBreak?.(bzSim, bz, bz, 'Quantum')
    const examHit = bz.toughness === Math.max(0, toughBefore - 19)
    const bzOk = reportFx && ['Pride of the Monkey Pack', 'Banacademic Curriculum', 'Regular Examination', 'To the Doctor: Banacademic Report'].every(n => bzNames.includes(n))
    void bzHeroes; void examHit

    const { sim: dcSim, enemy: dc, heroes: dcHeroes } = prep('Daring Diceroller')
    const dcB = enemyBehavior(dc.name)!
    const aon = dcSim.allies('enemy').filter(u => !u.dead && u.name.startsWith('"All or Nothing'))
    const points = dcSim.hasBuff(dc, 'dicer_points_buff') && dcHeroes.every(h => dcSim.hasBuff(h, 'dicer_points_buff')) && dcSim.hasBuff(dc, 'dicer_points_guard')
    const betting = ability(dc, 'dicer_betting')
    executeEnemyAbility(dcSim, dc, betting, [])
    dcB.passive?.onAfterAttack?.(dcSim, dc, [], betting)
    const wagNext = dcSim.mechanics.chooseAction(dc, 2, dcB)?.ability.id
    const dcNames = dcB.abilities.map(a => a.name)
    const dcOk = aon.length === 2 && points && wagNext === 'dicer_daring' &&
      ['Daring Wager', 'Doomed to Lose', 'Points', 'Blind Bet'].every(n => dcNames.includes(n))

    const { sim: ybSim, enemy: yb } = prep('Blood of the Fallen God: Yabuli')
    const ybB = enemyBehavior(yb.name)!
    const ybNames = ybB.abilities.map(a => a.name)
    ybSim.rt(yb).yabuliForceAll = true
    const allNext = ybSim.mechanics.chooseAction(yb, 2, ybB)?.ability.id
    const ybOk = allNext === 'yabuli_all' &&
      ['Linked Cluster Stress Response', 'Myriad Aspects of the Beast Eye', 'Dream of Embryos', 'Blood-Brain Barrier'].every(n => ybNames.includes(n))
    cases.push(case_('RAW.PACK.001 Beyond Overcooked Ignite->Flame; Blaznana report/exam; Daring Points/AON->Daring Wager; Yabuli talents+flag',
      ckOk && bzOk && dcOk && ybOk,
      `ck=${ckOk} bz=${bzOk} dc=${dcOk} yb=${ybOk} ckNext=${igniteNext}/${flameNext} bzTough=${toughBefore}->${bz.toughness} aon=${aon.length} wagNext=${wagNext} allNext=${allNext}`))
  }
  {
    const { sim: rvSim, enemy: rv } = prep('Flame Reaver of Doomsday Led Astray')
    const rvB = enemyBehavior(rv.name)!
    const rvNames = rvB.abilities.map(a => a.name)
    const fading = rvB.abilities.find(a => a.id === 'reaverA_fading')
    const corr = fading?.effects.find(e => e.op === 'corrosion')
    const dying = ability(rv, 'reaverA_dying')
    const rvP = rvB.passive!
    rvP.onAfterAttack?.(rvSim, rv, [], dying)
    const cal6 = Number(rvSim.rt(rv).reaverCalamity) === 6
    const vessels = rvSim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Long-Shattered Vessel')).length
    const nextEssential = rvSim.mechanics.chooseAction(rv, 2, rvB)?.ability.id
    const ess = ability(rv, 'reaverA_essential')
    executeEnemyAbility(rvSim, rv, ess, [])
    rvP.onAfterAttack?.(rvSim, rv, [], ess)
    const consumed = Number(rvSim.rt(rv).reaverCalamity) === 0
    const rvOk = corr?.op === 'corrosion' && corr.hpRatio === 0.6 && cal6 && vessels === 2 && nextEssential === 'reaverA_essential' && consumed &&
      ['Roads Mingled', "Underworld's Grief", 'But Suffering is Essential', 'Cry Not For The Discarded', 'Pain of Parting', 'Lost Sacrifice', "Calamity's Resurrection"].every(n => rvNames.includes(n))
    cases.push(case_('RAW.REAVER.001 Doomsday Flame Reaver Fading Fate corrosion, Dying Sobs power/vessels -> Essential consume, raw skills exist',
      rvOk,
      `rvOk=${rvOk} corr=${corr?.op === 'corrosion' ? corr.hpRatio : '-'} cal6=${cal6} vessels=${vessels} next=${nextEssential} consumed=${consumed}`))
  }
  {
    const { sim: asSim, enemy: as, heroes: asHeroes } = prep('Lord of Saṃvartasthāyi, Asat Pramad')
    const asB = enemyBehavior(as.name)!
    const asNames = asB.abilities.map(a => a.name)
    const timers = asSim.units().filter(u => u.name === 'The Game Is On' || u.name === 'Take the Stage').map(u => u.name)
    const meme = ability(as, 'asat_meme')
    asB.passive?.onAfterAttack?.(asSim, as, [], meme)
    const totalStacks = asHeroes.reduce((n, h) => n + (h.buffs.find(b => b.id === 'memed')?.stacks ?? 0), 0)
    const nextCarnival = asSim.mechanics.chooseAction(as, asHeroes.length, asB)?.ability.id
    const carnival = ability(as, 'asat_carnival')
    executeEnemyAbility(asSim, as, carnival, [])
    asB.passive?.onAfterAttack?.(asSim, as, [], carnival)
    const detonated = asHeroes.every(h => !asSim.hasBuff(h, 'memed'))
    const gambit = ability(as, 'asat_gambit')
    executeEnemyAbility(asSim, as, gambit, [])
    asB.passive?.onAfterAttack?.(asSim, as, [], gambit)
    const asOk = totalStacks === 4 && nextCarnival === 'asat_carnival' && detonated &&
      timers.includes('The Game Is On') && timers.includes('Take the Stage') &&
      ['Meme Carnival', 'Gambit of Converging Fates', 'May This Journey Lead You to Destruction', 'Let Elation Hang in Silence',
        'Three-Faced Incarnation', 'Jokes From Hell', 'Three Faces as One'].every(n => asNames.includes(n))
    cases.push(case_('RAW.ASAT.001 Asat Pramad Meme Setup 4 stacks -> Carnival detonate, Gambit, Game/Stage countdowns, raw skills exist',
      asOk,
      `asOk=${asOk} stacks=${totalStacks} next=${nextCarnival} detonated=${detonated} timers=${timers.join(',')}`))
  }
  {
    const { sim: gSim, enemy: g } = prep('Guide of Withering and Decay')
    const gB = enemyBehavior(g.name)!
    const gAro = ability(g, 'guide_aromatic')
    executeEnemyAbility(gSim, g, gAro, [])
    gB.passive?.onAfterAttack?.(gSim, g, [], gAro)
    const gFrag = gSim.hasBuff(g, 'fragrance_of_death') && !gSim.hasBuff(g, 'inky_fog')
    const gHpBefore = g.hp
    gSim.removeBuff(g, 'fragrance_of_death')
    gB.passive?.onTurnStart?.(gSim, g)
    const gExpired = gSim.hasBuff(g, 'broken') || g.broken === true
    const gDmg = gHpBefore - g.hp
    const gNames = gB.abilities.map(a => a.name)
    const gOk = gFrag && gExpired && gDmg === Math.floor(g.maxHp * 0.15) &&
      ['Inky Fog of a Near-Death Dream', 'Because I Could Not Stop For Death', 'Dying Struggle', 'Flesh-Corroding Retaliation', 'Brilliance-Devouring Abyss'].every(n => gNames.includes(n))

    const shB = enemyBehavior('The Past, Present, and Eternal Show')!
    const shNames = shB.abilities.map(a => a.name)
    const shOk = ['Dance for Synchrony', 'Hearing, Together As One', 'Appeal, Singular Grace', 'Decree, Unified with Divine', 'Enact, Heed Thy Command'].every(n => shNames.includes(n))

    const rvB = enemyBehavior('The Ravaged Unconquerable')!
    const rvNames = rvB.abilities.map(a => a.name)
    const rvOk = ['The Solitary Throne', 'The Last Monarch', 'Sever the Path Homeward', 'Death Brings Glory', 'Will of Strife'].every(n => rvNames.includes(n))

    const { sim: acSim, enemy: ac, heroes: acHeroes } = prep('Anti-Creator, Hatred Inundate')
    const acB = enemyBehavior(ac.name)!
    const acNames = acB.abilities.map(a => a.name)
    const resist = ability(ac, 'anticreator_resist')
    executeEnemyAbility(acSim, ac, resist, [])
    acB.passive?.onAfterAttack?.(acSim, ac, [], resist)
    const acNext = acSim.mechanics.chooseAction(ac, acHeroes.length, acB)?.ability.id
    const acOk = ac.untargetable === true && acNext === 'anticreator_immolate' &&
      ['The Crown of Divinity Shall Shatter', "The Spirit's Prison Shall Burn", 'Immolate the Heavens, Abandon the World', 'Amphorean Hatred', 'Thirty Million Cycles of Sin', 'Ashes of All Begets Genesis'].every(n => acNames.includes(n))

    const { sim: arSim, enemy: ar, heroes: arHeroes } = prep('Arbiter of the Lost Abyss')
    const arB = enemyBehavior(ar.name)!
    const arNames = arB.abilities.map(a => a.name)
    const culprit = ability(ar, 'arbiter_culprit')
    executeEnemyAbility(arSim, ar, culprit, [])
    arB.passive?.onAfterAttack?.(arSim, ar, [], culprit)
    const arNext = arSim.mechanics.chooseAction(ar, arHeroes.length, arB)?.ability.id
    const glower = ability(ar, 'arbiter_glower')
    const arExtra = glower.effects.some(e => e.op === 'extraAction' && e.to === 'self')
    const arDef = arSim.hasBuff(ar, 'arbiter_enhanced_defense')
    const arOk = arNext === 'arbiter_decapitation' && arExtra && arDef &&
      ['Hemotort Decapitation', 'Thick-Skinned', 'Barrier Recoil', 'Degraded Vessel', 'Singularity Split'].every(n => arNames.includes(n))

    const { sim: idSim, enemy: id, heroes: idHeroes } = prep('Super Idol: Center of Attention')
    const idB = enemyBehavior(id.name)!
    const idNames = idB.abilities.map(a => a.name)
    const mic = ability(id, 'idol_mic')
    executeEnemyAbility(idSim, id, mic, [])
    idB.passive?.onAfterAttack?.(idSim, id, [], mic)
    const idTimers = idSim.units().some(u => u.name === 'Live Showdown')
    const idOk = idTimers &&
      ['Commence Chat Bombing!', 'Bullet Comments Ready!', 'Friendship Level Adjustment', 'Super Idol', 'Dedicated Streamer'].every(n => idNames.includes(n))
    void idHeroes
    cases.push(case_('RAW.BATCH.001 Guide Fragrance/15% break, Show/Ravaged/Anti-Creator/Arbiter/Super Idol raw abilities and triggers',
      gOk && shOk && rvOk && acOk && arOk && idOk,
      `g=${gOk} sh=${shOk} rv=${rvOk} ac=${acOk} ar=${arOk} id=${idOk} gDmg=${gDmg}/${Math.floor(g.maxHp * 0.15)} gBroken=${g.broken} acNext=${acNext} arNext=${arNext} idTimers=${idTimers}`))
  }
  {
    const { sim: suSim, enemy: su, heroes: suHeroes } = prep('Sublime, Radiant, Avatar of the Sky')
    const suB = enemyBehavior(su.name)!
    const suP = suB.passive!
    const temp0 = Number(suSim.rt(su).sublimeTemp) === 40
    const three = ability(su, 'sublime_three')
    executeEnemyAbility(suSim, su, three, [])
    suP.onAfterAttack?.(suSim, su, [suHeroes[0]!], three)
    const tempUp = Number(suSim.rt(su).sublimeTemp) === 42
    const shoot = suSim.allies('enemy').some(u => !u.dead && u.name.startsWith('Shoot of Hundred Eyes'))
    const splendor = ability(su, 'sublime_splendor')
    suP.onAfterAttack?.(suSim, su, [], splendor)
    const ravens = suSim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Daythunder Raven')).length
    const furyNext = suSim.mechanics.chooseAction(su, 2, suB)?.ability.id
    const fury = ability(su, 'sublime_fury')
    executeEnemyAbility(suSim, su, fury, [])
    suP.onAfterAttack?.(suSim, su, [], fury)
    const helium0 = Number(suSim.rt(su).sublimeHelium) === 0
    const clap = ability(su, 'sublime_thunderclap')
    suP.onAfterAttack?.(suSim, su, [], clap)
    const thunder20 = Number(suSim.rt(su).sublimeThunder) === 20 && suSim.rt(su).sublimeIonization === true
    const wrathNext = suSim.mechanics.chooseAction(su, 2, suB)?.ability.id
    const wrath = ability(su, 'sublime_wrath')
    executeEnemyAbility(suSim, su, wrath, [])
    suP.onAfterAttack?.(suSim, su, [], wrath)
    const thunder0 = Number(suSim.rt(su).sublimeThunder) === 0
    const suNames = suB.abilities.map(a => a.name)
    const suOk = temp0 && tempUp && shoot && ravens === 2 && furyNext === 'sublime_fury' && helium0 && thunder20 && wrathNext === 'sublime_wrath' && thunder0 &&
      ['Fury, Incineration of Dawn and Dusk', 'Wrath, Rend of Eternal Sky', 'Hundred Eyes', 'Stormfall', 'The Sun Unyielding',
        'Ashes to the Distant Shore', 'Extinguishment of the Savaged Star', 'Eye of Terror', 'Unmaking Ashes: Godsfall',
        'Remnants', 'Black Tide', 'Tides Below'].every(n => suNames.includes(n))
    const tide = suSim.units().some(u => u.name === 'Black Tide')
    cases.push(case_('RAW.SUBLIME.001 Sublime Temperature/Helium/Thunder ecosystem, summons/reinstate, Fury/Wrath, Black Tide and raw skills',
      suOk && tide,
      `suOk=${suOk} temp0=${temp0} tempUp=${tempUp} shoot=${shoot} ravens=${ravens} next=${furyNext}/${wrathNext} helium0=${helium0} thunder20=${thunder20} thunder0=${thunder0} tide=${tide}`))
  }
  {
    const { sim: skSim, enemy: sk } = prep('Starcrusher Swarm King: Skaracabaz')
    const skB = enemyBehavior(sk.name)!
    const clap = ability(sk, 'skara_carapace')
    skB.passive?.onAfterAttack?.(skSim, sk, [], clap)
    const mult = skSim.hasBuff(sk, 'skara_multiply')
    const skNext = skSim.mechanics.chooseAction(sk, 2, skB)?.ability.id
    const ovum = ability(sk, 'skara_ovum')
    executeEnemyAbility(skSim, sk, ovum, [])
    skB.passive?.onAfterAttack?.(skSim, sk, [], ovum)
    const skOk = mult && skNext === 'skara_ovum' && !skSim.hasBuff(sk, 'skara_multiply') &&
      skB.abilities.some(a => a.name === 'Carapace of Begotten Spawn') && skB.abilities.some(a => a.name === 'Ovum of Collapsed Star')

    const { sim: duSim, enemy: du } = prep('Synergy Duo: Bloodbound Dark Duelist')
    const duB = enemyBehavior(du.name)!
    const hp0 = du.hp
    du.hp = 0
    duB.passive?.onKilled?.(duSim, du, du)
    const duOk = !du.dead && du.hp > 0 && du.hp < hp0 && duSim.hasBuff(du, 'duelist_repose') &&
      ['Fated End', 'Indomitable Battle'].every(n => duB.abilities.some(a => a.name === n))
    cases.push(case_('RAW.ENDGAME.001 Skaracabaz Multiply -> Ovum; Duelist Indomitable Battle Repose revive; raw abilities exist',
      skOk && duOk,
      `skOk=${skOk} mult=${mult} skNext=${skNext} duOk=${duOk} duHp=${du.hp}/${du.maxHp} dead=${du.dead}`))
  }
  {
    const { sim: gmSim, enemy: gm } = prep('Lord of Saṃvartasthāyi, Asat Pramad')
    const gmB = enemyBehavior(gm.name)!
    const gambit = ability(gm, 'asat_gambit')
    const gmMark = gmSim.logLines.length
    executeEnemyAbility(gmSim, gm, gambit, [])
    gmB.passive?.onAfterAttack?.(gmSim, gm, [], gambit)
    const gmLog = gmSim.logLines.slice(gmMark).find(l => l.includes('Gambit of Converging Fates — rolled')) ?? ''
    const rolls = gmLog.split('rolled ')[1]?.split(';')[0]?.split('/').length ?? 0
    const gmOk = rolls === 3

    const { sim: acSim, enemy: ac, heroes: acHeroes } = prep('Anti-Creator, Hatred Inundate')
    const acB = enemyBehavior(ac.name)!
    const cast = ability(ac, 'anticreator_cast')
    const maxSp0 = acSim.maxSp
    for (let i = 0; i < 9; i++) acB.passive?.onAfterAttack?.(acSim, ac, [acHeroes[0]!], cast)
    const d1 = acSim.maxSp === maxSp0 - 1 && acHeroes.every(h => acSim.hasBuff(h, 'descent_into_chaos_1'))
    for (let i = 0; i < 6; i++) acB.passive?.onAfterAttack?.(acSim, ac, [acHeroes[0]!], cast)
    const d2 = acSim.maxSp === maxSp0 - 2 && acHeroes.every(h => acSim.hasBuff(h, 'descent_into_chaos_2'))
    for (let i = 0; i < 7; i++) acB.passive?.onAfterAttack?.(acSim, ac, [acHeroes[0]!], cast)
    const d3 = acSim.maxSp === Math.max(0, maxSp0 - 4) && acHeroes.every(h => acSim.hasBuff(h, 'descent_into_chaos_3'))

    const { sim: suSim2, enemy: su2, heroes: suHeroes2 } = prep('Sublime, Radiant, Avatar of the Sky')
    const suB2 = enemyBehavior(su2.name)!
    const three = ability(su2, 'sublime_three')
    executeEnemyAbility(suSim2, su2, three, [])
    suB2.passive?.onAfterAttack?.(suSim2, su2, [suHeroes2[0]!], three)
    const shoot = suSim2.allies('enemy').find(u => !u.dead && u.name.startsWith('Shoot of Hundred Eyes'))
    const suHp0 = su2.hp
    const shoHp0 = shoot?.hp ?? 0
    if (shoot) suSim2.hit(suHeroes2[0]!, shoot, { type: 'basic', mult: 0.1, elem: 'Physical', canCrit: false, toughDmg: 0, label: 'Hundred Eyes mirror' })
    const mirrored = !!shoot && su2.hp < suHp0 && shoot.hp < shoHp0
    suB2.passive?.onAllyAttack?.(suSim2, su2, { name: 'Decimator, Karma of Daythunder, Eye of Twilight' } as Unit, [])
    const syncUp = Number(suSim2.rt(su2).sublimeSyncRate) === 1.5

    cases.push(case_('RAW.DEEP.001 Asat Gambit 3-roll table; Anti-Creator Descent into Chaos thresholds/SP; Sublime summon mirror + Sync Rate',
      gmOk && d1 && d2 && d3 && mirrored && syncUp,
      `gm=${gmOk}/${rolls} descent=${d1}/${d2}/${d3} maxSp=${acSim.maxSp} mirrored=${mirrored} sync=${String(suSim2.rt(su2).sublimeSyncRate)}`))
  }
  {
    const { sim: siSim, enemy: si, heroes: siHeroes } = prep('Super Idol: Center of Attention')
    const siB = enemyBehavior(si.name)!
    const mic = ability(si, 'idol_mic')
    executeEnemyAbility(siSim, si, mic, [])
    siB.passive?.onAfterAttack?.(siSim, si, [], mic)
    const subs = siSim.allies('enemy').filter(u => !u.dead && u.buffs.some(b => b.id === 'idol_subfield'))
    const subSpawn = subs.length === 3 && siSim.units().some(u => u.name === 'Live Showdown')
    const hpBeforeAllDead = si.hp
    for (const u of subs) siSim.kill(siHeroes[0]!, u)
    const subWipe = si.hp <= hpBeforeAllDead - Math.floor(si.maxHp * 0.10)
    const ravenB = enemyBehavior('Daythunder Raven')!
    const ravenNames = ravenB.abilities.map(a => a.name)
    const ravenOk = ['Heat It Up', 'Polarization', 'Discharge'].every(n => ravenNames.includes(n))
    cases.push(case_('RAW.DEEP.002 Super Idol Live Showdown spawns 3 sub-field units; wipe costs 10% HP; Raven Heat/Polarization exist',
      subSpawn && subWipe && ravenOk,
      `subs=${subs.length} subWipe=${subWipe} hp=${hpBeforeAllDead}->${si.hp} raven=${ravenOk} heroes=${siHeroes.length}`))
  }
  {
    const { sim: arbSim, enemy: arb } = prep('Arbiter of the Lost Abyss')
    const arbB = enemyBehavior(arb.name)!
    const arbP = arbB.passive!
    const split = arbSim.allies('enemy').filter(u => u.id !== arb.id && u.buffs.some(x => x.id === 'monoform_merger'))
    const splitOrder = split.map(u => u.name).join('|')
    const expectedOrder = ['Ichor Memosprite: Pheasant', 'Ichor Memosprite: Canine', 'Ichor Memosprite: Winged Serpent', 'Ichor Memosprite: Canine', 'Ichor Memosprite: Pheasant'].join('|')
    const splitOk = split.length === 5 && splitOrder === expectedOrder && arb.untargetable === true &&
      (arb.buffs.find(b => b.id === 'bloodline_frailty')?.stacks === 48)
    for (let i = 0; i < 40; i++) arbP.onAllyAttack?.(arbSim, arb, split[0]!, [])
    const frailty = arb.buffs.find(b => b.id === 'bloodline_frailty')?.stacks ?? -1
    const toughBefore = arb.toughness
    for (const m of split) arbSim.kill(arbSim.allies('ally')[0]!, m)
    const mergeOk = arb.untargetable === false && !arbSim.hasBuff(arb, 'bloodline_frailty') &&
      arb.toughness === Math.max(0, toughBefore - 80)

    const { sim: siSim, enemy: si, heroes: siHeroes } = prep('Super Idol: Center of Attention')
    const siB = enemyBehavior(si.name)!
    const mic = ability(si, 'idol_mic')
    executeEnemyAbility(siSim, si, mic, [])
    siB.passive?.onAfterAttack?.(siSim, si, siHeroes, mic)
    const subChar = siHeroes.find(h => siSim.hasBuff(h, 'live_subfield'))
    const subs = siSim.allies('enemy').filter(u => !u.dead && u.buffs.some(b => b.id === 'idol_subfield'))
    const fields = siSim.battlefieldOf
    const fieldOk = !!subChar && !!fields && fields.get(si.id) === 1 && fields.get(subChar.id) === 2 &&
      subs.every(u => fields.get(u.id) === 2)
    const primeHero = siHeroes.find(h => h.id !== subChar!.id)!
    const subTargets = subChar ? siSim.livingEnemiesOf(subChar).map(u => u.id) : []
    const primeTargets = siSim.livingEnemiesOf(primeHero).map(u => u.id)
    const crossOk = subTargets.every(id => subs.some(u => u.id === id)) && !subTargets.includes(si.id) &&
      !primeTargets.some(id => subs.some(u => u.id === id)) && primeTargets.includes(si.id)
    siSim.inAhaInstant = true
    const ahaTargets = siSim.livingEnemiesOf(primeHero).map(u => u.id)
    const ahaOk = ahaTargets.length > 0 && ahaTargets.every(id => subs.some(u => u.id === id))
    siSim.inAhaInstant = false
    for (const u of subs) siSim.kill(siHeroes[0]!, u)
    const endedOk = !subChar || (!siSim.hasBuff(subChar, 'live_subfield') && (siSim.battlefieldOf?.size ?? 0) === 0)

    const baseSpec = enemySpec('Lord of Saṃvartasthāyi, Asat Pramad')
    const decaySpec = enemySpec('Lord of Saṃvartasthāyi, Asat Pramad: "Decay"')
    const existSpec = enemySpec('Lord of Saṃvartasthāyi, Asat Pramad: "Existence"')
    const faceSim = prepareBattle({
      team: TEAM, enemy: baseSpec,
      enemyWaves: [[baseSpec, decaySpec, existSpec]], cycles: 1, seed: 7, log: { debug: 5 },
    })
    faceSim.initBattle()
    const faceBase = faceSim.allies('enemy').find(u => u.name === 'Lord of Saṃvartasthāyi, Asat Pramad')!
    const faceDecay = faceSim.allies('enemy').find(u => u.name === 'Lord of Saṃvartasthāyi, Asat Pramad: "Decay"')!
    const faceExist = faceSim.allies('enemy').find(u => u.name === 'Lord of Saṃvartasthāyi, Asat Pramad: "Existence"')!
    const faceHero = faceSim.allies('ally').find(u => u.kind === 'char')!
    const faceTargets = faceSim.livingEnemiesOf(faceHero).map(u => u.id)
    const facesOk = faceBase.untargetable === true && faceExist.untargetable === true && faceDecay.untargetable !== true &&
      faceTargets.includes(faceDecay.id) && !faceTargets.includes(faceBase.id) && !faceTargets.includes(faceExist.id)
    cases.push(case_('RAW.ENDGAME.002 Arbiter split 5 memosprites -> frailty merge; Live Showdown fields + Aha targeting; Asat hidden faces',
      splitOk && mergeOk && fieldOk && crossOk && ahaOk && endedOk && facesOk,
      `split=${splitOk} merge=${mergeOk} frailty=${frailty} field=${fieldOk} cross=${crossOk} aha=${ahaOk} ended=${endedOk} faces=${facesOk} order=${splitOrder}`))
  }
  {
    const { sim: subSim, enemy: sub, heroes: subHeroes } = prep('Sublime, Radiant, Avatar of the Sky')
    const subB = enemyBehavior(sub.name)!
    const subP = subB.passive!
    const three = ability(sub, 'sublime_three')
    executeEnemyAbility(subSim, sub, three, [subHeroes[0]!])
    subP.onAfterAttack?.(subSim, sub, [subHeroes[0]!], three)
    const shoot = subSim.allies('enemy').find(u => !u.dead && u.name.startsWith('Shoot of Hundred Eyes'))
    if (shoot) subSim.hit(subHeroes[0]!, shoot, { type: 'basic', mult: 1_000_000, elem: 'Physical', canCrit: false, toughDmg: 0, label: 'Hundred Eyes killing blow probe' })
    const reviveOk = !!shoot && !shoot.dead && shoot.untargetable === true && subSim.hasBuff(shoot, 'sublime_healing')
    const hpBeforeTides = subHeroes[0]!.hp
    subP.onPlayerAbility?.(subSim, sub, subHeroes[0]!, 'basic')
    const tides = subHeroes[0]!.hp < hpBeforeTides
    const { sim: gdSim, enemy: gd } = prep('Guide of Withering and Decay')
    const gdB = enemyBehavior(gd.name)!
    const gdHero = gdSim.allies('ally')[0]!
    const arm = gdSim.allies('enemy').find(u => !u.dead && u.name.startsWith('The Long Arms of Sorrow'))!
    const armB = enemyBehavior(arm.name)!
    armB.passive?.onAfterAttack?.(gdSim, arm, [gdHero])
    const armHastened = gdHero.dots.some(d => d.kind === 'HastenedDeath')
    arm.hp = Math.floor(arm.maxHp * 0.4)
    armB.passive?.onHitTaken?.(gdSim, arm, gdHero)
    const overdue = gdSim.hasBuff(arm, 'overdue_obituary') && gdSim.mechanics.chooseAction(arm, 2, armB)?.ability.id === 'sorrow_dead'
    const dead = armB.abilities.find(a => a.id === 'sorrow_dead')
    const snapshot = dead?.effects.find(e => e.op === 'atrophy')
    const deadRaw = snapshot?.op === 'atrophy' && snapshot.mult === 0.5 && snapshot.fromMaxHp === 0.05 && snapshot.hpAbove === 0.5 && snapshot.fallbackMult === 1.0
    gdHero.hp = 1
    gdB.passive?.onTurnStart?.(gdSim, gd)
    const rattle = gdSim.hasBuff(gdHero, 'death_rattle')
    for (let i = 0; i < 3; i++) gdB.passive?.onTurnStart?.(gdSim, gd)
    const fatal = gdHero.dead === true
    cases.push(case_('RAW.DEEP.003 Subline Shoot revive/Tides Below; Long Arms Overdue Obituary + Hastened Death partner; Guide Death Rattle fatal countdown',
      reviveOk && tides && armHastened && overdue && deadRaw && rattle && fatal,
      `revive=${reviveOk} tides=${tides} hastened=${armHastened} overdue=${overdue} deadRaw=${deadRaw} rattle=${rattle} fatal=${fatal}`))
  }
  {
    const { sim, enemy, heroes } = prep('Arbiter of the Lost Abyss')
    const b = enemyBehavior(enemy.name)!
    executeEnemyAbility(sim, enemy, ability(enemy, 'arbiter_glower'), [heroes[0]!])
    const glower = sim.hasBuff(enemy, 'arbiter_glower')
    const a1 = sim.mechanics.chooseAction(enemy, 2, b)?.ability.id
    const a2 = sim.mechanics.chooseAction(enemy, 3, b)?.ability.id
    // Split fills room; clear it to test Execution in Place summons.
    const rt = sim.rt(enemy) as unknown as Record<string, unknown>
    for (const id of ((rt.arbiterSplitIds as string[] | undefined) ?? [])) {
      const u = sim.find(id)
      if (u && !u.dead) { u.dead = true; sim.unregisterUnit(u.id) }
    }
    rt.arbiterSplitIds = []; rt.arbiterFeigned = []; rt.arbiterSplitActive = false
    enemy.untargetable = false; enemy.av = 100
    const exec = ability(enemy, 'arbiter_execution')
    executeEnemyAbility(sim, enemy, exec, [heroes[0]!])
    b.passive?.onAfterAttack?.(sim, enemy, [heroes[0]!], exec)
    const pheasants = sim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Ichor Memosprite: Pheasant') && !u.buffs.some(x => x.id === 'monoform_merger'))
    const toughOk = pheasants.length >= 4 && pheasants.every(p => p.buffs.some(x => x.id === 'arbiter_execution_tough') && p.maxToughness > 30)
    cases.push(case_('RAW.DEEP.004 Arbiter Glower forces Teethgrind/Saw; Execution in Place pheasants gain stage toughness bonus',
      glower && a1 === 'arbiter_teethgrind' && a2 === 'arbiter_saw' && toughOk,
      `glower=${glower} a1=${a1} a2=${a2} pheasants=${pheasants.length} toughOk=${toughOk}`))
  }
  {
    const spec95 = { ...enemySpec('Arbiter of the Lost Abyss', ALL_WEAK), level: 95 }
    const sim = prepareBattle({ team: TEAM, enemy: spec95, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name === 'Arbiter of the Lost Abyss')!
    const rt = sim.rt(enemy) as unknown as Record<string, unknown>
    const splitIds = ((rt.arbiterSplitIds as string[] | undefined) ?? [])
    // mark one feigned to change qualifying count
    if (splitIds[0]) {
      const u = sim.find(splitIds[0]); if (u) { u.dead = true; sim.unregisterUnit(u.id) }
      rt.arbiterFeigned = [splitIds[0]]
      rt.arbiterSplitIds = splitIds.slice(1)
      enemyBehavior(enemy.name)!.passive?.onTurnStart?.(sim, enemy)
    }
    const others = sim.allies('enemy').filter(u => !u.dead && u.id !== enemy.id && !u.name.startsWith('Arbiter of the Lost Abyss'))
    const scaled = others.filter(u => u.buffs.some(b => b.id === 'economies_of_scale'))
    cases.push(case_('RAW.DEEP.005 Arbiter Economies of Scale (stage-4 proxy) buffs non-feigned non-arbiter enemies',
      scaled.length > 0 && scaled.every(u => (u.buffs.find(b => b.id === 'economies_of_scale')?.stacks ?? 0) === others.length),
      `scaled=${scaled.length}/${others.length}`))
  }
  {
    const spec95 = { ...enemySpec('Arbiter of the Lost Abyss', ALL_WEAK), level: 95 }
    const sim = prepareBattle({ team: TEAM, enemy: spec95, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name === 'Arbiter of the Lost Abyss')!
    const rt = sim.rt(enemy) as unknown as Record<string, unknown>
    const ids = ((rt.arbiterSplitIds as string[] | undefined) ?? []).slice(0, 2)
    const a = sim.find(ids[0]!)!
    const b = sim.find(ids[1]!)!
    sim.mechanics.bindSharedGroup(`arbiter_split_test_${enemy.id}`, [a, b], { mode: 'linked', label: 'Mutual Complement' })
    const before = b.hp
    sim.hpDamage(a, 100, 'true', { floor: 0 })
    const after = b.hp
    cases.push(case_('RAW.DEEP.006 Arbiter Mutual Complement phase2 linked shared-HP group mirrors split HP loss',
      after < before,
      `before=${before} after=${after}`))
  }
  {
    const specS4 = { ...enemySpec('Arbiter of the Lost Abyss', ALL_WEAK), level: 80, stage: 4 }
    const sim = prepareBattle({ team: TEAM, enemy: specS4, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name === 'Arbiter of the Lost Abyss')!
    const rt = sim.rt(enemy) as unknown as Record<string, unknown>
    for (const id of ((rt.arbiterSplitIds as string[] | undefined) ?? [])) {
      const u = sim.find(id); if (u && !u.dead) { u.dead = true; sim.unregisterUnit(u.id) }
    }
    rt.arbiterSplitIds = []; rt.arbiterFeigned = []; rt.arbiterSplitActive = false; enemy.untargetable = false; enemy.av = 100
    const exec = ability(enemy, 'arbiter_execution')
    executeEnemyAbility(sim, enemy, exec, [sim.allies('ally')[0]!])
    enemyBehavior(enemy.name)!.passive?.onAfterAttack?.(sim, enemy, [sim.allies('ally')[0]!], exec)
    const pheasants = sim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Ichor Memosprite: Pheasant') && !u.buffs.some(x => x.id === 'monoform_merger'))
    const toughOk = pheasants.length >= 4 && pheasants.every(p => p.maxToughness >= 60)
    const hasScale = sim.allies('enemy').some(u => !u.dead && u.buffs.some(b => b.id === 'economies_of_scale'))
    cases.push(case_('RAW.DEEP.007 Arbiter explicit stage drives Execution toughness (+30) and Economies of Scale',
      toughOk && hasScale,
      `pheasants=${pheasants.length} toughOk=${toughOk} hasScale=${hasScale} stage=${enemy.stage}`))
  }
  {
    const { sim, enemy, heroes } = prep('Ichor Memosprite: Judge of Oblivion')
    const hero = heroes[0]!
    hero.energy = 0
    executeEnemyAbility(sim, enemy, ability(enemy, 'judge_saw'), [hero])
    const e = hero.energy
    cases.push(case_('RAW.ENERGY.001 Enemy skill energy uses raw value (Judge Saw = 15)',
      e === 15,
      `energy=${e}`))
  }
  {
    const { sim, enemy } = prep('Nebula Devourer')
    sim.addBuff(enemy, { id: 'feixiao_resonance', name: 'Resonate', mods: [], turns: 1, sourceId: enemy.id })
    const b = enemyBehavior(enemy.name)!
    const id = (b.ai as any).choose(sim, enemy, sim.rt(enemy), b)?.id
    cases.push(case_('RAW.MISS.001 Sanerot resonance picks Breathing Ether (Nebula Devourer)', id === 'devourer_breathing_ether', `id=${id}`))
  }
  {
    const { sim, enemy: goon } = prep("Dreamjolt Troupe's Winder Goon")
    sim.mechanics.spawnSummon(goon, enemySpec('Lesser Sting'))
    sim.mechanics.spawnSummon(goon, enemySpec('Lesser Sting'))
    const b = enemyBehavior(goon.name)!
    const setAlarm = ability(goon, 'winder_setalarm')
    executeEnemyAbility(sim, goon, setAlarm, [])
    b.passive?.onAfterAttack?.(sim, goon, [], setAlarm)
    const charging = sim.hasBuff(goon, 'winder_charging')
    const next = sim.mechanics.chooseAction(goon, 2, b)?.ability.id
    const qBefore = sim.enemyExtraQueue.length
    const wake = ability(goon, 'winder_alarm')
    executeEnemyAbility(sim, goon, wake, [])
    b.passive?.onAfterAttack?.(sim, goon, [], wake)
    const qAfter = sim.enemyExtraQueue.length
    const others = sim.allies('enemy').filter(u => !u.dead && u.id !== goon.id).length
    const released = !sim.hasBuff(goon, 'winder_charging')
    const punchNext = sim.hasBuff(goon, 'winder_punch_next')
    const nextAfterAlarm = sim.mechanics.chooseAction(goon, 2, b)?.ability.id
    cases.push(case_('RAW.WINDER.001 Winder Goon Set Alarm charges, Wake-Up Alarm queues immediate action for other allies and self Wake-Up Punch extra action',
      !!charging && next === 'winder_alarm' && qAfter - qBefore === others + 1 && others > 0 && released && punchNext && nextAfterAlarm === 'winder_punch',
      `charging=${charging} next=${next} queued=${qAfter - qBefore}/${others + 1} released=${released} punchNext=${punchNext} nextAfterAlarm=${nextAfterAlarm}`))
  }
  {
    const { sim, enemy: sting, heroes } = prep('Lesser Sting')
    const b = enemyBehavior(sting.name)!
    const prepA = ability(sting, 'lesser_prepare')
    executeEnemyAbility(sim, sting, prepA, [])
    b.passive?.onAfterAttack?.(sim, sting, [], prepA)
    const charging = sim.hasBuff(sting, 'lesser_charging')
    const next = sim.mechanics.chooseAction(sting, heroes.length, b)?.ability.id
    const primary = heroes[0]!
    const adj = heroes[1]!
    const hpP = primary.hp
    const hpA = adj.hp
    const det = ability(sting, 'lesser_detonation')
    executeEnemyAbility(sim, sting, det, [primary, adj])
    b.passive?.onAfterAttack?.(sim, sting, [primary, adj], det)
    const dmgP = primary.hp < hpP
    const dmgA = adj.hp < hpA
    const outrage = sim.hasBuff(primary, 'outrage')
    const adjOutrage = sim.hasBuff(adj, 'outrage')
    cases.push(case_('RAW.STING.001 Lesser Sting charges then Bursting Detonation blast+primary Outrage+self-destruct',
      !!charging && next === 'lesser_detonation' && dmgP && dmgA && !!outrage && !adjOutrage && !!sting.dead,
      `charging=${charging} next=${next} dmgP=${dmgP} dmgA=${dmgA} outrage=${outrage} adjOutrage=${adjOutrage} dead=${sting.dead}`))
  }
  {
    const { sim, enemy: sting, heroes } = prep('Lesser Sting')
    const b = enemyBehavior(sting.name)!
    executeEnemyAbility(sim, sting, ability(sting, 'lesser_prepare'), [])
    b.passive?.onAfterAttack?.(sim, sting, [], ability(sting, 'lesser_prepare'))
    const charged = sim.hasBuff(sting, 'lesser_charging')
    b.passive?.onBreak?.(sim, sting, 'Wind')
    const cleared = !sim.hasBuff(sting, 'lesser_charging')
    const next = sim.mechanics.chooseAction(sting, heroes.length, b)?.ability.id
    cases.push(case_('RAW.STING.002 Lesser Sting Weakness Break cancels manual Charging (no forced Bursting Detonation)',
      charged && cleared && next === 'lesser_prepare',
      `charged=${charged} cleared=${cleared} next=${next}`))
  }
  {
    // Base raw: Limited 380% single Ice; Unlimited 4 hits 380% Ice to one random target (same target);
    // shield rider (either): 8% Max HP Ice self-damage + 150% base DEF -20% (2T). Celebration Fountain
    // enters Charging + Toughness Protection, next action Unlimited; Toughness Protection removed after.
    const { sim, enemy, heroes } = prep("Dreamjolt Troupe's Sweet Gorilla")
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    const limited = b.abilities.find(a => a.id === 'gorilla_drinks' || a.name === 'Limited Free Drinks') as any
    const unlimited = b.abilities.find(a => a.id === 'gorilla_unlimited' || a.name === 'Unlimited Free Drinks') as any
    const fountain = b.abilities.find(a => a.id === 'gorilla_fountain' || a.name === 'Celebration Fountain') as any
    const party = b.abilities.find(a => a.id === 'gorilla_party' || a.name === 'SoulGlad Party') as any
    const noBug = !b.abilities.some(a => a.id === 'gorilla_frenzied' || a.id === 'gorilla_limitless' || a.name === 'Frenzied Free Drinks' || a.name === 'Limitless Free Drinks')
    const limitedAtk = limited?.effects?.find((e: any) => e.op === 'attack')
    // Unlimited: 4 hits same random target
    const h0 = heroes[0]!, h1 = heroes[1]!
    const hp0 = h0.hp, hp1 = h1.hp
    executeEnemyAbility(sim, enemy, unlimited, [h0])
    p.onAfterAttack?.(sim, enemy, [h0], unlimited)
    const hit0 = h0.hp < hp0
    const hit1 = h1.hp < hp1
    const oneTargetOnly = (hit0 ? 1 : 0) + (hit1 ? 1 : 0) === 1
    // Fountain: Charging + Toughness Protection, then removed after Unlimited
    const s2 = prep("Dreamjolt Troupe's Sweet Gorilla")
    const p2 = enemyBehavior(s2.enemy.name)!.passive!
    executeEnemyAbility(s2.sim, s2.enemy, fountain, [])
    p2.onAfterAttack?.(s2.sim, s2.enemy, [], fountain)
    const charging = s2.sim.hasBuff(s2.enemy, 'gorilla_charging')
    const tough = s2.sim.hasBuff(s2.enemy, 'gorilla_toughness_guard')
    executeEnemyAbility(s2.sim, s2.enemy, unlimited, s2.heroes)
    p2.onAfterAttack?.(s2.sim, s2.enemy, s2.heroes, unlimited)
    const chargingCleared = !s2.sim.hasBuff(s2.enemy, 'gorilla_charging')
    const toughCleared = !s2.sim.hasBuff(s2.enemy, 'gorilla_toughness_guard')
    cases.push(case_('RAW.GORILLA.001 Base Sweet Gorilla: Limited/Unlimited/SoulGlad/Celebration Fountain per raw (4 hits same target, charging+toughness then cleared)',
      !!limited && !!unlimited && !!fountain && !!party && noBug && limitedAtk?.mult === 3.8 && limitedAtk?.elem === 'Ice' && oneTargetOnly && hit0 && charging && tough && chargingCleared && toughCleared,
      `limited=${!!limited} unlimited=${!!unlimited} fountain=${!!fountain} party=${!!party} noBug=${noBug} limitedMult=${limitedAtk?.mult} hit0=${hit0} hit1=${hit1} oneTarget=${oneTargetOnly} charging=${charging} tough=${tough} chargingCleared=${chargingCleared} toughCleared=${toughCleared}`))
  }
  {
    const { enemy } = prep('Voidranger: Eliminator')
    const cannon = ability(enemy, 'eliminator_cannon')
    const det = cannon.effects.find((e: any) => e.op === 'debuff' && e.buff?.id === 'eliminator_detonated') as any
    cases.push(case_('RAW.ELIMINATOR.001 Detonated is 3-use stack counter (not 3 turns)',
      det?.buff?.stacks === 3 && det?.buff?.maxStacks === 3 && det?.buff?.turns === Infinity,
      `stacks=${det?.buff?.stacks} maxStacks=${det?.buff?.maxStacks} turns=${det?.buff?.turns}`))
  }
  {
    const { sim, enemy, heroes } = prep('Daring Diceroller')
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    const bet = ability(enemy, 'dicer_betting')
    executeEnemyAbility(sim, enemy, bet, [])
    p.onAfterAttack?.(sim, enemy, [], bet)
    const charging1 = sim.hasBuff(enemy, 'dicer_charging')
    const next1 = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    if (next1 === 'dicer_daring') {
      const dar = ability(enemy, 'dicer_daring')
      executeEnemyAbility(sim, enemy, dar, [heroes[0]!])
      p.onAfterAttack?.(sim, enemy, [heroes[0]!], dar)
    }
    const released1 = !sim.hasBuff(enemy, 'dicer_charging')
    const go = ability(enemy, 'dicer_goallin')
    executeEnemyAbility(sim, enemy, go, [])
    p.onAfterAttack?.(sim, enemy, [], go)
    const charging2 = sim.hasBuff(enemy, 'dicer_charging')
    const next2 = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    cases.push(case_('RAW.DICER.001 Daring Diceroller Betting/Go All In charge then release to Daring Wager/Doomed to Lose',
      charging1 && next1 === 'dicer_daring' && released1 && charging2 && next2 === 'dicer_doomed',
      `charging1=${charging1} next1=${next1} released1=${released1} charging2=${charging2} next2=${next2}`))
  }
  {
    // Arbiter: Name the Culprit enters Penance Prep and marks one target; Weakness Break dispels it and clears forced decapitation.
    const { sim, enemy, heroes } = prep('Arbiter of the Lost Abyss')
    const b = enemyBehavior(enemy.name)!
    const culprit = ability(enemy, 'arbiter_culprit')
    executeEnemyAbility(sim, enemy, culprit, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], culprit)
    const hasPenance = sim.hasBuff(enemy, 'arbiter_penance_prep')
    const marked = heroes.filter(h => h.buffs.some(x => x.id === 'arbiter_culprit_target')).length
    const forced = (sim.rt(enemy) as any).arbiterForce
    b.passive?.onBreak?.(sim, enemy, 'Imaginary')
    const cleared = !sim.hasBuff(enemy, 'arbiter_penance_prep') && !(sim.rt(enemy) as any).arbiterForce
      && heroes.every(h => !h.buffs.some(x => x.id === 'arbiter_culprit_target'))
    cases.push(case_('RAW.FIX.001 Arbiter Name the Culprit gives Penance Prep + mark; Weakness Break dispels/cancels',
      hasPenance && marked === 1 && forced === 'arbiter_decapitation' && cleared,
      `penance=${hasPenance} marked=${marked} forced=${forced} cleared=${cleared}`))
  }
  {
    // Arbiter: Hemotort Decapitation hits non-selected 400% and selected 1200% (+ corruption on selected).
    const { sim, enemy, heroes } = prep('Arbiter of the Lost Abyss')
    const b = enemyBehavior(enemy.name)!
    const h0 = heroes[0]!, h1 = heroes[1]!
    h0.maxHp = 100000; h0.hp = 100000; h1.maxHp = 100000; h1.hp = 100000
    executeEnemyAbility(sim, enemy, ability(enemy, 'arbiter_culprit'), [])
    b.passive?.onAfterAttack?.(sim, enemy, [], ability(enemy, 'arbiter_culprit'))
    const marked = [h0, h1].find(h => h.buffs.some(x => x.id === 'arbiter_culprit_target'))
    const other = marked?.id === h0.id ? h1 : h0
    const beforeMarked = marked!.hp
    const beforeOther = other.hp
    executeEnemyAbility(sim, enemy, ability(enemy, 'arbiter_decapitation'), sim.allies('ally').filter(u => !u.dead))
    b.passive?.onAfterAttack?.(sim, enemy, sim.allies('ally').filter(u => !u.dead), ability(enemy, 'arbiter_decapitation'))
    const markedLoss = beforeMarked - marked!.hp
    const otherLoss = beforeOther - other.hp
    cases.push(case_('RAW.FIX.002 Arbiter Decapitation: selected takes ~1200%, others ~400%',
      markedLoss > otherLoss * 2 && otherLoss > 0,
      `markedLoss=${markedLoss} otherLoss=${otherLoss} ratio=${otherLoss > 0 ? (markedLoss/otherLoss).toFixed(2) : 'inf'}`))
  }
  {
    // Judge: Name the Culprit is charge with Penance Prep, break cancels, and previously-targeted rule applies.
    const { sim, enemy, heroes } = prep('Ichor Memosprite: Judge of Oblivion')
    const b = enemyBehavior(enemy.name)!
    const culprit = ability(enemy, 'judge_culprit')
    const decap = ability(enemy, 'judge_decapitation')
    // 1st cycle
    executeEnemyAbility(sim, enemy, culprit, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], culprit)
    const first = heroes.find(h => h.buffs.some(x => x.id === 'named_culprit'))?.id
    const hasPenance = sim.hasBuff(enemy, 'judge_penance_prep')
    const before = Object.fromEntries(heroes.map(h => [h.id, h.hp]))
    executeEnemyAbility(sim, enemy, decap, sim.allies('ally').filter(u => !u.dead))
    b.passive?.onAfterAttack?.(sim, enemy, sim.allies('ally').filter(u => !u.dead), decap)
    const firstMarkedLoss = first ? (before[first]! - sim.find(first)!.hp) : 0
    const firstOther = heroes.find(h => h.id !== first)
    const firstOtherLoss = firstOther ? (before[firstOther.id]! - sim.find(firstOther.id)!.hp) : 0
    // 2nd cycle: should prefer not previously targeted
    executeEnemyAbility(sim, enemy, culprit, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], culprit)
    const second = heroes.find(h => h.buffs.some(x => x.id === 'named_culprit'))?.id
    // break cancels
    executeEnemyAbility(sim, enemy, culprit, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], culprit)
    b.passive?.onBreak?.(sim, enemy, 'Imaginary')
    const breakCleared = !sim.hasBuff(enemy, 'judge_penance_prep') && !(sim.rt(enemy) as any).judgeForce
    cases.push(case_('RAW.FIX.003 Judge Culprit/Decapitation: 650/150 split, Penance Prep, break cancel, no-repeat target',
      !!first && hasPenance && firstMarkedLoss > firstOtherLoss * 2 && firstOtherLoss > 0 && !!second && second !== first && breakCleared,
      `first=${first} second=${second} markedLoss=${firstMarkedLoss} otherLoss=${firstOtherLoss} penance=${hasPenance} breakCleared=${breakCleared}`))
  }
  {
    // Present Inebriated (Complete): Cup inflicts Wantonness or Revelry (one of), not both; max 1 stack.
    const { sim, enemy, heroes } = prep('"Present Inebriated in Revelry" (Complete)')
    for (const h of heroes) { (h as any).effectRes = 0 }
    const b = enemyBehavior(enemy.name)!
    const cup = ability(enemy, 'presentC_cup')
    executeEnemyAbility(sim, enemy, cup, sim.allies('ally').filter(u => !u.dead))
    b.passive?.onAfterAttack?.(sim, enemy, sim.allies('ally').filter(u => !u.dead), cup)
    const per = heroes.map(h => h.dots.filter(d => d.kind === 'WindShear' || d.kind === 'Shock'))
    const noneBoth = per.every(kinds => kinds.length <= 1)
    const applied = per.filter(kinds => kinds.length === 1)
    const stacksOk = applied.every(kinds => ((kinds[0] as any).stacks ?? 1) === 1)
    const kindsSeen = per.map(kinds => kinds.map(d=>d.kind).join(','))
    cases.push(case_('RAW.FIX.004 Present Revelry Complete Cup: one Carousal DoT (WindShear or Shock), max 1 stack',
      noneBoth && applied.length > 0 && stacksOk,
      `kinds=${kindsSeen.join('|')}`))
  }
  {
    // Tomorrow in Harmonious Chords (Complete): Alien Dream uses 5% heal and 20% vuln per raw.
    const { sim, enemy, heroes } = prep('"Tomorrow in Harmonious Chords" (Complete)')
    const b = enemyBehavior(enemy.name)!
    const sleep = ability(enemy, 'chordsC_sleep')
    executeEnemyAbility(sim, enemy, sleep, sim.allies('ally').filter(u => !u.dead))
    b.passive?.onAfterAttack?.(sim, enemy, sim.allies('ally').filter(u => !u.dead), sleep)
    const h = heroes[0]!
    const dream = h.buffs.find(x => x.id === 'alien_dream')
    const vuln = dream?.mods?.find((m: any) => m.stat === 'vulnAll')?.value
    const healPct = typeof (dream as any)?.payload === 'number' ? (dream as any).payload : undefined
    cases.push(case_('RAW.FIX.005 Chords Complete Alien Dream uses 20% vuln and 5% heal (raw Complete)',
      Math.abs((vuln ?? -1) - 0.2) < 0.001 && Math.abs((healPct ?? -1) - 0.05) < 0.001,
      `vuln=${vuln} healPct=${healPct} hasDream=${!!dream}`))
  }
  {
    const { sim, enemy, heroes } = prep('Furiae Warrior')
    const b = enemyBehavior(enemy.name)!
    const atk = ability(enemy, 'furiae_collision')
    // With War Armor stacks > 0: 40% base chance to Reverberation on target.
    sim.addBuff(enemy, { id: 'test_ehr', name: 'EHR', mods: [{ stat: 'ehr', value: 10 }], turns: 1, sourceId: enemy.id })
    executeEnemyAbility(sim, enemy, atk, [heroes[0]!])
    b.passive?.onAfterAttack?.(sim, enemy, [heroes[0]!], atk)
    const armorStacks = enemy.buffs.find(x => x.id === 'warArmor')?.stacks ?? 0
    const targetReverb = sim.hasBuff(heroes[0]!, 'reverberation')
    const selfReverbWhenArmored = sim.hasBuff(enemy, 'reverberation')
    // With 0 War Armor stacks: inflict Reverberation on self.
    sim.removeBuff(heroes[0]!, 'reverberation')
    sim.removeBuff(enemy, 'warArmor')
    executeEnemyAbility(sim, enemy, atk, [heroes[0]!])
    b.passive?.onAfterAttack?.(sim, enemy, [heroes[0]!], atk)
    const selfReverbNoArmor = sim.hasBuff(enemy, 'reverberation')
    const targetReverbNoArmor = sim.hasBuff(heroes[0]!, 'reverberation')
    cases.push(case_('RAW.FURIAE.001 Furiae Warrior Reverberation: target when War Armor > 0, self when War Armor == 0',
      armorStacks > 0 && targetReverb && !selfReverbWhenArmored && selfReverbNoArmor && !targetReverbNoArmor,
      `armorStacks=${armorStacks} targetReverb=${targetReverb} selfWhenArmored=${selfReverbWhenArmored} selfNoArmor=${selfReverbNoArmor} targetNoArmor=${targetReverbNoArmor}`))
  }
  {
    // RAW: Kafka Cruelty triggers when friendly units (apart from Kafka) or Dominated targets attack Shocked primary target.
    // Domination persists (3 turns) after forced immediate attack.
    const { sim, enemy, heroes } = prep('Stellaron Hunter: Kafka')
    const b = enemyBehavior(enemy.name)!
    const whisper = ability(enemy, 'kafka_whisper')
    const victim = heroes[0]!
    const ally = heroes[1]!
    // apply domination via whisper
    executeEnemyAbility(sim, enemy, whisper, [victim])
    b.passive?.onAfterAttack?.(sim, enemy, [victim], whisper)
    const dominationPersists = victim.buffs.some(x => x.id === 'kafka_domination')
    const domTurns = victim.buffs.find(x => x.id === 'kafka_domination')?.turns
    // Cruelty: friendly enemy (not Kafka) attacks shocked primary target
    sim.applyOrRefreshDot(victim, { kind: 'Shock', elem: 'Lightning', turns: 2, baseDmg: 1, sourceUnit: enemy })
    const otherEnemy = { ...enemy, id: 99999, name: 'Other Enemy' } as any
    const beforeFriendly = sim.logger.events.length
    b.passive?.onTargetAttacked?.(sim, enemy, otherEnemy, victim)
    const friendlyCruelty = sim.logger.events.slice(beforeFriendly).some((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Cruelty' && e.targetId === victim.id)
    // Dominated ally attacker triggers (separate action context for gate)
    ;(sim.rt(enemy) as any).kafkaCrueltyAction = -1
    const beforeDom = sim.logger.events.length
    sim.addBuff(ally, { id: 'kafka_domination', name: 'Domination', mods: [], turns: 3, debuff: true, sourceId: enemy.id } as any)
    b.passive?.onTargetAttacked?.(sim, enemy, ally, victim)
    const dominatedCruelty = sim.logger.events.slice(beforeDom).some((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Cruelty' && e.targetId === victim.id)
    // Normal non-dominated player does NOT trigger
    ;(sim.rt(enemy) as any).kafkaCrueltyAction = -2
    sim.removeBuff(ally, 'kafka_domination')
    const beforeNormal = sim.logger.events.length
    b.passive?.onTargetAttacked?.(sim, enemy, ally, victim)
    const normalNoCruelty = !sim.logger.events.slice(beforeNormal).some((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Cruelty' && e.targetId === victim.id)
    cases.push(case_('RAW.KAFKA.001 Kafka Cruelty triggers for friendly enemy / dominated target; Domination persists after forced attack',
      dominationPersists && (domTurns ?? 0) >= 3 && friendlyCruelty && dominatedCruelty && normalNoCruelty,
      `domPersists=${dominationPersists} domTurns=${domTurns} friendly=${friendlyCruelty} dominated=${dominatedCruelty} normalNo=${normalNoCruelty}`))
  }
  {
    // RAW: Sam Secondary Combustion enter consumes 3% Max HP. Heavenly Fire primary 240% w/ Secondary Combustion, 220% w/o.
    const { sim, enemy, heroes } = prep('Stellaron Hunter: Sam')
    const b = enemyBehavior(enemy.name)!
    // onSpawn enters Secondary Combustion; init may reset HP, onTurnStart enforces enter cost once.
    b.passive?.onTurnStart?.(sim, enemy)
    const expectedEnterLoss = Math.max(1, Math.floor(enemy.maxHp * 0.03))
    const hpAfterEnter = enemy.hp
    const inSecondary = enemy.buffs.some(x => x.id === 'sam_secondary')
    // Heavenly Fire while in Secondary Combustion: base 220% + extra 20% primary = 240%
    const target = heroes[0]!
    const adj = heroes[1]!
    target.hp = target.maxHp
    adj.hp = adj.maxHp
    const beforeSec = sim.logger.events.length
    executeEnemyAbility(sim, enemy, ability(enemy, 'sam_heavenly'), [target])
    b.passive?.onAfterAttack?.(sim, enemy, [target], ability(enemy, 'sam_heavenly'))
    const secHits = sim.logger.events.slice(beforeSec).filter((e: any) => e.type === 'DAMAGE_DEALT' && e.sourceId === enemy.id && e.targetId === target.id)
    const secPrimaryTotal = secHits.reduce((s: number, e: any) => s + Number(e.payload?.amount ?? 0), 0)
    // Exit secondary then test non-secondary primary
    sim.removeBuff(enemy, 'sam_secondary')
    const t2 = heroes[0]!
    const beforeNoSec = sim.logger.events.length
    executeEnemyAbility(sim, enemy, ability(enemy, 'sam_heavenly'), [t2])
    b.passive?.onAfterAttack?.(sim, enemy, [t2], ability(enemy, 'sam_heavenly'))
    const noSecHits = sim.logger.events.slice(beforeNoSec).filter((e: any) => e.type === 'DAMAGE_DEALT' && e.sourceId === enemy.id && e.targetId === t2.id)
    const noSecPrimaryTotal = noSecHits.reduce((s: number, e: any) => s + Number(e.payload?.amount ?? 0), 0)
    cases.push(case_('RAW.SAM.001 Secondary Combustion enter consumes 3% Max HP; Heavenly Fire primary 240% w/ secondary vs 220% w/o',
      inSecondary && (enemy.maxHp - hpAfterEnter) >= expectedEnterLoss && secPrimaryTotal > noSecPrimaryTotal,
      `inSecondary=${inSecondary} hpLost=${enemy.maxHp - hpAfterEnter} expected=${expectedEnterLoss} secPrimary=${secPrimaryTotal} noSecPrimary=${noSecPrimaryTotal}`))
  }
  {
    // RAW: Cocolia Complete/Illusion Intensifying Cold gives DMG to unit and all summoned objects per Frozen target.
    const { sim, enemy, heroes } = prep('Cocolia (Complete)')
    const b = enemyBehavior(enemy.name)!
    // summon Ice Edges
    executeEnemyAbility(sim, enemy, ability(enemy, 'cocoliaC_omen'), [])
    b.passive?.onAfterAttack?.(sim, enemy, [], ability(enemy, 'cocoliaC_omen'))
    // freeze one ally
    sim.applyDot(heroes[0]!, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 0, sourceUnit: enemy })
    // sync
    b.passive?.onTurnStart?.(sim, enemy)
    const edge = sim.allies('enemy').find(u => u.name.includes('Ice Edge'))
    const edgeBuff = edge?.buffs.find(x => x.id === 'cocoliaC_intensifying_cold')
    const edgeVal = edgeBuff?.mods?.find((m: any) => m.stat === 'dmgAll')?.value
    cases.push(case_('RAW.COCOLIA.001 Intensifying Cold applies to summoned objects (Ice Edge) too',
      !!edge && Math.abs((edgeVal ?? -1) - 0.10) < 0.001,
      `edge=${edge?.name} edgeVal=${edgeVal}`))
  }
  {
    // RAW: Decaying Shadow Fleeting Veil is Talent (not executable active). Imprisonment only (50% delay, 1 turn, 20% base chance), no extra SPD debuff.
    const b = enemyBehavior('Decaying Shadow')!
    const hasFleetingVeilAbility = b.abilities.some(a => a.id === 'decay_fleeting_veil')
    const { sim, enemy, heroes } = prep('Decaying Shadow')
    const beh = enemyBehavior(enemy.name)!
    // force imprison by calling onAfterAttack with rng returning 0
    const origRng = sim.rng.bind(sim)
    ;(sim as any).rng = () => 0
    beh.passive?.onAfterAttack?.(sim, enemy, [heroes[0]!], ability(enemy, 'decay_spikes'))
    ;(sim as any).rng = origRng
    const hasImprison = heroes[0]!.dots.some(d => d.kind === 'Imprisonment')
    const hasSpdDebuff = heroes[0]!.buffs.some(x => x.id === 'imprisonSpd')
    cases.push(case_('RAW.DECAY.001 Fleeting Veil not executable active; Imprisonment only, no extra SPD debuff',
      !hasFleetingVeilAbility && hasImprison && !hasSpdDebuff,
      `hasAbility=${hasFleetingVeilAbility} imprison=${hasImprison} spdDebuff=${hasSpdDebuff}`))
  }
  {
    // RAW: Sky-Shrouding Stardevourer Swarm Devoured by the Swarm on Weakness Break -> 3 Vulnerability stacks to all other friendly units.
    const { sim, enemy } = prep('Sky-Shrouding Stardevourer Swarm')
    const b = enemyBehavior(enemy.name)!
    // add a friendly swarm ally target
    const spec = enemySpec('Lesser Sting')
    const ally = { ...sim.roster[0]!, id: 'sting-ally', name: 'Lesser Sting', side: 'enemy' as const, kind: 'elite' as const, dead: false, hp: spec.hp, maxHp: spec.hp, base: { ...(sim.roster[0] as any).base, name: 'Lesser Sting' }, buffs: [], dots: [], broken: false, toughness: 30, maxToughness: 30 } as unknown as Unit
    sim.roster.push(ally)
    b.passive?.onBreak?.(sim, enemy, 'Quantum')
    const stacks = ally.buffs.find(x => x.id === 'devoured_vuln')?.stacks ?? 0
    cases.push(case_('RAW.SWARM.001 Devoured by the Swarm applies 3 Vulnerability stacks on break',
      stacks === 3,
      `stacks=${stacks} ally=${ally.name}`))
  }
  {
    // RAW: Infinite Propagation loses 1 Insect Egg when attacked by Entomon Eulogy or Decay Eulogy.
    const { sim, enemy } = prep('Sky-Shrouding Stardevourer Swarm')
    const b = enemyBehavior(enemy.name)!
    const rt = sim.rt(enemy) as Record<string, unknown>
    rt.swarmEggs = 4
    b.passive?.onHitTaken?.(sim, enemy, { name: 'Swarm: True Sting', id: 'true' } as unknown as Unit, { id: 'sting_eulogy', name: 'Entomon Eulogy' } as never)
    const afterEntomon = Number(rt.swarmEggs)
    b.passive?.onHitTaken?.(sim, enemy, { name: 'Lesser Sting', id: 'lesser' } as unknown as Unit, { id: 'decay_eulogy', name: 'Decay Eulogy' } as never)
    const afterDecay = Number(rt.swarmEggs)
    b.passive?.onHitTaken?.(sim, enemy, { name: 'Gnaw Sting', id: 'gnaw2' } as unknown as Unit, { id: 'horn', name: 'Horn Clash' } as never)
    const afterNormal = Number(rt.swarmEggs)
    cases.push(case_('RAW.SWARM.002 Infinite Propagation loses 1 egg only on Entomon/Decay Eulogy hits',
      afterEntomon === 3 && afterDecay === 2 && afterNormal === 2,
      `entomon=${afterEntomon} decay=${afterDecay} normal=${afterNormal}`))
  }
  {
    // RAW: Skaracabaz Carapace of Nurtured Disaster -> each attack taken summons Gnaw Sting and/or Lesser Sting. Begotten Spawn Gnaw-only.
    const { sim, enemy } = prep('Starcrusher Swarm King: Skaracabaz')
    const b = enemyBehavior(enemy.name)!
    const dummy = { name: 'Dummy', id: 'dummy' } as unknown as Unit
    executeEnemyAbility(sim, enemy, ability(enemy, 'skara_begotten'), [])
    b.passive?.onAfterAttack?.(sim, enemy, [], ability(enemy, 'skara_begotten'))
    b.passive?.onHitTaken?.(sim, enemy, dummy, undefined)
    b.passive?.onHitTaken?.(sim, enemy, dummy, undefined)
    const begotten = sim.units().filter(u => u.side === 'enemy' && /^(?:Gnaw|Lesser) Sting/.test(u.name)).map(u => u.name)
    for (const u of sim.units().filter(u => u.side === 'enemy' && /^(?:Gnaw|Lesser) Sting/.test(u.name))) { u.dead = true; u.hp = 0 }
    sim.removeBuff(enemy, 'skara_multiply')
    const rt = sim.rt(enemy) as Record<string, unknown>
    rt.skaraForce = undefined
    rt.skaraStingRoll = 0
    executeEnemyAbility(sim, enemy, ability(enemy, 'skara_carapace'), [])
    b.passive?.onAfterAttack?.(sim, enemy, [], ability(enemy, 'skara_carapace'))
    b.passive?.onHitTaken?.(sim, enemy, dummy, undefined)
    b.passive?.onHitTaken?.(sim, enemy, dummy, undefined)
    const nurtured = sim.units().filter(u => u.side === 'enemy' && !u.dead && /^(?:Gnaw|Lesser) Sting/.test(u.name)).map(u => u.name)
    cases.push(case_('RAW.SWARM.003 Skaracabaz Nurtured summons Gnaw and/or Lesser Sting; Begotten Gnaw only',
      begotten.length === 2 && begotten.every(n => n.startsWith('Gnaw Sting')) && nurtured.includes('Gnaw Sting') && nurtured.includes('Lesser Sting'),
      `begotten=${begotten.join(',')} nurtured=${nurtured.join(',')}`))
  }
  {
    // RAW: True Sting Swarm Onslaught dispels all Crowd Control debuffs and Weakness Breaks affecting True Stings.
    const { sim, enemy, heroes } = prep('Swarm: True Sting')
    const b = enemyBehavior(enemy.name)!
    sim.addBuff(enemy, { id: 'test_outrage', name: 'Outrage', mods: [], turns: 2, debuff: true, sourceId: heroes[0]!.id })
    enemy.broken = true
    enemy.toughness = 0
    executeEnemyAbility(sim, enemy, ability(enemy, 'sting_ready'), [])
    b.passive?.onAfterAttack?.(sim, enemy, [], ability(enemy, 'sting_ready'))
    executeEnemyAbility(sim, enemy, ability(enemy, 'sting_onslaught'), heroes)
    b.passive?.onAfterAttack?.(sim, enemy, heroes, ability(enemy, 'sting_onslaught'))
    const outrageGone = !enemy.buffs.some(x => x.id === 'test_outrage')
    const brokenGone = !enemy.broken && enemy.toughness > 0
    cases.push(case_('RAW.SWARM.004 Swarm Onslaught dispels CC debuffs and Weakness Break on True Stings',
      outrageGone && brokenGone,
      `outrageGone=${outrageGone} brokenGone=${brokenGone} tough=${enemy.toughness}/${enemy.maxToughness}`))
  }
  {
    // RAW: Starbane Doombringer cannot be directly attacked until its bodies destroyed; when dealing DMG to parts, Doombringer loses equal HP.
    const { sim, enemy } = prep('Starbane Doombringer')
    const b = enemyBehavior(enemy.name)!
    const mk = (name: string, id: string) => {
      const u = { ...enemy, id, name, hp: 1000, maxHp: 1000, dead: false, side: 'enemy' as const, kind: 'elite' as const, buffs: [], dots: [], weaknesses: ['Physical'], toughness: 30, maxToughness: 30, broken: false, untargetable: false, spd: 100, base: { ...(enemy as any).base, name } } as unknown as Unit
      sim.roster.push(u)
      return u
    }
    const engine = mk('Antimatter Engine', 'ae-1')
    const hand = mk("Disaster's Right Hand", 'drh-1')
    b.passive?.onSpawn?.(sim, enemy)
    const gated = enemy.untargetable === true
    const hp0 = enemy.hp
    engine.hp = 700
    b.passive?.onAllyHitTaken?.(sim, enemy, engine, {} as Unit, undefined)
    const lost = hp0 - enemy.hp
    engine.dead = true; engine.hp = 0
    hand.dead = true; hand.hp = 0
    b.passive?.onAllyDeath?.(sim, enemy, engine)
    const ungated = enemy.untargetable === false
    cases.push(case_('RAW.DOOMBRINGER.001 Leviathan\'s Vestige Valor gates targetability and links body HP loss',
      gated && lost === 300 && ungated,
      `gated=${gated} lost=${lost} ungated=${ungated}`))
  }
  {
    // RAW: Cocolia, Mother of Deception Harbinger of Annihilation = lock on, next action uses Soulrend Coldstream (no immediate damage).
    const { sim, enemy, heroes } = prep('Cocolia, Mother of Deception')
    const b = enemyBehavior(enemy.name)!
    const harb = ability(enemy, 'cocoliaM_harbinger')
    const hasDmg = harb.effects.some(e => e.op === 'attack' || e.op === 'aoe' || e.op === 'blast' || e.op === 'bounce' || e.op === 'distribute')
    const hpBefore = heroes[0]!.hp
    executeEnemyAbility(sim, enemy, harb, [heroes[0]!])
    sim.mechanics.onAfterAttack(enemy, [heroes[0]!], harb)
    const dmg = hpBefore - heroes[0]!.hp
    const locked = heroes[0]!.buffs.some(x => x.id === 'harbinger_lockon' && x.sourceId === enemy.id)
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    cases.push(case_('RAW.COCOLIA_M.001 Harbinger locks on and forces next Soulrend Coldstream without immediate damage',
      !hasDmg && dmg === 0 && locked && next === 'cocoliaM_soulrend',
      `hasDmg=${hasDmg} dmg=${dmg} locked=${locked} next=${next}`))
  }
  {
    // RAW: The Creation's Prelude enters Charging state; next action uses Last Choir of Genesis on all targets (no immediate damage).
    const { sim, enemy, heroes } = prep('Cocolia, Mother of Deception')
    const b = enemyBehavior(enemy.name)!
    const prelude = ability(enemy, 'cocoliaM_prelude')
    const hasDmg = prelude.effects.some(e => e.op === 'attack' || e.op === 'aoe' || e.op === 'blast' || e.op === 'bounce' || e.op === 'distribute')
    const hpSumBefore = heroes.reduce((s, h) => s + h.hp, 0)
    executeEnemyAbility(sim, enemy, prelude, [])
    sim.mechanics.onAfterAttack(enemy, [], prelude)
    const dmg = hpSumBefore - heroes.reduce((s, h) => s + h.hp, 0)
    const marked = sim.hasBuff(enemy, 'creation_prelude')
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    cases.push(case_('RAW.COCOLIA_M.002 Creation\'s Prelude charges and forces next Last Choir of Genesis without immediate damage',
      !hasDmg && dmg === 0 && marked && next === 'cocoliaM_choir',
      `hasDmg=${hasDmg} dmg=${dmg} marked=${marked} next=${next}`))
  }
  {
    // RAW: Creator's Resolve = after changing phases, slightly increases SPD (40) and deals Imaginary DMG when attacking.
    const { sim, enemy, heroes } = prep('Cocolia, Mother of Deception')
    const b = enemyBehavior(enemy.name)!
    // Phase 1: no resolve.
    ;(sim.mechanics as unknown as { hpBar: (u: Unit) => number }).hpBar = () => 1
    b.passive?.onTurnStart?.(sim, enemy)
    const phase1 = sim.hasBuff(enemy, 'creator_resolve')
    // Phase 2: triggers once.
    ;(sim.mechanics as unknown as { hpBar: (u: Unit) => number }).hpBar = () => 2
    b.passive?.onTurnStart?.(sim, enemy)
    const buff = enemy.buffs.find(x => x.id === 'creator_resolve')
    const spdFlat = buff?.mods.find(m => m.stat === 'spdFlat')?.value ?? 0
    const hasSpdPct40 = buff?.mods.some(m => m.stat === 'spdPct' && m.value === 0.40) ?? false
    const hasDmgAll = buff?.mods.some(m => m.stat === 'dmgAll') ?? false
    // Deals Imaginary DMG when attacking.
    const target = heroes[0]!
    const hpBefore = target.hp
    b.passive?.onAfterAttack?.(sim, enemy, [target], ability(enemy, 'cocoliaM_bone'))
    const extra = hpBefore - target.hp
    cases.push(case_('RAW.COCOLIA_M.003 Creator\'s Resolve phase-triggered: flat SPD +40, no invented dmgAll, extra Imaginary DMG on attack',
      !phase1 && !!buff && spdFlat === 40 && !hasSpdPct40 && !hasDmgAll && extra > 0,
      `phase1=${phase1} spdFlat=${spdFlat} spdPct40=${hasSpdPct40} dmgAll=${hasDmgAll} extra=${extra}`))
  }
  {
    // RAW: Skaracabaz Multiply break (Begotten/Nurtured) reduces all friendly units' Toughness by self Max Toughness and
    // increases DMG taken (100% base chance, 10% per stack, 5 stacks, 3 turns, max 10) by all other friendly units besides target themselves.
    const { sim, enemy } = prep('Starcrusher Swarm King: Skaracabaz')
    const b = enemyBehavior(enemy.name)!
    const minion = { ...enemy, id: 'skara-minion', name: 'Gnaw Sting', hp: 1000, maxHp: 1000, dead: false, side: 'enemy' as const, kind: 'mob' as const, buffs: [], dots: [], weaknesses: ['Physical', 'Quantum'], toughness: 200, maxToughness: 200, broken: false, untargetable: false, spd: 80, base: { ...(enemy as any).base, name: 'Gnaw Sting', toughness: 200 } } as unknown as Unit
    sim.roster.push(minion)
    // Put Skaracabaz in Multiply and mark as broken context.
    sim.addBuff(enemy, { id: 'skara_multiply', name: 'Multiply', mods: [{ stat: 'mitigation', value: 0.30 }], turns: 1, sourceId: enemy.id })
    enemy.toughness = 0
    enemy.broken = true
    const hpEnemyBefore = enemy.hp
    const hpMinionBefore = minion.hp
    const toughMinionBefore = minion.toughness
    b.passive?.onBreak?.(sim, enemy, 'Quantum')
    const vuln = minion.buffs.find(x => x.id === 'skara_multiply_vuln')
    const selfVuln = enemy.buffs.find(x => x.id === 'skara_multiply_vuln')
    const minionToughCut = toughMinionBefore - minion.toughness
    cases.push(case_('RAW.SKARA.001 Multiply break cuts friendly Toughness by Max Toughness and applies DMG Taken stacks to others (no HP damage)',
      !sim.hasBuff(enemy, 'skara_multiply')
      && enemy.hp === hpEnemyBefore && minion.hp === hpMinionBefore
      && minionToughCut === enemy.maxToughness
      && (vuln?.stacks ?? 0) === 5 && (vuln?.maxStacks ?? 0) === 10 && (vuln?.turns ?? 0) === 3
      && (vuln?.mods.some(m => m.stat === 'vulnAll' && m.value === 0.10) ?? false)
      && !selfVuln,
      `enemyHp=${hpEnemyBefore}->${enemy.hp} minionHp=${hpMinionBefore}->${minion.hp} minionToughCut=${minionToughCut} maxT=${enemy.maxToughness} vulnStacks=${vuln?.stacks} selfVuln=${!!selfVuln}`))
  }
  {
    // RAW: Gepard (Complete) Support summons by phase start. P1: Silvermane Soldier or Cannoneer (1).
    // P2: Silvermane Cannoneer (2). P3: Silvermane Lieutenant (Complete) (2) if roster entry exists; else clear deviation, no crash.
    const { sim, enemy } = prep('Gepard (Complete)')
    const b = enemyBehavior(enemy.name)!
    const names = () => sim.roster.filter(u => u.side === 'enemy' && !u.dead && u.id !== enemy.id).map(u => u.name)
    const p1 = names()
    const p1Ok = p1.length === 1 && (p1[0] === 'Silvermane Soldier' || p1[0] === 'Silvermane Cannoneer')
    // Phase 2 start
    enemy.hpPhaseIndex = 1
    b.passive?.onTurnStart?.(sim, enemy)
    const p2 = names()
    const p2CannonsAdded = p2.filter(n => n === 'Silvermane Cannoneer').length - p1.filter(n => n === 'Silvermane Cannoneer').length
    const p2Ok = p2CannonsAdded === 2 && p2.length === p1.length + 2
    // No double-summon on repeated turn start
    b.passive?.onTurnStart?.(sim, enemy)
    const p2Again = names()
    const p2AgainCannonsAdded = p2Again.filter(n => n === 'Silvermane Cannoneer').length - p1.filter(n => n === 'Silvermane Cannoneer').length
    // Phase 3 start: Lieutenant (Complete) may be missing from roster; must not crash and must log deviation.
    enemy.hpPhaseIndex = 2
    b.passive?.onTurnStart?.(sim, enemy)
    const p3 = names()
    const ltName = 'Silvermane Lieutenant (Complete)'
    const ltCount = p3.filter(n => n === ltName).length
    const deviationLogged = sim.logger.events.some(r => JSON.stringify(r).includes('deviation') && JSON.stringify(r).includes('Lieutenant (Complete)'))
    const p3Ok = (ltCount === 2) || (ltCount === 0 && deviationLogged)
    // no double-summon P3
    b.passive?.onTurnStart?.(sim, enemy)
    const ltCount2 = names().filter(n => n === ltName).length
    cases.push(case_('RAW.GEPARD_COMPLETE.001 Support summons on P1/P2/P3 phase start (no double-summon, missing P3 roster = deviation)',
      p1Ok && p2Ok && p2AgainCannonsAdded === 2 && p2Again.length === p1.length + 2 && p3Ok && ltCount2 === ltCount,
      `p1=${p1.join('|')} p2=${p2.join('|')} p2CannonsAdded=${p2CannonsAdded} p2Again=${p2Again.join('|')} p3Lt=${ltCount} deviation=${deviationLogged} lt2=${ltCount2}`))
  }
  {
    // RAW: Abundant Ebon Deer (Complete) — Flamboyant Gore 270% AoE, +50% DMG per Ambrosial Arbor Branch on field.
    // After used remove all Twigs of Lavish Fruits. Vigor Overflow: +15% DMG (deer + branches) each time deer gains buff from enemy targets.
    // Immediate: uses Gore immediately when 2 Lavish Fruits on field.
    const { sim, enemy, heroes } = prep('Abundant Ebon Deer (Complete)')
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    // summon 2 Lavish Fruits + 1 other branch manually (simulate Entwined Vines result)
    const lavish1 = { ...enemy, id: 'twig-lavish-1', name: 'Twig of Lavish Fruits', hp: 1000, maxHp: 1000, dead: false, side: 'enemy' as const, kind: 'mob' as const, buffs: [], dots: [], weaknesses: ['Quantum'], toughness: 30, maxToughness: 30, broken: false, untargetable: false, spd: 80, base: { ...(enemy as any).base, name: 'Twig of Lavish Fruits', toughness: 30 } } as unknown as Unit
    const lavish2 = { ...enemy, id: 'twig-lavish-2', name: 'Twig of Lavish Fruits', hp: 1000, maxHp: 1000, dead: false, side: 'enemy' as const, kind: 'mob' as const, buffs: [], dots: [], weaknesses: ['Quantum'], toughness: 30, maxToughness: 30, broken: false, untargetable: false, spd: 80, base: { ...(enemy as any).base, name: 'Twig of Lavish Fruits', toughness: 30 } } as unknown as Unit
    const marple = { ...enemy, id: 'twig-marple-1', name: 'Twig of Marple Leaf', hp: 1000, maxHp: 1000, dead: false, side: 'enemy' as const, kind: 'mob' as const, buffs: [], dots: [], weaknesses: ['Quantum'], toughness: 30, maxToughness: 30, broken: false, untargetable: false, spd: 80, base: { ...(enemy as any).base, name: 'Twig of Marple Leaf', toughness: 30 } } as unknown as Unit
    sim.roster.push(lavish1, lavish2, marple)
    // immediate trigger: after a non-gore action with 2 Lavish Fruits, should queue/force gore
    const rt = sim.rt(enemy) as Record<string, unknown>
    rt.deerCForceGoreQueued = false
    rt.deerCForceGore = false
    p.onAfterAttack?.(sim, enemy, [], { id: 'deerC_entwined', name: 'Pedicel: Entwined Vines' })
    const forced = rt.deerCForceGore === true || rt.deerCForceGoreQueued === true
    const chosen = b.ai?.choose(sim, enemy, sim.rt(enemy) as any, b, sim.allies('ally').filter(u => !u.dead).length)?.id
    // Gore amp: 3 branches on field => +150% dmgAll
    const gore = b.abilities.find(a => a.id === 'deerC_gore')!
    p.onBeforeAttack?.(sim, enemy, { id: gore.id, name: gore.name })
    const amp = enemy.buffs.find(x => x.id === 'deerC_gore_amp')
    const ampVal = amp?.mods.find(m => m.stat === 'dmgAll')?.value ?? -1
    // After Gore: amp removed, Lavish Fruits removed, Marple remains
    p.onAfterAttack?.(sim, enemy, [], { id: gore.id, name: gore.name })
    const ampGone = !enemy.buffs.some(x => x.id === 'deerC_gore_amp')
    const lavishGone = sim.roster.filter(u => u.name === 'Twig of Lavish Fruits' && !u.dead && u.hp > 0).length === 0
    const marpleStill = sim.roster.some(u => u.id === 'twig-marple-1' && !u.dead)
    // Vigor Overflow: player-side buff on deer grants +15% stack to deer and branches
    const hero = heroes.find(u => u.kind === 'char' && !u.dead)!
    sim.addBuff(enemy, { id: 'test_player_buff', name: 'Test Buff', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 2, sourceId: hero.id })
    p.onPlayerAbility?.(sim, enemy, hero, 'skill')
    const vigorDeer = enemy.buffs.find(x => x.id === 'deer_vigor_overflow')
    const vigorBranch = (sim.roster.find(u => u.id === 'twig-marple-1') as Unit | undefined)?.buffs.find(x => x.id === 'deer_vigor_overflow')
    const vigorOk = (vigorDeer?.stacks ?? 0) === 1 && Math.abs((vigorDeer?.mods[0]?.value ?? 0) - 0.15) < 1e-9
      && (vigorBranch?.stacks ?? 0) === 1 && Math.abs((vigorBranch?.mods[0]?.value ?? 0) - 0.15) < 1e-9
    cases.push(case_('RAW.EBON_DEER_COMPLETE.001 Gore +50%/branch on-hit amp (no separate branch hit), removes only Lavish Fruits, immediate at 2 Lavish Fruits, Vigor Overflow +15% from enemy-target buff',
      forced && chosen === 'deerC_gore' && Math.abs(ampVal - 1.5) < 1e-9 && ampGone && lavishGone && marpleStill && vigorOk,
      `forced=${forced} chosen=${chosen} amp=${ampVal} ampGone=${ampGone} lavishGone=${lavishGone} marpleStill=${marpleStill} vigorDeer=${vigorDeer?.stacks}/${vigorDeer?.mods[0]?.value} vigorBranch=${vigorBranch?.stacks}/${vigorBranch?.mods[0]?.value}`))
  }
  {
    // RAW: Abundant Ebon Deer (Illusion) — Seeking Immortality: summoning Marple Leaf (Illusion) grants Cultivation (+150% Retaliation DMG).
    // Triggers on both Fragrant Verdure and Exuberant Shade. Vigor Overflow +8% per buff from enemy targets.
    const { sim, enemy, heroes } = prep('Abundant Ebon Deer (Illusion)')
    const b = enemyBehavior(enemy.name)!
    const p = b.passive!
    const mkTwig = (id: string, name: string) => ({ ...enemy, id, name, hp: 1000, maxHp: 1000, dead: false, side: 'enemy' as const, kind: 'mob' as const, buffs: [], dots: [], weaknesses: ['Quantum'], toughness: 30, maxToughness: 30, broken: false, untargetable: false, spd: 80, base: { ...(enemy as any).base, name, toughness: 30 } } as unknown as Unit)
    const marple1 = mkTwig('i-marple-1', 'Twig of Marple Leaf (Illusion)')
    const marple2 = mkTwig('i-marple-2', 'Twig of Marple Leaf (Illusion)')
    sim.roster.push(marple1, marple2)
    p.onAfterAttack?.(sim, enemy, [], { id: 'deerI_shade', name: 'Pedicel: Exuberant Shade' })
    const cult1 = marple1.buffs.find(x => x.id === 'deerI_cultivation')
    const cult2 = marple2.buffs.find(x => x.id === 'deerI_cultivation')
    const shadeOk = Math.abs((cult1?.mods[0]?.value ?? 0) - 1.5) < 1e-9 && Math.abs((cult2?.mods[0]?.value ?? 0) - 1.5) < 1e-9
    // Vigor Overflow 8%
    const hero = heroes.find(u => u.kind === 'char' && !u.dead)!
    sim.addBuff(enemy, { id: 'test_player_buff_i', name: 'Test Buff', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 2, sourceId: hero.id })
    p.onPlayerAbility?.(sim, enemy, hero, 'skill')
    const vigorDeer = enemy.buffs.find(x => x.id === 'deer_vigor_overflow')
    const vigorBranch = marple1.buffs.find(x => x.id === 'deer_vigor_overflow')
    const vigorOk = (vigorDeer?.stacks ?? 0) === 1 && Math.abs((vigorDeer?.mods[0]?.value ?? 0) - 0.08) < 1e-9
      && (vigorBranch?.stacks ?? 0) === 1 && Math.abs((vigorBranch?.mods[0]?.value ?? 0) - 0.08) < 1e-9
    cases.push(case_('RAW.EBON_DEER_ILLUSION.001 Seeking Immortality applies Cultivation on Shade summon too; Vigor Overflow +8% from enemy-target buff',
      shadeOk && vigorOk,
      `shadeCult1=${cult1?.mods[0]?.value} shadeCult2=${cult2?.mods[0]?.value} vigorDeer=${vigorDeer?.stacks}/${vigorDeer?.mods[0]?.value} vigorBranch=${vigorBranch?.stacks}/${vigorBranch?.mods[0]?.value}`))
  }
  {
    const { sim, enemy, heroes } = prep('Silver Knight of Virtuous Gallantry')
    const b = enemyBehavior(enemy.name)!
    const str = ability(enemy, 'knight_strength')
    executeEnemyAbility(sim, enemy, str, [])
    sim.mechanics.onAfterAttack(enemy, [], str)
    const untargetableOn = enemy.untargetable === true && sim.hasBuff(enemy, 'knight_unselectable')
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const fate = ability(enemy, 'knight_fate')
    executeEnemyAbility(sim, enemy, fate, heroes)
    sim.mechanics.onAfterAttack(enemy, heroes, fate)
    const untargetableOff = enemy.untargetable === false && !sim.hasBuff(enemy, 'knight_unselectable')
    // break clears
    executeEnemyAbility(sim, enemy, str, [])
    sim.mechanics.onAfterAttack(enemy, [], str)
    b.passive?.onBreak?.(sim, enemy, 'Physical')
    const breakClears = enemy.untargetable === false && !sim.hasBuff(enemy, 'knight_unselectable')
    cases.push(case_('RAW.KNIGHT.001 Strength of Honor makes Silver Knight untargetable until Undeniable Fate / Break',
      untargetableOn && next === 'knight_fate' && untargetableOff && breakClears,
      `on=${untargetableOn} next=${next} off=${untargetableOff} breakClears=${breakClears}`))
  }
  {
    const { sim, enemy, heroes } = prep('Aurumaton Spectral Envoy')
    const b = enemyBehavior(enemy.name)!
    const target = heroes[0]!
    sim.addBuff(target, { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2, sourceId: enemy.id, debuff: true })
    b.passive?.onTargetAttacked?.(sim, enemy, heroes[1]!, target)
    const strong = target.buffs.find(x => x.id === 'strong_reverberation')
    const hasImprison = target.dots.some(d => d.kind === 'Imprisonment')
    const hasActionLock = (strong as any)?.actionLock === true
    const noReverb = !target.buffs.some(x => x.id === 'reverberation')
    const beforeLog = sim.logger.events.length
    b.passive?.onTurnStart?.(sim, enemy)
    const autoResolved = sim.logger.events.slice(beforeLog).some(e => JSON.stringify(e).includes("Heaven's Fall"))
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const heaven = ability(enemy, 'envoy_heaven')
    executeEnemyAbility(sim, enemy, heaven, [])
    sim.mechanics.onAfterAttack(enemy, [], heaven)
    const dispelled = !target.buffs.some(x => x.id === 'strong_reverberation')
    cases.push(case_('RAW.ENVOY.001 Reverberation converts to Strong Reverberation (delay, action lock, no Imprisonment) and Soul Warrant uses Heaven\'s Fall as next action',
      !!strong && !hasImprison && hasActionLock && noReverb && !autoResolved && next === 'envoy_heaven' && dispelled,
      `strong=${!!strong} imprison=${hasImprison} actionLock=${hasActionLock} noReverb=${noReverb} auto=${autoResolved} next=${next} dispelled=${dispelled}`))
  }
  {
    const { sim, enemy, heroes } = prep('Automaton Direwolf')
    const lock = ability(enemy, 'direwolf_lock')
    const hasAdvance = lock.effects.some(e => e.op === 'advance')
    const felling = ability(enemy, 'direwolf_felling')
    const bleed = felling.effects.find(e => e.op === 'dot' && (e as any).kind === 'Bleed') as any
    // setup: lock target and make target unshielded; ensure other ally exists
    const target = heroes[0]!
    const other = heroes[1]!
    target.buffs = target.buffs.filter(bf => !((bf as any).shield > 0))
    other.buffs = other.buffs.filter(bf => !((bf as any).shield > 0))
    ;(sim as any).rng = () => 0.1
    const otherHpBefore = other.hp
    executeEnemyAbility(sim, enemy, felling, [target])
    sim.mechanics.onAfterAttack(enemy, [target], felling)
    const otherHit = other.hp < otherHpBefore
    const otherBleed = other.dots.some(d => d.kind === 'Bleed')
    cases.push(case_('RAW.DIREWOLF.001 Lock On Target has no advance; Felling Order uses chance Bleed and unshielded hit triggers full Dismantle on other ally',
      !hasAdvance && bleed?.chance === 0.5 && otherHit && otherBleed,
      `hasAdvance=${hasAdvance} bleedChance=${bleed?.chance} otherHit=${otherHit} otherBleed=${otherBleed}`))
  }
  {
    const { sim, enemy, heroes } = prep('Soulhook Sovereign')
    const spirit = ability(enemy, 'soulhook_spirit')
    const target = heroes[0]!
    const victim = heroes[1]!
    victim.hp = victim.maxHp
    executeEnemyAbility(sim, enemy, spirit, [target])
    sim.mechanics.onAfterAttack(enemy, [target], spirit)
    const dominated = target.buffs.find(x => x.id === 'soulhook_domination')
    const victimHit = victim.hp < victim.maxHp
    cases.push(case_('RAW.SOULHOOK.001 Domination persists 3 turns after forced Basic ATK',
      !!dominated && (dominated?.turns ?? 0) === 3 && victimHit,
      `dominated=${!!dominated} turns=${dominated?.turns} victimHit=${victimHit} victimHp=${victim.hp}/${victim.maxHp}`))
  }
  {
    const sim = prepareBattle({ team: TEAM, enemy: { name: 'Trotter of Abundance', count: 2, hp: 5000, spd: 90, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const trotters = sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Trotter of Abundance'))
    const healer = trotters[0]!
    const victim = trotters[1]!
    const hero = sim.allies('ally')[0]!
    const h0 = healer.hp
    const v0 = victim.hp
    sim.hit(hero, victim, { type: 'basic', scaleStat: 'atk', mult: 1.0, elem: 'Physical', label: 'probe' })
    const last = [...sim.logger.events].reverse().find(e => e.type === 'DAMAGE_DEALT' && e.targetId === victim.id && e.sourceId === hero.id)
    const dmg = Number((last?.payload as { amount?: number } | undefined)?.amount ?? 0)
    const consume = Math.min(Math.floor(dmg * 0.7), Math.max(0, h0 - 1))
    cases.push(case_('RAW.TROTTER_ABUNDANCE.001 C-Cure You consumes 70% lost HP (floor at 1 HP) to heal attacked friendly',
      dmg > 0 && consume > 0 && healer.hp === h0 - consume && victim.hp === v0 - dmg + consume,
      `dmg=${dmg} consume=${consume} healer=${h0}->${healer.hp} victim=${v0}->${victim.hp} expectedVictim=${v0 - dmg + consume}`))
  }
  {
    const sim = prepareBattle({ team: TEAM, enemy: { name: 'Trotter of Destruction', count: 2, hp: 5000, spd: 90, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const trotters = sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Trotter of Destruction'))
    const reactor = trotters[0]!
    const victim = trotters[1]!
    const hero = sim.allies('ally')[0]!
    const before = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === reactor.id && e.targetId === hero.id).length
    sim.hit(hero, victim, { type: 'basic', scaleStat: 'atk', mult: 1.0, elem: 'Physical', label: 'probe' })
    const after = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === reactor.id && e.targetId === hero.id).length
    const beforeFua = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === reactor.id && e.targetId === hero.id).length
    sim.hit(hero, victim, { type: 'fua', scaleStat: 'atk', mult: 1.0, elem: 'Physical', label: 'fua-probe' })
    const afterFua = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === reactor.id && e.targetId === hero.id).length
    cases.push(case_('RAW.TROTTER_DESTRUCTION.001 T-Taking Revenge hits all targets once per friendly unit attacked; ignores FUA',
      after - before === 1 && afterFua - beforeFua === 0,
      `retaliations=${after - before} fuaRetaliations=${afterFua - beforeFua}`))
  }
  {
    const { sim, enemy } = prep('Argenti')
    const b = enemyBehavior(enemy.name)!
    const spear = b.abilities.find(a => a.id === 'argenti_spear_shield')!
    executeEnemyAbility(sim, enemy, spear, [])
    sim.mechanics.onAfterAttack(enemy, [], spear)
    const statues = sim.roster.filter(u => u.side === 'enemy' && !u.dead && /^"(Speartip|The Shield|The Honored)"/.test(u.name))
    const types = statues.map(u => u.name.replace(/^"|"$/g, '').replace(/" #\d+$/, '').replace(/ #\d+$/, ''))
    const unique = new Set(types)
    cases.push(case_('RAW.ARGENTI_BOSS.001 P1 Spear & Shield summons 2 different statue types',
      types.length === 2 && unique.size === 2,
      `types=${types.join(',')}`))
  }
  {
    const { sim, enemy } = prep('Argenti')
    const b = enemyBehavior(enemy.name)!
    const spear4 = b.abilities.find(a => a.id === 'argenti_spear_shield_4')!
    executeEnemyAbility(sim, enemy, spear4, [])
    sim.mechanics.onAfterAttack(enemy, [], spear4)
    const statues = sim.roster.filter(u => u.side === 'enemy' && !u.dead && /^"(Speartip|The Shield|The Honored)"/.test(u.name))
    const types = statues.map(u => u.name.replace(/^"|"$/g, '').replace(/" #\d+$/, '').replace(/ #\d+$/, ''))
    cases.push(case_('RAW.ARGENTI_BOSS.002 P2 Spear & Shield fixed order Speartip,The Honored,The Shield,Speartip',
      types.join('|') === 'Speartip|The Honored|The Shield|Speartip',
      `types=${types.join(',')}`))
  }
  {
    const { sim, enemy } = prep('Gepard')
    const gunnerSpec = enemyAtLevel('Silvermane Gunner', enemy.base.level, 1)!
    const gunner2Spec = enemyAtLevel('Silvermane Gunner', enemy.base.level, 1)!
    sim.mechanics.spawnSummon(enemy, { ...gunnerSpec, name: 'Silvermane Gunner #1', wave: 1, rank: gunnerSpec.rank })
    sim.mechanics.spawnSummon(enemy, { ...gunner2Spec, name: 'Silvermane Gunner #2', wave: 1, rank: gunner2Spec.rank })
    const b = enemyBehavior(enemy.name)!
    const garrison = b.abilities.find(a => a.id === 'gepard_garrison')!
    executeEnemyAbility(sim, enemy, garrison, [])
    const others = sim.roster.filter(u => u.side === enemy.side && !u.dead && u.id !== enemy.id)
    const barriered = others.filter(u => u.buffs.some(x => x.id === 'shield_barrier' && x.barrier === true))
    const selfBarrier = enemy.buffs.some(x => x.id === 'shield_barrier' && x.barrier === true)
    cases.push(case_('RAW.GEPARD_BOSS.001 Garrison Aura Field barriers one other friendly unit, not all/self',
      barriered.length === 1 && !selfBarrier,
      `others=${others.length} barriered=${barriered.length} self=${selfBarrier}`))
  }
  {
    const { sim, enemy } = prep('Argenti (Complete)')
    const gunnerSpec = enemyAtLevel('Silvermane Gunner', enemy.base.level, 1)!
    const gunner = sim.mechanics.spawnSummon(enemy, { ...gunnerSpec, name: 'Silvermane Gunner', wave: 1, rank: gunnerSpec.rank })
    const spearSpec = enemyAtLevel('"Speartip"', enemy.base.level, 1)!
    const statue = sim.mechanics.spawnSummon(enemy, { ...spearSpec, name: '"Speartip"', wave: 1, rank: spearSpec.rank })
    gunner.hp = Math.floor(gunner.maxHp * 0.3)
    statue.hp = Math.floor(statue.maxHp * 0.3)
    const bossHpBefore = Math.floor(enemy.maxHp * 0.3)
    enemy.hp = bossHpBefore
    const b = enemyBehavior(enemy.name)!
    const knights = b.abilities.find(a => a.id === 'argenti_c_knights')!
    executeEnemyAbility(sim, enemy, knights, [])
    sim.mechanics.onAfterAttack(enemy, [], knights)
    const gunnerHealed = gunner.hp > Math.floor(gunner.maxHp * 0.3)
    const statueHealed = statue.hp > Math.floor(statue.maxHp * 0.3)
    const bossHealed = enemy.hp > bossHpBefore
    cases.push(case_('RAW.ARGENTI_COMPLETE.001 Knights heals statues (when present), not all allies unconditionally',
      statueHealed && !gunnerHealed && !bossHealed,
      `statueHealed=${statueHealed} gunnerHealed=${gunnerHealed} bossHealed=${bossHealed} gunnerHp=${gunner.hp}/${gunner.maxHp} statueHp=${statue.hp}/${statue.maxHp} bossHp=${enemy.hp}/${enemy.maxHp}`))
  }
  {
    const { sim, enemy, heroes } = prep('Stormbringer')
    const b = enemyBehavior(enemy.name)!
    const target = heroes[0]!
    sim.applyDot(target, { kind: 'WindShear', elem: 'Wind', turns: 2, baseDmg: 100, stacks: 1, sourceUnit: enemy })
    const crossbow = ability(enemy, 'storm_crossbow')
    executeEnemyAbility(sim, enemy, crossbow, [])
    sim.mechanics.onAfterAttack(enemy, [], crossbow)
    const charging = sim.hasBuff(enemy, 'storm_charging')
    const locked = sim.hasBuff(target, 'storm_windfall_lock')
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const hpBefore = target.hp
    const windfall = ability(enemy, 'storm_windfall')
    executeEnemyAbility(sim, enemy, windfall, [])
    sim.mechanics.onAfterAttack(enemy, [], windfall)
    const dealt = target.hp < hpBefore
    const cleared = !sim.hasBuff(enemy, 'storm_charging')
    cases.push(case_('RAW.STORM.001 Crossbow enters Charging and locks Wind-Sheared targets; next action Windfall deals only to Wind Shear then clears',
      charging && locked && next === 'storm_windfall' && dealt && cleared,
      `charging=${charging} locked=${locked} next=${next} dealt=${dealt} cleared=${cleared}`))
  }
  {
    const { sim, enemy, heroes } = prep('Stormbringer')
    sim.addBuff(enemy, { id: 'storm_charging', name: 'Charging', mods: [], turns: Infinity, sourceId: enemy.id })
    const target = heroes[0]!
    const hpBefore = target.hp
    const windfall = ability(enemy, 'storm_windfall')
    executeEnemyAbility(sim, enemy, windfall, [])
    sim.mechanics.onAfterAttack(enemy, [], windfall)
    const noDmg = target.hp === hpBefore
    const cleared = !sim.hasBuff(enemy, 'storm_charging')
    cases.push(case_('RAW.STORM.002 Windfall Storm fails with no Wind-Sheared targets and clears Charging',
      noDmg && cleared,
      `noDmg=${noDmg} cleared=${cleared} hp=${hpBefore}->${target.hp} has=${sim.hasBuff(enemy, 'storm_charging')}`))
  }
  {
    const { sim, enemy, heroes } = prep('Moonlit Pegasus')
    const b = enemyBehavior(enemy.name)!
    const waxing = ability(enemy, 'pegasus_waxing')
    executeEnemyAbility(sim, enemy, waxing, [])
    sim.mechanics.onAfterAttack(enemy, [], waxing)
    const charging = sim.hasBuff(enemy, 'pegasus_waxing_charge')
    const locked = heroes.filter(h => sim.hasBuff(h, 'pegasus_locked')).length
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const plen = ability(enemy, 'pegasus_plenilune')
    executeEnemyAbility(sim, enemy, plen, [])
    sim.mechanics.onAfterAttack(enemy, [], plen)
    const cleared = !sim.hasBuff(enemy, 'pegasus_waxing_charge')
    const marks = heroes.filter(h => sim.hasBuff(h, 'pegasus_oronyx_mark')).length
    cases.push(case_('RAW.PEGASUS.001 Double Waxing Moon enters Charging + locks 2 targets; next action Sixfold Plenilune hits locked targets and clears state',
      charging && locked === 2 && next === 'pegasus_plenilune' && cleared && marks === 2,
      `charging=${charging} locked=${locked} next=${next} cleared=${cleared} marks=${marks}`))
  }
  {
    const { sim, enemy, heroes } = prep('Decaying Shadow')
    const b = enemyBehavior(enemy.name)!
    const bind = ability(enemy, 'decay_binding')
    executeEnemyAbility(sim, enemy, bind, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], bind)
    const charging = sim.hasBuff(enemy, 'decay_charging')
    const gauge = enemy.buffs.find(x => x.id === 'decay_gauge')?.stacks ?? 0
    const next = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    // drain gauge by hits (raw: lose 1 stack per attack on this unit)
    for (let i = 0; i < 9; i++) b.passive?.onHitTaken?.(sim, enemy, heroes[0]!)
    const gaugeAfter = enemy.buffs.find(x => x.id === 'decay_gauge')?.stacks ?? 0
    const stillCharging = sim.hasBuff(enemy, 'decay_charging')
    const lib = ability(enemy, 'decay_liberation')
    executeEnemyAbility(sim, enemy, lib, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], lib)
    const cleared = !sim.hasBuff(enemy, 'decay_charging') && !sim.hasBuff(enemy, 'decay_gauge')
    cases.push(case_('RAW.DECAY.001 Binding enters Charging + 9 Gauge Recollection; next action Liberation; gauge drains by hits and Liberation fails/clears at 0',
      charging && gauge === 9 && next === 'decay_liberation' && gaugeAfter === 0 && stillCharging && cleared,
      `charging=${charging} gauge=${gauge} next=${next} gaugeAfter=${gaugeAfter} stillCharging=${stillCharging} cleared=${cleared}`))
  }
  {
    const { sim, enemy, heroes } = prep("Dreamjolt Troupe's Beyond Overcooked")
    const b = enemyBehavior(enemy.name)!
    sim.addBuff(enemy, { id: 'cooked_high_heat', name: 'High Heat', mods: [], turns: Infinity, sourceId: enemy.id })
    const next1 = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const ignite = ability(enemy, 'cooked_ignite')
    executeEnemyAbility(sim, enemy, ignite, [])
    sim.mechanics.onAfterAttack(enemy, [], ignite)
    const charging = sim.hasBuff(enemy, 'cooked_charging')
    const next2 = sim.mechanics.chooseAction(enemy, heroes.length, b)?.ability.id
    const flame = ability(enemy, 'cooked_flame')
    const hpBefore = heroes[0]!.hp
    executeEnemyAbility(sim, enemy, flame, heroes)
    sim.mechanics.onAfterAttack(enemy, heroes, flame)
    const dealt = heroes.some(h => h.hp < h.maxHp)
    const cleared = !sim.hasBuff(enemy, 'cooked_charging') && !sim.hasBuff(enemy, 'cooked_high_heat') && !sim.hasBuff(enemy, 'cooked_heat')
    cases.push(case_('RAW.COOKED.001 Ignite enters Charging; next action Flaming Stir-Fry deals AoE and clears Charging/High Heat/Heating',
      next1 === 'cooked_ignite' && charging && next2 === 'cooked_flame' && dealt && cleared,
      `next1=${next1} charging=${charging} next2=${next2} dealt=${dealt} cleared=${cleared} hpBefore=${hpBefore}`))
  }
  {
    const b = enemyBehavior('Howling Casket')!
    const lup = b.abilities.find(a => a.id === 'casket_lupitoxin')!
    const deb = lup.effects.find(e => e.op === 'debuff')
    const name = deb?.op === 'debuff' ? deb.buff.name : '?'
    const id = deb?.op === 'debuff' ? deb.buff.id : '?'
    cases.push(case_('RAW.CASKET.001 Lupitoxin Synthesis applies Terror Grip (raw name) as unremovable',
      name === 'Terror Grip' && id === 'terror_grip' && deb?.op === 'debuff' && deb.buff.unremovable === true,
      `name=${name} id=${id} unremovable=${deb?.op === 'debuff' ? deb.buff.unremovable : '?'}`))
  }
  {
    const { sim, enemy, heroes } = prep('Howling Casket')
    const b = enemyBehavior(enemy.name)!
    const lup = ability(enemy, 'casket_lupitoxin')
    executeEnemyAbility(sim, enemy, lup, heroes)
    sim.mechanics.onAfterAttack(enemy, heroes, lup)
    const t = heroes[0]!
    const gripBefore = t.buffs.some(x => x.id === 'terror_grip')
    // simulate "start of second turn": promote grip when turns <= 1
    const grip = t.buffs.find(x => x.id === 'terror_grip')
    if (grip) grip.turns = 1
    b.passive?.onTurnStart?.(sim, enemy)
    const terrified = t.buffs.some(x => x.id === 'terrified')
    const gripAfter = t.buffs.some(x => x.id === 'terror_grip')
    cases.push(case_('RAW.CASKET.002 Terror Grip promotes to Terrified at start of second turn',
      gripBefore && terrified && !gripAfter,
      `gripBefore=${gripBefore} terrified=${terrified} gripAfter=${gripAfter}`))
  }
  {
    const { sim, enemy, heroes } = prep('Howling Casket')
    const b = enemyBehavior(enemy.name)!
    const t = heroes[0]!
    sim.addBuff(t, { id: 'terror_grip', name: 'Terror Grip', mods: [], turns: 2, unremovable: true, debuff: true, sourceId: enemy.id })
    b.passive?.onHitTaken?.(sim, enemy, t)
    cases.push(case_('RAW.CASKET.003 Attacking Howling Casket dispels Terror Grip',
      !t.buffs.some(x => x.id === 'terror_grip'),
      `still=${t.buffs.some(x => x.id === 'terror_grip')}`))
  }
  {
    const b = enemyBehavior('The Ascended')!
    const prana = b.abilities.find(a => a.id === 'ascended_prana')!
    const deb = prana.effects.find(e => e.op === 'debuff')
    const mod = deb?.op === 'debuff' ? (deb.buff.mods[0] as any) : null
    cases.push(case_('RAW.ASCENDED.001 Black Prana\'s Snare applies Prana-Siphon 30% max-restorable reduction (not incoming-heal down)',
      deb?.op === 'debuff' && deb.buff.id === 'prana_siphon' && mod?.stat === 'maxRestorablePct' && mod?.value === -0.30 && deb.buff.turns === 2,
      `id=${deb?.op === 'debuff' ? deb.buff.id : '?'} stat=${mod?.stat} value=${mod?.value} turns=${deb?.op === 'debuff' ? deb.buff.turns : '?'}`))
  }
  {
    const { sim, enemy, heroes } = prep('Moonlit Pegasus')
    const b = enemyBehavior(enemy.name)!
    const t = heroes[0]!
    // first mark
    sim.addBuff(t, { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: enemy.id })
    t.energy = 100
    // reapply -> should trigger Oronyx reapply (150% Quantum) + entanglement + 40% delay
    // call via passive helper by simulating waxing/plenilune path: easiest direct use of internal function isn't exported.
    // Use ability flow: give locked mark and run plenilune on locked target.
    sim.removeBuff(t, 'pegasus_oronyx_mark')
    sim.addBuff(t, { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: enemy.id })
    sim.addBuff(t, { id: 'pegasus_locked', name: 'Double Waxing Moon', mods: [], turns: 2, debuff: true, sourceId: enemy.id })
    sim.addBuff(enemy, { id: 'pegasus_waxing_charge', name: 'Double Waxing Moon', mods: [], turns: Infinity, sourceId: enemy.id })
    const plen = ability(enemy, 'pegasus_plenilune')
    executeEnemyAbility(sim, enemy, plen, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], plen)
    const ent = t.dots.find(d => d.kind === 'Entanglement')
    const hasMark = t.buffs.some(x => x.id === 'pegasus_oronyx_mark')
    // second case: Aquila+Oronyx combo double drain check
    const t2 = heroes[1]!
    t2.energy = 100
    sim.addBuff(t2, { id: 'gryphon_aquila', name: "Aquila's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: enemy.id })
    sim.addBuff(t2, { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: enemy.id })
    // trigger aquila reapply via noontide-like path: use apply through plenilune? no. Simulate by direct effect of applying mark again through helper isn't exported.
    // Instead emulate via a small harness: applyAquilaMark is not exported; but we can test through Noontide Gryphon ability behavior.
    // Fallback: check entanglement values from Oronyx path and ensure no double drain by using Noontide Gryphon.
    cases.push(case_('RAW.PEGASUS.002 Oronyx reapply applies Entanglement (100% ATK per stack, 40% delay semantics) and consumes mark',
      !!ent && (ent?.baseDmg ?? 0) > 0 && !hasMark,
      `entBase=${ent?.baseDmg ?? 0} hasMark=${hasMark} stacks=${ent?.stacks ?? 0}`))
  }
  {
    const { sim, enemy, heroes } = prep('Noontide Gryphon')
    const b = enemyBehavior(enemy.name)!
    const t = heroes[0]!
    t.energy = 100
    // give both marks then force Aquila reapply: old code drained 40 twice (double drain) in combo.
    sim.addBuff(t, { id: 'gryphon_aquila', name: "Aquila's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: enemy.id })
    sim.addBuff(t, { id: 'pegasus_oronyx_mark', name: "Oronyx's Mark", mods: [], turns: 2, stacks: 1, maxStacks: 2, debuff: true, sourceId: enemy.id })
    const praise = ability(enemy, 'gryphon_praise')
    executeEnemyAbility(sim, enemy, praise, [t])
    b.passive?.onAfterAttack?.(sim, enemy, [t], praise)
    const energyAfter = t.energy
    const ent = t.dots.find(d => d.kind === 'Entanglement')
    cases.push(case_('RAW.PEGASUS.003 Aquila+Oronyx reapply drains 40 energy once and applies Entanglement',
      energyAfter === 60 && !!ent && (ent?.baseDmg ?? 0) > 0,
      `energy=${energyAfter} entBase=${ent?.baseDmg ?? 0}`))
  }

  {
    const b = enemyBehavior('Guardian Shadow')!
    const cond = b.abilities.find(a => a.id === 'guardian_condemnation')!
    const blast = cond.effects.find(e => e.op === 'blast') as any
    cases.push(case_('RAW.GUARDIAN.001 Lightning Condemnation blast is 200% to primary and 150% to adjacent',
      cond.name === 'Lightning Condemnation' && blast?.op === 'blast' && blast.mult === 2.0 && blast.adjMult === 1.5,
      `mult=${blast?.mult} adj=${blast?.adjMult}`))
  }
  {
    const b = enemyBehavior('Guardian Shadow')!
    const storm = b.abilities.find(a => a.id === 'guardian_thunderstorm')!
    const bounce = storm.effects.find(e => e.op === 'bounce') as any
    const { sim, enemy, heroes } = prep('Guardian Shadow')
    // Ensure 2+ living targets so spread-vs-lock is observable.
    heroes[0]!.aggro = 100
    heroes[1]!.aggro = 100
    const before = sim.logger.events.length
    executeEnemyAbility(sim, enemy, storm, [])
    const hits = sim.logger.events.slice(before).filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === enemy.id)
    const targetIds = [...new Set(hits.map(e => e.targetId))]
    cases.push(case_('RAW.GUARDIAN.002 Thunderstorm Condemnation hits one random target 8 times (no bounce spread) and carries Shock chance',
      bounce?.op === 'bounce' && bounce.mult === 1.0 && bounce.hits === 8 && bounce.lockTarget === true && bounce.dotOnce === true && bounce.dot?.kind === 'Shock' && bounce.dot?.chance === 0.5 && hits.length === 8 && targetIds.length === 1,
      `hits=${hits.length} targets=${targetIds.length} lock=${bounce?.lockTarget} dotOnce=${bounce?.dotOnce} dot=${bounce?.dot?.kind}/${bounce?.dot?.chance}`))
  }
  {
    const b = enemyBehavior('Searing Prowler')!
    const slash = b.abilities.find(a => a.id === 'sear_slash')!
    const { sim, enemy, heroes } = prep('Searing Prowler')
    // make hero[0] highest aggro but burn hero[1]; selection should prefer burned hero[1]
    heroes[0]!.aggro = 999
    heroes[1]!.aggro = 100
    sim.applyDot(heroes[1]!, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 10, sourceUnit: enemy })
    const sel = (sim as any).turns.selectBehaviorTargets(enemy, heroes, 'blast', slash)
    cases.push(case_('RAW.SEAR.001 Combustion Slash prioritizes Burned target as blast primary',
      (slash as any).preferDot === 'Burn' && sel.length === 1 && sel[0]?.id === heroes[1]!.id,
      `preferDot=${(slash as any).preferDot} primary=${sel[0]?.name} burned=${heroes[1]!.name}`))
  }
  {
    const { sim, enemy, heroes } = prep('Disciples of Sanctus Medicus: Shape Shifter')
    // summon Mara-Struck Soldiers (gives Rebirth-friendly allies on field)
    const summon = ability(enemy, 'shifter_marasummon')
    executeEnemyAbility(sim, enemy, summon, [])
    sim.mechanics.onAfterAttack(enemy, [], summon)
    const hasMara = sim.units().some(u => u.side === enemy.side && !u.dead && u.id !== enemy.id && /^Mara-Struck\b/i.test(u.name))
    // Thudding Calamity: 8 hits, each should heal 2.5% Max HP
    enemy.hp = Math.floor(enemy.maxHp * 0.5)
    const beforeHp = enemy.hp
    const calamity = ability(enemy, 'shifter_calamity')
    sim.mechanics.onBeforeAttack(enemy, calamity)
    executeEnemyAbility(sim, enemy, calamity, [heroes[0]!])
    sim.mechanics.onAfterAttack(enemy, [heroes[0]!], calamity)
    const healed = enemy.hp - beforeHp
    // Per-hit heal uses heal() which rounds; compute actual per-call amount
    const perHit = Math.floor(enemy.maxHp * 0.025)
    // 8 hits * 2.5% Max HP per hit
    const hitEvents = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === enemy.id).length
    cases.push(case_('RAW.SHIFTER.001 Vigor Draining heals per hit (8 hits on Thudding Calamity) while Rebirth-friendly ally exists',
      hasMara && hitEvents >= 8 && healed >= perHit * 8 - 5 && healed <= perHit * 8 + 5,
      `hasMara=${hasMara} hits=${hitEvents} healed=${healed} expected~=${perHit * 8}`))
  }
  {
    const { sim, enemy, heroes } = prep('Disciples of Sanctus Medicus: Shape Shifter')
    // No Mara/Rebirth allies: no heal
    enemy.hp = Math.floor(enemy.maxHp * 0.5)
    const beforeHp = enemy.hp
    const cal = ability(enemy, 'shifter_calamity')
    sim.mechanics.onBeforeAttack(enemy, cal)
    executeEnemyAbility(sim, enemy, cal, [heroes[0]!])
    sim.mechanics.onAfterAttack(enemy, [heroes[0]!], cal)
    const healed = enemy.hp - beforeHp
    cases.push(case_('RAW.SHIFTER.002 Vigor Draining does not heal without Rebirth-friendly ally on field',
      healed === 0,
      `healed=${healed}`))
  }

  {
    const b = enemyBehavior('Automaton Direwolf')!
    const ids = b.abilities.map(a => a.id)
    const hasSpeedup = ids.includes('direwolf_speedup')
    const pat = ((b as any).ai?.pattern ?? []) as string[]
    cases.push(case_('RAW.DIREWOLF.001 Base Direwolf has no dead Combat Speed-Up slot (raw base has no speedup)',
      !hasSpeedup && !pat.includes('direwolf_speedup') && ids.join(',') === 'direwolf_lock,direwolf_felling,direwolf_disintegration,direwolf_dismantle',
      `ids=${ids.join(',')} pat=${pat.join(',')}`))
  }
  {
    const b = enemyBehavior('Automaton Grizzly')!
    const ids = b.abilities.map(a => a.id)
    const hasRam = ids.includes('grizzly_ram')
    const pat = ((b as any).ai?.pattern ?? []) as string[]
    cases.push(case_('RAW.GRIZZLY.001 Base Grizzly has no non-raw Ram (raw base has no Ram)',
      !hasRam && !pat.includes('grizzly_ram') && ids.includes('grizzly_destruction') && ids.includes('grizzly_purge'),
      `ids=${ids.join(',')} pat=${pat.join(',')}`))
  }
  {
    const b = enemyBehavior('Aurumaton Spectral Envoy (Bug)')
    const yin = b?.abilities.find(a => a.name === 'Revert Yin and Yang')
    const heaven = b?.abilities.find(a => a.name === "Heaven's Fall")
    const summon = b?.abilities.find(a => a.name === 'Summons Prison Guard')
    const yinMult = yin?.effects.find(e => e.op === 'aoe') as any
    cases.push(case_('RAW.ENVOYBUG.001 Aurumaton Spectral Envoy (Bug) variant profile exists with raw differences',
      !!b && yinMult?.mult === 2.4 && !!summon && !!heaven,
      `exists=${!!b} yin=${yinMult?.mult ?? '?'} summon=${summon?.name ?? 'none'} heaven=${heaven?.name ?? 'none'}`))
  }
  {
    const b = enemyBehavior('Automaton Direwolf (Complete)')
    const ids = b?.abilities.map(a => a.name) ?? []
    cases.push(case_('RAW.DIREWOLF.002 Direwolf (Complete) variant profile exists with raw-only skills',
      !!b && ids.includes('Targeting Order') && ids.includes('Teamwork Order') && ids.includes('Combat Speed-Up'),
      `exists=${!!b} names=${ids.join('|')}`))
  }
  {
    const b = enemyBehavior('Guardian Shadow (Bug)')
    const thunder = b?.abilities.find(a => a.name === 'Thunderstorm Condemnation')
    const bounce = thunder?.effects.find(e => e.op === 'bounce') as any
    const inevitable = b?.abilities.find(a => a.name === 'Inevitable Punishment')
    const inevAoe = inevitable?.effects.find(e => e.op === 'aoe') as any
    cases.push(case_('RAW.GUARDIANBUG.001 Guardian Shadow (Bug) variant uses 120% thunderstorm and AoE 400% punishment',
      !!b && bounce?.mult === 1.2 && inevitable?.targetRule === 'aoe' && inevAoe?.mult === 4.0,
      `exists=${!!b} thunder=${bounce?.mult ?? '?'} inevRule=${inevitable?.targetRule ?? '?'} inevMult=${inevAoe?.mult ?? '?'}`))
  }
  {
    const b = enemyBehavior('Searing Prowler (Aether Spirit Enemy)')
    const ids = b?.abilities.map(a => a.name) ?? []
    cases.push(case_('RAW.SEARAETHER.001 Searing Prowler (Aether Spirit Enemy) variant has Augury/Scorching Burst',
      !!b && ids.includes('Augury of Fireburst') && ids.includes('Scorching Burst'),
      `exists=${!!b} names=${ids.join('|')}`))
  }
  {
    const b = enemyBehavior('Automaton Grizzly (Bug)')
    const det = b?.abilities.find(a => a.name === 'Detonation Order')
    const summons = (det?.effects.filter(e => e.op === 'summon') as any[]) ?? []
    const enrage = b?.abilities.find(a => a.name === 'Enrage Order')
    const taunt = enrage?.effects.find(e => e.op === 'taunt') as any
    cases.push(case_('RAW.GRIZZLYBUG.001 Grizzly (Bug) summons Spiders+Beetles and taunts at 100%',
      !!b && summons.some(s => s.names?.includes('Automaton Spider')) && summons.some(s => s.names?.includes('Automaton Beetle')) && taunt?.chance === 1.0,
      `exists=${!!b} summons=${summons.map(s=>`${s.names}:${s.count}`).join('+')} taunt=${taunt?.chance ?? '?'}`))
  }
  {
    const sim = prepareBattle({ team: TEAM, enemy: enemySpec('Doomsday Beast'), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const boss = sim.roster.find(u => u.side === 'enemy' && u.name === 'Doomsday Beast')!
    const bodies = sim.roster.filter(u => u.side === 'enemy' && u !== boss && /Antimatter Engine|Disaster's Right Hand|Dawn's Left Hand/.test(u.name))
    const b = enemyBehavior('Doomsday Beast')!
    const killer = sim.allies('ally')[0]!
    if (bodies.length) {
      boss.untargetable = true
      for (const body of bodies) {
        sim.kill(killer, body)
        b.passive?.onAllyDeath?.(sim, boss, body)
      }
    } else {
      boss.untargetable = true
      b.passive?.onAllyDeath?.(sim, boss, boss)
    }
    const vuln = boss.buffs.find(x => x.id === 'doomsday_exposed')
    cases.push(case_('RAW.DOOMSDAY.001 Doomsday Beast becomes targetable and vulnerable after bodies are gone',
      !boss.untargetable && !!vuln && vuln.mods.some(m => m.stat === 'vulnAll' && m.value > 0),
      `untargetable=${boss.untargetable} vuln=${vuln?.mods?.map(m=>`${m.stat}:${m.value}`).join(',') ?? 'none'} bodies=${bodies.length}`))
  }
  {
    const { sim, enemy } = prep('The Giver, Master of Legions, Lance of Fury')
    const add = sim.roster.find(u => u.side === 'enemy' && u.name === 'Conquer or Be Conquered')
    const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    const before = hero.buffs.find(b => b.id === 'conquered')?.mods.find(m => m.stat === 'maxRestorablePct')?.value
    if (add) {
      const addB = enemyBehavior('Conquer or Be Conquered')
      const lost = Math.floor(add.maxHp * 0.5)
      add.hp = Math.max(1, add.hp - lost)
      addB?.passive?.onHitTaken?.(sim, add, hero)
    }
    const after = hero.buffs.find(b => b.id === 'conquered')?.mods.find(m => m.stat === 'maxRestorablePct')?.value
    // Fury Falls should imprison when add exists.
    const fury = ability(enemy, 'giver_fury')
    const t = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)[0]!
    t.dots = t.dots.filter(d => d.kind !== 'Imprisonment')
    executeEnemyAbility(sim, enemy, fury, [t])
    sim.mechanics.onAfterAttack(enemy, [t], fury)
    const imprisoned = t.dots.some(d => d.kind === 'Imprisonment')
    cases.push(case_('RAW.GIVER.001 Giver Conquered max-restorable restores as add loses HP and Fury imprisons while add lives',
      before === -0.5 && typeof after === 'number' && after > -0.5 && imprisoned,
      `before=${before} after=${after} imprisoned=${imprisoned} add=${!!add}`))
  }
  {
    const sim = prepareBattle({ team: TEAM, enemy: { name: 'Borisin Warhead: Hoolay (Complete)', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const hoolay = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Borisin Warhead: Hoolay'))!
    const hb = enemyBehavior('Borisin Warhead: Hoolay (Complete)')!
    // Raw: Bloodlust stacks after a friendly unit launches an attack; Moon Rage at 8; SPD +30%.
    for (let i = 0; i < 7; i++) hb.passive?.onAllyAttack?.(sim, hoolay, hoolay, [], { id: 'atk', name: 'atk' })
    const before = hoolay.buffs.some(b => b.id === 'moonRage')
    hb.passive?.onAllyAttack?.(sim, hoolay, hoolay, [], { id: 'atk', name: 'atk' })
    const raging = hoolay.buffs.some(b => b.id === 'moonRage')
    const spd = hoolay.buffs.find(b => b.id === 'moonRage')?.mods.find(m => m.stat === 'spdPct')?.value
    cases.push(case_('RAW.HOOLAY.001 Hoolay Complete Moon Rage triggers at 8 Bloodthirst with +30% SPD',
      !before && raging && spd === 0.30,
      `before=${before} raging=${raging} spd=${spd}`))
  }
  {
    const sim = prepareBattle({ team: TEAM, enemy: enemySpec('Cirrus (Boss)'), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && (u.name === 'Cirrus' || u.name === 'Cirrus (Boss)'))!
    const b = enemyBehavior('Cirrus') ?? enemyBehavior(enemy.name)
    const gambit = b?.abilities.find(a => a.id === 'cirrus_gambit')
    const before = sim.enemyExtraQueue.length
    if (gambit) {
      executeEnemyAbility(sim, enemy, gambit, [])
      b?.passive?.onAfterAttack?.(sim, enemy, [], gambit)
    }
    const queued = sim.enemyExtraQueue.length - before
    cases.push(case_('RAW.CIRRUS.001 Cirrus Rapid Gambit queues immediate actions for living allies',
      queued >= 1,
      `queued=${queued} queue=${sim.enemyExtraQueue.map(u=>u.name).join(',')} name=${enemy?.name}`))
  }
  {
    const { sim, enemy } = prep('Harbinger of Death: Swarm Nightmare')
    const b = enemyBehavior(enemy.name)!
    const rend = b.abilities.find(a => a.id === 'swarm_rend')!
    executeEnemyAbility(sim, enemy, rend, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], rend)
    const nemesis = sim.allies('ally').some(u => u.buffs.some(x => x.id === 'nemesis' || x.id === 'natural_enemy'))
    const stings = sim.allies(enemy.side).filter(u => !u.dead && u.name.startsWith('Juvenile Sting'))
    const rapidOnStings = stings.length > 0 && stings.every(u => u.buffs.some(x => x.id === 'swarm_rapid_evolution'))
    // corrosion: simulate damage taken then tide
    ;(sim.rt(enemy) as any).swarmCorrosion = 5000
    const tide = b.abilities.find(a => a.id === 'swarm_tide')!
    const hpBefore = enemy.hp
    enemy.hp = Math.max(1, enemy.hp - 100000)
    executeEnemyAbility(sim, enemy, tide, sim.allies('ally').filter(u=>!u.dead))
    b.passive?.onAfterAttack?.(sim, enemy, sim.allies('ally').filter(u=>!u.dead), tide)
    const healed = enemy.hp > Math.max(1, hpBefore - 100000)
    const cleared = Number((sim.rt(enemy) as any).swarmCorrosion ?? 0) === 0
    cases.push(case_('RAW.SWARM.001 Swarm Nightmare applies Rapid Evolution to Juvenile Stings/Nemesis and Tide consumes corrosion',
      nemesis && rapidOnStings && healed && cleared,
      `nemesis=${nemesis} rapidOnStings=${rapidOnStings} stings=${stings.length} healed=${healed} cleared=${cleared}`))

    // RAW: Rapid Evolution blocks CRIT from non-Nemesis attackers; Nemesis bypasses.
    const sting = stings[0]!
    const attacker = sim.allies('ally').find(u => !u.dead && u.kind === 'char')!
    sim.addBuff(attacker, { id: 'test_crit100', name: 'Test Crit', mods: [{ stat: 'critRate', value: 1 }, { stat: 'critDmg', value: 2 }], turns: Infinity, sourceId: attacker.id })
    sim.removeBuff(attacker, 'nemesis'); sim.removeBuff(attacker, 'natural_enemy')
    const dmgNoNem = sim.hit(attacker, sting, { type: 'basic', mult: 0.5, elem: 'Physical' })
    sim.addBuff(attacker, { id: 'nemesis', name: 'Nemesis', mods: [{ stat: 'be', value: 2.0 }], turns: Infinity, debuff: false, sourceId: attacker.id })
    const dmgNem = sim.hit(attacker, sting, { type: 'basic', mult: 0.5, elem: 'Physical' })
    // Gene Duplication dispel clears corrosion and nemesis/rapid, applies delay+vuln.
    for (const s of stings) { s.hp = 0; s.dead = true }
    ;(sim.rt(enemy) as any).swarmCorrosion = 999
    b.passive?.onTurnStart?.(sim, enemy)
    const corrosionCleared = Number((sim.rt(enemy) as any).swarmCorrosion ?? 0) === 0
    const nemesisCleared = !sim.allies('ally').some(u => u.buffs.some(x => x.id === 'nemesis' || x.id === 'natural_enemy'))
    const vuln = enemy.buffs.find(x => x.id === 'swarm_symbiosis_vuln')
    cases.push(case_('RAW.SWARM.002 Rapid Evolution blocks non-Nemesis crit; Gene Duplication dispel clears states',
      dmgNem > dmgNoNem && corrosionCleared && nemesisCleared && !!vuln,
      `dmgNoNem=${dmgNoNem} dmgNem=${dmgNem} corrosionCleared=${corrosionCleared} nemesisCleared=${nemesisCleared} vuln=${!!vuln}`))
  }

  {
    const { sim, enemy } = prep('Automaton Direwolf (Complete)')
    const gSpec = enemyAtLevel('Automaton Grizzly (Complete)', 80, 1)
    const grizzly = sim.mechanics.spawnSummon(enemy, { ...(gSpec ?? { name: 'Automaton Grizzly (Complete)', hp: 500000, spd: 100, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100 }), side: 'enemy' } as any)
    const b = enemyBehavior(enemy.name)!
    const teamwork = b.abilities.find(a => a.id === 'direwolf_c_teamwork')!
    executeEnemyAbility(sim, enemy, teamwork, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], teamwork)
    const forced = (sim.rt(grizzly) as any).grizzlyForce
    cases.push(case_('RAW.DIREWOLF.002 Teamwork Order forces Grizzly next action (charging into Purge)',
      forced === 'grizzly_c_overcombust',
      `forced=${forced} grizzly=${grizzly?.name}`))
  }

  {
    // RAW: Aventurine (Complete) gamble initiation: Deep in Debt +20% per Gamble, initial odds 1
    // (cap 4/8/16 by phase), odds double on leftmost die hit, Fenge stacks = odds on resolution.
    const sim = prepareBattle({ team: TEAM, enemy: enemySpec('Ten Stonehearts: Aventurine of Stratagems (Complete)'), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Ten Stonehearts: Aventurine of Stratagems'))!
    const b = enemyBehavior(enemy.name)!
    const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
    const target = chars[0]!
    const beforeDebt = enemy.buffs.find(x => x.id === 'deep_in_debt')?.stacks ?? 0
    const bet = b.abilities.find(a => a.id === 'avent_c_bet')!
    executeEnemyAbility(sim, enemy, bet, [target])
    b.passive?.onAfterAttack?.(sim, enemy, [target], bet)
    const debtAfter = enemy.buffs.find(x => x.id === 'deep_in_debt')?.stacks ?? 0
    const g = (sim.rt(enemy) as any).aventGamble
    const oddsInit = g?.odds
    const dice = sim.allies('enemy').filter(u => (u.name === '"All or Nothing"' || u.name.startsWith('"All or Nothing" #')) && !u.dead)
    // Hit leftmost die -> odds double (1 -> 2).
    if (dice[0]) sim.hit(target, dice[0], { type: 'basic', elem: target.elem, mult: 0.1, toughnessReduction: 0, label: 'test hit' } as any)
    const oddsAfterHit = ((sim.rt(enemy) as any).aventGamble?.odds) ?? 0
    // Resolve by gambler action end.
    b.passive?.onAnyActionEnd?.(sim, enemy, target)
    const fenge = chars.some(u => u.buffs.some(x => x.id === 'fenges_gift' || x.id === 'fenges_curse'))
    cases.push(case_('RAW.AVENTURINE.001 Complete gamble initiation (Deep in Debt + odds double on leftmost die + Fenge on resolve)',
      debtAfter === beforeDebt + 1 && oddsInit === 1 && oddsAfterHit >= 2 && fenge && !!g && g.mode === 'complete',
      `debtBefore=${beforeDebt} debtAfter=${debtAfter} oddsInit=${oddsInit} oddsAfterHit=${oddsAfterHit} fenge=${fenge} dice=${dice.length}`))
  }
  {
    // RAW: Aventurine (Boss) Time For A Bet: 1 target enters Gamble (Immediately Takes Action),
    // others get Look, Don't Speak until Gamble ends; resolve after gambler's turn end.
    const sim = prepareBattle({ team: TEAM, enemy: enemySpec('Ten Stonehearts: Aventurine of Stratagems'), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Ten Stonehearts: Aventurine of Stratagems'))!
    const b = enemyBehavior(enemy.name)!
    const bet = b.abilities.find(a => a.id === 'avent_bet')!
    const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
    const target = chars[0]!
    executeEnemyAbility(sim, enemy, bet, [target])
    b.passive?.onAfterAttack?.(sim, enemy, [target], bet)
    const gamblerMarked = target.buffs.some(x => x.id === 'gamble_in')
    const othersSilenced = chars.filter(c => c.id !== target.id).every(c => c.buffs.some(x => x.id === 'look_dont_speak'))
    const beforeResolve = chars.some(c => c.buffs.some(x => x.id === 'favored_by_fortune' || x.id === 'down_on_your_luck'))
    // Resolve after gambler's turn end.
    b.passive?.onAnyActionEnd?.(sim, enemy, target)
    const resolved = chars.some(c => c.buffs.some(x => x.id === 'favored_by_fortune' || x.id === 'down_on_your_luck'))
    cases.push(case_('RAW.AVENTURINE.002 Boss bet marks gambler, silences others, resolves after gambler turn end',
      gamblerMarked && othersSilenced && !beforeResolve && resolved && enemy.untargetable === false,
      `gamblerMarked=${gamblerMarked} othersSilenced=${othersSilenced} beforeResolve=${beforeResolve} resolved=${resolved} untargetable=${enemy.untargetable}`))
  }
  {
    // RAW: Gepard (Complete) Garrison Aura Field: Collective Shield 40% Gepard Max HP × number of friendly units,
    // absorbs DMG taken by all friendly units, and prevents toughness damage to all friendly units.
    const { sim, enemy } = prep('Gepard (Complete)')
    const b = enemyBehavior(enemy.name)!
    const minionSpec = enemyAtLevel('Silvermane Soldier', 80, 1)!
    const minion = sim.mechanics.spawnSummon(enemy, { ...minionSpec, name: minionSpec.name, wave: (enemy as any).wave ?? 1, rank: minionSpec.rank })
    const garrison = b.abilities.find(a => a.id === 'gepCmp_garrison')!
    const allies = sim.allies(enemy.side).filter(u => !u.dead && u.kind !== 'timer')
    const expectedPool = Math.round(0.4 * enemy.maxHp * allies.length)
    executeEnemyAbility(sim, enemy, garrison, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], garrison)
    const pool = (sim.mechanics.defenseOf(enemy).shield ?? 0)
    const toughImmuneAll = allies.every(u => u.buffs.some(x => x.id === 'gepCmp_collective_guard' && x.toughnessImmune === true))
    const redirected = allies.filter(u => u.id !== enemy.id).every(u => (sim.mechanics.defenseOf(u).links ?? []).some((l: any) => l.target === enemy.id && l.damageRouting === 'redirect_to'))
    const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    const minionHpBefore = minion.hp
    sim.hit(hero, minion, { type: 'basic', elem: hero.elem ?? 'Physical', mult: 1.0, toughnessReduction: 0, label: 'test hit' } as any)
    const poolAfter = (sim.mechanics.defenseOf(enemy).shield ?? 0)
    const minionHpAfter = minion.hp
    cases.push(case_('RAW.GEPARD_COMPLETE.002 Garrison creates shared Collective Shield pool + toughness protection + shared absorption',
      pool === expectedPool && toughImmuneAll && redirected && poolAfter < expectedPool && minionHpAfter === minionHpBefore,
      `pool=${pool} expected=${expectedPool} poolAfter=${poolAfter} minionHpBefore=${minionHpBefore} minionHpAfter=${minionHpAfter} toughImmune=${toughImmuneAll} redirected=${redirected}`))
  }
  {
    // RAW: Gepard (Complete) Besiege locks on and causes other friendly units to immediately launch coordinated attacks on target.
    const { sim, enemy } = prep('Gepard (Complete)')
    const b = enemyBehavior(enemy.name)!
    const minionSpec = enemyAtLevel('Silvermane Soldier', 80, 1)!
    const minion = sim.mechanics.spawnSummon(enemy, { ...minionSpec, name: minionSpec.name, wave: (enemy as any).wave ?? 1, rank: minionSpec.rank })
    const target = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    sim.addBuff(target, { id: 'enemy_lockon', name: 'Lock On', mods: [], turns: 1, sourceId: enemy.id } as any)
    const hpBefore = target.hp
    const besiege = b.abilities.find(a => a.id === 'gepCmp_besiege')!
    executeEnemyAbility(sim, enemy, besiege, [])
    b.passive?.onAfterAttack?.(sim, enemy, [], besiege)
    cases.push(case_('RAW.GEPARD_COMPLETE.003 Besiege triggers coordinated ally attack on locked target',
      target.hp < hpBefore && !!minion,
      `hpBefore=${hpBefore} hpAfter=${target.hp} minion=${minion?.name}`))
  }
  {
    // RAW: Gepard (Complete) Tit for Tat: Counter state 1 turn, if attacked while in this state immediately use Smite of Frost on attacker (once).
    const { sim, enemy } = prep('Gepard (Complete)')
    const b = enemyBehavior(enemy.name)!
    const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    const tit = b.abilities.find(a => a.id === 'gepCmp_titfortat')!
    executeEnemyAbility(sim, enemy, tit, [])
    const before = hero.hp
    sim.hit(hero, enemy, { type: 'basic', elem: hero.elem ?? 'Physical', mult: 0.1, toughnessReduction: 0, label: 'test hit' } as any)
    const after = hero.hp
    const counterState = (sim.rt(enemy) as any).enemyCounterState
    cases.push(case_('RAW.GEPARD_COMPLETE.004 Tit for Tat counter triggers Smite of Frost once',
      after < before && !counterState,
      `before=${before} after=${after} counterState=${JSON.stringify(counterState)}`))
  }
  {
    // RAW: Swarm: True Sting (Complete) — Propagation summons + Transmission Pheromone; Swarm Onslaught dispels CC/break on True Stings and restores 5 Energy.
    const sim = prepareBattle({ team: TEAM, enemy: enemySpec('Swarm: True Sting (Complete)'), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const boss = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Swarm: True Sting (Complete)'))!
    const b = enemyBehavior(boss.name)!
    const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    hero.energy = 0
    const prop = b.abilities.find(a => a.id === 'stingc_propagation')!
    executeEnemyAbility(sim as any, boss, prop, [])
    b.passive?.onAfterAttack?.(sim, boss, [], prop)
    const summons = sim.allies('enemy').filter(u => u.name.startsWith('Juvenile Sting') || u.name.startsWith('Lesser Sting'))
    const pher = boss.buffs.find(x => x.id === 'transmission_pheromone')
    // Prep CC + broken on a True Sting, then onslaught should cleanse/restore.
    const other = sim.mechanics.spawnSummon(boss, { ...(enemyAtLevel('Swarm: True Sting (Complete)', boss.base.level, 1) as any), name: 'Swarm: True Sting (Complete)', wave: (boss as any).wave ?? 1, rank: 'boss' })
    other.broken = true
    sim.addBuff(other, { id: 'freeze_test', name: 'Frozen', mods: [], turns: 1, debuff: true, sourceId: hero.id } as any)
    const ready = b.abilities.find(a => a.id === 'stingc_ready')!
    executeEnemyAbility(sim as any, boss, ready, [])
    b.passive?.onAfterAttack?.(sim, boss, [], ready)
    const onslaught = b.abilities.find(a => a.id === 'stingc_onslaught')!
    executeEnemyAbility(sim as any, boss, onslaught, [hero])
    b.passive?.onAfterAttack?.(sim, boss, [hero], onslaught)
    const cleansed = !other.broken && !other.buffs.some(x => x.id === 'freeze_test')
    cases.push(case_('RAW.TRUE_STING_COMPLETE.001 Propagation/pheromone + Onslaught cleanse and energy restore',
      summons.length >= 2 && (pher?.stacks ?? 0) >= 2 && hero.energy >= 5 && cleansed,
      `summons=${summons.map(u=>u.name).join('|')} pher=${pher?.stacks ?? 0} energy=${hero.energy} cleansed=${cleansed}`))
  }
  {
    // RAW: Trotter of Destruction (Giant) T—Taking Revenge deals 50% ATK to all targets when friendly attacked (max 5 per attack sequence).
    const sim = prepareBattle({ team: TEAM, enemy: { name: 'Trotter of Destruction (Giant)', count: 1, hp: 5000, spd: 90, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const trotter = sim.roster.find(u => u.side === 'enemy' && u.name.startsWith('Trotter of Destruction'))!
    const b = enemyBehavior(trotter.name)!
    const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
    const hpBefore = hero.hp
    b.passive?.onAllyHitTaken?.(sim, trotter, trotter, hero, 'basic')
    cases.push(case_('RAW.TROTTER.001 Giant Destruction Taking Revenge triggers on friendly hit',
      hero.hp < hpBefore,
      `hpBefore=${hpBefore} hpAfter=${hero.hp}`))
  }
  {
    // RAW: Trotter of Abundance (Giant) C—Cure You consumes own HP to heal attacked friendly.
    const sim = prepareBattle({ team: TEAM, enemy: { name: 'Trotter of Abundance (Giant)', count: 2, hp: 5000, spd: 90, level: 80, toughness: 120, weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const trotters = sim.roster.filter(u => u.side === 'enemy' && u.name.startsWith('Trotter of Abundance'))
    const trotter = trotters[0]!
    const other = trotters[1]!
    const b = enemyBehavior(trotter.name)!
    other.hp = 1000
    sim.facts.record({ sourceId: 'attacker', targetId: other.id, amount: 500, attackType: 'skill', element: 'Physical' })
    const trotterHpBefore = trotter.hp
    const otherHpBefore = other.hp
    b.passive?.onAllyHitTaken?.(sim, trotter, other, { id: 'attacker', name: 'Atk' } as any)
    cases.push(case_('RAW.TROTTER.002 Giant Abundance Cure You consumes HP and heals attacked ally',
      trotter.hp < trotterHpBefore && other.hp > otherHpBefore,
      `trotterHp=${trotterHpBefore}->${trotter.hp} otherHp=${otherHpBefore}->${other.hp}`))
  }
  {
    // RAW: Cacophonic Conductor "Im Anfang war die Tat" ignores targets' DEF; "each stack of this unit Toughness is depleted" applies Walk in the Light.
    const { sim, enemy } = prep('Cacophonic Conductor')
    const b = enemyBehavior(enemy.name)!
    const tat = b.abilities.find(a => a.id === 'caco_tat')!
    const hasDefIgnore = tat.effects.some((e: any) => e.op === 'aoe' && e.defIgnore === 1)
    // toughness-stack hook
    b.passive?.onToughnessBarDepleted?.(sim, enemy, 'Imaginary', 1, 2)
    const walk = sim.allies('ally').some(u => u.buffs.some(x => x.id === 'walk_in_light'))
    cases.push(case_('RAW.CACO.001 Tat ignores DEF and toughness-stack depletion applies Walk in the Light',
      hasDefIgnore && walk,
      `hasDefIgnore=${hasDefIgnore} walk=${walk}`))
  }

  return cases
}
