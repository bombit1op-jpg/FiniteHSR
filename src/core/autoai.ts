// Central role-based auto-AI. Gives every character a consistent autobattle policy
// ("like in-game autobattle") layered on top of each kit's own decide/perform:
//   SUSITain: save the team from death (heal/shield critically-low allies first).
//   SUPPORT:  keep the main DPS buffed / primary enemy debuffed.
//   DPS:      delegate to the kit (deal damage).
// Only overrides `decide` when a clear role priority applies; otherwise defers to the
// kit, so kit-specific loops (transforms, summons, rotations) are preserved.
import type { Action, KitDef, KitRuntime, SimApi } from './kit'
import type { Unit } from './entities/Unit'
import { isCrowdControlled } from './combat/Control'

export type Role = 'sustain' | 'support' | 'dps'

// explicit per-kit role (paths are not 1:1 with combat role)
export const ROLE: Record<string, Role> = {
  // Abundance sustains
  gallagher: 'sustain', luocha: 'sustain', huohuo: 'sustain', lynx: 'sustain', bailu: 'sustain',
  // Preservation sustains (shield/taunt tanks)
  fuxuan: 'sustain', march7th: 'sustain', aventurine: 'sustain', danhengperman: 'sustain',
  // Remembrance heal/sustain
  hyacine: 'sustain',
  // Harmony supports
  bronya: 'support', sparkle: 'support', asta: 'support', tingyun: 'support', sunday: 'support', yukong: 'support', hanya: 'support',
  robin: 'support', ruanmei: 'support',
  // Debuff supports (Nihility control/utility)
  pela: 'support', silverwolf: 'support', welt: 'support', fugue: 'support',
  // Elation / sub-DPS support
  tribbie: 'support', cerydra: 'support', guinaifen: 'support',
  // everything else is a DD (or DD-first hybrid)
}

export function roleOf(kitId: string | undefined): Role {
  return (kitId && (ROLE[kitId] ?? 'dps')) as Role
}

const SUSTAIN_SAVE_HP = 0.35 // shield tanks: critically low teammate
const SUSTAIN_KEEP_HP = 0.70 // shield tanks: top up when SP allows
const HEAL_SAVE_HP = 0.50 // healing skill/ult: an ally is in danger
const HEAL_KEEP_HP = 0.80 // healing skill: do not heal above this

const HEALERS = new Set(['gallagher', 'luocha', 'huohuo', 'lynx', 'bailu', 'natasha', 'lingsha', 'hyacine'])
const HEALING_ULTS = new Set(['bailu', 'huohuo', 'luocha', 'lynx', 'natasha'])
const SUMMON_SKILLS = new Set(['aglaea', 'hyacine', 'lingsha', 'trailblazer_remembrance'])

// Autobattle ult priority (docs/combat_mechanics/AutobattleAILogic.md). Higher first;
// equal priority keeps team-slot order.
const ULT_LEVELS: Array<[number, string[]]> = [
  [7, ['tribbie']], // Aeon Aha is not a character kit; Cyrene is dynamic below
  [6, ['asta', 'bronya', 'castorice', 'clara', 'evernight', 'firefly', 'gepard', 'hanya', 'mortenax_blade', 'pearl', 'robin', 'ruanmei', 'silver_wolf_lv999', 'sparkle', 'topaz', 'trailblazer_harmony', 'trailblazer_remembrance', 'yao_guang', 'yunli']],
  [5, ['anaxa', 'aventurine', 'aventurine_waveflair', 'blackswan', 'boothill', 'cerydra', 'danhengperman', 'gallagher', 'jiaoqiu', 'lingsha', 'luka', 'luocha', 'march7th', 'pela', 'rin', 'sampo', 'silverwolf', 'trailblazer_elation', 'welt', 'yukong']],
  [4, ['argenti', 'arlan', 'ashveil', 'blade', 'cipher', 'danhengil', 'evanescia', 'gilgamesh', 'herta', 'himeko', 'hysilens', 'jingliu', 'jingyuan', 'kafka', 'march7th_the_hunt', 'mydei', 'the_dahlia', 'the_herta', 'trailblazer_destruction', 'trailblazer_preservation', 'qingque', 'sparxie', 'xueyi']],
  [3, ['bailu', 'hyacine', 'lynx', 'natasha', 'serval']],
  [2, ['acheron', 'aglaea', 'archer', 'danheng', 'dr_ratio', 'feixiao', 'fugue', 'fuxuan', 'guinaifen', 'himeko_nova', 'hook', 'misha', 'moze', 'rappa', 'saber', 'seele', 'sushang', 'yanqing']],
  [1, ['cyrene', 'huohuo', 'phainon', 'robin_summeretto', 'sunday', 'tingyun']],
]
const ULT_RANK = new Map<string, number>()
for (const [rank, ids] of ULT_LEVELS) for (const id of ids) ULT_RANK.set(id, rank)

