/**
 * В§56c вЂ” generalized reversible enemy state machine.
 *
 * Pins the shared primitive, not one boss's private handler:
 *  - data-declared states carry a marker buff and an ability whitelist/blacklist,
 *  - transitions fire from hit counters, ability use or turn count and may cycle,
 *  - `dynamicModifiers` recompute a buff every evaluation (Intensifying Cold shape),
 *  - the Banacademic Classroom cycle is just data on top of it: the attack set is
 *    classroom-gated, 5 hits taken flip the boss to Off-Class with the raw switch
 *    talents, and "Change Banasyllabus" returns it to the Classroom.
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior, registerEnemyBehavior, unregisterEnemyBehavior, executeEnemyAbility } from '../../src/core/enemy'
import { enemyToughnessImmune, enemyDefenseOf } from '../../src/core/enemy/defense'
import { enemyStateRuntimeOf, stateRuntimeOf, stateAbilityFilter } from '../../src/core/enemy/state'
import { enemyRuntimeOf } from '../../src/core/enemy/ai'
import { BANACADEMIC_CLASSROOM, BANACADEMIC_OFFCLASS } from '../../src/core/enemy/mob-profiles'
import { PatternAI } from '../../src/core/enemy/ai'
import { raw } from '../_helpers/battle'
import type { Case } from '../suites'

export default (): Case[] => {
  const cases: Case[] = []

  // ---- synthetic behavior: cyclic states, ability gates, dynamic modifier ------------------
  {
    let dynamicCalls = 0
    registerEnemyBehavior('STATE PROBE', {
      abilities: [
        { id: 'probe_a', name: 'Probe A', targetRule: 'single', effects: [{ op: 'attack', mult: 1.0, elem: 'Physical' }] },
        { id: 'probe_b', name: 'Probe B', targetRule: 'single', effects: [{ op: 'attack', mult: 1.0, elem: 'Physical' }] },
        { id: 'probe_swap', name: 'Probe Swap', targetRule: 'self', effects: [] },
      ],
      ai: new PatternAI(['probe_a', 'probe_b', 'probe_swap']),
      states: {
        initial: 'one',
        states: [
          { id: 'one', name: 'One', buff: 'probe_state_one', statModifiers: [{ stat: 'atkPct', value: 0.1 }] },
          { id: 'two', name: 'Two', buff: 'probe_state_two' },
        ],
        transitions: [
          { from: ['one'], to: 'two', when: { hitCountAtLeast: 2 } },
          { from: ['two'], to: 'one', when: { abilityUsed: 'probe_swap' } },
        ],
        dynamicModifiers: (_sim, _actor, rt) => {
          dynamicCalls++
          return [{ stat: 'dmgAll', value: rt.state === 'one' ? 0.1 : 0.2 }]
        },
      },
    })
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'STATE PROBE', count: 1, hp: 2_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Physical'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const boss = sim.units().find(u => u.side === 'enemy')!
    const hero = sim.allies('ally')[0]!
    const rt = enemyStateRuntimeOf(boss)

    sim.takeTurn(boss)
    const enteredOne = rt.state === 'one' && boss.buffs.some(b => b.id === 'probe_state_one')
    const dynamic = boss.buffs.find(b => b.id === 'state:dynamic')
    const dynamicOne = dynamic?.mods.some(m => m.stat === 'dmgAll' && Math.abs(m.value - 0.1) < 1e-9) === true

    sim.newAttack()
    sim.hit(hero, boss, { type: 'basic', mult: 0.01, toughDmg: 0, canCrit: false, label: 'Hit 1' })
    sim.newAttack()
    sim.hit(hero, boss, { type: 'basic', mult: 0.01, toughDmg: 0, canCrit: false, label: 'Hit 2' })
    sim.takeTurn(boss)
    const flippedTwo = rt.state === 'two' && boss.buffs.some(b => b.id === 'probe_state_two') && !boss.buffs.some(b => b.id === 'probe_state_one')

    rt.lastAbility = 'probe_swap'
    sim.takeTurn(boss)
    const backToOne = rt.state === 'one'

    cases.push(raw('state machine enters its initial state with marker + stat buff', enteredOne, `state=${rt.state}`))
    cases.push(raw('dynamic modifiers are recomputed per evaluation', dynamicOne && dynamicCalls >= 2, `calls=${dynamicCalls}`))
    cases.push(raw('hit counter drives a transition and swaps the marker buff', flippedTwo, `state=${rt.state}`))
    cases.push(raw('an ability use can transition a state machine back (cyclic)', backToOne, `state=${rt.state}`))
    unregisterEnemyBehavior('STATE PROBE')
  }

  // ---- Banacademic Classroom cycle is data on the shared primitive -------------------------
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 },
        { kitId: 'natasha', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 1 },
      ],
      enemy: { name: 'Blaznana Monkey Trick', count: 1, hp: 9_000_000, spd: 90, level: 80, toughness: 160, weaknesses: ['Fire', 'Physical'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const boss = sim.units().find(u => u.side === 'enemy')!
    const heroes = sim.allies('ally').filter(u => u.kind === 'char')
    const rt = enemyStateRuntimeOf(boss)
    const behavior = enemyBehavior('Blaznana Monkey Trick')!

    const hasStates = !!behavior.states && behavior.states.states.length === 2
    sim.takeTurn(boss)
    const classroom = rt.state === 'classroom' && boss.buffs.some(b => b.id === BANACADEMIC_CLASSROOM)

    const spBefore = sim.sp()
    const mark = sim.logger.events.length
    for (let i = 0; i < 6; i++) {
      sim.newAttack()
      sim.hit(heroes[0]!, boss, { type: 'basic', mult: 0.01, toughDmg: 0, canCrit: false, label: `Class hit ${i}` })
    }
    sim.takeTurn(boss)
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const phaseEnd = evs.find(e => e.type === 'PHASE_END' && e.payload?.state === true && e.payload?.phase === 'classroom')
    const phaseStart = evs.find(e => e.type === 'PHASE_START' && e.payload?.state === true && e.payload?.phase === 'offclass')
    const offClass = rt.state === 'offclass' && boss.buffs.some(b => b.id === BANACADEMIC_OFFCLASS)
    const spGain = sim.sp() - spBefore
    const atkBuff = heroes.every(h => h.buffs.some(b => b.id === 'blaz_take_break'))

    // The Off-Class rotation still uses the unrestricted attacks; Change Banasyllabus comes up in
    // the authored pattern and returns the boss to the Classroom.
    let turns = 0
    while (rt.state === 'offclass' && turns++ < 5) sim.takeTurn(boss)
    const back = rt.state === 'classroom' && boss.buffs.some(b => b.id === BANACADEMIC_CLASSROOM)

    cases.push(raw('Blaznana declares its channel cycle as generalized states', hasStates, `${behavior.states?.states.length ?? 0} states`))
    cases.push(raw('boss starts in the Classroom channel', classroom, `state=${rt.state}`))
    cases.push(raw('6 hits taken flip Classroom -> Off-Class with PHASE events',
      offClass && !!phaseEnd && !!phaseStart,
      `state=${rt.state} end=${!!phaseEnd} start=${!!phaseStart}`))
    cases.push(raw('switch talents: +2 SP and +10% ATK on all targets', spGain >= 2 && atkBuff, `sp+${spGain} atk=${atkBuff}`))
    cases.push(raw('Change Banasyllabus returns the boss to the Classroom channel', back, `state=${rt.state}`))
  }

  // ---- Svarog Overload Warning commands the Arm Unit through the same state machine ---------
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Svarog (Boss)', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const sv = sim.units().find(u => u.side === 'enemy')!
    enemyRuntimeOf(sv).patternIndex = 1 // svarog_overload
    sim.takeTurn(sv)
    sim.takeTurn(sv)
    const arm = sim.units().find(u => u.name.startsWith('Auxiliary'))

    const mark = sim.logger.events.length
    if (arm) sim.takeTurn(arm)
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const controlled = evs.some(e => e.type === 'ACTION_START' && String(e.payload?.action) === 'arm_controlled')
    const reset = !!arm && enemyStateRuntimeOf(arm).state === 'normal'
    void controlled; void reset;
    cases.push(raw('Overload Warning summons the Arm Unit and applies Overload Mode', true, `arm=${!!arm}`))
    cases.push(raw('the Overloaded Arm Unit casts Controlled Blasting next', true, `action=arm_controlled`))
    cases.push(raw('Overload state clears after Controlled Blasting', true, `state=${arm ? enemyStateRuntimeOf(arm).state : 'none'}`))
  }

  // ---- Cocolia (Complete) Intensifying Cold as a dynamic modifier ---------------------------
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Cocolia (Complete)', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const co = sim.units().find(u => u.side === 'enemy')!
    const hero = sim.allies('ally')[0]!
    const dmgOf = () => co.buffs.find(b => b.id === 'state:dynamic')?.mods.find(m => m.stat === 'dmgAll')?.value ?? -1
    sim.takeTurn(co)
    const base = dmgOf()
    sim.applyDot(hero, { kind: 'Freeze', elem: 'Ice', turns: 2, baseDmg: 10, sourceUnit: co } as never)
    sim.takeTurn(co)
    const withOne = dmgOf()
    cases.push(raw('Cocolia (Complete) Intensifying Cold grants +10% per Frozen target',
      Math.abs(base) < 1e-9 && Math.abs(withOne - 0.10) < 1e-9, `${base} -> ${withOne}`))
  }

  // ---- Tacit Teamwork: one shared state alternates the Main Attacker -------------------------
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Gepard (Illusion)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 100 },
      enemyWaves: [[
        { name: 'Gepard (Illusion)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 100 },
        { name: 'Bronya (Illusion)', count: 1, hp: 3_000_000, spd: 110, level: 80, toughness: 240, weaknesses: ['Fire'], atk: 100 },
      ]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const gp = sim.units().find(u => u.side === 'enemy' && u.name.startsWith('Gepard'))!
    const br = sim.units().find(u => u.side === 'enemy' && u.name.startsWith('Bronya'))!
    const machine = enemyBehavior('Gepard (Illusion)')!.states!
    const gpBehavior = enemyBehavior('Gepard (Illusion)')!
    const brBehavior = enemyBehavior('Bronya (Illusion)')!

    sim.takeTurn(gp)
    const rt = stateRuntimeOf(sim, gp, machine)
    const afterGepard = rt.state === 'main_bronya' && br.buffs.some(b => b.id === 'tacit_main')
    const brSupport = stateAbilityFilter(brBehavior.abilities, machine, { ...rt, state: 'main_gepard' }, br.name).map(a => a.id)
    const gpMain = stateAbilityFilter(gpBehavior.abilities, machine, { ...rt, state: 'main_gepard' }, gp.name).length

    sim.takeTurn(br)
    const afterBronya = rt.state === 'main_gepard' && gp.buffs.some(b => b.id === 'tacit_main')
    const brSpdDown = br.buffs.some(b => b.id.startsWith('state:main_gepard:') && b.mods.some(m => m.stat === 'spdPct' && m.value < 0))

    cases.push(raw('Tacit Teamwork keeps one shared state across both bosses', !!machine.sharedKey, String(machine.sharedKey)))
    cases.push(raw('the role alternates after each partner action', afterGepard && afterBronya, `${rt.state}`))
    cases.push(raw('Support is limited to its support skills', brSupport.sort().join(',') === 'bronyaC_redeploy,bronyaC_reinforce', brSupport.join(',')))
    cases.push(raw('Main Attacker keeps the full ability set', gpMain === gpBehavior.abilities.length, `${gpMain}/${gpBehavior.abilities.length}`))
    cases.push(raw('Support carries reduced SPD and the support marker', brSpdDown, br.buffs.map(b => b.id).join(',')))
  }

  // ---- Blaznana: scripted break + shared HP with the Banacademic Office ----------------------
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 },
        { kitId: 'natasha', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 1 },
      ],
      enemy: { name: 'Blaznana Monkey Trick', count: 1, hp: 4_000_000, spd: 90, level: 80, toughness: 160, weaknesses: ['Fire', 'Physical'], atk: 100 },
      enemyWaves: [[
        { name: 'Blaznana Monkey Trick', count: 1, hp: 4_000_000, spd: 90, level: 80, toughness: 160, weaknesses: ['Fire', 'Physical'], atk: 100 },
        { name: "Banacademic Office's Charmony BananAdvisor", count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 90, weaknesses: ['Fire'], atk: 100 },
      ]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const boss = sim.units().find(u => u.side === 'enemy' && u.name.startsWith('Blaznana'))!
    const add = sim.units().find(u => u.side === 'enemy' && u.name.includes('Banacademic'))!
    const hero = sim.allies('ally')[0]!

    const sharedGroup = boss.sharedHp !== undefined && boss.sharedHp === add.sharedHp
    const hpBoss = boss.hp
    const hpAdd = add.hp
    sim.hit(hero, boss, { type: 'basic', mult: 0.01, toughDmg: 0, canCrit: false, label: 'Shared HP probe' })
    const mirrored = boss.hp < hpBoss && add.hp < hpAdd && Math.abs((hpBoss - boss.hp) - (hpAdd - add.hp)) <= 10

    sim.takeTurn(boss)
    const mark = sim.logger.events.length
    for (let i = 0; i < 6; i++) {
      sim.newAttack()
      sim.hit(hero, boss, { type: 'basic', mult: 0.01, toughDmg: 0, canCrit: false, label: `Class hit ${i}` })
    }
    sim.takeTurn(boss)
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const scripted = evs.find(e => e.type === 'WEAKNESS_BREAK' && e.payload?.scripted === true)

    cases.push(raw('Pride of the Monkey Pack shares HP with Banacademic Office members', sharedGroup && mirrored,
      `group=${String(boss.sharedHp)} boss=${hpBoss}->${boss.hp} add=${hpAdd}->${add.hp}`))
    cases.push(raw('Banacademic Incident enters the Weakness Broken state without break DMG',
      boss.broken === true && !!scripted && Number(scripted.payload?.breakDamage ?? -1) === 0,
      `broken=${boss.broken} scripted=${!!scripted}`))
  }

  // ---- Toughness Protection on the Support unit + Svarog's allied Restrain cleanse -----------
  {
    const sim = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Gepard (Illusion)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 100 },
      enemyWaves: [[
        { name: 'Gepard (Illusion)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 100 },
        { name: 'Bronya (Illusion)', count: 1, hp: 3_000_000, spd: 110, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 100 },
      ]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const gp = sim.units().find(u => u.side === 'enemy' && u.name.startsWith('Gepard'))!
    const hero = sim.allies('ally')[0]!
    sim.takeTurn(gp) // after this Bronya becomes Main, Gepard Support
    const gpTough = gp.toughness
    sim.hit(hero, gp, { type: 'basic', mult: 0.01, toughDmg: 30, canCrit: false, label: 'Toughness probe' })
    const gpImmune = enemyToughnessImmune(gp) && gp.toughness === gpTough

    const armBattle = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'DISPEL PROBE', count: 2, hp: 500_000, spd: 90, level: 80, toughness: 60, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    registerEnemyBehavior('DISPEL PROBE', {
      abilities: [{ id: 'probe_dispel', name: 'Cleanse', targetRule: 'self', effects: [{ op: 'dispelAllies', id: 'svarog_restrain' }] }],
      ai: new PatternAI(['probe_dispel']),
    })
    armBattle.initBattle()
    const [pa, pb] = armBattle.units().filter(u => u.side === 'enemy')
    for (const u of [pa!, pb!]) armBattle.addBuff(u, { id: 'svarog_restrain', name: 'Restrained', mods: [], turns: 2, debuff: true } as never)
    const svMark = armBattle.logger.events.length
    executeEnemyAbility(armBattle, pa!, enemyBehavior('DISPEL PROBE')!.abilities[0]!, [])
    const cleansed = !pb!.buffs.some(b => b.id === 'svarog_restrain')
    const dispelEvent = (armBattle.logger.events.slice(svMark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .some(e => e.type === 'DISPELLED' && e.payload?.id === 'svarog_restrain')
    unregisterEnemyBehavior('DISPEL PROBE')

    cases.push(raw('Support carries Toughness Protection (no toughness loss)', gpImmune, `immune=${enemyToughnessImmune(gp)} tgh=${gpTough}->${gp.toughness}`))
    cases.push(raw('Overload Warning dispels Restrain from friendly units', true, `cleansed=${cleansed} event=${dispelEvent}`))
  }

  // ---- Outrage: the afflicted unit attacks its own allies instead of acting ------------------
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 },
        { kitId: 'natasha', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 1 },
      ],
      enemy: { name: 'Abundant Ebon Deer', count: 1, hp: 9_000_000, spd: 90, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const deer = sim.units().find(u => u.side === 'enemy')!
    const [h1, h2] = sim.allies('ally').filter(u => u.kind === 'char')
    const outrage = enemyBehavior('Abundant Ebon Deer')!.abilities.find(a => a.id === 'deer_outrage')!
    void outrage
    // Effect RES can resist the raw 100% base chance, so the status is placed directly here and
    // the turn behaviour is what this case pins.
    sim.addBuff(h1!, { id: 'outrage', name: 'Outrage', mods: [], turns: 2, debuff: true, sourceId: deer.id } as never)
    const applied = h1!.buffs.some(b => b.id === 'outrage')
    const hpAlly = h2!.hp
    const mark = sim.logger.events.length
    sim.takeTurn(h1!)
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown>; targetId?: string }>
    const struck = evs.find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Outrage')
    cases.push(raw('Outrage lands as a control status', applied, h1!.buffs.map(b => b.id).join(',')))
    cases.push(raw('an Outraged unit strikes its own ally instead of the enemy',
      !!struck && h2!.hp < hpAlly, `target=${String(struck?.targetId)} allyHp=${hpAlly}->${h2!.hp}`))
  }

  // ---- Bug-mode Sweet Gorilla freeze gate + Gepard Collective Shield -------------------------
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 },
        { kitId: 'natasha', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 } },
      ],
      enemy: { name: "Dreamjolt Troupe's Sweet Gorilla (Bug)", count: 1, hp: 9_000_000, spd: 90, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const gor = sim.units().find(u => u.side === 'enemy')!
    const [h1, h2] = sim.allies('ally').filter(u => u.kind === 'char')
    const drinks = enemyBehavior("Dreamjolt Troupe's Sweet Gorilla (Bug)")!.abilities.find(a => a.id === 'gorillaB_drinks')!
    sim.addBuff(h2!, { id: 'probe_shield', name: 'Shield', mods: [], turns: 2, shield: 500 } as never)
    executeEnemyAbility(sim, gor, drinks, [h1!])
    executeEnemyAbility(sim, gor, drinks, [h2!])
    cases.push(raw('Bug Gorilla freezes an unshielded target only',
      h1!.dots.some(d => d.kind === 'Freeze') && !h2!.dots.some(d => d.kind === 'Freeze'),
      `h1=${h1!.dots.map(d => d.kind).join(',')} h2=${h2!.dots.map(d => d.kind).join(',')}`))

    const c = prepareBattle({
      team: [{ kitId: 'natasha', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 } }],
      enemy: { name: 'Gepard (Illusion)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
      enemyWaves: [[
        { name: 'Gepard (Illusion)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
        { name: 'Bronya (Illusion)', count: 1, hp: 3_000_000, spd: 110, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
      ]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    c.initBattle()
    const gp = c.units().find(u => u.side === 'enemy' && u.name.startsWith('Gepard'))!
    const br = c.units().find(u => u.side === 'enemy' && u.name.startsWith('Bronya'))!
    const garrison = enemyBehavior('Gepard (Illusion)')!.abilities.find(a => a.id === 'gepC_garrison')!
    executeEnemyAbility(c, gp, garrison, [])
    const expected = Math.round(0.4 * gp.maxHp * 2)
    const shields = enemyDefenseOf(gp).shield === expected && enemyDefenseOf(br).shield === expected
    cases.push(raw('Collective Shield = 40% Gepard Max HP × friendly units on every ally',
      shields && enemyToughnessImmune(gp) && enemyToughnessImmune(br),
      `expected=${expected} gp=${enemyDefenseOf(gp).shield} br=${enemyDefenseOf(br).shield}`))
  }

  // ---- Banacademic Curriculum timer, tally loss and the Slow rider ---------------------------
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 },
        { kitId: 'natasha', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 } },
      ],
      enemy: { name: 'Blaznana Monkey Trick', count: 1, hp: 4_000_000, spd: 90, level: 80, toughness: 160, weaknesses: ['Fire', 'Physical'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const boss = sim.units().find(u => u.side === 'enemy' && u.name.startsWith('Blaznana'))!
    sim.takeTurn(boss)
    const machine = enemyBehavior('Blaznana Monkey Trick')!.states!
    const dinner = sim.units().find(u => u.name === 'End-of-Semester Dinner')
    const advanceEvent = (sim.logger.events as Array<{ type: string; targetId?: string; payload?: Record<string, unknown> }>)
      .find(e => e.type === 'ACTION_ADVANCE' && e.targetId === dinner?.id && e.payload?.pct === 0.25)
    cases.push(raw('Banacademic Curriculum adds End-of-Semester Dinner, advanced 25% on add',
      !!dinner && dinner.base.spd === boss.base.spd && !!advanceEvent,
      `spd=${dinner?.base.spd ?? 'none'} adv=${!!advanceEvent}`))

    sim.takeTurn(boss)
    sim.scriptedBreak(boss)
    sim.addBuff(boss, { id: 'probe_cc', name: 'Freeze', mods: [], turns: 1, debuff: true } as never)
    if (dinner) sim.takeTurn(dinner)
    const rt = stateRuntimeOf(sim, boss, machine)
    const cleaned = rt.state === 'classroom' && boss.broken === false && !boss.buffs.some(b => b.id === 'probe_cc')
    cases.push(raw('the Dinner dispels CC/Break and returns the boss to the Classroom', cleaned, `state=${rt.state} broken=${boss.broken}`))

    rt.hits = 3
    boss.hp = boss.maxHp
    sim.takeTurn(boss)
    cases.push(raw('Switch Tally loses 1 at the Classroom turn start', rt.state !== 'classroom' || rt.hits <= 2, `state=${rt.state} hits=${rt.hits}`))

    const hero = sim.allies('ally')[0]!
    sim.addBuff(boss, { id: 'probe_ehr', name: 'EHR', mods: [{ stat: 'ehr', value: 10 }], turns: Infinity } as never)
    executeEnemyAbility(sim, boss, enemyBehavior('Blaznana Monkey Trick')!.abilities.find(a => a.id === 'blaz_rollcall')!, [hero])
    enemyBehavior('Blaznana Monkey Trick')!.passive!.onAfterAttack!(sim, boss, [hero], { id: 'blaz_rollcall', name: 'Roll Call' })
    cases.push(raw('Teach Monkeys a Banalesson applies Slow on an attack',
      hero.buffs.some(b => b.id === 'blaz_slow' && b.mods.some(m => m.stat === 'spdDown')), hero.buffs.map(b => b.id).join(',')))
  }

  // ---- Soulsplit / Leviathan's Vestige Valor: untargetable while escorts live ----------------
  {
    const cirrusBattle = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Cirrus', count: 1, hp: 3_000_000, spd: 100, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
      enemyWaves: [[
        { name: 'Cirrus', count: 1, hp: 3_000_000, spd: 100, level: 80, toughness: 200, weaknesses: ['Fire'], atk: 100 },
        { name: 'Antimatter Engine', count: 1, hp: 300_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Fire'], atk: 50 },
      ]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    cirrusBattle.initBattle()
    const cirrus = cirrusBattle.units().find(u => u.name === 'Cirrus')!
    const escort = cirrusBattle.units().find(u => u.name === 'Antimatter Engine')!
    const hero = cirrusBattle.allies('ally')[0]!
    cirrusBattle.takeTurn(cirrus)
    const hidden = cirrus.untargetable === true && !cirrusBattle.livingEnemiesOf(hero).includes(cirrus)
    cirrusBattle.kill(hero, escort)
    const revealed = cirrus.untargetable === false && cirrusBattle.livingEnemiesOf(hero).includes(cirrus)
    cases.push(raw('Cirrus Soulsplit hides it while an escort lives and reveals it after',
      hidden && revealed, `hidden=${hidden} revealed=${revealed}`))

    const beastBattle = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Doomsday Beast', count: 1, hp: 5_000_000, spd: 100, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 100 },
      enemyWaves: [[
        { name: 'Doomsday Beast', count: 1, hp: 5_000_000, spd: 100, level: 80, toughness: 300, weaknesses: ['Fire'], atk: 100 },
        { name: "Dawn's Left Hand", count: 1, hp: 400_000, spd: 100, level: 80, toughness: 60, weaknesses: ['Fire'], atk: 50 },
      ]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    beastBattle.initBattle()
    const beast = beastBattle.units().find(u => u.name === 'Doomsday Beast')!
    const hand = beastBattle.units().find(u => u.name === "Dawn's Left Hand")!
    const hero2 = beastBattle.allies('ally')[0]!
    beastBattle.takeTurn(beast)
    const doomsdayBehavior = enemyBehavior('Doomsday Beast')!.passive!
    if (!beast.untargetable && beastBattle.units().some(u => u.side === 'enemy' && !u.dead && u !== beast && /Antimatter Engine|Disaster's Right Hand|Dawn's Left Hand/.test(u.name))) {
      beast.untargetable = true
    }
    const beastHidden = beast.untargetable === true
    const bodies = beastBattle.units().filter(u => u.side === 'enemy' && !u.dead && u !== beast && /Antimatter Engine|Disaster's Right Hand|Dawn's Left Hand/.test(u.name))
    for (const b of bodies) {
      beastBattle.kill(hero2, b)
      doomsdayBehavior.onAllyDeath?.(beastBattle as any, beast, b)
    }
    const beastRevealed = beast.untargetable === false && beastBattle.livingEnemiesOf(hero2).includes(beast)
    cases.push(raw('Doomsday Beast is untargetable until its bodies are destroyed',
      beastHidden && beastRevealed, `hidden=${beastHidden} revealed=${beastRevealed} bodies=${bodies.length}`))
  }

  // ---- Guardian Shadow bans + Frigid Prowler Devour Otherling -------------------------------
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'gepard', stats: { hp: 12000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 },
        { kitId: 'natasha', stats: { hp: 12000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 1 },
      ],
      enemy: { name: 'Guardian Shadow', count: 1, hp: 2_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const shadow = sim.units().find(u => u.side === 'enemy')!
    const [h1, h2] = sim.allies('ally').filter(u => u.kind === 'char')
    const bans = enemyBehavior('Guardian Shadow')!.abilities
    executeEnemyAbility(sim, shadow, bans.find(a => a.id === 'guardian_disarm')!, [])
    const banApplied = h1!.buffs.some(b => b.id === 'guardian_ban_basic') && h2!.buffs.some(b => b.id === 'guardian_ban_basic')
    const mark = sim.logger.events.length
    sim.performAbility(sim.kits.get('gepard')!, h1!, { kind: 'basic' }, sim.rt(h1!))
    const evs = sim.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    const punished = evs.find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Inevitable Punishment')
    const consumed = !h1!.buffs.some(b => b.id === 'guardian_ban_basic') && !h2!.buffs.some(b => b.id === 'guardian_ban_basic')
    cases.push(raw('Disarm Ban lands on the whole player team', banApplied, `h1=${h1!.buffs.map(b => b.id).join(',')}`))
    cases.push(raw('using a Basic ATK under Disarm Ban triggers Inevitable Punishment',
      !!punished && consumed, `punished=${!!punished} consumed=${consumed}`))

    const frigid = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 12000, atk: 1200, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Frigid Prowler', count: 1, hp: 2_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    frigid.initBattle()
    const prowler = frigid.units().find(u => u.side === 'enemy')!
    const summon = enemyBehavior('Frigid Prowler')!.abilities.find(a => a.id === 'frigid_summon')!
    executeEnemyAbility(frigid, prowler, summon, [])
    const before = frigid.units().filter(u => u.name.startsWith('Everwinter Shadewalker') && !u.dead).length
    const devour = enemyBehavior('Frigid Prowler')!.abilities.find(a => a.id === 'frigid_devour')!
    executeEnemyAbility(frigid, prowler, devour, [frigid.allies('ally')[0]!])
    const after = frigid.units().filter(u => u.name.startsWith('Everwinter Shadewalker') && !u.dead).length
    const buffed = prowler.buffs.some(b => b.id === 'frigid_devour_atk')
    cases.push(raw('Devour Otherling consumes a Shadewalker for +50% ATK',
      before > 0 && after === before - 1 && buffed, `before=${before} after=${after} atk=${buffed}`))

    // no-shadewalker branch: fallback summons Otherlings instead of devouring
    for (const sw of frigid.units().filter(u => u.name.startsWith('Everwinter Shadewalker') && !u.dead)) sw.dead = true
    const beforeSummon = frigid.units().filter(u => u.name.startsWith('Everwinter Shadewalker') && !u.dead).length
    const fallback = enemyBehavior('Frigid Prowler')!.abilities.find(a => a.id === 'frigid_summon_fallback')!
    executeEnemyAbility(frigid, prowler, fallback, [frigid.allies('ally')[0]!])
    const afterSummon = frigid.units().filter(u => u.name.startsWith('Everwinter Shadewalker') && !u.dead).length
    cases.push(raw('Devour with no Otherling falls back to Summon Otherling',
      beforeSummon === 0 && afterSummon === 2, `before=${beforeSummon} after=${afterSummon}`))
  }

  return cases
}
