/**
 * P1.07 Auto-Battle: pins central ability selection without manual UI, skillPriority/pattern
 * wiring, standard/half/custom Ultimate readiness, the automatic ult gate, and event evidence.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { autoDecide, autoPickUlts, autoTargetAction } from '../../src/core/autoai'
import { runBattle, type EnemySpec, type TeamSpec } from '../../src/core/battle'
import type { Unit } from '../../src/core/entities/Unit'
import type { Action, KitDef, KitRuntime, SimApi } from '../../src/core/kit'
import { Simulator } from '../../src/core/simulator'
import { raw as check } from '../_helpers/battle'
import { REPO_ROOT, type Case } from '../suites'

type Ev = {
  type: string
  sourceId?: string
  actionCategory?: string
  time?: number
  payload?: Record<string, unknown>
}

const events = (sim: Simulator): Ev[] => sim.logger.events as unknown as Ev[]
const started = (sim: Simulator, sourceId?: string): Ev[] =>
  events(sim).filter(e => e.type === 'ACTION_START' && (!sourceId || e.sourceId === sourceId))
const actionKind = (e: Ev | undefined): string => String(e?.payload?.actionKind ?? e?.payload?.action ?? 'NONE')
const firstKind = (sim: Simulator, sourceId: string): string => actionKind(started(sim, sourceId)[0])
const unitId = (sim: Simulator, kitId: string): string => sim.roster.find(u => u.kitId === kitId)?.id ?? ''

const enemy: EnemySpec = {
  name: 'Probe Enemy', count: 1, hp: 1_000_000, atk: 10, spd: 1, level: 80,
  toughness: 10, weaknesses: ['Quantum'],
}

const mkUnit = (kitId: string): Unit => ({
  kitId, id: kitId, kind: 'char', side: 'ally', dead: false, hp: 100, maxHp: 100,
  base: { level: 80, hp: 100, atk: 1000, def: 500, spd: 100 },
  buffs: [], dots: [], energy: 0, maxEnergy: 100,
} as unknown as Unit)

const mkKit = (id: string, extra: Partial<KitDef> = {}): KitDef => ({
  id, name: id, elem: 'Fire', energyMax: 100,
  base: { level: 80, hp: 1000, atk: 100, def: 100, spd: 100 },
  decide: () => ({ kind: 'basic' }) as Action,
  perform: () => {},
  ...extra,
})

const fakeSim = (allies: Unit[], sp = 1): SimApi => ({
  sp: () => sp,
  allies: (side: 'ally' | 'enemy' | 'neutral') => side === 'ally' ? allies : [],
  livingEnemiesOf: () => [],
  effAtk: (u: Unit) => u.base.atk,
  rng: () => 0.5,
  hasBuff: (u: Unit, id: string) => u.buffs.some(b => b.id === id),
  rt: () => ({}),
} as unknown as SimApi)

const probeTeam = (kitId: string, extra: Partial<TeamSpec> = {}): TeamSpec[] => [{
  kitId, stats: { hp: 100_000, atk: 1000, def: 5000, spd: 150 },
  energyStartFrac: 0, ...extra,
}]

const turnEvent = (opts: { energy: number; hold?: boolean; extra?: boolean; decideUlt?: boolean }): Ev | undefined => {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  const kit = mkKit('probe_turn')
  kit.holdUlt = opts.hold ? () => true : undefined
  kit.decide = () => (opts.decideUlt ? { kind: 'ult' } : { kind: 'basic' }) as Action
  sim.kits.set(kit.id, kit)
  const u = sim.addChar(kit.id, 'Turn Probe', {}, opts.energy)
  if (opts.extra) sim.rt(u).inExtraTurn = true
  sim.charTurn(u)
  return started(sim, u.id)[0]
}

export default function (): Case[] {
  const mechanics = readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')
  const auto = JSON.parse(mechanics)['Auto-Battle'] as { text: string; tables: Record<string, string>[][] }
  const text = auto.text
  const priority = auto.tables[0] ?? []
  const levels = priority.map(row => String(row.PriorityLevel))
  const dataOk = text.includes('more Skill Points the team has') &&
    text.includes('avoid characters with more than 80% current HP') &&
    text.includes('matching weakness or are weakness broken') &&
    text.includes('not use Ultimates at 0 AV') &&
    text.includes('ally reaches 50% current HP') &&
    text.includes('higher priority Ultimates are used first') &&
    levels.join(',') === '6,5,4,3,2,1' &&
    String(priority[0]?.Ultimates).includes('Asta') &&
    String(priority[5]?.Ultimates).includes('Huohuo')

  const lowAlly = mkUnit('blade')
  lowAlly.hp = 20
  const healthyAlly = mkUnit('jingliu')
  healthyAlly.hp = 90
  const sustainActor = mkUnit('gallagher')
  const sustainSim = fakeSim([lowAlly, healthyAlly, sustainActor])
  const sustainCtx = { skillPattern: 'auto' } as KitRuntime
  const sustainChoice = autoDecide(sustainSim, sustainActor, sustainCtx, mkKit('gallagher'))

  const dps = mkUnit('seele')
  const supportActor = mkUnit('sparkle')
  const supportSim = fakeSim([dps, supportActor])
  const supportCtx = { skillPattern: 'auto', mainDpsId: 'seele' } as KitRuntime
  const supportKit = mkKit('sparkle', { decide: () => ({ kind: 'skill' }) as Action })
  const supportChoice = autoDecide(supportSim, supportActor, supportCtx, supportKit)
  dps.buffs = [{ id: 'probe_buff', name: 'Probe Buff' } as never]
  const supportDelegates = autoDecide(supportSim, supportActor, supportCtx, supportKit)?.kind === 'skill'
  const dpsDelegates = autoDecide(supportSim, dps, { skillPattern: 'auto' } as KitRuntime, mkKit('seele'))?.kind === 'skill'
  const manualPattern = autoDecide(sustainSim, sustainActor, { skillPattern: 'rotation' } as KitRuntime, mkKit('gallagher')) === undefined
  const spEconomyChoice = autoDecide(supportSim, supportActor, {
    skillPattern: 'auto', mainDpsId: 'seele', strategy: { spEconomy: true },
  } as KitRuntime, mkKit('sparkle'))
  const roleOk = sustainChoice?.kind === 'skill' && supportChoice?.kind === 'skill' &&
    supportDelegates && dpsDelegates && manualPattern && spEconomyChoice?.kind === 'basic'

  const skillOn = runBattle({ team: probeTeam('seele', { skillPriority: 2, skillPattern: 'rotation', skillRotation: 'B' }), enemy, cycles: 1, seed: 7, log: { debug: 5 } })
  const skillOff = runBattle({ team: probeTeam('seele', { skillPriority: 0, skillPattern: 'rotation', skillRotation: 'B' }), enemy, cycles: 1, seed: 7, log: { debug: 5 } })
  const seeleSkill = firstKind(skillOn, unitId(skillOn, 'seele'))
  const seeleBasic = firstKind(skillOff, unitId(skillOff, 'seele'))
  const rotation = runBattle({
    team: probeTeam('sparkle', { skillPriority: 0, skillPattern: 'rotation', skillRotation: 'B' }),
    enemy, cycles: 1, seed: 7, log: { debug: 5 },
  })
  const rotationKind = firstKind(rotation, unitId(rotation, 'sparkle'))
  const wiringOk = seeleSkill === 'skill' && seeleBasic === 'basic' && rotationKind === 'basic'

  const gateSim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  const fullKit = mkKit('probe_full')
  const halfKit = mkKit('probe_half', { ultActivation: { kind: 'energy', at: 'half' } })
  const readyKit = mkKit('probe_ready', { ultActivation: { kind: 'ready', check: (_s, _u, ctx) => ctx.ready === true } })
  gateSim.kits.set(fullKit.id, fullKit)
  gateSim.kits.set(halfKit.id, halfKit)
  gateSim.kits.set(readyKit.id, readyKit)
  const full = gateSim.addChar(fullKit.id, 'Full', {}, 1)
  const half = gateSim.addChar(halfKit.id, 'Half', {}, 0.5)
  const ready = gateSim.addChar(readyKit.id, 'Ready', {}, 0)
  const fullReady = gateSim.turns.canUltimate(fullKit, full)
  full.energy = full.maxEnergy - 1
  const fullNotReady = gateSim.turns.canUltimate(fullKit, full)
  const halfReady = gateSim.turns.canUltimate(halfKit, half)
  const readyBlocked = gateSim.turns.canUltimate(readyKit, ready)
  gateSim.rt(ready).ready = true
  const readyOpen = gateSim.turns.canUltimate(readyKit, ready)
  const gateOk = fullReady && !fullNotReady && halfReady && !readyBlocked && readyOpen

  const rankAlly = (kitId: string, hp = 100): Unit => {
    const u = mkUnit(kitId); u.hp = hp; return u
  }
  const rankSim = (allies: Unit[]) => ({
    allies: (side: string) => side === 'ally' ? allies : [],
    rt: () => ({}),
  } as unknown as SimApi)
  const ranked = autoPickUlts(rankSim([rankAlly('seele'), rankAlly('kafka'), rankAlly('tribbie')]),
    [rankAlly('seele'), rankAlly('kafka'), rankAlly('tribbie')]).map(u => u.kitId).join(',')
  const healFull = autoPickUlts(rankSim([rankAlly('bailu'), rankAlly('seele')]), [rankAlly('bailu')]).length === 0
  const healLow = autoPickUlts(rankSim([rankAlly('bailu'), rankAlly('seele', 40)]), [rankAlly('bailu')]).length === 1
  const priorityOk = ranked === 'tribbie,kafka,seele' && healFull && healLow

  const enemyUnit = (hp: number, weakness: boolean, id: string): Unit => {
    const e = mkUnit('enemy')
    e.id = id; e.side = 'enemy'; e.hp = hp; e.maxHp = 1000; e.toughness = 10; e.maxToughness = 10
    e.weaknesses = weakness ? ['Quantum'] : []
    return e
  }
  const targetSim = (enemies: Unit[]) => ({
    livingEnemiesOf: () => enemies, rt: () => ({}),
  } as unknown as SimApi)
  const actor = mkUnit('seele'); actor.elem = 'Quantum'
  const weak = enemyUnit(900, true, 'weak')
  const low = enemyUnit(100, false, 'low')
  const basicTarget = autoTargetAction(targetSim([low, weak]), actor, { kind: 'basic' })
  const ultTarget = autoTargetAction(targetSim([enemyUnit(100, false, 'low'), enemyUnit(500, false, 'mid')]), actor, { kind: 'ult' })
  const targetIdOf = (a: Action): string | undefined => 'targetId' in a ? a.targetId : undefined
  const targetOk = targetIdOf(basicTarget) === 'weak' && targetIdOf(ultTarget) === 'mid'

  const qingSkill = autoDecide(fakeSim([actor]), actor, { skillPattern: 'auto', hand: [3, 0, 1] } as KitRuntime,
    mkKit('qingque', { decide: () => ({ kind: 'skill' }) as Action }))
  const qingBasic = autoDecide(fakeSim([actor]), actor, { skillPattern: 'auto', hand: [1, 0, 1] } as KitRuntime,
    mkKit('qingque', { decide: () => ({ kind: 'skill' }) as Action }))
  const seeleRuleSkill = autoDecide(fakeSim([healthyAlly, actor]), actor, { skillPattern: 'auto' } as KitRuntime,
    mkKit('seele'))
  actor.buffs = [{ id: 'seele_spd', name: 'Resurgence' } as never]
  const seeleRuleBasic = autoDecide(fakeSim([actor]), actor, { skillPattern: 'auto' } as KitRuntime, mkKit('seele'))
  const ruleOk = qingSkill?.kind === 'skill' && qingBasic?.kind === 'basic' &&
    seeleRuleSkill?.kind === 'skill' && seeleRuleBasic?.kind === 'basic'

  const ting = mkUnit('tingyun'); ting.id = 'ting'
  const tingFull = mkUnit('seele'); tingFull.id = 'full'; tingFull.energy = tingFull.maxEnergy
  const tingLow = mkUnit('seele'); tingLow.id = 'low'; tingLow.energy = 0
  const tingTarget = autoTargetAction(fakeSim([ting, tingFull, tingLow]), ting, { kind: 'ult' })
  const tingOk = targetIdOf(tingTarget) === 'low'

  const huntAlly = mkUnit('danheng'); huntAlly.id = 'hunt'; huntAlly.base.path = 'Hunt'; huntAlly.base.spd = 120
  const destAlly = mkUnit('blade'); destAlly.id = 'dest'; destAlly.base.path = 'Destruction'; destAlly.base.spd = 90
  const m7 = mkUnit('march7th_the_hunt'); m7.id = 'm7'
  const m7Target = autoTargetAction(fakeSim([m7, huntAlly, destAlly]), m7, { kind: 'skill' })
  const m7Ok = targetIdOf(m7Target) === 'hunt'

  const robin = mkUnit('robin_summeretto'); robin.id = 'robin'
  const dhil = mkUnit('danhengil'); dhil.id = 'dhil'; dhil.base.path = 'Destruction'; dhil.base.atk = 2000
  const dhpt = mkUnit('danhengperman'); dhpt.id = 'dhpt'; dhpt.base.path = 'Preservation'; dhpt.base.atk = 9000
  const robinTarget = autoTargetAction(fakeSim([robin, dhil, dhpt]), robin, { kind: 'ult' })
  const robinOk = targetIdOf(robinTarget) === 'dhil'

  const blastEnemies = [enemyUnit(500, false, 'e1'), enemyUnit(500, false, 'e2'), enemyUnit(500, false, 'e3')]
  const servalActor = mkUnit('serval'); servalActor.elem = 'Lightning'
  const servalTarget = autoTargetAction(targetSim(blastEnemies), servalActor, { kind: 'skill' })
  const seeleTarget = autoTargetAction(targetSim(blastEnemies), actor, { kind: 'basic' })
  const blastOk = targetIdOf(servalTarget) === 'e2' && targetIdOf(seeleTarget) === 'e1'

  const autoUltBattle = runBattle({
    team: probeTeam('seele', { energyStartFrac: 1 }), enemy, cycles: 1, seed: 7, log: { debug: 5 },
  })
  const evs = events(autoUltBattle)
  const seeleId = unitId(autoUltBattle, 'seele')
  const energyLoss = evs.findIndex(e => e.type === 'ENERGY_LOSS' && e.sourceId === seeleId)
  const firstStart = evs.find(e => e.type === 'ACTION_START')
  const autoUltBeforeTurn = energyLoss >= 0 && firstStart?.sourceId === seeleId && actionKind(firstStart) === 'ultimate'
  const autoUltAtBattleStart = firstStart?.time === 0 && firstStart?.sourceId === seeleId && actionKind(firstStart) === 'ultimate'

  const combo = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  const comboKit = mkKit('probe_combo')
  combo.kits.set(comboKit.id, comboKit)
  const comboUnit = combo.addChar(comboKit.id, 'Combo Probe', {}, 1)
  combo.charTurn(comboUnit)
  const comboKinds = started(combo, comboUnit.id).map(actionKind)
  const ultKeepsTurn = comboKinds.includes('ultimate') && comboKinds.includes('basic')

  const autoUlt = turnEvent({ energy: 1 })
  const notReady = turnEvent({ energy: 0.99 })
  const held = turnEvent({ energy: 1, hold: true })
  const extra = turnEvent({ energy: 1, extra: true })
  const explicit = turnEvent({ energy: 1, hold: true, decideUlt: true })
  const ultGateOk = actionKind(autoUlt) === 'ultimate' && actionKind(notReady) === 'basic' &&
    actionKind(held) === 'basic' && actionKind(extra) === 'basic' && actionKind(explicit) === 'ultimate'

  const logOk = autoUlt?.actionCategory === 'ultimate' && actionKind(autoUlt) === 'ultimate' &&
    autoUlt.payload?.extra === false && firstKind(rotation, unitId(rotation, 'sparkle')) === 'basic'

  return [
    check('P1.07.DATA.001', dataOk, `priority=${levels.join(',')} rules=${text.length}`),
    check('P1.07.EXEC.001', roleOk, `sustain=${String(sustainChoice?.kind)} support=${String(supportChoice?.kind)} spEconomy=${String(spEconomyChoice?.kind)}`),
    check('P1.07.EXEC.002', wiringOk, `seele=${seeleSkill}/${seeleBasic} rotation=${rotationKind}`),
    check('P1.07.EXEC.003', gateOk, `full=${fullReady}/${fullNotReady} half=${halfReady} ready=${readyBlocked}/${readyOpen}`),
    check('P1.07.EXEC.004', ultGateOk, `auto=${actionKind(autoUlt)} low=${actionKind(notReady)} hold=${actionKind(held)} extra=${actionKind(extra)} explicit=${actionKind(explicit)}`),
    check('P1.07.EXEC.005', priorityOk, `order=${ranked} healFull=${healFull} healLow=${healLow}`),
    check('P1.07.EXEC.006', targetOk, `basic=${String(targetIdOf(basicTarget))} ult=${String(targetIdOf(ultTarget))}`),
    check('P1.07.EXEC.007', autoUltBeforeTurn, `energyLoss=${energyLoss} first=${String(firstStart?.sourceId)}/${actionKind(firstStart)}`),
    check('P1.07.EXEC.012', autoUltAtBattleStart, `time=${String(firstStart?.time)} first=${String(firstStart?.sourceId)}/${actionKind(firstStart)}`),
    check('P1.07.EXEC.008', ruleOk, `qing=${String(qingSkill?.kind)}/${String(qingBasic?.kind)} seele=${String(seeleRuleSkill?.kind)}/${String(seeleRuleBasic?.kind)}`),
    check('P1.07.EXEC.009', tingOk && m7Ok, `ting=${String(targetIdOf(tingTarget))} m7=${String(targetIdOf(m7Target))}`),
    check('P1.07.EXEC.010', blastOk, `serval=${String(targetIdOf(servalTarget))} seele=${String(targetIdOf(seeleTarget))}`),
    check('P1.07.EXEC.013', robinOk, `robin=${String(targetIdOf(robinTarget))} (expected dhil over higher-ATK Preservation)`),
    check('P1.07.EXEC.011', ultKeepsTurn, `kinds=${comboKinds.join(',')}`),
    check('P1.07.LOG.001', logOk, `category=${String(autoUlt?.actionCategory)} action=${actionKind(autoUlt)} extra=${String(autoUlt?.payload?.extra)}`),
  ]
}
