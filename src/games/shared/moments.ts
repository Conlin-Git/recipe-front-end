/** 对局里两种「时刻」：赢下那一刻，和等别人走棋的空当。各游戏的桌景、棋盘上的小动静都用这两个判断，不各写一套。 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from 'vue'
import { ambient } from '../../design-system/lively'
import { covered } from '../../design-system/rest'
import type { GameSession } from '../core/types'

/**
 * 赢下那一刻变成 true，直到换下一局。只在对局当场结束时给：刷新回来看结果、复盘、观战、安静档都没有。
 * 结算弹窗在 outro（默认 900 毫秒）之后弹出，演出要在那之前放完，动画写 forwards 停在最后一帧。
 */
export function useWin(session: () => GameSession): Ref<boolean> {
  const won = ref(false)
  watch(() => session().result, (result, old) => {
    if (!result) { won.value = false; return }
    const { mode, mySeat, players } = session()
    if (old || mode === 'replay' || !ambient() || result.winners.length === players.length) return
    won.value = mode === 'online' ? mySeat !== null && result.winners.includes(mySeat) : result.winners.some((seat) => players[seat]?.kind === 'human')
  })
  return won
}

/**
 * 活棋盘：正等着别人走的时候才是 true。轮到自己、对局结束、复盘、有弹窗、切到后台、安静档都立刻变 false。
 * 同一屏最多让两处动，动的只用 transform 和 opacity。
 */
export function useAlive(session: () => GameSession): ComputedRef<boolean> {
  const hidden = ref(document.hidden), look = () => { hidden.value = document.hidden }
  onMounted(() => document.addEventListener('visibilitychange', look))
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', look))
  return computed(() => { const s = session(); return s.mode !== 'replay' && !s.isMyTurn && !s.result && !hidden.value && !covered.value && ambient() })
}
