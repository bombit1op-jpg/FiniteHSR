/** Raw-list audit batch: Trotters, Aurumaton Gatekeeper, Decaying Shadow,
 *  Guardian Shadow, Searing Prowler and Frigid Prowler. */
import { case_, type Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { enemyBehavior, executeEnemyAbility } from '../../src/core/enemy'
import { enemyDefenseOf } from '../../src/core/enemy'
import { eff, mitigationMult } from '../../src/core/combat/StatResolver'
import type { Unit } from '../../src/core/entities/Unit'

const mkSim = (): Simulator => {
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 5 } })
  for (const k of KITS) sim.kits.set(k.id, k)
  return sim
}
const foe = (sim: Simulator, name: string, extra: Record<string, unknown> = {}): Unit =>
  sim.addEnemy({ name, hp: 500_000, spd: 90, level: 80, toughness: 100, weaknesses: ['Physical'], atk: 100, ...extra })
const hero = (sim: Simulator, name = 'Hero'): Unit =>
  sim.addChar('gepard', name, { hp: 80_000, atk: 1000, def: 900, spd: 100 })
const pushFrame = (sim: Simulator, combatActionId: string): void =>
  sim.actionContext.push({ combatActionId, attackId: combatActionId, actionId: Number(combatActionId.replace(/\D/g, '')) || 1, actionCategory: 'attack' })

