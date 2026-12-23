/**
 * 可替换的游戏素材清单：扫描 public/game-assets，生成「不带扩展名的路径 → 地址」的虚拟模块。
 * 组件据此判断有没有图，没有图时不会发出注定失败的请求；地址带内容指纹，同名替换后浏览器会取新图。
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'

const ID = 'virtual:game-assets', RESOLVED = `\0${ID}`
const IMAGE = /\.(webp|avif|png|jpe?g|svg)$/i

export function scanAssets(root: string): Record<string, string> {
  const dir = join(root, 'public/game-assets')
  if (!existsSync(dir)) return {}
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && IMAGE.test(f.name)).map((f) => join(f.parentPath, f.name)).sort()
  return Object.fromEntries(files.map((file) => {
    const path = relative(dir, file).split(sep).join('/')
    const hash = createHash('md5').update(readFileSync(file)).digest('hex').slice(0, 8)
    return [path.replace(IMAGE, ''), `/game-assets/${encodeURI(path)}?v=${hash}`]
  }))
}

export function gameAssets(): Plugin {
  let root = process.cwd()
  return {
    name: 'game-assets',
    configResolved(config) { root = config.root },
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(scanAssets(root))}` : undefined),
    // 开发时放图、换图、删图都立即生效
    configureServer(server) {
      const refresh = (file: string) => {
        if (!file.includes(`${sep}game-assets${sep}`) || !IMAGE.test(file)) return
        const module = server.moduleGraph.getModuleById(RESOLVED)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      for (const event of ['add', 'change', 'unlink'] as const) server.watcher.on(event, refresh)
    },
  }
}
