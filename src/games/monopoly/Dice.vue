<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ values: [number, number] | null; rolling: boolean; size?: number }>()
/** 3×3 点位，1–6 对应的亮点 */
const PIPS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const faces = ref<[number, number]>([1, 1])
let timer: ReturnType<typeof setInterval> | undefined
watch(() => props.rolling, (on) => {
  clearInterval(timer)
  // 翻滚中的点数只是演出，落定后以真实结果为准
  if (on) timer = setInterval(() => { faces.value = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)] }, 70)
}, { immediate: true })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="dice" :class="{ rolling, blank: !values && !rolling }" :style="{ '--d': `${size ?? 44}px` }" role="img" :aria-label="values && !rolling ? `骰子 ${values[0]} 和 ${values[1]}` : '骰子'">
    <span v-for="i in 2" :key="i" class="die"><i v-for="p in 9" :key="p" :class="{ pip: PIPS[(rolling ? faces : values ?? [1, 1])[i - 1]!]!.includes(p - 1) }" /></span>
  </div>
</template>

<style scoped>
.dice { display: flex; gap: calc(var(--d) * .24); }
.die { display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); width: var(--d); height: var(--d); padding: calc(var(--d) * .13); border-radius: calc(var(--d) * .22); background: linear-gradient(150deg, #fff, #e9e5da); box-shadow: inset 0 -2px 3px #0002, 0 3px 7px #0004; }
.die i { margin: 9%; border-radius: 50%; }
.die .pip { background: radial-gradient(circle at 35% 30%, #56585f, #17181b); }
.blank { opacity: .45; }
.rolling .die { animation: tumble .32s linear infinite; }
.rolling .die:nth-child(2) { animation-direction: reverse; animation-duration: .27s; }
@keyframes tumble { 0% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-26%) rotate(180deg); } 100% { transform: translateY(0) rotate(360deg); } }
</style>
