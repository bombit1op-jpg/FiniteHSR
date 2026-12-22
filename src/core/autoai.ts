// Central role-based auto-AI. Gives every character a consistent autobattle policy
// ("like in-game autobattle") layered on top of each kit's own decide/perform:
//   SUSTAIN: save the team from death (heal/shield critically-low allies first).
//   SUPPORT:  keep the main DPS buffed / primary enemy debuffed.
//   DPS:      delegate to the kit (deal damage).
// Per-character traits are data in aiProfiles.ts and attached to KitDef.ai; this module only
// implements the shared policy over those profiles.
import type { Action, KitDef, KitRuntime, SimApi } from './kit'
import type { Unit } from './entities/Unit'
import { isCrowdControlled } from './combat/Control'
import { AI_PROFILES, type AiProfile, type Role } from './aiProfiles'

export type { Role }

const EMPTY_PROFILE: AiProfile = {}

function profileOf(kitId: string | undefined, kit?: KitDef): AiProfile {
  return kit?.ai ?? (kitId ? AI_PROFILES[kitId] : undefined) ?? EMPTY_PROFILE
}

/** Back-compat map of kitId -> role, derived from the profiles. */
export const ROLE: Record<string, Role> = Object.fromEntries(
  Object.entries(AI_PROFILES).filter(([, p]) => p.role).map(([id, p]) => [id, p.role!]),
)

export function roleOf(kitId: string | undefined): Role {
  return profileOf(kitId).role ?? 'dps'
}

const SUSTAIN_SAVE_HP = 0.35 // shield tanks: critically low teammate
const SUSTAIN_KEEP_HP = 0.70 // shield tanks: top up when SP allows
const HEAL_SAVE_HP = 0.50 // healing skill/ult: an ally is in danger
const HEAL_KEEP_HP = 0.80 // healing skill: do not heal above this

export function isHealer(kitId: string | undefined): boolean {
  return profileOf(kitId).healer === true
}

/** AUTO ult priority; higher fires first; equal keeps team-slot order. */
export function autoUltPriority(sim: SimApi, u: Unit): number {
  const p = profileOf(u.kitId)
  if (typeof p.ultPriority === 'function') return p.ultPriority(sim, u)
  return p.ultPriority ?? 2
}

/** Healing Ultimates wait for an ally at 50% HP (or a kit-specific condition). */
export function autoUltAllowed(sim: SimApi, u: Unit): boolean {
  const p = profileOf(u.kitId)
  if (!p.healingUlt) return true
  if (typeof p.healingUlt === 'function') return p.healingUlt(sim, u)
  return (lowestCharHp(sim)?.ratio ?? 1) <= HEAL_SAVE_HP
}

/** ready Ultimates in cast order (priority, then team slot). */
export function autoPickUlts(sim: SimApi, ready: Unit[]): Unit[] {
  const slot = new Map(sim.allies('ally').map((a, i) => [a.id, i]))
  return ready.filter(u => autoUltAllowed(sim, u)).sort((a, b) =>
    autoUltPriority(sim, b) - autoUltPriority(sim, a) ||
    (slot.get(a.id) ?? 0) - (slot.get(b.id) ?? 0))
}

const DAMAGE_PATHS = new Set(['Destruction', 'Hunt', 'Erudition', 'Nihility', 'Elation'])

function enemyScore(sim: SimApi, u: Unit, e: Unit, action: Action, strongestHp: number): number {
  const hp = e.hp / e.maxHp
  let s = 0
  const profile = profileOf(u.kitId)
  const blast = profile.blastKinds?.includes(action.kind) ?? false
  const singleTargetBias = blast ? 0.7 : 1
  if (e.weaknesses?.includes(u.elem)) s += 2 * singleTargetBias
  if (e.broken) s += 1.5 * singleTargetBias
  const preferMidHp = action.kind === 'ult' && profile.noUltMidHp !== true
  if (action.kind === 'ult') {
    if (preferMidHp && hp >= 0.2 && hp <= 0.8) s += 2.5
    else if (preferMidHp && hp < 0.2) s += 0.4
    s += (1 - hp) * 0.45
  } else {
    // Single-target/bounce Basic ATKs and Skills favor lower HP; Basics lean more.
    const lowHp = action.kind === 'basic' ? 2.4 : 1.9
    s += (1 - hp) * lowHp
  }
  if (!e.broken && e.maxToughness > 0) s += (1 - e.toughness / e.maxToughness) * 0.4
  return s + (profile.targetBias?.(sim, u, e, action, strongestHp) ?? 0)
}

export function isAllyAction(kitId: string | undefined, action: Action): boolean {
  return !!profileOf(kitId).allyTargetKinds?.includes(action.kind)
}

function allyTargetScore(sim: SimApi, actor: Unit, a: Unit, action: Action, kitId: string | undefined): number {
  let s = sim.effAtk(a) / 1000
  if (DAMAGE_PATHS.has(a.base.path ?? '')) s += 2
  s += profileOf(kitId).allyTargetBonus?.(sim, actor, a, action) ?? 0
  return s
}

