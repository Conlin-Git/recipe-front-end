/** 确认离开以后真的换页。没走成（要先登录、页面没下载下来）就叫 undo；不拿时间猜：目标页面下载得慢，不等于没走成。 */
import type { Router } from 'vue-router'
import { letPass } from '../router/back'

/** back：退几步历史，0 就是去 to */
export function depart(router: Router, to: string, back: number, undo: () => void) {
  if (!back) { router.push(to).then((failure) => { if (failure) undo() }, undo); return }
  let begun = false
  const end = () => { clearTimeout(idle); letPass(false); offs.forEach((off) => off()) }
  const offs = [
    router.beforeEach(() => { begun = true }),
    router.afterEach((_to, _from, failure) => { end(); if (failure) undo() }),
    router.onError(() => { end(); undo() }),
  ]
  // 历史里已经退无可退时，浏览器什么都不会做
  const idle = setTimeout(() => { if (!begun) { end(); undo() } }, 800)
  letPass(true)
  router.go(back)
}
