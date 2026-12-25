import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { gameAssets } from './vite.game-assets.ts'
import { iconGroups } from './vite.icons.ts'
import { precompress, shellPrecache, sitePreview } from './vite.site.ts'

const shell = shellPrecache()
const backend = process.env.VITE_BACKEND ?? 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    gameAssets(),
    sitePreview(),
    shell.plugin,
    VitePWA({
      registerType: 'autoUpdate',
      // 应用图标只有装到桌面时才用，系统那会儿自己去取，不用每个来访的人都先下 148KB
      includeManifestIcons: false,
      manifest: {
        name: '方桌',
        short_name: '方桌',
        description: '围着一张方桌：桌游、厨房、书房与桌灵方糖',
        lang: 'zh-CN',
        start_url: '/',
        display: 'standalone',
        background_color: '#f5efe4',
        theme_color: '#f5efe4',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 只预缓存首屏骨架；游戏、图表、模拟器等大块按需进运行时缓存
        globPatterns: ['index.html', 'assets/*.{js,css}', '*.{svg,png}'],
        globIgnores: ['share-cover.png', 'icon-*.png', 'apple-touch-icon.png'], // 前一张只给聊天软件抓取用
        manifestTransforms: [shell.transform],
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/assets/'), handler: 'CacheFirst', options: { cacheName: 'assets', expiration: { maxEntries: 600, maxAgeSeconds: 60 * 86400 } } },
        ],
      },
    }),
    precompress(),
  ],
  build: {
    chunkSizeWarningLimit: 900,
    // 图表库单独成块。不指定的话，打包器会把自己的公共小函数塞进这一块，结果进任何房间都要顺带下载整个图表库
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'echarts', test: /node_modules[\\/](echarts|zrender|tslib)[\\/]/ }, ...iconGroups(import.meta.dirname)] } } },
  },
  worker: { format: 'es' },
  server: {
    proxy: {
      // ws: true 让联机房间的 WebSocket 也走同一代理
      '/api': { target: backend, changeOrigin: true, ws: true },
      // 头像等用户上传文件也在后端，不走 /api，需要单独代理
      '/uploads': { target: backend, changeOrigin: true },
    },
  },
})
