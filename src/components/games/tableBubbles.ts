import type { ObjectDirective } from 'vue'
import { anchorOf } from '../../games/social/anchor'

import { tableBubbleBox, tableKeep, type Rect } from './tableBubbleBox'
export { tableBubbleBox } from './tableBubbleBox'

// 聊天、牌友、快捷语音和表情共用一组观察器。有气泡才监听，最后一条消失立即释放。
function watchStage(stage: HTMLElement) {
  const notes = new Map<HTMLElement, string | null>()
  let frame = 0
  const layout = () => {
    cancelAnimationFrame(frame)
    frame = 0
    const area = stage.getBoundingClientRect()
    const keep: Rect[] = [...stage.querySelectorAll(tableKeep)]
      .map(node => node.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0)
    // 新消息优先。极窄屏无空位时收起气泡，原消息仍可在聊天里查看。
    const positions = [...notes].reverse().map(([el, from]) => {
      const pos = tableBubbleBox(area, { width: el.offsetWidth, height: el.offsetHeight }, anchorOf(from)?.getBoundingClientRect(), keep)
      if (pos) keep.push(pos)
      return { el, pos }
    })
    for (const { el, pos } of positions) {
      el.style.visibility = pos ? '' : 'hidden'
      if (pos) Object.assign(el.style, { left: `${pos.left}px`, top: `${pos.top}px`, right: 'auto', translate: 'none' })
    }
  }
  const queue = () => { if (!frame) frame = requestAnimationFrame(layout) }
  const size = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(queue)
  const changes = new MutationObserver(queue)
  changes.observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-table-keep'] })
  size?.observe(stage)
  window.addEventListener('resize', queue)
  stage.addEventListener('scroll', queue, true)
  return {
    add(el: HTMLElement, from: string | null) {
      const fresh = !notes.has(el)
      notes.set(el, from)
      if (!fresh) return queue()
      el.style.width = 'max-content'
      size?.observe(el)
      layout()
    },
    remove(el: HTMLElement) {
      notes.delete(el)
      size?.unobserve(el)
      if (notes.size) return queue()
      cancelAnimationFrame(frame)
      changes.disconnect()
      size?.disconnect()
      window.removeEventListener('resize', queue)
      stage.removeEventListener('scroll', queue, true)
      tables.delete(stage)
    },
  }
}

const tables = new WeakMap<HTMLElement, ReturnType<typeof watchStage>>()
const owners = new WeakMap<HTMLElement, ReturnType<typeof watchStage>>()
export const vTableBubble: ObjectDirective<HTMLElement, string | null> = {
  mounted(el, { value }) {
    const stage = document.querySelector<HTMLElement>('[data-table-stage]')
    if (!stage) return
    const table = tables.get(stage) ?? watchStage(stage)
    tables.set(stage, table)
    owners.set(el, table)
    table.add(el, value)
  },
  updated(el, { value }) { owners.get(el)?.add(el, value) },
  unmounted(el) {
    owners.get(el)?.remove(el)
    owners.delete(el)
  },
}
