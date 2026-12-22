import type { Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { EnemyAbilityDefinition } from './ability'
import type { EnemyStateMachineDefinition } from './state'
import type { EnemyPhaseDefinition } from './phase'
import type { EnemyPassive } from './passive'
import { getVariant } from './registry'
import { ACTION_ORDER_LINKS } from './actionOrderLinks'

/** §54 — the AI is data + a small chooser, separated from the ability definitions.
 *  `EnemyBehavior` binds an ability set to one AI (and, optionally, a §56 phase state machine),
 *  so a definition never hard-codes "what this enemy picks". */

export interface EnemyBehavior {
  abilities: EnemyAbilityDefinition[]
  ai: EnemyAI
  /** §56 — optional phase list; when present `enemyTurn` evaluates it before choosing. */
  phases?: EnemyPhaseDefinition[]
  /** §56c — optional REVERSIBLE state machine (Classroom channel, Tacit Teamwork stances,
   *  Overload). Evaluated every turn and after every ability; states may cycle. Ability
   *  gating is state-level (`availableAbilities` / `disabledAbilities`), effects are data. */
  states?: EnemyStateMachineDefinition
  /** §57 — optional reaction hooks (onSpawn/onHitTaken/onTurnEnd), e.g. War Armor. */
  passive?: EnemyPassive
  /** §56 encounter timer callback: fired when a countdown this behavior put on the Action Order
   *  resolves (Banacademic "End-of-Semester Dinner"). `owner` is the enemy that spawned it. */
  onCountdownEnd?: (sim: SimApi, owner: Unit) => void
  /** §57 encounter grouping: this enemy shares HP with every spawned enemy whose `name` matches
   *  (Pride of the Monkey Pack). Applied at spawn to already-present units. */
  sharedHpGroup?: string
  sharedHpMembers?: RegExp
  /** Explicit actions per normal turn override (e.g. single-action elites). */
  actionsPerTurn?: number
}

export interface EnemyAI {
  /** pick a ready ability; `undefined` falls back to the built-in default attack */
  choose(sim: SimApi, actor: Unit, rt: EnemyAIRuntime, behavior: EnemyBehavior, targetCount: number): EnemyAbilityDefinition | undefined
}

/** per-battle mutable AI state (§9 lifetime = PER_BATTLE, stored off the Unit) */
export interface EnemyAIRuntime {
  /** PatternAI cursor */
  patternIndex: number
  /** actionOrder cursor (alioth skill order) */
  actionIndex: number
  /** ability id → turns of cooldown remaining */
  cooldowns: Record<string, number>
  /** ability id → uses remaining */
  charges: Record<string, number>
  /** §55 active telegraph: ability being charged + turns left */
  casting: { id: string; turnsLeft: number } | null
}

const RUNTIMES = new WeakMap<Unit, EnemyAIRuntime>()

export function enemyRuntimeOf(actor: Unit): EnemyAIRuntime {
  let r = RUNTIMES.get(actor)
  if (!r) { r = { patternIndex: 0, actionIndex: 0, cooldowns: {}, charges: {}, casting: null }; RUNTIMES.set(actor, r) }
  return r
}

/** Reset action-order chain (called when weakness break interrupts the chain). */
export function resetEnemyActionOrder(actor: Unit): void {
  const r = RUNTIMES.get(actor)
  if (!r) return
  r.actionIndex = 0
  r.patternIndex = 0
  r.casting = null
}

/** drop a unit's AI state (regen / new battle) */
export function resetEnemyRuntime(actor: Unit): void { RUNTIMES.delete(actor) }

/** §54.1 SimpleAI — highest `aiPriority` among ready abilities (ties → declaration order). */
/** Runs a short opening prefix once, then loops the tail pattern. */
export class PrefixPatternAI implements EnemyAI {
  constructor(private prefix: string[], private loop: string[]) {}
  choose(_sim: SimApi, _actor: Unit, rt: EnemyAIRuntime, behavior: EnemyBehavior): EnemyAbilityDefinition | undefined {
    const seq = rt.patternIndex < this.prefix.length ? this.prefix : this.loop
    const n = seq.length
    if (!n) return undefined
    const idx = rt.patternIndex < this.prefix.length ? rt.patternIndex : (rt.patternIndex - this.prefix.length) % n
    const byId = new Map(behavior.abilities.map(a => [a.id, a]))
    const ab = byId.get(seq[idx]!)
    if (!ab) return undefined
    rt.patternIndex++
    return ab
  }
}

export class SimpleAI implements EnemyAI {
  choose(sim: SimApi, actor: Unit, rt: EnemyAIRuntime, behavior: EnemyBehavior): EnemyAbilityDefinition | undefined {
    const ready = behavior.abilities.filter(a => isReady(sim, rt, actor, a))
    if (!ready.length) return undefined
    return ready.reduce((best, a) => ((a.aiPriority ?? 0) > (best.aiPriority ?? 0) ? a : best))
  }
}

/** §54.2 PatternAI — a fixed rotation of ability ids, looped. A step whose ability is on
 *  cooldown/exhausted is skipped forward to the next ready id in the pattern. */
export class PatternAI implements EnemyAI {
  constructor(private pattern: string[], private repeat = true) {}

  choose(sim: SimApi, actor: Unit, rt: EnemyAIRuntime, behavior: EnemyBehavior): EnemyAbilityDefinition | undefined {
    if (!this.pattern.length) return undefined
    const byId = new Map(behavior.abilities.map(a => [a.id, a]))
    const n = this.pattern.length
    for (let off = 0; off < n; off++) {
      const idx = (rt.patternIndex + off) % n
      const ab = byId.get(this.pattern[idx])
      if (!ab || !isReady(sim, rt, actor, ab)) continue
      rt.patternIndex = this.repeat ? (idx + 1) % n : idx + 1
      return ab
    }
    return undefined
  }
}

function isReady(sim: SimApi, rt: EnemyAIRuntime, actor: Unit, a: EnemyAbilityDefinition): boolean {
  if ((rt.cooldowns[a.id] ?? 0) > 0) return false
  if ((rt.charges[a.id] ?? 1) <= 0) return false
  if (a.require?.buff && !actor.buffs.some(b => b.id === a.require!.buff)) return false
  if (a.require?.noBuff && actor.buffs.some(b => b.id === a.require!.noBuff)) return false
  if (a.require?.allyName || a.require?.noAllyName) {
    const allies = sim.allies(actor.side).filter(u => !u.dead && u.id !== actor.id)
    // Duplicate spawns carry a " #N" suffix; match the base display name.
    const named = (u: Unit, n: string): boolean => u.name === n || u.name.startsWith(`${n} #`)
    if (a.require.allyName && !allies.some(u => named(u, a.require!.allyName!))) return false
    if (a.require.noAllyName && allies.some(u => named(u, a.require!.noAllyName!))) return false
  }
  if (a.require?.lockedTargetNoShield) {
    const locked = sim.allies('ally').filter(u => !u.dead && u.buffs.some(b => b.id === 'lock_on'))
    if (locked.length > 0 && locked.every(u => u.buffs.some(b => (b.shield ?? 0) > 0))) return false
  }
  return true
}

function markUsed(rt: EnemyAIRuntime, a: EnemyAbilityDefinition): void {
  if (a.cooldown) rt.cooldowns[a.id] = a.cooldown
  if (a.charges !== undefined) rt.charges[a.id] = (rt.charges[a.id] ?? a.charges) - 1
}

/** which execution phase a chosen ability is in this turn */
export type EnemyActionPhase = 'use' | 'charge' | 'release'

export interface EnemyAction {
  ability: EnemyAbilityDefinition
  phase: EnemyActionPhase
}

/** §54+§55 driver — one enemy turn's decision. Ticks cooldowns, resolves an active
 *  telegraph (charge → release), then asks the AI. Mutates `rt`; returns the ability to run
 *  (or `undefined` to fall back to the built-in default attack). */
function normName(s: string): string {
  return String(s)
    .replace(/&amp;/g, 'and')
    .replace(/&#39;|'/g, '')
    .replace(/<[^>]*>/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function abilityByActionOrder(sim: SimApi, actor: Unit, behavior: EnemyBehavior, rt: EnemyAIRuntime): EnemyAbilityDefinition | undefined {
  const v = getVariant(actor.name) as any
  const link = ACTION_ORDER_LINKS[actor.name] ?? ACTION_ORDER_LINKS[v?.baseName ?? '']
  const order: string[] | undefined = link?.order?.length ? link.order : v?.actionOrder
  if (!order?.length) return undefined
  const aliothSkills: Array<{ name: string; skillId?: string; type?: string }> = Array.isArray(v?.aliothSkills) ? v.aliothSkills : []
  const idToSkill = new Map(aliothSkills.map(s => [String(s.skillId ?? ''), s]))
  const explicit = link?.map ?? {}
  const mapped: EnemyAbilityDefinition[] = []
  for (const token of order) {
    const explicitId = explicit[token]
    if (explicitId) {
      const ab = behavior.abilities.find(a => a.id === explicitId)
      if (ab) { mapped.push(ab); continue }
    }
    const sk = idToSkill.get(token)
    const aliothName = sk?.name ?? token
    const t = normName(aliothName)
    if (!t) continue
    const ab = behavior.abilities.find(a => {
      const an = normName(a.name)
      return an === t || (t.length > 4 && (an.includes(t) || t.includes(an)))
    })
    if (ab) mapped.push(ab)
  }
  // Only override when chain is meaningfully mappable.
  if (mapped.length < 2) return undefined
  for (let off = 0; off < mapped.length; off++) {
    const idx = (rt.actionIndex + off) % mapped.length
    const ab = mapped[idx]!
    if (isReady(sim, rt, actor, ab)) {
      rt.actionIndex = (idx + 1) % mapped.length
      return ab
    }
  }
  return undefined
}

export function chooseEnemyAction(sim: SimApi, actor: Unit, targetCount: number, behavior: EnemyBehavior): EnemyAction | undefined {
  const rt = enemyRuntimeOf(actor)
  for (const id of Object.keys(rt.cooldowns)) if (rt.cooldowns[id]! > 0) rt.cooldowns[id]!--

  if (rt.casting) {
    if (rt.casting.turnsLeft > 1) {
      rt.casting.turnsLeft--
      const ab = behavior.abilities.find(a => a.id === rt.casting!.id)
      return ab ? { ability: ab, phase: 'charge' } : undefined
    }
    const ab = behavior.abilities.find(a => a.id === rt.casting!.id)
    rt.casting = null
    if (!ab) return undefined
    markUsed(rt, ab)
    return { ability: ab, phase: 'release' }
  }

  // actionOrder override only for explicitly verified links.
  const link = ACTION_ORDER_LINKS[actor.name]
  const ordered = link?.verified ? abilityByActionOrder(sim, actor, behavior, rt) : undefined
  const ab = ordered ?? behavior.ai.choose(sim, actor, rt, behavior, targetCount)
  if (!ab) return undefined
  if (ab.cast && ab.cast > 0) {
    rt.casting = { id: ab.id, turnsLeft: ab.cast }
    return { ability: ab, phase: 'charge' }
  }
  markUsed(rt, ab)
  return { ability: ab, phase: 'use' }
}
