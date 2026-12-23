/** 只加载规则引擎，不引用任何界面模块：AI Worker 单独打包，混入 .vue 会构建失败。 */
import type { GameEngine } from './types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const engines = import.meta.glob<{ engine: GameEngine<any, any, any> }>('../*/engine.ts')
export async function loadEngine(kind: string) {
  const loader = engines[`../${kind}/engine.ts`]
  if (!loader) throw new Error(`缺少引擎：${kind}`)
  return (await loader()).engine
}
