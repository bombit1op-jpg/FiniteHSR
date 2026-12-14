/**
 * Robin • Summeretto (Remembrance): Vibes economy, Summer Songbirds summoning, Fever entry and the
 * Fever countdown action. Every Vibes/Groove move must be a structured RESOURCE_CHANGED event named
 * after the ability that caused it, and the countdown must be its own action card named after the
 * Memosprite Talent "A Warble of Wings".
 */
import { prepareBattle } from '../../src/core/battle'
import { case_, type Case } from '../suites'

export default (): Case[] => {
  const out: Case[] = []
  const sim = prepareBattle({
    team: [
      { kitId: 'robin_summeretto', traces: false },
      { kitId: 'castorice', traces: false },
    ],
    enemy: { name: 'C83 Foe', count: 1, hp: 9_000_000, spd: 50, level: 80, toughness: 300, weaknesses: ['Wind', 'Quantum'], res: {}, atk: 100 },
    cycles: 2, seed: 7, log: { debug: 7 },
  } as never)
  sim.initBattle()
  const u = sim.roster.find(x => x.kitId === 'robin_summeretto')!
  const partner = sim.roster.find(x => x.kitId === 'castorice')!
  const foe = sim.livingEnemiesOf(u)[0]!
  const kit = sim.kits.get('robin_summeretto')!
  const rt = sim.rt(u) as { vibes?: number; members?: number; fever?: boolean; cdId?: string }
  const resEvents = (since: number) => sim.logger.events.slice(since)
    .filter((e: any) => e.type === 'RESOURCE_CHANGED' && String(e.payload?.resource) === 'Vibes')

  sim.spendSp(1)
  const atSkill = sim.logger.events.length
  kit.perform!(sim, u, { kind: 'skill' }, sim.rt(u))
  const bird = sim.roster.find(x => x.name === 'Summer Songbirds')
  const skillVibes = resEvents(atSkill)
  out.push(case_('C83.SUMMON Skill summons Summer Songbirds and reports 6 Vibes as "Summer Strums the Soul"',
    !!bird && rt.vibes === 6 && rt.members === 2 &&
    skillVibes.length === 1 && Number(skillVibes[0].payload.amount) === 6 &&
    String(skillVibes[0].payload.reason) === 'Summer Strums the Soul',
    `bird=${!!bird} vibes=${rt.vibes} members=${rt.members} events=${JSON.stringify(skillVibes.map((e: any) => e.payload))}`))

  const atGain = sim.logger.events.length
  for (let i = 0; i < 6; i++) kit.onAfterAttack!(sim, partner, foe, 'skill', sim.rt(partner), 100)
  const gainEvents = resEvents(atGain)
  const countdown = sim.roster.find(x => x.kind === 'timer')
  out.push(case_('C83.FEVER 12 Vibes summon Drummie+Paddie and start Fever in the same turn',
    rt.vibes === 12 && rt.members === 3 && rt.fever === true && u.buffs.some(b => b.id === 'rsu_zone'),
    `vibes=${rt.vibes} members=${rt.members} fever=${rt.fever}`))
  out.push(case_('C83.VIBES every ally attack adds Vibes through "Wings Heed No Borders"',
    gainEvents.length === 6 && gainEvents.every((e: any) => String(e.payload.reason) === 'Wings Heed No Borders' && Number(e.payload.amount) === 1),
    JSON.stringify(gainEvents.map((e: any) => e.payload))))
  out.push(case_('C83.COUNTDOWN Fever countdown appears at SPD 140',
    !!countdown && countdown.name === 'Fever Countdown' && Math.round(countdown.base.spd) === 140,
    `unit=${countdown?.name ?? 'none'} spd=${countdown?.base.spd ?? '-'}`))

  const feverStart = sim.logger.events.filter((e: any) => e.type === 'ACTION_START' && String(e.payload?.action ?? e.payload?.abilityName) === 'Wings Heed No Borders')
  const ccBuff = u.buffs.find(b => b.id === 'rsu_fever_cc')
  const birdCc = bird?.buffs.find(b => b.id === 'rsu_fever_cc')
  const departed = (sim as any).turns.departed(u) === true
  const timerDeparted = !!countdown && (sim as any).turns.departed(countdown) === false
  out.push(case_('C83.TRIGGER Fever entry resolves a triggered "Wings Heed No Borders" action',
    feverStart.length === 1, `starts=${feverStart.length}`))
  out.push(case_('C83.CC Fever grants CC immunity to Robin and the Songbirds and parks Robin off the order',
    !!ccBuff && ccBuff.mods.some(m => m.stat === 'controlRes' && m.value >= 1) &&
    !!birdCc && departed && timerDeparted,
    `robin cc=${!!ccBuff} bird cc=${!!birdCc} departed=${departed} timer=${timerDeparted}`))

  const atCd = sim.logger.events.length
  const before = rt.vibes ?? 0
  kit.onCcEnd!(sim, u, sim.rt(u))
  const cdEvents = sim.logger.events.slice(atCd)
  const start = cdEvents.find((e: any) => e.type === 'ACTION_START')
  const loss = resEvents(atCd).find((e: any) => e.payload.action === 'lose')
  const cut = Math.max(12, Math.round(before * 0.5))
  out.push(case_('C83.CCEND countdown turn is the "A Warble of Wings (Fever Countdown)" action',
    !!start && String(start.payload?.abilityName) === 'A Warble of Wings (Fever Countdown)' &&
    !!cdEvents.find((e: any) => e.type === 'ACTION_END'),
    `start=${String(start?.payload?.abilityName ?? 'none')}`))
  out.push(case_('C83.CCEND deducts 50% of Vibes with the 12-point floor and reports a Vibes loss event',
    rt.vibes === Math.max(0, before - cut) && !!loss &&
    Number(loss.payload.amount) === cut && String(loss.payload.reason) === 'A Warble of Wings (Fever Countdown)',
    `vibes=${rt.vibes} cut=${cut} event=${JSON.stringify(loss?.payload ?? null)}`))

  return out
}
