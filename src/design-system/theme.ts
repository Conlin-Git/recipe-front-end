/** 明暗主题：跟随系统，手动选择后记住。首帧主题由 index.html 内联脚本设置，避免闪白。 */
import { nextTick, ref } from 'vue'
import { reducedMotion } from './motion'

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
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#171412' : '#f5efe4')
}
apply(theme.value)
media.addEventListener('change', (e) => { if (!saved()) apply(e.matches ? 'dark' : 'light') })

/** 切换昼夜，返回要换成的主题。给了触点就从那里以圆形光幕铺开，这时 theme 要晚一拍才变；不支持 View Transition 或减弱动效时直接换。 */
export function toggleTheme(from?: { x: number; y: number }): ThemeName {
  const next: ThemeName = theme.value === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem(STORAGE_KEY, next) } catch { /* 不可写时只在本次生效 */ }
  if (!from || !document.startViewTransition || document.hidden || reducedMotion()) { apply(next); return next }
  const root = document.documentElement
  root.classList.add('theme-reveal')
  const reveal = document.startViewTransition(async () => { apply(next); await nextTick() })
  const circle = (r: string) => `circle(${r} at ${from.x}px ${from.y}px)`
  reveal.ready.then(() => { root.animate({ clipPath: [circle('0px'), circle('150vmax')] }, { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }) }, () => {})
  // 连点时上一次会被跳过，等最后一次结束再摘掉标记
  const mine = ++reveals
  reveal.finished.catch(() => {}).finally(() => { if (mine === reveals) root.classList.remove('theme-reveal') })
  return next
}
let reveals = 0
