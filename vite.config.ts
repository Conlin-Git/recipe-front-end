import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { gameAssets } from './vite.game-assets.ts'

const backend = process.env.VITE_BACKEND ?? 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    gameAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '阿福空间',
        short_name: '阿福空间',
        description: '智能问答、高考志愿参考与亲友联机小站',
        lang: 'zh-CN',
        start_url: '/',
        display: 'standalone',
        background_color: '#090d16',
        theme_color: '#090d16',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 只预缓存首屏骨架；游戏、图表、模拟器等大块按需进运行时缓存
        globPatterns: ['index.html', 'assets/index-*.{js,css}', '*.{svg,png}'],
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/assets/'), handler: 'CacheFirst', options: { cacheName: 'assets', expiration: { maxEntries: 200, maxAgeSeconds: 60 * 86400 } } },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 900,
    // 图表库单独成块。不指定的话，打包器会把自己的公共小函数塞进这一块，结果进任何房间都要顺带下载整个图表库
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'echarts', test: /node_modules[\\/](echarts|zrender|tslib)[\\/]/ }] } } },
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
