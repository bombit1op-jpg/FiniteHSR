/**
 * MoC "Memory Turbulence" seasonal effects (endgame mode MoC).
 *
 * Source of conditions: `hsr-data/endgame-moc.json` (fandom descriptions).
 * Source of true-damage percentages: JP wiki `忘却の庭/混沌の記憶N` + `忘却の庭/シーズンN` season pages
 * (community-measured values; unknown ones use the closest published sibling value and say so).
 *
 * Every season is a plain table entry using only SimApi effects (buff add/remove, trueDamage,
 * advance, gainSp/gainPunchline). Memory Turbulence damage is always True DMG equal to `pct` of the
 * target's Max HP via `sim.trueDamage`, never a private damage formula. Seasonal buffs use explicit
 * ids (`moc_*`) so they are visible in the combat log and never collide with kit/gear buffs.
 */
import type { SimApi } from './kit'
import type { Unit } from './entities/Unit'
import type { EndgameMode } from './endgame'
import type { ManualMod } from './battle/contracts'
import { KIT_PATH } from './kits/index'

export interface SeasonRuntime {
  hits: number
  charge: number
  /** last action key already counted (one increment per attack/ability use) */
  lastActionKey?: string
  /** per-season free scratch counters (stacks, turns, trotter ids, ...) */
  [k: string]: unknown
}

export interface SeasonDef {
  id: string
  name: string
  desc: string
  mods?: ManualMod[]
  onBattleStart?(sim: SimApi, st: SeasonRuntime): void
  onWaveStart?(sim: SimApi, st: SeasonRuntime): void
  onCycleStart?(sim: SimApi, cycle: number, st: SeasonRuntime): void
  onAllyAttack?(sim: SimApi, attacker: Unit, abilityType?: string, dmgType?: string, st?: SeasonRuntime): void
  /** fired whenever an ally character takes a hit (DamagePipeline) */
  onAllyHit?(sim: SimApi, target: Unit, st: SeasonRuntime): void
}

const ALLY: ManualMod['side'] = 'ally'

function pathOf(u: Unit): string {
  return u.kitId ? KIT_PATH[u.kitId] ?? '' : ''
}

function logSeason(sim: SimApi, season: SeasonDef, detail: string, cycle: number): void {
  sim.logger.emit({
    type: 'NOTE', source: 'Memory Turbulence', payload: {
      season: true, id: season.id, name: season.name, cycle, detail,
    },
  })
  sim.log(`Memory Turbulence · ${season.name}: ${detail}`)
}

/** One trigger per combat action (multi-hit attacks must not count every hit). */
function oncePerAction(sim: SimApi, st: SeasonRuntime): boolean {
  const ctx = sim.actionContext.current()
  const key = String(ctx?.actionId ?? ctx?.combatActionId ?? 0)
  if (st.lastActionKey === key) return false
  st.lastActionKey = key
  return true
}

function turbulenceSource(sim: SimApi): Unit | undefined {
  return sim.allies('ally').find(u => u.kind === 'char' && !u.dead)
}

/** Each hit deals `pct` of the target's Max HP as True DMG to a random living enemy. */
function turbulenceRandomHits(sim: SimApi, hits: number, pct: number, bossPct?: number, elitePct?: number): void {
  const src = turbulenceSource(sim)
  if (!src || hits <= 0) return
  for (let i = 0; i < hits; i++) {
    const enemies = sim.allies('enemy').filter(e => !e.dead)
    if (!enemies.length) break
    const target = enemies[Math.floor(sim.rng() * enemies.length)]!
    let p = pct
    if (target.rank === 'boss' && bossPct !== undefined) p = bossPct
    else if (target.rank === 'elite' && elitePct !== undefined) p = elitePct
    sim.trueDamage(src, target, Math.round(target.maxHp * p))
  }
}

/** Area Memory Turbulence: each enemy takes `pct` of its Max HP per stack as True DMG. */
function turbulenceAllHits(sim: SimApi, stacks: number, pct: number): void {
  const src = turbulenceSource(sim)
  if (!src || stacks <= 0) return
  for (const target of sim.allies('enemy')) {
    if (target.dead) continue
    sim.trueDamage(src, target, Math.round(target.maxHp * pct * stacks))
  }
}

function addBuff(sim: SimApi, u: Unit, id: string, name: string, mods: { stat: string; value: number }[], turns: number, extra: Record<string, unknown> = {}): void {
  sim.addBuff(u, { id, name, mods: mods as never, turns, sourceId: 'season', ...extra } as never)
}

function allyChars(sim: SimApi): Unit[] {
  return sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
}

