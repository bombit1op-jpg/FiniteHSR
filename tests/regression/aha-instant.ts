/**
 * P1.03 Aha Instant: Punchline-triggered Aha appearance, participant set/order, CC dispel,
 * natural-turn Punchline drain plus regeneration, and Yao Guang's fixed-Punchline extra turn.
 */
import { run, raw, mob } from '../_helpers/battle'
import type { Case } from '../suites'
import { Simulator } from '../../src/core/simulator'
import { KITS } from '../../src/core/kits'
import { elationHit, elationSkillHit } from '../../src/core/elation'

type Ev = { type: string; payload?: Record<string, unknown> }

const events = (sim: ReturnType<typeof run>['sim']): Ev[] => sim.logger.events as unknown as Ev[]
const ahaStarts = (ev: Ev[]): Ev[] => ev.filter(e => e.type === 'ACTION_START' && e.payload?.action === 'aha_instant')
const firstMult = (sim: ReturnType<typeof run>['sim'], label: string): number => {
  const hit = events(sim).find(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label)
  return typeof hit?.payload?.mult === 'number' ? hit.payload.mult : NaN
}

export default function (): Case[] {
  const on = new Simulator({ cycles: 1, seed: 1 })
  for (const k of KITS) on.kits.set(k.id, k)
  on.addChar('gepard', 'Gepard', { spd: 100 })
  on.gainPunchline(1)

  const off = new Simulator({ cycles: 1, seed: 1, aha: false })
  for (const k of KITS) off.kits.set(k.id, k)
  off.addChar('gepard', 'Gepard', { spd: 100 })
  off.gainPunchline(1)

  const pair = run({
    team: [{ kitId: 'yao_guang', stats: { spd: 160 } }, { kitId: 'sparxie', stats: { spd: 100 } }],
    enemy: mob({ hp: 400_000 }), cycles: 2,
  })
  const pairStarts = ahaStarts(events(pair.sim))
  const pairUsers = (pairStarts[0]?.payload?.users ?? []) as string[]

  const cc = run({
    team: [{ kitId: 'yao_guang', stats: { spd: 160 } }],
    enemy: mob({
      hp: 400_000,
      debuff: { id: 'action_lock', name: 'Action Lock', mods: [{ stat: 'spdDown', value: 0.5 }], turns: 5, targetName: 'Yao Guang' },
    }),
    cycles: 2,
  })
  const ccDispels = events(cc.sim).filter(e => e.type === 'DISPELLED' && e.payload?.id === 'action_lock')

  const solo = run({ team: [{ kitId: 'sparxie' }], enemy: mob({ hp: 400_000 }), cycles: 2 })
  const soloStarts = ahaStarts(events(solo.sim))

  const yao = run({
    team: [{ kitId: 'yao_guang', energyStartFrac: 1, stats: { spd: 200 } }],
    enemy: mob({ hp: 400_000 }), cycles: 1,
  })
  const fixedE3 = run({
    team: [{ kitId: 'yao_guang', eidolon: 3, energyStartFrac: 1, stats: { spd: 200 } }],
    enemy: mob({ hp: 400_000 }), cycles: 1,
  })
  const fixedE4 = run({
    team: [{ kitId: 'yao_guang', eidolon: 4, energyStartFrac: 1, stats: { spd: 200 } }],
    enemy: mob({ hp: 400_000 }), cycles: 1,
  })
  const yaoStarts = ahaStarts(events(yao.sim))
  const yahaAhaLines = yao.logLines.map((l, i) => ({ l, i })).filter(x => x.l.includes('>>> Aha [AHA INSTANT]'))
  const firstDrain = yao.logLines.findIndex(l => l.includes('Aha consumes all Punchline'))
  const yaoRegens = yao.logLines.filter(l => l.includes('Aha regenerates'))
  const e3Mult = firstMult(fixedE3.sim, 'Let Thy Fortune Burst')
  const e4Mult = firstMult(fixedE4.sim, 'Let Thy Fortune Burst')
  const e4Buffs = fixedE4.sim.buffLog.filter(b => b.id === 'yg_e4')
  const e4StatOk = e4Buffs.length > 0 && e4Buffs.every(b => {
    const mods = b.mods ?? []
    return b.sourceId === fixedE4.sim.aha?.id &&
      mods.some(m => m.stat === 'elSkillDmg' && m.value === 0.5) &&
      !mods.some(m => m.stat === 'dmgAll' || m.stat === 'merrymake')
  })
  const lingeringE4 = fixedE4.sim.roster.some(u => u.buffs.some(b => b.id === 'yg_e4'))

  const lifetime = new Simulator({ cycles: 1, seed: 1 })
  for (const k of KITS) lifetime.kits.set(k.id, k)
  const lifeUser = lifetime.addChar('yao_guang', 'Yao Guang', { spd: 200 })
  const lifeSource = lifetime.addAha()
  lifetime.addBuff(lifeUser, { id: 'yg_e4', name: 'E4 Elation Skill booster', mods: [{ stat: 'elSkillDmg', value: 0.5 }], sourceId: lifeSource.id, turns: 1, tickOnSource: true })
  lifetime.turns.endTick(lifeSource)
  const sourceTickOk = !lifeUser.buffs.some(b => b.id === 'yg_e4')

  const select = new Simulator({ cycles: 1, seed: 1, log: { debug: 5 } })
  for (const k of KITS) select.kits.set(k.id, k)
  const selectUser = select.addChar('yao_guang', 'Yao Guang', { spd: 200 })
  const selectTarget = select.addEnemy({ name: 'Elite', hp: 1_000_000, spd: 1, level: 80, toughness: 1, weaknesses: ['Physical'] })
  select.addBuff(selectUser, { id: 'yg_e4', name: 'E4 Elation Skill booster', mods: [{ stat: 'elSkillDmg', value: 0.5 }], sourceId: 'aha', turns: 1, tickOnSource: true })
  elationHit(select, selectUser, selectTarget, 1, 'Plain Elation', 'Physical', false, 0)
  elationSkillHit(select, selectUser, selectTarget, 1, 'Skill Elation', 'Physical', false, 0)
  const plainMult = firstMult(select, 'Plain Elation')
  const skillMult = firstMult(select, 'Skill Elation')

  return [
    raw('P1.03.DATA.001', !!on.aha, 'Punchline gain adds Aha without an Elation team'),
    raw('P1.03.DATA.002', !off.aha, 'setup aha:false blocks dynamic Aha add'),
    raw('P1.03.EXEC.001', pairUsers.join('|') === 'Yao Guang|Sparxie', `users=${pairUsers.join('|')}`),
    raw('P1.03.EXEC.002', pairStarts.length > 0 && new Set(pairUsers).size === pairUsers.length, `starts=${pairStarts.length}`),
    raw('P1.03.EXEC.003', ccDispels.length > 0, `dispel events=${ccDispels.length}`),
    raw('P1.03.EXEC.004', solo.logLines.some(l => l.includes('Aha consumes all Punchline')) && solo.logLines.some(l => l.includes('Aha regenerates 1 Punchline')) && solo.sim.punchline >= 1, `pool=${solo.sim.punchline}`),
    raw('P1.03.EXEC.005', soloStarts.length > 0 && soloStarts.every(e => Array.isArray(e.payload?.users)), `starts=${soloStarts.length}`),
    raw('P1.03.EXEC.006', yaoStarts[0]?.payload?.fixed === 20 && yahaAhaLines.length >= 2 && firstDrain > yahaAhaLines[1]!.i && yao.sim.punchline > 0, `starts=${yaoStarts.length} firstDrain=${firstDrain} pool=${yao.sim.punchline}`),
    raw('P1.03.EXEC.007', yaoStarts.length > 0 && yaoRegens.length >= yaoStarts.length, `starts=${yaoStarts.length} regens=${yaoRegens.length}`),
    raw('P1.03.STAT.001', e4StatOk, `buffs=${e4Buffs.length} source=${e4Buffs[0]?.sourceId}`),
    raw('P1.03.DMG.001', e3Mult > 0 && Math.abs(e4Mult / e3Mult - 1.5) < 1e-9, `e3=${e3Mult} e4=${e4Mult} ratio=${e4Mult / e3Mult}`),
    raw('P1.03.DMG.002', plainMult > 0 && Math.abs(skillMult / plainMult - 1.5) < 1e-9, `plain=${plainMult} skill=${skillMult} ratio=${skillMult / plainMult}`),
    raw('P1.03.LIFE.001', e4Buffs.length > 0 && sourceTickOk && !lingeringE4, `applied=${e4Buffs.length} sourceTick=${sourceTickOk} lingering=${lingeringE4}`),
  ]
}
