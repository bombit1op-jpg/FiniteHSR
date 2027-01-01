/**
 * P1.28 Extra Turn: pins the shared `grantExtraTurn`/`releaseAsExtraTurn` contract against the
 * canonical `docs/combat_mechanics/Extra Turn.md`: no AV consumption or actor bleed, no Ultimate in
 * an ordinary extra turn (Hark!'s explicit insertion excepted), dead recipients cancelled, and a
 * stable action identity attached to the EXTRA_TURN marker itself.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type EnemySpec } from '../../src/core/battle'
import { REPO_ROOT, t, type Case } from '../suites'

const enemy: EnemySpec = { name: 'Elite', count: 1, hp: 1_000_000, spd: 90, level: 95, toughness: 30, weaknesses: ['Quantum'], atk: 100, }
const stats = { hp: 8000, atk: 2000, def: 1000, spd: 120 } as const

type ExtraEvent = {
  type: string
  source?: string
  sourceId?: string
  targetId?: string
  combatActionId?: string
  attackId?: string
  parentActionId?: string
  actionCategory?: string
  payload?: Record<string, unknown>
}

export default (): Case[] => {
  const cases: Case[] = []
  const doc = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Extra Turn.md'), 'utf8')
  cases.push(t.eq('P1.28.DATA.001 Extra Turn canon source rules',
    {
      noUlt: /During this extra turn, no Ultimate can be used/.test(doc),
      av: /position on the action bar will not be affected/.test(doc),
      order: /queued and performed in the order that they are triggered/.test(doc),
      noTick: /status effects will not tick down/.test(doc),
      hark: /in which they can insert the use of their Ultimate/.test(doc),
    },
    { noUlt: true, av: true, order: true, noTick: true, hark: true }))

  const s = prepareBattle({
    team: [{ kitId: 'seele', ...stats }, { kitId: 'asta', ...stats }],
    enemy, cycles: 1, seed: 11, log: { debug: 5 },
  })
  s.initBattle()
  const seele = s.roster.find(u => u.kitId === 'seele')!
  const asta = s.roster.find(u => u.kitId === 'asta')!
  s.setCurrentActor(asta)
  seele.energy = seele.maxEnergy
  s.addBuff(seele, { id: 'p128_extra', name: 'p128_extra', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 2 })

  const probe = prepareBattle({
    team: [{ kitId: 'seele', ...stats }, { kitId: 'asta', ...stats }],
    enemy, cycles: 1, seed: 15, log: { debug: 5 },
  })
  probe.initBattle()
  const probeSeele = probe.roster.find(u => u.kitId === 'seele')!
  const probeAsta = probe.roster.find(u => u.kitId === 'asta')!
  probe.setCurrentActor(probeSeele)
  probe.addBuff(probeAsta, { id: 'p128_extra', name: 'p128_extra', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 2 })
  const av = probeAsta.av

  const parent = s.actionContext.nextActionIds('probeParent')
  const parentAct = s.actionContext.beginAction()
  s.actionContext.push({
    combatActionId: parent.combatActionId,
    attackId: parent.attackId,
    actionId: parentAct,
    actionCategory: 'system',
    source: 'Probe',
    sourceId: 'probe',
    abilityName: 'Probe',
  })
  s.grantExtraTurn(seele)
  s.actionContext.pop()

  const extra = (s.logger.events as unknown as ExtraEvent[]).filter(e => e.type === 'EXTRA_TURN')
  const marker = extra.find(e => e.targetId === seele.id)
  cases.push(t.eq('P1.28.EXEC.001 grantExtraTurn attaches IDs to its own EXTRA_TURN marker',
    marker && {
      combatActionId: !!marker.combatActionId,
      attackId: !!marker.attackId,
      parentActionId: marker.parentActionId,
      actionCategory: marker.actionCategory,
      sourceId: marker.sourceId,
      targetId: marker.targetId,
    },
    { combatActionId: true, attackId: true, parentActionId: parent.combatActionId, actionCategory: 'extraTurn', sourceId: seele.id, targetId: seele.id }))
  probe.grantExtraTurn(probeAsta)
  cases.push(t.eq('P1.28.EXEC.002 grantExtraTurn leaves AV, actor, and status turns untouched',
    { av: probeAsta.av, actor: probe.currentActor?.id, turns: probeAsta.buffs.find(b => b.id === 'p128_extra')?.turns },
    { av, actor: probeSeele.id, turns: 2 }))
  cases.push(t.eq('P1.28.EXEC.003 ordinary Extra Turn does not consume full Energy on an Ultimate',
    { energy: seele.energy, max: seele.maxEnergy },
    { energy: seele.maxEnergy, max: seele.maxEnergy }))

  const allowed = prepareBattle({
    team: [{ kitId: 'seele', ...stats }], enemy, cycles: 1, seed: 12, log: { debug: 5 },
  })
  allowed.initBattle()
  const allowedSeele = allowed.roster.find(u => u.kitId === 'seele')!
  allowedSeele.energy = allowedSeele.maxEnergy
  allowed.grantExtraTurn(allowedSeele, true)
  const ultCost = (allowed.logger.events as unknown as ExtraEvent[]).some(e =>
    e.type === 'ENERGY_LOSS' && e.payload?.reason === 'ult_cost')
  cases.push(t.eq('P1.28.EXEC.004 Hark-style opt-in permits an inserted Ultimate with normal payment',
    { energySpent: allowedSeele.energy < allowedSeele.maxEnergy, ultCost },
    { energySpent: true, ultCost: true }))

  const dead = prepareBattle({
    team: [{ kitId: 'seele', ...stats }], enemy, cycles: 1, seed: 13, log: { debug: 5 },
  })
  dead.initBattle()
  const deadSeele = dead.roster.find(u => u.kitId === 'seele')!
  deadSeele.dead = true
  const spBefore = dead.sp()
  dead.grantExtraTurn(deadSeele)
  const deadEvents = dead.logger.events as unknown as ExtraEvent[]
  cases.push(t.eq('P1.28.EXEC.005 dead Extra Turn recipient is cancelled',
    {
      cancelled: deadEvents.some(e => e.type === 'ACTION_CANCELLED' && e.targetId === deadSeele.id),
      granted: deadEvents.some(e => e.type === 'EXTRA_TURN' && e.targetId === deadSeele.id),
      sp: dead.sp(),
    },
    { cancelled: true, granted: false, sp: spBefore }))

  const released = prepareBattle({
    team: [{ kitId: 'asta', ...stats }], enemy, cycles: 1, seed: 14, log: { debug: 5 },
  })
  released.initBattle()
  const releaser = released.roster.find(u => u.kitId === 'asta')!
  released.releaseAsExtraTurn(releaser, { kind: 'basic' })
  const releasedEvents = released.logger.events as unknown as ExtraEvent[]
  const releaseMarker = releasedEvents.find(e => e.type === 'EXTRA_TURN' && e.targetId === releaser.id)
  cases.push(t.eq('P1.28.LOG.001 releaseAsExtraTurn emits an identified EXTRA_TURN marker',
    {
      marker: !!releaseMarker,
      combatActionId: !!releaseMarker?.combatActionId,
      actionCategory: releaseMarker?.actionCategory,
      ability: releaseMarker?.payload?.ability,
      extraRelease: released.rt(releaser).extraRelease,
    },
    { marker: true, combatActionId: true, actionCategory: 'extraTurn', ability: 'Re-issued Action', extraRelease: false }))

  released.releaseAsExtraTurn(releaser, { kind: 'basic' })
  const releaseBefore = releasedEvents.length
  releaser.dead = true
  released.releaseAsExtraTurn(releaser, { kind: 'basic' })
  const afterCancel = (released.logger.events as unknown as ExtraEvent[]).slice(releaseBefore)
  cases.push(t.eq('P1.28.EXEC.006 dead re-issued action is cancelled',
    {
      cancelled: afterCancel.some(e => e.type === 'ACTION_CANCELLED' && e.targetId === releaser.id),
      granted: afterCancel.some(e => e.type === 'EXTRA_TURN' && e.targetId === releaser.id),
    },
    { cancelled: true, granted: false }))

  const src = prepareBattle({
    team: [{ kitId: 'evernight', ...stats, eidolon: 0 }],
    enemy, cycles: 1, seed: 15, log: { debug: 5 },
  })
  src.initBattle()
  const srcNight = src.roster.find(u => u.kitId === 'evernight')!
  const srcEvey = src.find(`evey_${srcNight.id}`)!
  src.setCurrentActor(srcNight)
  src.fireAllyMemospriteAct(srcEvey)
  const srcGains = (src.logger.events as unknown as ExtraEvent[]).filter(e => e.type === 'ENERGY_GAIN' && e.targetId === srcNight.id)
  const srcGain = srcGains[srcGains.length - 1]
  cases.push(t.eq('P1.28.EXEC.007 memosprite-hook energy credits the acting summon and restores prior actor',
    { source: srcGain?.source, actor: src.currentActor?.id },
    { source: 'Evey', actor: srcNight.id }))

  const seq = prepareBattle({
    team: [
      { kitId: 'yukong', stats: { hp: 10000, atk: 2000, def: 600, spd: 200 }, eidolon: 0 },
      { kitId: 'evernight', eidolon: 0 },
    ],
    enemy: { name: 'Elite', count: 1, hp: 6_000_000, spd: 90, level: 120, toughness: 300, weaknesses: ['Imaginary'], atk: 800 },
    cycles: 3, seed: 7, log: { debug: 5 },
  })
  seq.initBattle()
  seq.loop()
  seq.logger.dispose()
  const seqNight = seq.roster.find(u => u.kitId === 'evernight')!
  const seqGains = (seq.logger.events as unknown as ExtraEvent[])
    .filter(e => e.type === 'ENERGY_GAIN' && e.targetId === seqNight.id)
    .map(e => ({ source: e.source, n: Number(e.payload?.n) }))
  const seqFound = seqGains.some((g, i) =>
    g.source === 'Evey' && g.n === 5 &&
    seqGains[i + 1]?.source === 'Evernight' && seqGains[i + 1]?.n === 30 &&
    seqGains[i + 2]?.source === 'Evernight' && seqGains[i + 2]?.n === 5)
  cases.push(t.eq('P1.28.EXEC.008 nested summon action does not leak actor into Skill energy',
    { seqFound }, { seqFound: true }))

  return cases
}
