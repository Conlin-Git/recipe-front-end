import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  // 自对弈用例要把多种人数与难度各跑完整局，机器繁忙时会超过默认的 5 秒；真正的死循环由步数上限兜住
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
})
