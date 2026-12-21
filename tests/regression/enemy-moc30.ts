/** MoC <=3.0 enemy mechanics: Kafka DoT/FUA riders, Sam Secondary Combustion, Sting summons. */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const cases: Case[] = []

  // Kafka: Tremble detonates Shock once after her own attack; Cruelty follows up once per action
  // when another enemy hits a Shocked ally.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'serval', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Stellaron Hunter: Kafka', count: 1, hp: 9_000_000, spd: 120, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 500 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const kafka = sim.units().find(u => u.name === 'Stellaron Hunter: Kafka')!
    const serval = sim.allies('ally')[0]!
    const other = sim.addEnemy({ name: 'Probe Other', hp: 100_000, spd: 100, level: 80, toughness: 30, weaknesses: ['Physical'], atk: 100 })
    sim.applyDot(serval, { kind: 'Shock', elem: 'Lightning', turns: 3, baseDmg: 0, sourceUnit: kafka })
    const behavior = enemyBehavior('Stellaron Hunter: Kafka')!

    behavior.passive!.onAfterAttack!(sim, kafka, [serval], { id: 'kafka_tumult', name: 'Midnight Tumult' })
    const tremble = sim.logger.events.some(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Tremble')

    behavior.passive!.onTargetAttacked!(sim, kafka, other, serval)
    behavior.passive!.onTargetAttacked!(sim, kafka, other, serval)
    const cruelty = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Cruelty').length
    cases.push(raw('MoC30.KAFKA Tremble detonates Shock after her attack', tremble, `events=${sim.logger.events.length}`))
    cases.push(raw('MoC30.KAFKA Cruelty follows up exactly once per action', cruelty === 1, `cruelty=${cruelty}`))
  }

  // Sam: Secondary Combustion starts armed, SP consumption burns HP and Molten Energy, and Weakness
  // Break exits the state while restoring SP.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'seele', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Stellaron Hunter: Sam', count: 1, hp: 9_000_000, spd: 90, level: 80, toughness: 30, weaknesses: ['Physical'], atk: 1000 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const sam = sim.units().find(u => u.name === 'Stellaron Hunter: Sam')!
    const seele = sim.allies('ally')[0]!
    const armed = sam.buffs.some(b => b.id === 'sam_secondary') && sam.buffs.some(b => b.id === 'sam_molten_energy' && b.stacks === 5)

    sim.takeTurn(seele)
    const energy = sam.buffs.find(b => b.id === 'sam_molten_energy')
    const burned = energy !== undefined && (energy.stacks ?? 5) < 5
    const hpLost = seele.hp < seele.maxHp

    sim.hit(seele, sam, { type: 'basic', mult: 0.1, elem: 'Physical', toughDmg: 999, canCrit: false, label: 'Break probe' })
    const exited = !sam.buffs.some(b => b.id === 'sam_secondary') && sam.buffs.some(b => b.id === 'sam_vulnerable')
    const spRestored = sim.sp() > 0
    cases.push(raw('MoC30.SAM Secondary Combustion starts with 5 Molten Energy', armed, `buffs=${sam.buffs.map(b => b.id).join(',')}`))
    cases.push(raw('MoC30.SAM SP consumption burns HP and Molten Energy', burned && hpLost, `stacks=${energy?.stacks} hp=${seele.hp}`))
    cases.push(raw('MoC30.SAM Weakness Break dispels Secondary Combustion and restores SP', exited && spRestored, `sp=${sim.sp()} exited=${exited}`))
  }

  // Juvenile Sting: Meiotic Division spawns one copy after the opening attack.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Juvenile Sting', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Physical'], atk: 100 },
      cycles: 3, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const juvenile = sim.units().find(u => u.name === 'Juvenile Sting')!
    sim.takeTurn(juvenile)
    sim.takeTurn(juvenile)
    const spawned = sim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Juvenile Sting')).length
    cases.push(raw('MoC30.STING Meiotic Division spawns a copy', spawned >= 2, `juveniles=${spawned}`))
  }

  // Spectral Envoy: Reverberation converts into Strong Reverberation (control + 70% delay) when
  // its target is attacked, and the original marker is consumed.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'serval', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Aurumaton Spectral Envoy', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 100, weaknesses: ['Physical'], atk: 500 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const envoy = sim.units().find(u => u.name === 'Aurumaton Spectral Envoy')!
    const serval = sim.allies('ally')[0]!
    sim.addBuff(serval, { id: 'reverberation', name: 'Reverberation', mods: [], turns: 2, sourceId: envoy.id, debuff: true })
    const other = sim.addEnemy({ name: 'Probe Attacker', hp: 100_000, spd: 100, level: 80, toughness: 30, weaknesses: ['Physical'], atk: 100 })
    const behavior = enemyBehavior('Aurumaton Spectral Envoy')!
    behavior.passive!.onTargetAttacked!(sim, envoy, other, serval)
    const strong = serval.buffs.some(b => b.id === 'strong_reverberation') && serval.dots.some(d => d.kind === 'Imprisonment')
    const consumed = !serval.buffs.some(b => b.id === 'reverberation')
    cases.push(raw('MoC30.ENVOY Reverberation becomes Strong Reverberation on attack', strong && consumed, `buffs=${serval.buffs.map(b => b.id).join(',')} dots=${serval.dots.map(d => d.kind).join(',')}`))
  }

  // Argenti: Spear & Shield summons a statue, and each statue has an authored behavior.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Argenti', count: 1, hp: 9_000_000, spd: 90, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const argenti = sim.units().find(u => u.name === 'Argenti')!
    sim.takeTurn(argenti)
    const statues = sim.allies('enemy').filter(u => /^"(Speartip|The Shield|The Honored)"( #\d+)?$/.test(u.name))
    const authored = ['"Speartip"', '"The Shield"', '"The Honored"'].every(n => !!enemyBehavior(n)?.abilities.length)
    cases.push(raw('MoC30.ARGENTI Spear & Shield summons statues', statues.length >= 2 && authored, `statues=${statues.map(u=>u.name).join('|') || 'none'}`))
  }

  // Something Unto Death: locked characters gain Morbid Dream on the boss turn, summon a
  // Sepulcher, and all-dreamed triggers the encounter defeat; killing the Sepulcher frees them.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Memory Zone Meme "Something Unto Death"', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const boss = sim.units().find(u => u.name.startsWith('Memory Zone Meme "Something Unto Death"'))!
    const hero = sim.allies('ally')[0]!
    const passive = enemyBehavior(boss.name)!.passive!
    passive.onPlayerAbility!(sim, boss, hero, 'skill')
    const before = sim.allies('enemy').length
    passive.onTurnStart!(sim, boss)
    const sepulcher = sim.allies('enemy').find(u => u.name === 'Sombrous Sepulcher')
    const dreamed = hero.buffs.some(b => b.id === 'morbid_dream')
    const defeat = !!sim.forcedDefeat
    if (sepulcher) enemyBehavior('Sombrous Sepulcher')!.passive!.onKilled!(sim, sepulcher, hero)
    const freed = !hero.buffs.some(b => b.id === 'morbid_dream')
    cases.push(raw('MoC30.SUD Morbid Dream summons a Sepulcher and all-dreamed forces defeat', dreamed && !!sepulcher && sim.allies('enemy').length === before + 1 && defeat, `dream=${dreamed} sep=${!!sepulcher} defeat=${defeat}`))
    cases.push(raw('MoC30.SUD killing the Sepulcher clears Morbid Dream', freed, `dream=${!freed}`))
  }

  // Aventurine: Stratagems' Wagering hands every character a Gamble result; Points Fountain drains 10 Energy.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Ten Stonehearts: Aventurine of Stratagems', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const avent = sim.units().find(u => u.name === 'Ten Stonehearts: Aventurine of Stratagems')!
    const hero = sim.allies('ally')[0]!
    enemyBehavior(avent.name)!.passive!.onTurnStart!(sim, avent)
    const gamble = hero.buffs.some(b => b.id === 'favored_by_fortune' || b.id === 'down_on_your_luck')
    cases.push(raw('MoC30.AVENTURINE Gamble grants Favored by Fortune or Down on Your Luck', gamble, `buffs=${hero.buffs.map(b => b.id).join(',')}`))
  }

  // The Show shares HP with the puppets, links Impresario, and Commandment is added to the order.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'The Past, Present, and Eternal Show', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      enemyWaves: [[
        { name: 'The Past, Present, and Eternal Show', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
        { name: '"Past Confined and Caged"', count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 90, weaknesses: ['Physical'], atk: 100 },
      ]],
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const show = sim.units().find(u => u.name === 'The Past, Present, and Eternal Show')!
    const puppet = sim.units().find(u => u.name === '"Past Confined and Caged"')!
    sim.takeTurn(show)
    const linked = show.sharedHp === 'order_show' && puppet.sharedHp === 'order_show'
    const impresario = puppet.buffs.some(b => b.id === 'impresario')
    const commandment = sim.units().some(u => u.name === 'Commandment')
    cases.push(raw('MoC30.SHOW shares HP with puppets, picks Impresario and adds Commandment', linked && impresario && commandment, `linked=${linked} imp=${impresario} cmd=${commandment}`))
  }

  // The Giver: War Armor + Conquered/Strife-Granted Fear + a Conquer or Be Conquered per character.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'The Giver, Master of Legions, Lance of Fury', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const giver = sim.units().find(u => u.name === 'The Giver, Master of Legions, Lance of Fury')!
    const hero = sim.allies('ally')[0]!
    const linked = hero.buffs.some(b => b.id === 'conquered') && hero.buffs.some(b => b.id === 'strife_fear')
    const armor = giver.buffs.some(b => b.id === 'warArmor')
    const add = sim.allies('enemy').some(u => u.name === 'Conquer or Be Conquered')
    cases.push(raw('MoC30.GIVER War Armor, Conquered and Conquer or Be Conquered are seeded', linked && armor && add, `linked=${linked} armor=${armor} add=${add}`))
  }

  // Furiae Praetor: Rise from the Grave summons two Furiae Warriors.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Furiae Praetor', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 90, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const praetor = sim.units().find(u => u.name === 'Furiae Praetor')!
    sim.takeTurn(praetor)
    const warriors = sim.allies('enemy').filter(u => !u.dead && u.name.startsWith('Furiae Warrior')).length
    cases.push(raw('MoC30.PRAETOR Rise from the Grave summons two Furiae Warriors', warriors >= 2, `warriors=${warriors}`))
  }

  // Complete variants keep their own kits (Harrowing Obituary stacks, Argenti Complete Knights).
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Memory Zone Meme "Something Unto Death" (Complete)', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const boss = sim.units().find(u => u.name.startsWith('Memory Zone Meme "Something Unto Death"'))!
    const behavior = enemyBehavior(boss.name)!
    behavior.passive!.onAfterAttack!(sim, boss, [], { id: 'meme_c_harrowing', name: 'Harrowing Obituary' })
    behavior.passive!.onAfterAttack!(sim, boss, [], { id: 'meme_c_harrowing', name: 'Harrowing Obituary' })
    const boost = boss.buffs.some(b => b.id === 'harrowing_dmg_boost' && (b.stacks ?? 1) >= 2)
    const bars = Number(sim.rt(boss).sepulcherBars ?? 0)
    const harrowing = behavior.abilities.some(a => a.name === 'Harrowing Obituary')
    cases.push(raw('MoC30.SUD (Complete) Harrowing Obituary stacks DMG Boost and Sepulcher bars', boost && bars === 2 && harrowing, `boost=${boost} bars=${bars}`))
  }

  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Argenti (Complete)', count: 1, hp: 9_000_000, spd: 90, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 3, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const argenti = sim.units().find(u => u.name === 'Argenti (Complete)')!
    sim.takeTurn(argenti)
    sim.takeTurn(argenti)
    const spears = sim.allies('enemy').filter(u => !u.dead && u.name.startsWith('"Speartip"')).length
    const behavior = enemyBehavior(argenti.name)!
    const knights = behavior.abilities.some(a => a.name === 'Knights')
    cases.push(raw('MoC30.ARGENTI (Complete) Knights summons four Speartips', knights && spears >= 4, `spears=${spears}`))
  }

  // Aventurine (Complete): odds double 1 -> 2, Fenge stacks equal odds, Deep in Debt stacks.
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, skillPriority: 1 }],
      enemy: { name: 'Ten Stonehearts: Aventurine of Stratagems (Complete)', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 2, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const avent = sim.units().find(u => u.name.startsWith('Ten Stonehearts: Aventurine'))!
    const hero = sim.allies('ally')[0]!
    enemyBehavior(avent.name)!.passive!.onTurnStart!(sim, avent)
    const firstOdds = Number(sim.rt(avent).aventOdds ?? 0)
    const gift = hero.buffs.find(b => b.id === 'fenges_gift')
    const curse = hero.buffs.find(b => b.id === 'fenges_curse')
    const stacksOk = (gift?.stacks ?? curse?.stacks ?? 0) === 1
    const debt = avent.buffs.some(b => b.id === 'deep_in_debt')
    cases.push(raw('MoC30.AVENTURINE-COMPLETE Gamble odds, Fenge stacks and Deep in Debt', firstOdds === 2 && stacksOk && debt, `odds=${firstOdds} gift=${gift?.stacks} curse=${curse?.stacks} debt=${debt}`))
  }

  return cases
}
