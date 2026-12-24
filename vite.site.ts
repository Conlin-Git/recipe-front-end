/** 发布用的三个构建插件：分享预览标签、离线预缓存清单、Brotli 预压缩。 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import type { Plugin } from 'vite'

/**
 * 链接预览里的图片和网址必须写绝对地址，域名来自构建时的 VITE_SITE_URL（如 https://example.com）。
 * 没设置就不输出这几条，其余写在 index.html 里的照常生效。
 */
export function siteTags(site: string | undefined) {
  if (!site?.trim()) return []
  const at = (path: string) => new URL(path, site.trim()).href
  const og = (property: string, content: string) => ({ tag: 'meta', attrs: { property: `og:${property}`, content }, injectTo: 'head' as const })
  return [og('url', at('/')), og('image', at('/share-cover.png')), og('image:width', '300'), og('image:height', '300')]
}
export function sitePreview(): Plugin {
  let site: string | undefined
  return {
    name: 'site-preview',
    configResolved(config) { site = config.env.VITE_SITE_URL },
    transformIndexHtml: () => siteTags(site),
  }
}

interface Chunk { type: string; isEntry?: boolean; fileName: string; imports?: string[]; viteMetadata?: { importedCss?: Set<string> } }
/** 入口脚本加上它静态引用到的全部脚本与样式：少一个，离线时整个外壳都打不开 */
export function entryFiles(bundle: Record<string, Chunk>): Set<string> {
  const files = new Set<string>()
  const queue = Object.values(bundle).filter((f) => f.type === 'chunk' && f.isEntry).map((f) => f.fileName)
  while (queue.length) {
    const name = queue.pop()!, chunk = bundle[name]
    if (!chunk || files.has(name)) continue
    files.add(name)
    for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css)
    queue.push(...(chunk.imports ?? []))
  }
  return files
}
/** 预缓存只留入口真正依赖的文件，名单每次构建时现算；其余代码块用到时再进运行时缓存 */
export function shellPrecache() {
  let files = new Set<string>()
  return {
    plugin: { name: 'shell-precache', apply: 'build', generateBundle(_, bundle) { files = entryFiles(bundle as Record<string, Chunk>) } } satisfies Plugin,
    transform: <T extends { url: string }>(entries: T[]) => ({ manifest: entries.filter((e) => !e.url.startsWith('assets/') || files.has(e.url)), warnings: [] }),
  }
}

const TEXT = /\.(js|css|svg|json|html)$/
/** 比 Nginx 开始压缩的门槛还小的文件，压了也省不出一个网络包 */
const MIN_BYTES = 1024
const squeeze = promisify(brotliCompress)
export async function compressDir(dir: string) {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && TEXT.test(f.name)).map((f) => join(f.parentPath, f.name))
  let count = 0, before = 0, after = 0
  // 压缩在 Node 的线程池里做，一次放进去就会自己排队
  await Promise.all(files.map(async (file) => {
    const raw = await readFile(file)
    if (raw.length < MIN_BYTES) return
    const small = await squeeze(raw, { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
    if (small.length >= raw.length) return
    await writeFile(`${file}.br`, small)
    count++
    before += raw.length
    after += small.length
  }))
  return { count, before, after }
}
/** 给文本产物各配一份 .br，Nginx 装了 brotli 模块就能直接发，没装也不影响 */
export function brotli(): Plugin {
  let out = ''
  return {
    name: 'brotli', apply: 'build', enforce: 'post',
    configResolved(config) { out = resolve(config.root, config.build.outDir) },
    // 排在最后：离线脚本 sw.js 也是收尾时才写出来的
    closeBundle: {
      order: 'post', sequential: true,
      async handler() {
        const started = Date.now(), { count, before, after } = await compressDir(out)
        console.log(`\nBrotli  ${count} 个文件，${(before / 1048576).toFixed(1)}MB → ${(after / 1048576).toFixed(1)}MB，${((Date.now() - started) / 1000).toFixed(1)} 秒`)
      },
    },
  }
}
