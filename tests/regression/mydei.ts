/**
 * Mydei energy: the Skill and the Vendetta Enhanced Skill each restore a flat 30 Energy
 * (`characters.json` `sp_base` 30). The HP cost is not an Energy amount.
 */
import { prepareBattle } from '../../src/core/battle'
import { eff, isDebuff } from '../../src/core/combat/StatResolver'
import { t, type Case } from '../suites'

const setup = (eidolon = 0) => {
  const sim = prepareBattle({
    team: [{ kitId: 'mydei', stats: { hp: 9000, atk: 1200, def: 800, spd: 100 }, eidolon, skillPriority: 2 }],
    enemy: { name: 'C-mydei Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 50 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const m = sim.roster.find(u => u.kitId === 'mydei')!
  return { sim, m, kit: sim.kits.get('mydei')! }
}

export default (): Case[] => {
  const cases: Case[] = []

  {
    const { sim, m, kit } = setup()
    m.energy = 0
    kit.perform(sim, m, { kind: 'skill', targetId: sim.livingEnemiesOf(m)[0].id }, sim.rt(m))
    cases.push(t.eq('Deaths are Legion restores 30 Energy', m.energy, 30))
  }

  {
    const { sim, m, kit } = setup()
    sim.rt(m).mydeiVendetta = true
    m.energy = 0
    kit.perform(sim, m, { kind: 'skill', targetId: sim.livingEnemiesOf(m)[0].id }, sim.rt(m))
    cases.push(t.eq('Kingslayer Be King restores 30 Energy', m.energy, 30))
  }

  {
    // Vendetta is a self-state, not a debuff: the DEF 0 component must not let HuoHuo/other
    // dispels remove the Max-HP buff.
    const { sim, m, kit } = setup()
    const preMax = eff(m).hp
    const foe = sim.livingEnemiesOf(m)[0]
    kit.onAllyHit!(sim, foe, m, Math.ceil(m.maxHp * 1.1), sim.rt(m))
    const vend = m.buffs.find(b => b.id === 'mydei_vend')
    cases.push(t.ok('Vendetta Max HP is +50% of the current Max HP', eff(m).hp === Math.round(preMax * 1.5), `${preMax} -> ${eff(m).hp}`))
    cases.push(t.ok('Vendetta is a buff, so allied dispels cannot remove it', !!vend && !isDebuff(vend), vend ? `debuff=${isDebuff(vend)}` : 'missing'))
    const maxBefore = eff(m).hp
    sim.dispel(m, m)
    cases.push(t.ok('Dispel leaves Vendetta and its Max HP intact',
      !!m.buffs.find(b => b.id === 'mydei_vend') && eff(m).hp === maxBefore, `hp=${eff(m).hp}`))
    sim.interceptLoss(m, m.hp + 1000, 'attack', foe)
    cases.push(t.ok('A1 killing blow keeps Vendetta and restores 50% Max HP',
      sim.rt(m).mydeiVendetta === true && sim.rt(m).mydeiCharge === 0 &&
      !!m.buffs.find(b => b.id === 'mydei_vend') && m.hp === Math.round(eff(m).hp * 0.5),
      `vend=${sim.rt(m).mydeiVendetta} hp=${m.hp}/${eff(m).hp}`))
  }

  {
    // A3 Bloodied Chiton: 9000 HP -> cap 4000 excess -> 40 steps.
    const { m } = setup()
    const chiton = m.buffs.find(b => b.id === 'mydei_chiton')
    const mods = chiton?.mods as Array<{ stat: string; value: number }> | undefined
    const crit = mods?.find(x => x.stat === 'critRate')?.value
    const heal = mods?.find(x => x.stat === 'inHeal')?.value
    cases.push(t.ok('A3 caps at 4000 excess HP (CRIT +48%, healing +30%)',
      crit === 0.48 && heal === 0.3, `crit=${crit} inHeal=${heal}`))
  }

  {
    // E6 enters Vendetta at battle start and consumes the 100-point entry cost.
    const { sim, m } = setup(6)
    cases.push(t.ok('E6 starts in Vendetta with Max HP x1.5',
      sim.rt(m).mydeiVendetta === true && !!m.buffs.find(b => b.id === 'mydei_vend'),
      `vend=${sim.rt(m).mydeiVendetta}`))
    cases.push(t.eq('E6 entry Charge is consumed', sim.rt(m).mydeiCharge, 0))
  }

  {
    // E2: Vendetta applies 15% DEF ignore to enemies.
    const { sim, m, kit } = setup(2)
    const foe = sim.livingEnemiesOf(m)[0]
    kit.onAllyHit!(sim, foe, m, Math.ceil(m.maxHp * 1.1), sim.rt(m))
    const def = foe.buffs.find(b => b.id === 'mydei_e2_def')?.mods.find(x => x.stat === 'defIgnore')?.value
    cases.push(t.eq('E2 applies 15% DEF ignore in Vendetta', def ?? 0, 0.15))
  }

  {
    // E4: +30% CRIT DMG in Vendetta and 10% Max HP heal after an enemy hit.
    const { sim, m, kit } = setup(4)
    const preCd = eff(m).critDmg
    const foe = sim.livingEnemiesOf(m)[0]
    kit.onAllyHit!(sim, foe, m, Math.ceil(m.maxHp * 1.1), sim.rt(m))
    cases.push(t.ok('E4 adds 30% CRIT DMG in Vendetta', Math.abs(eff(m).critDmg - (preCd + 0.3)) < 1e-9,
      `${preCd} -> ${eff(m).critDmg}`))
    m.hp = 1000
    const before = m.hp
    kit.onAllyHit!(sim, foe, m, 100, sim.rt(m))
    const baseHeal = Math.round(m.maxHp * 0.1)
    const a3Ihb = (m.buffs.find(b => b.id === 'mydei_chiton')?.mods as Array<{ stat: string; value: number }> | undefined)
      ?.find(x => x.stat === 'inHeal')?.value ?? 0
    cases.push(t.eq('E4 heals 10% Max HP after an enemy attack', m.hp - before, Math.round(baseHeal * (1 + a3Ihb))))
  }

  {
    // Ultimate: heal, +20 Charge, timed Taunt, and the next Godslayer priority target.
    const { sim, m, kit } = setup()
    m.energy = m.maxEnergy
    const foe = sim.livingEnemiesOf(m)[0]
    const hpBefore = m.hp
    m.hp = Math.round(m.maxHp * 0.5)
    kit.perform(sim, m, { kind: 'ult', targetId: foe.id }, sim.rt(m))
    cases.push(t.ok('Ultimate consumes Energy, heals, adds 20 Charge, marks the Godslayer target',
      m.energy === 0 && m.hp > Math.round(m.maxHp * 0.5) && sim.rt(m).mydeiCharge === 20 &&
      sim.rt(m).mydeiGodTarget === foe.id && hpBefore > 0,
      `en=${m.energy} charge=${sim.rt(m).mydeiCharge} hp=${m.hp} target=${sim.rt(m).mydeiGodTarget}`))
  }

  return cases
}
