<script setup lang="ts">
/** 一张牌：象牙白麻将牌，数字像手工凹刻；深色主题只把牌面压暗，四色不变。id 为 null 时画牌背。尺寸由 w（像素）决定。 */
import { computed } from 'vue'
import CardBack from '../shared/CardBack.vue'
import { type Cell, colorOf, isJoker, nameOfTile, numOf } from './rules'

const props = defineProps<{ id: number | null; w: number; lift?: boolean; /** 百搭在牌组里代表什么 */ as?: Cell | null }>()
const joker = computed(() => props.id !== null && isJoker(props.id))
const tone = computed(() => (props.id === null || joker.value ? '' : `tone${colorOf(props.id)}`))
/** 四色各配一个形状，不靠颜色也分得清：圆、菱形、三角、方块 */
const MARKS = ['M6 1.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6z', 'M6 .4 11.4 6 6 11.6.6 6z', 'M6 1 11.6 10.8H.4z', 'M1.6 1.6h8.8v8.8H1.6z']
</script>

<template>
  <span class="tile" :class="[tone, { 'card-lift': lift, back: id === null, wild: joker }]" :style="{ '--w': `${w}px` }" role="img" :aria-label="id === null ? '牌背' : nameOfTile(id) + (as ? `，当 ${as.num}` : '')">
    <span v-if="id === null" class="cover"><CardBack /></span>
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
/* --num 是刻字的颜色；不叫 --ink，免得盖掉全局的墨线色 */
.tile {
  --num: #211b16; --lip: #d6c4a0; --line: #211b16; --hi: #fffdf7;
  position: relative; display: grid; justify-items: center; align-content: start; width: var(--w); height: calc(var(--w) * 1.3); border-radius: calc(var(--w) * .17); color: var(--num); user-select: none; -webkit-user-select: none;
  background: linear-gradient(168deg, #fffdf7 8%, #f9f1e1 62%, #efe4cd);
  /* 牌面一圈墨线，下面露出 3px 牌身，底边再收一道墨线；总厚度仍是 4px，和 layout.ts 的 LIP 对得上 */
  box-shadow: inset 0 0 0 1.3px var(--line), inset 0 2.6px 0 var(--hi), 0 3px 0 var(--lip), 0 4px 0 var(--line), 0 6px 7px -2px #26180c59, var(--lift-shadow, 0 0 #0000);
}
.tone0 { --num: #c23018; } .tone1 { --num: #2d6699; } .tone2 { --num: #211b16; } .tone3 { --num: #c27d10; }
/* 凹刻：下沿受光、上沿落影 */
.face, .stand { text-shadow: 0 .045em 0 var(--hi), 0 -.022em 0 #211b1680; }
.face { margin-top: calc(var(--w) * .09); font-size: calc(var(--w) * .66); font-weight: 800; letter-spacing: -.03em; line-height: 1.12; } .two { font-size: calc(var(--w) * .6); letter-spacing: -.07em; line-height: 1.23; }
.mark { width: calc(var(--w) * .25); height: calc(var(--w) * .25); fill: currentColor; }
.grin { width: calc(var(--w) * .84); height: calc(var(--w) * .84); margin-top: calc(var(--w) * .05); }
.puff { fill: #f6d365; stroke: #211b16; stroke-width: 2; stroke-linejoin: round; } .ink { fill: #211b16; } .line { fill: none; stroke: #211b16; stroke-width: 2.2; stroke-linecap: round; } .tongue { fill: #e66487; }
.any { width: calc(var(--w) * .74); height: calc(var(--w) * .17); margin-top: calc(var(--w) * .06); } .any path { fill: var(--num); }
.stand { min-width: calc(var(--w) * .56); margin-top: calc(var(--w) * -.02); border-radius: calc(var(--w) * .14); background: #fffdf7; box-shadow: inset 0 0 0 1px currentColor; color: var(--num); font-size: calc(var(--w) * .32); font-weight: 800; line-height: calc(var(--w) * .37); text-align: center; }
.back { --lip: #efe4cd; }
.cover { position: absolute; inset: 1.3px; overflow: hidden; border-radius: calc(var(--w) * .13); }

[data-theme='dark'] .tile { --lip: #a89878; --line: #0d0b09; --hi: #f4ecdc; background: linear-gradient(168deg, #ece3d2 8%, #e2d7c1 62%, #d2c4a8); box-shadow: inset 0 0 0 1.3px var(--line), inset 0 2.6px 0 var(--hi), 0 3px 0 var(--lip), 0 4px 0 var(--line), 0 7px 9px -2px #000a, var(--lift-shadow, 0 0 #0000); }
[data-theme='dark'] .tone0 { --num: #ad2c16; } [data-theme='dark'] .tone1 { --num: #255684; } [data-theme='dark'] .tone3 { --num: #a2670c; }
[data-theme='dark'] .stand { background: #f4ecdc; }
</style>
