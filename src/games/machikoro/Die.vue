<script setup lang="ts">
/** 3D 骰子：点数来自对局状态，翻滚只是演出。每掷一次 roll 加一，立方体多转几圈后停在 value 那一面。 */
import { computed, ref, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'

const props = defineProps<{ value: number; roll: number; index?: number; faded?: boolean }>()
/** 让某一面朝前需要的旋转 */
const FACE: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] }
const PIPS: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
const box = ref<HTMLElement | null>(null)
const turn = computed(() => { const [x, y] = FACE[props.value] ?? [0, 0]; const k = props.roll * (props.index ? -1 : 1); return `rotateX(${x + k * 720}deg) rotateY(${y + k * 1080}deg)` })
watch(() => props.roll, () => {
  if (reducedMotion()) return
  const side = props.index ? 1 : -1
  box.value?.animate([
    { transform: `translate(${side * 46}px, -20px) rotate(${side * 40}deg)`, easing: 'cubic-bezier(.4,0,.9,.6)' },
    { transform: 'translate(0, 0) rotate(0)', offset: 0.42, easing: 'ease-out' },
    { transform: `translate(${side * -5}px, -16px) rotate(${side * -12}deg)`, offset: 0.62, easing: 'ease-in' },
    { transform: 'translate(0, 0) rotate(0)', offset: 0.8, easing: 'ease-out' },
    { transform: 'translate(0, -4px)', offset: 0.9 },
    { transform: 'none' },
  ], { duration: parseFloat(getComputedStyle(box.value!).getPropertyValue('--spin') || '0.9') * 1000 })
})
</script>

<template>
  <span ref="box" class="die" :class="{ faded }" role="img" :aria-label="`骰子 ${value} 点`">
    <span class="tilt"><span class="cube" :style="{ transform: turn }"><span v-for="f in 6" :key="f" class="face" :class="`f${f}`"><i v-for="i in 9" :key="i" :class="{ dot: PIPS[f]!.includes(i - 1), red: f === 1 || f === 4 }" /></span></span></span>
  </span>
</template>

<style scoped>
.die { --h: calc(var(--d, 46px) / 2); display: inline-block; width: var(--d, 46px); height: var(--d, 46px); perspective: 420px; filter: drop-shadow(0 6px 5px #0004); transition: opacity .3s; }
.faded { opacity: .45; }
.tilt, .cube { display: block; width: 100%; height: 100%; transform-style: preserve-3d; }
.tilt { transform: rotateX(-16deg) rotateY(18deg); }
.cube { position: relative; transition: transform var(--spin, .9s) cubic-bezier(.16, .72, .3, 1); }
.face { position: absolute; inset: 0; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); place-items: center; padding: 13%; border-radius: 17%; background: linear-gradient(135deg, #fffef9, #ece4d2); box-shadow: inset 0 0 0 1.5px #cdbf9f, inset 0 0 10px #b9a77d55; backface-visibility: hidden; }
.f1 { transform: translateZ(var(--h)); }
.f2 { transform: rotateX(90deg) translateZ(var(--h)); }
.f3 { transform: rotateY(90deg) translateZ(var(--h)); }
.f4 { transform: rotateY(-90deg) translateZ(var(--h)); }
.f5 { transform: rotateX(-90deg) translateZ(var(--h)); }
.f6 { transform: rotateY(180deg) translateZ(var(--h)); }
i { width: 78%; height: 78%; border-radius: 50%; }
.dot { background: radial-gradient(circle at 35% 30%, #5a5148, #1f1b17); }
.dot.red { background: radial-gradient(circle at 35% 30%, #f0705c, #b32417); }
.f1 .dot { width: 118%; height: 118%; }
</style>
