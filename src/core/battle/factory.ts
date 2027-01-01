import { Simulator } from '../simulator'
import { KITS, KIT_PATH } from '../kits'
import { PROG, traceMods } from '../progression'
import { resolveBattleSetup, resolveLevels } from './setup'
import type { Buff } from '../effects/Buff'
import type { Unit } from '../entities/Unit'
import type { BattleIO, BattleSetup, ResolvedBattleSetup } from './contracts'

/** Create the battle runtime from an already normalized setup. No encounter/build resolution
 *  happens here: factories only instantiate entities/gear/state from the resolved contract. */
export function createSimulator(resolved: ResolvedBattleSetup): Simulator {
  const sim = new Simulator({ cycles: resolved.cycles, seed: resolved.seed, techniques: resolved.techniques, log: resolved.log, aha: resolved.aha })
  const manualMods = resolved.manualMods
  sim.season = resolved.season
  sim.seasonState = { hits: 0, charge: 0 }
  for (const k of KITS) sim.kits.set(k.id, k)

  for (const spec of resolved.team) {
    const t = spec
    const { be, ...rawStats } = t.stats ?? {}
    // Partial stats patches may carry `undefined` keys (UI rows with untouched fields); spreading
    // them into `BaseStats` would overwrite a real base value with undefined and yield NaN.
    const stats = Object.fromEntries(Object.entries(rawStats).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as typeof rawStats
    const level = t.level ?? 80
    const prog = PROG[t.kitId]
    const bounds = Object.keys(prog?.byLevel || {}).map(Number).sort((a, b) => a - b)
    // Use relative coefficients from progression (L10..L80), then scale by kit.base L80.
    // This matches the canonical HSR stat scaling: base stats grow with ascension boundaries,
    // and level 80 values are the reference point for all kits.
    const atCoeff = (stat: 'hp' | 'atk' | 'def' | 'spd', L: number): number => {
      if (!prog || !bounds.length) return 1
      const lv = Math.max(1, Math.min(80, Math.round(L)))
      // Get absolute value at level L from progression
      let absVal = prog.byLevel[80][stat] // default to L80
      if (lv <= bounds[0]) {
        const b0 = prog.byLevel[bounds[0]]
        const b1 = prog.byLevel[bounds[1]]
        const slope = (b1[stat] - b0[stat]) / (bounds[1] - bounds[0])
        absVal = b0[stat] + slope * (lv - bounds[0])
      } else {
        for (let i = 0; i < bounds.length - 1; i++) {
          const a = bounds[i], b = bounds[i + 1]
          if (lv <= b) {
            absVal = prog.byLevel[a][stat] + (prog.byLevel[b][stat] - prog.byLevel[a][stat]) * (lv - a) / (b - a)
            break
          }
        }
        if (!absVal && bounds.length > 0) {
          absVal = prog.byLevel[bounds[bounds.length - 1]][stat]
        }
      }
      // Return coefficient relative to L80 value from progression
      const l80Abs = prog.byLevel[80][stat]
      return lv >= 80 ? 1 : absVal / l80Abs
    }
    const kitBase = sim.kits.get(t.kitId)?.base
    const baseOverride = kitBase
      ? {
          hp: kitBase.hp * atCoeff('hp', level),
          atk: kitBase.atk * atCoeff('atk', level),
          def: kitBase.def * atCoeff('def', level),
          spd: kitBase.spd * atCoeff('spd', level),
          level,
        }
      : { level }
    const u = sim.addChar(t.kitId, t.name ?? kitName(t.kitId), stats, t.energyStartFrac ?? 0.5, t.hpFrac ?? 1, baseOverride)
    if (!u.base.path) u.base.path = t.path ?? KIT_PATH[t.kitId] ?? ''
    const ctx = sim.rt(u)
    ctx.levels = resolveLevels(t)
    ctx.eidolon = t.eidolon ?? 0
    ctx.ex = t.ex === true
    ctx.skillPriority = t.skillPriority ?? 0
    ctx.skillPattern = t.skillPattern ?? 'auto'
    ctx.skillRotation = t.skillRotation ?? ''
    if (t.energyStartFrac !== undefined) ctx.energyStartFrac = t.energyStartFrac
    ctx.strategy = t.strategy ?? {}
    // minor traces as a permanent buff (flat SPD becomes a flat buff, not base mutation)
    // `traces` = all (default) | none | per-trace flags in the raw order of `PROG[kitId].traces`
    const traceSel: boolean[] | null = t.traces === undefined || t.traces === true ? null : t.traces === false ? [] : t.traces
    if (t.traces !== false) {
      const mods: Buff['mods'] = []
      let flatSpd = 0
      traceMods(t.kitId).forEach((m, i) => {
        if (traceSel && !traceSel[i]) return
        if (m.stat === 'spdFlat') { flatSpd += m.value; return }
        mods.push({ stat: m.stat as Buff['mods'][number]['stat'], value: m.value })
      })
      if (flatSpd) mods.push({ stat: 'spdFlat', value: flatSpd })
      if (mods.length) sim.addBuff(u, { id: 'traces', name: 'Traces', mods })
    }
    // gear: flat cone stats fold into base, passive mods become a permanent buff
    if (t.gear) {
      const agg = sim.attachGear(u, t.gear, be)
      u.base.hp += agg.baseAdd.hp
      u.base.atk += agg.baseAdd.atk
      u.base.def += agg.baseAdd.def
      u.maxHp = Math.round(u.base.hp)
      u.hp = Math.max(1, Math.round(u.maxHp * (u.startHp ?? 1)))
      if (agg.mods.length) {
        sim.addBuff(u, { id: 'gear', name: 'Gear', mods: agg.mods, sourceId: 'gear', debuff: false })
      }
    }
    if (be !== undefined) sim.addBuff(u, { id: 'gear_be', name: 'Break Effect', mods: [{ stat: 'be', value: be }] })
    sim.rt(u).mainDpsId = t.mainDpsId
  }

  // manual/stage mods — ALLY side here only: enemies are not spawned yet (see below), so an
  // enemy-side application at this point would silently drop. Enemy-side mods land after the spawn
  // loop (L245). Ally-side stays here so its BUFF_APPLIED ordering is unchanged.
  for (const m of manualMods ?? []) {
    if (m.side !== 'ally') continue
    for (const t of sim.roster.filter(x => x.side === 'ally' && !x.dead && x.kind === 'char')) {
      sim.addBuff(t, { id: `manual_${m.stat}`, name: `Manual ${m.stat} ${m.value > 0 ? '+' : ''}${Math.round(m.value * 100)}%`, mods: [{ stat: m.stat as Buff['mods'][number]['stat'], value: m.value }] })
    }
  }

  const waves = resolved.enemyWaves
  sim.state.setWaveCount(waves.length)
  // §59 RULES SNAPSHOT was frozen in resolveBattleSetup before any unit/rule mutated state.
  sim.rules = resolved.rules
  if (resolved.addAha) sim.addAha()
  waves.forEach((groups, wi) => {
    const wave = wi + 1
    for (const e of groups) {
      let groupFirst: Unit | undefined
      for (let i = 0; i < e.count; i++) {
        const spawned = sim.mechanics.spawn({
          name: e.count > 1 ? `${e.name} #${i + 1}` : e.name,
          hp: e.hp, spd: e.spd, level: e.level, toughness: e.toughness,
          weaknesses: e.weaknesses, res: e.res, atk: e.atk, effectRes: e.effectRes, effectHitRate: e.effectHitRate, debuffRes: e.debuffRes,
          rank: e.rank, wave, toughnessBars: e.toughnessBars, sharedHp: e.sharedHp ? e.name : undefined,
          def: e.def, hpPhases: e.hpPhases, stage: e.stage,
        })
        groupFirst ??= spawned
        // §57 enemy passive opening state (War Armor arming): the behavior is authored keyed by the
        // base name, and the spawn-time name is that base name for count-1 groups.
        sim.mechanics.onSpawn(spawned)
        // opening positive buff: each enemy of the group holds its own copy (dispel fixtures)
        if (e.buff) sim.addBuff(spawned, { id: e.buff.id, name: e.buff.name, mods: e.buff.mods, turns: e.buff.turns ?? Infinity, sourceId: spawned.id })
      }
      // opening debuff: applied once per group by the group's first enemy onto an ally (dispel fixtures)
      if (e.debuff) {
        const src = groupFirst
        const pool = sim.roster.filter(x => x.side === 'ally' && x.kind === 'char' && !x.dead)
        const t = e.debuff.targetId
          ? pool.find(x => x.id === e.debuff!.targetId) ?? pool[0]
          : pool.find(x => x.name === e.debuff!.targetName) ?? pool[0]
        if (src && t) {
          sim.addBuff(t, { id: e.debuff.id, name: e.debuff.name, mods: e.debuff.mods, turns: e.debuff.turns, sourceId: src.id, debuff: true })
        }
      }
    }
  })

  // enemy-side manual/stage mods (L245): the enemy pool is empty until the waves above spawn, so a
  // pre-spawn application was a silent no-op. Apply now that every wave's enemies exist.
  for (const m of manualMods ?? []) {
    if (m.side !== 'enemy') continue
    for (const t of sim.roster.filter(x => x.side === 'enemy' && !x.dead && x.kind === 'enemy')) {
      sim.addBuff(t, { id: `manual_${m.stat}`, name: `Manual ${m.stat} ${m.value > 0 ? '+' : ''}${Math.round(m.value * 100)}%`, mods: [{ stat: m.stat as Buff['mods'][number]['stat'], value: m.value }] })
    }
  }
  if (resolved.battlefieldSplit) {
    for (const side of ['ally', 'enemy'] as const) {
      sim.roster.filter(u => u.side === side && (u.kind === 'char' || u.kind === 'enemy')).forEach((u, i) => {
        sim.battlefieldOf.set(u.id, i % 2)
      })
    }
    sim.log('Dual Battlefield: units are split into two battlefields')
  }
  if (resolved.enemyExoToughnessPct !== undefined) {
    for (const u of sim.roster) if (u.side === 'enemy' && u.kind === 'enemy' && !u.dead) u.exoToughnessPct = resolved.enemyExoToughnessPct
    sim.log(`Exo-Toughness: enemies gain a ${Math.round(resolved.enemyExoToughnessPct * 100)}% temporary bar after the first Break`)
  }
  return sim
}

/** build the sim with all units/gear/traces applied, without starting the battle */
export function prepareBattle(setup: BattleSetup): Simulator {
  return createSimulator(resolveBattleSetup(setup))
}

export function runBattle(setup: BattleSetup): Simulator {
  const sim = prepareBattle(setup)
  sim.start()
  return sim
}

/** manual step-by-step battle: awaits user decisions via io at every decision point */
export async function runBattleManual(setup: BattleSetup, io: BattleIO): Promise<Simulator> {
  const sim = createSimulator(resolveBattleSetup(setup))
  await sim.startInteractive(io)
  return sim
}

function kitName(id: string): string {
  return KITS.find(k => k.id === id)?.name ?? id
}
