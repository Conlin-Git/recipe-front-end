// 在前端目录构建，交付单文件给房间服。无浏览器、网络、运行时 npm 依赖。
import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const out = process.argv[2]
if (!out?.endsWith('.mjs')) throw Error('请指定裁判包的输出路径 (.mjs)')
// 只取公开内置游戏题库，不执行 Python，产物无运行期文件依赖。
const source = await readFile(new URL('../../recipe-back-end/app/services/party_data.py', import.meta.url), 'utf8')
const list = source.match(/^SOUPS\s*:[^=]+=\s*(\[[\s\S]*?^\])/m)?.[1]
if (!list) throw Error('未找到内置海龟汤题库')
const rows = JSON.parse(list.replace(/,\s*\]$/, ']'))
if (!rows.length || new Set(rows.map(p => p.id)).size !== rows.length) throw Error('题号为空或重复')
const built = await build({
  plugins: [{
    // 裁判只用各模块的规则和节奏，界面不进包
    name: 'no-views', enforce: 'pre',
    transform(code, id) { if (/games\/[^/]+\/index\.ts$/.test(id)) return code.replace(/import\('[^']+'\)/g, 'Promise.resolve({})') },
  }, {
    name: 'soup-catalog',
    resolveId(id) { if (id === 'virtual:referee-soups') return '\0' + id },
    load(id) { if (id === '\0virtual:referee-soups') return 'export default ' + JSON.stringify(rows) },
  }],
  configFile: false, envDir: false, publicDir: false,
  build: {
    write: false, target: 'es2022', minify: false,
    lib: { entry: fileURLToPath(new URL('./referee.js', import.meta.url)), formats: ['es'] },
    rollupOptions: { external: ['node:readline'] },
  },
})
const files = (Array.isArray(built) ? built : [built]).flatMap(b => b.output)
if (files.length !== 1 || !files[0].isEntry) throw Error('裁判包必须是单文件')
await writeFile(out, files[0].code)
