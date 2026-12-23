/**
 * 全局轻量 toast：单例状态 + BaseToast 组件渲染。
 * 用法：toast.success('保存成功') / toast.error('xxx')
 * 可带一个操作按钮：toast.success('已删除', { duration: 5000, action: { label: '撤销', run } })
 */
import { reactive } from 'vue'
import { play } from '../design-system/sound'

export interface ToastAction { label: string; run: () => void }
export interface ToastItem {
  id: number
  type: 'success' | 'error'
  text: string
  action?: ToastAction
}
export interface ToastOptions { action?: ToastAction; duration?: number }

export const toastState = reactive<{ list: ToastItem[] }>({ list: [] })

let nextId = 0
const DURATION = 2400

function dismiss(id: number) {
  const i = toastState.list.findIndex((t) => t.id === id)
  if (i !== -1) toastState.list.splice(i, 1)
}

function push(type: ToastItem['type'], text: string, { action, duration = DURATION }: ToastOptions = {}) {
  const id = ++nextId
  // 同一条提示连续触发时只保留一条，避免刷屏；带按钮的除外，文案相同也各管各的那次操作
  if (!action && toastState.list.some((t) => t.text === text)) return
  toastState.list.push({ id, type, text, action })
  play(type === 'error' ? 'error' : 'pop')
  setTimeout(() => dismiss(id), duration)
}

/** 点了提示里的按钮：先收起，保证只执行一次 */
export function runToastAction(item: ToastItem) {
  dismiss(item.id)
  item.action?.run()
}

export const toast = {
  success: (text: string, options?: ToastOptions) => push('success', text, options),
  error: (text: string, options?: ToastOptions) => push('error', text, options),
}
