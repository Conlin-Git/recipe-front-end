<script setup lang="ts">
/** 倒计时条：剩余时间来自状态里的截止时刻，重连、悔棋后也对得上。 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{ until: number; total: number; now: () => number; label: string }>()
const time = ref(props.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { time.value = props.now() }, 100) })
onBeforeUnmount(() => clearInterval(timer))
const left = computed(() => Math.max(0, Math.min(props.total, props.until - time.value)))
</script>

<template>
  <div class="count-bar" :class="{ hurry: left < total * 0.34 }" role="timer" :aria-label="label">
    <span class="track"><i :style="{ transform: `scaleX(${left / total})` }" /></span>
    <b class="num">{{ (left / 1000).toFixed(1) }} 秒</b>
  </div>
</template>

<style scoped>
.count-bar { --bar: var(--brass); display: flex; align-items: center; gap: 10px; width: 100%; }
.track { flex: 1; height: 10px; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 6px; background: var(--surface-3); }
.track i { display: block; height: 100%; border-radius: inherit; background: var(--bar); transform-origin: 0 50%; transition: transform .1s linear, background-color .2s; }
.count-bar b { flex: none; min-width: 46px; color: var(--text-h); font-size: 13px; font-weight: 700; text-align: right; white-space: nowrap; }
.hurry { --bar: var(--danger); }
</style>
