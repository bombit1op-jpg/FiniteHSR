import { prepareBattle } from '../../src/core/battle'
import { buffSum } from '../../src/core/combat/StatResolver'
import { aggregateCombatActions, collectSnapshots } from '@/entities/combat-log'
import { kitById } from '../../src/core/kits'
import { case_, type Case } from '../suites'

/** §P4 ally-called Assist Skill (Himeko • Nova). The engine routes it as a first-class
 *  `{kind:'assist'}` Action that replaces the actor's turn, and the provider kit resolves it.
 *  Invariants that are easy to get wrong:
 *   1. Companion Protocol is entered ONLY when a listed ally uses the Assist Skill — never at
 *      field entry (the old `onStart` grant is removed).
 *   2. The two protocols are mutually exclusive: switching clears the previous one's buffs and
 *      KEEPS its charge.
 *   3. The Starblazer's launch is a Skill (canon: "considered as Himeko • Nova using her Skill"),
 *      so every hit must carry `attackType: 'skill'`.
 *   4. The user regenerates exactly 4 flat Energy (Talent #3) and gains the "Hark!" Extra Turn.
 *   5. A Special Effect launches the Starblazer at most `assist_a8` (=2) times per battle, and the
 *      count resets after Nova's Ultimate. */

const stats = { hp: 8000, atk: 3000, def: 1000, spd: 120 } as const

const foe = (count: number) => ({
  name: 'Foe', count, hp: 50_000_000, spd: 100, level: 80, toughness: 180,
  weaknesses: ['Fire'] as never, atk: 60,
})

/** debug:5 so `logger.events` records HIT_START / ENERGY_GAIN (MIN_DEBUG 2/3). */
const battle = (enemies = 1) => prepareBattle({
  team: [
    { kitId: 'himeko_nova', ...stats },
    { kitId: 'danheng', ...stats },
    { kitId: 'march7th', ...stats },
    { kitId: 'bronya', ...stats },
  ],
  enemy: foe(enemies), cycles: 1, seed: 11, log: { debug: 5 },
})

const kit = kitById('himeko_nova')!
const find = (s: ReturnType<typeof prepareBattle>, id: string) => s.roster.find(x => x.kitId === id)!