function pickAllyTarget(sim: SimApi, actor: Unit, action: Action): Unit | undefined {
  const all = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
  if (!all.length) return undefined
  const healing = isHealer(actor.kitId) && action.kind === 'skill'
  const pool = healing ? all : all.filter(a => a !== actor)
  let candidates = pool.length ? pool : all
  const filter = profileOf(actor.kitId).allyFilter
  if (filter) candidates = filter(sim, actor, candidates, action)
  let best = candidates[0]
  let bestScore = -Infinity
  for (const a of candidates) {
    const score = healing
      ? (1 - a.hp / a.maxHp) * 10 + (isCrowdControlled(a) ? 6 : 0)
      : allyTargetScore(sim, actor, a, action, actor.kitId)
    if (score > bestScore) { best = a; bestScore = score }
  }
  return best
}

/**
 * Apply automatic targeting to an action. Ally-target kits pick an ally; damaging kits pick an
 * enemy by the common + profile rules. Kits that ignore `targetId` keep their fallback.
 */
export function autoTargetAction(sim: SimApi, u: Unit, action: Action): Action {
  if (action.kind === 'enhance' || action.kind === 'assist') return action
  const profile = profileOf(u.kitId)
  if (isAllyAction(u.kitId, action) || (profile.healer === true && action.kind === 'skill')) {
    const ally = pickAllyTarget(sim, u, action)
    return ally ? { ...action, targetId: ally.id } : action
  }
  const role = profile.role ?? 'dps'
  if (role !== 'dps' && profile.enemyTargetSupport !== true) return action
  const enemies = sim.livingEnemiesOf(u).filter(e => !e.dead)
  if (!enemies.length) return action
  const strongestHp = enemies.reduce((m, e) => Math.max(m, e.maxHp), 0)
  const base = enemies.map(e => enemyScore(sim, u, e, action, strongestHp))
  const blast = profile.blastKinds?.includes(action.kind) ?? false

  const scores = base.map((score, i) => blast
    ? score + 0.5 * (base[i - 1] ?? 0) + 0.5 * (base[i + 1] ?? 0)
    : score)
  let best = enemies[0]
  let bestScore = -Infinity
  for (let i = 0; i < enemies.length; i++) {
    if (scores[i] > bestScore) { best = enemies[i]; bestScore = scores[i] }
  }
  return { ...action, targetId: best.id }
}

/** lowest-HP living char ally (excluding summons/timers), returns the ratio too */
function lowestCharHp(sim: SimApi, exclude?: Unit): { u: Unit; ratio: number } | undefined {
  let best: { u: Unit; ratio: number } | undefined
  for (const a of sim.allies('ally')) {
    if (a.kind !== 'char' || a.dead || a === exclude) continue
    const r = a.hp / a.maxHp
    if (!best || r < best.ratio) best = { u: a, ratio: r }
  }
  return best
}

function anyAllyCrowdControlled(sim: SimApi): boolean {
  return sim.allies('ally').some(a => a.kind === 'char' && !a.dead && isCrowdControlled(a))
}

function hasOwnSummon(sim: SimApi, u: Unit): boolean {
  return sim.allies('ally').some(a => a.kind === 'summon' && !a.dead && sim.rt(a).ownerId === u.id)
}

/**
 * Central auto decision. Returns an action, or undefined to let the kit decide when the team
 * explicitly requested a non-auto pattern.
 */
export function autoDecide(sim: SimApi, u: Unit, ctx: KitRuntime, kit: KitDef): Action | undefined {
  if ((ctx.skillPattern as string) && (ctx.skillPattern as string) !== 'auto') return undefined
  const base = kit.decide(sim, u, ctx)
  const profile = profileOf(kit.id, kit)
  const forced = profile.decideRule?.(sim, u, ctx, base)
  if (forced) return autoTargetAction(sim, u, forced)
  // Explicit per-unit skill priority is a kit-level knob: let the kit's own decide() own the
  // action instead of the role heuristics above (e.g. Gallagher skill on priority > 0).
  if (((ctx.skillPriority as number) ?? 0) !== 0) return autoTargetAction(sim, u, base)

  // Memosprite-summoning Skills are used as soon as they are available.
  if (profile.summonSkill === true && !hasOwnSummon(sim, u) && sim.sp() >= 1) {
    return autoTargetAction(sim, u, { kind: 'skill' })
  }

  const role = profile.role ?? 'dps'
  if (role === 'sustain') {
    const low = lowestCharHp(sim, u)
    if (profile.healer === true) {
      if (low && (low.ratio <= HEAL_SAVE_HP || (low.ratio < HEAL_KEEP_HP && sim.sp() >= 1))) {
        return autoTargetAction(sim, u, { kind: 'skill' })
      }
      if (profile.healerCuresCC === true && anyAllyCrowdControlled(sim)) return autoTargetAction(sim, u, { kind: 'skill' })
      return { kind: 'basic' }
    }
    if (low && low.ratio < SUSTAIN_SAVE_HP) return autoTargetAction(sim, u, { kind: 'skill' })
    if (low && low.ratio < SUSTAIN_KEEP_HP && sim.sp() >= 1) return autoTargetAction(sim, u, { kind: 'skill' })
    if ((ctx.strategy as Record<string, boolean>)?.spEconomy) return { kind: 'basic' }
  }

  if ((ctx.strategy as Record<string, boolean>)?.spEconomy && role === 'support') return { kind: 'basic' }
  return autoTargetAction(sim, u, base)
}

