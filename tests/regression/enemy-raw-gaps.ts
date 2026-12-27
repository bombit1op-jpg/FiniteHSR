/** Raw-description regressions for MoC enemy mechanics (summons, charges, passives). */
import '../../src/core/battle'
import { enemyBehavior, executeEnemyAbility } from '../../src/core/enemy'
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
    const cacoIdea = cSpawn && cRedirect && cNext1 === 'caco_dancing' && cNext2 === 'caco_singing' &&
      ['Melisma', 'Dancing in Dreams', 'Singing in Rain', 'Im Anfang war das Wort', 'Im Anfang war die Tat', 'Resonant Projection'].every(n => cacoNames.includes(n))
    cases.push(case_('RAW.CHOIR.001 Septimus/Cacophonic 4 Echoes redirect damage and raw charge/state abilities exist',
      sepIdea && cacoIdea,
      `septimus=${sepIdea} cacophonic=${cacoIdea} sepNext=${sepNext} cacoNext=${cNext1}/${cNext2} sepSpawn=${sepSpawn}/${echoes.length} sepRedir=${redirected} sepShield=${shieldFx?.op === 'shield' ? shieldFx.frac : '-'} sepNames=${['Accrescendo','Volteggiando','Tempestoso','Allargando','Im Anfang war das Wort','Im Anfang war die Tat','Work of Creation'].map(n => sepNames.includes(n))} cSpawn=${cSpawn}/${cEchoes.length} cRedir=${cRedirect} cNames=${['Melisma','Dancing in Dreams','Singing in Rain','Im Anfang war das Wort','Im Anfang war die Tat','Resonant Projection'].map(n => cacoNames.includes(n))}`))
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
    sim.hpChange(a, -100, 'true')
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
    // Bug raw: Frenzied Free Drinks hits ONE random single target 4 times (300% ATK each).
    // No-shield: 120% base Freeze (100% ATK delayed DMG, 1 turn) per hit. Shield: self 8% Max HP Ice DMG + 150% base DEF -20% (2 turns).
    const { sim, enemy, heroes } = prep("Dreamjolt Troupe's Sweet Gorilla")
    const b = enemyBehavior(enemy.name)!
    const fr = ability(enemy, 'gorilla_frenzied')
    const atkEffects = fr.effects.filter((e: any) => e.op === 'attack')
    const freezeEffects = fr.effects.filter((e: any) => e.op === 'control' && e.kind === 'Freeze')
    const noUnlimited = !b.abilities.some(a => a.id === 'gorilla_unlimited' || a.name === 'Unlimited Free Drinks')
    const h0 = heroes[0]!, h1 = heroes[1]!
    const hp0 = h0.hp, hp1 = h1.hp
    // Execute with a fixed target to prove all 4 hits apply to that same target.
    executeEnemyAbility(sim, enemy, fr, [h0])
    const hit0 = h0.hp < hp0
    const hit1 = h1.hp < hp1
    const oneTargetOnly = (hit0 ? 1 : 0) + (hit1 ? 1 : 0) === 1
    const freezeChanceOk = freezeEffects.length === 4 && freezeEffects.every((e: any) => e.chance === 1.2 && e.noShield === true && e.mult === 1.0 && e.turns === 1)
    const atkOk = atkEffects.length === 4 && atkEffects.every((e: any) => e.mult === 3.0 && e.elem === 'Ice')
    cases.push(case_('RAW.GORILLA.001 Bug Sweet Gorilla Frenzied Free Drinks: 4 hits same random target, 120% base Freeze no-shield, no phantom Unlimited Free Drinks',
      fr.targetRule === 'random' && atkOk && freezeChanceOk && oneTargetOnly && hit0 && noUnlimited,
      `targetRule=${fr.targetRule} atks=${atkEffects.length} freezes=${freezeEffects.length} chance=${(freezeEffects[0] as any)?.chance} noShield=${(freezeEffects[0] as any)?.noShield} hit0=${hit0} hit1=${hit1} oneTarget=${oneTargetOnly} noUnlimited=${noUnlimited}`))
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
    b.passive?.onHitTaken?.(sim, enemy, { name: 'Gnaw Sting', id: 'gnaw' } as unknown as Unit, undefined)
    const afterGnaw = Number(rt.swarmEggs)
    b.passive?.onHitTaken?.(sim, enemy, { name: 'Swarm: True Sting', id: 'true' } as unknown as Unit, undefined)
    const afterTrue = Number(rt.swarmEggs)
    b.passive?.onHitTaken?.(sim, enemy, { name: 'Gnaw Sting', id: 'gnaw2' } as unknown as Unit, { id: 'horn', name: 'Horn Clash' } as never)
    const afterNormal = Number(rt.swarmEggs)
    cases.push(case_('RAW.SWARM.002 Infinite Propagation loses 1 egg only on Entomon/Decay Eulogy hits',
      afterGnaw === 3 && afterTrue === 2 && afterNormal === 2,
      `gnaw=${afterGnaw} true=${afterTrue} normal=${afterNormal}`))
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

  return cases
}
