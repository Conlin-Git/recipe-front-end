<script setup lang="ts">
/** 桌铃只占顶部一小条，对局中不出声、不震动。 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { tableBell } from '../../composables/useDinnerBell'
import { play, vibrate } from '../../design-system/sound'
import type { RoomConnection } from '../../games/core/connection'
import HandIcon from '../ui/HandIcon.vue'

const props = defineProps<{ conn: RoomConnection }>()
const caller = ref(''), sender = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
function clear() {
  clearTimeout(timer)
  caller.value = sender.value = ''
}
watch([() => props.conn, tableBell], ([conn, bell], _, cleanup) => {
  if (!bell) return
  const off = conn.onRelay('bell', (_data, from, name) => {
    if (document.hidden || tableBell.value !== bell || !bell.receive(from, performance.now())) return
    sender.value = from
    caller.value = String(name || '有人').slice(0, 12)
    if (conn.room.info?.status !== 'playing') {
      play('bell')
      vibrate([20, 50, 20])
    }
    clearTimeout(timer)
    timer = setTimeout(clear, 2000)
  })
  cleanup(() => { off(); clear() })
}, { immediate: true })
watch(() => tableBell.value?.accepts(sender.value), (visible) => { if (!visible) clear() }, { flush: 'sync' })
document.addEventListener('visibilitychange', clear)
onBeforeUnmount(() => document.removeEventListener('visibilitychange', clear))
</script>

<template>
  <Teleport to="body"><p v-if="caller" class="bell-pulse" role="status"><HandIcon name="bell" :size="18" /><b>{{ caller }}</b>摇了摇铃</p></Teleport>
</template>

<style scoped>
.bell-pulse { position: fixed; z-index: 1190; top: calc(env(safe-area-inset-top, 0px) + 10px); left: 50%; display: flex; align-items: center; gap: 5px; max-width: calc(100vw - 32px); margin: 0; padding: 8px 14px; border: 1.5px solid var(--brass); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 14px; font-weight: 700; white-space: nowrap; box-shadow: 0 2px 0 var(--brass-dark), var(--shadow-float); transform: translateX(-50%); pointer-events: none; }
b { overflow: hidden; max-width: 8em; color: var(--amber); text-overflow: ellipsis; }
</style>
