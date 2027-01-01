/** Stage 4: auto/manual execution share turn lifecycle, action cards, ult window and timeline steps. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { case_, REPO_ROOT, type Case } from '../suites'
import { runBattleManual, ENEMY_PRESETS } from '../../src/core/battle'

export default async (): Promise<Case[]> => {
  const tm = readFileSync(join(REPO_ROOT, 'src/core/battle/TurnManager.ts'), 'utf8')
  const be = readFileSync(join(REPO_ROOT, 'src/core/battle/BattleEngine.ts'), 'utf8')
  const sharedTurn = tm.includes('private enterTurn(') && tm.includes('private finishTurn(')
    && (tm.match(/this\.enterTurn\(/g) ?? []).length >= 2
    && (tm.match(/this\.finishTurn\(/g) ?? []).length >= 2
  const sharedCards = tm.includes('private performUltCard(') && tm.includes('private performActionCard(')
    && (tm.match(/this\.performUltCard\(/g) ?? []).length >= 3
    && (tm.match(/this\.performActionCard\(/g) ?? []).length >= 3
  const sharedOutOfTurn = tm.includes('private outOfTurnReady(') && tm.includes('private castOutOfTurn(')
    && (tm.match(/this\.outOfTurnReady\(/g) ?? []).length >= 2
    && (tm.match(/this\.castOutOfTurn\(/g) ?? []).length >= 2
  const sharedTimeline = be.includes('private advanceToNext(') && be.includes('private drainEnemyQueues()')
    && be.includes('private orderChangedAfterUlt(')
    && (be.match(/this\.advanceToNext\(/g) ?? []).length >= 2
    && (be.match(/this\.drainEnemyQueues\(/g) ?? []).length >= 4
    && (be.match(/this\.orderChangedAfterUlt\(/g) ?? []).length >= 2

  const setup = {
    team: [{ kitId: 'seele', stats: { spd: 160 } }],
    enemy: { ...ENEMY_PRESETS.mob, count: 1 },
    cycles: 1, seed: 3, log: { debug: 5 as const },
  }
  const sim = await runBattleManual(setup, {
    async pickUlts() { return [] },
    async planTurn() { return [{ kind: 'basic' }] },
  })
  const char = sim.roster.find(u => u.kitId === 'seele')!
  const charStarts = sim.logger.events.filter(e => e.type === 'ACTION_START' && e.sourceId === char.id)
  const charEnds = sim.logger.events.filter(e => e.type === 'ACTION_END' && e.sourceId === char.id)
  const manualCardOk = charStarts.length > 0 && charStarts.length === charEnds.length
    && charStarts.every(e => !!e.combatActionId && e.payload?.action !== undefined)
  const turnIndexOk = (((sim.rt(char).turnIndex as number) ?? 0) > 0)

  return [
    case_('EXEC.001 auto/manual share turn prelude+epilogue', sharedTurn, ''),
    case_('EXEC.002 auto/manual share ult/action card execution', sharedCards, ''),
    case_('EXEC.003 auto/manual share out-of-turn ult candidate/cast logic', sharedOutOfTurn, ''),
    case_('EXEC.004 auto/manual loops share timeline/queue/order helpers', sharedTimeline, ''),
    case_('EXEC.005 manual turns emit the same action cards as auto', manualCardOk,
      `starts=${charStarts.length} ends=${charEnds.length}`),
    case_('EXEC.006 manual char turns advance turnIndex like auto', turnIndexOk, `turnIndex=${String(sim.rt(char).turnIndex)}`),
  ]
}
