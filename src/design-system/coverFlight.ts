/**
 * 翻牌入座：开桌页点中的那张封面，飞过去翻个面，变成开局页的封面；回开桌页时再飞回牌堆。
 *
 * 用的是路由里现成的 View Transition，这里只登记「这次是哪张封面在飞」。两边的封面照着它挂 view-transition-name，
 * 跳完就清掉，所以同一时刻最多一个元素有名字（重名时浏览器会放弃整个转场）。
 * 不支持的浏览器、减弱动效、直接打开链接、从搜索进来的都不登记，照旧跳转。
 */
import { shallowRef } from 'vue'
import { landing } from '../router/prefetch'
import { reducedMotion } from './motion'

type Flight = { id: string; name: 'card-out' | 'card-back' }
const flight = shallowRef<Flight | null>(null)
/** 那一局的代码已经下载好：开局页一挂载就能画出封面，这时才值得等它一下 */
let ready = false
let seated = ''
let onSeat: (() => void) | null = null
let timer: ReturnType<typeof setTimeout> | undefined
/** 代码都在手上时，开局页几毫秒就画好；万一没画出来，最多等这么久，画面不会卡住 */
const WAIT_MS = 100
/** 比转场本身长一点，等它放完再摘名字 */
const CLEAR_MS = 900

function begin(next: Flight) {
  clearTimeout(timer)
  ready = false
  seated = ''
  flight.value = 'startViewTransition' in document && !document.hidden && !reducedMotion() ? next : null
  return flight.value
}
/** 从牌堆出发。loaded 是那一局代码的下载；跳转不等它，没下完就当普通跳转 */
export function takeOff(id: string, loaded: Promise<unknown>) {
  const own = begin({ id, name: 'card-out' })
  if (own) loaded.then(() => { if (flight.value === own) ready = true }, () => {})
}
/** 从开局页飞回牌堆；牌堆没停在这张上时没有落点，旧封面跟着页面一起淡出 */
export function flyBack(id: string) { begin({ id, name: 'card-back' }) }
/** 开局页的封面已经画出来了 */
export function seatCover(id: string) { seated = id; onSeat?.() }

/** 绑到封面的 style 上：没有轮到它飞时是空的 */
export const coverStyle = (id: string) => (flight.value?.id === id ? { viewTransitionName: flight.value.name } : undefined)

/** 给路由用：新页面渲染完、拍下新画面之前调用。只有封面确实在飞、代码也到齐了，才会短暂地等开局页画好。 */
export function coverLanding(kind: unknown): Promise<void> | undefined {
  const now = flight.value
  if (!now) return
  timer = setTimeout(() => { flight.value = null }, CLEAR_MS)
  if (now.name !== 'card-out' || now.id !== kind || !ready || seated === kind) return
  return new Promise((resolve) => {
    const done = () => { clearTimeout(cap); onSeat = null; resolve() }
    const cap = setTimeout(done, WAIT_MS)
    onSeat = done
  })
}
landing.wait = coverLanding
