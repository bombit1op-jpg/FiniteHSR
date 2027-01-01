import type { Unit } from '../entities/Unit'
import { cycleIndexOf as timelineCycleIndexOf, totalBudget as timelineTotalBudget, cycleStartAv } from '../timeline/Timeline'
import type { BattleIO } from './contracts'
import type { BattleFlowHost } from './Capabilities'
import { BASE_TECHNIQUE_POINTS, resolvePreCombat, type PreCombatInput } from './PreCombat'
import { isElation } from '../elation'

/** Battle flow: the battle-start phase (AV seeding, full-HP sync, kit/cone/relic onStart, Techniques,
 *  wave-1 hooks) and the run loop that picks the next actor off the ActionQueue until the fight ends.
 *  Simulator owns the state it mutates (roster, wave/cycle, endReason, queue); this class drives it. */
export class BattleEngine {
  constructor(private s: BattleFlowHost) {}

  initBattle(): void {
    this.s.state.beginBattleStart()
    this.s.logger.emit({ type: 'BATTLE_START', payload: { seed: this.s.cfg.seed, cycles: this.s.cfg.cycles, waveCount: this.s.waveCount, techniques: this.s.cfg.techniques ?? [], units: this.s.units().map(u => ({ id: u.id, name: u.name, side: u.side, kind: u.kind, hp: u.hp, maxHp: u.maxHp, spd: Math.round(u.base.spd * 10) / 10, elem: u.elem, kitId: u.kitId })) } })
    for (const u of this.s.roster) u.av = this.s.baseAv(u)
    for (const u of this.s.roster) {
      if (u.side !== 'enemy' || u.dead) continue
      this.s.mechanics.onBattleStart(u)
    }
    // units start a battle at full HP — eff() recomputes maxHp from HP% buffs
    // (traces/gear), so sync hp to the effective max or HP-gated kits read a stale
    // low ratio at start (e.g. Castorice A2 SPD gate). startHp (< 1) is the explicit
    // wounded-start knob (Arlan A6 Repel fixture) and overrides the full-HP sync.
    for (const u of this.s.roster) if (!u.dead) u.hp = Math.max(1, Math.round(u.maxHp * (u.startHp ?? 1)))
    this.s.mechanics.resetPools()
    this.s.events.fireStartHooks()
    for (const u of this.s.roster) {
      if (u.side === 'ally' && u.kind === 'char' && !u.dead && isElation(this.s.kitApi, u)) this.s.addCb(u, 20)
    }
    this.applyTechniques()
    this.s.fireSeasonBattleStart()
    // wave 1 starts at battle start: fire wave-start hooks (wave energy, Great Fortune 3t, Summer wave-SP)
    this.s.fireWaveStart()
    this.s.fireSeasonWave()
    this.s.logger.emit({ type: 'WAVE_START', payload: { wave: this.s.wave, waveCount: this.s.waveCount, enemies: this.s.currentWaveEnemies().map(e => e.name), enemyIds: this.s.currentWaveEnemies().map(e => e.id) } })
    // Aha's SPD follows the team's living Elation chars: sync before the first action is scheduled,
    // not after the first time advance (that used base 80 SPD for the opening AV window).
    if (this.s.aha && !this.s.aha.dead) this.s.ahaSync(this.s.aha)
    // the first cycle opens here; without this the CYCLE_START/CYCLE_END pair is unbalanced.
    // onCycleStart has zero implementations today, so firing the hook is provably a no-op.
    this.s.fireCycle('start', this.s.cycle)
    this.s.fireSeasonCycle(this.s.cycle)
    this.s.logger.emit({ type: 'CYCLE_START', payload: { cycle: this.s.cycle, time: this.s.avElapsed } })
    this.s.state.endBattleStart()
    // Pre-combat techniques can queue an immediate fixed-Punchline Aha Instant (Aeon ★ Aha).
    if (this.s.ahaExtraQueue.length) this.s.turns.drainAhaExtras()
  }

