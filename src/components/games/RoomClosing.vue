<script setup lang="ts">
/** 房间快要自动关闭时，最后一分钟在顶部提醒一声。时间由服务端给，按房间时钟对齐。 */
import { Hourglass } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { RoomConnection } from '../../games/core/connection'

const props = defineProps<{ conn: RoomConnection }>()
const WARN_MS = 60_000
const left = ref(Infinity)
const finished = computed(() => props.conn.room.info?.status === 'finished')
let timer: ReturnType<typeof setTimeout> | undefined
function tick() {
  clearTimeout(timer)
  const at = props.conn.room.info?.closesAt
  left.value = at ? at - props.conn.now() : Infinity
  // 离提醒还早就一直睡到那时；进入最后一分钟后对齐整秒
  if (left.value > WARN_MS) { if (at) timer = setTimeout(tick, left.value - WARN_MS) } else if (left.value > 0) timer = setTimeout(tick, left.value % 1000 || 1000)
}
watch(() => props.conn.room.info?.closesAt, tick, { immediate: true })
onBeforeUnmount(() => clearTimeout(timer))
const seconds = computed(() => Math.max(0, Math.ceil(left.value / 1000)))
</script>

<template>
  <Teleport to="body">
    <p v-if="left <= WARN_MS" class="closing" role="status">
      <Hourglass :size="16" /><span>{{ finished ? '没有再来一局，' : '房间已经开了 6 小时，' }}<b class="num">{{ seconds }}</b> 秒后自动关闭</span>
    </p>
  </Teleport>
</template>

<style scoped>
/* 要盖过结算弹窗，但不挡点击 */
.closing { position: fixed; z-index: 1200; top: max(12px, env(safe-area-inset-top)); left: 50%; display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 24px); padding: 9px 18px; border-radius: 99px; background: var(--text-h); color: var(--surface); font-size: 14px; white-space: nowrap; box-shadow: var(--shadow-2); transform: translateX(-50%); pointer-events: none; }
.closing b { display: inline-block; min-width: 2ch; text-align: center; }
</style>
