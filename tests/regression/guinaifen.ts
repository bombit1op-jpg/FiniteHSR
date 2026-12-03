/**
 * C33 guinaifen — per hsr-data/characters.json:
 *   121002 Skill applies a Burn DoT (Fire, turns 2); A2 High Poles also Burns on Basic.
 *   121004 Talent: a Burn tick applies Firekiss (vuln); E4: only a Burn SHE inflicted gives +2 Energy.
 *   121003 Ult: a Burned target's Burn is detonated ('Burn Detonation').
 */
import { prepareBattle } from '../../src/core/battle'
import { t, type Case } from '../suites'

type Ev = { type: string; payload?: { label?: string; kind?: string } }

export default (): Case[] => {
  const foeSpec = { name: 'C06 Foe', count: 1, hp: 5_000_000, spd: 90, level: 80, toughness: 300, weaknesses: ['Fire'] as never, atk: 50 }
  const sim = prepareBattle({
    team: [{ kitId: 'guinaifen', eidolon: 4, energyStartFrac: 1, stats: { hp: 12000, atk: 2000, def: 800, spd: 110 } }],
    enemy: foeSpec, cycles: 1, seed: 7, log: { debug: 5 },
  })
  sim.initBattle()
  const gui = sim.roster.find(u => u.kitId === 'guinaifen')!
  const foe = sim.roster.find(u => u.side === 'enemy')!
  const kit = sim.kits.get('guinaifen')!
  const cases: Case[] = []

  // Skill → Burn DoT on the target
  kit.perform(sim, gui, { kind: 'skill' }, sim.rt(gui))
  cases.push(t.ok('Skill inflicts a Fire Burn DoT', foe.dots.some(d => d.kind === 'Burn' && d.elem === 'Fire')))

  // Ult detonates the Burn
  gui.energy = gui.maxEnergy
  const mark = sim.logger.events.length
  kit.perform(sim, gui, { kind: 'ult' }, sim.rt(gui))
  cases.push(t.ok('Ult detonates an existing Burn (Burn Detonation)',
    (sim.logger.events as Ev[]).slice(mark).some(e => e.type === 'DAMAGE_DEALT' && e.payload?.label === 'Burn Detonation')))

  // Talent Firekiss on a Burn tick + E4: own Burn → +2 Energy, foreign Burn → none
  const burn = foe.dots.find(d => d.kind === 'Burn') as { kind: 'Burn'; elem: 'Fire'; turns: number; baseDmg: number } | undefined
  if (burn) {
    const e0 = gui.energy
    kit.onDoTTick!(sim, gui, foe, burn as never, sim.rt(gui), gui)
    const ownGain = gui.energy - e0
    const firekiss = foe.buffs.some(b => b.id === 'firekiss')
    const e1 = gui.energy
    kit.onDoTTick!(sim, foe, foe, burn as never, sim.rt(gui), gui) // foreign source (attacker=foe)
    const foreignGain = gui.energy - e1
    cases.push(t.ok('Burn tick applies Firekiss', firekiss))
    cases.push(t.eq('E4: only Guinaifen-inflicted Burn regenerates Energy', { own: ownGain, foreign: foreignGain }, { own: 2, foreign: 0 }))
  } else {
    cases.push(t.ok('Burn present for the E4/Talent probe', false))
  }

  return cases
}
