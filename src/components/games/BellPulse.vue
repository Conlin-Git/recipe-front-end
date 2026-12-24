<script setup lang="ts">
/** 联机房间里有人摇铃：全桌飘过一条「快来开桌啦」，并响一声铜铃。 */
import { onBeforeUnmount, ref } from 'vue'
import { bellRipple } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import type { RoomConnection } from '../../games/core/connection'
import HandIcon from '../ui/HandIcon.vue'

const props = defineProps<{ conn: RoomConnection }>()
const caller = ref('')
let last = -Infinity
let timer: ReturnType<typeof setTimeout> | undefined
const off = props.conn.onRelay('bell', (_data, _from, name) => {
  const now = performance.now()
  // 对方可能连着摇，两秒内只响一次
  if (now - last < 2000) return
  last = now
  caller.value = String(name || '有人').slice(0, 12)
  play('bell')
  vibrate([20, 50, 20])
  bellRipple({ x: innerWidth / 2, y: innerHeight * 0.24 })
  clearTimeout(timer)
  timer = setTimeout(() => { caller.value = '' }, 3600)
})
onBeforeUnmount(() => { off(); clearTimeout(timer) })
</script>

<template>
  <Teleport to="body"><Transition name="bell"><p v-if="caller" class="bell-pulse" role="status"><HandIcon name="bell" :size="22" /><b>{{ caller }}</b>摇响了饭铃：快来开桌啦！</p></Transition></Teleport>
</template>

<style scoped>
.bell-pulse { position: fixed; z-index: 1190; top: 22%; left: 50%; display: flex; align-items: center; gap: 6px; max-width: calc(100vw - 32px); padding: 11px 20px; border: 2px solid var(--brass); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 15px; font-weight: 700; white-space: nowrap; box-shadow: 0 3px 0 var(--brass-dark), var(--shadow-float); transform: translateX(-50%); pointer-events: none; }
.hand-icon { transform-origin: top center; animation: ring .5s ease-in-out 4; } b { overflow: hidden; max-width: 8em; color: var(--amber); text-overflow: ellipsis; } @keyframes ring { 25% { transform: rotate(-20deg); } 75% { transform: rotate(20deg); } }
.bell-enter-active { transition: transform .5s var(--ease-spring), opacity .2s; } .bell-leave-active { transition: transform .4s ease-in, opacity .4s; } .bell-enter-from { opacity: 0; transform: translate(60vw, 0); } .bell-leave-to { opacity: 0; transform: translate(-90vw, 0); }
</style>