  /** apply the activated pre-fight Techniques (§84.6.1): the ordered config list is resolved
   *  into used-vs-surviving activations (attack/zone exclusivity, repeat cap, switch-cancel),
   *  the plan is attached to `sim.preCombat` BEFORE any apply so counters see every use, then
   *  only surviving activations apply. Battle-start effects stay inside the `inBattleStart`
   *  window, so their debuffs do not feed ability-enclosed hooks (Acheron #18). */
  private applyTechniques(): void {
    const enabled = this.s.cfg.techniques ?? []
    const onField = new Set(this.s.roster
      .filter(x => x.side === 'ally' && x.kind === 'char' && !x.dead && !!x.kitId)
      .map(x => x.kitId!))
    const maxPointsBonus = [...onField].reduce((sum, kitId) => sum + (this.s.kits.get(kitId)?.technique?.maxPointsBonus ?? 0), 0)
    const maxPoints = BASE_TECHNIQUE_POINTS + maxPointsBonus
    const hasEnemies = this.s.currentWaveEnemies().length > 0
    const inputs: PreCombatInput[] = []
    for (const kitId of enabled) {
      if (!onField.has(kitId)) continue
      const t = this.s.kits.get(kitId)?.technique
      if (!t) continue
      inputs.push({
        kitId, name: t.name, kind: t.kind, zone: t.zone, switchSensitive: t.switchSensitive,
        maxUses: t.maxUses, cost: hasEnemies ? (t.cost ?? 1) : 0,
      })
    }
    const plan = resolvePreCombat(inputs, maxPoints)
    this.s.preCombat = plan
    for (const a of plan.activations) {
      const u = this.s.roster.find(x => x.side === 'ally' && x.kind === 'char' && !x.dead && x.kitId === a.kitId)!
      const t = this.s.kits.get(a.kitId)!.technique!
      if (!a.survives) {
        const why = a.cancelledBy === 'attack-conflict' ? 'only one combat Technique per battle'
          : a.cancelledBy === 'zone-replaced' ? `Zone replaced by "${a.replacedBy}"`
          : a.cancelledBy === 'switch-cancelled' ? `cancelled by switching to ${a.replacedBy}`
          : a.cancelledBy === 'technique-points' ? 'not enough Technique Points'
          : `repeat-use cap (${a.maxUses ?? 1}) reached`
        this.s.log(`${u.name}: Technique "${t.name}" skipped — ${why}`)
        continue
      }
      this.s.log(`${u.name} Technique: ${t.name}`)
      this.s.logger.emit({ type: 'TECHNIQUE_APPLIED', source: u.name, sourceId: u.id, payload: { technique: t.name, kind: t.kind ?? 'buff', kitId: a.kitId } })
      if (t.defeatNormalOnUse && this.s.waveCount === 1) {
        const live = this.s.currentWaveEnemies()
        if (live.length && live.every(e => e.rank === 'mob')) {
          for (const e of live) if (!e.dead) this.s.kill(u, e)
          this.s.log(`${u.name} Technique "${t.name}": normal enemies instantly defeated without entering combat`)
          continue
        }
      }
      // The Technique caster is the acting unit for ally-target hooks (Cerydra Merit,
      // DHPT Bondmate) even though no turn is running yet. Keep `currentActor` untouched
      // so technique event-source attribution stays byte-identical.
      this.s.techniqueCaster = u
      try {
        t.apply(this.s.kitApi, u, this.s.rt(u))
      } finally {
        this.s.techniqueCaster = undefined
      }
    }
  }

