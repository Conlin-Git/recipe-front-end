<script setup lang="ts">
/** 房间快要自动关闭时，最后一分钟在顶部提醒一声。时间由服务端给，按房间时钟对齐。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { RoomConnection } from '../../games/core/connection'

const props = defineProps<{ conn: RoomConnection }>()
const WARN_MS = 60_000
const left = ref(Infinity)
const finished = computed(() => props.conn.room.info?.status === 'finished')
let timer: ReturnType<typeof setTimeout> | undefined
function tick() {
  clearTimeout(timer)
  if (document.hidden) return
  const at = props.conn.room.info?.closesAt
  left.value = at ? at - props.conn.now() : Infinity
  // 离提醒还早就一直睡到那时；进入最后一分钟后对齐整秒
  if (left.value > WARN_MS) { if (at) timer = setTimeout(tick, left.value - WARN_MS) } else if (left.value > 0) timer = setTimeout(tick, left.value % 1000 || 1000)
}
watch(() => props.conn.room.info?.closesAt, tick, { immediate: true })
onMounted(() => document.addEventListener('visibilitychange', tick))
onBeforeUnmount(() => { clearTimeout(timer); document.removeEventListener('visibilitychange', tick) })
const seconds = computed(() => Math.max(0, Math.ceil(left.value / 1000)))
</script>

<template>
  <Teleport to="body">
    <p v-if="left <= WARN_MS" class="closing" role="status">
      <svg viewBox="0 0 20 24" aria-hidden="true"><path d="M3 2h14M3 22h14" stroke="#211b16" stroke-width="2.600" stroke-linecap="round" /><path d="M5 3h10c0 6-4 7-4 9s4 3 4 9H5c0-6 4-7 4-9S5 9 5 3Z" fill="#fffdf7" stroke="#211b16" stroke-width="1.6" /><path d="M7 7h6q-1 2-3 4-2-2-3-4ZM6 20q4-6 8 0Z" fill="#d94a2b" /></svg><span>{{ finished ? '没有再来一局，' : '房间已经开了 6 小时，' }}<b class="num">{{ seconds }}</b> 秒后自动关闭</span>
    </p>
  </Teleport>
</template>

<style scoped>
/* 要盖过结算弹窗，但不挡点击 */
.closing { position: fixed; z-index: 1200; top: max(12px, env(safe-area-inset-top)); left: 50%; display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 24px); padding: 9px 18px; border: 2px solid #211b16; border-radius: 99px; background: #f6c65b; color: #3a2204; font-size: 13.5px; font-weight: 700; white-space: nowrap; box-shadow: 0 3px 0 #a5751f, var(--shadow-float); transform: translateX(-50%); pointer-events: none; }
.closing svg { flex: none; width: 15px; height: 18px; animation: turn 4s var(--ease-spring) infinite; } @keyframes turn { 0%, 80% { transform: none; } 100% { transform: rotate(180deg); } }
.closing b { display: inline-block; min-width: 2ch; text-align: center; }
</style>
