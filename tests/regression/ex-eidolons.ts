/**
 * EX Eidolons: Acheron "A Glance Through Rime to Bone" and Dan Heng • Imbibitor Lunae
 * "Moonset Stills the Deep". Both are extra (EX) effects layered on top of the normal
 * eidolon track and must stay separate from the regular E1-E6 implementation.
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: Record<string, unknown> }

const countLabel = (sim: ReturnType<typeof prepareBattle>, label: string): number =>
  (sim.logger.events as Ev[]).filter(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === label).length

export default (): Case[] => {
  const acheronSim = prepareBattle({
    team: [
      { kitId: 'acheron', ex: true, energyStartFrac: 0, stats: { hp: 5000, atk: 2200, spd: 100 } },
      { kitId: 'pela', stats: { hp: 5000, atk: 1000, spd: 110 } },
    ],
    enemy: { name: 'EX Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Lightning'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  acheronSim.initBattle()
  const acheron = acheronSim.roster.find(u => u.kitId === 'acheron')!
  const pela = acheronSim.roster.find(u => u.kitId === 'pela')!
  const enemy = acheronSim.roster.find(u => u.side === 'enemy')!
  const acheronKit = acheronSim.kits.get('acheron')!
  acheronSim.rt(acheron).sd = 0
  acheronSim.rt(acheron).achExUsed = false
  const ckBefore = enemy.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0
  acheronSim.hit(pela, enemy, { type: 'basic', elem: 'Ice', mult: 0.1, label: 'EX ally hit' })
  const exAoe = countLabel(acheronSim, 'A Glance Through Rime to Bone')
  const exHits = (acheronSim.logger.events as Ev[]).filter(e =>
    e.type === 'DAMAGE_DEALT' && /^A Glance Through Rime to Bone \(/.test(String(e.payload?.label ?? ''))).length
  const sdAfter = Number(acheronSim.rt(acheron).sd ?? 0)
  const ckAfter = enemy.buffs.find(b => b.id === 'crimson_knot')?.stacks ?? 0
  const marker = (acheronSim.logger.events as Ev[]).length
  acheronSim.hit(pela, enemy, { type: 'basic', elem: 'Ice', mult: 0.1, label: 'EX ally hit 2' })
  const secondTrigger = (acheronSim.logger.events as Ev[]).slice(marker).some(e =>
    e.type === 'DAMAGE_DEALT' && String(e.payload?.label ?? '').startsWith('A Glance Through Rime to Bone')
  )
  acheronKit.onTurnStart?.(acheronSim, acheron, acheronSim.rt(acheron))
  const beforeReset = countLabel(acheronSim, 'A Glance Through Rime to Bone')
  acheronSim.hit(pela, enemy, { type: 'basic', elem: 'Ice', mult: 0.1, label: 'EX ally hit 3' })
  const afterReset = countLabel(acheronSim, 'A Glance Through Rime to Bone')

  const dhilSim = prepareBattle({
    team: [{ kitId: 'danhengil', ex: true, stats: { hp: 6000, atk: 2200, spd: 110 } }],
    enemy: { name: 'EX DHIL Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Imaginary'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  })
  dhilSim.initBattle()
  const dhil = dhilSim.roster.find(u => u.kitId === 'danhengil')!
  const dhilCtx = dhilSim.rt(dhil)
  dhilSim.res.pool = 20
  dhilCtx.squama = 0
  dhilSim.spendSp(5)
  const dhilHits = countLabel(dhilSim, 'Moonset Stills the Deep')
  const dhilBuff = dhil.buffs.find(b => b.id === 'dhl_ex_dmg')
  const dhilSquama1 = Number(dhilCtx.squama ?? 0)
  dhilCtx.squama = 3
  dhilSim.spendSp(5)
  const dhilSquama2 = Number(dhilCtx.squama ?? 0)
  dhilSim.spendSp(5)
  const dhilSquama3 = Number(dhilCtx.squama ?? 0)

  return [
    t.ok('Acheron EX launches AoE FUA after a teammate hits Crimson Knot',
      exAoe === 1 && exHits === 6, `aoe=${exAoe} extraHits=${exHits}`),
    t.ok('Acheron EX gains Slashed Dream and Crimson Knot', sdAfter === 1 && ckAfter === ckBefore + 1,
      `sd=${sdAfter} ck=${ckBefore}->${ckAfter}`),
    t.ok('Acheron EX triggers once per Acheron turn and resets on her turn start',
      !secondTrigger && afterReset === beforeReset + 1, `second=${secondTrigger} reset=${beforeReset}->${afterReset}`),
    t.ok('DHIL EX fires a 6-hit Basic-typed FUA and grants the DMG buff',
      dhilHits === 6 && dhilBuff?.turns === 3 && dhilBuff.mods.some(m => m.stat === 'dmgAll' && Math.abs(m.value - 2.4) < 1e-9),
      `hits=${dhilHits} buff=${JSON.stringify(dhilBuff)}`),
    t.ok('DHIL EX raises the Squama cap to 4 and grants one Squama',
      dhilSquama1 === 1 && dhilSquama2 === 4 && dhilSquama3 === 4,
      `squama=${dhilSquama1}/${dhilSquama2}/${dhilSquama3}`),
  ]
}
