/**
 * Unified Punchline sources across the Path of Elation:
 * - all Punchline gains flow through Simulator.gainPunchline with explicit source attribution;
 * - Silver Wolf LV.999 Hidden MMR receives every pleasure gain;
 * - Aha Instant reads the shared pool fed by Sparxie and friends;
 * - Path of Elation Ascension (Aeon ★ Aha Faces of Elation) enables the innate traces:
 *   Sparxie Hat Trick, Yao Guang Mind Reading, Pearl Leaping Off the Page,
 *   Silver Wolf Holographic Mirage, Waveflair Three-Card Monte, Aha Ex Nihilo;
 * - Aha ABRACADABRA! and Work Wonders with THEM use the same unified call.
 */
import { prepareBattle } from '../../src/core/battle'
import { punchlineMult, engageFarming } from '../../src/core/elation'
import { eff } from '../../src/core/combat/StatResolver'
import { t, type Case } from '../suites'

type Spec = { kitId: string; [k: string]: unknown }
type Ev = { type: string; source?: string; sourceId?: string; payload?: Record<string, unknown> }

const ELEMS = ['Fire', 'Physical', 'Imaginary', 'Quantum', 'Lightning', 'Ice']
const BASE = { hp: 12000, atk: 1500, def: 800, spd: 100 }