export function isHealer(kitId: string | undefined): boolean {
  return !!kitId && HEALERS.has(kitId)
}

/** AUTO ult priority; Cyrene's second Ultimate (Reunion at First Sight) is priority 7. */
export function autoUltPriority(sim: SimApi, u: Unit): number {
  if (u.kitId === 'cyrene') return sim.rt(u).cyRipples === true ? 7 : 1
  if (u.kitId === 'argenti') {
    const enemies = sim.livingEnemiesOf(u)
    const elite = enemies.filter(e => e.rank === 'elite' || e.rank === 'boss').length
    const normal = enemies.length - elite
    return 4 + Math.min(3, u.energy >= u.maxEnergy ? elite : normal)
  }
  return (u.kitId ? ULT_RANK.get(u.kitId) : undefined) ?? 2
}

function teamHasSuperBreak(sim: SimApi): boolean {
  return sim.allies('ally').some(a =>
    a.kitId === 'fugue' || a.buffs.some(b => b.id === 'cc_state' || b.id === 'tb_harm_bd' || b.id === 'fugue_a2'))
}

/** Healing Ultimates wait for an ally at 50% HP; Gallagher counts as damaging under Super Break. */
export function autoUltAllowed(sim: SimApi, u: Unit): boolean {
  if (u.kitId === 'gallagher' && teamHasSuperBreak(sim)) return true
  if (!u.kitId || !HEALING_ULTS.has(u.kitId)) return true
  return (lowestCharHp(sim)?.ratio ?? 1) <= HEAL_SAVE_HP
}

/** ready Ultimates in cast order (priority, then team slot). */
export function autoPickUlts(sim: SimApi, ready: Unit[]): Unit[] {
  const slot = new Map(sim.allies('ally').map((a, i) => [a.id, i]))
  return ready.filter(u => autoUltAllowed(sim, u)).sort((a, b) =>
    autoUltPriority(sim, b) - autoUltPriority(sim, a) ||
    (slot.get(a.id) ?? 0) - (slot.get(b.id) ?? 0))
}

const ENEMY_TARGET_SUPPORT = new Set(['pela', 'silverwolf', 'welt', 'fugue', 'guinaifen', 'jiaoqiu', 'tribbie', 'hanya', 'gepard'])
// Kits whose ability actually targets an ally; value = action kinds.
const ALLY_TARGET: Record<string, Set<string>> = {
  bronya: new Set(['skill']),
  tingyun: new Set(['skill', 'ult']),
  hanya: new Set(['ult']),
  huohuo: new Set(['skill']),
  march7th: new Set(['skill']),
  march7th_the_hunt: new Set(['skill']),
  sparkle: new Set(['skill']),
  sunday: new Set(['skill', 'ult']),
  cerydra: new Set(['skill']),
  robin_summeretto: new Set(['ult']),
  trailblazer_remembrance: new Set(['skill']),
}
const DAMAGE_PATHS = new Set(['Destruction', 'Hunt', 'Erudition', 'Nihility', 'Elation'])
// Known Blast abilities (main target + adjacent); used only for the adjacency preference.
const BLAST_KITS = new Set([
  'acheron', 'aglaea', 'arlan', 'blackswan', 'blade', 'castorice', 'clara', 'danhengil', 'firefly',
  'fugue', 'gilgamesh', 'himeko', 'hook', 'jade', 'jingliu', 'jiaoqiu', 'kafka', 'misha', 'mydei',
  'phainon', 'rappa', 'serval', 'sparxie', 'the_dahlia', 'trailblazer_preservation', 'tribbie',
  'xueyi', 'yao_guang', 'yunli',
])
const BLAST_BASIC_KITS = new Set(['danhengil', 'firefly', 'trailblazer_preservation', 'yao_guang'])

