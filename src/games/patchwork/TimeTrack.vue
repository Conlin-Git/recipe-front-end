<script setup lang="ts">
/**
 * 时间轨：一条绕起来的暖木轨。桌面绕成螺旋，窄屏逐行折返。
 * 纽扣、皮补丁和标记是叠在上面的独立元素，飞行动效从它们身上取图；.idle 只在轨道里隐身，飞出去的副本会显形。
 */
import { computed } from 'vue'
import type { Seat } from '../core/types'
import { END, INCOME_AT, LEATHER, LEATHER_AT } from './data'
import { TOKENS } from './fabrics'
import { U } from './outline'
import PatchArt from './PatchArt.vue'
import { snake, spiral } from './track'

const props = defineProps<{ at: number[]; top: Seat; leathers: number[]; names: string[]; roomy: boolean; /** 格子够大时才写格号，字太小不如不写 */ numbered?: boolean; /** 预告：这位玩家会走到哪 */ plan?: { seat: Seat; to: number; alt?: number } | null }>()
const cols = computed(() => (props.roomy ? 9 : 18))
const rows = computed(() => (END + 1) / cols.value)
const cells = computed(() => (props.roomy ? spiral(cols.value, rows.value) : snake(cols.value)))
const x = (i: number) => (cells.value[i]![1] + 0.5) * U
const y = (i: number) => (cells.value[i]![0] + 0.5) * U
const line = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => `${k ? 'L' : 'M'}${x(from + k)} ${y(from + k)}`).join('')
/** 相邻两格之间的刻度线，与走向垂直 */
const ticks = computed(() => Array.from({ length: END }, (_, i) => {
  const mx = (x(i) + x(i + 1)) / 2, my = (y(i) + y(i + 1)) / 2, flat = y(i) === y(i + 1)
  return flat ? `M${mx} ${my - 7}V${my + 7}` : `M${mx - 7} ${my}H${mx + 7}`
}).join(''))
const place = (i: number) => ({ left: `${((cells.value[i]![1] + 0.5) / cols.value) * 100}%`, top: `${((cells.value[i]![0] + 0.5) / rows.value) * 100}%` })
const same = computed(() => props.at[0] === props.at[1])
const route = computed(() => (props.plan && props.plan.to > props.at[props.plan.seat]! ? line(props.at[props.plan.seat]!, props.plan.to) : ''))
</script>

<template>
  <div class="track" :class="{ roomy }" :style="{ '--cols': cols, aspectRatio: `${cols} / ${rows}` }" role="img" :aria-label="`时间轨，共 ${END} 格。${names[0]}在第 ${at[0]} 格，${names[1]}在第 ${at[1]} 格`">
    <svg class="tape" :viewBox="`0 0 ${cols * U} ${rows * U}`" aria-hidden="true">
      <path :d="line(0, END)" class="ink" /><path :d="line(0, END)" class="edge" /><path :d="line(0, END)" class="face" /><path :d="line(0, END)" class="grain" />
      <path v-if="route" :d="route" class="route" />
      <circle v-if="plan?.alt !== undefined" :cx="x(plan.alt)" :cy="y(plan.alt)" r="8" fill="none" stroke="var(--accent)" stroke-dasharray="3 2" stroke-width="2" />
      <path :d="ticks" class="ticks" />
      <template v-if="numbered"><text v-for="i in END" v-show="i !== END && !INCOME_AT.includes(i) && !leathers.includes(i)" :key="i" :x="x(i)" :y="y(i) + 2" class="no">{{ i }}</text></template>
    </svg>
    <span v-for="i in INCOME_AT" :key="`c${i}`" class="mark" :style="place(i)" :data-tip="`收入点 · 第 ${i} 格|走过或停在这里，被子上有几颗纽扣就领几枚${i === END ? '。这里也是终点' : ''}`"><svg class="coin" viewBox="0 0 20 20" :data-income="i"><use href="#pw-coin" /></svg></span>
    <span v-for="i in LEATHER_AT" :key="`l${i}`" class="mark" :class="{ taken: !leathers.includes(i) }" :style="place(i)" :data-tip="leathers.includes(i) ? `皮补丁 · 第 ${i} 格|第一个走过或停在这里的人拿走，马上补一个空格` : `第 ${i} 格|这块皮补丁已经被拿走`"><PatchArt v-if="leathers.includes(i)" :id="LEATHER" class="hide" :data-leather="i" /></span>
    <span v-if="plan && route" class="token plan" :style="{ ...place(plan.to), '--fill': TOKENS[plan.seat]!.fill }" :class="`shape-${plan.seat}`"><i class="disc" /></span>
    <span v-for="seat in [0, 1]" :key="`t${seat}`" class="token" :class="[`shape-${seat}`, { over: same && top === seat, under: same && top !== seat }]" :style="{ ...place(at[seat]!), '--fill': TOKENS[seat]!.fill, '--deep': TOKENS[seat]!.deep }" :data-token="seat"><i class="disc" /><svg class="idle" viewBox="0 0 20 20"><use href="#pw-coin" /></svg></span>
  </div>
</template>

<style scoped>
.track { position: relative; width: 100%; container-type: inline-size; --cell: calc(100cqw / var(--cols)); }
.tape { display: block; width: 100%; height: 100%; }
.tape path { fill: none; stroke-linejoin: round; stroke-linecap: round; }
.ink { stroke: var(--ink); stroke-width: 18.6; }
.edge { stroke: #c98f4c; stroke-width: 16.8; }
.face { stroke: #efcd95; stroke-width: 14.6; }
/* 顺着木条走的两道木纹 */
.grain { stroke: #dfb273; stroke-width: 5.5; }
.route { stroke: #a9cf9f; stroke-width: 14.6; }
.tape .ticks { stroke: #8c6239; stroke-width: 1; stroke-linecap: butt; }
.no { fill: #5c3f22; font-size: 6.2px; font-weight: 600; text-anchor: middle; }
[data-theme='dark'] .track { filter: brightness(.88); }
.mark, .token { position: absolute; display: grid; place-items: center; width: var(--cell); height: var(--cell); translate: -50% -50%; }
.mark > svg { width: 68%; height: auto; }
.mark.taken::after { content: ''; width: 46%; aspect-ratio: 1; border: 1px dashed #6b4e38; border-radius: 22%; }
.token { z-index: 2; transition: left .1s linear, top .1s linear, margin .2s var(--ease-spring); pointer-events: none; }
.disc { grid-area: 1 / 1; width: 74%; aspect-ratio: 1; border: 1.5px solid var(--ink); background: var(--fill); box-shadow: 0 2px 0 .5px var(--deep), 0 4px 5px rgba(38, 28, 16, .45), inset 0 0 0 calc(var(--cell) * .07) var(--fill), inset 0 0 0 calc(var(--cell) * .13) #fffdf7d9; }
.shape-0 .disc { border-radius: 50%; }
.shape-1 .disc { width: 62%; border-radius: 24%; rotate: 45deg; }
.over { z-index: 3; margin: calc(var(--cell) * -.16) 0 0 calc(var(--cell) * -.16); }
.under { margin: calc(var(--cell) * .16) 0 0 calc(var(--cell) * .16); }
.plan { z-index: 1; }
.plan .disc { border: 2px dashed var(--fill); background: #fffdf7c7; box-shadow: none; }
.track .idle { grid-area: 1 / 1; width: 60%; height: 60%; opacity: 0; }
</style>
