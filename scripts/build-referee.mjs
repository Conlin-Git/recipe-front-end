// 在前端目录构建，交付单文件给房间服。无浏览器、网络、运行时 npm 依赖。
import { build } from 'vite'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const out = process.argv[2]
if (!out?.endsWith('.mjs')) throw Error('请指定裁判包的输出路径 (.mjs)')
const built = await build({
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