  /** transition to the next wave: end-of-wave hooks, MoC AV reset to initial, awaken the new wave's enemies, cycle reset */
  advanceWave(autoUlt = true): void {
    this.s.logger.emit({ type: 'WAVE_END', payload: { wave: this.s.wave } })
    this.s.fireWaveEnd()
    // §61: the wave that just ended is despawned before the next spawns (explicit transition event)
    const leaving = this.s.roster.filter(u => u.side === 'enemy' && (u.wave ?? 1) === this.s.wave)
    this.s.logger.emit({ type: 'ENEMY_DESPAWN', payload: { wave: this.s.wave, enemies: leaving.map(u => u.name), enemyIds: leaving.map(u => u.id) } })
    this.s.state.enterWave()
    // MoC: a new wave re-enters at the units' own base AV (as at battle start, minus battle-start
    // effects) and the DISPLAY clock rewinds to the current cycle start (0 / 150 / 250 ...). The
    // cumulative `totalAv` keeps running for duration and DMG/AV, and the cycle counter continues.
    this.s.state.resetWaveClock(cycleStartAv(this.s.cycle))
    for (const u of this.s.roster) {
      if (u.dead) continue
      // Khaslana's extra-turn countdown AV is explicitly NOT reset at wave start (140803 note).
      if (u.kind === 'transformed') continue
      u.av = this.s.baseAv(u)
    }
    for (const u of this.s.roster) {
      if (u.side !== 'enemy' || (u.wave ?? 1) !== this.s.wave || !u.dead) continue
      u.dead = undefined
      u.hp = u.maxHp
      u.buffs = []
      u.dots = []
      u.elationDebt = 0
      u.broken = false
      this.s.refillToughness(u) // full multi-layer stack + exo bars back (wave respawn = fresh enemy)
      this.s.mechanics.resetDefense(u) // §58 defense is per-spawn: shield accrual must not survive a respawn
      u.av = this.s.baseAv(u)
    }
    this.s.mechanics.resetPools()
    // §61: the arriving wave is spawned after cleanup; a boss in it gets an explicit reset marker
    const arriving = this.s.roster.filter(u => u.side === 'enemy' && (u.wave ?? 1) === this.s.wave)
    this.s.logger.emit({ type: 'ENEMY_SPAWN', payload: { wave: this.s.wave, enemies: arriving.map(u => u.name), enemyIds: arriving.map(u => u.id) } })
    const bosses = arriving.filter(u => u.rank === 'boss')
    if (bosses.length) this.s.logger.emit({ type: 'BOSS_RESET', payload: { wave: this.s.wave, enemies: bosses.map(u => u.name), enemyIds: bosses.map(u => u.id) } })
    this.s.log(`=== WAVE ${this.s.wave} ===`)
    this.s.activeTerritory?.onWaveStart?.()
    this.s.fireWaveStart()
    this.s.fireSeasonWave()
    this.s.logger.emit({ type: 'WAVE_START', payload: { wave: this.s.wave, waveCount: this.s.waveCount, enemies: this.s.currentWaveEnemies().map(e => e.name), enemyIds: this.s.currentWaveEnemies().map(e => e.id) } })
    // A new wave opens at its 0-AV mark with an Ultimate window, exactly like battle start.
    if (autoUlt) this.s.turns.autoOutOfTurnUlts(this.s.roster.filter(u => !u.dead), true)
  }

  start(): void {
    this.initBattle()
    // Battle-start Ult window: a character entering the fight at full Energy casts before the
    // first scheduled action (user-facing auto behavior).
    this.s.turns.autoOutOfTurnUlts(this.s.roster.filter(u => !u.dead), true)
    this.s.loop()
  }

  /** manual step-by-step run: same windows as auto, with IO decisions at every point */
  async startInteractive(io: BattleIO): Promise<void> {
    this.initBattle()
    this.s.io = io
    try {
      await this.s.outOfTurnUlts(this.s.roster.filter(u => !u.dead), undefined, true)
      await this.loopI()
    } finally {
      this.s.io = undefined
    }
  }

  private totalBudget(): number { return timelineTotalBudget(this.s.cfg.cycles) }

  /** end-of-run checks + wave transition, shared by loop() and loopI(). One copy on purpose: loopI used
   *  to test "any enemy alive in the roster", so on multi-wave setups interactive mode declared a win
   *  after wave 1 and never emitted WAVE_END/WAVE_START for wave 2. */
  private prologueCheck(guard: number): 'ok' | 'win' | 'lose' | 'timeout' | 'guard' {
    if (guard > 200000) { this.stop('guard', 'FORCE STOP'); return 'guard' }
    const alive = this.s.roster.filter(u => !u.dead)
    if (!alive.some(u => u.side === 'ally' && u.kind === 'char')) { this.stop('lose', '=== TEAM WIPED ==='); return 'lose' }
    if (this.s.forcedDefeat) { this.stop('lose', `=== ${this.s.forcedDefeat} ===`); return 'lose' }
    if (!this.s.currentWaveEnemies().length) {
      if (this.s.wave >= this.s.waveCount) { this.stop('win', '=== ALL ENEMIES DEFEATED ==='); return 'win' }
      this.advanceWave()
    }
    if (this.s.totalAv >= this.totalBudget()) { this.stop('timeout', '=== CYCLES EXPIRED ==='); return 'timeout' }
    return 'ok'
  }

