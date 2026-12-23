<script setup lang="ts">
/** 一张牌：象牙白双层厚牌，深色主题换成深空暗色牌面。id 为 null 时画牌背。尺寸由 w（像素）决定。 */
import { computed } from 'vue'
import { type Cell, colorOf, isJoker, nameOfTile, numOf } from './rules'

const props = defineProps<{ id: number | null; w: number; lift?: boolean; /** 百搭在牌组里代表什么 */ as?: Cell | null }>()
const joker = computed(() => props.id !== null && isJoker(props.id))
const tone = computed(() => (props.id === null || joker.value ? '' : `tone${colorOf(props.id)}`))
/** 四色各配一个形状，不靠颜色也分得清：圆、菱形、三角、方块 */
const MARKS = ['M6 1.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6z', 'M6 .4 11.4 6 6 11.6.6 6z', 'M6 1 11.6 10.8H.4z', 'M1.6 1.6h8.8v8.8H1.6z']
</script>

<template>
  <span class="tile" :class="[tone, { 'card-lift': lift, back: id === null, wild: joker }]" :style="{ '--w': `${w}px` }" role="img" :aria-label="id === null ? '牌背' : nameOfTile(id) + (as ? `，当 ${as.num}` : '')">
    <template v-if="id === null"><svg class="weave" viewBox="0 0 40 52" aria-hidden="true"><path d="M20 9 31 26 20 43 9 26z" /><path d="M20 17 26 26 20 35 14 26z" /></svg></template>
    <template v-else-if="joker">
      <!-- 原创笑脸：四瓣云朵脸，一只星星眼，一只眨眼 -->
      <svg class="grin" viewBox="0 0 40 40" aria-hidden="true">
        <path class="puff" d="M20 3.4c4.6 0 7.4 2.2 8.7 5.4 3.6.3 7.9 3.3 7.9 8.4 0 2.3-.7 4.1-1.9 5.6.5 5.5-3.5 9.6-8.4 9.9-1.6 2.4-3.8 3.7-6.3 3.7s-4.7-1.3-6.3-3.7c-4.9-.3-8.9-4.4-8.4-9.9-1.2-1.5-1.9-3.3-1.9-5.6 0-5.1 4.3-8.1 7.9-8.4C12.6 5.600 15.400 3.400 20 3.400z" />
        <path class="ink" d="m13.600 12.200 1.350 2.750 3.050.44-2.200 2.150.52 3.030-2.720-1.430-2.720 1.430.52-3.030-2.200-2.150 3.050-.44z" />
        <path class="line" d="M22.800 17.600c1.500-2.300 4.700-2.300 6.200 0" />
        <path class="ink" d="M11.800 23.400c2.300 1.100 5.100 1.600 8.200 1.600s5.900-.5 8.200-1.600c-.5 4.700-3.800 7.600-8.200 7.600s-7.700-2.900-8.200-7.600z" />
        <path class="tongue" d="M16.200 29.500c1.900-1.900 5.700-1.900 7.600 0-1.100.9-2.400 1.500-3.800 1.500s-2.700-.6-3.800-1.500z" />
      </svg>
      <b v-if="as" class="stand num" :class="as.color === null ? '' : `tone${as.color}`">{{ as.num }}</b>
      <svg v-else class="any" viewBox="0 0 54 12" aria-hidden="true"><path v-for="(d, i) in MARKS" :key="i" :d="d" :transform="`translate(${i * 14} 0)`" :class="`tone${i}`" /></svg>
    </template>
    <template v-else><b class="face num" :class="{ two: numOf(id) > 9 }">{{ numOf(id) }}</b><svg class="mark" viewBox="0 0 12 12" aria-hidden="true"><path :d="MARKS[colorOf(id)]" /></svg></template>
  </span>
</template>

