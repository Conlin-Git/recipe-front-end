/** 对局的三种摆法：bar 一条桌沿（手机竖屏、平板），rail 左侧竖条（手机横屏，上方不占高度），side 右侧栏（电脑）。 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { anchorOf } from '../../games/social/anchor'
import { isRecord, readBox, writeBox } from '../../utils/localBox'

export type TableForm = 'bar' | 'rail' | 'side'
// 仅这批棋盘把侧边和底部安全区交给外壳。其它游戏仍沿用各自的留白。
const fitted = new Set(['lasvegas', 'guandan', 'mahjong', 'doudizhu', 'tidebag', 'relay', 'lanterns', 'werewolf', 'ridge', 'tinfort', 'valley', 'burrow', 'nightfair'])
export const fitsTable = (kind: string) => fitted.has(kind)

function useMedia(query: string) {
  const media = matchMedia(query), matches = ref(media.matches)
  const update = () => { matches.value = media.matches }
  media.addEventListener('change', update)
  onBeforeUnmount(() => media.removeEventListener('change', update))
  return matches
}
export function useTableForm() {
  const wide = useMedia('(min-width: 1080px)')
  const portrait = useMedia('(orientation: portrait)')
  const low = useMedia('(max-height: 500px) and (orientation: landscape)')
  return computed<TableForm>(() => low.value ? 'rail' : wide.value && !portrait.value ? 'side' : 'bar')
}

/** 展开的名册宽 300px，给主舞台至少留 960px。窄窗口不改写玩家的折叠偏好。 */
export function useRosterSpace() {
  const narrow = useMedia('(max-width: 1259px), (max-height: 533px)')
  return computed(() => !narrow.value)
}

/** 收薄：手机上的桌沿收成一条细边，电脑上的侧栏收成窄条。只有自己点了才会收，两边分开记在本机 */
const KEY = 'fz_slim'
export const slim = reactive(readBox(KEY, (v) => ({ edge: isRecord(v) && v.edge === true, side: isRecord(v) && v.side === true })))
watch(slim, (now) => writeBox(KEY, now))

/** 从某个人的头像旁边冒出来的小气泡放哪儿：桌沿在上面就往下冒，竖条在两侧就往里冒。看不见那个人时返回 null */
export function bubbleSpot(id: string | null, form: TableForm): Record<string, string> | null {
  const r = anchorOf(id)?.getBoundingClientRect()
  if (!r) return null
  // 气泡最宽 240，两头都收在屏幕里
  if (form === 'bar') return { left: `${Math.min(innerWidth - 130, Math.max(130, r.left + r.width / 2))}px`, top: `${r.bottom + 9}px`, translate: '-50% 0' }
  const top = `${Math.min(innerHeight - 30, Math.max(30, r.top + r.height / 2))}px`
  return r.left > innerWidth / 2 ? { right: `${innerWidth - r.left + 10}px`, top, translate: '0 -50%' } : { left: `${r.right + 10}px`, top, translate: '0 -50%' }
}
