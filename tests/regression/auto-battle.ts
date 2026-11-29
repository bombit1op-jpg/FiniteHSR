/**
 * P1.07 Auto-Battle: pins central ability selection without manual UI, skillPriority/pattern
 * wiring, standard/half/custom Ultimate readiness, the automatic ult gate, and event evidence.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { autoDecide } from '../../src/core/autoai'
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
  buffs: [], energy: 0, maxEnergy: 100,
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
  effAtk: (u: Unit) => u.base.atk,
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
  const supportChoice = autoDecide(supportSim, supportActor, supportCtx, mkKit('sparkle'))
  dps.buffs = [{ id: 'probe_buff', name: 'Probe Buff' } as never]
  const supportDelegates = autoDecide(supportSim, supportActor, supportCtx, mkKit('sparkle')) === undefined
  const dpsDelegates = autoDecide(supportSim, dps, { skillPattern: 'auto' } as KitRuntime, mkKit('seele')) === undefined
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
    check('P1.07.LOG.001', logOk, `category=${String(autoUlt?.actionCategory)} action=${actionKind(autoUlt)} extra=${String(autoUlt?.payload?.extra)}`),
  ]
}