  /** one place where a run ends, so BATTLE_END carries the full final tally (§29/§38) */
  private stop(reason: 'win' | 'lose' | 'timeout' | 'guard', line: string): void {
    this.s.log(line)
    this.s.state.finish(reason)
    // §61: an encounter that declares victory/defeat conditions resolves them as explicit events.
    // Plain setups declare neither, so no event fires and their traces stay unchanged (golden-safe).
    const rules = this.s.rules
    if (rules && (rules.victoryCondition || rules.defeatCondition)) {
      const victory = reason === 'win'
      if (victory && rules.victoryCondition) {
        this.s.logger.emit({ type: 'OBJECTIVE_COMPLETE', payload: { objective: rules.victoryCondition, mode: rules.mode, stageId: rules.stageId, wave: this.s.wave } })
      }
      this.s.logger.emit({ type: victory ? 'ENCOUNTER_VICTORY' : 'ENCOUNTER_DEFEAT', payload: { mode: rules.mode, stageId: rules.stageId, result: reason, wave: this.s.wave, cycle: this.s.cycle } })
    }
    const dead = this.s.units().filter(u => u.dead).map(u => u.name)
    this.s.logger.emit({
      type: 'BATTLE_END',
      payload: {
        result: reason, time: this.s.avElapsed, wave: this.s.wave, cycle: this.s.cycle,
        turns: this.s.actionContext.turn, sp: this.s.sp(), punchline: this.s.punchline,
        rolls: this.s.rollCount, dead,
        totalDamage: Math.round([...this.s.ownerDamage.values()].reduce((a, b) => a + b, 0)),
      },
    })
    // Release the shared DamageCalculator consumer: it holds a strong ref to this logger (and thus
    // every event), and nothing else ever detaches it. Without this, a multi-battle driver
    // (verification, sweeps) accumulates one logger per battle until the heap dies.
    this.s.logger.dispose()
  }

  /** Shared timeline step: drain any queued enemy actions at the current AV. */
  private drainEnemyQueues(): boolean {
    if (this.s.enemyImmediateQueue.length) { this.s.turns.drainEnemyImmediateTurns(); return true }
    if (this.s.enemyExtraQueue.length) { this.s.turns.drainEnemyExtraTurns(); return true }
    return false
  }

  /** Shared timeline step: sync Aha, pick next actor, advance AV/clock, open the cycle. */
  private advanceToNext(alive: Unit[]): { next: Unit; delta: number } {
    // Aha takes action on his own timeline; his SPD follows the team's Elation chars in real time.
    // Sync BEFORE choosing/advancing the next slot so a SPD change applies to the interval ahead.
    if (this.s.aha && !this.s.aha.dead) this.s.ahaSync(this.s.aha)
    const next = this.s.queue.next(alive)!
    const delta = this.s.queue.advanceTime(alive, next)
    this.s.state.advanceClock(delta)
    this.syncCycle()
    return { next, delta }
  }

  private emitScheduled(next: Unit, delta: number, av: number): void {
    this.s.logger.emit({ type: 'ACTION_SCHEDULED', target: next.name, targetId: next.id, payload: { kind: next.kind, side: next.side, av, time: this.s.avElapsed, waited: Number(delta.toFixed(3)) } })
  }

  /** An out-of-turn Ultimate may advance another unit to 0 AV. Re-check the order so that unit
   *  acts before the previously scheduled `next` instead of being skipped this tick. */
  private orderChangedAfterUlt(next: Unit): boolean {
    const afterUlt = this.s.queue.next(this.s.roster.filter(u => !u.dead))
    return !!afterUlt && afterUlt.id !== next.id
  }

