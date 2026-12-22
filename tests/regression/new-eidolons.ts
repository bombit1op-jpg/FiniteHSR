/**
 * Ellen / Astra Yao / Aeon ★ Aha eidolon effects (E1, E2, E4, E6): charge gain, per-use Ice RES PEN
 * and DEF ignore, the Zone True DMG instance, the Syncopation CRIT DMG ramp, the E6 energy refill,
 * the Faces of Elation level ladder, the Certified Banger Elation pool and the Elation Debt floor.
 */
import { prepareBattle } from '../../src/core/battle'
import { diveMods } from '../../src/core/kits/ellen'
import { case_, type Case } from '../suites'

type TeamSpec = { kitId: string; eidolon?: number; traces?: boolean }

function mk(team: TeamSpec[], seed = 7) {
  const sim = prepareBattle({
    team: team.map(t => ({ traces: false, ...t })),
    enemy: { name: 'EID Foe', count: 1, hp: 9_000_000, spd: 60, level: 80, toughness: 400, weaknesses: ['Ice', 'Quantum'], res: {}, atk: 100 },
    cycles: 1, seed, log: { debug: 7 },
  } as never)
  sim.initBattle()
  return sim
}

export default (): Case[] => {
  const out: Case[] = []

  // ---------------------------------------------------------------- Ellen
  const e1 = diveMods(1)
  const e4 = diveMods(4)
  const e6 = diveMods(6)
  out.push(case_('ELLEN.E1/E4/E6 Ice Sea Diving carries Ice RES PEN +20% (E1), +40% (E1+E6) and DEF ignore 24% (E4)',
    e1.some(m => m.stat === 'resPen:Ice' && m.value === 0.2) && !e1.some(m => m.stat === 'defIgnore')
    && e4.some(m => m.stat === 'defIgnore' && Math.abs(m.value - 0.24) < 1e-9)
    && e6.some(m => m.stat === 'resPen:Ice' && Math.abs(m.value - 0.4) < 1e-9),
    `e1=${JSON.stringify(e1)} e4=${JSON.stringify(e4)} e6=${JSON.stringify(e6)}`))

  {
    const sim = mk([{ kitId: 'ellen', eidolon: 1 }])
    const ellen = sim.roster.find(u => u.kitId === 'ellen')!
    const kit = sim.kits.get('ellen')!
    const rt = sim.rt(ellen) as { bites?: number }
    rt.bites = 0
    kit.onTurnStart!(sim, ellen, sim.rt(ellen))
    out.push(case_('ELLEN.E1 turn start grants 4 Shark\'s Gotta Bite', rt.bites === 4, `bites=${rt.bites}`))
  }

  {
    const sim = mk([{ kitId: 'ellen', eidolon: 2 }])
    const ellen = sim.roster.find(u => u.kitId === 'ellen')!
    const shark = sim.find(`shark_${ellen.id}`)!
    const kit = sim.kits.get('ellen')!
    const rt = sim.rt(ellen) as { bites?: number }
    rt.bites = 0
    kit.onSummonTurn!(sim, shark, ellen, sim.rt(ellen))
    const cd = ellen.buffs.find(b => b.id === 'ellen_e2_cd')
    const sim0 = mk([{ kitId: 'ellen', eidolon: 0 }])
    const el0 = sim0.roster.find(u => u.kitId === 'ellen')!
    const shark0 = sim0.find(`shark_${el0.id}`)!
    const rt0 = sim0.rt(el0) as { bites?: number }
    rt0.bites = 0
    sim0.kits.get('ellen')!.onSummonTurn!(sim0, shark0, el0, sim0.rt(el0))
    out.push(case_('ELLEN.E2 Sharkboo grants an extra charge and a 40% CRIT DMG buff for the next Ice Sea Diving',
      rt.bites === 2 && !!cd && cd.mods.some(m => m.stat === 'critDmg' && Math.abs(m.value - 0.4) < 1e-9) && rt0.bites === 1,
      `e2=${rt.bites} e0=${rt0.bites} cd=${!!cd}`))
  }

  {
    const sim = mk([{ kitId: 'ellen', eidolon: 6 }])
    const ellen = sim.roster.find(u => u.kitId === 'ellen')!
    const kit = sim.kits.get('ellen')!
    const rt = sim.rt(ellen) as { revelry?: number; bites?: number }
    ellen.energy = ellen.maxEnergy
    sim.newAttack()
    kit.perform!(sim, ellen, { kind: 'ult' }, sim.rt(ellen))
    out.push(case_('ELLEN.E6 the Ultimate grants one Revelry Instant stack (max 2)', rt.revelry === 1, `stacks=${rt.revelry}`))
  }

  {
    const sim = mk([{ kitId: 'ellen', eidolon: 6 }, { kitId: 'astra_yao' }])
    const ellen = sim.roster.find(u => u.kitId === 'ellen')!
    const kit = sim.kits.get('ellen')!
    const rt = sim.rt(ellen) as { revelry?: number; bites?: number }
    ellen.energy = ellen.maxEnergy
    sim.newAttack()
    kit.perform!(sim, ellen, { kind: 'ult' }, sim.rt(ellen))
    const dove = sim.logger.events.some((e: any) => JSON.stringify(e.payload ?? {}).includes('Ice Sea Diving'))
    out.push(case_('ELLEN.E6 Zoned In on Zero end consumes Revelry Instant and grants extra turn', (rt.revelry ?? 0) === 0 && dove, `stacks=${rt.revelry} bites=${rt.bites} dove=${dove}`))
  }

  // ---------------------------------------------------------------- Astra Yao
  {
    const sim = mk([{ kitId: 'astra_yao', eidolon: 1 }, { kitId: 'ellen' }])
    const astra = sim.roster.find(u => u.kitId === 'astra_yao')!
    const ellen = sim.roster.find(u => u.kitId === 'ellen')!
    const ay = sim.kits.get('astra_yao')!
    const el = sim.kits.get('ellen')!
    astra.energy = astra.maxEnergy
    sim.newAttack()
    ay.perform!(sim, astra, { kind: 'ult' }, sim.rt(astra))
    const at = sim.logger.events.length
    sim.newAttack()
    el.perform!(sim, ellen, { kind: 'basic' }, sim.rt(ellen))
    const trueHits = sim.logger.events.slice(at).filter((e: any) => e.type === 'DAMAGE_DEALT' && e.attackType === 'true' && e.payload?.label === 'True DMG')
    out.push(case_('ASTRA.E1 while the Zone is active an ally Basic ATK adds 24% of its damage as True DMG',
      trueHits.length === 1 && Number(trueHits[0].payload?.amount) > 0, `true=${trueHits.length}`))
  }

  {
    const sim = mk([{ kitId: 'astra_yao', eidolon: 2 }, { kitId: 'ellen' }])
    const astra = sim.roster.find(u => u.kitId === 'astra_yao')!
    const ellen = sim.roster.find(u => u.kitId === 'ellen')!
    const ay = sim.kits.get('astra_yao')!
    const rt = sim.rt(astra) as { sync?: number }
    rt.sync = 5
    sim.newAttack()
    ay.perform!(sim, astra, { kind: 'skill' }, sim.rt(astra))
    const cd = ellen.buffs.find(b => b.id === 'astra_e2_cd')
    out.push(case_('ASTRA.E2 each Syncopation adds 4% CRIT DMG to all allies (5 stacks = 20%)',
      !!cd && cd.mods.some(m => m.stat === 'critDmg' && Math.abs(m.value - 0.2) < 1e-9), `cd=${cd ? cd.mods[0]?.value : 'none'}`))
  }

  {
    const sim = mk([{ kitId: 'astra_yao', eidolon: 6 }])
    const astra = sim.roster.find(u => u.kitId === 'astra_yao')!
    const ay = sim.kits.get('astra_yao')!
    astra.energy = astra.maxEnergy
    sim.newAttack()
    ay.perform!(sim, astra, { kind: 'ult' }, sim.rt(astra))
    const afterFirst = { energy: astra.energy, n: (sim.rt(astra) as { e6Ult?: number }).e6Ult }
    astra.energy = astra.maxEnergy
    sim.newAttack()
    ay.perform!(sim, astra, { kind: 'ult' }, sim.rt(astra))
    out.push(case_('ASTRA.E6 the first Ultimate refills 240 Energy; the next one does not',
      afterFirst.n === 1 && afterFirst.energy >= 240 && astra.energy < 240,
      `first=${afterFirst.energy}/${afterFirst.n} second=${astra.energy}`))
  }

  // ---------------------------------------------------------------- Aeon ★ Aha
  {
    const lvl = (eid: number) => {
      const sim = mk([{ kitId: 'aeon_aha', eidolon: eid }, { kitId: 'ellen' }])
      const aha = sim.roster.find(u => u.kitId === 'aeon_aha')!
      const kit = sim.kits.get('aeon_aha')!
      ;(sim.rt(aha) as { wish?: number }).wish = 8
      sim.newAttack()
      kit.perform!(sim, aha, { kind: 'ult' }, sim.rt(aha))
      const pen = aha.buffs.find(b => b.id === 'aha_faces_pen')
      const cr = aha.buffs.find(b => b.id === 'aha_faces_cr')
      return { pen: pen?.mods[0]?.value, cr: cr?.mods[0]?.value }
    }
    const e0 = lvl(0)
    const e2 = lvl(2)
    out.push(case_('AHA.E2 Face of Elation reaches Lv.2: DEF ignore 30%→60%, CRIT Rate 12%→20%',
      e0.pen === 0.3 && e0.cr === 0.12 && e2.pen === 0.6 && e2.cr === 0.2,
      `e0=${JSON.stringify(e0)} e2=${JSON.stringify(e2)}`))
  }

  {
    const dmg = (eid: number) => {
      const sim = mk([{ kitId: 'aeon_aha', eidolon: eid }, { kitId: 'ellen' }], 11)
      const aha = sim.roster.find(u => u.kitId === 'aeon_aha')!
      const ellen = sim.roster.find(u => u.kitId === 'ellen')!
      sim.addCb(ellen, 100, 2)
      const at = sim.logger.events.length
      sim.newAttack()
      sim.kits.get('aeon_aha')!.perform!(sim, aha, { kind: 'basic' }, sim.rt(aha))
      const hit = sim.logger.events.slice(at).find((e: any) => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Starfrost, Showtime!')
      return Number(hit?.payload?.amount ?? 0)
    }
    const e0 = dmg(0)
    const e4 = dmg(4)
    out.push(case_('AHA.E4 Elation DMG also counts 100% of teammates\' Certified Banger', e4 > e0, `e0=${e0} e4=${e4}`))
  }

  {
    const sim = mk([{ kitId: 'aeon_aha', eidolon: 6 }, { kitId: 'ellen' }])
    const aha = sim.roster.find(u => u.kitId === 'aeon_aha')!
    const foe = sim.livingEnemiesOf(aha)[0]!
    const floor = foe.elationDebt ?? 0
    foe.hp = foe.maxHp * 0.1
    sim.kits.get('aeon_aha')!.onAfterAttack!(sim, aha, foe, 'basic', sim.rt(aha), 1)
    out.push(case_('AHA.E6 enemies always carry 20% Elation Debt and HP inside the claim is lost',
      floor >= foe.maxHp * 0.2 - 1 && (foe.dead || foe.hp === 0),
      `debt=${Math.round(floor)}/${Math.round(foe.maxHp * 0.2)} dead=${foe.dead}`))
  }

  return out
}
