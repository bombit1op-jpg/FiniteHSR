/**
 * P1.18 DMG Boost: pins the raw additive Type/Element/All pool, dual-tag `also` boosts,
 * and gear-driven conditionals. Break/Elation stay outside the pool; `noDmgBoost`
 * drops only the pool, never `finalDmgBoost`. Traces carry resolved contributions and
 * logs expose them without duplicating numeric fields into DAMAGE_CALCULATED payloads.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type BattleSetup } from '../../src/core/battle'
import { computeBreakDamage, dealElationDamage, type DmgTrace } from '../../src/core/combat/DamageCalculator'
import { dmgBoostMult } from '../../src/core/combat/StatResolver'
import type { Mod } from '../../src/core/effects/Buff'
import type { Buff } from '../../src/core/effects/Buff'
import type { DmgType, Unit } from '../../src/core/entities/Unit'
import { LIGHT_CONES } from '../../src/core/gear'
import { mob } from '../_helpers/battle'
import { REPO_ROOT, t, type Case } from '../suites'

type Mods = Array<[string, number]>
type Ev = { eventId: number; type: string; sourceId?: string; targetId?: string; payload: Record<string, unknown> }
type HitSpec = { type?: DmgType; also?: DmgType[]; noDmgBoost?: boolean; hpFrac?: number }

interface ProbeOpts {
  sourceMods?: Mods
  enemyMods?: Mods
  hits?: HitSpec[]
  coneId?: string
}

interface Probe {
  sim: ReturnType<typeof prepareBattle>
  a: Unit
  e: Unit
  traces: DmgTrace[]
  events: Ev[]
  starts: Ev[]
  calcs: Ev[]
  dealt: Ev[]
  ends: Ev[]
}

const near = (a: number, b: number): boolean => Number.isFinite(a) && Math.abs(a - b) <= 1e-9
const flat = (s: string): string => s
  .replace(/&#x2212;|−/g, '-')
  .replace(/&#xd7;|×/g, '×')
  .replace(/&#xa0;|&nbsp;|\u00a0/g, ' ')
  .replace(/\\/g, '')
  .replace(/\s+/g, ' ')

const buffs = (mods: Mods): Buff[] => mods.map(([stat, value], i) => ({
  id: `p18_${i}`, name: `p18_${i}`, turns: Infinity,
  mods: [{ stat: stat as Mod['stat'], value }],
}) as Buff)

function mkUnit(side: 'ally' | 'enemy', mods: Mods = [], maxToughness = 0): Unit {
  return {
    id: side, name: side, side, kind: side === 'ally' ? 'char' : 'enemy', elem: 'Wind',
    base: { level: side === 'ally' ? 80 : 95, hp: 1000, atk: 1000, def: 500, spd: 100, critRate: 0, critDmg: 0.5 },
    hp: 1e9, maxHp: 1e9, energy: 0, maxEnergy: 100, av: 0, buffs: buffs(mods), dots: [],
    toughness: 0, maxToughness, broken: false, weaknesses: [], res: { Wind: 0 },
  } as unknown as Unit
}

function probe(opts: ProbeOpts = {}): Probe {
  const hits = opts.hits ?? [{ type: 'skill' }]
  const setup: BattleSetup = {
    team: [{
      kitId: 'danheng', name: 'P18 Source', level: 80, traces: false, eidolon: 0, path: 'Erudition',
      stats: { atk: 1000, critRate: 0, critDmg: 0.5 },
      ...(opts.coneId ? { gear: { coneId: opts.coneId, si: 1 } } : {}),
    }],
    enemy: mob({ hp: 1e9, level: 95, res: {}, toughness: 0, toughnessBars: [] }),
    cycles: 1, seed: 7,
    manualMods: (opts.enemyMods ?? []).map(([stat, value]) => ({ side: 'enemy' as const, stat, value })),
    log: { debug: 6 },
  }
  const sim = prepareBattle(setup)
  const a = sim.roster.find(u => u.name === 'P18 Source')!
  const e = sim.roster.find(u => u.side === 'enemy' && u.kind === 'enemy')!
  if (opts.sourceMods?.length)
    sim.addBuff(a, { id: 'p18_source', name: 'p18_source', mods: opts.sourceMods.map(([stat, value]) => ({ stat: stat as Mod['stat'], value })), turns: Infinity })
  for (const hit of hits) {
    if (hit.hpFrac !== undefined) e.hp = Math.floor(e.maxHp * hit.hpFrac)
    sim.hit(a, e, {
      type: hit.type ?? 'skill', elem: 'Wind', mult: 1, flat: 0, canCrit: false,
      ...(hit.also ? { also: hit.also } : {}),
      ...(hit.noDmgBoost === undefined ? {} : { noDmgBoost: hit.noDmgBoost }),
      label: 'P1.18 probe',
    })
  }
  const events = sim.logger.events as unknown as Ev[]
  return {
    sim, a, e, traces: sim.logger.damage.slice(), events,
    starts: events.filter(v => v.type === 'HIT_START'),
    calcs: events.filter(v => v.type === 'DAMAGE_CALCULATED'),
    dealt: events.filter(v => v.type === 'DAMAGE_DEALT'),
    ends: events.filter(v => v.type === 'HIT_END'),
  }
}

function rawChain(t: DmgTrace): number {
  const base = t.stat * t.mult * t.vsBroken + t.flat
  const crit = t.crit ? 1 + t.critDmg + t.critBonus : 1
  const boost = t.noBoost ? 1 : 1 + t.boost
  const weaken = Math.max(0, 1 - t.weaken)
  const atkDef = 200 + 10 * t.atkLvl
  const foeDef = (200 + 10 * t.foeLvl) * Math.max(0, 1 - t.defPen)
  const def = atkDef / (foeDef + atkDef)
  return Math.floor(base * crit * boost * weaken * def * t.resMult * (1 + Math.min(2.5, Math.max(0, t.vuln))) * t.mitMult * (t.broken ? 1 : 0.9) * (1 + t.final))
}

export default function (): Case[] {
  const md = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/DMG Boost.md'), 'utf8'))
  const dmgMd = flat(readFileSync(join(REPO_ROOT, 'docs/combat_mechanics/Damage.md'), 'utf8'))
  const raw = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data/data/combat_mechanics.json'), 'utf8')) as Record<string, { text?: string }>
  const rawBoost = flat(raw['DMG Boost']?.text ?? '')
  const rawElation = flat(raw['Elation DMG']?.text ?? '')
  const formula = 'DMG Boost Multiplier=1+Type DMG Boost+Elemental DMG Boost+All DMG Boost'
  const additive = 'Different sources of DMG Boosts stack additively.'
  const exclusion = 'not affected by DMG Boosts'

  const pool = buffs([['boost:skill', 0.2], ['dmg:Wind', 0.3], ['dmgAll', 0.1], ['boost:fua', 0.15], ['boost:ult', 0.4]])
  const cone = LIGHT_CONES.find(c => c.id === 'birth_self')!
  const coneHealthy = mkUnit('enemy')
  const coneLow = mkUnit('enemy')
  coneLow.hp = Math.floor(coneLow.maxHp * 0.4)
  const hook = (u: Unit, e: Unit, type: DmgType) => cone.hitMods!(undefined as never, u, e, type, 1)

  const pAdd = probe({ sourceMods: [['boost:skill', 0.2], ['dmg:Wind', 0.3], ['dmgAll', 0.1], ['boost:fua', 0.15]], hits: [{ type: 'skill', also: ['fua'] }] })
  const pWrong = probe({ sourceMods: [['boost:ult', 0.4], ['dmg:Fire', 0.3], ['boost:fua', 0.15]], hits: [{ type: 'skill' }, { type: 'skill', also: ['fua'] }] })
  const pCone = probe({ coneId: 'birth_self', hits: [{ type: 'fua', hpFrac: 1 }, { type: 'fua', hpFrac: 0.4 }, { type: 'skill', hpFrac: 0.4 }] })
  const pNo = probe({ sourceMods: [['boost:skill', 1], ['dmgAll', 0.5], ['finalDmgBoost', 0.3]], hits: [{ type: 'skill' }, { type: 'skill', noDmgBoost: true }] })
  const pLog = probe({ sourceMods: [['boost:skill', 0.2], ['dmg:Wind', 0.3], ['dmgAll', 0.1], ['boost:fua', 0.15]], hits: [{ type: 'skill', also: ['fua'] }] })

  const addIds = [pAdd.starts[0]!.eventId, pAdd.calcs[0]!.eventId, pAdd.dealt[0]!.eventId, pAdd.ends[0]!.eventId]
  const coneIds = pCone.calcs.map(v => v.eventId)
  const noIds = pNo.calcs.map(v => v.eventId)
  const logIds = [pLog.starts[0]!.eventId, pLog.calcs[0]!.eventId, pLog.dealt[0]!.eventId, pLog.ends[0]!.eventId]
  const allowedKeys = ['boost', 'broken', 'crit', 'critRate', 'defPen', 'dmg', 'mit', 'mult', 'noBoost', 'res', 'resPen', 'sourceId', 'stat', 'targetId', 'trace', 'vuln', 'weaken'].sort()
  const breakdown = pLog.dealt[0]!.payload.breakdown as Record<string, unknown> | undefined

  const boostedBreak = computeBreakDamage({ attacker: mkUnit('ally', [['dmgAll', 1], ['boost:ult', 1], ['boost:skill', 1]]), target: mkUnit('enemy', [], 60), elem: 'Wind', kind: 'break' })
  const cleanBreak = computeBreakDamage({ attacker: mkUnit('ally'), target: mkUnit('enemy', [], 60), elem: 'Wind', kind: 'break' })
  const boostedElation = dealElationDamage({ attacker: mkUnit('ally', [['dmgAll', 1], ['boost:ult', 1], ['boost:skill', 1]]), target: mkUnit('enemy'), elem: 'Wind', type: 'elation', statValue: 1000, mult: 1, canCrit: false }, () => 0).dmg
  const cleanElation = dealElationDamage({ attacker: mkUnit('ally'), target: mkUnit('enemy'), elem: 'Wind', type: 'elation', statValue: 1000, mult: 1, canCrit: false }, () => 0).dmg

  return [
    t.ok('P1.18.DATA.001 raw docs pin additive Type/Element/All boosts and Break/Elation exclusions',
      md.includes(additive) && md.includes(exclusion) && dmgMd.includes(formula)
      && rawBoost.includes(additive) && rawBoost.includes(exclusion) && rawElation.includes('not affected by DMG Boost')),
    t.ok('P1.18.STAT.001 boost pool sums Type, Element, All and opt-in also tags only',
      near(dmgBoostMult(pool, 'Wind', 'skill'), 1.6)
      && near(dmgBoostMult(pool, 'Wind', 'skill', ['fua']), 1.75)
      && near(dmgBoostMult(pool, 'Fire', 'skill'), 1.3)
      && near(dmgBoostMult(pool, 'Wind', 'ult'), 1.8),
      `skill=${dmgBoostMult(pool, 'Wind', 'skill')} also=${dmgBoostMult(pool, 'Wind', 'skill', ['fua'])} wrongElem=${dmgBoostMult(pool, 'Fire', 'skill')} wrongType=${dmgBoostMult(pool, 'Wind', 'ult')}`),
    t.ok('P1.18.STAT.002 conditional cone boost fires only on FUA into a target at or below half HP',
      hook(mkUnit('ally'), coneHealthy, 'fua').length === 0
      && hook(mkUnit('ally'), coneLow, 'fua').some(m => m.stat === 'boost:fua' && near(m.value, 0.24))
      && hook(mkUnit('ally'), coneLow, 'skill').length === 0,
      `healthyFua=${JSON.stringify(hook(mkUnit('ally'), coneHealthy, 'fua'))} lowFua=${JSON.stringify(hook(mkUnit('ally'), coneLow, 'fua'))} lowSkill=${JSON.stringify(hook(mkUnit('ally'), coneLow, 'skill'))}`),
    t.ok('P1.18.EXEC.001 additive pool and also tags survive the real hit pipeline',
      addIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > addIds[i - 1]!))
      && pAdd.starts[0]!.sourceId === pAdd.a.id && pAdd.calcs[0]!.sourceId === pAdd.a.id
      && pAdd.calcs[0]!.targetId === pAdd.e.id && pAdd.dealt[0]!.targetId === pAdd.e.id
      && near(pAdd.traces[0]!.boost, 0.75)
      && pAdd.traces[0]!.dmg === rawChain(pAdd.traces[0]!)
      && Number(pAdd.calcs[0]!.payload.dmg) === pAdd.traces[0]!.dmg
      && Number(pAdd.dealt[0]!.payload.amount) === pAdd.traces[0]!.dmg,
      `ids=${addIds.join(',')} boost=${pAdd.traces[0]!.boost} dmg=${pAdd.traces[0]!.dmg} raw=${rawChain(pAdd.traces[0]!)}`),
    t.ok('P1.18.EXEC.002 wrong type/element boosts stay inert; also tag is opt-in',
      near(pWrong.traces[0]!.boost, 0) && near(pWrong.traces[1]!.boost, 0.15)
      && pWrong.traces[1]!.dmg > pWrong.traces[0]!.dmg
      && pWrong.calcs[0]!.sourceId === pWrong.a.id && pWrong.calcs[1]!.sourceId === pWrong.a.id,
      `ids=${pWrong.calcs.map(v => v.eventId).join(',')} boost=${pWrong.traces.map(v => v.boost).join(',')} dmg=${pWrong.traces.map(v => v.dmg).join(',')}`),
    t.ok('P1.18.EXEC.003 conditional cone boost applies only to low-HP FUA and leaves no transient buff',
      coneIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > coneIds[i - 1]!))
      && near(pCone.traces[0]!.boost, 0.24) && near(pCone.traces[1]!.boost, 0.48) && near(pCone.traces[2]!.boost, 0)
      && pCone.traces[1]!.dmg > pCone.traces[0]!.dmg
      && pCone.a.buffs.every(b => b.id !== '_gearhm'),
      `ids=${coneIds.join(',')} boost=${pCone.traces.map(v => v.boost).join(',')} dmg=${pCone.traces.map(v => v.dmg).join(',')} residual=${pCone.a.buffs.some(b => b.id === '_gearhm')}`),
    t.ok('P1.18.DMG.001 noDmgBoost skips only the boost pool; Break and Elation ignore general boosts',
      near(pNo.traces[0]!.boost, 1.5) && near(pNo.traces[1]!.boost, 1.5)
      && pNo.traces[1]!.noBoost && pNo.traces[0]!.noBoost === false
      && pNo.traces[0]!.dmg === rawChain(pNo.traces[0]!) && pNo.traces[1]!.dmg === rawChain(pNo.traces[1]!)
      && pNo.traces[1]!.dmg < pNo.traces[0]!.dmg
      && boostedBreak === cleanBreak && boostedElation === cleanElation,
      `ids=${noIds.join(',')} boost=${pNo.traces.map(v => v.boost).join(',')} dmg=${pNo.traces.map(v => v.dmg).join(',')} break=${boostedBreak}/${cleanBreak} elation=${boostedElation}/${cleanElation}`),
    t.ok('P1.18.LOG.001 resolved boost lives in trace/breakdown, not in new payload numeric fields',
      logIds.every((v, i) => Number.isFinite(v) && (i === 0 || v > logIds[i - 1]!))
      && near(pLog.traces[0]!.boost, 0.75) && near(Number(pLog.calcs[0]!.payload.boost), 0.75)
      && pLog.calcs[0]!.payload.noBoost === false
      && pLog.sim.logger.damageBreakdown().includes('DMG Boost   = 1.750')
      && near(Number(breakdown?.boost), 0.75) && breakdown?.boost === pLog.traces[0]!.boost
      && Object.keys(pLog.calcs[0]!.payload).sort().every(k => allowedKeys.includes(k))
      && Object.keys(pLog.calcs[0]!.payload).length === allowedKeys.length
      && pLog.sim.logger.damage[Number(pLog.calcs[0]!.payload.trace) - 1] === pLog.traces[0]!,
      `ids=${logIds.join(',')} boost=${pLog.traces[0]!.boost} keys=${Object.keys(pLog.calcs[0]!.payload).sort().join(',')} bd=${breakdown?.boost} has=${pLog.sim.logger.damageBreakdown().includes('DMG Boost   = 1.750')} same=${pLog.sim.logger.damage[Number(pLog.calcs[0]!.payload.trace) - 1] === pLog.traces[0]!}`),
  ]
}