function mk(team: Array<string | Spec>, opts: Record<string, unknown> = {}) {
  const sim = prepareBattle({
    team: team.map(x => typeof x === 'string'
      ? { kitId: x, traces: false, stats: { ...BASE } }
      : { traces: false, ...x }),
    enemy: { name: 'Punchline Foe', count: 1, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ELEMS, atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
    ...opts,
  } as never)
  sim.initBattle()
  return sim
}

const unit = (sim: ReturnType<typeof mk>, kitId: string) => sim.roster.find(u => u.kitId === kitId)!
const evs = (sim: ReturnType<typeof mk>): Ev[] => sim.logger.events as unknown as Ev[]
const punchEvents = (sim: ReturnType<typeof mk>): Ev[] => evs(sim).filter(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Punchline')
const lastGain = (sim: ReturnType<typeof mk>): Ev | undefined => punchEvents(sim).filter(e => e.payload?.action === 'gain').at(-1)

/** Put Aeon ★ Aha into Faces of Elation (Path of Elation ascension active). */
function ascend(sim: ReturnType<typeof mk>) {
  const aha = unit(sim, 'aeon_aha')
  sim.rt(aha).wish = 8
  sim.kits.get('aeon_aha')!.perform!(sim, aha, { kind: 'ult' }, sim.rt(aha))
  return aha
}

export default (): Case[] => {
  const out: Case[] = []

  // 1. Sparxie Straight Fire -> shared pool + Hidden MMR + pool-scaled buff refresh
  {
    const sim = mk(['sparxie', 'silver_wolf_lv999'])
    const sp = unit(sim, 'sparxie')
    const sw = unit(sim, 'silver_wolf_lv999')
    sim.rt(sw).swMmr = 0
    sim.rt(sp).engagePity = 6 // force Straight Fire (+2 Punchline)
    const ev0 = evs(sim).length
    engageFarming(sim, sp)
    const g = lastGain(sim)
    const cd = unit(sim, 'silver_wolf_lv999').buffs.find(b => b.id === 'sparxie_a2')?.mods[0]?.value
    out.push(t.eq('ELATION.PUNCH.001 Sparxie Straight Fire adds 2 Punchline to the shared pool', sim.punchline, 2))
    out.push(t.eq('ELATION.PUNCH.002 Silver Wolf Hidden MMR mirrors Sparxie Punchline', Number(sim.rt(sw).swMmr), 2))
    out.push(t.ok('ELATION.PUNCH.003 Punchline event is attributed to Sparxie',
      g?.source === sp.name && g?.payload?.amount === 2 && g?.payload?.resource === 'Punchline',
      `source=${g?.source} amount=${g?.payload?.amount}`))
    out.push(t.ok('ELATION.PUNCH.004 external pool change refreshes Sparxie A2 CRIT DMG', Math.abs(Number(cd) - 0.16) < 1e-9, `critDmg=${cd}`))
    out.push(t.ok('ELATION.PUNCH.004b only one Punchline gain event emitted', evs(sim).slice(ev0).filter(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Punchline').length === 1))
  }

  // 2. Sparxie Ultimate: +2 base + A4 (+4 for 2 Elation chars) -> SW Hidden MMR 6
  {
    const sim = mk(['sparxie', 'silver_wolf_lv999'])
    const sp = unit(sim, 'sparxie')
    const sw = unit(sim, 'silver_wolf_lv999')
    sp.energy = sp.maxEnergy
    sim.rt(sw).swMmr = 0
    sim.kits.get('sparxie')!.perform!(sim, sp, { kind: 'ult' }, sim.rt(sp))
    const cd = sw.buffs.find(b => b.id === 'sparxie_a2')?.mods[0]?.value
    out.push(t.eq('ELATION.PUNCH.005 Sparxie Ult + A4 feed 6 Punchline into the pool', sim.punchline, 6))
    out.push(t.eq('ELATION.PUNCH.006 Silver Wolf Hidden MMR gets all 6 Punchline', Number(sim.rt(sw).swMmr), 6))
    out.push(t.ok('ELATION.PUNCH.007 Sparxie A2 re-derived from new pool', Math.abs(Number(cd) - 0.48) < 1e-9, `critDmg=${cd}`))
  }

  // 3. Pool built by Sparxie is the pool seen by Aha Instant
  {
    const sim = mk(['sparxie', 'silver_wolf_lv999'])
    const sp = unit(sim, 'sparxie')
    const sw = unit(sim, 'silver_wolf_lv999')
    sim.gainPunchline(40, sp)
    const aha = sim.aha!
    sim.turns.takeTurn(aha)
    const start = evs(sim).filter(e => e.type === 'ACTION_START' && e.payload?.action === 'aha_instant').at(-1)
    out.push(t.ok('ELATION.PUNCH.008 Aha Instant takes the Sparxie-fed Punchline pool into account',
      Number(start?.payload?.punchline) === 40, `punchline=${String(start?.payload?.punchline)}`))
    out.push(t.ok('ELATION.PUNCH.009 Aha Instant grants Certified Banger equal to the pool',
      sim.cbOf(sw) >= 60, `cb=${sim.cbOf(sw)}`))
    out.push(t.eq('ELATION.PUNCH.010 natural Aha Instant drains then regenerates Elation count', sim.punchline, 2))
  }

  // 4. Ascension Gate + Sparxie Hat Trick Straight Fire -> +1 Bliss per 10 Party Trick (cap 8)
  {
    const nonAsc = mk(['sparxie', 'silver_wolf_lv999'])
    const spN = unit(nonAsc, 'sparxie')
    nonAsc.rt(spN).engagePity = 6
    engageFarming(nonAsc, spN)
    out.push(t.eq('ELATION.PUNCH.011 non-ascended Straight Fire grants 2 Punchline', nonAsc.punchline, 2))

    const sim = mk(['aeon_aha', 'sparxie', 'silver_wolf_lv999'])
    const sp = unit(sim, 'sparxie')
    const sw = unit(sim, 'silver_wolf_lv999')
    sim.rt(sw).swMmr = 0
    ascend(sim)
    sim.rt(sp).engagePity = 6
    engageFarming(sim, sp)
    out.push(t.eq('ELATION.PUNCH.012 ascended Hat Trick adds 1 Bliss per 10 Party Trick (20 CB -> +2)', sim.punchline, 4))
    out.push(t.eq('ELATION.PUNCH.013 Silver Wolf gets Hidden MMR for Hat Trick Bliss too', Number(sim.rt(sw).swMmr), 4))

    sim.addCb(sp, 80) // 100 CB total
    const pool0 = sim.punchline
    const mmr0 = Number(sim.rt(sw).swMmr)
    sim.rt(sp).engagePity = 6
    engageFarming(sim, sp)
    out.push(t.eq('ELATION.PUNCH.014 Hat Trick Bliss caps at 8 (10 CB steps)', sim.punchline - pool0, 10))
    out.push(t.eq('ELATION.PUNCH.015 capped Hat Trick still feeds Hidden MMR', Number(sim.rt(sw).swMmr) - mmr0, 10))
    const g = lastGain(sim)
    out.push(t.ok('ELATION.PUNCH.016 Hat Trick gain attributed to Sparxie', g?.source === sp.name, `source=${g?.source}`))
  }

  // 5. Yao Guang Mind Reading: ascended Ult +12 fixed Energy + 10 Bliss (Punchline)
  {
    const plain = mk(['yao_guang', 'silver_wolf_lv999'])
    const ygP = unit(plain, 'yao_guang')
    const swP = unit(plain, 'silver_wolf_lv999')
    ygP.energy = ygP.maxEnergy
    plain.rt(swP).swMmr = 0
    plain.kits.get('yao_guang')!.perform!(plain, ygP, { kind: 'ult' }, plain.rt(ygP))
    const energyP = ygP.energy

    const sim = mk(['aeon_aha', 'yao_guang', 'silver_wolf_lv999'])
    const yg = unit(sim, 'yao_guang')
    const sw = unit(sim, 'silver_wolf_lv999')
    ascend(sim)
    yg.energy = yg.maxEnergy
    sim.rt(sw).swMmr = 0
    sim.kits.get('yao_guang')!.perform!(sim, yg, { kind: 'ult' }, sim.rt(yg))
    out.push(t.ok('ELATION.PUNCH.017 non-ascended Yao Ult grants 5 Punchline', plain.punchline === 5 && energyP === 0, `pool=${plain.punchline} energy=${energyP}`))
    out.push(t.ok('ELATION.PUNCH.018 ascended Mind Reading grants +10 Bliss (15 total)', sim.punchline === 15, `pool=${sim.punchline}`))
    out.push(t.ok('ELATION.PUNCH.019 ascended Mind Reading regenerates 12 fixed Energy', Math.abs(yg.energy - energyP - 12) < 1e-9, `${energyP} -> ${yg.energy}`))
    out.push(t.eq('ELATION.PUNCH.020 Silver Wolf mirrors all 15 Yao Punchline points', Number(sim.rt(sw).swMmr), 15))
  }

  // 6. Aha Ex Nihilo: Bliss recovers 10% of consumed pool when Aha Instant ends
  {
    const plain = mk(['aeon_aha', 'sparxie', 'silver_wolf_lv999'])
    plain.state.setPunchline(100)
    plain.turns.takeTurn(plain.aha!)
    const plainPool = plain.punchline

    const sim = mk(['aeon_aha', 'sparxie', 'silver_wolf_lv999'])
    const aha = ascend(sim)
    sim.state.setPunchline(100)
    const ev0 = evs(sim).length
    sim.turns.takeTurn(sim.aha!)
    const rec = evs(sim).slice(ev0).find(e => e.type === 'RESOURCE_CHANGED' && e.payload?.resource === 'Punchline' && e.payload?.action === 'gain' && e.payload?.amount === 10)
    out.push(t.eq('ELATION.PUNCH.021 non-ascended Aha Instant final pool is just the Elation-count regen', plainPool, 3))
    out.push(t.eq('ELATION.PUNCH.022 ascended Ex Nihilo recovers 10% of consumed Punchline (3 + 10)', sim.punchline, 13))
    out.push(t.ok('ELATION.PUNCH.023 Bliss recovery is a sourced Punchline gain attributed to Aeon ★ Aha',
      !!rec && rec.source === aha.name, `source=${rec?.source}`))
  }

  // 7. Aha Work Wonders with THEM triggers immediately on pool reaching 40, resets after Aha's turn
  {
    const sim = mk(['aeon_aha', 'sparxie'])
    const aha = unit(sim, 'aeon_aha')
    const sp = unit(sim, 'sparxie')
    const w0 = Number(sim.rt(aha).wish ?? 0)
    sim.gainPunchline(40, sp)
    const cdBuff = sp.buffs.find(b => b.id === 'aha_team_cd')
    out.push(t.eq('ELATION.PUNCH.024 Punchline reaching 40 immediately grants Aha Wishpower', Number(sim.rt(aha).wish ?? 0) - w0, 1))
    out.push(t.ok('ELATION.PUNCH.025 Work Wonders grants team CRIT DMG buff immediately', !!cdBuff && sim.rt(aha).punchHit === true,
      `buff=${!!cdBuff} punchHit=${String(sim.rt(aha).punchHit)}`))
    sim.gainPunchline(1, sp)
    out.push(t.eq('ELATION.PUNCH.026 second gain while flag set does not retrigger', Number(sim.rt(aha).wish ?? 0) - w0, 1))
    sim.gainPunchline(-41, sp)
    sim.kits.get('aeon_aha')!.onTurnEnd!(sim, aha, sim.rt(aha))
    sim.gainPunchline(40, sp)
    out.push(t.eq('ELATION.PUNCH.027 after Aha turn ends, reaching 40 can trigger again', Number(sim.rt(aha).wish ?? 0) - w0, 2))
  }

  // 8. Silver Wolf Holographic Mirage: ascension Party Trick -> Hidden MMR, CRIT DMG +40%
  {
    const plain = mk(['silver_wolf_lv999', 'sparxie'])
    const swP = unit(plain, 'silver_wolf_lv999')
    plain.rt(swP).swMmr = 0
    plain.addCb(swP, 20)
    out.push(t.eq('ELATION.PUNCH.028 non-ascended SW Party Trick gives no Hidden MMR', Number(plain.rt(swP).swMmr), 0))

    const sim = mk(['aeon_aha', 'silver_wolf_lv999', 'sparxie'])
    const sw = unit(sim, 'silver_wolf_lv999')
    ascend(sim)
    const cd = sw.buffs.find(b => b.id === 'sw_holographic_cd')?.mods[0]?.value
    sim.rt(sw).swMmr = 0
    sim.addCb(sw, 20)
    out.push(t.eq('ELATION.PUNCH.029 ascended SW gains 20% of Party Trick as Hidden MMR', Number(sim.rt(sw).swMmr), 4))
    out.push(t.ok('ELATION.PUNCH.030 ascended Holographic Mirage grants +40% CRIT DMG', Math.abs(Number(cd) - 0.4) < 1e-9, `cd=${cd}`))

    const e2 = mk([{ kitId: 'aeon_aha', eidolon: 2, stats: { ...BASE } }, 'silver_wolf_lv999', 'sparxie'])
    const sw2 = unit(e2, 'silver_wolf_lv999')
    ascend(e2)
    e2.rt(sw2).swMmr = 0
    e2.addCb(sw2, 20)
    out.push(t.eq('ELATION.PUNCH.031 Aeon ★ Aha E2 enhances Holographic conversion to 40%', Number(e2.rt(sw2).swMmr), 8))
  }

  // 9. Silver Wolf E4: Honkai-DMG Demo takes Punchline x5 (not damage x5)
  {
    const multAt = (eid: number, pool: number): number => {
      const sim = mk([{ kitId: 'silver_wolf_lv999', eidolon: eid, stats: { hp: 12000, atk: 1800, def: 800, spd: 120 } }])
      const sw = unit(sim, 'silver_wolf_lv999')
      sim.rt(sw).swGod = true
      sim.state.setPunchline(pool)
      sim.kits.get('silver_wolf_lv999')!.onAhaInstant!(sim, sw, sim.rt(sw))
      const ev = evs(sim).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Honkai-DMG Demo')
      return Number(ev?.payload?.mult ?? NaN)
    }
    const ratio = multAt(4, 50) / multAt(4, 10)
    const expected = punchlineMult(250) / punchlineMult(50)
    const oldRatio = punchlineMult(50) / punchlineMult(10)
    out.push(t.ok('ELATION.PUNCH.032 E4 multiplies taken Punchline by 5 (not the damage base)',
      Math.abs(ratio - expected) < 1e-9 && Math.abs(ratio - oldRatio) > 1e-3,
      `ratio=${ratio} expected=${expected} old=${oldRatio}`))
  }

  // 10. Pearl Leaping Off the Page: ascended temp extra-turn grant retains 10% CB and Punchline
  {
    const pearlTeam = (ascended: boolean) => {
      const sim = mk([
        { kitId: 'pearl', eidolon: 2, mainDpsId: 'aeon_aha', stats: { hp: 12000, atk: 1000, def: 3000, spd: 100 } },
        'aeon_aha', 'sparxie', 'yao_guang',
      ])
      if (ascended) ascend(sim)
      const pearl = unit(sim, 'pearl')
      const aha = unit(sim, 'aeon_aha')
      pearl.energy = pearl.maxEnergy
      const pool0 = sim.punchline
      const cb0 = sim.cbOf(aha)
      sim.kits.get('pearl')!.perform!(sim, pearl, { kind: 'ult' }, sim.rt(pearl))
      return { poolDelta: sim.punchline - pool0, cbDelta: sim.cbOf(aha) - cb0, pool: sim.punchline, arch: sim.rt(pearl).pearlArchetype }
    }
    const plain = pearlTeam(false)
    const asc = pearlTeam(true)
    out.push(t.ok('ELATION.PUNCH.033 non-ascended Pearl removes all temp extra-turn CB/Punchline',
      plain.cbDelta === 0 && plain.poolDelta === 0, `cb=${plain.cbDelta} pool=${plain.poolDelta}`))
    out.push(t.ok('ELATION.PUNCH.034 ascended Leaping Off the Page retains 10% temp CB/Punchline',
      asc.cbDelta === 6 && asc.poolDelta === 12, `cb=${asc.cbDelta} pool=${asc.poolDelta} arch=${String(asc.arch)}`))
  }

  // 11. Waveflair Three-Card Monte: Aha-only Elation teammate enables + enhances solo branch
  {
    const team = () => mk([
      { kitId: 'aventurine_waveflair', stats: { hp: 12000, atk: 1800, def: 800, spd: 100 } },
      'aeon_aha', 'gepard',
    ])
    const plain = team()
    const awP = unit(plain, 'aventurine_waveflair')
    const foeP = plain.livingEnemiesOf(awP)[0]!
    const gepP = unit(plain, 'gepard')
    plain.state.bumpAttackSeq()
    const p0 = plain.punchline
    const cb0 = plain.cbOf(awP)
    const spd0 = eff(plain.aha!).spd
    plain.fireAfterAttack(gepP, foeP, 'skill', 10, 0, 'skill')
    out.push(t.ok('ELATION.PUNCH.035 multi-Elation Waveflair keeps only Talent Punchline (no solo branch)',
      plain.punchline - p0 === 1 && plain.cbOf(awP) - cb0 === 0 && eff(plain.aha!).spd === spd0,
      `pool=${plain.punchline - p0} cb=${plain.cbOf(awP) - cb0} spd=${spd0}->${eff(plain.aha!).spd}`))

    const sim = team()
    const aw = unit(sim, 'aventurine_waveflair')
    const foe = sim.livingEnemiesOf(aw)[0]!
    const gep = unit(sim, 'gepard')
    ascend(sim)
    const spdBuff = gep.buffs.find(b => b.id === 'aw_tcm_spd')?.mods[0]?.value
    sim.state.bumpAttackSeq()
    const p = sim.punchline
    const cb = sim.cbOf(aw)
    sim.fireAfterAttack(gep, foe, 'skill', 10, 0, 'skill')
    out.push(t.eq('ELATION.PUNCH.036 Three-Card Monte adds +1 Bliss to Talent plus solo-branch Punchline (total +3)', sim.punchline - p, 3))
    out.push(t.eq('ELATION.PUNCH.037 Three-Card Monte enables solo-branch +2 Certified Banger', sim.cbOf(aw) - cb, 2))
    out.push(t.ok('ELATION.PUNCH.038 Three-Card Monte grants all allies +15% SPD', Math.abs(Number(spdBuff) - 0.15) < 1e-9, `spdPct=${spdBuff}`))
    out.push(t.eq('ELATION.PUNCH.039 Three-Card Monte raises Aha SPD by 25', Number(sim.rt(sim.aha!).ahaSpdBonus), 25))
    // Expire Faces of Elation -> ascension buffs removed
    sim.rt(unit(sim, 'aeon_aha')).faces = 1
    const ahaChar = unit(sim, 'aeon_aha')
    sim.kits.get('aeon_aha')!.onTurnStart!(sim, ahaChar, sim.rt(ahaChar))
    out.push(t.ok('ELATION.PUNCH.040 ascension end removes Three-Card Monte SPD buff',
      sim.elationAscended() === false && !gep.buffs.some(b => b.id === 'aw_tcm_spd')))
  }

  // 12. Aeon ★ Aha Technique ABRACADABRA!: immediate fixed-20 Punchline Aha Instant, no pool drain
  {
    const sim = prepareBattle({
      team: [
        { kitId: 'aeon_aha', traces: false, stats: { ...BASE } },
        { kitId: 'sparxie', traces: false, stats: { ...BASE, atk: 2000 } },
      ],
      enemy: { name: 'Technique Foe', count: 1, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ELEMS, atk: 10 },
      techniques: ['aeon_aha'], cycles: 1, seed: 7, log: { debug: 5 },
    } as never)
    sim.state.setPunchline(10)
    sim.initBattle()
    const start = evs(sim as never).find(e => e.type === 'ACTION_START' && e.payload?.action === 'aha_instant')
    out.push(t.ok('ELATION.PUNCH.041 ABRACADABRA! resolves an immediate fixed-20 Aha Instant after entering combat',
      Number(start?.payload?.punchline) === 20 && Number(start?.payload?.fixed) === 20,
      `punchline=${String(start?.payload?.punchline)} fixed=${String(start?.payload?.fixed)}`))
    out.push(t.ok('ELATION.PUNCH.042 fixed Aha Instant does not consume Punchline (10 + 2 Elation regen)',
      sim.punchline === 12, `pool=${sim.punchline}`))
  }

  return out
}
