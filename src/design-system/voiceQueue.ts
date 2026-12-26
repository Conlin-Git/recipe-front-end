import type { PackId } from '../games/social/phrases'
import type { Call } from '../games/doudizhu/calls'

export type Bank = PackId | 'doudizhu'
export interface Line { pack: Bank; id: string; pan?: number; at: number }
interface Job extends Line { done: (started: boolean) => void }
export interface Playing { stop: () => void }

/**
 * 网页和小游戏共用一个串行队列。快捷话术只保留最新一条，报牌可以紧接剩牌提示。
 * 加载中的任务同样占位，静音、离桌后到达的异步回调不能启动声音或影响下一局。
 */
export function voiceQueue<Ready>(
  allowed: (pack: Bank) => boolean,
  prepare: (line: Line) => Promise<Ready | null>,
  start: (ready: Ready, line: Line, finish: () => void) => Playing | null,
) {
  let active: Job | undefined, playing: Playing | undefined
  let pending: Job[] = []
  const fresh = (j: Line) => allowed(j.pack) && Date.now() - j.at < (j.pack === 'doudizhu' ? 1650 : 8000)

  function finish(job: Job) {
    if (active !== job) return
    playing = active = undefined
    const next = pending.shift()
    if (next) void run(next)
  }

  async function run(job: Job) {
    active = job
    try {
      const ready = fresh(job) && await prepare(job)
      if (active !== job) return
      if (ready && fresh(job)) {
        const voice = start(ready, job, () => finish(job))
        if (voice && active === job) { playing = voice; job.done(true); return }
      }
    } catch { /* 某一句加载或解码失败不能卡住后续语音 */ }
    job.done(false)
    finish(job)
  }

  function cancel(cardsOnly = false) {
    const keep = (j: Job) => cardsOnly && j.pack !== 'doudizhu'
    pending = pending.filter((j) => { if (keep(j)) return true; j.done(false); return false })
    if (!active || keep(active)) return
    const job = active
    job.done(false)
    try { playing?.stop() } finally { finish(job) }
  }

  function phrase(line: Line): Promise<boolean> {
    if (!fresh(line)) return Promise.resolve(false)
    return new Promise((done) => {
      const job = { ...line, done }
      if (!active) return void run(job)
      const old = pending.findIndex((j) => j.pack !== 'doudizhu')
      if (old >= 0) pending.splice(old, 1)[0]!.done(false)
      pending.push(job)
    })
  }

  function calls(batch: Call[]) {
    if (!batch.length || !allowed('doudizhu')) return
    const at = Date.now()
    for (const call of batch) {
      const job: Job = { ...call, pack: 'doudizhu', at, done() {} }
      if (!active) void run(job)
      else pending.push(job)
    }
    // 快进时跳过旧的报牌，不攒下几圈以后才播。
    while (pending.filter((j) => j.pack === 'doudizhu').length > 3)
      pending.splice(pending.findIndex((j) => j.pack === 'doudizhu'), 1)
  }
  return { phrase, calls, stop: () => cancel(), stopCalls: () => cancel(true) }
}