function debuffsOn(e: Unit): number {
  return Math.min(5, e.buffs.filter(b => b.debuff).length)
}

function hasSpdDown(e: Unit): boolean {
  return e.buffs.some(b => b.mods.some(m => m.stat === 'spdDown'))
}

function strongestRatio(e: Unit, strongestHp: number): number {
  return strongestHp > 0 ? e.maxHp / strongestHp : 0
}

/** Character-specific target bias, applied on top of the common weakness/broken/HP rules. */
function targetBias(sim: SimApi, u: Unit, e: Unit, action: Action, strongestHp: number): number {
  const hp = e.hp / e.maxHp
  const strong = strongestRatio(e, strongestHp)
  const basicOrSkill = action.kind === 'basic' || action.kind === 'skill'
  let s = 0
  switch (u.kitId) {
    case 'acheron':
      if (basicOrSkill) s += debuffsOn(e) * 0.55
      if (action.kind === 'ult' && e.buffs.some(b => b.id === 'crimson_knot')) s += 4
      break
    case 'silverwolf':
      if (basicOrSkill) s += debuffsOn(e) * 0.55
      break
    case 'dr_ratio':
      if (basicOrSkill) s += debuffsOn(e) * 0.55
      if (action.kind === 'ult') {
        s += debuffsOn(e) * 0.45 + strong
        if (sim.rt(u).wisemanTarget === e.id) s += 3
      }
      break
    case 'hook':
      if (e.weaknesses?.includes(u.elem)) s += 1
      if (e.broken) s += 1
      if (e.dots.some(d => d.kind === 'Burn')) s += 2
      break
    case 'blade':
      if (action.kind === 'ult') s += (1 - hp) * 3
      break
    case 'sushang':
      if (e.broken) s += 2.5
      if (action.kind === 'ult') s += (1 - hp) * 4
      break
    case 'xueyi':
      if (basicOrSkill) {
        if (e.weaknesses?.includes('Quantum') && !e.broken) s += 2.5
      } else if (action.kind === 'ult') {
        if (!e.broken) s += 2.5
        s += strong
      }
      break
    case 'feixiao':
      s += strong
      if (action.kind === 'ult' && e.broken) s += 2
      break
    case 'moze':
      s += strong
      if (sim.rt(u).preyId === e.id) s += 4
      break
    case 'danheng':
      if (action.kind === 'skill') s += strong
      if (action.kind === 'ult' && hasSpdDown(e)) s += 3
      break
    case 'gepard':
      if (action.kind === 'skill' && !e.dots.some(d => d.kind === 'Freeze')) s += 3
      break
    case 'boothill':
      if (action.kind === 'skill') {
        if (u.energy >= u.maxEnergy) s += strong
        else if (e.maxToughness > 0) s += (1 - e.toughness / e.maxToughness) * 2
      } else if (action.kind === 'ult') {
        if (sim.rt(u).standoffId === e.id && !e.broken) s += 3
        if (!e.weaknesses?.includes('Physical')) s += 1.5
      }
      break
    case 'march7th_the_hunt':
      if (action.kind === 'ult') s += strong
      break
    case 'jiaoqiu':
    case 'hanya':
    case 'welt':
    case 'yanqing':
      if (action.kind === 'skill') s += strong
      break
    default:
      break
  }
  return s
}

/** common enemy score: weakness, broken, low HP; Ultimates prefer 20–80% HP. */
function enemyScore(sim: SimApi, u: Unit, e: Unit, action: Action, strongestHp: number): number {
  const hp = e.hp / e.maxHp
  let s = 0
  if (e.weaknesses?.includes(u.elem)) s += 2
  if (e.broken) s += 1.5
  const preferMidHp = action.kind === 'ult' && u.kitId !== 'sushang' && u.kitId !== 'blade'
  if (action.kind === 'ult') {
    if (preferMidHp && hp >= 0.2 && hp <= 0.8) s += 2.5
    else if (preferMidHp && hp < 0.2) s += 0.4
    s += (1 - hp) * 0.45
  } else {
    s += (1 - hp) * 2.2
  }
  if (!e.broken && e.maxToughness > 0) s += (1 - e.toughness / e.maxToughness) * 0.4
  return s + targetBias(sim, u, e, action, strongestHp)
}

