/**
 * P1.25 Elation DMG regression: pins the separate Elation formula (no DMG Boost, Elation+All
 * vulnerability only, level/Elation/Skill/Punchline/CB/Merrymake multipliers) and the attack
 * identity of bonus Elation instances. Great Boon and Top Loot Box are explicitly not attack
 * uses, so they must not fan out onAfterAttack; ordinary Elation hits must still do so.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dealElationDamage, makeRng, traceDamage, type DmgTrace } from '../../src/core/combat/DamageCalculator'
import { bonusCbElationHit, bonusElationHit, cbElationHit, elationHit, punchlineMult } from '../../src/core/elation'
import type { KitDef } from '../../src/core/kit'
import { Simulator } from '../../src/core/simulator'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>

const near = (a: number, b: number, tol = 1e-6): boolean => Number.isFinite(a) && Math.abs(a - b) <= tol
const ratio = (a: number, b: number): number => b === 0 ? NaN : a / b

function mkUnit(side: 'ally' | 'enemy', mods: Mods = []): any {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem: 'Fire',
    base: { level: side === 'ally' ? 80 : 95, hp: 1000, atk: 1000, def: 0, spd: 100, critRate: 1, critDmg: 1 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0,
    buffs: mods.map(([stat, value], i) => ({ id: `p25_${i}`, name: `p25_${i}`, turns: Infinity, mods: [{ stat, value }] })),
    dots: [], toughness: 0, maxToughness: 0, broken: false, weaknesses: [], res: {},
  }
}

function formula(attackerMods: Mods = [], targetMods: Mods = [], mult = 1000): number {
  const a = mkUnit('ally', attackerMods)
  const e = mkUnit('enemy', targetMods)
  return dealElationDamage({ attacker: a, target: e, elem: 'Fire', type: 'elation', statValue: 1, mult, canCrit: true }, makeRng(7)).dmg
}

export default (): Case[] => {
  const cases: Case[] = []
  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Elation DMG.md'), 'utf8')
  const rawChars = readFileSync(join(REPO_ROOT, 'hsr-data/characters.json'), 'utf8')
  const rawCone = readFileSync(join(REPO_ROOT, 'hsr-data/data/lightcones.json'), 'utf8')
  cases.push(t.ok(
    'P1.25.DATA.001 raw/docs Elation formula and non-attack tags',
    /not affected by DMG Boost/i.test(docs)
      &&     /Vulnerability Multiplier= 1\+Elation DMG Vulnerability\+All-Type Vulnerability/.test(docs)

      && rawChars.includes('Triggering the \\"Great Boon\\" effect is not considered as using 1 instance of attack.')
      && /param_list/.test(rawCone),
  ))

  const boosted = formula([['dmgAll', 1], ['boost:skill', 1], ['elation', 1]], [['vuln:Fire', 0.5], ['vulnType:skill', 0.5], ['vulnElation', 0.2], ['vulnAll', 0.1]])
  cases.push(t.ok('P1.25.DMG.001 no DMG Boost; only Elation+All vulnerability', near(ratio(boosted, formula()), 1.3, 0.01)))

  let afterHits = 0
  const probeKit: KitDef = {
    id: 'p25_probe', name: 'P25 Probe', elem: 'Fire', energyMax: 140,
    base: { level: 80, hp: 1000, atk: 1000, def: 500, spd: 100, path: 'Elation' },
    decide: () => ({ kind: 'basic' }),
    perform: () => {},
    onAfterAttack: () => { afterHits++ },
  }
  const newSim = (mods: Mods = []) => {
    const sim = new Simulator({ cycles: 1, seed: 7 })
    sim.kits.set(probeKit.id, probeKit)
    const a = sim.addChar(probeKit.id, 'P25 Probe', { hp: 10000, atk: 2000, def: 1000, spd: 100 })
    const e = sim.addEnemy({ name: 'P25 Foe', hp: 1e9, spd: 1, level: 95, toughness: 0, weaknesses: ['Fire'], atk: 1 })
    for (const [stat, value] of mods) sim.addBuff(a, { id: `p25_${stat}`, name: `p25_${stat}`, mods: [{ stat: stat as any, value }], turns: Infinity })
    afterHits = 0
    return { sim, a, e }
  }

  const plain = newSim()
  const skilled = newSim([['elSkillDmg', 0.3]])
  const dPlain = elationHit(plain.sim, plain.a, plain.e, 0.5, 'plain', 'Fire', true)
  const dSkill = elationHit(skilled.sim, skilled.a, skilled.e, 0.5, 'skill', 'Fire', true, undefined, false, true)
  cases.push(t.ok('P1.25.DMG.002 Elation Skill multiplier folds into helper', near(ratio(dSkill, dPlain), 1.3, 0.01)))

  const pool = newSim()
  pool.sim.gainPunchline(100)
  const dPool = elationHit(pool.sim, pool.a, pool.e, 0.5, 'pool', 'Fire', true)
  const dBase = elationHit(newSim().sim, newSim().a, newSim().e, 0.5, 'base', 'Fire', true)
  cases.push(t.ok('P1.25.DMG.003 Punchline multiplier uses shared pool', near(ratio(dPool, dBase), punchlineMult(100), 0.01)))

  const cb = newSim([['merrymake', 0.5]])
  cb.sim.addCb(cb.a, 100)
  const dCb = cbElationHit(cb.sim, cb.a, cb.e, 0.5, 'cb', 'Fire')
  const dNoCb = elationHit(newSim().sim, newSim().a, newSim().e, 0.5, 'nocb', 'Fire', true, 0)
  cases.push(t.ok('P1.25.DMG.004 CB punctuation × Merrymake', near(ratio(dCb, dNoCb), punchlineMult(100) * 1.5, 0.02)))

  const attack = newSim()
  elationHit(attack.sim, attack.a, attack.e, 0.5, 'attack', 'Fire', true)
  cases.push(t.ok('P1.25.EXEC.001 ordinary Elation hit is an attack use', afterHits === 1))

  const bonus = newSim()
  bonus.sim.addCb(bonus.a, 40)
  bonusElationHit(bonus.sim, bonus.a, bonus.e, 0.5, 'bonus', 'Fire')
  bonusCbElationHit(bonus.sim, bonus.a, bonus.e, 0.5, 'bonus cb', 'Fire')
  cases.push(t.ok('P1.25.HIT.001 bonus Elation hits do not fire onAfterAttack', afterHits === 0))

  const traces: DmgTrace[] = []
  const detach = traceDamage(traces)
  dealElationDamage({ attacker: mkUnit('ally'), target: mkUnit('enemy', [['vulnElation', 0.2], ['vulnAll', 0.1]]), elem: 'Fire', type: 'elation', statValue: 1, mult: 1000, canCrit: true }, makeRng(7))
  detach()
  const trace = traces.at(-1)
  cases.push(t.ok('P1.25.LOG.001 damage trace keeps elation identity and combined vuln', !!trace && trace.kind === 'elation' && near(trace.vuln, 0.3) && trace.boost === 0))

  return cases
}
