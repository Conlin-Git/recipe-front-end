/** 构建期的几件小事：图标分组、离线预缓存名单、预览标签、预压缩。 */
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { iconGroups, iconsOf, type Graph } from '../../vite.icons'
import { compressDir, entryFiles, shellPrecache, siteTags } from '../../vite.site'

const LUCIDE = '/app/node_modules/lucide-vue-next/dist/esm'
const modules: Record<string, { code: string; importedIds: string[] }> = {
  '/app/src/main.ts': { code: "import './App.vue'", importedIds: ['/app/src/App.vue'] },
  '/app/src/App.vue': { code: "import { X as Close } from 'lucide-vue-next'; import('./Lazy.vue')", importedIds: [`${LUCIDE}/lucide-vue-next.js`] },
  '/app/src/Lazy.vue': { code: "import { Bell } from 'lucide-vue-next'", importedIds: [`${LUCIDE}/lucide-vue-next.js`] },
  '/app/src/views/home/HomeView.vue': { code: "import { Heart, CircleAlertIcon } from 'lucide-vue-next'", importedIds: [`${LUCIDE}/lucide-vue-next.js`, '/app/src/App.vue'] },
  [`${LUCIDE}/lucide-vue-next.js`]: { code: ['x', 'bell', 'heart', 'circle-alert'].map((f) => { const n = f.replace(/(^|-)(\w)/g, (_, _d, c: string) => c.toUpperCase()); return `export { default as ${n}, default as ${n}Icon, default as Lucide${n} } from './icons/${f}.js';` }).join('\n'), importedIds: ['x', 'bell'].map((f) => `${LUCIDE}/icons/${f}.js`) },
}
const graph: Graph = { getModuleInfo: (id) => modules[id] ?? null }

describe('图标分组', () => {
  it('首屏只收静态引用到的图标，认得改名和别名，按需加载的页面不算', () => {
    expect([...iconsOf(['/app/src/main.ts', '/app/src/views/home/HomeView.vue'], graph)].sort()).toEqual(['circle-alert', 'heart', 'x'])
  })
  it('首屏图标和画图标的公共函数归 icons-base，其余让给下一组；总入口不参与', () => {
    const [base, rest] = iconGroups('/app') as [{ name: (id: string, g: Graph) => string | null; test: (id: string) => boolean }, { minShareCount: number; test: RegExp }]
    expect(base.name(`${LUCIDE}/icons/heart.js`, graph)).toBe('icons-base')
    expect(base.name(`${LUCIDE}/createLucideIcon.js`, graph)).toBe('icons-base')
    expect(base.name(`${LUCIDE}/icons/bell.js`, graph)).toBeNull()
    expect(base.test(`${LUCIDE}/lucide-vue-next.js`)).toBe(false)
    expect(rest.test.test(`${LUCIDE}/icons/bell.js`)).toBe(true)
    expect(rest.minShareCount).toBe(2)
  })
})

describe('离线预缓存', () => {
  const chunk = (fileName: string, imports: string[] = [], css: string[] = [], isEntry = false) => ({ type: 'chunk', fileName, imports, isEntry, viteMetadata: { importedCss: new Set(css) } })
  const bundle = Object.fromEntries([chunk('assets/index-a.js', ['assets/vue-b.js', 'assets/sound-c.js'], ['assets/index-d.css'], true), chunk('assets/vue-b.js'), chunk('assets/sound-c.js', ['assets/wechat-e.js', 'assets/index-a.js']), chunk('assets/wechat-e.js'), chunk('assets/index-game.js', ['assets/vue-b.js'])].map((c) => [c.fileName, c]))
  const needed = ['assets/index-a.js', 'assets/index-d.css', 'assets/sound-c.js', 'assets/vue-b.js', 'assets/wechat-e.js']
  it('入口的静态依赖一层层都算上，名字碰巧叫 index 的游戏文件不算', () => {
    expect([...entryFiles(bundle)].sort()).toEqual(needed)
  })
  it('名单跟着每次构建走，assets 以外的文件不受影响', () => {
    const shell = shellPrecache()
    shell.plugin.generateBundle.call(undefined as never, {} as never, bundle as never, true)
    const all = [...Object.keys(bundle), 'assets/index-d.css', 'index.html', 'favicon.svg'].map((url) => ({ url }))
    expect(shell.transform(all).manifest.map((e) => e.url).sort()).toEqual([...needed, 'favicon.svg', 'index.html'].sort())
  })
})

describe('链接预览', () => {
  it('没设置域名时不输出要绝对地址的几条', () => { expect(siteTags(undefined)).toEqual([]); expect(siteTags('  ')).toEqual([]) })
  it('设置后拼出完整地址，末尾有没有斜杠都行', () => {
    for (const site of ['https://a.test', 'https://a.test/']) expect(Object.fromEntries(siteTags(site).map((t) => [t.attrs.property, t.attrs.content]))).toMatchObject({ 'og:url': 'https://a.test/', 'og:image': 'https://a.test/share-cover.png' })
  })
  it('封面图 300×300，小于 32KB；页面里没有写死域名', () => {
    const png = readFileSync('public/share-cover.png'), html = readFileSync('index.html', 'utf8')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([300, 300])
    expect(png.length).toBeLessThan(32 * 1024)
    expect(html).toContain('property="og:title"')
    expect(html).not.toMatch(/og:(image|url)" content/)
  })
})

it('预压缩：够大又压得动的各配一份 .br 和 .gz，原文件不动', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fz-br-')), text = 'const table = "方桌";\n'.repeat(200)
  try {
    for (const name of ['a.js', 'b.css', 'c.svg', 'd.json', 'e.html', 'f.png', 'g.wasm']) writeFileSync(join(dir, name), text)
    writeFileSync(join(dir, 'tiny.js'), 'let a')
    writeFileSync(join(dir, 'noise.wasm'), randomBytes(4096)) // 压不小的不放
    expect((await compressDir(dir)).count).toBe(6)
    for (const [ext, open] of [['br', brotliDecompressSync], ['gz', gunzipSync]] as const) {
      expect(readdirSync(dir).filter((f) => f.endsWith(`.${ext}`)).sort()).toEqual(['a.js', 'b.css', 'c.svg', 'd.json', 'e.html', 'g.wasm'].map((f) => `${f}.${ext}`))
      expect(open(readFileSync(join(dir, `a.js.${ext}`))).toString()).toBe(text)
    }
    expect(readFileSync(join(dir, 'a.js'), 'utf8')).toBe(text)
  } finally { rmSync(dir, { recursive: true }) }
})

it('应用图标不进预缓存，但仍然写在安装清单里、文件也还在', () => {
  const config = readFileSync('vite.config.ts', 'utf8'), icons = [...config.matchAll(/src: '\/(icon-[\w-]+\.png)'/g)].map((m) => m[1]!)
  expect(icons).toHaveLength(3)
  expect(config).toContain('includeManifestIcons: false')
  expect(config).toMatch(/globIgnores: \[[^\]]*'icon-\*\.png'[^\]]*'apple-touch-icon\.png'/)
  for (const icon of [...icons, 'apple-touch-icon.png']) expect(readFileSync(`public/${icon}`).length).toBeGreaterThan(0)
})
