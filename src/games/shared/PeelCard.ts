/** 慢慢搓牌：自己看自己的牌时先盖着，自己掀开。只管这台设备上怎么显示，不发消息，也不改局面。画面在 PeelCard.vue。 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ambient } from '../../design-system/lively'

/** shut 盖着；lift 正在掀走，这时牌面已经算看到了；none 没有牌背 */
export type Peel = 'shut' | 'lift' | 'none'
/** 一直没掀就自己翻开；掀走那一下放多久 */
export const PEEL_MS = 4000, LIFT_MS = 260

/** 桌上还盖着的牌。要「提示一步」时先全掀开：提示会说出牌型，不能赶在自己看牌之前 */
const shut = new Set<() => void>()
export const peelAll = () => { for (const open of [...shut]) open() }

/**
 * allow：现在能不能搓。观战、复盘、托管、对局结束都要给 false，盖着的当场亮出来。
 * 牌落到面前时叫 cover()，按了任何行动按钮叫 open()，牌离手或者要亮牌了叫 drop()。
 * closed 为 true 时，牌型、提示、说明都不能提前说出这张牌。
 */
export function usePeel(allow: () => boolean) {
  const state = ref<Peel>('none')
  let timer: ReturnType<typeof setTimeout> | undefined
  function set(next: Peel, after?: () => void, ms = 0) { clearTimeout(timer); state.value = next; if (after) timer = setTimeout(after, ms) }
  const drop = () => set('none')
  function open() { if (state.value === 'shut') set('lift', drop, LIFT_MS) }
  /** 安静档、减弱动效、页面在后台时不盖，直接亮着 */
  function cover() { if (allow() && ambient() && !document.hidden) set('shut', open, PEEL_MS); else drop() }
  watch(() => allow() && ambient(), (ok) => { if (!ok) drop() }, { flush: 'sync' })
  shut.add(open)
  onBeforeUnmount(() => { clearTimeout(timer); shut.delete(open) })
  return { state, closed: computed(() => state.value === 'shut'), cover, open, drop }
}