/** the declared main DPS (by unit id or kitId), else the ally with highest effective ATK among chars */
export function mainDpsOf(sim: SimApi, ctx: KitRuntime): Unit | undefined {
  const id = ctx.mainDpsId as string | undefined
  if (id) {
    const found = sim.allies('ally').find(a => a.kind === 'char' && !a.dead && (a.id === id || a.kitId === id))
    if (found) return found
  }
  let best: Unit | undefined
  for (const a of sim.allies('ally')) {
    if (a.kind !== 'char' || a.dead) continue
    if (!best || sim.effAtk(a) > sim.effAtk(best)) best = a
  }
  return best
}

// ---- self-check (one runnable check for the branch logic) ----
export function selfCheck(): void {
  const mkUnit = (kitId: string, spd: number): Unit => ({
    kitId, id: kitId, kind: 'char', side: 'ally', dead: false, hp: 100, maxHp: 100,
    base: { level: 80, hp: 100, atk: 1000, def: 500, spd, critRate: 0.05, critDmg: 0.5 },
    buffs: [], dots: [], energy: 0, maxEnergy: 100,
  } as unknown as Unit)
  const kit = (id: string, decide: () => Action = () => ({ kind: 'basic' })) => ({ id, name: id, elem: 'Fire', energyMax: 110, base: mkUnit(id, 90).base, decide, perform: () => {} }) as KitDef
  const assert = (cond: boolean, msg: string) => { if (!cond) throw new Error('autoai: ' + msg) }
  const fake = (allies: Unit[]) => ({
    sp: () => 1,
    allies: (s: string) => s === 'ally' ? allies : [],
    livingEnemiesOf: () => [],
    effAtk: (u: Unit) => u.base.atk,
    rng: () => 0.5,
    hasBuff: (u: Unit, id: string) => u.buffs.some(b => b.id === id),
    rt: () => ({}),
  } as unknown as SimApi)

  const sustainKit = kit('gallagher')
  const supportKit = kit('tingyun', () => ({ kind: 'skill' }))
  const lowAlly = mkUnit('blade', 1); lowAlly.hp = 20 // 20% — critically low
  const highAlly = mkUnit('jingliu', 2); highAlly.hp = 90
  const sim = fake([lowAlly, highAlly, mkUnit('gallagher', 3)])
  const a = autoDecide(sim, mkUnit('gallagher', 3), { skillPattern: 'auto' } as KitRuntime, sustainKit)
  assert(a?.kind === 'skill', `sustain should skill to save low ally, got ${JSON.stringify(a)}`)

  const healthySim = fake([mkUnit('blade', 1), highAlly, mkUnit('gallagher', 3)])
  const d = autoDecide(healthySim, mkUnit('gallagher', 3), { skillPattern: 'auto' } as KitRuntime, sustainKit)
  assert(d?.kind === 'basic', `healer should Basic above 80% HP, got ${JSON.stringify(d)}`)

  const dpsUnit = mkUnit('seele', 4); dpsUnit.id = 'dps-1'; dpsUnit.buffs = []
  const dpsOnly = fake([dpsUnit, mkUnit('tingyun', 0)])
  const ctx2 = { skillPattern: 'auto', mainDpsId: 'dps-1' } as KitRuntime
  const b = autoDecide(dpsOnly, mkUnit('tingyun', 0), ctx2, supportKit)
  assert(b?.kind === 'skill', `support should use kit skill, got ${JSON.stringify(b)}`)
  dpsUnit.buffs = [{ id: 'b1', name: 'b' } as never]
  const c = autoDecide(dpsOnly, mkUnit('tingyun', 0), ctx2, supportKit)
  assert(c?.kind === 'skill', `support should keep kit skill, got ${JSON.stringify(c)}`)

  const ctxE = { skillPattern: 'auto', mainDpsId: 'dps-1', strategy: { spEconomy: true } } as KitRuntime
  const e1 = autoDecide(dpsOnly, mkUnit('tingyun', 0), ctxE, supportKit)
  assert(e1?.kind === 'basic', `support spEconomy should Basic, got ${JSON.stringify(e1)}`)
  const e2 = autoDecide(healthySim, mkUnit('gallagher', 3), { skillPattern: 'auto', strategy: { spEconomy: true } } as KitRuntime, sustainKit)
  assert(e2?.kind === 'basic', `sustain spEconomy should Basic, got ${JSON.stringify(e2)}`)

  console.log('autoai self-check OK')
}