function hasBuff(sim: SimApi, u: Unit, id: string): boolean {
  return typeof (sim as unknown as { hasBuff?: unknown }).hasBuff === 'function' && sim.hasBuff(u, id)
}

function isAllyAction(kitId: string | undefined, action: Action): boolean {
  return !!kitId && !!ALLY_TARGET[kitId]?.has(action.kind)
}

function isLockedOn(sim: SimApi, a: Unit): boolean {
  const map = (sim as unknown as { targetOverrides?: Map<string, { targetId?: string }> }).targetOverrides
  return !!map && [...map.values()].some(o => o.targetId === a.id)
}

function allyAdjacency(sim: SimApi, u: Unit): number {
  const chars = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
  const i = chars.findIndex(a => a.id === u.id)
  if (i < 0) return 0
  return (i > 0 ? 1 : 0) + (i + 1 < chars.length ? 1 : 0)
}

function allyTargetScore(sim: SimApi, actor: Unit, a: Unit, action: Action, kitId: string | undefined): number {
  const ratio = a.maxHp > 0 ? a.hp / a.maxHp : 0
  const atk = sim.effAtk(a)
  let s = atk / 1000
  if (DAMAGE_PATHS.has(a.base.path ?? '')) s += 2
  switch (kitId) {
    case 'bronya':
      s += (a.av ?? 0) * 0.02
      break
    case 'tingyun':
      if (action.kind === 'skill') s -= hasBuff(sim, a, 'benediction') ? 8 : 0
      if (action.kind === 'ult') {
        if (a === actor) s -= 20
        if (a.maxEnergy > 0 && a.energy >= a.maxEnergy) s -= 6
      }
      break
    case 'huohuo':
      s += (1 - ratio) * 8 + allyAdjacency(sim, a) * 0.5
      if (isCrowdControlled(a)) s += 6
      break
    case 'march7th':
      s += (1 - ratio) * 8
      if (a.maxEnergy > 0 && a.energy < a.maxEnergy) s += 1
      if (isLockedOn(sim, a)) s += 4
      break
    case 'march7th_the_hunt':
      s += Math.min(100, a.base.spd) * 0.04
      if (['Destruction', 'Hunt', 'Erudition'].includes(a.base.path ?? '')) s += 4
      break
    case 'sparkle':
    case 'sunday':
    case 'cerydra':
      break
    case 'robin_summeretto':
      s += atk / 1000
      break
    default:
      break
  }
  return s
}