export default (): Case[] => {
  const cases: Case[] = []

  // ---- Trotters: S-S-S-Scared -> Run... Run! -> Phew... Escaped -----------------------------
  {
    const sim = mkSim()
    const trotter = foe(sim, 'Sequence Trotter', { spd: 83, toughness: 30 })
    const p = enemyBehavior('Sequence Trotter')!.passive!
    p.onSpawn?.(sim, trotter)
    const initial = sim.rt(trotter).fleeTurns
    p.onTurnStart?.(sim, trotter)
    const afterTurn1 = sim.rt(trotter).fleeTurns
    const guardOnScared = sim.hasBuff(trotter, 'trotter_panic_guard')
    p.onTurnStart?.(sim, trotter)
    const guardOnRun = sim.hasBuff(trotter, 'trotter_panic_guard') && enemyDefenseOf(trotter).defense.controlImmune === true
    p.onTurnStart?.(sim, trotter)
    const fled = trotter.dead === true && trotter.fled === true
    cases.push(case_('RAW.TROTTER.001 Scared -> Run... Run! panic guard -> Escaped uses 3 own turns',
      initial === 3 && afterTurn1 === 2 && !guardOnScared && guardOnRun && fled,
      `initial=${initial} after1=${afterTurn1} guardScared=${guardOnScared} guardRun=${guardOnRun} fled=${fled}`))
  }
  {
    const sim = mkSim()
    const prime = foe(sim, 'Trot Prime', { spd: 83, toughness: 30 })
    const p = enemyBehavior('Trot Prime')!.passive!
    p.onSpawn?.(sim, prime)
    const guardAtSpawn = sim.hasBuff(prime, 'trotter_panic_guard') && enemyDefenseOf(prime).defense.controlImmune === true
    p.onTurnStart?.(sim, prime)
    cases.push(case_('RAW.TROTTER.002 Trot Prime enters Run... Run! state with guard and flees on first own turn',
      guardAtSpawn && prime.fled === true && prime.dead === true, `guard=${guardAtSpawn} fled=${prime.fled}`))
  }
  {
    const sim = mkSim()
    const trotter = foe(sim, 'Trotter of Destruction')
    const victims = Array.from({ length: 6 }, (_, i) => foe(sim, `Victim ${i}`))
    const h = hero(sim)
    const p = enemyBehavior('Trotter of Destruction')!.passive!
    pushFrame(sim, 't-revenge-1')
    const before = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === trotter.id).length
    p.onAllyHitTaken?.(sim, trotter, victims[0]!, h, 'basic')
    p.onAllyHitTaken?.(sim, trotter, victims[0]!, h, 'basic')
    const afterSameVictim = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === trotter.id).length
    for (let i = 1; i < victims.length; i++) p.onAllyHitTaken?.(sim, trotter, victims[i]!, h, 'basic')
    const afterAll = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === trotter.id).length
    sim.actionContext.pop()
    pushFrame(sim, 't-revenge-fua')
    const beforeFua = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === trotter.id).length
    p.onAllyHitTaken?.(sim, trotter, victims[0]!, h, 'fua')
    const afterFua = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === trotter.id).length
    sim.actionContext.pop()
    cases.push(case_('RAW.TROTTER.003 T—Taking Revenge counts distinct friendly victims (max 5) per attack and ignores FUA',
      afterSameVictim - before === 1 && afterAll - before === 5 && afterFua === beforeFua,
      `same=${afterSameVictim - before} all=${afterAll - before} fua=${afterFua - beforeFua}`))
  }
  {
    const sim = mkSim()
    const preserve = foe(sim, 'Trotter of Preservation (Giant)', { spd: 83, toughness: 30 })
    const first = foe(sim, 'Ally One')
    const p = enemyBehavior('Trotter of Preservation (Giant)')!.passive!
    p.onSpawn?.(sim, preserve)
    const barrier = (u: Unit) => u.buffs.find(b => b.id === 'shield_barrier' && b.sharedBarrier)
    const spawnOk = barrier(preserve)?.stacks === 40 && barrier(first)?.stacks === 40 && barrier(first)?.barrierIgnoreDot === true
    sim.mechanics.routeDamage(preserve, 100)
    sim.mechanics.consumeBarrier(preserve)
    const afterHit = barrier(preserve)?.stacks === 39 && barrier(first)?.stacks === 39
    const late = foe(sim, 'Late Joiner')
    p.onTurnStart?.(sim, preserve)
    const propagated = barrier(late)?.stacks === 39
    cases.push(case_('RAW.TROTTER.004 P-Protect You is a shared 40-stack hit barrier, keeps remaining stacks for late allies',
      spawnOk && afterHit && propagated,
      `spawn=${spawnOk} afterHit=${afterHit} late=${barrier(late)?.stacks}`))
  }

  // ---- Aurumaton Gatekeeper -----------------------------------------------------------------
  {
    const sim = mkSim()
    const gate = foe(sim, 'Aurumaton Gatekeeper')
    const h = hero(sim)
    const p = enemyBehavior('Aurumaton Gatekeeper')!.passive!
    p.onSpawn?.(sim, gate)
    for (let i = 1; i <= 3; i++) {
      pushFrame(sim, `gate-${i}`)
      p.onHitTaken?.(sim, gate, h, 'skill')
      p.onPlayerAbility?.(sim, gate, h, 'skill')
      sim.actionContext.pop()
    }
    const dragons = sim.roster.filter(u => u.side === 'enemy' && u.name.includes('Illumination Dragonfish') && !u.dead).length
    cases.push(case_('RAW.GATEKEEPER.001 one rate gain per Skill/Ult action (hit+ability hooks dedup), Sanction after 3',
      sim.hasBuff(gate, 'gatekeeper_sanction_mode') && dragons === 2,
      `rate=${String(sim.rt(gate).gatekeeperRate)} mode=${sim.hasBuff(gate, 'gatekeeper_sanction_mode')} dragons=${dragons}`))
  }
  {
    const sim = mkSim()
    const gate = foe(sim, 'Aurumaton Gatekeeper')
    const h = hero(sim)
    const p = enemyBehavior('Aurumaton Gatekeeper')!.passive!
    p.onSpawn?.(sim, gate)
    gate.broken = true
    pushFrame(sim, 'gate-broken')
    p.onPlayerAbility?.(sim, gate, h, 'skill')
    sim.actionContext.pop()
    gate.broken = false
    sim.addBuff(gate, { id: 'gate_cc', name: 'Stunned', mods: [], turns: 1, actionLock: true, debuff: true })
    pushFrame(sim, 'gate-cc')
    p.onPlayerAbility?.(sim, gate, h, 'skill')
    sim.actionContext.pop()
    const blocked = Number(sim.rt(gate).gatekeeperRate ?? 0) === 0
    sim.removeBuff(gate, 'gate_cc')
    pushFrame(sim, 'gate-free')
    p.onPlayerAbility?.(sim, gate, h, 'skill')
    sim.actionContext.pop()
    const gained = Number(sim.rt(gate).gatekeeperRate ?? 0) === 34
    cases.push(case_('RAW.GATEKEEPER.002 Sanction Rate does not rise while Broken or Crowd Controlled',
      blocked && gained, `blocked=${blocked} rate=${String(sim.rt(gate).gatekeeperRate)}`))
  }
  {
    const sim = mkSim()
    const gate = foe(sim, 'Aurumaton Gatekeeper')
    const p = enemyBehavior('Aurumaton Gatekeeper')!.passive!
    const dread = enemyBehavior('Aurumaton Gatekeeper')!.abilities.find(a => a.id === 'gatekeeper_dread')!
    p.onSpawn?.(sim, gate)
    for (let i = 1; i <= 3; i++) {
      pushFrame(sim, `dread-${i}`)
      p.onAfterAttack?.(sim, gate, [], dread)
      sim.actionContext.pop()
    }
    cases.push(case_('RAW.GATEKEEPER.003 Dread also adds rate and reaches Sanction Mode on third use',
      sim.hasBuff(gate, 'gatekeeper_sanction_mode'), `rate=${String(sim.rt(gate).gatekeeperRate)}`))
  }

  // ---- Decaying Shadow: Fleeting Veil is typed mitigation, not all-damage mitigation ---------
  {
    let ok = true
    const detail: string[] = []
    for (const name of ['Decaying Shadow', 'Decaying Shadow (Bug)']) {
      const sim = mkSim()
      const enemy = foe(sim, name)
      const p = enemyBehavior(name)!.passive!
      p.onSpawn?.(sim, enemy)
      const veil = enemy.buffs.find(b => b.id === 'decay_veil')
      const typed = veil?.mods.some(m => m.stat === 'mitigationType:basic' && m.value === 0.1)
        && !veil?.mods.some(m => m.stat === 'mitigation')
      const m = (t: 'basic' | 'skill' | 'ult' | 'fua' | 'dot' | 'add' | 'break' | 'elation') => mitigationMult(enemy, t)
      const okHere = !!typed && m('basic') === 0.9 && m('skill') === 0.9 && m('ult') === 0.9 && m('fua') === 0.9
        && m('dot') === 1 && m('add') === 1 && m('break') === 1 && m('elation') === 1
      if (!okHere) { ok = false; detail.push(`${name}:${m('basic')}/${m('dot')}/${typed}`) }
    }
    cases.push(case_('RAW.DECAY.002 Fleeting Veil 10% applies only to Basic/Skill/Ult/FUA, not DoT/Add/Break/Elation', ok, detail.join(' ')))
  }

  // ---- Guardian Shadow ----------------------------------------------------------------------
  {
    const sim = mkSim()
    const shadow = foe(sim, 'Guardian Shadow')
    const h = hero(sim)
    const p = enemyBehavior('Guardian Shadow')!.passive!
    sim.addBuff(h, { id: 'guardian_ban_basic', name: 'Disarm Ban', mods: [], turns: 1, debuff: true, sourceId: shadow.id })
    sim.addBuff(shadow, { id: 'guard_test_cc', name: 'Stunned', mods: [], turns: 1, actionLock: true, debuff: true })
    const before = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === shadow.id).length
    p.onPlayerAbility?.(sim, shadow, h, 'basic')
    const afterCc = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === shadow.id).length
    const banKept = sim.hasBuff(h, 'guardian_ban_basic')
    sim.removeBuff(shadow, 'guard_test_cc')
    p.onPlayerAbility?.(sim, shadow, h, 'basic')
    const afterFree = sim.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.sourceId === shadow.id).length
    const banConsumed = !sim.hasBuff(h, 'guardian_ban_basic')
    cases.push(case_('RAW.GUARDIAN.003 Crowd-Controlled Guardian Shadow cannot punish; free Shadow punishes and consumes ban',
      afterCc === before && banKept && afterFree > afterCc && banConsumed,
      `before=${before} afterCc=${afterCc} afterFree=${afterFree} banKept=${banKept} consumed=${banConsumed}`))
  }
  {
    const behavior = enemyBehavior('Guardian Shadow')!
    const sim = mkSim()
    const shadow = foe(sim, 'Guardian Shadow')
    const picks: string[] = []
    for (let i = 0; i < 20; i++) {
      const id = (behavior.ai as unknown as { choose: (s: Simulator, a: Unit, rt: { patternIndex: number }, b: unknown) => { id: string } | undefined })
        .choose(sim, shadow, { patternIndex: 1 }, behavior)?.id
      if (id) picks.push(id)
    }
    cases.push(case_('RAW.GUARDIAN.004 Tranquil Ban is never selected when no other enemy is alive',
      picks.length === 20 && !picks.includes('guardian_tranquil'), picks.join(',')))
  }

  // ---- Searing Prowler: Dancing Cinders still grants Melt from pre-attack Burn targets ---------
  {
    const sim = mkSim()
    const sear = foe(sim, 'Searing Prowler')
    const h = hero(sim)
    sim.applyDot(h, { kind: 'Burn', elem: 'Fire', turns: 3, baseDmg: 100, sourceUnit: sear })
    const behavior = enemyBehavior('Searing Prowler')!
    const cinders = behavior.abilities.find(a => a.id === 'sear_cinders')!
    behavior.passive!.onAfterAttack?.(sim, sear, [h], cinders)
    const burnedRemoved = !h.dots.some(d => d.kind === 'Burn')
    const meltBuff = sear.buffs.find(b => b.id === 'sear_melt')
    cases.push(case_('RAW.SEAR.002 Dancing Cinders removes Burn from hit targets but still grants Melt',
      burnedRemoved && !!meltBuff && (meltBuff.stacks ?? 1) === 1, `burnedRemoved=${burnedRemoved} melt=${!!meltBuff}`))
  }

  // ---- Shape Shifter: summoned Mara-Struck Soldiers die with the summoner ---------------------
  {
    const sim = mkSim()
    const shifter = foe(sim, 'Disciples of Sanctus Medicus: Shape Shifter')
    const h = hero(sim)
    const behavior = enemyBehavior('Disciples of Sanctus Medicus: Shape Shifter')!
    const summon = behavior.abilities.find(a => a.id === 'shifter_marasummon')!
    executeEnemyAbility(sim, shifter, summon, [])
    const mara = sim.units().filter(u => u.side === 'enemy' && /^Mara-Struck/.test(u.name) && !u.dead)
    sim.kill(h, shifter)
    const survivors = mara.filter(u => !u.dead && !u.fled).length
    cases.push(case_('RAW.SHIFTER.003 Mara-Struck Soldiers summoned by Shape Shifter die with it',
      mara.length === 2 && survivors === 0, `mara=${mara.length} survivors=${survivors}`))
  }

  // ---- Frigid Prowler base & Bug -------------------------------------------------------------
  {
    const sim = mkSim()
    const prowler = foe(sim, 'Frigid Prowler')
    const behavior = enemyBehavior('Frigid Prowler')!
    const empty = behavior.abilities.find(a => a.id === 'frigid_devour_empty')!
    const beforeDef = eff(prowler).def
    executeEnemyAbility(sim, prowler, empty, [])
    const afterDef = eff(prowler).def
    const ai = sim.mechanics.aiRuntimeOf(prowler) as unknown as { fpStep?: number }
    ai.fpStep = 3
    const pickedEmpty = sim.mechanics.chooseAction(prowler, 2, behavior)?.ability.id
    sim.rt(prowler).frigidBrokenOnce = true
    ai.fpStep = 3
    const pickedFallback = sim.mechanics.chooseAction(prowler, 2, behavior)?.ability.id
    cases.push(case_('RAW.FRIGID.003 No-Otherling Devour applies DEF -50%; AI uses it normally and Summon after a Weakness Break',
      sim.hasBuff(prowler, 'frigid_no_otherling_def') && afterDef < beforeDef && pickedEmpty === 'frigid_devour_empty'
        && pickedFallback === 'frigid_summon_fallback',
      `def=${beforeDef}->${afterDef} empty=${pickedEmpty} fallback=${pickedFallback}`))
  }
  {
    const behavior = enemyBehavior('Frigid Prowler (Bug)')!
    const ability = behavior.abilities.find(a => a.id === 'frigid_bug_blaze')!
    const expected: Record<number, number[]> = { 1: [1], 2: [1, 2], 3: [1, 1, 2], 4: [1, 1, 1, 2] }
    let ok = true
    const detail: string[] = []
    for (const n of [1, 2, 3, 4]) {
      const mults: number[] = []
      const rt: Record<string, unknown> = { frigidBugHits: n }
      const stub = {
        rt: () => rt,
        hitAoe: (_self: unknown, o: { mult: number }) => { mults.push(o.mult) },
        allies: () => [],
        applyDebuff: () => {},
        log: () => {},
      } as never
      behavior.passive!.onAfterAttack?.(stub, { id: 'p', name: 'Frigid Prowler', side: 'enemy' } as never, [], ability)
      if (JSON.stringify(mults) !== JSON.stringify(expected[n])) { ok = false; detail.push(`${n}:${mults.join('+')}`) }
    }
    cases.push(case_('RAW.FRIGID.004 Blazing Freeze uses raw 1/3/4 -> 1/2/3 x100% ATK and 2+ -> final 200% ATK',
      ok, detail.join(' ') || 'ok'))
  }

  return cases
}
