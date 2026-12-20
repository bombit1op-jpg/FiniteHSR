/**
 * Declarative auto-battle profiles. The engine (autoai.ts) owns the generic policy; per-character
 * traits live here as data/callbacks and are attached to each KitDef as `ai`, so autoai never
 * switches on a concrete kit id.
 */
import type { Action, KitRuntime, SimApi } from './kit'
import type { Unit } from './entities/Unit'
import { isCrowdControlled } from './combat/Control'

export type Role = 'sustain' | 'support' | 'dps'

export interface AiProfile {
  role?: Role
  /** healing Skill heuristic (plus healing ally-target selection) */
  healer?: boolean
  /** a healing Ultimate that waits for an ally at <=50% HP */
  healingUlt?: boolean | ((sim: SimApi, u: Unit) => boolean)
  /** use the Skill as soon as the kit has no active own summon */
  summonSkill?: boolean
  /** non-DPS support that still wants to target an enemy */
  enemyTargetSupport?: boolean
  /** action kinds that target an ally */
  allyTargetKinds?: Action['kind'][]
  /** action kinds with Blast adjacency preference */
  blastKinds?: Action['kind'][]
  /** auto-ult priority (higher fires first); default 2 */
  ultPriority?: number | ((sim: SimApi, u: Unit) => number)
  /** Ultimate target scoring skips the generic 20–80% HP preference (Sushang/Blade style). */
  noUltMidHp?: boolean
  /** extra per-enemy target score */
  targetBias?: (sim: SimApi, u: Unit, e: Unit, action: Action, strongestHp: number) => number
  /** extra per-ally target score (added to the generic ATK/path base) */
  allyTargetBonus?: (sim: SimApi, u: Unit, a: Unit, action: Action) => number
  /** restrict ally candidates before scoring */
  allyFilter?: (sim: SimApi, u: Unit, candidates: Unit[], action: Action) => Unit[]
  /** kit-specific auto decision override; undefined = delegate to the kit */
  decideRule?: (sim: SimApi, u: Unit, ctx: KitRuntime, base: Action) => Action | undefined
  /** healer Skill also reacts to an ally crowd-control state (Gallagher) */
  healerCuresCC?: boolean
}

const profiles: Record<string, AiProfile> = {}
const set = (ids: string[], patch: AiProfile): void => {
  for (const id of ids) profiles[id] = { ...(profiles[id] ?? {}), ...patch }
}

set(['gallagher', 'luocha', 'huohuo', 'lynx', 'bailu', 'hyacine'], { role: 'sustain', healer: true })
set(['natasha', 'lingsha'], { healer: true })
set(['fuxuan', 'march7th', 'aventurine', 'danhengperman'], { role: 'sustain' })
set(['bronya', 'sparkle', 'asta', 'tingyun', 'sunday', 'yukong', 'hanya', 'robin', 'ruanmei'], { role: 'support' })
set(['pela', 'silverwolf', 'welt', 'fugue', 'tribbie', 'cerydra', 'guinaifen'], { role: 'support' })
set(['bailu', 'huohuo', 'luocha', 'lynx', 'natasha'], { healingUlt: true })
set(['aglaea', 'hyacine', 'lingsha', 'trailblazer_remembrance'], { summonSkill: true })
set(['pela', 'silverwolf', 'welt', 'fugue', 'guinaifen', 'jiaoqiu', 'tribbie', 'hanya', 'gepard'], { enemyTargetSupport: true })

