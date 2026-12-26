import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { writeFile, access } from 'node:fs/promises'

const root = fileURLToPath(new URL('.', import.meta.url))
const origin = process.env.WX_GAME_ORIGIN || ''
if (origin && (!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(origin) || new URL(origin).origin !== origin)) {
  throw new Error('WX_GAME_ORIGIN 只接受 HTTPS 源地址，不含路径、凭据、查询串或尾斜杠')
}
await build({
  root, configFile: false, envFile: false, publicDir: false,
  define: { __GAME_ORIGIN__: JSON.stringify(origin) },
  build: {
    target: 'es2018', emptyOutDir: false, minify: false,
    lib: { entry: root + 'main.js', formats: ['iife'], name: 'Fangzhuo', fileName: () => 'game.js' },
  },
})
const config = (file, data) => writeFile(root + 'dist/' + file, JSON.stringify(data, null, 2) + '\n')
await config('game.json', { deviceOrientation: 'portrait', showStatusBar: false })
// 工具导入后可能在本地写入正式 AppID。重新构建时保留开发者选择。
try {
  await access(root + 'dist/project.config.json')
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  await config('project.config.json', {
    projectname: 'fangzhuo-gomoku', compileType: 'game', appid: 'touristappid',
    setting: { urlCheck: true, es6: true, minified: true },
  })
}
console.log(origin ? '已启用指定的联调环境' : '离线构建，未配置联调环境')
