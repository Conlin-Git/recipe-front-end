import vue from '@vitejs/plugin-vue'
import { misakaPortrait } from './src/components/misaka/build-page.mjs'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), misakaPortrait()],
  build: { rolldownOptions: { input: ['index.html', 'misaka/model.html'] } },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      // 头像等用户上传文件也在后端，不走 /api，需要单独代理
      '/uploads': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
