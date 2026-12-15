/**
 * Enemy action economy from raw MoC 1.0 appearances.
 *
 * Two regressions this pins:
 * 1. Endgame cards carry the raw variant title (`Gepard (Boss)`, `Bronya (Boss)`), but behaviors
 *    are authored under the base name. Without suffix normalization those four 1.0 bosses silently
 *    fell back to the built-in attack.
 * 2. "Causes them to take action immediately" is a real Extra Action, not `advance 100%` on every
 *    ally. The old Bronya profile advanced the whole enemy team and emitted ACTION_ADVANCE; it now
 *    queues exactly one non-Bronya ally for an Extra Action (no AV rewrite).
 */
import '../../src/core/battle'
import { prepareBattle } from '../../src/core/battle'
import { enemyBehavior } from '../../src/core/enemy'
import { executeEnemyAbility } from '../../src/core/enemy'
import { enemyRuntimeOf } from '../../src/core/enemy/ai'
import { endgameStage } from '../../src/core/endgame'
import { run, raw, all, type Node } from '../_helpers/battle'
import type { Case } from '../suites'
import type { EnemySpec } from '../../src/core/battle'

const BOSSES = ['Gepard (Boss)', 'Bronya (Boss)', 'Cocolia (Boss)', 'Svarog (Boss)']

const bronya: EnemySpec = {
  name: 'Bronya (Boss)', count: 1, hp: 2_000_000, spd: 120, level: 80,
  toughness: 180, weaknesses: ['Physical', 'Fire', 'Ice'], atk: 400,
}
const gunner: EnemySpec = {
  name: 'Silvermane Gunner', count: 1, hp: 100_000, spd: 100, level: 80,
  toughness: 60, weaknesses: ['Physical', 'Ice'], atk: 300,
}

const actionOf = (n: Node): string => String(n.payload?.action ?? '')
const isBronyaOrGunner = (n: Node): boolean =>
  String(n.source ?? '').startsWith('Bronya') || String(n.source ?? '').startsWith('Silvermane')

