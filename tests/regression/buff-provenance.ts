/**
 * P2.04 Buff provenance: newly added ally buff calls must carry source, ability and trigger identity.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT, t, type Case } from '../suites'

const FILES = ['abundance.ts', 'erudition.ts', 'harmony.ts', 'nihility.ts', 'remembrance.ts']
const IDS = [
  'luocha_e4', 'hn_respen', 'hn_cd', 'hn_e4_respen', 'hn_e6_fire',
  'rm_field', 'rm_e1', 'cipher_weaken', 'jq_zone_vuln', 'jq_e4_atk',
  'mb_e1', 'cast_terr',
]
const CALL = /sim\.addBuff\(/
const ID = new RegExp(`id: '(?:${IDS.join('|')})'`)
const FULL = /provenance:\s*\{[^}]*sourceKind:\s*'[^']+'[^}]*abilityId:\s*'[^']+'[^}]*abilityName:\s*'(?:\\.|[^'\\])+'[^}]*abilitySlot:\s*'[^']+'[^}]*triggeredByUnitId:\s*[^,}]+[^}]*triggeredByUnitName:\s*[^,}]+/

export default (): Case[] => {
  const cases: Case[] = []
  const source = FILES.map(f => readFileSync(join(REPO_ROOT, 'src/core/kits', f), 'utf8')).join('\n')
  const calls = source.split(/\r?\n/).filter(l => CALL.test(l) && ID.test(l))
  const incomplete = calls.filter(l => !FULL.test(l))

  cases.push(t.eq('P2.04.EXEC.001 all new ally buff calls carry full provenance', incomplete, []))
  cases.push(t.eq('P2.04.EXEC.002 all new ally buff calls are covered', calls.length, 15))

  return cases
}
