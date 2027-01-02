import { raw } from '../_helpers/battle'
import { abilityDesc, abilityVersions, eidolonDesc, coneDesc, fillDesc } from '@/core/descFormat'
import { setEffectEntries } from '@/core/setEffects'
import { ensureDescriptions } from '@/core/descData'

/**
 * Description tooltips data: raw #N[i]/#N[f1] placeholders resolve to level/SI-specific values,
 * numbers are real text (the UI wraps them in orange), and set bonuses expose piece thresholds.
 */
export default async () => {
  await ensureDescriptions()
  const skill10 = abilityDesc('himeko_nova', 'skill', 10)
  const skill5 = abilityDesc('himeko_nova', 'skill', 5)
  return [
    raw('ability description resolves placeholders and changes with level',
      !!skill10 && !!skill5 && skill10.text.includes('20%') && skill5.text.includes('14%')
      && !/#\d+\[/.test(skill10.text), `${skill5?.text.slice(0, 60)} | ${skill10?.text.slice(0, 60)}`),
    raw('eidolon description is available from raw ranks',
      !!eidolonDesc('himeko_nova', 1)?.text && !!eidolonDesc('himeko_nova', 1)?.name,
      eidolonDesc('himeko_nova', 1)?.name ?? 'missing'),
    raw('Light Cone description scales with superimposition',
      !!coneDesc('star_lights_night', 1)?.text.includes('32%')
      && !!coneDesc('star_lights_night', 5)?.text.includes('48%'),
      `${coneDesc('star_lights_night', 1)?.text.slice(0, 60)}`),
    raw('relic set bonuses expose 2pc and 4pc thresholds',
      setEffectEntries('musketeer').length === 2
      && setEffectEntries('musketeer')[0].pieces === 2
      && setEffectEntries('musketeer')[1].pieces === 4,
      setEffectEntries('musketeer').map(e => `${e.pieces}pc`).join(',')),
    raw('f1/f2 percent placeholders format without leftovers',
      fillDesc('value #1[f1]% and #2[i]', [0.15, 3]) === 'value 15.0% and 3',
      fillDesc('value #1[f1]% and #2[i]', [0.15, 3])),
    raw('multiple ability versions are all exposed for one category',
      abilityVersions('silver_wolf_lv999', 'basic', 10).length === 5
      && abilityVersions('silver_wolf_lv999', 'el_skill', 10).length === 2,
      abilityVersions('silver_wolf_lv999', 'basic', 10).map(v => v.name).join(' | ')),
    raw('Aeon Aha E2 expands the series-skill reference macro into full per-character effects',
      (eidolonDesc('aeon_aha', 2)?.series?.length ?? 0) === 8
      && eidolonDesc('aeon_aha', 2)?.series?.[0]?.name === 'Silver Wolf LV.999'
      && !!eidolonDesc('aeon_aha', 2)?.series?.every(e => !/series_ref_skill_desc|#\d+\[/.test(e.text))
      && eidolonDesc('aeon_aha', 2)?.series?.filter(e => e.name === 'Trailblazer').length === 1,
      JSON.stringify(eidolonDesc('aeon_aha', 2)?.series?.map(e => e.name))),
    raw('Cyrene Ode memosprite skills expose recipient kit ids for unique-buff icons',
      (() => {
        const memo = abilityVersions('cyrene', 'mem_skill', 10)
        const kitOf = (name: string) => memo.find(v => v.name === name)?.kitId
        return kitOf('Ode to Genesis') === 'trailblazer_remembrance'
          && kitOf('Ode to Romance') === 'aglaea'
          && kitOf('Ode to Life and Death') === 'castorice'
          && kitOf('Ode to Sky') === 'hyacine'
          && kitOf('Ode to Ego') === 'cyrene'
          && kitOf('Minuet of Blooms and Plumes') === 'cyrene'
      })(),
      abilityVersions('cyrene', 'mem_skill', 10).map(v => `${v.name}:${v.kitId ?? '-'}`).join(' | ')),
  ]
}