<style scoped>
.tile {
  --ink: #23262e; --lip: #dccca8; --under: #2f8c80; --edge: #cdbb93;
  position: relative; display: grid; justify-items: center; align-content: start; width: var(--w); height: calc(var(--w) * 1.3); border-radius: calc(var(--w) * .17); color: var(--ink); user-select: none; -webkit-user-select: none;
  background: linear-gradient(168deg, #fffef9 8%, #f8f1e0 62%, #efe4cb);
  /* 上层象牙、下层玉色，露出来的两道边就是牌的厚度 */
  box-shadow: inset 0 1.5px 0 #fff, inset 0 0 0 1px #e4d7b8, 0 2px 0 var(--lip), 0 4px 0 var(--under), 0 6px 7px -2px #0f172a45, var(--lift-shadow, 0 0 #0000);
}
.tone0 { --ink: #cb2b2b; } .tone1 { --ink: #1b5fc4; } .tone2 { --ink: #23262e; } .tone3 { --ink: #cf6c02; }
.face { margin-top: calc(var(--w) * .09); font-size: calc(var(--w) * .66); font-weight: 800; letter-spacing: -.03em; line-height: 1.12; } .two { font-size: calc(var(--w) * .6); letter-spacing: -.07em; line-height: 1.23; }
.mark { width: calc(var(--w) * .25); height: calc(var(--w) * .25); fill: currentColor; }
.grin { width: calc(var(--w) * .84); height: calc(var(--w) * .84); margin-top: calc(var(--w) * .05); }
.puff { fill: #ffd45e; stroke: #b7791f; stroke-width: 1.4; } .ink { fill: #4a2c12; } .line { fill: none; stroke: #4a2c12; stroke-width: 2.2; stroke-linecap: round; } .tongue { fill: #f2726b; }
.any { width: calc(var(--w) * .74); height: calc(var(--w) * .17); margin-top: calc(var(--w) * .06); } .any path { fill: var(--ink); }
.stand { min-width: calc(var(--w) * .56); margin-top: calc(var(--w) * -.02); border-radius: calc(var(--w) * .14); background: #fff; box-shadow: inset 0 0 0 1px currentColor; color: var(--ink); font-size: calc(var(--w) * .32); font-weight: 800; line-height: calc(var(--w) * .37); text-align: center; }
.back { --lip: #dccca8; background: linear-gradient(160deg, #3fa596, #2a7f74 70%, #226b62); box-shadow: inset 0 1.5px 0 #7fd0c4, inset 0 0 0 1px #1f665d, 0 2px 0 #24756b, 0 4px 0 var(--lip), 0 6px 7px -2px #0f172a45; }
.weave { width: 78%; height: 100%; } .weave path { fill: none; stroke: #ffffff52; stroke-width: 2; }

[data-theme='dark'] .tile { --ink: #e8edf9; --lip: #10162a; --under: #5563b8; background: radial-gradient(circle at 24% 16%, #ffffff1f 0 1px, transparent 1.6px), radial-gradient(circle at 78% 34%, #ffffff17 0 1px, transparent 1.6px), linear-gradient(168deg, #34406a, #222b4b 58%, #1a2140); box-shadow: inset 0 1.5px 0 #ffffff33, inset 0 0 0 1px #48568a, 0 2px 0 var(--lip), 0 4px 0 var(--under), 0 7px 9px -2px #000a, var(--lift-shadow, 0 0 #0000); }
[data-theme='dark'] .tone0 { --ink: #ff8078; } [data-theme='dark'] .tone1 { --ink: #6db8ff; } [data-theme='dark'] .tone2 { --ink: #eef2fb; } [data-theme='dark'] .tone3 { --ink: #ffb84a; }
[data-theme='dark'] .stand { background: #0f1529; }
[data-theme='dark'] .back { background: linear-gradient(160deg, #5666c4, #3b4794 70%, #313b7e); box-shadow: inset 0 1.5px 0 #8f9cec, inset 0 0 0 1px #2c3570, 0 2px 0 #2c3570, 0 4px 0 #1a2140, 0 7px 9px -2px #000a; }
</style>
