import { case_ } from '../suites'
import { AUTO_UPDATE_MS, COMMITS_API, PROJECT_LABEL, hasNewCommits } from '../../src/ui/updateBar'

export default () => [
  case_('UPDATE.BAR remote newer commit enables update', hasNewCommits({ sha: 'bbb', committedAt: 2000 }, 'aaa', 1000)),
  case_('UPDATE.BAR matching commit has no update', !hasNewCommits({ sha: 'aaa', committedAt: 9999 }, 'aaa', 1000)),
  case_('UPDATE.BAR older remote head has no update', !hasNewCommits({ sha: 'aaa', committedAt: 500 }, 'bbb', 1000)),
  case_('UPDATE.BAR project version label is shown', PROJECT_LABEL === 'v0.43.0 · beta', PROJECT_LABEL),
  case_('UPDATE.BAR auto-update interval is 30 minutes', AUTO_UPDATE_MS === 30 * 60 * 1000, String(AUTO_UPDATE_MS)),
  case_('UPDATE.BAR repository API points at main', COMMITS_API === 'https://api.github.com/repos/bombit1op-jpg/FiniteHSR/commits/main', COMMITS_API),
]