// Auto-battle Ult priorities (equal priority keeps team-slot order).
set(['aeon_aha', 'tribbie'], { ultPriority: 7 })
set(['asta', 'bronya', 'castorice', 'clara', 'evernight', 'firefly', 'gepard', 'hanya', 'mortenax_blade', 'pearl', 'robin', 'ruanmei', 'silver_wolf_lv999', 'sparkle', 'topaz', 'trailblazer_harmony', 'trailblazer_remembrance', 'yao_guang', 'yunli'], { ultPriority: 6 })
set(['anaxa', 'aventurine', 'aventurine_waveflair', 'blackswan', 'boothill', 'cerydra', 'danhengperman', 'gallagher', 'jiaoqiu', 'lingsha', 'luka', 'luocha', 'march7th', 'pela', 'rin', 'sampo', 'silverwolf', 'trailblazer_elation', 'welt', 'yukong'], { ultPriority: 5 })
set(['argenti', 'arlan', 'ashveil', 'blade', 'cipher', 'danhengil', 'evanescia', 'gilgamesh', 'herta', 'himeko', 'hysilens', 'jingliu', 'jingyuan', 'kafka', 'march7th_the_hunt', 'mydei', 'the_dahlia', 'the_herta', 'trailblazer_destruction', 'trailblazer_preservation', 'qingque', 'sparxie', 'xueyi'], { ultPriority: 4 })
set(['bailu', 'hyacine', 'lynx', 'natasha', 'serval'], { ultPriority: 3 })
set(['acheron', 'aglaea', 'archer', 'danheng', 'dr_ratio', 'feixiao', 'fugue', 'fuxuan', 'guinaifen', 'himeko_nova', 'hook', 'misha', 'moze', 'rappa', 'saber', 'seele', 'sushang', 'yanqing'], { ultPriority: 2 })
set(['cyrene', 'huohuo', 'phainon', 'robin_summeretto', 'sunday', 'tingyun'], { ultPriority: 1 })
profiles.cyrene = { ...profiles.cyrene, ultPriority: (sim, u) => sim.rt(u).cyRipples === true ? 7 : 1 }
profiles.argenti = {
  ...profiles.argenti,
  ultPriority: (sim, u) => {
    const enemies = sim.livingEnemiesOf(u)
    const elite = enemies.filter(e => e.rank === 'elite' || e.rank === 'boss').length
    const normal = enemies.length - elite
    return 4 + Math.min(3, u.energy >= u.maxEnergy ? elite : normal)
  },
}

// Ally-targeting action kinds.
const allyKinds: Record<string, Action['kind'][]> = {
  aeon_aha: ['skill'],
  bronya: ['skill'],
  tingyun: ['skill', 'ult'],
  hanya: ['ult'],
  huohuo: ['skill'],
  march7th: ['skill'],
  march7th_the_hunt: ['skill'],
  sparkle: ['skill'],
  sunday: ['skill', 'ult'],
  cerydra: ['skill'],
  robin_summeretto: ['ult'],
  trailblazer_remembrance: ['skill'],
}
for (const [id, kinds] of Object.entries(allyKinds)) set([id], { allyTargetKinds: kinds })

// Blast ability kinds (main target + adjacent adjacency preference).
const blastKits = ['acheron', 'aglaea', 'arlan', 'blackswan', 'blade', 'castorice', 'clara', 'danhengil', 'firefly',
  'fugue', 'gilgamesh', 'himeko', 'hook', 'jade', 'jingliu', 'jiaoqiu', 'kafka', 'misha', 'mydei',
  'phainon', 'rappa', 'serval', 'sparxie', 'the_dahlia', 'trailblazer_preservation', 'tribbie',
  'xueyi', 'yao_guang', 'yunli']
set(blastKits, { blastKinds: ['skill', 'ult'] })
for (const id of ['danhengil', 'firefly', 'trailblazer_preservation', 'yao_guang']) {
  const cur = profiles[id]?.blastKinds ?? []
  set([id], { blastKinds: [...new Set<Action['kind']>(['basic', ...cur])] })
}

const DAMAGE_PATHS = new Set(['Destruction', 'Hunt', 'Erudition', 'Nihility', 'Elation'])

