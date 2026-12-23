/**
 * 头像坐标：v-anchor="成员编号" 登记，互动动效据此知道从哪儿飞到哪儿。
 * 同一个人可能同时出现在玩家条和棋盘里，v-anchor.main 的优先；收起、滚出屏幕的不算。
 */
import type { Directive } from 'vue'

const anchors = new Map<string, Map<HTMLElement, boolean>>()
const ids = new WeakMap<HTMLElement, string>()
function add(el: HTMLElement, id: unknown, main: boolean) {
  if (typeof id !== 'string' || !id) return
  if (!anchors.has(id)) anchors.set(id, new Map())
  anchors.get(id)!.set(el, main)
  ids.set(el, id)
}
function remove(el: HTMLElement) {
  const id = ids.get(el), group = id ? anchors.get(id) : undefined
  group?.delete(el)
  if (id && !group?.size) anchors.delete(id)
  ids.delete(el)
}
export const vAnchor: Directive<HTMLElement, string | null | undefined, 'main'> = {
  mounted: (el, { value, modifiers }) => add(el, value, !!modifiers.main),
  updated: (el, { value, oldValue, modifiers }) => { if (value !== oldValue) { remove(el); add(el, value, !!modifiers.main) } },
  unmounted: remove,
}
/** 眼下看得见的那个头像 */
export function anchorOf(id: string | null): HTMLElement | null {
  let best: HTMLElement | null = null, score = 0
  for (const [el, main] of anchors.get(id ?? '') ?? []) {
    const r = el.getBoundingClientRect()
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)
    // 至少露出一半才算看得见
    if (w <= 0 || h <= 0 || w * h < r.width * r.height * 0.5) continue
    const value = (main ? 1e9 : 0) + w * h
    if (value > score) { best = el; score = value }
  }
  return best
}
