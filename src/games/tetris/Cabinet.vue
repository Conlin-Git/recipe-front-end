<script setup lang="ts">
/** 桌景：一面带小抽屉的收纳柜，场地就是正中间那只木箱。单独成一层，画布逐帧重画时它不跟着重画。 */
import TableScene from '../shared/TableScene.vue'

const DRAWERS = Array.from({ length: 6 }, (_, row) => Array.from({ length: 7 }, (_, col) => ({ x: 24 + col * 166, y: 10 + row * 132 }))).flat()
/** 没关严的几格：里面露出积木 */
const AJAR = [
  { x: 24, y: 142, color: '#83cdc9', d: 'M0 0h22v22H0zM22 0h22v22H22zM44 0h22v22H44zM66 0h22v22H66z' },
  { x: 24, y: 538, color: '#e39a48', d: 'M44-22h22V0H44zM0 0h22v22H0zM22 0h22v22H22zM44 0h22v22H44z' },
  { x: 1020, y: 274, color: '#f6d365', d: 'M10-22h22V0H10zM32-22h22V0H32zM10 0h22v22H10zM32 0h22v22H32z' },
  { x: 1020, y: 670, color: '#c97fae', d: 'M22-22h22V0H22zM0 0h22v22H0zM22 0h22v22H22zM44 0h22v22H44z' },
]
</script>

<template>
  <TableScene class="cabinet">
    <rect width="1200" height="800" fill="var(--cb-body)" />
    <g stroke="var(--cb-line)" stroke-width="2.2"><g v-for="d in DRAWERS" :key="`${d.x}-${d.y}`"><rect :x="d.x" :y="d.y" width="154" height="120" rx="8" fill="var(--cb-face)" /><rect :x="d.x + 11" :y="d.y + 11" width="132" height="98" rx="4" fill="none" stroke-width="1.4" /></g></g>
    <g stroke="#211b16" stroke-width="2.4" stroke-linejoin="round"><g v-for="a in AJAR" :key="`${a.x}-${a.y}`"><rect :x="a.x" :y="a.y" width="154" height="52" rx="8" fill="var(--cb-gap)" stroke-opacity=".45" /><path :d="a.d" :fill="a.color" stroke-opacity=".6" :transform="`translate(${a.x + 34} ${a.y + 26})`" /><path :d="`M${a.x - 5} ${a.y + 44}h164v80q0 8-8 8h-148q-8 0-8-8z`" fill="var(--cb-pull)" stroke-opacity=".45" /><circle :cx="a.x + 77" :cy="a.y + 88" r="9" fill="var(--cb-knob)" stroke-opacity=".6" /></g></g>
  </TableScene>
</template>

<style scoped>
.cabinet { --cb-body: #dcc19433; --cb-face: #fbf1dc66; --cb-line: #8c623938; --cb-gap: #6b4e3880; --cb-pull: #ecd2a4; --cb-knob: #dcae55; will-change: transform; }
/* 夜里整张画还要压到四成亮，这里给的是压之前的颜色 */
[data-theme='dark'] .cabinet { --cb-body: #5d43292e; --cb-face: #7a5c3b3d; --cb-line: #c9965a40; --cb-gap: #1c1209b3; --cb-pull: #80613f; --cb-knob: #b98a38; }
/* 电脑上右边还有一栏，柜子到那里淡出去；手机不加这层，省一次合成 */
@container (min-width: 700px) { .cabinet { mask-image: linear-gradient(90deg, #000 calc(100% - 90px), #0000); } }
</style>