  loop(): void {
    let guard = 0
    for (;;) {
      const why = this.prologueCheck(++guard)
      if (why !== 'ok') break
      if (this.drainEnemyQueues()) continue
      const alive = this.s.roster.filter(u => !u.dead)
      const { next, delta } = this.advanceToNext(alive)
      next.av = 0
      // Auto-Battle: ready Ultimates fire when someone's turn starts, never at 0 AV.
      if (delta > 0) this.s.turns.autoOutOfTurnUlts(alive)
      if (this.drainEnemyQueues()) continue
      if (this.orderChangedAfterUlt(next)) continue
      this.emitScheduled(next, delta, 0)
      this.s.takeTurn(next)
      // energy gained during the action: fire at the same AV, not at the next turn.
      this.s.turns.autoOutOfTurnUlts(alive)
    }
  }

  /** Manual-mode prologue: same end checks as auto; wave-start ults go through manual IO. */
  private async prologueCheckI(guard: number): Promise<'ok' | 'win' | 'lose' | 'timeout' | 'guard'> {
    if (guard > 200000) { this.stop('guard', 'FORCE STOP'); return 'guard' }
    const alive = this.s.roster.filter(u => !u.dead)
    if (!alive.some(u => u.side === 'ally' && u.kind === 'char')) { this.stop('lose', '=== TEAM WIPED ==='); return 'lose' }
    if (this.s.forcedDefeat) { this.stop('lose', `=== ${this.s.forcedDefeat} ===`); return 'lose' }
    if (!this.s.currentWaveEnemies().length) {
      if (this.s.wave >= this.s.waveCount) { this.stop('win', '=== ALL ENEMIES DEFEATED ==='); return 'win' }
      this.advanceWave(false)
      await this.s.outOfTurnUlts(this.s.roster.filter(u => !u.dead), undefined, true)
    }
    if (this.s.totalAv >= this.totalBudget()) { this.stop('timeout', '=== CYCLES EXPIRED ==='); return 'timeout' }
    return 'ok'
  }

  /** manual-mode twin of loop(): identical timeline steps/windows, with IO decisions. */
  private async loopI(): Promise<void> {
    let guard = 0
    for (;;) {
      const why = await this.prologueCheckI(++guard)
      if (why !== 'ok') break
      if (this.drainEnemyQueues()) continue
      const alive = this.s.roster.filter(u => !u.dead)
      const { next, delta } = this.advanceToNext(alive)
      const waitedAv = Number(next.av.toFixed(3))
      next.av = 0
      if (delta > 0) await this.s.outOfTurnUlts(alive, next)
      if (this.drainEnemyQueues()) continue
      if (this.orderChangedAfterUlt(next)) continue
      this.emitScheduled(next, delta, waitedAv)
      await this.s.takeTurnI(next)
      const postAlive = this.s.roster.filter(u => !u.dead)
      await this.s.outOfTurnUlts(postAlive, this.s.queue.next(postAlive) ?? next)
    }
  }

  /** cycle boundary: MoC first cycle 150 AV, subsequent 100 AV (per wave). Shared by both loops so
   *  interactive mode emits the same CYCLE_END/CYCLE_START pair the auto loop does. */
  private syncCycle(): void {
    const cyc = timelineCycleIndexOf(this.s.avElapsed)
    if (cyc <= this.s.cycle) return
    this.s.logger.emit({ type: 'CYCLE_END', payload: { cycle: this.s.cycle, time: this.s.avElapsed } })
    this.s.fireCycle('end', this.s.cycle)
    this.s.state.enterCycle(cyc)
    this.s.log(`=== CYCLE ${this.s.cycle} ===`)
    this.s.fireCycle('start', this.s.cycle)
    this.s.fireSeasonCycle(this.s.cycle)
    this.s.logger.emit({ type: 'CYCLE_START', payload: { cycle: this.s.cycle, time: this.s.avElapsed } })
  }
}
