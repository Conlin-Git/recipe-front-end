/** 发布用的三个构建插件：分享预览标签、离线预缓存清单、Brotli 和 gzip 预压缩。 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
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

const SOFT = /\.(js|css|svg|json|html|webmanifest|wasm)$/
/** 比 Nginx 开始压缩的门槛还小的文件，压了也省不出一个网络包 */
const MIN_BYTES = 1024
const squeeze = promisify(brotliCompress), zip = promisify(gzip)
export async function compressDir(dir: string) {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && SOFT.test(f.name)).map((f) => join(f.parentPath, f.name))
  let count = 0, before = 0, after = 0, zipped = 0
  // 压缩在 Node 的线程池里做，一次放进去就会自己排队
  await Promise.all(files.map(async (file) => {
    const raw = await readFile(file)
    if (raw.length < MIN_BYTES) return
    const [small, zipfile] = await Promise.all([
      squeeze(raw, { params: { [constants.BROTLI_PARAM_MODE]: file.endsWith('.wasm') ? constants.BROTLI_MODE_GENERIC : constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }),
      zip(raw, { level: 9 }),
    ])
    // 压不小的就两份都不放，免得发出去反而更大
    if (Math.max(small.length, zipfile.length) >= raw.length) return
    await Promise.all([writeFile(`${file}.br`, small), writeFile(`${file}.gz`, zipfile)])
    count++
    before += raw.length
    after += small.length
    zipped += zipfile.length
  }))
  return { count, before, after, zipped }
}
/** 给能压的产物各配一份 .br 和 .gz：Nginx 装了 brotli 模块发前者，没装就用 gzip_static 发后者，都不用现压 */
export function precompress(): Plugin {
  let out = ''
  return {
    name: 'precompress', apply: 'build', enforce: 'post',
    configResolved(config) { out = resolve(config.root, config.build.outDir) },
    // 排在最后：离线脚本 sw.js 也是收尾时才写出来的
    closeBundle: {
      order: 'post', sequential: true,
      async handler() {
        const started = Date.now(), { count, before, after, zipped } = await compressDir(out), mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)}MB`
        console.log(`\n预压缩  ${count} 个文件，${mb(before)} → br ${mb(after)}、gzip ${mb(zipped)}，${((Date.now() - started) / 1000).toFixed(1)} 秒`)
      },
    },
  }
}
