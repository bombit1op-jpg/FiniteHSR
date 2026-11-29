/**
 * Effect RES resolution (§16) — `effectResOf` = static `Unit.effectRes` + `effRes` buff mods, and
 * `applyDebuff` must check THAT, not the raw static field. The enemy `dot` / `control` ops must too
 * (they roll a BASE chance against the target's Effect RES, mirroring `applyDebuff`).
 *
 * Documented §33 known deviation: `applyDebuff` read a static `target.effectRes`, so a debuff that
 * lowers a target's Effect RES (Dreamjolt Troupe's Spring Loader "Effect RES −20%") had no path to
 * actually raise a later debuff's landing chance. `effectResOf` (StatResolver) is the single resolved
 * value both `applyDebuff` and the Ocean Sing cone formula now read. The landing assertions pin an
 * EXPLICIT `rngf` so the outcome is deterministic (no sampling flakiness).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { debuffResMult, effectResOf } from '../../src/core/combat/StatResolver'
import { Simulator } from '../../src/core/simulator'
import { executeEnemyAbility, type EnemyAbilityDefinition } from '../../src/core/enemy'
import { applyAlienDream, alienDreamOf } from '../../src/core/effects/AlienDream'
import type { Buff } from '../../src/core/effects/Buff'
import type { StatKey, Unit } from '../../src/core/entities/Unit'
import { eventsOf, runAllyProbe, unitState, type ProbeResult } from '../_helpers/allyProbe'
import { REPO_ROOT, t, type Case } from '../suites'

const unit = (side: 'ally' | 'enemy', effectRes?: number, ehr = 0, id = 'U'): Unit => ({
  id, name: id, side, kind: side === 'enemy' ? 'enemy' : 'char', elem: 'Physical',
  base: { level: 80, hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0.05, critDmg: 0.5, ehr },
  hp: 1000, maxHp: 1000, energy: 0, maxEnergy: 100, av: 100,
  buffs: [], dots: [], weaknesses: [], res: {}, effectRes,
} as unknown as Unit)

const mod = (id: string, stat: StatKey, value: number): Buff => ({ id, name: id, mods: [{ stat, value }] } as unknown as Buff)
const effRes = (id: string, value: number): Buff => mod(id, 'effRes', value)

export default (): Case[] => {
  const cases: Case[] = []

  // resolved value: static base + buff mods (stack-aware), for either side
  cases.push(t.eq('static only', effectResOf(unit('enemy', 0.2)), 0.2))
  cases.push(t.eq('no static, no buffs', effectResOf(unit('ally')), 0))

  const tgt = unit('enemy', 0.2)
  tgt.buffs = [effRes('shred', -0.2)]
  cases.push(t.eq('lowered by an effRes debuff', effectResOf(tgt), 0))
  tgt.buffs = [effRes('shred', -0.2), effRes('shred2', -0.8)]
  cases.push(t.eq('sums across mods', effectResOf(tgt), -0.8))

  const ward = unit('ally')
  ward.buffs = [effRes('ward', 0.5)]
  cases.push(t.eq('raised by an effRes buff', effectResOf(ward), 0.5))

  // landing: with a fixed roll of 0.6, a target at Effect RES 0.5 (chance 0.5) resists; lowering
  // its Effect RES to 0 (chance 1.0) makes the same roll land. EHR 0, base chance 1.0.
  const sim = new Simulator({ cycles: 1, seed: 1 })
  const src = unit('ally')
  const foe = unit('enemy', 0.5)
  sim.rngf = () => 0.6

  let landed = 0
  sim.applyDebuff(src, foe, 1.0, () => { landed++ }, 'probe')
  cases.push(t.eq('roll 0.6 vs Effect RES 0.5 (chance 0.5) resists', landed, 0))

  foe.buffs = [effRes('shred', -0.5)] // Effect RES 0.5 → 0, chance → 1.0, same roll lands
  sim.applyDebuff(src, foe, 1.0, () => { landed++ }, 'probe')
  cases.push(t.eq('same roll lands once Effect RES is lowered to 0', landed, 1))

  // an effRes BUFF on the target can now make a would-be landing roll resist
  const warded = unit('enemy', 0)
  warded.buffs = [effRes('ward', 0.5)] // Effect RES 0 → 0.5, chance 0.5, roll 0.6 resists
  let landed2 = 0
  sim.applyDebuff(src, warded, 1.0, () => { landed2++ }, 'probe')
  cases.push(t.eq('effRes buff makes roll 0.6 resist (chance 0.5)', landed2, 0))

  // ---- enemy `dot` / `control` ops roll a BASE chance against the target's Effect RES ----
  // (the former flat gate ignored it; a base 1.0 op landed even on a high-Effect-RES ally)
  const sim2 = new Simulator({ cycles: 1, seed: 1 })
  const mob = unit('enemy')
  const dotAbility: EnemyAbilityDefinition = { id: 'p_dot', name: 'Probe DoT', effects: [{ op: 'dot', kind: 'Shock', mult: 1, turns: 3, elem: 'Lightning', chance: 1.0 }] }
  const ctrlAbility: EnemyAbilityDefinition = { id: 'p_ctrl', name: 'Probe Control', effects: [{ op: 'control', kind: 'Freeze', turns: 1, chance: 1.0 }] }
  const halfAbility: EnemyAbilityDefinition = { id: 'p_half', name: 'Probe Half', effects: [{ op: 'dot', kind: 'Burn', mult: 1, turns: 2, chance: 0.5 }] }

  sim2.rngf = () => 0.6
  const r1 = unit('ally', 0.5) // base 1.0 vs Effect RES 0.5 → 0.5; roll 0.6 resists
  executeEnemyAbility(sim2, mob, dotAbility, [r1])
  cases.push(t.eq('enemy dot: base 1.0 vs Effect RES 0.5, roll 0.6 → resists', r1.dots.length, 0))

  const r2 = unit('ally', 0.5)
  executeEnemyAbility(sim2, mob, ctrlAbility, [r2])
  cases.push(t.eq('enemy control: base 1.0 vs Effect RES 0.5, roll 0.6 → resists', r2.dots.length, 0))

  const r3 = unit('ally', 0.5) // Effect RES lowered to 0 → resolved 1.0 → no roll → lands
  r3.buffs = [effRes('shred', -0.5)]
  executeEnemyAbility(sim2, mob, dotAbility, [r3])
  cases.push(t.eq('enemy dot: Effect RES lowered to 0 → lands', r3.dots.filter(d => d.kind === 'Shock').length, 1))

  const r4 = unit('ally') // an effRes buff raises resist on an Effect-RES-free target
  r4.buffs = [effRes('ward', 0.5)]
  executeEnemyAbility(sim2, mob, ctrlAbility, [r4])
  cases.push(t.eq('enemy control: effRes buff makes roll 0.6 resist', r4.dots.length, 0))

  sim2.rngf = () => 0.3 // sub-1 base chance scaled by Effect RES: 0.5 × (1−0.5) = 0.25 (flat 0.5 lands)
  const r5 = unit('ally', 0.5)
  executeEnemyAbility(sim2, mob, halfAbility, [r5])
  cases.push(t.eq('enemy dot: 0.5 × (1−0.5) = 0.25, roll 0.3 → resists', r5.dots.length, 0))

  const effectDoc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Effect RES.md'), 'utf8')
  const debuffDoc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Debuff RES.md'), 'utf8')
  const charsRaw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')) as Array<{
    name: string
    bonus_abilities?: Record<string, { desc?: string }>
  }>
  const charDesc = (name: string, key: string): string => charsRaw.find(c => c.name === name)?.bonus_abilities?.[key]?.desc ?? ''
  const ccRaw: Array<[string, string, string]> = [
    ['Dan Heng • Imbibitor Lunae', '1', '35%'], ['Lynx', '1', '35%'], ['Hook', '1', '35%'],
    ['Herta', '1', '35%'], ['Huohuo', '1', '35%'], ['Clara', '1', '35%'], ['Luocha', '2', '70%'],
  ]
  const formulaRaw = effectDoc.includes('(1 - Effect RES_Target)') && effectDoc.includes('(1 - Debuff RES_Target)')
    && debuffDoc.includes('(1 - Effect RES_Target)') && debuffDoc.includes('(1 - Debuff RES_Target)')
    && debuffDoc.includes('Crowd Control debuffs')
  const ccRawOk = ccRaw.every(([name, key, pct]) => {
    const d = charDesc(name, key)
    return /Crowd Control/i.test(d) && d.includes(pct)
  })
  const dotRaw = charDesc('Arlan', '1')
  cases.push(t.ok('P1.22.DATA.001 raw formula and CC/DoT Debuff RES passives',
    formulaRaw && ccRawOk && /DoT Debuffs/.test(dotRaw) && dotRaw.includes('50%'),
    `formula=${formulaRaw}, cc=${ccRawOk}, arlan=${JSON.stringify(dotRaw)}`))

  const statTgt = unit('enemy', 0.2, 0, 'p122_stat')
  statTgt.debuffRes = [0, 0.1, 0.2, 0, 0, 0, 0, 0.25]
  statTgt.buffs = [mod('p122_cc', 'controlRes', 0.35), mod('p122_dot', 'dotDebuffRes', 0.5)]
  const genericTgt = unit('enemy', 0.2, 0, 'p122_generic')
  genericTgt.buffs = [effRes('p122_shred', -0.2)]
  const freezeMult = debuffResMult(statTgt, 'Freeze')
  const burnMult = debuffResMult(statTgt, 'Burn')
  const controlMult = debuffResMult(statTgt, 'Control')
  cases.push(t.ok('P1.22.STAT.001 Effect RES and Debuff RES resolve on separate paths',
    effectResOf(statTgt) === 0.2 && Math.abs(freezeMult - 0.32) < 1e-9
      && Math.abs(burnMult - 0.45) < 1e-9 && Math.abs(controlMult - 0.4) < 1e-9
      && debuffResMult(statTgt) === 1 && effectResOf(genericTgt) === 0,
    `effectRes=${effectResOf(statTgt)}, freeze=${freezeMult}, burn=${burnMult}, control=${controlMult}, uncategorized=${debuffResMult(statTgt)}, generic=${effectResOf(genericTgt)}`))

  const formulaSim = new Simulator({ cycles: 1, seed: 11, log: { debug: 6 } })
  const formulaSrc = unit('ally', undefined, 0.25, 'p122_exec_src')
  const formulaTgt = unit('enemy', 0.2, 0, 'p122_exec_tgt')
  formulaTgt.debuffRes = [0, 0.1, 0, 0, 0, 0, 0, 0.25]
  formulaTgt.buffs = [mod('p122_cc', 'controlRes', 0.35)]
  const formulaChances: number[] = []
  let formulaLanded = 0
  let formulaDraw = 0
  formulaSim.rngf = () => [0.3, 0.7][formulaDraw++] ?? 0.9
  formulaSim.applyDebuff(formulaSrc, formulaTgt, 1, (_roll, chance) => {
    formulaChances.push(chance)
    formulaLanded++
  }, 'P1.22 Control', 'Freeze')
  formulaTgt.buffs = []
  formulaSim.applyDebuff(formulaSrc, formulaTgt, 1, (_roll, chance) => {
    formulaChances.push(chance)
    formulaLanded++
  }, 'P1.22 Control', 'Freeze')
  cases.push(t.ok('P1.22.EXEC.001 applyDebuff multiplies Effect RES and buff-based Debuff RES',
    formulaLanded === 2 && Math.abs(formulaChances[0] - 0.4) < 1e-9 && Math.abs(formulaChances[1] - 0.75) < 1e-9,
    `chances=${JSON.stringify(formulaChances)}, landed=${formulaLanded}, draws=${formulaChances.length}`))

  const alienSim = new Simulator({ cycles: 1, seed: 12 })
  const alienSrc = unit('enemy', undefined, 0, 'p122_alien_src')
  const alienTgt = unit('ally', 0, 0, 'p122_alien_tgt')
  alienTgt.buffs = [mod('p122_cc', 'controlRes', 0.5)]
  alienSim.rngf = () => 0.7
  applyAlienDream(alienSim, alienSrc, alienTgt, { chance: 1, healPct: 0.2, vuln: 0.5 })
  const alienResisted = alienDreamOf(alienTgt) === undefined
  alienSim.rngf = () => 0.3
  applyAlienDream(alienSim, alienSrc, alienTgt, { chance: 1, healPct: 0.2, vuln: 0.5 })
  const alienLanded = alienDreamOf(alienTgt) !== undefined
  cases.push(t.ok('P1.22.EXEC.002 Alien Dream uses generic Control Debuff RES',
    alienResisted && alienLanded,
    `controlRes=0.5, chance=${(0.5).toFixed(2)}, roll0.7 resisted=${alienResisted}, roll0.3 landed=${alienLanded}`))

  const enemyResSim = new Simulator({ cycles: 1, seed: 13 })
  const enemyResMob = unit('enemy', undefined, 0.25, 'p122_enemy_src')
  const enemyDotTgt = unit('ally', 0, 0, 'p122_enemy_dot')
  enemyDotTgt.buffs = [mod('p122_dot', 'dotDebuffRes', 0.5)]
  const enemyCtrlTgt = unit('ally', 0, 0, 'p122_enemy_ctrl')
  enemyCtrlTgt.buffs = [mod('p122_cc', 'controlRes', 0.5)]
  const enemyDotAbility: EnemyAbilityDefinition = { id: 'p122_dot', name: 'P122 DoT', effects: [{ op: 'dot', kind: 'Burn', mult: 1, turns: 2, elem: 'Fire', chance: 1 }] }
  const enemyCtrlAbility: EnemyAbilityDefinition = { id: 'p122_ctrl', name: 'P122 Control', effects: [{ op: 'control', kind: 'Freeze', turns: 1, chance: 1 }] }
  enemyResSim.rngf = () => 0.7
  executeEnemyAbility(enemyResSim, enemyResMob, enemyDotAbility, [enemyDotTgt])
  executeEnemyAbility(enemyResSim, enemyResMob, enemyCtrlAbility, [enemyCtrlTgt])
  const enemyResisted = enemyDotTgt.dots.length === 0 && enemyCtrlTgt.dots.length === 0
  enemyResSim.rngf = () => 0.4
  executeEnemyAbility(enemyResSim, enemyResMob, enemyDotAbility, [enemyDotTgt])
  executeEnemyAbility(enemyResSim, enemyResMob, enemyCtrlAbility, [enemyCtrlTgt])
  cases.push(t.ok('P1.22.EXEC.003 enemy dot/control ops use separate Debuff RES stats',
    enemyResisted && enemyDotTgt.dots.length === 1 && enemyCtrlTgt.dots.length === 1,
    `ehr=0.25, chance=${(1.25 * 0.5).toFixed(3)}, roll0.7 resisted=${enemyResisted}, landed dot=${enemyDotTgt.dots.length}, control=${enemyCtrlTgt.dots.length}`))

  const passiveEvidence = (probe: ProbeResult, kitId: string, id: string, stat: StatKey, value: number): string => {
    const u = probe.sim.roster.find(x => x.kitId === kitId && x.side === 'ally')
    const b = u?.buffs.find(x => x.id === id)
    const evt = eventsOf(probe, 'BUFF_APPLIED').find(e => e.targetId === u?.id && String(e.payload.id) === id)
    const snap = probe.snapshots.find(s => unitState(s, u?.id ?? '')?.buffs.some(x => x.id === id))
    const view = snap && u ? unitState(snap, u.id)?.buffs.find(x => x.id === id) : undefined
    const ok = !!b && b.turns === Infinity && b.mods.some(m => m.stat === stat && Math.abs(m.value - value) < 1e-9)
      && !!evt && !!view && view.mods.some(m => m.stat === stat && Math.abs(m.value - value) < 1e-9)
    return `${kitId}:${id}=${ok ? 'ok' : 'FAIL'};evt=${String(evt?.eventId ?? '-')};snap=${String(snap?.snapshotId ?? '-')}`
  }
  const lifeA = runAllyProbe({ team: [{ kitId: 'danhengil' }, { kitId: 'arlan' }, { kitId: 'herta' }, { kitId: 'clara' }], cycles: 1 })
  const lifeB = runAllyProbe({ team: [{ kitId: 'hook' }, { kitId: 'lynx' }, { kitId: 'luocha' }, { kitId: 'huohuo' }], cycles: 1 })
  const passiveRows = [
    passiveEvidence(lifeA, 'danhengil', 'dhl_a4', 'controlRes', 0.35),
    passiveEvidence(lifeA, 'arlan', 'arlan_endurance', 'dotDebuffRes', 0.5),
    passiveEvidence(lifeA, 'herta', 'herta_a4', 'controlRes', 0.35),
    passiveEvidence(lifeA, 'clara', 'clara_a4', 'controlRes', 0.35),
    passiveEvidence(lifeB, 'hook', 'hook_a4', 'controlRes', 0.35),
    passiveEvidence(lifeB, 'lynx', 'lynx_a4', 'controlRes', 0.35),
    passiveEvidence(lifeB, 'luocha', 'luocha_a6', 'controlRes', 0.7),
    passiveEvidence(lifeB, 'huohuo', 'huohuo_a4', 'controlRes', 0.35),
  ]
  cases.push(t.ok('P1.22.LIFE.001 CC/DoT RES passives installed at battle start',
    passiveRows.every(r => r.includes('=ok')) && lifeA.errors.length === 0 && lifeB.errors.length === 0,
    `${passiveRows.join(' | ')}; errors=${lifeA.errors.length + lifeB.errors.length}`))

  const logSim = new Simulator({ cycles: 1, seed: 14, log: { debug: 6 } })
  const logSrc = unit('ally', undefined, 0.25, 'p122_log_src')
  const logTgt = unit('enemy', 0.2, 0, 'p122_log_tgt')
  logTgt.debuffRes = [0, 0, 0, 0, 0, 0, 0, 0.25]
  logTgt.buffs = [mod('p122_cc', 'controlRes', 0.35)]
  logSim.roster.push(logSrc, logTgt)
  logSim.rngf = () => 0.7
  logSim.applyDebuff(logSrc, logTgt, 1, () => {}, 'P1.22 Logged Control', 'Freeze')
  const logNote = logSim.logger.events.find(e => e.type === 'NOTE' && /RESISTS P1.22 Logged Control/.test(String(e.raw ?? '')))
  const logSnap = logSim.logger.snapshot()
  const logView = unitState(logSnap, logTgt.id)
  cases.push(t.ok('P1.22.LOG.001 NOTE carries resolved combined chance and snapshot',
    !!logNote && String(logNote.raw).includes('(40% chance)')
      && !!logView?.buffs.some(b => b.id === 'p122_cc' && b.mods.some(m => m.stat === 'controlRes' && Math.abs(m.value - 0.35) < 1e-9)),
    `note=${String(logNote?.eventId ?? '-')}:${String(logNote?.raw ?? '-')}; snap=${logSnap.snapshotId}`))

  return cases
}
