<script setup lang="ts">
/**
 * 立体骰子：点数来自对局状态，翻滚只是演出。挂载时 spin 大于 0 就从托盘外翻滚着落进自己那一堆。
 * 尺寸跟随字号（1em），成组飞走时副本才不会变形；每面只用一个元素，点由背景渐变画出，十几颗同时翻滚也流畅。
 */
import { onMounted, ref } from 'vue'
import { reducedMotion } from '../../design-system/motion'
import { PIPS } from './pips'

const props = defineProps<{ value: number; index: number; spin: number }>()
/** 让某一面朝前需要的旋转 */
const FACE: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] }
const [x, y] = FACE[props.value] ?? [0, 0]
const rest = `rotateX(${x}deg) rotateY(${y}deg)`
const dots = (face: number) => PIPS[face]!.map((i) => `radial-gradient(circle at ${22 + (i % 3) * 28}% ${22 + Math.floor(i / 3) * 28}%, var(--pip) 0 .088em, transparent .1em)`).join(',')
const box = ref<HTMLElement | null>(null)
const cube = ref<HTMLElement | null>(null)
onMounted(() => {
  if (!props.spin || document.hidden || reducedMotion()) return
  // 落点固定，起点、圈数和弹跳按序号错开，看起来是一把撒出去的
  const side = props.index % 2 ? 1 : -1, lane = (props.index * 5) % 7, turns = 2 + (props.index % 2)
  const duration = props.spin * (0.78 + lane * 0.035)
  cube.value?.animate([
    { transform: `rotateX(${x - 360 * turns}deg) rotateY(${y + side * 360 * (turns - 1)}deg)` },
    { transform: rest },
  ], { duration, easing: 'cubic-bezier(.18,.7,.32,1)', fill: 'backwards' })
  box.value?.animate([
    { transform: `translate(${side * (2 + lane * 0.5)}em, ${-3.2 - (lane % 3)}em) rotate(${side * 80}deg)`, opacity: 0, easing: 'cubic-bezier(.4,0,.9,.6)' },
    { opacity: 1, offset: 0.12 },
    { transform: `translate(${side * 0.35}em, 0) rotate(${side * -8}deg)`, offset: 0.45, easing: 'ease-out' },
    { transform: `translate(${side * 0.12}em, ${-0.7 - lane * 0.06}em) rotate(${side * 10}deg)`, offset: 0.65, easing: 'ease-in' },
    { transform: 'translate(0, 0)', offset: 0.84, easing: 'ease-out' },
    { transform: 'translate(0, -.12em)', offset: 0.92 },
    { transform: 'none', opacity: 1 },
  ], { duration, fill: 'backwards' })
})
</script>

<template>
  <span ref="box" class="tumble"><span class="lean"><span ref="cube" class="cube" :style="{ transform: rest }"><i v-for="f in 6" :key="f" :class="`s${f}`" :style="{ backgroundImage: dots(f) }" /></span></span></span>
</template>

<style scoped>
.tumble { display: inline-block; flex: none; width: 1em; height: 1em; perspective: 9em; filter: drop-shadow(0 .12em .09em #0006); }
.lean, .cube { display: block; width: 100%; height: 100%; transform-style: preserve-3d; }
.lean { transform: rotateX(-13deg) rotateY(14deg); }
.cube { position: relative; }
i { position: absolute; inset: 0; border-radius: .2em; background-color: var(--fill); box-shadow: inset 0 0 0 .045em var(--edge), inset 0 .1em .16em #ffffff59, inset 0 -.1em .2em #0003; backface-visibility: hidden; }
.s1 { transform: translateZ(.5em); }
.s2 { transform: rotateX(90deg) translateZ(.5em); }
.s3 { transform: rotateY(90deg) translateZ(.5em); }
.s4 { transform: rotateY(-90deg) translateZ(.5em); }
.s5 { transform: rotateX(-90deg) translateZ(.5em); }
.s6 { transform: rotateY(180deg) translateZ(.5em); }
</style>
