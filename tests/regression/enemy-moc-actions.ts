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
import { enemyBehavior } from '../../src/core/enemy'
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

  return cases
}
