/**
 * C70 Phainon — E2 adds one Khaslana extra turn when Verdict consumes 4+ Scourge;
 * A3 does not gain a second ATK-surge stack at transformation start.
 * Extended 2026-12-09: Verdict #5 cap, E1 kill-scaled SPD inheritance, Bide in Flames
 * once per turn, Pyric Corpus on teammate targeting, ally departure/return, and
 * Khaslana killing-blow survival + reduced final hit.
 */
import { levelCaps, prepareBattle, resolveLevels } from '../../src/core/battle'
import { t, case_, type Case } from '../suites'

const transform = (eidolon: number, kills = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 }, eidolon }],
    enemy: { name: 'C70 Foe', count: 3, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const ph = sim.roster.find(u => u.kitId === 'phainon')!
  const kit = sim.kits.get('phainon')!
  sim.rt(ph).coreflame = 12
  sim.rt(ph).kills = kills
  kit.perform(sim, ph, { kind: 'ult' }, sim.rt(ph))
  const kh = sim.roster.find(u => u.name === 'Khaslana')!
  return { sim, ph, kh, kit }
}

export default (): Case[] => {
  const e0 = transform(0)
  const e2 = transform(2)
  const e2Before = Number(e2.sim.rt(e2.ph).extraLeft)
  e2.kit.onSummonTurn!(e2.sim, e2.kh, e2.ph, e2.sim.rt(e2.ph))
  const e2Immediate = Number(e2.sim.rt(e2.kh).pendingAdvancePct ?? 0) === 1
  const e0Before = Number(e0.sim.rt(e0.ph).extraLeft)
  e0.kit.onSummonTurn!(e0.sim, e0.kh, e0.ph, e0.sim.rt(e0.ph))

  // E1 SPD inheritance: 66% + 1.5% per kill, cap 84%. Stats SPD is 100 in this probe.
  const e1 = transform(1, 4)
  const e1NoKills = transform(1, 0)
  const e1Spd = e1.kh.base.spd
  const e1BaseSpd = e1NoKills.kh.base.spd
  // "SPD set at 60% of Khaslana's base SPD" — inheritance reads the base, not live buffs.
  const e1ExpectedBase = Math.round(e1NoKills.ph.base.spd * 0.66)
  const e1ExpectedKills = Math.round(e1.ph.base.spd * 0.72)

  // Verdict cap: consumes at most 4 Scourge (not 7) and leaves the excess in the pool.
  const capCase = transform(0)
  capCase.sim.rt(capCase.ph).scourge = 7
  capCase.sim.state.clearLogLines()
  capCase.kit.onSummonTurn!(capCase.sim, capCase.kh, capCase.ph, capCase.sim.rt(capCase.ph))
  const verdictLine = capCase.sim.logLines.find(l => l.includes('Stardeath Verdict (4 Scourge → 16 hits)'))
  const capScourgeAfter = Number(capCase.sim.rt(capCase.ph).scourge)

  // Killing blow: restore 25% Max HP, launch the final hit, end the transformation.
  const lethal = transform(0)
  const foe = lethal.sim.roster.find(u => u.side === 'enemy')!
  lethal.sim.state.clearLogLines()
  lethal.sim.kill(foe, lethal.kh)
  const khGone = !lethal.sim.roster.some(u => u.id === lethal.kh.id)
  const survived = lethal.sim.logLines.some(l => l.includes('survives the killing blow'))
  const ownerRestored = lethal.ph.departedFlag === false

  // While transformed, Phainon is Departed: enemies can only target Khaslana. An enemy blast
  // (including adjacency via livingEnemiesOf) must not hit Phainon, kill him, or feed Pyric
  // Corpus Coreflame; lock-on/forced targets must fall back to Khaslana as well.
  let departedOwnerUntouched = false, ownerAliveDuringTransform = false
  {
    const s = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }, { kitId: 'natasha', stats: { hp: 8000 } }],
      enemy: { name: 'Voidranger: Trampler', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 1000 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const enemy = s.roster.find(u => u.side === 'enemy')!
    s.rt(p).coreflame = 12
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const kh = s.find(`kh_${p.id}`)!
    const hpBefore = p.hp
    const cfBefore = Number(s.rt(p).coreflame)
    const targets = s.livingEnemiesOf(enemy)
    s.hitBlast(enemy, kh, { type: 'skill', elem: 'Physical', mult: 1, toughDmg: 0, canCrit: false }, { type: 'skill', elem: 'Physical', mult: 1, toughDmg: 0, canCrit: false })
    s.hitAoe(enemy, { type: 'skill', elem: 'Physical', mult: 1, toughDmg: 0, canCrit: false })
    departedOwnerUntouched = p.departedFlag === true
      && !targets.includes(p) && targets.includes(kh)
      && p.hp === hpBefore && Number(s.rt(p).coreflame) === cfBefore
    ownerAliveDuringTransform = !p.dead
  }

  // Bide in Flames: a teammate heal/shield grants +45% DMG once per turn.
  const a2 = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }, { kitId: 'natasha' }],
    enemy: { name: 'C70 A2', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 0, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  a2.initBattle()
  const ph = a2.roster.find(u => u.kitId === 'phainon')!
  const nat = a2.roster.find(u => u.kitId === 'natasha')!
  const a2Kit = a2.kits.get('phainon')!
  a2.rt(ph).coreflame = 3
  a2Kit.onAllyHeal!(a2, ph, 100, a2.rt(ph))
  a2Kit.onAllyHeal!(a2, ph, 100, a2.rt(ph))
  const bideSameTurn = a2.buffLog.filter(e => e.id === 'ph_a2').length
  a2.state.advanceBattleTurn()
  a2Kit.onAllyHeal!(a2, ph, 100, a2.rt(ph))
  const bideNextTurn = a2.buffLog.filter(e => e.id === 'ph_a2').length
  a2.rt(ph).coreflame = 3
  a2Kit.onAllyTargeted!(a2, ph, nat, a2.rt(ph))
  const afterTargeted = Number(a2.rt(ph).coreflame)
  a2.rt(ph).coreflame = 3
  a2.setCurrentActor(nat)
  a2.gainEnergy(ph, 25)
  const afterTeammateEnergy = Number(a2.rt(ph).coreflame)
  a2.setCurrentActor(ph)
  a2.gainEnergy(ph, 25)
  const afterSelfEnergy = Number(a2.rt(ph).coreflame)

  // Ruinous Irontomb hides the other teammates; leaving restores them.
  const party = prepareBattle({
    team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }, { kitId: 'natasha' }],
    enemy: { name: 'C70 Party', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  party.initBattle()
  const partyPh = party.roster.find(u => u.kitId === 'phainon')!
  const partyNat = party.roster.find(u => u.kitId === 'natasha')!
  party.rt(partyPh).coreflame = 12
  party.kits.get('phainon')!.perform(party, partyPh, { kind: 'ult' }, party.rt(partyPh))
  const partyKh = party.roster.find(u => u.name === 'Khaslana')!
  const hidden = partyNat.departedFlag === true
  const ccImmune = partyKh.buffs.some(b => b.id === 'ph_cc_immune' && b.mods.some(m => m.stat === 'controlRes' && m.value === 1))
  const khaslanaMode = party.availableAbilities(partyKh).mode === 'khaslana'
  const stanceEvent = party.logger.events.some(e => e.type === 'STAT_CHANGED' && e.payload?.state === 'Khaslana' && e.payload?.active === true)
  party.kill(party.roster.find(u => u.side === 'enemy')!, partyKh)
  const restored = partyNat.departedFlag === false

  // CC immunity is a real gate on the shared DoT path, not a cosmetic stat.
  party.applyDot(partyKh, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 0, sourceUnit: partyPh } as never)
  const ccBlocked = partyKh.dots.length === 0
  party.applyDot(partyNat, { kind: 'Freeze', elem: 'Ice', turns: 1, baseDmg: 0, sourceUnit: partyPh } as never)
  const ccLands = partyNat.dots.length === 1

  const healCase = transform(0)
  healCase.kh.hp = 100
  healCase.kit.onSummonTurn!(healCase.sim, healCase.kh, healCase.ph, healCase.sim.rt(healCase.ph))
  const attackHeal = healCase.kh.hp > 100

  // E4: Soulscorch Edict starts with 5 stacks (1 + 4).
  const e4 = transform(4)
  e4.sim.rt(e4.ph).extraLeft = 3
  e4.sim.rt(e4.ph).scourge = 0
  e4.kit.onSummonTurn!(e4.sim, e4.kh, e4.ph, e4.sim.rt(e4.ph))
  const e4Stacks = Number(e4.sim.rt(e4.ph).ssStacks)

  // E6: Verdict's follow-up True DMG is 36% of the attack to the highest-HP enemy.
  const e6 = transform(6)
  e6.sim.rt(e6.ph).extraLeft = 3
  e6.sim.rt(e6.ph).scourge = 4
  const isTrue = (e: { type: string; attackType?: string }) => e.type === 'DAMAGE_DEALT' && e.attackType === 'true'
  const trueBefore = e6.sim.logger.events.filter(isTrue).length
  e6.kit.onSummonTurn!(e6.sim, e6.kh, e6.ph, e6.sim.rt(e6.ph))
  const trueAfter = e6.sim.logger.events.filter(isTrue).length

  // Soulscorch Counter waits for every advanced enemy to finish acting.
  let counterEarly = 0, counterAfterLast = 0
  {
    const s = transform(0)
    s.sim.rt(s.ph).extraLeft = 8
    s.sim.rt(s.ph).ssActive = true
    s.sim.rt(s.ph).ssAwaited = 2
    s.sim.rt(s.ph).ssStacks = 1
    s.sim.state.clearLogLines()
    const counterLine = (l: string) => l.includes('Khaslana: Soulscorch Counter')
    s.kit.onSummonTurn!(s.sim, s.kh, s.ph, s.sim.rt(s.ph))
    counterEarly = s.sim.logLines.filter(counterLine).length
    const foe = s.sim.roster.find(u => u.side === 'enemy')!
    s.kit.onEnemyTurnEnd!(s.sim, s.ph, foe, s.sim.rt(s.ph))
    counterEarly += s.sim.logLines.filter(counterLine).length
    s.kit.onEnemyTurnEnd!(s.sim, s.ph, foe, s.sim.rt(s.ph))
    counterAfterLast = s.sim.logLines.filter(counterLine).length
  }

  // Coup de Main: the original resolves first, consumes up to 4 Scourge, then the copy
  // resolves on its own card without spending the resource again (scaling from the remainder).
  let coupScourgeAfter = -1, coupVerdictFrames = 0, coupVerdictCounts: number[] = []
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C70 Coup', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 10 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const c = s.roster.find(u => u.kitId === 'cerydra')!
    s.rt(p).coreflame = 12
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const kh = s.find(`kh_${p.id}`)!
    s.rt(c).mmId = p.id
    s.rt(c).peerage = true
    s.rt(c).charge = 6
    s.rt(p).scourge = 5
    s.rt(p).extraLeft = 8
    const mark = s.logger.events.length
    s.takeTurn(kh)
    const verdictDmg = (s.logger.events.slice(mark) as Array<{ type: string; combatActionId?: string; payload?: Record<string, unknown> }>)
      .filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Stardeath Verdict (hits)')
    const frameIds = [...new Set(verdictDmg.map(e => String(e.combatActionId)))]
    coupVerdictFrames = frameIds.length
    coupVerdictCounts = frameIds.map(id => verdictDmg.filter(e => String(e.combatActionId) === id).length).sort((a, b) => b - a)
    coupScourgeAfter = Number(s.rt(p).scourge ?? 0)
  }

  // Coup de Main copies only enemy-targeting attacks: Khaslana's Stardeath Verdict and
  // Phainon's Let There Be Light. Khaslana's utility Skill Calamity: Soulscorch Edict must not
  // be copied (it opens the forced enemy-action/Counter state, not an enemy-target attack).
  let edictCoupCards = -1, edictScourgeAfter = -1, edictPeerageAfter = false
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C70 Edict Coup', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const c = s.roster.find(u => u.kitId === 'cerydra')!
    s.rt(p).coreflame = 12
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const kh = s.find(`kh_${p.id}`)!
    s.rt(c).mmId = p.id
    s.rt(c).peerage = true
    s.rt(c).charge = 6
    s.rt(p).scourge = 0
    s.rt(p).extraLeft = 5 // onSummonTurn decrements to 4 (even) => Calamity: Soulscorch Edict
    const mark = s.logger.events.length
    s.takeTurn(kh)
    const evs = s.logger.events.slice(mark) as Array<{ type: string; payload?: Record<string, unknown> }>
    edictCoupCards = evs.filter(e => e.type === 'ABILITY_USED' && e.payload?.actionKind === 'coupDeMain').length
    edictScourgeAfter = Number(s.rt(p).scourge ?? 0)
    edictPeerageAfter = s.rt(c).peerage === true
  }

  let letCoupCards = -1, letCoupSp = -1, letCoupMainHits = -1, letCoupPeerage = false
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } },
        { kitId: 'cerydra', stats: { hp: 8000, atk: 1200, def: 800, spd: 120 } },
      ],
      enemy: { name: 'C70 Let Coup', count: 1, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const c = s.roster.find(u => u.kitId === 'cerydra')!
    s.rt(c).mmId = p.id
    s.rt(c).peerage = true
    s.rt(c).charge = 6
    s.res.pool = 2
    const mark = s.logger.events.length
    s.takeTurn(p)
    const evs = s.logger.events.slice(mark) as Array<{ type: string; source?: string; payload?: Record<string, unknown> }>
    letCoupCards = evs.filter(e => e.type === 'ABILITY_USED' && e.payload?.actionKind === 'coupDeMain').length
    letCoupMainHits = evs.filter(e => e.type === 'HIT_START' && e.source === 'Phainon' && e.payload?.label === 'Let There Be Light (main)').length
    letCoupSp = s.sp()
    letCoupPeerage = s.rt(c).peerage === true
  }

  // A departed ally's summon (DHPT's Souldragon) keeps its own timeline turns during Khaslana.
  let summonActs = false
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } },
        { kitId: 'danhengperman', stats: { hp: 9000, atk: 1000, def: 1200, spd: 130 } },
      ],
      enemy: { name: 'C70 Summon', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const dh = s.roster.find(u => u.kitId === 'danhengperman')!
    s.setCurrentActor(dh)
    s.kits.get('danhengperman')!.perform(s, dh, { kind: 'skill' }, s.rt(dh))
    s.rt(p).coreflame = 12
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const sd = s.roster.find(u => u.name === 'Souldragon')
    if (sd) {
      const mark = s.logger.events.length
      s.takeTurn(sd)
      const evs = s.logger.events.slice(mark) as Array<{ type: string; targetId?: string; sourceId?: string }>
      summonActs = !evs.some(e => e.type === 'ACTION_SKIPPED' && e.targetId === sd.id)
        && evs.some(e => e.type === 'ACTION_START' && e.sourceId === sd.id)
    }
  }

  // A normal teammate memosprite (Trailblazer Remembrance's Mem) leaves the field while its
  // owner is Departed during Khaslana — unlike Souldragon, which follows the Bondmate.
  let memLeftField = false, memSkippedTurn = false
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } },
        { kitId: 'trailblazer_remembrance', stats: { hp: 7000, atk: 1000, def: 700, spd: 100 } },
      ],
      enemy: { name: 'C70 Mem', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const tb = s.roster.find(u => u.kitId === 'trailblazer_remembrance')!
    s.setCurrentActor(tb)
    s.kits.get('trailblazer_remembrance')!.perform(s, tb, { kind: 'skill' }, s.rt(tb))
    const mem = s.roster.find(u => u.name === 'Mem')
    s.rt(p).coreflame = 12
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const enemy = s.roster.find(u => u.side === 'enemy')!
    if (mem) {
      memLeftField = mem.departedFlag === true && !s.livingEnemiesOf(enemy).includes(mem)
      const mark = s.logger.events.length
      s.takeTurn(mem)
      const evs = s.logger.events.slice(mark) as Array<{ type: string; targetId?: string; sourceId?: string }>
      memSkippedTurn = evs.some(e => e.type === 'ACTION_SKIPPED' && e.targetId === mem.id)
        && !evs.some(e => e.type === 'ACTION_START' && e.sourceId === mem.id)
    }
  }

  // Transformation Ultimate must not also resolve a normal Phainon Basic/Skill.
  let ultBasicHits = -1
  {
    const s = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }],
      enemy: { name: 'C70 Ult', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    s.rt(p).coreflame = 12
    s.charTurn(p)
    ultBasicHits = (s.logger.events as Array<{ type: string; source?: string; payload?: Record<string, unknown> }>)
      .filter(e => e.type === 'HIT_START' && e.source === p.name && e.payload?.label === 'Stride to Deliverance').length
  }

  // Buff inheritance: every Phainon non-debuff status persists on Khaslana with Infinity
  // duration; already-mirrored stat mods are stripped on the transfer, never doubled.
  let inheritedKeep = false
  let inheritedForever = false
  let bakedNotCopied = false
  let markerInherited = false
  {
    const s = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }],
      enemy: { name: 'C70 Buff', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 50 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    s.rt(p).coreflame = 12
    s.addBuff(p, { id: 'probe_keep', name: 'Probe Keep', mods: [{ stat: 'dmgAll', value: 0.1 }], turns: 2 })
    s.addBuff(p, { id: 'probe_atk', name: 'Probe ATK', mods: [{ stat: 'atkPct', value: 0.5 }], turns: 2 })
    s.addBuff(p, { id: 'probe_marker', name: 'Probe Marker', mods: [], turns: 2, stacks: 3 } as never)
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const k = s.find(`kh_${p.id}`)!
    const keep = k.buffs.find(b => b.id === 'probe_keep')
    inheritedKeep = keep?.mods.some(m => m.stat === 'dmgAll' && m.value === 0.1) === true
    inheritedForever = keep?.turns === Infinity
    // The buff status is copied, but its mirrored atkPct mod is stripped to avoid double ATK.
    const atkBuff = k.buffs.find(b => b.id === 'probe_atk')
    bakedNotCopied = !!atkBuff && (atkBuff.mods?.length ?? 0) === 0
    const marker = k.buffs.find(b => b.id === 'probe_marker')
    markerInherited = !!marker && marker.stacks === 3 && marker.turns === Infinity
    for (let i = 0; i < 3; i++) s.endTick(k)
    inheritedKeep = inheritedKeep && k.buffs.some(b => b.id === 'probe_keep')
    markerInherited = markerInherited && k.buffs.some(b => b.id === 'probe_marker')
  }

  // Cerydra's unique Military Merit reaches Khaslana, and Khaslana's attacks count as the
  // Merit carrier's attacks (Cerydra talent additional DMG / Charge / marker refresh).
  let cerydraMeritOnKhaslana = false
  let cerydraAttackOnKhaslana = false
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 2000, def: 800, spd: 100 } },
        { kitId: 'cerydra', stats: { hp: 6000, atk: 1200, def: 800, spd: 110 } },
      ],
      enemy: { name: 'C70 Merit', count: 1, hp: 10_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const c = s.roster.find(u => u.kitId === 'cerydra')!
    const ckit = s.kits.get('cerydra')!
    const pkit = s.kits.get('phainon')!
    s.setCurrentActor(c)
    ckit.perform(s, c, { kind: 'skill', targetId: p.id }, s.rt(c))
    s.rt(p).coreflame = 12
    pkit.perform(s, p, { kind: 'ult' }, s.rt(p))
    const kh = s.find(`kh_${p.id}`)!
    const meritOnKh = kh.buffs.find(b => b.id === 'cerydra_merit')
    cerydraMeritOnKhaslana = !!meritOnKh && meritOnKh.turns === Infinity
    const mark = s.logger.events.length
    const chargeBefore = Number(s.rt(c).charge ?? 0)
    const energyBefore = c.energy
    s.rt(p).scourge = 0
    s.rt(p).extraLeft = 8
    pkit.onSummonTurn!(s, kh, p, s.rt(p))
    const evs = s.logger.events.slice(mark) as Array<{ type: string; sourceId?: string; payload?: { label?: string } }>
    const meritAfter = kh.buffs.find(b => b.id === 'cerydra_merit')
    cerydraAttackOnKhaslana = evs.some(e => e.type === 'DAMAGE_DEALT' && e.sourceId === c.id && e.payload?.label === 'Ave Imperator')
      && Number(s.rt(c).charge ?? 0) === chargeBefore + 1
      && c.energy >= energyBefore + 5
      && meritAfter?.stacks === chargeBefore + 1
  }

  // Cyrene Ultimate activates teammates before Phainon: his transformation must be last so
  // Cerydra/Dan Heng are not skipped as Departed.
  let cyreneOrderOk = false
  {
    const s = prepareBattle({
      team: [
        { kitId: 'phainon', stats: { hp: 8000, atk: 2000, def: 800, spd: 100 } },
        { kitId: 'cyrene', stats: { hp: 7000, atk: 1000, def: 700, spd: 100 } },
        { kitId: 'cerydra', stats: { hp: 6000, atk: 1000, def: 700, spd: 110 } },
        { kitId: 'danhengperman', stats: { hp: 8000, atk: 1000, def: 1000, spd: 110 } },
      ],
      enemy: { name: 'C70 CyreneOrder', count: 1, hp: 20_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const cy = s.roster.find(u => u.kitId === 'cyrene')!
    const p = s.roster.find(u => u.kitId === 'phainon')!
    s.rt(cy).cyRec = 24
    s.rt(p).coreflame = 12
    s.state.clearLogLines()
    s.kits.get('cyrene')!.perform(s, cy, { kind: 'ult' }, s.rt(cy))
    const order = s.logLines
      .filter(l => l.includes('activates Ultimate from Verse'))
      .map(l => l.replace(/^\[[^\]]*\]\s*/, '').split(' activates Ultimate')[0]!)
    const phainonIdx = order.findIndex(n => n === 'Phainon')
    cyreneOrderOk = order.length >= 3 && phainonIdx === order.length - 1
      && order.includes('Cerydra') && order.includes('Dan Heng • Permansor Terrae')
  }

  // Khaslana's countdown: no normal turns, exactly 8 extra turns, final hit on the 8th.
  let clockSpd = 0, clockExtra = 0, clockNormal = 0, clockFinal = 0, clockInitialOk = false
  {
    const run = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 500, def: 800, spd: 100 }, eidolon: 0 }],
      enemy: { name: 'C70 Clock', count: 1, hp: 1_000_000_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 1 },
      cycles: 16, seed: 7, log: { debug: 5 },
    })
    run.initBattle()
    const runPh = run.roster.find(u => u.kitId === 'phainon')!
    run.rt(runPh).coreflame = 12
    run.kits.get('phainon')!.perform(run, runPh, { kind: 'ult' }, run.rt(runPh))
    const runKh = run.find(`kh_${runPh.id}`)!
    const extraSpd = runKh.base.spd
    const initialAv = runKh.av
    run.loop()
    const all = run.logger.events as Array<{ type: string; sourceId?: string; raw?: string; payload?: Record<string, unknown> }>
    const endIdx = all.findIndex(e => (e.raw ?? '').includes('Khaslana transformation ends'))
    const upto = endIdx < 0 ? all : all.slice(0, endIdx + 1)
    const extraTurns = upto.filter(e => e.type === 'EXTRA_TURN' && e.sourceId === runKh.id).length
    const normalTurns = upto.filter(e => e.type === 'ACTION_START' && e.sourceId === runKh.id && e.payload?.extra !== true).length
    const finalHits = upto.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Final: Let There Be Light').length
    const trEv = all.find(e => e.type === 'STAT_CHANGED' && e.payload?.state === 'Khaslana' && e.payload?.active === true) as
      ((typeof all)[number] & { time?: number }) | undefined
    const firstExtra = all.find(e => e.type === 'EXTRA_TURN' && e.sourceId === runKh.id) as
      ((typeof all)[number] & { time?: number }) | undefined
    clockInitialOk = !!trEv && !!firstExtra && initialAv === 0
      && Math.abs((firstExtra.time ?? 0) - (trEv.time ?? 0)) < 1e-6
    clockSpd = extraSpd
    clockExtra = extraTurns
    clockNormal = normalTurns
    clockFinal = finalHits
  }

  // Toughness per raw: Bloodthorn 30/20, Verdict 3.33/20, Soulscorch Counter 5/10, Final hit 20.
  let bloodthornToughOk = false
  {
    const b = transform(0)
    b.sim.rt(b.ph).scourge = 0
    b.sim.rt(b.ph).extraLeft = 8
    const mark = b.sim.logger.events.length
    b.kit.onSummonTurn!(b.sim, b.kh, b.ph, b.sim.rt(b.ph))
    const hits = (b.sim.logger.events.slice(mark) as Array<{ type: string; source?: string; payload?: { label?: string; toughDmg?: number } }>)
      .filter(e => e.type === 'HIT_START' && e.source === 'Khaslana' && (e.payload?.label ?? '').startsWith('Bloodthorn Ferry'))
    const main = hits.filter(e => e.payload?.label === 'Bloodthorn Ferry (main)').map(e => e.payload?.toughDmg)
    const adj = hits.filter(e => e.payload?.label === 'Bloodthorn Ferry (adj)').map(e => e.payload?.toughDmg)
    bloodthornToughOk = main.length >= 1 && main.every(v => v === 30) && adj.length > 0 && adj.every(v => v === 20)
  }
  let verdictToughOk = false
  {
    const v = transform(0)
    v.sim.rt(v.ph).scourge = 4
    v.sim.rt(v.ph).extraLeft = 8
    const mark = v.sim.logger.events.length
    v.kit.onSummonTurn!(v.sim, v.kh, v.ph, v.sim.rt(v.ph))
    const hits = (v.sim.logger.events.slice(mark) as Array<{ type: string; source?: string; payload?: { label?: string; toughDmg?: number } }>)
      .filter(e => e.type === 'HIT_START' && e.source === 'Khaslana' && (e.payload?.label ?? '').startsWith('Stardeath Verdict'))
    const random = hits.filter(e => e.payload?.label === 'Stardeath Verdict (hits)').map(e => e.payload?.toughDmg)
    const aoe = hits.filter(e => e.payload?.label === 'Stardeath Verdict (AoE)').map(e => e.payload?.toughDmg)
    verdictToughOk = random.length === 16 && random.every(v => v === 3.33) && aoe.length > 0 && aoe.every(v => v === 20)
  }
  let counterTagsOk = false
  {
    const c = transform(0)
    c.sim.rt(c.ph).scourge = 0
    c.sim.rt(c.ph).extraLeft = 7
    const mark = c.sim.logger.events.length
    c.kit.onSummonTurn!(c.sim, c.kh, c.ph, c.sim.rt(c.ph))
    const evs = c.sim.logger.events.slice(mark) as Array<{ type: string; source?: string; attackType?: string; payload?: { label?: string; tags?: string[]; toughDmg?: number } }>
    const dmg = evs.filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label?.startsWith('Soulscorch Counter') === true)
    const hits = evs.filter(e => e.type === 'HIT_START' && e.source === 'Khaslana' && e.payload?.label?.startsWith('Soulscorch Counter') === true)
    const aoeHits = hits.filter(e => e.payload?.label === 'Soulscorch Counter (AoE)')
    const randHits = hits.filter(e => e.payload?.label === 'Soulscorch Counter')
    counterTagsOk = dmg.length > 0 && dmg.every(e => e.attackType === 'skill' && e.payload?.tags?.includes('fua') === true)
      && aoeHits.length > 0 && aoeHits.every(e => e.payload?.toughDmg === 5)
      && randHits.length > 0 && randHits.every(e => e.payload?.toughDmg === 10)
  }
  let finalToughOk = false
  {
    const f = transform(0)
    f.sim.rt(f.ph).extraLeft = 1
    const mark = f.sim.logger.events.length
    f.kit.onSummonTurn!(f.sim, f.kh, f.ph, f.sim.rt(f.ph))
    const hits = (f.sim.logger.events.slice(mark) as Array<{ type: string; source?: string; payload?: { label?: string; toughDmg?: number } }>)
      .filter(e => e.type === 'HIT_START' && e.payload?.label === 'Final: Let There Be Light')
    finalToughOk = hits.length > 0 && hits.every(e => e.payload?.toughDmg === 20)
  }

  // Edict Scourge gain is capped at 7 even with 8 enemies.
  let scourgeCap = -1
  {
    const s = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 }, eidolon: 0 }],
      enemy: { name: 'C70 Swarm', count: 8, hp: 50_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const kit = s.kits.get('phainon')!
    s.rt(p).coreflame = 12
    kit.perform(s, p, { kind: 'ult' }, s.rt(p))
    const kh = s.find(`kh_${p.id}`)!
    s.rt(p).scourge = 0
    s.rt(p).extraLeft = 7 // decrements to 6 (even non-final) -> Soulscorch Edict
    kit.onSummonTurn!(s, kh, p, s.rt(p))
    scourgeCap = Number(s.rt(p).scourge)
  }

  // 140805: transforming during an ally's active turn extends that ally's buffs +1 turn and ends their turn.
  let allyTurnBuffOk = false, allyTurnEndOk = false
  {
    const s = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }, { kitId: 'natasha', stats: { hp: 8000 } }],
      enemy: { name: 'C70 AllyTurn', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Physical'], atk: 0 },
      cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    const n = s.roster.find(u => u.kitId === 'natasha')!
    s.addBuff(n, { id: 'probe_ally_buff', name: 'Probe Ally Buff', mods: [{ stat: 'atkPct', value: 0.1 }], turns: 2 })
    s.rt(p).coreflame = 12
    s.state.setActiveTurnActor(n)
    s.setCurrentActor(n)
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    allyTurnBuffOk = n.buffs.find(b => b.id === 'probe_ally_buff')?.turns === 3
    allyTurnEndOk = (s.rt(n) as { endTurnRequested?: boolean }).endTurnRequested === true
    s.state.setActiveTurnActor(undefined)
    s.setCurrentActor(undefined)
  }

  // Wave transition: Territory re-applies Physical Weakness to new enemies, and Khaslana's
  // countdown AV is not reset.
  let newWaveWeaknessOk = false, countdownAvSurvivesWave = false
  {
    const waveEnemy = (name: string) => ({
      name, count: 1, hp: 1_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'] as never, atk: 0,
    })
    const s = prepareBattle({
      team: [{ kitId: 'phainon', stats: { hp: 8000, atk: 1500, def: 800, spd: 100 } }],
      enemy: waveEnemy('C70 Wave 1'),
      enemyWaves: [[waveEnemy('C70 Wave 1')], [waveEnemy('C70 Wave 2')]],
      cycles: 3, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    const p = s.roster.find(u => u.kitId === 'phainon')!
    s.rt(p).coreflame = 12
    s.kits.get('phainon')!.perform(s, p, { kind: 'ult' }, s.rt(p))
    const kh = s.find(`kh_${p.id}`)!
    const avBefore = kh.av
    ;(s as unknown as { engine: { advanceWave(): void } }).engine.advanceWave()
    const wave2 = s.currentWaveEnemies()
    newWaveWeaknessOk = wave2.length > 0 && wave2.every(e => e.weaknesses.includes('Physical'))
    countdownAvSurvivesWave = kh.av === avBefore
  }

  // Action advance aimed at Phainon while transformed advances Khaslana's countdown.
  let advanceCountdownOk = false
  {
    const a = transform(0)
    a.sim.takeTurn(a.kh) // resolve the immediate first extra turn; cadence re-arms at baseAv/8
    const before = a.kh.av
    a.sim.advance(a.ph, 0.5)
    advanceCountdownOk = before > 0 && a.kh.av < before
  }

  // E3/E5 caps per description: basic Lv10, skill/ult/talent Lv15.
  const caps = levelCaps('phainon')
  const lvE5 = resolveLevels({
    kitId: 'phainon', eidolon: 5,
    levels: { basic: 9, skill: 14, ult: 13, talent: 14 },
  })
  const levelCapsOk = caps.basic === 10 && caps.skill === 15 && caps.ult === 15 && caps.talent === 15
    && lvE5.basic === 10 && lvE5.skill === 15 && lvE5.ult === 15 && lvE5.talent === 15

  // Technique: 2 TP cost, +3 max Technique Points while Phainon is on the team, and instant
  // defeat of a single-wave all-normal encounter without entering combat.
  let techPointsOk = false, techInstantKillOk = false
  {
    const s = prepareBattle({
      team: [{ kitId: 'phainon' }, { kitId: 'natasha' }],
      enemy: { name: 'C70 Mob', count: 2, hp: 5000, spd: 90, level: 80, toughness: 30, weaknesses: ['Physical'], atk: 10, rank: 'mob' },
      techniques: ['phainon'], cycles: 1, seed: 7, log: { debug: 5 },
    })
    s.initBattle()
    techPointsOk = s.preCombat.maxPoints === 8 && s.preCombat.pointsSpent === 2 && s.preCombat.pointsRemaining === 6
    s.loop()
    const phHits = s.logger.events.filter(e => e.type === 'DAMAGE_DEALT' && e.source === 'Phainon').length
    techInstantKillOk = s.endReason === 'win' && phHits === 0
      && s.logLines.some(l => l.includes('instantly defeated without entering combat'))
  }

  return [
    t.eq('A3 does not add a second ATK-surge stack at transformation start', e0.sim.rt(e0.ph).surge, 1),
    t.eq('E2 Verdict +4 Scourge adds one extra turn', e2.sim.rt(e2.ph).extraLeft, e2Before),
    t.ok('E2 extra turn resolves immediately at the same AV', e2Immediate),
    t.eq('E0 Verdict does not add an extra turn', e0.sim.rt(e0.ph).extraLeft, e0Before - 1),
    t.ok('E2 grants Physical RES PEN to Khaslana',
      !!e2.kh.buffs.find(b => b.id === 'ph_e2_pen' && b.mods.some(m => m.stat === 'resPen:Physical' && m.value === 0.2))),
    t.eq('E1 inherits 66% SPD with no kills', e1BaseSpd, e1ExpectedBase),
    t.eq('E1 adds 1.5% SPD inheritance per kill (4 kills → 72%)', e1Spd, e1ExpectedKills),
    case_('Verdict consumes at most 4 Scourge (Scourge 7 -> 4 spent, 3 left, 16 hits)',
      !!verdictLine && capScourgeAfter === 3, `${verdictLine ?? 'no line'} | left=${capScourgeAfter}`),
    case_('Khaslana survives a killing blow and ends the transformation', khGone && survived && !lethal.sim.rt(lethal.ph).territory && ownerRestored, `gone=${khGone} survived=${survived} territory=${lethal.sim.rt(lethal.ph).territory} restored=${ownerRestored}`),
    t.ok('Departed Phainon cannot be hit/targeted by enemy blast/AoE while Khaslana is active', departedOwnerUntouched, String(departedOwnerUntouched)),
    t.ok('Phainon stays alive during Khaslana transformation', ownerAliveDuringTransform, String(ownerAliveDuringTransform)),
    t.eq('Bide in Flames triggers once per turn', bideSameTurn, 1),
    t.eq('Bide in Flames re-arms on the next turn', bideNextTurn, 2),
    t.eq('Pyric Corpus still grants Coreflame on teammate targeting', afterTargeted, 4),
    t.eq('Bide in Flames teammate Energy Regeneration grants +1 Coreflame', afterTeammateEnergy, 4),
    t.eq('Bide in Flames own Energy does not grant Coreflame', afterSelfEnergy, 4),
    t.ok('Ruinous Irontomb hides other teammates and returns them on exit', hidden && restored, `hidden=${hidden} restored=${restored}`),
    t.ok('Khaslana is immune to Crowd Control', ccImmune, String(ccImmune)),
    t.ok('Khaslana rejects a directly applied CC DoT', ccBlocked, `dots=${partyKh.dots.length}`),
    t.ok('An ally without Control RES still receives the same CC DoT', ccLands, `dots=${partyNat.dots.length}`),
    t.ok('Khaslana exposes its own ability-set mode', khaslanaMode, String(khaslanaMode)),
    t.ok('Khaslana stance is visible as STAT_CHANGED', stanceEvent, String(stanceEvent)),
    t.ok('Khaslana heals 20% Max HP after an attack', attackHeal, `hp=${healCase.kh.hp}/${healCase.kh.maxHp}`),
    t.eq('E4 Soulscorch Edict starts at 5, then +1 per enemy action', e4Stacks, 8),
    t.ok('E6 Verdict adds 36% True DMG to the highest-HP enemy', trueAfter > trueBefore, `${trueBefore}->${trueAfter}`),
    t.eq('Coup original free counts 4 Scourge, copy pays 4 and matches full damage', [coupScourgeAfter, ...coupVerdictCounts], [1, 16, 16]),
    t.eq('Coup original and copy are separate cards', coupVerdictFrames, 2),
    t.eq('Coup de Main does not copy Khaslana Soulscorch Edict', edictCoupCards, 0),
    t.eq('Soulscorch Edict runs once when Peerage is active', edictScourgeAfter, 1),
    t.ok('Peerage stays active when Edict is not copied', edictPeerageAfter),
    t.eq('Coup de Main still copies Phainon Let There Be Light', [letCoupCards, letCoupMainHits, letCoupSp, letCoupPeerage], [1, 2, 1, false]),
    t.eq('Soulscorch Counter does not fire before all advanced enemies act', counterEarly, 0),
    t.eq('Soulscorch Counter fires when the last advanced enemy finishes', counterAfterLast, 1),
    t.ok('A departed ally\'s summon (Souldragon) keeps acting during Khaslana', summonActs, String(summonActs)),
    t.ok('Mem leaves the field when its owner departs during Khaslana', memLeftField, String(memLeftField)),
    t.ok('Mem cannot take a turn while its owner is Departed', memSkippedTurn, String(memSkippedTurn)),
    t.eq('Transformation Ultimate does not also use a Phainon Basic ATK', ultBasicHits, 0),
    t.ok('Khaslana inherits Phainon\'s non-stat buffs', inheritedKeep, String(inheritedKeep)),
    t.ok('Inherited buffs do not expire by turns', inheritedForever, String(inheritedForever)),
    t.ok('Inherited status markers keep stacks/duration', markerInherited, String(markerInherited)),
    t.ok('Already-mirrored stat mods are stripped from inherited buffs (no double ATK)', bakedNotCopied, String(bakedNotCopied)),
    t.ok('Cerydra Military Merit transfers to Khaslana', cerydraMeritOnKhaslana, String(cerydraMeritOnKhaslana)),
    t.ok('Khaslana attacks count as Cerydra Merit carrier attacks', cerydraAttackOnKhaslana, String(cerydraAttackOnKhaslana)),
    t.ok('Cyrene Ultimate activates Phainon last (Cerydra/Dan Heng before transformation)', cyreneOrderOk, String(cyreneOrderOk)),
    t.ok('First Khaslana extra turn starts immediately after transform (AV 0, no random delay)', clockInitialOk, String(clockInitialOk)),
    t.eq('Khaslana extra-turn SPD is 60% of base SPD', clockSpd, 60),
    t.eq('Khaslana gets exactly 8 extra turns', clockExtra, 8),
    t.eq('Khaslana never takes a normal ACTION_START turn', clockNormal, 0),
    t.eq('The 8th extra turn is the Final hit', clockFinal, 1),
    t.ok('Bloodthorn toughness is 30 main / 20 adjacent', bloodthornToughOk, String(bloodthornToughOk)),
    t.ok('Verdict toughness is 3.33 per random instance / 20 AoE', verdictToughOk, String(verdictToughOk)),
    t.ok('Soulscorch Counter is Skill + FUA tagged with 5 AoE / 10 random toughness', counterTagsOk, String(counterTagsOk)),
    t.ok('Final hit toughness is 20', finalToughOk, String(finalToughOk)),
    t.eq('Soulscorch Edict Scourge gain is capped at 7', scourgeCap, 7),
    t.ok('Transforming during an ally turn extends that ally finite buffs by 1 turn', allyTurnBuffOk, String(allyTurnBuffOk)),
    t.ok('Transforming during an ally turn requests ending that ally turn', allyTurnEndOk, String(allyTurnEndOk)),
    t.ok('Ruinous Irontomb re-applies Physical Weakness on wave 2', newWaveWeaknessOk, String(newWaveWeaknessOk)),
    t.ok('Khaslana countdown AV is not reset at wave start', countdownAvSurvivesWave, String(countdownAvSurvivesWave)),
    t.ok('Action advance on transformed Phainon advances Khaslana countdown', advanceCountdownOk, String(advanceCountdownOk)),
    t.ok('E3/E5 caps: basic 10, skill/ult/talent 15', levelCapsOk, JSON.stringify({ caps, lvE5 })),
    t.ok('Beginning of the End costs 2 TP with +3 max Technique Points while Phainon is in the team', techPointsOk, String(techPointsOk)),
    t.ok('Phainon Technique instantly defeats single-wave normal enemies without combat', techInstantKillOk, String(techInstantKillOk)),
  ]
}
