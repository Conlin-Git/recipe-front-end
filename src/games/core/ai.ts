import { loadEngine } from './registry'
import { freshSeed, rngFrom } from './rng'
import type { Difficulty, Seat } from './types'

let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, { resolve: (action: unknown) => void; reject: (e: Error) => void }>()

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<{ id: number; action?: unknown; error?: string }>) => {
      const task = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error) task?.reject(new Error(data.error))
      else task?.resolve(data.action)
    }
    worker.onerror = () => {
      for (const task of waiting.values()) task.reject(new Error('AI 线程异常'))
      waiting.clear()
      worker?.terminate()
      worker = null
    }
  }
  return worker
}

/** 计算 AI 动作。Worker 不可用（旧浏览器、隐私限制）时退回主线程计算。 */
export async function computeAi(kind: string, view: unknown, seat: Seat, difficulty: Difficulty): Promise<unknown> {
  const seed = freshSeed()
  // 状态来自响应式对象时不能直接结构化克隆，先还原成普通 JSON
  const plain = JSON.parse(JSON.stringify(view))
  try {
    return await new Promise((resolve, reject) => {
      const id = ++nextId
      waiting.set(id, { resolve, reject })
      getWorker().postMessage({ id, kind, view: plain, seat, difficulty, seed })
    })
  } catch {
    return (await loadEngine(kind)).ai(plain, seat, difficulty, rngFrom(seed))
  }
}
