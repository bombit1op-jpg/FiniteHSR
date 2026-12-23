/**
 * Focused audit regressions for Ruan Mei, Fugue, The Dahlia, and Firefly (raw: characters.json).
 * Each case pins one raw-derived behaviour changed during the four-kit skillset audit.
 */
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; source?: string; target?: string; sourceId?: string; targetId?: string; payload?: Record<string, unknown> }
type BuffLike = { id: string; turns?: number; tickOnSource?: boolean; sourceId?: string; mods: Array<{ stat: string; value: number }> }

const stats = { hp: 12000, atk: 2000, def: 600, spd: 120, critRate: 0.5, critDmg: 1.5, be: 1.0 }
const mate = (kitId: string, eidolon = 0, over: Partial<typeof stats> = {}) => ({ kitId, eidolon, energyStartFrac: 0, stats: { ...stats, ...over } })
const foe = (over: Record<string, unknown> = {}) => ({
  name: 'Audit Foe', count: 1, hp: 100_000_000, spd: 90, level: 80, toughness: 1000,
  weaknesses: ['Fire', 'Wind', 'Ice'] as never, atk: 50, ...over,
})
const buffOf = (u: { buffs: unknown[] }, id: string): BuffLike | undefined =>
  (u.buffs as BuffLike[]).find(b => b.id === id)
const modOf = (b: BuffLike | undefined, stat: string): number | undefined =>
  b?.mods.find(m => m.stat === stat)?.value
const eventsSince = (sim: ReturnType<typeof prepareBattle>, mark: number): Ev[] =>
  (sim.logger.events as unknown as Ev[]).slice(mark)
const setup = (b: Partial<BattleSetup> & { team: BattleSetup['team'] }) =>
  prepareBattle({ enemy: foe() as never, cycles: 1, seed: 7, log: { debug: 5 }, ...b })

