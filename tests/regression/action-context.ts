/** Stage 4: gameplay action identity lives in ActionExecutionContext, not BattleLogger. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { case_, REPO_ROOT, type Case } from '../suites'
import { ActionExecutionContext } from '../../src/core/battle/ActionExecutionContext'
import { Simulator } from '../../src/core/simulator'

export default (): Case[] => {
  const flushed: number[] = []
  const ctx = new ActionExecutionContext({ flushEnemyPhaseTransitions: () => flushed.push(1) })
  const ids = ctx.nextActionIds('attack')
  ctx.push({ combatActionId: ids.combatActionId, attackId: ids.attackId, actionId: 1, actionCategory: 'attack', sourceId: 'u' })
  const firstId = ctx.current()!.attackId
  ctx.beginAttack()
  ctx.beginAttack()
  const secondId = ctx.current()!.attackId
  const once1 = ctx.markOnce('probe')
  const once2 = ctx.markOnce('probe')
  ctx.push({ combatActionId: '2', attackId: '3', actionId: 2, actionCategory: 'followUpAttack', parentActionId: '1' })
  const nestedHead = ctx.current()!
  ctx.pop()
  const afterPopDepth = ctx.depth
  const flushedAfterFirstPop = flushed.length
  const restored = ctx.current()
  ctx.pop()
  const flushedAfterLastPop = flushed.length

  const frameOk = firstId === '1' && secondId === '2' && once1 && !once2
    && nestedHead.parentActionId === '1' && afterPopDepth === 1 && flushedAfterFirstPop === 0
    && restored?.combatActionId === '1' && flushedAfterLastPop === 1

  // Simulator owns the context; logger reads the same frame for event attribution.
  const sim = new Simulator({ cycles: 1, seed: 7, log: { debug: 2 } })
  const shared = sim.logger.actionContext === sim.actionContext
  sim.actionContext.push({
    combatActionId: '42', attackId: '9', actionId: 42, actionCategory: 'attack',
    source: 'Probe', sourceId: 'p', abilityName: 'Probe Skill', abilityType: 'skill',
  })
  const ability = sim.currentAbility()
  const actionKey = sim.actionKey()
  const once = sim.oncePerAction('k')
  const onceAgain = sim.oncePerAction('k')
  const ev = sim.logger.emit({ type: 'NOTE', source: 'Probe', raw: 'ctx-probe' })
  const viaLogger = sim.actionContext.current()
  sim.actionContext.pop()
  const cleared = !sim.actionContext.current()

  const staticFiles = [
    'src/core/battlelog.ts',
    'src/core/simulator.ts',
    'src/core/battle/TurnManager.ts',
    'src/core/battle/Lifecycle.ts',
    'src/core/combat/ResourceSystem.ts',
  ]
  const noGameplayLoggerReads = staticFiles.every(f => !/logger\.(?:get|push|pop)ActionContext|logger\.nextActionIds|logger\.markOnce/.test(
    readFileSync(join(REPO_ROOT, f), 'utf8'),
  ))
  const loggerNoStack = !/actionContextStack/.test(readFileSync(join(REPO_ROOT, 'src/core/battlelog.ts'), 'utf8'))
  const loggerSrc = readFileSync(join(REPO_ROOT, 'src/core/battlelog.ts'), 'utf8')
  const loggerNoLifecycle = !/\b(?:turnStart|turnEnd|startFollowUpAttack|endFollowUpAttack|beginAttack|beginHit|beginDamage)\s*\(/.test(loggerSrc)
  const offSim = new Simulator({ cycles: 1, seed: 7 })
  offSim.actionContext.turnStart('Probe', 'skill')
  offSim.actionContext.beginAttack()
  offSim.actionContext.beginHit()
  offSim.actionContext.beginDamage()
  const offFrame = offSim.actionContext.current()
  const offCounters = offFrame?.actionId === 1 && offFrame?.combatActionId === '1'
    && offSim.actionContext.atkNoValue === 1 && offSim.actionContext.id('HIT') === '1.1.1'
    && offSim.logger.events.length === 0
  offSim.actionContext.turnEnd('Probe', 'skill')

  return [
    case_('CTX.001 ActionExecutionContext owns frames, ids, once gates and flush-on-empty', frameOk,
      `first=${firstId} second=${secondId} once=${once1}/${once2} flush=${flushedAfterFirstPop}/${flushedAfterLastPop}`),
    case_('CTX.002 Simulator and BattleLogger share one ActionExecutionContext', shared && !!ev,
      `shared=${shared} ev=${!!ev}`),
    case_('CTX.003 engine identity helpers read the shared action frame', !!ability && actionKey === '42' && once && !onceAgain
      && ev?.actionId === 42 && ev?.combatActionId === '42' && viaLogger?.actionId === 42 && cleared,
      `ability=${JSON.stringify(ability)} key=${actionKey} ev=${JSON.stringify(ev && { a: ev.actionId, c: ev.combatActionId })} cleared=${cleared}`),
    case_('CTX.004 gameplay code no longer reads/writes action context through logger', noGameplayLoggerReads && loggerNoStack,
      `reads=${!noGameplayLoggerReads} stack=${!loggerNoStack}`),
    case_('CTX.005 logger owns no lifecycle API and action counters advance with logging off',
      loggerNoLifecycle && offCounters, `lifecycle=${!loggerNoLifecycle} counters=${offCounters}`),
  ]
}
