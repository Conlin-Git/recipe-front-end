/** 明暗主题：跟随系统，手动选择后记住。首帧主题由 index.html 内联脚本设置，避免闪白。 */
import { ref } from 'vue'

export type ThemeName = 'light' | 'dark'
const STORAGE_KEY = 'afu_theme'
const media = matchMedia('(prefers-color-scheme: dark)')

function saved(): ThemeName | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch { return null }
}

export const theme = ref<ThemeName>(saved() ?? (media.matches ? 'dark' : 'light'))

function apply(next: ThemeName) {
  theme.value = next
  document.documentElement.dataset.theme = next
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#090d16' : '#f8fafc')
}
apply(theme.value)
media.addEventListener('change', (e) => { if (!saved()) apply(e.matches ? 'dark' : 'light') })

export function toggleTheme() {
  const next: ThemeName = theme.value === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem(STORAGE_KEY, next) } catch { /* 不可写时只在本次生效 */ }
  apply(next)
}
