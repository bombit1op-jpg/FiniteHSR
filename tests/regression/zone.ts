/**
 * P1.55 Zone (Raw: combat_mechanics.json#Zone): Zones are character-only effects, can cover ally
 * and enemy targets, and multiple Zones can coexist. Pins raw mirroring, coexist/precedence,
 * owner lifetime across waves, enemy-target reapplication, and owner-death dispel.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle } from '../../src/core/battle'
import { REPO_ROOT, case_, type Case } from '../suites'

const stats = { hp: 8000, atk: 3000, def: 1000, spd: 120 }
const foe = (name: string, weaknesses: string[] = ['Physical']) => ({
  name, count: 1, hp: 1_000_000, spd: 100, level: 80, toughness: 180,
  weaknesses: weaknesses as never, atk: 60,
})

type Sim = ReturnType<typeof prepareBattle>
type TeamInput = { kitId: string; eidolon?: number }
type Runtime = Record<string, unknown>

function make(team: TeamInput[], techniques: string[] = []): Sim {
  const sim = prepareBattle({
    team: team.map(t => ({ ...stats, ...t })),
    enemy: foe('Foe A'),
    enemyWaves: [[foe('Foe A')], [foe('Foe B')]],
    techniques,
    cycles: 2,
    seed: 7,
  })
  sim.initBattle()
  return sim
}

function unitOf(sim: Sim, kitId: string) {
  return sim.roster.find(u => u.kitId === kitId)!
}

function rtOf(sim: Sim, u: ReturnType<typeof unitOf>): Runtime {
  return sim.rt(u) as unknown as Runtime
}

function hasBuff(u: ReturnType<typeof unitOf>, id: string): boolean {
  return u.buffs.some(b => b.id === id)
}

function buffTurns(u: ReturnType<typeof unitOf>, id: string): number | undefined {
  return u.buffs.find(b => b.id === id)?.turns
}

function advanceWave(sim: Sim, ally: ReturnType<typeof unitOf>): void {
  for (const e of [...sim.livingEnemiesOf(ally)]) { e.hp = 0; e.dead = true }
  ;(sim as unknown as { engine: { advanceWave(): void } }).engine.advanceWave()
}

export default (): Case[] => {
  const cases: Case[] = []

  const rawPath = join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json')
  const raw = JSON.parse(readFileSync(rawPath, 'utf8')) as { Zone: { text: string; tables: unknown[][] } }
  const docs = readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Zone.md'), 'utf8')
  const rawText = raw.Zone.text.replace(/\s+/g, ' ')
  cases.push(case_('P1.55 A1 raw Zone mirrored in docs',
    rawText.includes('Zones are a type of effects that can be activated by characters only.')
      && rawText.includes('Multiple Zones can exist at the same time.')
      && docs.includes('Multiple Zones can exist at the same time.'),
    JSON.stringify({ rawChars: raw.Zone.text.length, docsChars: docs.length })))

  const carriers = JSON.stringify(raw.Zone.tables)
  cases.push(case_('P1.55 A1 raw carriers include all Zone owners',
    ['Cyrene', 'Luocha', 'Yao Guang', 'Mortenax Blade', 'Silver Wolf', 'Tribbie', 'The Dahlia', 'Hysilens', 'Ruan Mei', 'Jiaoqiu']
      .every(name => carriers.includes(name)),
    `${raw.Zone.tables.length} tables`))

  const a = make([
    { kitId: 'luocha' },
    { kitId: 'yao_guang' },
    { kitId: 'cyrene' },
  ], ['luocha'])
  const lc = unitOf(a, 'luocha')
  const yg = unitOf(a, 'yao_guang')
  const cy = unitOf(a, 'cyrene')
  a.performAbility(a.kits.get('yao_guang')!, yg, { kind: 'skill' }, a.rt(yg))
  a.performAbility(a.kits.get('cyrene')!, cy, { kind: 'skill' }, a.rt(cy))
  const before = {
    luochaZone: buffTurns(lc, 'luocha_zone'),
    ygZone: rtOf(a, yg).ygZone,
    ygBuff: buffTurns(yg, 'yg_zone'),
    cyZone: rtOf(a, cy).cyZone,
  }
  cases.push(case_('P1.55 A2 multiple Zones coexist',
    before.luochaZone === 2 && before.ygZone === 3 && before.ygBuff === Infinity && before.cyZone === 2,
    JSON.stringify(before)))

  const b = make([
    { kitId: 'luocha' },
    { kitId: 'yao_guang' },
    { kitId: 'cyrene' },
  ], ['cyrene', 'yao_guang'])
  const lc2 = unitOf(b, 'luocha')
  const yg2 = unitOf(b, 'yao_guang')
  const cy2 = unitOf(b, 'cyrene')
  cases.push(case_('P1.55 A2 zone technique precedence',
    b.preCombat.cancelled.some(x => x.kitId === 'cyrene' && x.cancelledBy === 'zone-replaced')
      && rtOf(b, yg2).ygZone === 3
      && !rtOf(b, cy2).cyZone
      && !hasBuff(lc2, 'luocha_zone'),
    JSON.stringify({
      cancelled: b.preCombat.cancelled.map(x => ({ kitId: x.kitId, by: x.cancelledBy })),
      ygZone: rtOf(b, yg2).ygZone,
      cyZone: rtOf(b, cy2).cyZone,
      luochaZone: hasBuff(lc2, 'luocha_zone'),
    })))

  advanceWave(a, lc)
  const after = {
    wave: a.wave,
    luochaZone: buffTurns(lc, 'luocha_zone'),
    ygZone: rtOf(a, yg).ygZone,
    ygBuff: buffTurns(yg, 'yg_zone'),
    cyZone: rtOf(a, cy).cyZone,
  }
  cases.push(case_('P1.55 A3 owner Zone markers persist across waves',
    after.wave === 2
      && after.luochaZone === before.luochaZone
      && after.ygZone === before.ygZone
      && after.ygBuff === before.ygBuff
      && after.cyZone === before.cyZone,
    JSON.stringify(after)))

  const h = make([{ kitId: 'hysilens' }])
  const hys = unitOf(h, 'hysilens')
  advanceWave(h, hys)
  const hysFoe = h.livingEnemiesOf(hys)[0]
  cases.push(case_('P1.55 A4 new-wave enemies gain active Hysilens Zone marks',
    rtOf(h, hys).zoneActive === true
      && ['hys_zone', 'hys_zone_def', 'hys_zone_atk'].every(id => hasBuff(hysFoe, id)),
    JSON.stringify({ active: rtOf(h, hys).zoneActive, turns: rtOf(h, hys).zoneTurns, buffs: hysFoe.buffs.map(x => x.id) })))

  const j = make([{ kitId: 'jiaoqiu' }])
  const jq = unitOf(j, 'jiaoqiu')
  jq.energy = jq.maxEnergy
  j.performAbility(j.kits.get('jiaoqiu')!, jq, { kind: 'ult' }, j.rt(jq))
  const jqFoeA = j.livingEnemiesOf(jq)[0]
  cases.push(case_('P1.55 A5 Jiaoqiu Zone marker follows owner countdown',
    buffTurns(jqFoeA, 'jq_zone_vuln') === Infinity,
    JSON.stringify({ zone: rtOf(j, jq).zone, turns: buffTurns(jqFoeA, 'jq_zone_vuln') })))
  advanceWave(j, jq)
  const jqFoeB = j.livingEnemiesOf(jq)[0]
  cases.push(case_('P1.55 A4 new-wave enemies gain active Jiaoqiu Zone marks',
    rtOf(j, jq).zone === true && hasBuff(jqFoeB, 'jq_zone_vuln'),
    JSON.stringify({ zone: rtOf(j, jq).zone, buffs: jqFoeB.buffs.map(x => x.id) })))
  j.kill(jqFoeB, jq)
  cases.push(case_('P1.55 A6 owner death dispels Jiaoqiu Zone marks',
    rtOf(j, jq).zone === false && !hasBuff(jqFoeB, 'jq_zone_vuln'),
    JSON.stringify({ zone: rtOf(j, jq).zone, buffs: jqFoeB.buffs.map(x => x.id) })))

  const l = make([{ kitId: 'luocha', eidolon: 4 }], ['luocha'])
  const lc4 = unitOf(l, 'luocha')
  advanceWave(l, lc4)
  const lcFoe = l.livingEnemiesOf(lc4)[0]
  cases.push(case_('P1.55 A4 new-wave enemies gain active Luocha E4 weaken',
    hasBuff(lc4, 'luocha_zone') && hasBuff(lcFoe, 'luocha_e4'),
    JSON.stringify({ zone: hasBuff(lc4, 'luocha_zone'), buffs: lcFoe.buffs.map(x => x.id) })))
  l.kill(lcFoe, lc4)
  cases.push(case_('P1.55 A6 owner death dispels Luocha Zone and enemy weaken',
    !hasBuff(lc4, 'luocha_zone') && !hasBuff(lcFoe, 'luocha_e4'),
    JSON.stringify({ zone: hasBuff(lc4, 'luocha_zone'), buffs: lcFoe.buffs.map(x => x.id) })))

  const d = make([{ kitId: 'hysilens' }])
  const hysD = unitOf(d, 'hysilens')
  const hysFoeD = d.livingEnemiesOf(hysD)[0]
  d.kill(hysFoeD, hysD)
  cases.push(case_('P1.55 A6 owner death dispels Hysilens Zone marks',
    rtOf(d, hysD).zoneActive === false && !hasBuff(hysFoeD, 'hys_zone'),
    JSON.stringify({ active: rtOf(d, hysD).zoneActive, buffs: hysFoeD.buffs.map(x => x.id) })))

  const m = make([{ kitId: 'mortenax_blade', eidolon: 1 }])
  const mb = unitOf(m, 'mortenax_blade')
  mb.energy = mb.maxEnergy
  m.performAbility(m.kits.get('mortenax_blade')!, mb, { kind: 'ult' }, m.rt(mb))
  const mbFoe = m.livingEnemiesOf(mb)[0]
  cases.push(case_('P1.55 A4 Mortenax Blade Ult deploys Zone markers',
    rtOf(m, mb).mbZone === true && hasBuff(mbFoe, 'mb_e1'),
    JSON.stringify({ zone: rtOf(m, mb).mbZone, buffs: mbFoe.buffs.map(x => x.id) })))
  m.kill(mbFoe, mb)
  cases.push(case_('P1.55 A6 owner death dispels Mortenax Blade Zone',
    rtOf(m, mb).mbZone === false
      && !hasBuff(mb, 'mb_fury')
      && !hasBuff(mb, 'mb_a1')
      && !hasBuff(mbFoe, 'mb_e1'),
    JSON.stringify({
      zone: rtOf(m, mb).mbZone,
      allyBuffs: mb.buffs.map(x => x.id),
      foeBuffs: mbFoe.buffs.map(x => x.id),
    })))

  const rm = make([{ kitId: 'ruanmei' }])
  const ruan = unitOf(rm, 'ruanmei')
  const rmFoe = rm.livingEnemiesOf(ruan)[0]
  rmFoe.broken = true
  rmFoe.toughness = 0
  ;(rtOf(rm, ruan) as { rebloom?: string[] }).rebloom = [rmFoe.id]
  rm.turns.turnPrologue(rmFoe)
  cases.push(case_('P1.55 A7 Thanatoplum Rebloom keeps the enemy Broken instead of refilling Toughness',
    rmFoe.broken === true && rmFoe.toughness === 0 && rm.logLines.some(l => l.includes('Thanatoplum Rebloom')),
    JSON.stringify({ broken: rmFoe.broken, toughness: rmFoe.toughness, max: rmFoe.maxToughness })))
  rm.turns.turnPrologue(rmFoe)
  cases.push(case_('P1.55 A7 next recovery refills Toughness after Rebloom is consumed',
    !rmFoe.broken && rmFoe.toughness === rmFoe.maxToughness,
    JSON.stringify({ broken: rmFoe.broken, toughness: rmFoe.toughness, max: rmFoe.maxToughness })))

  return cases
}
