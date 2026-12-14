/**
 * C42 Castorice re-audit regression: pins raw hsr-data/characters.json behavior for Basic 140701
 * (2-hit 20/80), Breath 1140702 (10-hit 10% each), Boneclaw 140709 joint actor order, Netherwing
 * CRIT mirror/backup/HP-0 despawn, Talent HP-loss exclusions, E3/E5 Memosprite level tracks,
 * Lost Netherland wave re-application, manual targeting, and Mooncocoon drain floors.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prepareBattle, type TeamSpec } from '../../src/core/battle'
import { eff } from '../../src/core/combat/StatResolver'
import type { Unit } from '../../src/core/entities/Unit'
import { clawSplitsVeil } from '../../src/core/kits/remembrance'
import { REPO_ROOT, case_, type Case } from '../suites'

const RAW = JSON.parse(readFileSync(join(REPO_ROOT, 'hsr-data', 'characters.json'), 'utf8')) as any[]
const CAST = RAW.find(c => c.name === 'Castorice')!
const BOSS = (over: Record<string, unknown> = {}) => ({
  name: 'Boss', count: 1, hp: 5_000_000, spd: 80, level: 80, toughness: 400,
  weaknesses: ['Quantum'] as never, res: 0, atk: 500, ...over,
})
const member = (kitId: string, over: Partial<TeamSpec> = {}): TeamSpec => ({
  kitId, stats: { hp: 60_000, atk: 1500, def: 1200, spd: 130, critRate: 0 }, traces: false, skillPriority: 0, ...over,
})
const mk = (team: TeamSpec[], enemyOver: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => {
  const s = prepareBattle({ team, enemy: BOSS(enemyOver) as never, cycles: 1, seed: 7, log: { debug: 7 }, ...over } as never)
  s.initBattle()
  return s
}
const charOf = (s: any, kitId = 'castorice'): Unit => s.roster.find((u: Unit) => u.kind === 'char' && u.kitId === kitId)!
const enemies = (s: any): Unit[] => s.roster.filter((u: Unit) => u.side === 'enemy' && !u.dead)
const mark = (s: any): number => s.logger.events.length
const from = (s: any, at: number, type: string, pred?: (e: any) => boolean): any[] =>
  s.logger.events.slice(at).filter((e: any) => e.type === type && (!pred || pred(e)))
const summon = (s: any, c: Unit): Unit => {
  ;(s.rt(c) as { newbud?: number }).newbud = 34000
  s.kits.get('castorice')!.perform!(s, c, { kind: 'ult' } as never, s.rt(c))
  return s.find(`nw_${c.id}`)!
}

export default (): Case[] => {
  const out: Case[] = []
  const notes = (id: string) => String(CAST.skills[id].notes ?? '')
  const memNotes = (id: string) => String(CAST.memosprite.skills[id].notes ?? '')

  out.push(case_('C42.DATA raw hit-shape/order and memosprite level text',
    /dealt in 2 hits/.test(notes('140701')) && /20% \+ 80%/.test(notes('140701')) &&
    /dealt in 10 hits/.test(memNotes('1140702')) && /10%/i.test(memNotes('1140702')) &&
    /Castorice attacks first, followed by Netherwing's attack/.test(notes('140709')) &&
    /Memosprite Talent Lv. \+1/.test(String(CAST.ranks['3'].desc)) &&
    /Memosprite Skill Lv. \+1/.test(String(CAST.ranks['5'].desc)),
    'raw Castorice notes/rank text'))

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const at = mark(s)
    s.kits.get('castorice')!.perform!(s, c, { kind: 'basic' } as never, s.rt(c))
    const hits = from(s, at, 'HIT_START', e => e.payload?.label === 'Nethersea Ripple')
    const fracs = hits.map((e: any) => e.payload?.frac)
    const tough = from(s, at, 'TOUGHNESS_DAMAGE').reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    out.push(case_('C42.BASIC 140701 = 2 hits 20/80, one toughness application',
      hits.length === 2 && JSON.stringify(fracs) === JSON.stringify([0.2, 0.8]) && tough === 10,
      `hits=${hits.length} fracs=${JSON.stringify(fracs)} tough=${tough}`))
  }

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    nw.hp = 17_000 // exactly one damaging press before the 25% payout line
    const at = mark(s)
    s.kits.get('castorice')!.onSummonTurn!(s, nw, c, s.rt(c))
    const hits = from(s, at, 'HIT_START', e => e.payload?.label === 'Breath Scorches (AoE)')
    const fracs = hits.map((e: any) => e.payload?.frac)
    const tough = from(s, at, 'TOUGHNESS_DAMAGE', e => e.sourceId === nw.id).reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0)
    // At 17000 HP the wing makes one damaging press and then the payout press, which now also
    // lands its Breath hits: 2 presses x 10 hits, 30 Toughness each.
    out.push(case_('C42.BREATH 1140702 = 10 hits 10% each per press, 30 Toughness per press',
      hits.length === 20 && fracs.length === 20 && fracs.every((f: number) => f === 0.1) && tough === 60,
      `hits=${hits.length} fracs=${JSON.stringify(fracs)} tough=${tough}`))
  }

  {
    const s = mk([member('castorice')], { count: 2 })
    const c = charOf(s)
    const nw = summon(s, c)
    const at = mark(s)
    s.kits.get('castorice')!.perform!(s, c, { kind: 'skill' } as never, s.rt(c))
    const seq = from(s, at, 'DAMAGE_DEALT', e => /^Boneclaw \((Castorice|Netherwing)\)$/.test(String(e.payload?.label ?? '')))
      .map((e: any) => `${e.payload.label}:${e.sourceId}`)
    const cHits = seq.filter((x: string) => x.startsWith('Boneclaw (Castorice)'))
    const nHits = seq.filter((x: string) => x.startsWith('Boneclaw (Netherwing)'))
    const allCFirst = Math.max(...seq.map((x: string, i: number) => (x.startsWith('Boneclaw (Castorice)') ? i : -1))) <
      Math.min(...seq.map((x: string, i: number) => (x.startsWith('Boneclaw (Netherwing)') ? i : 999)))
    out.push(case_('C42.JOINT 140709: all Castorice hits before all Netherwing hits',
      cHits.length === 2 && nHits.length === 2 && allCFirst && seq[0].includes(c.id) && seq[3].includes(nw.id),
      `seq=${seq.join('|')}`))
  }

  {
    const s = mk([member('castorice', { stats: { hp: 60_000, atk: 1500, def: 1200, spd: 130, critRate: 0.8, critDmg: 2 } })])
    const c = charOf(s)
    const nw = summon(s, c)
    out.push(case_('C42.CRIT Netherwing mirrors Castorice live CRIT',
      nw.critOwner === c && Math.abs(eff(nw).critRate - eff(c).critRate) < 1e-9 && Math.abs(eff(nw).critDmg - eff(c).critDmg) < 1e-9,
      `nw CR=${eff(nw).critRate}/${eff(nw).critDmg} owner ${eff(c).critRate}/${eff(c).critDmg}`))
  }

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    const enemy = enemies(s)[0]
    const single = (s as any).turns.enemyTarget(enemy, s.allies('ally'), 'single')
    const blast = (s as any).turns.enemyTarget(enemy, s.allies('ally'), 'blast')
    const aoe = (s as any).turns.enemyTarget(enemy, s.allies('ally'), 'aoe')
    out.push(case_('C42.BACKUP Netherwing is not a valid enemy target (single/blast/AoE)',
      nw.backup === true &&
      !single.targets.some((u: Unit) => u.id === nw.id) &&
      !blast.targets.some((u: Unit) => u.id === nw.id) &&
      !aoe.targets.some((u: Unit) => u.id === nw.id),
      `single=${single.targets.map((u: Unit) => u.name)} blast=${blast.targets.map((u: Unit) => u.name)} aoe=${aoe.targets.map((u: Unit) => u.name)}`))
  }

  {
    // Elysium Zone grants one True DMG instance per allied damage instance (Cyrene skill 141502).
    // Wings Sweep is a Talent instance, so its bounces must be counted — it used to be typed 'add'
    // (Additional DMG), which the zone hook skips.
    const s = mk([member('castorice'), member('cyrene')])
    const c = charOf(s)
    const cy = charOf(s, 'cyrene')
    ;(s.rt(cy) as any).cyZone = 2
    const nw = summon(s, c)
    nw.hp = 20_000 // press 1 and 2 damage, press 3 reaches the 25% line and pays Wings out
    const at = mark(s)
    s.kits.get('castorice')!.onSummonTurn!(s, nw, c, s.rt(c))
    const wings = from(s, at, 'HIT_START', e => e.payload?.label === 'Wings Sweep the Ruins')
    const trueFromCast = from(s, at, 'DAMAGE_DEALT', e => e.attackType === 'true' && e.sourceId === c.id)
    out.push(case_('C42.ZONE Wings Sweep counts as a damage instance for Elysium Zone True DMG',
      wings.length > 0 && trueFromCast.length >= wings.length && trueFromCast.every((e: any) => Number(e.payload?.amount) > 0),
      `wings=${wings.length} true=${trueFromCast.length} amt=${trueFromCast.map((e: any) => e.payload?.amount).join(',')}`))
  }

  {
    // 1140702: every Breath press is its own ability use, and Wings Sweep is its own action card —
    // the log must not merge the whole wing turn into one blob of hits.
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    nw.hp = 20_000 // two damaging presses, third reaches the payout line
    const at = mark(s)
    s.kits.get('castorice')!.onSummonTurn!(s, nw, c, s.rt(c))
    const starts = from(s, at, 'ACTION_START').map((e: any) => String(e.payload?.action ?? ''))
    const breathCards = starts.filter(a => a === 'Breath Scorches').length
    const wingsCards = starts.filter(a => a === 'Wings Sweep the Ruins').length
    out.push(case_('C42.CARDS each Breath press and the Wings payout get their own action card',
      breathCards >= 2 && wingsCards === 1,
      `starts=${starts.join('|')}`))
  }

  {
    // 1141517 "Ode to Life and Death": Newbud may overflow past its cap, and the overflow is
    // consumed by the next Netherwing summon.
    const s = mk([member('castorice'), member('cyrene')])
    const c = charOf(s)
    s.kits.get('castorice')!.onOdeApplied!(s, 'Ode to Life and Death', s.rt(c))
    s.fireAllyHpLoss(c, 99_999)
    const res = s.ultResourceOf(c)!
    s.rt(c).newbud = 68_000 // 34000 base + 100% overflow = 200% cap (raw 1141517 #3)
    const nw = summon(s, c)
    nw.hp = 0
    ;(s as any).kill(enemies(s)[0], nw)
    out.push(case_('C42.OVERFLOW Ode to Life and Death raises the Newbud cap',
      res.max === 68_000 && res.value === res.max,
      `res=${res.value}/${res.max}`))
  }

  {
    // 1140702 notes: at/below 25% Max HP Netherwing enters the "Back to the Black" state.
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    nw.hp = 20_000
    const at = mark(s)
    s.kits.get('castorice')!.onSummonTurn!(s, nw, c, s.rt(c))
    const state = from(s, at, 'STAT_CHANGED').find((e: any) => e.payload?.state === 'Back to the Black')
    out.push(case_('C42.BTB Netherwing at <=25% enters "Back to the Black"',
      !!state && state.payload.active === true,
      `state=${JSON.stringify(state?.payload ?? null)}`))
  }

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    const enemy = enemies(s)[0]
    nw.hp = 0
    const at = mark(s)
    ;(s as any).kill(enemy, nw)
    const wings = from(s, at, 'HIT_START', e => e.payload?.label === 'Wings Sweep the Ruins')
    out.push(case_('C42.DEATH Netherwing HP=0 -> Wings payout + territory cleanup',
      wings.length === 6 && !s.roster.some((u: any) => u.id === nw.id) &&
      !s.livingEnemiesOf(c).some((e: any) => e.buffs.some((b: any) => b.id === 'cast_terr')),
      `wings=${wings.length} alive=${s.roster.some((u: any) => u.id === nw.id)} terr=${s.livingEnemiesOf(c).map((e: any) => e.buffs.map((b: any) => b.id)).flat()}`))
  }

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    nw.hp = 20_000
    s.fireAllyHpLoss(nw, 1000)
    out.push(case_('C42.SELFLOSS Netherwing HP loss does not self-convert or stack Talent',
      nw.hp === 20_000 &&
      ((s.rt(c) as { newbud?: number }).newbud ?? 0) === 0 &&
      !c.buffs.some(b => b.id === 'cast_dmg') && !nw.buffs.some(b => b.id === 'cast_dmg'),
      `nw=${nw.hp} newbud=${(s.rt(c) as any).newbud} ownerDmg=${c.buffs.some(b => b.id === 'cast_dmg')}`))
  }

  {
    const s = mk([member('castorice'), member('seele')])
    const c = charOf(s)
    const mate = charOf(s, 'seele')
    s.fireAllyHpLoss(mate, 1000)
    const ownerBuff = c.buffs.find(b => b.id === 'cast_dmg')!
    const nw = summon(s, c)
    const wingBuff = nw.buffs.find(b => b.id === 'cast_dmg')
    out.push(case_('C42.ULT Netherwing inherits existing Talent DMG boost on summon',
      !!wingBuff && !!ownerBuff &&
      Math.abs((wingBuff.mods[0]?.value ?? -9) - (ownerBuff.mods[0]?.value ?? 99)) < 1e-9,
      `owner=${ownerBuff?.mods[0]?.value} wing=${wingBuff?.mods[0]?.value}`))
  }

  {
    const dropTerritory = (s: any, c: Unit) => {
      for (const e of s.livingEnemiesOf(c)) s.removeBuff(e, 'cast_terr')
      s.clearTerritory(`cast_terr:${c.id}`)
    }
    const breathDmg = (skill: number, talent: number, eidolon = 0): number => {
      const s = mk([member('castorice', { eidolon, levels: { basic: 6, skill, ult: 10, talent } })], { toughness: 1000 })
      const c = charOf(s)
      const nw = summon(s, c)
      dropTerritory(s, c)
      nw.hp = 17_000
      const at = mark(s)
      s.kits.get('castorice')!.onSummonTurn!(s, nw, c, s.rt(c))
      const hit = from(s, at, 'DAMAGE_DEALT', e => e.payload?.label === 'Breath Scorches (AoE)')[0]
      return Number(hit?.payload?.amount ?? 0)
    }
    const highSkill = breathDmg(10, 1)
    const highTalent = breathDmg(1, 10)
    const e5Bump = breathDmg(7, 10, 5)
    const maxSkill = breathDmg(10, 10, 0)
    out.push(case_('C42.LEVELS Breath uses Memosprite Skill (E5 +1), not Castorice Talent',
      highSkill > highTalent && Math.abs(e5Bump - maxSkill) < 1e-9,
      `skill10/talent1=${highSkill} skill1/talent10=${highTalent} skill7@E5=${e5Bump} skill10=${maxSkill}`))
  }

  {
    const wingsHeal = (talent: number, eidolon = 0): number => {
      const s = mk([member('castorice', { eidolon, levels: { basic: 6, skill: 10, ult: 10, talent } }), member('seele')], { toughness: 1000 })
      const c = charOf(s)
      const mate = charOf(s, 'seele')
      mate.hp = 1000
      const nw = summon(s, c)
      const at = mark(s)
      s.kits.get('castorice')!.onSummonTurn!(s, nw, c, s.rt(c))
      const heal = from(s, at, 'HEAL_APPLIED', e => e.targetId === mate.id)[0]
      return Number(heal?.payload?.amount ?? 0)
    }
    const talent8 = wingsHeal(8)
    const talent7E3 = wingsHeal(7, 3)
    out.push(case_('C42.LEVELS E3 Memosprite Talent +1 reaches Wings',
      talent8 > 0 && Math.abs(talent7E3 - talent8) < 1e-9,
      `talent8=${talent8} talent7@E3=${talent7E3}`))
  }

  {
    const s = mk([member('castorice'), member('seele')])
    const c = charOf(s)
    const mate = charOf(s, 'seele')
    for (let i = 0; i < 5; i++) s.fireAllyHpLoss(mate, 1000)
    const b = c.buffs.find(x => x.id === 'cast_dmg')!
    const val = b?.mods.find(m => m.stat === 'dmgAll')?.value
    out.push(case_('C42.TALENT #3 max stacks, #4 duration',
      ((s.rt(c) as { dmgStacks?: number }).dmgStacks ?? 0) === 3 && Math.abs((val ?? 0) - 0.6) < 1e-9 && b?.turns === 3,
      `stacks=${(s.rt(c) as any).dmgStacks} value=${val} turns=${b?.turns}`))
  }

  {
    const s = mk([member('castorice')], { count: 2 })
    const c = charOf(s)
    const [e1, e2] = enemies(s)
    const at = mark(s)
    s.kits.get('castorice')!.perform!(s, c, { kind: 'basic', targetId: e2.id } as never, s.rt(c))
    const basicTargets = from(s, at, 'HIT_START', e => e.payload?.label === 'Nethersea Ripple').map((e: any) => e.targetId)
    const at2 = mark(s)
    s.kits.get('castorice')!.perform!(s, c, { kind: 'skill', targetId: e2.id } as never, s.rt(c))
    const skillTarget = from(s, at2, 'HIT_START', e => e.payload?.label === 'Wraithfly Caress (main)')[0]?.targetId
    out.push(case_('C42.TARGET Basic/Skill honor action.targetId',
      basicTargets.length === 2 && basicTargets.every((id: string) => id === e2.id) && skillTarget === e2.id && e1.id !== e2.id,
      `basic=${basicTargets} skill=${skillTarget} want=${e2.id}`))
  }

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    nw.hp = 20_000
    const wave2 = s.addEnemy({ name: 'Wave2', hp: 100_000, spd: 80, level: 80, toughness: 100, weaknesses: ['Quantum'], wave: 2 })
    wave2.dead = false
    ;(s as any).wave = 2
    s.kits.get('castorice')!.onWaveStart!(s, c, s.rt(c))
    out.push(case_('C42.TERRITORY new wave receives Lost Netherland while wing lives',
      wave2.buffs.some(b => b.id === 'cast_terr') && enemies(s).some(e => e.id === wave2.id && e.buffs.some(b => b.id === 'cast_terr')),
      `wave2 buffs=${wave2.buffs.map(b => b.id)}`))
  }

  {
    const s = mk([member('castorice')])
    const c = charOf(s)
    const nw = summon(s, c)
    nw.hp = 20_000
    c.hp = 1
    s.kits.get('castorice')!.perform!(s, c, { kind: 'skill' } as never, s.rt(c))
    out.push(case_('C42.MOONCocoon 40% drain at 1 HP does not charge the wing',
      nw.hp === 20_000,
      `wing=${nw.hp}`))
  }

  {
    const s = mk([member('castorice', { levels: { basic: 6, skill: 10, ult: 10, talent: 10 } })], { toughness: 1000 })
    const c = charOf(s)
    const nw = summon(s, c)
    const at = mark(s)
    clawSplitsVeil(s, nw, c, (s.rt(c) as any).levels, 0)
    const claw = from(s, at, 'DAMAGE_DEALT', e => e.payload?.label === 'Claw Splits the Veil')
    out.push(case_('C42.CLAW 1140701 still one AoE hit with 30 toughness',
      claw.length === 1 && from(s, at, 'TOUGHNESS_DAMAGE').reduce((n: number, e: any) => n + Number(e.payload?.amount ?? 0), 0) === 30,
      `hits=${claw.length}`))
  }

  {
    // C69.E1: raw E1 lists Boneclaw/Claw/Breath/Wings only — not Wraithfly's Caress.
    const dmgAt = (enemyHp: number): number => {
      const s = mk([member('castorice', { eidolon: 1 })])
      const c = charOf(s)
      const e = enemies(s)[0]
      e.hp = enemyHp
      const at = mark(s)
      s.kits.get('castorice')!.perform!(s, c, { kind: 'skill', targetId: e.id } as never, s.rt(c))
      return Number(from(s, at, 'DAMAGE_DEALT', x => x.payload?.label === 'Wraithfly Caress (main)')[0]?.payload?.amount ?? 0)
    }
    const full = dmgAt(5_000_000)
    const low = dmgAt(1_000_000)
    out.push(case_('C69.E1 Wraithfly Caress ignores the low-HP E1 multiplier',
      full > 0 && low === full, `full=${full} low=${low}`))
  }

  return out
}
