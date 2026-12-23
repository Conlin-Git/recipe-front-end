/** AI 计算全部在玩家浏览器的 Worker 里跑，不占主线程，也不占服务器。 */
import { loadEngine } from './registry'
import { rngFrom } from './rng'
import type { Difficulty } from './types'

interface Task { id: number; kind: string; view: unknown; seat: number; difficulty: Difficulty; seed: number }

self.onmessage = async ({ data }: MessageEvent<Task>) => {
  try {
    const engine = await loadEngine(data.kind)
    self.postMessage({ id: data.id, action: engine.ai(data.view, data.seat, data.difficulty, rngFrom(data.seed)) })
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) })
  }
}
