<script setup lang="ts">
/** 宝石图形：六种外形各不相同，不靠颜色也能分辨。 */
import { computed } from 'vue'

const props = defineProps<{ color: number }>()
const SHAPES = [
  // 钻石：明亮式侧面
  { base: '#f3efe4', out: '4,9 8,4 16,4 20,9 12,21', light: ['8,4 16,4 12,9', '4,9 8,4 12,9'], dark: ['12,9 20,9 12,21'], edge: '#8d8775' },
  // 蓝宝石：六边形
  { base: '#2f73d9', out: '12,2 20.7,7 20.7,17 12,22 3.3,17 3.3,7', light: ['12,2 12,7 7.7,9.5 3.3,7', '12,7 16.3,9.5 16.3,14.5 12,17 7.7,14.5 7.7,9.5'], dark: ['12,17 16.3,14.5 20.7,17 12,22', '16.3,9.5 20.7,7 20.7,17 16.3,14.5'], edge: '#123c80' },
  // 祖母绿：阶梯式切角长方
  { base: '#1f9d62', out: '8,2 16,2 20,6 20,18 16,22 8,22 4,18 4,6', light: ['8,2 16,2 14.5,6.5 9.5,6.5', '9.5,6.5 14.5,6.5 15.5,8 15.5,16 14.5,17.5 9.5,17.5 8.5,16 8.5,8'], dark: ['15.5,8 20,6 20,18 15.5,16', '9.5,17.5 14.5,17.5 16,22 8,22'], edge: '#0b4c2e' },
  // 红宝石：三角形
  { base: '#d63c3c', out: '12,2.5 22,20.5 2,20.5', light: ['12,2.5 12,9 7.5,17', '12,9 16.5,17 7.5,17'], dark: ['12,2.5 22,20.5 16.5,17 12,9', '7.5,17 16.5,17 22,20.5 2,20.5'], edge: '#74161c' },
  // 玛瑙：圆形（用多边形近似）
  { base: '#3d404b', out: '12,2 17,3.3 20.7,7 22,12 20.7,17 17,20.7 12,22 7,20.7 3.3,17 2,12 3.3,7 7,3.3', light: ['7,3.3 12,2 17,3.3 12,7.5 7.5,9', '3.3,7 7,3.3 7.5,9 6.5,12'], dark: ['12,22 17,20.7 20.7,17 22,12 17,13 12,17.5'], edge: '#0c0d11' },
  // 黄金：五角星
  { base: '#f0bd3a', out: '12,1.8 15,8.6 22.3,9.3 16.8,14.2 18.4,21.4 12,17.6 5.6,21.4 7.2,14.2 1.7,9.3 9,8.6', light: ['12,1.8 12,12 9,8.6', '1.7,9.3 9,8.6 12,12', '5.6,21.4 7.2,14.2 12,12'], dark: ['12,1.8 15,8.6 12,12', '22.3,9.3 16.8,14.2 12,12', '18.4,21.4 12,17.6 12,12'], edge: '#8a5d06' },
] as const
const shape = computed(() => SHAPES[props.color]!)
</script>

<template>
  <svg class="gem-icon" viewBox="0 0 24 24" aria-hidden="true">
    <polygon :points="shape.out" :fill="shape.base" :stroke="shape.edge" stroke-width="1.6" stroke-linejoin="round" />
    <polygon v-for="p in shape.light" :key="p" :points="p" fill="#fff" opacity=".34" />
    <polygon v-for="p in shape.dark" :key="p" :points="p" fill="#000" opacity=".2" />
  </svg>
</template>

<style scoped>
.gem-icon { display: block; width: 100%; height: 100%; overflow: visible; }
</style>
