<script setup lang="ts">
/**
 * 增减飘字：挂在 position: relative 的锚点里，从上方浮起再淡出，增加是翡翠绿，减少是玫瑰红。
 * value：盯着一个数，变化时飘出差值；换了统计对象时由外层加 key。
 * items：由演出队列逐笔给出，何时出现、何时移除由外层决定，保留时间不要短于动画的 1.05 秒。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'

interface Delta { id: number; amount: number }
const props = defineProps<{ value?: number; items?: Delta[] }>()
const own = ref<Delta[]>([])
const list = computed(() => props.items ?? own.value)
const timers = new Set<ReturnType<typeof setTimeout>>()
let serial = 0

watch(() => props.value, (to, from) => {
  if (to === undefined || from === undefined || document.hidden || reducedMotion()) return
  const id = ++serial
  own.value = [...own.value, { id, amount: to - from }]
  const timer = setTimeout(() => { timers.delete(timer); own.value = own.value.filter((d) => d.id !== id) }, 1100)
  timers.add(timer)
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template><span class="deltas" aria-hidden="true"><i v-for="d in list" :key="d.id" :class="{ minus: d.amount < 0 }">{{ d.amount > 0 ? '+' : '-' }}{{ Math.abs(d.amount) }}</i></span></template>

<style scoped>
.deltas { position: absolute; z-index: 5; left: 50%; top: 0; pointer-events: none; }
i {
  position: absolute; left: 0; bottom: 0; translate: -50% 0; color: var(--emerald); font-size: 15px; font-style: normal; font-variant-numeric: tabular-nums; font-weight: 800; line-height: 20px; white-space: nowrap;
  /* 压在卡面或文字上也读得清：用底色描一圈，明暗主题自动切换 */
  text-shadow: 0 0 3px var(--surface), 0 0 3px var(--surface), 0 0 6px var(--surface); animation: float-delta 1.05s var(--ease-out) both;
}
.minus { color: var(--rose); }
/* 先弹出停住让人看清，最后一段才上浮淡出：停留时只离锚点 8px，贴边的容器也不会裁掉 */
@keyframes float-delta { 0% { opacity: 0; transform: translateY(12px) scale(.85); } 20% { opacity: 1; transform: translateY(0) scale(1.08); } 65% { opacity: 1; transform: translateY(-8px) scale(1); } 100% { opacity: 0; transform: translateY(-28px) scale(.96); } }
</style>