export default (): Case[] => {
  const cases: Case[] = []

  // ---- 1. protocol entered only on Assist use; offering policy ----
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const m = find(s, 'march7th')
    const br = find(s, 'bronya')
    const ctx = s.rt(nova)

    cases.push(case_('no Companion Protocol at field entry', ctx.protocol === undefined, `protocol=${ctx.protocol}`))
    cases.push(case_('no protocol buffs at field entry',
      !s.hasBuff(nova, 'hn_verdict') && !s.hasBuff(nova, 'hn_decimation') && !s.hasBuff(br, 'hn_decimation')))
    cases.push(case_('Talent grants 1 Assist use at E0', Number(ctx.assist) === 1, `assist=${ctx.assist}`))
    cases.push(case_('Runtime displays Assist uses/cap and trigger counters',
      Number(ctx.assistCap) === 1 && Number(ctx.assistFreeLeft) === 2
        && Number(ctx.verdictLeft) === 2 && Number(ctx.decimationLeft) === 9,
      `cap=${String(ctx.assistCap)} freeLeft=${String(ctx.assistFreeLeft)} verdictLeft=${String(ctx.verdictLeft)} decimationLeft=${String(ctx.decimationLeft)}`))

    cases.push(case_('a Verdict giver is offered the Assist Skill', s.events.assistOffered(d)))
    cases.push(case_('a Decimation giver is offered the Assist Skill', s.events.assistOffered(m)))
    cases.push(case_('a non-giver ally is offered the granted Assist Skill', s.events.assistOffered(br)))
    cases.push(case_('Nova is offered her own Assist Skill', s.events.assistOffered(nova)))
    const held = ctx.assist
    ctx.assist = 0
    cases.push(case_('no offer once the Assist uses are spent', !s.events.assistOffered(d), `assist=${ctx.assist}`))
    ctx.assist = held
  }

  // ---- 2. resolve an ally's Assist Skill: Verdict, pool spend, flat 4 Energy, Hark! ----
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const br = find(s, 'bronya')
    const ctx = s.rt(nova)
    const hpBefore = s.allies('enemy').reduce((n, e) => n + e.hp, 0)
    const mark = s.logLines.length

    s.performAbility(kitById('danheng')!, d, { kind: 'assist' }, s.rt(d))
    const seg = s.logLines.slice(mark)

    cases.push(case_('assist run is accepted (provider kit resolved it)',
      s.events.assistOffered(d) || seg.length > 0, `lines=${seg.length}`))
    cases.push(case_('Starblazer launch happened', seg.some(l => /Assist Skill: Trailblaze, By Your Side \(Dan Heng\)/.test(l))))
    cases.push(case_('Verdict entered, Decimation never applied',
      ctx.protocol === 'verdict' && s.hasBuff(nova, 'hn_verdict') && !s.hasBuff(nova, 'hn_decimation') && !s.hasBuff(br, 'hn_decimation'),
      `protocol=${ctx.protocol}`))
    cases.push(case_('exactly one Assist use spent', Number(ctx.assist) === 0, `assist=${ctx.assist}`))
    cases.push(case_('user regenerates exactly 4 flat Energy', s.logger.events.some(e =>
      e.type === 'ENERGY_GAIN' && e.payload?.targetId === d.id && e.payload?.flat === true && Number(e.payload?.n) === 4)))
    cases.push(case_('Hark! grants the user an Extra Turn', seg.some(l => /Dan Heng gains an Extra Turn/.test(l))))
    cases.push(case_('every launch hit is typed as a Skill', s.logger.events.some(e =>
      e.type === 'HIT_START' && e.attackType === 'skill' && /Trailblaze, By Your Side \(Dan Heng\)/.test(String(e.payload?.label)))))
    cases.push(case_('the launch damages the enemy', s.allies('enemy').reduce((n, e) => n + e.hp, 0) < hpBefore))
  }

  // ---- 3. mutual exclusion + charge kept when the protocol switches (2 enemies -> Decimation) ----
  {
    const s = battle(2)
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const m = find(s, 'march7th')
    const ctx = s.rt(nova)
    ctx.assist = 2

    s.events.runAssist(d)
    cases.push(case_('first Assist enters Verdict', ctx.protocol === 'verdict' && s.hasBuff(nova, 'hn_verdict'), `protocol=${ctx.protocol}`))
    ctx.charge = 5

    // All allies may use the granted Assist Skill; protocol switches only when a Companion uses it.
    cases.push(case_('after Verdict, all allies with a remaining use are still offered the Assist Skill',
      s.events.assistOffered(m) && s.events.assistOffered(d)))
    cases.push(case_('switching to Decimation is accepted', s.events.runAssist(m)))
    cases.push(case_('switch clears Verdict and applies Decimation to every ally',
      ctx.protocol === 'decimation' && !s.hasBuff(nova, 'hn_verdict') && !s.hasBuff(nova, 'hn_verdict_ult')
      && s.hasBuff(nova, 'hn_decimation') && s.hasBuff(d, 'hn_decimation') && s.hasBuff(m, 'hn_decimation'), `protocol=${ctx.protocol}`))
    cases.push(case_('switching keeps the previous protocol charge', Number(ctx.charge) === 5, `charge=${ctx.charge}`))
    cases.push(case_('two Assist calls spend two uses', Number(ctx.assist) === 0, `assist=${ctx.assist}`))
  }

  // ---- 4. free-launch cap (assist_a8 = 2) and its reset on Nova's Ultimate ----
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const en = s.allies('enemy')[0]
    const ctx = s.rt(nova)
    ctx.protocol = 'decimation'

    const fire = () => { ctx.charge = 8; kit.onAfterAttack!(s, d, en, 'skill', ctx); return Number(ctx.free) }
    cases.push(case_('a filled Decimation charge launches the Starblazer once', fire() === 1, `free=${ctx.free}`))
    cases.push(case_('a second charge launches again', fire() === 2, `free=${ctx.free}`))
    cases.push(case_('the free-launch count is capped at assist_a8 = 2', fire() === 2, `free=${ctx.free}`))
    cases.push(case_('remaining free Assist triggers decrement before Ultimate reset',
      Number(ctx.assistFreeLeft) === 0, `assistFreeLeft=${String(ctx.assistFreeLeft)}`))

    // the reset sits in `perform`'s Ultimate branch behind the full-energy gate
    ctx.protocol = undefined // keep post-Ult hits from refilling the counter before it is read
    nova.energy = nova.maxEnergy
    s.performAbility(kit, nova, { kind: 'ult' }, ctx)
    cases.push(case_('Nova\'s Ultimate resets the free-launch count', Number(ctx.free) === 0, `free=${ctx.free}`))
    cases.push(case_('Ultimate reset restores remaining free Assist triggers to 2',
      Number(ctx.assistFreeLeft) === 2, `assistFreeLeft=${String(ctx.assistFreeLeft)}`))
  }


  // ---- 5. Assist Skill is logged as a Skill with its real name + Nova self branch + Cerydra copy ----
  {
    const s = battle(2)
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const logStart = s.logger.events.length
    s.takeTurn(d)
    const evs = s.logger.events.slice(logStart)
    const actionStart = evs.find(e => e.type === 'ACTION_START' && e.sourceId === nova.id)
    const skillLog = actionStart?.payload?.action === 'skill'
      && actionStart?.payload?.abilityName === 'Trailblaze, By Your Side'
      && actionStart?.payload?.abilityId === '151022'
      && actionStart?.payload?.assist === true
      && actionStart?.payload?.assistUserId === d.id
    cases.push(case_('Assist Skill card belongs to Nova, logs as a Skill with real name/id + assist tag payload', skillLog,
      `actor=${String(actionStart?.sourceId)} action=${String(actionStart?.payload?.action)} name=${String(actionStart?.payload?.abilityName)} id=${String(actionStart?.payload?.abilityId)}`))
    cases.push(case_('Assist Skill hit is typed as Skill and uses the non-Nova branch',
      evs.some(e => e.type === 'HIT_START' && e.sourceId === nova.id && e.attackType === 'skill' && /Trailblaze, By Your Side \(Dan Heng\)/.test(String(e.payload?.label)))))
    const rec = aggregateCombatActions(s.logger.events, s, collectSnapshots(s.logger))
      .find(a => /Trailblaze, By Your Side/.test(a.abilityName))
    cases.push(case_('Combat log card is Himeko Nova action with Assist Skill tag',
      rec?.sourceName === 'Himeko • Nova' && rec.abilitySlot === 'skill' && rec.tags.includes('assistSkill'),
      `source=${rec?.sourceName} slot=${rec?.abilitySlot} tags=${rec?.tags.join(',')}`))
  }
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const ctx = s.rt(nova)
    const hpBefore = s.allies('enemy')[0]!.hp
    s.performAbility(kit, nova, { kind: 'assist' }, ctx)
    cases.push(case_('Nova can use her own stronger Assist branch', s.allies('enemy')[0]!.hp < hpBefore
      && s.logLines.some(l => /Assist Skill: Trailblaze, By Your Side \(Himeko • Nova\)/.test(l)),
      s.logLines.filter(l => /Assist Skill/.test(l)).pop()))
  }
  {
    const s = prepareBattle({
      team: [
        { kitId: 'himeko_nova', ...stats },
        { kitId: 'danheng', ...stats },
        { kitId: 'cerydra', ...stats },
      ],
      enemy: foe(1), cycles: 1, seed: 11, log: { debug: 5 },
    })
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const cy = find(s, 'cerydra')
    const crt = s.rt(cy) as { mmId?: string; peerage?: boolean; coupLock?: boolean; charge?: number }
    crt.mmId = d.id
    crt.peerage = true
    crt.charge = 3
    const mark = s.logLines.length
    s.performAbility(kitById('danheng')!, d, { kind: 'assist', abilityName: 'Trailblaze, By Your Side', abilityId: '151022' }, s.rt(d))
    const seg = s.logLines.slice(mark)
    const launches = seg.filter(l => /Assist Skill: Trailblaze, By Your Side \(Dan Heng\)/.test(l)).length
    const novaCtx = s.rt(nova)
    cases.push(case_('Cerydra Coup de Main duplicates the Assist Skill',
      seg.some(l => /Coup de Main/.test(l)) && launches === 2 && novaCtx.assist === 0,
      `launches=${launches} assist=${String(novaCtx.assist)} coup=${seg.some(l => /Coup de Main/.test(l))}`))
  }


  // ---- 6. Talent: weakness-ignore toughness + Fire break; Assist Skill energy 18 ----
  {
    const s = prepareBattle({
      team: [{ kitId: 'himeko_nova', ...stats }],
      enemy: { name: 'Stone Foe', count: 1, hp: 50_000_000, spd: 100, level: 80, toughness: 10, weaknesses: ['Physical'] as never, atk: 60 },
      cycles: 1, seed: 11, log: { debug: 5 },
    })
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const foeUnit = s.allies('enemy')[0]!
    s.performAbility(kit, nova, { kind: 'basic' }, s.rt(nova))
    cases.push(case_('Talent ignores Weakness Type for Toughness and triggers Fire Break',
      foeUnit.broken === true && foeUnit.dots.some(d => d.kind === 'Burn'),
      `broken=${foeUnit.broken} dots=${foeUnit.dots.map(d => d.kind).join(',')}`))
  }
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    nova.energy = 0
    const mark = s.logger.events.length
    s.performAbility(kitById('danheng')!, d, { kind: 'assist', abilityName: 'Trailblaze, By Your Side', abilityId: '151022' }, s.rt(d))
    const energy18 = s.logger.events.slice(mark).some(e => e.type === 'ENERGY_GAIN' && e.payload?.targetId === nova.id && Number(e.payload?.n) === 18)
    cases.push(case_('Assist Skill grants its sp_base 18 Energy to Nova', energy18, `energy=${nova.energy}`))
  }


  // ---- 7. Ultimate control flow: mid-Ult wave continuation + blocked-HP early Final Hit ----
  {
    const waveEnemy = (name: string, hp: number) => ({
      name, count: 1, hp, spd: 100, level: 80, toughness: 180, weaknesses: ['Fire'] as never, atk: 60,
    })
    const s = prepareBattle({
      team: [{ kitId: 'himeko_nova', ...stats }],
      enemy: waveEnemy('Wave Foe', 100),
      enemyWaves: [[waveEnemy('Wave Foe', 100)], [waveEnemy('Wave Foe 2', 50_000_000)]],
      cycles: 2, seed: 11, log: { debug: 5 },
    })
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    nova.energy = nova.maxEnergy
    const mark = s.logger.events.length
    s.performAbility(kit, nova, { kind: 'ult' }, s.rt(nova))
    const evs = s.logger.events.slice(mark)
    const wave2 = evs.findIndex(e => e.type === 'WAVE_START' && e.payload?.wave === 2)
    const wave2Hits = wave2 >= 0 ? evs.slice(wave2).some(e => e.type === 'HIT_START' && e.sourceId === nova.id) : false
    cases.push(case_('Nova Ultimate clears wave 1 and continues its remaining hits on wave 2',
      s.wave === 2 && wave2Hits, `wave=${s.wave} hitsAfterWave2=${wave2Hits}`))
  }
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const e = s.allies('enemy')[0]!
    s.mechanics.defenseOf(e).defense = { ...s.mechanics.defenseOf(e).defense, invulnerable: true }
    nova.energy = nova.maxEnergy
    const mark = s.logger.events.length
    s.performAbility(kit, nova, { kind: 'ult' }, s.rt(nova))
    const evs = s.logger.events.slice(mark)
    const final = evs.some(x => x.type === 'HIT_START' && x.payload?.label === 'Final Hit')
    const noBeam = !evs.some(x => /Hyperluminal Particle Beam|Orbital Annihilation Pulse/.test(String(x.payload?.label ?? '')))
    cases.push(case_('Nova Ultimate launches Final Hit immediately when enemy HP can no longer be reduced',
      final && noBeam, `final=${final} noBeam=${noBeam}`))
  }


  // ---- 8. Counter attribution: Nova Ultimate hits count for Decimation, but Nova Ultimate
  //        activation does not increment Verdict (teammates only) ----
  {
    const s = battle(2)
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const ctx = s.rt(nova)
    ctx.protocol = 'decimation'
    ctx.charge = 0
    ctx.free = 0
    nova.energy = nova.maxEnergy
    s.performAbility(kit, nova, { kind: 'ult' }, ctx)
    const decCounted = Number(ctx.charge ?? 0) > 0 || Number(ctx.free ?? 0) > 0
    cases.push(case_('Nova Ultimate hits count toward Decimation attack/Charge counter', decCounted,
      `charge=${String(ctx.charge)} free=${String(ctx.free)}`))
  }
  {
    const s = battle()
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const ctx = s.rt(nova)
    ctx.protocol = 'verdict'
    ctx.verdict = 0
    kit.onAllyUlt!(s, nova, ctx)
    const ownIgnored = Number(ctx.verdict ?? 0) === 0
    kit.onAllyUlt!(s, d, ctx)
    const allyCounted = Number(ctx.verdict ?? 0) === 1
    cases.push(case_('Nova Ultimate does not count toward Verdict ally-Ult counter', ownIgnored && allyCounted,
      `afterNova=${String(ctx.verdict)} ownIgnored=${ownIgnored}`))
  }


  // ---- 9. Triggered Special-Effect Assist is its own Himeko Nova action card ----
  {
    const s = prepareBattle({
      team: [{ kitId: 'himeko_nova', ...stats }, { kitId: 'danheng', ...stats }],
      enemy: foe(2), cycles: 1, seed: 11, log: { debug: 5 },
    })
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const ctx = s.rt(nova)
    ctx.protocol = 'decimation'
    ctx.charge = 8
    ctx.free = 0
    const mark = s.logger.events.length
    s.actionContext.turnStart(d.name, 'skill', { abilityName: 'Spear', abilityId: 'danheng_skill' }, d.id)
    s.performAbility(kitById('danheng')!, d, { kind: 'skill', abilityName: 'Spear' }, s.rt(d))
    s.actionContext.turnEnd(d.name, 'skill', d.id)
    const acts = aggregateCombatActions(s.logger.events, s, collectSnapshots(s.logger))
      .filter(a => a.events.some(e => e.eventId > (s.logger.events[mark - 1]?.eventId ?? 0)))
    const triggered = acts.filter(a => a.sourceName === 'Himeko • Nova' && /Trailblaze, By Your Side/.test(a.abilityName))
    const separate = triggered.length === 1 && triggered[0]!.tags.includes('assistSkill')
      && !acts.some(a => a.sourceName === 'Dan Heng' && a.tags.includes('assistSkill'))
    cases.push(case_('Decimation-triggered Assist Skill is a separate Himeko Nova action card',
      separate && triggered[0]!.abilityName === 'Trailblaze, By Your Side',
      `triggered=${triggered.length} tags=${triggered[0]?.tags.join(',')} acts=${acts.map(a => `${a.sourceName}:${a.abilityName}:${a.tags.join('+')}`).join(' | ')}`))
  }

  // ---- raw E4 "Let No Skyward Hand Stay Unheld" (rank id 151004, param_list [0.1]):
  // Assist Skill via the Talent applies the Talent's #2 All-Type RES PEN (20% at L10) to all allies,
  // and when Nova gains this effect her own All-Type RES PEN increases by an extra 10% (0.2 + 0.1 = 0.3). ----
  {
    const resPen = (u: { buffs: Parameters<typeof buffSum>[0] }) => buffSum(u.buffs, 'resPenAll')
    const teamAt = (eidolon: number) => ([
      { kitId: 'himeko_nova', ...stats, eidolon },
      { kitId: 'danheng', ...stats },
      { kitId: 'march7th', ...stats },
      { kitId: 'bronya', ...stats },
    ])

    const e0 = prepareBattle({ team: teamAt(0), enemy: foe(1), cycles: 1, seed: 11, log: { debug: 5 } })
    e0.initBattle()
    const nova0 = find(e0, 'himeko_nova')
    const d0 = find(e0, 'danheng')
    e0.events.runAssist(d0)
    cases.push(case_('E0 Talent RES PEN stays Nova-only after Assist',
      Math.abs(resPen(nova0) - 0.2) < 1e-9 && Math.abs(resPen(d0)) < 1e-9,
      `nova=${resPen(nova0)} ally=${resPen(d0)}`))

    const s = prepareBattle({ team: teamAt(4), enemy: foe(1), cycles: 1, seed: 11, log: { debug: 5 } })
    s.initBattle()
    const nova = find(s, 'himeko_nova')
    const d = find(s, 'danheng')
    const m = find(s, 'march7th')
    const br = find(s, 'bronya')
    cases.push(case_('E4 Talent Territory gives Nova 30% RES PEN and allies 20% without double-buffing Nova',
      Math.abs(resPen(nova) - 0.3) < 1e-9 && [d, m, br].every(a => Math.abs(resPen(a) - 0.2) < 1e-9),
      `nova=${resPen(nova)} allies=${[d, m, br].map(resPen).join(',')}`))
    s.events.runAssist(d)
    cases.push(case_('E4 Assist keeps 20% RES PEN on allies and 30% on Nova (not 50%)',
      Math.abs(resPen(nova) - 0.3) < 1e-9 && [d, m, br].every(a => Math.abs(resPen(a) - 0.2) < 1e-9),
      `nova=${resPen(nova)} allies=${[d, m, br].map(resPen).join(',')}`))

    const usesBeforeSelf = s.rt(nova).assist as number
    s.events.runAssist(nova)
    cases.push(case_('A8 Nova launching her own Assist Skill does not consume Assist uses',
      s.rt(nova).assist === usesBeforeSelf, `before=${usesBeforeSelf} after=${String(s.rt(nova).assist)}`))

    s.rt(nova).assist = 2
    s.events.runAssist(m)
    cases.push(case_('E4 RES PEN does not stack on a second Assist',
      Math.abs(resPen(nova) - 0.3) < 1e-9 && [d, m, br].every(a => Math.abs(resPen(a) - 0.2) < 1e-9),
      `nova=${resPen(nova)} allies=${[d, m, br].map(resPen).join(',')}`))

    const provs = [...nova.buffs, ...d.buffs]
      .filter(b => b.id === 'hn_respen' || b.id === 'hn_e4_respen')
      .map(b => b.provenance)
    cases.push(case_('E4 RES PEN buffs keep full provenance',
      provs.length === 2 && provs.every(p =>
        !!p?.sourceKind && !!p.abilityId && !!p.abilityName && p.abilitySlot === 'talent'
        && p.triggeredByUnitId === nova.id && p.triggeredByUnitName === nova.name),
      JSON.stringify(provs)))

    nova.hp = 0
    nova.dead = true
    kit.onUnitDeath?.(s, nova, s.rt(nova))
    cases.push(case_('E4 RES PEN buffs are removed when Nova leaves the field',
      resPen(nova) < 1e-9 && [d, m, br].every(a => resPen(a) < 1e-9),
      `nova=${resPen(nova)} allies=${[d, m, br].map(resPen).join(',')}`))
  }

  return cases
}
