import { height, top, type State, used } from './engine'
export function campHint(s: State) {
  const paths = used(s),
    peaks = paths.filter((i) => height(s, i) === top(i))
  if (s.dice.length) return '选一组配对，同号可连走两格'
  if (peaks.length) return '扎营可锁定 ' + peaks.join('、') + ' 号道'
  if (!paths.length) return '四骰两两配对，最多开三道'
  return '白子 ' + paths.length + '/3 · 扎营保住 ' + paths.reduce((n, i) => n + s.progress[i]!, 0) + ' 步'
}
