export const STAT_LABELS: Record<string, string> = {
  hp: 'HP', atk: 'ATK', def: 'DEF', spd: 'SPD',
  hpFlat: 'HP', atkFlat: 'ATK', defFlat: 'DEF', spdFlat: 'SPD',
  hpPct: 'HP%', atkPct: 'ATK%', defPct: 'DEF%',
  be: 'Break Effect', ehr: 'Effect Hit Rate', effRes: 'Effect RES', err: 'Energy Regen',
  critRate: 'CRIT Rate', critDmg: 'CRIT DMG',
  outHeal: 'Outgoing Healing', energyMax: 'Max Energy', elemDmgBoost: 'Elemental DMG Boost',
  elation: 'Elation DMG Boost',
  'dmg:Physical': 'Physical DMG',
  'dmg:Fire': 'Fire DMG',
  'dmg:Ice': 'Ice DMG',
  'dmg:Wind': 'Wind DMG',
  'dmg:Lightning': 'Lightning DMG',
  'dmg:Quantum': 'Quantum DMG',
  'dmg:Imaginary': 'Imaginary DMG',
}

let _fieldSeq = 0
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (tag === 'input' || tag === 'select' || tag === 'textarea') {
    ;(e as HTMLInputElement).name = `f-${++_fieldSeq}`
  }
  return e
}

export function fillSelect(sel: HTMLSelectElement, entries: Array<[string, string]>): void {
  sel.innerHTML = ''
  for (const [v, t] of entries) {
    const o = el('option')
    o.value = v
    o.textContent = t
    sel.append(o)
  }
}