export default (): Case[] => {
  const cases: Case[] = []

  // ================= Ruan Mei =================
  {
    const sim = setup({ team: [mate('ruanmei'), mate('bronya')] })
    sim.initBattle()
    const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
    const ally = sim.roster.find(u => u.kitId === 'bronya')!
    const kit = sim.kits.get('ruanmei')!
    sim.gainSp(1)
    sim.newAttack()
    kit.perform(sim, rm, { kind: 'skill' }, sim.rt(rm))
    const t0 = buffOf(ally, 'rm_overtone_dmg')?.turns ?? 0
    const tSelf = buffOf(rm, 'rm_overtone_dmg')?.turns ?? 0
    cases.push(t.ok('RM.AUDIT.001 Overtone exists with raw 3-turn base', t0 === 3 && tSelf === 3, `ally=${t0} self=${tSelf}`))
    cases.push(t.ok('RM.AUDIT.002 ally Overtone ticks on Ruan Mei source clock, self on own turns',
      buffOf(ally, 'rm_overtone_dmg')?.tickOnSource === true
        && buffOf(ally, 'rm_overtone_dmg')?.sourceId === rm.id
        && buffOf(rm, 'rm_overtone_dmg')?.tickOnSource === false,
      JSON.stringify({ ally: buffOf(ally, 'rm_overtone_dmg'), self: buffOf(rm, 'rm_overtone_dmg') })))
    // ally endTick must not consume Ruan Mei's buff; Ruan Mei's own endTick decrements it once.
    sim.turns.endTick(ally)
    const afterAlly = buffOf(ally, 'rm_overtone_dmg')?.turns
    sim.turns.endTick(rm)
    const afterRmAlly = buffOf(ally, 'rm_overtone_dmg')?.turns
    const afterRmSelf = buffOf(rm, 'rm_overtone_dmg')?.turns
    cases.push(t.ok('RM.AUDIT.003 ally turn does not tick Overtone; Ruan Mei turn does (ally + self)',
      afterAlly === 3 && afterRmAlly === 2 && afterRmSelf === 2,
      `afterAlly=${afterAlly} afterRmAlly=${afterRmAlly} afterRmSelf=${afterRmSelf}`))
  }
  {
    // Zone buff also runs on Ruan Mei's clock (not every ally turn).
    const sim = setup({ team: [mate('ruanmei'), mate('bronya')] })
    sim.initBattle()
    const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
    const ally = sim.roster.find(u => u.kitId === 'bronya')!
    const kit = sim.kits.get('ruanmei')!
    rm.energy = rm.maxEnergy
    kit.perform(sim, rm, { kind: 'ult' }, sim.rt(rm))
    const allyField = buffOf(ally, 'rm_field')
    const selfField = buffOf(rm, 'rm_field')
    sim.turns.endTick(ally)
    const afterAlly = buffOf(ally, 'rm_field')?.turns
    cases.push(t.ok('RM.AUDIT.004 Zone ticks on Ruan Mei turns (tickOnSource for allies, own turns for self)',
      allyField?.tickOnSource === true && allyField?.sourceId === rm.id
        && selfField?.tickOnSource === false && afterAlly === 2,
      JSON.stringify({ allyField, selfField, afterAlly })))
  }
  {
    // E6 Talent Break DMG multiplier is additive +200 percentage points (120% → 320% at L10).
    const run = (eidolon: number) => {
      const sim = setup({ team: [mate('ruanmei', eidolon)] })
      sim.initBattle()
      const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
      const enemy = sim.roster.find(u => u.side === 'enemy')!
      const kit = sim.kits.get('ruanmei')!
      const mark = sim.logger.events.length
      kit.onBreak!(sim, rm, enemy, sim.rt(rm))
      const brk = eventsSince(sim, mark).find(e => e.type === 'BREAK_DAMAGE' && e.payload?.label === 'Somatotypical Helix (Break)')
      return Number(brk?.payload?.amount ?? 0)
    }
    const e0 = run(0)
    const e6 = run(6)
    // E0 Talent L10 = 120%; E6 cumulative includes E3 Talent+2 -> L12 132% + E6 +200 points = 332%
    const expectedRatio = (1.32 + 2) / 1.2
    cases.push(t.ok('RM.AUDIT.005 E6 adds +200 percentage points to Talent Break DMG multiplier (not ×3)',
      e0 > 0 && Math.abs(e6 / e0 - expectedRatio) < 0.02,
      `e0=${e0} e6=${e6} ratio=${(e6 / e0).toFixed(3)} want=${expectedRatio.toFixed(3)}`))
  }
  {
    // A4 bonus is live: E4's +100% BE on Weakness Break immediately raises Overtone's DMG bonus.
    const sim = setup({ team: [mate('ruanmei', 4), mate('bronya')] })
    sim.initBattle()
    const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
    const ally = sim.roster.find(u => u.kitId === 'bronya')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('ruanmei')!
    sim.gainSp(1)
    sim.newAttack()
    kit.perform(sim, rm, { kind: 'skill' }, sim.rt(rm))
    const before = modOf(buffOf(ally, 'rm_overtone_dmg'), 'dmgAll') ?? 0
    sim.newAttack()
    kit.onBreak!(sim, rm, enemy, sim.rt(rm))
    const be = sim.effBe(rm)
    const bonus = Math.min(Math.floor((be - 1.2) / 0.1) * 0.06, 0.36)
    const expected = 0.32 + bonus
    const afterAlly = modOf(buffOf(ally, 'rm_overtone_dmg'), 'dmgAll') ?? 0
    const afterSelf = modOf(buffOf(rm, 'rm_overtone_dmg'), 'dmgAll') ?? 0
    cases.push(t.ok('RM.AUDIT.006b A4 DMG bonus follows live Break Effect (E4 +100% BE refresh)',
      afterAlly > before && Math.abs(afterAlly - expected) < 1e-9 && Math.abs(afterSelf - expected) < 1e-9,
      JSON.stringify({ before, be, expected, afterAlly, afterSelf })))
  }
  {
    // Enemy-side break must not trigger Ruan Mei's ally-break Talent/E4.
    const sim = setup({ team: [mate('ruanmei', 4), mate('bronya')] })
    sim.initBattle()
    const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const enemy2 = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('ruanmei')!
    const mark = sim.logger.events.length
    kit.onBreak!(sim, enemy, enemy2, sim.rt(rm))
    const fires = eventsSince(sim, mark).filter(e => e.type === 'BREAK_DAMAGE' || e.source === rm.name)
    cases.push(t.ok('RM.AUDIT.006 non-ally breaker does not trigger Talent Break DMG or E4',
      fires.length === 0 && !buffOf(rm, 'rm_e4'), JSON.stringify(fires.slice(0, 3))))
  }
  {
    // Thanatoplum Rebloom: attacks inside Zone apply it even to unbroken enemies; no reapply while
    // the debuff is locked after triggering until the enemy actually recovers.
    const sim = setup({ team: [mate('ruanmei')] })
    sim.initBattle()
    const rm = sim.roster.find(u => u.kitId === 'ruanmei')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('ruanmei')!
    rm.energy = rm.maxEnergy
    kit.perform(sim, rm, { kind: 'ult' }, sim.rt(rm))
    const mark = sim.logger.events.length
    sim.hit(rm, enemy, { type: 'basic', elem: 'Ice', mult: 0.1, toughDmg: 0, label: 'rebloom-probe' })
    const marked = ((sim.rt(rm).rebloom as string[]) ?? []).includes(enemy.id)
    cases.push(t.ok('RM.AUDIT.007 Zone ally attack applies Rebloom mark to unbroken enemy', marked, JSON.stringify(sim.rt(rm).rebloom)))
    enemy.broken = true
    enemy.toughness = 0
    const prologue = sim.turns.turnPrologue(enemy)
    const triggered = eventsSince(sim, mark).some(e => e.type === 'BREAK_DAMAGE' && e.payload?.label === 'Thanatoplum Rebloom')
    const skipped = eventsSince(sim, mark).some(e => e.type === 'ACTION_SKIPPED' && e.payload?.reason === 'break_recovery_delayed')
    const locked = ((sim.rt(rm).rebloomLocked as string[]) ?? []).includes(enemy.id)
    sim.hit(rm, enemy, { type: 'basic', elem: 'Ice', mult: 0.1, toughDmg: 0, label: 'rebloom-probe2' })
    const reMarked = ((sim.rt(rm).rebloom as string[]) ?? []).includes(enemy.id)
    cases.push(t.ok('RM.AUDIT.008 Rebloom triggers on recovery attempt, uses up the enemy turn, keeps Broken, blocks reapply while locked',
      triggered && skipped && prologue === 'frozen' && locked && enemy.broken && !reMarked,
      JSON.stringify({ triggered, skipped, prologue, locked, broken: enemy.broken, reMarked })))
    sim.turns.turnPrologue(enemy)
    const recovered = !enemy.broken && enemy.toughness === enemy.maxToughness
      && !(((sim.rt(rm).rebloomLocked as string[]) ?? []).includes(enemy.id))
    cases.push(t.ok('RM.AUDIT.009 Rebloom lock clears once enemy actually recovers next turn', recovered,
      JSON.stringify({ broken: enemy.broken, toughness: enemy.toughness, locked: sim.rt(rm).rebloomLocked })))
  }

  // ================= Fugue =================
  {
    // Technique Percipient Shine rolls its 100% base-chance DEF shred against EHR/Effect RES.
    const highRes = setup({
      team: [mate('fugue')],
      enemy: foe({ effectRes: 1 }),
      techniques: ['fugue'],
    })
    highRes.initBattle()
    const enemy = highRes.roster.find(u => u.side === 'enemy')!
    cases.push(t.ok('FUGUE.AUDIT.001 Technique DEF shred uses effect-res roll (100% RES resists)',
      !buffOf(enemy, 'fugue_scorch'), JSON.stringify(enemy.buffs.map(b => b.id))))
    const normal = setup({ team: [mate('fugue')], enemy: foe(), techniques: ['fugue'] })
    normal.initBattle()
    const enemy2 = normal.roster.find(u => u.side === 'enemy')!
    const fug = normal.roster.find(u => u.kitId === 'fugue')!
    const sc = buffOf(enemy2, 'fugue_scorch')
    cases.push(t.ok('FUGUE.AUDIT.002 Technique DEF shred lands on normal enemy from Skill ladder (18% ×2t)',
      modOf(sc, 'defRed') === 0.18 && sc?.turns === 2 && sc?.sourceId === fug.id,
      JSON.stringify(sc)))
  }
  {
    // Ult Toughness Reduction = raw stance [0,60,0]/3 = 20; enhanced Basic adjacent = 15/3 = 5.
    const sim = setup({ team: [mate('fugue')], enemy: foe({ count: 1, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const fug = sim.roster.find(u => u.kitId === 'fugue')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('fugue')!
    fug.energy = fug.maxEnergy
    const t0 = enemy.toughness
    sim.newAttack()
    kit.perform(sim, fug, { kind: 'ult' }, sim.rt(fug))
    cases.push(t.ok('FUGUE.AUDIT.003 Ultimate Toughness Reduction = 20 (not 30)', t0 - enemy.toughness === 20, `${t0} -> ${enemy.toughness}`))
  }
  {
    const sim = setup({ team: [mate('fugue'), mate('danheng')], enemy: foe({ count: 3, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const fug = sim.roster.find(u => u.kitId === 'fugue')!
    const dan = sim.roster.find(u => u.kitId === 'danheng')!
    const foes = sim.roster.filter(u => u.side === 'enemy')
    const kit = sim.kits.get('fugue')!
    sim.gainSp(3)
    sim.newAttack()
    kit.perform(sim, fug, { kind: 'skill', targetId: dan.id } as never, sim.rt(fug))
    // gain enough energy/sp to inspect enhanced basic SP + toughness
    const spBefore = sim.sp()
    const enBefore = fug.energy
    const toughBefore = foes.map(e => e.toughness)
    sim.newAttack()
    kit.perform(sim, fug, { kind: 'basic' }, sim.rt(fug))
    const changes = foes.map((e, i) => toughBefore[i]! - e.toughness)
    cases.push(t.ok('FUGUE.AUDIT.004 Fiery Caress toughness = 10 main / 5 adjacent (raw stance 30/15)',
      changes.includes(10) && changes.filter(x => x === 5).length === 1,
      `changes=${JSON.stringify(changes)}`))
    cases.push(t.ok('FUGUE.AUDIT.005 Fiery Caress recovers 1 SP (bp_add 1) and 20 Energy',
      sim.sp() === Math.min(sim.maxSp, spBefore + 1) && fug.energy > enBefore,
      `sp=${spBefore}->${sim.sp()} energy=${enBefore}->${fug.energy}`))
  }
  {
    // Foxian Prayer ticks on Fugue's source clock, not on the holder's turns; Fugue death cleans it.
    const sim = setup({ team: [mate('fugue'), mate('danheng')] })
    sim.initBattle()
    const fug = sim.roster.find(u => u.kitId === 'fugue')!
    const dan = sim.roster.find(u => u.kitId === 'danheng')!
    const kit = sim.kits.get('fugue')!
    sim.gainSp(1)
    sim.newAttack()
    kit.perform(sim, fug, { kind: 'skill', targetId: dan.id } as never, sim.rt(fug))
    const b = buffOf(dan, 'fox_prayer')
    sim.turns.endTick(dan)
    const afterHolder = buffOf(dan, 'fox_prayer')?.turns
    sim.turns.endTick(fug)
    const afterFugue = buffOf(dan, 'fox_prayer')?.turns
    cases.push(t.ok('FUGUE.AUDIT.006 Foxian Prayer counts down on Fugue turns (not holder turns)',
      b?.tickOnSource === true && b?.sourceId === fug.id && afterHolder === 3 && afterFugue === 2,
      JSON.stringify({ b, afterHolder, afterFugue })))
    sim.kill(dan, fug)
    cases.push(t.ok('FUGUE.AUDIT.007 Fugue death removes Foxian Prayer from allies',
      !buffOf(dan, 'fox_prayer'), JSON.stringify(dan.buffs.map(b => b.id))))
  }
  {
    // Torrid Scorch DEF shred rolls once per attacked enemy target, not once per whole attack.
    const sim = setup({ team: [mate('fugue'), mate('danheng')], enemy: foe({ count: 2 }) })
    sim.initBattle()
    const fug = sim.roster.find(u => u.kitId === 'fugue')!
    const dan = sim.roster.find(u => u.kitId === 'danheng')!
    const foes = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
    const kit = sim.kits.get('fugue')!
    sim.gainSp(1)
    sim.newAttack()
    kit.perform(sim, fug, { kind: 'skill', targetId: dan.id } as never, sim.rt(fug))
    sim.newAttack()
    kit.onAfterAttack!(sim, dan, foes[0]!, 'basic', sim.rt(fug), 100, 10, 'basic')
    kit.onAfterAttack!(sim, dan, foes[1]!, 'basic', sim.rt(fug), 100, 10, 'basic')
    cases.push(t.ok('FUGUE.AUDIT.008 Torrid Scorch DEF shred applies to every attacked target',
      !!buffOf(foes[0]!, 'fugue_scorch') && !!buffOf(foes[1]!, 'fugue_scorch'),
      JSON.stringify(foes.map(e => buffOf(e, 'fugue_scorch') ? 1 : 0))))
  }
  {
    // Talent Super Break: one instance per attacked Broken target using that target's toughness damage.
    const sim = setup({ team: [mate('fugue'), mate('danheng')], enemy: foe({ count: 3, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const dan = sim.roster.find(u => u.kitId === 'danheng')!
    const foes = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
    for (const e of foes) { e.broken = true; e.toughness = 0 }
    const mark = sim.logger.events.length
    sim.newAttack()
    // Dan Heng is Wind while enemies are weak only to Fire: broken targets still convert full base
    // Toughness Reduction regardless of Weakness Type.
    sim.hitAoe(dan, { type: 'skill', elem: 'Wind', mult: 1, toughDmg: 10, label: 'aoe-probe' })
    const sb = eventsSince(sim, mark).filter(e => e.type === 'SUPERBREAK')
    const amounts = sb.map(e => Number(e.payload?.toughnessReduced ?? 0)).sort((a, b) => a - b)
    cases.push(t.ok('FUGUE.AUDIT.009 Talent Super Break = one instance per Broken target, off-weakness uses full Toughness Reduction',
      sb.length === 3 && amounts.every(x => x === 10),
      `count=${sb.length} amounts=${JSON.stringify(amounts)}`))
  }

  // ================= The Dahlia =================
  {
    const sim = setup({ team: [mate('the_dahlia')], enemy: foe({ count: 1, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('the_dahlia')!
    kit.perform(sim, d, { kind: 'basic' }, sim.rt(d))
    cases.push(t.ok('DAHLIA.AUDIT.001 Basic Toughness Reduction = 10 (raw stance 30/3)',
      enemy.maxToughness - enemy.toughness === 10, `toughness=${enemy.toughness}`))
  }
  {
    const sim = setup({ team: [mate('the_dahlia')], enemy: foe({ count: 3, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const foes = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
    const kit = sim.kits.get('the_dahlia')!
    sim.gainSp(1)
    const before = foes.map(e => e.toughness)
    kit.perform(sim, d, { kind: 'skill', targetId: foes[1]!.id } as never, sim.rt(d))
    const losses = foes.map((e, i) => before[i]! - e.toughness)
    // base 10 (raw stance 30/0/30 / 3) × Zone WBE +50% = 15 on primary and adjacent
    cases.push(t.ok('DAHLIA.AUDIT.002 Skill Toughness Reduction = 10 base × Zone WBE 1.5 = 15 on primary/adjacent',
      losses[1] === 15 && losses[0] === 15 && losses[2] === 15, `losses=${JSON.stringify(losses)}`))
  }
  {
    const sim = setup({ team: [mate('the_dahlia')], enemy: foe({ count: 3, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const kit = sim.kits.get('the_dahlia')!
    d.energy = d.maxEnergy
    const mark = sim.logger.events.length
    sim.newAttack()
    kit.perform(sim, d, { kind: 'ult' }, sim.rt(d))
    const amounts = eventsSince(sim, mark)
      .filter(e => e.type === 'TOUGHNESS_DAMAGE' && e.source === d.name)
      .map(e => Number(e.payload?.amount ?? 0)).sort((a, b) => a - b)
    const base = amounts.filter(x => Math.abs(x - 20 / 3) < 0.01)
    cases.push(t.ok('DAHLIA.AUDIT.003 Ult Toughness Reduction = 20/3 per enemy (raw stance 0/60/0)',
      amounts.length === 3 && base.length === 3, `amounts=${JSON.stringify(amounts)}`))
  }
  {
    // Talent FUA: 3 toughness per instance (5 instances = 15 total), 2 Energy for the use.
    const sim = setup({ team: [mate('the_dahlia'), mate('danheng')], enemy: foe({ hp: 1e9, toughness: 10000, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const ally = sim.roster.find(u => u.kitId === 'danheng')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const mark = sim.logger.events.length
    d.energy = 0
    sim.newAttack()
    sim.hit(ally, enemy, { type: 'basic', elem: 'Fire', mult: 0.1, toughDmg: 0, label: 'partner-probe', noAfterAttack: true })
    // invoke the real after-attack window on the partner's hit
    d.energy = 0
    const t0 = enemy.toughness
    sim.newAttack()
    sim.hit(ally, enemy, { type: 'basic', elem: 'Fire', mult: 0.1, toughDmg: 0, label: 'partner-probe2' })
    const fuaHits = eventsSince(sim, mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Talent FUA')
    cases.push(t.ok('DAHLIA.AUDIT.004 Talent FUA 5 instances drain 3 Toughness each (raw stance 9/3 per instance)',
      fuaHits.length === 5 && Math.abs((t0 - enemy.toughness) - 15) < 0.01,
      `hits=${fuaHits.length} toughLoss=${t0 - enemy.toughness}`))
    cases.push(t.ok('DAHLIA.AUDIT.005 Talent FUA regenerates 2 Energy once per use (sp_base 2)',
      d.energy === 2, `energy=${d.energy}`))
  }
  {
    // Zone conversion: ally attacks against a NOT Broken target inside the Zone convert toughness
    // reduction to Super Break DMG.
    const sim = setup({ team: [mate('the_dahlia'), mate('bronya')], enemy: foe({ hp: 1e9, toughness: 10000, weaknesses: ['Fire', 'Wind'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const bronya = sim.roster.find(u => u.kitId === 'bronya')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('the_dahlia')!
    sim.gainSp(2)
    sim.newAttack()
    kit.perform(sim, d, { kind: 'skill' }, sim.rt(d))
    const mark = sim.logger.events.length
    sim.newAttack()
    sim.hit(bronya, enemy, { type: 'basic', elem: 'Wind', mult: 0.1, toughDmg: 10, label: 'zone-probe' })
    const sb = eventsSince(sim, mark).filter(e => e.type === 'SUPERBREAK' && e.target === enemy.name)
    const bronyaSb = sb.find(e => e.sourceId === bronya.id)
    cases.push(t.ok('DAHLIA.AUDIT.006 Zone converts non-Broken target Toughness Reduction into Super Break',
      !enemy.broken && !!bronyaSb && Number(bronyaSb.payload?.toughnessReduced) === 15 && Number(bronyaSb.payload?.abilityMult) === 0.6,
      `broken=${enemy.broken} sb=${JSON.stringify(sb.slice(0, 4).map(e => e.payload))}`))
  }
  {
    // Technique Zone has a real runtime duration and expires on The Dahlia's turns; owner death cleans.
    const sim = setup({ team: [mate('the_dahlia')], techniques: ['the_dahlia'] })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const kit = sim.kits.get('the_dahlia')!
    const rt0 = sim.rt(d).dahlZone
    cases.push(t.ok('DAHLIA.AUDIT.007 Technique-deployed Zone sets 3-turn runtime counter', rt0 === 3, `dahlZone=${rt0}`))
    for (let i = 0; i < 3; i++) kit.onTurnStart!(sim, d, sim.rt(d))
    cases.push(t.ok('DAHLIA.AUDIT.008 Technique Zone expires after 3 Dahlia turns (buff removed)',
      !buffOf(d, 'dahl_zone'), JSON.stringify({ zone: sim.rt(d).dahlZone, buffs: d.buffs.map(b => b.id) })))
  }
  {
    const sim = setup({ team: [mate('the_dahlia'), mate('bronya')] })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const ally = sim.roster.find(u => u.kitId === 'bronya')!
    const kit = sim.kits.get('the_dahlia')!
    sim.gainSp(1)
    kit.perform(sim, d, { kind: 'skill' }, sim.rt(d))
    sim.kill(ally, d)
    cases.push(t.ok('DAHLIA.AUDIT.009 owner death removes Skill Zone buffs from allies',
      !buffOf(ally, 'dahl_zone'), JSON.stringify(ally.buffs.map(b => b.id))))
  }
  {
    // Battle-start combat-trigger assumption: one teammate from the supported list wins over a
    // higher-BE non-listed teammate; only one partner is chosen; fallback stays highest BE.
    const sim = setup({ team: [mate('the_dahlia'), mate('bronya', 0, { be: 3.0 }), mate('firefly', 0, { be: 0.5 }), mate('sushang', 0, { be: 0.4 })] })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const partner = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    cases.push(t.ok('DAHLIA.AUDIT.010b initial Dance Partner picks exactly one supported combat-trigger teammate (Firefly over higher-BE Bronya)',
      partner.kitId === 'firefly', `partner=${partner.kitId} be=${sim.effBe(partner)}`))
    const simFallback = setup({ team: [mate('the_dahlia'), mate('bronya', 0, { be: 0.4 }), mate('danheng', 0, { be: 2.0 })] })
    simFallback.initBattle()
    const df = simFallback.roster.find(u => u.kitId === 'the_dahlia')!
    const pf = simFallback.roster.find(u => u.id === simFallback.rt(df).dahlPartnerId)!
    cases.push(t.ok('DAHLIA.AUDIT.010c without supported combat-trigger teammate initial partner falls back to highest BE',
      pf.kitId === 'danheng', `partner=${pf.kitId}`))
  }
  {
    // E1: Dance Partner includes The Dahlia herself (she gets the +40% boost too); fixed 25% max
    // toughness reduction ignores the attacker's Weakness Type; reset on ally killing blow.
    const sim = setup({ team: [mate('the_dahlia', 1), mate('bronya')], enemy: foe({ hp: 1e9, toughness: 2000, weaknesses: ['Physical'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const partner = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('the_dahlia')!
    cases.push(t.ok('DAHLIA.AUDIT.010 E1 picks a Dance Partner', !!partner && partner.id !== d.id, `partner=${partner?.kitId}`))
    const t0 = enemy.toughness
    sim.newAttack()
    kit.onAfterAttack!(sim, d, enemy, 'basic', sim.rt(d), 100, 30, 'basic')
    cases.push(t.ok('DAHLIA.AUDIT.011 E1 fixed 25% Max Toughness reduction ignores element Weakness (clamped to 300)',
      Math.abs((t0 - enemy.toughness) - 300) < 0.01, `${t0} -> ${enemy.toughness} attacker=${d.kitId}`))
    const t1 = enemy.toughness
    sim.newAttack()
    kit.onAfterAttack!(sim, d, enemy, 'basic', sim.rt(d), 100, 30, 'basic')
    cases.push(t.ok('DAHLIA.AUDIT.012 E1 fixed reduction triggers once per enemy target',
      Math.abs(enemy.toughness - t1) < 0.01, `${t1} -> ${enemy.toughness}`))
    // ally kill (not The Dahlia's own kill) resets the once-per-target counter
    sim.kill(partner, enemy)
    sim.revive(enemy, enemy.maxHp)
    enemy.toughness = 2000
    const t2 = enemy.toughness
    sim.newAttack()
    kit.onAfterAttack!(sim, d, enemy, 'basic', sim.rt(d), 100, 30, 'basic')
    cases.push(t.ok('DAHLIA.AUDIT.013 E1 once-per-enemy counter resets after any ally killing blow',
      Math.abs((t2 - enemy.toughness) - 300) < 0.01, `${t2} -> ${enemy.toughness}`))
  }
  {
    // E1 Super Break multiplier: partner gets +40%, and The Dahlia herself is also a Dance Partner.
    const sim = setup({ team: [mate('the_dahlia', 1), mate('bronya')], enemy: foe({ hp: 1e9, toughness: 10000, weaknesses: ['Fire', 'Wind'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const partner = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    enemy.broken = true
    enemy.toughness = 0
    let mark = sim.logger.events.length
    sim.newAttack()
    sim.hit(d, enemy, { type: 'basic', elem: 'Fire', mult: 0.1, toughDmg: 10, label: 'e1-self-probe' })
    const sbSelf = eventsSince(sim, mark).find(e => e.type === 'SUPERBREAK' && e.sourceId === d.id)
    mark = sim.logger.events.length
    sim.newAttack()
    sim.hit(partner, enemy, { type: 'basic', elem: 'Wind', mult: 0.1, toughDmg: 10, label: 'e1-partner-probe' })
    const sbPartner = eventsSince(sim, mark).find(e => e.type === 'SUPERBREAK' && e.sourceId === partner.id)
    cases.push(t.ok('DAHLIA.AUDIT.014 E1 additive +40 points (0.6→1.0) and fixed toughness included in Super Break base',
      Math.abs(Number(sbSelf?.payload?.abilityMult) - 1.0) < 0.001
        && Math.abs(Number(sbSelf?.payload?.toughnessReduced) - 310) < 0.001
        && Math.abs(Number(sbPartner?.payload?.abilityMult) - 1.0) < 0.001,
      JSON.stringify({ self: sbSelf?.payload, partner: sbPartner?.payload })))
  }
  {
    // Talent FUA still launches on a random living enemy when the partner's attack defeated its target.
    const sim = setup({ team: [mate('the_dahlia'), mate('danheng')], enemy: foe({ count: 2, hp: 500, weaknesses: ['Fire', 'Wind'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const ally = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    const foes = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
    const target = foes[0]!
    target.hp = 1
    const mark = sim.logger.events.length
    sim.newAttack()
    sim.hit(ally, target, { type: 'basic', elem: 'Wind', mult: 10, toughDmg: 0, label: 'kill-probe' })
    const fua = eventsSince(sim, mark).filter(e => e.type === 'HIT_START' && e.payload?.label === 'Talent FUA')
    cases.push(t.ok('DAHLIA.AUDIT.015 Talent FUA launches on random living enemy if target died to partner attack',
      target.dead === true && fua.length > 0 && fua.every(e => e.target !== target.name),
      `dead=${target.dead} fua=${fua.length} target=${fua[0]?.target}`))
  }
  {
    // E2 Wilt implants via enemy-entry do not queue A3 attack payout; Ult Wilt does pay 20 Fire
    // toughness + 10% Max Energy after the attack.
    const sim = setup({ team: [mate('the_dahlia', 2)], enemy: foe({ count: 2, hp: 1e9, toughness: 5000, weaknesses: ['Physical'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const enemies = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
    const enemy = enemies[0]!
    const other = enemies[1]!
    const kit = sim.kits.get('the_dahlia')!
    const pending0 = sim.rt(d).dahlA3Pending
    cases.push(t.ok('DAHLIA.AUDIT.016 E2 Wilt entry does not queue A3 attack payout', pending0 === undefined, JSON.stringify(pending0)))
    d.energy = d.maxEnergy
    const mark = sim.logger.events.length
    const enBefore = d.energy
    sim.newAttack()
    kit.perform(sim, d, { kind: 'ult' }, sim.rt(d))
    const amounts = eventsSince(sim, mark)
      .filter(e => e.type === 'TOUGHNESS_DAMAGE' && e.source === d.name)
      .map(e => Number(e.payload?.amount ?? 0))
    // E2 entry already implanted Fire/Wind? at battle start (suppressed A3); Ult finds Fire already
    // present so no fresh A3 implant/payout. Ult base 10 each + E1 fixed 300 each.
    const base = amounts.filter(x => Math.abs(x - 10) < 0.01).length
    const e1 = amounts.filter(x => Math.abs(x - 300) < 0.01).length
    cases.push(t.ok('DAHLIA.AUDIT.017 E2 entry Wilt A3 suppressed; Ult without fresh implant pays no A3 energy',
      base === 2 && e1 === 2 && d.energy === 0 && enBefore > 0,
      `amounts=${JSON.stringify(amounts)} energy=${d.energy}`))
    sim.kill(enemy, d)
    cases.push(t.ok('DAHLIA.AUDIT.018 E2 "while on field" All-RES debuff is removed when The Dahlia dies',
      !buffOf(other, 'dahl_a2'), JSON.stringify({ other: other.buffs.map(b => b.id), dahlAlive: !d.dead })))
  }
  {
    // A3 payout: Fire ally implants a FRESH weakness during an attack → after that attack +20 Fire
    // Toughness on implanted target and 10% Max Energy (flat, capped 50%).
    const sim = setup({ team: [mate('the_dahlia')], enemy: foe({ count: 1, hp: 1e9, toughness: 5000, weaknesses: ['Physical'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const kit = sim.kits.get('the_dahlia')!
    d.energy = d.maxEnergy
    const mark = sim.logger.events.length
    sim.newAttack()
    kit.perform(sim, d, { kind: 'ult' }, sim.rt(d))
    const amounts = eventsSince(sim, mark)
      .filter(e => e.type === 'TOUGHNESS_DAMAGE' && e.source === d.name)
      .map(e => Number(e.payload?.amount ?? 0)).sort((a, b) => a - b)
    cases.push(t.ok('DAHLIA.AUDIT.018b Ult fresh Fire implant pays A3: +20 fixed Fire Toughness after attack and +13 Energy',
      amounts.length === 2 && amounts.every(x => x === 20) && d.energy === 13,
      `amounts=${JSON.stringify(amounts)} energy=${d.energy}`))
  }

  {
    // FUA Super Break converts per instance at Talent base (0.60) + FUA extra (#3 2.00) = 2.60 at E0.
    const sim = setup({ team: [mate('the_dahlia'), mate('danheng')], enemy: foe({ hp: 1e9, toughness: 10000, weaknesses: ['Fire', 'Wind'] as never }) })
    sim.initBattle()
    const d = sim.roster.find(u => u.kitId === 'the_dahlia')!
    const ally = sim.roster.find(u => u.id === sim.rt(d).dahlPartnerId)!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    enemy.broken = true
    enemy.toughness = 0
    const mark = sim.logger.events.length
    sim.newAttack()
    sim.hit(ally, enemy, { type: 'basic', elem: 'Wind', mult: 0.1, toughDmg: 10, label: 'fua-sb-probe' })
    const fuaSb = eventsSince(sim, mark).filter(e => e.type === 'SUPERBREAK' && e.sourceId === d.id)
    cases.push(t.ok('DAHLIA.AUDIT.015b Talent FUA Super Break multiplier = base 0.6 + FUA extra 2.0 = 2.6 per instance',
      fuaSb.length === 5 && fuaSb.every(e => Math.abs(Number(e.payload?.abilityMult) - 2.6) < 1e-9),
      `count=${fuaSb.length} mults=${JSON.stringify([...new Set(fuaSb.map(e => e.payload?.abilityMult))])}`))
  }

  // ================= Firefly =================
  {
    // Technique Toughness Reduction = raw stance [60,0,0]/3 = 20.
    const sim = setup({ team: [mate('firefly')], enemy: foe({ count: 1, hp: 1e9, toughness: 1000, weaknesses: ['Lightning'] as never }), techniques: ['firefly'] })
    sim.initBattle()
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    cases.push(t.ok('FF.AUDIT.001 Technique Toughness Reduction = 20 (raw stance 60/3)',
      1000 - enemy.toughness === 20, `toughness=${enemy.toughness}`))
  }
  {
    // Module γ is uncapped and live-updates when ATK changes.
    const sim = setup({ team: [mate('firefly', 0, { atk: 7000 })] })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const kit = sim.kits.get('firefly')!
    const capped = modOf(buffOf(ff, 'module_gamma'), 'be') ?? 0
    // 7000 ATK -> floor(5200/10)*0.008 = 4.16, not capped at 3.6
    cases.push(t.ok('FF.AUDIT.002 Module γ BE conversion has no 360% cap (7000 ATK → +416%)',
      Math.abs(capped - 4.16) < 1e-9, `module_gamma be=${capped}`))
    sim.addBuff(ff, { id: 'probe_atk_down', name: 'probe', mods: [{ stat: 'atkPct', value: -1 }], turns: 2 })
    kit.onTurnStart!(sim, ff, sim.rt(ff))
    const refreshed = buffOf(ff, 'module_gamma')
    cases.push(t.ok('FF.AUDIT.003 Module γ refreshes dynamically with current ATK (buff removed when ≤1800)',
      refreshed === undefined, JSON.stringify({ refreshed, atk: sim.effAtk(ff) })))
  }
  {
    // Normal Skill: fixed % Max Energy ignores ERR and fires full-energy dispel via energy hook.
    const sim = setup({ team: [mate('firefly', 0, { hp: 12000 })] })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const kit = sim.kits.get('firefly')!
    ff.hp = ff.maxHp
    ff.energy = 0
    sim.addBuff(ff, { id: 'probe_err', name: 'ERR', mods: [{ stat: 'err', value: 0.5 }], turns: 5 })
    sim.addBuff(ff, { id: 'probe_debuff', name: 'debuff', mods: [{ stat: 'spdDown', value: 0.1 }], turns: 5, debuff: true })
    sim.gainEnergy(ff, 0) // no-op
    ff.energy = ff.maxEnergy - 10
    sim.newAttack()
    kit.perform(sim, ff, { kind: 'skill' }, sim.rt(ff))
    cases.push(t.ok('FF.AUDIT.004 Skill fixed Energy unaffected by ERR and reaching max dispels debuffs',
      ff.energy === ff.maxEnergy && !buffOf(ff, 'probe_debuff'),
      `energy=${ff.energy}/${ff.maxEnergy} debuffs=${ff.buffs.map(b => b.id).join(',')}`))
    // direct full-fill check from zero: 60% of 240 = 144, not 216 with ERR +50%
    ff.energy = 0
    sim.removeBuff(ff, 'probe_debuff')
    sim.newAttack()
    kit.perform(sim, ff, { kind: 'skill' }, sim.rt(ff))
    cases.push(t.ok('FF.AUDIT.005 Skill restores exactly 60% Max Energy even with +50% ERR',
      Math.abs(ff.energy - 144) < 0.01, `energy=${ff.energy}`))
  }
  {
    // Non-enhanced Skill with 0 SP must not fall through into a Basic attack.
    const sim = setup({ team: [mate('firefly')] })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const kit = sim.kits.get('firefly')!
    while (sim.sp() > 0) sim.spendSp(1)
    ff.energy = 0
    const sp0 = sim.sp()
    const mark = sim.logger.events.length
    kit.perform(sim, ff, { kind: 'skill' }, sim.rt(ff))
    const hits = eventsSince(sim, mark).filter(e => e.type === 'HIT_START')
    cases.push(t.ok('FF.AUDIT.006 Skill without SP does nothing (no Basic fallback/SP gain)',
      hits.length === 0 && sim.sp() === sp0 && ff.energy === 0,
      `hits=${hits.length} sp=${sim.sp()} energy=${ff.energy}`))
  }
  {
    // Module β on Enhanced Basic against a non-Fire-weak Broken target: actual Toughness Reduction
    // = 15 * WBE 1.5 * pierce 0.55 = 12.375, not raw 15 * 1.5.
    const sim = setup({ team: [mate('firefly', 0, { atk: 2500, be: 2.0 })], enemy: foe({ count: 1, hp: 1e9, toughness: 1000, weaknesses: ['Lightning'] as never }) })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('firefly')!
    sim.addBuff(ff, { id: 'cc_state', name: 'Complete Combustion', mods: [{ stat: 'be', value: 0.25 }] })
    enemy.broken = true
    enemy.toughness = 0
    const mark = sim.logger.events.length
    sim.newAttack()
    kit.perform(sim, ff, { kind: 'basic' }, sim.rt(ff))
    const sb = eventsSince(sim, mark).filter(e => e.type === 'SUPERBREAK')
    cases.push(t.ok('FF.AUDIT.007 Module β converts full WBE-adjusted Toughness Reduction (15×1.5=22.5) on Broken non-Fire-weak target',
      sb.length === 1 && Math.abs(Number(sb[0]!.payload?.toughnessReduced) - 22.5) < 1e-9
        && Math.abs(Number(sb[0]!.payload?.abilityMult) - 1.5) < 1e-9,
      JSON.stringify(sb.map(e => e.payload))))
  }
  {
    // Repeated attacks must each get Module β (first hit of a fresh attack key resets the map).
    const sim = setup({ team: [mate('firefly', 0, { atk: 2500, be: 2.0 })], enemy: foe({ count: 1, hp: 1e9, toughness: 1000, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    const kit = sim.kits.get('firefly')!
    sim.addBuff(ff, { id: 'cc_state', name: 'Complete Combustion', mods: [{ stat: 'be', value: 0.25 }] })
    enemy.broken = true
    enemy.toughness = 0
    const m1 = sim.logger.events.length
    sim.newAttack()
    kit.perform(sim, ff, { kind: 'basic' }, sim.rt(ff))
    const first = eventsSince(sim, m1).filter(e => e.type === 'SUPERBREAK')
    const m2 = sim.logger.events.length
    sim.newAttack()
    kit.perform(sim, ff, { kind: 'basic' }, sim.rt(ff))
    const second = eventsSince(sim, m2).filter(e => e.type === 'SUPERBREAK')
    cases.push(t.ok('FF.AUDIT.009 Module β Super Break still fires on consecutive attacks (fresh attack key reset)',
      first.length === 1 && second.length === 1 && Math.abs(Number(second[0]!.payload?.toughnessReduced) - 22.5) < 1e-9,
      `first=${JSON.stringify(first.map(e => e.payload))} second=${JSON.stringify(second.map(e => e.payload))}`))
  }
  {
    // Module β covers adjacent Broken targets hit by Enhanced Skill, not only the primary.
    const sim = setup({ team: [mate('firefly', 0, { atk: 2500, be: 2.0 })], enemy: foe({ count: 3, hp: 1e9, toughness: 1000, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const foes = sim.roster.filter(u => u.side === 'enemy' && !u.dead)
    const kit = sim.kits.get('firefly')!
    sim.addBuff(ff, { id: 'cc_state', name: 'Complete Combustion', mods: [{ stat: 'be', value: 0.25 }] })
    for (const e of foes) { e.broken = true; e.toughness = 0 }
    const mark = sim.logger.events.length
    sim.newAttack()
    kit.perform(sim, ff, { kind: 'skill', targetId: foes[1]!.id } as never, sim.rt(ff))
    const sb = eventsSince(sim, mark).filter(e => e.type === 'SUPERBREAK')
    const byTarget = new Map(sb.map(e => [e.target, Number(e.payload?.toughnessReduced)]))
    cases.push(t.ok('FF.AUDIT.008 Module β triggers on primary + both adjacent Broken targets with actual toughness reduction',
      sb.length === 3 && Math.abs((byTarget.get(foes[1]!.name) ?? 0) - 45) < 1e-9
        && Math.abs((byTarget.get(foes[0]!.name) ?? 0) - 22.5) < 1e-9
        && Math.abs((byTarget.get(foes[2]!.name) ?? 0) - 22.5) < 1e-9,
      JSON.stringify([...byTarget.entries()])))
  }

  {
    // Super Break includes (1 + Break DMG Increase) — e.g. Firefly Ult boost:break.
    const sim = setup({ team: [mate('firefly', 0, { atk: 2000, be: 1.5 })], enemy: foe({ hp: 1e9, toughness: 1000, weaknesses: ['Fire'] as never }) })
    sim.initBattle()
    const ff = sim.roster.find(u => u.kitId === 'firefly')!
    const enemy = sim.roster.find(u => u.side === 'enemy')!
    enemy.broken = true
    enemy.toughness = 0
    let hp = enemy.hp
    sim.superBreak(ff, enemy, 10, 1)
    const base = hp - enemy.hp
    sim.addBuff(ff, { id: 'probe_break_boost', name: 'Break DMG+', mods: [{ stat: 'boost:break', value: 0.5 }], turns: 2 })
    hp = enemy.hp
    sim.superBreak(ff, enemy, 10, 1)
    const boosted = hp - enemy.hp
    cases.push(t.ok('SB.AUDIT.001 Super Break multiplies by (1 + Break DMG Increase)',
      base > 0 && Math.abs(boosted / base - 1.5) < 0.02,
      `base=${base} boosted=${boosted} ratio=${(boosted / base).toFixed(3)}`))
  }

  return cases
}
