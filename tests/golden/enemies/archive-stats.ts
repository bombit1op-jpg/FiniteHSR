/**
 * §63 archive stats: enemy HP/ATK/SPD must use the raw per-level rows, not the shared growth
 * curve (special bosses and illusion variants diverge), and the nanoka MoC archive must carry
 * the real wave split with stage-resolved stats.
 */
import { readFileSync } from 'node:fs'
import { t } from '../../suites'
import { enemyAtLevel, endgameSections, endgameStage } from '../../../src/core/endgame'

type RawEnemy = {
  title?: string
  stats?: Record<string, { hp?: string; atk?: string; spd?: string } | number[]>
}
type ArchiveCard = { name: string; hp?: number; spd?: number }

const num = (value?: string): number => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0

export default () => {
  const raw = JSON.parse(readFileSync('hsr-data/enemies.json', 'utf8')) as RawEnemy[] | Record<string, RawEnemy>
  const rows = Array.isArray(raw) ? raw : Object.values(raw)
  const archive = JSON.parse(readFileSync('hsr-data/endgame-moc.json', 'utf8'))
  const moc = archive.modes.MoC as Array<{ version: string }>

  const hpMismatch: string[] = []
  let checked = 0
  for (const entry of rows) {
    if (!entry.title || !entry.stats) continue
    for (const level of [80, 85, 90, 95, 100]) {
      const rawRow = entry.stats[String(level)] as unknown
      if (!rawRow) continue
      const expected = Array.isArray(rawRow) ? Number(rawRow[0]) : num((rawRow as { hp?: string }).hp)
      const actual = enemyAtLevel(entry.title, level)?.hp
      checked++
      if (actual !== expected) hpMismatch.push(`${entry.title} L${level} ${actual} != ${expected}`)
    }
  }

  const wavesMismatch: string[] = []
  let stageCount = 0
  let cardCount = 0
  for (const version of moc) {
    for (const section of endgameSections('MoC', version.version)) {
      if (!/^stage/i.test(section.title)) continue
      const stage = endgameStage('MoC', version.version, section.id)
      if (!stage) continue
      stageCount++
      for (const room of stage.rooms) {
        const flat = (room.waves ?? []).flat() as ArchiveCard[]
        const cards = room.enemies as ArchiveCard[]
        cardCount += cards.length
        if (flat.length !== cards.length) wavesMismatch.push(`${version.version}/${section.id}/${room.id}: ${flat.length} != ${cards.length}`)
        if (cards.some(c => !(c.hp && c.hp > 0) || !(c.spd && c.spd > 0))) wavesMismatch.push(`${version.version}/${section.id}/${room.id}: missing stats`)
      }
    }
  }

  // Regression: these diverged from the shared level curve by 7-53% before the raw-row fix.
  const illusion = enemyAtLevel('Flying Sword (Illusion)', 95)
  const argenti = enemyAtLevel('Argenti (Complete)', 95)

  return [
    t.ok('raw per-level HP rows cover the catalog', checked > 1000, `checked=${checked}`),
    t.ok('every level-resolved HP matches its raw row', hpMismatch.length === 0, hpMismatch.slice(0, 6).join(' | ') || 'all rows'),
    t.ok('illusion variants keep their own HP curve', illusion?.hp === 798, `hp=${illusion?.hp}`),
    t.ok('endgame bosses keep their own HP curve', argenti?.hp === 1_284_294, `hp=${argenti?.hp}`),
    t.ok('MoC archive exposes stages with rooms and waves', stageCount > 300 && cardCount > 3000, `stages=${stageCount} cards=${cardCount}`),
    t.ok('every MoC node keeps its real wave split', wavesMismatch.length === 0, wavesMismatch.slice(0, 6).join(' | ') || 'all rooms'),
  ]
}
