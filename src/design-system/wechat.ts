/** 微信内置浏览器的专项适配。其他浏览器里 inWeChat 为 false，这里的函数什么也不做。 */
import { shallowRef } from 'vue'

export const inWeChat = typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent)

/** 微信的桥就绪时执行，这时的回调和用户点按一样允许启动音频。页面打开得慢时可能早就就绪了 */
export function onWeChatReady(run: () => void) {
  if (!inWeChat) return
  if ('WeixinJSBridge' in window) run()
  else document.addEventListener('WeixinJSBridgeReady', run, { once: true })
}

export function installWeChat() {
  if (!inWeChat) return
  // 键盘收起后，iPhone 微信有时不把页面放回来，底下留一截空白
  document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input, textarea')) scrollTo(0, 0) }, 60))
}

/** 给 <img> 用的图片地址。微信里长按存不了 blob: 开头的图，换成 data:；用完照常 revokeObjectURL 即可 */
export function imageUrl(blob: Blob): Promise<string> {
  if (!inWeChat) return Promise.resolve(URL.createObjectURL(blob))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('图片生成失败，请重试'))
    reader.readAsDataURL(blob)
  })
}

/** 微信里等着长按保存的图，由外壳显示 */
export const heldPicture = shallowRef<{ src: string; name: string } | null>(null)
/** 微信不理会网页发起的下载：把图摊开给人长按保存，返回 true；其他浏览器返回 false，照常下载 */
export async function holdToSave(blob: Blob, name: string): Promise<boolean> {
  if (!inWeChat) return false
  heldPicture.value = { src: await imageUrl(blob), name }
  return true
}

/**
 * 输入法弹起时，把底部的输入区贴到键盘上沿，返回停用函数。
 *
 * iPhone 的键盘只盖住可视区域，页面高度不变，系统靠把整页往上推来露出输入框，看起来就是整页一抖、顶栏被推走。
 * 这里只垫高输入区，再让页面回到原位。安卓微信会直接缩短页面，量出来不差，就什么都不垫。
 */
export function liftAboveKeyboard(foot: HTMLElement, moved: () => void): () => void {
  const view = window.visualViewport
  if (!inWeChat || !view) return () => {}
  let frame = 0, lifted = 0
  const place = () => {
    const typing = foot.contains(document.activeElement) && document.activeElement!.matches('input, textarea')
    // 垫高之前输入区底边所在的位置，减去键盘上沿
    const gap = foot.getBoundingClientRect().bottom + lifted - (view.offsetTop + view.height)
    const next = typing && gap > 1 ? Math.round(gap) : 0
    if (next !== lifted) {
      lifted = next
      foot.style.marginBottom = next ? `${next}px` : ''
      moved()
    }
    if (typing && view.offsetTop > 0) scrollTo(0, 0)
  }
  const ask = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place) }
  view.addEventListener('resize', ask)
  view.addEventListener('scroll', ask)
  foot.addEventListener('focusin', ask)
  foot.addEventListener('focusout', ask)
  return () => {
    cancelAnimationFrame(frame)
    view.removeEventListener('resize', ask)
    view.removeEventListener('scroll', ask)
    foot.removeEventListener('focusin', ask)
    foot.removeEventListener('focusout', ask)
  }
}