function hasBuff(sim: SimApi, u: Unit, id: string): boolean {
  return typeof (sim as unknown as { hasBuff?: unknown }).hasBuff === 'function' && sim.hasBuff(u, id)
}
function debuffsOn(e: Unit): number {
  return Math.min(5, e.buffs.filter(b => b.debuff).length)
}
function hasSpdDown(e: Unit): boolean {
  return e.buffs.some(b => b.mods.some(m => m.stat === 'spdDown'))
}
function strongOf(e: Unit, strongestHp: number): number {
  return strongestHp > 0 ? e.maxHp / strongestHp : 0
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
function enemyHasBurden(sim: SimApi): boolean {
  return sim.allies('enemy').some(e => !e.dead && e.buffs.some(b => b.id === 'hanya_burden'))
}

// Per-character enemy target biases (moved verbatim from the old switch).
const bias = (id: string, fn: NonNullable<AiProfile['targetBias']>): void => set([id], { targetBias: fn })
bias('acheron', (sim, u, e, action) => {
  let s = 0
  if (action.kind === 'basic' || action.kind === 'skill') s += debuffsOn(e) * 0.55
  if (action.kind === 'ult' && e.buffs.some(b => b.id === 'crimson_knot')) s += 4
  return s
})
bias('silverwolf', (_sim, _u, e, action) => action.kind === 'basic' || action.kind === 'skill' ? debuffsOn(e) * 0.55 : 0)
bias('dr_ratio', (sim, u, e, action, strongestHp) => {
  let s = 0
  if (action.kind === 'basic' || action.kind === 'skill') s += debuffsOn(e) * 0.55
  if (action.kind === 'ult') {
    s += debuffsOn(e) * 0.45 + strongOf(e, strongestHp)
    if (sim.rt(u).wisemanTarget === e.id) s += 3
  }
  return s
})
bias('hook', (sim, u, e) => {
  let s = 0
  if (e.weaknesses?.includes(u.elem)) s += 1
  if (e.broken) s += 1
  if (e.dots.some(d => d.kind === 'Burn')) s += 2
  return s
})
bias('blade', (_sim, _u, e, action) => action.kind === 'ult' ? (1 - e.hp / e.maxHp) * 3 : 0)
bias('sushang', (_sim, _u, e, action) => {
  let s = 0
  if (e.broken) s += 2.5
  if (action.kind === 'ult') s += (1 - e.hp / e.maxHp) * 4
  return s
})
bias('xueyi', (_sim, _u, e, action, strongestHp) => {
  if (action.kind === 'basic' || action.kind === 'skill') {
    return e.weaknesses?.includes('Quantum') && !e.broken ? 2.5 : 0
  }
  if (action.kind === 'ult') {
    let s = strongOf(e, strongestHp)
    if (!e.broken) s += 2.5
    return s
  }
  return 0
})
bias('feixiao', (_sim, _u, e, action, strongestHp) => strongOf(e, strongestHp) + (action.kind === 'ult' && e.broken ? 2 : 0))
bias('moze', (sim, u, e, _action, strongestHp) => strongOf(e, strongestHp) + (sim.rt(u).preyId === e.id ? 4 : 0))
bias('danheng', (_sim, _u, e, action, strongestHp) => {
  let s = 0
  if (action.kind === 'skill') s += strongOf(e, strongestHp)
  if (action.kind === 'ult' && hasSpdDown(e)) s += 3
  return s
})
bias('gepard', (_sim, _u, e, action) => action.kind === 'skill' && !e.dots.some(d => d.kind === 'Freeze') ? 3 : 0)
bias('boothill', (sim, u, e, action, strongestHp) => {
  let s = 0
  if (action.kind === 'skill') {
    if (u.energy >= u.maxEnergy) s += strongOf(e, strongestHp)
    else if (e.maxToughness > 0) s += (1 - e.toughness / e.maxToughness) * 2
  } else if (action.kind === 'ult') {
    if (sim.rt(u).standoffId === e.id && !e.broken) s += 3
    if (!e.weaknesses?.includes('Physical')) s += 1.5
  }
  return s
})
bias('march7th_the_hunt', (_sim, _u, e, action, strongestHp) => action.kind === 'ult' ? strongOf(e, strongestHp) : 0)
set(['blade', 'sushang'], { noUltMidHp: true })
for (const id of ['jiaoqiu', 'hanya', 'welt', 'yanqing']) {
  bias(id, (_sim, _u, e, action, strongestHp) => action.kind === 'skill' ? strongOf(e, strongestHp) : 0)
}

// Per-character ally target bonuses.
const allyBonus = (id: string, fn: NonNullable<AiProfile['allyTargetBonus']>): void => set([id], { allyTargetBonus: fn })
allyBonus('bronya', (_sim, _u, a) => (a.av ?? 0) * 0.02)
allyBonus('tingyun', (sim, u, a, action) => {
  let s = 0
  if (action.kind === 'skill') s -= hasBuff(sim, a, 'benediction') ? 8 : 0
  if (action.kind === 'ult') {
    if (a === u) s -= 20
    if (a.maxEnergy > 0 && a.energy >= a.maxEnergy) s -= 6
  }
  return s
})
allyBonus('huohuo', (sim, _u, a) => {
  const ratio = a.maxHp > 0 ? a.hp / a.maxHp : 0
  return (1 - ratio) * 8 + allyAdjacency(sim, a) * 0.5 + (isCrowdControlled(a) ? 6 : 0)
})
allyBonus('march7th', (sim, _u, a) => {
  const ratio = a.maxHp > 0 ? a.hp / a.maxHp : 0
  let s = (1 - ratio) * 8
  if (a.maxEnergy > 0 && a.energy < a.maxEnergy) s += 1
  if (isLockedOn(sim, a)) s += 4
  return s
})
allyBonus('march7th_the_hunt', (_sim, _u, a) => {
  let s = Math.min(100, a.base.spd) * 0.04
  if (['Destruction', 'Hunt', 'Erudition'].includes(a.base.path ?? '')) s += 4
  return s
})
allyBonus('robin_summeretto', (sim, _u, a) => sim.effAtk(a) / 1000)
profiles.gallagher = { ...profiles.gallagher, healerCuresCC: true, allyFilter: (_sim, _u, candidates) => {
  const cc = candidates.filter(isCrowdControlled)
  return cc.length ? cc : candidates
}, healingUlt: (sim) => {
  // Normally healing ult (wait for <=50% HP). If Super Break enabler is active, treat as damaging ult.
  const sbActive = sim.allies('ally').some(a => !a.dead && (
    hasBuff(sim, a, 'tb_harm_bd') || hasBuff(sim, a, 'fox_prayer') || hasBuff(sim, a, 'dahlia_dance_partner')
  ))
  if (sbActive) return true
  const low = sim.allies('ally').filter(a => a.kind === 'char' && !a.dead)
    .reduce((m, a) => Math.min(m, a.maxHp > 0 ? a.hp / a.maxHp : 1), 1)
  return low <= 0.50
} }
profiles.robin_summeretto = { ...profiles.robin_summeretto, allyFilter: (_sim, _u, candidates, action) => {
  if (action.kind !== 'ult') return candidates
  const damage = candidates.filter(a => DAMAGE_PATHS.has(a.base.path ?? ''))
  return damage.length ? damage : candidates
} }

// Per-character auto decision overrides.
const rule = (id: string, fn: NonNullable<AiProfile['decideRule']>): void => set([id], { decideRule: fn })
rule('jiaoqiu', (sim, u, ctx, base) => {
  void ctx; void base
  return sim.sp() < 3 ? { kind: 'basic' } : undefined
})
rule('blade', (sim, u, ctx, base) => {
  void ctx
  const hp = u.maxHp > 0 ? u.hp / u.maxHp : 0
  if (hp <= 0.3) return { kind: 'basic' }
  if (hp > 0.3 && sim.sp() >= 1 && base.kind === 'basic') return { kind: 'skill' }
  return undefined
})
rule('arlan', (sim, u, _ctx, base) => {
  const hp = u.maxHp > 0 ? u.hp / u.maxHp : 0
  return hp >= 0.7 && sim.sp() >= 1 && base.kind === 'basic' ? { kind: 'skill' } : undefined
})
for (const id of ['asta', 'jingyuan']) {
  rule(id, (sim, u, _ctx, base) => sim.livingEnemiesOf(u).length >= 2 && sim.sp() >= 1 && base.kind === 'basic' ? { kind: 'skill' } : undefined)
}
rule('seele', (sim, u, _ctx, base) => !hasBuff(sim, u, 'seele_spd') && sim.sp() >= 1 && base.kind === 'basic' ? { kind: 'skill' } : undefined)
rule('yukong', (sim, _u, ctx, base) => ((ctx.roaring as number) ?? 0) <= 0 && sim.sp() >= 1 && base.kind === 'basic' ? { kind: 'skill' } : undefined)
rule('pela', (sim, u) => hasBuff(sim, u, 'pela_a6') ? { kind: 'basic' } : undefined)
rule('hanya', (sim) => enemyHasBurden(sim) ? { kind: 'basic' } : undefined)
rule('tingyun', (sim, _u, _ctx, base) => {
  if (base.kind === 'skill' && sim.allies('ally').every(a => a.kind !== 'char' || a.dead || hasBuff(sim, a, 'benediction'))) {
    return { kind: 'basic' }
  }
  return undefined
})
rule('himeko_nova', (sim) => sim.allies('ally').some(a => !a.dead && hasBuff(sim, a, 'hn_sem')) ? { kind: 'basic' } : undefined)
rule('trailblazer_preservation', (sim, u, ctx, base) => {
  const rt = ctx as Record<string, unknown>
  if (rt.tbPresFreeEnhanced === true || ((rt.mw as number) ?? 0) >= 4) return { kind: 'basic' }
  if (!hasBuff(sim, u, 'tb_pres_skill') && sim.sp() >= 1 && base.kind === 'basic') return { kind: 'skill' }
  return undefined
})
rule('qingque', (sim, _u, ctx) => {
  const rt = ctx as Record<string, unknown>
  if (rt.hidden === true) return undefined
  const hand = (rt.hand as number[] | undefined) ?? [0, 0, 0]
  const max = Math.max(...hand)
  const sp = sim.sp()
  if (max >= 3) return sp >= 1 ? { kind: 'skill' } : { kind: 'basic' }
  if (max <= 1) return { kind: 'basic' }
  return sp >= 1 && sim.rng() < 0.5 ? { kind: 'skill' } : { kind: 'basic' }
})
rule('clara', (sim, u, _ctx, base) => {
  const enemies = sim.livingEnemiesOf(u)
  return enemies.some(e => e.buffs.some(b => b.id === 'clara_mark')) && sim.sp() >= 1 && base.kind === 'basic' ? { kind: 'skill' } : undefined
})

export const AI_PROFILES: Readonly<Record<string, AiProfile>> = profiles
