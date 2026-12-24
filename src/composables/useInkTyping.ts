/**
 * 写字的手感：每落一个字，铅笔在宣纸上沙的一声；写得越快音越高一点。
 * 中文输入法选字过程中不响，选定了才响一声。落墨时文字先微微晕开，再吃进纸里。
 */
import { reducedMotion } from '../design-system/motion'
import { play } from '../design-system/sound'

export function useInkTyping() {
  let last = -Infinity, length = 0, picking = false
  const lengthOf = (e: Event) => (e.target as HTMLInputElement | null)?.value?.length ?? 0
  /** 是不是落了字。浏览器会说这次是插入还是删除；旧的不说，就比长短 */
  function wrote(e: Event) {
    const was = length, kind = (e as InputEvent).inputType
    length = lengthOf(e)
    return kind ? kind.startsWith('insert') : length > was
  }
  function mark(typed: boolean) {
    const now = performance.now(), gap = now - last
    // 删字不出声；按住不放连着出字时别响成一片
    if (!typed || gap < 38) return
    last = now
    play('pencil', gap < 130 ? 1.18 : gap < 320 ? 1.04 : 0.92)
  }
  return {
    focusin: (e: Event) => { length = lengthOf(e) },
    compositionstart: () => { picking = true },
    // 有的浏览器选定后还会补一次 input，紧挨着来的，不会响第二声。中途取消、一个字没选不响
    compositionend: (e: Event) => { picking = false; length = lengthOf(e); mark(!!(e as CompositionEvent).data) },
    input: (e: Event) => { const typed = wrote(e); if (!picking && !(e as InputEvent).isComposing) mark(typed) },
  }
}

/** 墨水刚落纸：微微晕开，随即吃进去 */
export function inkIn(el: Element | null | undefined) {
  if (!el || document.hidden || reducedMotion()) return
  el.animate?.([{ textShadow: '0 0 5px currentColor', transform: 'scale(1.015)', opacity: 0.72 }, { textShadow: '0 0 0 transparent', transform: 'scale(1)', opacity: 1 }], { duration: 180, easing: 'ease-out' })
}