export default (): Case[] => {
  const cases: Case[] = []

  // ---- variant title -> authored behavior ------------------------------------------------
  for (const boss of BOSSES) {
    const variant = enemyBehavior(boss)
    const base = enemyBehavior(boss.replace(/ \(Boss\)$/, ''))
    cases.push(raw(
      `enemy behavior resolves the raw MoC variant title: ${boss}`,
      !!variant && !!base && variant.abilities.map(a => a.id).join(',') === base.abilities.map(a => a.id).join(','),
      `${variant?.abilities.length ?? 0} abilities`,
    ))
  }

  const stage1 = endgameStage('MoC', '1.0', 'Stage_1')
  const cardNames = [...new Set((stage1?.rooms ?? []).flatMap(r => r.enemies.map(e => e.name)))]
  const unresolved = cardNames.filter(name => !enemyBehavior(name))
  cases.push(raw(
    'every MoC 1.0 Stage 1 enemy card resolves an authored behavior',
    unresolved.length === 0,
    unresolved.join(', ') || `${cardNames.length} names`,
  ))

  // ---- raw MoC 1.0 boss values (not the Complete/Illusion kits) -----------------------------
  const cocolia = enemyBehavior('Cocolia (Boss)')
  const icyWind = cocolia?.abilities.find(a => a.id === 'cocolia_icywind')
  const hasReverb = cocolia?.abilities.some(a => a.id === 'cocolia_reverb')
  cases.push(raw(
    'Cocolia (Boss) uses raw Boss values: Icy Wind 200%, no Complete-only Reverberating Ice',
    (icyWind?.effects[0] as { mult?: number } | undefined)?.mult === 2.0 && !hasReverb,
    `icy=${(icyWind?.effects[0] as { mult?: number } | undefined)?.mult} reverb=${!!hasReverb}`,
  ))

  const svarog = enemyBehavior('Svarog (Boss)')
  const embrace = svarog?.abilities.find(a => a.id === 'svarog_embrace')
  const embraceAtrophy = embrace?.effects.find(e => e.op === 'atrophy') as { fromMaxHp?: number } | undefined
  cases.push(raw(
    'Svarog (Boss) Oppressive Embrace is 50% target Max HP, not a 300% ATK hit',
    embraceAtrophy?.fromMaxHp === 0.5,
    JSON.stringify(embrace?.effects),
  ))

  const gepard = enemyBehavior('Gepard (Boss)')
  cases.push(raw(
    'Gepard (Boss) does not carry the Complete-only Tit for Tat counter',
    !!gepard && !gepard.abilities.some(a => a.id === 'gepard_retaliate'),
    (gepard?.abilities ?? []).map(a => a.id).join(','),
  ))

  // ---- Bronya "Combat Redeployment" = one real Extra Action -------------------------------
  const battle = run({
    team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
    enemy: [[bronya, gunner]],
    cycles: 4,
    seed: 7,
  })
  const starts = all(battle, 'ACTION_START').filter(isBronyaOrGunner)
  const redeployAt = starts.findIndex(n => actionOf(n) === 'bronya_redeploy')
  const afterRedeploy = redeployAt >= 0 ? starts.slice(redeployAt + 1) : []
  const gunnerExtra = afterRedeploy.find(n => String(n.source ?? '').startsWith('Silvermane') && n.payload?.extra === true)
  const extraEvents = all(battle, 'EXTRA_TURN').filter(n => String(n.payload?.action) === 'enemy_extra_action')
  const advanceEvents = all(battle, 'ACTION_ADVANCE').filter(n => String(n.target ?? '').startsWith('Silvermane'))

  cases.push(raw(
    'Bronya Combat Redeployment grants a real Extra Action to one non-Bronya ally',
    redeployAt >= 0 && !!gunnerExtra && extraEvents.length > 0
      && extraEvents.every(n => !String(n.source ?? '').startsWith('Bronya')),
    `redeploy=${redeployAt} gunnerExtra=${!!gunnerExtra} extras=${extraEvents.length}`,
  ))
  cases.push(raw(
    'Combat Redeployment no longer fakes an Extra Turn with 100% Action Advance',
    advanceEvents.length === 0,
    `advances=${advanceEvents.length}`,
  ))
  cases.push(raw(
    'the immediate ally acts before its next normal AV turn',
    afterRedeploy[0]?.payload?.extra === true && String(afterRedeploy[0]?.source ?? '').startsWith('Silvermane'),
    afterRedeploy.slice(0, 2).map(n => `${n.source}:${actionOf(n)}:${String(n.payload?.extra ?? false)}`).join(' | '),
  ))

  // ---- raw "Dispels all debuffs on a friendly unit except Bronya" ---------------------------
  {
    const b = prepareBattle({
      team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
      enemy: { ...bronya, hp: 4_000_000 },
      enemyWaves: [[{ ...bronya, hp: 4_000_000 }, gunner]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const br = b.units().find(u => u.name.startsWith('Bronya'))!
    const gun = b.units().find(u => u.name.startsWith('Silvermane'))!
    b.addBuff(gun, { id: 'probe_def_down', name: 'DEF Reduced', mods: [{ stat: 'defRed', value: 0.2 }], turns: 2, debuff: true } as never)
    enemyRuntimeOf(br).patternIndex = 2 // bronya_redeploy
    const mark = b.logger.events.length
    b.takeTurn(br)
    const evs = b.logger.events.slice(mark) as Array<{ type: string; source?: string; target?: string; payload?: Record<string, unknown> }>
    const dispelled = evs.find(e => e.type === 'DISPELLED' && e.target === gun.name && e.payload?.id === 'probe_def_down')
    const extra = evs.find(e => e.type === 'EXTRA_TURN' && String(e.payload?.action) === 'enemy_extra_action' && e.source === gun.name)
    cases.push(raw(
      'Bronya Combat Redeployment dispels the chosen ally debuffs (DISPELLED event)',
      !!dispelled && gun.buffs.every(x => x.id !== 'probe_def_down'),
      dispelled ? `${dispelled.target}:${String(dispelled.payload?.id)}` : 'no DISPELLED',
    ))
    cases.push(raw(
      'the dispelled ally is the one that takes the Extra Action',
      !!extra && !!dispelled,
      `extra=${String(extra?.source ?? 'none')}`,
    ))
  }

  // ---- Svarog: Restrained mark drives Disabling Field + break removal ------------------------
  {
    const b = prepareBattle({
      team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
      enemy: { name: 'Svarog (Boss)', count: 1, hp: 9_000_000, spd: 120, level: 80, toughness: 30, weaknesses: ['Fire', 'Lightning', 'Wind'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const sv = b.units().find(u => u.name.startsWith('Svarog'))!
    const heroes = b.allies('ally').filter(u => u.kind === 'char')
    const marked = heroes[1]!
    b.addBuff(marked, { id: 'svarog_restrain', name: 'Restrained', mods: [], turns: 2, debuff: true } as never)
    enemyRuntimeOf(sv).patternIndex = 3 // svarog_field
    const mark = b.logger.events.length
    b.takeTurn(sv)
    const sel = (b.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .find(e => e.type === 'TARGET_SELECTED')
    cases.push(raw(
      'Svarog Disabling Field hits the Restrained hero, not the aggro draw',
      sel?.payload?.mode === 'marked' && String(sel?.payload?.reason ?? '') === 'ability_mark:svarog_restrain',
      `${String(sel?.payload?.mode)}/${String(sel?.payload?.reason)}`,
    ))

    const hero = b.allies('ally')[0]!
    const other = b.allies('ally')[1]!
    b.addBuff(other, { id: 'svarog_restrain', name: 'Restrained', mods: [], turns: 2, debuff: true } as never)
    const mark2 = b.logger.events.length
    b.hit(hero, sv, { type: 'basic', elem: 'Fire', mult: 0.01, toughDmg: 99, canCrit: false, label: 'Break probe' })
    const dispelled = (b.logger.events.slice(mark2) as Array<{ type: string; target?: string; payload?: Record<string, unknown> }>)
      .find(e => e.type === 'DISPELLED' && e.target === other.name && e.payload?.id === 'svarog_restrain')
    cases.push(raw(
      'Svarog Weakness Break dispels Restrain from the target',
      sv.broken === true && !!dispelled && other.buffs.every(x => x.id !== 'svarog_restrain'),
      `broken=${String(sv.broken)} dispel=${!!dispelled}`,
    ))
  }

  // ---- raw "Freeze the target (150% ATK Delayed DMG)" --------------------------------------
  {
    const b = prepareBattle({
      team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
      enemy: { name: 'Cocolia (Boss)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Fire'], atk: 1000 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const co = b.units().find(u => u.side === 'enemy' && u.name.startsWith('Cocolia'))!
    const hero = b.allies('ally')[0]!
    const hoarfrost = enemyBehavior('Cocolia (Boss)')!.abilities.find(a => a.id === 'cocolia_hoarfrost')!
    executeEnemyAbility(b, co, hoarfrost, [hero])
    const frozen = hero.dots.find(d => d.kind === 'Freeze') as { baseDmg?: number } | undefined
    const mark = b.logger.events.length
    b.takeTurn(hero)
    const frozenDmg = (b.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>)
      .find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Frozen Additional DMG')
    cases.push(raw(
      'Cocolia Hoarfrost Freeze carries 150% ATK delayed DMG',
      frozen?.baseDmg === 1500 && Number(frozenDmg?.payload?.amount ?? 0) > 0,
      `base=${frozen?.baseDmg} dealt=${String(frozenDmg?.payload?.amount ?? 0)}`,
    ))
  }

  // ---- Gepard Garrison Aura Field: Barrier nullifies DMG except DoT, then breaks -------------
  {
    const b = prepareBattle({
      team: [{ kitId: 'gepard', energyStartFrac: 1 }, { kitId: 'natasha', energyStartFrac: 1 }],
      enemy: { name: 'Gepard (Boss)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 100, weaknesses: ['Physical'], atk: 100 },
      enemyWaves: [[{ name: 'Gepard (Boss)', count: 1, hp: 4_000_000, spd: 100, level: 80, toughness: 100, weaknesses: ['Physical'], atk: 100 }, gunner]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const gp = b.units().find(u => u.side === 'enemy' && u.name.startsWith('Gepard'))!
    const gun = b.units().find(u => u.side === 'enemy' && u.name.startsWith('Silvermane'))!
    const hero = b.allies('ally')[0]!
    const garrison = enemyBehavior('Gepard (Boss)')!.abilities.find(a => a.id === 'gepard_garrison')!
    executeEnemyAbility(b, gp, garrison, [])
    const hp0 = gun.hp
    b.hit(hero, gun, { type: 'basic', mult: 5, canCrit: false, toughDmg: 0, label: 'Barrier probe' })
    const blocked = gun.hp === hp0 && !gun.buffs.some(x => (x as { barrier?: boolean }).barrier)
    executeEnemyAbility(b, gp, garrison, [])
    const hp1 = gun.hp
    b.applyDot(gun, { kind: 'Burn', elem: 'Fire', turns: 2, baseDmg: 5000, sourceUnit: hero } as never)
    b.takeTurn(gun)
    const dotBypass = gun.hp < hp1 && gun.buffs.some(x => (x as { barrier?: boolean }).barrier)
    cases.push(raw(
      'Garrison Aura Field Barrier nullifies direct DMG then breaks on the attack',
      blocked,
      `hp=${hp0}->${gun.hp} barrier=${gun.buffs.some(x => (x as { barrier?: boolean }).barrier)}`,
    ))
    cases.push(raw(
      'Barrier does not block DoT and survives it',
      dotBypass,
      `hp=${hp1}->${gun.hp}`,
    ))
  }

  // ---- raw Entanglement "Delayed DMG Per Stack" ---------------------------------------------
  {
    const b = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: 'Sky-Shrouding Stardevourer Swarm', count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Quantum'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    b.initBattle()
    const sw = b.units().find(u => u.side === 'enemy')!
    const hero = b.allies('ally')[0]!
    const venom = enemyBehavior('Sky-Shrouding Stardevourer Swarm')!.abilities.find(a => a.id === 'swarmK_venom')!
    executeEnemyAbility(b, sw, venom, [hero])
    const first = hero.dots.find(d => d.kind === 'Entanglement') as { baseDmg?: number; stacks?: number } | undefined
    const delay = (b.logger.events as Array<{ type: string; targetId?: string; payload?: Record<string, unknown> }>)
      .find(e => e.type === 'ACTION_DELAY' && e.targetId === hero.id)
    executeEnemyAbility(b, sw, venom, [hero])
    const merged = hero.dots.filter(d => d.kind === 'Entanglement')
    cases.push(raw(
      'Stardevourer Radiating Venom Entanglement carries 60% ATK per stack',
      first?.baseDmg === 60,
      `base=${first?.baseDmg} stacks=${String(first?.stacks)}`,
    ))
    cases.push(raw(
      'Entanglement stacks merge onto one status instead of duplicating',
      merged.length === 1 && (merged[0] as { stacks?: number }).stacks === 2,
      `dots=${merged.length} stacks=${String((merged[0] as { stacks?: number } | undefined)?.stacks)}`,
    ))
    cases.push(raw(
      'entangle delay uses the raw 50%',
      Number(delay?.payload?.pct ?? 0) === 0.5,
      `pct=${String(delay?.payload?.pct ?? 'none')}`,
    ))

    const dawn = enemyBehavior("Dawn's Left Hand")!.abilities.find(a => a.id === 'dawn_visit')!
    const d = prepareBattle({
      team: [{ kitId: 'gepard', stats: { hp: 9000, atk: 1000, def: 900, spd: 100 }, energyStartFrac: 1 }],
      enemy: { name: "Dawn's Left Hand", count: 1, hp: 9_000_000, spd: 100, level: 80, toughness: 120, weaknesses: ['Quantum'], atk: 100 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    d.initBattle()
    const dA = d.units().find(u => u.side === 'enemy')!
    const dH = d.allies('ally')[0]!
    executeEnemyAbility(d, dA, dawn, [dH])
    const dawnDot = dH.dots.find(x => x.kind === 'Entanglement') as { baseDmg?: number } | undefined
    cases.push(raw(
      "Dawn's Left Hand Entanglement is 50% ATK per stack",
      dawnDot?.baseDmg === 50,
      `base=${dawnDot?.baseDmg}`,
    ))
  }

  return cases
}