// ---------------------------------------------------------------------------------------------
// Season table (1.0 .. 4.4). Order matches hsr-data/endgame-moc.json.
// ---------------------------------------------------------------------------------------------
const SEASONS: Record<string, SeasonDef> = {
  '1.0': {
    id: 'moc_1_0', name: 'Favor of Amber',
    desc: 'At the beginning of each Cycle, randomly causes an ally following the Path of The Hunt or the Path of Erudition to take action immediately, and increases their DMG dealt by 50% for 1 turn(s).',
    onCycleStart(sim, cycle) {
      const eligible = allyChars(sim).filter(a => ['Hunt', 'Erudition'].includes(pathOf(a)))
      if (!eligible.length) { logSeason(sim, SEASONS['1.0'], 'no Hunt/Erudition ally', cycle); return }
      const t = eligible[Math.floor(sim.rng() * eligible.length)]!
      addBuff(sim, t, 'moc_favor_amber', 'Favor of Amber', [{ stat: 'dmgAll', value: 0.5 }], 1)
      sim.advance(t, 1.0)
      logSeason(sim, SEASONS['1.0'], `${t.name}: immediate action, DMG +50% (1 turn)`, cycle)
    },
  },
  '1.1': {
    id: 'moc_1_1', name: 'Coldiron Tribulation',
    desc: 'Apply Memory Imprint to all enemies at the beginning of each Cycle. For each other debuff currently on the enemy, apply 1 extra stack of Memory Imprint. Each stack reduces the target DMG dealt by 4%, max 5 stacks, until the next Cycle.',
    onCycleStart(sim, cycle) {
      for (const e of sim.allies('enemy')) {
        if (e.dead) continue
        sim.removeBuff(e, 'moc_coldiron_imprint')
        const others = e.buffs.filter(b => b.debuff && b.id !== 'moc_coldiron_imprint').length + e.dots.length
        const stacks = Math.min(5, 1 + others)
        addBuff(sim, e, 'moc_coldiron_imprint', 'Memory Imprint', [{ stat: 'dmgAll', value: -0.04 * stacks }], 2, { debuff: true, stacks, maxStacks: 5 })
      }
      logSeason(sim, SEASONS['1.1'], 'Memory Imprint applied to all enemies (-4% DMG dealt per stack, max 5)', cycle)
    },
  },
  '1.2': {
    id: 'moc_1_2', name: 'Adrift in Astral Seas',
    desc: 'When an ally is hit or consumes HP, gain 1 stack of Memory Imprint (DMG taken -12%, max 3). At Cycle start deals fixed DMG to all enemies based on the highest ally stack count, then clears ally Imprint.',
    onAllyHit(sim, target, st) {
      const cur = Math.min(3, ((st.adriftStacks as number) ?? 0) + 1)
      st.adriftStacks = cur
      sim.removeBuff(target, 'moc_adrift_imprint')
      addBuff(sim, target, 'moc_adrift_imprint', 'Memory Imprint', [{ stat: 'mitigation', value: 0.12 * cur }], 99, { stacks: cur, maxStacks: 3 })
    },
    onAllyAttack(sim, attacker, _type, _dmg, st) {
      if (!st) return
      // Proxy for "consumes own HP": ally at less than full HP attacking counts as a consume trigger
      // only if it lost HP during this action is not observable here -> handled by onAllyHit only.
      void attacker
    },
    onCycleStart(sim, cycle, st) {
      const stacks = Math.min(3, (st.adriftStacks as number) ?? 0)
      if (stacks > 0) turbulenceAllHits(sim, stacks, 0.04) // ~4% max HP per stack (approx; JP text omits number)
      for (const a of allyChars(sim)) sim.removeBuff(a, 'moc_adrift_imprint')
      st.adriftStacks = 0
      logSeason(sim, SEASONS['1.2'], `${stacks} max Imprint stacks -> ~4% Max HP True DMG per stack to all enemies (approx)`, cycle)
    },
  },
  '1.3': {
    id: 'moc_1_3', name: 'Ethereal Shipcraft',
    desc: 'Summons a Trotter at the beginning of each Wave or each Cycle. The Trotter takes 2% more DMG from Basic ATKs and DoT effects. When defeated, recovers 2 Skill Points for all allies.',
    onBattleStart(sim, st) { st.shipcraftSp = (st.shipcraftSp as number) ?? 0 },
    onWaveStart(sim, st) { sim.gainSp(2); st.shipcraftSp = ((st.shipcraftSp as number) ?? 0) + 2 },
    onCycleStart(sim, cycle, st) {
      sim.gainSp(2)
      st.shipcraftSp = ((st.shipcraftSp as number) ?? 0) + 2
      logSeason(sim, SEASONS['1.3'], 'Trotter wave bonus proxied as +2 SP per wave/cycle', cycle)
    },
  },
  '1.4': {
    id: 'moc_1_4', name: 'Living and Flaming Catastrophes',
    desc: 'When the same ally acts consecutively, they gain 1 Memory Imprint stack. When an ally with Imprint attacks, each stack has 40% fixed chance to inflict Dissociation for 1 turn. Imprint holders deal 40% more DMG (no stack). A different ally acting clears all Imprints.',
    onAllyAttack(sim, attacker, _type, _dmg, st) {
      if (!st) return
      const prev = st.flameLastActor as string | undefined
      if (prev === attacker.id) {
        const cur = Math.min(99, ((st.flameStacks as number) ?? 0) + 1)
        st.flameStacks = cur
      } else if (prev !== undefined && prev !== attacker.id) {
        st.flameStacks = 0
        for (const a of allyChars(sim)) sim.removeBuff(a, 'moc_flame_imprint')
      }
      st.flameLastActor = attacker.id
      if (((st.flameStacks as number) ?? 0) > 0) {
        if (!attacker.buffs.some(b => b.id === 'moc_flame_imprint')) {
          addBuff(sim, attacker, 'moc_flame_imprint', 'Memory Imprint', [{ stat: 'dmgAll', value: 0.40 }], 99)
        }
        const enemies = sim.allies('enemy').filter(e => !e.dead)
        const t = enemies[Math.floor(sim.rng() * Math.max(1, enemies.length))]
        if (t && sim.rng() < 0.40) {
          addBuff(sim, t, 'moc_dissociation', 'Dissociation', [], 1, { debuff: true })
        }
      }
    },
  },
  '1.5': {
    id: 'moc_1_5', name: 'Oath of Eternal Alliance',
    desc: 'After an ally uses Skill or Ultimate to attack, add 1 Hit Per Action to Memory Turbulence (max 10). At Cycle start each hit deals DMG based on the target Max HP to a random enemy.',
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st || (abilityType !== 'skill' && abilityType !== 'ult')) return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(10, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.015) // ~1.5% per hit (JP sibling multi-hit value; page omits number)
      st.hits = 0
      logSeason(sim, SEASONS['1.5'], `${hits} hits -> ~1.5% Max HP True DMG each`, cycle)
    },
  },
  '1.6': {
    id: 'moc_1_6', name: 'Enigma in Deep Space',
    desc: 'After an ally Breaks Weakness or attacks a Weakness Broken enemy, add 1 Hit Per Action to Memory Turbulence (max 10). At Cycle start each hit deals DMG based on target Max HP to a random enemy.',
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st) return
      const broken = sim.allies('enemy').some(e => !e.dead && e.broken)
      if ((abilityType !== 'break' && !broken)) return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(10, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.015) // approx (JP page omits number)
      st.hits = 0
      logSeason(sim, SEASONS['1.6'], `${hits} hits -> ~1.5% Max HP True DMG each`, cycle)
    },
  },
  '2.0': {
    id: 'moc_2_0', name: 'Dreamland of Longing',
    desc: 'All allies Basic ATK and Skill DMG +50%. Whenever a Skill Point is consumed, Memory Turbulence gains 1 hit per action (max 10). Cycle start: each hit deals 5% of target Max HP True DMG to random enemy.',
    mods: [{ stat: 'boost:basic', value: 0.5, side: ALLY }, { stat: 'boost:skill', value: 0.5, side: ALLY }],
    onAllyAttack(sim, _attacker, _type, _dmg, st) {
      if (!st || !sim.spentSpThisAction()) return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(10, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.05) // JP page 9 tooltip: 5% per hit
      st.hits = 0
      logSeason(sim, SEASONS['2.0'], `${hits} hits -> 5% Max HP True DMG each`, cycle)
    },
  },
  '2.1': {
    id: 'moc_2_1', name: 'White Night Chronicles',
    desc: 'After every ally attack apply 1 stack of Memory Imprint to all enemies (DMG taken +5%, max 6). On reaching max stacks immediately deal 15% of each enemy Max HP as True DMG to all enemies; clears at wave/cycle start.',
    onAllyAttack(sim, _attacker, _type, _dmg, st) {
      if (!st) return
      if (!oncePerAction(sim, st)) return
      const cur = Math.min(6, ((st.wnStacks as number) ?? 0) + 1)
      st.wnStacks = cur
      for (const e of sim.allies('enemy')) {
        if (e.dead) continue
        sim.removeBuff(e, 'moc_wn_imprint')
        addBuff(sim, e, 'moc_wn_imprint', 'Memory Imprint', [{ stat: 'vulnAll', value: 0.05 * cur }], 99, { debuff: true, stacks: cur, maxStacks: 6 })
      }
      if (cur >= 6) {
        for (const e of sim.allies('enemy')) {
          if (e.dead) continue
          const src = turbulenceSource(sim)
          if (src) sim.trueDamage(src, e, Math.round(e.maxHp * 0.15)) // JP page 11 tooltip: 15%
        }
        st.wnStacks = 0
      }
    },
    onWaveStart(sim, st) { st.wnStacks = 0; for (const e of sim.allies('enemy')) sim.removeBuff(e, 'moc_wn_imprint') },
    onCycleStart(sim, cycle, st) {
      st.wnStacks = 0
      for (const e of sim.allies('enemy')) sim.removeBuff(e, 'moc_wn_imprint')
      logSeason(sim, SEASONS['2.1'], 'Memory Imprint cleared', cycle)
    },
  },
  '2.2': {
    id: 'moc_2_2', name: 'Dream Within Dream',
    desc: 'After every ally attack apply 1 Memory Imprint stack to all allies (DMG +5%, max 6). At 6 stacks regenerate 25% Energy for all allies; clears at wave/cycle start.',
    onAllyAttack(sim, _attacker, _type, _dmg, st) {
      if (!st) return
      if (!oncePerAction(sim, st)) return
      const cur = Math.min(6, ((st.dwdStacks as number) ?? 0) + 1)
      st.dwdStacks = cur
      for (const a of allyChars(sim)) {
        sim.removeBuff(a, 'moc_dwd_imprint')
        addBuff(sim, a, 'moc_dwd_imprint', 'Memory Imprint', [{ stat: 'dmgAll', value: 0.05 * cur }], 99, { stacks: cur, maxStacks: 6 })
      }
      if (cur >= 6) {
        for (const a of allyChars(sim)) {
          if (!a.dead) sim.gainEnergyFlat(a, Math.round(a.maxEnergy * 0.25))
        }
        st.dwdStacks = 0
      }
    },
    onWaveStart(sim, st) { st.dwdStacks = 0; for (const a of allyChars(sim)) sim.removeBuff(a, 'moc_dwd_imprint') },
    onCycleStart(sim, cycle, st) {
      st.dwdStacks = 0
      for (const a of allyChars(sim)) sim.removeBuff(a, 'moc_dwd_imprint')
      logSeason(sim, SEASONS['2.2'], 'Memory Imprint cleared', cycle)
    },
  },
  '2.3': {
    id: 'moc_2_3', name: 'Dissipation of Dreams',
    desc: 'After an ally Follow-Up ATK or Skill attacks, add 1 Hit Per Action to Memory Turbulence (max 10). At Cycle start each hit deals 6% of target Max HP True DMG to a random enemy.',
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st || (abilityType !== 'skill' && abilityType !== 'fua')) return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(10, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.06) // JP page 14 tooltip: 6% per hit
      st.hits = 0
      logSeason(sim, SEASONS['2.3'], `${hits} hits -> 6% Max HP True DMG each`, cycle)
    },
  },
  '2.4': {
    id: 'moc_2_4', name: 'The Big Sleep',
    desc: 'After every ally attack apply 1 Memory Imprint stack to all allies (DMG +8%, max 6). At 6 stacks deal 12% Max HP (elite/boss) True DMG to all enemies; clears at wave/cycle start.',
    onAllyAttack(sim, _attacker, _type, _dmg, st) {
      if (!st) return
      if (!oncePerAction(sim, st)) return
      const cur = Math.min(6, ((st.bigSleep as number) ?? 0) + 1)
      st.bigSleep = cur
      for (const a of allyChars(sim)) {
        sim.removeBuff(a, 'moc_bigsleep_imprint')
        addBuff(sim, a, 'moc_bigsleep_imprint', 'Memory Imprint', [{ stat: 'dmgAll', value: 0.08 * cur }], 99, { stacks: cur, maxStacks: 6 })
      }
      if (cur >= 6) {
        const src = turbulenceSource(sim)
        for (const e of sim.allies('enemy')) {
          if (e.dead || !src) continue
          const pct = e.rank === 'mob' ? 0.06 : 0.12 // JP page 15: 12% elite/boss, mobs ~50% of it
          sim.trueDamage(src, e, Math.round(e.maxHp * pct))
        }
        st.bigSleep = 0
      }
    },
    onWaveStart(sim, st) { st.bigSleep = 0; for (const a of allyChars(sim)) sim.removeBuff(a, 'moc_bigsleep_imprint') },
    onCycleStart(sim, cycle, st) {
      st.bigSleep = 0
      for (const a of allyChars(sim)) sim.removeBuff(a, 'moc_bigsleep_imprint')
      logSeason(sim, SEASONS['2.4'], 'Memory Imprint cleared', cycle)
    },
  },
  '2.5': {
    id: 'moc_2_5', name: 'Scalegorge Tidalflow',
    desc: 'Enemies have Exo-Toughness and +30% action delay after Weakness Break, granting +1 hit (+2 for elite+) to Memory Turbulence (max 10). At Cycle start each hit deals 3% of target Max HP True DMG to a random enemy.',
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.03) // JP page 16 tooltip: 3% (elite/boss)
      st.hits = 0
      logSeason(sim, SEASONS['2.5'], `${hits} hits -> 3% Max HP True DMG each`, cycle)
    },
  },
  '2.6': {
    id: 'moc_2_6', name: 'Dancing with the Dreams',
    desc: 'When an enemy Weakness is Broken, add 1 hit (+1 extra for elite+) to Memory Turbulence (max 15). At Cycle start each hit deals set True DMG to a random enemy.',
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st || abilityType !== 'break') return
      st.hits = Math.min(15, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.015) // JP page 17 omits number; sibling multi-hit value
      logSeason(sim, SEASONS['2.6'], `${hits} hits -> ~1.5% Max HP True DMG each (hits persist)`, cycle)
    },
  },
  '2.7': {
    id: 'moc_2_7', name: 'Troopship Mayhem',
    desc: 'At the start of each wave or Cycle, summons 2 Trotters. When defeated, the Trotters deal set True DMG once to all Elite+ enemies.',
    onWaveStart(sim, st) { st.troopersWave = ((st.troopersWave as number) ?? 0) + 1; sim.gainSp(2) },
    onCycleStart(sim, cycle, st) {
      // Trotter kill payoff (approx): 10% Max HP True DMG to elite/boss enemies per wave/cycle.
      const src = turbulenceSource(sim)
      if (src) {
        for (const e of sim.allies('enemy')) {
          if (e.dead || (e.rank !== 'elite' && e.rank !== 'boss')) continue
          sim.trueDamage(src, e, Math.round(e.maxHp * 0.10))
        }
      }
      logSeason(sim, SEASONS['2.7'], 'Trotter payoff approx: 10% Max HP True DMG to Elite/Boss', cycle)
    },
  },
  '3.0': {
    id: 'moc_3_0', name: 'Strife of Creation',
    desc: 'At the start of each Cycle, regenerates 20% Energy for all allies (can exceed Max Energy). Memosprites on field immediately take action again after their next action.',
    onCycleStart(sim, cycle) {
      for (const a of allyChars(sim)) sim.gainEnergyFlat(a, Math.round(a.maxEnergy * 0.20))
      logSeason(sim, SEASONS['3.0'], 'all allies +20% Energy', cycle)
    },
  },
  '3.1': {
    id: 'moc_3_1', name: 'Out of Home',
    desc: 'All allies Max HP +30%. When attacked: heal 5% Max HP and +1 hit. When consuming HP: heal 10% Max HP and +2 hits (once per attack, cap 20). At Cycle start each hit deals True DMG (~0.6% boss / ~1% elite Max HP) to a random enemy.',
    mods: [{ stat: 'hpPct', value: 0.30, side: ALLY }],
    onAllyHit(sim, target, st) {
      sim.heal(target, target.maxHp * 0.05, target)
      st.hits = Math.min(20, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.01, 0.006, 0.01) // JP page 20 commentary: ~0.6% boss / ~1% elite
      st.hits = 0
      logSeason(sim, SEASONS['3.1'], `${hits} hits -> ~0.6% boss / ~1% elite Max HP True DMG each`, cycle)
    },
  },
  '3.2': {
    id: 'moc_3_2', name: 'Breath of the Othershore',
    desc: 'All allies Skill Lv +3 and Memosprite Skill Lv +2. After Skill/Memosprite Skill use, 1 random attacked target gains 1 random Weakness it lacks. At Cycle start: True DMG to all enemies; targets with >3 Weaknesses take extra True DMG per excess Weakness.',
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st || (abilityType !== 'skill' && abilityType !== 'memo')) return
      if (!oncePerAction(sim, st)) return
      const enemies = sim.allies('enemy').filter(e => !e.dead)
      const t = enemies[Math.floor(sim.rng() * Math.max(1, enemies.length))]
      const all = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'] as const
      if (t) {
        const missing = all.filter(el => !(t.weaknesses ?? []).includes(el))
        const pick = missing[Math.floor(sim.rng() * Math.max(1, missing.length))]
        if (pick && !(t.weaknesses ?? []).includes(pick)) t.weaknesses = [...(t.weaknesses ?? []), pick]
      }
    },
    onCycleStart(sim, cycle, st) {
      const src = turbulenceSource(sim)
      if (src) {
        for (const e of sim.allies('enemy')) {
          if (e.dead) continue
          sim.trueDamage(src, e, Math.round(e.maxHp * 0.015)) // base instance ~1.5% Max HP (JP page 21 omits number)
          const over = Math.max(0, (e.weaknesses?.length ?? 0) - 3)
          for (let i = 0; i < over; i++) sim.trueDamage(src, e, Math.round(e.maxHp * 0.015))
        }
      }
      logSeason(sim, SEASONS['3.2'], `True DMG to all enemies (+1 per excess Weakness)`, cycle)
    },
  },
  '3.3': {
    id: 'moc_3_3', name: 'Lupine Moon-Devourer',
    desc: 'After the position-1 ally uses their Ultimate, they and their memosprite gain Memory Imprint (1 turn), DMG +40%, and add 2 Hits Per Action (max 10). At Cycle start each hit deals 1% Max HP True DMG to a random enemy.',
    onAllyAttack(sim, attacker, abilityType, _dmg, st) {
      if (!st || abilityType !== 'ult') return
      const first = allyChars(sim)[0]
      if (!first || first.id !== attacker.id) return
      if (!oncePerAction(sim, st)) return
      addBuff(sim, attacker, 'moc_lupine_imprint', 'Memory Imprint', [{ stat: 'dmgAll', value: 0.40 }], 1)
      st.hits = Math.min(10, st.hits + 2)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.01) // JP page 22 commentary: 1% boss Max HP per stack
      st.hits = 0
      logSeason(sim, SEASONS['3.3'], `${hits} hits -> 1% Max HP True DMG each`, cycle)
    },
  },
  '3.4': {
    id: 'moc_3_4', name: 'Gambler\'s Plight',
    desc: 'At wave/cycle start apply Memory Imprint (special Burn) to an Elite+ enemy until next cycle; holders take Fire DoT each turn. Ally Skill attacks on a marked enemy deal 220% ATK additional DMG to it and adjacent enemies.',
    onCycleStart(sim, cycle, st) {
      for (const e of sim.allies('enemy')) sim.removeBuff(e, 'moc_gambler_imprint')
      const pool = sim.allies('enemy').filter(e => !e.dead && (e.rank === 'elite' || e.rank === 'boss'))
      const t = pool[Math.floor(sim.rng() * Math.max(1, pool.length))]
      if (t) {
        addBuff(sim, t, 'moc_gambler_imprint', 'Memory Imprint', [{ stat: 'resRed:Fire', value: 0.20 }], 99, { debuff: true, stacks: 1 })
        sim.applyOrRefreshDot(t, { kind: 'Burn', elem: 'Fire', turns: 99, baseDmg: Math.round((sim.effAtk(turbulenceSource(sim) ?? t)) * 0.5), sourceUnit: t })
      }
      logSeason(sim, SEASONS['3.4'], `Memory Imprint (Burn) on ${t?.name ?? 'none'}`, cycle)
    },
    onAllyAttack(sim, attacker, abilityType, _dmg, st) {
      if (!st || abilityType !== 'skill') return
      if (!oncePerAction(sim, st)) return
      const marked = sim.allies('enemy').find(e => !e.dead && e.buffs.some(b => b.id === 'moc_gambler_imprint'))
      if (!marked) return
      const targets = sim.allies('enemy').filter(e => !e.dead && (e.id === marked.id || Math.abs(sim.allies('enemy').indexOf(e) - sim.allies('enemy').indexOf(marked)) === 1))
      for (const t of targets) sim.hit(attacker, t, { type: 'add', mult: 2.2, elem: attacker.elem ?? 'Physical', label: 'Memory Turbulence·Gambler' })
    },
  },
  '3.5': {
    id: 'moc_3_5', name: 'Pillar of Genesis',
    desc: 'After an ally Skill attack or a memosprite attack, add 1 Hit Per Action to Memory Turbulence (max 10). At Cycle start each hit deals ~1.5% Max HP True DMG to a random enemy.',
    onAllyAttack(sim, attacker, abilityType, _dmg, st) {
      if (!st) return
      const ok = abilityType === 'skill' || attacker.kind === 'summon'
      if (!ok) return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(10, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.015) // JP page 24: ~1.5% elite/boss
      st.hits = 0
      logSeason(sim, SEASONS['3.5'], `${hits} hits -> ~1.5% Max HP True DMG each`, cycle)
    },
  },
  '3.6': {
    id: 'moc_3_6', name: 'Category Mistake',
    desc: 'When an ally has any summons, that character and its summons gain 40% DMG Boost. At Cycle start Memory Turbulence deals True DMG to all enemies once +1 extra instance per ally summon (max 2).',
    mods: [{ stat: 'dmgAll', value: 0.40, side: ALLY }],
    onCycleStart(sim, cycle, st) {
      const summons = sim.allies('ally').filter(u => !u.dead && u.kind === 'summon').length
      const inst = 1 + Math.min(2, summons)
      const src = turbulenceSource(sim)
      if (src) {
        for (const e of sim.allies('enemy')) {
          if (e.dead) continue
          for (let i = 0; i < inst; i++) sim.trueDamage(src, e, Math.round(e.maxHp * 0.015)) // approx per instance
        }
      }
      void st
      logSeason(sim, SEASONS['3.6'], `${inst} True DMG instances to all enemies (approx 1.5% each)`, cycle)
    },
  },
  '3.7': {
    id: 'moc_3_7', name: 'Monkey Business',
    desc: 'When an ally attacks an Elite/Boss with matching Weakness, add 1 hit; breaking an Elite/Boss Weakness adds 1 more (max 10). At Cycle start each hit deals 1.5% Max HP True DMG to a random enemy.',
    onAllyAttack(sim, attacker, abilityType, _dmg, st) {
      if (!st) return
      if (!oncePerAction(sim, st)) return
      const el = attacker.elem
      const hitWeak = sim.allies('enemy').some(e => !e.dead && (e.rank === 'elite' || e.rank === 'boss') && (e.weaknesses ?? []).includes(el))
      if (hitWeak) st.hits = Math.min(10, st.hits + 1)
      if (abilityType === 'break') st.hits = Math.min(10, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.015) // JP page 26: 1.5% elite/boss
      st.hits = 0
      logSeason(sim, SEASONS['3.7'], `${hits} hits -> 1.5% Max HP True DMG each`, cycle)
    },
  },
  '3.8': {
    id: 'moc_3_8', name: 'Breached Nest',
    desc: 'At the start of each wave, recovers 4 Skill Points. When an ally uses a Skill or consumes SP, add 1 hit to Memory Turbulence (cap 15). At Cycle start each hit deals 1.5% Max HP True DMG to a random enemy.',
    onBattleStart(sim) { sim.gainSp(4) },
    onWaveStart(sim) { sim.gainSp(4) },
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st) return
      if (abilityType !== 'skill' && !sim.spentSpThisAction()) return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(15, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.015) // JP page 27: 1.5% elite/boss
      st.hits = 0
      logSeason(sim, SEASONS['3.8'], `${hits} hits -> 1.5% Max HP True DMG each`, cycle)
    },
  },
  '4.0': {
    id: 'moc_4_0', name: 'Cyber Mystery',
    desc: 'At the start of each wave or Cycle, gains 5 Punchline; Charge accumulates (cap 50). At Cycle start deals 0.4% Max HP True DMG per Charge to all enemies.',
    onBattleStart(sim, st) { st.charge = Math.min(50, st.charge + 5); sim.gainPunchline(5, 'season') },
    onWaveStart(sim, st) { st.charge = Math.min(50, st.charge + 5); sim.gainPunchline(5, 'season') },
    onCycleStart(sim, cycle, st) {
      st.charge = Math.min(50, st.charge + 5)
      sim.gainPunchline(5, 'season')
      const charge = st.charge
      turbulenceAllHits(sim, charge, 0.004)
      st.charge = 0
      logSeason(sim, SEASONS['4.0'], `${charge} Charge -> 0.4% Max HP True DMG per Charge to all enemies`, cycle)
    },
  },
  '4.1': {
    id: 'moc_4_1', name: 'Grand Finale',
    desc: 'After an ally attack, they gain 1 Punchline and add 1 Charge to Memory Turbulence (cap 20). At Cycle start deals 0.7% Max HP True DMG per Charge to all enemies.',
    onAllyAttack(sim, _attacker, _type, _dmg, st) {
      if (!st) return
      if (!oncePerAction(sim, st)) return
      st.charge = Math.min(20, st.charge + 1)
      sim.gainPunchline(1, 'season')
    },
    onCycleStart(sim, cycle, st) {
      const charge = st.charge
      turbulenceAllHits(sim, charge, 0.007)
      st.charge = 0
      logSeason(sim, SEASONS['4.1'], `${charge} Charge -> 0.7% Max HP True DMG per Charge to all enemies`, cycle)
    },
  },
  '4.2': {
    id: 'moc_4_2', name: 'Duty Action',
    desc: 'Increases CRIT DMG dealt by ally targets when they use their Ultimate by 50%. After using an Ultimate, adds 2 hits (cap 20). At Cycle start each hit deals 1.25% Max HP True DMG to a random enemy.',
    mods: [{ stat: 'critDmg:ult', value: 0.5, side: ALLY }],
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st || abilityType !== 'ult') return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(20, st.hits + 2)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.0125)
      st.hits = 0
      logSeason(sim, SEASONS['4.2'], `${hits} hits -> 1.25% Max HP True DMG each`, cycle)
    },
  },
  '4.3': {
    id: 'moc_4_3', name: 'Academy Ghost Story',
    desc: 'Increases Ultimate and Follow-Up ATK DMG dealt by ally targets by 50%. After an Ult or Follow-Up ATK, adds 1 hit (cap 15). At Cycle start each hit deals 1.25% Max HP True DMG to a random enemy.',
    mods: [{ stat: 'boost:ult', value: 0.5, side: ALLY }, { stat: 'boost:fua', value: 0.5, side: ALLY }],
    onAllyAttack(sim, _attacker, abilityType, _dmg, st) {
      if (!st) return
      if (abilityType !== 'ult' && abilityType !== 'fua') return
      if (!oncePerAction(sim, st)) return
      st.hits = Math.min(15, st.hits + 1)
    },
    onCycleStart(sim, cycle, st) {
      const hits = st.hits
      turbulenceRandomHits(sim, hits, 0.0125)
      st.hits = 0
      logSeason(sim, SEASONS['4.3'], `${hits} hits -> 1.25% Max HP True DMG each`, cycle)
    },
  },
  '4.4': {
    id: 'moc_4_4', name: 'Stormcleanse',
    desc: 'At the beginning of each Cycle, randomly causes an ally target following the Path of The Hunt or the Path of Erudition to take action immediately, and increases their DMG dealt by 80% for 1 turn(s).',
    onCycleStart(sim, cycle) {
      const eligible = allyChars(sim).filter(a => ['Hunt', 'Erudition'].includes(pathOf(a)))
      if (!eligible.length) { logSeason(sim, SEASONS['4.4'], 'no Hunt/Erudition ally', cycle); return }
      const t = eligible[Math.floor(sim.rng() * eligible.length)]!
      addBuff(sim, t, 'moc_stormcleanse', 'Stormcleanse', [{ stat: 'dmgAll', value: 0.80 }], 1)
      sim.advance(t, 1.0)
      logSeason(sim, SEASONS['4.4'], `${t.name}: immediate action, DMG +80% (1 turn)`, cycle)
    },
  },
  '4.5': {
    id: 'moc_4_5', name: 'Crossing the Afterlife',
    desc: 'The character in position 1 of the ally lineup gains the Elation Skill "Euphoric Maelstrom," dealing 100% Elation DMG of the character\'s Type to all enemies. At the start of each cycle, Aha immediately gains 1 extra turn, taking into account a fixed 20 Punchlines. This turn does not consume Punchlines.',
  },
  '4.6': {
    id: 'moc_4_6', name: 'Survival of the Fittest',
    desc: 'When an ally target uses their Ultimate, they gain 5 Punchlines. At the start of each Cycle, Aha immediately gains 1 extra turn with a fixed 20 Punchlines taken into account. This turn does not consume Punchlines.',
  },
  '4.7': {
    id: 'moc_4_7', name: 'Echo of Darkness',
    desc: 'Basic ATK DMG dealt by all ally targets increases by 50%. After an ally character uses Basic ATK, adds 1 Hit(s) Per Action to "Memory Turbulence," up to 15 hit(s). At the start of each Cycle, each hit of "Memory Turbulence" deals 1 instance of True DMG to one random enemy target.',
    mods: [{ stat: 'boost:basic', value: 0.5, side: ALLY }],
  },
  '4.8': {
    id: 'moc_4_8', name: 'Lotus of Afterlife',
    desc: 'When an enemy target is Weakness Broken, adds 1 Hit Per Action to "Memory Turbulence." If the target is an Elite enemy or higher, additionally adds 1 hit(s), up to a max of 15 hit(s). At the start of every Cycle, every hit of "Memory Turbulence" deals 1 instance of a set amount of DMG to a random enemy target.',
  },
  '100': {
    id: 'moc_100', name: 'The Last Vestiges of Towering Citadel',
    desc: 'Permanent Memory of Chaos.',
  },
  '900': {
    id: 'moc_900', name: 'The Voyage of Navis Astrigera',
    desc: 'Permanent Memory of Chaos.',
  },
}

export function seasonFor(_mode: EndgameMode, version: string): SeasonDef | undefined {
  return SEASONS[version]
}

export const SEASON_MODS = (version: string): ManualMod[] => SEASONS[version]?.mods ?? []
export const ALL_SEASONS = SEASONS
