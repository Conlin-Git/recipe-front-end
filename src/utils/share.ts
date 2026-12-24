/** 全站的复制与分享：文案、链接，以及「浏览器不让复制时怎么办」都收在这里。 */
import type { RoomInfo } from '../games/core/connection'

/** 复制一段文字，成功返回 true。必须在点击里直接调用，浏览器才放行 */
export async function copyText(text: string): Promise<boolean> {
  const write = navigator.clipboard?.writeText?.bind(navigator.clipboard)
  if (write) {
    // 有些安卓 WebView 既不成功也不报错，等一秒还没动静就换老办法
    const done = await Promise.race([write(text).then(() => true, () => false), new Promise<boolean>((r) => setTimeout(() => r(false), 1000))])
    if (done) return true
  }
  return legacyCopy(text)
}

/** 老办法：选中一个看不见的文本框再执行复制。微信和旧版 WebView 里剪贴板接口常被禁用，只有这条路走得通 */
function legacyCopy(text: string): boolean {
  const before = document.activeElement as HTMLElement | null
  const selection = getSelection()
  const kept = selection?.rangeCount ? selection.getRangeAt(0) : null
  const box = document.createElement('textarea')
  box.value = text
  // 只读：iPhone 上选得中、又不弹键盘。固定在左上角、字号 16px：页面不滚动也不放大
  box.readOnly = true
  box.setAttribute('aria-hidden', 'true')
  box.tabIndex = -1
  Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '1px', height: '1px', padding: '0', border: '0', opacity: '0', fontSize: '16px', pointerEvents: 'none' })
  document.body.append(box)
  try {
    box.focus({ preventScroll: true })
    box.select()
    box.setSelectionRange(0, text.length) // iOS 不认 select()
    return document.execCommand('copy')
  } catch { return false } finally {
    box.remove()
    // 焦点和原来选中的文字都放回去
    if (before && before !== document.body) before.focus?.({ preventScroll: true })
    if (kept && selection) { selection.removeAllRanges(); selection.addRange(kept) }
  }
}

/** 手机上打开系统的分享面板。返回 false 表示这台设备不适合或者打不开，该改用复制；用户自己取消不算 */
export async function sharePanel(data: ShareData): Promise<boolean> {
  if (!navigator.share || !matchMedia('(pointer: coarse)').matches) return false
  try { await navigator.share(data); return true } catch (e) { return (e as Error)?.name === 'AbortError' }
}

// ---------------- 开桌邀请 ----------------

export interface Invite { kind: string; game: string; tagline: string; host: string; seats: number; code: string; locked: boolean }
/** 从房间里取出邀请要用的几样。房间密码不在这里，文案和海报也就不可能带出去 */
export function inviteOf(room: Pick<RoomInfo, 'code' | 'host' | 'seats' | 'spectators' | 'hasPassword'>, meta: { id: string; name: string; tagline: string }): Invite {
  const host = [...room.seats, ...room.spectators].find((p) => p.id === room.host)?.name
  return { kind: meta.id, game: meta.name, tagline: meta.tagline, host: host || '朋友', seats: room.seats.length, code: room.code, locked: room.hasPassword }
}
export const inviteLink = ({ kind, code }: Pick<Invite, 'kind' | 'code'>) => `${location.origin}/games/${kind}?room=${code}`
/** 不带链接的那几行，系统分享面板会自己把链接接在后面。写座位数，不写来了几个：消息发出去人数就不准了 */
export const inviteLines = (i: Invite) => [
  `🪵【方桌开桌】${i.host} 邀你来玩《${i.game}》`,
  `🪑 ${i.seats} 人桌 · 房间码：${i.code}`,
  ...(i.locked ? ['🔑 房间有密码，进来前找房主要'] : []),
  '👇 点链接直接入座，不用下载：',
].join('\n')
export const inviteText = (i: Invite) => `${inviteLines(i)}\n${inviteLink(i)}`

// ---------------- 菜谱 ----------------

export const recipeLink = (id: number) => `${location.origin}/recipe/${id}`
export const recipeLines = (title: string) => `🍳【方桌厨房】今晚试试「${title}」？\n做法与配料都整理好了，点开直接看：`
export const recipeText = (recipe: { id: number; title: string }) => `${recipeLines(recipe.title)}\n${recipeLink(recipe.id)}`
