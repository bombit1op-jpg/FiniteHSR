/**
 * P2 architecture regressions: centralized BattleState ops, typed HP damage policies,
 * read-only buff views, canonical six-slot equipment, ResolvedBattleSetup normalization,
 * isolated party-store mirror, and raw-data progression drift.
 */
import { spawnSync } from 'node:child_process'
import { BattleState } from '../../src/core/battle/BattleState'
import { prepareBattle, resolveBattleSetup, ENEMY_PRESETS } from '../../src/core/battle'
import { applyHpDamage, applyIncomingDamage, HP_DAMAGE_POLICY } from '../../src/core/combat/HpChange'
import { mergedBuffs, effWithBuffs, unitWithBuffs } from '../../src/core/combat/StatResolver'
import { canonicalGearPieces, EQUIPMENT_SLOTS } from '../../src/core/equipment'
import { resolveBuild } from '../../src/core/build'
import { presetTeam } from '../../src/core/battle'
import { PROG } from '../../src/core/progression'
import { emptyCollection, createParty } from '../../src/core/party'
import { store, type TeamRowState } from '../../src/entities/party'
import { adoptLegacyTeam, pushSlotsToStore, syncActiveToStore } from '../../src/entities/party/model/partyStoreAdapter'
import type { Buff, GearConfig, Unit } from '../../src/core/entities/Unit'
import { case_, REPO_ROOT, type Case } from '../suites'

const unit = (hp: number, maxHp: number, extra: Partial<Unit> = {}): Unit =>
  ({ hp, maxHp, dead: false, buffs: [], base: { hp: maxHp, atk: 100, def: 50, spd: 100 }, ...extra } as Unit)

const buff = (id: string, stat: Buff['mods'][number]['stat'], value: number): Buff =>
  ({ id, name: id, mods: [{ stat, value }], turns: Infinity })

const row = (id: string, kitId: string): TeamRowState => ({
  id, kitId, stats: {}, coneId: '', si: 1, relic1: '', relic2: '', planar: '',
  eidolon: 0, levels: { basic: 1, skill: 1, ult: 1, talent: 1 }, traces: true,
  skillPriority: 0, skillPattern: 'auto', skillRotation: '', strategy: {}, pieces: [],
})

