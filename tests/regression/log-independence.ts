/**
 * Stage 1 (P0): gameplay mechanics must not read BattleLogger.events. The same battle setup and
 * scripted actions must produce the same battle state at every logging level/filter, even though
 * the recorded log itself differs (DAMAGE_DEALT only exists at debug >= 4 and passes filters).
 */
import '../../src/core/battle'
import { prepareBattle, runBattle } from '../../src/core/battle'
import { enemyBehavior, executeEnemyAbility } from '../../src/core/enemy'
import type { LogConfig } from '../../src/core/battlelog'
import type { Unit } from '../../src/core/entities/Unit'
import { corrosionAmount } from '../../src/core/effects/Corrosion'
import { case_, type Case } from '../suites'

type Elem = 'Physical' | 'Fire' | 'Ice' | 'Lightning' | 'Wind' | 'Quantum' | 'Imaginary'
const ALL_WEAK: Elem[] = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary']
const TEAM = [{ kitId: 'gepard', stats: { hp: 500_000, atk: 1000, def: 0, spd: 100 }, energyStartFrac: 0 }]
const enemySpec = (name: string, count = 1) => ({
  name, count, hp: 5_000_000, spd: 90, level: 80, toughness: 120,
  weaknesses: ALL_WEAK, atk: 100, rank: 'elite' as const,
})

function stateFingerprint(sim: ReturnType<typeof prepareBattle>): string {
  const units = sim.roster.map((u: Unit & { payload?: number }) => ({
    id: u.id, name: u.name, side: u.side, kind: u.kind,
    hp: u.hp, maxHp: u.maxHp, energy: u.energy, av: u.av,
    broken: u.broken, toughness: u.toughness, maxToughness: u.maxToughness,
    bar: u.toughBarIndex ?? 0, dead: u.dead,
    buffs: [...u.buffs].map(b => ({
      id: b.id, stacks: b.stacks ?? null, turns: String(b.turns), payload: b.payload ?? null,
      mods: (b.mods ?? []).map(m => `${m.stat}:${m.value}`).sort(),
    })).sort((a, b) => (a.id + String(a.stacks)).localeCompare(b.id + String(b.stacks))),
    dots: [...u.dots].map(d => ({
      kind: d.kind, stacks: d.stacks ?? 1, turns: d.turns, baseDmg: d.baseDmg,
    })).sort((a, b) => a.kind.localeCompare(b.kind)),
  }))
  const st = sim.state
  return JSON.stringify({
    units,
    sp: sim.sp(), maxSp: sim.maxSp,
    avElapsed: st.avElapsed, totalAv: st.totalAv, wave: st.wave, cycle: st.cycle,
    attackSeq: st.attackSeq, actSeq: st.actSeq, rollCount: st.rollCount,
    endReason: st.endReason ?? null, forcedDefeat: st.forcedDefeat ?? null,
    punchline: st.punchline ?? 0,
  })
}

