/**
 * 图标分组。默认每个被多处用到的图标各成一个几百字节的文件，光游戏页就要为此多发几十个请求。
 *
 * 首屏（入口与首页）用到的几枚合成 icons-base，其余共用的合成 icons：全放一起的话，打开首页就得下载全站图标。
 * 哪些算首屏由打包时的依赖图推出来，页面增减图标不用改这里。
 */
import { join } from 'node:path'

export interface Graph { getModuleInfo: (id: string) => { code: string | null; importedIds: readonly string[] } | null }
const LUCIDE = /[\\/]lucide-vue-next[\\/]dist[\\/]esm[\\/]/
const ICON = /[\\/]lucide-vue-next[\\/]dist[\\/]esm[\\/]icons[\\/]([\w-]+)\.js$/
/** 总入口：把 Heart 这样的名字对到 heart.js */
const BARREL = /[\\/]lucide-vue-next[\\/]dist[\\/]esm[\\/](lucide-vue-next|icons[\\/]index)\.js$/
const names = (list: string) => list.split(',').map((part) => part.trim().split(/\s+as\s+/)).filter(([name]) => name)

/** 从 entries 出发沿静态引用走一遍，返回这些页面用到的图标文件名 */
export function iconsOf(entries: string[], graph: Graph): Set<string> {
  const seen = new Set<string>(), used = new Set<string>(), files = new Map<string, string>()
  const queue = [...entries]
  while (queue.length) {
    const id = queue.pop()!
    const info = seen.has(id) ? null : graph.getModuleInfo(id)
    seen.add(id)
    if (!info) continue
    const code = info.code ?? ''
    if (BARREL.test(id)) {
      for (const [, list, file] of code.matchAll(/export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([\w-]+)\.js['"]/g)) for (const pair of names(list!)) files.set(pair.at(-1)!, file!)
      continue
    }
    for (const [, list] of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]lucide-vue-next['"]/g)) for (const [name] of names(list!)) used.add(name!)
    queue.push(...info.importedIds)
  }
  return new Set([...used].flatMap((name) => files.get(name) ?? []))
}

export function iconGroups(root: string) {
  const entries = ['src/main.ts', 'src/views/home/HomeView.vue'].map((path) => join(root, path))
  let first: Set<string> | undefined
  return [
    {
      name(id: string, graph: Graph) {
        const icon = ICON.exec(id)?.[1]
        // 画图标的公共函数也归首屏这一份
        return !icon || (first ??= iconsOf(entries, graph)).has(icon) ? 'icons-base' : null
      },
      test: (id: string) => LUCIDE.test(id) && !BARREL.test(id), includeDependenciesRecursively: false,
    },
    // 只有一个页面用的图标，留在那个页面自己的文件里
    { name: 'icons', test: ICON, minShareCount: 2, includeDependenciesRecursively: false },
  ]
}
