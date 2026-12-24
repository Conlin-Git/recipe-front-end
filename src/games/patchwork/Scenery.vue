<script setup lang="ts">
/** 拼布艺术的桌景：缝纫桌。一卷软尺沿着桌边拉开，几卷线轴、一把剪刀、别着大头针的针插和散落的纽扣，都摆在布和文字旁边的空处。 */
import TableScene from '../shared/TableScene.vue'

/** 线轴：横、纵、大小、线的颜色 */
const SPOOLS = [[1074, 726, 0.95, '#d9a08e'], [1046, 650, 0.7, '#a9bfa0'], [392, 560, 1, '#a9bfd0'], [812, 420, 0.9, '#e0c07c'], [66, 300, 1, '#d9a08e']] as const
/** 散落的纽扣：横、纵、大小 */
const BUTTONS = [[398, 640, 0.8], [372, 676, 0.55], [812, 484, 0.8], [832, 520, 0.55], [1078, 150, 0.8], [600, 90, 0.7]] as const
const TICKS = Array.from({ length: 58 }, (_, i) => `M${12 + i * 21} ${i % 5 ? 20 : 10}V34`).join('')
</script>

<template>
  <TableScene class="sewing">
    <!-- 裁布的格子垫 -->
    <path d="M0 100h1200M0 200h1200M0 300h1200M0 400h1200M0 500h1200M0 600h1200M0 700h1200M100 0v800M200 0v800M300 0v800M400 0v800M500 0v800M600 0v800M700 0v800M800 0v800M900 0v800M1000 0v800M1100 0v800" fill="none" stroke="#cdbb95" stroke-width="2" opacity=".32" />
    <g stroke="#6b5640" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity=".5">
      <!-- 软尺 -->
      <path d="M-10 4h1220v32H-10Z" fill="#f0d88e" /><path :d="TICKS" fill="none" stroke-width="2" /><path d="M-10 778h1220v26H-10Z" fill="#e9c9b4" /><path d="M-10 784h1220" fill="none" stroke="#fffaf0" stroke-width="2.500" stroke-dasharray="11 8" />
      <!-- 剪刀 -->
      <g transform="translate(636 712) rotate(-7) scale(.72)"><path d="M-4 0-13-96q-1-10 7-12L8-4Z" fill="#d6cdbb" /><path d="M4 0 13-96q1-10-7-12L-8-4Z" fill="#e6dfd0" /><path d="M-6 4q-26 4-26 28t20 24 20-24q0-14-6-24ZM6 4q26 4 26 28T12 56-8 32q0-14 6-24Z" fill="none" stroke-width="13" /><path d="M-6 4q-26 4-26 28t20 24 20-24q0-14-6-24ZM6 4q26 4 26 28T12 56-8 32q0-14 6-24Z" fill="none" stroke="#dc9a86" stroke-width="7" /><circle r="4.500" fill="#e8c878" /></g>
      <g v-for="([x, y, k, c], i) in SPOOLS" :key="`s${i}`" :transform="`translate(${x} ${y}) scale(${k})`"><path d="M-22-26h44v52h-44Z" :fill="c" /><path d="M-22-14l44 6M-22-2l44 6M-22 10l44 6" fill="none" stroke="#fffaf0" stroke-width="2.500" opacity=".8" /><path d="M-28-38h56l-6 12h-44ZM-28 38h56l-6-12h-44Z" fill="#dcb98a" /></g>
      <!-- 针插 -->
      <g transform="translate(1040 330)"><path d="m-22-18-10-40M4-24 2-70M24-16l16-34" fill="none" stroke-width="2.500" /><g stroke-width="2.500"><circle cx="-33" cy="-62" r="6" fill="#a9bfd0" /><circle cx="2" cy="-75" r="6" fill="#e0c07c" /><circle cx="42" cy="-54" r="6" fill="#a9bfa0" /></g><path d="M-48 14q-4-38 48-38T48 14q-10 18-48 18T-48 14Z" fill="#dc9a86" /><path d="M0-24q-22 24 0 56M0-24q22 24 0 56M-40-6q40 16 80 0" fill="none" stroke="#b56a55" stroke-width="2" /></g>
      <g v-for="([x, y, k], i) in BUTTONS" :key="`b${i}`" :transform="`translate(${x} ${y}) scale(${k})`"><circle r="20" fill="#f0dcae" /><circle r="13" fill="none" stroke-width="1.800" /><g fill="#6b5640" stroke="none"><circle cx="-4.500" cy="-4.500" r="2.600" /><circle cx="4.500" cy="-4.500" r="2.600" /><circle cx="-4.500" cy="4.500" r="2.600" /><circle cx="4.500" cy="4.500" r="2.600" /></g></g>
    </g>
  </TableScene>
</template>

<style scoped>
/* 深色的桌布本来就暗，画跟着淡下去 */
[data-theme='dark'] .sewing { opacity: .6; }
/* 宽屏右边挨着玩家栏，那里没有画：边上淡出去，不留一道硬边 */
@container (min-width: 820px) { .sewing { mask: linear-gradient(to right, #000 90%, transparent); } }
</style>