function hpPolicies(): Case[] {
  const cases: Case[] = []
  const normalCount = unit(100, 100, { hpCount: 2 })
  const first = applyHpDamage(normalCount, 50, 'normal', { attack: true })
  cases.push(case_('P2.HP normal attack consumes one HP Count without HP loss',
    normalCount.hp === 100 && normalCount.hpCount === 1 && first.hpLoss === 0
    && first.hpCountLost === 1 && first.lethal === false && first.overloadGain === 0,
    `hp=${normalCount.hp} count=${normalCount.hpCount} res=${JSON.stringify(first)}`))
  const last = applyHpDamage(normalCount, 50, 'normal', { attack: true })
  cases.push(case_('P2.HP last HP Count reports lethal',
    normalCount.hpCount === 0 && last.lethal === true && last.hpLoss === 0,
    `count=${normalCount.hpCount} res=${JSON.stringify(last)}`))
  const dotCount = unit(100, 100, { hpCount: 2 })
  const dot = applyHpDamage(dotCount, 40, 'dot', { attack: true })
  cases.push(case_('P2.HP DoT ignores HP Count and still uses Overload policy',
    dotCount.hpCount === 2 && dotCount.hp === 60 && dot.hpLoss === 40
    && HP_DAMAGE_POLICY.dot.useHpCount === false && HP_DAMAGE_POLICY.dot.useOverload === true
    && HP_DAMAGE_POLICY.additional.useOverload === true && HP_DAMAGE_POLICY.break.useOverload === true,
    `count=${dotCount.hpCount} hp=${dotCount.hp} res=${JSON.stringify(dot)}`))
  const overload = unit(10, 100, { overload: 0 })
  const ov = applyHpDamage(overload, 15, 'normal')
  cases.push(case_('P2.HP Overloadable unit floors at 1 HP and banks excess',
    overload.hp === 1 && overload.overload === 6 && ov.hpLoss === 9 && ov.overloadGain === 6,
    `hp=${overload.hp} overload=${overload.overload} res=${JSON.stringify(ov)}`))
  const trueUnit = unit(10, 100, { hpCount: 2, overload: 5 })
  const tr = applyHpDamage(trueUnit, 20, 'true', { attack: true })
  cases.push(case_('P2.HP true damage bypasses HP Count/Overload and allows overkill',
    trueUnit.hp === -10 && trueUnit.hpCount === 2 && trueUnit.overload === 5
    && tr.hpLoss === 20 && tr.lethal === true,
    `hp=${trueUnit.hp} res=${JSON.stringify(tr)}`))
  const trueClamp = unit(10, 100, { hpCount: 2, overload: 5 })
  const tc = applyHpDamage(trueClamp, 20, 'true', { attack: true, floor: 0 })
  cases.push(case_('P2.HP explicit damage floor clamps intentional zero-floor hits',
    trueClamp.hp === 0 && tc.hpLoss === 10 && tc.lethal === true,
    `hp=${trueClamp.hp} res=${JSON.stringify(tc)}`))
  const atrophy = unit(10, 100, { hpCount: 2, overload: 5 })
  const at = applyHpDamage(atrophy, 20, 'atrophy', { attack: true })
  cases.push(case_('P2.HP atrophy bypasses Count/Overload and clamps at 0 HP',
    atrophy.hp === 0 && atrophy.hpCount === 2 && atrophy.overload === 5
    && at.hpLoss === 10 && at.lethal === true,
    `hp=${atrophy.hp} res=${JSON.stringify(at)}`))
  const dead = unit(0, 100, { dead: true })
  const none = applyHpDamage(dead, 50, 'normal')
  cases.push(case_('P2.HP dead target and non-positive amount are no-ops',
    none.hpLoss === 0 && dead.hp === 0
    && applyHpDamage(unit(50, 100), 0, 'normal').hpLoss === 0
    && applyIncomingDamage(unit(100, 100, { hpCount: 1 }), 10, true).hpCountLost === 1,
    JSON.stringify(none)))
  return cases
}

