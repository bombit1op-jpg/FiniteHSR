/**
 * Icon wiring audit: every committed manifest path must exist, be a real PNG, and resolve
 * through the same helpers the UI uses. Also pins the two classes of bug that broke icons:
 * `#` in a path (Vite treats it as a URL fragment) and cross-entity art substitution.
 */
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import '../../src/core/battle'
import * as M from '../../src/ui/iconManifest'
import { KITS } from '../../src/core/kits'
import { LIGHT_CONES, RELIC_SETS, PLANAR_SETS } from '../../src/core/gear'
import { DEFINITIONS } from '../../src/core/enemy'
import { charIconUrl, charPortraitUrl, gearIconUrl, enemyIconUrl, summonIconUrl } from '../../src/ui/icons'
import { REPO_ROOT, case_, type Case } from '../suites'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47])
const RIFF = Buffer.from('RIFF', 'ascii')
const WEBP = Buffer.from('WEBP', 'ascii')
const JPEG = Buffer.from([0xff, 0xd8, 0xff])

function okImage(url: string): boolean {
  if (!url || !(url.startsWith('/icons/') || url.startsWith('/portraits/'))) return false
  const file = join(REPO_ROOT, 'public', decodeURIComponent(url))
  if (!existsSync(file) || statSync(file).size === 0) return false
  const buf = readFileSync(file)
  return buf.subarray(0, 4).equals(PNG)
    || (buf.subarray(0, 4).equals(RIFF) && buf.subarray(8, 12).equals(WEBP))
    || buf.subarray(0, 3).equals(JPEG)
}

export default (): Case[] => {
  const tables: Array<[string, Record<string, string> | Record<string, string[]>]> = [
    ['characters', M.CHARACTERS_ICONS], ['enemies', M.ENEMIES_ICONS],
    ['lightcones', M.LIGHTCONES_ICONS], ['relicsets', M.RELICSETS_ICONS],
    ['planarsets', M.PLANARSETS_ICONS], ['stats', M.STATS_ICONS],
    ['buffs', M.BUFFS_ICONS], ['debuffs', M.DEBUFFS_ICONS], ['states', M.STATES_ICONS],
    ['abilities', M.ABILITIES_ICONS], ['types', M.TYPES_ICONS], ['paths', M.PATHS_ICONS],
    ['elements', M.ELEMENTS_ICONS], ['summons', M.SUMMONS_ICONS],
    ['memosprites', M.MEMOSPRITES_ICONS], ['eidolons', M.EIDOLON_ICONS],
    ['exEidolons', M.EX_EIDOLON_ICONS], ['portraits', M.CHARACTER_PORTRAITS],
  ]
  const broken: string[] = []
  const hashes: string[] = []
  const owners = new Map<string, string[]>()
  let count = 0
  for (const [cat, table] of tables) {
    for (const [key, val] of Object.entries(table)) {
      const list = Array.isArray(val) ? val : [val]
      for (let i = 0; i < list.length; i++) {
        const url = list[i]
        count++
        const label = `${cat}/${key}${Array.isArray(val) ? `[${i}]` : ''}`
        if (!okImage(url)) broken.push(`${label} -> ${url}`)
        if (url.includes('#')) hashes.push(label)
        const prev = owners.get(url) ?? []
        prev.push(label)
        owners.set(url, prev)
      }
    }
  }

  const unresolved: string[] = []
  for (const k of KITS) {
    if (!charIconUrl(k.id) || !okImage(charIconUrl(k.id)!)) unresolved.push(`char ${k.id}`)
    if (!charPortraitUrl(k.id) || !okImage(charPortraitUrl(k.id)!)) unresolved.push(`portrait ${k.id}`)
  }
  for (const c of LIGHT_CONES) if (!okImage(gearIconUrl('cone', c.id) ?? '')) unresolved.push(`cone ${c.id}`)
  for (const s of RELIC_SETS) if (!okImage(gearIconUrl('relic', s.id) ?? '')) unresolved.push(`relic ${s.id}`)
  for (const s of PLANAR_SETS) if (!okImage(gearIconUrl('planar', s.id) ?? '')) unresolved.push(`planar ${s.id}`)
  for (const d of DEFINITIONS) if (!okImage(enemyIconUrl(d.baseName) ?? '')) unresolved.push(`enemy ${d.baseName}`)

  const shared = [...owners.entries()].filter(([, list]) => list.length > 1)
  const allowedShared = new Set([
    '/icons/characters/Character Lingsha Icon.png',
    '/icons/characters/Character Topaz & Numby Icon.png',
    '/icons/characters/Character Dan Heng • Permansor Terrae Icon.png',
  ])
  const foreign = shared.filter(([url]) => !allowedShared.has(url))

  return [
    case_('manifest icon paths are readable PNG/WebP/JPEG files', broken.length === 0, broken.slice(0, 6).join(' | ')),
    case_('manifest paths never contain # (Vite fragment)', hashes.length === 0, hashes.slice(0, 6).join(' | ')),
    case_('all playable kits resolve character + portrait art', unresolved.filter(x => x.startsWith('char ') || x.startsWith('portrait ')).length === 0, unresolved.slice(0, 6).join(' | ')),
    case_('all light cones/relic/planar sets resolve art', unresolved.filter(x => /^(cone|relic|planar) /.test(x)).length === 0, unresolved.slice(0, 6).join(' | ')),
    case_('all 250 enemies resolve enemy art', unresolved.filter(x => x.startsWith('enemy ')).length === 0, unresolved.slice(0, 6).join(' | ')),
    case_('only owner-paired summon art is shared (no foreign icons)', foreign.length === 0, foreign.map(([u, l]) => `${u} <- ${l.join(',')}`).slice(0, 4).join(' | ')),
    case_('Souldragon no longer uses Blade art', summonIconUrl('Souldragon') !== '/icons/characters/Character Blade Icon.png', summonIconUrl('Souldragon') ?? 'none'),
    case_('icon manifest is fully populated', count > 2400, String(count)),
  ]
}
