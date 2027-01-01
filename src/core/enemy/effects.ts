import type { Unit } from '../entities/Unit'
import type { SimApi } from '../kit'
import type { EnemyAbilityDefinition, EnemyEffect } from './ability'
import { eff, isDebuff } from '../combat/StatResolver'
import { applyAlienDream } from '../effects/AlienDream'
import { enemyAtLevel } from './level'
import { DOT_ELEM, ENEMY_BARRIER_BUFF_ID, ENEMY_LOCK, hitOpts, recipients, rollsResist } from './abilityShared'

export interface EnemyEffectContext {
  sim: SimApi
  actor: Unit
  ability: EnemyAbilityDefinition
  targets: Unit[]
  hpBefore: Map<string, number>
  execute: (sim: SimApi, actor: Unit, ability: EnemyAbilityDefinition, targets: Unit[]) => void
}

type EffectOf<K extends EnemyEffect['op']> = Extract<EnemyEffect, { op: K }>
type Handler<K extends EnemyEffect['op']> = (ctx: EnemyEffectContext, e: EffectOf<K>) => void

/** One handler per declared ability-effect op; `executeEnemyAbility` is only the loop/context
 *  owner and dispatches through this registry. */
export const ENEMY_EFFECT_HANDLERS: { [K in EnemyEffect['op']]: Handler<K> } = {
  attack: ({ sim, actor, ability, targets }, e) => {
    const t = targets[0]
    if (!t) return
    const hasCond = !!(e.bonusIfDot || e.bonusIfSelfBuff)
    const dotOk = !e.bonusIfDot || t.dots.some(d => d.kind === e.bonusIfDot)
    const selfOk = !e.bonusIfSelfBuff || sim.hasBuff(actor, e.bonusIfSelfBuff)
    const bonus = hasCond && dotOk && selfOk ? (e.bonusMult ?? 0) : 0
    for (let i = 0; i < (e.hits ?? 1); i++) sim.hit(actor, t, hitOpts(e.mult + bonus, ability, e.type, e.elem, e.defIgnore))
  },
  blast: ({ sim, actor, ability, targets }, e) => {
    const t = targets[0]
    if (!t) return
    sim.hitBlast(actor, t, hitOpts(e.mult, ability, e.type, e.elem), hitOpts(e.adjMult, ability, e.type, e.elem))
  },
  aoe: ({ sim, actor, ability }, e) => {
    sim.hitAoe(actor, hitOpts(e.mult, ability, e.type, e.elem, e.defIgnore))
  },
  sweep: ({ sim, actor, ability, targets }, e) => {
    for (const t of targets) {
      if (t.dead) continue
      sim.hit(actor, t, hitOpts(e.mult, ability, e.type, e.elem))
    }
  },
  distribute: ({ sim, actor, ability }, e) => {
    const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
    if (!pool.length) return
    const total = typeof e.mult === 'function' ? e.mult(sim, actor) : e.mult
    const per = total / pool.length
    for (const t of pool) if (!t.dead) sim.hit(actor, t, hitOpts(per, ability, e.type, e.elem))
  },
  bounce: ({ sim, actor, ability }, e) => {
    let hits = e.hitsFromBuff
      ? (actor.buffs.find(b => b.id === e.hitsFromBuff)?.stacks ?? 0)
      : e.hits
    if (e.hitsWhenNoBuff) {
      const b = actor.buffs.find(x => x.id === e.hitsWhenNoBuff!.id)
      if (!b || (b.stacks ?? 0) <= 0) hits = e.hitsWhenNoBuff.hits
    }
    const needsManual = !!(e.priorityEachTarget || e.repeatBonusMult || e.lockTarget)
    const hitCounts = new Map<string, number>()
    const locked = e.lockTarget ? (() => {
      const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
      return pool.length ? pool[sim.rngInt(pool.length)]! : undefined
    })() : undefined
    const pickTarget = (): Unit | undefined => {
      if (locked) return locked.dead ? undefined : locked
      const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
      if (!pool.length) return undefined
      if (e.priorityEachTarget) {
        // first pass: one hit per target (stable pool order), then random
        const unseen = pool.find(t => (hitCounts.get(t.id) ?? 0) === 0)
        if (unseen) return unseen
      }
      return pool[sim.rngInt(pool.length)]!
    }
    const hitMult = (t: Unit): number => {
      const n = hitCounts.get(t.id) ?? 0
      return e.mult * (1 + n * (e.repeatBonusMult ?? 0))
    }

    if (e.dot) {
      const applyDot = (t: Unit): void => {
        const dot = e.dot!
        if (rollsResist(sim, actor, t, dot.chance ?? 1, dot.kind)) return
        const baseDmg = Math.max(0, Math.floor(sim.effAtk(actor) * (dot.mult ?? 0) + t.maxHp * (dot.fromMaxHp ?? 0)))
        sim.applyOrRefreshDot(t, {
          kind: dot.kind, elem: DOT_ELEM[dot.kind], turns: dot.turns ?? 2, baseDmg,
          stacks: dot.stacks ?? 1, sourceUnit: actor,
          ...(dot.stackAdd !== undefined ? { stackAdd: dot.stackAdd, stackCap: dot.stackCap ?? 5 } : {}),
        })
      }
      let lastHitTarget: Unit | undefined
      for (let i = 0; i < hits; i++) {
        const t = (needsManual || e.dotOnce) ? pickTarget() : (() => {
          const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
          if (!pool.length) return undefined
          return pool[sim.rngInt(pool.length)]!
        })()
        if (!t) break
        sim.hit(actor, t, hitOpts(hitMult(t), ability, e.type, e.elem))
        hitCounts.set(t.id, (hitCounts.get(t.id) ?? 0) + 1)
        lastHitTarget = t
        if (t.dead) continue
        if (!e.dotOnce) applyDot(t)
      }
      if (e.dotOnce && lastHitTarget && !lastHitTarget.dead) applyDot(lastHitTarget)
    } else if (hits > 0) {
      if (!needsManual) {
        sim.hitRandom(actor, hits, hitOpts(e.mult, ability, e.type, e.elem))
      } else {
        for (let i = 0; i < hits; i++) {
          const t = pickTarget()
          if (!t) break
          sim.hit(actor, t, hitOpts(hitMult(t), ability, e.type, e.elem))
          hitCounts.set(t.id, (hitCounts.get(t.id) ?? 0) + 1)
        }
      }
    }
  },
  atrophy: ({ sim, actor, ability, targets }, e) => {
    if (e.ifBuff && !sim.hasBuff(actor, e.ifBuff)) return
    const pool = sim.livingEnemiesOf(actor).filter(t => !t.dead)
    let victims: Unit[]
    if (e.to === 'all') victims = pool
    else if (e.to === 'random') {
      const remaining = [...pool]
      victims = []
      const picks = Math.min(e.hits ?? 1, remaining.length)
      for (let i = 0; i < picks; i++) {
        const picked = remaining.splice(sim.rngInt(remaining.length), 1)[0]
        if (picked) victims.push(picked)
      }
    } else if (e.to === 'targets' && ability.targetRule === 'blast') {
      // Blast resolves [primary] via TargetResolver; adjacency follows the same roster list as hitBlast.
      const primary = targets[0]
      const idx = primary ? pool.indexOf(primary) : -1
      victims = idx >= 0 ? pool.filter((_, i) => Math.abs(i - idx) <= 1) : (primary && !primary.dead ? [primary] : [])
    } else victims = targets.filter(t => !t.dead)
    for (const t of victims) {
      if (t.dead) continue
      if (e.hpAbove !== undefined && t.hp <= t.maxHp * e.hpAbove) {
        if (e.fallbackMult !== undefined) {
          const share = e.fallbackShareAll
            ? sim.livingEnemiesOf(actor).filter(x => !x.dead).length
            : 1
          sim.hit(actor, t, hitOpts(e.fallbackMult / Math.max(1, share), ability, 'basic', e.elem))
        }
        continue
      }
      const raw = Math.max(0, Math.floor(sim.effAtk(actor) * (e.mult ?? 0) + t.maxHp * (e.fromMaxHp ?? 0)))
      const amount = e.nonFatal ? Math.min(raw, Math.max(0, t.hp - 1)) : raw
      sim.atrophyDamage(actor, t, amount, { elem: e.elem, label: e.label ?? ability.name })
    }
  },
  corrosion: ({ sim, actor, ability, targets, hpBefore }, e) => {
    const pool = e.to === 'all' ? sim.livingEnemiesOf(actor) : targets
    for (const t of pool) {
      if (t.dead) continue
      const before = hpBefore.get(t.id) ?? t.hp
      const loss = Math.max(0, before - t.hp)
      if (loss <= 0) continue
      if (rollsResist(sim, actor, t, e.chance ?? 1)) continue
      sim.applyCorrosion(actor, t, Math.floor(loss * e.hpRatio), ability.id, ability.name)
      hpBefore.delete(t.id)
    }
  },
  delay: ({ sim, targets }, e) => {
    for (const t of targets) sim.delay(t, e.pct)
  },
  advanceSelf: ({ sim, actor }, e) => {
    sim.advance(actor, e.pct)
  },
  advance: ({ sim, actor, targets }, e) => {
    for (const t of e.to === 'targets' ? targets : sim.allies(actor.side).filter(u => !u.dead && (e.to !== 'alliesOther' || u.id !== actor.id))) sim.advance(t, e.pct)
  },
  extraAction: ({ sim, actor, targets }, e) => {
    for (const t of recipients(sim, actor, e.to, targets)) {
      if (t.dead) continue
      if (e.buff) sim.addBuff(t, { ...e.buff, sourceId: actor.id })
      if (e.dispel) {
        const n = t.buffs.filter(b => isDebuff(b) && !b.unremovable).length
        for (let i = 0; i < n; i++) sim.dispel(t, actor)
      }
      sim.queueEnemyExtraAction(t)
    }
  },
  summon: ({ sim, actor }, e) => {
    const alive = sim.allies(actor.side).filter(u => !u.dead)
    const room = Math.max(0, 5 - alive.length)
    const rawCount = e.countIfLowHp && actor.hp <= actor.maxHp * e.countIfLowHp.pct ? e.countIfLowHp.count : (e.count ?? 1)
    const count = Math.min(rawCount, room)
    const wave = (actor as Unit & { wave?: number }).wave ?? 1
    for (let i = 0; i < count; i++) {
      const name = e.names.length === 1 ? e.names[0]! : e.names[sim.rngInt(e.names.length)]!
      const spec = enemyAtLevel(name, actor.base.level, 1, e.weaknesses)
      if (!spec) {
        sim.log(`${actor.name} fails to summon ${name} (no raw template)`, { type: 'NOTE' })
        continue
      }
      const display = e.display
        ? (count > 1 ? `${e.display} #${i + 1}` : e.display)
        : (count > 1 ? `${name} #${i + 1}` : name)
      const copyHp = e.hpFromOwnerCurrent ? Math.max(1, Math.min(Math.round(spec.hp), Math.round(actor.hp))) : undefined
      const spawned = sim.mechanics.spawnSummon(actor, { ...spec, name: display, wave, rank: spec.rank },
        copyHp !== undefined ? { hp: copyHp } : {})
      if (copyHp !== undefined) spawned.hp = copyHp
      if (e.initialBuff) sim.addBuff(spawned, { ...e.initialBuff, mods: e.initialBuff.mods ?? [], sourceId: actor.id })
    }
  },
  heal: ({ sim, actor, targets }, e) => {
    for (const t of recipients(sim, actor, e.to, targets)) {
      const basis = (e.of === 'actor' ? actor.maxHp : t.maxHp) * e.frac
      sim.heal(t, basis, actor)
    }
  },
  dot: ({ sim, actor, targets }, e) => {
    const elem = e.elem ?? DOT_ELEM[e.kind]
    for (const t of targets) {
      if (t.dead) continue
      if (rollsResist(sim, actor, t, e.chance ?? 1, e.kind)) { sim.log(`${t.name} resists ${e.kind}`); continue }
      const baseDmg = Math.max(0, Math.floor(sim.effAtk(actor) * (e.mult ?? 0) + t.maxHp * (e.fromMaxHp ?? 0)))
      sim.applyOrRefreshDot(t, {
        kind: e.kind, elem, turns: e.turns ?? 2, baseDmg, stacks: e.stacks ?? 1, sourceUnit: actor,
        ...(e.stackAdd !== undefined ? { stackAdd: e.stackAdd, stackCap: e.stackCap ?? 5 } : {}),
      })
    }
  },
  buff: ({ sim, actor, targets }, e) => {
    for (let i = 0; i < (e.buff.stacks ?? 1); i++) {
      for (const t of recipients(sim, actor, e.to, targets)) {
        if (t.dead) continue
        if (e.onlyName && t.name !== e.onlyName) continue
        sim.addBuff(t, { ...e.buff, stacks: 1, sourceId: actor.id, ...(e.toughnessImmune ? { toughnessImmune: true } : {}) })
      }
    }
  },
  shield: ({ sim, actor, targets }, e) => {
    for (const t of recipients(sim, actor, e.to, targets)) {
      if (t.dead) continue
      const amount = Math.round(typeof e.flat === 'function' ? e.flat(sim, actor, t) : (e.flat ?? t.maxHp * (e.frac ?? 0)))
      if (amount <= 0) continue
      const rt = sim.mechanics.defenseOf(t)
      rt.shield += amount
      sim.log(`${t.name} gains ${amount} Shield`, { type: 'SHIELD_APPLIED', source: t.name, target: t.name, sourceId: t.id, targetId: t.id, payload: { amount, id: 'enemy_shield', name: 'Defense Shield', remaining: rt.shield } })
    }
  },
  barrier: ({ sim, actor, targets }, e) => {
    for (const t of recipients(sim, actor, e.to, targets)) {
      if (t.dead || t.side !== 'enemy') continue
      sim.addBuff(t, { id: ENEMY_BARRIER_BUFF_ID, name: 'Barrier', mods: [], turns: Infinity, sourceId: actor.id, barrier: true })
    }
  },
  control: ({ sim, actor, targets }, e) => {
    const kind = e.kind
    const elem = e.elem ?? (kind === 'Freeze' ? 'Ice' : kind === 'Imprisonment' ? 'Imaginary' : 'Quantum')
    for (const t of targets) {
      if (t.dead) continue
      if (e.noShield && t.buffs.some(b => (b.shield ?? 0) > 0)) continue
      if (rollsResist(sim, actor, t, e.chance ?? 1, kind === 'Outrage' ? undefined : kind)) { sim.log(`${t.name} resists ${kind}`); continue }
      if (kind === 'Outrage') {
        sim.addBuff(t, { id: 'outrage', name: 'Outrage', mods: [], turns: e.turns ?? 2, debuff: true, sourceId: actor.id })
        sim.logger.emit({ type: 'CONTROL_APPLIED', source: actor.name, target: t.name, sourceId: actor.id, targetId: t.id, payload: { kind, turns: e.turns ?? 2 } })
        sim.log(`${t.name}: Outrage — will attack its own allies`)
        continue
      }
      const dot = {
        kind, elem, turns: e.turns ?? 1, sourceUnit: actor,
        baseDmg: e.mult ? Math.round(eff(actor).atk * e.mult) : 0,
      }
      sim.applyOrRefreshDot(t, kind === 'Entanglement'
        ? { ...dot, stackAdd: 1, stackCap: 5, turnsMode: 'replace', baseMode: dot.baseDmg > 0 ? 'replace' : 'keep' }
        : { ...dot, turnsMode: 'max' })
      if (kind === 'Imprisonment') {
        sim.delay(t, e.delayPct ?? 0.30)
        sim.addBuff(t, { id: 'imprisonSpd', name: 'Imprisoned SPD-10%', mods: [{ stat: 'spdDown', value: 0.1 }], sourceId: actor.id })
      } else if (kind === 'Entanglement') {
        sim.delay(t, e.delayPct ?? 0.20)
      } else if (kind === 'Freeze' && e.delayPct) {
        sim.delay(t, e.delayPct)
      }
    }
  },
  debuff: ({ sim, actor, targets }, e) => {
    for (const t of (e.to === 'playerTeam'
      ? sim.allies(actor.side === 'ally' ? 'enemy' : 'ally').filter(u => u.kind === 'char')
      : targets)) {
      if (t.dead) continue
      sim.applyDebuff(actor, t, e.chance ?? 1, () => sim.addBuff(t, { ...e.buff, sourceId: actor.id, debuff: true }), e.buff.name)
    }
  },
  alienDream: ({ sim, actor, ability, targets }, e) => {
    for (const t of targets) {
      if (t.dead) continue
      applyAlienDream(sim, actor, t, { ...e, abilityId: ability.id, abilityName: ability.name })
    }
  },
  counter: ({ sim, actor }, e) => {
    sim.mechanics.enterCounter(actor, { ability: e.ability, exit: e.exit ?? 'once' })
    sim.log(`${actor.name} enters a Counter state — the next single-target attack is countered (${e.ability.name})`)
  },
  sp: ({ sim }, e) => {
    if (e.delta < 0) sim.drainSp(-e.delta)
    else sim.gainSp(e.delta)
  },
  dispelSelf: ({ sim, actor }, e) => {
    sim.removeBuff(actor, e.id)
    sim.log(`${actor.name} sheds its Overloaded state (${e.id})`, { type: 'NOTE' })
  },
  countdown: ({ sim, actor }, e) => {
    sim.mechanics.scheduleCountdown(actor, e.name, e.spd, e.firstAdvancePct ?? 0)
  },
  consumeAlly: ({ sim, actor }, e) => {
    const victim = sim.allies(actor.side).find(u => !u.dead && u.id !== actor.id &&
      (u.name === e.name || u.name.startsWith(`${e.name} #`)))
    if (!victim) return
    sim.unregisterUnit(victim.id, { consumed: true, consumedBy: actor.id })
  },
  dispelAllies: ({ sim, actor }, e) => {
    for (const a of sim.allies(actor.side)) {
      if (a.dead || a.id === actor.id) continue
      const ids = e.id ? [e.id] : a.buffs.filter(isDebuff).map(b => b.id)
      for (const id of ids) if (a.buffs.some(b => b.id === id)) sim.dispel(a, actor)
    }
  },
  hpCount: ({ sim, actor, targets }, e) => {
    const list = e.to === 'all'
      ? sim.units().filter(u => !u.dead && u.kind !== 'timer')
      : e.to === 'self' ? [actor] : targets.filter(t => !t.dead)
    for (const t of list) {
      t.hpCount = e.stacks
      sim.logger.emit({ type: 'STAT_CHANGED', source: actor.name, target: t.name, sourceId: actor.id, targetId: t.id, payload: { stat: 'hpCount', value: t.hpCount, action: 'applied' } })
      sim.log(`${actor.name}: ${t.name} gains HP Count (${t.hpCount})`)
    }
  },
  overloadable: ({ sim, actor, targets }, e) => {
    const list = e.to === 'all'
      ? sim.units().filter(u => !u.dead && u.kind !== 'timer')
      : e.to === 'self' ? [actor] : targets.filter(t => !t.dead)
    for (const t of list) {
      if (t.dead) continue
      t.overload = t.overload ?? 0
      sim.addBuff(t, { id: 'overloadable', name: 'Overloadable', mods: [], turns: Infinity, sourceId: actor.id })
      sim.logger.emit({ type: 'STAT_CHANGED', source: actor.name, target: t.name, sourceId: actor.id, targetId: t.id, payload: { stat: 'overloadable', value: t.overload, action: 'applied' } })
      sim.log(`${actor.name}: ${t.name} becomes Overloadable (HP cannot drop below 1)`)
    }
  },
  allyEnergyPct: ({ sim, actor }, e) => {
    const chars = sim.allies('ally').filter(u => u.kind === 'char' && !u.dead)
    if (!chars.length) return
    const t = sim.rngPick(chars)
    sim.gainEnergy(t, t.maxEnergy * e.pct)
    sim.log(`${actor.name} regenerates ${Math.round(e.pct * 100)}% Energy for ${t.name}`)
  },
  drainEnergyPct: ({ sim, actor, targets }, e) => {
    for (const t of targets) {
      if (t.dead) continue
      sim.loseEnergy(t, t.maxEnergy * e.pct)
      sim.log(`${actor.name} drains ${Math.round(e.pct * 100)}% Energy from ${t.name}`)
    }
  },
  drainEnergyFlat: ({ sim, actor, targets }, e) => {
    for (const t of targets) {
      if (t.dead) continue
      sim.loseEnergy(t, e.amount)
      sim.log(`${actor.name} drains ${e.amount} Energy from ${t.name}`)
    }
  },
  guard: ({ sim, actor }, e) => {
    const rt = sim.mechanics.defenseOf(actor)
    rt.defense = { ...rt.defense, controlImmune: e.controlImmune ?? false, toughnessImmune: e.toughnessImmune ?? false }
    sim.log(`${actor.name} ${e.toughnessImmune ? 'raises' : 'lowers'} a protective field`)
  },
  lockon: ({ sim, actor }, e) => {
    const foes = sim.livingEnemiesOf(actor).filter(u => (u.kind === 'char' || u.kind === 'transformed') && !u.dead)
    if (!foes.length) return
    const pinned = sim.rngPick(foes)
    const turns = e.turns ?? 4
    const vuln = e.vuln ?? 0.1
    sim.applyDebuff(actor, pinned, e.chance ?? 1, () => {
      sim.addBuff(pinned, { id: ENEMY_LOCK, name: 'Nihility Lock-On (DMG taken up)', mods: [{ stat: 'vulnAll', value: vuln }], turns, sourceId: actor.id, debuff: true })
      for (const atk of sim.units()) {
        if (atk.dead || atk.side !== actor.side) continue
        if (e.selfOnly && atk.id !== actor.id) continue
        sim.addTargetOverride(atk, pinned, turns)
      }
      sim.log(`${actor.name} locks onto ${pinned.name} — all enemy attacks target them (Vuln +${Math.round(vuln * 100)}%)`)
    }, 'Nihility\'s Command')
  },
  taunt: ({ sim, actor }, e) => {
    const turns = e.turns ?? 2
    for (const t of sim.allies('ally')) {
      if (t.dead || t.kind !== 'char') continue
      if (rollsResist(sim, actor, t, e.chance ?? 1, 'Control')) continue
      sim.addTargetOverride(t, actor, turns)
    }
    sim.log(`${actor.name} taunts all targets (${turns} turn(s))`)
  },
  support: ({ sim, actor, targets }, e) => {
    const target = recipients(sim, actor, e.to ?? 'allyRandomOther', targets)[0]
    if (!target) return
    sim.rt(actor).supportTargetId = target.id
    sim.log(`${actor.name} provides Covering Support to ${target.name}`)
  },
  selfDestruct: ({ sim, actor }) => {
    if (!actor.dead) sim.kill(actor, actor)
  },
  oneOf: ({ sim, actor, ability, targets, execute }, e) => {
    if (e.effects.length) execute(sim, actor, { ...ability, effects: [e.effects[sim.rngInt(e.effects.length)]] }, targets)
  },
}