function pickAllyTarget(sim: SimApi, actor: Unit, action: Action): Unit | undefined {
  const all = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
  if (!all.length) return undefined
  const healing = isHealer(actor.kitId) && action.kind === 'skill'
  const pool = healing ? all : all.filter(a => a !== actor)
  let candidates = pool.length ? pool : all
  if (actor.kitId === 'gallagher') {
    const cc = candidates.filter(isCrowdControlled)
    if (cc.length) candidates = cc
  }
  if (actor.kitId === 'robin_summeretto' && action.kind === 'ult') {
    const damage = candidates.filter(a => DAMAGE_PATHS.has(a.base.path ?? ''))
    if (damage.length) candidates = damage
  }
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
 * enemy by the common + per-character rules. Kits that ignore `targetId` keep their fallback.
 */
export function autoTargetAction(sim: SimApi, u: Unit, action: Action): Action {
  if (action.kind === 'enhance' || action.kind === 'assist') return action
  if (isAllyAction(u.kitId, action) || (isHealer(u.kitId) && action.kind === 'skill')) {
    const ally = pickAllyTarget(sim, u, action)
    return ally ? { ...action, targetId: ally.id } : action
  }
  const role = roleOf(u.kitId)
  if (role !== 'dps' && !(u.kitId && ENEMY_TARGET_SUPPORT.has(u.kitId))) return action
  const enemies = sim.livingEnemiesOf(u).filter(e => !e.dead)
  if (!enemies.length) return action
  const strongestHp = enemies.reduce((m, e) => Math.max(m, e.maxHp), 0)
  const base = enemies.map(e => enemyScore(sim, u, e, action, strongestHp))
  const blast = !!u.kitId && (
    (action.kind === 'basic' && BLAST_BASIC_KITS.has(u.kitId)) ||
    ((action.kind === 'skill' || action.kind === 'ult') && BLAST_KITS.has(u.kitId)))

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

function enemyHasBurden(sim: SimApi): boolean {
  return sim.allies('enemy').some(e => !e.dead && e.buffs.some(b => b.id === 'hanya_burden'))
}

function kitDecisionRule(sim: SimApi, u: Unit, ctx: KitRuntime, kit: KitDef, base: Action): Action | undefined {
  const rt = ctx as Record<string, unknown>
  const hp = u.maxHp > 0 ? u.hp / u.maxHp : 0
  const enemies = sim.livingEnemiesOf(u)
  const sp = sim.sp()
  switch (kit.id) {
    case 'jiaoqiu':
      return sp < 3 ? { kind: 'basic' } : undefined
    case 'blade':
      if (hp <= 0.3) return { kind: 'basic' }
      if (hp > 0.3 && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    case 'arlan':
      if (hp >= 0.7 && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    case 'asta':
    case 'jingyuan':
      if (enemies.length >= 2 && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    case 'seele':
      if (!hasBuff(sim, u, 'seele_spd') && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    case 'yukong':
      if (((rt.roaring as number) ?? 0) <= 0 && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    case 'pela':
      if (hasBuff(sim, u, 'pela_a6')) return { kind: 'basic' }
      return undefined
    case 'hanya':
      if (enemyHasBurden(sim)) return { kind: 'basic' }
      return undefined
    case 'tingyun':
      if (base.kind === 'skill' && sim.allies('ally').every(a => a.kind !== 'char' || a.dead || hasBuff(sim, a, 'benediction'))) {
        return { kind: 'basic' }
      }
      return undefined
    case 'himeko_nova':
      if (sim.allies('ally').some(a => !a.dead && hasBuff(sim, a, 'hn_sem'))) return { kind: 'basic' }
      return undefined
    case 'trailblazer_preservation':
      if (rt.tbPresFreeEnhanced === true || ((rt.mw as number) ?? 0) >= 4) return { kind: 'basic' }
      if (!hasBuff(sim, u, 'tb_pres_skill') && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    case 'qingque': {
      if (rt.hidden === true) return undefined
      const hand = (rt.hand as number[] | undefined) ?? [0, 0, 0]
      const max = Math.max(...hand)
      if (max >= 3) return sp >= 1 ? { kind: 'skill' } : { kind: 'basic' }
      if (max <= 1) return { kind: 'basic' }
      return sp >= 1 && sim.rng() < 0.5 ? { kind: 'skill' } : { kind: 'basic' }
    }
    case 'clara':
      if (enemies.some(e => e.buffs.some(b => b.id === 'clara_mark')) && sp >= 1 && base.kind === 'basic') return { kind: 'skill' }
      return undefined
    default:
      return undefined
  }
}

/**
 * Central auto decision. Returns an action, or undefined to let the kit decide when the team
 * explicitly requested a non-auto pattern.
 */
export function autoDecide(sim: SimApi, u: Unit, ctx: KitRuntime, kit: KitDef): Action | undefined {
  if ((ctx.skillPattern as string) && (ctx.skillPattern as string) !== 'auto') return undefined
  const base = kit.decide(sim, u, ctx)
  const forced = kitDecisionRule(sim, u, ctx, kit, base)
  if (forced) return autoTargetAction(sim, u, forced)

  // Memosprite-summoning Skills are used as soon as they are available.
  if (SUMMON_SKILLS.has(kit.id) && !hasOwnSummon(sim, u) && sim.sp() >= 1) {
    return autoTargetAction(sim, u, { kind: 'skill' })
  }

  const role = roleOf(kit.id)
  if (role === 'sustain') {
    const low = lowestCharHp(sim, u)
    if (isHealer(kit.id)) {
      if (low && (low.ratio <= HEAL_SAVE_HP || (low.ratio < HEAL_KEEP_HP && sim.sp() >= 1))) {
        return autoTargetAction(sim, u, { kind: 'skill' })
      }
      if (kit.id === 'gallagher' && anyAllyCrowdControlled(sim)) return autoTargetAction(sim, u, { kind: 'skill' })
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