function runScenario(log?: LogConfig): { fp: string; checks: Record<string, boolean>; hasDamageEvent: boolean } {
  const bow = enemySpec("Black Tide's Decrepit Bow")
  const trotters = enemySpec('Trotter of Abundance', 2)
  const mech = enemySpec('SD Civilian Mechatron')
  const sim = prepareBattle({
    team: TEAM, enemy: bow, enemyWaves: [[bow, trotters, mech]], cycles: 1, seed: 7,
    ...(log ? { log } : {}),
  })
  sim.initBattle()
  const hero = sim.allies('ally').find(u => u.kind === 'char' && !u.dead)!
  const enemies = sim.allies('enemy')
  const bowU = enemies.find(u => u.name.startsWith("Black Tide's Decrepit Bow"))!
  const trotterUnits = enemies.filter(u => u.name.startsWith('Trotter of Abundance'))
  const mechU = enemies.find(u => u.name.startsWith('SD Civilian Mechatron'))!

  // 1) Fated End converts a portion of damage dealt by the enemy attack into Corrosion.
  const bowB = enemyBehavior(bowU.name)!
  const bowAb = bowB.abilities.find(a => a.id === 'bow_foultide')!
  bowB.passive?.onBeforeAttack?.(sim, bowU, bowAb)
  executeEnemyAbility(sim, bowU, bowAb, [hero])
  bowB.passive?.onAfterAttack?.(sim, bowU, [hero], bowAb)
  const corrosion = corrosionAmount(hero)

  // 2) Trotter of Abundance C-Cure You reads the actual friendly hit fact.
  const t1 = trotterUnits[0]!
  const t2 = trotterUnits[1]!
  const t1HpBefore = t1.hp
  sim.hit(hero, t2, { type: 'basic', mult: 0.5, elem: 'Physical', canCrit: false, toughDmg: 0, label: 'probe hit' })
  const cureConsumed = t1.hp < t1HpBefore

  // 3) SD Civilian Mechatron IFF Systems Malfunction distinguishes Elation DMG from the hit fact.
  sim.addBuff(mechU, { id: 'mechatron_strength_boost', name: 'Strength Boost!', mods: [], turns: Infinity, sourceId: mechU.id })
  const mechRt = sim.rt(mechU) as Record<string, unknown>
  sim.hit(hero, mechU, { type: 'elation', mult: 0.05, elem: 'Physical', canCrit: false, toughDmg: 0, label: 'probe elation' })
  const iffTriggered = mechRt.mechatronMalfunctionUsed === true

  return {
    fp: stateFingerprint(sim),
    checks: { corrosion: corrosion > 0, cureConsumed, iffTriggered },
    hasDamageEvent: sim.logger.events.some(e => e.type === 'DAMAGE_DEALT'),
  }
}

export default (): Case[] => {
  const variants: Array<[string, LogConfig | undefined]> = [
    ['off', undefined],
    ['debug1', { debug: 1 }],
    ['debug3', { debug: 3 }],
    ['debug4', { debug: 4 }],
    ['debug7', { debug: 7 }],
    ['debug7-note-filter', { debug: 7, filter: { event: ['NOTE'] } }],
  ]
  const runs = variants.map(([name, cfg]) => ({ name, ...runScenario(cfg) }))
  const baseRun = runs[0]!
  const allSame = runs.every(r => r.fp === baseRun.fp)
  const mechanicsRan = baseRun.checks.corrosion && baseRun.checks.cureConsumed && baseRun.checks.iffTriggered
  const logDiffers = !runs.find(r => r.name === 'off')!.hasDamageEvent &&
    !runs.find(r => r.name === 'debug3')!.hasDamageEvent &&
    runs.find(r => r.name === 'debug4')!.hasDamageEvent &&
    runs.find(r => r.name === 'debug7')!.hasDamageEvent &&
    !runs.find(r => r.name === 'debug7-note-filter')!.hasDamageEvent
  const team = [
    { kitId: 'gepard', stats: { hp: 50_000, atk: 1200, def: 1000, spd: 100 }, energyStartFrac: 0 },
    { kitId: 'natasha', stats: { hp: 50_000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 0 },
  ]
  const bow = enemySpec("Black Tide's Decrepit Bow")
  const fullFps = variants.map(([, cfg]) => {
    const sim = runBattle({ team, enemy: bow, cycles: 1, seed: 7, ...(cfg ? { log: cfg } : {}) })
    return stateFingerprint(sim)
  })
  const fullSame = fullFps.every(fp => fp === fullFps[0])
  return [
    case_('LOG.INDEPENDENCE.001 gameplay mechanics ran under all logging configs', mechanicsRan,
      JSON.stringify(baseRun.checks)),
    case_('LOG.INDEPENDENCE.002 battle state is identical across log off/1/3/4/7/filter', allSame,
      runs.map(r => `${r.name}:${r.fp.length}:${r.fp === baseRun.fp}`).join(' ')),
    case_('LOG.INDEPENDENCE.003 logging levels/filters change recorded DAMAGE_DEALT visibility only', logDiffers,
      runs.map(r => `${r.name}:${r.hasDamageEvent}`).join(' ')),
    case_('LOG.INDEPENDENCE.004 full auto battle state identical across logging matrix', fullSame,
      fullFps.map(fp => fp.length).join(',')),
  ]
}
