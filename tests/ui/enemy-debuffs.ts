/**
 * Enemy debuff / DoT display unification:
 * the action inspector snapshot shows a single negative-status list containing debuffs, DoTs
 * (including Arcana with its real stack count/cap/source) and controls.
 */
import { Window } from 'happy-dom'
import { raw } from '../_helpers/battle'

export default async () => {
  const win = new Window({ url: 'http://localhost/' })
  const doc = win.document as unknown as Document
  const g = globalThis as unknown as Record<string, unknown>
  g.window = win
  g.document = doc
  g.HTMLElement = (win as unknown as { HTMLElement: unknown }).HTMLElement
  g.HTMLInputElement = (win as unknown as { HTMLInputElement: unknown }).HTMLInputElement
  g.HTMLSelectElement = (win as unknown as { HTMLSelectElement: unknown }).HTMLSelectElement
  g.Event = (win as unknown as { Event: unknown }).Event
  g.location = (win as unknown as { location: unknown }).location
  g.localStorage = (win as unknown as { localStorage: unknown }).localStorage
  g.innerWidth = 1280
  g.innerHeight = 900
  g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number
  doc.body.innerHTML = '<div id="simulationRoot"></div><div id="statusBar"></div>'

  const { initSimulationPanel, renderEffectSummary, damageElementParts } = await import('../../src/ui/simulationPanel')
  const { effectIconUrl } = await import('../../src/ui/icons')
  const { PartyStore } = await import('../../src/ui/partyStore')
  const { prepareBattle } = await import('../../src/core/battle')
  const store = new PartyStore()
  const firstSlot = store.active!.slots[0]
  store.patchSlot(firstSlot.id, { kitId: 'serval', skillPriority: 2 })
  const panelHost = doc.getElementById('simulationRoot') as HTMLElement
  initSimulationPanel(panelHost, store)
  const runBtn = panelHost.querySelector<HTMLButtonElement>('.simRunBtn')!
  await runBtn.onclick?.call(runBtn, undefined as unknown as PointerEvent)

  const sim = prepareBattle({
    team: [
      { kitId: 'blackswan', eidolon: 2, traces: false, stats: { hp: 12000, atk: 1800, def: 800, spd: 100 } },
      { kitId: 'danheng', traces: false, stats: { hp: 12000, atk: 1000, def: 800, spd: 100 } },
    ],
    enemy: { name: 'Arcana Foe', count: 1, hp: 5_000_000, spd: 60, level: 80, toughness: 300, weaknesses: ['Wind'], atk: 10 },
    cycles: 1, seed: 7, log: { debug: 5 },
  } as never)
  sim.initBattle()
  const bs = sim.roster.find(u => u.kitId === 'blackswan')!
  const foe = sim.livingEnemiesOf(bs)[0]!
  sim.addBuff(foe, { id: 'probe_def_down', name: 'Probe DEF Down', mods: [{ stat: 'defPct', value: -0.2 }], turns: 2, debuff: true, sourceId: bs.id })
  const snap = sim.logger.snapshot()
  const liveStacks = Number(((sim.rt(bs).arcana as Record<string, number>)[foe.id]) ?? 0)

  const action = {
    combatActionId: 'probe_dot_display', order: 0, category: 'effect', sourceId: bs.id, sourceName: bs.name,
    abilityName: 'DoT Probe', av: 0, turn: 0, actionId: 0, targetIds: [foe.id], targetNames: [foe.name],
    attacks: [], totalDamage: 0, events: [], beforeSnapshot: snap, afterSnapshot: snap,
    effects: {
      buffs: [], debuffs: [], dots: [], controls: [], ticks: [], shields: [], shieldDamage: [],
      heals: [], removals: [], energyChanges: [], spChanges: [], breaks: [], breakDamage: [], other: [],
    },
  } as never

  const host = doc.createElement('div')
  renderEffectSummary(action, sim, host, foe.id)
  const rows = [...host.querySelectorAll<HTMLElement>('.simUnitDebuffRow')]
  const rowText = (name: string): string => rows.find(r => r.dataset.name === name)?.textContent ?? ''
  const arcanaRow = rows.find(r => r.dataset.name === 'Arcana')
  const text = host.textContent ?? ''
  const dotParts = damageElementParts({
    attacks: [{ hits: [
      { element: 'Wind', attackType: 'dot', dotKind: 'Arcana', damage: 1200 },
      { element: 'Wind', attackType: 'dot', dotKind: 'WindShear', damage: 300 },
      { element: 'Wind', attackType: 'basic', damage: 50 },
    ] }],
  } as never)
  const arcPart = dotParts.find(p => p.element === 'Arcana')
  const arcIcon = effectIconUrl('Arcana') ?? ''
  return [
    raw('enemy debuff display renders a unified negative-status list', !!host.querySelector('.simUnitDebuffs') && rows.length >= 2, `rows=${rows.length}`),
    raw('Arcana row shows live stacks, cap, name and applier', !!arcanaRow && arcanaRow.dataset.kind === 'dot'
      && rowText('Arcana').includes(`x${liveStacks}/50`) && rowText('Arcana').includes('Black Swan')
      && text.includes('Arcana'), rowText('Arcana')),
    raw('normal enemy debuffs appear in the same unified list with source', rowText('Probe DEF Down').includes('Probe DEF Down')
      && rowText('Probe DEF Down').includes('Black Swan') && rows.some(r => r.dataset.name === 'Probe DEF Down' && r.dataset.kind === 'debuff'),
      rowText('Probe DEF Down')),
    raw('Arcana DoT damage gets its own icon bucket instead of merging into Wind',
      !!arcPart && arcPart.dot === true && arcPart.amount === 1200
      && dotParts.map(p => `${p.element}:${p.amount}`).join('|') === 'Arcana:1200|Wind Shear:300|Wind:50'
      && arcIcon.replace(/\\/g, '/').endsWith('/icons/debuffs/Arcana.png'),
      `parts=${dotParts.map(p => `${p.element}:${p.amount}:${String(!!p.dot)}`).join('|')} icon=${arcIcon}`),
  ]
}