function hpDamagePaths(): Case[] {
  const mk = (enemy = { ...ENEMY_PRESETS.mob, count: 1, hp: 1_000_000, spd: 1 }) => {
    const sim = prepareBattle({
      team: [
        { kitId: 'seele', stats: { hp: 10_000, atk: 100, def: 0, spd: 100 } },
        { kitId: 'hook', stats: { hp: 10_000, atk: 100, def: 0, spd: 100 } },
      ],
      enemy, cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const losses: number[] = []
    const probeKit = {
      id: 'p2_hp_probe', name: 'P2 HP Probe', elem: 'Fire', energyMax: 100,
      base: { level: 80, hp: 1000, atk: 1, def: 1, spd: 100 },
      decide: () => ({ kind: 'basic' } as const), perform: () => {},
      onAllyHpLoss: (_s: unknown, _owner: Unit, _target: Unit, amount: number) => { losses.push(amount) },
    } as never
    sim.kits.set('p2_hp_probe', probeKit)
    const probe = sim.roster.find(u => u.side === 'ally' && u.kitId === 'hook')!
    probe.kitId = 'p2_hp_probe'
    return {
      sim, losses,
      target: sim.roster.find(u => u.side === 'ally' && u.kitId === 'seele')!,
      attacker: sim.roster.find(u => u.side === 'enemy')!,
    }
  }

  const raw = mk()
  raw.target.hp = 10
  const rawRes = raw.sim.hpDamage(raw.target, 25, 'true', { floor: 0 })
  const silent = mk()
  silent.target.hp = 10
  const silentRes = silent.sim.hpDamage(silent.target, 25, 'true', { floor: 0, notifyAllyLoss: false })
  const trueHit = mk()
  trueHit.target.hp = 10
  trueHit.target.hpCount = 2
  trueHit.target.overload = 5
  trueHit.sim.trueDamage(trueHit.attacker, trueHit.target, 25)
  const count = mk()
  count.target.hpCount = 2
  const countRes = count.sim.hpDamage(count.target, 50, 'normal', { attack: true })
  const overload = mk()
  overload.target.hp = 50
  overload.target.overload = 0
  const overRes = overload.sim.hpDamage(overload.target, 60, 'normal')
  const atrophy = mk()
  atrophy.target.hp = 10
  atrophy.target.hpCount = 2
  atrophy.target.overload = 5
  atrophy.sim.atrophyDamage(atrophy.attacker, atrophy.target, 25)
  const shared = mk({ ...ENEMY_PRESETS.mob, name: 'Shared HP Probe', count: 2, hp: 1000, sharedHp: true, spd: 100 })
  const sharedUnits = shared.sim.roster.filter(u => u.side === 'enemy')
  const sharedRes = shared.sim.hpDamage(sharedUnits[0]!, 100, 'true', { floor: 0 })

  return [
    case_('P2.HP sim.hpDamage explicit floor clamps overkill and fires onAllyHpLoss',
      raw.target.hp === 0 && rawRes.hpLoss === 10 && JSON.stringify(raw.losses) === JSON.stringify([10]),
      `hp=${raw.target.hp} res=${JSON.stringify(rawRes)} losses=${JSON.stringify(raw.losses)}`),
    case_('P2.HP sim.hpDamage can opt out of onAllyHpLoss for fatal/countdown damage',
      silent.target.hp === 0 && silentRes.hpLoss === 10 && silent.losses.length === 0,
      `hp=${silent.target.hp} res=${JSON.stringify(silentRes)} losses=${JSON.stringify(silent.losses)}`),
    case_('P2.HP trueDamage overkill bypasses Count/Overload and reports full loss to onAllyHpLoss',
      trueHit.target.hp === 0 && trueHit.target.dead === true && trueHit.target.hpCount === 2 && trueHit.target.overload === 5
      && JSON.stringify(trueHit.losses) === JSON.stringify([25]),
      `hp=${trueHit.target.hp} dead=${trueHit.target.dead} count=${trueHit.target.hpCount} ov=${trueHit.target.overload} losses=${JSON.stringify(trueHit.losses)}`),
    case_('P2.HP sim.hpDamage attack consumes HP Count without HP loss/onAllyHpLoss',
      count.target.hp === count.target.maxHp && count.target.hpCount === 1 && countRes.hpLoss === 0
      && countRes.hpCountLost === 1 && count.losses.length === 0,
      `hp=${count.target.hp} count=${count.target.hpCount} res=${JSON.stringify(countRes)} losses=${JSON.stringify(count.losses)}`),
    case_('P2.HP sim.hpDamage normal Overload floors at 1 HP, banks overflow, fires onAllyHpLoss',
      overload.target.hp === 1 && overload.target.overload === 11 && overRes.hpLoss === 49
      && overRes.overloadGain === 11 && JSON.stringify(overload.losses) === JSON.stringify([49]),
      `hp=${overload.target.hp} ov=${overload.target.overload} res=${JSON.stringify(overRes)} losses=${JSON.stringify(overload.losses)}`),
    case_('P2.HP atrophyDamage bypasses Count/Overload, clamps at 0 and fires onAllyHpLoss',
      atrophy.target.hp === 0 && atrophy.target.dead === true && atrophy.target.hpCount === 2 && atrophy.target.overload === 5
      && JSON.stringify(atrophy.losses) === JSON.stringify([10]),
      `hp=${atrophy.target.hp} count=${atrophy.target.hpCount} ov=${atrophy.target.overload} losses=${JSON.stringify(atrophy.losses)}`),
    case_('P2.HP sim.hpDamage mirrors shared-HP group loss',
      sharedUnits.length === 2 && sharedRes.hpLoss === 100
      && sharedUnits.every(u => u.hp === 900),
      `hps=${JSON.stringify(sharedUnits.map(u => u.hp))} res=${JSON.stringify(sharedRes)}`),
  ]
}

function battleStateOps(): Case[] {
  const st = new BattleState()
  st.beginBattleStart()
  const inStart = st.inBattleStart
  st.endBattleStart()
  st.advanceClock(12.5)
  st.advanceClock(7.5)
  const elapsed = st.avElapsed
  const total = st.totalAv
  st.resetWaveClock(3)
  st.enterWave()
  st.enterCycle(2)
  st.finish('clear')
  st.setForcedDefeat('wiped')
  const t1 = st.beginUnitTurn('a')
  st.beginUnitTurn('b')
  const t2 = st.beginUnitTurn('a')
  st.setPunchline(5)
  st.setPunchline(3)
  st.setPunchline(9)
  const r1 = st.recordRoll()
  const r2 = st.recordRoll()
  st.recordLogLine('line')
  const actor = unit(10, 10)
  const prevActor = st.setCurrentActor(actor)
  const first = st.beginAttackIdentity('atk1', 'act1', 't1', true)
  const same = st.beginAttackIdentity('atk1', 'act1', 't1', true)
  const next = st.beginAttackIdentity('atk2', 'act1', 't2', true)
  const nonSeq = st.beginAttackIdentity('ignored', 'ignored', 't3', false)
  const nonSeqState = { atkKey: st.atkKey, atkAct: st.atkAct, toughKey: st.toughKey }
  const actBefore = st.actSeq
  st.resetAttackActivation()
  const afterReset = st.beginAttackIdentity('atk2', 'act2', 't3', true)
  const seqBeforeMint = st.attackSeq
  st.mintEnemyAttackIdentity('e1', 42)
  st.setToughRed(5)
  st.addToughRed(3)
  st.addAttackToughRed(4)
  st.recordAttackTough('e1', 5)
  st.recordAttackTough('e1', 0)
  st.noteAttackBrokenBefore('e1', false)
  st.noteAttackBrokenBefore('e1', true)
  const toughBeforeReset = { toughRed: st.toughRed, attackToughRed: st.attackToughRed, byTarget: { ...st.attackToughByTarget }, broken: { ...st.attackBrokenBefore } }
  st.resetAttackToughWindow()
  st.setTargetOverride('a1', { sourceId: 's1', targetId: 't1', turns: 1 })
  st.setTargetOverride('a2', { sourceId: 's2', targetId: 't2', turns: 1 })
  st.clearTargetOverridesFrom('s1')
  const overrides = [...st.targetOverrides.keys()]
  st.deleteTargetOverride('a2')
  st.addDamageAccount('A', 'skill', 100)
  st.addDamageAccount('A', 'skill', 50)
  st.foldOwnerDamage('o1', 'skill', 100, 'skill', 'Quantum')
  st.foldOwnerDamage('o1', 'skill', 50, 'skill', 'Quantum')
  const skill = st.ownerSkill.get('o1')?.get('skill')
  const axis = st.ownerAxis.get('o1')?.get('skill')
  const elem = st.ownerElem.get('o1')?.get('Quantum')
  return [
    case_('P2.STATE battle-start / clock / wave / cycle / finish transitions are centralized',
      inStart && !st.inBattleStart && elapsed === 20 && total === 20 && st.avElapsed === 3
      && st.totalAv === 20 && st.wave === 2 && st.cycle === 2
      && st.endReason === 'clear' && st.forcedDefeat === 'wiped',
      `inStart=${inStart} elapsed=${elapsed} total=${total} av=${st.avElapsed} wave=${st.wave} cycle=${st.cycle}`),
    case_('P2.STATE per-unit/global turn, punchline peak, roll and log counters',
      t1 === 1 && t2 === 2 && st.battleTurn === 3 && st.punchline === 9 && st._punchlinePeak === 9
      && r1 === 1 && r2 === 2 && st.logLines.length === 1,
      `turns=${t1}/${t2}/${st.battleTurn} punchline=${st.punchline}/${st._punchlinePeak} rolls=${r1}/${r2}`),
    case_('P2.STATE actor setters return previous actor',
      prevActor === undefined && st.currentActor === actor,
      `prev=${String(prevActor)} current=${String(st.currentActor?.id)}`),
    case_('P2.STATE attack identity increments new attacks and preserves non-sequential attack ids',
      first.newAttack && first.newToughness && !same.newAttack && !same.newToughness
      && next.newAttack && next.newToughness && !nonSeq.newAttack && nonSeq.newToughness
      && nonSeqState.atkKey === 'atk2' && nonSeqState.atkAct === 'act1' && nonSeqState.toughKey === 't3',
      `first=${JSON.stringify(first)} same=${JSON.stringify(same)} next=${JSON.stringify(next)} nonSeq=${JSON.stringify(nonSeq)} state=${JSON.stringify(nonSeqState)}`),
    case_('P2.STATE reset activation and enemy attack identity minting',
      st.actSeq === actBefore + 2 && afterReset.newAttack && afterReset.newToughness
      && st.attackSeq === seqBeforeMint + 1 && st.atkKey === 'e1|enemy|42'
      && st.atkAct === `e1|${st.actSeq}`,
      `actSeq=${st.actSeq} mint=${st.atkKey}/${st.atkAct}`),
    case_('P2.STATE toughness helpers accumulate, preserve first broken marker, and reset attack window',
      toughBeforeReset.toughRed === 8 && toughBeforeReset.attackToughRed === 4
      && toughBeforeReset.byTarget.e1 === 5 && toughBeforeReset.broken.e1 === false
      && st.attackToughRed === 0 && Object.keys(st.attackToughByTarget).length === 0
      && Object.keys(st.attackBrokenBefore).length === 0 && st.toughRed === 8,
      JSON.stringify(toughBeforeReset)),
    case_('P2.STATE target overrides are source-cleared and individually deletable',
      overrides.length === 1 && overrides[0] === 'a2' && st.targetOverrides.size === 0,
      JSON.stringify(overrides)),
    case_('P2.STATE damage accounts and owner folds accumulate by skill/axis/element',
      st.accounts.get('A')?.total === 150 && st.accounts.get('A')?.bySkill.skill === 150
      && st.ownerDamage.get('o1') === 150 && skill === 150 && axis === 150 && elem === 150,
      `account=${st.accounts.get('A')?.total} owner=${st.ownerDamage.get('o1')} skill=${skill} axis=${axis} elem=${elem}`),
  ]
}

function readOnlyBuffViews(): Case[] {
  const mine = buff('mine', 'atkPct', 0.2)
  const extra = buff('extra', 'atkPct', 0.5)
  const hpExtra = buff('hpExtra', 'hpPct', 1)
  const u = unit(50, 100, { buffs: [mine] })
  const uBuffs = u.buffs
  const merged = mergedBuffs(u, [extra])
  const view = unitWithBuffs(u, [extra, hpExtra])
  const eff = effWithBuffs(u, view.buffs)
  const emptyMerged = mergedBuffs(u, [])
  return [
    case_('P2.BUFF merged buff view is new when extra exists and identity when empty',
      merged.length === 2 && merged !== uBuffs && emptyMerged === uBuffs,
      `merged=${merged.length} emptySame=${emptyMerged === uBuffs}`),
    case_('P2.BUFF unitWithBuffs view does not mutate the source unit or its buff array',
      view !== u && u.buffs === uBuffs && u.buffs.length === 1 && u.buffs[0] === mine
      && view.buffs.length === 3 && view.buffs[2] === hpExtra,
      `uBuffs=${u.buffs.length} viewBuffs=${view.buffs.length}`),
    case_('P2.BUFF effWithBuffs computes extra stats without syncing maxHp/hp',
      Math.abs(eff.atk - 170) < 1e-9 && Math.abs(eff.hp - 200) < 1e-9
      && u.maxHp === 100 && u.hp === 50,
      `atk=${eff.atk} hp=${eff.hp} unit=${u.hp}/${u.maxHp}`),
  ]
}

function equipmentAndSetup(): Case[] {
  const legacy: GearConfig = { relicSets: ['musketeer', 'passerby'], planarId: 'salsotto' }
  const legacyPieces = canonicalGearPieces(legacy)
  const partial: GearConfig = {
    planarId: 'sss',
    pieces: [{ slot: 'head', setId: 'musketeer', main: 'hpFlat', subs: [] }],
  }
  const partialPieces = canonicalGearPieces(partial)
  const build = resolveBuild({ cone: 'in_the_night', relic: 'musketeer', relicCount: 4, planar: 'salsotto' })
  const preset = presetTeam('seele')[0]?.gear ?? {}

  const setup = resolveBattleSetup({
    team: [{
      kitId: 'seele',
      build: { cone: 'in_the_night', relic: 'musketeer', relicCount: 4, planar: 'sss' },
      stats: { atk: 1234, spd: Number.NaN, critRate: Infinity },
    }],
    enemy: { ...ENEMY_PRESETS.mob, count: 1 },
    encounter: 'mob',
    cycles: 1,
    seed: 7,
    manualMods: [{ stat: 'atkPct', value: 0.1, side: 'ally' }],
  })
  const elationAuto = resolveBattleSetup({
    team: [{ kitId: 'aeon_aha' }],
    enemy: { ...ENEMY_PRESETS.mob, count: 1 },
    cycles: 1, seed: 7,
  })
  const elationOff = resolveBattleSetup({
    team: [{ kitId: 'aeon_aha' }],
    enemy: { ...ENEMY_PRESETS.mob, count: 1 },
    cycles: 1, seed: 7, aha: false,
  })
  const ahaForced = resolveBattleSetup({
    team: [{ kitId: 'seele' }],
    enemy: { ...ENEMY_PRESETS.mob, count: 1 },
    cycles: 1, seed: 7, aha: true,
  })

  return [
    case_('P2.GEAR legacy shorthand canonicalizes to six sorted pieces',
      legacyPieces.length === 6
      && JSON.stringify(legacyPieces.map(p => p.slot)) === JSON.stringify(EQUIPMENT_SLOTS)
      && JSON.stringify(legacyPieces.map(p => p.setId)) === JSON.stringify(['musketeer', 'musketeer', 'passerby', 'passerby', 'salsotto', 'salsotto'])
      && legacyPieces.every(p => p.main === '' && p.subs.length === 0),
      JSON.stringify(legacyPieces.map(p => [p.slot, p.setId]))),
    case_('P2.GEAR explicit pieces win and gain missing planar shorthand',
      partialPieces.length === 3
      && partialPieces[0]!.slot === 'head' && partialPieces[0]!.setId === 'musketeer'
      && partialPieces.filter(p => p.slot === 'sphere' || p.slot === 'rope').every(p => p.setId === 'sss'),
      JSON.stringify(partialPieces.map(p => [p.slot, p.setId]))),
    case_('P2.GEAR resolveBuild/presetTeam emit canonical pieces without legacy shorthand',
      !!build.gear && build.gear.relicSets === undefined && build.gear.planarId === undefined
      && build.gear.pieces?.length === 6
      && Array.isArray(preset.pieces) && preset.pieces.length === 6
      && preset.relicSets === undefined && preset.planarId === undefined,
      `buildPieces=${build.gear?.pieces?.length} presetPieces=${preset.pieces?.length}`),
    case_('P2.SETUP encounter supersedes inline waves/cycles and merges manual mods',
      setup.encounter?.id === 'mob' && setup.cycles === 6
      && setup.enemyWaves.length === 1 && setup.enemyWaves[0]![0]!.name === 'Ice Edge'
      && setup.manualMods.some(m => m.stat === 'atkPct' && m.value === 0.1)
      && setup.rules.id === 'mob' && setup.rules.seed === 7 && setup.rules.waveSignatures.length === 1,
      `enc=${setup.encounter?.id} cycles=${setup.cycles} mods=${setup.manualMods.length} rules=${setup.rules.id}`),
    case_('P2.SETUP build folded/stripped, stats sanitized (non-finite removed), canonical gear retained',
      setup.team[0]!.gear?.coneId === 'in_the_night' && setup.team[0]!.gear?.pieces?.length === 6
      && !('build' in setup.team[0]!)
      && JSON.stringify(setup.team[0]!.stats) === JSON.stringify({ atk: 1234 }),
      `gear=${JSON.stringify(setup.team[0]!.gear)} stats=${JSON.stringify(setup.team[0]!.stats)} build=${'build' in setup.team[0]!}`),
    case_('P2.SETUP Aha attach derived from Elation team with explicit override',
      elationAuto.addAha === true && elationOff.addAha === false && ahaForced.addAha === true,
      `auto=${elationAuto.addAha} off=${elationOff.addAha} forced=${ahaForced.addAha}`),
  ]
}

function partyMirror(): Case[] {
  const oldRows = structuredClone(store.getState().team)
  try {
    const partyA = createParty(emptyCollection(), [row('p2-a', 'seele')])
    syncActiveToStore(partyA)
    const mirroredA = store.getState().team.map(r => `${r.id}:${r.kitId}`)
    const partyB = createParty(partyA, [row('p2-b', 'pela')])
    syncActiveToStore(partyB)
    const mirroredB = store.getState().team.map(r => `${r.id}:${r.kitId}`)

    pushSlotsToStore([row('p2-legacy', 'bronya')])
    const blank = createParty(emptyCollection(), [row('p2-blank', '')])
    const adopted = adoptLegacyTeam(blank)
    const nonblank = createParty(emptyCollection(), [row('p2-live', 'seele')])
    const untouched = adoptLegacyTeam(nonblank)
    const adoptedSlots = adopted.parties.find(p => p.id === adopted.activeId)?.slots ?? []
    return [
      case_('P2.PARTY party mirror replaces store.team from active PartyCollection',
        JSON.stringify(mirroredA) === JSON.stringify(['p2-a:seele'])
        && JSON.stringify(mirroredB) === JSON.stringify(['p2-b:pela']),
        `A=${JSON.stringify(mirroredA)} B=${JSON.stringify(mirroredB)}`),
      case_('P2.PARTY adoptLegacyTeam migrates only a blank party and leaves live parties unchanged',
        adoptedSlots.length === 1 && adoptedSlots[0]!.id === 'p2-legacy' && adoptedSlots[0]!.kitId === 'bronya'
        && untouched === nonblank,
        `adopted=${JSON.stringify(adoptedSlots.map(r => r.id))} untouchedSame=${untouched === nonblank}`),
    ]
  } finally {
    pushSlotsToStore(oldRows)
  }
}

function progressionDrift(): Case[] {
  const check = spawnSync(process.execPath, ['scripts/gen-progression.mjs', '--check'], {
    cwd: REPO_ROOT, encoding: 'utf8',
  })
  return [
    case_('P2.PROGRESSION generated progression matches raw data + manifest',
      check.status === 0, (check.stdout || check.stderr || '').trim()),
    case_('P2.PROGRESSION Aha E6 minimum debt comes from ranks[6].param_list[0] (0.2)',
      JSON.stringify(PROG.aeon_aha.abilities.e6_debt) === JSON.stringify([0.2]),
      JSON.stringify(PROG.aeon_aha.abilities.e6_debt)),
  ]
}

export default (): Case[] => [
  ...hpPolicies(),
  ...hpDamagePaths(),
  ...battleStateOps(),
  ...readOnlyBuffViews(),
  ...equipmentAndSetup(),
  ...partyMirror(),
  ...progressionDrift(),
]
