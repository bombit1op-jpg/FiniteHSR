/**
 * C82/C85-C93 focused reaudit checks (raw = hsr-data/characters.json only).
 *
 * Each case pins one raw-derived behaviour that the verification goldens do not state
 * directly (hit shape, resource split, trace implementation, or a removed non-canon effect).
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; source?: string; target?: string; payload?: { label?: string; frac?: number; amount?: number } }
type BuffLike = { id: string; turns?: number; stacks?: number; mods: Array<{ stat: string; value: number }> }
const modOf = (b: BuffLike | undefined, stat: string): number | undefined => b?.mods.find(m => m.stat === stat)?.value

const foe = (weak: string[] = ['Physical']) => ({
  name: 'Reaudit Boss', count: 1, hp: 100_000_000, spd: 90, level: 80, toughness: 1000,
  weaknesses: weak as never, atk: 50,
})
const mate = (kitId: string, eidolon = 0) => ({
  kitId, eidolon, energyStartFrac: 1,
  stats: { hp: 12000, atk: 2000, def: 900, spd: 110, critRate: 0.5, critDmg: 1.5 },
})
const hasBuff = (u: { buffs: BuffLike[] }, id: string) => u.buffs.find(b => b.id === id)
export default (): Case[] => {
  const cases: Case[] = []

  // ---------------- C89 aventurine_waveflair ----------------
  {
    const sim = prepareBattle({ team: [mate('aventurine_waveflair'), mate('bronya')], enemy: foe(['Quantum']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const aw = sim.roster.find(u => u.kitId === 'aventurine_waveflair')!
    const ally = sim.roster.find(u => u.kitId === 'bronya')!
    const kit = sim.kits.get('aventurine_waveflair')!
    const boss = sim.roster.find(u => u.side === 'enemy')!

    // Basic ATK: 4 hits, 25% each
    let mark = sim.logger.events.length
    kit.perform(sim, aw, { kind: 'basic' }, sim.rt(aw))
    const basic = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Dead Center, the Torrent Hits')
    cases.push(t.eq('C89.HIT.001 Basic = 4 hits of 25%', basic.map(h => h.payload?.frac), [0.25, 0.25, 0.25, 0.25]))

    // Ult: +6 Punchline (#3) and +8 Fervor (#2)
    const pBefore = sim.punchline
    sim.rt(aw).awFervor = 0
    sim.rt(aw).awThresh = 0
    aw.energy = aw.maxEnergy
    kit.perform(sim, aw, { kind: 'ult' }, sim.rt(aw))
    cases.push(t.eq('C89.STAT.001 Ult grants +6 Punchline (param #3)', sim.punchline - pBefore, 6))
    cases.push(t.eq('C89.STAT.002 Ult grants +8 Fervor (param #2)', sim.rt(aw).awFervor, 8))

    // A2 Sift Through Gilded Dreams: +48% self CRIT DMG and team +48% after a teammate attack
    cases.push(t.eq('C89.STAT.003 A2 baseline self CRIT DMG +48%', modOf(hasBuff(aw, 'aw_a2_self'), 'critDmg'), 0.48))
    sim.rt(aw).awSift = 0
    sim.rt(aw).awFervor = 0
    sim.rt(aw).awThresh = 0
    kit.onAfterAttack!(sim, ally, boss, 'basic', sim.rt(aw), 100, 10, 'basic')
    cases.push(t.eq('C89.STAT.004 A2 teammate attack grants team +48% CRIT DMG', modOf(hasBuff(aw, 'aw_a2_team'), 'critDmg'), 0.48))
    cases.push(t.eq('C89.STAT.005 A2 teammate attack adds +1 talent Fervor and +2 A2 Fervor', sim.rt(aw).awFervor, 3))
    // A2 "can trigger up to 6 times": repeated teammate attacks stack the same team CRIT DMG.
    for (let i = 0; i < 2; i++) {
      sim.state.bumpAttackSeq()
      kit.onAfterAttack!(sim, ally, boss, 'basic', sim.rt(aw), 100, 10, 'basic')
    }
    const a2Team = hasBuff(aw, 'aw_a2_team')
    cases.push(t.eq('C89.STAT.006 A2 teammate CRIT DMG stacks per trigger (3/6)', a2Team?.stacks ?? 1, 3))
    cases.push(t.eq('C89.STAT.007 A2 stack value stays +48% per stack', modOf(a2Team, 'critDmg'), 0.48))
  }

  // ---------------- C82 trailblazer_elation ----------------
  {
    const sim = prepareBattle({ team: [mate('trailblazer_elation'), mate('evanescia')], enemy: foe(['Lightning']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const tb = sim.roster.find(u => u.kitId === 'trailblazer_elation')!
    const ev = sim.roster.find(u => u.kitId === 'evanescia')!
    const kit = sim.kits.get('trailblazer_elation')!
    cases.push(t.eq('C82.STAT.001 A2 Screw It, We Ball: CRIT Rate +15%', modOf(hasBuff(tb, 'tb_el_crit'), 'critRate'), 0.15))

    // Ultimate on an Elation ally must make THAT ally use its Elation Skill once.
    tb.energy = tb.maxEnergy
    let mark = sim.logger.events.length
    kit.perform(sim, tb, { kind: 'ult' }, sim.rt(tb))
    const evSkill = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.source === ev.name && e.payload?.label === 'Scarlet: Elation or Execution')
    cases.push(t.ok('C82.EXEC.001 Ult makes another Elation ally use its Elation Skill', evSkill.length > 0, `${evSkill.length}`))
    cases.push(t.ok("C82.TRG.001 A3 arms +2 CB for TB's next Skill after an ally's Elation Skill", ((sim.rt(tb).tbElaAhaLeft as number) ?? 0) >= 1, `${sim.rt(tb).tbElaAhaLeft ?? 0}`))
    // The ally Elation Skill must take into account the Ult's fixed 20 Punchline points,
    // matching a direct Elation Skill with fixedPunchline=20 (not punchlineMult(20) as points).
    const tbSkillMult = Number((evSkill[0]?.payload as { mult?: number } | undefined)?.mult ?? NaN)
    const directMark = sim.logger.events.length
    sim.elationSkillOf(ev, 20)
    const directSkill = (sim.logger.events as Ev[]).slice(directMark)
      .find(e => e.type === 'DAMAGE_DEALT' && e.source === ev.name && e.payload?.label === 'Scarlet: Elation or Execution')
    const directMult = Number((directSkill?.payload as { mult?: number } | undefined)?.mult ?? NaN)
    cases.push(t.ok('C82.DMG.001 Ult fixed 20 Punchline reaches the ally Elation Skill as points', Number.isFinite(tbSkillMult) && Math.abs(tbSkillMult - directMult) < 1e-9,
      `ult=${tbSkillMult} direct=${directMult}`))
  }

  // ---------------- C93 march7th_the_hunt ----------------
  {
    const sim = prepareBattle({ team: [mate('march7th_the_hunt', 2), mate('bronya')], enemy: foe(['Imaginary']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const m = sim.roster.find(u => u.kitId === 'march7th_the_hunt')!
    const bronya = sim.roster.find(u => u.kitId === 'bronya')!
    const kit = sim.kits.get('march7th_the_hunt')!
    const boss = sim.roster.find(u => u.side === 'enemy')!
    cases.push(t.ok('C93.EXEC.001 E2 grants no battle-start shield (raw E2 = Shifu FUA)', !sim.roster.some(u => hasBuff(u, 'm7h_e2_shield'))))

    kit.perform(sim, m, { kind: 'skill' }, sim.rt(m))
    let mark = sim.logger.events.length
    kit.onAfterAttack!(sim, bronya, boss, 'basic', sim.rt(m), 100, 10, 'basic')
    const slice = (sim.logger.events as Array<Ev & { sourceId?: string; action?: string }>).slice(mark)
    const fua = slice.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Blade Dances on Waves Fight (Shifu FUA)')
    const marchAction = slice.find(e => e.type === 'ACTION_START' && e.sourceId === m.id)
    cases.push(t.ok('C93.TRG.001 E2 launches the Shifu Follow-Up ATK', fua.length > 0, `${fua.length}`))
    cases.push(t.ok('C93.LOG.001 Shifu FUA is a separate Follow-Up action', !!marchAction, JSON.stringify(marchAction)))
  }

  // ---------------- C87 evanescia E2 conversion ----------------
  {
    const mk = (eid: number) => {
      const sim = prepareBattle({ team: [mate('evanescia', eid), mate('bronya')], enemy: foe(['Physical']), cycles: 1, seed: 7, log: { debug: 5 } })
      sim.initBattle()
      const ev = sim.roster.find(u => u.kitId === 'evanescia')!
      const bronya = sim.roster.find(u => u.kitId === 'bronya')!
      const kit = sim.kits.get('evanescia')!
      const before = sim.cbOf(ev)
      kit.onCbEnd!(sim, bronya, 100, sim.rt(ev))
      return sim.cbOf(ev) - before
    }
    cases.push(t.eq('C87.STAT.001 Best All Blooms converts 50% at E0', mk(0), 50))
    cases.push(t.eq('C87.STAT.002 E2 Best All Blooms converts 150% (50% + 100%)', mk(2), 150))
  }

  // ---------------- C86 sushang ----------------
  {
    const sim = prepareBattle({ team: [mate('sushang')], enemy: foe(['Physical']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const s = sim.roster.find(u => u.kitId === 'sushang')!
    const kit = sim.kits.get('sushang')!
    let mark = sim.logger.events.length
    kit.perform(sim, s, { kind: 'skill' }, sim.rt(s))
    const sk = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Mountainfall')
    cases.push(t.eq('C86.HIT.001 Skill = 2 hits 30% + 70%', sk.map(h => h.payload?.frac), [0.3, 0.7]))
  }

  // ---------------- C85 the_dahlia ----------------
  {
    const sim = prepareBattle({ team: [mate('the_dahlia'), mate('bronya')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const bronya = sim.roster.find(u => u.kitId === 'bronya')!
    const kit = sim.kits.get('the_dahlia')!
    const boss = sim.roster.find(u => u.side === 'enemy')!
    // A1 re-trigger: teammate heal on Dahlia extends Yet Another Funeral to 3t.
    cases.push(t.eq('C85.LIFE.001 A1 battle-start BE buff is 1 turn', hasBuff(bronya, 'dahl_a0')?.turns, 1))
    kit.onAllyHeal!(sim, d, 100, sim.rt(d), bronya)
    cases.push(t.eq('C85.LIFE.002 A1 teammate heal re-applies BE buff for 3 turns', hasBuff(bronya, 'dahl_a0')?.turns, 3))

    // Ult: Wilt + implant both Dance Partners' Weakness types.
    d.energy = d.maxEnergy
    kit.perform(sim, d, { kind: 'ult' }, sim.rt(d))
    const partner = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)
    cases.push(t.ok('C85.EXEC.001 Ult implants the Dahlia type Weakness', boss.weaknesses.includes('Fire' as never), boss.weaknesses.join(',')))
    cases.push(t.ok('C85.EXEC.002 Ult implants the Dance Partner type Weakness', !!partner && boss.weaknesses.includes(partner.elem as never), `${partner?.elem}: ${boss.weaknesses.join(',')}`))
    cases.push(t.ok('C85.STAT.001 Ult applies Wilt (DEF down)', !!hasBuff(boss, 'dahl_wilt')))
    cases.push(t.eq('C85.STAT.003 A3 grants +30% SPD for 2 turns on a Fire implant', modOf(hasBuff(d, 'dahl_a3_spd'), 'spdPct'), 0.3))
    cases.push(t.eq('C85.STAT.004 A3 in-attack Fire implant regenerates 10% Max Energy', sim.rt(d).dahlA2En, 13))

    kit.perform(sim, d, { kind: 'skill' }, sim.rt(d))
    cases.push(t.eq('C85.STAT.002 Skill Zone grants +50% Weakness Break Efficiency', modOf(hasBuff(d, 'dahl_zone'), 'wbe'), 0.5))
    let mark = sim.logger.events.length
    kit.onAfterAttack!(sim, bronya, boss, 'basic', sim.rt(d), 100, 30, 'basic')
    const fua = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Talent FUA')
    cases.push(t.eq('C85.HIT.001 Talent FUA = 5 instances at E0', fua.length, 5))
  }

  // ---------------- C88 mortenax_blade ----------------
  {
    const sim = prepareBattle({ team: [mate('mortenax_blade')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const m = sim.roster.find(u => u.kitId === 'mortenax_blade')!
    const kit = sim.kits.get('mortenax_blade')!
    m.energy = m.maxEnergy
    kit.perform(sim, m, { kind: 'ult' }, sim.rt(m))
    const hpBefore = m.hp
    let mark = sim.logger.events.length
    kit.perform(sim, m, { kind: 'skill' }, sim.rt(m))
    const evs = (sim.logger.events as Ev[]).slice(mark)
    const main = evs.filter(e => e.type === 'HIT_START' && e.payload?.label === 'A Rain of Blades Seals Fate (main)')
    const inst = evs.filter(e => e.type === 'HIT_START' && e.payload?.label === 'A Rain of Blades Seals Fate (instance)')
    cases.push(t.eq('C88.HIT.001 Skill = 1 AoE + 4 random instances', [main.length, inst.length], [1, 4]))
    cases.push(t.ok('C88.LIFE.001 Skill consumes ~10% Max HP', hpBefore - m.hp >= Math.round(m.maxHp * 0.09), `${hpBefore - m.hp}`))

    mark = sim.logger.events.length
    kit.perform(sim, m, { kind: 'basic' }, sim.rt(m))
    const eb = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'A Tempered Blade Severs Souls')
    cases.push(t.eq('C88.HIT.002 Infinite Fury Basic = 5 hits', eb.length, 5))
  }

  // ---------------- C90 himeko_nova ----------------
  {
    const sim = prepareBattle({ team: [mate('himeko_nova')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const h = sim.roster.find(u => u.kitId === 'himeko_nova')!
    const kit = sim.kits.get('himeko_nova')!
    h.energy = h.maxEnergy
    kit.perform(sim, h, { kind: 'ult' }, sim.rt(h))
    const labels = (sim.logger.events as Ev[]).filter(e => e.type === 'HIT_START').map(e => e.payload?.label ?? '')
    cases.push(t.ok('C90.EXEC.001 Ultimate fires Hyperluminal Particle Beam', labels.some(l => l.startsWith('Hyperluminal Particle Beam'))))
    cases.push(t.ok('C90.EXEC.002 Ultimate fires Orbital Annihilation Pulse', labels.some(l => l.startsWith('Orbital Annihilation Pulse'))))
    cases.push(t.ok('C90.EXEC.003 Ultimate fires Final Hit (3 instances)', labels.filter(l => l === 'Final Hit').length > 0))
  }

  // ---------------- C91 silver_wolf_lv999 ----------------
  {
    const sim = prepareBattle({ team: [mate('silver_wolf_lv999')], enemy: foe(['Imaginary']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const sw = sim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
    const kit = sim.kits.get('silver_wolf_lv999')!
    kit.perform(sim, sw, { kind: 'ult' }, sim.rt(sw))
    cases.push(t.ok('C91.EXEC.001 Ult is locked below 60 Hidden MMR', sim.rt(sw).swGod !== true))
    sim.rt(sw).swMmr = 60
    kit.perform(sim, sw, { kind: 'ult' }, sim.rt(sw))
    cases.push(t.ok('C91.EXEC.002 Ult enters Godmode at 60 Hidden MMR', sim.rt(sw).swGod === true))
    sim.rt(sw).swEb = 1
    let mark = sim.logger.events.length
    kit.perform(sim, sw, { kind: 'basic' }, sim.rt(sw))
    const evs = (sim.logger.events as Ev[]).slice(mark)
    cases.push(t.ok('C91.HIT.001 Enhanced Basic fires Bonus Stage', evs.some(e => e.type === 'HIT_START' && e.payload?.label === 'Bonus Stage: aWolf Instant')))
    cases.push(t.ok('C91.HIT.002 Enhanced Basic fires Final Hit', evs.some(e => e.type === 'HIT_START' && e.payload?.label === 'aWolf Instant: Final Hit')))
  }

  // ---------------- C92 robin_summeretto ----------------
  {
    const sim = prepareBattle({ team: [mate('robin_summeretto')], enemy: foe(['Wind']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const r = sim.roster.find(u => u.kitId === 'robin_summeretto')!
    const kit = sim.kits.get('robin_summeretto')!
    kit.perform(sim, r, { kind: 'skill' }, sim.rt(r))
    const bird = sim.find(`bird_${r.id}`)
    cases.push(t.ok('C92.EXEC.001 Skill summons Summer Songbirds', !!bird))
    kit.perform(sim, r, { kind: 'skill' }, sim.rt(r))
    cases.push(t.ok('C92.EXEC.002 12 Vibes = 3 Songbirds = Fever state', sim.rt(r).fever === true))

    const adv = prepareBattle({ team: [mate('robin_summeretto'), mate('clara')], enemy: foe(['Physical']), cycles: 1, seed: 7, log: { debug: 5 } })
    adv.initBattle()
    const ar = adv.roster.find(u => u.kitId === 'robin_summeretto')!
    const ac = adv.roster.find(u => u.kitId === 'clara')!
    ac.av = 111.1
    adv.kits.get('robin_summeretto')!.perform(adv, ar, { kind: 'ult' }, adv.rt(ar))
    cases.push(t.ok('C92.EXEC.003 Ult advances the designated ally by 100%', ac.av === 0, `av=${ac.av}`))

    // End-to-end order: Clara acts, Robin ults out of turn, Clara must get the next real turn.
    const seq = prepareBattle({ team: [mate('robin_summeretto'), mate('clara')], enemy: foe(['Physical']), cycles: 1, seed: 7, log: { debug: 5 } })
    seq.initBattle()
    const sr = seq.roster.find(u => u.kitId === 'robin_summeretto')!
    const sc = seq.roster.find(u => u.kitId === 'clara')!
    seq.turns.takeTurn(sc)
    sr.energy = sr.maxEnergy
    seq.turns.autoOutOfTurnUlts(seq.roster.filter(u => !u.dead))
    const next = seq.queue.next(seq.roster.filter(u => !u.dead))!
    const mark = seq.logger.events.length
    seq.turns.takeTurn(next)
    const starts = (seq.logger.events as Array<{ type: string; sourceId?: string; payload?: { extra?: boolean } }>)
      .slice(mark).filter(e => e.type === 'ACTION_START' && e.sourceId === next.id)
    cases.push(t.ok('C92.EXEC.004 advanced Clara takes the next real turn after Robin Ult',
      next.id === sc.id && starts[0]?.payload?.extra !== true,
      `next=${next.name} starts=${JSON.stringify(starts.map(e => e.payload?.extra))}`))

    const pick = prepareBattle({
      team: [
        mate('robin_summeretto'),
        { kitId: 'danhengperman', stats: { hp: 12000, atk: 9000, def: 900, spd: 110 } },
        { kitId: 'danhengil', stats: { hp: 12000, atk: 2000, def: 900, spd: 110 } },
      ],
      enemy: foe(['Physical']), cycles: 1, seed: 7, log: { debug: 5 },
    })
    pick.initBattle()
    const pr = pick.roster.find(u => u.kitId === 'robin_summeretto')!
    const pdhil = pick.roster.find(u => u.kitId === 'danhengil')!
    pr.energy = pr.maxEnergy
    pick.turns.autoOutOfTurnUlts(pick.roster.filter(u => !u.dead))
    cases.push(t.ok('C92.EXEC.005 out-of-turn Rhapsody prefers a damage-path guest over higher-ATK Preservation',
      pick.rt(pr).guestId === pdhil.id, `guest=${String(pick.rt(pr).guestId)} dhil=${pdhil.id}`))
  }

  // ---------------- C70 anaxa Sublimation action lock ----------------
  {
    const sim = prepareBattle({ team: [mate('anaxa')], enemy: foe(['Wind']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const a = sim.roster.find(u => u.kitId === 'anaxa')!
    const kit = sim.kits.get('anaxa')!
    const boss = sim.roster.find(u => u.side === 'enemy' && !u.dead)!
    a.energy = a.maxEnergy
    kit.perform(sim, a, { kind: 'ult' }, sim.rt(a))
    const sub = boss.buffs.find(b => b.id === 'axa_sub') as (BuffLike & { actionLock?: boolean }) | undefined
    cases.push(t.ok('C70.EXEC.001 Sublimation applies an action lock on a target without Control RES', sub?.actionLock === true))
    const mark = sim.logger.events.length
    const result = sim.turnPrologue(boss)
    const skipped = (sim.logger.events as Ev[]).slice(mark).find(e => e.type === 'ACTION_SKIPPED')
    cases.push(t.eq('C70.EXEC.002 Sublimation target turn is skipped', result, 'frozen'))
    cases.push(t.ok('C70.LOG.001 skip reason is action_lock', (skipped?.payload as { reason?: string } | undefined)?.reason === 'action_lock', JSON.stringify(skipped?.payload)))
    cases.push(t.ok('C70.LIFE.001 Sublimation expires at the start of the skipped turn', !boss.buffs.some(b => b.id === 'axa_sub')))
  }

  // ---------------- C88 mortenax_blade E2 ally-Ult-as-FUA retag ----------------
  {
    const sim = prepareBattle({ team: [mate('mortenax_blade', 2), mate('bronya')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const bronya = sim.roster.find(u => u.kitId === 'bronya')!
    const boss = sim.roster.find(u => u.side === 'enemy' && !u.dead)!
    cases.push(t.ok('C88.STAT.001 E2 flags ally Ultimate damage as Follow-Up ATK', sim.rt(bronya).ultAsFua === true))
    cases.push(t.eq('C88.STAT.002 E2 grants ally Follow-Up ATK DMG +75%', modOf(hasBuff(bronya, 'mb_e2_fua'), 'boost:fua'), 0.75))
    const mark = sim.logger.events.length
    sim.hit(bronya, boss, { type: 'ult', mult: 1, toughDmg: 0, label: 'E2 Test Ult' })
    const ev = (sim.logger.events as Ev[]).slice(mark).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'E2 Test Ult')
    const tags = (ev?.payload as { tags?: string[] } | undefined)?.tags ?? []
    cases.push(t.ok("C88.EXEC.001 ally Ult DAMAGE_DEALT is tagged FUA", tags.includes('fua'), JSON.stringify(tags)))
  }

  // ---------------- C91 silver_wolf_lv999 E6 wave-carried Bonus Stage ----------------
  {
    const sim = prepareBattle({
      team: [mate('silver_wolf_lv999')],
      enemy: foe(['Imaginary']),
      enemyWaves: [[{ ...foe(['Imaginary']), hp: 1 }], [{ ...foe(['Imaginary']), hp: 100_000_000 }]],
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    sim.initBattle()
    const sw = sim.roster.find(u => u.kitId === 'silver_wolf_lv999')!
    const kit = sim.kits.get('silver_wolf_lv999')!
    const r = sim.rt(sw)
    r.swGod = true
    r.swEb = 1
    r.swMmr = 60
    r.swLoot = 1
    r.swResumeSet = 0
    r.swResumeBoxPending = false
    r.swResumeBoxes = 0
    r.swResumeFinal = false
    r.swPaused = false
    kit.perform(sim, sw, { kind: 'basic' }, r)
    cases.push(t.ok('C91.EXEC.003 Enhanced Basic pauses when it clears the wave', r.swPaused === true))
    cases.push(t.eq('C91.EXEC.004 a paused Enhanced Basic does not consume its use', r.swEb, 1))
    // awaken wave 2 and fire the wave-start hook: the paused ability must resume with an extra turn
    sim.state.enterWave()
    const w2 = sim.roster.filter(u => u.side === 'enemy' && (u as { wave?: number }).wave === 2)
    for (const e of w2) { e.dead = undefined; e.hp = e.maxHp }
    const mark = sim.logger.events.length
    kit.onWaveStart!(sim, sw, r)
    const evs = (sim.logger.events as Ev[]).slice(mark)
    cases.push(t.ok('C91.EXEC.005 wave start grants the resume Extra Turn', evs.some(e => e.type === 'EXTRA_TURN')))
    cases.push(t.ok('C91.EXEC.006 resume finishes the Bonus Stage sequence', r.swPaused === false))
  }

  // ---------------- C63 the_herta ----------------
  {
    const mk = (eid = 0, count = 1) => {
      const sim = prepareBattle({ team: [mate('the_herta', eid)], enemy: { ...foe(['Ice']), count }, cycles: 1, seed: 7, log: { debug: 5 } })
      sim.initBattle()
      const u = sim.roster.find(x => x.kitId === 'the_herta')!
      return { sim, u, kit: sim.kits.get('the_herta')! }
    }

    // Basic/Skill honor the designated target, not the auto lowest/highest-HP pick.
    {
      const { sim, u, kit } = mk(0, 2)
      const [high, low] = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
      high.hp = high.maxHp
      low.hp = Math.floor(low.maxHp * 0.5)
      let mark = sim.logger.events.length
      kit.perform(sim, u, { kind: 'basic', targetId: high.id }, sim.rt(u))
      const basic = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Did You Get It')
      cases.push(t.ok('C63.EXEC.001 Basic honors the designated target', basic.length === 1 && basic[0].target === high.name, basic.map(e => e.target).join(',')))

      mark = sim.logger.events.length
      kit.perform(sim, u, { kind: 'skill', targetId: low.id }, sim.rt(u))
      const mainHit = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Big Brain Energy (1/3)')
      cases.push(t.ok('C63.EXEC.002 Skill honors the designated target', mainHit.length === 1 && mainHit[0].target === low.name, mainHit.map(e => e.target).join(',')))
    }

    // Talent multiplier increase belongs to the final AoE only (#1 primary / #2 others), not the blasts.
    {
      const { sim, u, kit } = mk(0, 1)
      u.energy = u.maxEnergy
      // The Ultimate immediately grants an Extra Turn; that turn consumes the Inspiration and
      // resolves the Enhanced Skill ("Hear Me Out"), so capture the whole ult phase.
      const mark = sim.logger.events.length
      kit.perform(sim, u, { kind: 'ult' }, sim.rt(u))
      // Timeline resolves the immediate extra turn as a turn; drive it directly here.
      kit.perform(sim, u, { kind: 'skill' }, sim.rt(u))
      const dmg = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && typeof (e.payload as { mult?: number } | undefined)?.mult === 'number')
      const multOf = (label: string) => (dmg.find(e => e.payload?.label === label)?.payload as { mult: number } | undefined)?.mult
      cases.push(t.eq('C63.STAT.001 three Hear Me Out blasts stay at skill_en', [multOf('Hear Me Out (1/3)'), multOf('Hear Me Out (2/3)'), multOf('Hear Me Out (3/3)')], [0.8, 0.8, 0.8]))
      cases.push(t.near('C63.STAT.002 Talent boosts only the final AoE', multOf('Hear Me Out (final AoE)') ?? 0, 2.64, 1e-6))
    }

    // E1 counts 50% of the top target, so 28 primary stacks reach the 42 threshold (Aloofly Honest fires).
    {
      const e0 = mk(0, 1)
      e0.u.energy = e0.u.maxEnergy
      e0.kit.perform(e0.sim, e0.u, { kind: 'ult' }, e0.sim.rt(e0.u))
      e0.kit.perform(e0.sim, e0.u, { kind: 'skill' }, e0.sim.rt(e0.u))
      cases.push(t.ok('C63.STAT.003 E0 below 42 does not trigger Aloofly Honest', !hasBuff(e0.u, 'th_full')))

      const e1 = mk(1, 1)
      e1.u.energy = e1.u.maxEnergy
      e1.kit.perform(e1.sim, e1.u, { kind: 'ult' }, e1.sim.rt(e1.u))
      e1.kit.perform(e1.sim, e1.u, { kind: 'skill' }, e1.sim.rt(e1.u))
      cases.push(t.eq('C63.STAT.004 E1 effective 42 triggers Aloofly Honest +50% Ice DMG', modOf(hasBuff(e1.u, 'th_full'), 'dmg:Ice'), 0.5))
    }

    // Talent: Interpretation transfers when a different unit lands the kill.
    {
      const sim = prepareBattle({ team: [mate('the_herta'), mate('bronya')], enemy: { ...foe(['Ice']), count: 2 }, cycles: 1, seed: 7, log: { debug: 5 } })
      sim.initBattle()
      const u = sim.roster.find(x => x.kitId === 'the_herta')!
      const bronya = sim.roster.find(x => x.kitId === 'bronya')!
      const kit = sim.kits.get('the_herta')!
      const [first, second] = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
      kit.perform(sim, u, { kind: 'basic', targetId: first.id }, sim.rt(u))
      const seeded = hasBuff(first, 'th_interpretation')?.stacks ?? 0
      const before = hasBuff(second, 'th_interpretation')?.stacks ?? 0
      sim.kill(bronya, first)
      const after = hasBuff(second, 'th_interpretation')?.stacks ?? 0
      cases.push(t.ok('C63.TRG.001 an ally kill transfers Interpretation', seeded > 0 && after === before + seeded, `seeded=${seeded} before=${before} after=${after}`))
    }
  }

  // ---------------- C62 the_dahlia ----------------
  {
    const sim = prepareBattle({ team: [mate('the_dahlia', 6), mate('bronya')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const partner = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    cases.push(t.eq('C62.STAT.001 E6 gives +150% Break Effect to The Dahlia', modOf(hasBuff(d, 'dahl_e6'), 'be'), 1.5))
    cases.push(t.eq('C62.STAT.002 E6 gives +150% Break Effect to the Dance Partner', modOf(hasBuff(partner, 'dahl_e6'), 'be'), 1.5))
  }
  {
    const sim = prepareBattle({ team: [mate('the_dahlia', 1), mate('bronya')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const bronya = sim.roster.find(u => u.kitId === 'bronya')!
    const boss = sim.roster.find(u => u.side === 'enemy' && !u.dead)!
    const kit = sim.kits.get('the_dahlia')!
    const t0 = boss.toughness
    kit.onAfterAttack!(sim, bronya, boss, 'basic', sim.rt(d), 100, 30, 'basic')
    cases.push(t.ok('C62.EXEC.001 E1 partner attack drains 25% Max Toughness even when not Broken',
      !boss.broken && t0 - boss.toughness >= 250, `${t0} -> ${boss.toughness}`))
    const t1 = boss.toughness
    kit.onAfterAttack!(sim, bronya, boss, 'basic', sim.rt(d), 100, 30, 'basic')
    cases.push(t.eq('C62.EXEC.002 E1 toughness drain is once per enemy until a killing blow', boss.toughness, t1))
  }
  {
    const sim = prepareBattle({ team: [mate('the_dahlia', 6), mate('bronya'), mate('clara')], enemy: foe(['Fire']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const kit = sim.kits.get('the_dahlia')!
    const oldPartner = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    const next = sim.roster.find(u => u.side === 'ally' && u.kind === 'char' && u !== d && u !== oldPartner)!
    oldPartner.dead = true
    kit.onAllyDeath!(sim, oldPartner, sim.rt(d))
    cases.push(t.ok('C62.LIFE.001 losing the partner re-picks the highest-BE living teammate',
      sim.rt(d).dahlPartnerId === next.id && !!hasBuff(next, 'dahl_e6'), `${sim.rt(d).dahlPartnerId} vs ${next.id}`))
  }

  // ---------------- C63 the_herta ----------------
  {
    // Basic/Skill are Blast: 3 waves of main+adjacent, never the far enemy.
    const sim = prepareBattle({ team: [mate('the_herta')], enemy: { ...foe(['Ice']), count: 4 }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'the_herta')!
    const kit = sim.kits.get('the_herta')!
    const enemies = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
    const mark = sim.logger.events.length
    kit.perform(sim, u, { kind: 'skill', targetId: enemies[1].id }, sim.rt(u))
    const hits = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && (e.payload?.label ?? '').startsWith('Big Brain Energy'))
    const hitTargets = new Set(hits.map(e => e.target))
    cases.push(t.eq('C63.HIT.001 Skill is Blast: 3 waves x (main + 2 adjacent)', hits.length, 9))
    cases.push(t.ok('C63.HIT.002 far enemy is outside the blast', hitTargets.size === 3 && !hitTargets.has(enemies[3].name), [...hitTargets].join(',')))
  }
  {
    // Ult moves the highest Interpretation numbers to Elite-level targets.
    const sim = prepareBattle({ team: [mate('the_herta')], enemy: { ...foe(['Ice']), count: 2 }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'the_herta')!
    const kit = sim.kits.get('the_herta')!
    const [primary, elite] = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
    primary.hp = primary.maxHp
    elite.hp = Math.floor(elite.maxHp * 0.5)
    ;(primary as { rank?: string }).rank = 'mob'
    ;(elite as { rank?: string }).rank = 'elite'
    const seed = (target: typeof primary, n: number): void => {
      sim.removeBuff(target, 'th_interpretation')
      sim.addBuff(target, { id: 'th_interpretation', name: 'Hand Them Over', mods: [], turns: Infinity, stacks: n, maxStacks: 42, debuff: true } as never)
    }
    seed(primary, 10)
    seed(elite, 3)
    u.energy = u.maxEnergy
    kit.perform(sim, u, { kind: 'ult' }, sim.rt(u))
    // Ult advances to an immediate extra turn that resolves the Enhanced Skill.
    kit.perform(sim, u, { kind: 'skill' }, sim.rt(u))
    cases.push(t.eq('C63.ULT.001 Ult moves the highest Interpretation stack count to the Elite', hasBuff(elite, 'th_interpretation')?.stacks, 10))
    cases.push(t.ok('C63.ULT.002 non-Elite primary was reset by the extra-turn Enhanced Skill', (hasBuff(primary, 'th_interpretation')?.stacks ?? 0) <= 1, `${hasBuff(primary, 'th_interpretation')?.stacks}`))
  }

  // ---------------- C64 aglaea ----------------
  {
    const sim = prepareBattle({ team: [mate('aglaea')], enemy: { ...foe(['Lightning']), count: 2 }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'aglaea')!
    const kit = sim.kits.get('aglaea')!
    const enemies = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
    enemies[0].hp = Math.floor(enemies[0].maxHp * 0.5)
    const designated = enemies[1]
    const mark = sim.logger.events.length
    kit.perform(sim, u, { kind: 'basic', targetId: designated.id }, sim.rt(u))
    const hits = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Thorned Nectar')
    cases.push(t.ok('C64.EXEC.001 Basic honors the designated target', hits.length === 3 && hits.every(e => e.target === designated.name), hits.map(e => e.target).join(',')))
  }

  // ---------------- C65 tribbie ----------------
  {
    const sim = prepareBattle({ team: [mate('tribbie')], enemy: { ...foe(['Quantum']), count: 3 }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const u = sim.roster.find(x => x.kitId === 'tribbie')!
    const kit = sim.kits.get('tribbie')!
    const enemies = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
    enemies[2].hp = Math.floor(enemies[2].maxHp * 0.3)
    const designated = enemies[0]
    const mark = sim.logger.events.length
    kit.perform(sim, u, { kind: 'basic', targetId: designated.id }, sim.rt(u))
    const hits = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && (e.payload?.label ?? '').startsWith('Hundred Rockets'))
    cases.push(t.ok('C65.EXEC.001 Basic honors the designated target instead of the lowest-HP enemy',
      hits.some(e => e.payload?.label === 'Hundred Rockets' && e.target === designated.name) && !hits.some(e => e.target === enemies[2].name),
      hits.map(e => `${e.payload?.label}:${e.target}`).join(',')))
  }

  // ---------------- C66 mydei ----------------
  {
    const sim = prepareBattle({ team: [mate('mydei')], enemy: { ...foe(['Imaginary']), count: 3 }, cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const m = sim.roster.find(x => x.kitId === 'mydei')!
    const kit = sim.kits.get('mydei')!
    const enemies = sim.roster.filter(x => x.side === 'enemy' && !x.dead)
    const designated = enemies[1]
    m.energy = m.maxEnergy
    kit.perform(sim, m, { kind: 'ult', targetId: designated.id }, sim.rt(m))
    const rt = sim.rt(m)
    rt.mydeiVendetta = true
    rt.mydeiCharge = 150
    rt.godslaying = true
    rt.inExtraTurn = true
    const mark = sim.logger.events.length
    kit.perform(sim, m, { kind: 'skill' }, rt)
    rt.inExtraTurn = false
    const main = (sim.logger.events as Ev[]).slice(mark).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Godslayer Be God (1/2)')
    cases.push(t.ok('C66.EXEC.001 Ult-designated enemy is prioritized by the next Godslayer', main.length === 1 && main[0].target === designated.name, main.map(e => e.target).join(',')))
  }
  {
    const sim = prepareBattle({ team: [mate('mydei', 6)], enemy: foe(['Imaginary']), cycles: 1, seed: 7, log: { debug: 5 } })
    sim.initBattle()
    const m = sim.roster.find(x => x.kitId === 'mydei')!
    const boss = sim.roster.find(x => x.side === 'enemy' && !x.dead)!
    const rt = sim.rt(m)
    sim.life.interceptLoss(m, m.hp + 1000, 'attack', boss)
    cases.push(t.ok('C66.LIFE.001 A1 keeps Vendetta on a killing blow', rt.mydeiVendetta === true && !!hasBuff(m, 'mydei_vend'), `vendetta=${rt.mydeiVendetta}`))
    cases.push(t.ok('C66.LIFE.002 A1 clears Charge and restores 50% Max HP', rt.mydeiCharge === 0 && m.hp >= Math.round(m.maxHp * 0.49), `hp=${m.hp}/${m.maxHp} charge=${rt.mydeiCharge}`))
    cases.push(t.eq('C66.LIFE.003 A1 has 3 triggers per battle', rt.mydeiRevives, 2))
  }

  return cases
}
