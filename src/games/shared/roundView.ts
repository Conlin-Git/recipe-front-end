import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ambient } from '../../design-system/lively'
import { roundMark } from './roundFeedback'
import { play } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import type { Move, Round } from './round'
import { move } from './round'

export function useRound<S extends Round>(
  props: { session: GameSession<S, Move> },
  sound: Parameters<typeof play>[0],
  resetKey: (state: S) => unknown = (state) => state.step,
) {
  const s = computed(() => props.session.state)
  const me = computed(() => props.session.mySeat ?? -1)
  const mine = computed(
    () => me.value >= 0 && props.session.isMyTurn && !props.session.busy && props.session.mode !== 'replay' && !s.value.end,
  )
  const chosen = ref(-1)
  // 同时行动时，别人先提交不应清除当前目标。
  watch([() => props.session.isMyTurn, () => resetKey(s.value), me], () => {
    chosen.value = -1
  })
  const send = (type: string, at = 0, cards?: number[]) => {
    if (mine.value) props.session.dispatch(cards ? { type, at, cards } : move(type, at))
  }
  const who = (i: number) => (i === me.value ? '你' : (props.session.players[i]?.name ?? '观战'))
  onBeforeUnmount(
    props.session.onEvents((events, state, previous) => {
      if (!events.length || props.session.mode === 'replay' || document.hidden || !previous || state.step !== previous.step + 1) return
      if (ambient() && !state.end && roundMark(state, previous)) play('seal')
      else play(sound)
    }),
  )
  return { s, mine, me, send, chosen, who }
}
